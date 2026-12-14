/**
 * Pure Invoice <-> Bank Transaction Matching & Section 73 Verification Engine
 * for FBR Monthly Sales Tax.
 *
 * Works purely in integer paisa (`Paisa`) with deterministic scoring so both
 * server actions and offline verification scripts stay exact and repeatable.
 */

import { createHash } from "crypto";
import {
  SECTION_73_CREDIT_DAYS,
  SECTION_73_THRESHOLD_PAISA,
  type InvoiceVerificationStatus,
  type SalesTaxBankVerificationSummary,
  type SalesTaxInvoiceMatchStatus,
  type SalesTaxInvoiceVerificationRow,
  type Section73Reason,
} from "./bank-types";
import { toPaisa, type Paisa } from "./money";
import {
  PURCHASE_COLUMNS,
  readPurchaseSheet,
  readSalesSheet,
  type CellGrid,
} from "./template-reader";

export interface InvoiceMatchCandidate {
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
  section73Subject: boolean;
  supplierKey?: string;
  supplierPeriodGrossPaisa?: Paisa;
  isUtilityBill?: boolean;
  section73Reason?: Section73Reason;
  isCreditNote: boolean;
}

const UTILITY_PROVIDER_PATTERNS: RegExp[] = [
  /\bk[-\s]?electric\b/i,
  /\bkelectric\b/i,
  /\bkarachi electric\b/i,
  /\blesco\b/i,
  /\biesco\b/i,
  /\bmepco\b/i,
  /\bfesco\b/i,
  /\bgepco\b/i,
  /\bhesco\b/i,
  /\bsepco\b/i,
  /\bqesco\b/i,
  /\bpesco\b/i,
  /\btesco\b/i,
  /\bwapda\b/i,
  /\bssgc\b/i,
  /\bsui southern\b/i,
  /\bsngpl\b/i,
  /\bsui northern\b/i,
  /\bptcl\b/i,
  /\bpakistan telecommunication\b/i,
  /\bkwsb\b/i,
  /\bkwsc\b/i,
  /\bkarachi water\b/i,
  /\bwasa\b/i,
  /\bnayatel\b/i,
  /\bstormfiber\b/i,
  /\butility bill\b/i,
  /\belectricity bill\b/i,
  /\bgas bill\b/i,
  /\btelephone bill\b/i,
  /\bwater bill\b/i,
];

export function isUtilityBillInvoice(input: {
  partyName: string;
  purchaseType?: string;
  rate?: number | string | null;
  productDescription?: string;
  documentNo?: string;
}): boolean {
  if (typeof input.rate === "string" && /kwh/i.test(input.rate)) {
    return true;
  }
  const haystack = [
    input.partyName,
    input.purchaseType ?? "",
    input.productDescription ?? "",
    input.documentNo ?? "",
  ]
    .join(" ")
    .trim();
  if (!haystack) return false;
  return UTILITY_PROVIDER_PATTERNS.some((pattern) => pattern.test(haystack));
}

function buildPartyAggregateKey(
  regNo: string,
  partyName: string,
  fallbackRowKey: string,
): string {
  const digits = regNo.replace(/\D/g, "");
  if (digits.length >= 7) return `REG:${digits}`;
  const cleanName = partyName.trim().toLowerCase().replace(/\s+/g, " ");
  if (cleanName) return `NAME:${cleanName}`;
  return `ROW:${fallbackRowKey}`;
}

export interface ReconcileBankTransaction {
  id: string;
  bankAccountId: string;
  bankAccountLabel: string;
  transactionDate: string | null;
  description: string;
  debitPaisa: Paisa;
  creditPaisa: Paisa;
  classificationStatus: string;
  effectiveCategory: string | null;
  counterpartyName: string | null;
  counterpartyRegNo: string | null;
  referenceNo: string | null;
}

export interface StoredInvoiceBankMatch {
  id: string;
  transactionId: string;
  invoiceSide: "SALES" | "PURCHASES" | "TAX_PAYMENT";
  invoiceRowKey: string;
  matchedAmountPaisa: Paisa;
  withholdingAmountPaisa: Paisa;
  matchStatus: SalesTaxInvoiceMatchStatus;
  matchScore: number;
  matchReason: string | null;
}

export interface SuggestedMatchProposal {
  invoiceSide: "SALES" | "PURCHASES";
  invoiceRowKey: string;
  invoiceNo: string;
  partyName: string;
  partyRegNo: string;
  invoiceGrossAmountPaisa: Paisa;
  transactionId: string;
  matchedAmountPaisa: Paisa;
  withholdingAmountPaisa: Paisa;
  matchScore: number;
  matchReason: string;
}

