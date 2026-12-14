/**
 * e-SRB Portal Map & Pre-Filing Readiness Summary (e.srb.gos.pk — FORM SST-03).
 *
 * Deterministic JSON structure mirroring every annex, SST-03 row, Head B-02384
 * PSID challan split, and statutory pre-filing check.
 */

import { lastDayOfMonth } from "../dates";
import { paisaToRupees, type Paisa } from "../money";
import { formatPeriod } from "../profile";
import {
  findAnyRateOption,
  findSrbRuleNumber,
  getSrbDueDates,
  isSrbDueDateProfileMonthlyConfirmed,
  type SrbDueDateProfile,
  type SrbDueDateTarget,
  type SrbOptionFormCode,
} from "../rules/srb-services";
import type { TaxPeriod } from "../types";
import type { SrbCarryForwardSuggestion } from "./continuity";
import type { SrbApprovalPacket } from "./estimate";
import type {
  SrbAnnexBEntry,
  SrbAnnexC1Entry,
  SrbAnnexEInstallmentView,
  SrbExportEntry,
  SrbFigures,
  SrbInterProvinceRow,
  SrbPurchaseEntry,
  SrbReturnResult,
  SrbSaleEntry,
} from "./types";

export interface SrbChallanSplit {
  mainReturnPayablePaisa: Paisa;
  withholdingRow14aPaisa: Paisa;
  collectionAgentRow14bPaisa: Paisa;
  posFeeRupees: number;
  totalCashDepositPaisa: Paisa;
  withholdingHeadOfAccount: string;
  withholdingCprSeries: string;
}

export interface SrbPortalMap {
  version: 1;
  authority: "SRB";
  portalUrl: "https://e.srb.gos.pk";
  formType: "SST-03" | "SST-03A";
  isAmended: boolean;
  period: TaxPeriod;
  periodLabel: string;
  /** Applicable dates are emitted only for a user-confirmed monthly profile. */
  dueDates: { annexC: string; payment: string; returnFiling: string } | null;
  /** Monthly statutory baseline references for an unconfirmed profile; never deadlines. */
  baselineDateReferences: { annexC: string; payment: string; returnFiling: string } | null;
  dueDateReview: {
    status:
      | "profile_not_confirmed"
      | "profile_review_required"
      | "profile_scope_applied"
      | "monthly_baseline"
      | "quarterly_profile_unsupported"
      | "unsupported_period";
    profileReturnFrequency: SrbDueDateProfile["returnFrequency"] | null;
    profileUserReported: boolean;
    monthlyProfileConfirmed: boolean;
    profilePortalVerified: false;
    pendingNotices: {
      reference: string;
      sourceUrl: string;
      target: SrbDueDateTarget;
      date: string;
      scopeLabel: string;
      note: string | null;
    }[];
    appliedNotices: {
      reference: string;
      sourceUrl: string;
      target: SrbDueDateTarget;
      date: string;
      scopeLabel: string;
      note: string | null;
    }[];
  } | null;
  businessName: string;
  registrationNo: string;
  packetFingerprint: string;
  challanSplit: SrbChallanSplit;
  sst03Rows: {
    sr: string;
    description: string;
    valueRupees: number | null;
    amountRupees: number | null;
    status: string;
  }[];
  annexes: {
    annexC: {
      docType: string;
      docNo: string;
      docDate: string;
      buyerNtn: string;
      buyerName: string;
      buyerType: string;
      cpc: string;
      portalRow: string;
      valueRupees: number;
      taxRupees: number;
      withheldRupees: number;
    }[];
    annexA: {
      docType: string;
      docNo: string;
      docDate: string;
      supplierNtn: string;
      supplierName: string;
      supplierType: string;
      kind: string;
      code: string;
      valueRupees: number;
      taxRupees: number;
      nonCreditableRupees: number;
      withheldAsAgentRupees: number;
      section73Verified: boolean;
    }[];
    annexB: SrbAnnexBEntry[];
    annexD: SrbExportEntry[];
    annexEInstallments: SrbAnnexEInstallmentView[];
    annexC1: SrbAnnexC1Entry[];
    optionElections: SrbOptionFormCode[];
    interProvinceSplits: SrbInterProvinceRow[];
  };
  complianceFlags: {
    rule16InvoiceScansRequired: boolean;
    row27RefundBankRequired: boolean;
    section73PendingCount: number;
    unappliedCarryForwardMismatch: boolean;
    missingOptionFormsCount: number;
  };
}

