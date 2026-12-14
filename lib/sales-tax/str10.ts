/**
 * Rule 17 (Sales Tax Rules, 2006) — Annual Sales Tax Return (Form STR-10)
 * consolidated rollup engine for Financial Years (July – June), due by
 * 30th September following the financial year.
 *
 * Pure & client-safe: zero DB, fs, or Node-only dependencies.
 */

import { isValidIso, todayInPakistan } from "./dates";
import { paisaToRupees, type Paisa } from "./money";
import { formatPeriod } from "./profile";
import type { IsoDate, ReturnLine, TaxPeriod } from "./types";

export interface Str10MonthlyFilingInput {
  filingId: string;
  period: TaxPeriod;
  status: string;
  fbrReferenceNo?: string | null;
  canEstimate: boolean;
  lines: ReturnLine[];
}

export interface Str10TurnoverAdjustments {
  rebatesAndDrawbacksPaisa?: Paisa;
  openingAdvancesPaisa?: Paisa;
  otherAdditionsPaisa?: Paisa;
  commissionAndBrokeragePaisa?: Paisa;
  closingAdvancesPaisa?: Paisa;
  otherDeductionsPaisa?: Paisa;
  refundsReceivedPaisa?: Paisa;
}

export interface Str10MonthRow {
  period: TaxPeriod;
  periodLabel: string;
  filingId: string | null;
  status: string;
  fbrReferenceNo: string | null;
  grossSuppliesRupees: number;
  reducedRateRupees: number;
  exportsZeroRatedRupees: number;
  outputTaxRupees: number;
  inputTaxRupees: number;
  inadmissibleDisallowedRupees: number;
  inputAdjustedRupees: number;
  furtherTaxRupees: number;
  extraAndFedRupees: number;
  refundClaimedRupees: number;
  carryForwardRupees: number;
  taxPaidOrPayableRupees: number;
}

export interface Str10AnnualRollup {
  version: 1;
  authority: "FBR";
  formType: "STR-10";
  financialYearLabel: string;
  startYear: number;
  endYear: number;
  dueDateIso: IsoDate;
  isOverdue: boolean;
  businessName: string;
  registrationNo: string;
  months: Str10MonthRow[];
  coveredMonthCount: number;
  missingMonths: string[];
  unfiledMonths: string[];
  section9Turnover: {
    localTaxableGrossRupees: number;
    reducedRateGrossRupees: number;
    zeroRatedExportRupees: number;
    totalMonthlySuppliesRupees: number;
    totalMonthlyOutputTaxRupees: number;
    additionsRupees: number;
    deductionsRupees: number;
    reconciledAnnualTurnoverRupees: number;
  };
  section10Summary: {
    openingCreditRupees: number;
    totalInputTaxRupees: number;
    totalInadmissibleDisallowedRupees: number;
    totalInputAdjustedRupees: number;
    totalFurtherTaxRupees: number;
    totalExtraAndFedRupees: number;
    totalTaxPayableOrPaidRupees: number;
    totalRefundClaimedRupees: number;
    refundsReceivedRupees: number;
    closingCarryForwardRupees: number;
  };
  warnings: string[];
}

const r = (paisa: Paisa | null | undefined): number =>
  Math.round(paisaToRupees(paisa ?? 0));

/** Returns the 12 fiscal-year periods for Pakistan FY (July startYear -> June startYear+1). */
export function fiscalYearMonths(startYear: number): TaxPeriod[] {
  const out: TaxPeriod[] = [];
  for (let m = 7; m <= 12; m += 1) out.push({ year: startYear, month: m });
  for (let m = 1; m <= 6; m += 1) out.push({ year: startYear + 1, month: m });
  return out;
}

/** Rule 17: STR-10 is due by 30th September following the Financial Year. */
export function str10DueDateIso(startYear: number): IsoDate {
  return `${startYear + 1}-09-30`;
}

function lineTax(bySr: Map<string, ReturnLine>, sr: string): Paisa {
  return bySr.get(sr)?.salesTax ?? 0;
}

