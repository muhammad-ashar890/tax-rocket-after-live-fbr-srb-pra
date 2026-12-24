/**
 * Deterministic + AI-assisted Bank Transaction Classification for Sales Tax.
 *
 * Classifies business bank inflows/outflows into Sales-Tax verification roles:
 *   Credits: CUSTOMER_SALES_RECEIPT, EXPORT_PROCEEDS, SALES_RETURN_OR_REFUND,
 *            OWNER_CAPITAL_OR_LOAN, INTERNAL_TRANSFER, OTHER_CREDIT
 *   Debits:  SUPPLIER_PURCHASE_PAYMENT, IMPORT_CUSTOMS_DUTY,
 *            FBR_SALES_TAX_PAYMENT, OPERATING_OR_UTILITY_EXPENSE,
 *            BANK_CHARGES, INTERNAL_TRANSFER, OTHER_DEBIT
 *
 * Direction is strictly enforced so a credit can never become a supplier
 * debit or FBR tax payment, and a debit can never become a customer receipt.
 */

import {
  isCategoryAllowedForDirection,
  type SalesTaxBankCategory,
  type SalesTaxClassificationStatus,
} from "./bank-types";

export interface ClassifiableSalesTaxBankRow {
  id: string;
  bankAccountId: string;
  transactionDate: string | null;
  description: string;
  debit: number | null;
  credit: number | null;
  referenceNo?: string | null;
}

export interface OwnedSalesTaxAccountInfo {
  id: string;
  bankName: string;
  accountLabel: string;
  iban?: string | null;
  accountNumberMasked?: string | null;
}

export interface ClassifiedSalesTaxBankSuggestion {
  category: SalesTaxBankCategory;
  classificationStatus: SalesTaxClassificationStatus;
  confidence: number;
  reason: string;
  ambiguous: boolean;
}

function norm(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9\s/-]+/g, " ").replace(/\s+/g, " ").trim();
}

function hasAny(text: string, terms: readonly string[]): boolean {
  return terms.some((term) => {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, "i").test(text);
  });
}

const FBR_TAX_PAYMENT_TERMS = [
  "fbr",
  "psid",
  "cpr",
  "sales tax",
  "st payment",
  "iris",
  "e-payment fbr",
  "govt treasury",
  "srb",
  "federal excise",
] as const;

const IMPORT_CUSTOMS_TERMS = [
  "psw",
  "weboc",
  "customs",
  "collector of customs",
  "goods declaration",
  "import duty",
  "port charges",
  "qict",
  "pict",
  "kict",
  "sapt",
] as const;

const BANK_CHARGE_TERMS = [
  "bank charges",
  "service charges",
  "sms alert",
  "ibft fee",
  "rtgs fee",
  "cheque book",
  "account maintenance",
  "fed on",
  "231ab",
  "excise duty on bank",
  "commission",
  "ledger fee",
] as const;

const REFUND_REVERSAL_TERMS = [
  "refund",
  "refunded",
  "reversal",
  "reversed",
  "chargeback",
  "returned payment",
  "payment returned",
  "bounced",
  "dishonoured",
  "dishonored",
] as const;

const EXPORT_PROCEED_TERMS = [
  "prc",
  "export proceeds",
  "fcy remittance",
  "export realization",
  "e-form",
  "letter of credit",
  "swift wire",
  "tt export",
] as const;

const OWNER_CAPITAL_LOAN_TERMS = [
  "owner capital",
  "capital injection",
  "director loan",
  "loan proceeds",
  "running finance",
  "financing facility",
  "paid up capital",
  "proprietor capital",
] as const;

const INTERNAL_TRANSFER_TERMS = [
  "own account",
  "self transfer",
  "internal transfer",
  "inter account",
  "inter-account",
  "transfer to self",
  "transfer from self",
] as const;

const NON_SALES_CREDIT_TERMS = [
  "bank profit",
  "profit payment",
  "markup",
  "interest credit",
  "dividend",
  "hiba",
  "gift",
  "salary",
  "tax refund",
] as const;

const OPERATING_UTILITY_TERMS = [
  "k-electric",
  "kelectric",
  "lesco",
  "iesco",
  "mepco",
  "fesco",
  "gepco",
  "ssgc",
  "sngpl",
  "ptcl",
  "jazz",
  "zong",
  "ufone",
  "telenor",
  "internet",
  "payroll",
  "salary",
  "wages",
  "office rent",
  "shop rent",
  "warehouse rent",
  "fuel",
  "pso",
  "shell",
  "total parco",
  "petrol",
] as const;

const CASH_AMBIGUOUS_DEBIT_TERMS = [
  "atm withdrawal",
  "cash withdrawal",
  "self cheque",
  "cash chq",
  "owner drawing",
  "drawings",
] as const;

