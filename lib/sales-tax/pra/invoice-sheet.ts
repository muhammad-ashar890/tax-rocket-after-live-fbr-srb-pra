/**
 * Bulk spreadsheet import for PRA sales/purchase **invoice workpapers**.
 *
 * This follows the same file-safety pattern the SRB annex importer uses
 * (strict ZIP magic bytes for OOXML, an RFC-4180 CSV parser, byte and row
 * caps, per-row errors, all-or-nothing) but it deliberately shares **no** SRB
 * or FBR tax logic: there is no CPC/rate catalogue, no service classification,
 * no tax computation and no period-eligibility rule. Every row is checked with
 * `validatePraWorkpaper`, the exact validator the manual entry form uses, so a
 * spreadsheet can never store something the form could not.
 *
 * The sheet is a TaxRocket review format only. It is **not** a PRA portal
 * upload file and nothing here claims compatibility with any PRA/Iris/POS
 * format; filing stays manual on the official portal.
 */

import ExcelJS from "exceljs";
import { PRA_LOCATION_FIELDS, PRA_PURCHASE_CHECKS, PRA_WORKPAPER_FIELDS, validatePraWorkpaper, type PraInvoiceDirection, type PraWorkpaperData } from "./workpapers";

/** 4 MiB, matching the PRA evidence per-file ceiling. A text sheet needs far less. */
export const MAX_PRA_IMPORT_BYTES = 4 * 1024 * 1024;
/** Same as the per-draft workpaper cap, so one file can never exceed it alone. */
export const MAX_PRA_IMPORT_ROWS = 500;

export type { PraInvoiceDirection };

export type PraImportRowError = { rowNumber: number; message: string };

export type PraInvoiceImportResult =
  | { ok: true; rows: PraWorkpaperData[]; skippedBlankRows: number; skippedCommentRows: number[]; warnings: string[] }
  | { ok: false; error: string; rowErrors: PraImportRowError[] };

/**
 * The sheet columns, derived from the invoice workpaper definition so the
 * template, the parser and the manual form can never drift apart. `direction`
 * is intentionally absent: it is forced from the step the user is on, so a
 * sales sheet can never create purchase records.
 */
export const PRA_INVOICE_SHEET_FIELDS = PRA_WORKPAPER_FIELDS.INVOICE.filter((field) => field.key !== "direction" && !PRA_PURCHASE_CHECKS.includes(field.key) && !PRA_LOCATION_FIELDS.includes(field.key));

export const PRA_INVOICE_SHEET_HEADERS = PRA_INVOICE_SHEET_FIELDS.map((field) => field.label);

/** Column header text, normalised for comparison: lowercase, collapsed spaces. */
function headerKey(text: string): string {
  return text.replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
}

const HEADER_LOOKUP = new Map(PRA_INVOICE_SHEET_HEADERS.map((header, index) => [headerKey(header), index]));
/** The direction column is forced by the step; a sheet must not carry it. */
const DIRECTION_HEADER = headerKey("Invoice direction");

function hasZipSignature(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
}

/** Whatever Excel stored in a cell, as plain text. Formulas contribute their cached result only. */
function cellToString(raw: unknown): string {
  if (raw === null || raw === undefined) return "";
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return `${raw.getUTCFullYear()}-${String(raw.getUTCMonth() + 1).padStart(2, "0")}-${String(raw.getUTCDate()).padStart(2, "0")}`;
  }
  if (typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    if ("result" in obj && obj.result !== undefined) return cellToString(obj.result);
    if ("formula" in obj || "sharedFormula" in obj) return "";
    if (Array.isArray(obj.richText)) return (obj.richText as { text?: unknown }[]).map((part) => String(part?.text ?? "")).join("").trim();
    if ("text" in obj && obj.text !== undefined) return String(obj.text).trim();
    if ("hyperlink" in obj && obj.hyperlink !== undefined) return String(obj.text ?? obj.hyperlink).trim();
  }
  return String(raw).trim();
}

/** RFC-4180 CSV rows: quoted fields, doubled quotes, CRLF or LF, BOM tolerated. */
function parseCsvRows(text: string): string[][] {
  const cleaned = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i];
    if (inQuotes) {
      if (ch === '"') {
        if (cleaned[i + 1] === '"') { field += '"'; i += 1; } else inQuotes = false;
      } else field += ch;
      continue;
    }
    if (ch === '"') inQuotes = true;
    else if (ch === ",") { row.push(field.trim()); field = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && cleaned[i + 1] === "\n") i += 1;
      row.push(field.trim());
      if (row.some((cell) => cell !== "")) rows.push(row);
      row = []; field = "";
    } else field += ch;
  }
  row.push(field.trim());
  if (row.some((cell) => cell !== "")) rows.push(row);
  return rows;
}

