"use strict";
/**
 * Sindh Revenue Board (e-SRB, https://e.srb.gos.pk/) Desktop Portal Driver.
 *
 * Handles `srb_dry_run` and `srb_assisted_filing` desktop agent jobs cleanly
 * without touching FBR IRIS automation:
 *   1. Verifies live https://e.srb.gos.pk/ login & taxpayer SNTN/period.
 *   2. Captures a read-only e-SRB DOM census (visible tabs, tables, inputs,
 *      Annex links, SST-03/SST-03A & PSID controls) and writes the census JSON
 *      locally so portal selectors can be mapped safely without blind guessing.
 *   3. Surfaces copy-ready SST-03 / Head B-02384 guidance and enforces explicit
 *      human pause gates (`session_reconnect`, `srb_review_pause`,
 *      `payment_psid`, `final_submit_confirmation`).
 */

const REAL_SRB_ROOT = "https://e.srb.gos.pk/";

function isOfficialSrbUrl(rawValue) {
  try {
    const parsed = new URL(String(rawValue || "").trim());
    return parsed.protocol === "https:" && parsed.hostname === "e.srb.gos.pk";
  } catch {
    return false;
  }
}

function normalizeText(value) {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim();
}

function digitsOnly(value) {
  return String(value ?? "").replace(/\D+/g, "");
}

function getConfirmations(jobContext) {
  const list =
    jobContext?.livePilotState?.confirmations ||
    jobContext?.payload?.livePilotState?.confirmations;
  return Array.isArray(list) ? list : [];
}

function hasConfirmation(jobContext, actionName) {
  const target = String(actionName || "").toLowerCase();
  return getConfirmations(jobContext).some(
    (c) => String(c?.action || "").toLowerCase() === target,
  );
}

function buildSrbGuidedItems(portalMap) {
  const items = [];
  const rows = Array.isArray(portalMap?.sst03Rows) ? portalMap.sst03Rows : [];
  for (const sr of ["9a", "9b", "11", "1", "3", "4", "6", "12", "14a", "14b", "15", "19", "26"]) {
    const line = rows.find((r) => String(r.sr) === sr);
    if (!line) continue;
    const rawAmt = line.amountRupees ?? line.salesTaxRupees;
    if (rawAmt === null || rawAmt === undefined) continue;
    const tax = Math.round(rawAmt);
    if (tax === 0 && !["15", "19", "26"].includes(sr)) continue;
    items.push(`SST-03 Row ${sr} (${line.description}): Rs ${tax.toLocaleString("en-US")}`);
  }
  const split = portalMap?.challanSplit;
  if (split) {
    if (split.mainReturnPayablePaisa > 0) {
      items.push(
        `Head B-02384 Main Return Deposit: Rs ${Math.round(split.mainReturnPayablePaisa / 100).toLocaleString("en-US")}`,
      );
    }
    if (split.withholdingRow14aPaisa > 0) {
      items.push(
        `Head B-02384 Withholding Row 14a (S1 CPR): Rs ${Math.round(split.withholdingRow14aPaisa / 100).toLocaleString("en-US")}`,
      );
    }
    if (split.collectionAgentRow14bPaisa > 0) {
      items.push(
        `Head B-02384 Collection Agent Row 14b: Rs ${Math.round(split.collectionAgentRow14bPaisa / 100).toLocaleString("en-US")}`,
      );
    }
    if (split.posFeeRupees > 0) {
      items.push(
        `OIB POS Service Fee (Re 1/invoice): Rs ${Math.round(split.posFeeRupees).toLocaleString("en-US")}`,
      );
    }
  }
  return items;
}

/**
 * Pure analyzer comparing live e-SRB DOM census against TaxRocket's `portalMap`.
 */
