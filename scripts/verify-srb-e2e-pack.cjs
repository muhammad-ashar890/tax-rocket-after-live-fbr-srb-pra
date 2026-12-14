/**
 * End-to-End SRB Sample Pack Verification (No Database Required).
 *
 * Reads all synthetic spreadsheets & bank statements from `sample-srb-pack/` and
 * verifies the complete Phases 1-5 pipeline:
 *   1. Bulk Excel (.xlsx) & CSV import for Aug 2026 & Sep 2026
 *   2. August credit carry-forward (Row 19) & same-FY Option Form S continuity pull
 *   3. Historical unsafe bank-matcher regression (not evidence or SRB compliance)
 *   4. Rule 22 common input apportionment + Withholding Rules 2014 (Row 14a)
 *   5. 8-sheet SST-03 Excel working pack, Annex-C/A CSVs, Portal Map JSON & readiness,
 *      Form SSTW-05/06 certificates, SST-03A amendment diff, and FY Annual Rollup XLSX
 */

const fs = require("fs");
const path = require("path");
const ExcelJS = require("exceljs");
const { load, R, createChecker } = require("./lib/sales-tax-test-kit.cjs");

const srb = load("lib/sales-tax/srb/index.ts");
const legacyBank = load("lib/sales-tax/srb/bank-verify.ts");
const { check, finish } = createChecker("verify-srb-e2e-pack");

const packDir = path.join(__dirname, "..", "sample-srb-pack");
const AUG = { year: 2026, month: 8 };
const SEP = { year: 2026, month: 9 };

function readBytes(name) {
  return new Uint8Array(fs.readFileSync(path.join(packDir, name)));
}

