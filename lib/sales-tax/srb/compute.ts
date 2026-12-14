/**
 * Works out form SST-03 from the stored Annex-C and Annex-A lines, the
 * exports and the figures the user typed.
 *
 * Formulas follow FORM SST-03 (FORM5.pdf), the Sindh Sales Tax on Services Act
 * 2011, and the Rules 2011:
 * - Row 13 = Row 11 - (Row 7 + Row 12), applying buyer-withheld tax (Row 7)
 *   to total output tax (9a + 9b) while enforcing Second Schedule Part II
 *   General Condition (1) so admissible input tax (Row 12) cannot offset
 *   reduced-rate output tax (Row 9b) when Row 12 exceeds Row 9a.
 * - Row 14 is the capital/fixed assets carry-forward Yes/No election and Row 16
 *   computes the capital-asset refund claim when Row 14 is "No".
 * - Rule 22(1)–(3) optionally apportions common Annex-A input tax across
 *   standard taxable (9a) vs reduced-rate (9b), exempt, exported, and
 *   out-of-Sindh services into Row 4.
 *
 * Rows 13, 15, 16, 17, 18, 19, 24 and 26 remain flagged provisional until a
 * live e.SRB portal submission confirms edge-case portal behaviour (such as
 * Row 12 > Row 9a alongside Row 9b and June Row 18 end-of-year refunds).
 */

import { lastDayOfMonth } from "../dates";
import { formatRupees, sumPaisa, type Paisa } from "../money";
import {
  SRB_FIRST_SUPPORTED_DATE,
  SRB_REQUIRED_RULE_IDS,
  findAnyRateOption,
  findSrbRuleNumber,
  getSrbDueDates,
} from "../rules/srb-services";
import type { SalesTaxProblem } from "../types";
import { checkSrbInvoices, dueDateProfileProblems, lateReturnProblems } from "./checks";
import { computeAnnexEInstallment } from "./entries";
import { makeSrbProblem } from "./problems";
import type {
  SrbAnnexEInstallmentView,
  SrbLineStatus,
  SrbPurchaseEntry,
  SrbReturnInput,
  SrbReturnLine,
  SrbReturnResult,
  SrbRule22Summary,
  SrbSaleEntry,
} from "./types";

const sign = (docType: string): 1 | -1 => (docType === "CN" ? -1 : 1);

const UNCONFIRMED_NOTE =
  "Provisional: follows FORM SST-03 formulas and Part II input restrictions; confirm against the live e.SRB portal summary before paying.";

const EMPTY_RULE22: SrbRule22Summary = {
  taxable9aValue: 0,
  reduced9bValue: 0,
  exemptValue: 0,
  exportsValue: 0,
  outOfSindhValue: 0,
  nonTaxableTurnover: 0,
  totalTurnover: 0,
  taxableInput: 0,
  commonInput: 0,
  inadmissibleInput: 0,
  apportionedCommonDisallowed: 0,
  totalDisallowed: 0,
  applied: false,
};

export function computeRule22Summary(input: {
  taxable9aValue: Paisa;
  reduced9bValue: Paisa;
  exemptValue: Paisa;
  exportsValue: Paisa;
  outOfSindhValue: Paisa;
  purchases: SrbPurchaseEntry[];
  applied: boolean;
}): SrbRule22Summary {
  const taxable9aValue = Math.max(0, input.taxable9aValue);
  const reduced9bValue = Math.max(0, input.reduced9bValue);
  const exemptValue = Math.max(0, input.exemptValue);
  const exportsValue = Math.max(0, input.exportsValue);
  const outOfSindhValue = Math.max(0, input.outOfSindhValue);
  const nonTaxableTurnover = reduced9bValue + exemptValue + exportsValue + outOfSindhValue;
  const totalTurnover = taxable9aValue + nonTaxableTurnover;

  let taxableInput = 0;
  let commonInput = 0;
  let inadmissibleInput = 0;
  for (const entry of input.purchases) {
    const rem = sign(entry.docType) * (entry.salesTax - entry.nonCreditable);
    if (entry.attribution === "TAXABLE") taxableInput += rem;
    else if (entry.attribution === "INADMISSIBLE") inadmissibleInput += rem;
    else commonInput += rem;
  }

  const positiveCommon = Math.max(0, commonInput);
  const positiveInadmissible = Math.max(0, inadmissibleInput);
  const apportionedCommonDisallowed =
    positiveCommon > 0 && nonTaxableTurnover > 0 && totalTurnover > 0
      ? Math.round((positiveCommon * nonTaxableTurnover) / totalTurnover)
      : 0;
  const totalDisallowed = positiveInadmissible + apportionedCommonDisallowed;

  return {
    taxable9aValue,
    reduced9bValue,
    exemptValue,
    exportsValue,
    outOfSindhValue,
    nonTaxableTurnover,
    totalTurnover,
    taxableInput,
    commonInput,
    inadmissibleInput,
    apportionedCommonDisallowed,
    totalDisallowed,
    applied: input.applied,
  };
}

