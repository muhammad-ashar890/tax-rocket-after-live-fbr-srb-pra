/** Conditional arithmetic on explicitly entered assumptions, not a PRA rule engine. */
export type PraCalculationInputs = { outputTax: string; additions: string; inputCredit: string; withholdingCredit: string; otherCredits: string };
export type PraCalculationResult =
  | { ok: false; error: string }
  | { ok: true; output: string; additions: string; gross: string; inputCredit: string; withholdingCredit: string; otherCredits: string; totalCredits: string; difference: string; direction: "remaining" | "excess" | "balanced" };
const fields: [keyof PraCalculationInputs, string][] = [
  ["outputTax", "Output tax"], ["additions", "Additional tax adjustments"], ["inputCredit", "Input credit"], ["withholdingCredit", "Withholding credit"], ["otherCredits", "Other credits"],
];
function parseMoney(value: string): bigint | null {
  const match = /^(\d{1,15})(?:\.(\d{1,2}))?$/.exec(value.trim());
  return match ? BigInt(match[1]) * 100n + BigInt((match[2] ?? "").padEnd(2, "0")) : null;
}
function format(value: bigint): string {
  return (value / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",") + "." + (value % 100n).toString().padStart(2, "0");
}
export function calculatePraManualAssumptions(input: PraCalculationInputs): PraCalculationResult {
  const amounts = new Map<keyof PraCalculationInputs, bigint>();
  for (const [key, label] of fields) {
    const value = parseMoney(input[key]);
    if (value === null) return { ok: false, error: `${label}: enter a non-negative amount with up to 15 digits and 2 decimals, without commas. Enter 0 if your assumption is zero.` };
    amounts.set(key, value);
  }
  const output = amounts.get("outputTax")!, additions = amounts.get("additions")!, inputCredit = amounts.get("inputCredit")!, withholdingCredit = amounts.get("withholdingCredit")!, otherCredits = amounts.get("otherCredits")!;
  const gross = output + additions, totalCredits = inputCredit + withholdingCredit + otherCredits;
  const diff = gross - totalCredits;
  return { ok: true, output: format(output), additions: format(additions), gross: format(gross), inputCredit: format(inputCredit), withholdingCredit: format(withholdingCredit), otherCredits: format(otherCredits), totalCredits: format(totalCredits), difference: format(diff < 0n ? -diff : diff), direction: diff > 0n ? "remaining" : diff < 0n ? "excess" : "balanced" };
}
