import type { PraWorkpaper } from "./workpapers";
import { praConditionalCapReference } from "./scenario-tools";

export type PraDraftDecision = { choice: "include" | "exclude"; amount: string; rateMode?: "recorded" | "assumed"; assumedRate?: string; rateReference?: string; withholdingBasis?: "verified-reported" | "provisional" | "other-review" | ""; purchaseUse?: "taxable" | "restricted" | "mixed" | ""; eligibleAmount?: string; purchaseTreatment?: "ordinary" | "capital-before" | "capital-after" | "" };
export type PraDraftAdjustments = { priorCredit: string; priorCreditTreatment: "input" | "other" | ""; additions: string; otherCredits: string };
export type PraSelectedCapital = { amount: string; capTreatment: string };
export type PraCalculationReviewBlocker = { code: "period-and-portal" | "input-evidence" | "capital-order" | "withholding-credit" | "manual-credits"; message: string };
export type PraDraftCalculationResult = { ok: false; error: string } | { ok: true; sales: string; inputBeforeCap: string; cap: string | null; inputUsed: string; inputNotUsed: string; capitalAfterCap: string; withholding: string; afterCredits: string; priorCredit: string; priorCreditTreatment: "input" | "other"; additions: string; otherCredits: string; direction: "remaining" | "excess" | "balanced"; included: number; excluded: number; reviewBlockers: PraCalculationReviewBlocker[] };

export function calculationRows(items: readonly PraWorkpaper[]): PraWorkpaper[] { return items.filter((item) => item.kind === "INVOICE" || item.kind === "WITHHOLDING"); }
export function sourceAmount(item: PraWorkpaper): string { return item.kind === "INVOICE" ? item.data.tax || "" : item.kind === "WITHHOLDING" ? item.data.withheld || "" : ""; }
function money(value: string): bigint | null { const m = /^(\d{1,15})(?:\.(\d{1,2}))?$/.exec(value.trim()); return m ? BigInt(m[1]) * 100n + BigInt((m[2] ?? "").padEnd(2, "0")) : null; }
function fmt(amount: bigint): string { return (amount / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",") + "." + (amount % 100n).toString().padStart(2, "0"); }

