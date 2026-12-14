/**
 * Phase 3 statutory compliance verification:
 *   1. S.R.O. 2271(I)/2026 additive STR-7 lines (1a, 7c, 10a, 12, 23b, 23c, 34a, 34b, 35a, 38)
 *   2. Default return / legacy figures backward-compatibility
 *   3. Head-wise payable mapping (802341, 802366, C03924, C0350D, POS-FEE)
 *   4. Annex-H FASTER refund stock statement validation, reconciliation, & Excel 6th tab
 *   5. Electron read-only tour census expansion & S.R.O. 2271 alias matching
 */

const fs = require("fs");
const path = require("path");
const ExcelJS = require("exceljs");
const { load, projectRoot, R, createChecker } = require("./lib/sales-tax-test-kit.cjs");

const computeReturn = load("lib/sales-tax/compute-return.ts");
const figuresMod = load("lib/sales-tax/figures.ts");
const portalMapMod = load("lib/sales-tax/fbr-portal-map.ts");
const xlsxExport = load("lib/sales-tax/fbr-xlsx-export.ts");
const tour = require(path.join(projectRoot, "tr-filing-agent/iris-sales-tax-tour.js"));

const { check, finish } = createChecker("verify-sales-tax-compliance-phase3");

const PERIOD = { year: 2026, month: 8 };

function saleRow(valueRs, taxRs, overrides = {}) {
  return {
    sourceRow: 6,
    buyerRegistrationNo: "1234567890123",
    buyerName: "Registered Buyer",
    buyerType: "Registered",
    originProvince: "SINDH",
    destinationProvince: "SINDH",
    documentType: "Sale Invoice",
    documentNo: "INV-1",
    documentDate: "2026-08-10",
    hsCode: "",
    saleType: "Goods at standard rate (default)",
    rate: 0.18,
    uom: "",
    quantity: null,
    valueExclTax: R(valueRs),
    salesTax: R(taxRs),
    fixedOrRetailValue: 0,
    furtherTax: 0,
    extraTax: 0,
    stWithheldAtSource: 0,
    exemptionSroNo: "",
    exemptionItemSrNo: "",
    invoiceRefNo: "",
    reason: "",
    totalValuePfad: null,
    petroleumLevyRate: "",
    fedCharged: null,
    additionalSalesTaxRate: "",
    ...overrides,
  };
}

function purchaseRow(valueRs, taxRs, overrides = {}) {
  return {
    sourceRow: 6,
    sellerRegistrationNo: "9876543210987",
    sellerName: "Registered Supplier",
    sellerType: "Registered",
    originProvince: "SINDH",
    destinationProvince: "SINDH",
    documentType: "Purchase Invoice",
    documentNo: "PINV-1",
    documentDate: "2026-08-05",
    hsCode: "",
    purchaseType: "Goods at standard rate (default)",
    rate: 0.18,
    uom: "",
    quantity: null,
    valueExclTax: R(valueRs),
    salesTax: R(taxRs),
    fixedRetailValue: 0,
    stWithheldAsWhAgent: 0,
    exemptionSroNo: "",
    exemptionItemSrNo: "",
    invoiceRefNo: "",
    reason: "",
    extraTax: 0,
    fedCharged: null,
    ...overrides,
  };
}

