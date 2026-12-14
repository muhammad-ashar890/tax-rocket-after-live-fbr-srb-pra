/**
 * Plain-language problem messages for the Sindh services return.
 *
 * Every message says what happened, why it matters and what to do. Nothing
 * shown to the user is a technical code; the code only identifies the message
 * for tests and logs.
 */

import type { ProblemSeverity, ProblemSheet, SalesTaxProblem } from "../types";

type Params = Record<string, string | number>;

interface Definition {
  severity: ProblemSeverity;
  message: (p: Params) => string;
  action: (p: Params) => string;
}

const DEFINITIONS: Record<string, Definition> = {
  srb_period_unsupported: {
    severity: "refuse",
    message: () => "Sindh services returns are supported from July 2025 onwards.",
    action: () => "Choose a month from July 2025 or later.",
  },
  srb_line_invalid: {
    severity: "error",
    message: (p) => `Line ${p.row}: ${p.detail}`,
    action: (p) => `Open line ${p.row} and correct it.`,
  },
  srb_duplicate_invoice: {
    severity: "error",
    message: (p) => `Lines ${p.first} and ${p.row} have the same document number (${p.docNo}). Each invoice is listed once.`,
    action: (p) => `Remove line ${p.row} or correct its number.`,
  },
  srb_note_original_missing: {
    severity: "warning",
    message: (p) => `Line ${p.row}: the ${p.noteType} refers to invoice ${p.original}, which is not in this month's list.`,
    action: () => "This is fine when the invoice belongs to an earlier month. Otherwise check the invoice number.",
  },
  srb_option_condition: {
    severity: "warning",
    message: (p) => `You chose "${p.label}" (${p.reference}). ${p.condition}`,
    action: (p) => p.optionRequired
      ? "Use this rate only if you have e-filed the reduced-rate option with SRB. Input tax credit is not allowed on these services."
      : "Use this rate only if you meet the condition above. Input tax credit is not allowed on these services.",
  },
  srb_exempt_condition: {
    severity: "warning",
    message: (p) => `You claimed "${p.label}" (${p.reference}). ${p.condition}`,
    action: () => "Verify that you meet all conditions above. Input tax on purchases used for exempt services cannot be claimed under section 15A(1)(a) and rule 22.",
  },
  srb_reduced_input_disallowed: {
    severity: "warning",
    message: (p) => `Line ${p.row}: this purchased service carries a reduced or specific rate (${p.rateLabel}). Under section 15A(1)(jj) and rule 22A(viiia), input tax credit on services taxed below 15% is generally inadmissible.`,
    action: () => "Mark the tax as non-creditable (reason 1) or set its Rule 22 attribution to non-claimable unless an explicit statutory exception applies.",
  },
  srb_reduced_rate_inputs: {
    severity: "warning",
    message: (p) => p.suggested
      ? `You have reduced-rate, exempt, exported, or out-of-Sindh services. Under rule 22(3), about ${p.suggested} of your common input tax cannot be claimed, and no apportionment or non-creditable amount is applied yet.`
      : "You have sales at a reduced rate. Input tax on purchases used for them cannot be claimed (rule 22), and no amount is entered for it.",
    action: () => "Turn on \"Automatically apply Rule 22 apportionment\" or enter the non-creditable amount on the figures step.",
  },
  srb_capital_non_exclusive: {
    severity: "warning",
    message: () => "You entered capital/fixed assets input credit (Row 3) while also reporting reduced-rate, exempt, exported, or out-of-Sindh services. Under section 15A(1)(f), capital-goods input tax is only admissible if used exclusively for taxable services.",
    action: () => "Confirm that the Row 3 Annex-E assets are exclusively for taxable services, or clear/adjust Row 3.",
  },
  srb_refund_bank_account: {
    severity: "warning",
    message: () => "This return claims a refund (Row 16 capital/fixed assets, Row 18 June end-of-year claim, or Row 26 overpayment).",
    action: () => "Select your refund bank account in Row 27 when filing on the SRB portal.",
  },
  srb_unregistered_supplier_tax: {
    severity: "warning",
    message: (p) => `Line ${p.row}: an unregistered supplier shows sales tax on the invoice. No input tax can be claimed on it.`,
    action: () => "We treated the whole tax as non-creditable. Check whether the supplier is really unregistered.",
  },
  srb_cpc_not_full: {
    severity: "warning",
    message: (p) => `Line ${p.row}: the service code ${p.cpc} is not a full five-digit code.`,
    action: () => "The portal may ask for the full five-digit code. Pick the most specific code for the service.",
  },
  srb_evidence_needed: {
    severity: "warning",
    message: () => "Estimated current-month input exceeds 20% of output. Rule 16 requires scanned invoices when its conditions apply; this estimate does not establish eligibility or the final amount claimed.",
    action: () => "Review the claimed goods and services input and keep the relevant scanned invoices ready for the portal.",
  },
  srb_no_invoices: {
    severity: "warning",
    message: () => "TaxRocket has no invoices recorded for this month. This alone does not show that your activity or return is nil.",
    action: () => "Check for missing records or other activity first. If nothing is due, verify that the current official e-SRB nil-return process applies; otherwise add the missing invoices. This invoice-based worksheet is not a nil return.",
  },
  srb_output_negative: {
    severity: "warning",
    message: (p) => `Credit notes are larger than the sales in row ${p.row}, which makes the output tax negative.`,
    action: () => "Check the credit notes and the months they belong to.",
  },
  srb_quarterly_profile_unsupported: {
    severity: "warning",
    message: () => "The e-SRB profile was reported as quarterly, but TaxRocket prepares monthly SRB worksheets only. This monthly draft is not a converted quarterly return.",
    action: () => "Do not use this monthly worksheet for guided filing. Confirm the prescribed quarterly period and deadlines with SRB; read-only portal checks remain available.",
  },
  srb_due_date_profile_unconfirmed: {
    severity: "warning",
    message: () => "No user-confirmed monthly e-SRB profile is saved. Any displayed Rule 13A/14 monthly dates are baseline references only, not confirmed deadlines for this taxpayer; late-return and Rule 12 timing are not calculated.",
    action: () => "Check the official e-SRB profile and record the return frequency and complete registered service CPC list. TaxRocket does not verify these details; confirm applicable deadlines and current notices with SRB.",
  },
  srb_due_date_profile_review: {
    severity: "warning",
    message: (p) => `${p.reference} records a return-date extension for ${p.scope} through ${p.extendedDate}. TaxRocket cannot confirm that this taxpayer profile qualifies; the baseline date is shown only for reference.`,
    action: (p) => `${p.note} Confirm the registered service CPC and applicable due date with SRB before relying on any late-day, penalty, or Rule 12 approval calculation.`,
  },
  srb_late_return: {
    severity: "warning",
    message: (p) => `TaxRocket estimates that the return was due on ${p.due} and is ${p.days} day(s) late, with an indicative late-return penalty of ${p.penalty} at the catalogued rate. Confirm the applicable due date, extension and actual penalty with SRB.`,
    action: () => "Check current SRB notices and confirm the actual late-return penalty with SRB. This estimate is not a penalty assessment.",
  },
  srb_late_needs_approval: {
    severity: "warning",
    message: (p) => `The return is beyond the ${p.months}-month Rule 12 filing window after its prescribed due date. E-filing then requires the Commissioner's approval.`,
    action: () => "Contact your SRB tax office. TaxRocket's worksheet approval is not Commissioner approval, and TaxRocket does not record or verify the Commissioner's approval.",
  },

  srb_credit_forward: {
    severity: "warning",
    message: () => "Your input tax is more than your output tax, so a credit will be carried forward.",
    action: (p) => p.june
      ? "This is the June return: the credit shows as an end-of-year refund claim in row 18."
      : "The credit moves to next month's return as row 6.",
  },
  srb_option_form_missing: {
    severity: "warning",
    message: (p) => `You used "${p.label ?? "this reduced rate"}" which requires ${p.formLabel ?? "the prescribed Option Form"} (${p.ruleRef ?? "SRB Rules 2011"}) to be e-filed, and it is not ticked under Option Forms.`,
    action: (p) => `${p.deadlineRule ?? "E-file the option within 21 days of FY start."} If you already e-filed it on e.srb.gos.pk, tick it in Step 8 (Option Forms).`,
  },
  srb_wh_exempt_service: {
    severity: "warning",
    message: (p) => `Line ${p.row ?? "?"}: you withheld tax as agent on "${p.category ?? "this service"}". Under Withholding Rules 2014 (${p.ruleRef ?? "Rule 3(1) proviso"}), SRB-registered active providers of this service are exempt (0% withholding).`,
    action: () => "Remove the withheld amount if the provider is SRB-registered and Active on ATL.",
  },
  srb_wh_unregistered_missing: {
    severity: "warning",
    message: (p) => `Line ${p.row ?? "?"}: supplier is unregistered and no withholding tax was entered. Under Rule 1(2)(g) & Rule 3(4), an SRB-registered recipient must withhold 100% of applicable sales tax.`,
    action: () => "Enter 100% withheld tax in Annex-A (Row 14a) and deposit under Head B-02384 with \"S1\" CPR.",
  },
  srb_wh_advert_rent_rate: {
    severity: "warning",
    message: (p) => `Line ${p.row ?? "?"}: "${p.cpc ?? "this CPC"}" falls under ${p.ruleRef ?? "Withholding Rules 2014"}, which requires 100% withholding of sales tax instead of partial withholding.`,
    action: () => "Update the tax withheld as agent to 100% of the sales tax and deposit under Head B-02384.",
  },
  srb_wh_deposit_guidance: {
    severity: "warning",
    message: (p) => `You withheld ${p.amount ?? "tax"} as withholding agent (Row 14a). Deposit it separately under Sindh Government Head "B-02384" using an "S1" series CPR.`,
    action: () => "Issue Form SSTW-05 notice and Form SSTW-06 deduction certificate to the supplier. As an SRB-registered person, declare it here in SST-03 instead of filing SSTW-03.",
  },
  srb_collection_agent_deposit: {
    severity: "warning",
    message: (p) => `Annex-C1 collection agent liability of ${p.amount ?? "tax"} is included in Row 14b.`,
    action: () => "Deposit Row 14b in full under Head \"B-02384\" by the 15th of next month without any input tax deduction or adjustment.",
  },
  srb_pos_fee_due: {
    severity: "warning",
    message: (p) => `SRB-integrated POS service fee: ${p.count ?? 0} invoice(s) × Re 1 = ${p.amount ?? "Rs 0.00"} payable separately under Rule 5 of OIB Rules 2022 (SRB-3-4/25/2026).`,
    action: () => "Deposit the POS service fee alongside the return by the due date and ensure your POS vendor holds Active SRB ATL status (Rule 8).",
  },
  srb_import_credit_unreviewed: {
    severity: "error",
    message: () => "One or more Annex B import entries have not been reviewed for non-creditable tax, or their amounts are inconsistent.",
    action: () => "Open Your figures, review each GD and enter the non-creditable part, including 0 if applicable. Remove any old duplicate amount from other manual Row 4 adjustments.",
  },
  srb_import_credit_review: {
    severity: "warning",
    message: () => "Import taxes entered in Annex B are included provisionally; the app cannot determine whether each amount is creditable.",
    action: () => "Check the goods declaration, the applicable import tax rules, asset classification and credit restrictions. Enter each non-creditable import amount in Annex B; it flows to row 4. Avoid duplicate manual adjustments. Seek professional advice if unsure.",
  },
  srb_import_vat_missing: {
    severity: "warning",
    message: (p) => `Annex-B import ${p.gdNo ?? "GD"} is marked as a commercial import with no value addition tax entered.`,
    action: () => "Check the GD and applicable rules; zero may be correct. An entered amount does not by itself establish a credit entitlement.",
  },
  srb_section73_threshold: {
    severity: "warning",
    message: (p) => `Line ${p.row ?? "?"}: purchase from ${p.supplierName ?? "supplier"} (${p.amount ?? ""}) has no supplier payment reference recorded.`,
    action: () => "Review SRB Rule 22A(i), the applicable exceptions, payment timing and supporting evidence. A missing app reference alone does not establish non-compliance.",
  },
  srb_section73_late_payment: {
    severity: "warning",
    message: (p) => `Line ${p.row ?? "?"}: recorded payment date for ${p.supplierName ?? "supplier"} (${p.paidDate ?? ""}) is more than 180 days after the invoice date (${p.docDate ?? ""}).`,
    action: () => "Review Rule 22A(i), applicable exceptions and supporting evidence with your tax adviser. A recorded reference alone does not establish compliance.",
  },
  srb_carry_forward_mismatch: {
    severity: "warning",
    message: (p) => `Row 6 (Credit brought forward) is ${p.entered ?? "Rs 0.00"}, whereas last month's Row 19 (Net credit carried forward) was ${p.previousRow19 ?? "Rs 0.00"}.`,
    action: () => "Use \"Pull from last month\" in Step 8 (Your figures) to align Row 6 with last month's Row 19 before filing.",
  },
  srb_annex_e_carryover_available: {
    severity: "warning",
    message: (p) => `Last month has ${p.count ?? 1} active Chapter 84/85 Section 15B capital asset installment(s) eligible for 1/12th credit this month that are not in Annex-E yet.`,
    action: () => "Click \"Pull from last month\" in Step 8 (Your figures) to carry over the remaining monthly 1/12th installments.",
  },
};

export function makeSrbProblem(
  code: string,
  sheet: ProblemSheet,
  row: number | null,
  params: Params = {},
): SalesTaxProblem {
  const definition = DEFINITIONS[code];
  if (!definition) throw new Error(`Unknown problem code ${code}.`);
  const merged: Params = { sheet, ...params, ...(row === null ? {} : { row }) };
  return {
    code,
    severity: definition.severity,
    sheet,
    row,
    message: definition.message(merged),
    action: definition.action(merged),
  };
}

export const SRB_PROBLEM_CODES = Object.keys(DEFINITIONS);
