"use server";

import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth/next";

import { createNotification } from "@/app/actions/notifications";
import { authOptions } from "@/lib/auth";
import { SALES_TAX_ENABLED } from "@/lib/feature-flags";
import { prisma } from "@/lib/prisma";
import { loadSalesTaxFbrContext } from "@/lib/sales-tax/fbr-server-loader";
import type { SalesTaxFbrReadiness } from "@/lib/sales-tax/fbr-portal-map";
import type {
  SalesTaxFbrJobPayload,
  SalesTaxStr7PortalLine,
} from "@/lib/sales-tax/fbr-portal-types";
import { buildSalesTaxStr10Workbook } from "@/lib/sales-tax/fbr-xlsx-export";
import {
  buildStr10AnnualRollup,
  type Str10AnnualRollup,
  type Str10MonthlyFilingInput,
  type Str10TurnoverAdjustments,
} from "@/lib/sales-tax/str10";
import { isLiveFilingEnabledByDeployment } from "@/lib/tax/fbr-agent-config";
import {
  isSalesTaxJobType,
  JOB_SCOPES,
  JOB_STATUSES,
  JOB_TYPES,
} from "@/lib/tax/fbr-desktop";
import { getNextFbrPilotPhase } from "@/lib/tax/fbr-job-resume";

export interface SalesTaxFbrConnectionView {
  id: string;
  status: string;
  agentId: string | null;
  message: string | null;
  errorMessage: string | null;
  lastHeartbeat: string | null;
  startedAt: string | null;
  completedAt: string | null;
}

export interface SalesTaxJobLogEntry {
  step?: string;
  label?: string;
  detail?: string;
}

export interface SalesTaxJobView {
  id: string;
  jobType: string;
  status: string;
  pauseAction: string | null;
  pauseMessage: string | null;
  errorMessage: string | null;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  resultSummary: Record<string, unknown> | null;
  logs: SalesTaxJobLogEntry[];
}

export interface SalesTaxDeviceView {
  id: string;
  deviceName: string | null;
  partitionKey: string;
  status: string;
  localFbrConnectedAt: string | null;
  lastSeenAt: string | null;
  createdAt: string;
}

export interface SalesTaxFbrConnectState {
  filingId: string;
  status: string;
  filedAt: string | null;
  fbrReferenceNo: string | null;
  businessName: string;
  registrationNo: string;
  periodLabel: string;
  packetFingerprint: string;
  readiness: SalesTaxFbrReadiness;
  str7Lines: SalesTaxStr7PortalLine[];
  totals: {
    outputTaxPaisa: number;
    inputTaxPaisa: number;
    furtherTaxPaisa: number;
    balancePayablePaisa: number;
    carryForwardPaisa: number;
    refundClaimedPaisa: number;
  };
  dsiAvailable: boolean;
  dpiAvailable: boolean;
  connection: SalesTaxFbrConnectionView | null;
  jobs: SalesTaxJobView[];
  devices: SalesTaxDeviceView[];
  fbrWindowOpen: boolean;
  liveFilingEnabled: boolean;
}

const ACTIVE_JOB_STATUSES = [
  JOB_STATUSES.CREATED,
  JOB_STATUSES.OFFERED_TO_DEVICE,
  JOB_STATUSES.ACCEPTED_BY_DEVICE,
  JOB_STATUSES.RUNNING,
  JOB_STATUSES.AWAITING_USER_ACTION,
];

async function requireUserId(): Promise<string> {
  // Sales Tax module gate — see lib/feature-flags.ts.
  if (!SALES_TAX_ENABLED) throw new Error("Not available");
  const session = await getServerSession(authOptions);
  const email = session?.user?.email;
  if (!email) throw new Error("Unauthorized");
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });
  if (!user) throw new Error("User profile not found");
  return user.id;
}

