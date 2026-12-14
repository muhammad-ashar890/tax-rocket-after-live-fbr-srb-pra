"use strict";
const {readWealthTotals,checkPreviousReturn}=require("./iris-other-sources-wealth");

const driver = require("./iris-tax-deduction-driver");

const CASH_DIVIDEND_LABELS = Object.freeze({
  "64030052": "Dividend u/s 150 @7.5%",
  "64030055": "Dividend u/s 150 @15%",
  "64030090": "Person receiving dividend from a company where the company's income is exempt from tax u/s 5 (@ 25% u/s 150)",
  "64330050": "Dividend u/s 150 - Dividend received from debt securities / mutual funds",
  "64330066": "Dividend u/s 150 @0%",
  "64030064": "Dividend u/s 150 (ATL @ 35% / Non-ATL @ 70%)",
});

const BONUS_SHARES_LABELS = Object.freeze({
  "64151351": "Bonus shares issued by companies u/s 236Z",
});

/** Refuse old/malformed/unscoped packets BEFORE acquiring a portal window. */
function getDividendPacketRoute(snapshot) {
  let sources = snapshot?.filing?.incomeSources ?? [];
  try { if (typeof sources === "string") sources = JSON.parse(sources); } catch { sources = []; }
  sources = Array.isArray(sources) ? sources.map(String) : [];
  const plan = snapshot?.otherSources?.taxDeductions;
  const bonusPlan = snapshot?.otherSources?.bonusShares;
  const selected = sources.includes("dividend") || Boolean(plan) || Boolean(bonusPlan);
  const fail = (reason) => ({selected, active: false, reason, agentFields: [], bonusSharesFields: []});
  if (!selected) return fail("not_selected");
  const sortedSources = new Set(sources).size === sources.length ? [...sources].sort() : [];
  const isDividendOnly = sortedSources.length === 1 && sortedSources[0] === "dividend";
  const isBankProfitDividend = sortedSources.length === 2 && sortedSources[0] === "bank_profit" && sortedSources[1] === "dividend";
  if ((!isDividendOnly && !isBankProfitDividend) || Number(snapshot?.filing?.taxYear) !== 2026 || snapshot?.filing?.filerType !== "myself") return fail("unsupported_dividend_source_set");
  if (!plan && !bonusPlan) return fail("dividend_payload_missing_or_stale");
  if (plan && (plan?.version !== "dividend-final-tax-v1" || !Array.isArray(plan.agentFields) || !plan.agentFields.length || typeof plan.evidenceFingerprint !== "string" || !plan.evidenceFingerprint.trim())) return fail("dividend_payload_missing_or_stale");
  if (bonusPlan && (bonusPlan?.version !== "bonus-shares-final-tax-v1" || !Array.isArray(bonusPlan.agentFields) || !bonusPlan.agentFields.length || typeof bonusPlan.evidenceFingerprint !== "string" || !bonusPlan.evidenceFingerprint.trim())) return fail("bonus_shares_payload_missing_or_stale");
  if (plan && bonusPlan && plan.evidenceFingerprint !== bonusPlan.evidenceFingerprint) return fail("dividend_evidence_fingerprint_mismatch");

  const seenCash = new Set();
  let cashGross = 0, cashWithheld = 0;
  for (const field of plan?.agentFields || []) {
    if (!field || !Object.hasOwn(CASH_DIVIDEND_LABELS, String(field.irisCode)) || field.label !== CASH_DIVIDEND_LABELS[String(field.irisCode)] || seenCash.has(String(field.irisCode))) return fail("dividend_row_not_allowlisted_or_duplicate");
    seenCash.add(String(field.irisCode));
    const checked = driver.prepareTaxDeductionField(field, {regimes: driver.OTHER_SOURCES_REGIMES, typedRegimes: driver.OTHER_SOURCES_TYPED_REGIMES, typedCells: driver.OTHER_SOURCES_TYPED_CELLS});
    if (!checked.valid || field.values.length !== 2 || field.regime !== "final" || field.cells !== "EED") return fail("dividend_grid_contract_mismatch");
    const amount = Number(field.values.find((value) => value.columnIndex === 0)?.value);
    const tax = Number(field.values.find((value) => value.columnIndex === 1)?.value);
    if (!Number.isSafeInteger(amount) || amount <= 0 || !Number.isSafeInteger(tax) || tax < 0 || tax > amount) return fail("dividend_amount_invalid");
    cashGross += amount; cashWithheld += tax;
    if (!Number.isSafeInteger(cashGross) || !Number.isSafeInteger(cashWithheld)) return fail("dividend_amount_overflow");
  }

  const seenBonus = new Set();
  let bonusGross = 0, bonusWithheld = 0;
  for (const field of bonusPlan?.agentFields || []) {
    if (!field || !Object.hasOwn(BONUS_SHARES_LABELS, String(field.irisCode)) || field.label !== BONUS_SHARES_LABELS[String(field.irisCode)] || seenBonus.has(String(field.irisCode))) return fail("bonus_shares_row_not_allowlisted_or_duplicate");
    seenBonus.add(String(field.irisCode));
    const checked = driver.prepareTaxDeductionField(field, {regimes: driver.TAX_CHARGEABLE_WHT_REGIMES, typedRegimes: driver.TAX_CHARGEABLE_WHT_TYPED_REGIMES, typedCells: driver.TAX_CHARGEABLE_WHT_TYPED_CELLS});
    if (!checked.valid || field.values.length !== 2 || field.regime !== "final" || field.cells !== "EED" || field.headerRowId !== "64000101") return fail("bonus_shares_grid_contract_mismatch");
    const amount = Number(field.values.find((value) => value.columnIndex === 0)?.value);
    const tax = Number(field.values.find((value) => value.columnIndex === 1)?.value);
    if (!Number.isSafeInteger(amount) || amount <= 0 || !Number.isSafeInteger(tax) || tax < 0 || tax >= amount) return fail("bonus_shares_amount_invalid");
    bonusGross += amount; bonusWithheld += tax;
    if (!Number.isSafeInteger(bonusGross) || !Number.isSafeInteger(bonusWithheld)) return fail("bonus_shares_amount_overflow");
  }

  const totalGross = cashGross + bonusGross;
  if (!Number.isSafeInteger(totalGross)) return fail("dividend_amount_overflow");
  if (plan) {
    if (plan.wealth?.finalTaxIncome?.irisCode !== "7033" || plan.wealth.finalTaxIncome.readOnly !== true || plan.wealth.finalTaxIncome.expected !== cashGross || plan.wealth?.taxOutflow?.irisCode !== "7098" || plan.wealth.taxOutflow.section !== "150" || plan.wealth.taxOutflow.amount !== cashWithheld || plan.wealth.netBankCredits !== cashGross - cashWithheld) return fail("dividend_wealth_proof_mismatch");
  }
  const map = snapshot?.portalFieldMap;
  const wealthFields = Array.isArray(map) ? map.filter((field) => field.sourceGroup === "wealthFields") : (map?.wealthFields || []);
  const outflows150 = wealthFields.filter((field) => String(field.irisCode) === "7098" && field.rowDescriptionIncludes === "Income tax deducted u/s 150");
  const outflows236z = wealthFields.filter((field) => String(field.irisCode) === "7098" && field.rowDescriptionIncludes === "Income tax deducted u/s 236Z");
  const otherOutflows = wealthFields.filter(
    (field) =>
      String(field.irisCode) === "7098" &&
      field.rowDescriptionIncludes !== "Income tax deducted u/s 150" &&
      field.rowDescriptionIncludes !== "Income tax deducted u/s 236Z" &&
      !(isBankProfitDividend && field.rowDescriptionIncludes === "Income tax deducted u/s 151"),
  );
  if (otherOutflows.length > 0) return fail("dividend_wealth_outflow_missing_or_duplicate");
  if ((cashWithheld > 0 && (outflows150.length !== 1 || Number(outflows150[0].value ?? outflows150[0].ourAmount) !== cashWithheld)) || (cashWithheld === 0 && outflows150.length !== 0)) return fail("dividend_wealth_outflow_missing_or_duplicate");
  if ((bonusWithheld > 0 && (outflows236z.length !== 1 || Number(outflows236z[0].value ?? outflows236z[0].ourAmount) !== bonusWithheld)) || (bonusWithheld === 0 && outflows236z.length !== 0)) return fail("bonus_shares_wealth_outflow_missing_or_duplicate");

  if (bonusPlan) {
    const bw = bonusPlan.wealth;
    if (
      bw?.finalTaxIncome?.irisCode !== "7033" ||
      bw.finalTaxIncome.readOnly !== true ||
      bw.finalTaxIncome.expected !== cashGross ||
      bw?.inflowAdjustment?.irisCode !== "7034" ||
      bw.inflowAdjustment.description !== "Bonus shares issued u/s 236Z" ||
      bw.inflowAdjustment.amount !== bonusGross ||
      bw?.taxOutflow?.irisCode !== "7098" ||
      bw.taxOutflow.section !== "236Z" ||
      bw.taxOutflow.amount !== bonusWithheld ||
      typeof bw.taxPaidInBank !== "boolean" ||
      !Array.isArray(bw.investments) ||
      !bw.investments.length
    ) return fail("bonus_shares_wealth_proof_mismatch");
    const inflows7034 = wealthFields.filter((field) => String(field.irisCode) === "7034");
    const matched7034 = inflows7034.filter((field) => field.rowDescriptionIncludes === bw.inflowAdjustment.description);
    if (inflows7034.length !== 1 || matched7034.length !== 1 || Number(matched7034[0].value ?? matched7034[0].ourAmount) !== bonusGross) {
      return fail("bonus_shares_wealth_inflow_missing_or_duplicate");
    }
    const expectedInvTotal = bw.taxPaidInBank ? bonusGross : bonusGross - bonusWithheld;
    const invSum = bw.investments.reduce((sum, item) => sum + Number(item?.amount ?? 0), 0);
    if (!Number.isSafeInteger(expectedInvTotal) || expectedInvTotal <= 0 || bw.totalInvestmentAmount !== expectedInvTotal || invSum !== expectedInvTotal) return fail("bonus_shares_investment_total_mismatch");
    const invRows = wealthFields.filter((field) => String(field.irisCode) === "7006");
    if (invRows.length !== bw.investments.length) return fail("bonus_shares_wealth_investment_missing_or_duplicate");
    for (const target of bw.investments) {
      if (!target.investmentTitle || !target.investmentContents || !Number.isSafeInteger(target.amount) || target.amount <= 0) return fail("bonus_shares_investment_invalid");
      const matched = invRows.filter((row) => row.rowDescriptionIncludes === target.investmentTitle && row.investmentTitle === target.investmentTitle && row.investmentContents === target.investmentContents);
      if (matched.length !== 1 || Number(matched[0].value ?? matched[0].ourAmount) !== target.amount) return fail("bonus_shares_wealth_investment_missing_or_duplicate");
    }
    if (bw.taxPaidInBank && wealthFields.some((row) => String(row.irisCode) === "7052")) return fail("bonus_shares_tax_payment_double_counted_7052");
  } else {
    if (wealthFields.some((row) => String(row.irisCode) === "7034")) return fail("bonus_shares_wealth_inflow_missing_or_duplicate");
    if (wealthFields.some((row) => String(row.irisCode) === "7006")) return fail("bonus_shares_wealth_investment_missing_or_duplicate");
  }

  const cashFields = plan?.agentFields || [];
  const bonusSharesFields = bonusPlan?.agentFields || [];
  const wealth = plan?.wealth || bonusPlan?.wealth;
  const reason = cashFields.length && bonusSharesFields.length
    ? "verified_dividend_and_bonus_shares"
    : bonusSharesFields.length
      ? "verified_bonus_shares"
      : "verified_cash_dividend";
  return {selected, active: true, reason, agentFields: cashFields, bonusSharesFields, wealth, bonusSharesWealth: bonusPlan?.wealth || null};
}