async function readSheetRows(bytes: Uint8Array, filename: string): Promise<{ ok: true; rows: string[][] } | { ok: false; error: string }> {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".csv")) {
    const text = new TextDecoder("utf-8").decode(bytes);
    if (!text.trim()) return { ok: false, error: "This CSV file is empty." };
    return { ok: true, rows: parseCsvRows(text) };
  }
  if (!lower.endsWith(".xlsx") && !lower.endsWith(".xlsm")) {
    return { ok: false, error: "Only .xlsx, .xlsm or .csv files can be imported here. PDF, JPG and PNG invoices are added with the document upload above." };
  }
  if (!hasZipSignature(bytes)) return { ok: false, error: "This file does not look like a valid Excel (.xlsx/.xlsm) workbook." };
  try {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(Buffer.from(bytes) as unknown as ArrayBuffer);
    const sheet = workbook.worksheets[0];
    if (!sheet) return { ok: false, error: "The workbook does not contain any sheets." };
    const rows: string[][] = [];
    // One extra row so an over-long file reports a clear limit error instead of silently truncating.
    const maxRow = Math.min(sheet.rowCount, MAX_PRA_IMPORT_ROWS + 2);
    for (let r = 1; r <= maxRow; r += 1) {
      const excelRow = sheet.getRow(r);
      const values: string[] = [];
      const colCount = Math.max(excelRow.cellCount, PRA_INVOICE_SHEET_HEADERS.length);
      for (let c = 1; c <= colCount; c += 1) values.push(cellToString(excelRow.getCell(c).value));
      if (values.some((value) => value !== "")) rows.push(values);
    }
    return { ok: true, rows };
  } catch {
    return { ok: false, error: "This Excel file could not be opened. Re-save it as .xlsx or export it as .csv and try again." };
  }
}

function validIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

type Normalised = { value: string; note: string | null };

/**
 * Spreadsheet dates arrive as ISO text, D/M/Y or D-M-Y text, or an Excel serial
 * number. Anything else is left alone so the shared validator rejects it with
 * the same message the manual form would show.
 */
function normaliseDate(raw: string): Normalised {
  const text = raw.trim();
  if (!text) return { value: "", note: null };
  if (validIsoDate(text)) return { value: text, note: null };
  const isoPrefix = text.match(/^(\d{4}-\d{2}-\d{2})T/);
  if (isoPrefix && validIsoDate(isoPrefix[1])) return { value: isoPrefix[1], note: "date read from a spreadsheet date value" };
  const dmy = text.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (dmy) {
    const candidate = `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
    if (validIsoDate(candidate)) return { value: candidate, note: "date read as day/month/year and converted to YYYY-MM-DD" };
  }
  const serial = Number(text);
  if (Number.isFinite(serial) && serial > 30000 && serial < 80000) {
    const date = new Date(Math.round((serial - 25569) * 86400 * 1000));
    if (!Number.isNaN(date.getTime())) {
      const iso = date.toISOString().slice(0, 10);
      if (validIsoDate(iso)) return { value: iso, note: "date read from a spreadsheet date value" };
    }
  }
  return { value: text, note: null };
}

/**
 * Money as a person types it in a sheet: "Rs 1,250", "1250.00", "PKR 1250".
 * Separators and currency words are stripped; the shared validator still
 * decides whether what remains is acceptable. No arithmetic is performed and
 * no tax figure is ever derived here.
 */
function normaliseMoney(raw: string): Normalised {
  const text = raw.trim();
  if (!text) return { value: "", note: null };
  const stripped = text.replace(/^(pkr|rs\.?|rupees?)\s*/i, "").replace(/[\s,]/g, "").replace(/^(pkr|rs\.?)/i, "");
  if (stripped === text) return { value: text, note: null };
  return { value: stripped, note: "amount separators or a currency label were removed" };
}

/** Select columns accept the stored value or its on-screen label, so either wording works. */
function normaliseSelect(raw: string, options: readonly { value: string; label: string }[] | undefined): Normalised {
  const text = raw.trim();
  if (!text || !options) return { value: text, note: null };
  const lowered = headerKey(text);
  const byValue = options.find((option) => option.value.toLowerCase() === lowered);
  if (byValue) return { value: byValue.value, note: null };
  const byLabel = options.find((option) => headerKey(option.label) === lowered);
  if (byLabel) return { value: byLabel.value, note: "option matched by its on-screen label" };
  return { value: text, note: null };
}

/**
 * The CSV template for one direction. Header row only: an example row would be
 * imported as a real record, so the example lives in the on-screen copy instead.
 */
export function buildPraInvoiceImportTemplate(direction: PraInvoiceDirection): string {
  const quoted = PRA_INVOICE_SHEET_HEADERS.map((header) => `"${header.replace(/"/g, '""')}"`);
  // The notes are quoted so each stays in one cell: a row is treated as a
  // comment only when its first cell starts with "#" and nothing else is filled.
  const note = (text: string) => `"#${text.replace(/"/g, '""')}"`;
  return [
    `\uFEFF${quoted.join(",")}`,
    note(` TaxRocket review sheet for ${direction === "SALES" ? "sales" : "purchase"} invoice workpapers. One invoice per row. You can leave these note rows in the file; they are skipped and reported.`),
    note(" Not a PRA portal upload file, and no portal format is assumed. Required in every row: Invoice number and Invoice date (YYYY-MM-DD)."),
    note(" Amounts are plain numbers as printed (1250.00). Tax treatment and supplier ATL columns accept the stored value or its on-screen label."),
    "",
  ].join("\r\n");
}