export function buildInvoiceRowKey(
  side: "SALES" | "PURCHASES",
  sourceRow: number,
  documentNo: string,
): string {
  const cleanDoc = documentNo.trim().replace(/\s+/g, "_").slice(0, 40);
  return `${side}:${sourceRow}:${cleanDoc || "ROW"}`;
}

export function normalizeInvoiceCandidates(
  salesGrid: CellGrid | null,
  purchaseGrid: CellGrid | null,
): InvoiceMatchCandidate[] {
  const candidates: InvoiceMatchCandidate[] = [];

  if (salesGrid) {
    const sheet = readSalesSheet(salesGrid);
    if (sheet.readable) {
      for (const row of sheet.rows) {
        const value = row.valueExclTax ?? 0;
        const salesTax = row.salesTax ?? 0;
        const furtherTax = row.furtherTax ?? 0;
        const withheld = row.stWithheldAtSource ?? 0;
        const gross = value + salesTax + furtherTax;
        const expected = Math.max(0, gross - withheld);
        const isCreditNote =
          row.documentType.trim().toLowerCase() === "credit note";

        candidates.push({
          side: "SALES",
          rowKey: buildInvoiceRowKey("SALES", row.sourceRow, row.documentNo),
          sourceRow: row.sourceRow,
          documentNo: row.documentNo,
          documentDate: row.documentDate,
          documentType: row.documentType,
          partyName: row.buyerName,
          partyRegNo: row.buyerRegistrationNo,
          partyType: row.buyerType,
          valueExclTax: value,
          salesTax,
          furtherTax,
          stWithheld: withheld,
          grossInvoiceAmount: gross,
          expectedBankAmount: expected,
          section73Subject: false,
          isCreditNote,
        });
      }
    }
  }

  if (purchaseGrid) {
    const sheet = readPurchaseSheet(purchaseGrid);
    if (sheet.readable) {
      const stagedPurchases: Array<{
        candidate: InvoiceMatchCandidate;
        isRegistered: boolean;
      }> = [];
      const supplierTotals = new Map<string, Paisa>();

      for (const row of sheet.rows) {
        const value = row.valueExclTax ?? 0;
        const salesTax = row.salesTax ?? 0;
        const withheld = row.stWithheldAsWhAgent ?? 0;
        const gross = value + salesTax;
        const expected = Math.max(0, gross - withheld);
        const isCreditNote =
          row.documentType.trim().toLowerCase() === "credit note";
        const isRegistered = row.sellerType.trim() === "Registered";
        const rowKey = buildInvoiceRowKey(
          "PURCHASES",
          row.sourceRow,
          row.documentNo,
        );
        const rawProductDesc = String(
          purchaseGrid[row.sourceRow - 1]?.[PURCHASE_COLUMNS.productDescription] ??
            "",
        );
        const isUtility = isUtilityBillInvoice({
          partyName: row.sellerName,
          purchaseType: row.purchaseType,
          rate: row.rate,
          productDescription: rawProductDesc,
          documentNo: row.documentNo,
        });
        const supplierKey = buildPartyAggregateKey(
          row.sellerRegistrationNo,
          row.sellerName,
          rowKey,
        );

        if (!isCreditNote && isRegistered && !isUtility) {
          supplierTotals.set(
            supplierKey,
            (supplierTotals.get(supplierKey) ?? 0) + gross,
          );
        }

        stagedPurchases.push({
          isRegistered,
          candidate: {
            side: "PURCHASES",
            rowKey,
            sourceRow: row.sourceRow,
            documentNo: row.documentNo,
            documentDate: row.documentDate,
            documentType: row.documentType,
            partyName: row.sellerName,
            partyRegNo: row.sellerRegistrationNo,
            partyType: row.sellerType,
            valueExclTax: value,
            salesTax,
            furtherTax: 0,
            stWithheld: withheld,
            grossInvoiceAmount: gross,
            expectedBankAmount: expected,
            section73Subject: false,
            supplierKey,
            supplierPeriodGrossPaisa: gross,
            isUtilityBill: isUtility,
            section73Reason: "NONE",
            isCreditNote,
          },
        });
      }

      for (const { candidate, isRegistered } of stagedPurchases) {
        if (!candidate.isCreditNote && isRegistered) {
          if (candidate.isUtilityBill) {
            candidate.section73Subject = false;
            candidate.section73Reason = "UTILITY_EXEMPT";
            candidate.supplierPeriodGrossPaisa = candidate.grossInvoiceAmount;
          } else {
            const agg =
              supplierTotals.get(candidate.supplierKey!) ??
              candidate.grossInvoiceAmount;
            candidate.supplierPeriodGrossPaisa = agg;
            if (candidate.grossInvoiceAmount > SECTION_73_THRESHOLD_PAISA) {
              candidate.section73Subject = true;
              candidate.section73Reason = "SINGLE_OVER_50K";
            } else if (agg > SECTION_73_THRESHOLD_PAISA) {
              candidate.section73Subject = true;
              candidate.section73Reason = "SUPPLIER_AGGREGATE_OVER_50K";
            }
          }
        }
        candidates.push(candidate);
      }
    }
  }

  return candidates;
}

