/**
 * Shared CSV reader for the PRA preparation workbench. Imports are parsed on
 * the server before persistence. This module deliberately preserves values as
 * text; it does not total credits/debits, infer turnover, decide withholding,
 * test banking rules, or derive an input-tax amount. Imported rows start
 * unreviewed.
 */
export const PRA_BANK_REVIEW_CATEGORIES = [
  { value: "UNREVIEWED", label: "Needs review" },
  { value: "CUSTOMER_RECEIPT", label: "Customer receipt (user label)" },
  { value: "SUPPLIER_PAYMENT", label: "Supplier payment (user label)" },
  { value: "EXPORT_RECEIPT", label: "Export receipt (user label)" },
  { value: "ASSET_PURCHASE", label: "Asset purchase (user label)" },
  { value: "LOAN_RECEIVED", label: "Loan received (user label)" },
  { value: "LOAN_REPAYMENT", label: "Loan repayment (user label)" },
  { value: "OWNER_CAPITAL", label: "Owner capital / drawings (user label)" },
  { value: "IMPORT_CUSTOMS", label: "Import / customs payment (user label)" },
  { value: "EXPENSE", label: "Operating expense (user label)" },
  { value: "BANK_CHARGE", label: "Bank charge (user label)" },
  { value: "WITHHOLDING", label: "Withholding-related (user label)" },
  { value: "TAX_PAYMENT", label: "Tax payment / CPR / PSID (user label)" },
  { value: "REFUND", label: "Refund / reversal (user label)" },
  { value: "OWN_TRANSFER", label: "Own-account transfer (user label)" },
  { value: "OTHER", label: "Other (user label)" },
] as const;

export type PraBankReviewCategory =
  (typeof PRA_BANK_REVIEW_CATEGORIES)[number]["value"];

export interface LocalPraBankRow {
  id: string;
  date: string;
  description: string;
  debit: string;
  credit: string;
  category: PraBankReviewCategory;
}

export type LocalPraBankCsvResult =
  | { ok: true; rows: LocalPraBankRow[]; warnings: string[] }
  | { ok: false; error: string };

const MAX_CSV_CHARACTERS = 2_000_000;
const MAX_ROWS = 5_000;
const MAX_COLUMNS = 80;
const MAX_CELL_LENGTH = 800;

function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const character = text[i];

    if (character === '"') {
      if (inQuotes && text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (character === "," && !inQuotes) {
      row.push(cell);
      cell = "";
      if (row.length > MAX_COLUMNS) throw new Error("TOO_MANY_COLUMNS");
      continue;
    }

    if ((character === "\n" || character === "\r") && !inQuotes) {
      if (character === "\r" && text[i + 1] === "\n") i += 1;
      row.push(cell);
      if (row.length > MAX_COLUMNS) throw new Error("TOO_MANY_COLUMNS");
      if (row.some((value) => value.trim() !== "")) rows.push(row);
      if (rows.length > MAX_ROWS + 25) throw new Error("TOO_MANY_ROWS");
      row = [];
      cell = "";
      continue;
    }

    cell += character;
  }

  if (inQuotes) throw new Error("UNCLOSED_QUOTE");
  if (cell.length > MAX_CELL_LENGTH) throw new Error("CELL_TOO_LONG");
  row.push(cell);
  if (row.length > MAX_COLUMNS) throw new Error("TOO_MANY_COLUMNS");
  if (row.some((value) => value.trim() !== "")) rows.push(row);
  if (rows.length > MAX_ROWS + 25) throw new Error("TOO_MANY_ROWS");
  return rows;
}

function normalizeHeader(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "").trim();
}

function findColumn(headers: string[], aliases: string[]): number {
  const normalizedHeaders = headers.map(normalizeHeader);
  const normalizedAliases = aliases.map(normalizeHeader);
  const exact = normalizedHeaders.findIndex((header) =>
    normalizedAliases.includes(header),
  );
  if (exact >= 0) return exact;

  return normalizedHeaders.findIndex((header) =>
    normalizedAliases.some((alias) => alias.length >= 5 && header.includes(alias)),
  );
}

