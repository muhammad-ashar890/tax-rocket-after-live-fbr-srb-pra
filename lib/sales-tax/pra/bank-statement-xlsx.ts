import * as XLSX from "@e965/xlsx";
import { prepareSrbBankXlsx } from "../srb/safe-bank-xlsx";
import { parseLocalPraBankCsv, type LocalPraBankCsvResult } from "./local-bank-csv";

/** Bounded workbook ingestion for local PRA review. Reuses only the existing
 * ZIP/OOXML sanitizer, not SRB records, categories, tax logic or actions. The
 * first worksheet is converted to text and parsed by the existing PRA CSV
 * parser; no formula is executed and formula-containing sheets are refused. */
export async function parsePraBankXlsx(bytes: Buffer): Promise<LocalPraBankCsvResult> {
  try {
    if (!Buffer.isBuffer(bytes) || !bytes.length || bytes.length > 2 * 1024 * 1024) throw new Error("invalid");
    const clean = await prepareSrbBankXlsx(bytes);
    const workbook = XLSX.read(clean, { type: "buffer", cellFormula: true, cellHTML: false, cellDates: false, bookVBA: false });
    const first = workbook.SheetNames[0];
    if (!first) throw new Error("empty");
    const sheet = workbook.Sheets[first];
    if (!sheet || !sheet["!ref"]) throw new Error("empty");
    const range = XLSX.utils.decode_range(sheet["!ref"]);
    const rows = range.e.r + 1, columns = range.e.c + 1;
    // Limits include title/header rows, and avoid materialising a large sparse range.
    if (!Number.isSafeInteger(rows) || !Number.isSafeInteger(columns) || rows < 1 || columns < 1 || rows > 5025 || columns > 80 || rows * columns > 150_000) throw new Error("range");
    for (const [key, cell] of Object.entries(sheet)) {
      if (key.startsWith("!")) continue;
      if (!cell || typeof cell !== "object" || "f" in cell || "F" in cell) throw new Error("formula");
    }
    const csv = XLSX.utils.sheet_to_csv(sheet, { blankrows: false, strip: false });
    const parsed = parseLocalPraBankCsv(csv);
    if (!parsed.ok) return parsed;
    return { ...parsed, warnings: ["Only the first worksheet was read. Check the source statement and each imported row.", ...parsed.warnings] };
  } catch {
    return { ok: false, error: "The XLSX is invalid, contains formulas, or exceeds safe workbook limits. Use a smaller standard XLSX without formulas or a UTF-8 CSV." };
  }
}
