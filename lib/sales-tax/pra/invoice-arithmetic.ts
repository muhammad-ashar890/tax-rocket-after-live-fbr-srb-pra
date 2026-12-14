/** Pure arithmetic only: not an applicable-rate, rounding-law or eligibility decision. */
function paisa(text: string): bigint | null {
  const match = /^(\d{1,15})(?:\.(\d{1,2}))?$/.exec(text.trim());
  return match ? BigInt(match[1]) * 100n + BigInt((match[2] ?? "").padEnd(2, "0")) : null;
}
function format(amount: bigint): string {
  return `${amount / 100n}.${(amount % 100n).toString().padStart(2, "0")}`;
}
export function validPraInvoiceRate(text: string): boolean {
  const rate = paisa(text);
  return rate !== null && rate <= 10000n;
}
/** Single base, single user-entered percent, half-up to paisa as an assumption. */
export function calculatePraInvoiceArithmetic(value: string, rate: string): { ok: true; amount: string } | { ok: false } {
  const base = paisa(value), percentage = paisa(rate);
  if (base === null || percentage === null || percentage > 10000n) return { ok: false };
  return { ok: true, amount: format((base * percentage + 5000n) / 10000n) };
}
export function samePraInvoiceAmount(first: string, second: string): boolean {
  const a = paisa(first), b = paisa(second);
  return a !== null && b !== null && a === b;
}
