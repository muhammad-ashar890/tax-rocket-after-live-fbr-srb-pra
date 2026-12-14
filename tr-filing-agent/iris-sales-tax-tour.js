"use strict";
/**
 * Read-only FBR IRIS Sales Tax (STR-7 & Annex-C/A/B/D) portal census & DOM
 * verification helpers.
 *
 * Strictly read-only: captures visible tabs, Annex tables, STR-7 lines
 * (1..37 / 100101..100406), Excel DSI/DPI import controls, identity/period
 * banners, and open dialogs without clicking Save, Calculate, Create PSID,
 * or Submit.
 */

const BUILD_TAG = "sales-tax-fbr-20261123a";

const STR7_KNOWN_CODES = Object.freeze([
  // Credits (1..8) — legacy + S.R.O. 2271(I)/2026
  "100101", "100117", "100102", "100103", "100104", "100105",
  "100106", "100107", "100108", "100109", "100111", "100112", "100113",
  "100114", "100115",
  // Debits (9..23c) — legacy (100201..203) + S.R.O. 2271(I)/2026 (100001..006, 12..23c)
  "100001", "100002", "100003", "100006",
  "100201", "100202", "100203", "100205", "100206", "100208", "100209",
  "100210", "100211", "100213", "100214", "100217", "100218", "100219",
  "100221", "100222", "100223", "100227", "100228", "100229",
  // Payable / Refundable (24..38)
  "100301", "100302", "100303", "100304", "100305", "100306", "100309", "100310",
  "100401", "100402", "100403", "100404", "100405", "100406", "100407", "100408",
  "100417", "100418",
  // Head-wise Payable (S.R.O. 2271(I)/2026)
  "100501", "100502", "100503", "100504", "100505", "100506", "100508", "100509",
]);

const STR7_CODE_ALIASES = Object.freeze({
  "100201": ["100201", "100001"],
  "100202": ["100202", "100002"],
  "100203": ["100203", "100003"],
  "100006": ["100006", "100206"],
});

function normalizeLabel(value) {
  return String(value == null ? "" : value)
    .replace(/\s+/g, " ")
    .trim();
}

function digitsOnly(value) {
  return String(value == null ? "" : value).replace(/\D/g, "");
}

function parseNumericDisplay(raw) {
  if (raw === null || raw === undefined) return null;
  const cleaned = String(raw).replace(/[, \u00A0PKRRs]/gi, "").trim();
  if (!cleaned || !/^-?\d+(\.\d+)?$/.test(cleaned)) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? Math.round(num) : null;
}

/**
 * In-page probe executed inside the Electron worker window.
 * Inspects the active frame for Sales Tax tabs, STR-7 rows, Annex tables,
 * DSI/DPI upload inputs, identity/period text, and dialogs.
 */
