"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");
const { JSDOM } = require("jsdom");

const dividendEntry = require("../tr-filing-agent/iris-dividend-entry.js");
const driver = require("../tr-filing-agent/iris-tax-deduction-driver.js");
const navigation = require("../tr-filing-agent/iris-navigation.js");

const WHT_HTML_PATH = "/home/user/uploads/dec-WHT_IRIS_2.0.html";

const cashField = () => ({
  key: "64030055:dividendFinalTax",
  regime: "final",
  irisCode: "64030055",
  label: "Dividend u/s 150 @15%",
  panelTitle: "Final Tax",
  pickerTitle: "Add Final Tax",
  headerRowId: "999919",
  headers: ["Taxable Amount", "Tax Deducted", "Tax Chargeable"],
  cells: "EED",
  values: [
    { columnIndex: 0, column: "Taxable Amount", value: "100000" },
    { columnIndex: 1, column: "Tax Deducted", value: "15000" },
  ],
});

const bonusField = () => ({
  key: "64151351:bonusSharesFinalTax",
  regime: "final",
  irisCode: "64151351",
  label: "Bonus shares issued by companies u/s 236Z",
  panelTitle: "Final Tax",
  pickerTitle: "Add Final Tax",
  headerRowId: "64000101",
  headers: ["Taxable Amount", "Tax Deducted", "Tax Chargeable"],
  cells: "EED",
  values: [
    { columnIndex: 0, column: "Taxable Amount", value: "50000" },
    { columnIndex: 1, column: "Tax Deducted", value: "5000" },
  ],
});

function makeBonusSnapshot({ mode = "A", mixed = false } = {}) {
  const taxPaidInBank = mode === "B";
  const cashGross = mixed ? 100000 : 0;
  const cashTax = mixed ? 15000 : 0;
  const bonusGross = 50000;
  const bonusTax = 5000;
  const totalGross = cashGross + bonusGross;
  const investmentAmount = taxPaidInBank ? bonusGross : bonusGross - bonusTax;

  const wealthFields = [
    ...(mixed
      ? [
          {
            sourceGroup: "wealthFields",
            irisCode: "7098",
            rowDescriptionIncludes: "Income tax deducted u/s 150",
            value: String(cashTax),
          },
        ]
      : []),
    {
      sourceGroup: "wealthFields",
      irisCode: "7034",
      rowDescriptionIncludes: "Bonus shares issued u/s 236Z",
      value: String(bonusGross),
    },
    {
      sourceGroup: "wealthFields",
      irisCode: "7098",
      rowDescriptionIncludes: "Income tax deducted u/s 236Z",
      value: String(bonusTax),
    },
    {
      sourceGroup: "wealthFields",
      irisCode: "7006",
      rowDescriptionIncludes: "ACME (236Z Bonus)",
      investmentTitle: "ACME (236Z Bonus)",
      investmentContents: "100 bonus shares ACME",
      value: String(investmentAmount),
    },
    ...(taxPaidInBank
      ? []
      : []),
  ];

  return {
    filing: { taxYear: 2026, filerType: "myself", incomeSources: ["dividend"] },
    portalFieldMap: wealthFields,
    otherSources: {
      ...(mixed
        ? {
            taxDeductions: {
              version: "dividend-final-tax-v1",
              agentFields: [cashField()],
              evidenceFingerprint: "fp-bonus-1",
              wealth: {
                finalTaxIncome: { irisCode: "7033", expected: cashGross, readOnly: true },
                taxOutflow: { irisCode: "7098", section: "150", amount: cashTax },
                netBankCredits: cashGross - cashTax,
              },
            },
          }
        : {}),
      bonusShares: {
        version: "bonus-shares-final-tax-v1",
        agentFields: [bonusField()],
        evidenceFingerprint: "fp-bonus-1",
        wealth: {
          finalTaxIncome: { irisCode: "7033", expected: cashGross, readOnly: true },
          inflowAdjustment: { irisCode: "7034", description: "Bonus shares issued u/s 236Z", amount: bonusGross },
          taxOutflow: { irisCode: "7098", section: "236Z", amount: bonusTax },
          taxPaidInBank,
          investments: [
            {
              companyName: "ACME",
              investmentTitle: "ACME (236Z Bonus)",
              investmentContents: "100 bonus shares ACME",
              amount: investmentAmount,
            },
          ],
          totalInvestmentAmount: investmentAmount,
        },
      },
    },
  };
}

