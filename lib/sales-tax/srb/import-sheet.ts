/**
 * Bulk Excel (.xlsx / .xlsm) and CSV import for SRB Annex-C (Sales) and
 * Annex-A (Purchases).
 *
 * Uses ExcelJS with strict ZIP magic-byte verification for OOXML files and an
 * RFC-4180 parser for CSV files. Every row is validated through checkSale() or
 * checkPurchase() against the filing period and SRB CPC v2.1 rate catalog.
 */

import ExcelJS from "exceljs";
import { lastDayOfMonth } from "../dates";
import {
  allSelectableRatesForCpc,
  normalizeCpcCode,
} from "../rules/srb-services";
import type { TaxPeriod } from "../types";
import {
  checkPurchase,
  checkSale,
  SRB_UNREGISTERED_BUYER_NTN,
  type RawPurchase,
  type RawSale,
} from "./entries";
import type { SrbPurchaseEntry, SrbSaleEntry } from "./types";

export const MAX_SRB_IMPORT_BYTES = 8 * 1024 * 1024;
export const MAX_SRB_IMPORT_ROWS = 5000;

export type SrbImportKind = "SRB_SALES" | "SRB_PURCHASES";

export interface SrbImportRowError {
  rowNumber: number;
  message: string;
}

export type SrbImportResult =
  | {
      ok: true;
      kind: "SRB_SALES";
      entries: SrbSaleEntry[];
      skippedBlankRows: number;
      warnings: string[];
    }
  | {
      ok: true;
      kind: "SRB_PURCHASES";
      entries: SrbPurchaseEntry[];
      skippedBlankRows: number;
      warnings: string[];
    }
  | {
      ok: false;
      error: string;
      rowErrors: SrbImportRowError[];
    };

function hasZipSignature(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04
  );
}

function cellToString(raw: unknown): string {
  if (raw === null || raw === undefined) return "";
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const y = raw.getUTCFullYear();
    const m = String(raw.getUTCMonth() + 1).padStart(2, "0");
    const d = String(raw.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  if (typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    if ("result" in obj && obj.result !== undefined) {
      return cellToString(obj.result);
    }
    if ("richText" in obj && Array.isArray(obj.richText)) {
      return obj.richText
        .map((part) => String((part as { text?: unknown })?.text ?? ""))
        .join("")
        .trim();
    }
    if ("text" in obj && obj.text !== undefined) {
      return String(obj.text).trim();
    }
    if ("hyperlink" in obj && obj.hyperlink !== undefined) {
      return String(obj.text ?? obj.hyperlink).trim();
    }
  }
  return String(raw).trim();
}

function normalizeDateCell(raw: string): string {
  const s = raw.trim();
  if (!s) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const isoPrefix = s.match(/^(\d{4}-\d{2}-\d{2})T/);
  if (isoPrefix) return isoPrefix[1];
  const dmy = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (dmy) {
    const d = dmy[1].padStart(2, "0");
    const m = dmy[2].padStart(2, "0");
    return `${dmy[3]}-${m}-${d}`;
  }
  const num = Number(s);
  if (Number.isFinite(num) && num > 30000 && num < 80000) {
    const ms = Math.round((num - 25569) * 86400 * 1000);
    const dt = new Date(ms);
    if (!Number.isNaN(dt.getTime())) {
      return dt.toISOString().slice(0, 10);
    }
  }
  return s;
}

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
        if (cleaned[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field.trim());
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && cleaned[i + 1] === "\n") i += 1;
      row.push(field.trim());
      if (row.some((c) => c !== "")) rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  row.push(field.trim());
  if (row.some((c) => c !== "")) rows.push(row);
  return rows;
}