export function computeSrbReturn(input: SrbReturnInput): SrbReturnResult {
  const { period, figures } = input;
  const asOf = lastDayOfMonth(period);
  const supported = asOf >= SRB_FIRST_SUPPORTED_DATE;
  const base = {
    isEstimate: true as const,
    period,
    payableUnconfirmed: true as const,
  };
  if (!supported) {
    return {
      ...base,
      canEstimate: false,
      problems: [makeSrbProblem("srb_period_unsupported", "return", null)],
      lines: [],
      bySr: {},
      balancePayable: null,
      reducedRateOutput: 0,
      exemptOutputValue: 0,
      rule22Apportionment: EMPTY_RULE22,
      annexEInstallments: [],
      annexEComputed3: 0,
      collectionAgentCreditTable2: 0,
      posFeeRupees: 0,
      rulesUsed: [],
    };
  }

  const checks = checkSrbInvoices({
    period,
    sales: input.sales,
    purchases: input.purchases,
    optionElections: figures.optionElections ?? [],
  });
  const problems: SalesTaxProblem[] = [...checks.problems];

  // Lines that failed their own checks are left out of the figures; the
  // problem list already stops the estimate.
  const sales = input.sales.filter((entry) => !checks.invalidSales.includes(entry.id));
  const purchases = input.purchases.filter((entry) => !checks.invalidPurchases.includes(entry.id));

  const outputOf = (rows: SrbSaleEntry[], row: "9a" | "9b" | "exempt") => {
    const picked = rows.filter((entry) => findAnyRateOption(entry.rateId, asOf)?.row === row);
    return {
      value: sumPaisa(picked.map((entry) => sign(entry.docType) * entry.valueExclTax)),
      tax: sumPaisa(picked.map((entry) => sign(entry.docType) * entry.salesTax)),
    };
  };
  const out9a = outputOf(sales, "9a");
  const out9b = outputOf(sales, "9b");
  const outExempt = outputOf(sales, "exempt");

  const signedPurchase = (rows: SrbPurchaseEntry[], pick: (entry: SrbPurchaseEntry) => Paisa) =>
    sumPaisa(rows.map((entry) => sign(entry.docType) * pick(entry)));

  const r1 = signedPurchase(purchases, (entry) => entry.salesTax);
  const r1Value = signedPurchase(purchases, (entry) => entry.valueExclTax);

  // Annex-B sums entered taxes provisionally; entry alone does not establish credit eligibility.
  const annexBImports = figures.annexBImports ?? [];
  const r2Value = sumPaisa(annexBImports.map((imp) => imp.taxableValue));
  const r2 = sumPaisa(
    annexBImports.map((imp) =>
      imp.importType === "EXEMPT" || imp.importType === "ZERO_RATED"
        ? 0
        : imp.salesTaxPaid + imp.valueAdditionTaxPaid,
    ),
  );

  // Annex-E capital goods & machinery under Chapters 84/85 (s.15B 1/12th monthly credit) -> Row 3
  const annexEAssets = figures.annexEAssets ?? [];
  const annexEInstallments: SrbAnnexEInstallmentView[] = annexEAssets.map((asset) =>
    computeAnnexEInstallment(asset, period),
  );
  const annexEComputed3 = sumPaisa(annexEInstallments.map((item) => item.thisMonthCredit));
  const r3 = annexEComputed3 + figures.annexECredit3;
  const r10 = sumPaisa(figures.exports.map((entry) => entry.amountPkr));

  const interSplitsOutOfSindh = sumPaisa(
    (figures.interProvinceSplits ?? []).map((row) => row.outOfSindhValue),
  );
  const effectiveOutOfSindh = figures.outOfSindhValue + interSplitsOutOfSindh;

  const rule22 = computeRule22Summary({
    taxable9aValue: out9a.value,
    reduced9bValue: out9b.value,
    exemptValue: outExempt.value,
    exportsValue: r10,
    outOfSindhValue: effectiveOutOfSindh,
    purchases,
    applied: figures.rule22AutoApportion,
  });

  const annexBNonCreditable = sumPaisa(annexBImports.map((imp) => imp.nonCreditableInput ?? 0));
  const annexANonCreditable = signedPurchase(purchases, (entry) => entry.nonCreditable);
  const rule22Applied4 = figures.rule22AutoApportion ? rule22.totalDisallowed : 0;
  const r4 = annexANonCreditable + annexBNonCreditable + rule22Applied4 + figures.otherNonCreditable4;
  const r5 = r1 + r2 + r3 - r4;
  const r6 = figures.creditBroughtForward6;
  const r7 = sumPaisa(sales.map((entry) => sign(entry.docType) * entry.stWithheld));
  const r7a = figures.disallowed7a;
  const r7b = figures.allowed7b;
  const r8 = r5 + r6 + r7 - r7a + r7b;
  const r11 = out9a.tax + out9b.tax;
  // Row 12 = 3 + 6 + (admissible input of 1 and 2) - 4 - 7a + 7b.
  const r12 = r3 + r6 + (r1 + r2) - r4 - r7a + r7b;

  // Annex-C1 collections: Table-I (collection agent) -> Row 14b; Table-II -> provider credit
  const annexC1 = figures.annexC1Collections ?? [];
  const agentCollections = annexC1.filter((entry) => entry.role === "COLLECTION_AGENT");
  const providerCredits = annexC1.filter((entry) => entry.role === "PROVIDER_CREDIT");
  const collectionAgentCreditTable2 = sumPaisa(
    providerCredits.map((entry) => entry.taxCollected),
  );
  const totalWithheldCredit = r7 + collectionAgentCreditTable2;

  // FORM SST-03 Row 13 = Row 11 - (Row 7 + Row 12).
  // Under Second Schedule Part II General Condition (1), admissible input tax (Row 12)
  // cannot offset reduced-rate output tax (Row 9b). Buyer-withheld tax (Row 7) and
  // Annex-C1 Table-II collection-agent credit CAN offset both 9a and 9b.
  const r13 = r11 - (totalWithheldCredit + r12);
  const excessInputOver9a = out9b.tax > 0 ? Math.max(0, r12 - Math.max(0, out9a.tax)) : 0;
  const payableOutputBeforeAgent =
    excessInputOver9a > 0 ? Math.max(0, out9b.tax - totalWithheldCredit) : r13 > 0 ? r13 : 0;
  const creditAvailableBefore16 =
    excessInputOver9a > 0
      ? excessInputOver9a + Math.max(0, totalWithheldCredit - out9b.tax)
      : r13 < 0
        ? -r13
        : 0;

  const r14a = signedPurchase(purchases, (entry) => entry.stWithheldAsAgent);
  const r14b = sumPaisa(agentCollections.map((entry) => entry.taxCollected));
  const r15 = payableOutputBeforeAgent + r14a + r14b;
  const r16 =
    !figures.carryForwardCapital14 && creditAvailableBefore16 > 0 && r3 > 0
      ? Math.min(r3, creditAvailableBefore16)
      : 0;
  const r17 = creditAvailableBefore16 > r16 ? creditAvailableBefore16 - r16 : 0;
  const r18 = period.month === 6 && r17 > 0 ? r17 : 0;
  const r19 = period.month === 6 ? 0 : r17;
  const r20 = figures.additionalTax21 + figures.arrears22 + figures.penalty23;
  const r24 = r15 + r20;
  const r25 = figures.amended ? figures.taxPaidPrevious25 : 0;
  const r26 = r24 - r25;

  const line = (
    sr: string,
    description: string,
    amount: Paisa | null,
    status: SrbLineStatus,
    note: string | null = null,
    value: Paisa | null = null,
  ): SrbReturnLine => ({ sr, description, amount, status, note, value });

  const row4Notes: string[] = [];
  if (annexBNonCreditable !== 0) row4Notes.push(`${formatRupees(annexBNonCreditable)} from import review`);
  if (annexANonCreditable !== 0) row4Notes.push(`${formatRupees(annexANonCreditable)} from purchase lines`);
  if (rule22Applied4 !== 0) row4Notes.push(`${formatRupees(rule22Applied4)} from Rule 22 apportionment`);
  if (figures.otherNonCreditable4 !== 0) row4Notes.push(`${formatRupees(figures.otherNonCreditable4)} manual adjustment`);

  const lines: SrbReturnLine[] = [
    line("1", "Domestic purchases (Annex-A): sales tax on the invoices", r1, "computed",
      annexANonCreditable !== 0 ? `Includes ${formatRupees(annexANonCreditable)} that the purchase lines mark non-creditable (shown again in row 4).` : null, r1Value),
    line("2", "Imports (Annex-B)", r2, annexBImports.length > 0 ? "computed" : "fixed_zero",
      annexBImports.length > 0
        ? `${annexBImports.length} GD import(s); entered taxes are included provisionally. Review credit eligibility and non-creditable amounts.`
        : "No imports entered in Annex-B.",
      r2Value > 0 ? r2Value : null),
    line("3", "Capital goods and fixed assets (Annex-E), credit this month", r3, annexEAssets.length > 0 ? "computed" : "input",
      annexEAssets.length > 0
        ? `Includes ${formatRupees(annexEComputed3)} from Annex-E s.15B (1/12th monthly installment)${figures.annexECredit3 > 0 ? ` + ${formatRupees(figures.annexECredit3)} manual adjustment` : ""}.`
        : null),
    line("4", "Non-creditable input tax", r4, "computed",
      row4Notes.length > 0 ? row4Notes.join(" + ") + "." : "From the purchase lines marked non-creditable."),
    line("5", "Input tax for the month = (1 + 2 + 3) - 4", r5, "computed"),
    line("6", "Credit brought forward from the previous period", r6, "input"),
    line("7", "Sales tax withheld by the buyer as withholding agent", r7, "computed", "Total of the withheld column of the sales lines (Annex-C)."),
    line("7a", "Disallowed credit and output tax reduction", r7a, "input"),
    line("7b", "Allowed credit and output tax reduction", r7b, "input"),
    line("8", "Accumulated credit = 5 + 6 + 7 - 7a + 7b", r8, "computed"),
    line("9a", "Services at the standard rate (Annex-C)", out9a.tax, "computed",
      "Standard rate and Part I (19.5%) services.", out9a.value),
    line("9b", "Services at a reduced rate (Annex-C)", out9b.tax, "computed",
      "Part II and Section 8(2) notification reduced-rate services (no input tax credit offsets 9b).", out9b.value),
    line("10", "Services exported (Annex-D)", null, "computed", "Exports carry no tax; only the value is reported.", r10),
    line("11", "Output tax for the month = 9a + 9b", r11, "computed", "As printed on the form."),
    line("12", "Input for the month (admissible) = 3 + 6 + (1 + 2) - 4 - 7a + 7b", r12, "computed"),
    line("13", "Available balance = 11 - (7 + 12)", r13, "provisional",
      collectionAgentCreditTable2 > 0
        ? `${UNCONFIRMED_NOTE} Reflects ${formatRupees(collectionAgentCreditTable2)} credit from Annex-C1 Table-II.`
        : excessInputOver9a > 0
          ? `${UNCONFIRMED_NOTE} Excess input tax (${formatRupees(excessInputOver9a)}) above row 9a cannot offset reduced-rate tax in row 9b and carries forward.`
          : UNCONFIRMED_NOTE),
    line("14", "Carry forward capital / fixed assets input tax (Row 3)?", null, "input",
      figures.carryForwardCapital14
        ? "Yes — carry forward unused capital goods credit."
        : "No — claim refund in row 16 (minimum of row 3 and available balance)."),
    line("14a", "Sales tax withheld by you as withholding agent", r14a, "computed", "Total of the withheld column of the purchase lines (Annex-A)."),
    line("14b", "Collected as collection agent (Annex-C1)", r14b, agentCollections.length > 0 ? "computed" : "fixed_zero",
      agentCollections.length > 0
        ? `${agentCollections.length} Annex-C1 Table-I collection entry(ies); payable in full under Head B-02384 without input adjustment.`
        : "No collection-agent entries added in Annex-C1."),
    line("15", "Sales tax payable", r15, "provisional",
      excessInputOver9a > 0
        ? `${UNCONFIRMED_NOTE} Includes unpaid reduced-rate output (row 9b) not offset by buyer-withheld tax (row 7), plus withholding/collection agent tax (14a + 14b).`
        : UNCONFIRMED_NOTE),
    line("16", "Refund claim on capital / fixed assets", r16, "provisional",
      figures.carryForwardCapital14
        ? "Zero because row 14 is Yes (carry forward)."
        : UNCONFIRMED_NOTE),
    line("17", "Credit to be carried forward", r17, "provisional", UNCONFIRMED_NOTE),
    line("18", "End-of-year refund claim (June only)", r18, "provisional", period.month === 6 ? UNCONFIRMED_NOTE : "Only the June return can claim a refund."),
    line("19", "Net credit carried forward", r19, "provisional", period.month === 6 ? "June: nothing is carried forward." : UNCONFIRMED_NOTE),
    line("20", "Fine, penalty, additional tax and default surcharge = 21 + 22 + 23", r20, "computed"),
    line("21", "Additional tax, default surcharge and others", figures.additionalTax21, "input"),
    line("22", "Arrears", figures.arrears22, "input"),
    line("23", "Penalty or fine", figures.penalty23, "input"),
    line("24", "Total amount to be paid = 15 + 20", r24, "provisional", UNCONFIRMED_NOTE),
    line("25", "Tax paid on the normal or previous return", r25, "input", figures.amended ? null : "Only for an amended return."),
    line("26", "Balance tax payable or (refundable) = 24 - 25", r26, "provisional", UNCONFIRMED_NOTE),
    line("27", "Bank account for a refund", null, "fixed_zero", "Chosen on the portal."),
  ];

  const posFeeRupees =
    figures.posIntegrated && figures.posInvoiceCount > 0
      ? figures.posInvoiceCount
      : 0;

  if (
    sales.length === 0 &&
    purchases.length === 0 &&
    figures.exports.length === 0 &&
    annexBImports.length === 0 &&
    annexEAssets.length === 0 &&
    annexC1.length === 0
  ) {
    problems.push(makeSrbProblem("srb_no_invoices", "return", null));
  }
  if (annexBImports.some((imp) => !Number.isSafeInteger(imp.nonCreditableInput) || imp.nonCreditableInput! < 0 || imp.nonCreditableInput! > imp.salesTaxPaid + imp.valueAdditionTaxPaid || ((imp.importType === "EXEMPT" || imp.importType === "ZERO_RATED") && (imp.salesTaxPaid > 0 || imp.valueAdditionTaxPaid > 0)))) {
    problems.push(makeSrbProblem("srb_import_credit_unreviewed", "return", null));
  }
  if (annexBImports.length > 0) {
    problems.push(makeSrbProblem("srb_import_credit_review", "return", null));
  }
  for (const imp of annexBImports) {
    if (imp.importType === "COMMERCIAL" && imp.valueAdditionTaxPaid === 0 && imp.taxableValue > 0) {
      problems.push(makeSrbProblem("srb_import_vat_missing", "return", null, { gdNo: imp.gdNo }));
    }
  }
  if (
    !figures.rule22AutoApportion &&
    rule22.nonTaxableTurnover > 0 &&
    rule22.totalDisallowed > 0 &&
    figures.otherNonCreditable4 === 0
  ) {
    problems.push(
      makeSrbProblem("srb_reduced_rate_inputs", "return", null, {
        suggested: formatRupees(rule22.totalDisallowed),
      }),
    );
  }
  if (r3 > 0 && rule22.nonTaxableTurnover > 0) {
    problems.push(makeSrbProblem("srb_capital_non_exclusive", "return", null));
  }
  if (r14a > 0) {
    problems.push(makeSrbProblem("srb_wh_deposit_guidance", "return", null, { amount: formatRupees(r14a) }));
  }
  if (r14b > 0) {
    problems.push(makeSrbProblem("srb_collection_agent_deposit", "return", null, { amount: formatRupees(r14b) }));
  }
  if (posFeeRupees > 0) {
    problems.push(
      makeSrbProblem("srb_pos_fee_due", "return", null, {
        count: figures.posInvoiceCount,
        amount: formatRupees(posFeeRupees * 100),
      }),
    );
  }
  const evidencePercent = findSrbRuleNumber("srb.input.evidence_threshold_percent", asOf);
  // This month's goods/services input (including entered imports and capital
  // credit), not prior-period carry-forward. Inputs remain provisional.
  if (evidencePercent !== null && r5 > 0 && (r11 <= 0 || r5 * 100 > r11 * evidencePercent)) {
    problems.push(makeSrbProblem("srb_evidence_needed", "return", null));
  }
  if (out9a.tax < 0) problems.push(makeSrbProblem("srb_output_negative", "return", null, { row: "9a" }));
  if (out9b.tax < 0) problems.push(makeSrbProblem("srb_output_negative", "return", null, { row: "9b" }));
  if (r17 > 0) {
    problems.push(makeSrbProblem("srb_credit_forward", "return", null, { june: period.month === 6 ? 1 : 0 }));
  }
  if (r16 > 0 || r18 > 0 || r26 < 0) {
    problems.push(makeSrbProblem("srb_refund_bank_account", "return", null));
  }
  if (input.previousMonthCarryForward) {
    const prevRow19 = input.previousMonthCarryForward.row19CreditPaisa;
    if (r6 !== prevRow19) {
      problems.push(
        makeSrbProblem("srb_carry_forward_mismatch", "return", null, {
          entered: formatRupees(r6),
          previousRow19: formatRupees(prevRow19),
        }),
      );
    }
    const pendingAssets = input.previousMonthCarryForward.pendingAnnexEAssets ?? 0;
    if (pendingAssets > 0) {
      problems.push(
        makeSrbProblem("srb_annex_e_carryover_available", "return", null, {
          count: pendingAssets,
        }),
      );
    }
  }
  problems.push(...dueDateProfileProblems(period, input.dueDateProfile));
  problems.push(...lateReturnProblems(period, input.today, input.dueDateProfile));

  const canEstimate = !problems.some((p) => p.severity === "refuse" || p.severity === "error");
  const bySr: Record<string, SrbReturnLine> = {};
  for (const item of lines) bySr[item.sr] = item;

  const usedRates = new Set<string>();
  for (const entry of sales) usedRates.add(`srb.rate:${entry.rateId}`);
  const due = getSrbDueDates(period, undefined, input.dueDateProfile);
  return {
    ...base,
    canEstimate,
    problems,
    lines: canEstimate ? lines : [],
    bySr: canEstimate ? bySr : {},
    balancePayable: canEstimate ? r26 : null,
    reducedRateOutput: out9b.tax,
    exemptOutputValue: outExempt.value,
    rule22Apportionment: rule22,
    annexEInstallments,
    annexEComputed3,
    collectionAgentCreditTable2,
    posFeeRupees,
    rulesUsed: [
      ...SRB_REQUIRED_RULE_IDS,
      ...(due ? [`srb.due:${due.annexC}/${due.payment}/${due.returnFiling}`] : []),
      ...Array.from(usedRates).sort(),
    ],
  };
}