function attachVisualJsdomShims(window) {
  window.Element.prototype.getClientRects = () => [{ width: 10, height: 10 }];
  window.Element.prototype.getBoundingClientRect = () => ({
    width: 100,
    height: 30,
    top: 10,
    left: 10,
    right: 110,
    bottom: 40,
  });
  const origGetComputedStyle = window.getComputedStyle.bind(window);
  window.getComputedStyle = (el) => {
    const cs = origGetComputedStyle(el);
    return new Proxy(cs, {
      get(target, prop) {
        if (prop === "opacity") return target.opacity || "1";
        if (prop === "visibility") return target.visibility || "visible";
        if (prop === "display") return target.display || "block";
        return typeof target[prop] === "function" ? target[prop].bind(target) : target[prop];
      },
    });
  };
  Object.defineProperty(window.HTMLElement.prototype, "offsetParent", {
    get() {
      return this.parentElement;
    },
  });
  Object.defineProperty(window.HTMLElement.prototype, "innerText", {
    get() {
      return this.textContent;
    },
  });
  window.Element.prototype.scrollIntoView = () => {};
}

test("getDividendPacketRoute validates Mode A, Mode B, Mixed, multi-issuer, and fails closed on drift", () => {
  const modeA = dividendEntry.getDividendPacketRoute(makeBonusSnapshot({ mode: "A", mixed: false }));
  assert.equal(modeA.active, true, modeA.reason);
  assert.equal(modeA.reason, "verified_bonus_shares");
  assert.equal(modeA.agentFields.length, 0);
  assert.equal(modeA.bonusSharesFields.length, 1);

  const modeB = dividendEntry.getDividendPacketRoute(makeBonusSnapshot({ mode: "B", mixed: false }));
  assert.equal(modeB.active, true, modeB.reason);

  const mixed = dividendEntry.getDividendPacketRoute(makeBonusSnapshot({ mode: "A", mixed: true }));
  assert.equal(mixed.active, true, mixed.reason);
  assert.equal(mixed.reason, "verified_dividend_and_bonus_shares");
  assert.equal(mixed.agentFields.length, 1);
  assert.equal(mixed.bonusSharesFields.length, 1);

  const mutations = [
    (s) => s.filing.incomeSources.push("salary"),
    (s) => (s.filing.taxYear = 2025),
    (s) => (s.otherSources.bonusShares.version = "stale"),
    (s) => (s.otherSources.bonusShares.evidenceFingerprint = "different"),
    (s) => (s.otherSources.bonusShares.agentFields[0].headerRowId = "999919"),
    (s) => (s.otherSources.bonusShares.agentFields[0].irisCode = "64030055"),
    (s) => (s.otherSources.bonusShares.agentFields[0].values[1].value = "50000"),
    (s) => s.portalFieldMap.push({ sourceGroup: "wealthFields", irisCode: "7052", value: "5000" }),
    (s) => {
      s.portalFieldMap = s.portalFieldMap.filter((f) => f.irisCode !== "7034");
    },
    (s) => {
      s.portalFieldMap.find((f) => f.irisCode === "7034").value = "1";
    },
    (s) => {
      s.portalFieldMap = s.portalFieldMap.filter((f) => f.irisCode !== "7006");
    },
    (s) => {
      s.portalFieldMap.find((f) => f.irisCode === "7098" && f.rowDescriptionIncludes.includes("236Z")).value = "1";
    },
  ];
  for (const mutate of mutations) {
    const s = makeBonusSnapshot({ mode: "B", mixed: true });
    mutate(s);
    assert.equal(dividendEntry.getDividendPacketRoute(s).active, false);
  }
});

test("navigation allowlist and real captured WHT HTML probe verify Tax Chargeable / Payments > Withholding Tax", () => {
  assert.equal(navigation.isAllowedTaxDeductionTarget("64151351", "final tax", "withholding"), true);
  assert.equal(navigation.isAllowedTaxDeductionTarget("64000101", "final tax", "withholding"), true);
  assert.equal(navigation.isAllowedTaxDeductionTarget("64030055", "final tax", "withholding"), false);
  assert.equal(navigation.isAllowedTaxDeductionTarget("64220158", "final tax", "withholding"), false);
  assert.equal(navigation.isAllowedTaxDeductionTarget("64151351", "final tax", "other_sources_tax_deductions"), false);
  assert.equal(navigation.isAllowedTaxDeductionTarget("64151351", "final tax", "capital_gain_tax_deductions"), false);

  if (!fs.existsSync(WHT_HTML_PATH)) return;
  const html = fs.readFileSync(WHT_HTML_PATH, "utf8");
  const dom = new JSDOM(html, {
    runScripts: "outside-only",
    pretendToBeVisual: true,
    url: "https://iris.fbr.gov.pk/nitr/workflow",
  });
  attachVisualJsdomShims(dom.window);
  const res = dom.window.eval(`(${navigation.portalProbe.toString()})({ openReturn: true, taxYear: 2026 })`);
  assert.equal(res.document.present, true);
  assert.equal(res.section.id, "withholding");
  assert.equal(res.section.withholdingTaxDeductions.verified, true, JSON.stringify(res.section.withholdingTaxDeductions));
});

