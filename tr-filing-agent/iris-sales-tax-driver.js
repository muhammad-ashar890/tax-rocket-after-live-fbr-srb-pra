"use strict";
/**
 * FBR IRIS Sales Tax (STR-7 & Annex-C/A/B/D) Desktop Driver.
 *
 * Drives `sales_tax_dry_run` and `sales_tax_assisted_filing` jobs safely:
 *   1. Verifies live IRIS login & taxpayer STRN/period before writing anything.
 *   2. Runs a read-only Sales Tax portal census via `iris-sales-tax-tour.js`
 *      and saves the full census JSON locally.
 *   3. Checks whether live portal entry is enabled; only populates STR-7
 *      adjustment lines that have an exact verified DOM code + editable input
 *      and performs immediate post-blur readback verification.
 *   4. Enforces mandatory human pause gates (`otp_captcha_pin`,
 *      `password_reset`, `sales_tax_review_pause`, `payment_psid`,
 *      `final_submit_confirmation`).
 *   5. Never marks `submitted: true` unless the live IRIS DOM shows an
 *      actual submission confirmation after explicit user confirmation.
 */

const tour = require("./iris-sales-tax-tour");

const SALES_TAX_ADJUSTMENT_LINE_MAP = Object.freeze([
  { sr: "6", irisCode: null, label: "Credit brought forward" },
  { sr: "6a", irisCode: "100109", label: "Inadmissible input tax 8(1)(m)" },
  { sr: "7", irisCode: "100107", label: "Non-creditable input tax" },
  { sr: "7a", irisCode: "100111", label: "Inadmissible credit 7(2)(i)/8(1)(l)" },
  { sr: "7b", irisCode: "100112", label: "Allowance of input credit" },
  { sr: "23", irisCode: null, label: "Arrears" },
  { sr: "29", irisCode: "100306", label: "Refund claimed" },
  { sr: "36", irisCode: "100405", label: "Tax paid on previous return" },
]);

function getPilotPhase(jobContext) {
  return (
    jobContext?.livePilotState?.phase ||
    jobContext?.payload?.livePilotState?.phase ||
    "start"
  );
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

function isLiveEntryEnabled(jobContext) {
  const envVal = String(process.env.TAXROCKET_REAL_AUTOFILL || "")
    .trim()
    .toLowerCase();
  const agentAllows = ["true", "1", "on", "yes"].includes(envVal);
  const serverAllows = Boolean(
    jobContext?.automationConfig?.liveFilingEnabled,
  );
  return agentAllows && serverAllows;
}

function makePauseOutcome({
  pauseAction,
  pauseMessage,
  requiredAction,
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
      requiredAction: requiredAction || pauseAction,
      pauseReason: pauseMessage,
      message: pauseMessage,
      str7Check: analysis?.str7Check || null,
      screen: analysis?.screen || null,
      identity: analysis?.identity || null,
      ...extra,
    },
  };
}

/**
 * Pure planner that inspects `portalMap` + `census` and decides which STR-7
 * adjustment fields can be safely entered vs which must be reviewed manually.
 */
function planSalesTaxAutofill(portalMap, census) {
  const str7Lines = Array.isArray(portalMap?.str7Lines) ? portalMap.str7Lines : [];
  const rows = Array.isArray(census?.tableRows) ? census.tableRows : [];
  const entries = [];
  const manualItems = [];

  for (const spec of SALES_TAX_ADJUSTMENT_LINE_MAP) {
    const line = str7Lines.find((l) => String(l.sr) === spec.sr);
    if (!line || line.salesTaxRupees === null || line.salesTaxRupees === undefined) {
      continue;
    }
    const expected = Math.round(line.salesTaxRupees);
    const matchedRow = rows.find((r) => {
      const code = tour.normalizeLabel(r.dataCode || "");
      if (spec.irisCode && code === spec.irisCode) return true;
      const joined = (r.cells || []).map(tour.normalizeLabel).join(" | ");
      if (spec.irisCode && joined.includes(spec.irisCode)) return true;
      return false;
    });
    const editableInput = matchedRow?.inputs?.find((inp) => inp && !inp.disabled) || null;
    if (!matchedRow || !editableInput) {
      if (expected > 0) {
        manualItems.push(
          `STR-7 Line ${spec.sr} (${spec.label}): Rs ${expected.toLocaleString("en-US")}`,
        );
      }
      continue;
    }
    entries.push({
      sr: spec.sr,
      irisCode: spec.irisCode,
      label: spec.label,
      expected,
      inputLocator: {
        id: editableInput.id,
        name: editableInput.name,
        formControlName: editableInput.formControlName,
        dataCode: editableInput.dataCode,
      },
    });
  }

  return { entries, manualItems };
}

