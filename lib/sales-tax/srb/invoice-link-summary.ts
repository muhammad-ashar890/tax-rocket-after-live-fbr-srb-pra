import { srbPurchaseSnapshot } from "./bank-intelligence";
import type { SrbPurchaseEntry } from "./types";

export type SrbInvoiceLinkSummaryItem = {
  period: string;
  status: string;
  bankName: string;
  accountLabel: string;
  statementName: string;
  transactionDate: string;
  amountPaisa: number;
  stale: boolean;
};
export type SrbInvoiceLinkSummary = {
  generatedAt: string;
  linkCount: number;
  totalPaisa: number;
  staleCount: number;
  incomplete: boolean;
  items: SrbInvoiceLinkSummaryItem[];
  truncated: boolean;
};
type Upload = { filingId: string; grid: unknown; filing: { periodYear: number; periodMonth: number; status: string } };
const record = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);
const label = (v: unknown, fallback: string) => typeof v === "string" && v.trim() ? v.slice(0, 180) : fallback;

/** Summarize saved links only; never infer a legal balance or payment verification. */
export function summarizeSrbInvoiceLinks(uploads: Upload[], filingId: string, purchase: SrbPurchaseEntry): SrbInvoiceLinkSummary {
  const snapshot = srbPurchaseSnapshot(purchase);
  let totalPaisa = 0, linkCount = 0, staleCount = 0, incomplete = false;
  const items: SrbInvoiceLinkSummaryItem[] = [];
  // Newest statement months first, including ones later than the viewed filing.
  const ordered = [...uploads].sort((a, b) => b.filing.periodYear - a.filing.periodYear || b.filing.periodMonth - a.filing.periodMonth || a.filingId.localeCompare(b.filingId));
  for (const upload of ordered) {
    if (!Array.isArray(upload.grid)) { incomplete = true; continue; }
    const period = `${upload.filing.periodYear}-${String(upload.filing.periodMonth).padStart(2, "0")}`;
    for (const statement of upload.grid) {
      if (!record(statement) || !Array.isArray(statement.rows)) { incomplete = true; continue; }
      for (const row of statement.rows) {
        if (!record(row)) { incomplete = true; continue; }
        if (row.allocations === undefined || row.allocations === null) continue;
        if (!Array.isArray(row.allocations)) { incomplete = true; continue; }
        for (const allocation of row.allocations) {
          if (!record(allocation) || typeof allocation.purchaseId !== "string" || (allocation.purchaseFilingId != null && typeof allocation.purchaseFilingId !== "string")) { incomplete = true; continue; }
          if (allocation.purchaseId !== purchase.id || (allocation.purchaseFilingId ?? upload.filingId) !== filingId) continue;
          const amount = allocation.amountPaisa;
          if (typeof amount !== "number" || !Number.isSafeInteger(amount) || amount <= 0 || !Number.isSafeInteger(totalPaisa + amount)) { incomplete = true; continue; }
          const stale = allocation.purchaseSnapshot !== snapshot;
          totalPaisa += amount; linkCount++; if (stale) staleCount++;
          if (items.length < 100) items.push({ period, status: upload.filing.status, bankName: label(statement.bankName, "Bank unavailable"), accountLabel: label(statement.accountLabel, "Account unavailable"), statementName: label(statement.fileName, "Statement unavailable"), transactionDate: label(row.date, "Date unavailable"), amountPaisa: amount, stale });
        }
      }
    }
  }
  return { generatedAt: new Date().toISOString(), totalPaisa, linkCount, staleCount, incomplete, items, truncated: linkCount > items.length };
}
