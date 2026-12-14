// Local review arithmetic, not a legal entitlement or statutory rounding rule.
export type CapitalRemainder = "first" | "last";
export function capitalKey(v: string): string { return v.trim().toLocaleLowerCase("en-US").replace(/\s+/g, " "); }
/** Safe digit-based comparison for identity checks, not a replacement for the stored ledger key. */
export function numericPraRegistration(value: string): string | null {
  const text = value.trim();
  if (!/^[0-9\s-]+$/.test(text)) return null;
  const digits = text.replace(/\D/g, "");
  return digits.length >= 7 && digits.length <= 15 ? digits : null;
}
export function capitalMoney(v: string): bigint | null {
  const m = /^(\d{1,15})(?:\.(\d{1,2}))?$/.exec(v.trim());
  return m ? BigInt(m[1]) * 100n + BigInt((m[2] ?? "").padEnd(2, "0")) : null;
}
export function capitalMonth(v: string): boolean { return /^(19\d\d|20\d\d|21\d\d)-(0[1-9]|1[0-2])$/.test(v); }
export function capitalMonths(start: string): string[] {
  if (!capitalMonth(start)) return [];
  const n = Number(start.slice(0, 4)) * 12 + Number(start.slice(5)) - 1;
  return Array.from({ length: 12 }, (_, i) => `${String(Math.floor((n + i) / 12)).padStart(4, "0")}-${String((n + i) % 12 + 1).padStart(2, "0")}`);
}
export function capitalAmount(total: bigint, index: number, policy: CapitalRemainder): bigint {
  if (total < 0n || !Number.isInteger(index) || index < 0 || index > 11 || (policy !== "first" && policy !== "last")) throw new Error("Invalid capital schedule.");
  const rem = Number(total % 12n);
  return total / 12n + BigInt((policy === "first" ? index < rem : index >= 12 - rem) ? 1 : 0);
}
export function capitalFormat(paisa: bigint): string { return `${paisa / 100n}.${String(paisa % 100n).padStart(2, "0")}`; }
export function capitalDraftMonth(start: Date, end: Date): string | null {
  const a = start.toISOString().slice(0, 10), b = end.toISOString().slice(0, 10), month = a.slice(0, 7);
  if (!capitalMonth(month) || a.slice(8) !== "01") return null;
  const last = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).toISOString().slice(0, 10);
  return b === last ? month : null;
}

/** Revision status is advisory: same revision is not proof of validity or external status. */
export function capitalSourceStatus(baseline: number | null, source: { revision: number; kind: string; schemaVersion: number } | undefined): "missing" | "unknown" | "changed" | "unchanged" {
  if (!source || source.kind !== "INVOICE" || ![1, 2, 3].includes(source.schemaVersion)) return "missing";
  if (baseline === null || baseline === undefined) return "unknown";
  return baseline === source.revision ? "unchanged" : "changed";
}