/**
 * In-page safe input setter + immediate post-blur readback.
 */
async function fillVerifiedStr7Input(windowInstance, entry) {
  const result = await windowInstance.webContents.executeJavaScript(`
    (() => {
      const spec = ${JSON.stringify(entry)};
      const selectors = [];
      if (spec.inputLocator.id) selectors.push("#" + CSS.escape(spec.inputLocator.id));
      if (spec.inputLocator.dataCode) selectors.push('input[data-code="' + spec.inputLocator.dataCode + '"]');
      if (spec.inputLocator.formControlName) selectors.push('input[formcontrolname="' + spec.inputLocator.formControlName + '"]');
      if (spec.inputLocator.name) selectors.push('input[name="' + spec.inputLocator.name + '"]');
      let el = null;
      for (const sel of selectors) {
        const found = document.querySelector(sel);
        if (found && !found.disabled && !found.readOnly) {
          el = found;
          break;
        }
      }
      if (!el) return { ok: false, reason: "input_not_found" };
      const proto = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value");
      if (proto && typeof proto.set === "function") {
        proto.set.call(el, String(spec.expected));
      } else {
        el.value = String(spec.expected);
      }
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
      el.dispatchEvent(new Event("blur", { bubbles: true }));
      return { ok: true, readback: String(el.value ?? "") };
    })();
  `);
  const parsed = tour.parseNumericDisplay(result?.readback);
  return {
    sr: entry.sr,
    irisCode: entry.irisCode,
    expected: entry.expected,
    readback: parsed,
    verified: Boolean(result?.ok && parsed !== null && Math.abs(parsed - entry.expected) <= 1),
    reason: result?.ok ? null : result?.reason || "readback_mismatch",
  };
}

async function detectUnauthenticatedLoginScreen(windowInstance, deps) {
  if (typeof deps?.isIrisLoginVisible === "function") {
    return Boolean(await deps.isIrisLoginVisible(windowInstance));
  }
  if (typeof deps?.irisNavigation?.probeFrames === "function") {
    try {
      const inspection = await deps.irisNavigation.probeFrames(windowInstance);
      const frames = Array.isArray(inspection?.frames) ? inspection.frames : [];
      if (
        frames.some(
          (f) => f?.loginVisible || f?.readiness?.explicitSessionExpired,
        )
      ) {
        return true;
      }
    } catch {
      // Fall back to direct DOM check below.
    }
  }
  if (typeof windowInstance?.webContents?.executeJavaScript !== "function") {
    return false;
  }
  const probeScript = `(() => {
    const pwInputs = Array.from(document.querySelectorAll('input[type="password"]'));
    const hasVisiblePassword = pwInputs.some((el) => {
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      return rect.width > 0 && rect.height > 0 &&
        style.visibility !== 'hidden' && style.display !== 'none';
    });
    const url = (window.location && window.location.href ? window.location.href : '').toLowerCase();
    const text = ((document.body && document.body.innerText) || '').trim();
    const lower = text.toLowerCase();
    const looksLikeLogin =
      hasVisiblePassword &&
      (url.includes('login') || lower.includes('login') || lower.includes('forgot password') || lower.includes('registration'));
    return { __loginProbe: true, loginVisible: looksLikeLogin, url, textLength: text.length };
  })()`;
  try {
    let probe = await windowInstance.webContents.executeJavaScript(probeScript);
    if (!probe || probe.__loginProbe !== true) {
      return false;
    }
    if (!probe.loginVisible && probe.textLength < 20) {
      await new Promise((r) => setTimeout(r, 800));
      probe = await windowInstance.webContents.executeJavaScript(probeScript);
    }
    return Boolean(probe && probe.__loginProbe === true && probe.loginVisible);
  } catch {
    return false;
  }
}

