/**
 * Phase 1 Compliance Upgrades Verification:
 *   1A: Section 73 monthly per-supplier aggregate (> Rs 50k), utility exemption,
 *       180-day credit window (CREDIT_PENDING_180D vs overdue SECTION_73_RISK),
 *       and combined multi-invoice same-supplier settlement matching.
 *   1B: Section 7(1) 6-month prior-period purchase invoice window vs strict sales.
 *   1C: Excel export Row 38 clarity split (BANK-1 RECON / BANK-2 SEC-73 / BANK-3 CHALLAN).
 *   1D: Section 33/34 late penalty + surcharge preview & Rule 14(3) >6m gate.
 */

const fs = require("fs");
const path = require("path");
const ExcelJS = require("exceljs");
const { load, projectRoot, R, createChecker } = require("./lib/sales-tax-test-kit.cjs");
const { getSalesTaxMonthContract } = require("./lib/sales-tax-contract-months.cjs");

const { check, finish } = createChecker("verify-sales-tax-compliance-phase1");
const read = (rel) => fs.readFileSync(path.join(projectRoot, rel), "utf8");

const dates = load("lib/sales-tax/dates.ts");
const reconcile = load("lib/sales-tax/bank-reconcile.ts");
const checks = load("lib/sales-tax/invoice-checks.ts");
const compliance = load("lib/sales-tax/compliance.ts");
const portalMapLib = load("lib/sales-tax/fbr-portal-map.ts");
const xlsxExport = load("lib/sales-tax/fbr-xlsx-export.ts");
const figuresLib = load("lib/sales-tax/figures.ts");
const estimateLib = load("lib/sales-tax/estimate.ts");
const { SALES_COLUMNS, PURCHASE_COLUMNS, readPurchaseSheet, readSalesSheet } = load("lib/sales-tax/template-reader.ts");
const { PURCHASE_TEMPLATE, SALES_TEMPLATE } = load("lib/sales-tax/rules/fbr-goods/reference.ts");

function makePurchaseRow(sr, overrides = {}) {
  const row = new Array(31).fill(null);
  row[PURCHASE_COLUMNS.sr] = sr;
  row[PURCHASE_COLUMNS.partyRegistrationNo] = overrides.regNo ?? "3277001122334";
  row[PURCHASE_COLUMNS.partyName] = overrides.sellerName ?? "Alpha Components Pvt Ltd";
  row[PURCHASE_COLUMNS.partyType] = overrides.sellerType ?? "Registered";
  row[PURCHASE_COLUMNS.originProvince] = "SINDH";
  row[PURCHASE_COLUMNS.destinationProvince] = "SINDH";
  row[PURCHASE_COLUMNS.documentType] = overrides.docType ?? "Purchase Invoice";
  row[PURCHASE_COLUMNS.documentNo] = overrides.docNo ?? `PI-${sr}`;
  row[PURCHASE_COLUMNS.documentDate] = overrides.docDate ?? "2026-10-05";
  row[PURCHASE_COLUMNS.purchaseType] = overrides.purchaseType ?? "Goods at standard rate (default)";
  row[PURCHASE_COLUMNS.rate] = overrides.rate ?? 0.18;
  row[PURCHASE_COLUMNS.value] = overrides.value ?? 20000;
  row[PURCHASE_COLUMNS.salesTax] = overrides.tax ?? 3600;
  row[PURCHASE_COLUMNS.stWithheld] = 0;
  row[PURCHASE_COLUMNS.productDescription] = overrides.productDescription ?? "Industrial components";
  return row;
}

function makeSalesRow(sr, overrides = {}) {
  const row = new Array(31).fill(null);
  row[SALES_COLUMNS.sr] = sr;
  row[SALES_COLUMNS.partyRegistrationNo] = "3277998877665";
  row[SALES_COLUMNS.partyName] = "Beta Retail Ltd";
  row[SALES_COLUMNS.partyType] = "Registered";
  row[SALES_COLUMNS.originProvince] = "SINDH";
  row[SALES_COLUMNS.destinationProvince] = "SINDH";
  row[SALES_COLUMNS.documentType] = "Sale Invoice";
  row[SALES_COLUMNS.documentNo] = overrides.docNo ?? `SI-${sr}`;
  row[SALES_COLUMNS.documentDate] = overrides.docDate ?? "2026-10-05";
  row[SALES_COLUMNS.saleType] = "Goods at standard rate (default)";
  row[SALES_COLUMNS.rate] = 0.18;
  row[SALES_COLUMNS.value] = overrides.value ?? 50000;
  row[SALES_COLUMNS.salesTax] = overrides.tax ?? 9000;
  return row;
}

