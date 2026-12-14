/**
 * Server-side loader that computes an authoritative SRB (Sindh Services,
 * FORM SST-03 / SST-03A) filing context directly from Prisma.
 *
 * Strictly isolated from FBR (`authority: "FBR"`) and Income Tax (`FilingDraft`).
 * Never re-exported from `lib/sales-tax/srb/index.ts` because client components
 * import that barrel.
 */

import { prisma } from "@/lib/prisma";
import { todayInPakistan } from "../dates";
import {
  parseSrbDueDateProfileConfirmation,
  type SrbDueDateProfile,
} from "../rules/srb-services";
import type { TaxPeriod } from "../types";
import { computeSrbPreviousMonthCarryForward, previousTaxPeriod } from "./continuity";
import { parseStoredSrbEntries } from "./state";
import { parseStoredSrbFigures } from "./figures";
import type { SrbPortalMap, SrbPortalReadiness } from "./portal-map";
import {
  buildSrbMonthState,
  SRB_UPLOAD_KIND,
  type SrbEntryKind,
  type SrbFilingMeta,
  type SrbMonthState,
} from "./state";
import type { SrbPurchaseEntry, SrbSaleEntry, SrbSubmittedSnapshot } from "./types";

export interface SalesTaxSrbContext {
  filing: {
    id: string;
    userId: string;
    businessId: string;
    authority: "SRB";
    periodYear: number;
    periodMonth: number;
    status: string;
    approvedAt: Date | null;
    filedAt: Date | null;
    fbrReferenceNo: string | null;
  };
  business: {
    id: string;
    businessName: string;
    registrationNo: string;
  };
  period: TaxPeriod;
  state: SrbMonthState;
  fingerprint: string;
  portalMap: SrbPortalMap;
  readiness: SrbPortalReadiness;
}

