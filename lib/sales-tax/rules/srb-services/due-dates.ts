/**
 * Due dates for the Sindh services return (SST-03).
 *
 * Rule 13A / Rule 14 baselines are Annex-C by the 10th, payment by the 15th
 * and the return by the 18th of the month after the tax period. SRB may move a
 * date by notification. Profile-limited notices are applied only when a caller
 * supplies a user-confirmed monthly SRB profile with the matching registered
 * service CPC; invoice lines alone are not evidence of that profile.
 */

import { formatIso, isValidIso, lastDayOfMonth, nextMonth } from "../../dates";
import type { IsoDate, TaxPeriod } from "../../types";
import { findSrbRuleNumber } from "./catalog";

export type SrbDueDateTarget = "annex_c" | "payment" | "return";

export interface SrbDueDateProfile {
  /** Quarterly/unknown profiles must not be treated as monthly. */
  returnFrequency: "monthly" | "quarterly" | "unknown";
  /** Registered service CPCs copied from the SRB profile, not inferred from invoices. */
  registeredServiceCpcs: readonly string[];
  /** User confirmed these profile fields against e-SRB; TaxRocket has not verified them. */
  confirmedByUserFromESrbProfile: boolean;
}

/** Strictly validate profile facts before storing or using a user attestation. */
export function normalizeSrbDueDateProfile(value: unknown): SrbDueDateProfile | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const candidate = value as Record<string, unknown>;
  const returnFrequency = candidate.returnFrequency;
  if (
    returnFrequency !== "monthly" &&
    returnFrequency !== "quarterly" &&
    returnFrequency !== "unknown"
  ) return null;
  if (candidate.confirmedByUserFromESrbProfile !== true) return null;
  const rawCpcs = candidate.registeredServiceCpcs;
  if (!Array.isArray(rawCpcs) || rawCpcs.length > 50) return null;
  const cpcs: string[] = [];
  for (const rawCpc of rawCpcs) {
    if (typeof rawCpc !== "string") return null;
    const cpc = rawCpc.trim();
    if (!/^\d{5}$/.test(cpc)) return null;
    cpcs.push(cpc);
  }
  return {
    returnFrequency,
    registeredServiceCpcs: Array.from(new Set(cpcs)).sort(),
    confirmedByUserFromESrbProfile: true,
  };
}

/** Validates the user-reported shape used in SRB audit events and guided-job payloads. */
export function parseSrbDueDateProfileConfirmation(value: unknown): SrbDueDateProfile | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const candidate = value as Record<string, unknown>;
  if (candidate.userAttested !== true || candidate.portalVerified !== false) return null;
  return normalizeSrbDueDateProfile({
    returnFrequency: candidate.returnFrequency,
    registeredServiceCpcs: candidate.registeredServiceCpcs,
    confirmedByUserFromESrbProfile: true,
  });
}

export function sameSrbDueDateProfile(
  left: SrbDueDateProfile | null | undefined,
  right: SrbDueDateProfile | null | undefined,
): boolean {
  if (!left || !right) return false;
  const normalizedLeft = normalizeSrbDueDateProfile(left);
  const normalizedRight = normalizeSrbDueDateProfile(right);
  return Boolean(
    normalizedLeft && normalizedRight &&
    normalizedLeft.returnFrequency === normalizedRight.returnFrequency &&
    normalizedLeft.registeredServiceCpcs.join(",") === normalizedRight.registeredServiceCpcs.join(","),
  );
}

export type SrbDueDateOverrideScope =
  | { kind: "all_monthly_srb_return_filers"; label: string }
  | { kind: "registered_service_cpc"; cpc: string; label: string };

export interface SrbDueDateOverride {
  period: TaxPeriod;
  target: SrbDueDateTarget;
  date: IsoDate;
  /** The SRB notification that moved the date. */
  reference: string;
  /** Direct official SRB source for this notice. */
  sourceUrl: string;
  /** A notice's exact monthly/taxpayer scope; never broaden a limited notice. */
  scope: SrbDueDateOverrideScope;
  /** Important scope limits, such as a payment deadline that remains unchanged. */
  note?: string;
}

const LIFE_INSURANCE_CPC_SCOPE: SrbDueDateOverrideScope = {
  kind: "registered_service_cpc",
  cpc: "71311",
  label: "registered life-insurance services profile (CPC 71311)",
};

/**
 * Official Circular No. 1/2026 extended only SST-03 e-filing for July and
 * August 2026, for CPC 71311 life-insurance services companies, to 30 Sep 2026.
 * It expressly did not extend the payment dates. The profile-scoped entries
 * below are not applied unless the caller confirms the monthly registered CPC
 * from the taxpayer's e-SRB profile. No general/all-monthly extension is on file.
 */