const GENERIC_PARTY_STOPWORDS = new Set([
  "pvt",
  "ltd",
  "limited",
  "private",
  "traders",
  "trading",
  "enterprises",
  "enterprise",
  "industries",
  "company",
  "corp",
  "corporation",
  "brothers",
  "sons",
  "and",
  "the",
]);

function significantTokens(name: string): string[] {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((tok) => tok.length >= 3 && !GENERIC_PARTY_STOPWORDS.has(tok));
}

function normalizeDocTokens(docNo: string): string[] {
  const clean = docNo.trim().toLowerCase();
  if (!clean) return [];
  const compact = clean.replace(/[^a-z0-9]/g, "");
  return compact.length >= 3 ? [clean, compact] : [];
}

function daysBetweenIso(a: string | null, b: string | null): number | null {
  if (!a || !b) return null;
  const ta = Date.parse(a);
  const tb = Date.parse(b);
  if (Number.isNaN(ta) || Number.isNaN(tb)) return null;
  return Math.round((tb - ta) / 86_400_000);
}

const ELIGIBLE_SALES_CATS = new Set([
  "CUSTOMER_SALES_RECEIPT",
  "EXPORT_PROCEEDS",
  "OTHER_CREDIT",
]);

const ELIGIBLE_PURCHASE_CATS = new Set([
  "SUPPLIER_PURCHASE_PAYMENT",
  "OTHER_DEBIT",
]);

/**
 * Generates automatic invoice <-> bank transaction match suggestions while
 * respecting existing CONFIRMED and REJECTED decisions and per-transaction
 * unallocated capacity.
 */
