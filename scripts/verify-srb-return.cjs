/**
 * Sindh services (SRB) return: line checks, SST-03 arithmetic, figures,
 * late-return warnings and the approval fingerprint.
 *
 * Every expected number was worked out by hand from the form's formulas (SST-03
 * in the 2026-27 Rules and the SRB e-filing guide) and is written next to the
 * data. The tests never ask the code under test to calculate an expectation.
 */

const { load, R, createChecker } = require("./lib/sales-tax-test-kit.cjs");

const entries = load("lib/sales-tax/srb/entries.ts");
const figuresLib = load("lib/sales-tax/srb/figures.ts");
const checksLib = load("lib/sales-tax/srb/checks.ts");
const compute = load("lib/sales-tax/srb/compute.ts");
const estimate = load("lib/sales-tax/srb/estimate.ts");
const problemsLib = load("lib/sales-tax/srb/problems.ts");
const datesLib = load("lib/sales-tax/dates.ts");
const importSheet = load("lib/sales-tax/srb/import-sheet.ts");
const xlsxExport = load("lib/sales-tax/srb/xlsx-export.ts");
const continuityLib = load("lib/sales-tax/srb/continuity.ts");
const portalPackLib = load("lib/sales-tax/srb/portal-pack.ts");
const annualLib = load("lib/sales-tax/srb/annual.ts");
const withholdingDocsLib = load("lib/sales-tax/srb/withholding-docs.ts");
const amendmentLib = load("lib/sales-tax/srb/amendment.ts");
const portalMapLib = load("lib/sales-tax/srb/portal-map.ts");
const stateLib = load("lib/sales-tax/srb/state.ts");
const bankVerifyLib = load("lib/sales-tax/srb/bank-verify.ts");
const ExcelJS = require("exceljs");

const { check, finish } = createChecker("verify-srb-return");

const SEP = { year: 2026, month: 9 };
const confirmedMonthlyBaselineProfile = {
  returnFrequency: "monthly",
  registeredServiceCpcs: [],
  confirmedByUserFromESrbProfile: true,
};
const rs = (n) => R(n).toString();
const asRupees = (n) => (R(n) / 100).toFixed(2);

function saleRaw(over = {}) {
  return {
    buyerNtn: "1234567-8", buyerName: "Buyer Co", buyerType: "INTERMEDIARY", docType: "SI",
    docNo: "S-1", docDate: "2026-09-10", cpc: "83211", rateId: "standard",
    valueExclTax: asRupees(1000000), salesTax: asRupees(150000), stWithheld: "", ...over,
  };
}
function purchaseRaw(over = {}) {
  return {
    supplierNtn: "7654321-0", supplierName: "Supplier Co", supplierType: "REGISTERED", docType: "PI",
    docNo: "P-1", docDate: "2026-09-05", kind: "SERVICES", cpc: "83131", rateId: "standard",
    valueExclTax: asRupees(400000), salesTax: asRupees(60000), ...over,
  };
}
const okSale = (raw, period = SEP) => {
  const r = entries.checkSale(raw, period);
  if (!r.ok) throw new Error(`test data rejected: ${r.first}`);
  return r.entry;
};
const okPurchase = (raw, period = SEP) => {
  const r = entries.checkPurchase(raw, period);
  if (!r.ok) throw new Error(`test data rejected: ${r.first}`);
  return r.entry;
};
const errorOf = (r) => (r.ok ? null : r.errors);

// ---------------------------------------------------------------------------
// 1. A valid sale and what the checker stores
// ---------------------------------------------------------------------------

{
  const r = entries.checkSale(saleRaw({ stWithheld: asRupees(30000) }), SEP);
  check("a valid standard sale is accepted", r.ok, true);
  check("registration number stored as digits", r.entry.buyerNtn, "12345678");
  check("value in paisa", r.entry.valueExclTax, R(1000000));
  check("tax in paisa", r.entry.salesTax, R(150000));
  check("withheld in paisa", r.entry.stWithheld, R(30000));
  check("an invoice has no original document", r.entry.originalDocNo, "");
  check("typed origin by default", r.entry.origin, "typed");
}
{
  // 15% of Rs 333.33 = 49.9995, so Rs 50.00; Rs 49.01 is more than Rs 1 away.
  check("tax within Rs 1 of the rate is accepted", entries.checkSale(saleRaw({ valueExclTax: "333.33", salesTax: "50.00" }), SEP).ok, true);
  check("tax Rs 1 under is accepted", entries.checkSale(saleRaw({ valueExclTax: "1000.00", salesTax: "149.00" }), SEP).ok, true);
  const bad = errorOf(entries.checkSale(saleRaw({ valueExclTax: "1000.00", salesTax: "148.99" }), SEP));
  check("tax more than Rs 1 away is refused", Object.keys(bad), ["salesTax"]);
  check("the message names the expected tax", bad.salesTax.includes("Rs 150.00") && bad.salesTax.includes("15%"), true);
}
check("empty form lists every required field",
  Object.keys(errorOf(entries.checkSale({}, SEP))).sort(),
  ["buyerName", "buyerNtn", "buyerType", "cpc", "docDate", "docNo", "docType", "rateId", "salesTax", "valueExclTax"]);
check("date before the month is refused", Object.keys(errorOf(entries.checkSale(saleRaw({ docDate: "2026-08-31" }), SEP))), ["docDate"]);
check("date after the month is refused", Object.keys(errorOf(entries.checkSale(saleRaw({ docDate: "2026-10-01" }), SEP))), ["docDate"]);
check("first day of the month is accepted", entries.checkSale(saleRaw({ docDate: "2026-09-01" }), SEP).ok, true);
check("30 February is not a date", Object.keys(errorOf(entries.checkSale(saleRaw({ docDate: "2026-02-30" }), SEP))), ["docDate"]);
check("unknown CPC code", Object.keys(errorOf(entries.checkSale(saleRaw({ cpc: "99999" }), SEP))).includes("cpc"), true);
check("CPC typed with spaces is accepted", entries.checkSale(saleRaw({ cpc: "832 11" }), SEP).ok, true);
check("a rate that does not cover the code is refused", errorOf(entries.checkSale(saleRaw({ cpc: "83211", rateId: "p2-22" }), SEP)).rateId.length > 0, true);
check("an unknown rate id is refused", errorOf(entries.checkSale(saleRaw({ rateId: "p2-999" }), SEP)).rateId.length > 0, true);
check("the standard rate is not allowed for Part I services", errorOf(entries.checkSale(saleRaw({ cpc: "841", rateId: "standard" }), SEP)).rateId.length > 0, true);
check("Part I rate is accepted at 19.5%", entries.checkSale(saleRaw({ cpc: "84110", rateId: "p1-2", valueExclTax: asRupees(200000), salesTax: asRupees(39000) }), SEP).ok, true);
check("zero value refused", Object.keys(errorOf(entries.checkSale(saleRaw({ valueExclTax: "0", salesTax: "0" }), SEP))), ["valueExclTax"]);
check("negative value refused", Object.keys(errorOf(entries.checkSale(saleRaw({ valueExclTax: "-5", salesTax: "0" }), SEP))).includes("valueExclTax"), true);
check("text in the value is refused", Object.keys(errorOf(entries.checkSale(saleRaw({ valueExclTax: "abc" }), SEP))).includes("valueExclTax"), true);
check("withheld more than the tax is refused", Object.keys(errorOf(entries.checkSale(saleRaw({ stWithheld: asRupees(150001) }), SEP))), ["stWithheld"]);
check("withheld equal to the tax is accepted", entries.checkSale(saleRaw({ stWithheld: asRupees(150000) }), SEP).ok, true);
check("NTN too short", Object.keys(errorOf(entries.checkSale(saleRaw({ buyerNtn: "12345" }), SEP))), ["buyerNtn"]);
check("NTN too long", Object.keys(errorOf(entries.checkSale(saleRaw({ buyerNtn: "1234567890123456" }), SEP))), ["buyerNtn"]);
check("pooled unregistered buyer number is accepted", entries.checkSale(saleRaw({ buyerNtn: "9999998-1" }), SEP).entry.buyerNtn, entries.SRB_UNREGISTERED_BUYER_NTN);
check("buyer type must be one of two", Object.keys(errorOf(entries.checkSale(saleRaw({ buyerType: "OTHER" }), SEP))), ["buyerType"]);

// Credit and debit notes
check("a credit note needs the original invoice and a reason",
  Object.keys(errorOf(entries.checkSale(saleRaw({ docType: "CN" }), SEP))).sort(), ["originalDocNo", "reason"]);
{
  const r = entries.checkSale(saleRaw({ docType: "CN", originalDocNo: "S-1", reason: "Discount" }), SEP);
  check("a complete credit note is accepted", r.ok, true);
  check("its amounts stay positive", [r.entry.valueExclTax > 0, r.entry.salesTax > 0], [true, true]);
}
check("a debit note needs the same", Object.keys(errorOf(entries.checkSale(saleRaw({ docType: "DN" }), SEP))).sort(), ["originalDocNo", "reason"]);

// Specific rates
check("per-bill rate needs the number of bills", Object.keys(errorOf(entries.checkSale(saleRaw({ cpc: "67910", rateId: "p2-13", valueExclTax: "10000", salesTax: "3000" }), SEP))), ["units"]);
check("per-bill rate with 3 bills = Rs 3,000", entries.checkSale(saleRaw({ cpc: "67910", rateId: "p2-13", valueExclTax: "10000", salesTax: "3000", units: "3" }), SEP).ok, true);
check("per-bill rate with the wrong tax", Object.keys(errorOf(entries.checkSale(saleRaw({ cpc: "67910", rateId: "p2-13", valueExclTax: "10000", salesTax: "2000", units: "3" }), SEP))), ["salesTax"]);
check("zero bills refused", Object.keys(errorOf(entries.checkSale(saleRaw({ cpc: "67910", rateId: "p2-13", valueExclTax: "10000", salesTax: "0", units: "0" }), SEP))), ["units"]);
check("race club Rs 200 per person x 5 = Rs 1,000", entries.checkSale(saleRaw({ cpc: "96520", rateId: "p2-41", valueExclTax: "5000", salesTax: "1000", units: "5" }), SEP).ok, true);
check("developer needs both areas", Object.keys(errorOf(entries.checkSale(saleRaw({ cpc: "54111", rateId: "p2-1b", valueExclTax: "1", salesTax: "0" }), SEP))).includes("squareYards"), true);
check("developer 100 sq yd + 1,000 sq ft = Rs 10,000 + Rs 50,000", entries.checkSale(saleRaw({ cpc: "54111", rateId: "p2-1b", valueExclTax: "9000000", salesTax: "60000", squareYards: "100", squareFeet: "1000" }), SEP).ok, true);
check("a rate of the old schedule is not valid in September 2026", errorOf(entries.checkSale(saleRaw({ cpc: "97210", rateId: "p2-45b", valueExclTax: "1000", salesTax: "50" }), SEP)).rateId.length > 0, true);
check("the old schedule's rate is valid in June 2026", entries.checkSale(saleRaw({ cpc: "97210", rateId: "p2-45b", valueExclTax: "1000", salesTax: "50", docDate: "2026-06-10" }), { year: 2026, month: 6 }).ok, true);

// ---------------------------------------------------------------------------
// 2. Purchases
// ---------------------------------------------------------------------------

check("a valid services purchase", entries.checkPurchase(purchaseRaw(), SEP).ok, true);
check("a valid goods purchase at 18%", entries.checkPurchase(purchaseRaw({ kind: "GOODS", cpc: "", rateId: "", hsCode: "8471.3000", goodsRatePercent: "18", valueExclTax: "100000", salesTax: "18000" }), SEP).ok, true);
check("goods tax that does not match the rate", Object.keys(errorOf(entries.checkPurchase(purchaseRaw({ kind: "GOODS", cpc: "", rateId: "", hsCode: "8471.3000", goodsRatePercent: "18", valueExclTax: "100000", salesTax: "15000" }), SEP))), ["salesTax"]);
check("goods need an HS code and a rate", Object.keys(errorOf(entries.checkPurchase(purchaseRaw({ kind: "GOODS", cpc: "", rateId: "" }), SEP))).sort(), ["goodsRatePercent", "hsCode"]);
check("goods rate over 50 refused", Object.keys(errorOf(entries.checkPurchase(purchaseRaw({ kind: "GOODS", cpc: "", rateId: "", hsCode: "8471", goodsRatePercent: "180" }), SEP))).includes("goodsRatePercent"), true);
{
  const r = entries.checkPurchase(purchaseRaw({ supplierType: "UNREGISTERED", supplierNtn: "", valueExclTax: "50000", salesTax: "7500" }), SEP);
  check("unregistered supplier is accepted without a number", r.ok, true);
  check("its whole tax becomes non-creditable", r.entry.nonCreditable, R(7500));
  check("with reason 3", r.entry.nonCreditableReason, "3");
}
check("registered supplier needs a number", Object.keys(errorOf(entries.checkPurchase(purchaseRaw({ supplierNtn: "" }), SEP))), ["supplierNtn"]);
{
  const r = entries.checkPurchase(purchaseRaw({ nonCreditable: "5000", nonCreditableReason: "2" }), SEP);
  check("partly non-creditable with a reason", [r.ok, r.entry.nonCreditable, r.entry.nonCreditableReason], [true, R(5000), "2"]);
  check("non-creditable needs a reason", Object.keys(errorOf(entries.checkPurchase(purchaseRaw({ nonCreditable: "5000" }), SEP))), ["nonCreditableReason"]);
  check("non-creditable more than the tax", Object.keys(errorOf(entries.checkPurchase(purchaseRaw({ nonCreditable: "60001", nonCreditableReason: "1" }), SEP))), ["nonCreditable"]);
  check("a stale reason is dropped when nothing is non-creditable", entries.checkPurchase(purchaseRaw({ nonCreditableReason: "2" }), SEP).entry.nonCreditableReason, "");
}
check("withheld by me more than the tax", Object.keys(errorOf(entries.checkPurchase(purchaseRaw({ stWithheldAsAgent: "60001" }), SEP))), ["stWithheldAsAgent"]);
// Claim window: September 2026 reaches back to 1 March 2026 (six months before).
check("earliest claim date for September 2026", entries.earliestClaimDate(SEP), "2026-03-01");
check("earliest claim date wraps over the year", entries.earliestClaimDate({ year: 2026, month: 2 }), "2025-08-01");
check("invoice on the first day of the window", entries.checkPurchase(purchaseRaw({ docDate: "2026-03-01" }), SEP).ok, true);
check("invoice one day too old", Object.keys(errorOf(entries.checkPurchase(purchaseRaw({ docDate: "2026-02-28" }), SEP))), ["docDate"]);
check("invoice dated after the month", Object.keys(errorOf(entries.checkPurchase(purchaseRaw({ docDate: "2026-10-02" }), SEP))), ["docDate"]);
check("purchase credit note needs the original", Object.keys(errorOf(entries.checkPurchase(purchaseRaw({ docType: "CN" }), SEP))).sort(), ["originalDocNo", "reason"]);

