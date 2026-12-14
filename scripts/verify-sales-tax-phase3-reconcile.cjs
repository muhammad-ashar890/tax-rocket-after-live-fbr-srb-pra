/**
 * Phase 3 checks: Invoice <-> Bank Transaction matching, Section 73 > Rs 50k
 * risk detection, withholding-adjusted receipts, partial/bundle handling,
 * reverse checks (unmatched customer receipts, FBR challans), and wizard
 * contract preservation.
 */

const fs = require("fs");
const path = require("path");
const { load, projectRoot, R, createChecker } = require("./lib/sales-tax-test-kit.cjs");
const { getSalesTaxMonthContract } = require("./lib/sales-tax-contract-months.cjs");

const { check, finish } = createChecker("verify-sales-tax-phase3-reconcile");
const read = (rel) => fs.readFileSync(path.join(projectRoot, rel), "utf8");

const reconcile = load("lib/sales-tax/bank-reconcile.ts");

// 1. Auto-matching on realistic August 2026 contract + Section 73 detection
{
  const aug = getSalesTaxMonthContract("month-2026-08");
  const candidates = reconcile.normalizeInvoiceCandidates(
    aug.salesGrid,
    aug.purchaseGrid,
  );
  check("normalizes sales and purchase candidates from official grids", candidates.length > 0, true);

  const firstSale = candidates.find((c) => c.side === "SALES" && !c.isCreditNote && c.expectedBankAmount > 0);
  const bigPurchase = candidates.find((c) => c.side === "PURCHASES" && c.section73Subject);
  check("identifies registered purchase > Rs 50,000 as Section 73 subject", Boolean(bigPurchase), true);

  const txns = [
    {
      id: "txn_sale_1",
      bankAccountId: "acc1",
      bankAccountLabel: "HBL Current",
      transactionDate: firstSale.documentDate || "2026-08-10",
      description: `IBFT FROM ${firstSale.partyName} ${firstSale.documentNo}`,
      debitPaisa: 0,
      creditPaisa: firstSale.expectedBankAmount,
      classificationStatus: "CONFIRMED",
      effectiveCategory: "CUSTOMER_SALES_RECEIPT",
      counterpartyName: firstSale.partyName,
      counterpartyRegNo: firstSale.partyRegNo,
      referenceNo: firstSale.documentNo,
    },
    {
      id: "txn_extra_receipt",
      bankAccountId: "acc1",
      bankAccountLabel: "HBL Current",
      transactionDate: "2026-08-22",
      description: "IBFT FROM MYSTERY BUYER",
      debitPaisa: 0,
      creditPaisa: R(75_000),
      classificationStatus: "CONFIRMED",
      effectiveCategory: "CUSTOMER_SALES_RECEIPT",
      counterpartyName: "Mystery Buyer",
      counterpartyRegNo: null,
      referenceNo: null,
    },
    {
      id: "txn_fbr_1",
      bankAccountId: "acc1",
      bankAccountLabel: "HBL Current",
      transactionDate: "2026-08-15",
      description: "FBR SALES TAX PAYMENT PSID 202608151234",
      debitPaisa: R(10_000),
      creditPaisa: 0,
      classificationStatus: "CONFIRMED",
      effectiveCategory: "FBR_SALES_TAX_PAYMENT",
      counterpartyName: "FBR",
      counterpartyRegNo: null,
      referenceNo: "202608151234",
    },
  ];

  const proposals = reconcile.suggestSalesTaxInvoiceBankMatches(candidates, txns, []);
  const matchedFirstSale = proposals.find((p) => p.invoiceRowKey === firstSale.rowKey);
  check("auto-matcher matches sale invoice to exact customer receipt", matchedFirstSale?.transactionId, "txn_sale_1");
  check("auto-matcher score reaches high confidence", (matchedFirstSale?.matchScore ?? 0) >= 80, true);

  // Evaluate before confirmation -> sale still unmatched, Section 73 purchase flagged
  const evalBefore = reconcile.evaluateSalesTaxBankVerification({
    statementCount: 1,
    candidates,
    transactions: txns,
    matches: proposals.map((p, idx) => ({
      id: `m_${idx}`,
      transactionId: p.transactionId,
      invoiceSide: p.invoiceSide,
      invoiceRowKey: p.invoiceRowKey,
      matchedAmountPaisa: p.matchedAmountPaisa,
      withholdingAmountPaisa: p.withholdingAmountPaisa,
      matchStatus: "SUGGESTED",
      matchScore: p.matchScore,
      matchReason: p.matchReason,
    })),
    taxPaidPreviousReturn36Paisa: 0,
  });
  check(
    "unconfirmed match leaves Section 73 purchase flagged as SECTION_73_RISK",
    evalBefore.invoiceRows.find((r) => r.rowKey === bigPurchase.rowKey)?.status,
    "SECTION_73_RISK",
  );
  check(
    "tracks pendingSuggestedMatchCount when matches are SUGGESTED",
    (evalBefore.summary.pendingSuggestedMatchCount ?? 0) > 0 &&
      evalBefore.summary.pendingSuggestedMatchCount === proposals.length &&
      evalBefore.summary.warnings.some((w) => w.includes("auto-matched invoice link")),
    true,
  );
  check(
    "reverse check flags unmatched customer receipt in bank",
    evalBefore.unmatchedCustomerReceiptIds.includes("txn_extra_receipt"),
    true,
  );
  check(
    "tracks FBR challan payment amount in bank",
    evalBefore.summary.taxPaidInBankPaisa,
    R(10_000),
  );

  // Confirm match -> sale moves to MATCHED / MATCHED_WITHHOLDING
  const evalAfter = reconcile.evaluateSalesTaxBankVerification({
    statementCount: 1,
    candidates,
    transactions: txns,
    matches: proposals.map((p, idx) => ({
      id: `m_${idx}`,
      transactionId: p.transactionId,
      invoiceSide: p.invoiceSide,
      invoiceRowKey: p.invoiceRowKey,
      matchedAmountPaisa: p.matchedAmountPaisa,
      withholdingAmountPaisa: p.withholdingAmountPaisa,
      matchStatus: "CONFIRMED",
      matchScore: p.matchScore,
      matchReason: p.matchReason,
    })),
  });
  const verifiedSaleRow = evalAfter.invoiceRows.find((r) => r.rowKey === firstSale.rowKey);
  check(
    "confirmed match marks sale invoice verified",
    ["MATCHED", "MATCHED_WITHHOLDING"].includes(verifiedSaleRow?.status),
    true,
  );
  check(
    "confirming all matches clears pendingSuggestedMatchCount to 0",
    evalAfter.summary.pendingSuggestedMatchCount,
    0,
  );
}

