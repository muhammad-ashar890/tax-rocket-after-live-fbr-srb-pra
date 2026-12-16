import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { SALES_TAX_ENABLED } from "@/lib/feature-flags";
import { hashToken, JOB_STATUSES, JOB_TYPES } from "@/lib/tax/fbr-desktop";

/**
 * POST /api/local-agent/jobs/next
 * Electron agent polls for next job
 * Body: { deviceToken, filingDraftId? }
 *
 * Returns next job if available, or null if none
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}) as any);
    const authHeader = req.headers.get("authorization") || "";
    const bearerToken = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : "";
    const deviceToken =
      (body as any)?.deviceToken ||
      (body as any)?.deviceAuthToken ||
      bearerToken;
    const { filingDraftId, salesTaxFilingId, fbrWindowOpen } = body as any;

    // Sales Tax module gate — see lib/feature-flags.ts. A sales-tax session
    // poll is refused while the module is off; the income-tax (filingDraftId)
    // path below is unaffected.
    if (salesTaxFilingId && !SALES_TAX_ENABLED) {
      return NextResponse.json(
        { success: false, ok: false, error: "Not found" },
        { status: 404 },
      );
    }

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

    const isSrbDevice = device.partitionKey.startsWith("srb-portal-");
    // Old SRB agents reported the worker polling lock as a live portal session.
    // Require the new agent's current-probe protocol; otherwise fail closed.
    const fbrConnected = isSrbDevice && (body as any)?.srbAuthCheckVersion !== 1
      ? false
      : (body as any)?.fbrConnected;
    // Sales Tax module gate — see lib/feature-flags.ts. While the module is
    // off, no sales-tax job type (FBR goods or SRB) may be handed to any
    // device; income-tax job types are unaffected.
    const allowedJobTypesFilter = !SALES_TAX_ENABLED
      ? isSrbDevice
        ? { in: [] as string[] }
        : {
            notIn: [
              JOB_TYPES.SRB_DRY_RUN,
              JOB_TYPES.SRB_ASSISTED_FILING,
              JOB_TYPES.SALES_TAX_DRY_RUN,
              JOB_TYPES.SALES_TAX_ASSISTED_FILING,
            ],
          }
      : isSrbDevice
        ? { in: [JOB_TYPES.SRB_DRY_RUN, JOB_TYPES.SRB_ASSISTED_FILING] }
        : { notIn: [JOB_TYPES.SRB_DRY_RUN, JOB_TYPES.SRB_ASSISTED_FILING] };

    const shouldClearStaleFbr =
      fbrConnected === false && Boolean(device.localFbrConnectedAt);
    const shouldHealConnectedFbr =
      fbrConnected === true && !device.localFbrConnectedAt;

    // Update last seen (and clear stale localFbrConnectedAt whenever the
    // running desktop agent reports that no portal window is open/live,
    // or restore it if the agent polls with an active live portal session).
    await prisma.trustedDevice.update({
      where: { id: device.id },
      data: {
        lastSeenAt: new Date(),
        ...(shouldClearStaleFbr ? { localFbrConnectedAt: null } : {}),
        ...(shouldHealConnectedFbr ? { localFbrConnectedAt: new Date() } : {}),
      },
    });
    if (shouldHealConnectedFbr) {
      try {
        await prisma.fbrConnection?.updateMany?.({
          where: {
            userId: device.userId,
            status: { in: ["WAITING_FOR_AGENT", "NOT_STARTED"] },
            ...(isSrbDevice
              ? { salesTaxFiling: { authority: "SRB" } }
              : {}),
            ...(filingDraftId ? { filingDraftId } : {}),
            ...(salesTaxFilingId ? { salesTaxFilingId } : {}),
          },
          data: {
            status: "AGENT_CONNECTED",
            message: isSrbDevice
              ? "Trusted Desktop Agent connected to e-SRB"
              : "Trusted Desktop Agent connected",
            lastHeartbeat: new Date(),
          },
        });
      } catch {
        // Optional connection sync.
      }
      try {
        await prisma.taxAuditEvent?.create?.({
          data: {
            userId: device.userId,
            filingDraftId: filingDraftId || null,
            salesTaxFilingId: salesTaxFilingId || null,
            deviceId: device.id,
            eventType: "DEVICE_READY",
            eventDataJson: JSON.stringify({
              partitionKey: device.partitionKey,
              reason: "heartbeat_fbr_live",
              fbrWindowOpen: true,
              ...(isSrbDevice ? { srbAuthCheckVersion: 1 } : {}),
            }),
          },
        });
      } catch {
        // Optional audit event.
      }
    }
    if (fbrConnected === false) {
      const windowOpen = fbrWindowOpen === true;
      try {
        await prisma.fbrConnection?.updateMany?.({
          where: {
            userId: device.userId,
            status: { in: ["WAITING_FOR_AGENT", "AGENT_CONNECTED"] },
            ...(isSrbDevice
              ? { salesTaxFiling: { authority: "SRB" } }
              : {}),
            ...(filingDraftId ? { filingDraftId } : {}),
            ...(salesTaxFilingId ? { salesTaxFilingId } : {}),
          },
          data: {
            status: "WAITING_FOR_AGENT",
            message: windowOpen
              ? isSrbDevice
                ? "e-SRB window is open. Sign in to e.srb.gos.pk in that window to continue."
                : "FBR IRIS window is open. Sign in to FBR in that window to continue."
              : isSrbDevice
                ? "e-SRB window closed or disconnected. Reconnect securely to open e.srb.gos.pk."
                : "FBR window closed or disconnected. Reconnect securely to open FBR.",
            lastHeartbeat: new Date(),
          },
        });
      } catch {
        // Optional connection cleanup.
      }
      if (typeof fbrWindowOpen === "boolean") {
        try {
          const desiredEvent = windowOpen
            ? "DEVICE_FBR_WINDOW_OPEN"
            : "DEVICE_FBR_DISCONNECTED";
          const latestWindowEvent =
            await prisma.taxAuditEvent?.findFirst?.({
              where: {
                deviceId: device.id,
                eventType: {
                  in: [
                    "DEVICE_READY",
                    "DEVICE_FBR_WINDOW_OPEN",
                    "DEVICE_FBR_DISCONNECTED",
                    "DEVICE_REGISTERED",
                  ],
                },
              },
              orderBy: [{ createdAt: "desc" }, { id: "desc" }],
              select: { eventType: true },
            });
          if (latestWindowEvent?.eventType !== desiredEvent) {
            await prisma.taxAuditEvent?.create?.({
              data: {
                userId: device.userId,
                filingDraftId: filingDraftId || null,
                salesTaxFilingId: salesTaxFilingId || null,
                deviceId: device.id,
                eventType: desiredEvent,
                eventDataJson: JSON.stringify({
                  partitionKey: device.partitionKey,
                  reason: windowOpen ? "heartbeat_window_open" : "heartbeat_window_closed",
                  fbrWindowOpen: windowOpen,
                }),
              },
            });
          }
        } catch {
          // Optional audit transition event.
        }
      }
    }

    // Find next job
    // Priority: jobs assigned to this device in created/offered status, then unassigned jobs for user's waiting drafts
    let job = null;

    // 1. Jobs already offered to this device.
    // Do NOT claim awaiting_user_action — that status means the human
    // must Resume in the web app first. Re-claiming it restarts the
    // assisted flow from phase "start" and loops on password_reset.
    const jobInclude = {
      filingDraft: { select: { id: true, taxYear: true, filerType: true } },
      salesTaxFiling: {
        select: {
          id: true,
          authority: true,
          periodYear: true,
          periodMonth: true,
          status: true,
          business: { select: { businessName: true, registrationNo: true } },
        },
      },
    } as const;

    job = await prisma.localAgentJob.findFirst({
      where: {
        trustedDeviceId: device.id,
        jobType: allowedJobTypesFilter,
        status: {
          in: [JOB_STATUSES.CREATED, JOB_STATUSES.OFFERED_TO_DEVICE],
        },
      },
      orderBy: { createdAt: "asc" },
      include: jobInclude,
    });

    // 2. If no job offered, find unassigned jobs for this user's drafts or Sales Tax filings
    if (!job) {
      const whereClause: any = {
        userId: device.userId,
        trustedDeviceId: null,
        jobType: allowedJobTypesFilter,
        status: JOB_STATUSES.CREATED,
      };

      if (filingDraftId) {
        whereClause.filingDraftId = filingDraftId;
      }
      if (salesTaxFilingId) {
        whereClause.salesTaxFilingId = salesTaxFilingId;
      }

      job = await prisma.localAgentJob.findFirst({
        where: whereClause,
        orderBy: { createdAt: "asc" },
        include: jobInclude,
      });

      // If found unassigned job, assign it to this device
      if (job) {
        job = await prisma.localAgentJob.update({
          where: { id: job.id },
          data: {
            trustedDeviceId: device.id,
            status: JOB_STATUSES.OFFERED_TO_DEVICE,
          },
          include: jobInclude,
        });
      }
    }

    // 3. If still no job, check if there are filing drafts waiting for agent that need a job created
    // This is auto-creation for dry_run if FbrConnection is WAITING_FOR_AGENT or AGENT_CONNECTED
    if (!job) {
      const waitingConnections = await prisma.fbrConnection.findMany({
        where: {
          userId: device.userId,
          status: { in: ["WAITING_FOR_AGENT", "AGENT_CONNECTED"] },
          ...(filingDraftId ? { filingDraftId } : {}),
        },
        include: {
          filingDraft: { select: { id: true, taxYear: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 1,
      });

      // For now, don't auto-create jobs - jobs must be created via UI action (queue dry run)
      // This prevents accidental filing
    }

    if (!job) {
      return NextResponse.json({
        success: true,
        ok: true,
        job: null,
        message: "No jobs available",
      });
    }

    // Parse payload
    let payload: any = {};
    try {
      payload = JSON.parse(job.payloadJson);
    } catch {}

    return NextResponse.json({
      success: true,
      ok: true,
      job: {
        id: job.id,
        publicId: job.id,
        type: job.jobType,
        jobType: job.jobType,
        jobScope: job.jobScope,
        status: job.status,
        filingDraftId: job.filingDraftId,
        filingDraft: job.filingDraft,
        salesTaxFilingId: job.salesTaxFilingId,
        salesTaxFiling: job.salesTaxFiling,
        payload,
        pauseAction: job.pauseAction,
        pauseMessage: job.pauseMessage,
        createdAt: job.createdAt.toISOString(),
      },
    });
  } catch (error) {
    console.error("Error fetching next job:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch job" },
      { status: 500 },
    );
  }
}
