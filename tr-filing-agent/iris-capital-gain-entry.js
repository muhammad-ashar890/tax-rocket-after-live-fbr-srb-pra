"use strict";

const { readWealthTotals, checkPreviousReturn } = require("./iris-other-sources-wealth");
const driver = require("./iris-tax-deduction-driver");

const CAPITAL_GAIN_151A_CODE = "64220158";
const CAPITAL_GAIN_151A_LABEL =
  "Capital Gains on Securities / Mutual Funds / Collective Schemes / REIT u/s 37A @15%";

/** Refuse old/malformed/unscoped CG packets BEFORE acquiring a portal window. */
function getCapitalGainPacketRoute(snapshot) {
  let sources = snapshot?.filing?.incomeSources ?? [];
  try {
    if (typeof sources === "string") sources = JSON.parse(sources);
  } catch {
    sources = [];
  }
  sources = Array.isArray(sources) ? sources.map(String) : [];
  const plan = snapshot?.otherSources?.capitalGainFinalTax;
  const selected = sources.includes("capital_gains") || Boolean(plan);
  const fail = (reason) => ({ selected, active: false, reason, agentFields: [] });
  if (!selected) return fail("not_selected");
  if (
    sources.length !== 1 ||
    sources[0] !== "capital_gains" ||
    Number(snapshot?.filing?.taxYear) !== 2026 ||
    snapshot?.filing?.filerType !== "myself"
  ) {
    return fail("unsupported_capital_gain_source_set");
  }
  if (
    plan?.version !== "capital-gain-final-tax-v1" ||
    !Array.isArray(plan.agentFields) ||
    plan.agentFields.length !== 1 ||
    typeof plan.evidenceFingerprint !== "string" ||
    !plan.evidenceFingerprint.trim()
  ) {
    return fail("capital_gain_payload_missing_or_stale");
  }
  const field = plan.agentFields[0];
  if (
    !field ||
    String(field.irisCode) !== CAPITAL_GAIN_151A_CODE ||
    field.label !== CAPITAL_GAIN_151A_LABEL
  ) {
    return fail("capital_gain_row_not_allowlisted");
  }
  const checked = driver.prepareTaxDeductionField(field, {
    regimes: driver.CAPITAL_GAIN_REGIMES,
    typedRegimes: driver.CAPITAL_GAIN_TYPED_REGIMES,
    typedCells: driver.CAPITAL_GAIN_TYPED_CELLS,
  });
  if (
    !checked.valid ||
    field.values.length !== 2 ||
    field.regime !== "final" ||
    field.cells !== "EED"
  ) {
    return fail("capital_gain_grid_contract_mismatch");
  }
  const gain = Number(field.values.find((value) => value.columnIndex === 0)?.value);
  const withheld = Number(
    field.values.find((value) => value.columnIndex === 1)?.value,
  );
  if (
    !Number.isSafeInteger(gain) ||
    gain <= 0 ||
    !Number.isSafeInteger(withheld) ||
    withheld < 0 ||
    withheld > gain
  ) {
    return fail("capital_gain_amount_invalid");
  }
  if (
    plan.wealth?.finalTaxIncome?.irisCode !== "7033" ||
    plan.wealth.finalTaxIncome.readOnly !== true ||
    plan.wealth.finalTaxIncome.expected !== gain ||
    plan.wealth?.taxOutflow?.irisCode !== "7098" ||
    plan.wealth.taxOutflow.section !== "151A" ||
    plan.wealth.taxOutflow.amount !== withheld
  ) {
    return fail("capital_gain_wealth_proof_mismatch");
  }
  const map = snapshot?.portalFieldMapDetailed ?? snapshot?.portalFieldMap;
  const hasNonWealthPortalFields = Array.isArray(map)
    ? map.some((entry) => entry.sourceGroup !== "wealthFields")
    : Boolean(
        map &&
          (map.incomeFields?.length ||
            map.adjustableTaxFields?.length ||
            map.businessFields?.length ||
            map.employers?.length),
      );
  if (
    snapshot?.business ||
    snapshot?.services ||
    snapshot?.pension ||
    snapshot?.computations ||
    snapshot?.otherSources?.taxDeductions ||
    snapshot?.otherSources?.bankProfit ||
    hasNonWealthPortalFields
  ) {
    return fail("capital_gain_unexpected_schedules");
  }
  const wealthFields = Array.isArray(map)
    ? map.filter((entry) => entry.sourceGroup === "wealthFields")
    : map?.wealthFields || [];
  const outflows = wealthFields.filter((entry) => String(entry.irisCode) === "7098");
  if (
    (withheld > 0 &&
      (outflows.length !== 1 ||
        outflows[0].rowDescriptionIncludes !== "Income tax deducted u/s 151A" ||
        Number(outflows[0].value ?? outflows[0].ourAmount) !== withheld)) ||
    (withheld === 0 && outflows.length !== 0)
  ) {
    return fail("capital_gain_wealth_outflow_missing_or_duplicate");
  }
  return {
    selected,
    active: true,
    reason: "verified_capital_gain_151a",
    agentFields: plan.agentFields,
    wealth: plan.wealth,
  };
}

