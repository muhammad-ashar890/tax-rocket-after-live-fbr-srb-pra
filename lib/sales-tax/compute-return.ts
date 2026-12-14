/**
 * Builds an ESTIMATE of the monthly sales tax return (FBR goods, trader).
 *
 * Every amount is whole paisa. The formulas follow the IRIS return layout in
 * the official FBR filing guide. IRIS's own figure is final; this result is
 * only shown as an estimate so the user can review invoices before opening
 * IRIS.
 *
 * If anything cannot be estimated safely (unsupported sale type, an invoice
 * IRIS would reject, a missing rule), no figures are produced at all.
 */

import { evaluateAtlStatuses } from "./compliance";
import { isValidPeriod, lastDayOfMonth } from "./dates";
import {
  checkExports,
  checkImports,
  checkPurchaseRows,
  checkSalesRows,
} from "./invoice-checks";
import { formatRupees, paisaToRupees, percentOfFloor, type Paisa } from "./money";
import { makeProblem } from "./problems";
import {
  findRuleNumber,
  saleTypeTreatment,
} from "./rules/fbr-goods/catalog";
import type {
  PurchaseInvoiceRow,
  ReturnAdjustments,
  ReturnInput,
  ReturnLine,
  ReturnResult,
  SalesInvoiceRow,
  SalesTaxProblem,
  SectionEightB,
} from "./types";

const ZERO_ADJUSTMENTS: ReturnAdjustments = {
  creditBroughtForward: 0,
  inadmissible6a: 0,
  nonCreditable7: 0,
  inadmissible7a: 0,
  allowance7b: 0,
  arrears23: 0,
  refundClaimed29: 0,
  taxPaidPreviousReturn36: 0,
};

const ADJUSTMENT_LABELS: Record<keyof ReturnAdjustments, string> = {
  creditBroughtForward: "Line 6, credit brought forward",
  inadmissible6a: "Line 6a, inadmissible input tax",
  nonCreditable7: "Line 7, non-creditable input tax",
  inadmissible7a: "Line 7a, inadmissible credit",
  allowance7b: "Line 7b, allowance of input credit",
  arrears23: "Line 23, arrears",
  refundClaimed29: "Line 29, refund claimed",
  taxPaidPreviousReturn36: "Line 36, tax paid on the previous return",
};

const ESTIMATE_NOTE =
  "Estimate. IRIS applies the section 8B limit itself; its figure is final.";

function signOf(documentType: string): number {
  return documentType === "Credit Note" ? -1 : 1;
}

function blocks(problems: SalesTaxProblem[]): boolean {
  return problems.some((p) => p.severity === "refuse" || p.severity === "error");
}

function emptyResult(
  input: ReturnInput,
  problems: SalesTaxProblem[],
): ReturnResult {
  return {
    isEstimate: true,
    canEstimate: false,
    period: input.period,
    problems,
    lines: [],
    bySr: {},
    balancePayable: null,
    rulesUsed: [],
  };
}

interface Bucket {
  gross: Paisa;
  taxable: Paisa;
  tax: Paisa;
}

function newBucket(): Bucket {
  return { gross: 0, taxable: 0, tax: 0 };
}

function line(
  sr: string,
  code: string | null,
  description: string,
  status: ReturnLine["status"],
  amounts: { gross?: Paisa | null; taxable?: Paisa | null; tax?: Paisa | null },
  note: string | null = null,
): ReturnLine {
  return {
    sr,
    code,
    description,
    grossValue: amounts.gross === undefined ? null : amounts.gross,
    taxableValue: amounts.taxable === undefined ? null : amounts.taxable,
    salesTax: amounts.tax === undefined ? null : amounts.tax,
    status,
    note,
  };
}

