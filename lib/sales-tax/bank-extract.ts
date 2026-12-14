/**
 * Bank statement parsing & normalization for Sales Tax (monthly FBR flow).
 * Pure helpers + SheetJS parser so both server actions and offline tests
 * can run without touching the Income Tax module.
 */

import * as XLSX from "@e965/xlsx";
import { deriveOpeningBalance, toMoneyAmount } from "@/lib/money";
import { findPakistaniIbans } from "@/lib/tax/bank-statement-fields";
import { validatePakistaniIban } from "@/lib/tax/iban";
import type { TaxPeriod } from "./types";

type RawCell = string | number | boolean | Date | null | undefined;

export interface ExtractedBankTransaction {
  date: string;
  description: string;
  debit: number | null;
  credit: number | null;
  balance: number | null;
  counterpartyName: string | null;
  counterpartyRegNo: string | null;
  referenceNo: string | null;
}

export interface ExtractedBankStatement {
  bankName: string | null;
  accountLabel: string | null;
  iban: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  openingBalance: number;
  closingBalance: number;
  transactions: ExtractedBankTransaction[];
  warnings: string[];
}

function normalizeHeader(value: RawCell): string {
  return String(value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function findColumn(headers: RawCell[], aliases: string[]): number {
  const normalizedAliases = aliases.map(normalizeHeader);
  const exactIndex = headers.findIndex((header) =>
    normalizedAliases.includes(normalizeHeader(header)),
  );
  if (exactIndex >= 0) return exactIndex;

  return headers.findIndex((header) => {
    const value = normalizeHeader(header);
    return normalizedAliases.some(
      (alias) => alias.length > 2 && value.includes(alias),
    );
  });
}

function parseAmount(value: RawCell): number | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") {
    return Number.isFinite(value) ? toMoneyAmount(value) : null;
  }

  const text = String(value).trim();
  if (!text) return null;
  const negative = /^\(.*\)$/.test(text);
  const cleaned = text.replace(/[^0-9.-]/g, "");
  if (!cleaned || cleaned === "-" || cleaned === ".") return null;
  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed)) return null;
  const rounded = Math.round(parsed * 100) / 100;
  return negative ? -Math.abs(rounded) : rounded;
}

export function parseBankDate(value: RawCell): Date | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return new Date(
      Date.UTC(value.getFullYear(), value.getMonth(), value.getDate()),
    );
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    const parsed = XLSX.SSF.parse_date_code(value);
    if (parsed) {
      return new Date(Date.UTC(parsed.y, parsed.m - 1, parsed.d));
    }
  }

  const text = String(value ?? "").trim();
  if (!text) return null;

  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(text);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year &&
      date.getUTCMonth() === month - 1 &&
      date.getUTCDate() === day
      ? date
      : null;
  }

  const slashDate = /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2}|\d{4})$/.exec(text);
  if (slashDate) {
    const first = Number(slashDate[1]);
    const second = Number(slashDate[2]);
    const rawYear = Number(slashDate[3]);
    const year = rawYear < 100 ? 2000 + rawYear : rawYear;
    // Pakistani statements default to DD/MM/YYYY unless second > 12.
    const month = second > 12 ? first : first > 12 ? second : second;
    const day = second > 12 ? second : first > 12 ? first : first;
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year &&
      date.getUTCMonth() === month - 1 &&
      date.getUTCDate() === day
      ? date
      : null;
  }

  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Date(
    Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate()),
  );
}

function isBoundaryDescription(description: string): boolean {
  const normalized = normalizeHeader(description);
  return (
    normalized.includes("opening balance") ||
    normalized.includes("closing balance") ||
    normalized.includes("balance brought forward") ||
    normalized.includes("balance carried forward") ||
    normalized.includes("b f balance") ||
    normalized.includes("c f balance")
  );
}

/**
 * Extracts clean reference numbers (cheque, PSID, IBFT/Ref) from bank narrations.
 */