function salesTaxCensusProbe() {
  const MAX_ROWS = 400;
  const normalize = (s) =>
    String(s == null ? "" : s)
      .replace(/\s+/g, " ")
      .trim();

  const docs = [];
  const visitDoc = (doc) => {
    if (!doc || docs.includes(doc)) return;
    docs.push(doc);
    const frames = Array.from(doc.querySelectorAll("iframe, frame"));
    for (const f of frames) {
      try {
        if (f.contentDocument) visitDoc(f.contentDocument);
      } catch {
        // Cross-origin frame; skip safely
      }
    }
  };
  visitDoc(document);

  const qAll = (selector) => {
    const out = [];
    for (const d of docs) {
      try {
        out.push(...Array.from(d.querySelectorAll(selector)));
      } catch {
        // Ignore broken subdocument
      }
    }
    return out;
  };

  const visible = (el) => {
    if (!el || el.closest('[hidden], [inert], [aria-hidden="true"]')) return false;
    const r = el.getBoundingClientRect();
    const view = el.ownerDocument?.defaultView || window;
    const s = view.getComputedStyle(el);
    return (
      r.width > 0 &&
      r.height > 0 &&
      s.display !== "none" &&
      s.visibility !== "hidden" &&
      (s.opacity === "" || Number(s.opacity) !== 0)
    );
  };

  const dialogs = qAll(
    'mat-dialog-container, [role="dialog"], [aria-modal="true"], .modal.show, .ui-dialog:not([style*="display: none"])',
  )
    .filter(visible)
    .slice(0, 8)
    .map((el) => normalize(el.textContent || "").slice(0, 400));

  const busy = qAll(
    '[aria-busy="true"], app-global-loader [role="progressbar"], .loading-overlay, .ui-blockui',
  ).some(visible);

  const navCandidates = qAll(
    'a, button, [role="tab"], .nav-link, .mat-tab-label, .custom-tabs .title, li.ui-menuitem',
  )
    .filter(visible)
    .map((el) => ({
      tag: el.tagName.toLowerCase(),
      label: normalize(el.textContent || "").slice(0, 120),
      id: el.id || null,
      classes: String(el.className || "").slice(0, 120),
      active:
        el.classList.contains("active") ||
        el.getAttribute("aria-selected") === "true",
    }))
    .filter((item) => item.label.length > 0 && item.label.length <= 100);

  const salesTaxTabs = navCandidates.filter((item) =>
    /sales\s*tax|str-?7|annex[\s-]*(a|b|c|d|f|h)|declaration|payment|psid|cpr|import\s*excel|upload/i.test(
      item.label,
    ),
  );

  const fileInputs = qAll('input[type="file"]').map(
    (input) => {
      const containerText = normalize(
        (input.closest("div, form, td, section") || input.parentElement)?.textContent || "",
      ).slice(0, 180);
      return {
        id: input.id || null,
        name: input.name || null,
        accept: input.getAttribute("accept") || null,
        disabled: Boolean(input.disabled),
        contextLabel: containerText,
      };
    },
  );

  const tableRows = [];
  const rowEls = qAll("tr").slice(0, MAX_ROWS);
  for (const tr of rowEls) {
    if (!visible(tr)) continue;
    const cells = Array.from(tr.querySelectorAll("th, td"));
    if (cells.length === 0) continue;
    const texts = cells.map((c) => normalize(c.textContent || "").slice(0, 140));
    const inputs = cells.map((c) => {
      const inp = c.querySelector("input, select, textarea");
      if (!inp) return null;
      return {
        tag: inp.tagName.toLowerCase(),
        type: inp.getAttribute("type") || "text",
        id: inp.id || null,
        name: inp.getAttribute("name") || null,
        formControlName: inp.getAttribute("formcontrolname") || null,
        dataCode: inp.getAttribute("data-code") || null,
        value: "value" in inp ? String(inp.value ?? "") : "",
        disabled: Boolean(inp.disabled || inp.readOnly),
      };
    });
    if (texts.some(Boolean) || inputs.some(Boolean)) {
      tableRows.push({
        cells: texts,
        inputs,
        rowId: tr.id || null,
        dataCode: tr.getAttribute("data-code") || null,
      });
    }
  }

  const standaloneInputs = qAll("input:not([type=hidden]):not([type=file]), select")
    .filter(visible)
    .slice(0, 200)
    .map((inp) => ({
      id: inp.id || null,
      name: inp.getAttribute("name") || null,
      formControlName: inp.getAttribute("formcontrolname") || null,
      dataCode: inp.getAttribute("data-code") || null,
      ariaLabel: inp.getAttribute("aria-label") || null,
      placeholder: inp.getAttribute("placeholder") || null,
      value: "value" in inp ? String(inp.value ?? "") : "",
      disabled: Boolean(inp.disabled || inp.readOnly),
    }));

  const bodySnippet = docs
    .map((d) => normalize(d.body?.innerText || ""))
    .filter(Boolean)
    .join(" | ")
    .slice(0, 6000);

  return {
    url: String(window.location?.href || ""),
    title: String(document.title || ""),
    capturedAt: new Date().toISOString(),
    busy,
    dialogs,
    salesTaxTabs,
    fileInputs,
    tableRows,
    standaloneInputs,
    bodySnippet,
  };
}

