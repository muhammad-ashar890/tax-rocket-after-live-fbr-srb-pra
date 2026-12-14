/**
 * Pure FBR Sales Tax compliance timeliness assessment:
 *   - Due dates (Annex-C 10th, payment 15th, return filing 18th)
 *   - Section 33 late filing penalty (Rs 2,000/day within 10 days; Rs 50,000 after)
 *   - Section 34 default surcharge (higher of 12% p.a. or KIBOR + 3% p.a.)
 *   - Rule 14(3) of Sales Tax Rules 2006 (> 6 months late requires Commissioner IR approval)
 *
 * Pure & client-safe: zero DB, fs, or Node-only dependencies.
 */

import {
  addMonthsIso,
  daysBetween,
  isValidIso,
  isValidPeriod,
  todayInPakistan,
} from "./dates";
import type { Paisa } from "./money";
import { getDueDates } from "./rules/fbr-goods/due-dates";
import {
  defaultSurcharge,
  lateReturnPenalty,
  type LatePenaltyResult,
} from "./rules/fbr-goods/penalties";
import type { IsoDate, TaxPeriod } from "./types";

export interface ReturnTimelinessAssessment {
  period: TaxPeriod;
  asOfDate: IsoDate;
  annexCDue: IsoDate;
  paymentDue: IsoDate;
  returnDue: IsoDate;
  daysLateReturn: number;
  daysLatePayment: number;
  latePenalty: LatePenaltyResult;
  defaultSurchargeBase12Paisa: Paisa | null;
  defaultSurchargeWithKiborPaisa: Paisa | null;
  kiborPercentUsed: number | null;
  rule14ThreeCutoffIso: IsoDate;
  requiresRule14ThreeApproval: boolean;
}

export function assessReturnTimeliness(input: {
  period: TaxPeriod;
  balancePayablePaisa: Paisa;
  todayIso?: IsoDate;
  kiborPercent?: number | null;
}): ReturnTimelinessAssessment | null {
  if (!isValidPeriod(input.period)) return null;
  const dueDates = getDueDates(input.period);
  if (!dueDates) return null;

  const asOfDate =
    input.todayIso && isValidIso(input.todayIso)
      ? input.todayIso
      : todayInPakistan();

  const daysLateReturn = Math.max(
    0,
    daysBetween(dueDates.returnFiling, asOfDate),
  );
  const daysLatePayment = Math.max(0, daysBetween(dueDates.payment, asOfDate));

  const latePenalty = lateReturnPenalty(dueDates.returnFiling, asOfDate);

  const taxDue = Math.max(0, input.balancePayablePaisa);
  const defaultSurchargeBase12Paisa = defaultSurcharge({
    taxDue,
    daysLate: daysLatePayment,
    kiborPercent: 0,
    dueDate: dueDates.payment,
  });

  const validKibor =
    typeof input.kiborPercent === "number" &&
    Number.isFinite(input.kiborPercent) &&
    input.kiborPercent >= 0
      ? input.kiborPercent
      : null;

  const defaultSurchargeWithKiborPaisa =
    validKibor !== null
      ? defaultSurcharge({
          taxDue,
          daysLate: daysLatePayment,
          kiborPercent: validKibor,
          dueDate: dueDates.payment,
        })
      : null;

  const rule14ThreeCutoffIso = addMonthsIso(dueDates.returnFiling, 6);
  const requiresRule14ThreeApproval = asOfDate > rule14ThreeCutoffIso;

  return {
    period: input.period,
    asOfDate,
    annexCDue: dueDates.annexC,
    paymentDue: dueDates.payment,
    returnDue: dueDates.returnFiling,
    daysLateReturn,
    daysLatePayment,
    latePenalty,
    defaultSurchargeBase12Paisa,
    defaultSurchargeWithKiborPaisa,
    kiborPercentUsed: validKibor,
    rule14ThreeCutoffIso,
    requiresRule14ThreeApproval,
  };
}

// ---------------------------------------------------------------------------
// Eleventh Schedule Sales Tax Withholding (Section 3(7) & Finance Act 2025/26)
// ---------------------------------------------------------------------------

export type EleventhScheduleCategory =
  | "active_registered_general"
  | "active_registered_distributor"
  | "unregistered_company"
  | "unregistered_govt"
  | "advertisement_services"
  | "lead_batteries"
  | "ecommerce_cod_or_digital";