// ---------------------------------------------------------------------------
// 3. Exports
// ---------------------------------------------------------------------------

check("a valid export", entries.checkExport({ buyerName: "Acme Ltd", country: "UK", cpc: "83131", docNo: "E-1", docDate: "2026-09-12", amountPkr: "300000" }, SEP).ok, true);
check("an empty export lists every field", Object.keys(errorOf(entries.checkExport({}, SEP))).sort(), ["amountPkr", "buyerName", "country", "cpc", "docDate", "docNo"]);
check("zero export amount", Object.keys(errorOf(entries.checkExport({ buyerName: "A", country: "UK", cpc: "83131", docNo: "E-1", docDate: "2026-09-12", amountPkr: "0" }, SEP))), ["amountPkr"]);

// ---------------------------------------------------------------------------
// 4. The full September 2026 return, worked by hand
// ---------------------------------------------------------------------------
//
// Sales
//   S-1  standard 15%        value 1,000,000  tax 150,000  withheld by buyer 30,000
//   S-2  legal 8%            value   500,000  tax  40,000
//   S-3  telephony 19.5%     value   200,000  tax  39,000
//   S-4  freight agency      3 bills x Rs 1,000: value 10,000 tax 3,000
//   CN-1 credit note on S-1  value   100,000  tax  15,000 (15%)
//   9a: tax 150,000 + 39,000 - 15,000 = 174,000; value 1,000,000 + 200,000 - 100,000 = 1,100,000
//   9b: tax 40,000 + 3,000 = 43,000; value 510,000
//   7 : 30,000
// Purchases
//   P-1  services 15%        value 400,000 tax 60,000, withheld by me 12,000
//   P-2  goods 18%           value 100,000 tax 18,000, non-creditable 5,000 (reason 2)
//   P-3  unregistered        value  50,000 tax  7,500 (whole tax non-creditable, reason 3)
//   1 = 60,000 + 18,000 + 7,500 = 85,500
//   4 = 5,000 + 7,500 + other 10,000 = 22,500
//   5 = 85,500 - 22,500 = 63,000
// Figures: 6 = 20,000; 7a = 1,000; 7b = 500; 21 = 2,000; 23 = 500
//   8  = 63,000 + 20,000 + 30,000 - 1,000 + 500 = 112,500
//   11 = 174,000 + 43,000 = 217,000
//   12 = 0 + 20,000 + 85,500 - 22,500 - 1,000 + 500 = 82,500
//   13 = 217,000 - (30,000 + 82,500) = 104,500 (FORM SST-03: 11 - (7 + 12))
//   14a = 12,000
//   15 = 104,500 + 12,000 + 0 = 116,500
//   16 = 0 (Row 14 = Yes)
//   20 = 2,000 + 0 + 500 = 2,500;  24 = 119,000;  26 = 119,000
// Export: 300,000

const sales = [
  okSale(saleRaw({ docNo: "S-1", stWithheld: asRupees(30000) })),
  okSale(saleRaw({ docNo: "S-2", cpc: "82110", rateId: "p2-22", valueExclTax: asRupees(500000), salesTax: asRupees(40000), buyerType: "END_CONSUMER" })),
  okSale(saleRaw({ docNo: "S-3", cpc: "84110", rateId: "p1-2", valueExclTax: asRupees(200000), salesTax: asRupees(39000) })),
  okSale(saleRaw({ docNo: "S-4", cpc: "67910", rateId: "p2-13", valueExclTax: "10000", salesTax: "3000", units: "3" })),
  okSale(saleRaw({ docNo: "CN-1", docType: "CN", originalDocNo: "S-1", reason: "Discount", valueExclTax: asRupees(100000), salesTax: asRupees(15000) })),
];
const purchases = [
  okPurchase(purchaseRaw({ docNo: "P-1", stWithheldAsAgent: asRupees(12000) })),
  okPurchase(purchaseRaw({ docNo: "P-2", kind: "GOODS", cpc: "", rateId: "", hsCode: "8471.3000", goodsRatePercent: "18", valueExclTax: asRupees(100000), salesTax: asRupees(18000), nonCreditable: asRupees(5000), nonCreditableReason: "2" })),
  okPurchase(purchaseRaw({ docNo: "P-3", supplierType: "UNREGISTERED", supplierNtn: "", valueExclTax: asRupees(50000), salesTax: asRupees(7500) })),
];
const figuresForm = figuresLib.emptySrbFiguresForm();
figuresForm.amounts.creditBroughtForward6 = "20000";
figuresForm.amounts.otherNonCreditable4 = "10000";
figuresForm.amounts.disallowed7a = "1000";
figuresForm.amounts.allowed7b = "500";
figuresForm.amounts.additionalTax21 = "2000";
figuresForm.amounts.penalty23 = "500";
figuresForm.exports = [{ buyerName: "Acme Ltd", country: "UK", cpc: "83131", docNo: "E-1", docDate: "2026-09-12", amountPkr: "300000" }];
const figuresResult = figuresLib.validateSrbFiguresForm(figuresForm, SEP);
check("the figures form is accepted", figuresResult.ok, true);
const figures = figuresResult.value;

const result = compute.computeSrbReturn({ period: SEP, sales, purchases, figures });
check("the return can be estimated", result.canEstimate, true);
const amountOf = (sr) => result.bySr[sr].amount;
for (const [sr, rupees] of [
  ["1", 85500], ["2", 0], ["3", 0], ["4", 22500], ["5", 63000], ["6", 20000], ["7", 30000], ["7a", 1000], ["7b", 500],
  ["8", 112500], ["9a", 174000], ["9b", 43000], ["11", 217000], ["12", 82500], ["13", 104500], ["14a", 12000],
  ["14b", 0], ["15", 116500], ["16", 0], ["17", 0], ["18", 0], ["19", 0], ["20", 2500], ["21", 2000], ["22", 0], ["23", 500],
  ["24", 119000], ["25", 0], ["26", 119000],
]) {
  check(`row ${sr}`, amountOf(sr), R(rupees));
}
check("row 14 is Yes/No carry-forward flag", [result.bySr["14"].amount, result.bySr["14"].note.startsWith("Yes")], [null, true]);
check("row 9a value", result.bySr["9a"].value, R(1100000));
check("row 9b value", result.bySr["9b"].value, R(510000));
check("row 10 value", result.bySr["10"].value, R(300000));
check("row 1 value", result.bySr["1"].value, R(550000));
check("balance payable is row 26", result.balancePayable, R(119000));
check("reduced-rate output reported", result.reducedRateOutput, R(43000));
check("payable is flagged unconfirmed", result.payableUnconfirmed, true);
check("every row that depends on row 13 is provisional", ["13", "15", "16", "17", "18", "19", "24", "26"].map((sr) => result.bySr[sr].status), Array(8).fill("provisional"));
check("rows 1 to 10 are never provisional", ["1", "4", "5", "7", "8", "9a", "9b", "10"].some((sr) => result.bySr[sr].status === "provisional"), false);
check("row 2, 14b and 27 are fixed", [result.bySr["2"].status, result.bySr["14b"].status, result.bySr["27"].status], ["fixed_zero", "fixed_zero", "fixed_zero"]);
check("rows come in form order", result.lines.map((l) => l.sr),
  ["1", "2", "3", "4", "5", "6", "7", "7a", "7b", "8", "9a", "9b", "10", "11", "12", "13", "14", "14a", "14b", "15", "16", "17", "18", "19", "20", "21", "22", "23", "24", "25", "26", "27"]);
// Row 12 must equal row 8 minus row 7 (both are built from the printed formulas).
check("row 12 equals row 8 minus row 7", amountOf("12"), amountOf("8") - amountOf("7"));
const codes = result.problems.map((p) => p.code);
check("the evidence warning appears (input 63,000 > 20% of 217,000)", codes.includes("srb_evidence_needed"), true);
check("the credit note original is found", codes.includes("srb_note_original_missing"), false);
check("no problem blocks the estimate", result.problems.filter((p) => p.severity !== "warning").length, 0);
check("one condition warning per reduced-rate option used",
  result.problems.filter((p) => p.code === "srb_option_condition").map((p) => p.message.split('"')[1]).sort(),
  ["Freight transport agency, Rs 1,000 per bill", "Legal, tax consultancy and insolvency services, 8%"]);
check("unregistered supplier warning", codes.includes("srb_unregistered_supplier_tax"), true);
check("no reduced-rate input warning when 'other' is entered", codes.includes("srb_reduced_rate_inputs"), false);
check("amounts sum: rulesUsed names the rates", result.rulesUsed.includes("srb.rate:p2-13"), true);

// Without the "other non-creditable" figure the reduced-rate warning appears.
{
  const f = { ...figures, otherNonCreditable4: 0 };
  const r = compute.computeSrbReturn({ period: SEP, sales, purchases, figures: f });
  check("reduced-rate warning without apportionment", r.problems.some((p) => p.code === "srb_reduced_rate_inputs"), true);
  check("row 4 then holds only the purchase lines: 12,500", r.bySr["4"].amount, R(12500));
}

// Amended return
{
  const f = { ...figures, amended: true, taxPaidPrevious25: R(100000) };
  const r = compute.computeSrbReturn({ period: SEP, sales, purchases, figures: f });
  check("amended: row 26 = 119,000 - 100,000", r.bySr["26"].amount, R(19000));
  const notAmended = { ...figures, amended: false, taxPaidPrevious25: R(100000) };
  const r2 = compute.computeSrbReturn({ period: SEP, sales, purchases, figures: notAmended });
  check("not amended: row 25 stays zero", r2.bySr["25"].amount, 0);
}

// ---------------------------------------------------------------------------
// 5. Credit carried forward and the June refund
// ---------------------------------------------------------------------------
// Sale 100,000 + 15,000; purchase 333,333.33 + 50,000. Row 13 = 15,000 - 50,000 = -35,000.

for (const [period, day, expected18, expected19] of [
  [{ year: 2026, month: 6 }, "2026-06-10", 35000, 0],
  [{ year: 2026, month: 8 }, "2026-08-10", 0, 35000],
]) {
  const s = [okSale(saleRaw({ docNo: "C-1", docDate: day, valueExclTax: "100000", salesTax: "15000" }), period)];
  const p = [okPurchase(purchaseRaw({ docNo: "C-P", docDate: day, valueExclTax: "333333.33", salesTax: "50000" }), period)];
  const r = compute.computeSrbReturn({ period, sales: s, purchases: p, figures: figuresLib.emptySrbFigures() });
  const label = `${period.year}-${period.month}`;
  check(`${label}: row 13`, r.bySr["13"].amount, R(-35000));
  check(`${label}: row 15 payable`, r.bySr["15"].amount, 0);
  check(`${label}: row 17 credit`, r.bySr["17"].amount, R(35000));
  check(`${label}: row 18 refund claim`, r.bySr["18"].amount, R(expected18));
  check(`${label}: row 19 carried forward`, r.bySr["19"].amount, R(expected19));
  check(`${label}: nothing to pay`, r.balancePayable, 0);
  check(`${label}: credit warning`, r.problems.some((x) => x.code === "srb_credit_forward"), true);
}

// Only reduced-rate sales: row 9b is paid in cash whatever the input tax.
{
  const s = [okSale(saleRaw({ docNo: "R-1", cpc: "82110", rateId: "p2-22", valueExclTax: "100000", salesTax: "8000" }))];
  const r = compute.computeSrbReturn({ period: SEP, sales: s, purchases: [], figures: figuresLib.emptySrbFigures() });
  check("reduced-rate only: payable is the 9b tax", r.bySr["15"].amount, R(8000));
  check("reduced-rate only: nothing carried", r.bySr["17"].amount, 0);
}

// ---------------------------------------------------------------------------
// 6. Problems that stop the estimate
// ---------------------------------------------------------------------------

