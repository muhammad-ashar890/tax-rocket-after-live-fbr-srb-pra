/**
 * Phase 5 checks: Electron Desktop Agent FBR IRIS Sales Tax tour/census,
 * STR-7 readback verification, identity/period safety guards, live-entry
 * planner, and phased human pause gates.
 */

const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");
const { projectRoot, R, createChecker } = require("./lib/sales-tax-test-kit.cjs");

const tour = require(path.join(projectRoot, "tr-filing-agent/iris-sales-tax-tour.js"));
const driver = require(path.join(projectRoot, "tr-filing-agent/iris-sales-tax-driver.js"));

const { check, finish } = createChecker("verify-sales-tax-phase5-electron");

function makePortalMap(overrides = {}) {
  return {
    version: 1,
    authority: "FBR",
    formType: "STR-7",
    period: { year: 2026, month: 8 },
    periodLabel: "August 2026",
    businessName: "Acme Traders",
    registrationNo: "3277876123456",
    excludedFrom8B: false,
    annexC: [{ documentNo: "S-1" }],
    annexA: [{ documentNo: "P-1" }],
    annexB: [],
    annexD: [],
    str7Lines: [
      { sr: "9", irisCode: "100201", description: "Supplies", grossValueRupees: 100000, taxableValueRupees: 100000, salesTaxRupees: 18000, status: "computed" },
      { sr: "23", irisCode: null, description: "Arrears", grossValueRupees: null, taxableValueRupees: null, salesTaxRupees: 1500, status: "input" },
      { sr: "29", irisCode: "100306", description: "Refund claimed", grossValueRupees: null, taxableValueRupees: null, salesTaxRupees: 0, status: "input" },
      { sr: "36", irisCode: "100405", description: "Tax paid", grossValueRupees: null, taxableValueRupees: null, salesTaxRupees: 2000, status: "input" },
      { sr: "37", irisCode: "100406", description: "Balance payable", grossValueRupees: null, taxableValueRupees: null, salesTaxRupees: 17500, status: "estimate" },
    ],
    totals: {
      outputTaxPaisa: R(18000),
      inputTaxPaisa: 0,
      furtherTaxPaisa: 0,
      balancePayablePaisa: R(17500),
      carryForwardPaisa: 0,
      refundClaimedPaisa: 0,
    },
    ...overrides,
  };
}

function makeCensus(overrides = {}) {
  return {
    url: "https://iris.fbr.gov.pk/declaration/str7",
    title: "FBR IRIS - STR-7",
    capturedAt: "2026-09-05T10:00:00.000Z",
    busy: false,
    dialogs: [],
    salesTaxTabs: [
      { label: "Annex-C", active: false },
      { label: "Annex-A", active: false },
      { label: "STR-7", active: true },
    ],
    fileInputs: [
      { id: "dsi-upload", name: "dsiFile", contextLabel: "Upload Domestic Sales Invoices (DSI)" },
    ],
    tableRows: [
      {
        cells: ["9", "100201", "Supplies in Pakistan", "100,000", "18,000"],
        inputs: [null, null, null, null, { id: "inp-100201", dataCode: "100201", value: "18,000", disabled: true }],
        dataCode: "100201",
      },
      {
        cells: ["36", "100405", "Tax paid on previous return", "2,000"],
        inputs: [null, null, null, { id: "inp-100405", dataCode: "100405", value: "2,000", disabled: false }],
        dataCode: "100405",
      },
      {
        cells: ["37", "100406", "Balance payable", "17,500"],
        inputs: [null, null, null, { id: "inp-100406", dataCode: "100406", value: "17,500", disabled: true }],
        dataCode: "100406",
      },
    ],
    standaloneInputs: [],
    bodySnippet: "STRN: 3277876123456 Tax Period: 08/2026 STR-7 Sales Tax Return Balance Payable 17,500",
    ...overrides,
  };
}