export const SRB_DUE_DATE_OVERRIDES: SrbDueDateOverride[] = [
  {
    period: { year: 2026, month: 7 },
    target: "return",
    date: "2026-09-30",
    reference: "SRB Circular No. 1/2026 (29 Aug 2026)",
    sourceUrl: "https://www.srb.gos.pk/srb/wp-content/uploads/2026/08/CamScanner-29-08-2026-13.08.pdf",
    scope: LIFE_INSURANCE_CPC_SCOPE,
    note: "Return e-filing only; the July 2026 payment due date was not extended.",
  },
  {
    period: { year: 2026, month: 8 },
    target: "return",
    date: "2026-09-30",
    reference: "SRB Circular No. 1/2026 (29 Aug 2026)",
    sourceUrl: "https://www.srb.gos.pk/srb/wp-content/uploads/2026/08/CamScanner-29-08-2026-13.08.pdf",
    scope: LIFE_INSURANCE_CPC_SCOPE,
    note: "Return e-filing only; the August 2026 payment due date was not extended.",
  },
];

export interface SrbDueDates {
  annexC: IsoDate;
  payment: IsoDate;
  returnFiling: IsoDate;
  overridesApplied: SrbDueDateOverride[];
  /** Matching-period exceptions not applied because the registered profile is unknown/unconfirmed. */
  overridesPendingProfileReview: SrbDueDateOverride[];
}

function isValidOverrideScope(scope: unknown): scope is SrbDueDateOverrideScope {
  if (!scope || typeof scope !== "object") return false;
  const candidate = scope as Record<string, unknown>;
  if (typeof candidate.label !== "string" || !candidate.label.trim()) return false;
  if (candidate.kind === "all_monthly_srb_return_filers") return true;
  return candidate.kind === "registered_service_cpc" &&
    typeof candidate.cpc === "string" &&
    /^\d{5}$/.test(candidate.cpc);
}

export function isSrbDueDateProfileMonthlyConfirmed(
  profile: SrbDueDateProfile | null | undefined,
): boolean {
  return normalizeSrbDueDateProfile(profile)?.returnFrequency === "monthly";
}

function scopeMatchesProfile(
  scope: SrbDueDateOverrideScope,
  profile: SrbDueDateProfile,
): boolean {
  return scope.kind === "all_monthly_srb_return_filers" ||
    (Array.isArray(profile.registeredServiceCpcs) &&
      profile.registeredServiceCpcs.includes(scope.cpc));
}

export function getSrbDueDates(
  period: TaxPeriod,
  overrides: SrbDueDateOverride[] = SRB_DUE_DATE_OVERRIDES,
  profile?: SrbDueDateProfile,
): SrbDueDates | null {
  if (profile?.confirmedByUserFromESrbProfile === true && profile.returnFrequency === "quarterly") {
    return null;
  }
  const asOf = lastDayOfMonth(period);
  const annexCDay = findSrbRuleNumber("srb.due.annex_c_day", asOf);
  const paymentDay = findSrbRuleNumber("srb.due.payment_day", asOf);
  const returnDay = findSrbRuleNumber("srb.due.return_day", asOf);
  if (annexCDay === null || paymentDay === null || returnDay === null) return null;
  const following = nextMonth(period);
  const result: SrbDueDates = {
    annexC: formatIso(following.year, following.month, annexCDay),
    payment: formatIso(following.year, following.month, paymentDay),
    returnFiling: formatIso(following.year, following.month, returnDay),
    overridesApplied: [],
    overridesPendingProfileReview: [],
  };
  for (const override of overrides) {
    if (override.period.year !== period.year || override.period.month !== period.month) continue;
    if (
      !isValidIso(override.date) ||
      typeof override.reference !== "string" ||
      !override.reference.trim() ||
      typeof override.sourceUrl !== "string" ||
      !override.sourceUrl.startsWith("https://") ||
      !isValidOverrideScope(override.scope)
    ) continue;

    // An explicitly confirmed quarterly profile is not a monthly override scope.
    if (profile?.confirmedByUserFromESrbProfile === true && profile.returnFrequency === "quarterly") {
      continue;
    }
    if (!profile || !isSrbDueDateProfileMonthlyConfirmed(profile)) {
      result.overridesPendingProfileReview.push(override);
      continue;
    }
    if (!scopeMatchesProfile(override.scope, profile)) continue;

    if (override.target === "annex_c") result.annexC = override.date;
    if (override.target === "payment") result.payment = override.date;
    if (override.target === "return") result.returnFiling = override.date;
    result.overridesApplied.push(override);
  }
  return result;
}