export function extractBankReferenceNo(description: string): string | null {
  const psid = /\b(?:PSID|CPR)[-\s#:]*([A-Z0-9]{6,22})\b/i.exec(description);
  if (psid) return psid[1].toUpperCase();
  const inv = /\b(?:INV|INVOICE)[-\s#:]*([A-Z0-9-]{3,20})\b/i.exec(description);
  if (inv) return inv[1].toUpperCase();
  const chq = /\b(?:CHQ|CHEQUE|CHQ NO|PO|DD)[-\s#:]*([0-9]{4,14})\b/i.exec(description);
  if (chq) return chq[1];
  const ref = /\b(?:REF|TXN|TRN|IBFT|FT)[-\s#:]*([A-Z0-9]{5,20})\b/i.exec(description);
  if (ref) return ref[1].toUpperCase();
  return null;
}

/**
 * Checks whether extracted dates fall reasonably near the Sales Tax return month.
 * Credit invoices often settle in the month before or after, so +/- 45 days is
 * accepted without error; anything outside triggers a clear user warning.
 */
export function checkStatementPeriodProximity(
  period: TaxPeriod,
  dates: Date[],
): string[] {
  if (dates.length === 0) return [];
  const monthStart = new Date(Date.UTC(period.year, period.month - 1, 1));
  const monthEnd = new Date(Date.UTC(period.year, period.month, 0));
  const windowStart = new Date(monthStart.getTime() - 45 * 86_400_000);
  const windowEnd = new Date(monthEnd.getTime() + 45 * 86_400_000);

  const outOfWindow = dates.filter(
    (d) => d.getTime() < windowStart.getTime() || d.getTime() > windowEnd.getTime(),
  );
  if (outOfWindow.length === dates.length) {
    return [
      `All ${dates.length} statement transactions fall more than 45 days outside ${String(period.month).padStart(2, "0")}/${period.year}. Verify you uploaded the matching month's statement.`,
    ];
  }
  if (outOfWindow.length > 0) {
    return [
      `${outOfWindow.length} transaction(s) fall more than 45 days outside ${String(period.month).padStart(2, "0")}/${period.year}.`,
    ];
  }
  return [];
}

export function parseSalesTaxBankSpreadsheet(
  buffer: Buffer | Uint8Array,
  period: TaxPeriod,
  limits?: { maxRows: number; maxColumns: number; maxCells: number },
): ExtractedBankStatement {
  const workbook = XLSX.read(buffer, {
    type: "buffer",
    cellDates: true,
  });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    throw new Error("The spreadsheet has no sheets.");
  }

  // Reject oversized or sparse declared ranges before materializing a rectangular
  // array. This is not an archive/decompression limit: XLSX.read has already run.
  if (limits) {
    const ref = workbook.Sheets[sheetName]?.["!ref"];
    if (ref) {
      const range = XLSX.utils.decode_range(ref);
      const rowCount = range.e.r - range.s.r + 1;
      const columnCount = range.e.c - range.s.c + 1;
      if (!Number.isSafeInteger(rowCount) || !Number.isSafeInteger(columnCount) || rowCount < 1 || columnCount < 1 ||
          range.e.r >= limits.maxRows || range.e.c >= limits.maxColumns || rowCount * columnCount > limits.maxCells) {
        throw new Error("BANK_SHEET_RANGE_LIMIT");
      }
    }
  }
  const rows = XLSX.utils.sheet_to_json<RawCell[]>(workbook.Sheets[sheetName], {
    header: 1,
    defval: "",
    raw: true,
  });
  if (rows.length < 2) {
    throw new Error("The spreadsheet has no transaction rows.");
  }

  const headerIndex = rows.findIndex((row) => {
    const headers = row.map(normalizeHeader);
    return (
      headers.some((header) => header.includes("date")) &&
      headers.some((header) =>
        ["description", "narration", "particular", "details", "remarks"].some(
          (alias) => header.includes(alias),
        ),
      )
    );
  });
  if (headerIndex < 0) {
    throw new Error(
      "Could not find Date and Description columns in the bank statement spreadsheet.",
    );
  }

  const headers = rows[headerIndex];
  const dateColumn = findColumn(headers, [
    "date",
    "transaction date",
    "posting date",
    "value date",
  ]);
  const descriptionColumn = findColumn(headers, [
    "description",
    "narration",
    "particulars",
    "transaction details",
    "details",
    "remarks",
  ]);
  const debitColumn = findColumn(headers, ["debit", "withdrawal", "dr", "paid out"]);
  const creditColumn = findColumn(headers, ["credit", "deposit", "cr", "paid in"]);
  const balanceColumn = findColumn(headers, [
    "balance",
    "running balance",
    "closing balance",
  ]);
  const amountColumn = findColumn(headers, ["amount", "transaction amount"]);
  const typeColumn = findColumn(headers, ["transaction type", "type", "dr cr"]);
  const refColumn = findColumn(headers, [
    "reference",
    "ref no",
    "cheque no",
    "instrument no",
    "tran id",
  ]);

  if (dateColumn < 0 || descriptionColumn < 0) {
    throw new Error("Date and Description columns are required.");
  }
  if (debitColumn < 0 && creditColumn < 0 && amountColumn < 0) {
    throw new Error("A Debit, Credit, or Amount column is required.");
  }

  const transactions: ExtractedBankTransaction[] = [];
  let openingBalance: number | null = null;
  let closingBalance: number | null = null;
  let openingBalanceDate: Date | null = null;
  let closingBalanceDate: Date | null = null;
  const dates: Date[] = [];

  for (const row of rows.slice(headerIndex + 1)) {
    const description = String(row[descriptionColumn] ?? "").trim();
    if (!description) continue;

    const date = parseBankDate(row[dateColumn]);
    if (!date) {
      // Ignore trailing summary/footer text lines that have no date and no amounts.
      const hasNumeric =
        (debitColumn >= 0 && parseAmount(row[debitColumn]) !== null) ||
        (creditColumn >= 0 && parseAmount(row[creditColumn]) !== null) ||
        (amountColumn >= 0 && parseAmount(row[amountColumn]) !== null);
      if (!hasNumeric) continue;
      throw new Error(`Invalid transaction date for: ${description}`);
    }

    const balance = balanceColumn >= 0 ? parseAmount(row[balanceColumn]) : null;
    if (isBoundaryDescription(description)) {
      const normalizedBoundary = normalizeHeader(description);
      if (normalizedBoundary.includes("opening") || normalizedBoundary.includes("brought forward")) {
        openingBalance = balance;
        openingBalanceDate = date;
      }
      if (normalizedBoundary.includes("closing") || normalizedBoundary.includes("carried forward")) {
        closingBalance = balance;
        closingBalanceDate = date;
      }
      continue;
    }

    let debit = debitColumn >= 0 ? parseAmount(row[debitColumn]) : null;
    let credit = creditColumn >= 0 ? parseAmount(row[creditColumn]) : null;

    if (debit === null && credit === null && amountColumn >= 0) {
      const amount = parseAmount(row[amountColumn]);
      const type = typeColumn >= 0 ? normalizeHeader(row[typeColumn]) : "";
      if (amount !== null) {
        if (
          amount < 0 ||
          type.includes("debit") ||
          type.includes("withdraw") ||
          type === "dr"
        ) {
          debit = Math.abs(amount);
        } else {
          credit = Math.abs(amount);
        }
      }
    }

    if (debit !== null && debit < 0) debit = Math.abs(debit);
    if (credit !== null && credit < 0) credit = Math.abs(credit);
    if (debit === 0 && credit !== null && credit > 0) debit = null;
    if (credit === 0 && debit !== null && debit > 0) credit = null;
    if (debit === null && credit === null) continue;
    if ((debit ?? 0) === 0 && (credit ?? 0) === 0) continue;

    const rawRef =
      refColumn >= 0 ? String(row[refColumn] ?? "").trim() || null : null;
    const referenceNo = rawRef || extractBankReferenceNo(description);

    dates.push(date);
    transactions.push({
      date: date.toISOString().slice(0, 10),
      description,
      debit,
      credit,
      balance,
      counterpartyName: null,
      counterpartyRegNo: null,
      referenceNo,
    });
  }

  if (transactions.length === 0) {
    throw new Error("No transaction rows were found in the spreadsheet.");
  }

  dates.sort((a, b) => a.getTime() - b.getTime());
  const first = transactions[0];
  const last = transactions[transactions.length - 1];
  const statementStartDate = openingBalanceDate ?? dates[0];
  const statementEndDate = closingBalanceDate ?? dates[dates.length - 1];

  if (openingBalance === null && first.balance !== null) {
    openingBalance = deriveOpeningBalance(
      first.balance,
      first.credit,
      first.debit,
    );
  }
  if (closingBalance === null) {
    closingBalance = last.balance === null ? 0 : toMoneyAmount(last.balance);
  }

  const headerText = rows
    .slice(0, Math.max(headerIndex, 0))
    .map((row) => row.map((cell) => String(cell ?? "")).join(" "))
    .join(" ");
  const ibansInSheet = findPakistaniIbans(headerText);
  const warnings = checkStatementPeriodProximity(period, dates);

  return {
    bankName: null,
    accountLabel: null,
    iban: ibansInSheet.length === 1 ? ibansInSheet[0] : null,
    periodStart: statementStartDate ? statementStartDate.toISOString().slice(0, 10) : null,
    periodEnd: statementEndDate ? statementEndDate.toISOString().slice(0, 10) : null,
    openingBalance: openingBalance ?? 0,
    closingBalance: closingBalance ?? 0,
    transactions,
    warnings,
  };
}

export function buildSalesTaxBankExtractionPrompt(
  period: TaxPeriod,
  businessName: string,
): string {
  const monthLabel = `${String(period.month).padStart(2, "0")}/${period.year}`;
  return `You are extracting a Pakistani business bank statement for monthly FBR Sales Tax invoice verification (${monthLabel}, business: ${businessName || "Registered business"}).
Return ONLY valid JSON with no markdown fences and no extra text.
Extract every transaction row exactly as printed. Do not invent rows or balances.
JSON shape:
{
  "bankName": "string or null",
  "accountLabel": "string or null",
  "iban": "24-char PK IBAN if printed, else null",
  "periodStart": "YYYY-MM-DD or null",
  "periodEnd": "YYYY-MM-DD or null",
  "openingBalance": number_or_0,
  "closingBalance": number_or_0,
  "transactions": [
    {
      "date": "YYYY-MM-DD",
      "description": "full narration",
      "debit": number_or_null,
      "credit": number_or_null,
      "balance": number_or_null,
      "counterpartyName": "party name if clear in narration else null",
      "counterpartyRegNo": "NTN/STRN/CNIC digits if printed else null",
      "referenceNo": "cheque/PSID/IBFT/invoice ref if printed else null"
    }
  ]
}
Rules:
- Monetary amounts must be plain numbers in PKR (no commas or currency text).
- A row must put money out in "debit" and money in in "credit" (never both positive on the same transaction).
- Exclude summary/opening/closing balance lines from "transactions"; put opening and closing balances in the top-level fields.`;
}

export function normalizeSalesTaxBankExtraction(
  rawTextOrJson: string | Record<string, unknown>,
  period: TaxPeriod,
): ExtractedBankStatement {
  let parsed: Record<string, unknown>;
  if (typeof rawTextOrJson === "string") {
    const cleaned = rawTextOrJson
      .trim()
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/```$/i, "")
      .trim();
    const firstBrace = cleaned.indexOf("{");
    const lastBrace = cleaned.lastIndexOf("}");
    if (firstBrace < 0 || lastBrace < firstBrace) {
      throw new Error("Could not parse structured JSON from bank statement extraction.");
    }
    parsed = JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
  } else {
    parsed = rawTextOrJson;
  }

  const rawTxns = Array.isArray(parsed.transactions) ? parsed.transactions : [];
  const transactions: ExtractedBankTransaction[] = [];
  const dates: Date[] = [];

  for (const item of rawTxns) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const description = String(row.description ?? "").trim();
    if (!description || isBoundaryDescription(description)) continue;

    const parsedDate = parseBankDate(row.date as RawCell);
    if (!parsedDate) continue;

    let debit = parseAmount(row.debit as RawCell);
    let credit = parseAmount(row.credit as RawCell);
    if (debit !== null && debit < 0) debit = Math.abs(debit);
    if (credit !== null && credit < 0) credit = Math.abs(credit);
    if (debit === 0 && credit !== null && credit > 0) debit = null;
    if (credit === 0 && debit !== null && debit > 0) credit = null;
    if ((debit ?? 0) === 0 && (credit ?? 0) === 0) continue;

    dates.push(parsedDate);
    transactions.push({
      date: parsedDate.toISOString().slice(0, 10),
      description,
      debit,
      credit,
      balance: parseAmount(row.balance as RawCell),
      counterpartyName:
        typeof row.counterpartyName === "string" && row.counterpartyName.trim()
          ? row.counterpartyName.trim().slice(0, 120)
          : null,
      counterpartyRegNo:
        typeof row.counterpartyRegNo === "string" && row.counterpartyRegNo.trim()
          ? row.counterpartyRegNo.replace(/[^0-9A-Za-z-]/g, "").slice(0, 20) || null
          : null,
      referenceNo:
        (typeof row.referenceNo === "string" && row.referenceNo.trim()
          ? row.referenceNo.trim().slice(0, 40)
          : null) || extractBankReferenceNo(description),
    });
  }

  if (transactions.length === 0) {
    throw new Error("No transactions could be extracted from this bank statement.");
  }

  dates.sort((a, b) => a.getTime() - b.getTime());
  const rawIban = typeof parsed.iban === "string" ? parsed.iban : null;
  const ibanCheck = rawIban ? validatePakistaniIban(rawIban) : { valid: false, iban: null };

  const opening = parseAmount(parsed.openingBalance as RawCell);
  const closing = parseAmount(parsed.closingBalance as RawCell);
  const first = transactions[0];
  const last = transactions[transactions.length - 1];

  const derivedOpening =
    opening !== null
      ? opening
      : first.balance !== null
        ? deriveOpeningBalance(first.balance, first.credit, first.debit)
        : 0;
  const derivedClosing =
    closing !== null ? closing : last.balance !== null ? last.balance : 0;

  const periodStartDate = parseBankDate(parsed.periodStart as RawCell) ?? dates[0];
  const periodEndDate =
    parseBankDate(parsed.periodEnd as RawCell) ?? dates[dates.length - 1];

  return {
    bankName:
      typeof parsed.bankName === "string" && parsed.bankName.trim()
        ? parsed.bankName.trim().slice(0, 120)
        : null,
    accountLabel:
      typeof parsed.accountLabel === "string" && parsed.accountLabel.trim()
        ? parsed.accountLabel.trim().slice(0, 120)
        : null,
    iban: ibanCheck.valid ? ibanCheck.iban : null,
    periodStart: periodStartDate ? periodStartDate.toISOString().slice(0, 10) : null,
    periodEnd: periodEndDate ? periodEndDate.toISOString().slice(0, 10) : null,
    openingBalance: derivedOpening,
    closingBalance: derivedClosing,
    transactions,
    warnings: checkStatementPeriodProximity(period, dates),
  };
}
