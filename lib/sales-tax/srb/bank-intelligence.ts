import { classifySalesTaxBankRow, detectDirection } from "../bank-classify";
import type { ExtractedBankTransaction } from "../bank-extract";
import type { SrbPurchaseEntry, SrbSaleEntry } from "./types";

/** Review-only categories, not SRB return fields or legal determinations. */
export const SRB_BANK_CATEGORIES = {
  CUSTOMER_RECEIPT: "Customer receipt",
  EXPORT_RECEIPT: "Export receipt",
  SUPPLIER_PAYMENT: "Supplier / purchase payment",
  ASSET_PURCHASE: "Asset purchase payment",
  LOAN_RECEIVED: "Loan received",
  LOAN_REPAYMENT: "Loan repayment",
  OWNER_CAPITAL: "Owner capital / drawings",
  INTERNAL_TRANSFER: "Own-account transfer",
  REFUND_REVERSAL: "Refund / reversal",
  IMPORT_CUSTOMS: "Import / customs payment",
  TAX_PAYMENT: "Tax payment (review authority and CPR)",
  EXPENSE: "Operating / utility expense",
  BANK_CHARGE: "Bank charge",
  OTHER: "Other / needs review",
} as const;
export type SrbBankCategory = keyof typeof SRB_BANK_CATEGORIES;
/** User-entered link, never a payment verification or a return field. */
export type SrbBankAllocation = {
  id: string;
  purchaseId: string;
  /** Omitted in earlier same-month links; interpreted as the bank statement's filing. */
  purchaseFilingId?: string;
  purchaseSnapshot: string;
  purchaseLabel: string;
  amountPaisa: number;
  createdAt: string;
};
export type ReceiptLink = {saleId:string; snapshot:string; amountPaisa:number};
export function receiptLinks(row: SrbBankRow): ReceiptLink[] {
  return row.receiptLinks ?? (row.receiptLink ? [row.receiptLink] : []);
}
export type SrbBankRow = {
  receiptLinks?: ReceiptLink[];
  receiptLink?: { saleId: string; snapshot: string; amountPaisa: number };
  id: string;
  date: string;
  description: string;
  debit: number | null;
  credit: number | null;
  reference: string | null;
  suggestion: SrbBankCategory;
  /** 0–1 display estimate, not calibrated probability or tax determination. */
  confidence: number;
  confidenceSource: "RULE" | "GEMINI" | "LEGACY";
  confidenceReason: string;
  category: SrbBankCategory | null;
  allocations?: SrbBankAllocation[];
};
export type SrbBankStatement = {
  id: string;
  digest: string;
  fileName: string;
  bankName: string;
  accountLabel: string;
  warnings: string[];
  rows: SrbBankRow[];
};

export function isSrbBankCategory(value: unknown): value is SrbBankCategory {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(SRB_BANK_CATEGORIES, value);
}

/** Direction is explicit; no inference about VAT or tax treatment is made. */
export function categoryAllowed(category: SrbBankCategory, debit: number | null, credit: number | null): boolean {
  const direction = detectDirection({ debit, credit });
  if (direction === "INVALID") return category === "OTHER";
  if (category === "OTHER" || category === "INTERNAL_TRANSFER" || category === "OWNER_CAPITAL" || category === "REFUND_REVERSAL") return true;
  return direction === "CREDIT"
    ? ["CUSTOMER_RECEIPT", "EXPORT_RECEIPT", "LOAN_RECEIVED"].includes(category)
    : ["SUPPLIER_PAYMENT", "ASSET_PURCHASE", "LOAN_REPAYMENT", "IMPORT_CUSTOMS", "TAX_PAYMENT", "EXPENSE", "BANK_CHARGE"].includes(category);
}

export type SrbBankClassificationSuggestion = { category: SrbBankCategory; confidence: number; reason: string; confidenceSource: "RULE" | "GEMINI" };

