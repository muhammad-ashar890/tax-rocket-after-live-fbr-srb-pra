/**
 * Sindh Sales Tax (SRB FORM SST-03) Annual Financial-Year (July–June)
 * Consolidated 12-Month Reconciliation & Continuity Audit.
 */

import { paisaToRupees, type Paisa } from "../money";
import { formatPeriod } from "../profile";
import type { TaxPeriod } from "../types";
import { computeSrbReturn } from "./compute";
import type {
  SrbFigures,
  SrbPurchaseEntry,
  SrbSaleEntry,
} from "./types";

export interface SrbAnnualMonthInput {
  filingId: string;
  period: TaxPeriod;
  status: string;
  referenceNo?: string | null;
  sales: SrbSaleEntry[];
  purchases: SrbPurchaseEntry[];
  figures: SrbFigures;
}

export interface SrbAnnualMonthRow {
  period: TaxPeriod;
  periodLabel: string;
  filingId: string | null;
  status: string;
  referenceNo: string | null;
  standard9aValueRupees: number;
  standard9aTaxRupees: number;
  reduced9bValueRupees: number;
  reduced9bTaxRupees: number;
  exemptValueRupees: number;
  exports10ValueRupees: number;
  purchases1TaxRupees: number;
  imports2TaxRupees: number;
  capital3CreditRupees: number;
  nonCreditable4Rupees: number;
  broughtForward6Rupees: number;
  buyerWithheld7Rupees: number;
  withheldAgent14aRupees: number;
  collectionAgent14bRupees: number;
  salesTaxPayable15Rupees: number;
  refunds16And18Rupees: number;
  carryForward19Rupees: number;
  balancePayable26Rupees: number;
  posFeeRupees: number;
}

export interface SrbAnnualRollup {
  version: 1;
  authority: "SRB";
  formType: "SST-03 Annual Summary";
  financialYearLabel: string;
  startYear: number;
  endYear: number;
  businessName: string;
  registrationNo: string;
  months: SrbAnnualMonthRow[];
  coveredMonthCount: number;
  submittedMonthCount: number;
  missingMonths: string[];
  unfiledMonths: string[];
  carryForwardBreaks: string[];
  totals: {
    standard9aValueRupees: number;
    standard9aTaxRupees: number;
    reduced9bValueRupees: number;
    reduced9bTaxRupees: number;
    exemptValueRupees: number;
    exports10ValueRupees: number;
    totalSuppliesValueRupees: number;
    totalOutputTaxRupees: number;
    purchases1TaxRupees: number;
    imports2TaxRupees: number;
    capital3CreditRupees: number;
    nonCreditable4Rupees: number;
    buyerWithheld7Rupees: number;
    withheldAgent14aRupees: number;
    collectionAgent14bRupees: number;
    salesTaxPayable15Rupees: number;
    refunds16And18Rupees: number;
    closingCarryForward19Rupees: number;
    balancePayable26Rupees: number;
    posFeeRupees: number;
  };
  warnings: string[];
}

const r = (paisa: Paisa | null | undefined): number =>
  Math.round(paisaToRupees(paisa ?? 0));

export function srbFiscalYearMonths(startYear: number): TaxPeriod[] {
  const out: TaxPeriod[] = [];
  for (let m = 7; m <= 12; m += 1) out.push({ year: startYear, month: m });
  for (let m = 1; m <= 6; m += 1) out.push({ year: startYear + 1, month: m });
  return out;
}