/** The same guarded driver as Business, with exact Other Sources and WHT specs. */
async function fillDividendEntries(windowInstance, route, options = {}) {
  if (!route?.active) throw new Error("Dividend route is not verified; no portal action is allowed.");
  let results = [];
  let ok = true;
  if (route.agentFields?.length) {
    const cashOutcome = await driver.fillTaxDeductions(windowInstance, route.agentFields, {
      ...options,
      spec: driver.OTHER_SOURCES_SPEC,
      sectionId: driver.OTHER_SOURCES_SECTION_ID,
      sourceGroup: "incomeFields",
      censusView: driver.OTHER_SOURCES_CENSUS_VIEW,
      typedRegimes: driver.OTHER_SOURCES_TYPED_REGIMES,
      typedCells: driver.OTHER_SOURCES_TYPED_CELLS,
    });
    results = results.concat(cashOutcome.results || []);
    ok = ok && Boolean(cashOutcome.ok);
  }
  if (route.bonusSharesFields?.length) {
    const bonusOutcome = await driver.fillTaxDeductions(windowInstance, route.bonusSharesFields, {
      ...options,
      spec: driver.TAX_CHARGEABLE_WHT_SPEC,
      sectionId: driver.TAX_CHARGEABLE_WHT_SECTION_ID,
      sourceGroup: "incomeFields",
      censusView: driver.TAX_CHARGEABLE_WHT_CENSUS_VIEW,
      typedRegimes: driver.TAX_CHARGEABLE_WHT_TYPED_REGIMES,
      typedCells: driver.TAX_CHARGEABLE_WHT_TYPED_CELLS,
    });
    results = results.concat(bonusOutcome.results || []);
    ok = ok && Boolean(bonusOutcome.ok);
  }
  return { ok, results };
}

