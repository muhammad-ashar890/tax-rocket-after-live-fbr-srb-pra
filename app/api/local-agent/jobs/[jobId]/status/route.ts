import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { SALES_TAX_ENABLED } from "@/lib/feature-flags";
import { loadSalesTaxFbrContext } from "@/lib/sales-tax/fbr-server-loader";
import { loadSalesTaxSrbContext } from "@/lib/sales-tax/srb/server-loader";
import {
  parseSrbDueDateProfileConfirmation,
  sameSrbDueDateProfile,
} from "@/lib/sales-tax/rules/srb-services";
import { businessOwnershipPacketValidationError } from "@/lib/tax/business-ownership-packet-validation";
import {
  hashToken,
  isAnySalesTaxJobType,
  isSalesTaxJobType,
  isSrbJobType,
  JOB_STATUSES,
  JOB_TYPES,
  normalizePauseAction,
} from "@/lib/tax/fbr-desktop";

/** Read-only liveness/cancellation check used before desktop navigation steps. */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ jobId: string }> },
) {
  try {
    const { jobId } = await params;
    const header = req.headers.get("authorization") || "";
    const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
    if (!token)
      return NextResponse.json(
        { success: false, ok: false, error: "Bearer device token required" },
        { status: 401 },
      );
    const device = await prisma.trustedDevice.findUnique({
      where: { deviceTokenHash: hashToken(token) },
    });
    if (!device || device.status !== "ACTIVE") {
      return NextResponse.json(
        { success: false, ok: false, error: "Invalid device" },
        { status: 401 },
      );
    }
    const job = await prisma.localAgentJob.findFirst({
      where: { id: jobId, userId: device.userId, trustedDeviceId: device.id },
      select: {
        id: true,
        status: true,
        expiresAt: true,
        jobType: true,
        jobScope: true,
        filingDraftId: true,
        salesTaxFilingId: true,
        payloadJson: true,
      },
    });
    if (!job)
      return NextResponse.json(
        { success: false, ok: false, error: "Job not found for this device" },
        { status: 404 },
      );
    // Sales Tax module gate — see lib/feature-flags.ts. Sales-tax jobs (FBR
    // goods or SRB) are refused while the module is off; income-tax jobs are
    // unaffected.
    if (!SALES_TAX_ENABLED && isAnySalesTaxJobType(job.jobType)) {
      return NextResponse.json(
        { success: false, ok: false, error: "Job not found for this device" },
        { status: 404 },
      );
    }
    // A worker may already have fetched context when ownership/evidence is
    // edited. Its existing beforeStep liveness check must fail closed at the
    // next portal operation, not just at queue time. This cannot undo an
    // operation already in flight: editing should only occur while stopped.
    let reportedStatus = job.status;
    if (
      isSrbJobType(job.jobType) &&
      job.salesTaxFilingId &&
      [JOB_STATUSES.RUNNING, JOB_STATUSES.ACCEPTED_BY_DEVICE].includes(
        job.status as any,
      )
    ) {
      let payload: any = null;
      try {
        payload = JSON.parse(job.payloadJson || "{}");
      } catch {
        /* invalid pinned payload */
      }
      const srbCtx = await loadSalesTaxSrbContext(
        device.userId,
        job.salesTaxFilingId,
      );
      const profileConfirmation = parseSrbDueDateProfileConfirmation(payload?.monthlyProfileConfirmation);
      const monthlyProfileConfirmed =
        profileConfirmation?.returnFrequency === "monthly" &&
        sameSrbDueDateProfile(profileConfirmation, srbCtx?.state.dueDateProfile);
      if (
        !srbCtx ||
        !srbCtx.readiness.ready ||
        (job.jobType === JOB_TYPES.SRB_ASSISTED_FILING &&
          (!srbCtx.readiness.guidedFilingAllowed || !monthlyProfileConfirmed)) ||
        (payload?.packetFingerprint &&
          payload.packetFingerprint !== srbCtx.fingerprint)
      ) {
        reportedStatus = JOB_STATUSES.CANCELLED;
      }
    } else if (
      isSalesTaxJobType(job.jobType) &&
      job.salesTaxFilingId &&
      [JOB_STATUSES.RUNNING, JOB_STATUSES.ACCEPTED_BY_DEVICE].includes(
        job.status as any,
      )
    ) {
      let payload: any = null;
      try {
        payload = JSON.parse(job.payloadJson || "{}");
      } catch {
        /* invalid pinned payload */
      }
      const stCtx = await loadSalesTaxFbrContext(
        device.userId,
        job.salesTaxFilingId,
      );
      if (
        !stCtx ||
        !stCtx.readiness.ready ||
        (payload?.packetFingerprint &&
          payload.packetFingerprint !== stCtx.fingerprint)
      ) {
        reportedStatus = JOB_STATUSES.CANCELLED;
      }
    } else if (
      [JOB_TYPES.TAX_DRY_RUN, JOB_TYPES.TAX_ASSISTED_FILING].includes(
        job.jobType as any,
      ) &&
      job.filingDraftId &&
      [JOB_STATUSES.RUNNING, JOB_STATUSES.ACCEPTED_BY_DEVICE].includes(
        job.status as any,
      )
    ) {
      let payload: any = null;
      try { payload = JSON.parse(job.payloadJson || '{}'); } catch { /* invalid pinned payload */ }
      const packet = payload?.packetId && Number.isInteger(payload?.packetVersion) && payload?.packetHash
        ? await prisma.filingPacket.findFirst({where:{id:payload.packetId,version:payload.packetVersion,packetHash:payload.packetHash,filingDraftId:job.filingDraftId,userId:device.userId,approvalStatus:'APPROVED',status:{not:'SUPERSEDED'}},select:{snapshotJson:true}})
        : null;
      let snapshot: any = null;
      try { if (packet) snapshot = JSON.parse(packet.snapshotJson); } catch { /* invalid snapshot */ }
      if (!snapshot) reportedStatus = JOB_STATUSES.CANCELLED;
      else {
        const ownershipError = await businessOwnershipPacketValidationError(snapshot,job.filingDraftId,device.userId);
        if (ownershipError) reportedStatus = JOB_STATUSES.CANCELLED;
      }
    }
    return NextResponse.json(
      {
        success: true,
        ok: true,
        job: {
          id: job.id,
          status: reportedStatus,
          expired: Boolean(
            job.expiresAt && job.expiresAt.getTime() <= Date.now(),
          ),
          expiresAt: job.expiresAt?.toISOString() || null,
        },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Error checking desktop job state:", error);
    return NextResponse.json(
      { success: false, ok: false, error: "Job state unavailable" },
      { status: 500 },
    );
  }
}

/**
 * POST /api/local-agent/jobs/[jobId]/status
 * Electron agent reports job status updates
 * Body: { deviceToken, status, pauseAction?, pauseMessage?, result?, error?, screenshots?, logs?, resumeData? }
 *
 * Handles:
 * - running, awaiting_user_action (pause for OTP etc), completed, failed
 * - Pause actions: otp_required, captcha_required, pin_required, final_review, etc.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ jobId: string }> },
) {
  try {
    const { jobId } = await params;
    const body = await req.json().catch(() => ({}) as any);
    const authHeader = req.headers.get("authorization") || "";
    const bearerToken = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : "";
    const deviceToken =
      (body as any)?.deviceToken ||
      (body as any)?.deviceAuthToken ||
      bearerToken;
    const {
      status,
      pauseAction,
      pauseMessage,
      result,
      error,
      errorMessage,
      screenshots,
      logs,
      executionLog,
      resumeData,
    } = body as any;

    if (!deviceToken) {
      return NextResponse.json(
        {
          success: false,
          ok: false,
          error: "deviceToken required (body or Bearer)",
        },
        { status: 400 },
      );
    }

    if (!status) {
      return NextResponse.json(
        { success: false, error: "status required" },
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
        userId: device.userId,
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

    // A late worker response must not resurrect a cancelled/expired job.
    if (
      [
        JOB_STATUSES.CANCELLED,
        JOB_STATUSES.COMPLETED,
        JOB_STATUSES.FAILED,
        JOB_STATUSES.EXPIRED,
      ].includes(job.status as any)
    ) {
      return NextResponse.json(
        { success: false, error: `Job is already ${job.status}` },
        { status: 409 },
      );
    }
    if (job.trustedDeviceId && job.trustedDeviceId !== device.id) {
      return NextResponse.json(
        { success: false, error: "Job belongs to a different device" },
        { status: 403 },
      );
    }

    // Validate status transition
    const validStatuses = Object.values(JOB_STATUSES);
    if (!validStatuses.includes(status)) {
      return NextResponse.json(
        { success: false, error: `Invalid status: ${status}` },
        { status: 400 },
      );
    }

    // Prepare update data
    const updateData: any = {
      status,
      trustedDeviceId: device.id,
    };

    const resultObject =
      result && typeof result === "object" && !Array.isArray(result)
        ? (result as Record<string, unknown>)
        : null;
    const inferredPauseAction =
      pauseAction ||
      (status === JOB_STATUSES.AWAITING_USER_ACTION
        ? String(resultObject?.requiredAction || "").trim()
        : "");

    if (inferredPauseAction) {
      updateData.pauseAction = normalizePauseAction(inferredPauseAction);
      updateData.pauseMessage =
        pauseMessage ||
        (typeof resultObject?.pauseReason === "string"
          ? resultObject.pauseReason
          : null) ||
        (typeof resultObject?.message === "string"
          ? resultObject.message
          : null);
    } else if (status !== JOB_STATUSES.AWAITING_USER_ACTION) {
      // Clear pause if not awaiting
      updateData.pauseAction = null;
      updateData.pauseMessage = null;
    }

    // Hostinger independently enforces the same opt-in as the desktop agent.
    // Functional result fields remain available even when diagnostics are off.
    const agentDiagnosticsEnabled = process.env.TAXROCKET_AGENT_DEBUG_ARTIFACTS === "1";
    if (result) {
      let safeResult = result;
      if (!agentDiagnosticsEnabled) {
        if (typeof safeResult === "string") {
          try { safeResult = JSON.parse(safeResult); } catch { /* Preserve functional text results. */ }
        }
        if (safeResult && typeof safeResult === "object" && !Array.isArray(safeResult)) {
          safeResult = { ...safeResult };
          delete safeResult.captures;
          delete safeResult.domEvidence;
        }
      }
      if (safeResult !== null) updateData.resultJson =
        typeof safeResult === "string" ? safeResult : JSON.stringify(safeResult);
    }

    const reportedError = errorMessage ?? error;
    if (reportedError) {
      updateData.errorMessage =
        typeof reportedError === "string"
          ? reportedError
          : JSON.stringify(reportedError);
    }

    if (agentDiagnosticsEnabled && screenshots) {
      updateData.screenshotsJson =
        typeof screenshots === "string"
          ? screenshots
          : JSON.stringify(screenshots);
    }

    const reportedLogs = executionLog ?? logs;
    if (agentDiagnosticsEnabled && reportedLogs) {
      updateData.logsJson =
        typeof reportedLogs === "string"
          ? reportedLogs
          : JSON.stringify(reportedLogs);
    }

    if (resumeData) {
      updateData.resumeDataJson =
        typeof resumeData === "string"
          ? resumeData
          : JSON.stringify(resumeData);
    }

    if (
      status === JOB_STATUSES.COMPLETED ||
      status === JOB_STATUSES.FAILED ||
      status === JOB_STATUSES.CANCELLED ||
      status === JOB_STATUSES.EXPIRED
    ) {
      updateData.completedAt = new Date();
    }

    if (status === JOB_STATUSES.RUNNING && !job.startedAt) {
      updateData.startedAt = new Date();
    }

    const changed = await prisma.localAgentJob.updateMany({
      where: {
        id: jobId,
        status: {
          notIn: [
            JOB_STATUSES.CANCELLED,
            JOB_STATUSES.COMPLETED,
            JOB_STATUSES.FAILED,
            JOB_STATUSES.EXPIRED,
          ],
        },
      },
      data: updateData,
    });
    if (changed.count !== 1) {
      return NextResponse.json(
        {
          success: false,
          error: "Job was closed while the agent was reporting status",
        },
        { status: 409 },
      );
    }
    const updatedJob = await prisma.localAgentJob.findUniqueOrThrow({
      where: { id: jobId },
    });

    // If job completed, update FbrConnection as well
    if (status === JOB_STATUSES.COMPLETED) {
      if (job.filingDraftId) {
        await prisma.fbrConnection.updateMany({
          where: {
            filingDraftId: job.filingDraftId,
            userId: device.userId,
          },
          data: {
            status:
              job.jobType === "tax_dry_run"
                ? "DRY_RUN_COMPLETED"
                : "FILING_COMPLETED",
            completedAt: new Date(),
            message: `Job ${job.jobType} completed`,
            errorMessage: null,
            lastHeartbeat: new Date(),
          },
        });
      }
      if (job.salesTaxFilingId) {
        const isDryRunDone =
          job.jobType === JOB_TYPES.SALES_TAX_DRY_RUN ||
          job.jobType === JOB_TYPES.SRB_DRY_RUN;
        await prisma.fbrConnection.updateMany({
          where: {
            salesTaxFilingId: job.salesTaxFilingId,
            userId: device.userId,
          },
          data: {
            status: isDryRunDone ? "DRY_RUN_COMPLETED" : "FILING_COMPLETED",
            completedAt: new Date(),
            message: `Job ${job.jobType} completed`,
            errorMessage: null,
            lastHeartbeat: new Date(),
          },
        });
        if (
          (job.jobType === JOB_TYPES.SALES_TAX_ASSISTED_FILING ||
            job.jobType === JOB_TYPES.SRB_ASSISTED_FILING) &&
          resultObject?.submitted === true
        ) {
          const refNo =
            typeof resultObject?.srbReferenceNo === "string"
              ? resultObject.srbReferenceNo.trim().slice(0, 80)
              : typeof resultObject?.fbrReferenceNo === "string"
                ? resultObject.fbrReferenceNo.trim().slice(0, 80)
                : null;
          await prisma.salesTaxFiling.updateMany({
            where: {
              id: job.salesTaxFilingId,
              userId: device.userId,
            },
            data: {
              status: "SUBMITTED",
              filedAt: new Date(),
              ...(refNo ? { fbrReferenceNo: refNo } : {}),
            },
          });
        }
      }
    }

    if (status === JOB_STATUSES.FAILED) {
      if (job.filingDraftId) {
        await prisma.fbrConnection.updateMany({
          where: {
            filingDraftId: job.filingDraftId,
            userId: device.userId,
          },
          data: {
            status: "FAILED",
            errorMessage: updateData.errorMessage || "Job failed",
            lastHeartbeat: new Date(),
          },
        });
      }
      if (job.salesTaxFilingId) {
        await prisma.fbrConnection.updateMany({
          where: {
            salesTaxFilingId: job.salesTaxFilingId,
            userId: device.userId,
          },
          data: {
            status: "FAILED",
            errorMessage: updateData.errorMessage || "Job failed",
            lastHeartbeat: new Date(),
          },
        });
      }
    }

    // Audit
    await prisma.taxAuditEvent.create({
      data: {
        userId: device.userId,
        filingDraftId: job.filingDraftId,
        salesTaxFilingId: job.salesTaxFilingId,
        jobId: job.id,
        deviceId: device.id,
        eventType: `JOB_${status.toUpperCase()}`,
        eventDataJson: JSON.stringify({
          jobType: job.jobType,
          jobScope: job.jobScope,
          pauseAction: updateData.pauseAction,
          hasResult: !!result,
          hasError: !!reportedError,
        }),
      },
    });

    // Update device last seen
    await prisma.trustedDevice.update({
      where: { id: device.id },
      data: { lastSeenAt: new Date() },
    });

    return NextResponse.json({
      success: true,
      ok: true,
      job: {
        id: updatedJob.id,
        status: updatedJob.status,
        pauseAction: updatedJob.pauseAction,
        pauseMessage: updatedJob.pauseMessage,
        completedAt: updatedJob.completedAt?.toISOString() || null,
      },
    });
  } catch (error) {
    console.error("Error updating job status:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update job status" },
      { status: 500 },
    );
  }
}