function makeGridFromTemplate(template, rows) {
  return [...template.headerRows.map((r) => r.slice()), ...rows];
}

// =========================================================================
// 1A. Section 73 Aggregate + Utility Exemption + 180d Window + Multi-Invoice
// =========================================================================
{
  const purchaseGrid = makeGridFromTemplate(PURCHASE_TEMPLATE, [
    // 3 invoices x Rs 20,000 + Rs 3,600 = Rs 23,600 each => aggregate Rs 70,800 (> Rs 50k)
    makePurchaseRow(1, { docNo: "PI-AGG-1", docDate: "2026-10-03", value: 20000, tax: 3600 }),
    makePurchaseRow(2, { docNo: "PI-AGG-2", docDate: "2026-10-10", value: 20000, tax: 3600 }),
    makePurchaseRow(3, { docNo: "PI-AGG-3", docDate: "2026-10-15", value: 20000, tax: 3600 }),
    // Utility bill over Rs 50k (K-Electric) -> Exempt from Section 73
    makePurchaseRow(4, {
      regNo: "0200271100018",
      sellerName: "K-Electric Limited",
      docNo: "KE-OCT-01",
      docDate: "2026-10-12",
      value: 80000,
      tax: 14400,
      productDescription: "Electricity Bill Oct 2026",
    }),
    // Unregistered supplier over Rs 50k -> not Section 73 subject
    makePurchaseRow(5, {
      regNo: "4210112345671",
      sellerName: "Unreg Trader",
      sellerType: "Unregistered",
      docNo: "PI-UNREG-1",
      docDate: "2026-10-14",
      value: 70000,
      tax: 12600,
    }),
  ]);

  const candidates = reconcile.normalizeInvoiceCandidates(null, purchaseGrid);
  const aggRows = candidates.filter((c) => c.documentNo.startsWith("PI-AGG-"));
  check(
    "monthly supplier aggregate > Rs 50,000 flags all 3 smaller invoices",
    [
      aggRows.length,
      aggRows.every((r) => r.section73Subject === true),
      aggRows.every((r) => r.section73Reason === "SUPPLIER_AGGREGATE_OVER_50K"),
      aggRows[0].supplierPeriodGrossPaisa,
    ],
    [3, true, true, R(70_800)],
  );

  const utilRow = candidates.find((c) => c.documentNo === "KE-OCT-01");
  check(
    "utility bill > Rs 50,000 (K-Electric) is exempt from Section 73",
    [utilRow.isUtilityBill, utilRow.section73Subject, utilRow.section73Reason],
    [true, false, "UTILITY_EXEMPT"],
  );

  const unregRow = candidates.find((c) => c.documentNo === "PI-UNREG-1");
  check(
    "unregistered purchase is not flagged under Section 73",
    unregRow.section73Subject,
    false,
  );

  // Combined same-supplier settlement: 1 debit of Rs 70,800 settles all 3 PI-AGG-* invoices
  const combinedTxn = {
    id: "txn_agg_pay",
    bankAccountId: "acc1",
    bankAccountLabel: "Meezan Current",
    transactionDate: "2026-10-20",
    description: "IBFT PAYMENT TO ALPHA COMPONENTS PVT LTD",
    debitPaisa: R(70_800),
    creditPaisa: 0,
    classificationStatus: "CONFIRMED",
    effectiveCategory: "SUPPLIER_PURCHASE_PAYMENT",
    counterpartyName: "Alpha Components",
    referenceNo: null,
  };

  const proposals = reconcile.suggestSalesTaxInvoiceBankMatches(
    candidates,
    [combinedTxn],
    [],
  );
  const aggProposals = proposals.filter((p) => p.transactionId === "txn_agg_pay");
  check(
    "combined settlement suggests matches across all 3 supplier invoices",
    [
      aggProposals.length,
      aggProposals.reduce((s, p) => s + p.matchedAmountPaisa, 0),
    ],
    [3, R(70_800)],
  );

  // Evaluate at Day 20 (within 180d credit window)
  const evalWithin180 = reconcile.evaluateSalesTaxBankVerification({
    statementCount: 1,
    candidates,
    transactions: [combinedTxn],
    matches: [],
    referenceDateIso: "2026-11-05",
  });
  const pendingRow = evalWithin180.invoiceRows.find((r) => r.documentNo === "PI-AGG-1");
  check(
    "unpaid Section 73 invoice within 180 days reports CREDIT_PENDING_180D",
    [
      pendingRow.status,
      pendingRow.section73DaysRemaining > 140,
      evalWithin180.summary.section73CreditPending180dCount,
      evalWithin180.summary.section73RiskCount,
      evalWithin180.summary.utilityExemptCount,
    ],
    ["CREDIT_PENDING_180D", true, 3, 0, 1],
  );

  // Evaluate at Day 200 (overdue > 180 days)
  const evalOverdue = reconcile.evaluateSalesTaxBankVerification({
    statementCount: 1,
    candidates,
    transactions: [combinedTxn],
    matches: [],
    referenceDateIso: "2027-05-15",
  });
  const overdueRow = evalOverdue.invoiceRows.find((r) => r.documentNo === "PI-AGG-1");
  check(
    "unpaid Section 73 invoice > 180 days escalates to SECTION_73_RISK with tax at risk",
    [
      overdueRow.status,
      overdueRow.section73Overdue180d,
      evalOverdue.summary.section73RiskCount,
      evalOverdue.summary.section73Overdue180dCount,
      evalOverdue.summary.section73AggregateRiskCount,
      evalOverdue.summary.section73RiskTaxPaisa,
    ],
    ["SECTION_73_RISK", true, 3, 3, 3, R(10_800)],
  );
}