async function readSpreadsheetRows(
  bytes: Uint8Array,
  filename: string,
): Promise<{ ok: true; rows: string[][] } | { ok: false; error: string }> {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".csv")) {
    const text = new TextDecoder("utf-8").decode(bytes);
    return { ok: true, rows: parseCsvRows(text) };
  }
  if (!lower.endsWith(".xlsx") && !lower.endsWith(".xlsm")) {
    return {
      ok: false,
      error: "Only .xlsx, .xlsm, or .csv files can be imported for SRB annexes.",
    };
  }
  if (!hasZipSignature(bytes)) {
    return {
      ok: false,
      error: "This file does not look like a valid Excel (.xlsx/.xlsm) workbook.",
    };
  }
  try {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(Buffer.from(bytes) as unknown as ArrayBuffer);
    const sheet = wb.worksheets[0];
    if (!sheet) {
      return { ok: false, error: "The workbook does not contain any sheets." };
    }
    const rows: string[][] = [];
    const maxRow = Math.min(sheet.rowCount, MAX_SRB_IMPORT_ROWS);
    for (let r = 1; r <= maxRow; r += 1) {
      const excelRow = sheet.getRow(r);
      const vals: string[] = [];
      const colCount = Math.max(excelRow.cellCount, 20);
      for (let c = 1; c <= colCount; c += 1) {
        vals.push(cellToString(excelRow.getCell(c).value));
      }
      if (vals.some((v) => v !== "")) {
        rows.push(vals);
      }
    }
    return { ok: true, rows };
  } catch {
    return {
      ok: false,
      error: "Could not read this Excel workbook. Make sure it is not password-protected or corrupted.",
    };
  }
}

function normHeader(h: string): string {
  return h
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
    .trim();
}

const HEADER_ALIASES: Record<string, string> = {
  // Common doc fields
  doctype: "docType",
  documenttype: "docType",
  invoicetype: "docType",
  type: "docType",
  docno: "docNo",
  documentno: "docNo",
  documentnumber: "docNo",
  invoiceno: "docNo",
  invoicenumber: "docNo",
  docdate: "docDate",
  documentdate: "docDate",
  invoicedate: "docDate",
  date: "docDate",
  originaldocno: "originalDocNo",
  originalinvoiceno: "originalDocNo",
  reason: "reason",
  // Buyer (Annex-C)
  buyerntn: "buyerNtn",
  buyercnic: "buyerNtn",
  buyerntncnic: "buyerNtn",
  customerntn: "buyerNtn",
  buyername: "buyerName",
  customername: "buyerName",
  buyertype: "buyerType",
  // Supplier (Annex-A)
  supplierntn: "supplierNtn",
  suppliercnic: "supplierNtn",
  supplierntncnic: "supplierNtn",
  vendorntn: "supplierNtn",
  suppliername: "supplierName",
  vendorname: "supplierName",
  suppliertype: "supplierType",
  // Service / Goods classification
  kind: "kind",
  purchasekind: "kind",
  cpc: "cpc",
  cpccode: "cpc",
  servicecode: "cpc",
  tariffheading: "cpc",
  hscode: "hsCode",
  pctcode: "hsCode",
  rateid: "rateId",
  ratepercent: "ratePercent",
  rate: "ratePercent",
  taxrate: "ratePercent",
  goodsratepercent: "goodsRatePercent",
  // Amounts
  valueexcltax: "valueExclTax",
  valueexcludingtax: "valueExclTax",
  value: "valueExclTax",
  amountexcltax: "valueExclTax",
  salestax: "salesTax",
  tax: "salesTax",
  taxamount: "salesTax",
  sst: "salesTax",
  stwithheld: "stWithheld",
  withheld: "stWithheld",
  taxwithheld: "stWithheld",
  withheldbybuyer: "stWithheld",
  stwithheldasagent: "stWithheldAsAgent",
  withheldasagent: "stWithheldAsAgent",
  noncreditable: "nonCreditable",
  noncreditabletax: "nonCreditable",
  noncreditablereason: "nonCreditableReason",
  attribution: "attribution",
  inputattribution: "attribution",
  paymentmode: "paymentMode",
  paymentbank: "paymentBank",
  bankname: "paymentBank",
  paymentrefno: "paymentRefNo",
  paymentref: "paymentRefNo",
  chequeno: "paymentRefNo",
  paymentdate: "paymentDate",
  units: "units",
  squareyards: "squareYards",
  squarefeet: "squareFeet",
};

