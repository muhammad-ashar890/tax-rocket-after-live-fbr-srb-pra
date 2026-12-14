/**
 * Multi-month continuity for Sindh Sales Tax (FORM SST-03):
 *  - Row 19 (Net credit carried forward) -> next month's Row 6 (Credit brought forward)
 *  - Section 15B Annex-E Chapter 84/85 1/12th capital goods carry-over across months
 *  - Same-financial-year Option Form (Forms B-S) continuity within July-June
 */

import { lastDayOfMonth } from "../dates";
import type { Paisa } from "../money";
import { optionFormsInForce, type SrbOptionFormCode } from "../rules/srb-services";
import type { TaxPeriod } from "../types";
import { computeSrbReturn } from "./compute";
import { computeAnnexEInstallment, newEntryId } from "./entries";
import type {
  SrbAnnexEEntry,
  SrbFigures,
  SrbPurchaseEntry,
  SrbSaleEntry,
} from "./types";

export interface SrbCarryForwardSuggestion {
  previousPeriod: TaxPeriod;
  previousStatus: string;
  previousRow19Paisa: Paisa;
  currentRow6Paisa: Paisa;
  row6Matches: boolean;
  carryForwardAnnexEAssets: SrbAnnexEEntry[];
  sameFyOptionForms: SrbOptionFormCode[];
  hasAnythingToPull: boolean;
}

export function previousTaxPeriod(period: TaxPeriod): TaxPeriod {
  if (period.month === 1) return { year: period.year - 1, month: 12 };
  return { year: period.year, month: period.month - 1 };
}

export function srbFiscalYearStartYear(period: TaxPeriod): number {
  return period.month >= 7 ? period.year : period.year - 1;
}

function annexEKey(asset: Pick<SrbAnnexEEntry, "docNo" | "docDate" | "hsCode">): string {
  return `${asset.docNo.trim().toUpperCase()}|${asset.docDate}|${asset.hsCode.replace(/\D/g, "")}`;
}

export function computeSrbPreviousMonthCarryForward(input: {
  currentPeriod: TaxPeriod;
  currentFigures: SrbFigures;
  previousFiling: {
    period: TaxPeriod;
    status: string;
    sales: SrbSaleEntry[];
    purchases: SrbPurchaseEntry[];
    figures: SrbFigures;
  } | null;
}): SrbCarryForwardSuggestion | null {
  if (!input.previousFiling) return null;
  const prev = input.previousFiling;
  const prevResult = computeSrbReturn({
    period: prev.period,
    sales: prev.sales,
    purchases: prev.purchases,
    figures: prev.figures,
  });

  const previousRow19Paisa = prevResult.canEstimate
    ? Math.max(0, prevResult.bySr["19"]?.amount ?? 0)
    : 0;

  const existingKeys = new Set(
    (input.currentFigures.annexEAssets ?? []).map(annexEKey),
  );
  const carryForwardAnnexEAssets: SrbAnnexEEntry[] = [];
  for (const asset of prev.figures.annexEAssets ?? []) {
    if (!asset.isChapter84Or85 || !asset.exclusiveTaxableUse) continue;
    const view = computeAnnexEInstallment(asset, input.currentPeriod);
    if (view.status !== "active" || view.thisMonthCredit <= 0) continue;
    if (existingKeys.has(annexEKey(asset))) continue;
    carryForwardAnnexEAssets.push({ ...asset, id: newEntryId() });
  }

  // Option forms reset on July 1 (start of a new financial year — 21-day filing window).
  const sameFy =
    srbFiscalYearStartYear(prev.period) ===
    srbFiscalYearStartYear(input.currentPeriod);
  const currentAsOf = lastDayOfMonth(input.currentPeriod);
  const validNow = new Set(
    optionFormsInForce(currentAsOf).map((form) => form.formCode),
  );
  const alreadySelected = new Set(input.currentFigures.optionElections ?? []);
  const sameFyOptionForms: SrbOptionFormCode[] = sameFy
    ? (prev.figures.optionElections ?? []).filter(
        (code) => validNow.has(code) && !alreadySelected.has(code),
      )
    : [];

  const currentRow6Paisa = input.currentFigures.creditBroughtForward6;
  const row6Matches = currentRow6Paisa === previousRow19Paisa;
  const hasAnythingToPull =
    !row6Matches ||
    carryForwardAnnexEAssets.length > 0 ||
    sameFyOptionForms.length > 0;

  return {
    previousPeriod: prev.period,
    previousStatus: prev.status,
    previousRow19Paisa,
    currentRow6Paisa,
    row6Matches,
    carryForwardAnnexEAssets,
    sameFyOptionForms,
    hasAnythingToPull,
  };
}

export function applyCarryForwardToFigures(
  currentFigures: SrbFigures,
  suggestion: SrbCarryForwardSuggestion,
): SrbFigures {
  const existingKeys = new Set(
    (currentFigures.annexEAssets ?? []).map(annexEKey),
  );
  const addedAssets = suggestion.carryForwardAnnexEAssets.filter(
    (a) => !existingKeys.has(annexEKey(a)),
  );
  const mergedOptions = Array.from(
    new Set([
      ...(currentFigures.optionElections ?? []),
      ...suggestion.sameFyOptionForms,
    ]),
  );

  return {
    ...currentFigures,
    creditBroughtForward6: suggestion.previousRow19Paisa,
    annexEAssets: [...(currentFigures.annexEAssets ?? []), ...addedAssets],
    optionElections: mergedOptions,
  };
}