export const ELEVENTH_SCHEDULE_CATEGORIES: Array<{
  id: EleventhScheduleCategory;
  label: string;
  basis: string;
  defaultTargetLine: "16" | "22";
}> = [
  {
    id: "active_registered_general",
    label: "Active registered supplier (Govt / Company buyer) — 1/5th (20%) of sales tax",
    basis: "Eleventh Schedule S. No. 1",
    defaultTargetLine: "22",
  },
  {
    id: "active_registered_distributor",
    label: "Active registered wholesaler / dealer / distributor — 1/10th (10%) of sales tax",
    basis: "Eleventh Schedule S. No. 2",
    defaultTargetLine: "22",
  },
  {
    id: "unregistered_company",
    label: "Other than Active Taxpayer (Company / AOP / Ind. buyer) — 5% of gross value",
    basis: "Eleventh Schedule S. No. 4",
    defaultTargetLine: "22",
  },
  {
    id: "unregistered_govt",
    label: "Other than Active Taxpayer (Govt / Public Sector buyer) — 100% of sales tax",
    basis: "Eleventh Schedule S. No. 3",
    defaultTargetLine: "22",
  },
  {
    id: "advertisement_services",
    label: "Advertisement services recipient — 100% of sales tax",
    basis: "Eleventh Schedule S. No. 5",
    defaultTargetLine: "22",
  },
  {
    id: "lead_batteries",
    label: "Lead battery manufacturer (Ch. 78/85 lead & scrap) — 80% of sales tax",
    basis: "Eleventh Schedule S. No. 7",
    defaultTargetLine: "22",
  },
  {
    id: "ecommerce_cod_or_digital",
    label: "E-commerce digital / CoD supplies (Payment intermediary / Courier) — 2% of gross value",
    basis: "Eleventh Schedule S. No. 8 (Finance Act 2025/2026)",
    defaultTargetLine: "16",
  },
];

export function computeEleventhScheduleWithholding(input: {
  category: EleventhScheduleCategory;
  grossValuePaisa: Paisa;
  salesTaxPaisa: Paisa;
}): {
  withheldPaisa: Paisa;
  rateLabel: string;
  basis: string;
  targetLine: "16" | "22";
} {
  const gross = Math.max(0, Math.round(input.grossValuePaisa));
  const tax = Math.max(0, Math.round(input.salesTaxPaisa));
  switch (input.category) {
    case "active_registered_general":
      return {
        withheldPaisa: Math.floor(tax / 5),
        rateLabel: "1/5th (20%) of sales tax",
        basis: "Eleventh Schedule S. No. 1",
        targetLine: "22",
      };
    case "active_registered_distributor":
      return {
        withheldPaisa: Math.floor(tax / 10),
        rateLabel: "1/10th (10%) of sales tax",
        basis: "Eleventh Schedule S. No. 2",
        targetLine: "22",
      };
    case "unregistered_company":
      return {
        withheldPaisa: Math.round((gross * 5) / 100),
        rateLabel: "5% of gross value",
        basis: "Eleventh Schedule S. No. 4",
        targetLine: "22",
      };
    case "unregistered_govt":
      return {
        withheldPaisa: tax,
        rateLabel: "100% of applicable sales tax",
        basis: "Eleventh Schedule S. No. 3",
        targetLine: "22",
      };
    case "advertisement_services":
      return {
        withheldPaisa: tax,
        rateLabel: "100% of sales tax",
        basis: "Eleventh Schedule S. No. 5",
        targetLine: "22",
      };
    case "lead_batteries":
      return {
        withheldPaisa: Math.round((tax * 80) / 100),
        rateLabel: "80% of sales tax",
        basis: "Eleventh Schedule S. No. 7",
        targetLine: "22",
      };
    case "ecommerce_cod_or_digital":
      return {
        withheldPaisa: Math.round((gross * 2) / 100),
        rateLabel: "2% of gross value",
        basis: "Eleventh Schedule S. No. 8 (Finance Act 2025/2026)",
        targetLine: "16",
      };
  }
}

// ---------------------------------------------------------------------------
// Offline Active Taxpayer List (ATL) Verification (Rule 12A / Sec 7(2)(i) / 8(1)(l))
// ---------------------------------------------------------------------------

import type {
  AtlRegistryEntry,
  AtlStatus,
  PurchaseInvoiceRow,
  SalesInvoiceRow,
} from "./types";

function normDigits(raw: string): string {
  return String(raw || "").replace(/\D/g, "");
}

/**
 * Finds the best matching offline ATL entry for a party registration number.
 * Supports exact digit match as well as 7-digit NTN prefix matches against
 * 13-digit STRN/CNIC formats.
 */
export function lookupAtlStatus(
  registrationNo: string,
  entries: AtlRegistryEntry[],
): AtlRegistryEntry | null {
  const digits = normDigits(registrationNo);
  if (!digits || entries.length === 0) return null;
  const exact = entries.find((e) => e.regNoDigits === digits);
  if (exact) return exact;
  if (digits.length >= 7) {
    const ntn7 = digits.slice(0, 7);
    return (
      entries.find(
        (e) =>
          e.regNoDigits === ntn7 ||
          (e.regNoDigits.length >= 7 && e.regNoDigits.slice(0, 7) === ntn7),
      ) ?? null
    );
  }
  return null;
}

