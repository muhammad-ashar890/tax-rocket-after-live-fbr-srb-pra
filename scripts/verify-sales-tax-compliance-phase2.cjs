/**
 * Phase 2 Compliance Upgrades Verification:
 *   - Section 8B 3-option cap: standard 90%, S.R.O. 1190 Table II 95%, 100% excluded
 *   - Section 8B(6) Tier-1 non-POS 60% disallowance (Line 6b / 100114) + reversal (Line 6c / 100115)
 *   - Twelfth Schedule 3% Commercial Import Value Addition Tax (Line 3, Line 27 -> Line 30, non-refundable)
 *   - Forms, Portal Map, ExcelJS roundtrip, and UI/review parity
 */

const fs = require("fs");
const path = require("path");
const ExcelJS = require("exceljs");
const { load, projectRoot, R, createChecker } = require("./lib/sales-tax-test-kit.cjs");
const { getSalesTaxMonthContract } = require("./lib/sales-tax-contract-months.cjs");

const { check, finish } = createChecker("verify-sales-tax-compliance-phase2");
const read = (rel) => fs.readFileSync(path.join(projectRoot, rel), "utf8");

const compute = load("lib/sales-tax/compute-return.ts");
const figuresLib = load("lib/sales-tax/figures.ts");
const estimateLib = load("lib/sales-tax/estimate.ts");
const portalMapLib = load("lib/sales-tax/fbr-portal-map.ts");
const xlsxLib = load("lib/sales-tax/fbr-xlsx-export.ts");
const { SALES_COLUMNS, PURCHASE_COLUMNS } = load("lib/sales-tax/template-reader.ts");
const { SALES_TEMPLATE, PURCHASE_TEMPLATE } = load("lib/sales-tax/rules/fbr-goods/reference.ts");

function makeSale(valueRs, taxRs, sr = 1) {
  return {
    sourceRow: 5 + sr,
    buyerRegistrationNo: "3277998877665",
    buyerName: "Beta Retail Ltd",
    buyerType: "Registered",
    originProvince: "SINDH",
    destinationProvince: "SINDH",
    documentType: "Sale Invoice",
    documentNo: `SI-${sr}`,
    documentDate: "2026-08-10",
    saleType: "Goods at standard rate (default)",
    rate: 0.18,
    valueExclTax: R(valueRs),
    salesTax: R(taxRs),
    fixedOrRetailValue: null,
    extraTax: null,
    furtherTax: null,
    totalValuePfad: null,
    stWithheldAtSource: null,
    exemptionSroNo: "",
    exemptionItemSrNo: "",
    invoiceRefNo: "",
    reason: "",
    petroleumLevyRate: "",
    additionalSalesTaxRate: "",
  };
}

function makePurchase(valueRs, taxRs, sr = 1) {
  return {
    sourceRow: 5 + sr,
    sellerRegistrationNo: "3277001122334",
    sellerName: "Alpha Suppliers Ltd",
    sellerType: "Registered",
    originProvince: "SINDH",
    destinationProvince: "SINDH",
    documentType: "Purchase Invoice",
    documentNo: `PI-${sr}`,
    documentDate: "2026-08-05",
    purchaseType: "Goods at standard rate (default)",
    rate: 0.18,
    valueExclTax: R(valueRs),
    salesTax: R(taxRs),
    fixedRetailValue: null,
    extraTax: null,
    fedCharged: null,
    stWithheldAsWhAgent: null,
    exemptionSroNo: "",
    exemptionItemSrNo: "",
    invoiceRefNo: "",
    reason: "",
  };
}