export function computeSalesTaxReturn(input: ReturnInput): ReturnResult {
  const problems: SalesTaxProblem[] = [];

  if (!isValidPeriod(input.period)) {
    return emptyResult(input, [makeProblem("invalid_period", "return", null)]);
  }
  const asOf = lastDayOfMonth(input.period);

  // Inputs the user supplies.
  const adjustments: ReturnAdjustments = { ...ZERO_ADJUSTMENTS, ...(input.adjustments || {}) };
  for (const key of Object.keys(ZERO_ADJUSTMENTS) as Array<keyof ReturnAdjustments>) {
    const value = adjustments[key];
    if (!Number.isSafeInteger(value) || value < 0) {
      problems.push(makeProblem("adjustment_invalid", "return", null, { field: ADJUSTMENT_LABELS[key] }));
    }
  }
  const defaultCap = findRuleNumber("fbr.s8b.cap_percent", asOf);
  if (defaultCap === null) {
    problems.push(makeProblem("rule_missing", "return", null, { rule: "input tax limit (section 8B)" }));
  }
  const eightB: SectionEightB = {
    excluded: false,
    capPercent: defaultCap === null ? 0 : defaultCap,
    ...(input.section8B || {}),
  };
  if (
    !Number.isInteger(eightB.capPercent) ||
    eightB.capPercent < 1 ||
    eightB.capPercent > 100
  ) {
    problems.push(makeProblem("cap_percent_invalid", "return", null));
  }

  // Invoice and record checks.
  const atlEntries = input.atlRegistry?.entries ?? [];
  const allowExtraTax = input.extraTaxFed?.allowExtraTax === true;
  const allowFedInStMode = input.extraTaxFed?.allowFedInStMode === true;
  const salesOpts =
    input.furtherTaxExemption ||
    input.digitalInvoicing ||
    atlEntries.length > 0 ||
    allowExtraTax
      ? {
          ...(input.furtherTaxExemption
            ? { furtherTaxExemption: input.furtherTaxExemption }
            : {}),
          ...(input.digitalInvoicing
            ? { digitalInvoicing: input.digitalInvoicing }
            : {}),
          ...(atlEntries.length > 0 ? { atlEntries } : {}),
          ...(allowExtraTax ? { allowExtraTax: true } : {}),
        }
      : undefined;
  const purchOpts =
    atlEntries.length > 0 || allowExtraTax || allowFedInStMode
      ? {
          ...(atlEntries.length > 0 ? { atlEntries } : {}),
          ...(allowExtraTax ? { allowExtraTax: true } : {}),
          ...(allowFedInStMode ? { allowFedInStMode: true } : {}),
        }
      : undefined;
  problems.push(...checkSalesRows(input.sales, input.period, salesOpts));
  problems.push(...checkPurchaseRows(input.purchases, input.period, purchOpts));
  problems.push(...checkImports(input.imports, { allowValueAdditionTax: true }));
  problems.push(...checkExports(input.exports));

  const tier1Enabled = input.tier1NonPos?.enabled === true;
  const rawReversal6c = input.tier1NonPos?.reversal6c ?? 0;
  if (!Number.isSafeInteger(rawReversal6c) || rawReversal6c < 0) {
    problems.push(
      makeProblem("adjustment_invalid", "return", null, {
        field: "Line 6c, reversal of inadmissible input tax",
      }),
    );
  }

  const stwh = input.stwh ?? {};
  const stwhChecks: Array<[string, number | undefined]> = [
    ["Line 16, sales tax withheld by buyers (Eleventh Schedule)", stwh.withheldByBuyers16],
    ["Line 22, sales tax withheld as withholding agent (Eleventh Schedule)", stwh.withheldAsAgent22],
  ];
  for (const [label, val] of stwhChecks) {
    if (val !== undefined && (!Number.isSafeInteger(val) || val < 0)) {
      problems.push(makeProblem("adjustment_invalid", "return", null, { field: label }));
    }
  }

  const sro = input.sro2271 ?? {};
  const sroNumericChecks: Array<[string, number | undefined]> = [
    ["Line 1a, additional sales tax input (steel)", sro.steelMelterInput1a],
    ["Line 7c, balance of earlier disallowed credit", sro.balanceDisallowed7c],
    ["Line 10a, Eighth Schedule Table-I Sr. 78/81/82", sro.eighthSchSpecial10a],
    ["Line 12, fixed tax on supply of bricks", sro.bricksFixedTax12],
    ["Line 23b, extra tax under SRO 1222(I)/2021", sro.extraTaxSro1222_23b],
    ["Line 23c, additional sales tax output (steel)", sro.steelMelterOutput23c],
    ["Line 34a, Climate Support Levy", sro.climateSupportLevy34a],
    ["Line 34b, NEV Adoption Levy", sro.nevAdoptionLevy34b],
    ["Line 35a, POS Service Fee", sro.posServiceFee35a],
  ];
  for (const [label, val] of sroNumericChecks) {
    if (val !== undefined && (!Number.isSafeInteger(val) || val < 0)) {
      problems.push(makeProblem("adjustment_invalid", "return", null, { field: label }));
    }
  }

  const extraFed = input.extraTaxFed ?? {};
  const extraFedChecks: Array<[string, number | undefined]> = [
    ["Line 21, extra tax", extraFed.extraTax21],
    ["Line 14, FED in sales tax mode", extraFed.fedSalesTaxMode14],
    ["Line 14a, supplies subject to FED", extraFed.fedSuppliesTax14a],
    ["Line 14b, FED VAT mode", extraFed.fedVatMode14b],
    ["Line 18, FED in sales tax mode payable", extraFed.fedPayable18],
    ["Line 19, FED input adjusted", extraFed.fedInput19],
    ["Line 20, FED balance", extraFed.fedBalance20],
    ["Line 33, Federal Excise Duty payable", extraFed.fedPayable33],
  ];
  for (const [label, val] of extraFedChecks) {
    if (val !== undefined && (!Number.isSafeInteger(val) || val < 0)) {
      problems.push(makeProblem("adjustment_invalid", "return", null, { field: label }));
    }
  }

  const nonAdjItems = input.nonAdjustablePurchases?.items ?? [];
  for (const item of nonAdjItems) {
    if (!Number.isSafeInteger(item.taxPaisa) || item.taxPaisa < 0) {
      problems.push(
        makeProblem("adjustment_invalid", "return", null, {
          field: `Line 6a, non-adjustable purchase (${item.clause})`,
        }),
      );
    }
  }

  if (blocks(problems)) return emptyResult(input, problems);

  // Sales (Annex-C): lines 9, 10, 15, 16, 21, 23a.
  const line9 = newBucket();
  const line10 = newBucket();
  let line16: Paisa = 0;
  let salesExtraTax: Paisa = 0;
  let line23a: Paisa = 0;
  let sawExemptSale = false;
  for (const row of input.sales as SalesInvoiceRow[]) {
    const sign = signOf(row.documentType);
    const treatment = saleTypeTreatment(row.saleType);
    const value = row.valueExclTax || 0;
    const tax = row.salesTax || 0;
    line9.gross += sign * value;
    if (treatment !== "zero_rated" && treatment !== "exempt") {
      line9.taxable += sign * value;
    }
    line9.tax += sign * tax;
    if (treatment === "reduced") {
      line10.gross += sign * value;
      line10.taxable += sign * value;
      line10.tax += sign * tax;
    }
    if (treatment === "exempt") sawExemptSale = true;
    line16 += sign * (row.stWithheldAtSource || 0);
    if (allowExtraTax) salesExtraTax += sign * (row.extraTax || 0);
    line23a += sign * (row.furtherTax || 0);
  }

  // Exports (Annex-D): line 11.
  const line11 = newBucket();
  for (const row of input.exports) {
    line11.gross += row.valueExclTax;
    line11.taxable += row.valueExclTax;
  }

  // Purchases (Annex-A) and imports (Annex-B): lines 1 to 4 and 22.
  const line1 = newBucket();
  const line2 = newBucket();
  const line3 = newBucket();
  const line4 = newBucket();
  let line22: Paisa = 0;
  let purchaseFedInput: Paisa = 0;
  for (const row of input.purchases as PurchaseInvoiceRow[]) {
    const sign = signOf(row.documentType);
    const treatment = saleTypeTreatment(row.purchaseType);
    const value = row.valueExclTax || 0;
    const tax = row.salesTax || 0;
    line22 += sign * (row.stWithheldAsWhAgent || 0);
    if (allowFedInStMode) purchaseFedInput += sign * (row.fedCharged || 0);
    const taxable = treatment === "zero_rated" || treatment === "exempt" ? 0 : value;
    if (row.sellerType !== "Registered") {
      // No input tax credit on purchases from unregistered suppliers.
      line2.gross += sign * value;
      line2.taxable += sign * taxable;
      continue;
    }
    const target = row.isCapitalGoods ? line4 : line1;
    target.gross += sign * value;
    target.taxable += sign * taxable;
    target.tax += sign * tax;
  }
  let totalValueAdditionTax: Paisa = 0;
  for (const row of input.imports) {
    const target = row.isCapitalGoods ? line4 : line3;
    target.gross += row.taxableValue;
    target.taxable += row.taxableValue;
    target.tax += row.salesTaxPaid + row.valueAdditionTaxPaid;
    totalValueAdditionTax += row.valueAdditionTaxPaid;
  }

  const line1a: Paisa = sro.steelMelterInput1a ?? 0;
  const line7c: Paisa = sro.balanceDisallowed7c ?? 0;
  const line10a: Paisa = sro.eighthSchSpecial10a ?? 0;
  const line12: Paisa = sro.bricksFixedTax12 ?? 0;
  const line23b: Paisa = sro.extraTaxSro1222_23b ?? 0;
  const line23c: Paisa = sro.steelMelterOutput23c ?? 0;
  const line34a: Paisa = sro.climateSupportLevy34a ?? 0;
  const line34b: Paisa = sro.nevAdoptionLevy34b ?? 0;
  const line35a: Paisa = sro.posServiceFee35a ?? 0;
  const refundBankIban = (sro.refundBankIban ?? "").trim();

  const stwhBuyers16: Paisa = stwh.withheldByBuyers16 ?? 0;
  const stwhAgent22: Paisa = stwh.withheldAsAgent22 ?? 0;
  line16 += stwhBuyers16;
  line22 += stwhAgent22;

  const atlAutoApplied7a: Paisa =
    input.atlRegistry?.autoApplyLine7a && atlEntries.length > 0
      ? evaluateAtlStatuses({
          sales: input.sales,
          purchases: input.purchases,
          atlEntries,
        }).disallowedInputPaisa
      : 0;
  const effectiveInadmissible7a: Paisa =
    adjustments.inadmissible7a + atlAutoApplied7a;

  const nonAdjAutoApplied6a: Paisa =
    input.nonAdjustablePurchases?.autoApplyLine6a && nonAdjItems.length > 0
      ? nonAdjItems.reduce((sum, item) => sum + item.taxPaisa, 0)
      : 0;
  const effectiveInadmissible6a: Paisa =
    adjustments.inadmissible6a + nonAdjAutoApplied6a;

  const line14: Paisa = extraFed.fedSalesTaxMode14 ?? 0;
  const line14a: Paisa = extraFed.fedSuppliesTax14a ?? 0;
  const line14b: Paisa = extraFed.fedVatMode14b ?? 0;
  const line18: Paisa = extraFed.fedPayable18 ?? 0;
  const line19: Paisa = (extraFed.fedInput19 ?? 0) + Math.max(0, purchaseFedInput);
  const line20: Paisa = extraFed.fedBalance20 ?? 0;
  const line21: Paisa = Math.max(0, salesExtraTax) + (extraFed.extraTax21 ?? 0);
  const line33: Paisa = extraFed.fedPayable33 ?? 0;

  const line5 = line1.tax + line1a + line3.tax + line4.tax;
  const line15 = line9.tax;
  const line17 = line15 - line16;
  const baseAdmissible =
    line5 +
    adjustments.creditBroughtForward +
    adjustments.allowance7b -
    (effectiveInadmissible6a + adjustments.nonCreditable7 + effectiveInadmissible7a);

  if (baseAdmissible < 0) {
    problems.push(makeProblem("adjustments_exceed_input", "return", null));
    return emptyResult(input, problems);
  }

  // Section 8B(6): Tier-1 retailers failing POS integration lose 60% of
  // adjustable input tax (Line 6b), less any eligible STGO reversal (Line 6c).
  const line6b: Paisa = tier1Enabled ? percentOfFloor(baseAdmissible, 60) : 0;
  const line6c: Paisa = tier1Enabled ? rawReversal6c : 0;
  if (tier1Enabled && line6c > line6b) {
    problems.push(
      makeProblem("adjustment_invalid", "return", null, {
        field: "Line 6c (cannot exceed Line 6b disallowance)",
      }),
    );
    return emptyResult(input, problems);
  }
  const line8 = baseAdmissible - line6b + line6c;

  if (line8 < 0) {
    problems.push(makeProblem("adjustments_exceed_input", "return", null));
    return emptyResult(input, problems);
  }

  // Line 25: input tax adjusted against output tax (section 8B).
  let line25: Paisa;
  let line26: Paisa;
  if (eightB.excluded) {
    line25 = line8;
    line26 = line25 > line17 ? line25 - line17 : 0;
  } else {
    // Section 8B(1): input tax other than fixed assets is limited to the
    // cap percentage of output tax. Fixed assets and capital goods sit
    // outside the cap. The total can never exceed the output tax left after
    // withholding.
    const capitalInput = Math.min(line4.tax, line8);
    const ordinaryInput = line8 - capitalInput;
    const capAmount = percentOfFloor(line15, eightB.capPercent);
    const outputAvailable = Math.max(0, line17);
    line25 = Math.min(
      Math.min(ordinaryInput, capAmount) + capitalInput,
      outputAvailable,
    );
    line26 = line8 - line25;
  }
  // Twelfth Schedule: unadjusted 3% commercial import value addition tax is
  // not refundable; it is isolated on Line 27 and carried forward on Line 30.
  const line27: Paisa = Math.min(line26, totalValueAdditionTax);
  const line28 = line26 - line27;
  const line29 = adjustments.refundClaimed29;
  const line30 = line28 > line29 ? line28 - line29 + line27 : line27;
  const line32 =
    (line17 > line25 ? line17 - line25 : 0) +
    line10a +
    line12 +
    line14b +
    line18 +
    line21 +
    line22 +
    adjustments.arrears23 +
    line23a +
    line23b +
    line23c;
  const line35 = line32 + line33 + line34a + line34b;
  const line36 = adjustments.taxPaidPreviousReturn36;
  const line37 = line35 - line36;

  // Warnings that depend on the figures.
  if (line17 < 0) problems.push(makeProblem("withheld_exceeds_output", "return", null));
  if (line29 > line28) problems.push(makeProblem("refund_exceeds_credit", "return", null));
  if (blocks(problems)) return emptyResult(input, problems);

  const annexHRows = input.annexH ?? [];
  if (line29 > 0 && annexHRows.length === 0) {
    problems.push(makeProblem("refund_needs_annex_h", "return", null));
  }
  if (annexHRows.length > 0) {
    let openTax: Paisa = 0;
    let purchTax: Paisa = 0;
    let closeTax: Paisa = 0;
    for (const item of annexHRows) {
      openTax += item.openingTaxPaisa;
      purchTax += item.purchasedTaxPaisa;
      closeTax +=
        item.openingTaxPaisa +
        item.purchasedTaxPaisa -
        item.consumedLocalTaxPaisa -
        item.consumedExportTaxPaisa;
    }
    const diffs: string[] = [];
    if (Math.abs(purchTax - line5) > 100) {
      diffs.push(
        `purchased/imported tax (${formatRupees(purchTax)}) differs from Line 5 (${formatRupees(line5)})`,
      );
    }
    if (Math.abs(openTax - adjustments.creditBroughtForward) > 100) {
      diffs.push(
        `opening balance tax (${formatRupees(openTax)}) differs from Line 6 (${formatRupees(adjustments.creditBroughtForward)})`,
      );
    }
    if (Math.abs(closeTax - line30) > 100) {
      diffs.push(
        `closing stock tax (${formatRupees(closeTax)}) differs from Line 30 (${formatRupees(line30)})`,
      );
    }
    if (diffs.length > 0) {
      problems.push(
        makeProblem("annex_h_reconciliation_mismatch", "return", null, {
          detail: diffs.join("; "),
        }),
      );
    }
  }
  if (sawExemptSale && adjustments.nonCreditable7 === 0 && line5 > 0) {
    problems.push(makeProblem("exempt_supplies_need_apportionment", "return", null));
  }
  if (
    input.sales.length === 0 &&
    input.purchases.length === 0 &&
    input.imports.length === 0 &&
    input.exports.length === 0
  ) {
    problems.push(makeProblem("no_invoices", "return", null));
  }

  const lines: ReturnLine[] = [
    line("1", "100101", "Purchases from registered suppliers (excluding fixed assets)", "computed", { gross: line1.gross, taxable: line1.taxable, tax: line1.tax }),
    line("1a", "100117", "Input from additional sales tax on electricity (Steel Melters & Re-Rollers)", line1a > 0 ? "input" : "fixed_zero", { tax: line1a }),
    line("2", "100102", "Purchases from unregistered suppliers (no input credit)", "computed", { gross: line2.gross, taxable: line2.taxable, tax: 0 }),
    line("3", "100103", "Imports (excluding fixed assets)", "computed", { gross: line3.gross, taxable: line3.taxable, tax: line3.tax }),
    line("4", "100104", "Fixed assets and capital goods (purchases and imports)", "computed", { gross: line4.gross, taxable: line4.taxable, tax: line4.tax }),
    line("5", "100105", "Input tax for the month (1 + 1a + 3 + 4)", "computed", { tax: line5 }),
    line("6", "100106", "Credit brought forward from the previous period", "input", { tax: adjustments.creditBroughtForward }),
    line(
      "6a",
      "100109",
      "Inadmissible input tax, section 8(1)",
      nonAdjAutoApplied6a > 0 ? "computed" : "input",
      { tax: effectiveInadmissible6a },
      nonAdjAutoApplied6a > 0
        ? `Includes ${formatRupees(nonAdjAutoApplied6a)} from section 8(1) non-adjustable purchases.`
        : null,
    ),
    line(
      "6b",
      "100114",
      "Inadmissible input tax, section 8B(6) (60% Tier-1 non-POS)",
      tier1Enabled ? "computed" : "fixed_zero",
      { tax: line6b },
      tier1Enabled ? "60% of adjustable input tax disallowed under section 8B(6)." : null,
    ),
    line(
      "6c",
      "100115",
      "Reversal of inadmissible input tax as per row 6b",
      tier1Enabled ? "input" : "fixed_zero",
      { tax: line6c },
    ),
    line("7", "100107", "Non-creditable input tax", "input", { tax: adjustments.nonCreditable7 }),
    line(
      "7a",
      "100111",
      "Inadmissible credit, section 7(2)(i) read with 8(1)(l)",
      atlAutoApplied7a > 0 ? "computed" : "input",
      { tax: effectiveInadmissible7a },
      atlAutoApplied7a > 0
        ? `Includes ${formatRupees(atlAutoApplied7a)} from inactive/suspended suppliers on ATL check list (Rule 12A).`
        : null,
    ),
    line("7b", "100112", "Allowance of input credit", "input", { tax: adjustments.allowance7b }),
    line("7c", "100113", "Balance of earlier disallowed credit through row 7a", line7c > 0 ? "input" : "fixed_zero", { tax: line7c }),
    line("8", "100108", "Total admissible input tax", "computed", { tax: line8 }),
    line("9", "100201", "Supplies in Pakistan, including reduced rate (sales invoices less credit notes plus debit notes)", "computed", { gross: line9.gross, taxable: line9.taxable, tax: line9.tax }),
    line("10", "100202", "Of which at reduced rate (memo)", "computed", { gross: line10.gross, taxable: line10.taxable, tax: line10.tax }),
    line("10a", "100006", "Goods supplied locally under Eighth Schedule Table-I (Sr. 78, 81 & 82)", line10a > 0 ? "input" : "fixed_zero", { tax: line10a }),
    line("11", "100203", "Exports (zero rated)", "computed", { gross: line11.gross, taxable: line11.taxable, tax: 0 }),
    line("12", "100227", "Supply of bricks (fixed rates)", line12 > 0 ? "input" : "fixed_zero", { tax: line12 }),
    line("14", "100217", "Services provided/rendered under FED in sales tax mode", line14 > 0 ? "input" : "fixed_zero", { tax: line14 }),
    line("14a", "100218", "Supplies subject to FED payable in sales tax mode", line14a > 0 ? "input" : "fixed_zero", { tax: line14a }),
    line("14b", "100219", "FED payable in VAT mode", line14b > 0 ? "input" : "fixed_zero", { tax: line14b }),
    line("15", "100205", "Output tax for the month", "computed", { tax: line15 }),
    line("16", "100210", "Sales tax withheld by buyers", "computed", { tax: line16 }),
    line("17", "100211", "Output tax after withholding (15 - 16)", "computed", { tax: line17 }),
    line("18", "100223", "FED in sales tax mode", line18 > 0 ? "input" : "fixed_zero", { tax: line18 }),
    line("19", "100209", "Input tax adjusted for FED in sales tax mode", line19 > 0 ? "computed" : "fixed_zero", { tax: line19 }),
    line("20", "100208", "Net FED in sales tax mode balance", line20 > 0 ? "input" : "fixed_zero", { tax: line20 }),
    line("21", "100228", "Extra tax on specified goods (section 3(5))", line21 > 0 ? "computed" : "fixed_zero", { tax: line21 }),
    line("22", "100213", "Sales tax withheld by you as withholding agent", "computed", { tax: line22 }),
    line("23", "100214", "Arrears", "input", { tax: adjustments.arrears23 }),
    line("23a", "100221", "Further tax on supplies to unregistered buyers", "computed", { tax: line23a }),
    line("23b", "100222", "Extra tax collected under S.R.O. 1222(I)/2021 (Electricity & Gas)", line23b > 0 ? "input" : "fixed_zero", { tax: line23b }),
    line("23c", "100229", "Additional sales tax on electricity (Steel Melters & Re-Rollers)", line23c > 0 ? "input" : "fixed_zero", { tax: line23c }),
    line("24", "100301", "Excluded from the section 8B limit", "input", {}, eightB.excluded ? "Yes" : `No (limit ${eightB.capPercent}% of output tax)`),
    line("25", "100302", "Input tax adjusted against output tax", "estimate", { tax: line25 }, ESTIMATE_NOTE),
    line("26", "100303", "Input tax not adjusted this month", "estimate", { tax: line26 }, ESTIMATE_NOTE),
    line(
      "27",
      "100304",
      "Credit carried forward on account of value addition tax",
      totalValueAdditionTax > 0 ? "estimate" : "fixed_zero",
      { tax: line27 },
      totalValueAdditionTax > 0
        ? "Twelfth Schedule: unadjusted 3% commercial import value addition tax cannot be refunded and carries forward."
        : "No 3% commercial import value addition tax entered.",
    ),
    line("28", "100305", "Unadjusted credit available", "estimate", { tax: line28 }, ESTIMATE_NOTE),
    line("29", "100306", "Refund claimed", "input", { tax: line29 }),
    line("30", "100309", "Credit carried forward to the next month", "estimate", { tax: line30 }, ESTIMATE_NOTE),
    line("32", "100401", "Net sales tax payable", "estimate", { tax: line32 }, ESTIMATE_NOTE),
    line("33", "100408", "Total Federal Excise Duty payable (non-ST mode)", line33 > 0 ? "input" : "fixed_zero", { tax: line33 }),
    line("34a", "100417", "Climate Support Levy (Annex-L)", line34a > 0 ? "input" : "fixed_zero", { tax: line34a }),
    line("34b", "100418", "NEV Adoption Levy", line34b > 0 ? "input" : "fixed_zero", { tax: line34b }),
    line("35", "100404", "Total payable", "estimate", { tax: line35 }, ESTIMATE_NOTE),
    line(
      "35a",
      "100402",
      "POS Service Fee at Re. 1 per invoice (S.R.O. 1006(I)/2021 — IRS Common Pool Fund)",
      line35a > 0 ? "input" : "fixed_zero",
      { tax: line35a },
      line35a > 0 ? "Deposited separately in IRS Common Pool Fund (not included in Line 35/37)." : null,
    ),
    line("36", "100405", "Tax paid on the previous return", "input", { tax: line36 }),
    line("37", "100406", "Balance payable", "estimate", { tax: line37 }, ESTIMATE_NOTE),
    line(
      "38",
      "100407",
      "Bank account for receipt of refund",
      refundBankIban || line29 > 0 ? "input" : "fixed_zero",
      { tax: null },
      refundBankIban || (line29 > 0 ? "Select or enter your refund bank IBAN in IRIS." : null),
    ),
  ];

  const bySr: Record<string, ReturnLine> = {};
  for (const item of lines) bySr[item.sr] = item;

  return {
    isEstimate: true,
    canEstimate: true,
    period: input.period,
    problems,
    lines,
    bySr,
    balancePayable: line37,
    rulesUsed: [
      "fbr.rate.standard",
      "fbr.rate.further_tax",
      "fbr.s8b.cap_percent",
      "fbr.s8b.capital_goods_outside_cap",
    ],
  };
}

/** Whole-rupee view of a line amount, the way IRIS prints it. */
export function lineRupees(amount: Paisa | null): number | null {
  return amount === null ? null : paisaToRupees(amount);
}
