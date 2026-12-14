const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const jitiMod = require("jiti");
const createJiti = jitiMod.createJiti || jitiMod;

const projectRoot = path.resolve(__dirname, "..");
const jiti = createJiti(projectRoot, {
  interopDefault: true,
  alias: {
    "@": projectRoot,
  },
});

const { checkSalesRows, checkPurchaseRows } = jiti("./lib/sales-tax/invoice-checks.ts");
const { computeSalesTaxReturn } = jiti("./lib/sales-tax/compute-return.ts");
const { buildEstimate } = jiti("./lib/sales-tax/estimate.ts");
const { buildSalesTaxFbrPortalMap } = jiti("./lib/sales-tax/fbr-portal-map.ts");
const {
  buildSalesTaxFbrSummaryPackWorkbook,
  buildSalesTaxStr10Workbook,
} = jiti("./lib/sales-tax/fbr-xlsx-export.ts");
const {
  emptyFigures,
  figuresToForm,
  parseStoredFigures,
  validateFiguresForm,
} = jiti("./lib/sales-tax/figures.ts");
const { toPaisa } = jiti("./lib/sales-tax/money.ts");
const { prepareMonth } = jiti("./lib/sales-tax/prepare-month.ts");
const {
  buildStr10AnnualRollup,
  fiscalYearMonths,
  str10DueDateIso,
} = jiti("./lib/sales-tax/str10.ts");
const { PURCHASE_COLUMNS, SALES_COLUMNS } = jiti("./lib/sales-tax/template-reader.ts");
const { PURCHASE_TEMPLATE, SALES_TEMPLATE } = jiti(
  "./lib/sales-tax/rules/fbr-goods/reference.ts",
);
const ExcelJS = require("exceljs");

let passed = 0;
let failed = 0;

async function check(name, fn) {
  try {
    await fn();
    console.log(`  PASS  ${name}`);
    passed += 1;
  } catch (error) {
    console.error(`  FAIL  ${name}`);
    console.error(`        ${error instanceof Error ? error.stack || error.message : String(error)}`);
    failed += 1;
  }
}

function makeSalesRow(overrides = {}) {
  return {
    sourceRow: 6,
    buyerRegistrationNo: "1234567890123",
    buyerName: "Registered Buyer Co",
    buyerType: "Registered",
    originProvince: "SINDH",
    destinationProvince: "SINDH",
    documentType: "Sale Invoice",
    documentNo: "SI-501",
    documentDate: "2026-08-10",
    saleType: "Goods at standard rate (default)",
    rate: 0.18,
    valueExclTax: toPaisa(100000),
    salesTax: toPaisa(18000),
    fixedOrRetailValue: 0,
    furtherTax: 0,
    extraTax: 0,
    totalValuePfad: null,
    stWithheldAtSource: 0,
    exemptionSroNo: "",
    exemptionItemSrNo: "",
    invoiceRefNo: "",
    reason: "",
    petroleumLevyRate: "",
    additionalSalesTaxRate: "",
    ...overrides,
  };
}

function makePurchaseRow(overrides = {}) {
  return {
    sourceRow: 6,
    sellerRegistrationNo: "9988776655443",
    sellerName: "Registered Supplier Co",
    sellerType: "Registered",
    originProvince: "SINDH",
    destinationProvince: "SINDH",
    documentType: "Purchase Invoice",
    documentNo: "PI-501",
    documentDate: "2026-08-09",
    purchaseType: "Goods at standard rate (default)",
    rate: 0.18,
    valueExclTax: toPaisa(60000),
    salesTax: toPaisa(10800),
    fixedRetailValue: 0,
    extraTax: 0,
    fedCharged: null,
    stWithheldAsWhAgent: 0,
    exemptionSroNo: "",
    exemptionItemSrNo: "",
    invoiceRefNo: "",
    reason: "",
    ...overrides,
  };
}