function safeCell(row: string[], index: number): string {
  if (index < 0) return "";
  return String(row[index] ?? "").trim().slice(0, MAX_CELL_LENGTH);
}

/**
 * Parses a common bank CSV layout entirely in the caller's browser.
 * Required columns: Date, Description/Narration, and at least one of Debit or
 * Credit. No amounts are converted to numbers or added together.
 */
export function parseLocalPraBankCsv(text: string): LocalPraBankCsvResult {
  if (typeof text !== "string" || !text.trim()) {
    return { ok: false, error: "The CSV file is empty." };
  }
  if (text.length > MAX_CSV_CHARACTERS) {
    return {
      ok: false,
      error: "This first-pass browser import supports CSV files up to 2 MB of text.",
    };
  }

  let rows: string[][];
  try {
    rows = parseCsvRows(text.replace(/^\uFEFF/, ""));
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const errors: Record<string, string> = {
      TOO_MANY_COLUMNS: "The CSV has too many columns. Check the statement export.",
      TOO_MANY_ROWS: "This first-pass import supports up to 5,000 transaction rows.",
      UNCLOSED_QUOTE: "The CSV has an unclosed quotation mark and could not be read safely.",
      CELL_TOO_LONG: "A CSV cell is longer than the supported limit.",
    };
    return {
      ok: false,
      error: errors[message] ?? "The CSV could not be read safely.",
    };
  }

  const headerIndex = rows.slice(0, 25).findIndex((candidate) => {
    const normalized = candidate.map(normalizeHeader);
    const hasDate = normalized.some((header) =>
      ["date", "transactiondate", "postingdate", "valuedate"].some((alias) =>
        header.includes(alias),
      ),
    );
    const hasDescription = normalized.some((header) =>
      ["description", "narration", "particulars", "details", "remarks"].some(
        (alias) => header.includes(alias),
      ),
    );
    return hasDate && hasDescription;
  });

  if (headerIndex < 0) {
    return {
      ok: false,
      error: "Could not find a header row with Date and Description/Narration columns.",
    };
  }

  const headers = rows[headerIndex];
  const dateIndex = findColumn(headers, [
    "date",
    "transaction date",
    "posting date",
    "value date",
  ]);
  const descriptionIndex = findColumn(headers, [
    "description",
    "narration",
    "particulars",
    "transaction details",
    "details",
    "remarks",
  ]);
  const debitIndex = findColumn(headers, ["debit", "withdrawal", "dr", "paid out"]);
  const creditIndex = findColumn(headers, ["credit", "deposit", "cr", "paid in"]);

  if (dateIndex < 0 || descriptionIndex < 0 || (debitIndex < 0 && creditIndex < 0)) {
    return {
      ok: false,
      error: "The CSV needs Date, Description/Narration, and at least one Debit or Credit column.",
    };
  }

  const transactionRows = rows.slice(headerIndex + 1);
  if (transactionRows.length > MAX_ROWS) {
    return {
      ok: false,
      error: "This first-pass import supports up to 5,000 transaction rows.",
    };
  }

  const warnings: string[] = [];
  const parsed: LocalPraBankRow[] = [];
  transactionRows.forEach((sourceRow, index) => {
    const date = safeCell(sourceRow, dateIndex);
    const description = safeCell(sourceRow, descriptionIndex);
    const debit = safeCell(sourceRow, debitIndex);
    const credit = safeCell(sourceRow, creditIndex);
    if (!debit && !credit) return;

    if (!date) warnings.push(`Row ${index + headerIndex + 2} has no date.`);
    if (!description) warnings.push(`Row ${index + headerIndex + 2} has no description.`);

    parsed.push({
      id: `pra-bank-${index + headerIndex + 2}`,
      date,
      description: description || "(Description not provided)",
      debit,
      credit,
      category: "UNREVIEWED",
    });
  });

  if (parsed.length === 0) {
    return { ok: false, error: "No rows with a Debit or Credit value were found." };
  }

  return { ok: true, rows: parsed, warnings };
}