function analyzeSrbCensus(census, portalMap) {
  const body = String(census?.bodySnippet || "");
  const bodyNorm = normalizeText(body).toLowerCase();
  const bodyDigits = digitsOnly(body);
  const warnings = [];

  const expectedSntn = digitsOnly(portalMap?.registrationNo || "");
  const expectedShort7 = expectedSntn.slice(0, 7);
  let registrationMatch = "unknown";
  if (expectedShort7 && bodyDigits) {
    if (bodyDigits.includes(expectedSntn) || bodyDigits.includes(expectedShort7)) {
      registrationMatch = "matched";
    } else if (/sntn|strn|ntn/i.test(body)) {
      registrationMatch = "mismatch";
      warnings.push(
        `Signed-in e-SRB page does not show registration ${portalMap?.registrationNo || expectedSntn}. Verify the active taxpayer account.`,
      );
    }
  }

  let periodMatch = "unknown";
  const period = portalMap?.period;
  if (period && bodyNorm) {
    const mm = String(period.month).padStart(2, "0");
    const yyyy = String(period.year);
    const label = normalizeText(portalMap?.periodLabel || "").toLowerCase();
    const candidates = [
      `${mm}/${yyyy}`,
      `${mm}-${yyyy}`,
      `${yyyy}-${mm}`,
      `${yyyy}${mm}`,
      label,
    ].filter(Boolean);
    if (candidates.some((c) => bodyNorm.includes(c))) {
      periodMatch = "matched";
    } else if (/tax period|return period/i.test(body)) {
      periodMatch = "mismatch";
      warnings.push(
        `e-SRB page period may differ from ${portalMap?.periodLabel || `${mm}/${yyyy}`}.`,
      );
    }
  }

  const tabs = Array.isArray(census?.srbTabs) ? census.srbTabs : [];
  const tabLabels = tabs.map((t) => normalizeText(t?.label || t || ""));
  const annexTabsFound = [
    "Annex-C",
    "Annex-A",
    "Annex-B",
    "Annex-D",
    "Annex-E",
    "Annex-C1",
  ].filter(
    (name) =>
      tabLabels.some((lbl) => lbl.toLowerCase().includes(name.toLowerCase())) ||
      bodyNorm.includes(name.toLowerCase()),
  );

  const hasSst03Screen =
    /sst-03|sst03|sales tax return|annex-c/i.test(body) ||
    annexTabsFound.length > 0;
  const psidDetected = /psid|challan|b-02384|cpr/i.test(body);

  return {
    url: census?.url || null,
    title: census?.title || null,
    capturedAt: census?.capturedAt || new Date().toISOString(),
    identity: {
      registrationMatch,
      periodMatch,
    },
    screen: {
      loginVisible: Boolean(census?.loginVisible),
      hasSst03Screen,
      annexTabsFound,
      psidDetected,
      inputCount:
        (Array.isArray(census?.standaloneInputs) ? census.standaloneInputs.length : 0) +
        (Array.isArray(census?.tableRows)
          ? census.tableRows.reduce(
              (sum, row) => sum + (Array.isArray(row?.inputs) ? row.inputs.length : 0),
              0,
            )
          : 0),
    },
    guidedItems: buildSrbGuidedItems(portalMap),
    warnings,
  };
}

/**
 * Checks whether a probed e-SRB screen reflects an authenticated taxpayer session
 * (not the public homepage or User ID/Password/Captcha login box).
 */
function isSrbAuthenticated(probe) {
  if (!probe || !isOfficialSrbUrl(probe.url) || probe.loginVisible) {
    return false;
  }
  if (typeof probe.authenticated === "boolean") {
    return probe.authenticated;
  }
  const snippet = String(probe.bodySnippet || "");
  if (/\buser\s*id\b[\s\S]{0,180}\bpassword\b/i.test(snippet) && !/\blog\s*out\b|\bsign\s*out\b/i.test(snippet)) {
    return false;
  }
  return Boolean(
    (Array.isArray(probe.srbTabs) && probe.srbTabs.length > 0) ||
      /sntn|strn|sst-?03|annex-[ca]|logout|sign out/i.test(snippet),
  );
}

/**
 * Browser-side DOM collector serialized via `Function.prototype.toString()` for
 * `frame.executeJavaScript`. Kept as a real JS function (never a template
 * literal) so regexes like `/\b...\b/` and `/\/.../` are syntax-checked by Node
 * and ESLint without backslash-stripping bugs.
 */