{
  const damaged = { ...sales[0], salesTax: R(1) }; // stored tax no longer matches the rate
  const r = compute.computeSrbReturn({ period: SEP, sales: [damaged, ...sales.slice(1)], purchases, figures });
  check("a stored line that fails its checks stops the estimate", r.canEstimate, false);
  check("no figures are shown then", [r.lines.length, r.balancePayable], [0, null]);
  check("the problem names the line", r.problems.find((p) => p.code === "srb_line_invalid").row, 1);
}
{
  const dup = [sales[0], { ...sales[0], id: "other" }];
  const r = compute.computeSrbReturn({ period: SEP, sales: dup, purchases: [], figures });
  check("a duplicate invoice number stops the estimate", [r.canEstimate, r.problems.some((p) => p.code === "srb_duplicate_invoice")], [false, true]);
}
{
  const sameNumberOtherType = [sales[0], okSale(saleRaw({ docNo: "S-1", docType: "DN", originalDocNo: "S-1", reason: "Extra", valueExclTax: "1000", salesTax: "150" }))];
  const r = compute.computeSrbReturn({ period: SEP, sales: sameNumberOtherType, purchases: [], figures });
  check("the same number on a different document type is not a duplicate", r.problems.some((p) => p.code === "srb_duplicate_invoice"), false);
}
{
  const missing = okSale(saleRaw({ docNo: "CN-9", docType: "CN", originalDocNo: "NOPE", reason: "Return", valueExclTax: "1000", salesTax: "150" }));
  const r = compute.computeSrbReturn({ period: SEP, sales: [missing], purchases: [], figures });
  check("a credit note without its invoice is a warning only", [r.canEstimate, r.problems.some((p) => p.code === "srb_note_original_missing")], [true, true]);
}
{
  const dupPurchase = [purchases[0], { ...purchases[0], id: "dup" }];
  const r = compute.computeSrbReturn({ period: SEP, sales: [], purchases: dupPurchase, figures });
  check("duplicate purchase invoice", r.problems.some((p) => p.code === "srb_duplicate_invoice" && p.sheet === "purchases"), true);
}
{
  const emptyFigures = figuresLib.emptySrbFigures();
  const r = compute.computeSrbReturn({ period: SEP, sales: [], purchases: [], figures: emptyFigures });
  check("an empty month warns, leaves profile dates unconfirmed and gives zero", [r.canEstimate, r.problems.map((p) => p.code), r.balancePayable], [true, ["srb_no_invoices", "srb_due_date_profile_unconfirmed"], 0]);
  const emptyInvoiceProblem = r.problems.find((problem) => problem.code === "srb_no_invoices");
  check("empty invoice warning does not infer nil-return eligibility", [
    emptyInvoiceProblem?.message.includes("does not show that your activity or return is nil"),
    emptyInvoiceProblem?.action.includes("verify that the current official e-SRB nil-return process applies"),
    emptyInvoiceProblem?.action.includes("This invoice-based worksheet is not a nil return"),
  ], [true, true, true]);
  const map = portalMapLib.buildSrbPortalMap({
    period: SEP, businessName: "Test", registrationNo: "123", sales: [], purchases: [],
    figures: emptyFigures, result: r, packetFingerprint: "empty-month",
  });
  const ready = portalMapLib.buildSrbPortalReadiness({
    result: r, approvalCurrent: true, approvedPacket: { fingerprint: "empty-month" }, portalMap: map,
  });
  check("unknown-profile monthly baseline is explicit reference-only metadata and suppresses Rule 12 timing", [
    map.dueDates,
    map.baselineDateReferences?.returnFiling,
    map.dueDateReview.status,
    map.dueDateReview.monthlyProfileConfirmed,
    map.dueDateReview.profileUserReported,
    map.dueDateReview.profilePortalVerified,
    ready.checks.find((item) => item.label.includes("Rule 12"))?.label,
    ready.checks.find((item) => item.label.includes("Rule 12"))?.ok,
    ready.reminders.some((message) => message.includes("baseline references only, not confirmed deadlines")),
  ], [null, "2026-10-18", "profile_not_confirmed", false, false, false, "Rule 12 timing not calculated until monthly profile confirmation", false, true]);
  check("empty month retains read-only readiness and blocks invoice-based guided filing", [
    ready.ready,
    ready.guidedFilingAllowed,
    ready.reminders.some((message) => message.includes("nil-return process")),
    ready.reminders.some((message) => message.includes("guided SST-03 filing is disabled")),
  ], [true, false, true, true]);
  const lateResult = compute.computeSrbReturn({
    period: SEP, sales: [], purchases: [], figures: emptyFigures, today: "2027-04-19",
    dueDateProfile: confirmedMonthlyBaselineProfile,
  });
  const lateMap = portalMapLib.buildSrbPortalMap({
    period: SEP, businessName: "Test", registrationNo: "123", sales: [], purchases: [],
    figures: emptyFigures, result: lateResult, packetFingerprint: "late-month",
    dueDateProfile: confirmedMonthlyBaselineProfile,
  });
  const lateReady = portalMapLib.buildSrbPortalReadiness({
    result: lateResult, approvalCurrent: true, approvedPacket: { fingerprint: "late-month" }, portalMap: lateMap,
  });
  check("more-than-six-month late return is blocked; worksheet approval is not Commissioner approval", [
    lateReady.ready,
    lateReady.blockers.some((message) => message.includes("Commissioner's approval")),
    lateReady.blockers.some((message) => message.includes("worksheet approval is not Commissioner approval")),
  ], [false, true, true]);
  check("Rule 12 readiness check uses the applicable six-month threshold", lateReady.checks.find((item) => item.label.includes("Rule 12"))?.label, "Commissioner approval after 6 months (Rule 12)");

  const oldLateResult = compute.computeSrbReturn({
    period: { year: 2026, month: 5 }, sales: [], purchases: [], figures: emptyFigures, today: "2026-10-19",
    dueDateProfile: confirmedMonthlyBaselineProfile,
  });
  const oldLateMap = portalMapLib.buildSrbPortalMap({
    period: { year: 2026, month: 5 }, businessName: "Test", registrationNo: "123", sales: [], purchases: [],
    figures: emptyFigures, result: oldLateResult, packetFingerprint: "old-late-month",
    dueDateProfile: confirmedMonthlyBaselineProfile,
  });
  const oldLateReady = portalMapLib.buildSrbPortalReadiness({
    result: oldLateResult, approvalCurrent: true, approvedPacket: { fingerprint: "old-late-month" }, portalMap: oldLateMap,
  });
  check("Rule 12 readiness describes the pre-July four-month window, not six months", oldLateReady.blockers.some((message) => message.includes("4-month Rule 12 filing window")), true);

  const extendedPeriodResult = compute.computeSrbReturn({
    period: { year: 2026, month: 8 }, sales: [], purchases: [], figures: emptyFigures, today: "2026-09-25",
  });
  const extendedPeriodMap = portalMapLib.buildSrbPortalMap({
    period: { year: 2026, month: 8 }, businessName: "Test", registrationNo: "123", sales: [], purchases: [],
    figures: emptyFigures, result: extendedPeriodResult, packetFingerprint: "extension-review",
  });
  const extendedPeriodReady = portalMapLib.buildSrbPortalReadiness({
    result: extendedPeriodResult, approvalCurrent: true, approvedPacket: { fingerprint: "extension-review" }, portalMap: extendedPeriodMap,
  });
  check("unknown CPC 71311 profile suppresses baseline late/Rule 12 claims and blocks guided filing", [
    extendedPeriodResult.problems.filter((problem) => problem.code.startsWith("srb_late")).length,
    extendedPeriodResult.problems.some((problem) => problem.code === "srb_due_date_profile_review"),
    extendedPeriodReady.ready,
    extendedPeriodReady.guidedFilingAllowed,
    extendedPeriodReady.checks.find((item) => item.label.includes("Rule 12"))?.ok,
  ], [0, true, true, false, false]);
  check("profile-specific due-date reminder names the circular and preserved payment deadline", extendedPeriodReady.reminders.some((message) => message.includes("SRB Circular No. 1/2026") && message.includes("payment due date was not extended")), true);
  check("portal JSON carries the scoped extension source/scope instead of an unexplained baseline date", [
    extendedPeriodMap.dueDateReview?.status,
    extendedPeriodMap.dueDateReview?.pendingNotices[0]?.reference,
    extendedPeriodMap.dueDateReview?.pendingNotices[0]?.sourceUrl,
    extendedPeriodMap.dueDateReview?.pendingNotices[0]?.target,
    extendedPeriodMap.dueDateReview?.pendingNotices[0]?.date,
    extendedPeriodMap.dueDateReview?.pendingNotices[0]?.scopeLabel,
  ], [
    "profile_review_required",
    "SRB Circular No. 1/2026 (29 Aug 2026)",
    "https://www.srb.gos.pk/srb/wp-content/uploads/2026/08/CamScanner-29-08-2026-13.08.pdf",
    "return",
    "2026-09-30",
    "registered life-insurance services profile (CPC 71311)",
  ]);
}
{
  const r = compute.computeSrbReturn({ period: { year: 2025, month: 6 }, sales: [], purchases: [], figures: figuresLib.emptySrbFigures() });
  check("June 2025 is refused", [r.canEstimate, r.problems[0].code, r.problems[0].severity], [false, "srb_period_unsupported", "refuse"]);
}
{
  const r = compute.computeSrbReturn({ period: { year: 2025, month: 7 }, sales: [], purchases: [], figures: figuresLib.emptySrbFigures() });
  check("July 2025 is the first supported month", r.canEstimate, true);
}

// ---------------------------------------------------------------------------
// 7. Late return warnings (September 2026 monthly baseline: due 18 October)
// ---------------------------------------------------------------------------

const lateCodes = (today) => checksLib.lateReturnProblems(SEP, today, confirmedMonthlyBaselineProfile).map((p) => p.code);
check("no warning without a date", lateCodes(undefined), []);
check("no warning on the confirmed monthly baseline due date", lateCodes("2026-10-18"), []);
check("late one day for a confirmed monthly profile", lateCodes("2026-10-19"), ["srb_late_return"]);
check("10 days late mentions Rs 1,000.00", checksLib.lateReturnProblems(SEP, "2026-10-28", confirmedMonthlyBaselineProfile)[0].message.includes("Rs 1,000.00"), true);
check("six months after the due date: still no approval warning", lateCodes("2027-04-18"), ["srb_late_return"]);
check("one day past six months asks for approval", lateCodes("2027-04-19"), ["srb_late_return", "srb_late_needs_approval"]);
check("missing profile gets baseline-reference warning but no late-date calculation", [
  checksLib.dueDateProfileProblems(SEP).map((problem) => problem.code),
  checksLib.lateReturnProblems(SEP, "2026-10-19").map((problem) => problem.code),
], [["srb_due_date_profile_unconfirmed"], []]);
const unknownFrequencyProfile = {
  returnFrequency: "unknown",
  registeredServiceCpcs: ["71311"],
  confirmedByUserFromESrbProfile: true,
};
check("user-reported unknown frequency is not treated as monthly or used for late dates", [
  checksLib.dueDateProfileProblems(SEP, unknownFrequencyProfile).map((problem) => problem.code),
  checksLib.lateReturnProblems(SEP, "2026-10-19", unknownFrequencyProfile).map((problem) => problem.code),
], [["srb_due_date_profile_unconfirmed"], []]);
// A return due before 1 July 2026 keeps the four-month window: May 2026 return due 18 Jun 2026 + 4 months = 18 Oct 2026.
check("four-month window for older returns", checksLib.lateReturnProblems({ year: 2026, month: 5 }, "2026-10-19", confirmedMonthlyBaselineProfile).map((p) => p.code), ["srb_late_return", "srb_late_needs_approval"]);
check("four-month window: on the last day", checksLib.lateReturnProblems({ year: 2026, month: 5 }, "2026-10-18", confirmedMonthlyBaselineProfile).map((p) => p.code), ["srb_late_return"]);
// Rule 12 amendment is effective 1 Jul 2026; a June tax-period return is due 18 Jul, so its due date is under the six-month schedule.
check("June 2026 return due after the amendment gets six months", checksLib.lateReturnProblems({ year: 2026, month: 6 }, "2027-01-18", confirmedMonthlyBaselineProfile).map((p) => p.code), ["srb_late_return"]);
check("June 2026 return needs approval one day after six months", checksLib.lateReturnProblems({ year: 2026, month: 6 }, "2027-01-19", confirmedMonthlyBaselineProfile).map((p) => p.code), ["srb_late_return", "srb_late_needs_approval"]);
const JulyExtensionReview = checksLib.dueDateProfileProblems({ year: 2026, month: 7 });
check("unconfirmed CPC-scoped extension prevents false baseline late/penalty/Rule 12 determination", [
  JulyExtensionReview.map((problem) => problem.code),
  JulyExtensionReview[0]?.message.includes("SRB Circular No. 1/2026"),
  JulyExtensionReview[0]?.message.includes("CPC 71311"),
  JulyExtensionReview[0]?.action.includes("payment due date was not extended"),
  checksLib.lateReturnProblems({ year: 2026, month: 7 }, "2026-09-19").length,
], [["srb_due_date_profile_review"], true, true, true, 0]);
const confirmedLifeInsuranceProfile = {
  returnFrequency: "monthly",
  registeredServiceCpcs: ["71311"],
  confirmedByUserFromESrbProfile: true,
};
check("confirmed profile-scoped extension is on time through the notice date", checksLib.lateReturnProblems({ year: 2026, month: 7 }, "2026-09-30", confirmedLifeInsuranceProfile).map((problem) => problem.code), []);
check("confirmed extended due date starts late counting the next day", checksLib.lateReturnProblems({ year: 2026, month: 7 }, "2026-10-01", confirmedLifeInsuranceProfile).map((problem) => problem.code), ["srb_late_return"]);
check("Rule 12 six-month clock uses the extension date", checksLib.lateReturnProblems({ year: 2026, month: 7 }, "2027-03-30", confirmedLifeInsuranceProfile).map((problem) => problem.code), ["srb_late_return"]);
check("Rule 12 approval is triggered one day after six months from the extension date", checksLib.lateReturnProblems({ year: 2026, month: 7 }, "2027-03-31", confirmedLifeInsuranceProfile).map((problem) => problem.code), ["srb_late_return", "srb_late_needs_approval"]);
const profileComputeResult = compute.computeSrbReturn({
  period: { year: 2026, month: 7 }, sales: [], purchases: [], figures: figuresLib.emptySrbFigures(),
  today: "2026-10-01", dueDateProfile: confirmedLifeInsuranceProfile,
});
check("production compute path passes the confirmed profile into late-date logic", [
  profileComputeResult.problems.some((problem) => problem.code === "srb_due_date_profile_review"),
  profileComputeResult.problems.find((problem) => problem.code === "srb_late_return")?.message.includes("2026-09-30"),
  profileComputeResult.rulesUsed.some((rule) => rule === "srb.due:2026-08-10/2026-08-15/2026-09-30"),
], [false, true, true]);
const profileMonthState = stateLib.buildSrbMonthState({
  period: { year: 2026, month: 7 }, businessName: "Test", registrationNo: "123", uploads: [],
  figures: figuresLib.emptySrbFigures(), approvedAt: null, approvedPacket: null, today: "2026-10-01",
  dueDateProfile: confirmedLifeInsuranceProfile,
});
check("month-state, portal map and displayed due-date data carry the confirmed CPC 71311 extension", [
  profileMonthState.review.problems.some((problem) => problem.code === "srb_due_date_profile_review"),
  profileMonthState.dueDates?.returnFiling,
  profileMonthState.portalMap?.dueDates?.returnFiling,
  profileMonthState.portalMap?.dueDateReview?.status,
  profileMonthState.portalMap?.dueDateReview?.appliedNotices[0]?.sourceUrl,
], [false, "2026-09-30", "2026-09-30", "profile_scope_applied", "https://www.srb.gos.pk/srb/wp-content/uploads/2026/08/CamScanner-29-08-2026-13.08.pdf"]);
check("confirmed monthly profile gets the ordinary baseline late warning outside the scoped extension period", checksLib.lateReturnProblems({ year: 2026, month: 9 }, "2026-10-19", confirmedMonthlyBaselineProfile).map((problem) => problem.code), ["srb_late_return"]);
const confirmedQuarterlyProfile = {
  returnFrequency: "quarterly",
  registeredServiceCpcs: ["71311"],
  confirmedByUserFromESrbProfile: true,
};
const quarterlyProfileProblems = checksLib.dueDateProfileProblems(SEP, confirmedQuarterlyProfile);
check("confirmed quarterly profile does not receive monthly due-date or late/penalty calculations", [
  quarterlyProfileProblems.map((problem) => problem.code),
  quarterlyProfileProblems[0]?.message.includes("not a converted quarterly return"),
  checksLib.lateReturnProblems(SEP, "2026-10-19", confirmedQuarterlyProfile).length,
], [["srb_quarterly_profile_unsupported"], true, 0]);
const quarterlyResult = compute.computeSrbReturn({
  period: SEP, sales, purchases, figures, today: "2026-10-19", dueDateProfile: confirmedQuarterlyProfile,
});
const quarterlyMap = portalMapLib.buildSrbPortalMap({
  period: SEP, businessName: "Test", registrationNo: "123", sales, purchases, figures,
  result: quarterlyResult, packetFingerprint: "quarterly-profile", dueDateProfile: confirmedQuarterlyProfile,
});
const quarterlyReadiness = portalMapLib.buildSrbPortalReadiness({
  result: quarterlyResult, approvalCurrent: true, approvedPacket: { fingerprint: "quarterly-profile" }, portalMap: quarterlyMap,
});
check("quarterly profile stays read-only and is not treated as a ready monthly guided return", [
  quarterlyReadiness.ready,
  quarterlyReadiness.guidedFilingAllowed,
  quarterlyReadiness.reminders.some((message) => message.includes("not a converted quarterly return")),
  quarterlyReadiness.checks.find((item) => item.label.includes("monthly support"))?.ok,
], [true, false, true, false]);
check("addMonthsIso clamps to the last day", datesLib.addMonthsIso("2026-01-31", 1), "2026-02-28");
check("addMonthsIso over a year end", datesLib.addMonthsIso("2026-10-18", 6), "2027-04-18");
check("addMonthsIso negative", datesLib.addMonthsIso("2026-03-15", -4), "2025-11-15");
{
  const withToday = compute.computeSrbReturn({
    period: SEP, sales, purchases, figures, today: "2026-12-01",
    dueDateProfile: confirmedMonthlyBaselineProfile,
  });
  check("late warnings reach the result", withToday.problems.some((p) => p.code === "srb_late_return"), true);
  check("a late return still estimates", withToday.canEstimate, true);
}

