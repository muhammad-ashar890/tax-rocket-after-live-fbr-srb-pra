import { PRA_WORKPAPER_FIELDS, type PraWorkpaper } from "./workpapers";

/** Local review export only; this is not an official PRA portal template. */
const fields = Array.from(new Set(Object.values(PRA_WORKPAPER_FIELDS).flatMap((group) => group.map((field) => field.key))));
export function praCsvCell(value: string): string {
  // Spreadsheet apps may evaluate formulas, including after leading whitespace.
  // The prefix is intentionally visible/retained in some readers; it is not source data.
  const safe = /^[\t\r\n]|^\s*[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildPraWorkpaperCsv(items: readonly PraWorkpaper[], evidenceNames: Record<string, string>): string {
  const rows: string[][] = [["workpaper_type", "linked_evidence_filename", ...fields]];
  for (const item of items) {
    rows.push([item.kind, item.evidenceId ? evidenceNames[item.evidenceId] ?? "Unavailable" : "", ...fields.map((field) => item.data[field] ?? "")]);
  }
  return rows.map((row) => row.map(praCsvCell).join(",")).join("\r\n") + "\r\n";
}
