/**
 * Domain types & constants for Sales Tax Bank Statement Upload,
 * Extraction, Classification, and Invoice-to-Bank Verification.
 *
 * Separate from Income Tax bank models (BankAccount / BankStatement /
 * BankTransaction / LedgerEntry) so monthly Sales Tax returns never affect
 * annual Income Tax Wealth / Ledger state.
 */

import type { Paisa } from "./money";

/**
 * Section 73 of the Sales Tax Act 1990:
 * Payments for a single taxable supply (or aggregate transactions with one
 * registered supplier) exceeding Rs 50,000 (other than utility bills) must be
 * made through a crossed cheque, crossed bank draft, pay order or crossed
 * banking instrument showing transfer from the buyer's business bank account
 * to the supplier's business bank account.
 */
export const SECTION_73_THRESHOLD_RUPEES = 50_000;
export const SECTION_73_THRESHOLD_PAISA: Paisa = 5_000_000;
export const SECTION_73_CREDIT_DAYS = 180;

export type Section73Reason =
  | "SINGLE_OVER_50K"
  | "SUPPLIER_AGGREGATE_OVER_50K"
  | "UTILITY_EXEMPT"
  | "NONE";

export const SALES_TAX_BANK_CREDIT_CATEGORIES = [
  "CUSTOMER_SALES_RECEIPT",
  "EXPORT_PROCEEDS",
  "SALES_RETURN_OR_REFUND",
  "LOAN_RECEIVED",
  "OWNER_CAPITAL_OR_LOAN",
  "INTERNAL_TRANSFER",
  "OTHER_CREDIT",
] as const;

export const SALES_TAX_BANK_DEBIT_CATEGORIES = [
  "SUPPLIER_PURCHASE_PAYMENT",
  "IMPORT_CUSTOMS_DUTY",
  "FBR_SALES_TAX_PAYMENT",
  "ASSET_PURCHASE",
  "LOAN_REPAYMENT",
  "OPERATING_OR_UTILITY_EXPENSE",
  "BANK_CHARGES",
  "INTERNAL_TRANSFER",
  "OTHER_DEBIT",
] as const;

export const SALES_TAX_BANK_CATEGORIES = [
  ...SALES_TAX_BANK_CREDIT_CATEGORIES,
  ...SALES_TAX_BANK_DEBIT_CATEGORIES,
] as const;

export type SalesTaxBankCreditCategory =
  (typeof SALES_TAX_BANK_CREDIT_CATEGORIES)[number];
export type SalesTaxBankDebitCategory =
  (typeof SALES_TAX_BANK_DEBIT_CATEGORIES)[number];
export type SalesTaxBankCategory =
  | SalesTaxBankCreditCategory
  | SalesTaxBankDebitCategory;

export const SALES_TAX_BANK_CATEGORY_LABELS: Record<
  SalesTaxBankCategory,
  string
> = {
  CUSTOMER_SALES_RECEIPT: "Customer sales receipt",
  EXPORT_PROCEEDS: "Export proceeds",
  SALES_RETURN_OR_REFUND: "Refund / reversal / return",
  LOAN_RECEIVED: "Loan received",
  ASSET_PURCHASE: "Asset purchase",
  LOAN_REPAYMENT: "Loan repayment",
  OWNER_CAPITAL_OR_LOAN: "Owner capital / loan proceeds",
  INTERNAL_TRANSFER: "Own-account internal transfer",
  OTHER_CREDIT: "Other credit (non-sales)",
  SUPPLIER_PURCHASE_PAYMENT: "Supplier purchase payment",
  IMPORT_CUSTOMS_DUTY: "Customs / import tax & duty",
  FBR_SALES_TAX_PAYMENT: "FBR sales tax payment (PSID / CPR)",
  OPERATING_OR_UTILITY_EXPENSE: "Operating / utility expense",
  BANK_CHARGES: "Bank charges / fees",
  OTHER_DEBIT: "Other debit",
};

