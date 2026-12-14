/**
 * What the Sindh services screens show for one month, built from the stored
 * lines and figures. Pure: the server action loads the rows, this builds the
 * state, and the same function runs after every change so a screen can never
 * show something the engine would not compute.
 */

import {
  getSrbDueDates,
  isSrbDueDateProfileMonthlyConfirmed,
  type SrbDueDateProfile,
} from "../rules/srb-services";
import type { IsoDate, SalesTaxProblem, TaxPeriod } from "../types";
import { buildSrbAmendmentDiff, type SrbAmendmentDiff } from "./amendment";
import { computeSrbReturn } from "./compute";
import type { SrbCarryForwardSuggestion } from "./continuity";
import { srbFingerprintOf, isApprovalCurrent, type SrbApprovalPacket } from "./estimate";
import { parseStoredSrbFigures } from "./figures";
import {
  buildSrbPortalMap,
  buildSrbPortalReadiness,
  type SrbPortalMap,
  type SrbPortalReadiness,
} from "./portal-map";
import type {
  SrbAnnexEInstallmentView,
  SrbFigures,
  SrbPurchaseEntry,
  SrbReturnLine,
  SrbRule22Summary,
  SrbSaleEntry,
  SrbSubmittedSnapshot,
} from "./types";
import { buildSrbWorksheet } from "./worksheet";

export type SrbEntryKind = "SALES" | "PURCHASES";

/** Stored in SalesTaxUpload.kind; the grid column holds the entries. */
export const SRB_UPLOAD_KIND: Record<SrbEntryKind, string> = {
  SALES: "SRB_SALES",
  PURCHASES: "SRB_PURCHASES",
};

export const MAX_SRB_ENTRIES = 500;

export function isSrbEntryKind(value: unknown): value is SrbEntryKind {
  return value === "SALES" || value === "PURCHASES";
}

/** Keeps the stored objects that can be lines at all; the checks judge the rest. */
export function parseStoredSrbEntries<T extends { id: string }>(stored: unknown): T[] {
  if (!Array.isArray(stored)) return [];
  return stored.filter(
    (item): item is T =>
      !!item && typeof item === "object" && typeof (item as { id?: unknown }).id === "string",
  );
}

export interface SrbReview {
  canEstimate: boolean;
  problems: SalesTaxProblem[];
  lines: SrbReturnLine[];
  balancePayable: number | null;
  reducedRateOutput: number;
  exemptOutputValue: number;
  rule22Apportionment: SrbRule22Summary;
  annexEInstallments: SrbAnnexEInstallmentView[];
  annexEComputed3: number;
  collectionAgentCreditTable2: number;
  posFeeRupees: number;
  payableUnconfirmed: true;
  /** Text the user copies and keeps beside the portal. */
  worksheet: string;
  approval: { approvedAt: string; current: boolean } | null;
}

export interface SrbFilingMeta {
  status: string;
  filedAt: string | null;
  submissionRecordedAt?: string | null;
  paymentDetailsRecordedAt?: string | null;
  referenceNo: string | null;
  psidNo: string | null;
  cprMain: string | null;
  cprWithholdingS1: string | null;
  paymentDate: string | null;
  notes: string | null;
  submittedSnapshot?: SrbSubmittedSnapshot | null;
}

export interface SrbMonthState {
  sales: SrbSaleEntry[];
  purchases: SrbPurchaseEntry[];
  figures: SrbFigures;
  review: SrbReview;
  /** Applicable due dates, present only for a user-confirmed monthly profile. */
  dueDates: { annexC: string; payment: string; returnFiling: string } | null;
  /** Monthly statutory baseline references when profile frequency is not confirmed; not deadlines. */
  baselineDateReferences: { annexC: string; payment: string; returnFiling: string } | null;
  /** User-attested profile values used for SRB period-scope/date guards; not portal-verified. */
  dueDateProfile?: SrbDueDateProfile | null;
  continuity?: SrbCarryForwardSuggestion | null;
  filingMeta?: SrbFilingMeta;
  amendmentDiff?: SrbAmendmentDiff | null;
  portalMap?: SrbPortalMap;
  portalReadiness?: SrbPortalReadiness;
}

export function srbDueDatesOf(period: TaxPeriod, profile?: SrbDueDateProfile) {
  const due = getSrbDueDates(period, undefined, profile);
  return due && isSrbDueDateProfileMonthlyConfirmed(profile)
    ? { annexC: due.annexC, payment: due.payment, returnFiling: due.returnFiling }
    : null;
}