export interface SrbPortalReadiness {
  ready: boolean;
  /** True only when the invoice-based assisted SST-03 path is appropriate. */
  guidedFilingAllowed: boolean;
  blockers: string[];
  reminders: string[];
  checks: {
    label: string;
    ok: boolean;
    detail: string;
  }[];
}

export function buildSrbPortalMap(input: {
  period: TaxPeriod;
  businessName: string;
  registrationNo: string;
  sales: SrbSaleEntry[];
  purchases: SrbPurchaseEntry[];
  figures: SrbFigures;
  result: SrbReturnResult;
  packetFingerprint: string;
  continuity?: SrbCarryForwardSuggestion | null;
  dueDateProfile?: SrbDueDateProfile | null;
}): SrbPortalMap {
  const asOf = lastDayOfMonth(input.period);
  const quarterlyProfileUnsupported = input.result.problems.some(
    (problem) => problem.code === "srb_quarterly_profile_unsupported",
  ) || (
    input.dueDateProfile?.confirmedByUserFromESrbProfile === true &&
    input.dueDateProfile.returnFrequency === "quarterly"
  );
  const monthlyProfileConfirmed = isSrbDueDateProfileMonthlyConfirmed(input.dueDateProfile);
  const due = quarterlyProfileUnsupported
    ? null
    : getSrbDueDates(input.period, undefined, input.dueDateProfile ?? undefined);
  const r14a = input.result.bySr["14a"]?.amount ?? 0;
  const r14b = input.result.bySr["14b"]?.amount ?? 0;
  const r26 = input.result.balancePayable ?? 0;
  const mainReturnPayablePaisa = Math.max(0, r26 - r14a - r14b);
  const totalCashDepositPaisa =
    Math.max(0, r26) + input.result.posFeeRupees * 100;

  const section73PendingCount = input.result.problems.filter(
    (p) => p.code === "srb_section73_threshold" || p.code === "srb_section73_late_payment",
  ).length;
  const missingOptionFormsCount = input.result.problems.filter(
    (p) => p.code === "srb_option_form_missing",
  ).length;

  return {
    version: 1,
    authority: "SRB",
    portalUrl: "https://e.srb.gos.pk",
    formType: input.figures.amended ? "SST-03A" : "SST-03",
    isAmended: input.figures.amended,
    period: input.period,
    periodLabel: formatPeriod(input.period),
    dueDates: due && monthlyProfileConfirmed
      ? {
          annexC: due.annexC,
          payment: due.payment,
          returnFiling: due.returnFiling,
        }
      : null,
    baselineDateReferences: due && !monthlyProfileConfirmed
      ? {
          annexC: due.annexC,
          payment: due.payment,
          returnFiling: due.returnFiling,
        }
      : null,
    dueDateReview: {
      status: quarterlyProfileUnsupported
        ? "quarterly_profile_unsupported"
        : !due
          ? "unsupported_period"
          : due.overridesPendingProfileReview.length > 0
            ? "profile_review_required"
            : due.overridesApplied.length > 0
              ? "profile_scope_applied"
              : monthlyProfileConfirmed
                ? "monthly_baseline"
                : "profile_not_confirmed",
      profileReturnFrequency: input.dueDateProfile?.returnFrequency ?? null,
      profileUserReported: input.dueDateProfile?.confirmedByUserFromESrbProfile === true,
      monthlyProfileConfirmed,
      profilePortalVerified: false,
      pendingNotices: (due?.overridesPendingProfileReview ?? []).map((notice) => ({
        reference: notice.reference,
        sourceUrl: notice.sourceUrl,
        target: notice.target,
        date: notice.date,
        scopeLabel: notice.scope.label,
        note: notice.note ?? null,
      })),
      appliedNotices: (due?.overridesApplied ?? []).map((notice) => ({
        reference: notice.reference,
        sourceUrl: notice.sourceUrl,
        target: notice.target,
        date: notice.date,
        scopeLabel: notice.scope.label,
        note: notice.note ?? null,
      })),
    },
    businessName: input.businessName,
    registrationNo: input.registrationNo,
    packetFingerprint: input.packetFingerprint,
    challanSplit: {
      mainReturnPayablePaisa,
      withholdingRow14aPaisa: r14a,
      collectionAgentRow14bPaisa: r14b,
      posFeeRupees: input.result.posFeeRupees,
      totalCashDepositPaisa,
      withholdingHeadOfAccount: "B-02384",
      withholdingCprSeries: "S1",
    },
    sst03Rows: input.result.lines.map((line) => ({
      sr: line.sr,
      description: line.description,
      valueRupees: line.value === null ? null : paisaToRupees(line.value),
      amountRupees: line.amount === null ? null : paisaToRupees(line.amount),
      status: line.status,
    })),
    annexes: {
      annexC: input.sales.map((s) => {
        const rate = findAnyRateOption(s.rateId, asOf);
        return {
          docType: s.docType,
          docNo: s.docNo,
          docDate: s.docDate,
          buyerNtn: s.buyerNtn,
          buyerName: s.buyerName,
          buyerType: s.buyerType,
          cpc: s.cpc,
          portalRow: rate?.row ?? "9a",
          valueRupees: paisaToRupees(s.valueExclTax),
          taxRupees: paisaToRupees(s.salesTax),
          withheldRupees: paisaToRupees(s.stWithheld),
        };
      }),
      annexA: input.purchases.map((p) => ({
        docType: p.docType,
        docNo: p.docNo,
        docDate: p.docDate,
        supplierNtn: p.supplierNtn,
        supplierName: p.supplierName,
        supplierType: p.supplierType,
        kind: p.kind,
        code: p.kind === "GOODS" ? p.hsCode : p.cpc,
        valueRupees: paisaToRupees(p.valueExclTax),
        taxRupees: paisaToRupees(p.salesTax),
        nonCreditableRupees: paisaToRupees(p.nonCreditable),
        withheldAsAgentRupees: paisaToRupees(p.stWithheldAsAgent),
        // A reference alone does not establish payment or Rule 22A compliance.
        section73Verified: false,
      })),
      annexB: input.figures.annexBImports ?? [],
      annexD: input.figures.exports ?? [],
      annexEInstallments: input.result.annexEInstallments,
      annexC1: input.figures.annexC1Collections ?? [],
      optionElections: input.figures.optionElections ?? [],
      interProvinceSplits: input.figures.interProvinceSplits ?? [],
    },
    complianceFlags: {
      rule16InvoiceScansRequired: input.result.problems.some(
        (p) => p.code === "srb_evidence_needed",
      ),
      row27RefundBankRequired: input.result.problems.some(
        (p) => p.code === "srb_refund_bank_account",
      ),
      section73PendingCount,
      unappliedCarryForwardMismatch: Boolean(
        input.continuity && !input.continuity.row6Matches,
      ),
      missingOptionFormsCount,
    },
  };
}