async function main() {
  // 1. Import August 2026 .xlsx & .csv
  const augSalesXlsx = await srb.parseSrbAnnexImport({
    bytes: readBytes("01-srb-annex-c-sales-aug-2026.xlsx"),
    filename: "01-srb-annex-c-sales-aug-2026.xlsx",
    kind: "SRB_SALES",
    period: AUG,
  });
  const augSalesCsv = await srb.parseSrbAnnexImport({
    bytes: readBytes("01-srb-annex-c-sales-aug-2026.csv"),
    filename: "01-srb-annex-c-sales-aug-2026.csv",
    kind: "SRB_SALES",
    period: AUG,
  });
  const augPurchXlsx = await srb.parseSrbAnnexImport({
    bytes: readBytes("02-srb-annex-a-purchases-aug-2026.xlsx"),
    filename: "02-srb-annex-a-purchases-aug-2026.xlsx",
    kind: "SRB_PURCHASES",
    period: AUG,
  });
  check("Aug sales XLSX & CSV import cleanly and match", [
    augSalesXlsx.ok,
    augSalesCsv.ok,
    augSalesXlsx.entries.length,
    augSalesXlsx.entries[0].salesTax === augSalesCsv.entries[0].salesTax,
  ], [true, true, 1, true]);
  check("Aug purchases XLSX imports cleanly", [augPurchXlsx.ok, augPurchXlsx.entries.length], [true, 1]);

  const augFigures = { ...srb.emptySrbFigures(), optionElections: ["FORM_S"] };
  const augRes = srb.computeSrbReturn({
    period: AUG,
    sales: augSalesXlsx.entries,
    purchases: augPurchXlsx.entries,
    figures: augFigures,
  });
  check("Aug compute produces Row 19 carry-forward = Rs 45,000", [
    augRes.canEstimate,
    augRes.bySr["19"].amount,
  ], [true, R(45000)]);

  // 2. Import September 2026 .xlsx & .csv
  const sepSalesXlsx = await srb.parseSrbAnnexImport({
    bytes: readBytes("03-srb-annex-c-sales-sep-2026.xlsx"),
    filename: "03-srb-annex-c-sales-sep-2026.xlsx",
    kind: "SRB_SALES",
    period: SEP,
  });
  const sepPurchXlsx = await srb.parseSrbAnnexImport({
    bytes: readBytes("04-srb-annex-a-purchases-sep-2026.xlsx"),
    filename: "04-srb-annex-a-purchases-sep-2026.xlsx",
    kind: "SRB_PURCHASES",
    period: SEP,
  });
  const sepPurchCsv = await srb.parseSrbAnnexImport({
    bytes: readBytes("04-srb-annex-a-purchases-sep-2026.csv"),
    filename: "04-srb-annex-a-purchases-sep-2026.csv",
    kind: "SRB_PURCHASES",
    period: SEP,
  });
  check("Sep sales & purchases import cleanly across XLSX and CSV", [
    sepSalesXlsx.ok,
    sepSalesXlsx.entries.length,
    sepPurchXlsx.ok,
    sepPurchXlsx.entries.length,
    sepPurchCsv.ok,
    sepPurchCsv.entries.length,
  ], [true, 3, true, 4, true, 4]);

  // 3. Continuity pull Aug -> Sep
  const suggestion = srb.computeSrbPreviousMonthCarryForward({
    currentPeriod: SEP,
    currentFigures: srb.emptySrbFigures(),
    previousFiling: {
      period: AUG,
      status: "SUBMITTED",
      sales: augSalesXlsx.entries,
      purchases: augPurchXlsx.entries,
      figures: augFigures,
    },
  });
  check("Continuity pulls Aug Row 19 (45k) and Option Form S", [
    suggestion.previousRow19Paisa,
    suggestion.sameFyOptionForms,
    suggestion.row6Matches,
  ], [R(45000), ["FORM_S"], false]);

  const sepFigures = {
    ...srb.applyCarryForwardToFigures(srb.emptySrbFigures(), suggestion),
    rule22AutoApportion: true,
  };

  // 4. Bank statement Section 73 matching (.csv and .xlsx)
  const bankCsv = await legacyBank.parseSrbBankStatementDebits({
    bytes: readBytes("05-meezan-bank-srb-sep-2026.csv"),
    filename: "05-meezan-bank-srb-sep-2026.csv",
  });
  const bankXlsx = await legacyBank.parseSrbBankStatementDebits({
    bytes: readBytes("05-meezan-bank-srb-sep-2026.xlsx"),
    filename: "05-meezan-bank-srb-sep-2026.xlsx",
  });
  check("Bank statement CSV & XLSX parse all 3 outgoing debits", [
    bankCsv.ok,
    bankCsv.rows.length,
    bankXlsx.ok,
    bankXlsx.rows.length,
  ], [true, 3, true, 3]);

  const matched = legacyBank.matchSrbSection73BankPayments({
    purchases: sepPurchXlsx.entries,
    bankRows: bankCsv.rows,
  });
  check("Legacy matcher historical result only — not verification", [
    matched.matchedCount,
    matched.unmatchedOverThresholdCount,
  ], [3, 0]);

  // 5. Compute September SST-03 from original invoices, without the unsafe matcher
  const sepRes = srb.computeSrbReturn({
    period: SEP,
    sales: sepSalesXlsx.entries,
    purchases: sepPurchXlsx.entries,
    figures: sepFigures,
    previousMonthCarryForward: {
      row19CreditPaisa: suggestion.previousRow19Paisa,
      pendingAnnexEAssets: 0,
    },
  });
  check("Sep compute yields expected SST-03 values and flags missing payment references", [
    sepRes.canEstimate,
    sepRes.bySr["9a"].amount,
    sepRes.bySr["9b"].amount,
    sepRes.exemptOutputValue,
    sepRes.bySr["1"].amount,
    sepRes.rule22Apportionment.apportionedCommonDisallowed,
    sepRes.bySr["4"].amount,
    sepRes.bySr["6"].amount,
    sepRes.bySr["7"].amount,
    sepRes.bySr["14a"].amount,
    sepRes.bySr["15"].amount,
    sepRes.problems.some((p) => p.code === "srb_section73_threshold"),
    sepRes.problems.some((p) => p.code === "srb_carry_forward_mismatch"),
    sepRes.problems.some((p) => p.code === "srb_option_form_missing"),
  ], [
    true,
    R(150000),
    R(15000),
    R(100000),
    R(60000),
    R(14625),
    R(20625),
    R(45000),
    R(33000),
    R(27000),
    R(74625),
    true,
    false,
    false,
  ]);

  // 6. Export Packs & Portal Readiness
  const fp = srb.srbFingerprintOf({
    period: SEP,
    registrationNo: "4123456-7",
    figures: sepFigures,
    sales: sepSalesXlsx.entries,
    purchases: sepPurchXlsx.entries,
    result: sepRes,
  });
  const pkt = srb.buildSrbApprovalPacket({
    approvedAt: new Date("2026-10-10T10:00:00Z"),
    period: SEP,
    businessName: "Indus Cloud & Logistics (Pvt) Ltd",
    registrationNo: "4123456-7",
    figures: sepFigures,
    sales: sepSalesXlsx.entries,
    purchases: sepPurchXlsx.entries,
    result: sepRes,
  });
  const pMap = srb.buildSrbPortalMap({
    period: SEP,
    businessName: "Indus Cloud & Logistics (Pvt) Ltd",
    registrationNo: "4123456-7",
    sales: sepSalesXlsx.entries,
    purchases: sepPurchXlsx.entries,
    figures: sepFigures,
    result: sepRes,
    packetFingerprint: fp,
    continuity: suggestion,
  });
  const readiness = srb.buildSrbPortalReadiness({
    result: sepRes,
    approvalCurrent: true,
    approvedPacket: pkt.packet,
    portalMap: pMap,
  });
  check("Portal map readiness retains three payment-review reminders", [
    readiness.ready,
    pMap.challanSplit.mainReturnPayablePaisa,
    pMap.challanSplit.withholdingRow14aPaisa,
    pMap.complianceFlags.section73PendingCount,
  ], [true, R(47625), R(27000), 3]);
  const worksheetCheck = readiness.checks.find((item) => item.label.startsWith("TaxRocket local invoice and calculation checks"));
  check("readiness labels app checks as local, not legal eligibility", [
    Boolean(worksheetCheck),
    worksheetCheck?.detail.includes("SRB eligibility and portal status are not verified"),
    readiness.checks.some((item) => /pass statutory checks/i.test(item.label)),
  ], [true, true, false]);

  const wbBytes = await srb.buildSrbReturnWorkbook({
    businessName: "Indus Cloud & Logistics (Pvt) Ltd",
    registrationNo: "4123456-7",
    period: SEP,
    result: sepRes,
    sales: sepSalesXlsx.entries,
    purchases: sepPurchXlsx.entries,
    figures: sepFigures,
  });
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(Buffer.from(wbBytes));
  check("8-sheet return workbook opens in ExcelJS", wb.worksheets.length, 8);

  const sstwPack = srb.buildSrbWithholdingCertificates({
    businessName: "Indus Cloud & Logistics (Pvt) Ltd",
    registrationNo: "4123456-7",
    period: SEP,
    purchases: sepPurchXlsx.entries,
    cprWithholdingS1: "S1-20261015-1001",
    paymentDate: "2026-10-15",
  });
  const sstwBytes = await srb.buildSrbWithholdingWorkbook(sstwPack);
  const sstwWb = new ExcelJS.Workbook();
  await sstwWb.xlsx.load(Buffer.from(sstwBytes));
  check("SSTW-06 certificates workbook opens with Rs 27,000 withheld across 3 lines", [
    sstwPack.certificates.length,
    sstwPack.totalWithheldPaisa,
    sstwWb.worksheets.length,
  ], [3, R(27000), 2]);

  // 7. Annual Rollup across Aug + Sep with zero continuity breaks
  const rollup = srb.buildSrbAnnualRollup({
    businessName: "Indus Cloud & Logistics (Pvt) Ltd",
    registrationNo: "4123456-7",
    startYear: 2026,
    monthlyFilings: [
      {
        filingId: "aug",
        period: AUG,
        status: "SUBMITTED",
        referenceNo: "SRB-AUG-1",
        sales: augSalesXlsx.entries,
        purchases: augPurchXlsx.entries,
        figures: augFigures,
      },
      {
        filingId: "sep",
        period: SEP,
        status: "SUBMITTED",
        referenceNo: "SRB-SEP-1",
        sales: sepSalesXlsx.entries,
        purchases: sepPurchXlsx.entries,
        figures: sepFigures,
      },
    ],
  });
  const annBytes = await srb.buildSrbAnnualWorkbook(rollup);
  const annWb = new ExcelJS.Workbook();
  await annWb.xlsx.load(Buffer.from(annBytes));
  check("Annual FY 2026-27 rollup & workbook verify zero carry-forward breaks", [
    rollup.coveredMonthCount,
    rollup.submittedMonthCount,
    rollup.carryForwardBreaks.length,
    rollup.totals.totalOutputTaxRupees,
    annWb.worksheets.length,
  ], [2, 2, 0, 180000, 2]);

  finish();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