// 2. Withholding-adjusted receipt + rejected pair never resurfaces
{
  const candidates = [
    {
      side: "SALES",
      rowKey: "SALES:6:INV-WH-1",
      sourceRow: 6,
      documentNo: "INV-WH-1",
      documentDate: "2026-08-05",
      documentType: "Sale Invoice",
      partyName: "Delta Industries",
      partyRegNo: "3277000011223",
      partyType: "Registered",
      valueExclTax: R(100_000),
      salesTax: R(18_000),
      furtherTax: 0,
      stWithheld: 0,
      grossInvoiceAmount: R(118_000),
      expectedBankAmount: R(118_000),
      section73Subject: false,
      isCreditNote: false,
    },
  ];
  const txns = [
    {
      id: "txn_wh_1",
      bankAccountId: "acc1",
      bankAccountLabel: "Main",
      transactionDate: "2026-08-09",
      description: "IBFT DELTA INDUSTRIES INV-WH-1",
      debitPaisa: 0,
      creditPaisa: R(114_400), // 118,000 - 3,600 (20% of 18,000 sales tax withheld)
      classificationStatus: "CONFIRMED",
      effectiveCategory: "CUSTOMER_SALES_RECEIPT",
      counterpartyName: "Delta Industries",
      counterpartyRegNo: null,
      referenceNo: "INV-WH-1",
    },
  ];
  const proposals = reconcile.suggestSalesTaxInvoiceBankMatches(candidates, txns, []);
  check("detects 20% sales tax withholding difference automatically", [proposals.length, proposals[0]?.withholdingAmountPaisa], [1, R(3_600)]);

  const rejectedProps = reconcile.suggestSalesTaxInvoiceBankMatches(candidates, txns, [
    {
      id: "m_rej",
      transactionId: "txn_wh_1",
      invoiceSide: "SALES",
      invoiceRowKey: "SALES:6:INV-WH-1",
      matchedAmountPaisa: R(114_400),
      withholdingAmountPaisa: R(3_600),
      matchStatus: "REJECTED",
      matchScore: 90,
      matchReason: null,
    },
  ]);
  check("rejected match pair is not re-suggested", rejectedProps.length, 0);
}

// 3. Wizard + Review step wiring & isolation invariants
{
  const wizard = read("components/tax/sales-tax/sales-tax-wizard.tsx");
  const bankStep = read("components/tax/sales-tax/sales-tax-bank-step.tsx");
  check("wizard wires SalesTaxBankStep as BANK_STEP", wizard.includes("SalesTaxBankStep") && wizard.includes("BANK_STEP"), true);
  check("wizard keeps FINAL_STEPS intact", /FINAL_STEPS = \["Your figures", "Review return"\] as const/.test(wizard), true);
  check("SalesTaxBankStep never references FilingDraft", /filingDraft|FilingDraft/.test(bankStep), false);
}

finish();