const WEALTH_RECON_VIEW = "116 - Wealth Statement > Reconciliation of Net Assets";
const STRICT_AMOUNT_RE = /^-?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/;

function readDividendWealthTotals(tour, parseAmount, route, options = {}) {
  const totals = {};
  const evidence = {};
  const fail = (reason) => ({ ok: false, reason, totals: {}, evidence });
  if (!tour?.complete) return fail("wealth_tour_incomplete");
  const parseStrict = (raw, code) => {
    const text = String(raw).trim();
    if (!STRICT_AMOUNT_RE.test(text)) return { ok: false, reason: `wealth_${code}_amount_invalid` };
    const amount = typeof parseAmount === "function" ? parseAmount(raw) : Number(String(raw).replace(/,/g, ""));
    if (!Number.isFinite(amount)) return { ok: false, reason: `wealth_${code}_amount_invalid` };
    return { ok: true, amount };
  };
  const views = (tour.views || []).filter((view) => view.key === WEALTH_RECON_VIEW);
  if (views.length !== 1) return fail("wealth_reconciliation_view_missing_or_duplicate");
  const readSingleRow = (row, code, allowBlankZero) => {
    const filled = (row.cells || [])
      .map((cell, index) => ({ raw: cell?.value, index }))
      .filter((cell) => cell.raw !== null && cell.raw !== undefined && String(cell.raw).trim() !== "");
    if (allowBlankZero && filled.length === 0) {
      totals[code] = 0;
      evidence[code] = { view: WEALTH_RECON_VIEW, columnIndex: 0, raw: "" };
      return null;
    }
    if (filled.length !== 1) return `wealth_${code}_amount_cell_missing_or_ambiguous`;
    const parsed = parseStrict(filled[0].raw, code);
    if (!parsed.ok) return parsed.reason;
    totals[code] = parsed.amount;
    evidence[code] = { view: WEALTH_RECON_VIEW, columnIndex: filled[0].index, raw: String(filled[0].raw) };
    return null;
  };

  const expected7033 = Number.isFinite(Number(options?.expected7033Override))
    ? Number(options.expected7033Override)
    : Number(
        route?.wealth?.finalTaxIncome?.expected ?? route?.bonusSharesWealth?.finalTaxIncome?.expected ?? 0,
      );
  const expected7034 = Number(route?.bonusSharesWealth?.inflowAdjustment?.amount ?? 0);

  const rows7033 = (views[0].rows || []).filter((row) => String(row.code) === "7033");
  if (rows7033.length !== 1) return fail("wealth_7033_row_missing_or_duplicate");
  const err7033 = readSingleRow(rows7033[0], "7033", expected7033 === 0);
  if (err7033) return fail(err7033);

  if (expected7034 > 0) {
    const rows7034 = (views[0].rows || []).filter((row) => String(row.code) === "7034");
    const summaries7034 = rows7034.filter(
      (row) => Array.isArray(row.cells) && row.cells.length > 0 && row.cells.every((cell) => cell && !cell.editable),
    );
    const target7034 =
      summaries7034.length === 1
        ? summaries7034[0]
        : summaries7034.length > 1
          ? null
          : rows7034.length === 1
            ? rows7034[0]
            : null;
    if (!target7034) return fail("wealth_7034_row_missing_or_duplicate");
    const err7034 = readSingleRow(target7034, "7034", false);
    if (err7034) return fail(err7034);
  }

  const rows703000 = (views[0].rows || []).filter((row) => String(row.code) === "703000");
  if (rows703000.length !== 1) return fail("wealth_703000_row_missing_or_duplicate");
  const err703000 = readSingleRow(rows703000[0], "703000", false);
  if (err703000) return fail(err703000);

  return { ok: true, reason: "wealth_exact_rows_verified", totals, evidence };
}