/**
 * Main Sales Tax desktop flow executed by `tr-filing-agent/main.js`.
 */
async function runSalesTaxDesktopFlow(deps) {
  const {
    job,
    jobContext,
    ensureWorkerWindow,
    confirmIrisReadiness,
    dismissIrisWelcomePopup,
    writeCensusToDisk,
    updateLocalJobStatus,
    pushStatus,
  } = deps;

  const portalMap = jobContext?.portalMap || null;
  if (!portalMap) {
    throw new Error(
      "Job context did not contain a Sales Tax portalMap. Queue a fresh job from TaxRocket.",
    );
  }

  const executionLog = Array.isArray(deps.executionLog) ? deps.executionLog : [];
  const isDryRun = job?.type === "sales_tax_dry_run";
  const phase = getPilotPhase(jobContext);
  const liveAllowed = !isDryRun && isLiveEntryEnabled(jobContext);

  executionLog.push({
    step: "sales_tax_flow_started",
    label: "Started Sales Tax desktop flow",
    detail: `${job?.type || "sales_tax"} · ${portalMap.periodLabel} (${portalMap.registrationNo})`,
  });
  pushStatus(
    "progress",
    `Sales Tax ${isDryRun ? "Dry Run" : "Assisted Filing"} started for ${portalMap.periodLabel}.`,
  );

  const windowInstance = await ensureWorkerWindow();
  const readySelector =
    jobContext?.automationConfig?.readiness?.readySelector || "#homeLink";
  const loginUrl =
    jobContext?.automationConfig?.readiness?.loginUrl || "https://iris.fbr.gov.pk/";

  // Ensure session is authenticated before reading IRIS DOM
  if (!windowInstance.webContents.getURL() || windowInstance.webContents.getURL() === "about:blank") {
    await windowInstance.loadURL(loginUrl);
  }

  // Fail-fast on unauthenticated IRIS login screen instead of sitting silent
  // inside waitForIrisLogin for 5 minutes without writing logs or pausing.
  const loginScreenVisible = await detectUnauthenticatedLoginScreen(windowInstance, deps);
  if (loginScreenVisible) {
    const currentUrl =
      typeof windowInstance.webContents.getURL === "function"
        ? windowInstance.webContents.getURL()
        : loginUrl;
    executionLog.push({
      step: "fbr_login_required",
      label: "FBR IRIS sign-in screen detected",
      detail: `URL=${currentUrl}; user has not signed into FBR IRIS yet. Paused immediately so user can log in and click Continue.`,
    });
    pushStatus(
      "progress",
      "FBR IRIS sign-in screen is open. Sign in with CNIC/NTN, password, and CAPTCHA inside the Desktop Agent window, then click Continue.",
    );
    return await pauseAndReport({
      job,
      updateLocalJobStatus,
      pause: makePauseOutcome({
        pauseAction: "session_reconnect",
        pauseMessage:
          "You are not signed into FBR IRIS yet. Complete your CNIC/NTN, password, and CAPTCHA inside the Desktop Agent FBR window, then click Continue.",
        analysis: {
          url: currentUrl,
          screen: { hasPasswordPrompt: true },
          str7Check: {
            matched: 0,
            differs: 0,
            notSeen: Array.isArray(portalMap.str7Lines)
              ? portalMap.str7Lines.length
              : 0,
          },
          identity: { registrationMatch: "unverified" },
        },
        executionLog,
      }),
    });
  }

  await confirmIrisReadiness(
    windowInstance,
    { useMockIris: false },
    readySelector,
    executionLog,
  );
  await dismissIrisWelcomePopup(windowInstance);

  // Step 1: Capture read-only live Sales Tax census & save locally
  const census = await tour.captureSalesTaxCensus(windowInstance);
  const censusPath = writeCensusToDisk(job, {
    scope: "SALES_TAX",
    periodLabel: portalMap.periodLabel,
    registrationNo: portalMap.registrationNo,
    census,
  });
  const analysis = tour.analyzeSalesTaxCensus(census, portalMap);

  executionLog.push({
    step: "sales_tax_census_captured",
    label: "Sales Tax portal census captured (read-only)",
    detail: `URL=${analysis.url}; STR7 matched=${analysis.str7Check.matched}, differs=${analysis.str7Check.differs}, notSeen=${analysis.str7Check.notSeen}; census=${censusPath || "local"}`,
  });

  // Step 2: Check auth prompts / blocking dialogs / identity mismatches first
  if (analysis.screen.hasPasswordPrompt) {
    return await pauseAndReport({
      job,
      updateLocalJobStatus,
      pause: makePauseOutcome({
        pauseAction: "password_reset",
        pauseMessage:
          "Please sign into FBR IRIS inside the Desktop Agent window, then click Continue.",
        analysis,
        executionLog,
      }),
    });
  }

  if (analysis.screen.hasOtpOrPin) {
    return await pauseAndReport({
      job,
      updateLocalJobStatus,
      pause: makePauseOutcome({
        pauseAction: "otp_captcha_pin",
        pauseMessage:
          "FBR IRIS requires OTP, CAPTCHA, or PIN verification in the open window.",
        analysis,
        executionLog,
      }),
    });
  }

  const mismatchAcknowledged =
    !isDryRun && hasConfirmation(jobContext, "sales_tax_review_pause");
  if (
    !mismatchAcknowledged &&
    (analysis.identity.registrationMatch === "mismatch" ||
      (!isDryRun && analysis.identity.taxpayerNameMatch === "mismatch"))
  ) {
    const loggedEntity = analysis.identity.portalTaxpayerName
      ? `${analysis.identity.portalTaxpayerName}`
      : "another taxpayer";
    return await pauseAndReport({
      job,
      updateLocalJobStatus,
      pause: makePauseOutcome({
        pauseAction: "sales_tax_review_pause",
        pauseMessage: `Logged-in IRIS account (${loggedEntity}) does not match ${portalMap.registrationNo} (${portalMap.businessName}). Switch to the correct taxpayer in IRIS (or tick confirmation only if testing intentionally) before continuing.`,
        analysis,
        executionLog,
      }),
    });
  }

  // Dry run stops after read-only census + STR-7 readback comparison
  if (isDryRun) {
    if (Array.isArray(analysis.warnings) && analysis.warnings.length > 0) {
      executionLog.push({
        step: "sales_tax_dry_run_notes",
        label: "Dry Run inspection notes",
        detail: analysis.warnings.join(" | "),
      });
    }
    pushStatus(
      "progress",
      `Sales Tax Dry Run checked STR-7 (${analysis.str7Check.matched} matched, ${analysis.str7Check.differs} differs, ${analysis.str7Check.notSeen} not seen).`,
    );
    return {
      paused: false,
      executionLog,
      result: {
        submitted: false,
        dryRun: true,
        periodLabel: portalMap.periodLabel,
        registrationNo: portalMap.registrationNo,
        censusPath,
        analysis,
        annexCounts: {
          annexC: (portalMap.annexC || []).length,
          annexA: (portalMap.annexA || []).length,
          annexB: (portalMap.annexB || []).length,
          annexD: (portalMap.annexD || []).length,
        },
      },
    };
  }

  // Assisted STR-7 Filing phased execution
  if (phase === "start") {
    const plan = planSalesTaxAutofill(portalMap, census);
    const fillResults = [];

    if (liveAllowed && plan.entries.length > 0) {
      for (const entry of plan.entries) {
        const res = await fillVerifiedStr7Input(windowInstance, entry);
        fillResults.push(res);
      }
      executionLog.push({
        step: "sales_tax_autofill",
        label: "STR-7 adjustment fields filled with readback check",
        detail: `${fillResults.filter((r) => r.verified).length}/${fillResults.length} verified`,
      });
    } else {
      executionLog.push({
        step: "sales_tax_autofill_preview",
        label: liveAllowed
          ? "No editable STR-7 adjustment rows needed live write"
          : "Safe preview mode — no portal fields written",
        detail: `Manual review items: ${plan.manualItems.length}`,
      });
    }

    const postFillCensus =
      fillResults.length > 0
        ? await tour.captureSalesTaxCensus(windowInstance)
        : census;
    const postAnalysis = tour.analyzeSalesTaxCensus(postFillCensus, portalMap);

    const annexSummary = `Annex-C (${(portalMap.annexC || []).length}), Annex-A (${(portalMap.annexA || []).length}), Annex-B (${(portalMap.annexB || []).length}), Annex-D (${(portalMap.annexD || []).length})`;
    return await pauseAndReport({
      job,
      updateLocalJobStatus,
      pause: makePauseOutcome({
        pauseAction: "sales_tax_review_pause",
        pauseMessage: `Open STR-7 for ${portalMap.periodLabel} in IRIS, import/verify ${annexSummary}, check Line 37 balance payable (Rs ${Math.round((portalMap.totals?.balancePayablePaisa || 0) / 100).toLocaleString("en-US")}), then tick confirmation and click Continue.`,
        analysis: postAnalysis,
        executionLog,
        extra: {
          liveAllowed,
          fillResults,
          manualItems: plan.manualItems,
        },
      }),
    });
  }

  if (phase === "after_sales_tax_review_pause") {
    const payablePaisa = Number(portalMap.totals?.balancePayablePaisa || 0);
    if (payablePaisa > 0 && !hasConfirmation(jobContext, "payment_psid")) {
      const payableRupees = Math.round(payablePaisa / 100);
      return await pauseAndReport({
        job,
        updateLocalJobStatus,
        pause: makePauseOutcome({
          pauseAction: "payment_psid",
          pauseMessage: `Balance sales tax payable is Rs ${payableRupees.toLocaleString("en-US")}. Generate and pay the PSID/CPR challan in FBR IRIS, then click Continue.`,
          analysis,
          executionLog,
        }),
      });
    }
    return await pauseAndReport({
      job,
      updateLocalJobStatus,
      pause: makePauseOutcome({
        pauseAction: "final_submit_confirmation",
        pauseMessage:
          "Ready for final review. Confirm on the TaxRocket web screen only after you verify the final STR-7 totals inside IRIS.",
        analysis,
        executionLog,
      }),
    });
  }

  if (phase === "after_payment_psid") {
    return await pauseAndReport({
      job,
      updateLocalJobStatus,
      pause: makePauseOutcome({
        pauseAction: "final_submit_confirmation",
        pauseMessage:
          "Payment step acknowledged. Review the final STR-7 summary in IRIS and confirm on TaxRocket to finish submission.",
        analysis,
        executionLog,
      }),
    });
  }

  if (phase === "after_final_submit_confirmation") {
    if (!hasConfirmation(jobContext, "final_submit_confirmation")) {
      throw new Error(
        "Refusing final submission phase without explicit user confirmation.",
      );
    }
    // Check live IRIS screen: never fabricate `submitted: true` unless IRIS
    // itself displays submission confirmation & reference number!
    const finalCensus = await tour.captureSalesTaxCensus(windowInstance);
    const finalAnalysis = tour.analyzeSalesTaxCensus(finalCensus, portalMap);

    return {
      paused: false,
      executionLog: [
        ...executionLog,
        {
          step: "sales_tax_final_verification",
          label: finalAnalysis.screen.hasSubmittedBanner
            ? "IRIS submission confirmed on screen"
            : "Final IRIS check complete (press Submit inside IRIS if still pending)",
          detail: finalAnalysis.fbrReferenceNo
            ? `Reference=${finalAnalysis.fbrReferenceNo}`
            : `URL=${finalAnalysis.url}`,
        },
      ],
      result: {
        submitted: Boolean(finalAnalysis.screen.hasSubmittedBanner),
        fbrReferenceNo: finalAnalysis.fbrReferenceNo,
        dryRun: false,
        periodLabel: portalMap.periodLabel,
        registrationNo: portalMap.registrationNo,
        analysis: finalAnalysis,
      },
    };
  }

  throw new Error(`Unsupported Sales Tax pilot phase: ${phase}`);
}

async function pauseAndReport({ job, updateLocalJobStatus, pause }) {
  await updateLocalJobStatus(job.id, "awaiting_user_action", {
    pauseAction: pause.pauseAction,
    pauseMessage: pause.pauseMessage,
    result: pause.result,
    executionLog: pause.executionLog,
  });
  return pause;
}

module.exports = {
  SALES_TAX_ADJUSTMENT_LINE_MAP,
  getPilotPhase,
  hasConfirmation,
  isLiveEntryEnabled,
  planSalesTaxAutofill,
  runSalesTaxDesktopFlow,
};
