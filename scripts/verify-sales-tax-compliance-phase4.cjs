/**
 * Phase 4 statutory compliance verification:
 *   1. Eleventh Schedule Sales Tax Withholding (calculator + opt-in Lines 16 & 22)
 *   2. S.R.O. 648(I)/2013 Further Tax exemptions (Third Schedule / Retail Consumers / SRO 648)
 *   3. S.R.O. 709(I)/2025 Digital Invoicing PRAL JSON import, IRN checks, & STGO 01/2026 72h window
 *   4. Offline ATL verification (Rule 12A / Sec 8(1)(l) -> Line 7a + inactive buyer Further Tax risk)
 *   5. Figures round-trip, Portal Map, & Excel summary parity
 */

const path = require("path");
const ExcelJS = require("exceljs");
const { load, R, createChecker } = require("./lib/sales-tax-test-kit.cjs");

const compliance = load("lib/sales-tax/compliance.ts");
const einvoice = load("lib/sales-tax/einvoice.ts");
const checks = load("lib/sales-tax/invoice-checks.ts");
const manual = load("lib/sales-tax/manual-invoices.ts");
const computeReturn = load("lib/sales-tax/compute-return.ts");
const figuresMod = load("lib/sales-tax/figures.ts");
const portalMapMod = load("lib/sales-tax/fbr-portal-map.ts");
const xlsxExport = load("lib/sales-tax/fbr-xlsx-export.ts");

const { check, finish } = createChecker("verify-sales-tax-compliance-phase4");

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
    documentNo: "INV-101",
    documentDate: "2026-08-12",
    saleType: "Goods at standard rate (default)",
    rate: 0.18,
    valueExclTax: R(valueRs),
    salesTax: R(taxRs),
    fixedOrRetailValue: 0,
    extraTax: 0,
    furtherTax: 0,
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