/**
 * Reads and validates a whole sheet before anything is written. Either every
 * row is acceptable or the result carries row errors and no rows at all, so a
 * partial import can never leave a draft half-filled.
 */
export async function parsePraInvoiceImport(input: {
  bytes: Uint8Array;
  filename: string;
  direction: PraInvoiceDirection;
}): Promise<PraInvoiceImportResult> {
  const { bytes, filename, direction } = input;
  if (direction !== "SALES" && direction !== "PURCHASE") return { ok: false, error: "Choose the sales or purchase invoice step first.", rowErrors: [] };
  if (!(bytes instanceof Uint8Array) || bytes.length === 0) return { ok: false, error: "Choose a non-empty .xlsx, .xlsm or .csv file.", rowErrors: [] };
  if (bytes.length > MAX_PRA_IMPORT_BYTES) return { ok: false, error: `File exceeds the ${MAX_PRA_IMPORT_BYTES / (1024 * 1024)} MB limit.`, rowErrors: [] };

  const read = await readSheetRows(bytes, filename);
  if (read.ok === false) return { ok: false, error: read.error, rowErrors: [] };
  const rows = read.rows;
  if (rows.length === 0) return { ok: false, error: "The file contains no rows.", rowErrors: [] };

  const header = rows[0].map(headerKey);
  const unknown = header.filter((cell) => cell !== "" && !HEADER_LOOKUP.has(cell) && cell !== DIRECTION_HEADER);
  if (unknown.length > 0) {
    return {
      ok: false,
      error: `Unrecognised column(s): ${unknown.slice(0, 5).join(", ")}. Use the TaxRocket template for this step; the columns must match the invoice workpaper fields exactly.`,
      rowErrors: [],
    };
  }
  if (header.includes(DIRECTION_HEADER)) {
    return {
      ok: false,
      error: "Remove the “Invoice direction” column. This step records " + (direction === "SALES" ? "sales" : "purchase") + " invoices only, so the direction is set by the step and cannot come from the file.",
      rowErrors: [],
    };
  }
  // This newly added grouping is optional so existing templates continue to
  // import unchanged. The older headings retain their existing requirements.
  const optionalFields = new Set(["returnGroup", "invoiceRate"]);
  const missing = PRA_INVOICE_SHEET_FIELDS.filter((field) => !optionalFields.has(field.key) && !header.includes(headerKey(field.label))).map((field) => field.label);
  if (missing.length > 0) {
    return { ok: false, error: `Missing column(s): ${missing.slice(0, 5).join(", ")}. Download the template for this step and keep every column heading, even the ones you leave empty.`, rowErrors: [] };
  }
  const columnOrder = PRA_INVOICE_SHEET_HEADERS.map((label) => header.indexOf(headerKey(label)));

  const dataRows = rows.slice(1);
  if (dataRows.length > MAX_PRA_IMPORT_ROWS) {
    return { ok: false, error: `This file has ${dataRows.length} data rows; the limit is ${MAX_PRA_IMPORT_ROWS} per import. Split the file and import it in parts.`, rowErrors: [] };
  }

  const parsedRows: PraWorkpaperData[] = [];
  const rowErrors: PraImportRowError[] = [];
  const warnings: string[] = [];
  let skippedBlankRows = 0;
  const skippedCommentRows: number[] = [];
  let noteBudget = 12;

  dataRows.forEach((cells, index) => {
    // Sheet row numbers as a person sees them in Excel: header is row 1.
    const rowNumber = index + 2;
    const values = columnOrder.map((column) => (column >= 0 ? (cells[column] ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, " ").trim() : ""));
    // Content in a column the template does not have would otherwise vanish, so
    // a ragged row is reported instead of being quietly trimmed.
    const unmapped = cells.filter((cell, index) => cell !== "" && !columnOrder.includes(index));
    if (unmapped.length > 0) {
      rowErrors.push({ rowNumber, message: `This row has ${unmapped.length} value(s) in columns outside the template, for example “${unmapped[0].slice(0, 40)}”. Use the template for this step so nothing is dropped.` });
      return;
    }
    if (values.every((value) => value === "")) { skippedBlankRows += 1; return; }
    // A template note row: only the first cell is filled and it starts with "#".
    // Anything else is treated as data, so a real invoice numbered "#12" is never dropped.
    if ((values[0] ?? "").startsWith("#") && values.slice(1).every((value) => value === "")) {
      if (skippedCommentRows.length < 10) skippedCommentRows.push(rowNumber);
      else if (skippedCommentRows.length === 10) skippedCommentRows.push(-1);
      return;
    }

    const data: PraWorkpaperData = {};
    const notes: string[] = [];
    PRA_INVOICE_SHEET_FIELDS.forEach((field, position) => {
      const raw = values[position] ?? "";
      if (!raw) return;
      let normalised: Normalised = { value: raw, note: null };
      if (field.type === "date") normalised = normaliseDate(raw);
      else if (field.type === "money") normalised = normaliseMoney(raw);
      else if (field.type === "select") normalised = normaliseSelect(raw, field.options);
      data[field.key] = normalised.value;
      if (normalised.note && notes.length < 4) notes.push(`${field.label}: ${normalised.note}`);
    });
    data.direction = direction;

    const validated = validatePraWorkpaper("INVOICE", data);
    if (validated.ok === false) { rowErrors.push({ rowNumber, message: validated.error }); return; }
    parsedRows.push(validated.data);
    if (notes.length > 0 && noteBudget > 0) { warnings.push(`Row ${rowNumber} — ${notes.join("; ")}. Check it against the original document.`); noteBudget -= 1; }
  });

  if (rowErrors.length > 0) {
    return {
      ok: false,
      error: `${rowErrors.length} row(s) could not be accepted, so nothing was imported. Fix the listed rows and upload the file again.`,
      rowErrors: rowErrors.slice(0, 25),
    };
  }
  if (parsedRows.length === 0) {
    return { ok: false, error: "No invoice rows were found below the header row.", rowErrors: [] };
  }
  if (skippedCommentRows.includes(-1)) warnings.push("Rows starting with \"#\" and no other values were skipped as template notes.");
  else if (skippedCommentRows.length > 0) warnings.push(`Skipped template note row(s): ${skippedCommentRows.join(", ")}.`);
  if (noteBudget === 0) warnings.push("Further formatting notes were omitted; review the imported rows against the original documents.");
  return { ok: true, rows: parsedRows, skippedBlankRows, skippedCommentRows: skippedCommentRows.filter((row) => row > 0), warnings };
}