function findHeaderRow(rows: string[][]): {
  headerIndex: number;
  columnMap: Record<string, number>;
} | null {
  const limit = Math.min(rows.length, 10);
  for (let i = 0; i < limit; i += 1) {
    const map: Record<string, number> = {};
    rows[i].forEach((cell, idx) => {
      const canonical = HEADER_ALIASES[normHeader(cell)];
      if (canonical && map[canonical] === undefined) {
        map[canonical] = idx;
      }
    });
    const hasCore =
      (map.docNo !== undefined || map.docDate !== undefined) &&
      map.valueExclTax !== undefined &&
      (map.buyerName !== undefined ||
        map.buyerNtn !== undefined ||
        map.supplierName !== undefined ||
        map.supplierNtn !== undefined ||
        map.cpc !== undefined ||
        map.hsCode !== undefined);
    if (hasCore) {
      return { headerIndex: i, columnMap: map };
    }
  }
  return null;
}

function normalizeDocType(raw: string, fallback: "SI" | "PI"): string {
  const up = raw.trim().toUpperCase();
  if (up === "SI" || up === "SALE INVOICE" || up === "INVOICE") return "SI";
  if (up === "PI" || up === "PURCHASE INVOICE") return "PI";
  if (up === "CN" || up === "CREDIT NOTE") return "CN";
  if (up === "DN" || up === "DEBIT NOTE") return "DN";
  return up || fallback;
}

function normalizeBuyerType(raw: string): string {
  const up = raw.trim().toUpperCase().replace(/[\s-]+/g, "_");
  if (up === "INTERMEDIARY" || up === "REGISTERED" || up === "REG") {
    return "INTERMEDIARY";
  }
  return "END_CONSUMER";
}

function normalizeSupplierType(raw: string, supplierNtn: string): string {
  const up = raw.trim().toUpperCase().replace(/[\s-]+/g, "_");
  if (up === "UNREGISTERED" || up === "UNREG") return "UNREGISTERED";
  if (
    up === "REGISTERED" ||
    up === "REG" ||
    up === "SRB" ||
    up === "SRB_REGISTERED" ||
    up === "FBR_OR_PROVINCIAL" ||
    up === "FBR" ||
    up === "PROVINCIAL"
  ) {
    return "REGISTERED";
  }
  return supplierNtn ? "REGISTERED" : "UNREGISTERED";
}

function resolveSaleRateId(
  cpcRaw: string,
  rateIdRaw: string,
  ratePercentRaw: string,
  period: TaxPeriod,
): string {
  if (rateIdRaw.trim()) return rateIdRaw.trim();
  const cpc = normalizeCpcCode(cpcRaw);
  if (!cpc) return "";
  const asOf = lastDayOfMonth(period);
  const options = allSelectableRatesForCpc(cpc, asOf, {
    includeExempt: true,
    includeNotifications: true,
  });
  if (options.length === 0) return "";
  const pctNum = Number(ratePercentRaw.replace(/%/g, "").trim());
  if (ratePercentRaw.trim() !== "" && Number.isFinite(pctNum)) {
    const match = options.find((opt) => {
      if (opt.part === "exempt" && pctNum === 0) return true;
      if (opt.rate === null) return false;
      return Math.abs(opt.rate * 100 - pctNum) < 0.05;
    });
    if (match) return match.id;
  }
  return options[0].id;
}

function resolvePurchaseRateId(
  cpcRaw: string,
  rateIdRaw: string,
  ratePercentRaw: string,
  period: TaxPeriod,
): string {
  if (rateIdRaw.trim()) return rateIdRaw.trim();
  const cpc = normalizeCpcCode(cpcRaw);
  if (!cpc) return "";
  const asOf = lastDayOfMonth(period);
  const options = allSelectableRatesForCpc(cpc, asOf, {
    includeExempt: false,
    includeNotifications: true,
  });
  if (options.length === 0) return "";
  const pctNum = Number(ratePercentRaw.replace(/%/g, "").trim());
  if (ratePercentRaw.trim() !== "" && Number.isFinite(pctNum)) {
    const match = options.find(
      (opt) => opt.rate !== null && Math.abs(opt.rate * 100 - pctNum) < 0.05,
    );
    if (match) return match.id;
  }
  return options[0].id;
}

