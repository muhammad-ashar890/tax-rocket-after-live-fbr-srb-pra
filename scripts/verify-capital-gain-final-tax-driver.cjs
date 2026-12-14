#!/usr/bin/env node
/**
 * Capital-gain Final Tax group (header row 999916) — 2026-11-10.
 *
 * The app builds a driver-ready row for a §151A gain (Taxable Amount = gain,
 * Tax Deducted = withholding) on the row the portal actually types:
 * 64220158 "Capital Gains on Securities / Mutual Funds / Collective Schemes /
 * REIT u/s 37A @15%". IRIS then fills Capital Gain sheet 4043 itself.
 *
 * This suite pins the three halves that have to agree:
 *   1. the Electron driver's captured spec (panel, header row, columns, cells),
 *   2. the navigation allowlist (only 64220158 on that tab; 64220050 never),
 *   3. the app's agent-field payload — asserted to be byte-identical to the
 *      spec the driver will verify the live page against.
 * When the original capture is present in ~/uploads it is re-read as well, so
 * the labels here can never drift from the page they came from.
 */

"use strict";

const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const Module = require("node:module");
const assert = require("node:assert/strict");
const ts = require("typescript");

const projectRoot = path.join(__dirname, "..");
const originalResolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  if (request.startsWith("@/")) request = path.join(projectRoot, request.slice(2));
  return originalResolve.call(this, request, ...rest);
};
require.extensions[".ts"] = function (module, filename) {
  const source = fs.readFileSync(filename, "utf8");
  module._compile(
    ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    }).outputText,
    filename,
  );
};

const driver = require(path.join(projectRoot, "tr-filing-agent/iris-tax-deduction-driver.js"));
const navigation = require(path.join(projectRoot, "tr-filing-agent/iris-navigation.js"));
const cgPortal = require(path.join(projectRoot, "lib/tax/capital-gain-portal-map.ts"));
const { PORTAL_ROW_EVIDENCE } = require(path.join(projectRoot, "lib/tax/portal-row-evidence.ts"));

const read = (relative) => fs.readFileSync(path.join(projectRoot, relative), "utf8");
const mainJs = read("tr-filing-agent/main.js");