function makeSaleGrid(valueRs, taxRs) {
  const row = new Array(31).fill(null);
  row[SALES_COLUMNS.sr] = 1;
  row[SALES_COLUMNS.partyRegistrationNo] = "3277998877665";
  row[SALES_COLUMNS.partyName] = "Beta Retail Ltd";
  row[SALES_COLUMNS.partyType] = "Registered";
  row[SALES_COLUMNS.originProvince] = "SINDH";
  row[SALES_COLUMNS.destinationProvince] = "SINDH";
  row[SALES_COLUMNS.documentType] = "Sale Invoice";
  row[SALES_COLUMNS.documentNo] = "SI-1";
  row[SALES_COLUMNS.documentDate] = "2026-08-10";
  row[SALES_COLUMNS.saleType] = "Goods at standard rate (default)";
  row[SALES_COLUMNS.rate] = 0.18;
  row[SALES_COLUMNS.value] = valueRs;
  row[SALES_COLUMNS.salesTax] = taxRs;
  const h = SALES_TEMPLATE.headerRows.map((r) => r.slice());
  h[1][2] = "1000000000000";
  h[1][5] = "2026-08-01";
  h[2][1] = "1000000000000-01/08/2026_~_DSI_~_1.0.44";
  h[2][9] = 0;
  return [...h, row];
}

function makePurchaseGrid(valueRs, taxRs) {
  const row = new Array(31).fill(null);
  row[PURCHASE_COLUMNS.sr] = 1;
  row[PURCHASE_COLUMNS.partyRegistrationNo] = "3277001122334";
  row[PURCHASE_COLUMNS.partyName] = "Alpha Suppliers Ltd";
  row[PURCHASE_COLUMNS.partyType] = "Registered";
  row[PURCHASE_COLUMNS.originProvince] = "SINDH";
  row[PURCHASE_COLUMNS.destinationProvince] = "SINDH";
  row[PURCHASE_COLUMNS.documentType] = "Purchase Invoice";
  row[PURCHASE_COLUMNS.documentNo] = "PI-1";
  row[PURCHASE_COLUMNS.documentDate] = "2026-08-05";
  row[PURCHASE_COLUMNS.purchaseType] = "Goods at standard rate (default)";
  row[PURCHASE_COLUMNS.rate] = 0.18;
  row[PURCHASE_COLUMNS.value] = valueRs;
  row[PURCHASE_COLUMNS.salesTax] = taxRs;
  const h = PURCHASE_TEMPLATE.headerRows.map((r) => r.slice());
  h[1][2] = "1000000000000";
  h[1][5] = "2026-08-01";
  h[2][1] = "1000000000000-01/08/2026_~_DPI_~_1.0.29";
  h[2][9] = 0;
  return [...h, row];
}

// =========================================================================
// 1. Section 8B 3-Option Cap (90% / 95% Table II / 100% Excluded)
// =========================================================================
{
  const baseForm = figuresLib.emptyFiguresForm();
  const v95 = figuresLib.validateFiguresForm({
    ...baseForm,
    section8BCapMode: "table2_95",
    excludedFrom8B: false,
  });
  check(
    "validateFiguresForm accepts table2_95 and keeps excludedFrom8B false",
    [v95.ok, v95.value.section8BCapMode, v95.value.excludedFrom8B],
    [true, "table2_95", false],
  );
  const round95 = figuresLib.parseStoredFigures(JSON.parse(JSON.stringify(v95.value)));
  check("table2_95 round-trips via parseStoredFigures", round95.section8BCapMode, "table2_95");
  check("figuresToForm restores table2_95", figuresLib.figuresToForm(round95).section8BCapMode, "table2_95");

  const salesGrid = makeSaleGrid(100_000, 18_000);
  const purchaseGrid = makePurchaseGrid(100_000, 18_000);

  const est90 = estimateLib.buildEstimate({
    registrationNo: "1000000000000",
    period: { year: 2026, month: 8 },
    salesGrid,
    purchaseGrid,
    figures: figuresLib.emptyFigures(),
  });
  const est95 = estimateLib.buildEstimate({
    registrationNo: "1000000000000",
    period: { year: 2026, month: 8 },
    salesGrid,
    purchaseGrid,
    figures: v95.value,
  });
  const est100 = estimateLib.buildEstimate({
    registrationNo: "1000000000000",
    period: { year: 2026, month: 8 },
    salesGrid,
    purchaseGrid,
    figures: { ...figuresLib.emptyFigures(), excludedFrom8B: true },
  });

  check(
    "Section 8B 90% vs 95% Table II vs 100% excluded adjusts Line 25, 26, 37 correctly",
    [
      est90.bySr["25"].salesTax,
      est90.bySr["37"].salesTax,
      est95.bySr["25"].salesTax,
      est95.bySr["26"].salesTax,
      est95.bySr["37"].salesTax,
      est95.bySr["24"].note,
      est100.bySr["25"].salesTax,
      est100.bySr["37"].salesTax,
    ],
    [
      R(16_200),
      R(1_800),
      R(17_100),
      R(900),
      R(900),
      "No (limit 95% of output tax)",
      R(18_000),
      0,
    ],
  );
}