function purchaseRow(valueRs, taxRs, overrides = {}) {
  return {
    sourceRow: 6,
    sellerRegistrationNo: "9876543210987",
    sellerName: "Registered Supplier",
    sellerType: "Registered",
    originProvince: "SINDH",
    destinationProvince: "SINDH",
    documentType: "Purchase Invoice",
    documentNo: "PINV-101",
    documentDate: "2026-08-05",
    purchaseType: "Goods at standard rate (default)",
    rate: 0.18,
    valueExclTax: R(valueRs),
    salesTax: R(taxRs),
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

async function main() {
  // 1. Eleventh Schedule calculator rates & opt-in Lines 16 & 22
  check(
    "1a. Eleventh Schedule 1/5th (active registered)",
    compliance.computeEleventhScheduleWithholding({
      category: "active_registered_general",
      grossValuePaisa: R(100000),
      salesTaxPaisa: R(18000),
    }).withheldPaisa,
    R(3600),
  );
  check(
    "1b. Eleventh Schedule 1/10th (distributor)",
    compliance.computeEleventhScheduleWithholding({
      category: "active_registered_distributor",
      grossValuePaisa: R(100000),
      salesTaxPaisa: R(18000),
    }).withheldPaisa,
    R(1800),
  );
  check(
    "1c. Eleventh Schedule 5% gross (non-ATL company agent)",
    compliance.computeEleventhScheduleWithholding({
      category: "unregistered_company",
      grossValuePaisa: R(100000),
      salesTaxPaisa: 0,
    }).withheldPaisa,
    R(5000),
  );
  check(
    "1d. Eleventh Schedule 2% e-commerce CoD / digital (S. No. 8)",
    [
      compliance.computeEleventhScheduleWithholding({
        category: "ecommerce_cod_or_digital",
        grossValuePaisa: R(100000),
        salesTaxPaisa: R(18000),
      }).withheldPaisa,
      compliance.computeEleventhScheduleWithholding({
        category: "ecommerce_cod_or_digital",
        grossValuePaisa: R(100000),
        salesTaxPaisa: R(18000),
      }).targetLine,
    ],
    [R(2000), "16"],
  );
  check(
    "1e. Eleventh Schedule 80% lead batteries",
    compliance.computeEleventhScheduleWithholding({
      category: "lead_batteries",
      grossValuePaisa: R(100000),
      salesTaxPaisa: R(18000),
    }).withheldPaisa,
    R(14400),
  );

  // STWH opt-in adjustments flow to Line 16 (reduces Line 17) and Line 22 (adds to Line 32)
  const stwhRes = computeReturn.computeSalesTaxReturn({
    period: PERIOD,
    sales: [saleRow(100000, 18000)],
    purchases: [],
    imports: [],
    exports: [],
    stwh: {
      withheldByBuyers16: R(2000),
      withheldAsAgent22: R(5000),
    },
  });
  check("1f. STWH opt-in updates Lines 16, 17, 22, 32", [
    stwhRes.canEstimate,
    stwhRes.bySr["16"].salesTax,
    stwhRes.bySr["17"].salesTax,
    stwhRes.bySr["22"].salesTax,
    stwhRes.bySr["32"].salesTax,
  ], [true, R(2000), R(16000), R(5000), R(21000)]);

  const badStwh = computeReturn.computeSalesTaxReturn({
    period: PERIOD,
    sales: [saleRow(100000, 18000)],
    purchases: [],
    imports: [],
    exports: [],
    stwh: { withheldAsAgent22: -50 },
  });
  check("1g. Negative STWH blocks", badStwh.canEstimate, false);

  // 2. Further Tax S.R.O. 648(I)/2013 Exemptions
  const unregThirdSale = saleRow(800, 180, {
    saleType: "3rd Schedule Goods",
    fixedOrRetailValue: R(1000),
    buyerType: "Unregistered",
    buyerRegistrationNo: "4210112345671",
    furtherTax: 0,
  });
  const retailConsumerSale = saleRow(1000, 180, {
    sourceRow: 7,
    documentNo: "INV-102",
    buyerType: "Retail Consumer",
    buyerRegistrationNo: "",
    furtherTax: 0,
  });
  // Default preserves legacy warning
  check(
    "2a. Default 3rd Schedule unregistered sale still warns further tax",
    checks.checkSalesRows([unregThirdSale], PERIOD).map((p) => p.code),
    ["row_further_tax_missing"],
  );
  // Opt-in S.R.O. 648 exemptions suppress cleanly
  check(
    "2b. Opt-in Third Schedule & Retail Consumer SRO 648 exemptions clear warnings",
    checks.checkSalesRows([unregThirdSale, retailConsumerSale], PERIOD, {
      furtherTaxExemption: {
        exemptThirdSchedule: true,
        exemptRetailConsumers: true,
      },
    }),
    [],
  );
  check(
    "2c. Manual suggestTax default vs furtherTaxExempt option",
    [
      manual.suggestTax(
        "SALES",
        {
          partyType: "Unregistered",
          tradeType: "Goods at standard rate (default)",
          rate: "0.18",
          value: "1000",
          fixedValue: "",
        },
        PERIOD,
      ).furtherTax,
      manual.suggestTax(
        "SALES",
        {
          partyType: "Unregistered",
          tradeType: "Goods at standard rate (default)",
          rate: "0.18",
          value: "1000",
          fixedValue: "",
        },
        PERIOD,
        { furtherTaxExempt: true },
      ).furtherTax,
    ],
    ["40.00", ""],
  );

  // 3. S.R.O. 709(I)/2025 Digital Invoicing PRAL JSON & 72h rule
  const samplePralJson = JSON.stringify({
    invoices: [
      {
        invoiceNumber: "INV-101",
        irn: "IRN-2026-88412",
        invoiceDate: "2026-08-12T10:00:00Z",
        buyerRegistrationType: "Registered",
        buyerNTNCNIC: "1234567890123",
        buyerBusinessName: "Atlas Corp",
        sellerProvince: "SINDH",
        buyerProvince: "PUNJAB",
        items: [
          {
            saleType: "Goods at standard rate (default)",
            rate: "18%",
            valueSalesExcludingST: 100000,
            salesTaxApplicable: 18000,
          },
        ],
      },
    ],
  });
  const parsedJson = einvoice.parseFbrDigitalInvoicesJson(samplePralJson);
  check("3a. PRAL JSON parses cleanly", parsedJson.ok, true);
  if (parsedJson.ok) {
    check("3b. PRAL JSON maps IRN, province, rate & amounts", [
      parsedJson.irnByDocNo["INV-101"],
      parsedJson.rows[0].destinationProvince,
      parsedJson.rows[0].rate,
      parsedJson.rows[0].valueRupees,
      parsedJson.rows[0].salesTaxRupees,
    ], ["IRN-2026-88412", "PUNJAB", "0.18", "100000.00", "18000.00"]);
  }

  const within72 = einvoice.assessEInvoice72HourWindow(
    "2026-08-12T10:00:00Z",
    "2026-08-13T10:00:00Z",
  );
  const expired72 = einvoice.assessEInvoice72HourWindow(
    "2026-08-12T10:00:00Z",
    "2026-08-16T12:00:00Z",
  );
  check("3c. 72-hour window within vs expired", [
    within72.within72Hours,
    within72.hoursRemaining,
    expired72.within72Hours,
    expired72.status,
  ], [true, 48, false, "locked"]);

  const missingIrnProblems = checks.checkSalesRows([saleRow(100000, 18000)], PERIOD, {
    digitalInvoicing: { enabled: true, irnByDocNo: {} },
  });
  check(
    "3d. S.R.O. 709 enabled warns missing_sro709_irn when unmapped",
    missingIrnProblems.map((p) => p.code),
    ["missing_sro709_irn"],
  );
  const mappedIrnProblems = checks.checkSalesRows([saleRow(100000, 18000)], PERIOD, {
    digitalInvoicing: { enabled: true, irnByDocNo: { "INV-101": "IRN-2026-88412" } },
  });
  check("3e. Mapped IRN clears missing_sro709_irn", mappedIrnProblems, []);

  // 4. Offline ATL Verification (Rule 12A / Sec 8(1)(l) -> Line 7a)
  const parsedAtl = compliance.parseAtlStatusList(
    "STRN, STATUS, NAME\n9876543, INACTIVE, NonFiler Supplier\n1234567890123, SUSPENDED, Suspended Buyer\n5555555555555, ACTIVE, Clean Supplier",
  );
  check("4a. parseAtlStatusList parses 3 entries and skips header", parsedAtl.entries.length, 3);

  const atlPurchProblems = checks.checkPurchaseRows(
    [
      purchaseRow(50000, 9000, { sellerRegistrationNo: "9876543210987" }),
      purchaseRow(20000, 3600, {
        sourceRow: 7,
        documentNo: "PINV-102",
        sellerRegistrationNo: "5555555555555",
      }),
    ],
    PERIOD,
    { atlEntries: parsedAtl.entries },
  );
  check(
    "4b. 7-digit NTN matches 13-digit STRN, warns inactive supplier, & drops unknown warning",
    atlPurchProblems.map((p) => p.code),
    ["purchase_supplier_not_active_atl"],
  );

  const atlSaleProblems = checks.checkSalesRows([saleRow(100000, 18000)], PERIOD, {
    atlEntries: parsedAtl.entries,
  });
  check(
    "4c. Inactive/suspended registered buyer warns sale_buyer_inactive_further_tax",
    atlSaleProblems.map((p) => p.code),
    ["sale_buyer_inactive_further_tax"],
  );

  const atlAutoReturn = computeReturn.computeSalesTaxReturn({
    period: PERIOD,
    sales: [saleRow(100000, 18000, { buyerRegistrationNo: "5555555555555" })],
    purchases: [purchaseRow(50000, 9000, { sellerRegistrationNo: "9876543210987" })],
    imports: [],
    exports: [],
    atlRegistry: { entries: parsedAtl.entries, autoApplyLine7a: true },
  });
  check("4d. ATL autoApplyLine7a disallows inactive supplier input on Line 7a", [
    atlAutoReturn.canEstimate,
    atlAutoReturn.bySr["7a"].salesTax,
    atlAutoReturn.bySr["8"].salesTax,
  ], [true, R(9000), 0]);

  // 5. Figures round-trip + PortalMap + Excel export
  check("5a. parseStoredFigures(null) === emptyFigures()", figuresMod.parseStoredFigures(null), figuresMod.emptyFigures());
  const emptyForm = figuresMod.emptyFiguresForm();
  const validated = figuresMod.validateFiguresForm({
    ...emptyForm,
    stwh: {
      withheldByBuyers16: "2000",
      withheldAsAgent22: "5000",
      categoryNote: "E-commerce 2% & Unregistered 5%",
    },
    furtherTaxExemption: {
      exemptAll: false,
      exemptThirdSchedule: true,
      exemptRetailConsumers: true,
      exemptDocNosText: "INV-EX-1",
    },
    digitalInvoicing: {
      enabled: true,
      irnText: "INV-101, IRN-2026-88412",
    },
    atlRegistry: {
      rawText: "9876543, INACTIVE, NonFiler Supplier",
      autoApplyLine7a: true,
    },
  });
  check("5b. validateFiguresForm accepts all Phase 4 configs", validated.ok, true);
  if (validated.ok) {
    const roundTripped = figuresMod.parseStoredFigures(validated.value);
    check("5c. parseStoredFigures round-trips Phase 4 fields", [
      roundTripped.stwh.withheldByBuyers16,
      roundTripped.stwh.withheldAsAgent22,
      roundTripped.furtherTaxExemption.exemptThirdSchedule,
      roundTripped.digitalInvoicing.irnByDocNo["INV-101"],
      roundTripped.atlRegistry.autoApplyLine7a,
    ], [R(2000), R(5000), true, "IRN-2026-88412", true]);

    const pMap = portalMapMod.buildSalesTaxFbrPortalMap({
      authority: "FBR",
      businessName: "Phase 4 Digital Co",
      registrationNo: "3277876190421",
      period: PERIOD,
      salesGrid: null,
      purchaseGrid: null,
      figures: roundTripped,
      result: stwhRes,
      packetFingerprint: "fp-phase4",
    });
    check("5d. PortalMap phase4Compliance populated", [
      pMap.phase4Compliance.stwhBuyers16Rupees,
      pMap.phase4Compliance.stwhAgent22Rupees,
      pMap.phase4Compliance.furtherTaxExemptionActive,
      pMap.phase4Compliance.digitalInvoicingEnabled,
      pMap.phase4Compliance.atlEntriesCount,
    ], [2000, 5000, true, true, 1]);

    const xlsx = await xlsxExport.buildSalesTaxFbrSummaryPackWorkbook(pMap);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(Buffer.from(xlsx));
    const codesFound = [];
    wb.getWorksheet("STR-7 Summary").eachRow((row) => {
      const code = String(row.getCell(2).value || "");
      if (["11TH-SCH", "SRO-709", "RULE-12A"].includes(code)) codesFound.push(code);
    });
    check("5e. STR-7 Summary Excel carries Phase 4 audit lines", codesFound, [
      "11TH-SCH",
      "SRO-709",
      "RULE-12A",
    ]);
  }

  finish();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