export function suggestSalesTaxInvoiceBankMatches(
  candidates: InvoiceMatchCandidate[],
  transactions: ReconcileBankTransaction[],
  existingMatches: StoredInvoiceBankMatch[],
): SuggestedMatchProposal[] {
  const proposals: SuggestedMatchProposal[] = [];

  const activeTxns = transactions.filter(
    (t) => t.classificationStatus !== "EXCLUDED",
  );

  // Track capacity already consumed by CONFIRMED matches.
  const txnUsedPaisa = new Map<string, Paisa>();
  const invoiceConfirmedPaisa = new Map<string, Paisa>();
  const blockedPairs = new Set<string>();

  for (const m of existingMatches) {
    const pairKey = `${m.invoiceSide}::${m.invoiceRowKey}::${m.transactionId}`;
    if (m.matchStatus === "REJECTED") {
      blockedPairs.add(pairKey);
      continue;
    }
    if (m.matchStatus === "CONFIRMED") {
      blockedPairs.add(pairKey);
      txnUsedPaisa.set(
        m.transactionId,
        (txnUsedPaisa.get(m.transactionId) ?? 0) + m.matchedAmountPaisa,
      );
      const invKey = `${m.invoiceSide}::${m.invoiceRowKey}`;
      invoiceConfirmedPaisa.set(
        invKey,
        (invoiceConfirmedPaisa.get(invKey) ?? 0) + m.matchedAmountPaisa,
      );
    }
  }

  // Remaining available amount per transaction.
  const txnRemaining = new Map<string, Paisa>();
  for (const t of activeTxns) {
    const total = t.creditPaisa > 0 ? t.creditPaisa : t.debitPaisa;
    txnRemaining.set(t.id, Math.max(0, total - (txnUsedPaisa.get(t.id) ?? 0)));
  }

  // Score all eligible pairs first, then assign greedily highest score first.
  type ScoredPair = {
    candidate: InvoiceMatchCandidate;
    txn: ReconcileBankTransaction;
    score: number;
    matchedPaisa: Paisa;
    withholdingPaisa: Paisa;
    reason: string;
  };
  const scored: ScoredPair[] = [];

  for (const candidate of candidates) {
    if (candidate.isCreditNote || candidate.expectedBankAmount <= 0) continue;
    const invKey = `${candidate.side}::${candidate.rowKey}`;
    const alreadyCovered = invoiceConfirmedPaisa.get(invKey) ?? 0;
    const needed = Math.max(0, candidate.expectedBankAmount - alreadyCovered);
    if (needed <= 0) continue;

    const docTokens = normalizeDocTokens(candidate.documentNo);
    const partyTokens = significantTokens(candidate.partyName);

    for (const txn of activeTxns) {
      const pairKey = `${candidate.side}::${candidate.rowKey}::${txn.id}`;
      if (blockedPairs.has(pairKey)) continue;

      const available = txnRemaining.get(txn.id) ?? 0;
      if (available <= 0) continue;

      if (candidate.side === "SALES") {
        if (txn.creditPaisa <= 0) continue;
        if (
          txn.effectiveCategory &&
          !ELIGIBLE_SALES_CATS.has(txn.effectiveCategory)
        ) {
          continue;
        }
      } else {
        if (txn.debitPaisa <= 0) continue;
        if (
          txn.effectiveCategory &&
          !ELIGIBLE_PURCHASE_CATS.has(txn.effectiveCategory)
        ) {
          continue;
        }
      }

      const txnText = `${txn.description} ${txn.counterpartyName ?? ""} ${txn.referenceNo ?? ""}`.toLowerCase();
      const txnCompact = txnText.replace(/[^a-z0-9]/g, "");

      let score = 0;
      const reasons: string[] = [];
      let matchedPaisa: Paisa = Math.min(needed, available);
      let withholdingPaisa: Paisa = 0;

      // 1. Amount scoring
      if (Math.abs(available - needed) <= 100) {
        score += 55;
        matchedPaisa = needed;
        reasons.push("Exact net amount match");
      } else if (
        candidate.stWithheld > 0 &&
        Math.abs(available - candidate.grossInvoiceAmount) <= 100
      ) {
        score += 45;
        matchedPaisa = candidate.grossInvoiceAmount;
        reasons.push("Exact gross amount match");
      } else if (
        candidate.side === "SALES" &&
        candidate.stWithheld === 0 &&
        candidate.grossInvoiceAmount > 0 &&
        available < candidate.grossInvoiceAmount &&
        available >= Math.round(candidate.grossInvoiceAmount * 0.78)
      ) {
        // Common FBR WHT case: registered/withholding buyer deducted STWH at 20%/100% of ST
        const impliedDiff = candidate.grossInvoiceAmount - available;
        const st20 = Math.round(candidate.salesTax * 0.2);
        if (
          Math.abs(impliedDiff - candidate.salesTax) <= 100 ||
          Math.abs(impliedDiff - st20) <= 100
        ) {
          score += 42;
          matchedPaisa = available;
          withholdingPaisa = impliedDiff;
          reasons.push("Amount matches after likely sales tax withholding");
        }
      }

      // 2. Invoice number match in description/reference
      const docHit = docTokens.some(
        (tok) => txnText.includes(tok) || txnCompact.includes(tok),
      );
      if (docHit) {
        score += 30;
        reasons.push(`Invoice #${candidate.documentNo} in narration`);
      }

      // 3. Counterparty name or registration match
      const regDigits = candidate.partyRegNo.replace(/\D/g, "");
      const regHit =
        regDigits.length >= 7 &&
        txnCompact.includes(regDigits);
      const nameHit = partyTokens.some((tok) => txnText.includes(tok));
      if (regHit) {
        score += 20;
        reasons.push("Party STRN/NTN match");
      } else if (nameHit) {
        score += 15;
        reasons.push("Party name match");
      }

      // 4. Date proximity (settlement typically occurs 0..45 days after invoice date)
      const diffDays = daysBetweenIso(candidate.documentDate, txn.transactionDate);
      if (diffDays !== null) {
        if (diffDays >= 0 && diffDays <= 7) {
          score += 10;
        } else if (diffDays >= -5 && diffDays <= 45) {
          score += 5;
        }
      }

      // Partial payment allowed only when doc or party strongly matches
      if (score < 45 && (docHit || regHit || (nameHit && available < needed))) {
        if (docHit) {
          score = Math.max(score, 50);
          matchedPaisa = Math.min(needed, available);
          reasons.push("Partial payment matching invoice number");
        }
      }

      if (score >= 45) {
        scored.push({
          candidate,
          txn,
          score: Math.min(100, score),
          matchedPaisa,
          withholdingPaisa,
          reason: reasons.join(" · "),
        });
      }
    }
  }

  scored.sort((a, b) => b.score - a.score);

  const invoiceRemaining = new Map<string, Paisa>();
  for (const c of candidates) {
    const key = `${c.side}::${c.rowKey}`;
    const confirmed = invoiceConfirmedPaisa.get(key) ?? 0;
    invoiceRemaining.set(key, Math.max(0, c.expectedBankAmount - confirmed));
  }

  for (const pair of scored) {
    const invKey = `${pair.candidate.side}::${pair.candidate.rowKey}`;
    const invNeed = invoiceRemaining.get(invKey) ?? 0;
    const txnAvail = txnRemaining.get(pair.txn.id) ?? 0;
    if (invNeed <= 0 || txnAvail <= 0) continue;

    const allocate = Math.min(invNeed, txnAvail, pair.matchedPaisa);
    if (allocate <= 0) continue;

    proposals.push({
      invoiceSide: pair.candidate.side,
      invoiceRowKey: pair.candidate.rowKey,
      invoiceNo: pair.candidate.documentNo,
      partyName: pair.candidate.partyName,
      partyRegNo: pair.candidate.partyRegNo,
      invoiceGrossAmountPaisa: pair.candidate.grossInvoiceAmount,
      transactionId: pair.txn.id,
      matchedAmountPaisa: allocate,
      withholdingAmountPaisa: pair.withholdingPaisa,
      matchScore: pair.score,
      matchReason: pair.reason,
    });

    invoiceRemaining.set(invKey, Math.max(0, invNeed - allocate - pair.withholdingPaisa));
    txnRemaining.set(pair.txn.id, Math.max(0, txnAvail - allocate));
  }

  // Pass 2: Combined same-party settlement (e.g. one Rs 66,000 bank transfer
  // paying 3 x Rs 22,000 invoices of the same supplier/buyer).
  for (const txn of activeTxns) {
    let txnAvail = txnRemaining.get(txn.id) ?? 0;
    if (txnAvail <= 0) continue;

    const targetSide: "SALES" | "PURCHASES" =
      txn.creditPaisa > 0 ? "SALES" : "PURCHASES";
    if (
      targetSide === "SALES" &&
      txn.effectiveCategory &&
      !ELIGIBLE_SALES_CATS.has(txn.effectiveCategory)
    ) {
      continue;
    }
    if (
      targetSide === "PURCHASES" &&
      txn.effectiveCategory &&
      !ELIGIBLE_PURCHASE_CATS.has(txn.effectiveCategory)
    ) {
      continue;
    }

    const txnText =
      `${txn.description} ${txn.counterpartyName ?? ""} ${txn.referenceNo ?? ""}`.toLowerCase();
    const txnCompact = txnText.replace(/[^a-z0-9]/g, "");

    const byParty = new Map<string, InvoiceMatchCandidate[]>();
    for (const c of candidates) {
      if (c.side !== targetSide || c.isCreditNote || c.expectedBankAmount <= 0) {
        continue;
      }
      const invKey = `${c.side}::${c.rowKey}`;
      if ((invoiceRemaining.get(invKey) ?? 0) <= 0) continue;
      if (blockedPairs.has(`${c.side}::${c.rowKey}::${txn.id}`)) continue;

      const regDigits = c.partyRegNo.replace(/\D/g, "");
      const regHit = regDigits.length >= 7 && txnCompact.includes(regDigits);
      const nameHit = significantTokens(c.partyName).some((tok) =>
        txnText.includes(tok),
      );
      if (!regHit && !nameHit) continue;

      const pKey =
        c.supplierKey ??
        buildPartyAggregateKey(c.partyRegNo, c.partyName, c.rowKey);
      const group = byParty.get(pKey) ?? [];
      group.push(c);
      byParty.set(pKey, group);
    }

    for (const group of byParty.values()) {
      if (group.length < 2) continue;
      group.sort(
        (a, b) =>
          (a.documentDate ?? "").localeCompare(b.documentDate ?? "") ||
          a.sourceRow - b.sourceRow,
      );

      let runningSum = 0;
      let matchedSlice: InvoiceMatchCandidate[] | null = null;
      for (let i = 0; i < group.length; i += 1) {
        const invKey = `${group[i].side}::${group[i].rowKey}`;
        runningSum += invoiceRemaining.get(invKey) ?? 0;
        if (i >= 1 && Math.abs(runningSum - txnAvail) <= 100) {
          matchedSlice = group.slice(0, i + 1);
          break;
        }
      }
      if (!matchedSlice) continue;

      const label = matchedSlice[0].partyName || matchedSlice[0].partyRegNo || "same party";
      for (const item of matchedSlice) {
        if (txnAvail <= 0) break;
        const invKey = `${item.side}::${item.rowKey}`;
        const invNeed = invoiceRemaining.get(invKey) ?? 0;
        if (invNeed <= 0) continue;
        const allocate = Math.min(invNeed, txnAvail);
        if (allocate <= 0) continue;

        proposals.push({
          invoiceSide: item.side,
          invoiceRowKey: item.rowKey,
          invoiceNo: item.documentNo,
          partyName: item.partyName,
          partyRegNo: item.partyRegNo,
          invoiceGrossAmountPaisa: item.grossInvoiceAmount,
          transactionId: txn.id,
          matchedAmountPaisa: allocate,
          withholdingAmountPaisa: 0,
          matchScore: 84,
          matchReason: `Combined settlement for ${matchedSlice.length} invoices (${label})`,
        });

        invoiceRemaining.set(invKey, Math.max(0, invNeed - allocate));
        txnAvail = Math.max(0, txnAvail - allocate);
        txnRemaining.set(txn.id, txnAvail);
      }
      break;
    }
  }

  return proposals;
}

