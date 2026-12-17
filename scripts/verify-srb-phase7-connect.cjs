/**
 * Phase 7 checks: e-SRB Portal Connect, desktop session handoff,
 * job queue isolation (FBR vs SRB), tr-filing-agent/srb-portal-driver.js,
 * and Step 10 SrbConnectStep wiring.
 */

const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { execSync } = require("child_process");
const ts = require("typescript");
const { load, projectRoot, R, createChecker } = require("./lib/sales-tax-test-kit.cjs");

const { check, finish } = createChecker("verify-srb-phase7-connect");
const read = (rel) => fs.readFileSync(path.join(projectRoot, rel), "utf8");

const agentConfig = load("lib/tax/fbr-agent-config.ts");
const desktopLib = load("lib/tax/fbr-desktop.ts");
const resumeLib = load("lib/tax/fbr-job-resume.ts");
const srbDriver = require(path.join(projectRoot, "tr-filing-agent/srb-portal-driver.js"));

function makeSrbPortalMap(overrides = {}) {
  return {
    version: 1,
    authority: "SRB",
    portalUrl: "https://e.srb.gos.pk",
    formType: "SST-03",
    period: { year: 2026, month: 9 },
    periodLabel: "September 2026",
    businessName: "Indus Cloud (Pvt) Ltd",
    registrationNo: "4123456-7",
    challanSplit: {
      mainReturnPayablePaisa: R(47625),
      withholdingRow14aPaisa: R(27000),
      collectionAgentRow14bPaisa: 0,
      posFeeRupees: 0,
      totalCashDepositPaisa: R(74625),
    },
    sst03Rows: [
      { sr: "9a", description: "Standard 15% services", valueRupees: 1000000, amountRupees: 150000, status: "computed" },
      { sr: "14a", description: "Withholding tax deducted as agent", valueRupees: null, amountRupees: 27000, status: "computed" },
      { sr: "15", description: "Net tax payable", valueRupees: null, amountRupees: 74625, status: "computed" },
      { sr: "26", description: "Balance tax payable", valueRupees: null, amountRupees: 74625, status: "computed" },
    ],
    ...overrides,
  };
}

function makeSrbCensus(overrides = {}) {
  return {
    url: "https://e.srb.gos.pk/Return/SST03.aspx",
    title: "e-SRB - SST-03 Return",
    capturedAt: "2026-10-10T10:00:00.000Z",
    loginVisible: false,
    srbTabs: [
      { label: "Annex-C", active: false },
      { label: "Annex-A", active: false },
      { label: "SST-03", active: true },
    ],
    tableRows: [
      { cells: ["9a", "150,000"], inputs: [{ id: "txt9a", disabled: false }] },
    ],
    standaloneInputs: [{ id: "btnPsid", type: "submit" }],
    bodySnippet: "SNTN: 4123456-7 Tax Period: 09/2026 SST-03 Annex-C Annex-A Head B-02384 PSID",
    ...overrides,
  };
}