test("shipped fillDividendEntries creates and fills #64151351 inside real captured dec-WHT_IRIS_2.0.html DOM", async () => {
  if (!fs.existsSync(WHT_HTML_PATH)) return;
  const html = fs.readFileSync(WHT_HTML_PATH, "utf8");
  const dom = new JSDOM(html, {
    runScripts: "outside-only",
    pretendToBeVisual: true,
    url: "https://iris.fbr.gov.pk/nitr/workflow",
  });
  const { window } = dom;
  attachVisualJsdomShims(window);
  const doc = window.document;

  const clicks = [];
  doc.addEventListener(
    "click",
    (e) => {
      const btn = e.target.closest("button, mat-expansion-panel-header, .title");
      if (btn) clicks.push(btn.textContent.replace(/\s+/g, " ").trim());
    },
    true,
  );

  // Wire the captured Final Tax header row 64000101 `+ Section` button so clicking it opens the real Angular Material picker structure.
  const finalHeader = doc.getElementById("64000101");
  assert.ok(finalHeader, "captured WHT page has 64000101 header row");
  const addBtn = finalHeader.querySelector("button.btn-section-add");
  assert.ok(addBtn, "64000101 has + Section button");
  addBtn.addEventListener("click", () => {
    const overlay = doc.querySelector(".cdk-overlay-container") || doc.body;
    const dlg = doc.createElement("mat-dialog-container");
    dlg.setAttribute("role", "dialog");
    dlg.innerHTML =
      '<app-add-amount-code-row>' +
      '<h6 class="mat-mdc-dialog-title dialog-title"><span class="left v-padding-top-5">Add Final Tax</span></h6>' +
      '<mat-dialog-content>' +
      '<input placeholder="Search Amount Code/Description" type="text"/>' +
      '<div class="source-card mb-2"><div class="checkbox-container"><mat-checkbox class="mat-mdc-checkbox"><input class="mdc-checkbox__native-control" type="checkbox"/></mat-checkbox></div><div class="ms-3"><p class="mb-0">Bonus shares issued by companies u/s 236Z</p></div></div>' +
      '</mat-dialog-content>' +
      '<mat-dialog-actions><button class="btn" type="button" disabled>ADD</button><button class="btn" type="button">Cancel</button></mat-dialog-actions>' +
      '</app-add-amount-code-row>';
    overlay.appendChild(dlg);
    const cb = dlg.querySelector('input[type="checkbox"]');
    const [dlgAdd, dlgCancel] = dlg.querySelectorAll("mat-dialog-actions button");
    cb.addEventListener("change", () => {
      dlgAdd.disabled = !cb.checked;
    });
    dlgAdd.addEventListener("click", () => {
      const body = finalHeader.closest(".mat-expansion-panel-body") || finalHeader.parentElement;
      const newRow = doc.createElement("div");
      newRow.className = "dataRow row tableRows v-padding-5";
      newRow.id = "64151351";
      newRow.innerHTML =
        '<div class="col-lg-5"><div class="font-14 h-padding-20"><span class="row-description-text">Bonus shares issued by companies u/s 236Z</span></div></div>' +
        '<div class="col-lg-1"><span class="data-first-child font-14">64151351</span></div>' +
        '<div class="col-lg-5 columns-parent h-padding-0">' +
        '<div class="left h-padding-0 data-middle-child-wapper"><input class="data-middle-child form-control text-right amount-cell-input" type="text"/></div>' +
        '<div class="left h-padding-0 data-middle-child-wapper"><input class="data-middle-child form-control text-right amount-cell-input" type="text"/></div>' +
        '<div class="left h-padding-0 data-middle-child-wapper"><input class="data-middle-child form-control text-right amount-cell-input" type="text" disabled/></div>' +
        '</div>';
      body.appendChild(newRow);
      dlg.remove();
    });
    dlgCancel.addEventListener("click", () => dlg.remove());
  });

  const frame = {
    url: "https://iris.fbr.gov.pk/nitr/workflow",
    executeJavaScript: async (code) => window.eval(code),
  };
  const win = {
    webContents: {
      mainFrame: { framesInSubtree: [frame] },
      getURL: () => frame.url,
    },
  };

  const route = dividendEntry.getDividendPacketRoute(makeBonusSnapshot({ mode: "A", mixed: false }));
  const outcome = await dividendEntry.fillDividendEntries(win, route, {
    mode: "live",
    verifyDocument: async () => ({ ok: true, status: "document_verified" }),
    attempts: 4,
    intervalMs: 1,
    settleMs: 0,
    sleep: () => Promise.resolve(),
  });

  assert.equal(outcome.ok, true, JSON.stringify(outcome));
  assert.equal(outcome.results.length, 2);
  assert.ok(
    outcome.results.every(
      (r) =>
        r.status === "filled" &&
        r.sectionId === "withholding" &&
        r.censusView === "Tax Chargeable / Payments > Withholding Tax",
    ),
    JSON.stringify(outcome.results),
  );
  const row = doc.getElementById("64151351");
  const inputs = [...row.querySelectorAll("input")];
  assert.equal(inputs[0].value.replace(/[\s,]/g, ""), "50000");
  assert.equal(inputs[1].value.replace(/[\s,]/g, ""), "5000");
  assert.equal(clicks.some((c) => /Save|Submit|Calculate|Delete/i.test(c)), false);
});