export function buildSrbPortalReadiness(input: {
  result: SrbReturnResult;
  approvalCurrent: boolean;
  approvedPacket: SrbApprovalPacket | null;
  portalMap: SrbPortalMap;
}): SrbPortalReadiness {
  const blockers: string[] = [];
  const reminders: string[] = [];

  const hasFatal = input.result.problems.some(
    (p) => p.severity !== "warning",
  );
  const noInvoiceActivity = input.result.problems.some(
    (p) => p.code === "srb_no_invoices",
  );
  const quarterlyProfileUnsupported = input.result.problems.find(
    (p) => p.code === "srb_quarterly_profile_unsupported",
  );
  const lateFilingNeedsApproval = input.result.problems.some(
    (p) => p.code === "srb_late_needs_approval",
  );
  const lateFiling = input.result.problems.find(
    (p) => p.code === "srb_late_return",
  );
  const dueDateProfileReview = input.result.problems.find(
    (p) => p.code === "srb_due_date_profile_review",
  );
  const dueDateProfileUnconfirmed = input.result.problems.find(
    (p) => p.code === "srb_due_date_profile_unconfirmed",
  );
  const monthlyProfileConfirmed = input.portalMap.dueDateReview?.monthlyProfileConfirmed === true;
  const dueDates = input.portalMap.dueDates;
  const rule12WindowMonths = monthlyProfileConfirmed && dueDates
    ? findSrbRuleNumber("srb.filing.late_months_without_approval", dueDates.returnFiling)
    : null;
  if (!input.result.canEstimate || hasFatal) {
    blockers.push("Fix blocking invoice or calculation errors before filing on e-SRB.");
  }
  if (
    !input.approvalCurrent ||
    !input.approvedPacket ||
    input.approvedPacket.fingerprint !== input.portalMap.packetFingerprint
  ) {
    blockers.push("Approve the current worksheet before generating your portal filing record.");
  }
  if (lateFilingNeedsApproval) {
    const windowLabel = rule12WindowMonths === null
      ? "the applicable"
      : `${rule12WindowMonths}-month`;
    blockers.push(`This return is beyond ${windowLabel} Rule 12 filing window. SRB requires the Commissioner's approval before e-filing. TaxRocket's worksheet approval is not Commissioner approval; TaxRocket has no approval evidence path, so guided filing remains blocked.`);
  }
  if (dueDateProfileReview) {
    reminders.push(`${dueDateProfileReview.message} ${dueDateProfileReview.action}`);
  } else if (dueDateProfileUnconfirmed) {
    reminders.push(`${dueDateProfileUnconfirmed.message} ${dueDateProfileUnconfirmed.action}`);
  }
  for (const notice of input.portalMap.dueDateReview?.appliedNotices ?? []) {
    reminders.push(
      `${notice.reference} is applied to the ${notice.target === "return" ? "return filing" : notice.target === "payment" ? "payment" : "Annex-C"} due date using your user-reported e-SRB profile (${notice.scopeLabel}); TaxRocket has not verified the profile. ${notice.note ?? ""} Confirm the applicable date with SRB. Source: ${notice.sourceUrl}`,
    );
  }
  if (quarterlyProfileUnsupported) {
    reminders.push(`${quarterlyProfileUnsupported.message} ${quarterlyProfileUnsupported.action}`);
  }
  if (noInvoiceActivity) {
    reminders.push("No invoice activity is recorded. This invoice-based worksheet does not prepare a nil return; check whether e-SRB's separate nil-return process applies. Read-only portal checks remain available, but guided SST-03 filing is disabled for this empty worksheet.");
  }
  if (lateFiling) {
    reminders.push(`${lateFiling.message} The exact penalty is determined by SRB.`);
  }

  const flags = input.portalMap.complianceFlags;
  if (flags.unappliedCarryForwardMismatch) {
    reminders.push("Row 6 differs from last month's Row 19 — review or pull carry-forward.");
  }
  if (flags.missingOptionFormsCount > 0) {
    reminders.push("Confirm prescribed Option Forms (Forms B–S) are e-filed on e.srb.gos.pk.");
  }
  if (flags.section73PendingCount > 0) {
    reminders.push(
      `${flags.section73PendingCount} purchase(s) need supplier payment evidence review under Rule 22A(i), including exceptions.`,
    );
  }
  if (flags.rule16InvoiceScansRequired) {
    reminders.push("Rule 16 applies (input tax > 20% of output): keep purchase invoice scans ready.");
  }
  if (flags.row27RefundBankRequired) {
    reminders.push("Select your verified business IBAN in Row 27 for the refund claim.");
  }

  const checks = [
    {
      label: "TaxRocket local invoice and calculation checks (not legal eligibility)",
      ok: input.result.canEstimate && !hasFatal,
      detail: hasFatal
        ? "Blocking app-level issue(s) found."
        : "No app-level errors detected; SRB eligibility and portal status are not verified.",
    },
    {
      label: "Worksheet approved for current figures",
      ok:
        input.approvalCurrent &&
        input.approvedPacket?.fingerprint === input.portalMap.packetFingerprint,
      detail: input.approvalCurrent ? "Current approval matches" : "Needs approval",
    },
    {
      label: "Previous month Row 19 -> Row 6 carry-forward aligned",
      ok: !flags.unappliedCarryForwardMismatch,
      detail: flags.unappliedCarryForwardMismatch ? "Mismatch flagged" : "Aligned / N/A",
    },
    {
      label: "Supplier payment evidence review (Rule 22A)",
      ok: flags.section73PendingCount === 0,
      detail:
        flags.section73PendingCount === 0
          ? "No missing or late references flagged; references are not proof of compliance"
          : `${flags.section73PendingCount} item(s) flagged for payment review`,
    },
    {
      label: quarterlyProfileUnsupported
        ? "Rule 12 timing not calculated for unsupported quarterly profile"
        : dueDateProfileReview
          ? "Rule 12 window after profile-specific due-date review"
          : dueDateProfileUnconfirmed
            ? "Rule 12 timing not calculated until monthly profile confirmation"
            : `Commissioner approval after ${rule12WindowMonths ?? "the applicable"} months (Rule 12)`,
      ok: !lateFilingNeedsApproval && !dueDateProfileReview && !dueDateProfileUnconfirmed && !quarterlyProfileUnsupported,
      detail: quarterlyProfileUnsupported
        ? "This monthly-only workflow does not calculate quarterly due dates or Rule 12 timing."
        : dueDateProfileReview
          ? "A scoped SRB extension may apply; TaxRocket cannot confirm this profile or calculate late/approval timing."
          : dueDateProfileUnconfirmed
            ? "Return frequency is not confirmed from the user-reported e-SRB profile. Baseline dates are references only; late-return and Rule 12 timing are not calculated."
            : lateFilingNeedsApproval
              ? "Commissioner approval is required before e-filing; worksheet approval does not substitute and TaxRocket cannot verify Commissioner approval."
              : "No approval trigger identified from the entered date and currently loaded Rule 12 window; confirm current SRB notices.",
    },
    {
      label: quarterlyProfileUnsupported
        ? "Return period matches TaxRocket monthly support"
        : dueDateProfileUnconfirmed
          ? "Monthly return frequency not confirmed"
          : "Return period matches TaxRocket monthly support",
      ok: monthlyProfileConfirmed,
      detail: quarterlyProfileUnsupported
        ? "Quarterly SRB profiles are unsupported; this month is not a quarterly return."
        : dueDateProfileUnconfirmed
          ? "No user-confirmed monthly profile is saved. Guided filing is unavailable; read-only checks remain available."
          : "The user-reported profile is monthly; TaxRocket has not verified it. Monthly worksheet scope only.",
    },
  ];

  return {
    ready: blockers.length === 0,
    guidedFilingAllowed: blockers.length === 0 && !noInvoiceActivity && monthlyProfileConfirmed && !dueDateProfileReview && !dueDateProfileUnconfirmed && !quarterlyProfileUnsupported,
    blockers,
    reminders,
    checks,
  };
}