export function srbBaselineDateReferencesOf(period: TaxPeriod, profile?: SrbDueDateProfile) {
  const due = getSrbDueDates(period, undefined, profile);
  return due && !isSrbDueDateProfileMonthlyConfirmed(profile)
    ? { annexC: due.annexC, payment: due.payment, returnFiling: due.returnFiling }
    : null;
}

export function buildSrbMonthState(input: {
  period: TaxPeriod;
  businessName: string;
  registrationNo: string;
  uploads: { kind: string; grid: unknown }[];
  figures: unknown;
  approvedAt: Date | null;
  approvedPacket: unknown;
  today: IsoDate;
  dueDateProfile?: SrbDueDateProfile | null;
  continuity?: SrbCarryForwardSuggestion | null;
  filingMeta?: SrbFilingMeta;
}): SrbMonthState {
  const gridOf = (kind: SrbEntryKind) => input.uploads.find((row) => row.kind === SRB_UPLOAD_KIND[kind])?.grid;
  const sales = parseStoredSrbEntries<SrbSaleEntry>(gridOf("SALES"));
  const purchases = parseStoredSrbEntries<SrbPurchaseEntry>(gridOf("PURCHASES"));
  const figures = parseStoredSrbFigures(input.figures);
  const result = computeSrbReturn({
    period: input.period,
    sales,
    purchases,
    figures,
    today: input.today,
    dueDateProfile: input.dueDateProfile ?? undefined,
    previousMonthCarryForward: input.continuity
      ? {
          row19CreditPaisa: input.continuity.previousRow19Paisa,
          pendingAnnexEAssets: input.continuity.carryForwardAnnexEAssets.length,
        }
      : undefined,
  });
  const fingerprint = srbFingerprintOf({
    period: input.period,
    registrationNo: input.registrationNo,
    figures,
    sales,
    purchases,
    result,
    dueDateProfile: input.dueDateProfile ?? undefined,
  });
  const amendmentDiff = input.filingMeta?.submittedSnapshot
    ? buildSrbAmendmentDiff({
        snapshot: input.filingMeta.submittedSnapshot,
        currentResult: result,
        currentFigures: figures,
      })
    : null;

  const approvalCurrent = input.approvedAt
    ? isApprovalCurrent(input.approvedPacket, { fingerprint })
    : false;
  const approvedPacketObj =
    input.approvedPacket &&
    typeof input.approvedPacket === "object" &&
    !Array.isArray(input.approvedPacket)
      ? (input.approvedPacket as unknown as SrbApprovalPacket)
      : null;

  const portalMap = buildSrbPortalMap({
    period: input.period,
    businessName: input.businessName,
    registrationNo: input.registrationNo,
    sales,
    purchases,
    figures,
    result,
    packetFingerprint: fingerprint,
    continuity: input.continuity ?? null,
    dueDateProfile: input.dueDateProfile ?? undefined,
  });
  const portalReadiness = buildSrbPortalReadiness({
    result,
    approvalCurrent,
    approvedPacket: approvedPacketObj,
    portalMap,
  });

  return {
    sales,
    purchases,
    figures,
    dueDates: srbDueDatesOf(input.period, input.dueDateProfile ?? undefined),
    baselineDateReferences: srbBaselineDateReferencesOf(input.period, input.dueDateProfile ?? undefined),
    dueDateProfile: input.dueDateProfile ?? null,
    continuity: input.continuity ?? null,
    filingMeta: input.filingMeta,
    amendmentDiff,
    portalMap,
    portalReadiness,
    review: {
      canEstimate: result.canEstimate,
      problems: result.problems,
      lines: result.lines,
      balancePayable: result.balancePayable,
      reducedRateOutput: result.reducedRateOutput,
      exemptOutputValue: result.exemptOutputValue,
      rule22Apportionment: result.rule22Apportionment,
      annexEInstallments: result.annexEInstallments,
      annexEComputed3: result.annexEComputed3,
      collectionAgentCreditTable2: result.collectionAgentCreditTable2,
      posFeeRupees: result.posFeeRupees,
      payableUnconfirmed: true,
      worksheet: buildSrbWorksheet({
        businessName: input.businessName,
        registrationNo: input.registrationNo,
        period: input.period,
        result,
        sales,
        purchases,
        figures,
      }),
      approval: input.approvedAt
        ? {
            approvedAt: input.approvedAt.toISOString(),
            current: approvalCurrent,
          }
        : null,
    },
  };
}
