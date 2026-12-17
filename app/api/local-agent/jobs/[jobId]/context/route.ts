import { bankProfitPacketValidationError } from "@/lib/tax/bank-profit-packet-validation";
import { capitalGainPacketValidationError } from "@/lib/tax/capital-gain-packet-validation";
import { dividendPacketValidationError } from "@/lib/tax/dividend-packet-validation";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { SALES_TAX_ENABLED } from "@/lib/feature-flags";
import { loadSalesTaxFbrContext } from "@/lib/sales-tax/fbr-server-loader";
import { loadSalesTaxSrbContext } from "@/lib/sales-tax/srb/server-loader";
import {
  parseSrbDueDateProfileConfirmation,
  sameSrbDueDateProfile,
} from "@/lib/sales-tax/rules/srb-services";
import {
  chooseDesktopAccountReference,
  hashToken,
  isAnySalesTaxJobType,
  isSalesTaxJobType,
  isSrbJobType,
  JOB_SCOPES,
  JOB_TYPES,
} from "@/lib/tax/fbr-desktop";
import { businessOwnershipPacketValidationError } from "@/lib/tax/business-ownership-packet-validation";
import { pensionPacketValidationError } from "@/lib/tax/pension-packet-validation";
import { fourIncomePacketValidationError } from "@/lib/tax/four-income-packet-validation";
import {
  getFbrPortalAutomationConfig,
  getSrbDesktopAuthConfig,
  isLiveFilingEnabledByDeployment,
  DEFAULT_SELECTOR_BUNDLE,
  getCombinedAgentConfig,
  resolveIrisRouteFamily,
} from "@/lib/tax/fbr-agent-config";
import { flattenPortalFieldMap } from "@/lib/tax/portal-field-map";