export function evaluateSalesTaxBankVerification(input: {
  statementCount: number;
  candidates: InvoiceMatchCandidate[];
  transactions: ReconcileBankTransaction[];
  matches: StoredInvoiceBankMatch[];
  taxPaidPreviousReturn36Paisa?: Paisa;
  /** Optional YYYY-MM-DD date used to track Section 73(2) 180-day credit terms. */
  referenceDateIso?: string | null;
}): {
  invoiceRows: SalesTaxInvoiceVerificationRow[];
  unmatchedCustomerReceiptIds: string[];
  fbrPaymentTransactionIds: string[];
  summary: SalesTaxBankVerificationSummary;
} {
  const {
    statementCount,
    candidates,
    transactions,
    matches,
    taxPaidPreviousReturn36Paisa = 0,
    referenceDateIso = null,
  } = input;

  const hasStatements = statementCount > 0;
  const txnById = new Map(transactions.map((t) => [t.id, t]));
  const activeTxns = transactions.filter(
    (t) => t.classificationStatus !== "EXCLUDED",
  );
  const unreviewedCount = transactions.filter(
    (t) => t.classificationStatus === "UNREVIEWED" || t.classificationStatus === "AUTO_SUGGESTED",
  ).length;

  const matchesByInvoice = new Map<string, StoredInvoiceBankMatch[]>();
  const confirmedAllocatedByTxn = new Map<string, Paisa>();

  for (const m of matches) {
    if (m.matchStatus === "REJECTED") continue;
    const key = `${m.invoiceSide}::${m.invoiceRowKey}`;
    const list = matchesByInvoice.get(key) ?? [];
    list.push(m);
    matchesByInvoice.set(key, list);

    if (m.matchStatus === "CONFIRMED") {
      confirmedAllocatedByTxn.set(
        m.transactionId,
        (confirmedAllocatedByTxn.get(m.transactionId) ?? 0) +
          m.matchedAmountPaisa,
      );
    }
  }

  const invoiceRows: SalesTaxInvoiceVerificationRow[] = [];
  let salesTotalCount = 0;
  let salesMatchedCount = 0;
  let salesUnmatchedCount = 0;
  let purchasesTotalCount = 0;
  let purchasesMatchedCount = 0;
  let purchasesUnmatchedCount = 0;
  let section73RiskCount = 0;
  let section73AggregateRiskCount = 0;
  let section73CreditPending180dCount = 0;
  let section73Overdue180dCount = 0;
  let section73RiskTaxPaisa: Paisa = 0;
  let utilityExemptCount = 0;

  for (const c of candidates) {
    const key = `${c.side}::${c.rowKey}`;
    const rowMatches = matchesByInvoice.get(key) ?? [];
    const confirmedMatches = rowMatches.filter(
      (m) => m.matchStatus === "CONFIRMED",
    );
    const matchedBankAmount = confirmedMatches.reduce(
      (sum, m) => sum + m.matchedAmountPaisa,
      0,
    );
    const withholdingAdjustedAmount = confirmedMatches.reduce(
      (sum, m) => sum + m.withholdingAmountPaisa,
      0,
    );
    const covered = matchedBankAmount + withholdingAdjustedAmount;
    const remainingAmount = Math.max(0, c.expectedBankAmount - covered);
    const ageDays =
      referenceDateIso && c.documentDate
        ? daysBetweenIso(c.documentDate, referenceDateIso)
        : null;
    const isWithin180d =
      ageDays !== null && ageDays <= SECTION_73_CREDIT_DAYS;
    const isOverdue180d =
      ageDays !== null && ageDays > SECTION_73_CREDIT_DAYS;

    let status: InvoiceVerificationStatus;
    let section73DaysRemaining: number | null = null;
    let section73Overdue180d = false;

    if (c.isCreditNote || c.expectedBankAmount <= 0) {
      status = "NOT_APPLICABLE";
    } else if (covered >= Math.max(0, c.expectedBankAmount - 100)) {
      status =
        withholdingAdjustedAmount > 0 || c.stWithheld > 0
          ? "MATCHED_WITHHOLDING"
          : "MATCHED";
    } else if (covered > 0) {
      if (c.section73Subject) {
        status = "SECTION_73_RISK";
        section73Overdue180d = isOverdue180d;
      } else {
        status = "PARTIAL";
      }
    } else if (c.section73Subject && hasStatements) {
      if (referenceDateIso && isWithin180d) {
        status = "CREDIT_PENDING_180D";
        section73DaysRemaining = Math.max(
          0,
          SECTION_73_CREDIT_DAYS - (ageDays ?? 0),
        );
      } else {
        status = "SECTION_73_RISK";
        section73Overdue180d = isOverdue180d;
      }
    } else {
      status = "UNMATCHED";
    }

    if (c.side === "SALES" && status !== "NOT_APPLICABLE") {
      salesTotalCount += 1;
      if (status === "MATCHED" || status === "MATCHED_WITHHOLDING") {
        salesMatchedCount += 1;
      } else {
        salesUnmatchedCount += 1;
      }
    }
    if (c.side === "PURCHASES" && status !== "NOT_APPLICABLE") {
      purchasesTotalCount += 1;
      if (c.isUtilityBill) {
        utilityExemptCount += 1;
      }
      if (status === "MATCHED" || status === "MATCHED_WITHHOLDING") {
        purchasesMatchedCount += 1;
      } else {
        purchasesUnmatchedCount += 1;
        if (status === "SECTION_73_RISK") {
          section73RiskCount += 1;
          section73RiskTaxPaisa += c.salesTax;
          if (c.section73Reason === "SUPPLIER_AGGREGATE_OVER_50K") {
            section73AggregateRiskCount += 1;
          }
          if (section73Overdue180d) {
            section73Overdue180dCount += 1;
          }
        } else if (status === "CREDIT_PENDING_180D") {
          section73CreditPending180dCount += 1;
          section73DaysRemaining =
            section73DaysRemaining ??
            (ageDays !== null
              ? Math.max(0, SECTION_73_CREDIT_DAYS - ageDays)
              : null);
        }
      }
    }

    invoiceRows.push({
      side: c.side,
      rowKey: c.rowKey,
      sourceRow: c.sourceRow,
      documentNo: c.documentNo,
      documentDate: c.documentDate,
      documentType: c.documentType,
      partyName: c.partyName,
      partyRegNo: c.partyRegNo,
      partyType: c.partyType,
      valueExclTax: c.valueExclTax,
      salesTax: c.salesTax,
      furtherTax: c.furtherTax,
      stWithheld: c.stWithheld,
      grossInvoiceAmount: c.grossInvoiceAmount,
      expectedBankAmount: c.expectedBankAmount,
      matchedBankAmount,
      withholdingAdjustedAmount,
      remainingAmount,
      section73Subject: c.section73Subject,
      supplierKey: c.supplierKey,
      supplierPeriodGrossPaisa: c.supplierPeriodGrossPaisa,
      isUtilityBill: c.isUtilityBill,
      section73Reason: c.section73Reason,
      section73AgeDays: ageDays,
      section73DaysRemaining,
      section73Overdue180d,
      status,
      matches: rowMatches.map((m) => {
        const txn = txnById.get(m.transactionId);
        return {
          matchId: m.id,
          transactionId: m.transactionId,
          transactionDate: txn?.transactionDate ?? null,
          description: txn?.description ?? "Bank transaction",
          bankAccountLabel: txn?.bankAccountLabel ?? "Business account",
          matchedAmount: m.matchedAmountPaisa,
          withholdingAmount: m.withholdingAmountPaisa,
          matchStatus: m.matchStatus,
          matchScore: m.matchScore,
          matchReason: m.matchReason,
        };
      }),
    });
  }

  // Reverse check: customer receipts in bank without a confirmed invoice link
  const unmatchedCustomerReceiptIds = activeTxns
    .filter(
      (t) =>
        t.creditPaisa > 0 &&
        (t.effectiveCategory === "CUSTOMER_SALES_RECEIPT" ||
          t.effectiveCategory === "EXPORT_PROCEEDS") &&
        (confirmedAllocatedByTxn.get(t.id) ?? 0) < t.creditPaisa - 100,
    )
    .map((t) => t.id);

  // Reverse check: FBR Sales Tax challan debits
  const fbrPayments = activeTxns.filter(
    (t) =>
      t.debitPaisa > 0 && t.effectiveCategory === "FBR_SALES_TAX_PAYMENT",
  );
  const taxPaidInBankPaisa = fbrPayments.reduce(
    (sum, t) => sum + t.debitPaisa,
    0,
  );
  const fbrPaymentTransactionIds = fbrPayments.map((t) => t.id);
  const pendingSuggestedMatchCount = matches.filter(
    (m) => m.matchStatus === "SUGGESTED",
  ).length;

  const warnings: string[] = [];
  if (hasStatements && pendingSuggestedMatchCount > 0) {
    warnings.push(
      `${pendingSuggestedMatchCount} auto-matched invoice link${pendingSuggestedMatchCount === 1 ? " is" : "s are"} waiting for your confirmation or rejection.`,
    );
  }
  if (hasStatements && unreviewedCount > 0) {
    warnings.push(
      `${unreviewedCount} bank transaction${unreviewedCount === 1 ? " has" : "s have"} not been confirmed yet.`,
    );
  }
  if (hasStatements && section73RiskCount > 0) {
    const details: string[] = [];
    if (section73AggregateRiskCount > 0) {
      details.push(`${section73AggregateRiskCount} via monthly supplier total > Rs 50,000`);
    }
    if (section73Overdue180dCount > 0) {
      details.push(`${section73Overdue180dCount} overdue > 180 days`);
    }
    const suffix = details.length > 0 ? ` (${details.join("; ")})` : "";
    warnings.push(
      `${section73RiskCount} registered purchase${section73RiskCount === 1 ? "" : "s"} over Rs 50,000 ${section73RiskCount === 1 ? "lacks" : "lack"} confirmed banking-channel payment proof${suffix} — Section 73 input-tax risk.`,
    );
  }
  if (hasStatements && section73CreditPending180dCount > 0) {
    warnings.push(
      `${section73CreditPending180dCount} registered purchase${section73CreditPending180dCount === 1 ? "" : "s"} over Rs 50,000 (single or supplier monthly aggregate) ${section73CreditPending180dCount === 1 ? "is" : "are"} unpaid and within the 180-day credit window — pay via banking channel within 180 days of invoice date under Section 73(2).`,
    );
  }
  if (hasStatements && unmatchedCustomerReceiptIds.length > 0) {
    warnings.push(
      `${unmatchedCustomerReceiptIds.length} customer/export receipt${unmatchedCustomerReceiptIds.length === 1 ? "" : "s"} in your bank statement ${unmatchedCustomerReceiptIds.length === 1 ? "is" : "are"} not linked to a Sales invoice yet.`,
    );
  }
  if (
    hasStatements &&
    taxPaidPreviousReturn36Paisa > 0 &&
    taxPaidInBankPaisa === 0
  ) {
    warnings.push(
      "You entered tax already paid on Line 36, but no FBR Sales Tax challan debit was found in the uploaded bank statements.",
    );
  }

  const verificationDigest = createHash("sha256")
    .update(
      JSON.stringify({
        statementCount,
        confirmedTxns: transactions
          .filter((t) => t.classificationStatus === "CONFIRMED" || t.classificationStatus === "EXCLUDED")
          .map((t) => [t.id, t.classificationStatus, t.effectiveCategory]),
        confirmedMatches: matches
          .filter((m) => m.matchStatus === "CONFIRMED")
          .map((m) => [
            m.invoiceSide,
            m.invoiceRowKey,
            m.transactionId,
            m.matchedAmountPaisa,
            m.withholdingAmountPaisa,
          ]),
      }),
    )
    .digest("hex");

  return {
    invoiceRows,
    unmatchedCustomerReceiptIds,
    fbrPaymentTransactionIds,
    summary: {
      hasStatements,
      statementCount,
      transactionCount: transactions.length,
      unreviewedTransactionCount: unreviewedCount,
      pendingSuggestedMatchCount,
      salesTotalCount,
      salesMatchedCount,
      salesUnmatchedCount,
      purchasesTotalCount,
      purchasesMatchedCount,
      purchasesUnmatchedCount,
      section73RiskCount,
      section73AggregateRiskCount,
      section73CreditPending180dCount,
      section73Overdue180dCount,
      section73RiskTaxPaisa,
      utilityExemptCount,
      unmatchedCustomerReceiptCount: unmatchedCustomerReceiptIds.length,
      unmatchedFbrPaymentCount:
        taxPaidPreviousReturn36Paisa === 0 && fbrPayments.length > 0
          ? fbrPayments.length
          : 0,
      taxPaidInBankPaisa,
      bankClassificationComplete: hasStatements && unreviewedCount === 0,
      warnings,
      verificationDigest,
    },
  };
}

export function rupeesToPaisaSafe(rupees: number | null | undefined): Paisa {
  if (rupees === null || rupees === undefined || !Number.isFinite(rupees)) {
    return 0;
  }
  return toPaisa(rupees) ?? 0;
}