export async function parseSrbAnnexImport(input: {
  bytes: Uint8Array;
  filename: string;
  kind: SrbImportKind;
  period: TaxPeriod;
  maxEntries?: number;
}): Promise<SrbImportResult> {
  if (input.bytes.byteLength === 0) {
    return { ok: false, error: "The uploaded file is empty.", rowErrors: [] };
  }
  if (input.bytes.byteLength > MAX_SRB_IMPORT_BYTES) {
    return {
      ok: false,
      error: "File exceeds the 8 MB limit. Split very large files by month.",
      rowErrors: [],
    };
  }

  const sheet = await readSpreadsheetRows(input.bytes, input.filename);
  if (sheet.ok === false) {
    return { ok: false, error: sheet.error, rowErrors: [] };
  }
  if (sheet.rows.length < 2) {
    return {
      ok: false,
      error: "The file must include a header row and at least one invoice row.",
      rowErrors: [],
    };
  }

  const header = findHeaderRow(sheet.rows);
  if (!header) {
    return {
      ok: false,
      error:
        "Could not recognize the column headers. Download the SRB Annex template from this page and match its column names.",
      rowErrors: [],
    };
  }

  const maxEntries = input.maxEntries ?? 500;
  const dataRows = sheet.rows.slice(header.headerIndex + 1);
  const col = (row: string[], key: string): string => {
    const idx = header.columnMap[key];
    return idx !== undefined ? (row[idx] ?? "").trim() : "";
  };

  let skippedBlankRows = 0;
  const rowErrors: SrbImportRowError[] = [];
  const warnings: string[] = [];

  if (input.kind === "SRB_SALES") {
    const entries: SrbSaleEntry[] = [];
    const seenKeys = new Set<string>();

    for (let i = 0; i < dataRows.length; i += 1) {
      const row = dataRows[i];
      const rowNumber = header.headerIndex + 2 + i;
      if (row.every((c) => c === "")) {
        skippedBlankRows += 1;
        continue;
      }
      if (entries.length >= maxEntries) {
        return {
          ok: false,
          error: `At most ${maxEntries} entries are supported per SRB annex.`,
          rowErrors,
        };
      }
      const buyerType = normalizeBuyerType(col(row, "buyerType"));
      const rawBuyerNtn = col(row, "buyerNtn");
      const rawBuyerName = col(row, "buyerName");
      const rawCpc = col(row, "cpc");
      const rateId = resolveSaleRateId(
        rawCpc,
        col(row, "rateId"),
        col(row, "ratePercent"),
        input.period,
      );

      const raw: RawSale = {
        buyerNtn:
          rawBuyerNtn ||
          (buyerType === "END_CONSUMER" ? SRB_UNREGISTERED_BUYER_NTN : ""),
        buyerName:
          rawBuyerName ||
          (buyerType === "END_CONSUMER" ? "Unregistered consumer" : ""),
        buyerType,
        docType: normalizeDocType(col(row, "docType"), "SI"),
        docNo: col(row, "docNo"),
        docDate: normalizeDateCell(col(row, "docDate")),
        cpc: rawCpc,
        rateId,
        valueExclTax: col(row, "valueExclTax"),
        salesTax: col(row, "salesTax") || "0",
        stWithheld: col(row, "stWithheld"),
        units: col(row, "units"),
        squareYards: col(row, "squareYards"),
        squareFeet: col(row, "squareFeet"),
        originalDocNo: col(row, "originalDocNo"),
        reason: col(row, "reason"),
      };

      const res = checkSale(raw, input.period, { origin: "file" });
      if (res.ok === false) {
        rowErrors.push({ rowNumber, message: res.first });
        if (rowErrors.length >= 25) break;
        continue;
      }
      const key = `${res.entry.docType}|${res.entry.docNo.toLowerCase()}|${res.entry.buyerNtn}`;
      if (seenKeys.has(key)) {
        warnings.push(`Row ${rowNumber}: duplicate invoice ${res.entry.docNo} in file.`);
      }
      seenKeys.add(key);
      entries.push(res.entry);
    }

    if (rowErrors.length > 0) {
      return {
        ok: false,
        error: `${rowErrors.length} row(s) have validation errors. Fix them in your file and re-upload.`,
        rowErrors,
      };
    }
    if (entries.length === 0) {
      return { ok: false, error: "No valid sales rows found in the uploaded file.", rowErrors: [] };
    }
    return {
      ok: true,
      kind: "SRB_SALES",
      entries,
      skippedBlankRows,
      warnings,
    };
  }

  // SRB_PURCHASES (Annex-A)
  const entries: SrbPurchaseEntry[] = [];
  const seenKeys = new Set<string>();

  for (let i = 0; i < dataRows.length; i += 1) {
    const row = dataRows[i];
    const rowNumber = header.headerIndex + 2 + i;
    if (row.every((c) => c === "")) {
      skippedBlankRows += 1;
      continue;
    }
    if (entries.length >= maxEntries) {
      return {
        ok: false,
        error: `At most ${maxEntries} entries are supported per SRB annex.`,
        rowErrors,
      };
    }
    const rawKind = col(row, "kind").toUpperCase();
    const hsCode = col(row, "hsCode");
    const cpc = col(row, "cpc");
    const kind =
      rawKind === "GOODS" || (!cpc && hsCode) ? "GOODS" : "SERVICES";
    const supplierNtn = col(row, "supplierNtn");
    const rateId =
      kind === "SERVICES"
        ? resolvePurchaseRateId(
            cpc,
            col(row, "rateId"),
            col(row, "ratePercent"),
            input.period,
          )
        : "";
    const goodsRatePercent =
      kind === "GOODS"
        ? col(row, "goodsRatePercent") || col(row, "ratePercent")
        : "";

    const raw: RawPurchase = {
      supplierNtn,
      supplierName: col(row, "supplierName"),
      supplierType: normalizeSupplierType(col(row, "supplierType"), supplierNtn),
      docType: normalizeDocType(col(row, "docType"), "PI"),
      docNo: col(row, "docNo"),
      docDate: normalizeDateCell(col(row, "docDate")),
      kind,
      cpc,
      hsCode,
      rateId,
      goodsRatePercent,
      valueExclTax: col(row, "valueExclTax"),
      salesTax: col(row, "salesTax") || "0",
      nonCreditable: col(row, "nonCreditable"),
      nonCreditableReason: col(row, "nonCreditableReason"),
      stWithheldAsAgent: col(row, "stWithheldAsAgent"),
      attribution: col(row, "attribution").toUpperCase() || undefined,
      paymentMode: col(row, "paymentMode").toUpperCase() || undefined,
      paymentBank: col(row, "paymentBank") || undefined,
      paymentRefNo: col(row, "paymentRefNo") || undefined,
      paymentDate: normalizeDateCell(col(row, "paymentDate")) || undefined,
      originalDocNo: col(row, "originalDocNo"),
      reason: col(row, "reason"),
    };

    const res = checkPurchase(raw, input.period, { origin: "file" });
    if (res.ok === false) {
      rowErrors.push({ rowNumber, message: res.first });
      if (rowErrors.length >= 25) break;
      continue;
    }
    const key = `${res.entry.docType}|${res.entry.docNo.toLowerCase()}|${res.entry.supplierNtn}`;
    if (seenKeys.has(key)) {
      warnings.push(`Row ${rowNumber}: duplicate purchase ${res.entry.docNo} in file.`);
    }
    seenKeys.add(key);
    entries.push(res.entry);
  }

  if (rowErrors.length > 0) {
    return {
      ok: false,
      error: `${rowErrors.length} row(s) have validation errors. Fix them in your file and re-upload.`,
      rowErrors,
    };
  }
  if (entries.length === 0) {
    return { ok: false, error: "No valid purchase rows found in the uploaded file.", rowErrors: [] };
  }
  return {
    ok: true,
    kind: "SRB_PURCHASES",
    entries,
    skippedBlankRows,
    warnings,
  };
}