// =========================================================================
// 2. Section 8B(6) Tier-1 Non-POS 60% Disallowance (Line 6b & Line 6c)
// =========================================================================
{
  const defaultRes = compute.computeSalesTaxReturn({
    period: { year: 2026, month: 8 },
    sales: [makeSale(100_000, 18_000)],
    purchases: [makePurchase(55_555.56, 10_000)],
    imports: [],
    exports: [],
  });
  check(
    "Line 6b (100114) and 6c (100115) default to fixed_zero 0 when Tier-1 disallowance is off",
    [
      defaultRes.bySr["6b"].code,
      defaultRes.bySr["6b"].status,
      defaultRes.bySr["6b"].salesTax,
      defaultRes.bySr["6c"].code,
      defaultRes.bySr["6c"].status,
      defaultRes.bySr["6c"].salesTax,
      defaultRes.bySr["8"].salesTax,
    ],
    ["100114", "fixed_zero", 0, "100115", "fixed_zero", 0, R(10_000)],
  );

  const tier1Res = compute.computeSalesTaxReturn({
    period: { year: 2026, month: 8 },
    sales: [makeSale(100_000, 18_000)],
    purchases: [makePurchase(55_555.56, 10_000)],
    imports: [],
    exports: [],
    tier1NonPos: { enabled: true },
  });
  check(
    "Tier-1 non-POS disallows 60% on Line 6b (Rs 6,000) leaving Line 8 = Rs 4,000",
    [
      tier1Res.canEstimate,
      tier1Res.bySr["6b"].status,
      tier1Res.bySr["6b"].salesTax,
      tier1Res.bySr["8"].salesTax,
    ],
    [true, "computed", R(6_000), R(4_000)],
  );

  const tier1RevRes = compute.computeSalesTaxReturn({
    period: { year: 2026, month: 8 },
    sales: [makeSale(100_000, 18_000)],
    purchases: [makePurchase(55_555.56, 10_000)],
    imports: [],
    exports: [],
    tier1NonPos: { enabled: true, reversal6c: R(1_500) },
  });
  check(
    "Line 6c reversal restores Rs 1,500 making Line 8 = Rs 5,500",
    [tier1RevRes.bySr["6c"].salesTax, tier1RevRes.bySr["8"].salesTax],
    [R(1_500), R(5_500)],
  );

  const badRevRes = compute.computeSalesTaxReturn({
    period: { year: 2026, month: 8 },
    sales: [makeSale(100_000, 18_000)],
    purchases: [makePurchase(55_555.56, 10_000)],
    imports: [],
    exports: [],
    tier1NonPos: { enabled: true, reversal6c: R(7_000) },
  });
  check(
    "Line 6c reversal exceeding Line 6b is blocked",
    [badRevRes.canEstimate, badRevRes.problems.some((p) => p.code === "adjustment_invalid")],
    [false, true],
  );
}