export async function loadSrbDueDateProfiles(
  userId: string,
  filingIds: readonly string[],
): Promise<Map<string, SrbDueDateProfile | undefined>> {
  const ids = Array.from(new Set(filingIds.map((id) => String(id ?? "")).filter(Boolean)));
  const profiles = new Map<string, SrbDueDateProfile | undefined>();
  if (ids.length === 0) return profiles;

  const events = await prisma.taxAuditEvent.findMany({
    where: {
      salesTaxFilingId: { in: ids },
      userId,
      eventType: "SRB_DUE_DATE_PROFILE_REPORTED",
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { salesTaxFilingId: true, eventDataJson: true },
  });
  for (const event of events) {
    const filingId = event.salesTaxFilingId;
    if (!filingId || profiles.has(filingId)) continue;
    try {
      profiles.set(
        filingId,
        event.eventDataJson
          ? parseSrbDueDateProfileConfirmation(JSON.parse(event.eventDataJson)) ?? undefined
          : undefined,
      );
    } catch {
      profiles.set(filingId, undefined);
    }
  }
  return profiles;
}

export async function loadSrbDueDateProfile(
  userId: string,
  filingId: string,
): Promise<SrbDueDateProfile | undefined> {
  return (await loadSrbDueDateProfiles(userId, [filingId])).get(filingId);
}

export async function loadSalesTaxSrbContext(
  userId: string,
  filingId: string,
): Promise<SalesTaxSrbContext | null> {
  const filing = await prisma.salesTaxFiling.findFirst({
    where: {
      id: String(filingId ?? ""),
      userId,
      authority: "SRB",
    },
    include: {
      business: true,
      uploads: {
        select: {
          kind: true,
          grid: true,
        },
      },
    },
  });
  if (!filing || !filing.business) return null;

  const period: TaxPeriod = {
    year: filing.periodYear,
    month: filing.periodMonth,
  };
  const currentFigures = parseStoredSrbFigures(filing.figures);

  const prevPeriod = previousTaxPeriod(period);
  const prev = await prisma.salesTaxFiling.findUnique({
    where: {
      businessId_authority_periodYear_periodMonth: {
        businessId: filing.business.id,
        authority: "SRB",
        periodYear: prevPeriod.year,
        periodMonth: prevPeriod.month,
      },
    },
    select: {
      status: true,
      periodYear: true,
      periodMonth: true,
      figures: true,
      uploads: { select: { kind: true, grid: true } },
    },
  });

  const prevContext = prev
    ? {
        period: { year: prev.periodYear, month: prev.periodMonth },
        status: prev.status,
        sales: parseStoredSrbEntries<SrbSaleEntry>(
          prev.uploads.find((row) => row.kind === SRB_UPLOAD_KIND.SALES)?.grid,
        ),
        purchases: parseStoredSrbEntries<SrbPurchaseEntry>(
          prev.uploads.find((row) => row.kind === SRB_UPLOAD_KIND.PURCHASES)?.grid,
        ),
        figures: parseStoredSrbFigures(prev.figures),
      }
    : null;

  const continuity = computeSrbPreviousMonthCarryForward({
    currentPeriod: period,
    currentFigures,
    previousFiling: prevContext,
  });

  let psidNo: string | null = null;
  let cprMain: string | null = null;
  let cprWithholdingS1: string | null = null;
  let paymentDate: string | null = null;
  let notes: string | null = null;
  let srbReferenceNo: string | null = null;
  let submittedSnapshot: SrbSubmittedSnapshot | null = null;

  const [lastFiledEvent, lastPaymentEvent, dueDateProfile] = await Promise.all([
    prisma.taxAuditEvent.findFirst({
      where: {
        salesTaxFilingId: filing.id,
        userId: filing.userId,
        eventType: { in: ["SRB_RETURN_FILED", "SRB_RETURN_SUBMISSION_REPORTED"] },
      },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true, eventDataJson: true },
    }),
    prisma.taxAuditEvent.findFirst({
      where: {
        salesTaxFilingId: filing.id,
        userId: filing.userId,
        eventType: "SRB_PAYMENT_DETAILS_REPORTED",
      },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true, eventDataJson: true },
    }),
    loadSrbDueDateProfile(filing.userId, filing.id),
  ]);
  if (lastFiledEvent?.eventDataJson) {
    try {
      const parsed = JSON.parse(lastFiledEvent.eventDataJson) as Record<
        string,
        unknown
      >;
      if (!lastPaymentEvent) {
        if (typeof parsed.psidNo === "string" && parsed.psidNo) psidNo = parsed.psidNo;
        if (typeof parsed.cprMain === "string" && parsed.cprMain) cprMain = parsed.cprMain;
        if (typeof parsed.cprWithholdingS1 === "string" && parsed.cprWithholdingS1) {
          cprWithholdingS1 = parsed.cprWithholdingS1;
        }
        if (typeof parsed.paymentDate === "string" && parsed.paymentDate) {
          paymentDate = parsed.paymentDate;
        }
        if (typeof parsed.notes === "string" && parsed.notes) notes = parsed.notes;
      }
      if (typeof parsed.srbReferenceNo === "string" && parsed.srbReferenceNo) {
        srbReferenceNo = parsed.srbReferenceNo;
      }
      if (
        parsed.submittedSnapshot &&
        typeof parsed.submittedSnapshot === "object" &&
        Array.isArray((parsed.submittedSnapshot as { lines?: unknown }).lines)
      ) {
        submittedSnapshot = parsed.submittedSnapshot as SrbSubmittedSnapshot;
      }
    } catch {
      // ignore malformed audit payload
    }
  }
  if (lastPaymentEvent?.eventDataJson) {
    try {
      const paymentData = JSON.parse(lastPaymentEvent.eventDataJson) as Record<string, unknown>;
      if (typeof paymentData.psidNo === "string" && paymentData.psidNo) psidNo = paymentData.psidNo;
      if (typeof paymentData.cprMain === "string" && paymentData.cprMain) cprMain = paymentData.cprMain;
      if (typeof paymentData.cprWithholdingS1 === "string" && paymentData.cprWithholdingS1) {
        cprWithholdingS1 = paymentData.cprWithholdingS1;
      }
      if (typeof paymentData.paymentDate === "string" && paymentData.paymentDate) {
        paymentDate = paymentData.paymentDate;
      }
      if (typeof paymentData.notes === "string" && paymentData.notes) notes = paymentData.notes;
    } catch {
      // ignore malformed payment metadata
    }
  }
  const legacyPaymentRecorded = Boolean(
    !lastPaymentEvent && (psidNo || cprMain || cprWithholdingS1 || paymentDate || notes),
  );

  const filingMeta: SrbFilingMeta = {
    status: filing.status,
    filedAt: filing.filedAt ? filing.filedAt.toISOString() : null,
    submissionRecordedAt: lastFiledEvent?.createdAt.toISOString() ?? null,
    paymentDetailsRecordedAt:
      lastPaymentEvent?.createdAt.toISOString() ??
      (legacyPaymentRecorded ? lastFiledEvent?.createdAt.toISOString() ?? null : null),
    referenceNo: srbReferenceNo ?? filing.fbrReferenceNo ?? null,
    psidNo,
    cprMain,
    cprWithholdingS1,
    paymentDate,
    notes,
    submittedSnapshot,
  };

  const state = buildSrbMonthState({
    period,
    businessName: filing.business.businessName,
    registrationNo: filing.business.registrationNo,
    uploads: filing.uploads.map((u) => ({
      kind: u.kind as SrbEntryKind,
      grid: u.grid,
    })),
    figures: filing.figures,
    approvedAt: filing.approvedAt,
    approvedPacket: filing.approvedPacket,
    today: todayInPakistan(),
    continuity,
    filingMeta,
    dueDateProfile,
  });

  if (!state.portalMap || !state.portalReadiness) {
    return null;
  }

  return {
    filing: {
      id: filing.id,
      userId: filing.userId,
      businessId: filing.businessId,
      authority: "SRB",
      periodYear: filing.periodYear,
      periodMonth: filing.periodMonth,
      status: filing.status,
      approvedAt: filing.approvedAt,
      filedAt: filing.filedAt,
      fbrReferenceNo: filing.fbrReferenceNo,
    },
    business: {
      id: filing.business.id,
      businessName: filing.business.businessName,
      registrationNo: filing.business.registrationNo,
    },
    period,
    state,
    fingerprint: state.portalMap.packetFingerprint,
    portalMap: state.portalMap,
    readiness: state.portalReadiness,
  };
}