function collectSrbDomSnapshot() {
  const clean = (s) => String(s || "").replace(/\s+/g, " ").trim();
  const isVisible = (el) => {
    if (!el) return false;
    const st = window.getComputedStyle(el);
    if (
      !st ||
      st.display === "none" ||
      st.visibility === "hidden" ||
      st.opacity === "0"
    ) {
      return false;
    }
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const bodyText = clean(document.body?.innerText || "");
  const pwdInputs = Array.from(
    document.querySelectorAll(
      "input[type='password'], input[id*='pass' i], input[name*='pass' i], input[id*='pwd' i]",
    ),
  );
  const hasPasswordInput = pwdInputs.some((el) => isVisible(el));
  const hasCaptchaOrUser = Array.from(
    document.querySelectorAll("input[type='text'], input:not([type])"),
  ).some(
    (el) =>
      isVisible(el) &&
      /(user|captcha|txtuser|txtuid|login)/i.test(
        (el.id || "") + " " + (el.name || "") + " " + (el.placeholder || ""),
      ),
  );
  const hasLoginWords =
    /\buser\s*id\b[\s\S]{0,180}\bpassword\b/i.test(bodyText) ||
    (/\blogin\b/i.test(bodyText) &&
      /\bforgot password\b|\bcaptcha\b/i.test(bodyText));
  const hasLoginFormInputs =
    hasPasswordInput || (hasCaptchaOrUser && hasLoginWords);

  const navEls = Array.from(
    document.querySelectorAll(
      "a, button, input[type='submit'], input[type='button'], input[type='image'], [role='tab'], [role='button'], .nav-link",
    ),
  );
  const hasLogoutControl = navEls.some((el) => {
    if (!isVisible(el)) return false;
    const childImg = el.querySelector?.("img");
    const txt = clean(
      el.innerText ||
        el.textContent ||
        el.value ||
        el.getAttribute?.("title") ||
        el.getAttribute?.("aria-label") ||
        el.getAttribute?.("alt") ||
        childImg?.getAttribute?.("alt") ||
        childImg?.getAttribute?.("title") ||
        "",
    );
    const attr = clean(
      (el.id || "") +
        " " +
        (el.getAttribute?.("href") || "") +
        " " +
        (el.getAttribute?.("name") || "") +
        " " +
        (childImg?.getAttribute?.("src") || ""),
    );
    return (
      /^(log\s*out|sign\s*out|logout|signout|log\s*off|sign\s*off)$/i.test(
        txt,
      ) ||
      /\b(log\s*out|sign\s*out|log\s*off|sign\s*off)\b/i.test(txt) ||
      /\b(logout|signout|logoff|signoff)\b/i.test(attr)
    );
  });
  const hasWelcomeOrChangePwd =
    /\bwelcome\b[\s\S]{0,120}\b(sntn|strn|ntn|logout|log out|sign out|change password|profile)\b|\bchange password\b|\bmy profile\b|\btaxpayer profile\b/i.test(
      bodyText,
    );
  const hasPortalWorkspaceRoute =
    /\/(efile|strive|return|sst03|sst_03|taxpayer|dashboard|e-?filing|welcome)/i.test(
      location.pathname + location.search,
    );

  const srbTabs = navEls
    .map((el) => ({
      label: clean(el.innerText || el.textContent || el.value || ""),
      href: el.getAttribute?.("href") || "",
      active: Boolean(el.classList?.contains("active")),
    }))
    .filter((t) => {
      if (!t.label) return false;
      if (/\.pdf(\?|#|$)/i.test(t.href)) return false;
      if (
        /^(how to |sign-?up|e-?registration|e-?enrolment|search taxpayer|registration activation|user guide)/i.test(
          t.label,
        )
      ) {
        return false;
      }
      return /(sst-?03|sstw|annex-[a-z0-9]|prepare return|file return|my returns|generate psid|\bpsid\b|\bcpr\b|withholding statement|sales tax return|\be-?filing\b)/i.test(
        t.label,
      );
    })
    .map(({ label, active }) => ({ label, active }))
    .slice(0, 60);

  const tableRows = Array.from(document.querySelectorAll("table tr"))
    .slice(0, 120)
    .map((tr) => ({
      cells: Array.from(tr.querySelectorAll("th, td"))
        .map((c) => clean(c.innerText))
        .slice(0, 12),
      inputs: Array.from(tr.querySelectorAll("input, select")).map((inp) => ({
        id: inp.id || "",
        name: inp.name || "",
        type: inp.type || inp.tagName.toLowerCase(),
        value: inp.value || "",
        disabled: Boolean(inp.disabled || inp.readOnly),
      })),
    }));
  const standaloneInputs = Array.from(
    document.querySelectorAll("input, select"),
  )
    .filter((inp) => !inp.closest?.("table"))
    .slice(0, 80)
    .map((inp) => ({
      id: inp.id || "",
      name: inp.name || "",
      type: inp.type || inp.tagName.toLowerCase(),
      placeholder: inp.placeholder || "",
      disabled: Boolean(inp.disabled || inp.readOnly),
    }));

  return {
    url: location.href,
    title: document.title || "",
    capturedAt: new Date().toISOString(),
    hasPasswordInput,
    hasLoginFormInputs,
    hasLoginWords,
    hasLogoutControl,
    hasWelcomeOrChangePwd,
    hasPortalWorkspaceRoute,
    srbTabs,
    tableRows,
    standaloneInputs,
    bodySnippet: bodyText.slice(0, 4000),
  };
}

/**
 * Probes an open TR Filing Agent window on e.srb.gos.pk across ALL frames
 * (mainFrame + child frames/iframes) for login state, authentication chrome,
 * and SST-03 DOM structure.
 */
async function probeSrbScreen(win) {
  if (!win || win.isDestroyed()) {
    return {
      url: "",
      title: "",
      capturedAt: new Date().toISOString(),
      loginVisible: true,
      authenticated: false,
      srbTabs: [],
      tableRows: [],
      standaloneInputs: [],
      bodySnippet: "",
    };
  }
  const currentUrl = win.webContents.getURL();
  const script = `(${collectSrbDomSnapshot.toString()})()`;

  const wc = win.webContents;
  const mainFrame = wc.mainFrame;
  const frames = mainFrame
    ? Array.from(mainFrame.framesInSubtree || [mainFrame])
    : [wc];

  const snapshots = [];
  for (const frame of frames.slice(0, 12)) {
    const fUrl = frame === wc ? currentUrl : frame.url;
    if (fUrl && fUrl !== "about:blank" && !isOfficialSrbUrl(fUrl)) {
      continue;
    }
    try {
      const snap = await frame.executeJavaScript(script, false);
      if (snap) snapshots.push(snap);
    } catch {
      // Frame may be navigating or cross-origin; ignore safely.
    }
  }

  if (snapshots.length === 0) {
    return {
      url: currentUrl,
      title: "",
      capturedAt: new Date().toISOString(),
      loginVisible: true,
      authenticated: false,
      srbTabs: [],
      tableRows: [],
      standaloneInputs: [],
      bodySnippet: "",
    };
  }

  const anyLogin = snapshots.some(
    (s) =>
      s.hasPasswordInput ||
      s.hasLoginFormInputs ||
      (s.hasLoginWords && !s.hasLogoutControl) ||
      /\/(login|signin)/i.test(s.url || ""),
  );
  const anyAuth =
    !anyLogin &&
    isOfficialSrbUrl(currentUrl) &&
    snapshots.some(
      (s) =>
        isOfficialSrbUrl(s.url) &&
        (s.hasLogoutControl ||
          s.hasWelcomeOrChangePwd ||
          s.hasPortalWorkspaceRoute ||
          (Array.isArray(s.srbTabs) && s.srbTabs.length > 0)),
    );

  const primary = snapshots[0];
  return {
    url: currentUrl || primary.url || "",
    title: primary.title || "",
    capturedAt: primary.capturedAt || new Date().toISOString(),
    loginVisible: anyLogin,
    authenticated: anyAuth,
    srbTabs: snapshots.flatMap((s) => s.srbTabs || []).slice(0, 60),
    tableRows: snapshots.flatMap((s) => s.tableRows || []).slice(0, 120),
    standaloneInputs: snapshots.flatMap((s) => s.standaloneInputs || []).slice(0, 80),
    bodySnippet: snapshots
      .map((s) => s.bodySnippet || "")
      .filter(Boolean)
      .join(" | ")
      .slice(0, 6000),
  };
}

function makePauseOutcome({
  pauseAction,
  pauseMessage,
  analysis,
  executionLog,
  extra = {},
}) {
  return {
    paused: true,
    pauseAction,
    pauseMessage,
    executionLog,
    result: {
      submitted: false,
      requiredAction: pauseAction,
      pauseReason: pauseMessage,
      message: pauseMessage,
      analysis,
      ...extra,
    },
  };
}

async function pauseAndReport({ job, updateLocalJobStatus, pause }) {
  if (typeof updateLocalJobStatus === "function" && job?.id) {
    await updateLocalJobStatus(job.id, "awaiting_user_action", {
      pauseAction: pause.pauseAction,
      pauseMessage: pause.pauseMessage,
      result: pause.result,
      executionLog: pause.executionLog,
    });
  }
  return pause;
}

/**
 * Executes an `srb_dry_run` or `srb_assisted_filing` desktop flow.
 */
async function runSrbDesktopFlow({
  job,
  jobContext,
  executionLog = [],
  ensureWorkerWindow,
  probeScreenFn = probeSrbScreen,
  writeSrbCensusToDisk,
  updateLocalJobStatus,
  pushStatus = () => {},
}) {
  const portalMap = jobContext?.portalMap || {};
  const isDryRun =
    job?.type === "srb_dry_run" ||
    jobContext?.job?.dryRun === true ||
    jobContext?.payload?.dryRun === true;

  const logStep = (step, label, detail) => {
    executionLog.push({ step, label, detail });
    pushStatus("progress", detail ? `${label}: ${detail}` : label);
  };

  logStep("open_srb", "Open e-SRB portal window", REAL_SRB_ROOT);
  const win = await ensureWorkerWindow();

  const census = await probeScreenFn(win);
  if (!isSrbAuthenticated(census)) {
    logStep("srb_auth_required", "e-SRB sign-in required", census?.url || REAL_SRB_ROOT);
    return await pauseAndReport({
      job,
      updateLocalJobStatus,
      pause: makePauseOutcome({
        pauseAction: "session_reconnect",
        pauseMessage:
          "Sign in to https://e.srb.gos.pk/ in the desktop window, then resume from TaxRocket.",
        analysis: analyzeSrbCensus(census, portalMap),
        executionLog,
      }),
    });
  }

  const analysis = analyzeSrbCensus(census, portalMap);
  const censusPath =
    typeof writeSrbCensusToDisk === "function"
      ? writeSrbCensusToDisk(job?.id || "srb", { census, analysis })
      : null;

  logStep(
    "srb_census",
    "Captured read-only e-SRB portal census",
    censusPath || `${analysis.screen.annexTabsFound.length} annex tab(s) detected`,
  );

  if (analysis.identity.registrationMatch === "mismatch") {
    return await pauseAndReport({
      job,
      updateLocalJobStatus,
      pause: makePauseOutcome({
        pauseAction: "srb_review_pause",
        pauseMessage:
          analysis.warnings[0] ||
          "Active e-SRB SNTN/STRN does not match this business. Switch accounts before continuing.",
        analysis,
        executionLog,
        extra: { censusPath },
      }),
    });
  }

  if (isDryRun) {
    logStep(
      "srb_dry_run_done",
      "Completed e-SRB dry run",
      `${(portalMap?.sst03Rows || []).length} SST-03 rows verified`,
    );
    return {
      paused: false,
      executionLog,
      result: {
        dryRun: true,
        submitted: false,
        censusPath,
        analysis,
      },
    };
  }

  // Assisted Guided Filing Flow
  if (!hasConfirmation(jobContext, "srb_review_pause")) {
    return await pauseAndReport({
      job,
      updateLocalJobStatus,
      pause: makePauseOutcome({
        pauseAction: "srb_review_pause",
        pauseMessage:
          "Verify your SST-03 rows and Annexes inside e.srb.gos.pk against the TaxRocket summary, then confirm to continue.",
        analysis,
        executionLog,
        extra: { censusPath },
      }),
    });
  }

  const totalCashDeposit = Number(portalMap?.challanSplit?.totalCashDepositPaisa || 0);
  if (totalCashDeposit > 0 && !hasConfirmation(jobContext, "payment_psid")) {
    return await pauseAndReport({
      job,
      updateLocalJobStatus,
      pause: makePauseOutcome({
        pauseAction: "payment_psid",
        pauseMessage: `Create and settle your Head B-02384 PSID challan(s) totaling Rs ${Math.round(
          totalCashDeposit / 100,
        ).toLocaleString("en-US")} in e-SRB, then resume.`,
        analysis,
        executionLog,
        extra: { censusPath },
      }),
    });
  }

  if (!hasConfirmation(jobContext, "final_submit_confirmation")) {
    return await pauseAndReport({
      job,
      updateLocalJobStatus,
      pause: makePauseOutcome({
        pauseAction: "final_submit_confirmation",
        pauseMessage:
          "Click Submit inside e.srb.gos.pk, then confirm you clicked it. TaxRocket will still ask you to check the official acknowledgement and record its return reference.",
        analysis,
        executionLog,
        extra: { censusPath },
      }),
    });
  }

  const postSubmitCensus = await probeScreenFn(win);
  const postText = String(postSubmitCensus?.bodySnippet || "");
  // A portal text match is only a hint: without live-validated receipt DOM and
  // taxpayer/period binding, never let this driver set the authoritative filed state.
  const referenceCandidate = postText.match(/\b(?:SST03-\d{6}-\d+|SRB-[A-Z0-9-]+)\b/i);
  const submissionTextHint = /successfully submitted|return submitted|acknowledged/i.test(postText);

  return {
    paused: false,
    executionLog,
    result: {
      dryRun: false,
      submitted: false,
      submissionReviewRequired: true,
      submissionTextHint,
      srbReferenceCandidate: referenceCandidate ? referenceCandidate[0] : null,
      censusPath,
      analysis: analyzeSrbCensus(postSubmitCensus, portalMap),
    },
  };
}

module.exports = {
  REAL_SRB_ROOT,
  isOfficialSrbUrl,
  isSrbAuthenticated,
  buildSrbGuidedItems,
  analyzeSrbCensus,
  probeSrbScreen,
  runSrbDesktopFlow,
};