/** Read-only final Wealth checks; never type 7033 or invent a 703000 plug. */
function checkDividendWealth(route, irisTotals, parseAmount, options = {}) {
  if (!route?.active) return {ok: false, reason: "dividend_route_not_verified"};
  const read = (code) => {
    const raw = irisTotals?.[code];
    if (raw === null || raw === undefined || !String(raw).trim()) return null;
    const amount = typeof parseAmount === "function" ? parseAmount(raw) : Number(String(raw).replace(/,/g, ""));
    return Number.isFinite(amount) ? amount : null;
  };
  const expected7033 = Number.isFinite(Number(options?.expected7033Override))
    ? Number(options.expected7033Override)
    : Number(
        route.wealth?.finalTaxIncome?.expected ?? route.bonusSharesWealth?.finalTaxIncome?.expected ?? 0,
      );
  const expected7034 = Number(route.bonusSharesWealth?.inflowAdjustment?.amount ?? 0);
  const finalTaxIncome = read("7033");
  const inflowAdjustment = expected7034 > 0 ? read("7034") : null;
  const unreconciled = read("703000");
  const ok =
    finalTaxIncome !== null &&
    finalTaxIncome === expected7033 &&
    (expected7034 === 0 || (inflowAdjustment !== null && inflowAdjustment === expected7034)) &&
    unreconciled === 0;
  return {
    ok,
    reason: ok
      ? "dividend_wealth_verified"
      : expected7034 > 0
        ? "Dividend Wealth readback must show certified cash dividend on 7033, certified bonus shares on 7034 (Adjustments in Inflows), and zero on 703000. Missing or mismatched figures block completion; nothing is plugged."
        : "Dividend Wealth readback must show certified gross on 7033 and zero on 703000. Missing or mismatched figures block completion; nothing is plugged.",
    finalTaxIncome,
    expected: expected7033,
    inflowAdjustment,
    expectedInflowAdjustment: expected7034,
    unreconciled,
  };
}

