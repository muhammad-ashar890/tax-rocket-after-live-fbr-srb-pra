/** Normal income sources enabled for new and updated filings.
 * Sales Tax / FED keeps its independent, existing handling.
 */
export const OFFERED_INCOME_SOURCES = [
  "salary", "pension", "services", "business",
] as const;

export const COMING_SOON_INCOME_SOURCES = [
  "property_rent", "bank_profit", "dividend", "capital_gains",
  "agriculture", "foreign_income_assets", "aop_company_links",
  "other_income", "imports", "advance_tax",
] as const;

const comingSoon = new Set<string>(COMING_SOON_INCOME_SOURCES);

/** This policy is independent of client-provided flags and state. */
export function isComingSoonIncomeSource(value: string): boolean {
  return comingSoon.has(value);
}

/** Validate untrusted inputs at each server-side incomeSources write. */
export function validateAvailableIncomeSources(input: unknown): string | null {
  if (!Array.isArray(input) || input.some((source) => typeof source !== "string")) {
    return "Invalid income sources";
  }
  if (input.some(isComingSoonIncomeSource)) {
    return "One or more selected income sources are not available yet. Please remove them and try again.";
  }
  return null;
}
