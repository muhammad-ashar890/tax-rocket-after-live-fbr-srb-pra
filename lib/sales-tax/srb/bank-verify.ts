/**
 * LEGACY UNSAFE MATCHER — retained for historical regression tests only.
 * It applies a federal Rs 50,000 threshold, may infer payment mode and can
 * invent transaction references. It must not be used to prove payment, update
 * returns or assess SRB Rule 22A compliance. The server action is disabled.
 * Use explicit review-only SRB Bank Intelligence links instead.
 */

import ExcelJS from "exceljs";

import { isValidIso } from "../dates";
import { toPaisa, type Paisa } from "../money";
import type { IsoDate } from "../types";
import { MAX_SRB_IMPORT_BYTES } from "./import-sheet";
import type { SrbPurchaseEntry, SrbPurchasePaymentMode } from "./types";

export interface SrbParsedBankDebitRow {
  rowNumber: number;
  paidDate: IsoDate;
  description: string;
  debitPaisa: Paisa;
  refNo: string;
  bankName: string;
  mode: SrbPurchasePaymentMode;
}

export interface SrbBankMatchResult {
  purchaseId: string;
  docNo: string;
  supplierName: string;
  invoiceGrossPaisa: Paisa;
  paidDate: IsoDate;
  debitPaisa: Paisa;
  refNo: string;
  bankName: string;
  mode: SrbPurchasePaymentMode;
  reason: string;
}

export interface SrbSection73MatchSummary {
  parsedRowsCount: number;
  matchedCount: number;
  unmatchedOverThresholdCount: number;
  matches: SrbBankMatchResult[];
  updatedPurchases: SrbPurchaseEntry[];
}

function hasZipSig(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04
  );
}

function normalizeHeader(h: string): string {
  return h.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

function parseCsvLines(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"' && clean[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n") {
      row.push(cell.trim());
      if (row.some((c) => c !== "")) rows.push(row);
      row = [];
      cell = "";
    } else if (ch !== "\r") {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((c) => c !== "")) rows.push(row);
  return rows;
}

function normalizeIsoDate(raw: string): IsoDate | null {
  const s = raw.trim();
  if (isValidIso(s)) return s as IsoDate;
  const slash = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(s);
  if (slash) {
    const d = slash[1].padStart(2, "0");
    const m = slash[2].padStart(2, "0");
    const y = slash[3];
    const candidate = `${y}-${m}-${d}`;
    if (isValidIso(candidate)) return candidate as IsoDate;
  }
  return null;
}

function cellText(raw: unknown): string {
  if (raw === null || raw === undefined) return "";
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const y = raw.getUTCFullYear();
    const m = String(raw.getUTCMonth() + 1).padStart(2, "0");
    const d = String(raw.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  if (typeof raw === "object" && raw !== null && "result" in raw) {
    return cellText((raw as { result: unknown }).result);
  }
  return String(raw).trim();
}

function inferMode(desc: string, ref: string): SrbPurchasePaymentMode {
  const hay = `${desc} ${ref}`.toLowerCase();
  if (/cheque|chq/.test(hay)) return "CHEQUE";
  if (/pay\s*order|po\b|dd\b|draft/.test(hay)) return "PAY_ORDER";
  if (/online|web|app|raast/.test(hay)) return "ONLINE";
  return "IBFT";
}

export async function parseSrbBankStatementDebits(input: {
  bytes: Uint8Array;
  filename: string;
  defaultBankName?: string;
}): Promise<
  | { ok: true; rows: SrbParsedBankDebitRow[] }
  | { ok: false; error: string }
> {
  if (input.bytes.byteLength === 0) {
    return { ok: false, error: "The uploaded bank statement is empty." };
  }
  if (input.bytes.byteLength > MAX_SRB_IMPORT_BYTES) {
    return { ok: false, error: "Bank statement exceeds the 8 MB size limit." };
  }

  const lower = input.filename.toLowerCase();
  let grid: string[][];
  if (lower.endsWith(".csv")) {
    grid = parseCsvLines(new TextDecoder("utf-8").decode(input.bytes));
  } else if (lower.endsWith(".xlsx") || lower.endsWith(".xlsm")) {
    if (!hasZipSig(input.bytes)) {
      return { ok: false, error: "Invalid Excel workbook file." };
    }
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(Buffer.from(input.bytes) as unknown as ArrayBuffer);
    const sheet = wb.worksheets[0];
    if (!sheet) return { ok: false, error: "Workbook has no sheets." };
    grid = [];
    sheet.eachRow({ includeEmpty: false }, (row) => {
      const vals = Array.isArray(row.values) ? row.values.slice(1) : [];
      const line = vals.map(cellText);
      if (line.some((c) => c !== "")) grid.push(line);
    });
  } else {
    return { ok: false, error: "Upload a .csv, .xlsx, or .xlsm bank statement." };
  }

  if (grid.length < 2) {
    return { ok: false, error: "Bank statement needs a header row and at least one transaction." };
  }

  const hdr = grid[0].map(normalizeHeader);
  const findCol = (names: string[]) =>
    hdr.findIndex((h) => names.some((n) => h === n || h.includes(n)));

  const colDate = findCol(["date", "txndate", "valuedate", "postingdate"]);
  const colDesc = findCol(["description", "narration", "particulars", "details", "remarks"]);
  const colDebit = findCol(["debit", "withdrawal", "dr", "paid", "outflow"]);
  const colRef = findCol(["ref", "reference", "chequeno", "chqno", "instrument", "utr", "stan"]);
  const colBank = findCol(["bank", "bankname", "account"]);

  if (colDate === -1 || colDebit === -1) {
    return {
      ok: false,
      error: "Could not find Date and Debit/Withdrawal columns in this bank statement.",
    };
  }

  const rows: SrbParsedBankDebitRow[] = [];
  for (let i = 1; i < grid.length; i += 1) {
    const cols = grid[i];
    const paidDate = normalizeIsoDate(cols[colDate] ?? "");
    const debitNum = (cols[colDebit] ?? "").replace(/,/g, "").replace(/rs\.?/gi, "").trim();
    const debitPaisa = toPaisa(debitNum);
    if (!paidDate || debitPaisa === null || debitPaisa <= 0) continue;

    const description = colDesc >= 0 ? (cols[colDesc] ?? "") : "";
    const refNo = (colRef >= 0 ? cols[colRef] ?? "" : "") || `TXN-${i}`;
    const bankName =
      (colBank >= 0 ? cols[colBank] ?? "" : "") || input.defaultBankName || "";

    rows.push({
      rowNumber: i + 1,
      paidDate,
      description: description.slice(0, 180),
      debitPaisa,
      refNo: refNo.slice(0, 60),
      bankName: bankName.slice(0, 80),
      mode: inferMode(description, refNo),
    });
  }

  return { ok: true, rows };
}

function addDaysIso(iso: IsoDate, days: number): IsoDate {
  const ms = Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10) as IsoDate;
}