function classifySalesTaxPortalScreen(census) {
  const url = String(census?.url || "").toLowerCase();
  const text = String(census?.bodySnippet || "").toLowerCase();
  const tabs = Array.isArray(census?.salesTaxTabs) ? census.salesTaxTabs : [];

  const hasOtpOrPin =
    /enter\s*(otp|pin)|verification\s*code|captcha|one[\s-]time\s*password/i.test(
      `${text} ${(census?.dialogs || []).join(" ")}`,
    );
  const hasPasswordPrompt =
    /forgot\s*password|change\s*password|password\s*expired|login/i.test(url) ||
    (/password/i.test(text) && /sign\s*in|login/i.test(text));
  const hasSubmittedBanner =
    /return\s+(has\s+been\s+)?submitted|successfully\s+submitted|submission\s+no|acknowledgement/i.test(
      text,
    );

  const annexTabsFound = [];
  for (const label of [
    "Annex-C",
    "Annex-A",
    "Annex-B",
    "Annex-D",
    "Annex-F",
    "Annex-H",
    "Annex-H1",
    "Annex-I",
    "Annex-G",
    "Annex-L",
  ]) {
    const re = new RegExp(`${label.replace("-", "[\\s-]*")}(?![A-Za-z0-9])`, "i");
    if (tabs.some((t) => re.test(t.label)) || re.test(text)) {
      annexTabsFound.push(label);
    }
  }

  const hasStr7CodesOrLines =
    /str[\s-]*7|100101|100001|100201|100406|balance\s*payable/i.test(text) ||
    annexTabsFound.length > 0 ||
    tabs.some((t) => /str[\s-]*7|annex[\s-]*[acbd]|summary/i.test(t.label));

  const isDashboard =
    /\/dashboard(?:[?#]|$)/i.test(url) && !hasStr7CodesOrLines;

  const hasStr7Screen =
    !isDashboard &&
    (hasStr7CodesOrLines ||
      (/sales\s*tax\s*return/i.test(text) &&
        !/file your sales tax return/i.test(text)));

  return {
    hasOtpOrPin,
    hasPasswordPrompt,
    hasSubmittedBanner,
    isDashboard,
    hasStr7Screen,
    annexTabsFound,
    dsiUploadDetected: (census?.fileInputs || []).some((f) =>
      /dsi|sales|annex[\s-]*c/i.test(`${f.id || ""} ${f.name || ""} ${f.contextLabel || ""}`),
    ),
    dpiUploadDetected: (census?.fileInputs || []).some((f) =>
      /dpi|purchase|annex[\s-]*a/i.test(`${f.id || ""} ${f.name || ""} ${f.contextLabel || ""}`),
    ),
  };
}

function significantNameTokens(name) {
  const stopWords = new Set([
    "pvt",
    "private",
    "ltd",
    "limited",
    "co",
    "company",
    "llp",
    "inc",
    "traders",
    "enterprises",
    "services",
    "solutions",
    "and",
    "the",
    "of",
  ]);
  return String(name || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !stopWords.has(w));
}

function detectIdentityAndPeriodInCensus(census, portalMap) {
  const haystack = `${census?.bodySnippet || ""} ${(census?.standaloneInputs || [])
    .map((i) => i.value)
    .join(" ")}`;
  const normalizedHaystackDigits = digitsOnly(haystack);
  const expectedRegDigits = digitsOnly(portalMap?.registrationNo || "");
  const expectedShortNtn =
    expectedRegDigits.length >= 7 ? expectedRegDigits.slice(0, 7) : expectedRegDigits;

  let registrationMatch = "not_seen";
  if (expectedRegDigits) {
    if (
      normalizedHaystackDigits.includes(expectedRegDigits) ||
      (expectedShortNtn.length >= 7 && normalizedHaystackDigits.includes(expectedShortNtn))
    ) {
      registrationMatch = "matched";
    } else {
      const seenRegMatch = haystack.match(/(?:STRN|NTN|Registration\s*No\.?)[:\s-]*([0-9-]{7,15})/i);
      if (seenRegMatch) {
        const seenDigits = digitsOnly(seenRegMatch[1]);
        if (seenDigits && seenDigits !== expectedRegDigits && !expectedRegDigits.startsWith(seenDigits)) {
          registrationMatch = "mismatch";
        }
      }
    }
  }

  // IRIS 2.0 renders the logged-in account name right after `person_pin` icon text
  const nameMatch = String(census?.bodySnippet || "").match(
    /(?:person_pin\s*(?:arrow_drop_down)?|account_circle)\s+([A-Z0-9][A-Z0-9\s.,&()\/-]{2,90}?)(?:\s+notifications|\s+logout|$)/i,
  );
  const portalTaxpayerName = nameMatch ? normalizeLabel(nameMatch[1]) : null;
  let taxpayerNameMatch = "not_seen";
  if (portalTaxpayerName && portalMap?.businessName) {
    const portalTokens = significantNameTokens(portalTaxpayerName);
    const expectedTokens = significantNameTokens(portalMap.businessName);
    if (portalTokens.length > 0 && expectedTokens.length > 0) {
      const overlap = portalTokens.some((t) => expectedTokens.includes(t));
      taxpayerNameMatch = overlap ? "matched" : "mismatch";
    }
  }

  const year = portalMap?.period?.year;
  const month = portalMap?.period?.month;
  let periodMatch = "not_seen";
  if (year && month) {
    const mm = String(month).padStart(2, "0");
    const periodLabel = String(portalMap?.periodLabel || "");
    const monthName = periodLabel.split(" ")[0] || "";
    const patterns = [
      new RegExp(`${mm}[/-]${year}`),
      new RegExp(`${year}[/-]${mm}`),
      ...(monthName ? [new RegExp(`${monthName}\\s+${year}`, "i")] : []),
    ];
    if (patterns.some((p) => p.test(haystack))) {
      periodMatch = "matched";
    }
  }

  return {
    registrationMatch,
    periodMatch,
    portalTaxpayerName,
    taxpayerNameMatch,
  };
}

/**
 * Matches STR-7 lines from `portalMap.str7Lines` against rows captured in the
 * IRIS DOM census and computes a readback comparison report.
 */
function verifyStr7Readback(census, portalMap) {
  const rows = Array.isArray(census?.tableRows) ? census.tableRows : [];
  const expectedLines = Array.isArray(portalMap?.str7Lines) ? portalMap.str7Lines : [];
  const results = [];

  for (const line of expectedLines) {
    const expectedAmount =
      line.salesTaxRupees !== null && line.salesTaxRupees !== undefined
        ? Math.round(line.salesTaxRupees)
        : line.taxableValueRupees !== null && line.taxableValueRupees !== undefined
          ? Math.round(line.taxableValueRupees)
          : null;
    if (expectedAmount === null) continue;

    const code = line.irisCode ? String(line.irisCode) : null;
    const candidateCodes = code ? (STR7_CODE_ALIASES[code] || [code]) : [];
    const sr = String(line.sr);

    const matchedRow = rows.find((row) => {
      const rowCode = normalizeLabel(row.dataCode || "");
      if (candidateCodes.some((c) => rowCode === c)) return true;
      const cell0 = normalizeLabel(row.cells?.[0] || "");
      const joined = row.cells.map(normalizeLabel).join(" | ");
      if (candidateCodes.some((c) => joined.includes(c))) return true;
      if (cell0 === sr || cell0 === `${sr}.`) return true;
      return false;
    });

    if (!matchedRow) {
      results.push({
        sr,
        irisCode: code,
        description: line.description,
        expected: expectedAmount,
        iris: null,
        status: "not_seen",
        editable: false,
      });
      continue;
    }

    // Extract rightmost numeric value / input value in the matched row
    let irisValue = null;
    let editable = false;
    const inputs = Array.isArray(matchedRow.inputs) ? matchedRow.inputs : [];
    for (let i = inputs.length - 1; i >= 0; i -= 1) {
      const inp = inputs[i];
      if (!inp) continue;
      const parsed = parseNumericDisplay(inp.value);
      if (parsed !== null) {
        irisValue = parsed;
        editable = !inp.disabled;
        break;
      }
    }
    if (irisValue === null) {
      for (let i = matchedRow.cells.length - 1; i >= 0; i -= 1) {
        const parsed = parseNumericDisplay(matchedRow.cells[i]);
        if (parsed !== null) {
          irisValue = parsed;
          break;
        }
      }
    }

    const status =
      irisValue === null
        ? "not_seen"
        : Math.abs(irisValue - expectedAmount) <= 1
          ? "match"
          : "differs";

    results.push({
      sr,
      irisCode: code,
      description: line.description,
      expected: expectedAmount,
      iris: irisValue,
      status,
      editable,
    });
  }

  return {
    available: rows.length > 0,
    matched: results.filter((r) => r.status === "match").length,
    differs: results.filter((r) => r.status === "differs").length,
    notSeen: results.filter((r) => r.status === "not_seen").length,
    rows: results,
  };
}

function analyzeSalesTaxCensus(census, portalMap) {
  const screen = classifySalesTaxPortalScreen(census);
  const identity = detectIdentityAndPeriodInCensus(census, portalMap);
  const str7Check = verifyStr7Readback(census, portalMap);

  const referenceMatch = String(census?.bodySnippet || "").match(
    /(?:Submission\s*No|Reference\s*No|CPR\s*No|Ack(?:nowledgement)?\s*No)[.:\s#-]*([A-Z0-9-]{6,40})/i,
  );

  const warnings = [];
  if (screen.isDashboard) {
    warnings.push(
      "IRIS is on the main Dashboard (/dashboard), not inside an open Sales Tax Return (STR-7). Open 'File Your Sales Tax Return' or a Sales Tax draft inside the Desktop Agent FBR window, then run Dry Run again to verify live STR-7 & Annex tabs.",
    );
  }
  if (identity.taxpayerNameMatch === "mismatch" && identity.portalTaxpayerName) {
    warnings.push(
      `Logged-in IRIS account appears to be ${identity.portalTaxpayerName}, whereas this return is for ${portalMap?.businessName || portalMap?.registrationNo}. Verify you are on the right FBR account before entering figures.`,
    );
  }

  return {
    build: BUILD_TAG,
    url: census?.url || "",
    capturedAt: census?.capturedAt || new Date().toISOString(),
    screen,
    identity,
    str7Check,
    warnings,
    dialogs: Array.isArray(census?.dialogs) ? census.dialogs : [],
    busy: Boolean(census?.busy),
    fbrReferenceNo: referenceMatch ? referenceMatch[1] : null,
  };
}

async function captureSalesTaxCensus(windowInstance) {
  if (!windowInstance || windowInstance.isDestroyed()) {
    throw new Error("FBR portal window is closed.");
  }
  const census = await windowInstance.webContents.executeJavaScript(
    `(${salesTaxCensusProbe.toString()})()`,
  );
  return census || null;
}

module.exports = {
  BUILD_TAG,
  STR7_KNOWN_CODES,
  normalizeLabel,
  digitsOnly,
  parseNumericDisplay,
  salesTaxCensusProbe,
  classifySalesTaxPortalScreen,
  detectIdentityAndPeriodInCensus,
  verifyStr7Readback,
  analyzeSalesTaxCensus,
  captureSalesTaxCensus,
};
