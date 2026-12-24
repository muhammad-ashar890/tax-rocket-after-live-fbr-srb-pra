/**
 * PRA Phase 3: conditional ordinary-input working-paper arithmetic.
 *
 * This pure module has no database or portal access and
 * makes no legal, filing-readiness, refund, carry-forward or payment decision.
 * All classifications, amounts, cap applicability and rounding below are
 * supplied assumptions.  A current-period law review and PRA field mapping
 * remain mandatory before any amount could be treated as a verified return.
 */
export type AssumedSale = { id: string; tax: string };
export type AssumedPurchase = { id: string; tax: string; treatment: "eligible" | "partial" | "ineligible" | "pending"; partialAmount?: string };
export type PraOrdinaryInput = {
  periodStart: string;
  periodEnd: string;
  sales: readonly AssumedSale[];
  purchases: readonly AssumedPurchase[];
  cap: "ordinary-90-assumed" | "ordinary-80-assumed" | "no-cap-assumed";
};
export type PraOrdinaryResult =
  | { ok: false; error: string }
  | { ok: true; mode: "conditional-working-paper"; verifiedReturn: false;
      selectedSalesTax: string; selectedPurchaseTax: string; assumedEligibleInput: string;
      assumedIneligibleInput: string; pendingInput: string; pendingCount: number;
      assumedCap: string | null; inputUsed: string; inputNotUsedByAssumedCap: string;
      ordinarySubtotal: string | null; excessInput: string };

function paisa(value: unknown): bigint | null {
  if (typeof value !== "string") return null;
  const m = /^(\d{1,15})(?:\.(\d{1,2}))?$/.exec(value.trim());
  return m ? BigInt(m[1]) * 100n + BigInt((m[2] ?? "").padEnd(2, "0")) : null;
}
function money(value: bigint): string {
  return `${(value / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",")}.${(value % 100n).toString().padStart(2, "0")}`;
}
function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
function validId(id: unknown): id is string { return typeof id === "string" && id.length > 0 && id.length <= 200; }

export function calculateOrdinaryWorkingPaper(input: PraOrdinaryInput): PraOrdinaryResult {
  if (!input || !validDate(input.periodStart) || !validDate(input.periodEnd) || input.periodStart > input.periodEnd)
    return { ok: false, error: "Enter a valid period." };
  if (!Array.isArray(input.sales) || !Array.isArray(input.purchases) || input.sales.length + input.purchases.length > 500)
    return { ok: false, error: "A complete, bounded set of invoice choices is required." };
  if (input.cap !== "ordinary-90-assumed" && input.cap !== "ordinary-80-assumed" && input.cap !== "no-cap-assumed")
    return { ok: false, error: "Choose a valid cap assumption." };
  if (input.cap === "ordinary-90-assumed" && (input.periodStart < "2025-07-01" || input.periodEnd > "2026-06-30"))
    return {ok:false,error:"The 90% illustration is outside its documented research window."};
  if (input.cap === "ordinary-80-assumed" && (input.periodStart < "2026-07-01" || input.periodEnd > "2027-06-30"))
    return { ok: false, error: "The 80% illustration is outside its documented research window." };
  const ids = new Set<string>();
  let output = 0n, purchaseTax = 0n, eligible = 0n, ineligible = 0n, pending = 0n, pendingCount = 0;
  for (const item of input.sales) {
    if (!item || !validId(item.id) || ids.has(item.id)) return { ok: false, error: "Invoice references must be valid and unique." };
    ids.add(item.id); const tax = paisa(item.tax);
    if (tax === null) return { ok: false, error: "Every selected sale needs an explicit tax amount, including zero." };
    output += tax;
  }
  for (const item of input.purchases) {
    if (!item || !validId(item.id) || ids.has(item.id)) return { ok: false, error: "Invoice references must be valid and unique." };
    ids.add(item.id); const tax = paisa(item.tax);
    if (tax === null) return { ok: false, error: "Every selected purchase needs an explicit tax amount, including zero." };
    purchaseTax += tax;
    if (item.treatment === "eligible") eligible += tax;
    else if (item.treatment === "ineligible") ineligible += tax;
    else if (item.treatment === "pending") { pending += tax; pendingCount++; }
    else if (item.treatment === "partial") {
      const part = paisa(item.partialAmount);
      if (part === null || part > tax) return { ok: false, error: "Partial assumed input must be between zero and its recorded tax." };
      eligible += part; ineligible += tax - part;
    } else return { ok: false, error: "Each purchase needs an explicit use assumption." };
  }
  // This rounding is an illustration and is not represented as a PRA rule.
  const percent = input.cap === "ordinary-90-assumed" ? 90n : input.cap === "ordinary-80-assumed" ? 80n : null;
  const cap = percent === null ? null : (output * percent + 50n) / 100n;
  const used = output === 0n ? 0n : cap !== null && eligible > cap ? cap : eligible;
  const difference = output - used;
  return { ok: true, mode: "conditional-working-paper", verifiedReturn: false,
    selectedSalesTax: money(output), selectedPurchaseTax: money(purchaseTax),
    assumedEligibleInput: money(eligible), assumedIneligibleInput: money(ineligible),
    pendingInput: money(pending), pendingCount,
    assumedCap: cap === null ? null : money(cap), inputUsed: money(used),
    inputNotUsedByAssumedCap: money(eligible - used),
    // No subtotal when pending, and never represent negative excess as a refund.
    excessInput: money(difference < 0n ? -difference : 0n),
    ordinarySubtotal: pendingCount || difference < 0n ? null : money(difference),
  };
}