export function buildSrbAnnualRollup(input: {
  businessName: string;
  registrationNo: string;
  startYear: number;
  monthlyFilings: SrbAnnualMonthInput[];
  priorJuneRow19Paisa?: Paisa | null;
}): SrbAnnualRollup {
  const endYear = input.startYear + 1;
  const fyLabel = `FY ${input.startYear}-${String(endYear).slice(-2)}`;
  const monthsSpec = srbFiscalYearMonths(input.startYear);
  const byYm = new Map<string, SrbAnnualMonthInput>();
  for (const m of input.monthlyFilings) {
    byYm.set(`${m.period.year}-${m.period.month}`, m);
  }

  const months: SrbAnnualMonthRow[] = [];
  const missingMonths: string[] = [];
  const unfiledMonths: string[] = [];
  const carryForwardBreaks: string[] = [];

  let coveredMonthCount = 0;
  let submittedMonthCount = 0;

  let prevRow19ForCheck: number | null =
    input.priorJuneRow19Paisa !== undefined && input.priorJuneRow19Paisa !== null
      ? r(input.priorJuneRow19Paisa)
      : null;

  for (const period of monthsSpec) {
    const label = formatPeriod(period);
    const filing = byYm.get(`${period.year}-${period.month}`);
    if (!filing) {
      missingMonths.push(label);
      prevRow19ForCheck = null;
      months.push({
        period,
        periodLabel: label,
        filingId: null,
        status: "NOT_STARTED",
        referenceNo: null,
        standard9aValueRupees: 0,
        standard9aTaxRupees: 0,
        reduced9bValueRupees: 0,
        reduced9bTaxRupees: 0,
        exemptValueRupees: 0,
        exports10ValueRupees: 0,
        purchases1TaxRupees: 0,
        imports2TaxRupees: 0,
        capital3CreditRupees: 0,
        nonCreditable4Rupees: 0,
        broughtForward6Rupees: 0,
        buyerWithheld7Rupees: 0,
        withheldAgent14aRupees: 0,
        collectionAgent14bRupees: 0,
        salesTaxPayable15Rupees: 0,
        refunds16And18Rupees: 0,
        carryForward19Rupees: 0,
        balancePayable26Rupees: 0,
        posFeeRupees: 0,
      });
      continue;
    }

    coveredMonthCount += 1;
    if (filing.status === "SUBMITTED" || filing.status === "FILED") {
      submittedMonthCount += 1;
    } else {
      unfiledMonths.push(label);
    }

    const res = computeSrbReturn({
      period: filing.period,
      sales: filing.sales,
      purchases: filing.purchases,
      figures: filing.figures,
    });
    const amt = (sr: string) => r(res.bySr[sr]?.amount);
    const val = (sr: string) => r(res.bySr[sr]?.value);

    const row6 = amt("6");
    const row19 = amt("19");
    if (prevRow19ForCheck !== null && row6 !== prevRow19ForCheck) {
      carryForwardBreaks.push(
        `${label}: Row 6 brought forward is Rs ${row6.toLocaleString("en-PK")}, expected Rs ${prevRow19ForCheck.toLocaleString("en-PK")} from prior month's Row 19.`,
      );
    }
    prevRow19ForCheck = row19;

    months.push({
      period,
      periodLabel: label,
      filingId: filing.filingId,
      status: filing.status,
      referenceNo: filing.referenceNo ?? null,
      standard9aValueRupees: val("9a"),
      standard9aTaxRupees: amt("9a"),
      reduced9bValueRupees: val("9b"),
      reduced9bTaxRupees: amt("9b"),
      exemptValueRupees: r(res.exemptOutputValue),
      exports10ValueRupees: val("10"),
      purchases1TaxRupees: amt("1"),
      imports2TaxRupees: amt("2"),
      capital3CreditRupees: amt("3"),
      nonCreditable4Rupees: amt("4"),
      broughtForward6Rupees: row6,
      buyerWithheld7Rupees: amt("7"),
      withheldAgent14aRupees: amt("14a"),
      collectionAgent14bRupees: amt("14b"),
      salesTaxPayable15Rupees: amt("15"),
      refunds16And18Rupees: amt("16") + amt("18"),
      carryForward19Rupees: row19,
      balancePayable26Rupees: amt("26"),
      posFeeRupees: res.posFeeRupees,
    });
  }

  const sum = (pick: (row: SrbAnnualMonthRow) => number) =>
    months.reduce((acc, row) => acc + pick(row), 0);

  const standard9aValueRupees = sum((m) => m.standard9aValueRupees);
  const reduced9bValueRupees = sum((m) => m.reduced9bValueRupees);
  const exemptValueRupees = sum((m) => m.exemptValueRupees);
  const exports10ValueRupees = sum((m) => m.exports10ValueRupees);
  const standard9aTaxRupees = sum((m) => m.standard9aTaxRupees);
  const reduced9bTaxRupees = sum((m) => m.reduced9bTaxRupees);

  const lastCovered = [...months].reverse().find((m) => m.filingId !== null);
  const warnings: string[] = [];
  if (missingMonths.length > 0) {
    warnings.push(`${missingMonths.length} month(s) in ${fyLabel} have not been started yet.`);
  }
  if (unfiledMonths.length > 0) {
    warnings.push(`${unfiledMonths.length} month(s) are still Draft and not marked submitted on e-SRB.`);
  }
  warnings.push(...carryForwardBreaks);

  return {
    version: 1,
    authority: "SRB",
    formType: "SST-03 Annual Summary",
    financialYearLabel: fyLabel,
    startYear: input.startYear,
    endYear,
    businessName: input.businessName,
    registrationNo: input.registrationNo,
    months,
    coveredMonthCount,
    submittedMonthCount,
    missingMonths,
    unfiledMonths,
    carryForwardBreaks,
    totals: {
      standard9aValueRupees,
      standard9aTaxRupees,
      reduced9bValueRupees,
      reduced9bTaxRupees,
      exemptValueRupees,
      exports10ValueRupees,
      totalSuppliesValueRupees:
        standard9aValueRupees +
        reduced9bValueRupees +
        exemptValueRupees +
        exports10ValueRupees,
      totalOutputTaxRupees: standard9aTaxRupees + reduced9bTaxRupees,
      purchases1TaxRupees: sum((m) => m.purchases1TaxRupees),
      imports2TaxRupees: sum((m) => m.imports2TaxRupees),
      capital3CreditRupees: sum((m) => m.capital3CreditRupees),
      nonCreditable4Rupees: sum((m) => m.nonCreditable4Rupees),
      buyerWithheld7Rupees: sum((m) => m.buyerWithheld7Rupees),
      withheldAgent14aRupees: sum((m) => m.withheldAgent14aRupees),
      collectionAgent14bRupees: sum((m) => m.collectionAgent14bRupees),
      salesTaxPayable15Rupees: sum((m) => m.salesTaxPayable15Rupees),
      refunds16And18Rupees: sum((m) => m.refunds16And18Rupees),
      closingCarryForward19Rupees: lastCovered ? lastCovered.carryForward19Rupees : 0,
      balancePayable26Rupees: sum((m) => m.balancePayable26Rupees),
      posFeeRupees: sum((m) => m.posFeeRupees),
    },
    warnings,
  };
}