async function main() {
  // 1. Default return preserves exact math while surfacing S.R.O. 2271 codes
  const baseRes = computeReturn.computeSalesTaxReturn({
    period: PERIOD,
    sales: [saleRow(100000, 18000)],
    purchases: [purchaseRow(50000, 9000)],
    imports: [],
    exports: [],
  });
  check("1a. Default canEstimate", baseRes.canEstimate, true);
  check(
    "1b. Default line codes follow S.R.O. 2271",
    [
      baseRes.bySr["1a"].code,
      baseRes.bySr["6"].code,
      baseRes.bySr["7c"].code,
      baseRes.bySr["8"].code,
      baseRes.bySr["10a"].code,
      baseRes.bySr["12"].code,
      baseRes.bySr["22"].code,
      baseRes.bySr["23"].code,
      baseRes.bySr["23a"].code,
      baseRes.bySr["23b"].code,
      baseRes.bySr["23c"].code,
      baseRes.bySr["34a"].code,
      baseRes.bySr["34b"].code,
      baseRes.bySr["35a"].code,
      baseRes.bySr["38"].code,
    ],
    [
      "100117",
      "100106",
      "100113",
      "100108",
      "100006",
      "100227",
      "100213",
      "100214",
      "100221",
      "100222",
      "100229",
      "100417",
      "100418",
      "100402",
      "100407",
    ],
  );
  check("1c. Default Line 5 / 32 / 37 unchanged", [
    baseRes.bySr["5"].salesTax,
    baseRes.bySr["32"].salesTax,
    baseRes.bySr["35"].salesTax,
    baseRes.bySr["37"].salesTax,
  ], [R(9000), R(9000), R(9000), R(9000)]);

  // 2. S.R.O. 2271 additive lines math:
  //    sales tax = 18,000; purchases = 9,000 + Line 1a (1,000) => Line 5 = 10,000 (<= 90% of 18,000 = 16,200)
  //    Line 32 = (18,000 - 10,000) + 10a(500) + 12(1,500) + 23b(300) + 23c(700) = 11,000
  //    Line 35 = Line 32(11,000) + 34a(200) + 34b(400) = 11,600
  //    Line 35a (POS Fee 150) stays separate from Line 35/37!
  const sroRes = computeReturn.computeSalesTaxReturn({
    period: PERIOD,
    sales: [saleRow(100000, 18000)],
    purchases: [purchaseRow(50000, 9000)],
    imports: [],
    exports: [],
    sro2271: {
      steelMelterInput1a: R(1000),
      balanceDisallowed7c: R(250),
      eighthSchSpecial10a: R(500),
      bricksFixedTax12: R(1500),
      extraTaxSro1222_23b: R(300),
      steelMelterOutput23c: R(700),
      climateSupportLevy34a: R(200),
      nevAdoptionLevy34b: R(400),
      posServiceFee35a: R(150),
      refundBankIban: "PK36SCBL0000001123456702",
    },
  });
  check("2a. S.R.O. 2271 Line 5 includes Line 1a", sroRes.bySr["5"].salesTax, R(10000));
  check("2b. S.R.O. 2271 Line 32 includes 10a/12/23b/23c", sroRes.bySr["32"].salesTax, R(11000));
  check("2c. S.R.O. 2271 Line 35 includes 34a/34b (not 35a)", sroRes.bySr["35"].salesTax, R(11600));
  check("2d. S.R.O. 2271 Line 35a & 38 populated", [
    sroRes.bySr["35a"].salesTax,
    sroRes.bySr["38"].note,
    sroRes.bySr["7c"].salesTax,
  ], [R(150), "PK36SCBL0000001123456702", R(250)]);

  // 3. Negative S.R.O. 2271 input blocked cleanly
  const badSro = computeReturn.computeSalesTaxReturn({
    period: PERIOD,
    sales: [saleRow(100000, 18000)],
    purchases: [],
    imports: [],
    exports: [],
    sro2271: { climateSupportLevy34a: -100 },
  });
  check(
    "3. Negative S.R.O. 2271 input blocks",
    [badSro.canEstimate, badSro.problems.some((p) => p.code === "adjustment_invalid")],
    [false, true],
  );

  // 4. Figures validation & round-trip: empty remains unchanged, active sro2271 + annexH persist
  check("4a. parseStoredFigures(null) matches emptyFigures()", figuresMod.parseStoredFigures(null), figuresMod.emptyFigures());
  const emptyForm = figuresMod.emptyFiguresForm();
  const validForm = figuresMod.validateFiguresForm({
    ...emptyForm,
    adjustments: {
      ...emptyForm.adjustments,
      creditBroughtForward: "5000",
      refundClaimed29: "2000",
    },
    sro2271: {
      steelMelterInput1a: "",
      balanceDisallowed7c: "",
      eighthSchSpecial10a: "500",
      bricksFixedTax12: "",
      extraTaxSro1222_23b: "",
      steelMelterOutput23c: "",
      climateSupportLevy34a: "200",
      nevAdoptionLevy34b: "",
      posServiceFee35a: "150",
      refundBankIban: "pk36 scbl 0000 0011 2345 6702",
    },
    annexH: [
      {
        hsCode: "5205.1100",
        description: "Cotton Yarn",
        uom: "Kg",
        openingQty: "100",
        openingValue: "25000",
        openingTax: "5000",
        purchasedQty: "200",
        purchasedValue: "50000",
        purchasedTax: "9000",
        consumedLocalQty: "150",
        consumedLocalValue: "35000",
        consumedLocalTax: "7000",
        consumedExportQty: "100",
        consumedExportValue: "25000",
        consumedExportTax: "5000",
      },
    ],
  });
  check("4b. validateFiguresForm succeeds for valid S.R.O. 2271 & Annex-H", validForm.ok, true);
  if (validForm.ok) {
    check("4c. IBAN normalized uppercase without spaces", validForm.value.sro2271.refundBankIban, "PK36SCBL0000001123456702");
    const sum = figuresMod.summarizeAnnexHRows(validForm.value.annexH);
    check("4d. Annex-H Closing Qty/Tax formula", [
      sum.rows[0].closingQty,
      sum.rows[0].closingTaxPaisa,
      sum.totalClosingTaxPaisa,
    ], [50, R(2000), R(2000)]);
    const reparsed = figuresMod.parseStoredFigures(validForm.value);
    check("4e. parseStoredFigures round-trip", [
      reparsed.sro2271.eighthSchSpecial10a,
      reparsed.annexH.length,
      reparsed.annexH[0].hsCode,
    ], [R(500), 1, "5205.1100"]);
  }

  // Consumed > Opening + Purchased must fail validation
  const badAnnexH = figuresMod.validateFiguresForm({
    ...emptyForm,
    annexH: [
      {
        hsCode: "5205",
        description: "Over-consumed yarn",
        uom: "Kg",
        openingQty: "10",
        openingValue: "1000",
        openingTax: "180",
        purchasedQty: "0",
        purchasedValue: "0",
        purchasedTax: "0",
        consumedLocalQty: "15",
        consumedLocalValue: "1000",
        consumedLocalTax: "180",
        consumedExportQty: "0",
        consumedExportValue: "0",
        consumedExportTax: "0",
      },
    ],
  });
  check("4f. Annex-H over-consumption rejected", badAnnexH.ok, false);

  // 5. Annex-H reconciliation inside computeSalesTaxReturn:
  //    Export-only month: creditBroughtForward=5,000, purchase tax=9,000 (Line 5), refund=12,000 => Line 30=2,000
  const matchedRefundRes = computeReturn.computeSalesTaxReturn({
    period: PERIOD,
    sales: [],
    purchases: [purchaseRow(50000, 9000)],
    imports: [],
    exports: [{ documentNo: "EXP-1", documentDate: "2026-08-20", valueExclTax: R(100000) }],
    adjustments: { creditBroughtForward: R(5000), refundClaimed29: R(12000) },
    annexH: validForm.ok ? validForm.value.annexH : [],
  });
  check(
    "5a. Matched Annex-H clears refund_needs_annex_h and mismatch",
    [
      matchedRefundRes.canEstimate,
      matchedRefundRes.bySr["30"].salesTax,
      matchedRefundRes.problems.some((p) => p.code === "refund_needs_annex_h"),
      matchedRefundRes.problems.some((p) => p.code === "annex_h_reconciliation_mismatch"),
    ],
    [true, R(2000), false, false],
  );

  // Mismatched Annex-H warns
  const mismatchRefundRes = computeReturn.computeSalesTaxReturn({
    period: PERIOD,
    sales: [],
    purchases: [purchaseRow(50000, 9000)],
    imports: [],
    exports: [{ documentNo: "EXP-1", documentDate: "2026-08-20", valueExclTax: R(100000) }],
    adjustments: { creditBroughtForward: R(5000), refundClaimed29: R(1000) },
    annexH: validForm.ok ? validForm.value.annexH : [],
  });
  check(
    "5b. Mismatched Annex-H vs Line 30 warns",
    mismatchRefundRes.problems.some((p) => p.code === "annex_h_reconciliation_mismatch"),
    true,
  );

  // 6. Head-wise Payable & Excel 6th sheet export
  const figuresForMap = validForm.ok ? validForm.value : figuresMod.emptyFigures();
  const portalMap = portalMapMod.buildSalesTaxFbrPortalMap({
    businessName: "Phase 3 Steel & Exports",
    registrationNo: "3277876190421",
    period: PERIOD,
    salesGrid: null,
    purchaseGrid: null,
    figures: figuresForMap,
    result: sroRes,
    packetFingerprint: "fp-phase3",
  });
  check(
    "6a. Head-wise payable populated cleanly",
    portalMap.headWisePayable.map((h) => [h.irisCode, h.headCode, h.payableRupees]),
    [
      ["100501", "802341", 11000],
      ["100502", "802366", 0],
      ["100508", "C03924", 200],
      ["100509", "C0350D", 400],
      ["100402", "POS-FEE", 150],
    ],
  );
  check("6b. PortalMap carries Annex-H rows with Closing Balance", [
    portalMap.annexH.length,
    portalMap.annexH[0].closingQty,
    portalMap.annexH[0].closingTaxRupees,
  ], [1, 50, 2000]);

  const xlsxBytes = await xlsxExport.buildSalesTaxFbrSummaryPackWorkbook(portalMap);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(Buffer.from(xlsxBytes));
  check(
    "6c. Workbook adds 6th sheet 'Annex-H (Refund Stock)' when Annex-H present",
    wb.worksheets.map((w) => w.name),
    [
      "STR-7 Summary",
      "Annex-C (Sales)",
      "Annex-A (Purchases)",
      "Annex-B (Imports)",
      "Annex-D (Exports)",
      "Annex-H (Refund Stock)",
    ],
  );
  const str7Sheet = wb.getWorksheet("STR-7 Summary");
  let foundClimateHead = false;
  str7Sheet.eachRow((row) => {
    if (String(row.getCell(2).value || "") === "100508" && row.getCell(6).value === 200) {
      foundClimateHead = true;
    }
  });
  check("6d. STR-7 Summary sheet includes Head-wise Payable rows", foundClimateHead, true);

  // Without Annex-H, still 5 sheets!
  const defaultMap = portalMapMod.buildSalesTaxFbrPortalMap({
    businessName: "Standard Trader",
    registrationNo: "3277876190421",
    period: PERIOD,
    salesGrid: null,
    purchaseGrid: null,
    figures: figuresMod.emptyFigures(),
    result: baseRes,
    packetFingerprint: "fp-default",
  });
  const defaultBytes = await xlsxExport.buildSalesTaxFbrSummaryPackWorkbook(defaultMap);
  const defaultWb = new ExcelJS.Workbook();
  await defaultWb.xlsx.load(Buffer.from(defaultBytes));
  check("6e. Default workbook keeps 5 core sheets", defaultWb.worksheets.length, 5);

  // 7. Electron tour S.R.O. 2271 codes + alias readback + Annex-H vs Annex-H1 detection
  for (const expectedCode of [
    "100117", "100113", "100001", "100006", "100222", "100227", "100229",
    "100402", "100407", "100417", "100418", "100501", "100508", "100509",
  ]) {
    check(`7a. Tour STR7_KNOWN_CODES includes ${expectedCode}`, tour.STR7_KNOWN_CODES.includes(expectedCode), true);
  }
  const sroDomCensus = {
    url: "https://iris.fbr.gov.pk/declaration/str7",
    salesTaxTabs: [{ label: "Annex-H1", active: false }, { label: "Annex-L", active: false }],
    fileInputs: [],
    tableRows: [
      {
        cells: ["9", "100001", "Domestic Sales", "100,000", "18,000"],
        inputs: [null, null, null, null, { id: "inp-100001", dataCode: "100001", value: "18,000", disabled: true }],
        dataCode: "100001",
      },
    ],
    standaloneInputs: [],
    bodySnippet: "STR-7 Sales Tax Return Annex-H1 Annex-L 100001",
  };
  const screenCheck = tour.classifySalesTaxPortalScreen(sroDomCensus);
  check("7b. Screen detects Annex-H1 and Annex-L without false-matching Annex-H", [
    screenCheck.hasStr7Screen,
    screenCheck.annexTabsFound.includes("Annex-H1"),
    screenCheck.annexTabsFound.includes("Annex-L"),
    screenCheck.annexTabsFound.includes("Annex-H"),
  ], [true, true, true, false]);
  const aliasReadback = tour.verifyStr7Readback(sroDomCensus, {
    str7Lines: [
      { sr: "9", irisCode: "100201", description: "Supplies", salesTaxRupees: 18000 },
    ],
  });
  check("7c. verifyStr7Readback aliases 100201 <-> 100001 cleanly", aliasReadback.matched, 1);

  // Guard static review check
  const reviewSrc = fs.readFileSync(
    path.join(projectRoot, "components/tax/sales-tax/review-step.tsx"),
    "utf8",
  );
  check("8. ReviewStep renders Head-wise Payable & Annex-H sections", [
    reviewSrc.includes("Head-wise payable breakdown"),
    reviewSrc.includes("Annex-H input stock summary"),
  ], [true, true]);

  finish();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