// ---------------------------------------------------------------------------
// 8. Figures form
// ---------------------------------------------------------------------------

check("a blank form is all zero", figuresLib.validateSrbFiguresForm(figuresLib.emptySrbFiguresForm(), SEP).value, figuresLib.emptySrbFigures());
check("amounts with commas", figuresLib.validateSrbFiguresForm({ amounts: { creditBroughtForward6: "1,234.50" }, exports: [] }, SEP).value.creditBroughtForward6, 123450);
check("a negative amount is refused", figuresLib.validateSrbFiguresForm({ amounts: { arrears22: "-1" }, exports: [] }, SEP).ok, false);
check("text is refused with the row named", figuresLib.validateSrbFiguresForm({ amounts: { disallowed7a: "abc" }, exports: [] }, SEP).error.startsWith("Row 7a"), true);
check("an absurd amount is refused", figuresLib.validateSrbFiguresForm({ amounts: { arrears22: "999999999999999" }, exports: [] }, SEP).ok, false);
check("row 25 without amended is refused", figuresLib.validateSrbFiguresForm({ amounts: { taxPaidPrevious25: "100" }, amended: false, exports: [] }, SEP).ok, false);
check("row 25 with amended is accepted", figuresLib.validateSrbFiguresForm({ amounts: { taxPaidPrevious25: "100" }, amended: true, exports: [] }, SEP).ok, true);
check("a bad export names its number", figuresLib.validateSrbFiguresForm({ amounts: {}, exports: [{ buyerName: "A" }] }, SEP).error.startsWith("Export 1:"), true);
check("blank export rows are skipped", figuresLib.validateSrbFiguresForm({ amounts: {}, exports: [{}, { buyerName: "", country: "" }] }, SEP).value.exports.length, 0);
check("the same figures save to the same export ids", JSON.stringify(figuresLib.validateSrbFiguresForm(figuresForm, SEP).value) === JSON.stringify(figuresLib.validateSrbFiguresForm(figuresForm, SEP).value), true);
check("form round trip", figuresLib.validateSrbFiguresForm(figuresLib.srbFiguresToForm(figures), SEP).value, figures);
check("stored figures that are damaged fall back to zero", figuresLib.parseStoredSrbFigures({ creditBroughtForward6: -5, arrears22: "x", exports: "no" }), figuresLib.emptySrbFigures());
check("stored figures keep valid amounts", figuresLib.parseStoredSrbFigures(figures), figures);
check("null stored figures", figuresLib.parseStoredSrbFigures(null), figuresLib.emptySrbFigures());

// ---------------------------------------------------------------------------
// 9. Approval packet and fingerprint
// ---------------------------------------------------------------------------

const fingerprintOf = (over = {}) => {
  const input = { period: SEP, registrationNo: "1234567-8", figures, sales, purchases, ...over };
  const res = compute.computeSrbReturn({ ...input, today: over.today });
  return estimate.srbFingerprintOf({ ...input, result: res });
};
const base = fingerprintOf();
check("the fingerprint is a sha256", /^[0-9a-f]{64}$/.test(base), true);
check("the fingerprint is stable", fingerprintOf(), base);
check("the registration number format does not matter", fingerprintOf({ registrationNo: "12345678" }), base);
check("a late warning does not change the fingerprint", fingerprintOf({ today: "2027-01-01" }), base);
check("a changed amount changes it", fingerprintOf({ figures: { ...figures, creditBroughtForward6: R(20001) } }) !== base, true);
check("a removed sale changes it", fingerprintOf({ sales: sales.slice(1) }) !== base, true);
check("a changed purchase changes it", fingerprintOf({ purchases: [{ ...purchases[0], stWithheldAsAgent: 0 }, ...purchases.slice(1)] }) !== base, true);
check("a changed month changes it", fingerprintOf({ period: { year: 2026, month: 10 } }) !== base, true);
{
  const packet = estimate.buildSrbApprovalPacket({
    approvedAt: new Date("2026-10-12T10:00:00Z"), period: SEP, businessName: "Test Co", registrationNo: "1234567-8",
    figures, sales, purchases, result,
  });
  check("an estimate can be approved", packet.ok, true);
  check("the packet says SRB", packet.packet.authority, "SRB");
  check("the packet carries the payable", packet.packet.balancePayable, R(119000));
  check("the packet records the open question", packet.packet.payableUnconfirmed, true);
  check("the packet holds every annex line", [packet.packet.sales.length, packet.packet.purchases.length], [5, 3]);
  check("the packet fingerprint matches", packet.packet.fingerprint, base);
  check("the approval is current", estimate.isApprovalCurrent(packet.packet, { fingerprint: base }), true);
  check("a changed list makes it stale", estimate.isApprovalCurrent(packet.packet, { fingerprint: fingerprintOf({ sales: sales.slice(1) }) }), false);
  check("no packet for an unusable return", estimate.buildSrbApprovalPacket({
    approvedAt: new Date(), period: SEP, businessName: "x", registrationNo: "1", figures, sales, purchases,
    result: compute.computeSrbReturn({ period: { year: 2025, month: 6 }, sales: [], purchases: [], figures }),
  }).ok, false);
}

// ---------------------------------------------------------------------------
// 10. Plain-language messages
// ---------------------------------------------------------------------------