function makeGrid(ref, registrationNo, period, rowsBuilder) {
  const rows = ref.headerRows.map((r) => [...r]);
  const month = String(period.month).padStart(2, "0");
  rows[1][2] = registrationNo;
  rows[1][5] = `${period.year}-${month}-01`;
  rows[2][1] = `${registrationNo}-01/${month}/${period.year}_~_${ref.templateKind}_~_${ref.templateVersion}`;
  rows[2][9] = "0";
  for (const builder of rowsBuilder) {
    const row = new Array(31).fill(null);
    builder(row);
    rows.push(row);
  }
  return rows;
}

function runReturn(overrides = {}) {
  return computeSalesTaxReturn({
    registrationNo: "1112223334445",
    period: { year: 2026, month: 8 },
    sales: [],
    purchases: [],
    imports: [],
    exports: [],
    capitalGoodsRows: [],
    adjustments: emptyFigures().adjustments,
    section8B: { excluded: false },
    ...overrides,
  });
}

(async () => {
  console.log("\n=== Sales Tax Phase 5 Verification ===");

  // 1. Extra Tax opt-in gating & Line 21 computation
  await check("1a. Default checkSalesRows / computeReturn still refuses extraTax > 0", () => {
    const saleWithExtra = makeSalesRow({ extraTax: toPaisa(2000) });
    const problems = checkSalesRows([saleWithExtra], { year: 2026, month: 8 });
    assert.ok(problems.some((p) => p.code === "row_extra_tax"));

    const res = runReturn({
      sales: [saleWithExtra],
    });
    assert.strictEqual(res.canEstimate, false);
    assert.ok(res.problems.some((p) => p.code === "row_extra_tax"));
  });

  await check("1b. Opt-in allowExtraTax feeds Line 21 (100228), Line 32, Line 35 & Annex-C", () => {
    const sale1 = makeSalesRow({ extraTax: toPaisa(2000) });
    const creditNote = makeSalesRow({
      sourceRow: 7,
      documentType: "Credit Note",
      documentNo: "CN-501",
      invoiceRefNo: "SI-501",
      reason: "Return of goods",
      valueExclTax: toPaisa(10000),
      salesTax: toPaisa(1800),
      extraTax: toPaisa(500),
    });

    const problems = checkSalesRows([sale1, creditNote], { year: 2026, month: 8 }, {
      allowExtraTax: true,
    });
    assert.strictEqual(problems.filter((p) => p.severity === "error").length, 0);

    const res = runReturn({
      sales: [sale1, creditNote],
      extraTaxFed: {
        allowExtraTax: true,
        extraTax21: toPaisa(300),
      },
    });
    assert.strictEqual(res.canEstimate, true);
    // Net extra tax = 2000 - 500 + 300 manual = 1800
    assert.strictEqual(res.bySr["21"].code, "100228");
    assert.strictEqual(res.bySr["21"].salesTax, toPaisa(1800));
    // Output net = 18000 - 1800 = 16200; Line 32 = 16200 + 1800 = 18000
    assert.strictEqual(res.bySr["32"].salesTax, toPaisa(18000));
    assert.strictEqual(res.bySr["35"].salesTax, toPaisa(18000));
  });

  // 2. FED in Sales Tax Mode opt-in & Lines 14-20, 33 + Head-wise Payable 100503/100504
  await check("2a. Default checkPurchaseRows still refuses fedCharged > 0", () => {
    const pRow = makePurchaseRow({ fedCharged: toPaisa(1500) });
    const problems = checkPurchaseRows([pRow], { year: 2026, month: 8 });
    assert.ok(problems.some((p) => p.code === "row_unsupported_column"));
  });

  await check("2b. Opt-in allowFedInStMode computes Lines 14/14a/14b/18/19/20/33 & Head-wise 100503/100504", () => {
    const sale = makeSalesRow();
    const purchaseFed = makePurchaseRow({ fedCharged: toPaisa(1500) });
    const res = runReturn({
      sales: [sale],
      purchases: [purchaseFed],
      extraTaxFed: {
        allowFedInStMode: true,
        fedSalesTaxMode14: toPaisa(10000),
        fedSuppliesTax14a: toPaisa(4000),
        fedVatMode14b: toPaisa(5000),
        fedPayable18: toPaisa(2000),
        fedInput19: toPaisa(500),
        fedBalance20: toPaisa(5000),
        fedPayable33: toPaisa(7000),
      },
    });
    assert.strictEqual(res.canEstimate, true);
    assert.strictEqual(res.bySr["14"].code, "100217");
    assert.strictEqual(res.bySr["14"].salesTax, toPaisa(10000));
    assert.strictEqual(res.bySr["14a"].code, "100218");
    assert.strictEqual(res.bySr["14a"].salesTax, toPaisa(4000));
    assert.strictEqual(res.bySr["14b"].code, "100219");
    assert.strictEqual(res.bySr["14b"].salesTax, toPaisa(5000));
    assert.strictEqual(res.bySr["18"].code, "100223");
    assert.strictEqual(res.bySr["18"].salesTax, toPaisa(2000));
    // Line 19 = 1500 from purchase workbook + 500 manual = 2000
    assert.strictEqual(res.bySr["19"].code, "100209");
    assert.strictEqual(res.bySr["19"].salesTax, toPaisa(2000));
    assert.strictEqual(res.bySr["20"].code, "100208");
    assert.strictEqual(res.bySr["20"].salesTax, toPaisa(5000));
    assert.strictEqual(res.bySr["33"].code, "100408");
    assert.strictEqual(res.bySr["33"].salesTax, toPaisa(7000));
    // Sales output = 18000, admissible input = 10800 -> net ST = 7200; + 14b (5000) + 18 (2000) = 14200 on Line 32
    assert.strictEqual(res.bySr["32"].salesTax, toPaisa(14200));
    // Line 35 = Line 32 (14200) + Line 33 (7000) = 21200
    assert.strictEqual(res.bySr["35"].salesTax, toPaisa(21200));

    const salesGrid = makeGrid(SALES_TEMPLATE, "1112223334445", { year: 2026, month: 8 }, [
      (r) => {
        r[SALES_COLUMNS.sr] = 1;
        r[SALES_COLUMNS.partyRegistrationNo] = "1234567890123";
        r[SALES_COLUMNS.partyName] = "Registered Buyer Co";
        r[SALES_COLUMNS.partyType] = "Registered";
        r[SALES_COLUMNS.originProvince] = "SINDH";
        r[SALES_COLUMNS.destinationProvince] = "SINDH";
        r[SALES_COLUMNS.documentType] = "Sale Invoice";
        r[SALES_COLUMNS.documentNo] = "SI-501";
        r[SALES_COLUMNS.documentDate] = "2026-08-10";
        r[SALES_COLUMNS.saleType] = "Goods at standard rate (default)";
        r[SALES_COLUMNS.rate] = 0.18;
        r[SALES_COLUMNS.value] = 100000;
        r[SALES_COLUMNS.salesTax] = 18000;
        r[SALES_COLUMNS.extraTax] = 1200;
      },
    ]);
    const purchaseGrid = makeGrid(PURCHASE_TEMPLATE, "1112223334445", { year: 2026, month: 8 }, [
      (r) => {
        r[PURCHASE_COLUMNS.sr] = 1;
        r[PURCHASE_COLUMNS.partyRegistrationNo] = "9988776655443";
        r[PURCHASE_COLUMNS.partyName] = "Registered Supplier Co";
        r[PURCHASE_COLUMNS.partyType] = "Registered";
        r[PURCHASE_COLUMNS.originProvince] = "SINDH";
        r[PURCHASE_COLUMNS.destinationProvince] = "SINDH";
        r[PURCHASE_COLUMNS.documentType] = "Purchase Invoice";
        r[PURCHASE_COLUMNS.documentNo] = "PI-501";
        r[PURCHASE_COLUMNS.documentDate] = "2026-08-09";
        r[PURCHASE_COLUMNS.purchaseType] = "Goods at standard rate (default)";
        r[PURCHASE_COLUMNS.rate] = 0.18;
        r[PURCHASE_COLUMNS.value] = 60000;
        r[PURCHASE_COLUMNS.salesTax] = 10800;
        r[PURCHASE_COLUMNS.fedCharged] = 1500;
      },
    ]);

    const figs = emptyFigures();
    figs.extraTaxFed = {
      allowExtraTax: true,
      allowFedInStMode: true,
      fedVatMode14b: toPaisa(5000),
      fedPayable18: toPaisa(2000),
      fedPayable33: toPaisa(7000),
    };
    const est = buildEstimate({
      registrationNo: "1112223334445",
      period: { year: 2026, month: 8 },
      salesGrid,
      purchaseGrid,
      figures: figs,
    });
    assert.strictEqual(est.canEstimate, true);
    assert.strictEqual(est.bySr["21"].salesTax, toPaisa(1200));
    assert.strictEqual(est.bySr["19"].salesTax, toPaisa(1500));

    const map = buildSalesTaxFbrPortalMap({
      authority: "FBR",
      period: { year: 2026, month: 8 },
      businessName: "Phase 5 Co",
      registrationNo: "1112223334445",
      salesGrid,
      purchaseGrid,
      figures: figs,
      result: est,
      packetFingerprint: "fp-phase5",
    });
    assert.strictEqual(map.annexC[0].extraTaxRupees, 1200);
    assert.strictEqual(map.annexA[0].fedChargedRupees, 1500);
    const vatHead = map.headWisePayable.find((h) => h.irisCode === "100503");
    const nonStFedHead = map.headWisePayable.find((h) => h.irisCode === "100504");
    assert.ok(vatHead && vatHead.headCode === "802367" && vatHead.payableRupees === 7000);
    assert.ok(nonStFedHead && nonStFedHead.headCode === "802485" && nonStFedHead.payableRupees === 7000);
    assert.ok(map.phase5Compliance && map.phase5Compliance.extraTax21Rupees === 1200);
  });

  // 3. Section 8(1) Non-Adjustable Purchases schedule -> Line 6a & Figures parity
  await check("3a. Section 8(1) Non-Adjustable schedule auto-applies to Line 6a (100109)", () => {
    const res = runReturn({
      sales: [makeSalesRow()],
      purchases: [makePurchaseRow()],
      adjustments: {
        ...emptyFigures().adjustments,
        inadmissible6a: toPaisa(500),
      },
      nonAdjustablePurchases: {
        autoApplyLine6a: true,
        items: [
          { clause: "8(1)(h)", description: "Office cement & steel", sourceRow: 6, taxPaisa: toPaisa(1200) },
          { clause: "8(1)(i)", description: "Director sedan vehicle", taxPaisa: toPaisa(2000) },
          { clause: "8(1)(j)", description: "Client lunch entertainment", taxPaisa: toPaisa(300) },
        ],
      },
    });
    assert.strictEqual(res.canEstimate, true);
    // 500 manual + 3500 schedule = 4000
    assert.strictEqual(res.bySr["6a"].code, "100109");
    assert.strictEqual(res.bySr["6a"].salesTax, toPaisa(4000));
    assert.ok(res.bySr["6a"].note.includes("section 8(1) non-adjustable purchases"));
    // 10800 input - 4000 = 6800 admissible on Line 8
    assert.strictEqual(res.bySr["8"].salesTax, toPaisa(6800));
  });

  await check("3b. emptyFigures / parseStoredFigures preserve legacy keys + Phase 5 round-trip", () => {
    const empty = emptyFigures();
    assert.deepStrictEqual(parseStoredFigures(null), empty);
    assert.strictEqual("extraTaxFed" in empty, false);
    assert.strictEqual("nonAdjustablePurchases" in empty, false);

    const form = figuresToForm(empty);
    form.extraTaxFed = {
      allowExtraTax: true,
      extraTax21: "1500",
      allowFedInStMode: true,
      fedSalesTaxMode14: "5000",
      fedSuppliesTax14a: "",
      fedVatMode14b: "1200",
      fedPayable18: "",
      fedInput19: "",
      fedBalance20: "",
      fedPayable33: "800",
    };
    form.nonAdjustablePurchases = {
      autoApplyLine6a: true,
      items: [
        { clause: "8(1)(i)", description: "Staff car", sourceRow: "6", tax: "2500" },
      ],
    };
    const validated = validateFiguresForm(form);
    assert.strictEqual(validated.ok, true);
    const reparsed = parseStoredFigures(validated.value);
    assert.strictEqual(reparsed.extraTaxFed.allowExtraTax, true);
    assert.strictEqual(reparsed.extraTaxFed.extraTax21, toPaisa(1500));
    assert.strictEqual(reparsed.extraTaxFed.fedPayable33, toPaisa(800));
    assert.strictEqual(reparsed.nonAdjustablePurchases.autoApplyLine6a, true);
    assert.strictEqual(reparsed.nonAdjustablePurchases.items[0].clause, "8(1)(i)");
    assert.strictEqual(reparsed.nonAdjustablePurchases.items[0].taxPaisa, toPaisa(2500));
  });

  // 4. STR-10 Annual Rollup & Excel Export (Rule 17)
  await check("4a. Rule 17 STR-10 fiscalYearMonths, str10DueDateIso & multi-month reconciliation", () => {
    const periods = fiscalYearMonths(2025);
    assert.strictEqual(periods.length, 12);
    assert.deepStrictEqual(periods[0], { year: 2025, month: 7 });
    assert.deepStrictEqual(periods[11], { year: 2026, month: 6 });
    assert.strictEqual(str10DueDateIso(2025), "2026-09-30");

    const jul = runReturn({
      period: { year: 2025, month: 7 },
      sales: [makeSalesRow({ documentDate: "2025-07-15", extraTax: toPaisa(1000) })],
      purchases: [makePurchaseRow({ documentDate: "2025-07-10" })],
      adjustments: {
        ...emptyFigures().adjustments,
        creditBroughtForward: toPaisa(2000),
      },
      extraTaxFed: { allowExtraTax: true, fedPayable33: toPaisa(500) },
    });
    const jun = runReturn({
      period: { year: 2026, month: 6 },
      sales: [makeSalesRow({ documentDate: "2026-06-20" })],
      purchases: [makePurchaseRow({ documentDate: "2026-06-18" })],
      exports: [{ documentNo: "EXP-1", documentDate: "2026-06-21", valueExclTax: toPaisa(50000) }],
    });

    const rollup = buildStr10AnnualRollup({
      businessName: "Karachi Textiles (Pvt) Ltd",
      registrationNo: "1112223334445",
      startYear: 2025,
      monthlyFilings: [
        {
          filingId: "f-jul",
          period: { year: 2025, month: 7 },
          status: "SUBMITTED",
          fbrReferenceNo: "CPR-JUL",
          canEstimate: true,
          lines: jul.lines,
        },
        {
          filingId: "f-jun",
          period: { year: 2026, month: 6 },
          status: "DRAFT",
          fbrReferenceNo: null,
          canEstimate: true,
          lines: jun.lines,
        },
      ],
      annualAdjustments: {
        rebatesAndDrawbacksPaisa: toPaisa(10000),
        commissionAndBrokeragePaisa: toPaisa(2000),
      },
      todayIso: "2026-10-05",
    });

    assert.strictEqual(rollup.financialYearLabel, "FY 2025-26");
    assert.strictEqual(rollup.dueDateIso, "2026-09-30");
    assert.strictEqual(rollup.isOverdue, true);
    assert.strictEqual(rollup.coveredMonthCount, 2);
    assert.strictEqual(rollup.missingMonths.length, 10);
    assert.strictEqual(rollup.unfiledMonths.length, 1);
    assert.strictEqual(rollup.section9Turnover.localTaxableGrossRupees, 200000);
    assert.strictEqual(rollup.section9Turnover.zeroRatedExportRupees, 50000);
    assert.strictEqual(rollup.section9Turnover.reconciledAnnualTurnoverRupees, 258000);
    assert.strictEqual(rollup.section10Summary.openingCreditRupees, 2000);
    assert.strictEqual(rollup.section10Summary.totalExtraAndFedRupees, 1500);
  });

  await check("4b. STR-10 & STR-7 Excel workbooks export cleanly and round-trip in ExcelJS", async () => {
    const res = runReturn({
      sales: [makeSalesRow({ extraTax: toPaisa(1000) })],
      purchases: [makePurchaseRow({ fedCharged: toPaisa(500) })],
      extraTaxFed: { allowExtraTax: true, allowFedInStMode: true, fedPayable33: toPaisa(600) },
      nonAdjustablePurchases: {
        autoApplyLine6a: true,
        items: [{ clause: "8(1)(h)", description: "Tiles", taxPaisa: toPaisa(400) }],
      },
    });
    const figs = emptyFigures();
    figs.extraTaxFed = { allowExtraTax: true, allowFedInStMode: true, fedPayable33: toPaisa(600) };
    figs.nonAdjustablePurchases = {
      autoApplyLine6a: true,
      items: [{ clause: "8(1)(h)", description: "Tiles", taxPaisa: toPaisa(400) }],
    };
    const map = buildSalesTaxFbrPortalMap({
      authority: "FBR",
      period: { year: 2026, month: 8 },
      businessName: "Phase 5 Export Co",
      registrationNo: "1112223334445",
      salesGrid: null,
      purchaseGrid: null,
      figures: figs,
      result: res,
      packetFingerprint: "fp-xlsx-5",
    });

    const str7Bytes = await buildSalesTaxFbrSummaryPackWorkbook(map);
    const wb7 = new ExcelJS.Workbook();
    await wb7.xlsx.load(Buffer.from(str7Bytes));
    const sum7 = wb7.getWorksheet("STR-7 Summary");
    assert.ok(sum7);
    const text7 = sum7.getSheetValues().flat().join(" ");
    assert.ok(text7.includes("Extra Tax on specified goods"));
    assert.ok(text7.includes("FED in ST Mode"));
    assert.ok(text7.includes("Non-Adjustable Purchases Schedule"));

    const rollup = buildStr10AnnualRollup({
      businessName: "Phase 5 Export Co",
      registrationNo: "1112223334445",
      startYear: 2026,
      monthlyFilings: [
        {
          filingId: "f-aug",
          period: { year: 2026, month: 8 },
          status: "SUBMITTED",
          canEstimate: true,
          lines: res.lines,
        },
      ],
      todayIso: "2026-11-23",
    });
    const str10Bytes = await buildSalesTaxStr10Workbook(rollup);
    const wb10 = new ExcelJS.Workbook();
    await wb10.xlsx.load(Buffer.from(str10Bytes));
    assert.ok(wb10.getWorksheet("STR-10 Summary"));
    const monthly = wb10.getWorksheet("Monthly Breakdown (Jul-Jun)");
    assert.ok(monthly);
    assert.strictEqual(monthly.rowCount, 13); // 1 header + 12 FY months
  });

  // 5. Static wiring checks
  await check("5. STR-10 route, server actions, ReviewStep & FiguresStep UI wiring", () => {
    const annualPage = fs.readFileSync(
      path.join(projectRoot, "app/tax/sales-tax/annual/page.tsx"),
      "utf8",
    );
    assert.ok(annualPage.includes("getServerSession"));
    assert.ok(annualPage.includes("Str10AnnualView"));

    const fbrActions = fs.readFileSync(
      path.join(projectRoot, "app/actions/sales-tax-fbr.ts"),
      "utf8",
    );
    assert.ok(fbrActions.includes("getSalesTaxStr10Action"));
    assert.ok(fbrActions.includes("exportSalesTaxStr10ExcelAction"));

    const reviewStep = fs.readFileSync(
      path.join(projectRoot, "components/tax/sales-tax/review-step.tsx"),
      "utf8",
    );
    for (const sr of ['"14"', '"14a"', '"14b"', '"18"', '"19"', '"20"', '"21"', '"33"']) {
      assert.ok(reviewStep.includes(sr), `Missing ${sr} in ReviewStep`);
    }

    const figuresStep = fs.readFileSync(
      path.join(projectRoot, "components/tax/sales-tax/figures-step.tsx"),
      "utf8",
    );
    assert.ok(figuresStep.includes("allowExtraTax"));
    assert.ok(figuresStep.includes("allowFedInStMode"));
    assert.ok(figuresStep.includes("autoApplyLine6a"));
  });

  console.log(`\nPhase 5 Verification Summary: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
})();
