/**
 * e-SRB Portal Upload Packs & Submission Recording Helpers (e.srb.gos.pk).
 *
 * Produces portal-ready RFC-4180 CSV annex files, a return-specific step-by-step
 * filing checklist, and validates PSID / S1 CPR / SRB submission records.
 */

import { isValidIso, lastDayOfMonth } from "../dates";
import { formatRupees } from "../money";
import { findAnyRateOption, getSrbDueDates, isSrbDueDateProfileMonthlyConfirmed, type SrbDueDateProfile } from "../rules/srb-services";
import type { TaxPeriod } from "../types";
import type {
  SrbFigures,
  SrbPurchaseEntry,
  SrbReturnResult,
  SrbSaleEntry,
} from "./types";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function csvEscape(val: unknown): string {
  const s = String(val ?? "");
  if (/[",\r\n]/.test(s)) {
    return `"${s.replaceAll('"', '""')}"`;
  }
  return s;
}

const pkrString = (paisa: number): string => (Math.round(paisa) / 100).toFixed(2);

export function buildSrbAnnexCCsv(input: {
  registrationNo: string;
  period: TaxPeriod;
  sales: SrbSaleEntry[];
}): string {
  const asOf = lastDayOfMonth(input.period);
  const lines: string[] = [
    [
      "SellerRegistration",
      "DocType",
      "DocNo",
      "DocDate",
      "BuyerNTN",
      "BuyerName",
      "BuyerType",
      "CPC",
      "Rate",
      "PortalRow",
      "ValueExclTax",
      "SalesTax",
      "WithheldByBuyer",
      "OriginalDocNo",
      "Reason",
    ]
      .map(csvEscape)
      .join(","),
  ];

  for (const s of input.sales) {
    const rate = findAnyRateOption(s.rateId, asOf);
    const rateDisplay =
      rate?.rate !== null && rate?.rate !== undefined
        ? `${(rate.rate * 100).toFixed(2).replace(/\.?0+$/, "")}%`
        : rate?.label ?? s.rateId;
    lines.push(
      [
        input.registrationNo,
        s.docType,
        s.docNo,
        s.docDate,
        s.buyerNtn,
        s.buyerName,
        s.buyerType,
        s.cpc,
        rateDisplay,
        rate?.row ?? "9a",
        pkrString(s.valueExclTax),
        pkrString(s.salesTax),
        pkrString(s.stWithheld),
        s.originalDocNo,
        s.reason,
      ]
        .map(csvEscape)
        .join(","),
    );
  }
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

export function buildSrbAnnexACsv(input: {
  registrationNo: string;
  period: TaxPeriod;
  purchases: SrbPurchaseEntry[];
}): string {
  const asOf = lastDayOfMonth(input.period);
  const lines: string[] = [
    [
      "BuyerRegistration",
      "DocType",
      "DocNo",
      "DocDate",
      "SupplierNTN",
      "SupplierName",
      "SupplierType",
      "PurchaseKind",
      "CPC_Or_HSCode",
      "Rate",
      "ValueExclTax",
      "SalesTax",
      "NonCreditableTax",
      "NonCreditableReason",
      "WithheldAsAgent",
      "Rule22Attribution",
      "OriginalDocNo",
      "Reason",
    ]
      .map(csvEscape)
      .join(","),
  ];

  for (const p of input.purchases) {
    const rate = p.kind === "SERVICES" && p.rateId ? findAnyRateOption(p.rateId, asOf) : null;
    const rateDisplay =
      p.kind === "GOODS"
        ? `${((p.goodsRate ?? 0) * 100).toFixed(2).replace(/\.?0+$/, "")}%`
        : rate?.rate !== null && rate?.rate !== undefined
          ? `${(rate.rate * 100).toFixed(2).replace(/\.?0+$/, "")}%`
          : rate?.label ?? p.rateId;
    lines.push(
      [
        input.registrationNo,
        p.docType,
        p.docNo,
        p.docDate,
        p.supplierNtn,
        p.supplierName,
        p.supplierType,
        p.kind,
        p.kind === "GOODS" ? p.hsCode : p.cpc,
        rateDisplay,
        pkrString(p.valueExclTax),
        pkrString(p.salesTax),
        pkrString(p.nonCreditable),
        p.nonCreditableReason,
        pkrString(p.stWithheldAsAgent),
        p.attribution ?? "COMMON",
        p.originalDocNo,
        p.reason,
      ]
        .map(csvEscape)
        .join(","),
    );
  }
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

export function buildSrbPortalChecklist(input: {
  businessName: string;
  registrationNo: string;
  period: TaxPeriod;
  result: SrbReturnResult;
  figures: SrbFigures;
  salesCount: number;
  purchasesCount: number;
  dueDateProfile?: SrbDueDateProfile | null;
}): string {
  const due = getSrbDueDates(input.period, undefined, input.dueDateProfile ?? undefined);
  const profileScopedExtensions = due?.overridesPendingProfileReview ?? [];
  const profileScopedExtensionsApplied = due?.overridesApplied ?? [];
  const monthlyProfileConfirmed = isSrbDueDateProfileMonthlyConfirmed(input.dueDateProfile);
  const baselineDateLabel = (date: string | undefined) =>
    !date
      ? "the applicable deadline confirmed with SRB"
      : monthlyProfileConfirmed
        ? date
        : `a deadline confirmed with SRB (monthly baseline reference ${date}; return profile not confirmed)`;
  const periodLabel = `${MONTHS[input.period.month - 1]} ${input.period.year}`;
  const dueDateSummary = !due
    ? "Tax period outside supported SRB calendar; due dates are not calculated."
    : monthlyProfileConfirmed
      ? `Monthly dates based on user-reported profile (not portal-verified): Annex-C baseline ${due.annexC} | Payment baseline ${due.payment} | ${profileScopedExtensionsApplied.length > 0 ? "SST-03 profile-scoped return date" : "SST-03 monthly baseline"} ${due.returnFiling}. Confirm current notices and applicability with SRB.`
      : `Monthly baseline references only (return frequency not confirmed; not taxpayer-specific deadlines): Annex-C ${due.annexC} | Payment ${due.payment} | SST-03 ${due.returnFiling}. Confirm profile and applicable dates with SRB.`;
  if (
    input.dueDateProfile?.confirmedByUserFromESrbProfile === true &&
    input.dueDateProfile.returnFrequency === "quarterly"
  ) {
    return [
      "e-SRB READ-ONLY PROFILE CHECK — MONTHLY WORKSHEET NOT APPLICABLE",
      `Business: ${input.businessName || "Unlisted"}`,
      `SNTN / NTN: ${input.registrationNo || "Not set"}`,
      `Tax Period: ${periodLabel}`,
      "The return frequency was reported as quarterly from the official e-SRB profile. TaxRocket supports monthly worksheets only and has not converted this month into a quarterly return.",
      "No monthly Annex-C, payment, return deadline, late-day, or Rule 12 calculation is shown. Confirm the prescribed quarterly period and deadlines with SRB; use this file for read-only checks only.",
    ].join("\n");
  }
  const out: string[] = [
    `e-SRB PORTAL FILING CHECKLIST (e.srb.gos.pk) — FORM SST-03`,
    `Business: ${input.businessName || "Unlisted"}`,
    `SNTN / NTN: ${input.registrationNo || "Not set"}`,
    `Tax Period: ${periodLabel}`,
    "Scope: This TaxRocket checklist supports monthly SRB returns only. SRB permits quarterly returns for specified classes of persons; if your e-SRB profile is quarterly or unknown, do not use this monthly checklist or guided filing. Check the return frequency shown on your official e-SRB profile; TaxRocket cannot verify it.",
    dueDateSummary,
    ...profileScopedExtensions.map((notice) =>
      `PROFILE-SCOPED NOTICE NOT APPLIED: ${notice.reference} may extend return e-filing to ${notice.date} only for ${notice.scope.label}. ${notice.note ?? ""} TaxRocket cannot confirm your registered profile, so it does not apply this extension or calculate late days/Rule 12 timing for this period. Confirm your applicable deadline with SRB. Source: ${notice.sourceUrl}`,
    ),
    ...profileScopedExtensionsApplied.map((notice) =>
      `PROFILE-SCOPED NOTICE APPLIED: ${notice.reference} extends return e-filing to ${notice.date} only for ${notice.scope.label}. This calculation relies on your user-reported e-SRB profile; TaxRocket has not verified it. ${notice.note ?? ""} Confirm applicability with SRB. Source: ${notice.sourceUrl}`,
    ),
    "",
  ];

  let step = 1;
  if ((input.figures.optionElections ?? []).length > 0) {
    out.push(
      `${step++}. VERIFY OPTION FORMS: Confirm e-filed status on e.srb.gos.pk for: ${input.figures.optionElections.join(", ")} (due within 21 days of FY start with 2 witnesses).`,
    );
  }
  out.push(
    `${step++}. SUBMIT ANNEX-C (SALES): Upload or enter ${input.salesCount} sale line(s) by ${baselineDateLabel(due?.annexC)}. Cross-check Row 9a (${formatRupees(input.result.bySr["9a"]?.amount ?? 0)}) and Row 9b (${formatRupees(input.result.bySr["9b"]?.amount ?? 0)}).`,
  );
  out.push(
    monthlyProfileConfirmed
      ? `    Rule 13A monthly baseline: partial Annex-C by ${due?.annexC ?? "the applicable deadline confirmed with SRB"}; complete it with SST-03 by ${baselineDateLabel(due?.returnFiling)}. Collection agents must file Annex-C1 Table-I by ${baselineDateLabel(due?.annexC)} when applicable.`
      : `    Rule 13A/14 dates above are monthly baseline references only. Confirm that this monthly workflow applies and verify the prescribed Annex-C, payment and return deadlines with SRB before relying on them.`,
  );
  out.push(
    `${step++}. SUBMIT ANNEX-A (PURCHASES): Enter ${input.purchasesCount} domestic purchase line(s). Cross-check Row 1 (${formatRupees(input.result.bySr["1"]?.amount ?? 0)}) and Row 4 (${formatRupees(input.result.bySr["4"]?.amount ?? 0)}).`,
  );
  if ((input.figures.annexBImports ?? []).length > 0) {
    out.push(
      `${step++}. SUBMIT ANNEX-B (IMPORTS): Enter ${input.figures.annexBImports.length} customs GD(s) excluding fixed assets. Cross-check Row 2 (${formatRupees(input.result.bySr["2"]?.amount ?? 0)}).`,
    );
  }
  if ((input.figures.annexEAssets ?? []).length > 0 || (input.result.bySr["3"]?.amount ?? 0) > 0) {
    out.push(
      `${step++}. SUBMIT ANNEX-E (CAPITAL GOODS s.15B): Verify Row 3 (${formatRupees(input.result.bySr["3"]?.amount ?? 0)}) and Row 14 (${input.figures.carryForwardCapital14 ? "Yes — carry forward" : "No — refund in Row 16"}).`,
    );
  }
  if ((input.figures.exports ?? []).length > 0) {
    out.push(
      `${step++}. SUBMIT ANNEX-D (EXPORTS): Enter ${input.figures.exports.length} export row(s) totalling ${formatRupees(input.result.bySr["10"]?.value ?? 0)} in Row 10.`,
    );
  }
  if ((input.figures.annexC1Collections ?? []).length > 0) {
    out.push(
      `${step++}. SUBMIT ANNEX-C1 (COLLECTION AGENT): E-file applicable Table-I data by ${baselineDateLabel(due?.annexC)}. Enter ${input.figures.annexC1Collections.length} row(s) and verify Row 14b (${formatRupees(input.result.bySr["14b"]?.amount ?? 0)}).`,
    );
  }

  const r14a = input.result.bySr["14a"]?.amount ?? 0;
  const r14b = input.result.bySr["14b"]?.amount ?? 0;
  const r26 = input.result.balancePayable ?? 0;
  const r13PlusAgent = Math.max(0, r26 - r14a - r14b);

  out.push(`${step++}. CREATE PSID & PAY BY ${baselineDateLabel(due?.payment)}:`);
  if (r13PlusAgent > 0) {
    out.push(
      `    - Main Sindh Sales Tax return payable: ${formatRupees(r13PlusAgent)}`,
    );
  }
  if (r14a > 0) {
    out.push(
      `    - Withholding as agent (Row 14a): ${formatRupees(r14a)} -> Head "B-02384", "S1" series CPR; issue Form SSTW-05 & SSTW-06.`,
    );
  }
  if (r14b > 0) {
    out.push(
      `    - Collection agent tax (Row 14b): ${formatRupees(r14b)} -> Head "B-02384" in full without input offset.`,
    );
  }
  if (input.result.posFeeRupees > 0) {
    out.push(
      `    - OIB POS service fee: ${formatRupees(input.result.posFeeRupees * 100)} (${input.figures.posInvoiceCount} invoices x Re 1).`,
    );
  }
  if (r26 <= 0 && r14a === 0 && r14b === 0) {
    out.push(`    - Balance payable (Row 26): ${formatRupees(r26)} (no tax payment required unless POS fee applies).`);
  }

  if (input.result.problems.some((p) => p.code === "srb_evidence_needed")) {
    out.push(
      `${step++}. ATTACH RULE 16 SCANS: Input tax exceeds 20% of output tax — keep scanned copies of purchase invoices ready to upload.`,
    );
  }
  if (input.result.problems.some((p) => p.code === "srb_refund_bank_account")) {
    out.push(
      `${step++}. SELECT REFUND BANK ACCOUNT (ROW 27): Choose your verified business IBAN on the portal for Row 16 / Row 18 / Row 26 refund.`,
    );
  }
  const returnDeadlineLabel = profileScopedExtensions.length > 0
    ? `a deadline confirmed with SRB (Rule 14 monthly baseline reference ${due?.returnFiling})`
    : profileScopedExtensionsApplied.length > 0
      ? `the profile-scoped date ${due?.returnFiling} (based on user-reported profile; verify with SRB)`
      : monthlyProfileConfirmed
        ? `the Rule 14 monthly baseline ${due?.returnFiling ?? "confirmed with SRB"} (based on user-reported profile; check current notices)`
        : due?.returnFiling
          ? `a deadline confirmed with SRB (monthly baseline reference ${due.returnFiling}; return frequency not confirmed)`
          : "the applicable return due date confirmed with SRB";
  out.push(
    `${step++}. VERIFY AND E-FILE SST-03 BY ${returnDeadlineLabel}: After portal submission, record the return reference from the official acknowledgement. Enter PSID/CPR separately as payment details; a PSID alone does not prove return submission. This app records your report and does not independently verify the portal receipt.`,
  );

  return out.join("\n");
}

export interface SrbSubmissionInput {
  psidNo: string;
  srbReferenceNo: string;
  cprMain: string;
  cprWithholdingS1: string;
  paymentDate: string;
  notes: string;
  acknowledgementReviewed: boolean;
}

export function validateSrbSubmissionInput(
  raw: Partial<Record<keyof SrbSubmissionInput, unknown>>,
):
  | { ok: true; value: SrbSubmissionInput }
  | { ok: false; error: string } {
  const clean = (v: unknown, max: number) =>
    String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

  const psidNo = clean(raw.psidNo, 40);
  const srbReferenceNo = clean(raw.srbReferenceNo, 60);
  const cprMain = clean(raw.cprMain, 40);
  const cprWithholdingS1 = clean(raw.cprWithholdingS1, 40);
  const paymentDate = clean(raw.paymentDate, 10);
  const notes = clean(raw.notes, 240);
  const acknowledgementReviewed = raw.acknowledgementReviewed === true;

  if (/\b(password|passcode|otp|one[-\s]?time(?:\s+password)?|captcha|pin)\b/i.test(notes)) {
    return {
      ok: false,
      error: "Remove passwords, PINs, OTPs, and CAPTCHA text from notes. TaxRocket must not collect e-SRB login secrets.",
    };
  }
  if (!acknowledgementReviewed) {
    return {
      ok: false,
      error: "Confirm that you reviewed the official e-SRB acknowledgement before recording your report.",
    };
  }
  if (!srbReferenceNo) {
    return {
      ok: false,
      error: "Enter the return reference shown on the official e-SRB acknowledgement. A PSID is a payment identifier, not proof that the return was submitted.",
    };
  }
  if (psidNo && !/^[A-Za-z0-9-]{6,40}$/.test(psidNo)) {
    return {
      ok: false,
      error: "PSID should be 6 to 40 letters, digits, or hyphens.",
    };
  }
  if (paymentDate && !isValidIso(paymentDate)) {
    return {
      ok: false,
      error: "Payment date must be a real YYYY-MM-DD date.",
    };
  }
  return {
    ok: true,
    value: {
      psidNo,
      srbReferenceNo,
      cprMain,
      cprWithholdingS1,
      paymentDate,
      notes,
      acknowledgementReviewed,
    },
  };
}