test("main.js gates bonusShares envelopes pre-window and wires withholding + bonusShares views", () => {
  const source = fs.readFileSync(path.join(__dirname, "../tr-filing-agent/main.js"), "utf8");
  const ast = ts.createSourceFile("main.js", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);

  for (const name of ["runLocalIrisNavigationCheck", "runRealIrisAutofill"]) {
    const fn = ast.statements.find((node) => ts.isFunctionDeclaration(node) && node.name?.text === name).getText(ast);
    assert.ok(fn.includes("snapshot?.otherSources?.bonusShares"), `${name} checks bonusShares`);
    let windows = 0;
    const context = vm.createContext({
      console,
      Date,
      Promise,
      assertNavigatorBuild: () => {},
      pensionEntryHold: () => null,
      getServicesPacketRoute: () => ({ incomeSources: ["dividend"] }),
      irisDividendEntry: dividendEntry,
      ensureWorkerWindow: async () => {
        windows++;
        throw new Error("worker must not open");
      },
    });
    vm.runInContext(fn, context);
    const bad = makeBonusSnapshot({ mode: "B", mixed: false });
    bad.portalFieldMap.push({ sourceGroup: "wealthFields", irisCode: "7052", value: "5000" });
    return Promise.resolve(context[name]({ filingPacket: { snapshot: bad } }, { id: "job-1" }, "live")).then((out) => {
      assert.equal(out.paused, true);
      assert.equal(windows, 0);
      assert.match(out.pauseMessage, /Dividend packet refused/);
    });
  }
});

test("main.js runLocalIrisNavigationCheck & runRealIrisAutofill both pass synchronous refusal + section/census wiring checks", async () => {
  const source = fs.readFileSync(path.join(__dirname, "../tr-filing-agent/main.js"), "utf8");
  const ast = ts.createSourceFile("main.js", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  for (const name of ["runLocalIrisNavigationCheck", "runRealIrisAutofill"]) {
    const fn = ast.statements.find((node) => ts.isFunctionDeclaration(node) && node.name?.text === name).getText(ast);
    let windows = 0;
    const context = vm.createContext({
      console,
      Date,
      Promise,
      assertNavigatorBuild: () => {},
      pensionEntryHold: () => null,
      getServicesPacketRoute: () => ({ incomeSources: ["dividend"] }),
      irisDividendEntry: dividendEntry,
      ensureWorkerWindow: async () => {
        windows++;
        throw new Error("worker must not open");
      },
    });
    vm.runInContext(fn, context);
    const bad = makeBonusSnapshot({ mode: "A", mixed: false });
    delete bad.otherSources;
    const out = await context[name]({ filingPacket: { snapshot: bad } }, { id: "job-2" }, "live");
    assert.equal(out.paused, true);
    assert.equal(windows, 0);
    assert.match(out.pauseMessage, /Dividend packet refused/);
  }
  assert.ok(source.includes('dividendRoute?.bonusSharesFields?.length ? ["withholding"] : []'));
  assert.ok(source.includes('dividendRoute.bonusSharesFields?.length ? ["Tax Chargeable / Payments > Withholding Tax"] : []'));
  assert.ok(source.includes("const dividendVerifiedInIris = Boolean("));
  assert.ok(source.includes("dividendRoute?.bonusSharesWealth?.finalTaxIncome?.expected"));
  assert.ok(source.includes("readDividendWealthTotals"));
  assert.equal(source.includes("dividendBonusReconciliationField"), false);
  assert.equal(source.includes("bonus_shares_reconcile_7033"), false);
  assert.ok(source.includes("previousReturnCompletionPending || bankProfitCompletionPending || dividendCompletionPending || capitalGainCompletionPending"));
});