function serializeConnection(row: {
  id: string;
  status: string;
  agentId: string | null;
  message: string | null;
  errorMessage: string | null;
  lastHeartbeat: Date | null;
  startedAt: Date | null;
  completedAt: Date | null;
}): SalesTaxFbrConnectionView {
  return {
    id: row.id,
    status: row.status,
    agentId: row.agentId,
    message: row.message,
    errorMessage: row.errorMessage,
    lastHeartbeat: row.lastHeartbeat?.toISOString() ?? null,
    startedAt: row.startedAt?.toISOString() ?? null,
    completedAt: row.completedAt?.toISOString() ?? null,
  };
}

function safeJsonParse(raw: string | null | undefined): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function safeJsonLogsParse(raw: string | null | undefined): SalesTaxJobLogEntry[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item === "object")
      .map((item: Record<string, unknown>) => ({
        step: typeof item.step === "string" ? item.step : undefined,
        label: typeof item.label === "string" ? item.label : undefined,
        detail: typeof item.detail === "string" ? item.detail : undefined,
      }));
  } catch {
    return [];
  }
}

export async function getSalesTaxFbrConnectStateAction(filingId: string) {
  try {
    const userId = await requireUserId();
    const ctx = await loadSalesTaxFbrContext(userId, filingId);
    if (!ctx) {
      return { success: false as const, error: "Sales tax filing not found." };
    }

    const [connection, jobs, devices] = await Promise.all([
      prisma.fbrConnection.findUnique({
        where: { salesTaxFilingId: ctx.filing.id },
      }),
      prisma.localAgentJob.findMany({
        where: { salesTaxFilingId: ctx.filing.id, userId },
        orderBy: { createdAt: "desc" },
        take: 10,
        select: {
          id: true,
          jobType: true,
          status: true,
          pauseAction: true,
          pauseMessage: true,
          errorMessage: true,
          createdAt: true,
          startedAt: true,
          completedAt: true,
          resultJson: true,
          logsJson: true,
        },
      }),
      prisma.trustedDevice.findMany({
        where: { userId },
        orderBy: { lastSeenAt: "desc" },
        take: 5,
        select: {
          id: true,
          deviceName: true,
          partitionKey: true,
          status: true,
          localFbrConnectedAt: true,
          lastSeenAt: true,
          createdAt: true,
        },
      }),
    ]);

    const activeDevice = devices.find(
      (d) => d.status === "ACTIVE" && Boolean(d.lastSeenAt),
    );
    let fbrWindowOpen = Boolean(activeDevice?.localFbrConnectedAt);
    if (activeDevice && !fbrWindowOpen) {
      try {
        const latestWindowEvent = await prisma.taxAuditEvent.findFirst({
          where: {
            deviceId: activeDevice.id,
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
        fbrWindowOpen =
          latestWindowEvent?.eventType === "DEVICE_FBR_WINDOW_OPEN" ||
          latestWindowEvent?.eventType === "DEVICE_READY";
      } catch {
        // Optional lookup fallback
      }
    }

    const state: SalesTaxFbrConnectState = {
      filingId: ctx.filing.id,
      status: ctx.filing.status,
      filedAt: ctx.filing.filedAt?.toISOString() ?? null,
      fbrReferenceNo: ctx.filing.fbrReferenceNo,
      businessName: ctx.business.businessName,
      registrationNo: ctx.business.registrationNo,
      periodLabel: ctx.portalMap.periodLabel,
      packetFingerprint: ctx.fingerprint,
      readiness: ctx.readiness,
      str7Lines: ctx.portalMap.str7Lines,
      totals: ctx.portalMap.totals,
      dsiAvailable: ctx.portalMap.annexC.length > 0,
      dpiAvailable: ctx.portalMap.annexA.length > 0,
      connection: connection ? serializeConnection(connection) : null,
      jobs: jobs.map((j) => ({
        id: j.id,
        jobType: j.jobType,
        status: j.status,
        pauseAction: j.pauseAction,
        pauseMessage: j.pauseMessage,
        errorMessage: j.errorMessage,
        createdAt: j.createdAt.toISOString(),
        startedAt: j.startedAt?.toISOString() ?? null,
        completedAt: j.completedAt?.toISOString() ?? null,
        resultSummary: safeJsonParse(j.resultJson),
        logs: safeJsonLogsParse(j.logsJson),
      })),
      devices: devices.map((d) => ({
        id: d.id,
        deviceName: d.deviceName,
        partitionKey: d.partitionKey,
        status: d.status,
        localFbrConnectedAt: d.localFbrConnectedAt?.toISOString() ?? null,
        lastSeenAt: d.lastSeenAt?.toISOString() ?? null,
        createdAt: d.createdAt.toISOString(),
      })),
      fbrWindowOpen,
      liveFilingEnabled: isLiveFilingEnabledByDeployment(),
    };

    return { success: true as const, state };
  } catch (error) {
    console.error("Error loading Sales Tax FBR Connect state:", error);
    return {
      success: false as const,
      error: "Could not load FBR Connect state.",
    };
  }
}

export async function startSalesTaxFbrConnectionAction(
  filingId: string,
  options?: { rule14Confirmed?: boolean },
) {
  try {
    const userId = await requireUserId();
    const ctx = await loadSalesTaxFbrContext(userId, filingId);
    if (!ctx) {
      return { success: false as const, error: "Sales tax filing not found." };
    }
    if (!ctx.readiness.ready) {
      return {
        success: false as const,
        error: ctx.readiness.blockers[0] || "Return is not approved yet.",
      };
    }
    if (ctx.readiness.rule14ThreeRequired && options?.rule14Confirmed !== true) {
      return {
        success: false as const,
        error:
          "Confirm Commissioner Inland Revenue permission under Rule 14(3) (required when filing more than 6 months after the due date).",
      };
    }

    const freshDevice = await prisma.trustedDevice.findFirst({
      where: {
        userId,
        status: "ACTIVE",
        localFbrConnectedAt: { not: null },
        lastSeenAt: { gt: new Date(Date.now() - 25_000) },
      },
      orderBy: { lastSeenAt: "desc" },
    });

    const status = freshDevice ? "AGENT_CONNECTED" : "WAITING_FOR_AGENT";
    const message = freshDevice
      ? `TR Filing Agent connected (${freshDevice.partitionKey})`
      : "Waiting for TR Filing Agent to connect to IRIS...";

    const conn = await prisma.fbrConnection.upsert({
      where: { salesTaxFilingId: ctx.filing.id },
      update: {
        status,
        agentId: freshDevice?.id ?? null,
        partitionKey: freshDevice?.partitionKey ?? null,
        deviceId: freshDevice?.id ?? null,
        message,
        errorMessage: null,
        lastHeartbeat: new Date(),
      },
      create: {
        userId,
        salesTaxFilingId: ctx.filing.id,
        status,
        agentId: freshDevice?.id ?? null,
        partitionKey: freshDevice?.partitionKey ?? null,
        deviceId: freshDevice?.id ?? null,
        message,
        startedAt: new Date(),
        lastHeartbeat: new Date(),
      },
    });

    await prisma.taxAuditEvent.create({
      data: {
        userId,
        salesTaxFilingId: ctx.filing.id,
        deviceId: freshDevice?.id ?? null,
        eventType: "FBR_CONNECTION_STARTED",
        eventDataJson: JSON.stringify({
          jobScope: JOB_SCOPES.SALES_TAX,
          periodLabel: ctx.portalMap.periodLabel,
          status,
        }),
      },
    });

    revalidatePath(`/tax/sales-tax/${ctx.filing.id}`);
    return { success: true as const, connection: serializeConnection(conn) };
  } catch (error) {
    console.error("Error starting Sales Tax FBR connection:", error);
    return {
      success: false as const,
      error: "Could not start FBR connection.",
    };
  }
}

async function queueSalesTaxJob(
  filingId: string,
  jobType:
    | typeof JOB_TYPES.SALES_TAX_DRY_RUN
    | typeof JOB_TYPES.SALES_TAX_ASSISTED_FILING,
  options?: { rule14Confirmed?: boolean },
) {
  const userId = await requireUserId();
  const ctx = await loadSalesTaxFbrContext(userId, filingId);
  if (!ctx) {
    return { success: false as const, error: "Sales tax filing not found." };
  }
  if (!ctx.readiness.ready) {
    return {
      success: false as const,
      error:
        ctx.readiness.blockers[0] ||
        "Approve this return before queueing an FBR job.",
    };
  }
  if (ctx.readiness.rule14ThreeRequired && options?.rule14Confirmed !== true) {
    return {
      success: false as const,
      error:
        "Confirm Commissioner Inland Revenue permission under Rule 14(3) before queueing an IRIS job.",
    };
  }

  const existingRunning = await prisma.localAgentJob.findFirst({
    where: {
      salesTaxFilingId: ctx.filing.id,
      userId,
      status: { in: ACTIVE_JOB_STATUSES },
    },
  });
  if (existingRunning) {
    return {
      success: false as const,
      error: `A ${existingRunning.jobType} job is already ${existingRunning.status}. Cancel or finish it first.`,
    };
  }

  const payload: SalesTaxFbrJobPayload = {
    jobScope: "SALES_TAX",
    salesTaxFilingId: ctx.filing.id,
    periodYear: ctx.period.year,
    periodMonth: ctx.period.month,
    registrationNo: ctx.business.registrationNo,
    packetFingerprint: ctx.fingerprint,
    dryRun: jobType === JOB_TYPES.SALES_TAX_DRY_RUN,
    requiresHumanConfirmation: true,
    livePilotState: {
      phase: "start",
      confirmations: [],
    },
  };

  const job = await prisma.localAgentJob.create({
    data: {
      userId,
      salesTaxFilingId: ctx.filing.id,
      jobScope: JOB_SCOPES.SALES_TAX,
      jobType,
      status: JOB_STATUSES.CREATED,
      payloadJson: JSON.stringify(payload),
      expiresAt: new Date(Date.now() + 2 * 60 * 60 * 1000),
    },
  });

  const connStatus =
    jobType === JOB_TYPES.SALES_TAX_DRY_RUN
      ? "DRY_RUN_QUEUED"
      : "FILING_QUEUED";

  await prisma.fbrConnection.upsert({
    where: { salesTaxFilingId: ctx.filing.id },
    update: {
      status: connStatus,
      message: `${jobType === JOB_TYPES.SALES_TAX_DRY_RUN ? "Dry run" : "Assisted STR-7 filing"} queued for ${ctx.portalMap.periodLabel}`,
      errorMessage: null,
      lastHeartbeat: new Date(),
    },
    create: {
      userId,
      salesTaxFilingId: ctx.filing.id,
      status: connStatus,
      message: `${jobType === JOB_TYPES.SALES_TAX_DRY_RUN ? "Dry run" : "Assisted STR-7 filing"} queued for ${ctx.portalMap.periodLabel}`,
      startedAt: new Date(),
      lastHeartbeat: new Date(),
    },
  });

  await prisma.taxAuditEvent.create({
    data: {
      userId,
      salesTaxFilingId: ctx.filing.id,
      jobId: job.id,
      eventType:
        jobType === JOB_TYPES.SALES_TAX_DRY_RUN
          ? "SALES_TAX_DRY_RUN_QUEUED"
          : "SALES_TAX_FILING_QUEUED",
      eventDataJson: JSON.stringify({
        periodLabel: ctx.portalMap.periodLabel,
        packetFingerprint: ctx.fingerprint,
      }),
    },
  });

  await createNotification({
    userId,
    type: "FBR_STATUS",
    title:
      jobType === JOB_TYPES.SALES_TAX_DRY_RUN
        ? "Sales Tax dry run queued"
        : "Sales Tax FBR filing queued",
    message: `${ctx.portalMap.periodLabel} (${ctx.business.businessName}) is queued for TR Filing Agent.`,
    link: `/tax/sales-tax/${ctx.filing.id}`,
  });

  revalidatePath(`/tax/sales-tax/${ctx.filing.id}`);
  return {
    success: true as const,
    job: {
      id: job.id,
      jobType: job.jobType,
      status: job.status,
    },
  };
}

export async function queueSalesTaxDryRunJobAction(
  filingId: string,
  options?: { rule14Confirmed?: boolean },
) {
  try {
    return await queueSalesTaxJob(
      filingId,
      JOB_TYPES.SALES_TAX_DRY_RUN,
      options,
    );
  } catch (error) {
    console.error("Error queueing Sales Tax dry run job:", error);
    return {
      success: false as const,
      error: "Could not queue Sales Tax dry run.",
    };
  }
}

export async function queueSalesTaxAssistedFilingJobAction(
  filingId: string,
  options?: { rule14Confirmed?: boolean },
) {
  try {
    return await queueSalesTaxJob(
      filingId,
      JOB_TYPES.SALES_TAX_ASSISTED_FILING,
      options,
    );
  } catch (error) {
    console.error("Error queueing Sales Tax assisted filing job:", error);
    return {
      success: false as const,
      error: "Could not queue Sales Tax assisted filing.",
    };
  }
}

export async function resumeSalesTaxJobAfterPauseAction(
  jobId: string,
  resumeData?: Record<string, unknown>,
) {
  try {
    const userId = await requireUserId();
    const job = await prisma.localAgentJob.findFirst({
      where: { id: String(jobId ?? ""), userId },
    });
    if (!job || !isSalesTaxJobType(job.jobType) || !job.salesTaxFilingId) {
      return { success: false as const, error: "Sales tax job not found." };
    }
    if (job.status !== JOB_STATUSES.AWAITING_USER_ACTION) {
      return {
        success: false as const,
        error: `Job is not awaiting action (status: ${job.status}).`,
      };
    }

    const payload = safeJsonParse(job.payloadJson) || {};
    const resultJson = safeJsonParse(job.resultJson) || {};
    const requiredAction = String(
      resultJson.requiredAction || job.pauseAction || "",
    ).toLowerCase();

    if (
      (requiredAction.includes("final_review") ||
        requiredAction.includes("final_submit")) &&
      resumeData?.finalSubmitConfirmed !== true
    ) {
      return {
        success: false as const,
        error:
          "Explicitly confirm final submission before resuming at the FBR submit gate.",
      };
    }

    if (
      requiredAction === "sales_tax_review_pause" &&
      (resumeData?.acknowledged !== true ||
        typeof resumeData?.acknowledgementText !== "string" ||
        !resumeData.acknowledgementText.trim())
    ) {
      return {
        success: false as const,
        error: "Tick the confirmation box before continuing.",
      };
    }

    const livePilotState =
      (payload.livePilotState as {
        phase?: string;
        confirmations?: unknown[];
      }) || {};
    const currentPhase = livePilotState.phase || "start";
    const nextPhase = getNextFbrPilotPhase(requiredAction, currentPhase);
    const existingConfirmations = Array.isArray(livePilotState.confirmations)
      ? livePilotState.confirmations
      : [];

    const updatedPayload = {
      ...payload,
      livePilotState: {
        phase: nextPhase,
        confirmations: [
          ...existingConfirmations,
          {
            action: requiredAction,
            confirmedAt: new Date().toISOString(),
            confirmedByUserId: userId,
            ...(typeof resumeData?.acknowledgementText === "string"
              ? {
                  acknowledgementText:
                    resumeData.acknowledgementText.slice(0, 1000),
                }
              : {}),
          },
        ],
      },
    };

    const updated = await prisma.localAgentJob.update({
      where: { id: job.id },
      data: {
        status: JOB_STATUSES.OFFERED_TO_DEVICE,
        payloadJson: JSON.stringify(updatedPayload),
        resumeDataJson: resumeData ? JSON.stringify(resumeData) : null,
        pauseAction: null,
        pauseMessage: null,
        resultJson: null,
        startedAt: null,
      },
    });

    await prisma.taxAuditEvent.create({
      data: {
        userId,
        salesTaxFilingId: job.salesTaxFilingId,
        jobId: job.id,
        eventType: "JOB_RESUMED_BY_USER",
        eventDataJson: JSON.stringify({
          previousPause: job.pauseAction,
          nextPhase,
        }),
      },
    });

    revalidatePath(`/tax/sales-tax/${job.salesTaxFilingId}`);
    return {
      success: true as const,
      job: { id: updated.id, status: updated.status },
    };
  } catch (error) {
    console.error("Error resuming Sales Tax job:", error);
    return {
      success: false as const,
      error: "Could not resume Sales Tax job.",
    };
  }
}

export async function cancelSalesTaxJobAction(jobId: string) {
  try {
    const userId = await requireUserId();
    const job = await prisma.localAgentJob.findFirst({
      where: { id: String(jobId ?? ""), userId },
    });
    if (!job || !isSalesTaxJobType(job.jobType) || !job.salesTaxFilingId) {
      return { success: false as const, error: "Sales tax job not found." };
    }
    if (!ACTIVE_JOB_STATUSES.includes(job.status as any)) {
      return {
        success: false as const,
        error: `Cannot cancel job in ${job.status} status.`,
      };
    }

    await prisma.localAgentJob.update({
      where: { id: job.id },
      data: {
        status: JOB_STATUSES.CANCELLED,
        completedAt: new Date(),
      },
    });

    await prisma.fbrConnection.updateMany({
      where: { salesTaxFilingId: job.salesTaxFilingId, userId },
      data: {
        status: "AGENT_CONNECTED",
        message: "Cancelled Sales Tax FBR job.",
        lastHeartbeat: new Date(),
      },
    });

    await prisma.taxAuditEvent.create({
      data: {
        userId,
        salesTaxFilingId: job.salesTaxFilingId,
        jobId: job.id,
        eventType: "JOB_CANCELLED",
        eventDataJson: JSON.stringify({ jobType: job.jobType }),
      },
    });

    revalidatePath(`/tax/sales-tax/${job.salesTaxFilingId}`);
    return { success: true as const };
  } catch (error) {
    console.error("Error cancelling Sales Tax job:", error);
    return { success: false as const, error: "Could not cancel job." };
  }
}

export async function markSalesTaxReturnFiledAction(
  filingId: string,
  fbrReferenceNo?: string,
  options?: { rule14Confirmed?: boolean },
) {
  try {
    const userId = await requireUserId();
    const ctx = await loadSalesTaxFbrContext(userId, filingId);
    if (!ctx) {
      return { success: false as const, error: "Sales tax filing not found." };
    }
    if (!ctx.readiness.ready) {
      return {
        success: false as const,
        error:
          ctx.readiness.blockers[0] ||
          "Approve your return estimate before marking it submitted.",
      };
    }
    if (ctx.readiness.rule14ThreeRequired && options?.rule14Confirmed !== true) {
      return {
        success: false as const,
        error:
          "Confirm Commissioner Inland Revenue permission under Rule 14(3) before marking this return submitted.",
      };
    }

    const cleanedRef =
      typeof fbrReferenceNo === "string" && fbrReferenceNo.trim().length > 0
        ? fbrReferenceNo.trim().slice(0, 80)
        : null;

    await prisma.salesTaxFiling.update({
      where: { id: ctx.filing.id },
      data: {
        status: "SUBMITTED",
        filedAt: new Date(),
        ...(cleanedRef ? { fbrReferenceNo: cleanedRef } : {}),
      },
    });

    await prisma.fbrConnection.upsert({
      where: { salesTaxFilingId: ctx.filing.id },
      update: {
        status: "FILING_COMPLETED",
        completedAt: new Date(),
        message: cleanedRef
          ? `Submitted to FBR IRIS (Ref: ${cleanedRef})`
          : "Marked submitted to FBR IRIS",
        lastHeartbeat: new Date(),
      },
      create: {
        userId,
        salesTaxFilingId: ctx.filing.id,
        status: "FILING_COMPLETED",
        completedAt: new Date(),
        startedAt: new Date(),
        message: cleanedRef
          ? `Submitted to FBR IRIS (Ref: ${cleanedRef})`
          : "Marked submitted to FBR IRIS",
      },
    });

    await prisma.taxAuditEvent.create({
      data: {
        userId,
        salesTaxFilingId: ctx.filing.id,
        eventType: "SALES_TAX_MARKED_SUBMITTED",
        eventDataJson: JSON.stringify({
          fbrReferenceNo: cleanedRef,
          packetFingerprint: ctx.fingerprint,
        }),
      },
    });

    revalidatePath("/tax/sales-tax");
    revalidatePath(`/tax/sales-tax/${ctx.filing.id}`);
    return { success: true as const };
  } catch (error) {
    console.error("Error marking Sales Tax return filed:", error);
    return {
      success: false as const,
      error: "Could not mark this return as submitted.",
    };
  }
}

export interface Str10BusinessOption {
  id: string;
  businessName: string;
  registrationNo: string;
}

export async function getSalesTaxStr10Action(input?: {
  businessId?: string;
  startYear?: number;
  adjustments?: Str10TurnoverAdjustments;
}): Promise<
  | {
      success: true;
      businesses: Str10BusinessOption[];
      selectedBusinessId: string | null;
      rollup: Str10AnnualRollup | null;
    }
  | { success: false; error: string }
> {
  try {
    const userId = await requireUserId();
    const businesses = await prisma.salesTaxProfile.findMany({
      where: { userId },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        businessName: true,
        registrationNo: true,
      },
    });
    if (businesses.length === 0) {
      return {
        success: true,
        businesses: [],
        selectedBusinessId: null,
        rollup: null,
      };
    }

    const chosen =
      businesses.find((b) => b.id === input?.businessId) ?? businesses[0];
    const startYear =
      typeof input?.startYear === "number" &&
      Number.isInteger(input.startYear) &&
      input.startYear >= 2020 &&
      input.startYear <= 2040
        ? input.startYear
        : 2026;

    const fyFilings = await prisma.salesTaxFiling.findMany({
      where: {
        userId,
        businessId: chosen.id,
        authority: "FBR",
        OR: [
          { periodYear: startYear, periodMonth: { gte: 7, lte: 12 } },
          { periodYear: startYear + 1, periodMonth: { gte: 1, lte: 6 } },
        ],
      },
      select: { id: true },
    });

    const monthlyFilings: Str10MonthlyFilingInput[] = [];
    for (const f of fyFilings) {
      const ctx = await loadSalesTaxFbrContext(userId, f.id);
      if (!ctx) continue;
      monthlyFilings.push({
        filingId: ctx.filing.id,
        period: ctx.period,
        status: ctx.filing.status,
        fbrReferenceNo: ctx.filing.fbrReferenceNo,
        canEstimate: ctx.result.canEstimate,
        lines: ctx.result.lines,
      });
    }

    const rollup = buildStr10AnnualRollup({
      businessName: chosen.businessName,
      registrationNo: chosen.registrationNo,
      startYear,
      monthlyFilings,
      annualAdjustments: input?.adjustments,
    });

    return {
      success: true,
      businesses,
      selectedBusinessId: chosen.id,
      rollup,
    };
  } catch (error) {
    console.error("Error computing STR-10 annual rollup:", error);
    return {
      success: false,
      error: "Could not compute STR-10 annual rollup.",
    };
  }
}

export async function exportSalesTaxStr10ExcelAction(input: {
  businessId: string;
  startYear: number;
  adjustments?: Str10TurnoverAdjustments;
}): Promise<
  | { success: true; fileName: string; base64: string }
  | { success: false; error: string }
> {
  try {
    const res = await getSalesTaxStr10Action({
      businessId: input.businessId,
      startYear: input.startYear,
      adjustments: input.adjustments,
    });
    if (res.success === false) {
      return {
        success: false as const,
        error: res.error,
      };
    }
    if (!res.rollup) {
      return {
        success: false as const,
        error: "No business found for STR-10 export.",
      };
    }

    const bytes = await buildSalesTaxStr10Workbook(res.rollup);
    const safeStrn = (res.rollup.registrationNo.replace(/\D/g, "") || "STRN").slice(0, 20);
    return {
      success: true,
      fileName: `STR-10-${safeStrn}-FY${res.rollup.startYear}-${String(res.rollup.endYear).slice(-2)}.xlsx`,
      base64: Buffer.from(bytes).toString("base64"),
    };
  } catch (error) {
    console.error("Error exporting STR-10 Excel workbook:", error);
    return {
      success: false,
      error: "Could not generate STR-10 Excel workbook.",
    };
  }
}