// =========================================================================
// 1B. Section 7(1) 6-Month Prior Purchase Window vs Strict Sales Period
// =========================================================================
{
  check(
    "taxPeriodMonthsDiff computes signed month difference (positive = prior months, negative = future)",
    [
      dates.taxPeriodMonthsDiff("2026-10-15", { year: 2026, month: 10 }),
      dates.taxPeriodMonthsDiff("2026-04-30", { year: 2026, month: 10 }),
      dates.taxPeriodMonthsDiff("2026-03-31", { year: 2026, month: 10 }),
      dates.taxPeriodMonthsDiff("2026-11-01", { year: 2026, month: 10 }),
    ],
    [0, 6, 7, -1],
  );

  const periodOct = { year: 2026, month: 10 };
  const buildPurchaseSheet = (row) => makeGridFromTemplate(PURCHASE_TEMPLATE, [row]);
  const buildSalesSheet = (row) => makeGridFromTemplate(SALES_TEMPLATE, [row]);

  // Purchase 6 months prior (2026-04-02 in 2026-10 return) -> warning purchase_prior_period_6m
  const p6mRows = readPurchaseSheet(
    buildPurchaseSheet(makePurchaseRow(1, { docNo: "PI-6M", docDate: "2026-04-02" })),
  ).rows;
  const p6m = checks.checkPurchaseRows(p6mRows, periodOct);
  check(
    "purchase 6 months prior emits warning purchase_prior_period_6m and is NOT blocking",
    [
      p6m.some((p) => p.code === "purchase_prior_period_6m" && p.severity === "warning"),
      p6m.some((p) => p.severity === "error" || p.severity === "refuse"),
    ],
    [true, false],
  );

  // Purchase 7 months prior (2026-03-28 in 2026-10 return) -> error purchase_expired_over_6_months
  const p7mRows = readPurchaseSheet(
    buildPurchaseSheet(makePurchaseRow(1, { docNo: "PI-7M", docDate: "2026-03-28" })),
  ).rows;
  const p7m = checks.checkPurchaseRows(p7mRows, periodOct);
  check(
    "purchase > 6 months prior emits blocking error purchase_expired_over_6_months",
    p7m.some((p) => p.code === "purchase_expired_over_6_months" && p.severity === "error"),
    true,
  );

  // Purchase in future period (2026-11-01 in 2026-10 return) -> row_date_outside_period
  const pFutRows = readPurchaseSheet(
    buildPurchaseSheet(makePurchaseRow(1, { docNo: "PI-FUT", docDate: "2026-11-01" })),
  ).rows;
  const pFuture = checks.checkPurchaseRows(pFutRows, periodOct);
  check(
    "future purchase emits row_date_outside_period",
    pFuture.some((p) => p.code === "row_date_outside_period" && p.severity === "error"),
    true,
  );

  // Sales 1 month prior (2026-09-25 in 2026-10 return) -> strict row_date_outside_period
  const sPriorRows = readSalesSheet(
    buildSalesSheet(makeSalesRow(1, { docNo: "SI-OLD", docDate: "2026-09-25" })),
  ).rows;
  const sPrior = checks.checkSalesRows(sPriorRows, periodOct);
  check(
    "sales invoice from prior month still emits strict row_date_outside_period",
    sPrior.some((p) => p.code === "row_date_outside_period" && p.severity === "error"),
    true,
  );
}