export const CLASSIFICATION_STATUSES = [
  "UNREVIEWED",
  "AUTO_SUGGESTED",
  "CONFIRMED",
  "EXCLUDED",
] as const;

export type SalesTaxClassificationStatus =
  (typeof CLASSIFICATION_STATUSES)[number];

export const INVOICE_MATCH_SIDES = [
  "SALES",
  "PURCHASES",
  "TAX_PAYMENT",
] as const;

export type SalesTaxInvoiceMatchSide = (typeof INVOICE_MATCH_SIDES)[number];

export const INVOICE_MATCH_STATUSES = [
  "SUGGESTED",
  "CONFIRMED",
  "REJECTED",
] as const;

export type SalesTaxInvoiceMatchStatus =
  (typeof INVOICE_MATCH_STATUSES)[number];

export type InvoiceVerificationStatus =
  | "MATCHED"
  | "MATCHED_WITHHOLDING"
  | "PARTIAL"
  | "UNMATCHED"
  | "CREDIT_PENDING_180D"
  | "SECTION_73_RISK"
  | "NOT_APPLICABLE";

export interface SalesTaxInvoiceVerificationRow {
  side: "SALES" | "PURCHASES";
  rowKey: string;
  sourceRow: number;
  documentNo: string;
  documentDate: string | null;
  documentType: string;
  partyName: string;
  partyRegNo: string;
  partyType: string;
  valueExclTax: Paisa;
  salesTax: Paisa;
  furtherTax: Paisa;
  stWithheld: Paisa;
  grossInvoiceAmount: Paisa;
  expectedBankAmount: Paisa;
  matchedBankAmount: Paisa;
  withholdingAdjustedAmount: Paisa;
  remainingAmount: Paisa;
  section73Subject: boolean;
  supplierKey?: string;
  supplierPeriodGrossPaisa?: Paisa;
  isUtilityBill?: boolean;
  section73Reason?: Section73Reason;
  section73AgeDays?: number | null;
  section73DaysRemaining?: number | null;
  section73Overdue180d?: boolean;
  status: InvoiceVerificationStatus;
  matches: {
    matchId: string;
    transactionId: string;
    transactionDate: string | null;
    description: string;
    bankAccountLabel: string;
    matchedAmount: Paisa;
    withholdingAmount: Paisa;
    matchStatus: SalesTaxInvoiceMatchStatus;
    matchScore: number;
    matchReason: string | null;
  }[];
}

export interface SalesTaxBankVerificationSummary {
  hasStatements: boolean;
  statementCount: number;
  transactionCount: number;
  unreviewedTransactionCount: number;
  pendingSuggestedMatchCount?: number;
  salesTotalCount: number;
  salesMatchedCount: number;
  salesUnmatchedCount: number;
  purchasesTotalCount: number;
  purchasesMatchedCount: number;
  purchasesUnmatchedCount: number;
  section73RiskCount: number;
  section73AggregateRiskCount?: number;
  section73CreditPending180dCount?: number;
  section73Overdue180dCount?: number;
  section73RiskTaxPaisa?: Paisa;
  utilityExemptCount?: number;
  unmatchedCustomerReceiptCount: number;
  unmatchedFbrPaymentCount: number;
  taxPaidInBankPaisa: Paisa;
  /** True when at least one statement exists and no transactions remain unreviewed. */
  bankClassificationComplete: boolean;
  /** Summary warnings (never fake blocking; surfaced clearly in Review). */
  warnings: string[];
  /** SHA-256 digest of statements, confirmed classifications & confirmed matches. */
  verificationDigest: string;
}

export function isCategoryAllowedForDirection(
  category: string,
  direction: "CREDIT" | "DEBIT",
): boolean {
  if (category === "INTERNAL_TRANSFER") return true;
  if (direction === "CREDIT") {
    return (SALES_TAX_BANK_CREDIT_CATEGORIES as readonly string[]).includes(
      category,
    );
  }
  return (SALES_TAX_BANK_DEBIT_CATEGORIES as readonly string[]).includes(
    category,
  );
}