/**
 * GET /api/local-agent/jobs/[jobId]/context
 * Electron agent fetches filing packet context including portalFieldMap
 * Auth: Authorization: Bearer <deviceToken> or x-device-token header
 *   (query-string token intentionally not accepted — tokens must not land in URLs)
 *
 * Returns snapshot with portalFieldMap for IRIS filling
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ jobId: string }> },
) {
  try {
    const { jobId } = await params;
    const authHeader = req.headers.get("authorization") || "";
    const bearerToken = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : "";
    const deviceToken =
      req.headers.get("x-device-token") ||
      bearerToken;

    if (!deviceToken) {
      return NextResponse.json(
        {
          success: false,
          ok: false,
          error: "deviceToken required (x-device-token or Bearer)",
        },
        { status: 400 },
      );
    }

    const deviceTokenHash = hashToken(deviceToken);
    const device = await prisma.trustedDevice.findUnique({
      where: { deviceTokenHash },
    });

    if (!device || device.status !== "ACTIVE") {
      return NextResponse.json(
        { success: false, error: "Invalid device" },
        { status: 401 },
      );
    }

    const job = await prisma.localAgentJob.findFirst({
      where: {
        id: jobId,
        OR: [
          { trustedDeviceId: device.id },
          { trustedDeviceId: null, userId: device.userId }, // Allow unassigned job fetch if same user
        ],
      },
      include: {
        filingDraft: {
          select: {
            id: true,
            taxYear: true,
            filerType: true,
            taxpayerListStatus: true,
          },
        },
      },
    });

    if (!job) {
      return NextResponse.json(
        { success: false, error: "Job not found" },
        { status: 404 },
      );
    }

    // Sales Tax module gate — see lib/feature-flags.ts. Sales-tax jobs (FBR
    // goods or SRB) are refused while the module is off; income-tax jobs are
    // unaffected.
    if (!SALES_TAX_ENABLED && isAnySalesTaxJobType(job.jobType)) {
      return NextResponse.json(
        { success: false, error: "Job not found" },
        { status: 404 },
      );
    }

    let payload: any = {};
    try {
      payload = JSON.parse(job.payloadJson || "{}");
    } catch {}

    // H2-B — taxpayer reference captured per flow; the deep link no longer
    // carries it (it used to sit in the URL), so the agent reads it from
    // this device-authenticated context response instead.
    let contextRegistrationNo = "";

    if (isSrbJobType(job.jobType)) {
      if (!job.salesTaxFilingId) {
        return NextResponse.json(
          { success: false, error: "SRB desktop job has no salesTaxFilingId." },
          { status: 409 },
        );
      }
      const srbCtx = await loadSalesTaxSrbContext(
        device.userId,
        job.salesTaxFilingId,
      );
      if (!srbCtx) {
        return NextResponse.json(
          { success: false, error: "SRB filing not found for this device owner." },
          { status: 404 },
        );
      }
      contextRegistrationNo = srbCtx.business?.registrationNo || "";
      if (!srbCtx.readiness.ready) {
        return NextResponse.json(
          {
            success: false,
            error:
              srbCtx.readiness.blockers[0] ||
              "SRB return is not approved yet.",
          },
          { status: 409 },
        );
      }
      if (
        job.jobType === JOB_TYPES.SRB_ASSISTED_FILING &&
        !srbCtx.readiness.guidedFilingAllowed
      ) {
        const noInvoiceActivity = srbCtx.state.review.problems.some((problem) => problem.code === "srb_no_invoices");
        const dueDateProfileReview = srbCtx.state.review.problems.some((problem) => problem.code === "srb_due_date_profile_review");
        return NextResponse.json(
          {
            success: false,
            error: noInvoiceActivity
              ? "No invoice activity is recorded. TaxRocket cannot guide this invoice-based return as a nil return; read-only checks remain available."
              : dueDateProfileReview
                ? "A profile-scoped SRB extension may affect this period. Confirm the registered CPC and applicable due date with SRB before using guided filing."
                : "Guided filing is unavailable for this worksheet; review the current pre-filing checks.",
          },
          { status: 409 },
        );
      }
      const profileConfirmation = parseSrbDueDateProfileConfirmation(payload.monthlyProfileConfirmation);
      if (
        job.jobType === JOB_TYPES.SRB_ASSISTED_FILING &&
        (!profileConfirmation ||
          profileConfirmation.returnFrequency !== "monthly" ||
          !sameSrbDueDateProfile(profileConfirmation, srbCtx.state.dueDateProfile))
      ) {
        return NextResponse.json(
          {
            success: false,
            error: "Guided SRB job lacks a user confirmation of a monthly e-SRB profile. Check the profile before starting a new assisted filing job.",
          },
          { status: 409 },
        );
      }
      if (
        payload.packetFingerprint &&
        payload.packetFingerprint !== srbCtx.fingerprint
      ) {
        return NextResponse.json(
          {
            success: false,
            error:
              "SRB entries or figures changed since this job was queued. Re-approve and queue a fresh job.",
          },
          { status: 409 },
        );
      }

      const srbAuth = getSrbDesktopAuthConfig();
      const liveFilingEnabled = isLiveFilingEnabledByDeployment();
      return NextResponse.json({
        success: true,
        ok: true,
        job: {
          id: job.id,
          jobType: job.jobType,
          jobScope: JOB_SCOPES.SALES_TAX,
          status: job.status,
          dryRun: job.jobType === JOB_TYPES.SRB_DRY_RUN,
          payload,
        },
        salesTaxFiling: {
          id: srbCtx.filing.id,
          authority: "SRB",
          periodYear: srbCtx.filing.periodYear,
          periodMonth: srbCtx.filing.periodMonth,
          status: srbCtx.filing.status,
          businessName: srbCtx.business.businessName,
          registrationNo: srbCtx.business.registrationNo,
        },
        portalMap: srbCtx.portalMap,
        readiness: srbCtx.readiness,
        automationConfig: {
          liveFilingEnabled,
          useMockIris: false,
          readiness: {
            loginUrl: srbAuth.loginUrl,
            readySelector: srbAuth.readySelector,
            readyUrlPattern: srbAuth.readyUrlPattern,
          },
        },
      });
    }

    if (
      job.jobScope === JOB_SCOPES.SALES_TAX ||
      isSalesTaxJobType(job.jobType)
    ) {
      if (!job.salesTaxFilingId) {
        return NextResponse.json(
          {
            success: false,
            error: "Sales tax desktop job has no salesTaxFilingId.",
          },
          { status: 409 },
        );
      }

      const stCtx = await loadSalesTaxFbrContext(
        device.userId,
        job.salesTaxFilingId,
      );
      if (!stCtx) {
        return NextResponse.json(
          {
            success: false,
            error: "Sales tax filing not found for this device owner.",
          },
          { status: 404 },
        );
      }
      contextRegistrationNo = stCtx.business?.registrationNo || "";
      if (!stCtx.readiness.ready) {
        return NextResponse.json(
          {
            success: false,
            error:
              stCtx.readiness.blockers[0] ||
              "Sales tax return is not approved yet.",
          },
          { status: 409 },
        );
      }
      if (
        payload.packetFingerprint &&
        payload.packetFingerprint !== stCtx.fingerprint
      ) {
        return NextResponse.json(
          {
            success: false,
            error:
              "Sales tax invoices or figures changed since this job was queued. Re-approve and queue a fresh job.",
          },
          { status: 409 },
        );
      }

      const configBundle = getCombinedAgentConfig();
      const automationConfig = await getFbrPortalAutomationConfig();
      return NextResponse.json({
        success: true,
        ok: true,
        job: {
          id: job.id,
          jobType: job.jobType,
          jobScope: JOB_SCOPES.SALES_TAX,
          status: job.status,
          dryRun: job.jobType === JOB_TYPES.SALES_TAX_DRY_RUN,
          payload,
        },
        salesTaxFiling: {
          id: stCtx.filing.id,
          authority: stCtx.filing.authority,
          periodYear: stCtx.filing.periodYear,
          periodMonth: stCtx.filing.periodMonth,
          status: stCtx.filing.status,
          businessName: stCtx.business.businessName,
          registrationNo: stCtx.business.registrationNo,
        },
        portalMap: stCtx.portalMap,
        readiness: stCtx.readiness,
        automationConfig,
        agentConfig: configBundle,
      });
    }

    if (!job.filingDraftId || !job.filingDraft) {
      return NextResponse.json(
        {
          success: false,
          error: "Income tax desktop job is missing its filingDraftId.",
        },
        { status: 409 },
      );
    }
    if (
      !payload.packetId ||
      !Number.isInteger(payload.packetVersion) ||
      !payload.packetHash
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Job has no pinned approved packet. Create a new job.",
        },
        { status: 409 },
      );
    }
    // Never switch to a newer/unapproved packet after the user queued a job.
    const packet = await prisma.filingPacket.findFirst({
      where: {
        id: payload.packetId,
        version: payload.packetVersion,
        packetHash: payload.packetHash,
        filingDraftId: job.filingDraftId,
        userId: device.userId,
        approvalStatus: "APPROVED",
        status: { not: "SUPERSEDED" },
      },
    });

    if (!packet) {
      return NextResponse.json(
        {
          success: false,
          error:
            "The queued approved packet is unavailable or superseded. Create a new job from an approved packet.",
        },
        { status: 404 },
      );
    }

    let snapshot: any = {};
    try {
      snapshot = JSON.parse(packet.snapshotJson);
    } catch (e) {
      console.error("Failed to parse snapshotJson", e);
      return NextResponse.json(
        { success: false, error: "Invalid packet snapshot" },
        { status: 500 },
      );
    }

    const ownershipError = await businessOwnershipPacketValidationError(snapshot,job.filingDraftId,device.userId);
    if (ownershipError) return NextResponse.json({success:false,error:ownershipError,code:"BUSINESS_BANK_REVIEW_REQUIRED"},{status:409});

    // Do not hand an old or partially-supported pension map to any desktop
    // version, including older agents that do not know the new local guard.
    const pensionError = await pensionPacketValidationError(snapshot, job.filingDraftId, device.userId);
    if (pensionError) return NextResponse.json({ success: false, error: pensionError, code: "PENSION_REVIEW_REQUIRED" }, { status: 409 });

    const fourIncomeError = await fourIncomePacketValidationError(snapshot, job.filingDraftId, device.userId);
    if (fourIncomeError) return NextResponse.json({ success: false, error: fourIncomeError, code: "FOUR_INCOME_REVIEW_REQUIRED" }, { status: 409 });

    const bankProfitError = await bankProfitPacketValidationError(snapshot, job.filingDraftId, device.userId);
    if (bankProfitError) return NextResponse.json({success:false,error:bankProfitError,code:"BANK_PROFIT_REVIEW_REQUIRED"},{status:409});
    const capitalGainError = await capitalGainPacketValidationError(snapshot, job.filingDraftId, device.userId);
    if (capitalGainError) return NextResponse.json({ success: false, error: capitalGainError, code: "CAPITAL_GAINS_REVIEW_REQUIRED" }, { status: 409 });
    const dividendError = await dividendPacketValidationError(snapshot, job.filingDraftId, device.userId);
    if (dividendError) return NextResponse.json({ success: false, error: dividendError, code: "DIVIDEND_REVIEW_REQUIRED" }, { status: 409 });

    // Mark job as accepted/running
    if (job.status === "created" || job.status === "offered_to_device") {
      await prisma.localAgentJob.update({
        where: { id: job.id },
        data: {
          trustedDeviceId: device.id,
          status: "accepted_by_device",
          startedAt: new Date(),
        },
      });
    }

    await prisma.taxAuditEvent.create({
      data: {
        userId: device.userId,
        filingDraftId: job.filingDraftId,
        jobId: job.id,
        deviceId: device.id,
        eventType: "JOB_CONTEXT_FETCHED",
        eventDataJson: JSON.stringify({
          packetVersion: packet.version,
          jobType: job.jobType,
        }),
      },
    });

    // Get selector bundle for agent (merged old + new)
    const routeFamily = resolveIrisRouteFamily(
      snapshot.routeMetadata?.routeFamily || snapshot.routeFamily,
    );
    const portalConfig = await getFbrPortalAutomationConfig({ routeFamily });
    const combinedConfig = getCombinedAgentConfig();

    // The approved packet's verified field map is the only map sent to the
    // production agent. It is never replaced with synthetic portal fields.
    const rawPortalFieldMap = snapshot.portalFieldMap || {};
    const portalMapDetailed =
      snapshot.portalFieldMapDetailed ||
      (Array.isArray(rawPortalFieldMap) ? null : rawPortalFieldMap);
    const normalizedRealPortalFieldMap = Array.isArray(rawPortalFieldMap)
      ? rawPortalFieldMap
      : flattenPortalFieldMap(rawPortalFieldMap);

    const selectedMap = normalizedRealPortalFieldMap;
    const taxYear = Number(snapshot.filing?.taxYear || job.filingDraft.taxYear);
    const finalSnapshot = {
      ...snapshot,
      taxYear,
      routeMetadata: {
        ...(snapshot.routeMetadata || {}),
        routeFamily,
        requiresIdentification: !routeFamily,
      },
      portalFieldMap: selectedMap,
      portalFieldMapDetailed: portalMapDetailed,
    };

    // H2-B — the deep link no longer carries the taxpayer reference (it
    // used to sit in the URL). The agent reads it from this
    // device-authenticated context response instead: right flow, right
    // user, never in a URL.
    const accountReferenceUser = await prisma.user.findUnique({
      where: { id: device.userId },
      select: { cnic: true, ntn: true },
    });
    const isContextSalesTaxFlow =
      isSrbJobType(job.jobType) ||
      isSalesTaxJobType(job.jobType) ||
      job.jobScope === JOB_SCOPES.SALES_TAX;
    const accountReference =
      contextRegistrationNo ||
      (isContextSalesTaxFlow
        ? accountReferenceUser?.ntn || accountReferenceUser?.cnic || ""
        : chooseDesktopAccountReference({
            filerType: job.filingDraft?.filerType ?? null,
            cnic: accountReferenceUser?.cnic ?? null,
            ntn: accountReferenceUser?.ntn ?? null,
          }));

    return NextResponse.json({
      success: true,
      ok: true,
      accountReference,
      // Electron reads job.payload.livePilotState to decide the next
      // assisted-filing pause. Without this, every Resume restarts at
      // password_reset.
      payload,
      livePilotState: payload?.livePilotState ?? {
        phase: "start",
        confirmations: [],
      },
      job: {
        id: job.id,
        jobType: job.jobType,
        status: job.status,
        filingDraftId: job.filingDraftId,
        payload,
      },
      packet: {
        id: packet.id,
        version: packet.version,
        packetHash: packet.packetHash,
        taxYear,
        filerType: snapshot.filing?.filerType,
        taxpayerListStatus: snapshot.filing?.taxpayerListStatus,
        snapshot: finalSnapshot, // for old Electron that expects packet.snapshot
      },
      filingPacket: {
        id: packet.id,
        version: packet.version,
        packetVersion: packet.version,
        taxYear,
        packetHash: packet.packetHash,
        snapshot: finalSnapshot,
      },
      taxAutomationConfig: portalConfig,
      automationConfig: portalConfig,
      // This is the critical data for Electron agent
      snapshot: finalSnapshot,
      // Also provide flat map at top level for some old workers
      portalFieldMap: selectedMap,
      // Selector bundle for IRIS automation (can be updated without deploy)
      selectors: {
        version: portalConfig.selectorBundle.bundleVersion,
        bundleId: portalConfig.selectorBundle.bundleId,
        bundle: DEFAULT_SELECTOR_BUNDLE,
        combined: combinedConfig,
        routeSelector: portalConfig.routeSelector,
      },
      // Automation config for agent (from merged fbr-agent-config.ts)
      automation: portalConfig,
      // Env config for agent
      config: {
        irisLoginUrl: portalConfig.readiness.loginUrl,
        irisReadySelector: portalConfig.readiness.readySelector,
        dryRunUrl: portalConfig.dryRun.entryUrl,
        reviewGateSelector: portalConfig.dryRun.reviewGateSelector,
        finalSubmitSelector: portalConfig.dryRun.finalSubmitSelector,
        useMockIris: false,
      },
    });
  } catch (error) {
    console.error("Error fetching job context:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch context" },
      { status: 500 },
    );
  }
}
