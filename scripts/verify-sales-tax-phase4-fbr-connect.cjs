/**
 * Phase 4 checks: FBR Sales Tax Portal Map, official DSI/DPI/STR-7 Excel
 * round-trip export, FBR Connect readiness gating, desktop API contract,
 * and FilingDraft isolation.
 */

const fs = require("fs");
const path = require("path");
const ExcelJS = require("exceljs");
const { load, projectRoot, R, createChecker } = require("./lib/sales-tax-test-kit.cjs");
const { getSalesTaxMonthContract } = require("./lib/sales-tax-contract-months.cjs");

const { check, finish } = createChecker("verify-sales-tax-phase4-fbr-connect");
const read = (rel) => fs.readFileSync(path.join(projectRoot, rel), "utf8");

const portalMapLib = load("lib/sales-tax/fbr-portal-map.ts");
const xlsxLib = load("lib/sales-tax/fbr-xlsx-export.ts");
const estimateLib = load("lib/sales-tax/estimate.ts");
const figuresLib = load("lib/sales-tax/figures.ts");
const workbookLib = load("lib/sales-tax/workbook.ts");
const readerLib = load("lib/sales-tax/template-reader.ts");
const resumeLib = load("lib/tax/fbr-job-resume.ts");

async function main() {
  const aug = getSalesTaxMonthContract("month-2026-08");
  const figures = {
    ...figuresLib.emptyFigures(),
    imports: [
      {
        gdNo: "KAPE-HC-101",
        gdDate: "2026-08-12",
        taxableValue: R(100_000),
        salesTaxPaid: R(18_000),
        valueAdditionTaxPaid: 0,
        isCapitalGoods: false,
      },
    ],
    exports: [
      {
        documentNo: "EXP-2026-09",
        documentDate: "2026-08-18",
        valueExclTax: R(250_000),
      },
    ],
    capitalGoodsRows: [7],
  };

  const result = estimateLib.buildEstimate({
    registrationNo: aug.registrationNo,
    period: aug.period,
    salesGrid: aug.salesGrid,
    purchaseGrid: aug.purchaseGrid,
    figures,
  });
  check("august estimate succeeds with imports, exports, and capital goods", result.canEstimate, true);

  const built = estimateLib.buildApprovalPacket({
    approvedAt: new Date("2026-09-05T10:00:00.000Z"),
    authority: "FBR",
    period: aug.period,
    businessName: "Acme Traders",
    registrationNo: aug.registrationNo,
    figures,
    files: {
      sales: { fileName: "sales.xlsx", invoiceCount: 1, valuePaisa: R(1000), taxPaisa: R(180) },
      purchases: { fileName: "purchases.xlsx", invoiceCount: 1, valuePaisa: R(1000), taxPaisa: R(180) },
    },
    result,
  });
  check("builds valid approval packet", built.ok, true);

  const portalMap = portalMapLib.buildSalesTaxFbrPortalMap({
    authority: "FBR",
    period: aug.period,
    businessName: "Acme Traders",
    registrationNo: aug.registrationNo,
    salesGrid: aug.salesGrid,
    purchaseGrid: aug.purchaseGrid,
    figures,
    result,
    packetFingerprint: built.packet.fingerprint,
    bankVerification: {
      statementCount: 1,
      hasStatements: true,
      unreviewedTransactionCount: 0,
      salesTotalCount: 2,
      salesMatchedCount: 2,
      salesUnmatchedCount: 0,
      purchasesTotalCount: 2,
      purchasesMatchedCount: 1,
      purchasesUnmatchedCount: 1,
      section73RiskCount: 1,
      unmatchedCustomerReceiptCount: 0,
      taxPaidInBankPaisa: 0,
      line36DeclaredPaisa: 0,
      verificationDigest: "abc123",
    },
  });

  const expectedSales = readerLib.readSalesSheet(aug.salesGrid).rows;
  const expectedPurchases = readerLib.readPurchaseSheet(aug.purchaseGrid).rows;
  check("portalMap carries all Annex-C rows", portalMap.annexC.length, expectedSales.length);
  check("portalMap carries all Annex-A rows", portalMap.annexA.length, expectedPurchases.length);
  check("portalMap flags capital goods row in Annex-A", portalMap.annexA.find((r) => r.sourceRow === 7)?.isCapitalGoods, true);
  check("portalMap carries Annex-B imports", portalMap.annexB.length, 1);
  check("portalMap carries Annex-D exports", portalMap.annexD.length, 1);
  check("portalMap includes STR-7 Line 37", portalMap.str7Lines.some((l) => l.sr === "37" && l.irisCode === "100406"), true);

  const readinessOk = portalMapLib.buildSalesTaxReadiness({
    authority: "FBR",
    canEstimate: true,
    approvalCurrent: true,
    approvedPacket: built.packet,
    portalMap,
  });
  check("readiness passes when FBR + approved", readinessOk.ready, true);
  check("readiness surfaces Section 73 warning when present", readinessOk.section73RiskCount, 1);

  const readinessSrb = portalMapLib.buildSalesTaxReadiness({
    authority: "SRB",
    canEstimate: true,
    approvalCurrent: true,
    approvedPacket: built.packet,
    portalMap,
  });
  check("readiness blocks non-FBR returns", readinessSrb.ready, false);

  const readinessStale = portalMapLib.buildSalesTaxReadiness({
    authority: "FBR",
    canEstimate: true,
    approvalCurrent: false,
    approvedPacket: built.packet,
    portalMap,
  });
  check("readiness blocks unapproved/stale returns", readinessStale.ready, false);

  // Round-trip DSI export -> readInvoiceWorkbook -> readSalesSheet
  const dsiBytes = await xlsxLib.buildSalesTaxAnnexDsiWorkbook({
    registrationNo: aug.registrationNo,
    period: aug.period,
    salesGrid: aug.salesGrid,
  });
  const dsiWb = await workbookLib.readInvoiceWorkbook(dsiBytes);
  check("exported DSI workbook opens cleanly via readInvoiceWorkbook", dsiWb.ok, true);
  if (dsiWb.ok) {
    const parsedDsi = readerLib.readSalesSheet(dsiWb.grid);
    check("exported DSI round-trips cleanly via readSalesSheet", [parsedDsi.readable, parsedDsi.rows.length], [true, expectedSales.length]);
    check("exported DSI header preserves registration number", parsedDsi.header.registrationNo, aug.registrationNo);
  }

  // Round-trip DPI export -> readInvoiceWorkbook -> readPurchaseSheet
  const dpiBytes = await xlsxLib.buildSalesTaxAnnexDpiWorkbook({
    registrationNo: aug.registrationNo,
    period: aug.period,
    purchaseGrid: aug.purchaseGrid,
  });
  const dpiWb = await workbookLib.readInvoiceWorkbook(dpiBytes);
  check("exported DPI workbook opens cleanly via readInvoiceWorkbook", dpiWb.ok, true);
  if (dpiWb.ok) {
    const parsedDpi = readerLib.readPurchaseSheet(dpiWb.grid);
    check("exported DPI round-trips cleanly via readPurchaseSheet", [parsedDpi.readable, parsedDpi.rows.length], [true, expectedPurchases.length]);
    check("exported DPI header preserves registration number", parsedDpi.header.registrationNo, aug.registrationNo);
  }

  // Multi-sheet STR-7 Summary Pack
  const packBytes = await xlsxLib.buildSalesTaxFbrSummaryPackWorkbook(portalMap);
  const packBook = new ExcelJS.Workbook();
  await packBook.xlsx.load(packBytes);
  const sheetNames = packBook.worksheets.map((s) => s.name);
  check(
    "STR-7 pack contains all 5 official tabs",
    sheetNames,
    ["STR-7 Summary", "Annex-C (Sales)", "Annex-A (Purchases)", "Annex-B (Imports)", "Annex-D (Exports)"],
  );

  // Pilot resume transition
  check(
    "getNextFbrPilotPhase advances sales_tax_review_pause",
    resumeLib.getNextFbrPilotPhase("sales_tax_review_pause", "start"),
    "after_sales_tax_review_pause",
  );

  // Route & isolation source checks
  const exportRoute = read("app/api/sales-tax/[id]/export/route.ts");
  const bankFileRoute = read("app/api/sales-tax-bank-files/[filename]/route.ts");
  const stFbrActions = read("app/actions/sales-tax-fbr.ts");
  const fbrStepUi = read("components/tax/sales-tax/fbr-connect-step.tsx");
  const sessionRoute = read("app/api/fbr-connect/desktop/session/route.ts");
  const contextRoute = read("app/api/local-agent/jobs/[jobId]/context/route.ts");
  const statusRoute = read("app/api/local-agent/jobs/[jobId]/status/route.ts");

  check("export route guards session and sets nosniff", exportRoute.includes("getServerSession") && exportRoute.includes("nosniff"), true);
  check("bank file route guards session, ownership, and traversal", bankFileRoute.includes("getServerSession") && bankFileRoute.includes("userId: user.id") && bankFileRoute.includes("startsWith(\"..\")"), true);
  check("sales-tax-fbr actions and UI never reference FilingDraft", /filingDraft|FilingDraft/.test(stFbrActions + fbrStepUi), false);
  check("desktop session/context/status routes wire salesTaxFilingId", sessionRoute.includes("salesTaxFilingId") && contextRoute.includes("loadSalesTaxFbrContext") && statusRoute.includes("salesTaxFilingId"), true);

  finish();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