/** User-supplied Rule 3-style arithmetic; the categories and rounding are assumptions. */
export function calculateAssumedMixedInput(input: { taxableValue: string; otherValue: string; reducedValue: string; exemptValue: string; inputTax: string }):
  | { ok: false; error: string }
  | { ok: true; assumedEligibleBeforeCap: string; totalValue: string; verifiedEligibility: false } {
  if (!input) return { ok: false, error: "Enter all mixed-use assumptions." };
  const values = [input.taxableValue, input.otherValue, input.reducedValue, input.exemptValue, input.inputTax].map(paisa);
  if (values.some((v) => v === null)) return { ok: false, error: "Enter all values, including zero." };
  const [taxable, other, reduced, exempt, inputTax] = values as bigint[];
  const denominator = taxable + other + reduced + exempt;
  if (denominator === 0n) return { ok: false, error: "Mixed-use total cannot be zero." };
  // Half-up is an explicit approximation, not a proven statutory rounding rule.
  const assumed = (inputTax * taxable + denominator / 2n) / denominator;
  return { ok: true, assumedEligibleBeforeCap: money(assumed), totalValue: money(denominator), verifiedEligibility: false };
}

/** Nominal split: exact floor and fractional remainder; does not allocate months. */
export function nominalCapitalSplit(input: string):
  | { ok: false; error: string }
  | { ok: true; total: string; floorPerMonth: string; remainderPaisa: string; months: 12; approvedCredit: false } {
  const tax = paisa(input);
  if (tax === null) return { ok: false, error: "Enter the total nominal capital input, including zero." };
  return { ok: true, total: money(tax), floorPerMonth: money(tax / 12n), remainderPaisa: (tax % 12n).toString(), months: 12, approvedCredit: false };
}

/**
 * Reconcile explicitly supplied local events; not a statutory carry-forward or
 * proof of external return history. Repeated identical event IDs are idempotent;
 * collisions with different contents fail. Input/output is never persisted.
 */
export type AssumedCreditEvent = { id: string; lot: string; kind: "opening" | "application"; amount: string };
export function reconcileAssumedCreditLot(lot: string, events: readonly AssumedCreditEvent[]):
  | { ok: false; error: string }
  | { ok: true; opening: string; applied: string; remaining: string; uniqueEvents: number; confirmedUsable: false } {
  if (!validId(lot) || !Array.isArray(events) || events.length > 500) return { ok: false, error: "Enter a valid bounded credit lot." };
  const seen = new Map<string, string>();
  let opening = 0n, applied = 0n, openings = 0;
  for (const event of events) {
    if (!event || !validId(event.id) || event.lot !== lot || (event.kind !== "opening" && event.kind !== "application")) return { ok: false, error: "Each event needs a valid ID, matching lot and known type." };
    const amount = paisa(event.amount);
    if (amount === null) return { ok: false, error: "Each credit event needs a valid amount." };
    // Compare normalized paisa so 2 and 2.00 are the same event amount.
    const signature = `${event.lot}\u0000${event.kind}\u0000${amount}`;
    const previous = seen.get(event.id);
    if (previous !== undefined) {
      if (previous !== signature) return { ok: false, error: "Conflicting duplicate event ID." };
      continue;
    }
    seen.set(event.id, signature);
    if (event.kind === "opening") { opening += amount; openings++; }
    else applied += amount;
  }
  if (openings !== 1 || applied > opening) return { ok: false, error: "Record one opening and no more applications than the opening." };
  return { ok: true, opening: money(opening), applied: money(applied), remaining: money(opening - applied), uniqueEvents: seen.size, confirmedUsable: false };
}