/**
 * Parses pasted or imported CSV / whitespace lines into normalized offline ATL entries.
 * Accepted format per line: `STRN_OR_NTN, ACTIVE | INACTIVE | SUSPENDED[, Name]`
 */
export function parseAtlStatusList(rawText: string): {
  entries: AtlRegistryEntry[];
  ignoredLines: number;
} {
  const entries: AtlRegistryEntry[] = [];
  const seen = new Map<string, AtlRegistryEntry>();
  let ignoredLines = 0;

  for (const rawLine of String(rawText || "").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    if (/^(?:strn|ntn|reg|registration)/i.test(line)) continue;

    const parts = line
      .split(/[\t,;|]+/)
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length < 2) {
      ignoredLines += 1;
      continue;
    }

    const digits = normDigits(parts[0]);
    if (digits.length < 7) {
      ignoredLines += 1;
      continue;
    }

    const statusToken = parts[1].toLowerCase();
    let status: AtlStatus | null = null;
    if (/^(active|atl|filer|yes|1|valid)$/.test(statusToken)) {
      status = "active";
    } else if (/^(inactive|non[\s-]*atl|non[\s-]*filer|no|0)$/.test(statusToken)) {
      status = "inactive";
    } else if (/^(suspended|blacklist|blacklisted|blocked)$/.test(statusToken)) {
      status = "suspended";
    }
    if (!status) {
      ignoredLines += 1;
      continue;
    }

    const entry: AtlRegistryEntry = {
      regNoDigits: digits,
      status,
      ...(parts[2] ? { name: parts[2].slice(0, 120) } : {}),
    };
    seen.set(digits, entry);
  }

  for (const e of seen.values()) entries.push(e);
  return { entries, ignoredLines };
}

export interface AtlEvaluationSummary {
  matchedActivePurchaseCount: number;
  inactivePurchaseRows: Array<{
    sourceRow: number;
    sellerRegistrationNo: string;
    sellerName: string;
    status: "inactive" | "suspended";
    salesTaxPaisa: Paisa;
  }>;
  unknownPurchaseCount: number;
  disallowedInputPaisa: Paisa;
  inactiveRegisteredSaleRows: Array<{
    sourceRow: number;
    buyerRegistrationNo: string;
    buyerName: string;
    status: "inactive" | "suspended";
    valueExclTaxPaisa: Paisa;
  }>;
}

export function evaluateAtlStatuses(input: {
  sales: SalesInvoiceRow[];
  purchases: PurchaseInvoiceRow[];
  atlEntries: AtlRegistryEntry[];
}): AtlEvaluationSummary {
  let matchedActivePurchaseCount = 0;
  let unknownPurchaseCount = 0;
  let disallowedInputPaisa = 0;
  const inactivePurchaseRows: AtlEvaluationSummary["inactivePurchaseRows"] = [];
  const inactiveRegisteredSaleRows: AtlEvaluationSummary["inactiveRegisteredSaleRows"] = [];

  for (const row of input.purchases) {
    if (row.sellerType !== "Registered") continue;
    const found = lookupAtlStatus(row.sellerRegistrationNo, input.atlEntries);
    if (!found) {
      unknownPurchaseCount += 1;
      continue;
    }
    if (found.status === "active") {
      matchedActivePurchaseCount += 1;
      continue;
    }
    const sign = row.documentType === "Credit Note" ? -1 : 1;
    const taxDelta = sign * (row.salesTax || 0);
    disallowedInputPaisa += taxDelta;
    inactivePurchaseRows.push({
      sourceRow: row.sourceRow,
      sellerRegistrationNo: row.sellerRegistrationNo,
      sellerName: row.sellerName,
      status: found.status,
      salesTaxPaisa: taxDelta,
    });
  }

  for (const row of input.sales) {
    if (row.buyerType !== "Registered") continue;
    const found = lookupAtlStatus(row.buyerRegistrationNo, input.atlEntries);
    if (!found || found.status === "active") continue;
    if ((row.furtherTax || 0) === 0 && (row.salesTax || 0) > 0) {
      inactiveRegisteredSaleRows.push({
        sourceRow: row.sourceRow,
        buyerRegistrationNo: row.buyerRegistrationNo,
        buyerName: row.buyerName,
        status: found.status,
        valueExclTaxPaisa: row.valueExclTax || 0,
      });
    }
  }

  return {
    matchedActivePurchaseCount,
    inactivePurchaseRows,
    unknownPurchaseCount,
    disallowedInputPaisa: Math.max(0, disallowedInputPaisa),
    inactiveRegisteredSaleRows,
  };
}