/** Deterministic review-only suggestion; the score is a heuristic, not calibrated probability. */
export function suggestSrbBankClassification(row: ExtractedBankTransaction): SrbBankClassificationSuggestion {
  const direction = detectDirection(row);
  const text = row.description.toLowerCase();
  if (direction === "INVALID") return { category: "OTHER", confidence: 0, reason: "Missing or conflicting debit/credit amounts; user review required.", confidenceSource: "RULE" };
  // Specific categories take precedence over broad references such as 'invoice'.
  if (direction === "CREDIT" && /\b(loan proceeds|loan received|loan disbursement|financing facility)\b/.test(text)) return { category: "LOAN_RECEIVED", confidence: 0.94, reason: "Narration explicitly indicates financing proceeds.", confidenceSource: "RULE" };
  if (direction === "DEBIT" && /\b(loan repayment|loan instalment|loan installment|finance repayment)\b/.test(text)) return { category: "LOAN_REPAYMENT", confidence: 0.94, reason: "Narration explicitly indicates loan repayment.", confidenceSource: "RULE" };
  if (/\b(owner capital|capital injection|capital introduced|owner drawings|owner drawing)\b/.test(text)) return { category: "OWNER_CAPITAL", confidence: 0.9, reason: "Narration explicitly indicates owner capital or drawings.", confidenceSource: "RULE" };
  if (direction === "DEBIT" && /\b(asset purchase|purchase of machinery|machinery purchase|purchase of equipment|equipment purchase|fixed asset)\b/.test(text)) return { category: "ASSET_PURCHASE", confidence: 0.9, reason: "Narration explicitly indicates an asset purchase.", confidenceSource: "RULE" };
  const base = classifySalesTaxBankRow({ id: "suggestion", bankAccountId: "statement", transactionDate: row.date, description: row.description, debit: row.debit, credit: row.credit, referenceNo: row.referenceNo });
  const map: Record<string, SrbBankCategory> = {
    CUSTOMER_SALES_RECEIPT: "CUSTOMER_RECEIPT", EXPORT_PROCEEDS: "EXPORT_RECEIPT",
    SALES_RETURN_OR_REFUND: "REFUND_REVERSAL", OWNER_CAPITAL_OR_LOAN: "OTHER",
    INTERNAL_TRANSFER: "INTERNAL_TRANSFER", SUPPLIER_PURCHASE_PAYMENT: "SUPPLIER_PAYMENT",
    IMPORT_CUSTOMS_DUTY: "IMPORT_CUSTOMS", FBR_SALES_TAX_PAYMENT: "TAX_PAYMENT",
    OPERATING_OR_UTILITY_EXPENSE: "EXPENSE", BANK_CHARGES: "BANK_CHARGE",
  };
  const category = map[base.category] ?? "OTHER";
  return { category, confidence: base.confidence, reason: base.reason, confidenceSource: "RULE" };
}

export function suggestSrbBankCategory(row: ExtractedBankTransaction): SrbBankCategory {
  return suggestSrbBankClassification(row).category;
}

/** A link becomes stale if these invoice details change or the invoice is deleted. */
export function srbSaleSnapshot(s: SrbSaleEntry): string {
  return JSON.stringify([s.id,s.docType,s.docNo,s.docDate,s.buyerNtn,s.buyerName,s.valueExclTax,s.salesTax,s.stWithheld]);
}

export function srbPurchaseSnapshot(p: SrbPurchaseEntry): string {
  return JSON.stringify([p.id, p.docType, p.docNo, p.docDate, p.supplierNtn, p.supplierName, p.valueExclTax, p.salesTax, p.stWithheldAsAgent]);
}

/** Only a weak text hint, for display; it never selects or confirms an allocation. */
export function srbPossibleMatch(row: SrbBankRow, p: SrbPurchaseEntry): boolean {
  const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const description = normalize(row.description);
  const name = normalize(p.supplierName);
  const doc = normalize(p.docNo);
  return (name.length >= 5 && description.includes(name)) || (doc.length >= 5 && description.includes(doc));
}

export type SrbPurchaseCandidate = { filingId: string; year: number; month: number; entry: SrbPurchaseEntry };
export function srbPurchaseKey(filingId: string, purchaseId: string): string {
  return JSON.stringify([filingId, purchaseId]);
}

/** Conservative duplicate hints, not transaction identity or proof of a duplicate.
 * Account labels and inferred references are not reliable identifiers; identical
 * legitimate transactions can occur, and different exports can miss a match.
 */
export function srbPotentialOverlapCounts(rows: SrbBankRow[], earlier: SrbBankStatement[]): { earlier: number; within: number } {
  const key = (row: SrbBankRow): string | null => {
    if (!row || typeof row.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(row.date) || typeof row.description !== "string") return null;
    const description = row.description.trim().replace(/\s+/g, " ").toLowerCase();
    const debit = typeof row.debit === "number" && Number.isFinite(row.debit) && row.debit > 0 ? row.debit : 0;
    const credit = typeof row.credit === "number" && Number.isFinite(row.credit) && row.credit > 0 ? row.credit : 0;
    if (!description || (debit > 0) === (credit > 0)) return null;
    return JSON.stringify([row.date, description, debit, credit]);
  };
  const existing = new Set<string>();
  for (const statement of earlier) {
    for (const row of statement.rows) { const value = key(row); if (value) existing.add(value); }
  }
  const seen = new Set<string>();
  let previous = 0, within = 0;
  for (const row of rows) {
    const value = key(row);
    if (!value) continue;
    if (existing.has(value)) previous++;
    if (seen.has(value)) within++;
    seen.add(value);
  }
  return { earlier: previous, within };
}

/** Display-only hints; identical invoice numbers may exist and incomplete data is not evidence of absence. */
export function srbPossibleCreditNotes(purchase: SrbPurchaseEntry, notes: SrbPurchaseCandidate[]): SrbPurchaseCandidate[] {
  const normal = (value: unknown) => typeof value === "string" ? value.trim().replace(/\s+/g, " ").toLowerCase() : "";
  const supplier = normal(purchase.supplierNtn), document = normal(purchase.docNo);
  if (!supplier || !document) return [];
  return notes.filter(({ entry }) => entry?.docType === "CN" && normal(entry.supplierNtn) === supplier && normal(entry.originalDocNo) === document);
}