export type AssumedWithholding = {
  withheld: string;
  verification: "unknown" | "reported-verified" | "reported-rejected";
  deposit: "unknown" | "reported" | "not-deposited" | "evidence-reviewed";
  saleMatch: "unknown" | "user-matched" | "unmatched";
};
/** Recorded facts only. No local report or document link verifies PRA. */
export function assessRecordedWithholding(value: AssumedWithholding):
  | { ok: false; error: string }
  | { ok: true; reportedWithheld: string; category: "reported-rejected" | "needs-review"; portalVerified: false; automaticallyCredited: false } {
  if (!value) return { ok: false, error: "Enter withholding information." };
  const amount = paisa(value.withheld);
  if (amount === null || !["unknown", "reported-verified", "reported-rejected"].includes(value.verification)
    || !["unknown", "reported", "not-deposited", "evidence-reviewed"].includes(value.deposit)
    || !["unknown", "user-matched", "unmatched"].includes(value.saleMatch))
    return { ok: false, error: "Enter valid recorded withholding facts." };
  return { ok: true, reportedWithheld: money(amount),
    category: value.verification === "reported-rejected" ? "reported-rejected" : "needs-review",
    portalVerified: false, automaticallyCredited: false };
}

/** Digital-agent collection remains evidence, not an automatic merchant credit. */
export function recordDigitalCollection(value: { reportedTax: string; reportedCollected: string }):
  | { ok: false; error: string }
  | { ok: true; reportedTax: string; reportedCollected: string; automaticallyCredited: false; verifiedDeposit: false } {
  if (!value) return { ok: false, error: "Enter the reported tax and collection." };
  const tax = paisa(value.reportedTax), collected = paisa(value.reportedCollected);
  if (tax === null || collected === null) return { ok: false, error: "Enter valid amounts, including explicit zero." };
  return { ok: true, reportedTax: money(tax), reportedCollected: money(collected), automaticallyCredited: false, verifiedDeposit: false };
}

/** A component subtotal is not a complete PRA return or an approval. */
export function phase3ReturnGate(input: { ordinary: PraOrdinaryResult; hasCapital: boolean; hasWithholding: boolean; hasDigitalCollection: boolean; hasPriorOrOtherCredit: boolean }):
  | { ok: false; error: string }
  | { ok: true; ordinarySubtotal: string | null; netPayable: null; filingReady: false; blockers: string[] } {
  if (!input || !input.ordinary || input.ordinary.ok !== true ||
      [input.hasCapital, input.hasWithholding, input.hasDigitalCollection, input.hasPriorOrOtherCredit].some((x) => typeof x !== "boolean"))
    return { ok: false, error: "A valid ordinary calculation and explicit case facts are required." };
  const blockers = ["Current law, taxpayer facts and PRA return mapping require independent review."];
  if (input.ordinary.pendingCount) blockers.push("Purchase input contains pending classifications or evidence.");
  if (input.hasCapital) blockers.push("Capital instalment and ordinary input cap ordering requires review.");
  if (input.hasWithholding) blockers.push("Withholding applicability, status, deposit and credit require review.");
  if (input.hasDigitalCollection) blockers.push("Digital collection and merchant return treatment require review.");
  if (input.hasPriorOrOtherCredit) blockers.push("Prior or other credit requires a separately reviewed reconciliation.");
  return { ok: true, ordinarySubtotal: input.ordinary.ordinarySubtotal, netPayable: null, filingReady: false, blockers };
}