async function main() {
  // 1. Electron syntax checks
  for (const rel of [
    "tr-filing-agent/srb-portal-driver.js",
    "tr-filing-agent/main.js",
    "tr-filing-agent/renderer.js",
  ]) {
    execSync(`node --check "${path.join(projectRoot, rel)}"`, { stdio: "pipe" });
    check(`node --check passes for ${rel}`, true, true);
  }

  // 2. Config & deep-link isolation
  check("isOfficialSrbUrl strictly allows only https://e.srb.gos.pk", [
    agentConfig.isOfficialSrbUrl("https://e.srb.gos.pk/Return.aspx"),
    agentConfig.isOfficialSrbUrl("http://e.srb.gos.pk/"),
    agentConfig.isOfficialSrbUrl("https://iris.fbr.gov.pk/"),
    agentConfig.isOfficialSrbUrl("https://e.srb.gos.pk.evil.test/"),
  ], [true, false, false, false]);

  const srbAuth = agentConfig.getSrbDesktopAuthConfig();
  check("getSrbDesktopAuthConfig pins official e.srb.gos.pk without mock", [
    srbAuth.loginUrl,
    srbAuth.useMockIris,
    srbAuth.readyUrlPattern,
  ], ["https://e.srb.gos.pk/", false, "e.srb.gos.pk"]);

  const fbrPart = desktopLib.generatePartitionKey("user-123");
  const srbPart = desktopLib.generateSrbPartitionKey("user-123");
  check("SRB and FBR partition keys are distinct and stable", [
    fbrPart.startsWith("fbr-iris-"),
    srbPart.startsWith("srb-portal-"),
    fbrPart !== srbPart,
  ], [true, true, true]);

  const srbSess = desktopLib.buildSrbDesktopSessionConfig({
    launchToken: "tok_abc",
    partitionKey: srbPart,
    deviceTokenHash: "hash_abc",
    accountReference: "4123456-7",
  });
  const deepParsed = new URL(srbSess.deepLink);
  // H2-B: the parameter is still accepted for call-site compatibility, but
  // the taxpayer reference must never ride in the deep-link URL — the agent
  // reads it from the job context response instead.
  check("buildSrbDesktopSessionConfig emits flow=srb & e.srb.gos.pk (no CNIC in URL)", [
    deepParsed.searchParams.get("flow"),
    deepParsed.searchParams.get("loginUrl"),
    deepParsed.searchParams.get("partition"),
    deepParsed.searchParams.get("accountReference"),
  ], ["srb", "https://e.srb.gos.pk/", srbPart, null]);

  check("SRB job helpers stay isolated from FBR job helpers", [
    desktopLib.isSrbJobType(desktopLib.JOB_TYPES.SRB_DRY_RUN),
    desktopLib.isSrbJobType(desktopLib.JOB_TYPES.SRB_ASSISTED_FILING),
    desktopLib.isSrbJobType(desktopLib.JOB_TYPES.SALES_TAX_DRY_RUN),
    desktopLib.isSalesTaxJobType(desktopLib.JOB_TYPES.SRB_DRY_RUN),
    desktopLib.isAnySalesTaxJobType(desktopLib.JOB_TYPES.SRB_ASSISTED_FILING),
    desktopLib.isValidPauseAction("srb_review_pause"),
    resumeLib.getNextFbrPilotPhase("srb_review_pause", "start"),
  ], [true, true, false, false, true, true, "after_srb_review_pause"]);

  // 3. SRB Driver census & guided flow checks
  const portalMap = makeSrbPortalMap();
  const analysis = srbDriver.analyzeSrbCensus(makeSrbCensus(), portalMap);
  check("analyzeSrbCensus matches SNTN, Period, Annex tabs & B-02384 items", [
    analysis.identity.registrationMatch,
    analysis.identity.periodMatch,
    analysis.screen.annexTabsFound,
    analysis.screen.psidDetected,
    analysis.guidedItems.some((i) => /B-02384 Main Return/.test(i)),
  ], ["matched", "matched", ["Annex-C", "Annex-A"], true, true]);

  const statusUpdates = [];
  const unauthOutcome = await srbDriver.runSrbDesktopFlow({
    job: { id: "j_1", type: "srb_dry_run" },
    jobContext: { portalMap },
    ensureWorkerWindow: async () => ({}),
    probeScreenFn: async () => makeSrbCensus({ loginVisible: true }),
    updateLocalJobStatus: async (jobId, status, extra) => {
      statusUpdates.push({ jobId, status, pauseAction: extra?.pauseAction });
    },
  });
  check("unauthenticated e-SRB window pauses cleanly at session_reconnect", [
    unauthOutcome.paused,
    unauthOutcome.pauseAction,
  ], [true, "session_reconnect"]);
  check("SRB pause invokes updateLocalJobStatus with awaiting_user_action", [
    statusUpdates.length,
    statusUpdates[0]?.jobId,
    statusUpdates[0]?.status,
    statusUpdates[0]?.pauseAction,
  ], [1, "j_1", "awaiting_user_action", "session_reconnect"]);

  check("public e.srb.gos.pk homepage without Logout/portal tabs is never falsely marked authenticated", [
    srbDriver.isSrbAuthenticated({
      url: "https://e.srb.gos.pk/",
      loginVisible: false,
      authenticated: false,
      srbTabs: [],
      bodySnippet: "Sindh Revenue Board Taxpayer Facilitation Portal Login User ID Password Captcha",
    }),
    srbDriver.isSrbAuthenticated({
      url: "https://e.srb.gos.pk/",
      loginVisible: false,
      authenticated: true,
      srbTabs: [{ label: "SST-03", active: true }],
      bodySnippet: "Welcome Logout SNTN: 4123456-7",
    }),
  ], [false, true]);

  // Execute the serialized probeSrbScreen script inside vm.runInNewContext against mock DOMs
  function makeMockWin(page) {
    const mkEl = (attrs = {}) => ({
      id: attrs.id || "",
      name: attrs.name || "",
      type: attrs.type || "",
      value: attrs.value || "",
      placeholder: attrs.placeholder || "",
      tagName: attrs.tagName || "A",
      innerText: attrs.text || "",
      textContent: attrs.text || "",
      classList: { contains: () => Boolean(attrs.active) },
      getBoundingClientRect: () => ({ width: 80, height: 24 }),
      getAttribute: (k) => (k === "href" ? attrs.href || "" : attrs[k] || ""),
      querySelector: () => attrs.img || null,
      closest: () => null,
    });
    const runScript = (script) =>
      vm.runInNewContext(script, {
        location: { href: page.url, pathname: new URL(page.url).pathname, search: "" },
        window: {
          getComputedStyle: () => ({ display: "block", visibility: "visible", opacity: "1" }),
        },
        document: {
          title: page.title || "",
          body: { innerText: page.bodyText || "" },
          querySelectorAll: (sel) => {
            if (sel.includes("input[type='password']")) return page.pwd ? [mkEl({ type: "password" })] : [];
            if (sel.includes("input[type='text']")) return (page.textInputs || []).map(mkEl);
            if (sel.includes("table tr")) return [];
            if (sel.includes("input, select")) return [];
            return (page.nav || []).map(mkEl);
          },
        },
      });
    const frame = { url: page.url, executeJavaScript: async (s) => runScript(s) };
    return {
      isDestroyed: () => false,
      webContents: {
        getURL: () => page.url,
        mainFrame: { framesInSubtree: [frame] },
      },
    };
  }
  const publicProbe = await srbDriver.probeSrbScreen(
    makeMockWin({
      url: "https://e.srb.gos.pk/",
      title: "Sindh Revenue Board",
      pwd: true,
      textInputs: [{ id: "txtUserID" }],
      bodyText: "Welcome to Sindh Revenue Board Filing of Sindh Sales Tax Return SST-03 Login User ID Password Captcha 882314",
      nav: [{ text: "How to e-File Return", href: "/guide.pdf" }],
    }),
  );
  const authedProbe = await srbDriver.probeSrbScreen(
    makeMockWin({
      url: "https://e.srb.gos.pk/Default.aspx",
      title: "e-SRB Dashboard",
      pwd: false,
      bodyText: "Welcome Indus Cloud SNTN: 4123456-7 Change Password",
      nav: [
        { text: "Log Out", href: "/Logout.aspx" },
        { text: "SST-03", href: "/Return/SST03.aspx", active: true },
      ],
    }),
  );
  check("probeSrbScreen executeJavaScript executes without SyntaxError on public vs authenticated DOM", [
    publicProbe.loginVisible,
    publicProbe.authenticated,
    srbDriver.isSrbAuthenticated(publicProbe),
    authedProbe.loginVisible,
    authedProbe.authenticated,
    srbDriver.isSrbAuthenticated(authedProbe),
  ], [true, false, false, false, true, true]);

  const dryOutcome = await srbDriver.runSrbDesktopFlow({
    job: { id: "j_2", type: "srb_dry_run" },
    jobContext: { portalMap },
    ensureWorkerWindow: async () => ({}),
    probeScreenFn: async () => makeSrbCensus(),
    writeSrbCensusToDisk: () => "/tmp/latest-srb-census.json",
  });
  check("srb_dry_run records census without mutating portal", [
    dryOutcome.paused,
    dryOutcome.result.dryRun,
    dryOutcome.result.submitted,
    dryOutcome.result.censusPath,
  ], [false, true, false, "/tmp/latest-srb-census.json"]);

  const mismatchOutcome = await srbDriver.runSrbDesktopFlow({
    job: { id: "j_3", type: "srb_dry_run" },
    jobContext: { portalMap },
    ensureWorkerWindow: async () => ({}),
    probeScreenFn: async () =>
      makeSrbCensus({ bodySnippet: "SNTN: 9999999-1 Tax Period: 09/2026" }),
  });
  check("SNTN mismatch pauses safely before proceeding", [
    mismatchOutcome.paused,
    mismatchOutcome.pauseAction,
    mismatchOutcome.result.analysis.identity.registrationMatch,
  ], [true, "srb_review_pause", "mismatch"]);

  // Assisted guided pauses: review -> psid -> final submit -> complete
  const p1 = await srbDriver.runSrbDesktopFlow({
    job: { id: "j_4", type: "srb_assisted_filing" },
    jobContext: { portalMap, livePilotState: { phase: "start", confirmations: [] } },
    ensureWorkerWindow: async () => ({}),
    probeScreenFn: async () => makeSrbCensus(),
  });
  const p2 = await srbDriver.runSrbDesktopFlow({
    job: { id: "j_4", type: "srb_assisted_filing" },
    jobContext: {
      portalMap,
      livePilotState: { phase: "after_srb_review_pause", confirmations: [{ action: "srb_review_pause" }] },
    },
    ensureWorkerWindow: async () => ({}),
    probeScreenFn: async () => makeSrbCensus(),
  });
  const p3 = await srbDriver.runSrbDesktopFlow({
    job: { id: "j_4", type: "srb_assisted_filing" },
    jobContext: {
      portalMap,
      livePilotState: {
        phase: "after_payment_psid",
        confirmations: [{ action: "srb_review_pause" }, { action: "payment_psid" }],
      },
    },
    ensureWorkerWindow: async () => ({}),
    probeScreenFn: async () => makeSrbCensus(),
  });
  const pDone = await srbDriver.runSrbDesktopFlow({
    job: { id: "j_4", type: "srb_assisted_filing" },
    jobContext: {
      portalMap,
      livePilotState: {
        phase: "after_final_submit_confirmation",
        confirmations: [
          { action: "srb_review_pause" },
          { action: "payment_psid" },
          { action: "final_submit_confirmation" },
        ],
      },
    },
    ensureWorkerWindow: async () => ({}),
    probeScreenFn: async () =>
      makeSrbCensus({ bodySnippet: "SNTN: 4123456-7 Return submitted successfully SST03-202609-8812" }),
  });
  check("assisted e-SRB flow follows review -> PSID -> final confirmation without auto-marking submitted", [
    p1.pauseAction,
    p2.pauseAction,
    p3.pauseAction,
    pDone.paused,
    pDone.result.submitted,
    pDone.result.submissionReviewRequired,
    pDone.result.srbReferenceCandidate,
  ], ["srb_review_pause", "payment_psid", "final_submit_confirmation", false, false, true, "SST03-202609-8812"]);

  const cprOnlyOutcome = await srbDriver.runSrbDesktopFlow({
    job: { id: "j_5", type: "srb_assisted_filing" },
    jobContext: {
      portalMap,
      livePilotState: {
        phase: "after_final_submit_confirmation",
        confirmations: [
          { action: "srb_review_pause" },
          { action: "payment_psid" },
          { action: "final_submit_confirmation" },
        ],
      },
    },
    ensureWorkerWindow: async () => ({}),
    probeScreenFn: async () =>
      makeSrbCensus({ bodySnippet: "Payment acknowledged CPR-202609-8812" }),
  });
  check("CPR or generic acknowledgement text is not treated as a filed-return reference", [
    cprOnlyOutcome.result.submitted,
    cprOnlyOutcome.result.srbReferenceCandidate,
    cprOnlyOutcome.result.submissionTextHint,
  ], [false, null, true]);

  // 4. Wiring checks across routes, Electron main, and UI
  const sessRoute = read("app/api/fbr-connect/desktop/session/route.ts");
  const regRoute = read("app/api/fbr-connect/desktop/register/route.ts");
  const ctxRoute = read("app/api/local-agent/jobs/[jobId]/context/route.ts");
  const nextRoute = read("app/api/local-agent/jobs/next/route.ts");
  const statusRoute = read("app/api/local-agent/jobs/[jobId]/status/route.ts");
  const srbActions = read("app/actions/sales-tax-srb.ts");
  const salesTaxOverview = read("app/actions/sales-tax.ts");
  const salesTaxFilingList = read("components/tax/sales-tax/filing-list.tsx");
  const srbServerLoader = read("lib/sales-tax/srb/server-loader.ts");
  const srbCompute = read("lib/sales-tax/srb/compute.ts");
  const srbState = read("lib/sales-tax/srb/state.ts");
  const srbDueDates = read("lib/sales-tax/rules/srb-services/due-dates.ts");
  const mainJs = read("tr-filing-agent/main.js");
  const rendererJs = read("tr-filing-agent/renderer.js");
  const pkgJson = read("tr-filing-agent/package.json");
  const srbFlow = read("components/tax/sales-tax/srb/srb-flow.tsx");
  const srbConnect = read("components/tax/sales-tax/srb/srb-connect-step.tsx");
  const srbReviewSteps = read("components/tax/sales-tax/srb/srb-review-steps.tsx");

  check("API routes handle SRB desktop sessions, context, next-job isolation & status updates", [
    sessRoute.includes("loadSalesTaxSrbContext") && sessRoute.includes("buildSrbDesktopSessionConfig"),
    regRoute.includes("localFbrConnectedAt: null"),
    ctxRoute.includes("isSrbJobType") && ctxRoute.includes("loadSalesTaxSrbContext"),
    nextRoute.includes("JOB_TYPES.SRB_DRY_RUN") && nextRoute.includes("srb-portal-"),
    statusRoute.includes("isSrbJobType") && statusRoute.includes("JOB_TYPES.SRB_ASSISTED_FILING"),
    srbActions.includes("effectiveLocalSrbConnectedAt"),
  ], [true, true, true, true, true, true]);
  check("empty-invoice guard covers assisted queue, resume, context, liveness and UI", [
    srbActions.includes("!ctx.readiness.guidedFilingAllowed"),
    srbActions.includes("!filingContext.readiness.guidedFilingAllowed"),
    ctxRoute.includes("!srbCtx.readiness.guidedFilingAllowed"),
    statusRoute.includes("!srbCtx.readiness.guidedFilingAllowed"),
    srbConnect.includes("!state.readiness.guidedFilingAllowed") && srbConnect.includes("queueSrbDryRunJobAction"),
  ], [true, true, true, true, true]);
  check("saved profile frequency/CPC attestation gates assisted queue, resume, agent context/liveness; dry-run stays available", [
    srbActions.includes("monthlyProfileConfirmed !== true"),
    srbActions.includes("monthlyProfileConfirmation") && srbActions.includes("SRB_DUE_DATE_PROFILE_REPORTED"),
    srbActions.includes("parseSrbDueDateProfileConfirmation") && srbActions.includes("sameSrbDueDateProfile"),
    ctxRoute.includes("monthlyProfileConfirmation") && ctxRoute.includes("sameSrbDueDateProfile"),
    statusRoute.includes("!monthlyProfileConfirmed") && statusRoute.includes("sameSrbDueDateProfile"),
    srbConnect.includes("!monthlyProfileConfirmed") && srbConnect.includes("queueSrbDryRunJobAction"),
    srbConnect.includes("I checked the official e-SRB profile") && srbConnect.includes("recordSrbDueDateProfileAction"),
    srbServerLoader.includes("SRB_DUE_DATE_PROFILE_REPORTED") && srbServerLoader.includes("loadSrbDueDateProfile"),
  ], [true, true, true, true, true, true, true, true]);
  check("overview recomputes SRB approvals from saved profiles with one batched audit lookup", [
    srbServerLoader.includes("export async function loadSrbDueDateProfiles"),
    srbServerLoader.includes("prisma.taxAuditEvent.findMany") && srbServerLoader.includes("salesTaxFilingId: { in: ids }"),
    salesTaxOverview.includes("loadSrbDueDateProfiles"),
    salesTaxOverview.includes("dueDateProfile: srbDueDateProfiles.get(month.id)"),
    !salesTaxOverview.includes("await loadSrbDueDateProfile(userId, month.id)"),
  ], [true, true, true, true, true]);
  check("SRB overview does not emit baseline dates as applicable until a monthly profile is confirmed", [
    salesTaxOverview.includes("isSrbDueDateProfileMonthlyConfirmed(dueDateProfile)"),
    salesTaxOverview.includes("applicableDue = row.authority === \"SRB\" && !monthlyProfileConfirmed ? null : due"),
    salesTaxOverview.includes("profile_confirmation_needed"),
    salesTaxFilingList.includes("Monthly baseline dates are not shown until you confirm"),
    salesTaxFilingList.includes("not portal-verified; confirm current notices"),
  ], [true, true, true, true, true]);
  check("user-reported profile data gates late dates and reaches the production calculator and portal map", [
    srbCompute.includes("dueDateProfileProblems(period, input.dueDateProfile)"),
    srbCompute.includes("lateReturnProblems(period, input.today, input.dueDateProfile)"),
    srbState.includes("dueDateProfile: input.dueDateProfile ?? undefined"),
    srbState.includes("srbDueDatesOf(input.period, input.dueDateProfile ?? undefined)"),
    srbDueDates.includes("profile.registeredServiceCpcs.includes(scope.cpc)"),
    srbDueDates.includes("isSrbDueDateProfileMonthlyConfirmed"),
  ], [true, true, true, true, true, true]);
  check("SRB review distinguishes calculations/readiness from eligibility, payment proof and portal acceptance", [
    srbReviewSteps.includes("do not establish legal eligibility"),
    srbReviewSteps.includes("prove payment"),
    srbReviewSteps.includes("confirm SRB acceptance"),
  ], [true, true, true]);
  check("unconfirmed SRB profiles label monthly baseline dates as references, not confirmed deadlines", [
    srbFlow.includes("dueDateProfileReview"),
    srbFlow.includes("Return baseline only (profile review)"),
    srbFlow.includes("Return baseline only (profile unconfirmed)"),
    srbFlow.includes("Return monthly baseline (user-reported, not portal-verified)"),
    srbFlow.includes("Annex-C monthly baseline (user-reported, not portal-verified)"),
    srbFlow.includes("Payment monthly baseline (user-reported, not portal-verified)"),
  ], [true, true, true, true, true, true]);
  check("review payment date is shown only for an applicable profile and remains explicitly unverified", [
    srbFlow.includes("paymentDue={state.dueDates?.payment ?? null}"),
    !srbFlow.includes("paymentDue={dueDates?.payment ?? null}"),
    srbReviewSteps.includes("Monthly payment date based on your user-reported e-SRB profile"),
    srbReviewSteps.includes("not portal-verified; confirm current notices with SRB"),
  ], [true, true, true, true]);
  check("unsupported quarterly profile does not show monthly dates as applicable", [
    srbFlow.includes("quarterlyProfileUnsupported"),
    srbFlow.includes("Not calculated for a quarterly profile"),
  ], [true, true]);
  check("SRB manual filing record is explicitly user-reported, not portal-verified", [
    srbActions.includes('status: "USER_REPORTED_SUBMITTED"'),
    srbActions.includes('eventType: "SRB_RETURN_SUBMISSION_REPORTED"'),
    srbActions.includes("portalVerified: false"),
    srbActions.includes("submissionRecordedAt"),
    srbActions.includes("fbrReferenceNo: null"),
    srbActions.includes("srbReferenceNo: refToStore"),
    srbActions.includes('evidenceMode: "USER_REPORTED_METADATA_ONLY"'),
    srbActions.includes("acknowledgementReviewedByUser"),
    srbActions.includes('eventType: "SRB_PAYMENT_DETAILS_REPORTED"'),
    srbActions.includes('evidenceMode: "USER_REPORTED_PAYMENT_METADATA"'),
    srbActions.includes("paymentDetailsRecordedAt"),
    srbActions.includes("const updated = await prisma.$transaction(async (tx) =>"),
    srbServerLoader.includes('eventType: "SRB_PAYMENT_DETAILS_REPORTED"'),
    srbServerLoader.includes("legacyPaymentRecorded"),
  ], [true, true, true, true, true, true, true, true, true, true, true, true, true, true]);

  check("Electron main.js, renderer.js & package.json handle flow=srb end-to-end", [
    mainJs.includes("srbPortalDriver") && mainJs.includes("runSrbDesktopFlow"),
    mainJs.includes("persist:srb-portal-"),
    mainJs.includes("isOfficialSrbUrl"),
    rendererJs.includes("isSrbFlow") && rendererJs.includes("Show e-SRB window"),
    pkgJson.includes('"srb-portal-driver.js"'),
  ], [true, true, true, true, true]);

  // 5. Runtime VM execution test for main.js SRB readiness + auth gating
  const ast = ts.createSourceFile("main.js", mainJs, ts.ScriptTarget.Latest, true);
  const fnNames = [
    "hasLivePortalWindow",
    "isFbrPortalLive",
    "loadAgentState",
    "getApiBaseUrl",
    "clearAutoCaptureTimer",
    "scheduleAutoCapture",
    "attemptAutoCapture",
    "isCurrentPortalReadyUrl",
    "isLikelyReadyFbrUrl",
    "notifyFbrDisconnected",
    "markTrustedDeviceReady",
    "getTrustedDeviceReadyEndpoint",
  ];
  const fnNodes = fnNames
    .map((name) =>
      ast.statements.find(
        (node) => ts.isFunctionDeclaration(node) && node.name?.text === name,
      ),
    )
    .filter(Boolean);
  check("all 12 SRB/FBR ready-state functions parse cleanly from tr-filing-agent/main.js", fnNodes.length, 12);

  let srbProbeMock = {
    url: "https://e.srb.gos.pk/",
    loginVisible: true,
    authenticated: false,
    srbTabs: [],
    bodySnippet: "User ID Password Captcha Login",
  };
  const postedBodies = [];
  const vmCtx = vm.createContext({
    URL,
    Date,
    setTimeout: (fn) => {
      fn();
      return 1;
    },
    clearTimeout: () => {},
    loginWindow: {
      isDestroyed: () => false,
      webContents: { getURL: () => srbProbeMock.url },
    },
    workerWindow: null,
    localWorkerRunning: false,
    autoCaptureTimer: null,
    autoCaptureState: { completed: false, inProgress: false, lastLoginNoticeAt: 0 },
    trustedDeviceState: {
      deviceAuthToken: "srb-dev-tok",
      apiBaseUrl: "http://127.0.0.1:3000",
    },
    launchState: {
      flow: "srb",
      token: "",
      apiBaseUrl: "http://127.0.0.1:3000",
      deviceAuthToken: "srb-dev-tok",
      desktopAuthConfig: { useMockIris: false, loginUrl: "https://e.srb.gos.pk/" },
    },
    stateStore: { loadAgentState: () => ({}) },
    srbPortalDriver: {
      isOfficialSrbUrl: srbDriver.isOfficialSrbUrl,
      isSrbAuthenticated: srbDriver.isSrbAuthenticated,
      probeSrbScreen: async () => srbProbeMock,
    },
    irisNavigation: {
      isAllowedPortalUrl: () => false,
      probeFrames: async () => ({ frames: [] }),
      isAuthenticated: () => false,
    },
    captureLoginWindowState: async () => {
      if (!srbDriver.isSrbAuthenticated(srbProbeMock)) {
        throw new Error("not authenticated");
      }
      return { capturedUrl: srbProbeMock.url };
    },
    pushStatus: () => {},
    fetch: async (url, init) => {
      postedBodies.push({ url, body: JSON.parse(init.body || "{}") });
      return { ok: true, status: 200, json: async () => ({ ok: true }) };
    },
  });
  vm.runInContext(fnNodes.map((n) => n.getText(ast)).join("\n"), vmCtx);

  // 5a: On unauthenticated e.srb.gos.pk login screen -> URL passes domain check,
  // but attemptAutoCapture does NOT mark ready and sends connected:false notice.
  const readyOnSrbDomain = vmCtx.isCurrentPortalReadyUrl("https://e.srb.gos.pk/");
  await vmCtx.attemptAutoCapture("login-detected");
  await new Promise((r) => setTimeout(r, 15));
  check("SRB unauthenticated login screen never marks ready & clears stale ready state", [
    readyOnSrbDomain,
    vmCtx.autoCaptureState.completed,
    vmCtx.isFbrPortalLive(),
    postedBodies.length === 1 && postedBodies[0].body.connected === false && postedBodies[0].body.reason === "login_screen_visible",
  ], [true, false, false, true]);

  // 5b: Once signed in on e.srb.gos.pk -> attemptAutoCapture marks ready & isFbrPortalLive() becomes true!
  srbProbeMock = {
    url: "https://e.srb.gos.pk/Default.aspx",
    loginVisible: false,
    authenticated: true,
    srbTabs: [{ label: "SST-03", active: true }],
    bodySnippet: "Welcome SNTN 4123456-7 Logout",
  };
  await vmCtx.attemptAutoCapture("login-detected");
  await new Promise((r) => setTimeout(r, 15));
  check("SRB authenticated dashboard passes isCurrentPortalReadyUrl, marks ready & reports live=true", [
    vmCtx.autoCaptureState.completed,
    vmCtx.isFbrPortalLive(),
    postedBodies.length === 2 && postedBodies[1].body.connected === undefined && postedBodies[1].body.currentUrl === "https://e.srb.gos.pk/Default.aspx",
  ], [true, true, true]);

  const srbPortalMapMod = load("lib/sales-tax/srb/portal-map.ts");
  const srbFiguresMod = load("lib/sales-tax/srb/figures.ts");
  const srbComputeMod = load("lib/sales-tax/srb/compute.ts");
  const sepPeriod = { year: 2026, month: 9 };
  const baseFigures = srbFiguresMod.emptySrbFigures();
  const baseResult = srbComputeMod.computeSrbReturn({
    period: sepPeriod,
    sales: [],
    purchases: [],
    figures: baseFigures,
  });
  const builtMap = srbPortalMapMod.buildSrbPortalMap({
    period: sepPeriod,
    businessName: "Indus Cloud (Pvt) Ltd",
    registrationNo: "4123456-7",
    sales: [],
    purchases: [],
    figures: baseFigures,
    result: baseResult,
    packetFingerprint: "fp-test-sep-2026",
  });
  check("buildSrbPortalMap emits periodLabel expected by analyzeSrbCensus", [
    builtMap.periodLabel,
    srbDriver.analyzeSrbCensus(makeSrbCensus(), builtMap).identity.periodMatch,
  ], ["September 2026", "matched"]);

  check("SRB wizard mounts SrbConnectStep at Step 10 without jumping straight to Review on resume", [
    srbFlow.includes("SRB_CONNECT_STEPS") && srbFlow.includes("<SrbConnectStep"),
    srbConnect.includes("/api/fbr-connect/desktop/session") &&
      srbConnect.includes("queueSrbDryRunJobAction") &&
      srbConnect.includes("hasFreshDevice"),
  ], [true, true]);

  check("main.js passes updateLocalJobStatus to runSrbDesktopFlow and writes latest-srb-census.json", [
    /runSrbDesktopFlow\(\{[\s\S]*updateLocalJobStatus[\s\S]*\}\)/.test(mainJs),
    mainJs.includes('"latest-srb-census.json"'),
  ], [true, true]);

  const exportRoute = read("app/api/sales-tax/srb/[id]/export/route.ts");
  check("SRB Review handoff labels user-reported evidence and requires acknowledgement attestation", [
    srbReviewSteps.includes("You reported this return as submitted"),
    srbReviewSteps.includes("no receipt file is attached or independently verified"),
    srbReviewSteps.includes("I reviewed the official e-SRB acknowledgement"),
    srbReviewSteps.includes("disabled={lifecycleBusy || !acknowledgementReviewed}"),
    srbReviewSteps.includes("1. Return acknowledgement metadata"),
    srbReviewSteps.includes("2. Payment metadata · entered by you"),
    srbReviewSteps.includes("Do not put your e-SRB password, PIN, OTP, or CAPTCHA text in notes"),
  ], [true, true, true, true, true, true, true]);
  const fbrConnect = read("components/tax/sales-tax/fbr-connect-step.tsx");
  const supportedKinds = new Set(
    [...exportRoute.matchAll(/kind === "([^"]+)"/g)].map((m) => m[1]),
  );
  const uiKinds = [
    ...[...srbConnect.matchAll(/export\?kind=([a-z0-9-]+)/g)].map((m) => m[1]),
    ...[...srbReviewSteps.matchAll(/export\?kind=([a-z0-9-]+)/g)].map((m) => m[1]),
  ];
  check("all Step 9/Step 10 SRB export ?kind= query params are handled by export route", [
    uiKinds.length >= 6,
    uiKinds.every((k) => supportedKinds.has(k)),
    srbConnect.includes("kind=portal-checklist"),
  ], [true, true, true]);

  check("SRB and FBR Connect UIs consistently brand TR Filing Agent without stale Desktop App names", [
    srbConnect.includes("TR Filing Agent") &&
      !srbConnect.includes("TaxRocket Desktop App") &&
      !srbConnect.includes("Continue in Desktop App"),
    fbrConnect.includes("TR Filing Agent") &&
      !fbrConnect.includes("TaxRocket Desktop App") &&
      !fbrConnect.includes("FBR Desktop App"),
  ], [true, true]);

  finish();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