/** Completion needs exact cell readback AND fresh Wealth totals after a Save. */
function checkDividendCompletion(route, {saveOutcome, censusAfterSave, results, census, expected7033Override}) {
  if (!route?.active) return {ok: false, reason: "dividend_route_not_verified"};
  if (!saveOutcome?.clicked || saveOutcome.dialog && !saveOutcome.dialog.closed || !censusAfterSave?.complete) {
    return {ok: false, reason: "Dividend draft Save and complete post-Save readback are required; review the return in FBR."};
  }
  const nonBankProfitResults = (results || []).filter(entry => entry.sourceGroup !== "bankProfitFields");
  const checks = census.compareTypedEntries(censusAfterSave, nonBankProfitResults);
  const allFields = [...(route.agentFields || []), ...(route.bonusSharesFields || [])];
  const expectedCells = allFields.reduce((sum, field) => sum + field.values.length, 0);
  const dividendViews = new Set([driver.OTHER_SOURCES_CENSUS_VIEW, driver.TAX_CHARGEABLE_WHT_CENSUS_VIEW]);
  const dividendResults = nonBankProfitResults.filter(entry => dividendViews.has(entry.censusView));
  const proof = readDividendWealthTotals(censusAfterSave, census.parseIrisAmount, route, { expected7033Override });
  const wealth = checkDividendWealth(route, proof.totals, census.parseIrisAmount, { expected7033Override });
  const ok = dividendResults.length === expectedCells && checks.length === nonBankProfitResults.length && checks.every(check => check.status === "match") && wealth.ok;
  return {ok, reason: ok ? "dividend_post_save_verified" : "Dividend post-Save cell or Wealth readback is missing or mismatched; review the return in FBR.", checks, wealth};
}

module.exports = {readWealthTotals, readDividendWealthTotals, checkPreviousReturn, CASH_DIVIDEND_LABELS, BONUS_SHARES_LABELS, getDividendPacketRoute, fillDividendEntries, checkDividendWealth, checkDividendCompletion};