/** Conditional, user-selected workpaper arithmetic. No tax entitlement or filing status is inferred. */
export function calculateDraftAssumptions(items: readonly PraWorkpaper[], decisions: Readonly<Record<string, PraDraftDecision>>, capMode: "none" | "reference" | "", periodStart: string, periodEnd: string, adjustments: PraDraftAdjustments = { priorCredit: "0", priorCreditTreatment: "input", additions: "0", otherCredits: "0" }, capital: readonly PraSelectedCapital[] = []): PraDraftCalculationResult {
  const rows = calculationRows(items);
  if (!rows.length && !capital.length) return { ok: false, error: "No saved invoice or withholding records to calculate. An empty draft does not establish a nil return." };
  if (capMode !== "none" && capMode !== "reference") return { ok: false, error: "Choose a cap assumption. The app does not determine whether a cap or exception applies." };
  const ref = praConditionalCapReference(periodStart, periodEnd);
  if (capMode === "reference" && ref.ok === false) return { ok: false, error: ref.error };
  const priorCredit = money(adjustments.priorCredit), additions = money(adjustments.additions), otherCredits = money(adjustments.otherCredits);
  if (priorCredit === null || additions === null || otherCredits === null) return { ok: false, error: "Enter non-negative prior credit, additions and other credits, including explicit zero, with up to two decimals." };
  if (adjustments.priorCreditTreatment !== "input" && adjustments.priorCreditTreatment !== "other") return { ok: false, error: "Choose how to treat the prior credit as an assumption, including when it is zero." };
  let sales = 0n, input = 0n, capitalAfterCap = 0n, withholding = 0n, included = 0, excluded = 0;
  let includesCapital = capital.length > 0, includesWithholding = false, includesOrdinaryInput = false;
  for (const item of rows) {
    const d = decisions[item.id];
    if (!d || (d.choice !== "include" && d.choice !== "exclude")) return { ok: false, error: "Choose Include or Exclude for every invoice and withholding record before calculating." };
    if (d.choice === "exclude") { excluded++; continue; }
    if (item.kind === "INVOICE" && item.data.direction !== "SALES" && item.data.direction !== "PURCHASE") return { ok: false, error: "An invoice has no valid direction. Correct or exclude it before calculating." };
    if (item.kind === "INVOICE" && item.data.direction === "PURCHASE") {
      if (!["ordinary", "capital-before", "capital-after"].includes(d.purchaseTreatment ?? "")) return { ok: false, error: "Choose an assumed purchase credit treatment: ordinary or a capital instalment placement." };
      if (d.purchaseTreatment !== "ordinary" && d.rateMode === "assumed") return { ok: false, error: "For capital input enter your assumed monthly instalment manually, not a rate." };
    }
    // A user-reported rejection is not a portal lookup; require correction or exclusion.
    if (item.kind === "WITHHOLDING" && item.data.verificationStatus === "REPORTED_REJECTED") return { ok: false, error: "This withholding is recorded as rejected. Exclude it or correct the saved status after checking PRA; a saved status is not portal verification." };
    if (item.kind === "WITHHOLDING") {
      if (!["verified-reported", "provisional", "other-review"].includes(d.withholdingBasis ?? "")) return { ok: false, error: "Choose a withholding credit review basis, or exclude the record. No portal status is verified." };
      if (d.withholdingBasis === "verified-reported" && item.data.verificationStatus !== "REPORTED_VERIFIED") return { ok: false, error: "The saved withholding status is not reported verified. Correct it after checking PRA or choose a different review basis." };
    }
    const source = money(sourceAmount(item));
    if (source === null) return { ok: false, error: "An included record is missing a valid source tax amount. Save the source amount first or exclude the record." };
    let chosen = money(d.amount);
    if (item.kind === "INVOICE" && d.rateMode === "assumed") {
      const value = money(item.data.value || "");
      const rate = money(d.assumedRate || "");
      if (value === null || rate === null || rate > 10000n) return { ok: false, error: "For the assumed rate enter a valid recorded invoice value and a percentage from 0 to 100 with up to two decimals." };
      // User-selected percentage, half-up to paisa; neither the rate nor rounding is verified PRA law.
      chosen = (value * rate + 5000n) / 10000n;
    } else if (d.rateMode && d.rateMode !== "recorded") return { ok: false, error: "Choose a valid amount method." };
    if (chosen === null) return { ok: false, error: "Enter a non-negative included amount with up to 15 digits and 2 decimals, without commas." };
    if (chosen > source) return { ok: false, error: "An included amount exceeds its recorded source tax or withholding. Check the source and entered assumption." };
    if (item.kind === "WITHHOLDING" && item.data.taxShown) {
      const taxShown = money(item.data.taxShown);
      if (taxShown === null || chosen > taxShown) return { ok: false, error: "Selected withholding exceeds the recorded invoice tax shown, or that amount is invalid. Check both saved amounts." };
    }
    if (item.kind === "INVOICE" && item.data.direction === "PURCHASE" && d.purchaseTreatment === "ordinary") {
      if (d.purchaseUse !== "taxable" && d.purchaseUse !== "restricted" && d.purchaseUse !== "mixed") return { ok: false, error: "Choose an ordinary purchase use assumption: taxable, restricted, or mixed. Unknown use needs review or exclusion." };
      if (d.purchaseUse === "restricted") chosen = 0n;
      if (d.purchaseUse === "mixed") {
        const eligible = money(d.eligibleAmount ?? "");
        if (eligible === null || eligible > chosen) return { ok: false, error: "For mixed use enter an assumed eligible amount from zero up to the reviewed purchase amount, without commas." };
        chosen = eligible;
      }
    }
    included++;
    if (item.kind === "WITHHOLDING") includesWithholding = true;
    if (item.kind === "INVOICE" && item.data.direction === "PURCHASE") {
      if (d.purchaseTreatment === "ordinary") includesOrdinaryInput = true;
      else includesCapital = true;
    }
    if (item.kind === "WITHHOLDING") withholding += chosen;
    else if (item.data.direction === "SALES") sales += chosen;
    else if (d.purchaseTreatment === "capital-after") capitalAfterCap += chosen;
    else input += chosen;
  }
  for (const entry of capital) {
    const amount = money(entry.amount);
    if (amount === null || (entry.capTreatment !== "before" && entry.capTreatment !== "after")) return { ok: false, error: "Invalid capital ledger amount or cap assumption. Reload and review." };
    if (entry.capTreatment === "before") input += amount; else capitalAfterCap += amount;
    included++;
  }
  if (!included) return { ok: false, error: "No records included. This does not establish a nil return; include a reviewed record or use separate manual review." };
  // Half-up to paisa is a calculation assumption, not an asserted PRA rounding rule.
  const cap = capMode === "reference" && ref.ok ? (sales * BigInt(ref.percent) + 50n) / 100n : null;
  const inputBeforeCap = input + (adjustments.priorCreditTreatment === "input" ? priorCredit : 0n);
  const inputUsed = cap !== null && inputBeforeCap > cap ? cap : inputBeforeCap;
  // Placement of all manual additions and credits is an explicit user assumption, not a statutory return formula.
  const difference = sales + additions - inputUsed - capitalAfterCap - withholding - (adjustments.priorCreditTreatment === "other" ? priorCredit : 0n) - otherCredits;
  // These deterministic review blockers do not determine eligibility and cannot
  // turn conditional arithmetic into a verified return. Derived from the same
  // server-validated choices as the result, not from untrusted client labels.
  const reviewBlockers: PraCalculationReviewBlocker[] = [{ code: "period-and-portal", message: "Current-period law, later notices, actual PRA return mapping and a qualified review remain unverified. This is not a final payable or filing approval." }];
  if (includesOrdinaryInput) reviewBlockers.push({ code: "input-evidence", message: "Purchase use is an assumption. Verify invoice, taxable use, supplier status and deposit, restrictions, payment and period evidence before treating input as eligible." });
  if (includesCapital) reviewBlockers.push({ code: "capital-order", message: "Capital instalment eligibility, commencement, rounding and its order with the section 16C cap remain unresolved. Neither before-cap nor after-cap placement is a verified result." });
  if (includesWithholding) reviewBlockers.push({ code: "withholding-credit", message: "Check Rule 3/5A, relevant /823 transition, payer and provider, matching invoice, PRA status and deposit. A saved or reported status is not portal verification." });
  if (priorCredit > 0n || otherCredits > 0n || additions > 0n) reviewBlockers.push({ code: "manual-credits", message: "Prior or other credits and additions are manual assumptions. Reconcile current return mapping, evidence and duplicates; digital collections are not automatically a merchant credit." });
  return { ok: true, reviewBlockers, sales: fmt(sales), inputBeforeCap: fmt(inputBeforeCap), cap: cap === null ? null : fmt(cap), inputUsed: fmt(inputUsed), inputNotUsed: fmt(inputBeforeCap - inputUsed), capitalAfterCap: fmt(capitalAfterCap), withholding: fmt(withholding), afterCredits: fmt(difference < 0n ? -difference : difference), priorCredit: fmt(priorCredit), priorCreditTreatment: adjustments.priorCreditTreatment, additions: fmt(additions), otherCredits: fmt(otherCredits), direction: difference > 0n ? "remaining" : difference < 0n ? "excess" : "balanced", included, excluded };
}