const CUSTOMER_RECEIPT_HINTS = [
  "inv",
  "invoice",
  "sales",
  "sale",
  "customer",
  "buyer",
  "merchant",
  "pos settlement",
  "raast",
  "ibft",
  "rtgs",
  "cheque",
  "chq",
  "online transfer",
  "funds transfer",
  "traders",
  "enterprises",
  "industries",
  "corporation",
  "pvt",
  "ltd",
] as const;

const SUPPLIER_PAYMENT_HINTS = [
  "supplier",
  "vendor",
  "purchase",
  "inv",
  "invoice",
  "po ",
  "raast",
  "ibft",
  "rtgs",
  "cheque",
  "chq",
  "pay order",
  "demand draft",
  "traders",
  "enterprises",
  "industries",
  "corporation",
  "pvt",
  "ltd",
] as const;

export function detectDirection(row: {
  debit: number | null;
  credit: number | null;
}): "CREDIT" | "DEBIT" | "INVALID" {
  const debit = Number(row.debit ?? 0);
  const credit = Number(row.credit ?? 0);
  if (credit > 0 && debit <= 0) return "CREDIT";
  if (debit > 0 && credit <= 0) return "DEBIT";
  return "INVALID";
}

/**
 * Finds opposite-direction same-amount pairs within 2 days across two
 * distinct bank accounts belonging to the same business.
 */
export function findSalesTaxInternalTransferPairIds(
  rows: ClassifiableSalesTaxBankRow[],
): Set<string> {
  const pairedIds = new Set<string>();
  const used = new Set<string>();
  const dayMs = 86_400_000;

  const credits = rows.filter((r) => detectDirection(r) === "CREDIT");
  const debits = rows.filter((r) => detectDirection(r) === "DEBIT");

  for (const d of debits) {
    if (used.has(d.id)) continue;
    const dAmt = Math.round((d.debit ?? 0) * 100);
    const dTime = d.transactionDate ? Date.parse(d.transactionDate) : NaN;

    const match = credits.find((c) => {
      if (used.has(c.id)) return false;
      if (c.bankAccountId === d.bankAccountId) return false;
      const cAmt = Math.round((c.credit ?? 0) * 100);
      if (cAmt !== dAmt) return false;
      if (!Number.isNaN(dTime) && c.transactionDate) {
        const cTime = Date.parse(c.transactionDate);
        if (!Number.isNaN(cTime) && Math.abs(cTime - dTime) > 2 * dayMs) {
          return false;
        }
      }
      return true;
    });

    if (match) {
      used.add(d.id);
      used.add(match.id);
      pairedIds.add(d.id);
      pairedIds.add(match.id);
    }
  }
  return pairedIds;
}

function mentionsAnotherOwnedAccount(
  text: string,
  currentAccountId: string,
  accounts: OwnedSalesTaxAccountInfo[],
): boolean {
  const compact = text.replace(/[\s-]+/g, "").toLowerCase();
  for (const acc of accounts) {
    if (acc.id === currentAccountId) continue;
    if (acc.iban) {
      const ibanCompact = acc.iban.replace(/[\s-]+/g, "").toLowerCase();
      if (ibanCompact.length >= 10 && compact.includes(ibanCompact.slice(-10))) {
        return true;
      }
    }
    if (acc.accountNumberMasked) {
      const digits = acc.accountNumberMasked.replace(/\D/g, "");
      if (digits.length >= 4 && compact.includes(digits.slice(-4))) {
        return true;
      }
    }
  }
  return false;
}

