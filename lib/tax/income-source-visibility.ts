/**
 * Income-source card visibility for the filing wizard.
 *
 * Only the income types confirmed end-to-end are offered on new filings:
 * salary, pension, freelancer (services) and business income. (The separate
 * "Who is filing? -> My Business / Client" product entry is gated by
 * BUSINESS_FILING_ENABLED in the setup step, not here.) Every other card stays
 * in the wizard's option list (labels, summaries and tests depend on those
 * entries) but is filtered out of the grid unless a saved draft already selected
 * it — so older drafts can still review and untick those cards.
 *
 * Re-enable everything with NEXT_PUBLIC_TAXROCKET_ALL_INCOME_SOURCES=true
 * before a build — nothing is ever removed from the codebase. (The separate
 * Sales Tax / FED card keeps its own module flag and is unaffected here.)
 */

/** Income types offered on new filings. */
export const OFFERED_INCOME_SOURCES = [
  "salary",
  "pension",
  "services",
  "business",
] as const;

const OFFERED_SET: ReadonlySet<string> = new Set(OFFERED_INCOME_SOURCES);

/**
 * Whether the wizard should show this income card.
 *
 * @param value    the card's source value (e.g. "salary")
 * @param selected sources already selected on the current draft — a selected
 *                 card always stays visible so it can be unticked
 */
export function isIncomeSourceOffered(
  value: string,
  selected: readonly string[],
): boolean {
  if (process.env.NEXT_PUBLIC_TAXROCKET_ALL_INCOME_SOURCES === "true") {
    return true;
  }
  if (OFFERED_SET.has(value)) return true;
  return selected.includes(value);
}