function lineGross(bySr: Map<string, ReturnLine>, sr: string): Paisa {
  return bySr.get(sr)?.grossValue ?? 0;
}

export function buildStr10AnnualRollup(input: {
  businessName: string;
  registrationNo: string;
  startYear: number;
  monthlyFilings: Str10MonthlyFilingInput[];
  annualAdjustments?: Str10TurnoverAdjustments;
  todayIso?: IsoDate;
}): Str10AnnualRollup {
  const startYear = Math.trunc(input.startYear);
  const endYear = startYear + 1;
  const dueDateIso = str10DueDateIso(startYear);
  const asOf =
    input.todayIso && isValidIso(input.todayIso)
      ? input.todayIso
      : todayInPakistan();
  const isOverdue = asOf > dueDateIso;

  const byPeriod = new Map<string, Str10MonthlyFilingInput>();
  for (const mf of input.monthlyFilings) {
    byPeriod.set(`${mf.period.year}-${mf.period.month}`, mf);
  }

  const fyMonths = fiscalYearMonths(startYear);
  const rows: Str10MonthRow[] = [];
  const missingMonths: string[] = [];
  const unfiledMonths: string[] = [];

  let sumGrossLocal = 0;
  let sumReducedGross = 0;
  let sumExportGross = 0;
  let sumOutputTax = 0;
  let sumInputTax = 0;
  let sumDisallowed = 0;
  let sumAdjusted = 0;
  let sumFurther = 0;
  let sumExtraFed = 0;
  let sumRefundClaimed = 0;
  let sumPayable = 0;
  let openingCredit: Paisa = 0;
  let latestCarryForward: Paisa = 0;
  let sawFirstActive = false;

  for (const period of fyMonths) {
    const label = formatPeriod(period);
    const mf = byPeriod.get(`${period.year}-${period.month}`);
    if (!mf) {
      missingMonths.push(label);
      rows.push({
        period,
        periodLabel: label,
        filingId: null,
        status: "MISSING",
        fbrReferenceNo: null,
        grossSuppliesRupees: 0,
        reducedRateRupees: 0,
        exportsZeroRatedRupees: 0,
        outputTaxRupees: 0,
        inputTaxRupees: 0,
        inadmissibleDisallowedRupees: 0,
        inputAdjustedRupees: 0,
        furtherTaxRupees: 0,
        extraAndFedRupees: 0,
        refundClaimedRupees: 0,
        carryForwardRupees: 0,
        taxPaidOrPayableRupees: 0,
      });
      continue;
    }

    if (mf.status !== "FILED" && mf.status !== "SUBMITTED") {
      unfiledMonths.push(label);
    }

    const bySr = new Map(mf.lines.map((l) => [l.sr, l]));
    const grossSupplies = lineGross(bySr, "9");
    const reducedGross = lineGross(bySr, "10");
    const exportGross = lineGross(bySr, "11");
    const outputTax = lineTax(bySr, "15");
    const inputTax = lineTax(bySr, "5");
    const creditBf = lineTax(bySr, "6");
    const disallowed =
      lineTax(bySr, "6a") +
      lineTax(bySr, "6b") -
      lineTax(bySr, "6c") +
      lineTax(bySr, "7") +
      lineTax(bySr, "7a") -
      lineTax(bySr, "7b");
    const adjusted = lineTax(bySr, "25");
    const further = lineTax(bySr, "23a");
    const extraAndFed =
      lineTax(bySr, "14b") +
      lineTax(bySr, "18") +
      lineTax(bySr, "21") +
      lineTax(bySr, "23b") +
      lineTax(bySr, "23c") +
      lineTax(bySr, "33");
    const refundClaimed = lineTax(bySr, "29");
    const carryForward = lineTax(bySr, "30");
    const payable = lineTax(bySr, "35");

    if (!sawFirstActive) {
      openingCredit = creditBf;
      sawFirstActive = true;
    }
    latestCarryForward = carryForward;

    sumGrossLocal += grossSupplies;
    sumReducedGross += reducedGross;
    sumExportGross += exportGross;
    sumOutputTax += outputTax;
    sumInputTax += inputTax;
    sumDisallowed += Math.max(0, disallowed);
    sumAdjusted += adjusted;
    sumFurther += further;
    sumExtraFed += extraAndFed;
    sumRefundClaimed += refundClaimed;
    sumPayable += payable;

    rows.push({
      period,
      periodLabel: label,
      filingId: mf.filingId,
      status: mf.status,
      fbrReferenceNo: mf.fbrReferenceNo ?? null,
      grossSuppliesRupees: r(grossSupplies),
      reducedRateRupees: r(reducedGross),
      exportsZeroRatedRupees: r(exportGross),
      outputTaxRupees: r(outputTax),
      inputTaxRupees: r(inputTax),
      inadmissibleDisallowedRupees: r(Math.max(0, disallowed)),
      inputAdjustedRupees: r(adjusted),
      furtherTaxRupees: r(further),
      extraAndFedRupees: r(extraAndFed),
      refundClaimedRupees: r(refundClaimed),
      carryForwardRupees: r(carryForward),
      taxPaidOrPayableRupees: r(payable),
    });
  }

  const adj = input.annualAdjustments ?? {};
  const additions =
    (adj.rebatesAndDrawbacksPaisa ?? 0) +
    (adj.openingAdvancesPaisa ?? 0) +
    (adj.otherAdditionsPaisa ?? 0);
  const deductions =
    (adj.commissionAndBrokeragePaisa ?? 0) +
    (adj.closingAdvancesPaisa ?? 0) +
    (adj.otherDeductionsPaisa ?? 0);
  const totalMonthlySupplies = sumGrossLocal + sumExportGross;
  const reconciledTurnover = totalMonthlySupplies + additions - deductions;

  const warnings: string[] = [];
  if (missingMonths.length > 0) {
    warnings.push(
      `${missingMonths.length} month(s) of FY ${startYear}-${String(endYear).slice(-2)} are missing from your saved returns (${missingMonths.slice(0, 4).join(", ")}${missingMonths.length > 4 ? "…" : ""}).`,
    );
  }
  if (unfiledMonths.length > 0) {
    warnings.push(
      `${unfiledMonths.length} saved month(s) are still marked Draft/Approved rather than Filed.`,
    );
  }
  if (isOverdue && missingMonths.length + unfiledMonths.length > 0) {
    warnings.push(
      `Rule 17 due date (${dueDateIso}) has passed for incomplete FY ${startYear}-${String(endYear).slice(-2)} filings.`,
    );
  }

  return {
    version: 1,
    authority: "FBR",
    formType: "STR-10",
    financialYearLabel: `FY ${startYear}-${String(endYear).slice(-2)}`,
    startYear,
    endYear,
    dueDateIso,
    isOverdue,
    businessName: input.businessName,
    registrationNo: input.registrationNo,
    months: rows,
    coveredMonthCount: 12 - missingMonths.length,
    missingMonths,
    unfiledMonths,
    section9Turnover: {
      localTaxableGrossRupees: r(sumGrossLocal),
      reducedRateGrossRupees: r(sumReducedGross),
      zeroRatedExportRupees: r(sumExportGross),
      totalMonthlySuppliesRupees: r(totalMonthlySupplies),
      totalMonthlyOutputTaxRupees: r(sumOutputTax),
      additionsRupees: r(additions),
      deductionsRupees: r(deductions),
      reconciledAnnualTurnoverRupees: r(reconciledTurnover),
    },
    section10Summary: {
      openingCreditRupees: r(openingCredit),
      totalInputTaxRupees: r(sumInputTax),
      totalInadmissibleDisallowedRupees: r(sumDisallowed),
      totalInputAdjustedRupees: r(sumAdjusted),
      totalFurtherTaxRupees: r(sumFurther),
      totalExtraAndFedRupees: r(sumExtraFed),
      totalTaxPayableOrPaidRupees: r(sumPayable),
      totalRefundClaimedRupees: r(sumRefundClaimed),
      refundsReceivedRupees: r(adj.refundsReceivedPaisa ?? 0),
      closingCarryForwardRupees: r(latestCarryForward),
    },
    warnings,
  };
}