/**
 * Advisory only: invoice numbers can legitimately repeat for different parties.
 * Counts potential same-direction repeats without silently deduplicating or
 * declaring tax treatment. Old, unreadable records make the check incomplete.
 */
export function praInvoiceImportRepeatWarnings(
  direction: PraInvoiceDirection,
  incoming: readonly PraWorkpaperData[],
  existing: readonly { schemaVersion: number; data: unknown }[],
): string[] {
  const normalize = (value: unknown) => typeof value === "string" ? value.trim().toLocaleLowerCase("en-US") : "";
  const known = new Set<string>(), inFile = new Set<string>();
  let unknownExisting = false, againstSaved = 0, withinFile = 0;
  for (const row of existing) {
    if (![1, 2, 3].includes(row.schemaVersion) || !row.data || typeof row.data !== "object" || Array.isArray(row.data)) { unknownExisting = true; continue; }
    const value = row.data as Record<string, unknown>;
    if (value.direction !== "SALES" && value.direction !== "PURCHASE") { unknownExisting = true; continue; }
    if (value.direction === direction) {
      const number = normalize(value.number);
      if (!number) unknownExisting = true; else known.add(number);
    }
  }
  for (const row of incoming) {
    const number = normalize(row.number);
    if (!number) continue; // Shared input validation is responsible for required numbers.
    if (known.has(number)) againstSaved++;
    if (inFile.has(number)) withinFile++;
    inFile.add(number);
  }
  const warnings: string[] = [];
  if (againstSaved) warnings.push(`${againstSaved} imported invoice row(s) have a number already saved in this direction. Check parties and sources; this is not a confirmed duplicate.`);
  if (withinFile) warnings.push(`${withinFile} imported invoice row(s) repeat a number within this file. Check parties and sources; this is not a confirmed duplicate.`);
  if (unknownExisting) warnings.push("Some saved invoice records could not be compared for repeated numbers. Review the saved records manually.");
  return warnings;
}