export function classifySalesTaxBankRow(
  row: ClassifiableSalesTaxBankRow,
  context: {
    ownedAccounts?: OwnedSalesTaxAccountInfo[];
    internalTransferPairIds?: Set<string>;
  } = {},
): ClassifiedSalesTaxBankSuggestion {
  const direction = detectDirection(row);
  if (direction === "INVALID") {
    return {
      category: "OTHER_DEBIT",
      classificationStatus: "UNREVIEWED",
      confidence: 0,
      reason: "Row has missing or conflicting debit/credit amounts.",
      ambiguous: true,
    };
  }

  const text = norm(row.description);
  const ownedAccounts = context.ownedAccounts ?? [];

  if (
    context.internalTransferPairIds?.has(row.id) ||
    hasAny(text, INTERNAL_TRANSFER_TERMS) ||
    mentionsAnotherOwnedAccount(text, row.bankAccountId, ownedAccounts)
  ) {
    return {
      category: "INTERNAL_TRANSFER",
      classificationStatus: "AUTO_SUGGESTED",
      confidence: 0.94,
      reason: context.internalTransferPairIds?.has(row.id)
        ? "Matched opposite-side same-amount transfer across your business bank accounts."
        : "Narration indicates a transfer between your own accounts.",
      ambiguous: false,
    };
  }

  if (direction === "CREDIT") {
    if (hasAny(text, REFUND_REVERSAL_TERMS)) {
      return {
        category: "SALES_RETURN_OR_REFUND",
        classificationStatus: "AUTO_SUGGESTED",
        confidence: 0.9,
        reason: "Credit looks like a refund, reversal, or returned payment.",
        ambiguous: false,
      };
    }
    if (hasAny(text, EXPORT_PROCEED_TERMS)) {
      return {
        category: "EXPORT_PROCEEDS",
        classificationStatus: "AUTO_SUGGESTED",
        confidence: 0.92,
        reason: "Narration indicates foreign remittance / export proceeds.",
        ambiguous: false,
      };
    }
    if (/\b(loan received|loan disbursement|loan proceeds)\b/.test(text)) {
      return { category: "LOAN_RECEIVED", classificationStatus: "AUTO_SUGGESTED", confidence: 0.94, reason: "Narration indicates loan proceeds.", ambiguous: false };
    }
    if (hasAny(text, OWNER_CAPITAL_LOAN_TERMS)) {
      return {
        category: "OWNER_CAPITAL_OR_LOAN",
        classificationStatus: "AUTO_SUGGESTED",
        confidence: 0.88,
        reason: "Narration indicates owner capital or financing facility proceeds.",
        ambiguous: false,
      };
    }
    if (hasAny(text, NON_SALES_CREDIT_TERMS)) {
      return {
        category: "OTHER_CREDIT",
        classificationStatus: "AUTO_SUGGESTED",
        confidence: 0.86,
        reason: "Non-sales credit (profit, dividend, or tax refund).",
        ambiguous: false,
      };
    }
    if (hasAny(text, CUSTOMER_RECEIPT_HINTS)) {
      return {
        category: "CUSTOMER_SALES_RECEIPT",
        classificationStatus: "AUTO_SUGGESTED",
        confidence: 0.82,
        reason: "Incoming bank payment likely from a customer invoice.",
        ambiguous: false,
      };
    }
    return {
      category: "OTHER_CREDIT",
      classificationStatus: "AUTO_SUGGESTED",
      confidence: 0.45,
      reason: "Unclear credit narration; confirm whether it is a customer payment or non-sales receipt.",
      ambiguous: true,
    };
  }

  // DEBIT direction
  if (hasAny(text, FBR_TAX_PAYMENT_TERMS)) {
    return {
      category: "FBR_SALES_TAX_PAYMENT",
      classificationStatus: "AUTO_SUGGESTED",
      confidence: 0.95,
      reason: "Narration indicates an FBR Sales Tax / PSID / CPR challan payment.",
      ambiguous: false,
    };
  }
  if (hasAny(text, IMPORT_CUSTOMS_TERMS)) {
    return {
      category: "IMPORT_CUSTOMS_DUTY",
      classificationStatus: "AUTO_SUGGESTED",
      confidence: 0.92,
      reason: "Narration indicates customs/PSW/import tax & duty payment.",
      ambiguous: false,
    };
  }
  if (hasAny(text, BANK_CHARGE_TERMS)) {
    return {
      category: "BANK_CHARGES",
      classificationStatus: "AUTO_SUGGESTED",
      confidence: 0.93,
      reason: "Bank service fee, SMS charge, or banking levy.",
      ambiguous: false,
    };
  }
  if (/\b(loan repayment|loan instalment|loan installment|finance repayment)\b/.test(text)) {
    return { category: "LOAN_REPAYMENT", classificationStatus: "AUTO_SUGGESTED", confidence: 0.94, reason: "Narration indicates a loan repayment.", ambiguous: false };
  }
  if (/\b(asset purchase|purchase of machinery|machinery purchase|purchase of equipment|equipment purchase)\b/.test(text)) {
    return { category: "ASSET_PURCHASE", classificationStatus: "AUTO_SUGGESTED", confidence: 0.9, reason: "Narration indicates an asset purchase.", ambiguous: false };
  }
  if (hasAny(text, OPERATING_UTILITY_TERMS)) {
    return {
      category: "OPERATING_OR_UTILITY_EXPENSE",
      classificationStatus: "AUTO_SUGGESTED",
      confidence: 0.86,
      reason: "Utility, payroll, rent, or operating overhead debit.",
      ambiguous: false,
    };
  }
  if (hasAny(text, CASH_AMBIGUOUS_DEBIT_TERMS)) {
    return {
      category: "OTHER_DEBIT",
      classificationStatus: "AUTO_SUGGESTED",
      confidence: 0.5,
      reason: "Cash or ATM withdrawal (not valid banking-channel proof under Section 73).",
      ambiguous: true,
    };
  }
  if (hasAny(text, SUPPLIER_PAYMENT_HINTS)) {
    return {
      category: "SUPPLIER_PURCHASE_PAYMENT",
      classificationStatus: "AUTO_SUGGESTED",
      confidence: 0.8,
      reason: "Outgoing payment likely for a supplier purchase invoice.",
      ambiguous: false,
    };
  }
  return {
    category: "OTHER_DEBIT",
    classificationStatus: "AUTO_SUGGESTED",
    confidence: 0.45,
    reason: "Unclear debit narration; confirm whether this paid a supplier or an operating cost.",
    ambiguous: true,
  };
}