// =========================================================================
// 3. Twelfth Schedule 3% Commercial Import Value Addition Tax (Line 3, 27 -> 30)
// =========================================================================
{
  const commImport = {
    gdNo: "KAPE-COMM-1",
    gdDate: "2026-08-12",
    taxableValue: R(100_000),
    salesTaxPaid: R(18_000),
    valueAdditionTaxPaid: R(3_000),
    importerType: "commercial",
    isCapitalGoods: false,
  };

  // Validate form parsing for 3% VAT
  const formRes = figuresLib.validateFiguresForm({
    ...figuresLib.emptyFiguresForm(),
    section8BCapMode: "excluded_100",
    excludedFrom8B: true,
    imports: [
      {
        gdNo: "KAPE-COMM-1",
        gdDate: "2026-08-12",
        taxableValue: "100,000",
        salesTaxPaid: "18,000",
        valueAdditionTaxPaid: "3,000",
        importerType: "commercial",
        isCapitalGoods: false,
      },
    ],
  });
  check(
    "validateFiguresForm reads 3% commercial import VAT and importerType",
    [
      formRes.ok,
      formRes.value.imports[0].valueAdditionTaxPaid,
      formRes.value.imports[0].importerType,
    ],
    [true, R(3_000), "commercial"],
  );

  // Case A: Output Rs 25,000 absorbs full Rs 21,000 -> Line 27 = 0, Line 32 = 4,000
  const absorbed = compute.computeSalesTaxReturn({
    period: { year: 2026, month: 8 },
    sales: [makeSale(138_888.89, 25_000)],
    purchases: [],
    imports: [commImport],
    exports: [],
    section8B: { excluded: true },
  });
  check(
    "Twelfth Schedule absorbed: Line 3 includes 3% VAT (21,000), Line 27 = 0, Line 37 = 4,000",
    [
      absorbed.bySr["3"].salesTax,
      absorbed.bySr["27"].salesTax,
      absorbed.bySr["30"].salesTax,
      absorbed.bySr["37"].salesTax,
    ],
    [R(21_000), 0, 0, R(4_000)],
  );

  // Case B: Output Rs 19,000 -> excess Rs 2,000 < Rs 3,000 VAT => Line 27 = 2,000, Line 28 = 0, Line 30 = 2,000
  const partialExcess = compute.computeSalesTaxReturn({
    period: { year: 2026, month: 8 },
    sales: [makeSale(105_555.56, 19_000)],
    purchases: [],
    imports: [commImport],
    exports: [],
    section8B: { excluded: true },
  });
  check(
    "Twelfth Schedule partial excess (2,000 < 3,000 VAT): Line 27 = 2,000, Line 28 = 0, Line 30 = 2,000",
    [
      partialExcess.bySr["26"].salesTax,
      partialExcess.bySr["27"].salesTax,
      partialExcess.bySr["28"].salesTax,
      partialExcess.bySr["30"].salesTax,
    ],
    [R(2_000), R(2_000), 0, R(2_000)],
  );

  // Case C: Output Rs 10,000 + Export Refund Rs 8,000 -> Line 26 = 11,000, Line 27 = 3,000, Line 28 = 8,000, Line 29 = 8,000, Line 30 = 3,000
  const exportRefund = compute.computeSalesTaxReturn({
    period: { year: 2026, month: 8 },
    sales: [makeSale(55_555.56, 10_000)],
    purchases: [],
    imports: [commImport],
    exports: [{ documentNo: "EXP-1", documentDate: "2026-08-20", valueExclTax: R(200_000) }],
    adjustments: { refundClaimed29: R(8_000) },
    section8B: { excluded: true },
  });
  check(
    "Twelfth Schedule keeps Line 27 (3,000) non-refundable while allowing refund of normal excess (8,000)",
    [
      exportRefund.canEstimate,
      exportRefund.bySr["26"].salesTax,
      exportRefund.bySr["27"].salesTax,
      exportRefund.bySr["28"].salesTax,
      exportRefund.bySr["29"].salesTax,
      exportRefund.bySr["30"].salesTax,
    ],
    [true, R(11_000), R(3_000), R(8_000), R(8_000), R(3_000)],
  );

  // Case D: Trying to refund into Line 27 (9,000 > 8,000) is refused
  const overRefund = compute.computeSalesTaxReturn({
    period: { year: 2026, month: 8 },
    sales: [makeSale(55_555.56, 10_000)],
    purchases: [],
    imports: [commImport],
    exports: [],
    adjustments: { refundClaimed29: R(9_000) },
    section8B: { excluded: true },
  });
  check(
    "Refund exceeding Line 28 (attempting to refund 3% VAT) is blocked with refund_exceeds_credit",
    [
      overRefund.canEstimate,
      overRefund.problems.some((p) => p.code === "refund_exceeds_credit"),
    ],
    [false, true],
  );
}