// =========================================================================
// 1C. Excel Export Row 38 Clarity Split (BANK-1 / BANK-2 / BANK-3)
// =========================================================================
async function checkXlsxSplit() {
  const aug = getSalesTaxMonthContract("month-2026-08");
  const figures = figuresLib.parseStoredFigures(null);
  const estResult = estimateLib.buildEstimate({
    registrationNo: aug.registrationNo,
    period: aug.period,
    salesGrid: aug.salesGrid,
    purchaseGrid: aug.purchaseGrid,
    figures,
  });
  const built = estimateLib.buildApprovalPacket({
    approvedAt: new Date("2026-09-05T10:00:00.000Z"),
    authority: "FBR",
    period: aug.period,
    businessName: "Test Traders",
    registrationNo: aug.registrationNo,
    figures,
    files: {
      sales: { fileName: "sales.xlsx", invoiceCount: 1, valuePaisa: R(1000), taxPaisa: R(180) },
      purchases: { fileName: "purchases.xlsx", invoiceCount: 1, valuePaisa: R(1000), taxPaisa: R(180) },
    },
    result: estResult,
  });
  const bankSummary = {
    hasStatements: true,
    statementCount: 1,
    transactionCount: 12,
    unreviewedTransactionCount: 0,
    salesTotalCount: 2,
    salesMatchedCount: 2,
    salesUnmatchedCount: 0,
    purchasesTotalCount: 3,
    purchasesMatchedCount: 1,
    purchasesUnmatchedCount: 2,
    section73RiskCount: 1,
    section73CreditPending180dCount: 1,
    section73RiskTaxPaisa: R(18_000),
    unmatchedCustomerReceiptCount: 0,
    unmatchedFbrPaymentCount: 0,
    taxPaidInBankPaisa: R(45_000),
    bankClassificationComplete: true,
    warnings: [],
    verificationDigest: "abcdef1234567890",
  };
  const portalMap = portalMapLib.buildSalesTaxFbrPortalMap({
    authority: "FBR",
    period: aug.period,
    businessName: "Test Traders",
    registrationNo: aug.registrationNo,
    salesGrid: aug.salesGrid,
    purchaseGrid: aug.purchaseGrid,
    figures,
    result: estResult,
    packetFingerprint: built.packet.fingerprint,
    bankVerification: bankSummary,
  });

  const buf = await xlsxExport.buildSalesTaxFbrSummaryPackWorkbook(portalMap);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  const sheet = wb.getWorksheet("STR-7 Summary");
  const rows = [];
  sheet.eachRow((row) => {
    rows.push([row.getCell(1).value, row.getCell(2).value, row.getCell(6).value]);
  });
  const b1 = rows.find((r) => r[0] === "BANK-1");
  const b2 = rows.find((r) => r[0] === "BANK-2");
  const b3 = rows.find((r) => r[0] === "BANK-3");
  check(
    "STR-7 Summary exports separated BANK-1 (RECON), BANK-2 (SEC-73 tax), and BANK-3 (CHALLAN tax)",
    [
      b1?.[1],
      b1?.[2] ?? null,
      b2?.[1],
      b2?.[2],
      b3?.[1],
      b3?.[2],
    ],
    ["RECON", null, "SEC-73", 18000, "CHALLAN", 45000],
  );

  // 1D. Compliance Timeliness: Section 33 / 34 + Rule 14(3)
  const late5 = compliance.assessReturnTimeliness({
    period: { year: 2026, month: 8 }, // returnDue 2026-09-18, paymentDue 2026-09-15
    balancePayablePaisa: R(100_000),
    todayIso: "2026-09-23",
    kiborPercent: 12,
  });
  check(
    "5 days late uses Section 33 Rs 2,000/day penalty + Section 34 surcharge > 12% when KIBOR+3% > 12%",
    [
      late5.daysLateReturn,
      late5.daysLatePayment,
      late5.latePenalty.status,
      late5.latePenalty.basis,
      late5.latePenalty.penalty,
      late5.defaultSurchargeWithKiborPaisa > late5.defaultSurchargeBase12Paisa,
      late5.requiresRule14ThreeApproval,
    ],
    [5, 8, "late", "per_day", R(10_000), true, false],
  );

  const late17 = compliance.assessReturnTimeliness({
    period: { year: 2026, month: 8 },
    balancePayablePaisa: R(100_000),
    todayIso: "2026-10-05",
  });
  check(
    "> 10 days late switches Section 33 penalty to fixed Rs 50,000",
    [late17.latePenalty.status, late17.latePenalty.basis, late17.latePenalty.penalty],
    ["late", "fixed", R(50_000)],
  );

  const over6m = compliance.assessReturnTimeliness({
    period: { year: 2026, month: 1 }, // due 2026-02-18 -> 6m cutoff 2026-08-18
    balancePayablePaisa: R(50_000),
    todayIso: "2026-08-19",
  });
  check(
    "> 6 months after due date triggers Rule 14(3) Commissioner approval gate",
    [over6m.rule14ThreeCutoffIso, over6m.requiresRule14ThreeApproval],
    ["2026-08-18", true],
  );

  const readinessLate = portalMapLib.buildSalesTaxReadiness({
    authority: "FBR",
    canEstimate: true,
    approvalCurrent: true,
    approvedPacket: built.packet,
    portalMap: { ...portalMap, period: { year: 2026, month: 1 } },
    todayIso: "2026-08-19",
  });
  check(
    "buildSalesTaxReadiness flags rule14ThreeRequired and warning when > 6 months late",
    [
      readinessLate.rule14ThreeRequired,
      readinessLate.warnings.some((w) => /Rule 14\(3\)/.test(w)),
    ],
    [true, true],
  );

  // Source guards for Rule 14(3) server enforcement and UI components
  const fbrActions = read("app/actions/sales-tax-fbr.ts");
  const fbrUi = read("components/tax/sales-tax/fbr-connect-step.tsx");
  const manualUi = read("components/tax/sales-tax/manual-invoices.tsx");
  const reviewUi = read("components/tax/sales-tax/review-step.tsx");
  check(
    "server actions enforce Rule 14(3) confirmation when required",
    /ctx\.readiness\.rule14ThreeRequired && options\?\.rule14Confirmed !== true/.test(fbrActions),
    true,
  );
  check(
    "FBR Connect UI displays Rule 14(3) checkbox and passes rule14Confirmed",
    /rule14Acked/.test(fbrUi) && /rule14Confirmed: rule14Acked/.test(fbrUi),
    true,
  );
  check(
    "Manual purchase form opens date min to 6 months prior under Section 7(1)",
    /addMonthsIso\(firstDayOfMonth\(period\), -6\)/.test(manualUi),
    true,
  );
  check(
    "ReviewStep renders Section 33 & 34 late penalty preview using assessReturnTimeliness",
    /assessReturnTimeliness/.test(reviewUi) && /Rule 14\(3\)/.test(reviewUi),
    true,
  );

  finish();
}

checkXlsxSplit().catch((err) => {
  console.error(err);
  process.exit(1);
});