export function classifySalesTaxBankBatch(
  rows: ClassifiableSalesTaxBankRow[],
  ownedAccounts: OwnedSalesTaxAccountInfo[] = [],
): Map<string, ClassifiedSalesTaxBankSuggestion> {
  const internalTransferPairIds = findSalesTaxInternalTransferPairIds(rows);
  const out = new Map<string, ClassifiedSalesTaxBankSuggestion>();
  for (const row of rows) {
    out.set(
      row.id,
      classifySalesTaxBankRow(row, {
        ownedAccounts,
        internalTransferPairIds,
      }),
    );
  }
  return out;
}

export interface GeminiSalesTaxClassificationItem {
  transactionId: string;
  category: SalesTaxBankCategory;
  confidence: number;
  reason: string;
  counterpartyName: string | null;
}

export function buildSalesTaxGeminiClassificationPrompt(
  rows: ClassifiableSalesTaxBankRow[],
  ownedAccounts: OwnedSalesTaxAccountInfo[],
): string {
  return `You are classifying ambiguous Pakistani business bank transactions for monthly FBR Sales Tax reconciliation.
Return ONLY a JSON array with no markdown fences. Do not invent facts.
Allowed categories for CREDITS (credit > 0, debit = 0):
- CUSTOMER_SALES_RECEIPT
- EXPORT_PROCEEDS
- SALES_RETURN_OR_REFUND
- OWNER_CAPITAL_OR_LOAN
- LOAN_RECEIVED
- INTERNAL_TRANSFER
- OTHER_CREDIT

Allowed categories for DEBITS (debit > 0, credit = 0):
- SUPPLIER_PURCHASE_PAYMENT
- IMPORT_CUSTOMS_DUTY
- FBR_SALES_TAX_PAYMENT
- OPERATING_OR_UTILITY_EXPENSE
- ASSET_PURCHASE
- LOAN_REPAYMENT
- BANK_CHARGES
- INTERNAL_TRANSFER
- OTHER_DEBIT

Direction is strict: never pick a credit category for a debit row, or a debit category for a credit row.
Output shape per item:
{"transactionId":"string","category":"string","confidence":0.0,"reason":"short plain explanation","counterpartyName":"string or null"}

Owned business accounts:
${JSON.stringify(
  ownedAccounts.map((a) => ({
    bankName: a.bankName,
    accountLabel: a.accountLabel,
  })),
)}

Rows:
${JSON.stringify(
  rows.map((r) => ({
    transactionId: r.id,
    date: r.transactionDate,
    description: r.description,
    debit: r.debit,
    credit: r.credit,
  })),
)}`;
}

export function parseGeminiSalesTaxClassifications(
  rawText: string,
  rowDirectionById: Map<string, "CREDIT" | "DEBIT" | "INVALID">,
): Map<string, GeminiSalesTaxClassificationItem> {
  const out = new Map<string, GeminiSalesTaxClassificationItem>();
  try {
    const cleaned = rawText
      .trim()
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/```$/i, "")
      .trim();
    const start = cleaned.indexOf("[");
    const end = cleaned.lastIndexOf("]");
    if (start < 0 || end < start) return out;
    const items = JSON.parse(cleaned.slice(start, end + 1));
    if (!Array.isArray(items)) return out;

    for (const item of items) {
      if (!item || typeof item !== "object") continue;
      const id = String((item as any).transactionId ?? "").trim();
      const dir = rowDirectionById.get(id);
      if (!id || !dir || dir === "INVALID") continue;

      const cat = String((item as any).category ?? "").trim();
      if (!isCategoryAllowedForDirection(cat, dir)) continue;

      const confRaw = Number((item as any).confidence);
      const confidence = Number.isFinite(confRaw)
        ? Math.max(0, Math.min(1, confRaw))
        : 0.6;
      out.set(id, {
        transactionId: id,
        category: cat as SalesTaxBankCategory,
        confidence,
        reason: String((item as any).reason ?? "AI suggested for review.").slice(
          0,
          240,
        ),
        counterpartyName:
          typeof (item as any).counterpartyName === "string" &&
          (item as any).counterpartyName.trim()
            ? (item as any).counterpartyName.trim().slice(0, 120)
            : null,
      });
    }
  } catch {
    return out;
  }
  return out;
}