export function matchSrbSection73BankPayments(input: {
  purchases: SrbPurchaseEntry[];
  bankRows: SrbParsedBankDebitRow[];
}): SrbSection73MatchSummary {
  const usedDebitIndices = new Set<number>();
  const matches: SrbBankMatchResult[] = [];
  let unmatchedOverThresholdCount = 0;

  const updatedPurchases = input.purchases.map((p) => {
    if (
      p.docType === "CN" ||
      p.supplierType !== "REGISTERED" ||
      p.salesTax <= p.nonCreditable
    ) {
      return p;
    }
    const gross = p.valueExclTax + p.salesTax;
    if (gross < 5_000_000) return p;
    if (p.paymentRef) return p;

    const netAfterWh = Math.max(0, gross - p.stWithheldAsAgent);
    const maxDate = addDaysIso(p.docDate, 180);
    const tokens = p.supplierName
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length >= 3);

    let bestIdx = -1;
    let bestScore = -1;
    let bestReason = "";

    for (let i = 0; i < input.bankRows.length; i += 1) {
      if (usedDebitIndices.has(i)) continue;
      const row = input.bankRows[i];
      if (row.paidDate < p.docDate || row.paidDate > maxDate) continue;

      const diffGross = Math.abs(row.debitPaisa - gross);
      const diffNet = Math.abs(row.debitPaisa - netAfterWh);
      const minDiff = Math.min(diffGross, diffNet);
      if (minDiff > 10_000) continue; // Rs 100 tolerance

      const descLower = row.description.toLowerCase();
      const matchedTokens = tokens.filter((t) => descLower.includes(t)).length;
      const docMatch = descLower.includes(p.docNo.toLowerCase()) ? 3 : 0;
      const exactMatchBonus = minDiff === 0 ? 5 : 1;
      const score = exactMatchBonus + matchedTokens * 2 + docMatch;

      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
        bestReason =
          diffNet < diffGross && p.stWithheldAsAgent > 0
            ? `Matched net-of-withholding debit (${row.paidDate})`
            : `Matched gross invoice debit (${row.paidDate})`;
      }
    }

    if (bestIdx === -1) {
      unmatchedOverThresholdCount += 1;
      return p;
    }

    usedDebitIndices.add(bestIdx);
    const hit = input.bankRows[bestIdx];
    matches.push({
      purchaseId: p.id,
      docNo: p.docNo,
      supplierName: p.supplierName,
      invoiceGrossPaisa: gross,
      paidDate: hit.paidDate,
      debitPaisa: hit.debitPaisa,
      refNo: hit.refNo,
      bankName: hit.bankName,
      mode: hit.mode,
      reason: bestReason,
    });

    return {
      ...p,
      paymentRef: {
        mode: hit.mode,
        bankName: hit.bankName,
        refNo: hit.refNo,
        paidDate: hit.paidDate,
      },
    };
  });

  return {
    parsedRowsCount: input.bankRows.length,
    matchedCount: matches.length,
    unmatchedOverThresholdCount,
    matches,
    updatedPurchases,
  };
}