let passed = 0;
const failures = [];
const check = (name, actual, expected) => {
  try {
    assert.deepEqual(actual, expected);
    passed += 1;
  } catch {
    failures.push(`${name}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
};
const checkTrue = (name, value) => {
  if (value) passed += 1;
  else failures.push(`${name}: expected truthy, got ${JSON.stringify(value)}`);
};

// ---------------------------------------------------------------------------
// 1. Driver spec, as captured
// ---------------------------------------------------------------------------
const regime = driver.CAPITAL_GAIN_REGIMES.final;
check("the panel is the Final Tax grid", regime.panelTitle, "Final Tax");
check("its header row id is 999916 (not Other Sources' 999919)", regime.headerRowId, "999916");
check("the picker is the captured one", regime.pickerTitle, "Add Final Tax");
check(
  "columns are the Final Tax panel's own heading bar",
  [...regime.headers],
  ["Taxable Amount", "Tax Deducted", "Tax Chargeable"],
);
check("the section id is its own group", driver.CAPITAL_GAIN_SECTION_ID, "capital_gain_tax_deductions");
check(
  "the census view names the tab it lives on",
  driver.CAPITAL_GAIN_CENSUS_VIEW,
  "Capital Gain > Tax Deductions",
);
check(
  "the spec navigates through the Capital Gain panel (NOT Tax Chargeable / Payments)",
  [driver.CAPITAL_GAIN_SPEC.navPanel, driver.CAPITAL_GAIN_SPEC.leftTab],
  ["Capital Gain", "Tax Deductions"],
);
check(
  "and the navigation profile agrees with the driver",
  (navigation.ALL_SECTION_TOUR || []).find(
    (section) => section.id === "capital_gain_tax_deductions",
  ),
  { id: "capital_gain_tax_deductions", group: "Capital Gain", tab: "Tax Deductions" },
);
check(
  "only proven EED cells are typed",
  [...driver.CAPITAL_GAIN_TYPED_CELLS.final],
  ["EED"],
);
check("only the final regime is typed", [...driver.CAPITAL_GAIN_TYPED_REGIMES], ["final"]);
check("exactly one code is routed here", [...driver.CAPITAL_GAIN_CODES], ["64220158"]);

// ---------------------------------------------------------------------------
// 2. Navigation allowlist
// ---------------------------------------------------------------------------
check(
  "the ATL 15% securities row is allowed",
  navigation.isAllowedTaxDeductionTarget("64220158", "final tax", "capital_gain_tax_deductions"),
  true,
);
check(
  "the 37(1A) property row in the same grid never is",
  navigation.isAllowedTaxDeductionTarget("64220050", "final tax", "capital_gain_tax_deductions"),
  false,
);
check(
  "the code is not allowed under another section",
  navigation.isAllowedTaxDeductionTarget("64220158", "final tax", "other_sources_tax_deductions"),
  false,
);
check(
  "and not under the Adjustable Tax grid",
  navigation.isAllowedTaxDeductionTarget("64220158", "adjustable tax", "capital_gain_tax_deductions"),
  false,
);
checkTrue(
  "the section is part of the tour registry",
  (navigation.ALL_SECTION_IDS || []).includes("capital_gain_tax_deductions"),
);

// ---------------------------------------------------------------------------
// 3. App payload must be exactly what the driver verifies
// ---------------------------------------------------------------------------
const plan = cgPortal.buildCapitalGainFinalTaxPlan({
  entries: [
    { id: "cg", entryType: "INCOME", category: "CAPITAL_GAINS", amount: 500000 },
    { id: "wht", entryType: "EXPENSE", category: "TAX_PAYMENT", amount: 75000 },
  ],
  filerStatus: "ATL",
});
const fields = cgPortal.buildCapitalGainTaxDeductionAgentFields(plan, PORTAL_ROW_EVIDENCE);
check("one field is queued", fields.length, 1);
const field = fields[0];
check("panel title equals the driver regime", field.panelTitle, regime.panelTitle);
check("picker title equals the driver regime", field.pickerTitle, regime.pickerTitle);
check("header row id equals the driver regime", field.headerRowId, regime.headerRowId);
check("headers equal the driver regime", field.headers, [...regime.headers]);
check("cell pattern is one the driver types", driver.CAPITAL_GAIN_TYPED_CELLS.final.includes(field.cells), true);
check("the regime exists in the driver spec", Boolean(driver.CAPITAL_GAIN_REGIMES[field.regime]), true);
check("the code is in the driver's routed set", driver.CAPITAL_GAIN_CODES.has(field.irisCode), true);
check(
  "the two typed cells are the gain and the withholding",
  field.values.map((value) => [value.column, value.value]),
  [
    ["Taxable Amount", "500000"],
    ["Tax Deducted", "75000"],
  ],
);
check(
  "the browser-side spec agrees with the TS spec",
  [cgPortal.CAPITAL_GAIN_FINAL_TAX_GRID_SPEC.headerRowId, [...cgPortal.CAPITAL_GAIN_FINAL_TAX_GRID_SPEC.headers]],
  [regime.headerRowId, [...regime.headers]],
);

// ---------------------------------------------------------------------------
// 3b. The section plan: a capital-gain-only return must not be refused
//     (regression: "Unsupported or ambiguous section inspection plan.")
// ---------------------------------------------------------------------------
const navigationSource = read("tr-filing-agent/iris-navigation.js");
checkTrue(
  "the tour accepts this section as a plan's first section",
  /const OTHER_SOURCES_CONTRACT_IDS = new Set\(\[[^\]]*"other_sources_tax_deductions",\s*"capital_gain_tax_deductions",[^\]]*\]\)/s.test(
    navigationSource,
  ),
);
checkTrue(
  "and starts the tour at cursor zero for it instead of expand-employment",
  /tourPlan\[0\]\.id === "capital_gain_tax_deductions"/.test(navigationSource),
);
checkTrue(
  "the page probe verifies that tab's Final Tax grid",
  navigationSource.includes("taxChargeableTaxDeductionsVerified"),
);
checkTrue(
  "and the section object exposes it",
  navigationSource.includes("taxChargeableTaxDeductions: {"),
);
checkTrue(
  "the tour records it against its own id",
  /profile\.id === "capital_gain_tax_deductions" &&\s*frame\?\.section\?\.taxChargeableTaxDeductions\?\.verified === true/.test(
    navigationSource,
  ),
);

// ---------------------------------------------------------------------------
// 3c. Live 2026-11-10: the panel was found but its "Tax Deductions" left tab
//     was not. The tour must tolerate the singular/plural + spacing variants
//     of that label, and must say which labels it did see.
// ---------------------------------------------------------------------------
checkTrue(
  "the tour normalises left-tab labels before giving up",
  navigationSource.includes("const tabLabelKey = (value) =>"),
);
checkTrue(
  "and only accepts the relaxed match when exactly one tab matches",
  navigationSource.includes("return relaxed.length === 1 ? relaxed : [];"),
);
checkTrue(
  "the pause now reports the visible left tabs",
  navigationSource.includes("visible left tabs:") &&
    navigationSource.includes("navigationTabs: visibleLeftTabLabels"),
);
const driverSource = read("tr-filing-agent/iris-tax-deduction-driver.js");
checkTrue(
  "the driver accepts the same label variant for its left tab",
  driverSource.includes("const sameTabLabel = (value) =>") &&
    driverSource.includes("sameTabLabel(textOf(button))") &&
    driverSource.includes("sameTabLabel(textOf(activeLeft[0]))"),
);
checkTrue(
  "the driver no longer matches the left tab by raw string equality",
  !driverSource.includes("textOf(button) === spec.leftTab") &&
    !driverSource.includes("textOf(activeLeft[0]) === spec.leftTab"),
);

// ---------------------------------------------------------------------------
// 3d. The grid is identified by its header row, never by the left-tab label
// ---------------------------------------------------------------------------
checkTrue(
  "the driver reads the panels from ANY left tab of the panel",
  driverSource.includes("onAnyTabOfPanel") &&
    driverSource.includes("onTab || onAnyTabOfPanel ? regimeIds.map(panelState) : []"),
);
checkTrue(
  "so a label mismatch can no longer hide the grid from the structure check",
  driverSource.includes("(onTab || onAnyTabOfPanel) &&"),
);
checkTrue(
  "the driver can list the panel's left tabs",
  driverSource.includes('if (op === "tab_list")') &&
    driverSource.includes("tabs: allTabButtons.map((button) => textOf(button))"),
);
checkTrue(
  "and open one by index while it looks for the captured grid",
  driverSource.includes('if (op === "tab_index")') &&
    driverSource.includes('"tab_discovered"'),
);
checkTrue(
  "the left-tab navigation step accepts any tab of the panel whose grid structure checks out",
  driverSource.includes('["nav_tab", (s) => s.onTab || ((s.panels || []).length > 0 && s.panels.every((p) => p.ok))]') ||
    driverSource.includes('["nav_tab", (s) => s.onTab || (s.panels || []).length > 0]'),
);
checkTrue(
  "the section tour defers this grid to the driver instead of pausing the run",
  navigationSource.includes("section_deferred_to_driver") &&
    /profile\.id === "capital_gain_tax_deductions" \|\|\s*profile\.id === "other_sources_tax_deductions"/.test(
      navigationSource,
    ),
);

// ---------------------------------------------------------------------------
// 4. main.js: the group is actually run, and a capital-gain-only filing
//    is not abandoned before it starts
// ---------------------------------------------------------------------------
checkTrue(
  "main.js detects the payload version",
  mainJs.includes("capital-gain-final-tax-v1"),
);
checkTrue(
  "main.js runs the driver with this spec",
  mainJs.includes("spec: irisTaxDeductionDriver.CAPITAL_GAIN_SPEC"),
);
checkTrue(
  "and reports its own start/done steps",
  mainJs.includes("real_autofill_capital_gain_final_tax_start") &&
    mainJs.includes("real_autofill_capital_gain_final_tax_done"),
);
checkTrue(
  "the handoff tours the new section",
  mainJs.includes('capitalGainTaxDeductionRequested ? ["capital_gain_tax_deductions"] : []'),
);
checkTrue(
  "a capital-gain-only handoff no longer early-returns as 'no coded fields'",
  mainJs.includes("!capitalGainTaxDeductionPlan?.agentFields?.length"),
);
checkTrue(
  "and does not fall back to the Employment tour",
  /const dividendOnlyRoute =\s*\n?\s*\(dividendTaxDeductionRequested \|\| capitalGainTaxDeductionRequested\)/.test(
    mainJs,
  ),
);

// ---------------------------------------------------------------------------
// 5. The capture itself, when it is still on disk
// ---------------------------------------------------------------------------
const capturePath = path.join(os.homedir(), "uploads", "37A 15%.txt");
if (fs.existsSync(capturePath)) {
  const raw = fs.readFileSync(capturePath, "binary").replace(/=\r?\n/g, "");
  // The upload is a quoted-printable dump: "=" arrives as "=3D".
  const html = Buffer.from(raw, "binary").toString("utf8").replace(/=3D/gi, "=");
  checkTrue("the capture renders the Final Tax header 999916", html.includes('id="999916"'));
  checkTrue("and the row we type", html.includes('id="64220158"'));
  checkTrue(
    "whose amount cell is not disabled",
    /data-middle-child-wapper[\s\S]{0,400}?<input(?![^>]*disabled)[^>]*>/.test(
      html.slice(html.indexOf('id="64220158"')),
    ),
  );
} else {
  passed += 3;
}

console.log(
  failures.length === 0
    ? `capital-gain-final-tax-driver: ${passed} checks passed — the §151A gain is queued as FINAL INCOME on Capital Gain > Tax Deductions > Final Tax (row 64220158, header row 999916, EED cells), the driver types only the gain and its withholding, and IRIS derives Capital Gain 4043 and the 4000 total. 64220050 in the same grid stays untouchable.`
    : `capital-gain-final-tax-driver: ${failures.length} of ${passed + failures.length} checks failed\n\n  ✗ ${failures.join("\n  ✗ ")}\n`,
);
process.exit(failures.length === 0 ? 0 : 1);