// =========================================================================
// 4. Portal Map & Excel Export Round-Trip + UI Source Checks
// =========================================================================
async function checkPortalAndExcel() {
  const aug = getSalesTaxMonthContract("month-2026-08");
  const figures = figuresLib.validateFiguresForm({
    ...figuresLib.emptyFiguresForm(),
    section8BCapMode: "table2_95",
    excludedFrom8B: false,
    tier1NonPosDisallowance: true,
    reversal6c: "500",
    imports: [
      {
        gdNo: "KAPE-COMM-95",
        gdDate: "2026-08-12",
        taxableValue: "100,000",
        salesTaxPaid: "18,000",
        valueAdditionTaxPaid: "3,000",
        importerType: "commercial",
        isCapitalGoods: false,
      },
    ],
  }).value;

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
    businessName: "Table II Retailer",
    registrationNo: aug.registrationNo,
    figures,
    files: {
      sales: { fileName: "sales.xlsx", invoiceCount: 1, valuePaisa: R(1000), taxPaisa: R(180) },
      purchases: { fileName: "purchases.xlsx", invoiceCount: 1, valuePaisa: R(1000), taxPaisa: R(180) },
    },
    result: estResult,
  });

  const portalMap = portalMapLib.buildSalesTaxFbrPortalMap({
    authority: "FBR",
    period: aug.period,
    businessName: "Table II Retailer",
    registrationNo: aug.registrationNo,
    salesGrid: aug.salesGrid,
    purchaseGrid: aug.purchaseGrid,
    figures,
    result: estResult,
    packetFingerprint: built.packet.fingerprint,
  });
  check(
    "Portal map exports section8BCapMode table2_95, capPercent 95, and Annex-B 3% VAT",
    [
      portalMap.section8BCapMode,
      portalMap.section8BCapPercent,
      portalMap.annexB[0].importerType,
      portalMap.annexB[0].valueAdditionTaxPaidRupees,
    ],
    ["table2_95", 95, "commercial", 3000],
  );

  const packBytes = await xlsxLib.buildSalesTaxFbrSummaryPackWorkbook(portalMap);
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(packBytes);
  const summarySheet = book.getWorksheet("STR-7 Summary");
  const annexBSheet = book.getWorksheet("Annex-B (Imports)");

  check(
    "Excel Summary header shows 95% (Table II) and Annex-B includes 3% Value Addition Tax",
    [
      summarySheet.getRow(3).getCell(4).value,
      annexBSheet.getRow(1).getCell(6).value,
      annexBSheet.getRow(2).getCell(3).value,
      annexBSheet.getRow(2).getCell(6).value,
    ],
    ["95% (Table II)", "3% Value Addition Tax (PKR)", "commercial", 3000],
  );

  const figuresUi = read("components/tax/sales-tax/figures-step.tsx");
  const reviewUi = read("components/tax/sales-tax/review-step.tsx");
  check(
    "UI exposes 95% Table II, Tier-1 Section 8B(6), Commercial 3% VAT, and Lines 6b/6c",
    [
      /table2_95/.test(figuresUi),
      /tier1NonPosDisallowance/.test(figuresUi),
      /Twelfth Schedule 3% VAT/.test(figuresUi),
      /"6b", "6c"/.test(reviewUi),
    ],
    [true, true, true, true],
  );

  finish();
}

checkPortalAndExcel().catch((err) => {
  console.error(err);
  process.exit(1);
});