async function main() {
  // 1. Syntax check Electron JS modules
  for (const rel of [
    "tr-filing-agent/iris-sales-tax-tour.js",
    "tr-filing-agent/iris-sales-tax-driver.js",
    "tr-filing-agent/main.js",
  ]) {
    execSync(`node --check "${path.join(projectRoot, rel)}"`, { stdio: "pipe" });
    check(`node --check passes for ${rel}`, true, true);
  }

  // 2. Tour & census analysis
  const portalMap = makePortalMap();
  const census = makeCensus();
  const analysis = tour.analyzeSalesTaxCensus(census, portalMap);
  check("detects matching STRN and Period in live IRIS DOM", [analysis.identity.registrationMatch, analysis.identity.periodMatch], ["matched", "matched"]);
  check("detects Annex-C, Annex-A, and DSI upload input", [analysis.screen.annexTabsFound, analysis.screen.dsiUploadDetected], [["Annex-C", "Annex-A"], true]);
  check("verifies STR-7 readback lines accurately", [analysis.str7Check.matched, analysis.str7Check.differs, analysis.str7Check.notSeen], [3, 0, 2]);

  // Mismatched STRN detection
  const wrongRegAnalysis = tour.analyzeSalesTaxCensus(
    makeCensus({ bodySnippet: "STRN: 9999999999999 Tax Period: 08/2026" }),
    portalMap,
  );
  check("flags mismatched STRN in IRIS DOM", wrongRegAnalysis.identity.registrationMatch, "mismatch");

  // Plan autofill: finds editable code 100405 (Line 36) and leaves unmapped Line 23 (Arrears) as manual item
  const plan = driver.planSalesTaxAutofill(portalMap, census);
  check("plans verified editable STR-7 adjustment input 100405", plan.entries.some((e) => e.irisCode === "100405"), true);
  check("routes unmapped adjustment Line 23 to manual review items", plan.manualItems.some((m) => /Line 23/.test(m)), true);

  // 3. Flow simulation: Dry Run, Mismatched Identity Pause, Phased Assisted Flow
  const makeMockDeps = (censusSeq, overrides = {}) => {
    let idx = 0;
    const statusUpdates = [];
    const savedCensuses = [];
    const mockWin = {
      isDestroyed: () => false,
      webContents: {
        getURL: () => "https://iris.fbr.gov.pk/declaration/str7",
        loadURL: async () => {},
        executeJavaScript: async (script) => {
          if (script.includes("HTMLInputElement.prototype")) {
            return { ok: true, readback: "2000" };
          }
          const c = censusSeq[Math.min(idx, censusSeq.length - 1)];
          idx += 1;
          return c;
        },
      },
    };
    return {
      statusUpdates,
      savedCensuses,
      deps: {
        job: { id: "job_st_1", type: "sales_tax_dry_run", ...(overrides.job || {}) },
        jobContext: {
          portalMap,
          automationConfig: { liveFilingEnabled: true, readiness: { readySelector: "#home", loginUrl: "https://iris.fbr.gov.pk/" } },
          livePilotState: { phase: "start", confirmations: [] },
          ...(overrides.jobContext || {}),
        },
        ensureWorkerWindow: async () => mockWin,
        confirmIrisReadiness: async () => {},
        dismissIrisWelcomePopup: async () => null,
        writeCensusToDisk: (_job, payload) => {
          savedCensuses.push(payload);
          return "/tmp/latest-census.json";
        },
        updateLocalJobStatus: async (jobId, status, body) => {
          statusUpdates.push({ jobId, status, body });
        },
        pushStatus: () => {},
      },
    };
  };

  // Dry run
  const dry = makeMockDeps([census]);
  const dryOutcome = await driver.runSalesTaxDesktopFlow(dry.deps);
  check("dry run completes without submitting", [dryOutcome.paused, dryOutcome.result.submitted, dryOutcome.result.dryRun], [false, false, true]);
  check("dry run saves read-only census locally", dry.savedCensuses.length, 1);

  // Unauthenticated IRIS login screen pauses immediately instead of waiting 5 min
  let readinessCalledOnLogin = false;
  const unauthLoginWin = {
    webContents: {
      getURL: () => "https://iris.fbr.gov.pk/",
      loadURL: async () => {},
      executeJavaScript: async (script) => {
        if (String(script).includes("__loginProbe")) {
          return { __loginProbe: true, loginVisible: true, url: "https://iris.fbr.gov.pk/" };
        }
        return census;
      },
    },
  };
  const unauthDeps = makeMockDeps([census], {
    job: { id: "job_st_unauth", type: "sales_tax_dry_run" },
  });
  unauthDeps.deps.ensureWorkerWindow = async () => unauthLoginWin;
  unauthDeps.deps.confirmIrisReadiness = async () => {
    readinessCalledOnLogin = true;
  };
  const unauthOutcome = await driver.runSalesTaxDesktopFlow(unauthDeps.deps);
  check(
    "unauthenticated IRIS login screen pauses immediately with session_reconnect",
    [unauthOutcome.paused, unauthOutcome.pauseAction, readinessCalledOnLogin],
    [true, "session_reconnect", false],
  );
  check(
    "unauthenticated pause records fbr_login_required in executionLog",
    unauthOutcome.executionLog.some((e) => e.step === "fbr_login_required"),
    true,
  );

  // Mismatched taxpayer pauses safely
  const mismatch = makeMockDeps([makeCensus({ bodySnippet: "STRN: 1111111111111" })]);
  const mismatchOutcome = await driver.runSalesTaxDesktopFlow(mismatch.deps);
  check("mismatched taxpayer pauses safely", [mismatchOutcome.paused, mismatchOutcome.pauseAction], [true, "sales_tax_review_pause"]);

  // Intentional confirmation advances past mismatch pause cleanly
  const mismatchConfirmed = makeMockDeps(
    [makeCensus({ bodySnippet: "STRN: 1111111111111" })],
    {
      job: { id: "job_st_2_mismatch_ack", type: "sales_tax_assisted_filing" },
      jobContext: {
        portalMap,
        automationConfig: { liveFilingEnabled: true },
        livePilotState: {
          phase: "after_sales_tax_review_pause",
          confirmations: [{ action: "sales_tax_review_pause" }],
        },
      },
    },
  );
  const mismatchAckOut = await driver.runSalesTaxDesktopFlow(mismatchConfirmed.deps);
  check(
    "intentional confirmation advances mismatched test to payment_psid",
    [mismatchAckOut.paused, mismatchAckOut.pauseAction],
    [true, "payment_psid"],
  );

  // Assisted filing phase 1 -> pauses at sales_tax_review_pause
  const assisted1 = makeMockDeps([census], {
    job: { id: "job_st_2", type: "sales_tax_assisted_filing" },
  });
  const out1 = await driver.runSalesTaxDesktopFlow(assisted1.deps);
  check("assisted start phase pauses for sales_tax_review_pause", [out1.paused, out1.pauseAction], [true, "sales_tax_review_pause"]);

  // Assisted filing phase 2 with balance payable -> pauses at payment_psid
  const assisted2 = makeMockDeps([census], {
    job: { id: "job_st_2", type: "sales_tax_assisted_filing" },
    jobContext: {
      portalMap,
      automationConfig: { liveFilingEnabled: true },
      livePilotState: { phase: "after_sales_tax_review_pause", confirmations: [{ action: "sales_tax_review_pause" }] },
    },
  });
  const out2 = await driver.runSalesTaxDesktopFlow(assisted2.deps);
  check("pauses at payment_psid when balance payable > 0", [out2.paused, out2.pauseAction], [true, "payment_psid"]);

  // Assisted filing phase 3 -> pauses at final_submit_confirmation
  const assisted3 = makeMockDeps([census], {
    job: { id: "job_st_2", type: "sales_tax_assisted_filing" },
    jobContext: {
      portalMap,
      automationConfig: { liveFilingEnabled: true },
      livePilotState: { phase: "after_payment_psid", confirmations: [{ action: "payment_psid" }] },
    },
  });
  const out3 = await driver.runSalesTaxDesktopFlow(assisted3.deps);
  check("pauses at final_submit_confirmation before completion", [out3.paused, out3.pauseAction], [true, "final_submit_confirmation"]);

  // Assisted final phase WITHOUT confirmation throws
  let threwWithoutConfirm = false;
  try {
    const noConf = makeMockDeps([census], {
      job: { id: "job_st_2", type: "sales_tax_assisted_filing" },
      jobContext: {
        portalMap,
        automationConfig: { liveFilingEnabled: true },
        livePilotState: { phase: "after_final_submit_confirmation", confirmations: [] },
      },
    });
    await driver.runSalesTaxDesktopFlow(noConf.deps);
  } catch {
    threwWithoutConfirm = true;
  }
  check("refuses final phase without explicit confirmation", threwWithoutConfirm, true);

  // Assisted final phase WITH confirmation + live IRIS banner records real reference
  const submittedDom = makeMockDeps(
    [makeCensus({ bodySnippet: "Return successfully submitted. Reference No: IRIS-ST-998877" })],
    {
      job: { id: "job_st_2", type: "sales_tax_assisted_filing" },
      jobContext: {
        portalMap,
        automationConfig: { liveFilingEnabled: true },
        livePilotState: {
          phase: "after_final_submit_confirmation",
          confirmations: [{ action: "final_submit_confirmation" }],
        },
      },
    },
  );
  const outFinal = await driver.runSalesTaxDesktopFlow(submittedDom.deps);
  check(
    "captures genuine IRIS submission banner & reference number",
    [outFinal.paused, outFinal.result.submitted, outFinal.result.fbrReferenceNo],
    [false, true, "IRIS-ST-998877"],
  );

  // Analyze real captured IRIS /dashboard census
  const liveDashboardCensus = {
    url: "https://iris.fbr.gov.pk/dashboard",
    title: "IRIS 2.0",
    dialogs: [],
    salesTaxTabs: [
      { label: "Declaration" },
      { label: "Sales Tax" },
    ],
    fileInputs: [],
    tableRows: [{ cells: ["", "Task", "Period", "Action"], inputs: [null, null, null, null] }],
    standaloneInputs: [],
    bodySnippet:
      "Declaration Sales Tax person_pinarrow_drop_down TAX ROCKET (PRIVATE) LIMITED notifications_none 1 File Your Sales Tax Return Sales Tax Invoice Management",
  };
  const dashAnalysis = tour.analyzeSalesTaxCensus(liveDashboardCensus, {
    ...portalMap,
    businessName: "Crescent Precision Traders (Pvt) Ltd",
  });
  check(
    "live IRIS /dashboard classified as dashboard rather than open STR-7",
    [
      dashAnalysis.screen.isDashboard,
      dashAnalysis.screen.hasStr7Screen,
      dashAnalysis.identity.portalTaxpayerName,
      dashAnalysis.identity.taxpayerNameMatch,
      dashAnalysis.warnings.length >= 2,
    ],
    [true, false, "TAX ROCKET (PRIVATE) LIMITED", "mismatch", true],
  );

  //Verify main.js wires runSalesTaxDesktopFlow
  const mainJs = fs.readFileSync(path.join(projectRoot, "tr-filing-agent/main.js"), "utf8");
  check("main.js dispatches sales_tax_dry_run & sales_tax_assisted_filing", mainJs.includes("runSalesTaxDesktopFlow") && mainJs.includes("sales_tax_assisted_filing"), true);

  finish();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