/** Read-only Wealth reconciliation check; never types 7033 or invents a 703000 plug. */
function checkCapitalGainWealth(route, irisTotals, parseAmount) {
  if (!route?.active) return { ok: false, reason: "capital_gain_route_not_verified" };
  const read = (code) => {
    const raw = irisTotals?.[code];
    if (raw === null || raw === undefined || !String(raw).trim()) return null;
    const amount =
      typeof parseAmount === "function"
        ? parseAmount(raw)
        : Number(String(raw).replace(/,/g, ""));
    return Number.isFinite(amount) ? amount : null;
  };
  const finalTaxIncome = read("7033");
  const unreconciled = read("703000");
  const expected7033 = route.wealth.finalTaxIncome.expected;
  const ok =
    finalTaxIncome !== null &&
    finalTaxIncome === expected7033 &&
    unreconciled === 0;
  return {
    ok,
    reason: ok
      ? `capital_gain_wealth_verified (7033=${finalTaxIncome})`
      : "Capital Gains Wealth readback must show certified §151A gain on 7033 and zero on 703000. Missing or mismatched figures block completion; nothing is plugged.",
    finalTaxIncome,
    expected7033,
    unreconciled,
  };
}

/** Completion needs exact 64220158 cell readback AND fresh 703000 = 0 after Save. */
function checkCapitalGainCompletion(
  route,
  { saveOutcome, censusAfterSave, results, census },
) {
  if (!route?.active) return { ok: false, reason: "capital_gain_route_not_verified" };
  if (
    !saveOutcome?.clicked ||
    (saveOutcome.dialog && !saveOutcome.dialog.closed) ||
    !censusAfterSave?.complete
  ) {
    return {
      ok: false,
      reason:
        "Capital Gains draft Save and complete post-Save readback are required; review the return in FBR.",
    };
  }
  const checks = census.compareTypedEntries(censusAfterSave, results);
  const expectedCells = route.agentFields.reduce(
    (sum, field) => sum + field.values.length,
    0,
  );
  const cgResults = results.filter(
    (entry) => entry.censusView === driver.CAPITAL_GAIN_CENSUS_VIEW,
  );
  const proof = readWealthTotals(censusAfterSave, census.parseIrisAmount);
  const wealth = checkCapitalGainWealth(route, proof.totals, census.parseIrisAmount);
  const ok =
    cgResults.length === expectedCells &&
    checks.length === results.length &&
    checks.every((check) => check.status === "match") &&
    wealth.ok;
  return {
    ok,
    reason: ok
      ? "capital_gain_post_save_verified"
      : "Capital Gains post-Save cell or Wealth readback is missing or mismatched; review the return in FBR.",
    checks,
    wealth,
  };
}

module.exports = {
  readWealthTotals,
  checkPreviousReturn,
  CAPITAL_GAIN_151A_CODE,
  CAPITAL_GAIN_151A_LABEL,
  getCapitalGainPacketRoute,
  checkCapitalGainWealth,
  checkCapitalGainCompletion,
};