check("every problem code makes a message", problemsLib.SRB_PROBLEM_CODES.every((code) => {
  const p = problemsLib.makeSrbProblem(code, "return", 1, { detail: "x", first: 1, docNo: "n", noteType: "credit note", original: "o", label: "l", reference: "r", scope: "c", extendedDate: "d", note: "notice scope", condition: "c", optionRequired: 0, rateLabel: "8%", suggested: "Rs 100.00", cpc: "1", due: "d", days: 1, penalty: "p", months: 6, june: 0, row: 1 });
  return p.message.length > 5 && p.action.length > 5 && !/undefined|\[object/.test(p.message + p.action);
}), true);
check("an unknown problem code throws", (() => { try { problemsLib.makeSrbProblem("nope", "return", null); return false; } catch { return true; } })(), true);

// ---------------------------------------------------------------------------
// 11. Phase 1 fixes: Row 13+Row 7 on 9b, Part II General Condition (1),
//     Row 14/16 capital refund, Rule 22 apportionment, exemptions & notifications
// ---------------------------------------------------------------------------

// 11a. Buyer withholding (Row 7) offsets reduced-rate (9b) cash payable (FORM5.pdf Row 13)
{
  const s = [okSale(saleRaw({ docNo: "R-W1", cpc: "82110", rateId: "p2-22", valueExclTax: "100000", salesTax: "8000", stWithheld: "1600" }))];
  const r = compute.computeSrbReturn({ period: SEP, sales: s, purchases: [], figures: figuresLib.emptySrbFigures() });
  check("9b with buyer withholding: row 13 = 8,000 - 1,600 = 6,400", r.bySr["13"].amount, R(6400));
  check("9b with buyer withholding: row 15 payable is 6,400 (not 8,000)", r.bySr["15"].amount, R(6400));
  check("9b with buyer withholding: row 17 carry-forward is 0", r.bySr["17"].amount, 0);
}

// 11b. Excess input tax (Row 12 > Row 9a) cannot offset 9b (Part II General Condition 1), while Row 7 still offsets 9b
{
  const s = [
    okSale(saleRaw({ docNo: "MIX-9A", valueExclTax: "20000", salesTax: "3000" })),
    okSale(saleRaw({ docNo: "MIX-9B", cpc: "82110", rateId: "p2-22", valueExclTax: "100000", salesTax: "8000", stWithheld: "1600" })),
  ];
  const p = [okPurchase(purchaseRaw({ docNo: "MIX-P", valueExclTax: "66666.67", salesTax: "10000" }))];
  const r = compute.computeSrbReturn({ period: SEP, sales: s, purchases: p, figures: figuresLib.emptySrbFigures() });
  // r11 = 11,000; r7 = 1,600; r12 = 10,000; r13 = 11,000 - 11,600 = -600
  // excessInputOver9a = 10,000 - 3,000 = 7,000; 9b after r7 = 8,000 - 1,600 = 6,400
  check("excess input > 9a with 9b: row 13 literal formula", r.bySr["13"].amount, R(-600));
  check("excess input > 9a with 9b: row 15 payable = 9b - r7 = 6,400", r.bySr["15"].amount, R(6400));
  check("excess input > 9a with 9b: row 17 carry-forward = 7,000", r.bySr["17"].amount, R(7000));
}

// 11c. Row 14 (Yes/No) & Row 16 (Refund Claim on Capital/Fixed Assets)
{
  const s = [okSale(saleRaw({ docNo: "CAP-S", valueExclTax: "100000", salesTax: "15000" }))];
  const baseFig = { ...figuresLib.emptySrbFigures(), annexECredit3: R(25000) };
  // Credit before 16 = 25,000 - 15,000 = 10,000; Row 3 = 25,000; min(25,000, 10,000) = 10,000
  const keepForward = compute.computeSrbReturn({ period: SEP, sales: s, purchases: [], figures: { ...baseFig, carryForwardCapital14: true } });
  check("Row 14 = Yes: Row 16 refund is 0, Row 19 carry-forward is 10,000", [keepForward.bySr["16"].amount, keepForward.bySr["19"].amount], [0, R(10000)]);
  const claimRefund = compute.computeSrbReturn({ period: SEP, sales: s, purchases: [], figures: { ...baseFig, carryForwardCapital14: false } });
  check("Row 14 = No: Row 16 refund = min(Row 3, credit) = 10,000, Row 17/19 = 0", [claimRefund.bySr["16"].amount, claimRefund.bySr["17"].amount, claimRefund.bySr["19"].amount], [R(10000), 0, 0]);
  check("Row 16 > 0 triggers Row 27 refund bank warning", claimRefund.problems.some((p) => p.code === "srb_refund_bank_account"), true);
}

// 11d. Rule 22(3) apportionment across 9a + 9b + exempt + exports + outOfSindh and purchase attributions
{
  const s = [
    okSale(saleRaw({ docNo: "R22-9A", valueExclTax: "500000", salesTax: "75000" })),
    okSale(saleRaw({ docNo: "R22-9B", cpc: "64115", rateId: "notif-2026-18", valueExclTax: "200000", salesTax: "4000" })),
    okSale(saleRaw({ docNo: "R22-EX", cpc: "83131", rateId: "fs-14", valueExclTax: "100000", salesTax: "0" })),
  ];
  const p = [
    okPurchase(purchaseRaw({ docNo: "R22-PTAX", valueExclTax: "100000", salesTax: "15000", attribution: "TAXABLE" })),
    okPurchase(purchaseRaw({ docNo: "R22-PCOM", valueExclTax: "200000", salesTax: "30000", attribution: "COMMON" })),
    okPurchase(purchaseRaw({ docNo: "R22-PIN", valueExclTax: "40000", salesTax: "6000", attribution: "INADMISSIBLE" })),
  ];
  // Non-taxable = 9b(200k) + exempt(100k) + export(100k) + outOfSindh(100k) = 500k; Total = 1,000k -> 50%
  // Apportioned = 50% of 30,000 = 15,000 + Inadmissible 6,000 = 21,000
  const figForm = figuresLib.emptySrbFiguresForm();
  figForm.amounts.outOfSindhValue = "100000";
  figForm.rule22AutoApportion = true;
  figForm.exports = [{ buyerName: "Export Co", country: "UAE", cpc: "83131", docNo: "EXP-1", docDate: "2026-09-12", amountPkr: "100000" }];
  const parsed = figuresLib.validateSrbFiguresForm(figForm, SEP);
  check("Rule 22 form validates cleanly", parsed.ok, true);
  const r = compute.computeSrbReturn({ period: SEP, sales: s, purchases: p, figures: parsed.value });
  check("First Schedule exempt output value reported", r.exemptOutputValue, R(100000));
  check("Notification 2% output tax placed in Row 9b", r.bySr["9b"].amount, R(4000));
  check("Rule 22 summary numbers match formula", [
    r.rule22Apportionment.nonTaxableTurnover,
    r.rule22Apportionment.totalTurnover,
    r.rule22Apportionment.apportionedCommonDisallowed,
    r.rule22Apportionment.inadmissibleInput,
    r.rule22Apportionment.totalDisallowed,
  ], [R(500000), R(1000000), R(15000), R(6000), R(21000)]);
  check("Row 4 includes Rule 22 auto-apportionment", r.bySr["4"].amount, R(21000));
  check("Exemption warning emitted for fs-14", r.problems.some((x) => x.code === "srb_exempt_condition"), true);
  check("No srb_reduced_rate_inputs warning when Rule 22 auto-apportion is enabled", r.problems.some((x) => x.code === "srb_reduced_rate_inputs"), false);
}

// 11e. Section 15A(1)(jj) / Rule 22A(viiia): reduced-rate service purchase warns when not marked non-creditable
{
  const p = [okPurchase(purchaseRaw({ docNo: "RED-P", cpc: "85112", rateId: "notif-2021-19", valueExclTax: "100000", salesTax: "5000" }))];
  const r = compute.computeSrbReturn({ period: SEP, sales: [], purchases: p, figures: figuresLib.emptySrbFigures() });
  check("reduced-rate input purchase triggers srb_reduced_input_disallowed warning", r.problems.some((x) => x.code === "srb_reduced_input_disallowed"), true);
}

// ---------------------------------------------------------------------------
// 12. Phase 2: Annex-B (Row 2), Annex-E s.15B 1/12th (Row 3), Annex-C1 (Row 14b
//     & Table-II credit), Option Forms, Withholding warnings, Place of Provision
//     Rules 8-10, OIB POS fee, and Excel/CSV bulk import & 8-sheet XLSX export
// ---------------------------------------------------------------------------

// 12a. Annex-B imports -> Row 2 (Taxable + 3% Commercial VAT vs Exempt)
{
  const impCommercial = entries.checkAnnexBImport({
    collectorate: "Karachi Appraisement (East)",
    gdType: "IM",
    gdNo: "KAPE-HC-9001",
    gdDate: "2026-09-10",
    importType: "COMMERCIAL",
    hsCode: "8517.6270",
    stRatePercent: "18",
    taxableValue: "100000",
    salesTaxPaid: "18000",
    valueAdditionTaxPaid: "3000",
    nonCreditableInput: "0",
    fedPaid: "0",
  }, SEP);
  const impExempt = entries.checkAnnexBImport({
    collectorate: "Port Muhammad Bin Qasim",
    gdType: "IM",
    gdNo: "KPQB-EX-9002",
    gdDate: "2026-09-11",
    importType: "EXEMPT",
    hsCode: "8471.3010",
    stRatePercent: "0",
    taxableValue: "50000",
    salesTaxPaid: "0",
    valueAdditionTaxPaid: "0",
    nonCreditableInput: "0",
    fedPaid: "0",
  }, SEP);
  check("Annex-B commercial & exempt imports validate", [impCommercial.ok, impExempt.ok], [true, true]);
  const importRaw = { gdNo: "GD-123", gdDate: "2026-09-10", importType: "TAXABLE", hsCode: "8517.6270", taxableValue: "1000", salesTaxPaid: "150", nonCreditableInput: "0" };
  check("import GD rate is required rather than silently defaulted", entries.checkAnnexBImport(importRaw, SEP).ok, false);
  check("explicit GD rate is retained", entries.checkAnnexBImport({ ...importRaw, stRatePercent: "15" }, SEP).entry.stRatePercent, 15);
  check("HS code and explicit tax amount required", entries.checkAnnexBImport({ ...importRaw, stRatePercent: "15", hsCode: "", salesTaxPaid: "" }, SEP).ok, false);
  check("exempt selection with positive taxes is rejected instead of silently discarded", entries.checkAnnexBImport({ ...importRaw, importType: "EXEMPT", stRatePercent: "0" }, SEP).ok, false);
  const fig = { ...figuresLib.emptySrbFigures(), annexBImports: [impCommercial.entry, impExempt.entry] };
  const r = compute.computeSrbReturn({
    period: SEP,
    sales: [okSale(saleRaw({ valueExclTax: "500000", salesTax: "75000" }))],
    purchases: [],
    figures: fig,
  });
  check("Row 2 computes 18,000 + 3,000 = 21,000 (exempt excluded) & status computed", [
    r.bySr["2"].status,
    r.bySr["2"].amount,
    r.bySr["2"].value,
    r.bySr["5"].amount,
    r.bySr["15"].amount,
  ], ["computed", R(21000), R(150000), R(21000), R(54000)]);

  const impNoVat = entries.checkAnnexBImport({
    collectorate: "Karachi Appraisement (East)",
    gdType: "IM",
    gdNo: "KAPE-HC-9003",
    gdDate: "2026-09-12",
    importType: "COMMERCIAL",
    hsCode: "8517.6270",
    stRatePercent: "18",
    taxableValue: "100000",
    salesTaxPaid: "18000",
    valueAdditionTaxPaid: "0",
    nonCreditableInput: "0",
    fedPaid: "0",
  }, SEP);
  const rNoVat = compute.computeSrbReturn({
    period: SEP,
    sales: [],
    purchases: [],
    figures: { ...figuresLib.emptySrbFigures(), annexBImports: [impNoVat.entry] },
  });
  check("zero value addition tax prompts a GD review", rNoVat.problems.some((p) => p.code === "srb_import_vat_missing"), true);
  check("imports always prompt eligibility review", rNoVat.problems.some((p) => p.code === "srb_import_credit_review"), true);
  check("import input can trigger Rule 16 scan reminder", rNoVat.problems.some((p) => p.code === "srb_evidence_needed"), true);
  const thresholdSale = okSale(saleRaw({ valueExclTax: "600000", salesTax: "90000" }));
  const thresholdResult = (tax) => compute.computeSrbReturn({
    period: SEP, sales: [thresholdSale], purchases: [],
    figures: { ...figuresLib.emptySrbFigures(), annexBImports: [{ ...impNoVat.entry, salesTaxPaid: R(tax) }] },
  });
  const partlyNonCreditable = compute.computeSrbReturn({
    period: SEP, sales: [thresholdSale], purchases: [],
    figures: { ...figuresLib.emptySrbFigures(), annexBImports: [{ ...impCommercial.entry, nonCreditableInput: R(3000) }] },
  });
  check("reviewed non-creditable import tax flows once to Row 4", [partlyNonCreditable.bySr["2"].amount, partlyNonCreditable.bySr["4"].amount, partlyNonCreditable.bySr["5"].amount], [R(21000), R(3000), R(18000)]);
  const legacyImport = { ...impCommercial.entry }; delete legacyImport.nonCreditableInput;
  const legacyResult = compute.computeSrbReturn({ period: SEP, sales: [], purchases: [], figures: { ...figuresLib.emptySrbFigures(), annexBImports: [legacyImport] } });
  check("legacy imports without reviewed amounts block estimate and approval", [legacyResult.canEstimate, legacyResult.problems.some(p => p.code === "srb_import_credit_unreviewed")], [false, true]);
  const restoredLegacy = figuresLib.parseStoredSrbFigures({ annexBImports: [legacyImport] });
  check("legacy stored import stays unreviewed and is not silently assigned zero", [restoredLegacy.annexBImports[0].nonCreditableInput, figuresLib.srbFiguresToForm(restoredLegacy).annexBImports[0].nonCreditableInput], [null, ""]);
  check("unreviewed import cannot create approval packet", estimate.buildSrbApprovalPacket({ approvedAt: new Date(), period: SEP, businessName: "Test", registrationNo: "1234567-8", figures: restoredLegacy, sales: [], purchases: [], result: legacyResult }).ok, false);
  check("non-creditable amount must be entered and within the tax paid", [
    entries.checkAnnexBImport({ ...importRaw, stRatePercent: "15", nonCreditableInput: "" }, SEP).ok,
    entries.checkAnnexBImport({ ...importRaw, stRatePercent: "15", nonCreditableInput: "151" }, SEP).ok,
    entries.checkAnnexBImport({ ...importRaw, stRatePercent: "15", nonCreditableInput: "-1" }, SEP).ok,
    entries.checkAnnexBImport({ ...importRaw, stRatePercent: "15", nonCreditableInput: "150" }, SEP).ok,
  ], [false, false, false, true]);
  check("Rule 16 estimated threshold is strictly greater than 20%", [
    thresholdResult(18000).problems.some((p) => p.code === "srb_evidence_needed"),
    thresholdResult(18001).problems.some((p) => p.code === "srb_evidence_needed"),
  ], [false, true]);
}

// 12b. Annex-E s.15B 1/12th monthly installment schedule -> Row 3
{
  const assetRes = entries.checkAnnexEAsset({
    supplierNtn: "7654321",
    supplierName: "Server Supplier Ltd",
    sourceType: "LOCAL",
    docNo: "CAP-01",
    docDate: "2026-07-15",
    hsCode: "8471.4900",
    ratePercent: "18",
    valueExclTax: "1000000",
    salesTaxInvolved: "120000",
    nonCreditableInput: "0",
    exclusiveTaxableUse: true,
  }, SEP);
  check("Annex-E Chapter 84 asset validates", [assetRes.ok, assetRes.entry.isChapter84Or85], [true, true]);
  const nonChAsset = entries.checkAnnexEAsset({
    supplierNtn: "7654321",
    supplierName: "Furniture Ltd",
    sourceType: "LOCAL",
    docNo: "CAP-NON84",
    docDate: "2026-09-15",
    hsCode: "9403.1000",
    ratePercent: "18",
    valueExclTax: "100000",
    salesTaxInvolved: "18000",
    exclusiveTaxableUse: true,
  }, SEP);
  check("Annex-E non-Ch 84/85 fixed asset uses 1 installment instead of 12", [
    nonChAsset.ok,
    nonChAsset.entry.isChapter84Or85,
    entries.computeAnnexEInstallment(nonChAsset.entry, SEP).totalInstallments,
    entries.computeAnnexEInstallment(nonChAsset.entry, SEP).thisMonthCredit,
  ], [true, false, 1, R(18000)]);
  const nonExclAsset = entries.checkAnnexEAsset({
    supplierNtn: "7654321",
    supplierName: "Server Supplier Ltd",
    sourceType: "LOCAL",
    docNo: "CAP-MIXED",
    docDate: "2026-09-15",
    hsCode: "8471.4900",
    ratePercent: "18",
    valueExclTax: "100000",
    salesTaxInvolved: "18000",
    exclusiveTaxableUse: false,
  }, SEP);
  check("Annex-E non-exclusive asset disallowed under s.15A(1)(f)", [
    entries.computeAnnexEInstallment(nonExclAsset.entry, SEP).status,
    entries.computeAnnexEInstallment(nonExclAsset.entry, SEP).thisMonthCredit,
  ], ["excluded_non_exclusive", 0]);

  const julInst = entries.computeAnnexEInstallment(assetRes.entry, { year: 2026, month: 7 });
  const sepInst = entries.computeAnnexEInstallment(assetRes.entry, SEP);
  const nextJulInst = entries.computeAnnexEInstallment(assetRes.entry, { year: 2027, month: 7 });
  check("s.15B 1/12th installment progression (Jul #1, Sep #3, Next Jul completed)", [
    [julInst.installmentNo, julInst.thisMonthCredit, julInst.priorClaimed, julInst.balanceRemaining, julInst.status],
    [sepInst.installmentNo, sepInst.thisMonthCredit, sepInst.priorClaimed, sepInst.balanceRemaining, sepInst.status],
    [nextJulInst.installmentNo, nextJulInst.thisMonthCredit, nextJulInst.balanceRemaining, nextJulInst.status],
  ], [
    [1, R(10000), 0, R(110000), "active"],
    [3, R(10000), R(20000), R(90000), "active"],
    [12, 0, 0, "completed"],
  ]);

  const rCap = compute.computeSrbReturn({
    period: SEP,
    sales: [okSale(saleRaw({ valueExclTax: "200000", salesTax: "30000" }))],
    purchases: [],
    figures: { ...figuresLib.emptySrbFigures(), annexEAssets: [assetRes.entry], annexECredit3: R(5000) },
  });
  check("Row 3 combines s.15B 1/12th (10,000) + manual adjustment (5,000)", [
    rCap.annexEComputed3,
    rCap.bySr["3"].amount,
    rCap.bySr["3"].status,
    rCap.bySr["15"].amount,
  ], [R(10000), R(15000), "computed", R(15000)]);
}

// 12c. Annex-C1 Table-I (Row 14b) & Table-II (provider credit) + B-02384 warning
{
  const c1Agent = entries.checkAnnexC1Entry({
    role: "COLLECTION_AGENT",
    scheme: "FOOD_DELIVERY_UNREGISTERED",
    counterpartyNtn: "9999998",
    counterpartyName: "HomeChef Kitchen",
    cpc: "63310",
    docNo: "C1-01",
    docDate: "2026-09-15",
    grossValue: "100000",
    baseTaxRatePercent: "15",
    collectionRatePercent: "1",
    taxCollected: "1000",
  }, SEP);
  const c1Provider = entries.checkAnnexC1Entry({
    role: "PROVIDER_CREDIT",
    scheme: "FOOD_DELIVERY_REGISTERED",
    counterpartyNtn: "1112223",
    counterpartyName: "Delivery App Ltd",
    cpc: "63310",
    docNo: "C1-02",
    docDate: "2026-09-16",
    grossValue: "200000",
    baseTaxRatePercent: "8",
    collectionRatePercent: "50",
    taxCollected: "8000",
  }, SEP);
  check("Annex-C1 entries validate", [c1Agent.ok, c1Provider.ok], [true, true]);

  const rC1 = compute.computeSrbReturn({
    period: SEP,
    sales: [okSale(saleRaw({ valueExclTax: "200000", salesTax: "30000" }))],
    purchases: [okPurchase(purchaseRaw({ valueExclTax: "100000", salesTax: "15000", stWithheldAsAgent: "3000" }))],
    figures: { ...figuresLib.emptySrbFigures(), annexC1Collections: [c1Agent.entry, c1Provider.entry] },
  });
  check("Row 14b = 1,000, Table-II credit = 8,000 reduces Row 13/15 without reducing Row 14b", [
    rC1.bySr["14b"].status,
    rC1.bySr["14b"].amount,
    rC1.collectionAgentCreditTable2,
    rC1.bySr["13"].amount, // 30,000 - (8,000 + 15,000) = 7,000
    rC1.bySr["15"].amount, // 7,000 + 3,000 (14a) + 1,000 (14b) = 11,000
  ], ["computed", R(1000), R(8000), R(7000), R(11000)]);
  check("Row 14a & Row 14b emit B-02384 guidance warnings", [
    rC1.problems.some((p) => p.code === "srb_wh_deposit_guidance"),
    rC1.problems.some((p) => p.code === "srb_collection_agent_deposit"),
  ], [true, true]);
}

// 12d. Option Form diagnostics (Form S for p2-20)
{
  const sIt = [okSale(saleRaw({ docNo: "IT-1", cpc: "83131", rateId: "p2-20", valueExclTax: "100000", salesTax: "3000" }))];
  const rMissing = compute.computeSrbReturn({ period: SEP, sales: sIt, purchases: [], figures: figuresLib.emptySrbFigures() });
  const rElected = compute.computeSrbReturn({
    period: SEP,
    sales: sIt,
    purchases: [],
    figures: { ...figuresLib.emptySrbFigures(), optionElections: ["FORM_S"] },
  });
  check("p2-20 without FORM_S triggers srb_option_form_missing; with FORM_S clears it", [
    rMissing.problems.some((p) => p.code === "srb_option_form_missing"),
    rElected.problems.some((p) => p.code === "srb_option_form_missing"),
  ], [true, false]);
}

// 12e. Withholding Rules 2014 checks (telecom 0% warning, unregistered missing 100%, ad 100%)
{
  const pTel = okPurchase(purchaseRaw({ docNo: "WH-TEL", cpc: "84110", rateId: "p1-2", valueExclTax: "10000", salesTax: "1950", stWithheldAsAgent: "390" }));
  const pUnreg = okPurchase(purchaseRaw({ docNo: "WH-UNR", supplierType: "UNREGISTERED", supplierNtn: "", cpc: "83211", rateId: "standard", valueExclTax: "10000", salesTax: "1500", stWithheldAsAgent: "" }));
  const pAd = okPurchase(purchaseRaw({ docNo: "WH-AD", cpc: "83632", rateId: "standard", valueExclTax: "100000", salesTax: "15000", stWithheldAsAgent: "3000" }));
  const rWh = compute.computeSrbReturn({ period: SEP, sales: [], purchases: [pTel, pUnreg, pAd], figures: figuresLib.emptySrbFigures() });
  check("Withholding warnings emitted for exempt telecom, missing unregistered WH, and partial ad WH", [
    rWh.problems.some((p) => p.code === "srb_wh_exempt_service"),
    rWh.problems.some((p) => p.code === "srb_wh_unregistered_missing"),
    rWh.problems.some((p) => p.code === "srb_wh_advert_rent_rate"),
  ], [true, true, true]);
}

// 12f. Place of Provision Inter-Province Splits feed into Rule 22 + OIB POS fee
{
  const splitRes = entries.checkInterProvinceSplit({
    description: "Karachi to Lahore freight",
    cpc: "65111",
    originProvince: "SINDH",
    destinationProvince: "PUNJAB",
    isCompany: true,
    totalValue: "500000",
    totalInputTax: "0",
  });
  check("Place of Provision 50/50 split validated", [splitRes.ok, splitRes.entry.sindhValue, splitRes.entry.outOfSindhValue], [true, R(250000), R(250000)]);
  const rPop = compute.computeSrbReturn({
    period: SEP,
    sales: [okSale(saleRaw({ cpc: "65111", rateId: "standard", valueExclTax: "250000", salesTax: "37500" }))],
    purchases: [okPurchase(purchaseRaw({ valueExclTax: "100000", salesTax: "15000", attribution: "COMMON" }))],
    figures: {
      ...figuresLib.emptySrbFigures(),
      rule22AutoApportion: true,
      interProvinceSplits: [splitRes.entry],
      posIntegrated: true,
      posInvoiceCount: 250,
    },
  });
  // Sindh 250k vs Out-of-Sindh 250k -> 50% Rule 22 disallowance on 15,000 common input = 7,500
  check("Place of Provision feeds Rule 22 (50% of 15,000 = 7,500) & POS fee = Rs 250", [
    rPop.rule22Apportionment.outOfSindhValue,
    rPop.bySr["4"].amount,
    rPop.posFeeRupees,
    rPop.problems.some((p) => p.code === "srb_pos_fee_due"),
  ], [R(250000), R(7500), 250, true]);
}

// 12g. Phase 2 figures round-trip preserves empty equality and full schedules
{
  const f = figuresLib.emptySrbFiguresForm();
  f.optionElections = ["FORM_S", "FORM_F"];
  f.posIntegrated = true;
  f.posInvoiceCount = "120";
  f.annexBImports = [{
    collectorate: "Karachi Appraisement (East)",
    gdType: "IM",
    gdNo: "GD-101",
    gdDate: "2026-09-05",
    importType: "COMMERCIAL",
    hsCode: "8517.6270",
    stRatePercent: "18",
    taxableValue: "100000",
    salesTaxPaid: "18000",
    valueAdditionTaxPaid: "3000",
    nonCreditableInput: "0",
    fedPaid: "0",
  }];
  const v1 = figuresLib.validateSrbFiguresForm(f, SEP);
  check("Phase 2 figures form validates and round-trips", v1.ok, true);
  const f2 = figuresLib.srbFiguresToForm(v1.value);
  const v2 = figuresLib.validateSrbFiguresForm(f2, SEP);
  check("Phase 2 figures round-trip equality", v2.value, v1.value);
}

// 12h. Async checks: Blank templates, CSV/XLSX bulk import, & 8-sheet XLSX export
async function runPhase2AsyncChecks() {
  const AUG = { year: 2026, month: 8 };
  const salesTplBytes = await xlsxExport.buildSrbBlankImportTemplate("SRB_SALES");
  const salesImported = await importSheet.parseSrbAnnexImport({
    bytes: salesTplBytes,
    filename: "SRB_AnnexC_Sales_Template.xlsx",
    kind: "SRB_SALES",
    period: SEP,
  });
  check("Annex-C template round-trips through Excel bulk importer", [
    salesImported.ok,
    salesImported.entries?.length,
    salesImported.entries?.[0]?.docNo,
    salesImported.entries?.[0]?.valueExclTax,
  ], [true, 1, "INV-1001", R(100000)]);

  const purchTplBytes = await xlsxExport.buildSrbBlankImportTemplate("SRB_PURCHASES");
  const purchImported = await importSheet.parseSrbAnnexImport({
    bytes: purchTplBytes,
    filename: "SRB_AnnexA_Purchases_Template.xlsx",
    kind: "SRB_PURCHASES",
    period: SEP,
  });
  check("Annex-A template round-trips through Excel bulk importer", [
    purchImported.ok,
    purchImported.entries?.length,
    purchImported.entries?.[0]?.docNo,
    purchImported.entries?.[0]?.salesTax,
  ], [true, 1, "BILL-2001", R(9750)]);

  const csvText = [
    "docType,docNo,docDate,buyerNtn,buyerName,buyerType,cpc,ratePercent,valueExclTax,salesTax,stWithheld",
    "SI,CSV-1,2026-09-18,1234567,CSV Client Ltd,INTERMEDIARY,83211,15,200000,30000,6000",
  ].join("\n");
  const csvImported = await importSheet.parseSrbAnnexImport({
    bytes: new TextEncoder().encode(csvText),
    filename: "sales.csv",
    kind: "SRB_SALES",
    period: SEP,
  });
  check("CSV Annex-C import parses and validates rows", [
    csvImported.ok,
    csvImported.entries?.length,
    csvImported.entries?.[0]?.stWithheld,
  ], [true, 1, R(6000)]);

  const badZip = await importSheet.parseSrbAnnexImport({
    bytes: new TextEncoder().encode("not a real xlsx file"),
    filename: "fake.xlsx",
    kind: "SRB_SALES",
    period: SEP,
  });
  check("rejects fake .xlsx missing PK signature", badZip.ok, false);

  const exportRes = compute.computeSrbReturn({
    period: SEP,
    sales: salesImported.entries,
    purchases: purchImported.entries,
    figures: figuresLib.emptySrbFigures(),
  });
  const wbBytes = await xlsxExport.buildSrbReturnWorkbook({
    businessName: "Karachi Tech Services",
    registrationNo: "1234567-8",
    period: SEP,
    result: exportRes,
    sales: salesImported.entries,
    purchases: purchImported.entries,
    figures: figuresLib.emptySrbFigures(),
  });
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(Buffer.from(wbBytes));
  check("8-sheet SST-03 XLSX workbook contains all required worksheets", wb.worksheets.map((s) => s.name), [
    "SST-03 Return",
    "Annex-C Sales",
    "Annex-A Purchases",
    "Annex-B Imports",
    "Annex-E Capital (s.15B)",
    "Annex-D Exports",
    "Annex-C1 Collections",
    "Options & Place of Prov",
  ]);

  const augFigures = figuresLib.emptySrbFigures();
  const augResult = compute.computeSrbReturn({ period: AUG, sales: [], purchases: [], figures: augFigures });
  const augWbBytes = await xlsxExport.buildSrbReturnWorkbook({
    businessName: "Karachi Tech Services",
    registrationNo: "1234567-8",
    period: AUG,
    result: augResult,
    sales: [],
    purchases: [],
    figures: augFigures,
  });
  const augWb = new ExcelJS.Workbook();
  await augWb.xlsx.load(Buffer.from(augWbBytes));
  const augSummaryText = augWb.getWorksheet("SST-03 Return").getSheetValues().flat().join(" ");
  check("August XLSX marks every monthly date as reference-only when profile is unconfirmed and embeds the scoped circular", [
    augSummaryText.includes("Annex-C monthly baseline reference only: 2026-09-10"),
    augSummaryText.includes("Payment monthly baseline reference only: 2026-09-15"),
    augSummaryText.includes("SST-03 monthly baseline reference only (profile/notice review; not a final deadline): 2026-09-18"),
    augSummaryText.includes("SRB Circular No. 1/2026"),
    augSummaryText.includes("CPC 71311"),
    augSummaryText.includes("not a final deadline or late/Rule 12 determination"),
  ], [true, true, true, true, true, true]);

  const augProfileResult = compute.computeSrbReturn({
    period: AUG, sales: [], purchases: [], figures: augFigures, dueDateProfile: confirmedLifeInsuranceProfile,
  });
  const augProfileWbBytes = await xlsxExport.buildSrbReturnWorkbook({
    businessName: "Karachi Tech Services",
    registrationNo: "1234567-8",
    period: AUG,
    result: augProfileResult,
    sales: [],
    purchases: [],
    figures: augFigures,
    dueDateProfile: confirmedLifeInsuranceProfile,
  });
  const augProfileWb = new ExcelJS.Workbook();
  await augProfileWb.xlsx.load(Buffer.from(augProfileWbBytes));
  const augProfileSummaryText = augProfileWb.getWorksheet("SST-03 Return").getSheetValues().flat().join(" ");
  check("profile-confirmed XLSX applies the CPC-scoped filing date but labels baseline payment accurately", [
    augProfileSummaryText.includes("Payment monthly baseline: 2026-09-15"),
    augProfileSummaryText.includes("SST-03 profile-specific date (user-reported profile): 2026-09-30"),
    augProfileSummaryText.includes("PROFILE-SCOPED SRB NOTICE APPLIED: SRB Circular No. 1/2026"),
    augProfileSummaryText.includes("TaxRocket has not verified it"),
    augProfileSummaryText.includes("payment due date was not extended"),
  ], [true, true, true, true, true]);
}

// ---------------------------------------------------------------------------
// 13. Phase 3: Section 73 threshold, Continuity, Portal Pack & Annual Rollup
// ---------------------------------------------------------------------------
async function runPhase3Checks() {
  // 13a. Section 73 >= Rs 50,000 threshold (single & cumulative per supplier)
  const s73Single = [
    okPurchase(
      purchaseRaw({
        docNo: "S73-1",
        supplierNtn: "9999999-1",
        supplierName: "Big Vendor",
        valueExclTax: "45000",
        salesTax: "6750", // gross Rs 51,750 >= 50,000
      }),
      SEP,
    ),
  ];
  const s73SingleRes = checksLib.checkSrbInvoices({ period: SEP, sales: [], purchases: s73Single });
  check(
    "Section 73 warns on single registered purchase >= Rs 50,000 gross",
    s73SingleRes.problems.some((p) => p.code === "srb_section73_threshold"),
    true,
  );

  const s73Cumul = [
    okPurchase(
      purchaseRaw({
        docNo: "C73-1",
        supplierNtn: "8888888-2",
        supplierName: "Split Vendor",
        valueExclTax: "25000",
        salesTax: "3750", // gross 28,750
      }),
      SEP,
    ),
    okPurchase(
      purchaseRaw({
        docNo: "C73-2",
        supplierNtn: "8888888-2",
        supplierName: "Split Vendor",
        valueExclTax: "25000",
        salesTax: "3750", // cumulative 57,500 >= 50,000
      }),
      SEP,
    ),
  ];
  const s73CumulRes = checksLib.checkSrbInvoices({ period: SEP, sales: [], purchases: s73Cumul });
  check(
    "Rule 22A prompts review of each eligible purchase, independently of supplier aggregate",
    s73CumulRes.problems.filter((p) => p.code === "srb_section73_threshold").length,
    2,
  );

  const s73Below = [
    okPurchase(
      purchaseRaw({
        docNo: "S73-OK",
        supplierNtn: "7777777-3",
        supplierName: "Small Vendor",
        valueExclTax: "20000",
        salesTax: "3000", // gross 23,000 < 50,000
      }),
      SEP,
    ),
  ];
  const s73BelowRes = checksLib.checkSrbInvoices({ period: SEP, sales: [], purchases: s73Below });
  check(
    "Rule 22A prompts review below Rs 50,000",
    s73BelowRes.problems.some((p) => p.code === "srb_section73_threshold"),
    true,
  );

  // 13b. Multi-month continuity: Row 19 -> Row 6, Ch. 84/85 s.15B Annex-E, Option Forms
  check("previousTaxPeriod wraps Jan to prior Dec", continuityLib.previousTaxPeriod({ year: 2027, month: 1 }), {
    year: 2026,
    month: 12,
  });
  check("srbFiscalYearStartYear splits July vs June", [
    continuityLib.srbFiscalYearStartYear({ year: 2026, month: 7 }),
    continuityLib.srbFiscalYearStartYear({ year: 2027, month: 6 }),
  ], [2026, 2026]);

  const AUG = { year: 2026, month: 8 };
  const capChecked = entries.checkAnnexEAsset(
    {
      sourceType: "LOCAL",
      docNo: "CAP-01",
      docDate: "2026-08-15",
      hsCode: "8471.3000",
      supplierName: "Tech Hardware",
      supplierNtn: "1122334-5",
      ratePercent: "15",
      valueExclTax: "1200000",
      salesTaxInvolved: "180000", // 15,000/month over 12 months
      nonCreditableInput: "0",
      exclusiveTaxableUse: true,
    },
    AUG,
    { id: "cap-aug-1" },
  );
  check("Aug Annex-E capital asset validates", capChecked.ok, true);
  const augFigures = {
    ...figuresLib.emptySrbFigures(),
    optionElections: ["FORM_S"],
    annexEAssets: [capChecked.entry],
  };
  const augSales = [okSale(saleRaw({ docNo: "A-S1", docDate: "2026-08-10", valueExclTax: "100000", salesTax: "15000" }), AUG)];
  const augPurch = [okPurchase(purchaseRaw({ docNo: "A-P1", docDate: "2026-08-12", valueExclTax: "400000", salesTax: "60000" }), AUG)];
  // Aug input: 60,000 + 15,000 (Annex-E 1/12) = 75,000; output = 15,000 => Row 19 = 60,000
  const augComp = compute.computeSrbReturn({ period: AUG, sales: augSales, purchases: augPurch, figures: augFigures });
  check("Aug Row 19 carries forward 60,000", augComp.bySr["19"].amount, R(60000));

  const sepFiguresBefore = figuresLib.emptySrbFigures();
  const suggestion = continuityLib.computeSrbPreviousMonthCarryForward({
    currentPeriod: SEP,
    currentFigures: sepFiguresBefore,
    previousFiling: {
      period: AUG,
      status: "SUBMITTED",
      sales: augSales,
      purchases: augPurch,
      figures: augFigures,
    },
  });
  check("Continuity pulls Row 19 (60k), active Annex-E asset, and same-FY Option Form", [
    suggestion.previousRow19Paisa,
    suggestion.row6Matches,
    suggestion.carryForwardAnnexEAssets.length,
    suggestion.sameFyOptionForms,
    suggestion.hasAnythingToPull,
  ], [R(60000), false, 1, ["FORM_S"], true]);

  const sepMismatchRes = compute.computeSrbReturn({
    period: SEP,
    sales: [],
    purchases: [],
    figures: sepFiguresBefore,
    previousMonthCarryForward: {
      row19CreditPaisa: suggestion.previousRow19Paisa,
      pendingAnnexEAssets: suggestion.carryForwardAnnexEAssets.length,
    },
  });
  check("Continuity warns on Row 6 mismatch and un-pulled Annex-E asset", [
    sepMismatchRes.problems.some((p) => p.code === "srb_carry_forward_mismatch"),
    sepMismatchRes.problems.some((p) => p.code === "srb_annex_e_carryover_available"),
  ], [true, true]);

  const sepFiguresApplied = continuityLib.applyCarryForwardToFigures(sepFiguresBefore, suggestion);
  const sepMatchedRes = compute.computeSrbReturn({
    period: SEP,
    sales: [],
    purchases: [],
    figures: sepFiguresApplied,
    previousMonthCarryForward: {
      row19CreditPaisa: suggestion.previousRow19Paisa,
      pendingAnnexEAssets: 0,
    },
  });
  check("Applied carry-forward aligns Row 6 = 60,000 and Row 3 = 15,000", [
    sepMatchedRes.bySr["6"].amount,
    sepMatchedRes.bySr["3"].amount,
    sepMatchedRes.problems.some((p) => p.code === "srb_carry_forward_mismatch"),
  ], [R(60000), R(15000), false]);

  // 13c. Portal export CSVs, checklist, & PSID/CPR validation
  const csvC = portalPackLib.buildSrbAnnexCCsv({
    registrationNo: "1234567-8",
    period: SEP,
    sales: [okSale(saleRaw({ docNo: "S-CSV,1", buyerName: 'Acme "Sindh" Co' }), SEP)],
  });
  check("Annex-C CSV quotes commas/quotes and starts with UTF-8 BOM", [
    csvC.startsWith("\uFEFF"),
    csvC.includes('"S-CSV,1"'),
    csvC.includes('"Acme ""Sindh"" Co"'),
  ], [true, true, true]);

  const csvA = portalPackLib.buildSrbAnnexACsv({
    registrationNo: "1234567-8",
    period: SEP,
    purchases: [okPurchase(purchaseRaw({ docNo: "P-CSV-1" }), SEP)],
  });
  check("Annex-A CSV includes header and purchase row", [
    csvA.includes("BuyerRegistration,DocType"),
    csvA.includes("P-CSV-1"),
  ], [true, true]);

  const checklist = portalPackLib.buildSrbPortalChecklist({
    businessName: "Karachi Tech Services",
    registrationNo: "1234567-8",
    period: SEP,
    result: sepMatchedRes,
    figures: sepFiguresApplied,
    salesCount: 1,
    purchasesCount: 1,
  });
  check("Portal checklist labels unknown-profile dates as references and does not confuse PSID with filing acknowledgement", [
    checklist.includes("SUBMIT ANNEX-C"),
    checklist.includes("Monthly baseline references only (return frequency not confirmed; not taxpayer-specific deadlines)"),
    checklist.includes("Rule 13A/14 dates above are monthly baseline references only"),
    checklist.includes("Confirm that this monthly workflow applies"),
    checklist.includes("quarterly returns for specified classes of persons"),
    checklist.includes("monthly SRB returns only") && checklist.includes("specified classes of persons"),
    checklist.includes("Confirm profile and applicable dates with SRB"),
    checklist.includes("PSID alone does not prove return submission"),
  ], [true, true, true, true, true, true, true, true]);

  const augChecklist = portalPackLib.buildSrbPortalChecklist({
    businessName: "Karachi Tech Services",
    registrationNo: "1234567-8",
    period: AUG,
    result: compute.computeSrbReturn({ period: AUG, sales: [], purchases: [], figures: figuresLib.emptySrbFigures() }),
    figures: figuresLib.emptySrbFigures(),
    salesCount: 0,
    purchasesCount: 0,
  });
  check("August 2026 checklist discloses the CPC-scoped circular and labels baseline dates as reference-only", [
    augChecklist.includes("Monthly baseline references only (return frequency not confirmed; not taxpayer-specific deadlines)"),
    augChecklist.includes("SRB Circular No. 1/2026"),
    augChecklist.includes("CPC 71311"),
    augChecklist.includes("payment due date was not extended"),
    augChecklist.includes("a deadline confirmed with SRB (Rule 14 monthly baseline reference 2026-09-18)"),
    augChecklist.includes("VERIFY AND E-FILE SST-03 BY a deadline confirmed with SRB"),
  ], [true, true, true, true, true, true]);
  const augAppliedChecklist = portalPackLib.buildSrbPortalChecklist({
    businessName: "Karachi Tech Services",
    registrationNo: "1234567-8",
    period: AUG,
    result: compute.computeSrbReturn({ period: AUG, sales: [], purchases: [], figures: figuresLib.emptySrbFigures(), dueDateProfile: confirmedLifeInsuranceProfile }),
    figures: figuresLib.emptySrbFigures(),
    salesCount: 0,
    purchasesCount: 0,
    dueDateProfile: confirmedLifeInsuranceProfile,
  });
  check("profile-confirmed checklist applies only the scoped return date and preserves the payment baseline", [
    augAppliedChecklist.includes("SST-03 profile-scoped return date 2026-09-30"),
    augAppliedChecklist.includes("PROFILE-SCOPED NOTICE APPLIED"),
    augAppliedChecklist.includes("Payment baseline 2026-09-15"),
    augAppliedChecklist.includes("user-reported e-SRB profile"),
    augAppliedChecklist.includes("Confirm applicability with SRB"),
  ], [true, true, true, true, true]);
  const quarterlyChecklist = portalPackLib.buildSrbPortalChecklist({
    businessName: "Quarterly Services Co",
    registrationNo: "1234567-8",
    period: AUG,
    result: quarterlyResult,
    figures: figuresLib.emptySrbFigures(),
    salesCount: 0,
    purchasesCount: 0,
    dueDateProfile: confirmedQuarterlyProfile,
  });
  check("quarterly profile checklist omits monthly dates and filing/payment actions", [
    quarterlyChecklist.includes("not converted this month into a quarterly return"),
    quarterlyChecklist.includes("No monthly Annex-C, payment, return deadline"),
    quarterlyChecklist.includes("CREATE PSID"),
    quarterlyChecklist.includes("2026-09-18"),
  ], [true, true, false, false]);

  check("Submission metadata requires acknowledgement review and a return reference; PSID is supplemental", [
    portalPackLib.validateSrbSubmissionInput({ srbReferenceNo: "SST03-2026-1", acknowledgementReviewed: true }).ok,
    portalPackLib.validateSrbSubmissionInput({ srbReferenceNo: "SST03-2026-1", acknowledgementReviewed: false }).ok,
    portalPackLib.validateSrbSubmissionInput({ psidNo: "20261115000123", acknowledgementReviewed: true }).ok,
    portalPackLib.validateSrbSubmissionInput({ psidNo: "20261115000123", srbReferenceNo: "SST03-2026-1", paymentDate: "2026-09-15", acknowledgementReviewed: true }).ok,
    portalPackLib.validateSrbSubmissionInput({ srbReferenceNo: "SST03-2026-1", acknowledgementReviewed: true, notes: "password: secret" }).ok,
    portalPackLib.validateSrbSubmissionInput({ srbReferenceNo: "SST03-2026-1", acknowledgementReviewed: true, notes: "PIN 1234" }).ok,
    portalPackLib.validateSrbSubmissionInput({ srbReferenceNo: "SST03-2026-1", acknowledgementReviewed: true, notes: "OTP 999999" }).ok,
    portalPackLib.validateSrbSubmissionInput({ srbReferenceNo: "SST03-2026-1", acknowledgementReviewed: true, notes: "CAPTCHA text" }).ok,
  ], [true, false, false, true, false, false, false, false]);

  // 13d. July-June Annual SRB FY Rollup & XLSX export
  const rollup = annualLib.buildSrbAnnualRollup({
    businessName: "Karachi Tech Services",
    registrationNo: "1234567-8",
    startYear: 2026,
    monthlyFilings: [
      {
        filingId: "f-aug",
        period: AUG,
        status: "USER_REPORTED_SUBMITTED",
        referenceNo: "SST-AUG-1",
        sales: augSales,
        purchases: augPurch,
        figures: augFigures,
      },
      {
        filingId: "f-sep",
        period: SEP,
        status: "DRAFT",
        referenceNo: null,
        sales: [okSale(saleRaw({ docNo: "SEP-S1", docDate: "2026-09-10", valueExclTax: "100000", salesTax: "15000" }), SEP)],
        purchases: [],
        figures: sepFiguresApplied,
      },
    ],
  });
  check("Annual rollup does not count user-reported submission as officially filed", [
    rollup.months.length,
    rollup.coveredMonthCount,
    rollup.submittedMonthCount,
    rollup.missingMonths.length,
    rollup.unfiledMonths,
    rollup.carryForwardBreaks.length,
    rollup.totals.totalOutputTaxRupees,
  ], [12, 2, 0, 10, ["August 2026", "September 2026"], 0, 30000]);

  const annualBytes = await xlsxExport.buildSrbAnnualWorkbook(rollup);
  const annualWb = new ExcelJS.Workbook();
  await annualWb.xlsx.load(Buffer.from(annualBytes));
  check("Annual SRB XLSX workbook contains both summary and 12-month schedule sheets",
    annualWb.worksheets.map((s) => s.name),
    ["FY SST-03 Summary", "Month-by-Month Schedule"],
  );
}

// ---------------------------------------------------------------------------
// 14. Phase 4: Section 73 Banking Proof, SSTW-05/06 Certificates, SST-03A Diff
// ---------------------------------------------------------------------------
async function runPhase4Checks() {
  // 14a. Section 73 paymentRef within 180 days clears warning; > 180 days flags late payment
  const s73PaidOnTime = [
    okPurchase(
      purchaseRaw({
        docNo: "S73-PAID",
        supplierNtn: "9999999-1",
        supplierName: "Bank Paid Vendor",
        valueExclTax: "60000",
        salesTax: "9000", // gross 69,000 >= 50,000
        paymentMode: "IBFT",
        paymentBank: "Meezan Bank",
        paymentRefNo: "IBFT-9088",
        paymentDate: "2026-09-25",
      }),
      SEP,
    ),
  ];
  const s73PaidRes = checksLib.checkSrbInvoices({ period: SEP, sales: [], purchases: s73PaidOnTime });
  check("Section 73 IBFT payment proof within 180 days clears threshold warning", [
    s73PaidRes.problems.some((p) => p.code === "srb_section73_threshold"),
    s73PaidRes.problems.some((p) => p.code === "srb_section73_late_payment"),
    s73PaidOnTime[0].paymentRef.mode,
    s73PaidOnTime[0].paymentRef.refNo,
  ], [false, false, "IBFT", "IBFT-9088"]);

  const s73Late = [
    okPurchase(
      purchaseRaw({
        docNo: "S73-LATE",
        docDate: "2026-03-10", // inside 6-month claim window for Sep 2026
        supplierNtn: "9999999-1",
        supplierName: "Late Paid Vendor",
        valueExclTax: "60000",
        salesTax: "9000",
        paymentMode: "CHEQUE",
        paymentRefNo: "CHQ-101",
        paymentDate: "2026-09-25", // > 180 days after 2026-03-10 (199 days)
      }),
      SEP,
    ),
  ];
  const s73LateRes = checksLib.checkSrbInvoices({ period: SEP, sales: [], purchases: s73Late });
  check("Section 73 payment > 180 days raises srb_section73_late_payment",
    s73LateRes.problems.some((p) => p.code === "srb_section73_late_payment"),
    true,
  );

  // 14b. Form SSTW-05 / SSTW-06 withholding certificates & Excel workbook
  const whPurchases = [
    okPurchase(
      purchaseRaw({
        docNo: "WH-101",
        supplierNtn: "3333333-4",
        supplierName: "Karachi Media Ads",
        cpc: "83632",
        valueExclTax: "100000",
        salesTax: "15000",
        stWithheldAsAgent: "15000",
      }),
      SEP,
    ),
    okPurchase(
      purchaseRaw({
        docNo: "WH-102",
        supplierNtn: "4444444-5",
        supplierName: "IT Support Co",
        cpc: "83131",
        valueExclTax: "50000",
        salesTax: "7500",
        stWithheldAsAgent: "1500",
      }),
      SEP,
    ),
  ];
  const sstwPack = withholdingDocsLib.buildSrbWithholdingCertificates({
    businessName: "Karachi Tech Services",
    registrationNo: "1234567-8",
    period: SEP,
    purchases: whPurchases,
    srbReferenceNo: "SST03-202609-001",
    cprWithholdingS1: "S1-20261015-999",
    paymentDate: "2026-10-15",
  });
  check("SSTW-06 certificate pack aggregates 2 withheld lines totalling Rs 16,500", [
    sstwPack.certificates.length,
    sstwPack.totalWithheldPaisa,
    sstwPack.missingCprWarning,
    sstwPack.certificates[0].headOfAccount,
  ], [2, R(16500), false, "B-02384 — Sindh Sales Tax on Services"]);

  const sstwTxt = withholdingDocsLib.formatSstw06TextPack(sstwPack);
  check("SSTW-05/06 printable text includes certificate numbers, S1 CPR, and Head B-02384", [
    sstwTxt.includes("SSTW06-202609-001"),
    sstwTxt.includes("S1-20261015-999"),
    sstwTxt.includes("Notice (SSTW-05)"),
  ], [true, true, true]);

  const sstwBytes = await withholdingDocsLib.buildSrbWithholdingWorkbook(sstwPack);
  const sstwWb = new ExcelJS.Workbook();
  await sstwWb.xlsx.load(Buffer.from(sstwBytes));
  check("SSTW-06 Excel workbook creates certificate and supplier summary sheets",
    sstwWb.worksheets.map((s) => s.name),
    ["Form SSTW-06 Certificates", "Supplier Summary"],
  );

  // 14c. Amended Return (SST-03A) snapshot & diff
  const origSales = [okSale(saleRaw({ docNo: "O-1", valueExclTax: "100000", salesTax: "15000" }), SEP)];
  const origRes = compute.computeSrbReturn({ period: SEP, sales: origSales, purchases: [], figures: figuresLib.emptySrbFigures() });
  const origSnapshot = amendmentLib.extractSubmittedSnapshotFromResult(origRes);

  const revSales = [okSale(saleRaw({ docNo: "O-1", valueExclTax: "200000", salesTax: "30000" }), SEP)];
  const revFigures = {
    ...figuresLib.emptySrbFigures(),
    amended: true,
    taxPaidPrevious25: origSnapshot.balancePayable,
  };
  const revRes = compute.computeSrbReturn({ period: SEP, sales: revSales, purchases: [], figures: revFigures });
  const diff = amendmentLib.buildSrbAmendmentDiff({
    snapshot: origSnapshot,
    currentResult: revRes,
    currentFigures: revFigures,
  });
  check("SST-03A amendment diff verifies Row 25 carry-over and computes net Rs 15,000 delta", [
    diff.originalBalancePayablePaisa,
    diff.revisedGrossBeforeRow25Paisa,
    diff.row25TaxPaidPreviousPaisa,
    diff.revisedNetBalancePaisa,
    diff.row25MatchesOriginal,
    diff.changedRows.some((r) => r.sr === "9a" && r.deltaPaisa === R(15000)),
  ], [R(15000), R(30000), R(15000), R(15000), true, true]);
}

// ---------------------------------------------------------------------------
// 15. Phase 5: e-SRB Portal Map, Readiness & Bank Statement Section 73 Matcher
// ---------------------------------------------------------------------------
async function runPhase5Checks() {
  const s5 = [okSale(saleRaw({ docNo: "PM-1", valueExclTax: "200000", salesTax: "30000" }), SEP)];
  const p5 = [
    okPurchase(
      purchaseRaw({
        docNo: "PM-P1",
        supplierNtn: "5555555-1",
        supplierName: "Karachi Cloud Ltd",
        valueExclTax: "60000",
        salesTax: "9000", // gross 69,000 >= 50,000
        stWithheldAsAgent: "1800", // net after WH = 67,200
      }),
      SEP,
    ),
    okPurchase(
      purchaseRaw({
        docNo: "PM-P2",
        supplierNtn: "6666666-2",
        supplierName: "Media Agency",
        cpc: "83632",
        valueExclTax: "100000",
        salesTax: "15000", // gross 115,000 >= 50,000
        stWithheldAsAgent: "15000", // net after WH = 100,000
      }),
      SEP,
    ),
  ];
  const fig5 = { ...figuresLib.emptySrbFigures(), posIntegrated: true, posInvoiceCount: 25 };
  const res5 = compute.computeSrbReturn({
    period: SEP, sales: s5, purchases: p5, figures: fig5,
    dueDateProfile: confirmedMonthlyBaselineProfile,
  });
  const fp5 = estimate.srbFingerprintOf({
    period: SEP,
    registrationNo: "1234567-8",
    figures: fig5,
    sales: s5,
    purchases: p5,
    result: res5,
    dueDateProfile: confirmedMonthlyBaselineProfile,
  });
  const pkt5 = estimate.buildSrbApprovalPacket({
    approvedAt: new Date("2026-10-05T10:00:00Z"),
    period: SEP,
    businessName: "Karachi Tech Services",
    registrationNo: "1234567-8",
    figures: fig5,
    sales: s5,
    purchases: p5,
    result: res5,
    dueDateProfile: confirmedMonthlyBaselineProfile,
  });
  const pMap = portalMapLib.buildSrbPortalMap({
    period: SEP,
    businessName: "Karachi Tech Services",
    registrationNo: "1234567-8",
    sales: s5,
    purchases: p5,
    figures: fig5,
    result: res5,
    packetFingerprint: fp5,
    dueDateProfile: confirmedMonthlyBaselineProfile,
  });
  check("PortalMap computes PSID challan split and compliance flags", [
    pMap.formType,
    pMap.challanSplit.mainReturnPayablePaisa,
    pMap.challanSplit.withholdingRow14aPaisa,
    pMap.challanSplit.posFeeRupees,
    pMap.challanSplit.totalCashDepositPaisa,
    pMap.complianceFlags.section73PendingCount,
  ], ["SST-03", R(6000), R(16800), 25, R(22825), 2]);

  const mapWithManualReference = portalMapLib.buildSrbPortalMap({
    period: SEP, businessName: "Karachi Tech Services", registrationNo: "1234567-8",
    sales: s5, purchases: [{ ...p5[0], paymentRef: { mode: "IBFT", refNo: "user-entered", bank: "Test", date: "2026-09-20" } }],
    figures: fig5, result: res5, packetFingerprint: fp5,
    dueDateProfile: confirmedMonthlyBaselineProfile,
  });
  check("manual payment reference never implies independent verification", mapWithManualReference.annexes.annexA[0].section73Verified, false);
  const readyOk = portalMapLib.buildSrbPortalReadiness({
    result: res5,
    approvalCurrent: true,
    approvedPacket: pkt5.packet,
    portalMap: pMap,
  });
  const readyStale = portalMapLib.buildSrbPortalReadiness({
    result: res5,
    approvalCurrent: false,
    approvedPacket: pkt5.packet,
    portalMap: pMap,
  });
  check("Portal readiness unlocks when approved and blocks when unapproved", [
    readyOk.ready,
    readyOk.guidedFilingAllowed,
    readyStale.ready,
    readyStale.guidedFilingAllowed,
  ], [true, true, false, false]);

  // 15b. Historical unsafe bank matcher regression; not proof or current SRB law
  const bankCsv = [
    "Date,Description,Debit,Ref,Bank",
    "2026-09-12,IBFT TO KARACHI CLOUD LTD PM-P1,67200.00,IBFT-7711,Meezan Bank",
    "2026-09-14,CHQ MEDIA AGENCY ADVERT,100000.00,CHQ-8822,HBL",
  ].join("\n");
  const parsedBank = await bankVerifyLib.parseSrbBankStatementDebits({
    bytes: new TextEncoder().encode(bankCsv),
    filename: "sep-statement.csv",
  });
  check("Bank statement CSV parses 2 debit rows", [
    parsedBank.ok,
    parsedBank.rows.length,
    parsedBank.rows[0].mode,
    parsedBank.rows[1].mode,
  ], [true, 2, "IBFT", "CHEQUE"]);

  const matched5 = bankVerifyLib.matchSrbSection73BankPayments({
    purchases: p5,
    bankRows: parsedBank.rows,
  });
  check("Legacy matcher historical result (not verification): references suppress missing-reference prompts", [
    matched5.matchedCount,
    matched5.unmatchedOverThresholdCount,
    checksLib.checkSrbInvoices({ period: SEP, sales: s5, purchases: matched5.updatedPurchases }).problems.some((p) => p.code === "srb_section73_threshold"),
  ], [2, 0, false]);

  // 15c. Bulk Annex-A CSV import carries optional payment reference columns
  const s73Csv = [
    "docType,docNo,docDate,supplierNtn,supplierName,supplierType,kind,cpc,rateId,valueExclTax,salesTax,paymentMode,paymentBank,paymentRefNo,paymentDate",
    "PI,S73-IMP-1,2026-09-10,2233445-6,Cloud Provider,REGISTERED,SERVICES,83151,standard,100000,15000,IBFT,Meezan Bank,IBFT-9901,2026-09-12",
  ].join("\n");
  const s73Imported = await importSheet.parseSrbAnnexImport({
    bytes: new TextEncoder().encode(s73Csv),
    filename: "s73-purch.csv",
    kind: "SRB_PURCHASES",
    period: SEP,
  });
  check("Bulk Annex-A import preserves optional Section 73 paymentRef metadata", [
    s73Imported.ok,
    s73Imported.entries[0].paymentRef?.mode,
    s73Imported.entries[0].paymentRef?.bankName,
    s73Imported.entries[0].paymentRef?.refNo,
    s73Imported.entries[0].paymentRef?.paidDate,
  ], [true, "IBFT", "Meezan Bank", "IBFT-9901", "2026-09-12"]);
}

runPhase2AsyncChecks()
  .then(() => runPhase3Checks())
  .then(() => runPhase4Checks())
  .then(() => runPhase5Checks())
  .then(() => finish())
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
