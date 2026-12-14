"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const compiled = new Map();
function loadTs(relPath, mocks = {}) {
  const cache = new Map();
  function resolveFile(absolute) {
    if (fs.existsSync(absolute) && fs.statSync(absolute).isFile()) return absolute;
    for (const ext of [".ts", ".tsx", ".js", ".json"]) {
      if (fs.existsSync(absolute + ext) && fs.statSync(absolute + ext).isFile()) {
        return absolute + ext;
      }
    }
    return null;
  }
  function inner(name, parent = root) {
    if (Object.hasOwn(mocks, name)) return mocks[name];
    const absolute = name.startsWith("@/")
      ? path.join(root, name.slice(2))
      : name.startsWith(".")
        ? path.resolve(parent, name)
        : path.isAbsolute(name)
          ? name
          : null;
    if (!absolute) return require(name);
    const file = resolveFile(absolute);
    if (!file) throw new Error(`Cannot resolve ${name} from ${parent}`);
    if (cache.has(file)) return cache.get(file).exports;
    if (file.endsWith(".json")) {
      const mod = { exports: JSON.parse(fs.readFileSync(file, "utf8")) };
      cache.set(file, mod);
      return mod.exports;
    }
    if (file.endsWith(".js")) return require(file);
    let js = compiled.get(file);
    if (!js) {
      js = ts.transpileModule(fs.readFileSync(file, "utf8"), {
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2020,
          esModuleInterop: true,
        },
      }).outputText;
      compiled.set(file, js);
    }
    const mod = { exports: {} };
    cache.set(file, mod);
    vm.runInNewContext(js, {
      module: mod,
      exports: mod.exports,
      require: (dep) => inner(dep, path.dirname(file)),
      __filename: file,
      __dirname: path.dirname(file),
      process,
      Buffer,
      console,
      URL,
      URLSearchParams,
      structuredClone,
      setTimeout,
      clearTimeout,
    });
    return mod.exports;
  }
  return inner(path.join(root, relPath));
}
const originalResolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  if (request.startsWith("@/")) request = path.join(root, request.slice(2));
  return originalResolve.call(this, request, ...rest);
};
require.extensions[".ts"] = function (mod, filename) {
  const source = fs.readFileSync(filename, "utf8");
  mod._compile(
    ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
    }).outputText,
    filename,
  );
};

test("Phase 1: wizard-documents-step enables Save & Approve Map for cgt_statement and use-filing-documents invalidates on edit", () => {
  const stepSource = fs.readFileSync(
    path.join(root, "components/tax/filing/wizard-documents-step.tsx"),
    "utf8",
  );
  const hookSource = fs.readFileSync(
    path.join(root, "components/tax/filing/hooks/use-filing-documents.ts"),
    "utf8",
  );

  assert.match(
    stepSource,
    /isMappableDocument\s*=[\s\S]*?slot\.documentType === "cgt_statement"/,
  );
  assert.match(
    hookSource,
    /documentType === "cgt_statement"[\s\S]*?record\.extractionStatus === "MAPPED"/,
  );
  assert.match(hookSource, /Unsaved Capital Gains statement changes/);
});

test("Phase 2A: portal-row-evidence additively preserves baseline rows and verifies 64220158 EED", () => {
  const { PORTAL_ROW_EVIDENCE } = require(path.join(root, "lib/tax/portal-row-evidence.ts"));
  for (const existing of ["1008", "1009", "7031", "7032", "7033", "64020004", "64020007", "64030055", "64040052"]) {
    assert.ok(PORTAL_ROW_EVIDENCE[existing], `Existing proven row ${existing} must remain`);
  }
  assert.deepEqual(PORTAL_ROW_EVIDENCE["999916"].writeableInputIndexes, []);
  assert.deepEqual(PORTAL_ROW_EVIDENCE["999917"].writeableInputIndexes, []);
  assert.deepEqual(PORTAL_ROW_EVIDENCE["64220050"].writeableInputIndexes, []);
  assert.deepEqual(PORTAL_ROW_EVIDENCE["64220158"].writeableInputIndexes, [0, 1]);
});

test("Phase 2A: capital-gain-portal-map bridges Clone approvedCapitalGainsEvidence without ledger rows", () => {
  const { buildCapitalGainsApprovedEvidence } = require(path.join(
    root,
    "lib/tax/capital-gains-approved-evidence.ts",
  ));
  const {
    buildCapitalGainFinalTaxPlanFromEvidence,
    buildCapitalGainTaxDeductionAgentFields,
  } = require(path.join(root, "lib/tax/capital-gain-portal-map.ts"));
  const { PORTAL_ROW_EVIDENCE } = require(path.join(root, "lib/tax/portal-row-evidence.ts"));

  const built = buildCapitalGainsApprovedEvidence({
    userId: "user-1",
    filingDraftId: "draft-1",
    documentId: "doc-1",
    taxpayerCnic: "4210112345678",
    taxYear: 2026,
    filerType: "myself",
    fields: [
      { label: "Capital Asset Type", value: "TFC debt security" },
      { label: "Asset Description / Scrip", value: "TFC-1" },
      { label: "Date of Acquisition", value: "2020-03-01" },
      { label: "Date of Disposal", value: "2025-09-30" },
      { label: "Cost of Acquisition (PKR)", value: "2000000" },
      { label: "Sale / Transfer Value (PKR)", value: "2400000" },
      { label: "Tax Deducted (PKR)", value: "50000" },
      { label: "Exempt Gain (PKR)", value: "0" },
      { label: "Evidence Reference", value: "page1-line1" },
      { label: "Tax Year", value: 2026 },
      { label: "Currency", value: "PKR" },
      { label: "Taxpayer CNIC", value: "42101-1234567-8" },
    ],
  });
  assert.equal(built.ok, true, built.reason);

  const atlPlan = buildCapitalGainFinalTaxPlanFromEvidence({
    grossGain: built.evidence.plan.incomeSources[0].income,
    taxWithheld: built.evidence.actualWithholdingPaisa / 100,
    filerStatus: "ATL",
    sourceId: "doc-1",
  });
  assert.equal(atlPlan.kind, "rows");
  const fields = buildCapitalGainTaxDeductionAgentFields(atlPlan, PORTAL_ROW_EVIDENCE);
  assert.equal(fields.length, 1);
  assert.equal(fields[0].irisCode, "64220158");
  assert.equal(fields[0].headerRowId, "999916");
  assert.equal(fields[0].cells, "EED");
  assert.deepEqual(
    fields[0].values.map((v) => [v.column, v.value]),
    [
      ["Taxable Amount", "400000"],
      ["Tax Deducted", "50000"],
    ],
  );

  const nonAtlPlan = buildCapitalGainFinalTaxPlanFromEvidence({
    grossGain: 400000,
    taxWithheld: 120000,
    filerStatus: "NON_ATL",
  });
  assert.equal(nonAtlPlan.kind, "gap");
  assert.equal(nonAtlPlan.category, "CAPITAL_GAINS_NON_ATL");
});

test("Phase 3: Electron CG driver stays strictly isolated from Dividend / Bank Profit / Services", () => {
  const nav = require(path.join(root, "tr-filing-agent/iris-navigation.js"));
  const driver = require(path.join(root, "tr-filing-agent/iris-tax-deduction-driver.js"));
  const mainSource = fs.readFileSync(path.join(root, "tr-filing-agent/main.js"), "utf8");

  const mainTag = mainSource.match(/AGENT_BUILD_TAG\s*=\s*"([^"]+)"/)?.[1];
  assert.ok(mainTag);
  assert.equal(nav.BUILD_TAG, mainTag);
  assert.equal(driver.BUILD_TAG, mainTag);

  assert.equal(nav.isAllowedTaxDeductionTarget("64220158", "final tax", "capital_gain_tax_deductions"), true);
  assert.equal(nav.isAllowedTaxDeductionTarget("64220050", "final tax", "capital_gain_tax_deductions"), false);
  assert.equal(nav.isAllowedTaxDeductionTarget("64220158", "final tax", "other_sources_tax_deductions"), false);
  assert.equal(nav.isAllowedTaxDeductionTarget("64220158", "final tax", "business_tax_deduction"), false);
  assert.equal(nav.isAllowedTaxDeductionTarget("64220158", "final tax", "tax_deductions"), false);
});

function cgPacketHarness(overrides = {}) {
  const { buildCapitalGainsApprovedEvidence } = require(path.join(
    root,
    "lib/tax/capital-gains-approved-evidence.ts",
  ));
  const fields = Object.entries({
    "Capital Asset Type": overrides.asset ?? "TFC debt security",
    "Asset Description / Scrip": "TFC-1",
    "Date of Acquisition": "2020-03-01",
    "Date of Disposal": "2025-09-30",
    "Cost of Acquisition (PKR)": overrides.cost ?? "2000000",
    "Sale / Transfer Value (PKR)": overrides.sale ?? "2400000",
    "Tax Deducted (PKR)": overrides.wht ?? "50000",
    "Exempt Gain (PKR)": "0",
    "Evidence Reference": "page1-line1",
    "Tax Year": 2026,
    Currency: "PKR",
    "Taxpayer CNIC": overrides.docCnic ?? "42101-1234567-8",
  }).map(([label, value]) => ({ label, value }));
  const built = buildCapitalGainsApprovedEvidence({
    userId: "owner",
    filingDraftId: "cg-draft",
    documentId: "cgt-doc",
    taxpayerCnic: "4210112345678",
    taxYear: 2026,
    filerType: "myself",
    fields,
  });
  const docExtracted = built.ok
    ? JSON.stringify({ fields, approvedCapitalGainsEvidence: built.evidence })
    : JSON.stringify({ fields });

  const draft = {
    id: "cg-draft",
    userId: "owner",
    taxYear: overrides.taxYear ?? 2026,
    filingType: "INDIVIDUAL",
    filerType: overrides.filerType ?? "myself",
    businessStructure: null,
    residencyStatus: "resident",
    incomeSources: JSON.stringify(overrides.sources ?? ["capital_gains"]),
    readinessChecks: JSON.stringify([]),
    status: "IN_PROGRESS",
    reconciliationStatus: "RECONCILED",
    reconciliationGap: 0,
    reconciliationMethod: "AUTO",
    reconciliationNote: null,
    taxableIncome: 400000,
    taxWithheld: overrides.storedWht ?? Number(overrides.wht ?? "50000"),
    taxPayable: 10000,
    refundDue: 0,
    taxCalculationStatus: "ESTIMATE",
    taxpayerListStatus: overrides.filerStatus ?? "ATL",
    taxpayerListStatusSource: "MANUAL",
    taxpayerListStatusCheckedAt: new Date("2026-10-01T00:00:00Z"),
    taxRuleSetVersion: "ty2026-v1",
    taxCalculationRevision: overrides.calcRevision ?? "rev-1",
    packetApprovalConfirmed: overrides.approved ?? true,
  };
  const docs = overrides.documents ?? [
    {
      id: "cgt-doc",
      documentType: "cgt_statement",
      fileName: "cgt.pdf",
      mimeType: "application/pdf",
      sizeBytes: 1200,
      extractionStatus: overrides.docStatus ?? "MAPPED",
      extractedData: docExtracted,
    },
  ];
  const selections = overrides.selections ?? [
    { source: "capital_gains", subcategory: overrides.subcategory ?? "certain-debt-securities", detailsJson: null },
  ];
  draft.incomeSelections = selections;
  const ledger = overrides.ledgerEntries ?? [
    {
      id: "l-proceeds",
      entryDate: new Date("2025-09-30T00:00:00Z"),
      entryType: "INCOME",
      category: "ASSET_SALE_PROCEEDS",
      description: "TFC redemption",
      amount: 2350000,
      source: "BANK",
      sourceTransactionId: null,
      bankAccountId: "acct-1",
    },
  ];
  const calcLines = overrides.calcLines ?? [
    {
      source: "capital_gains",
      subcategory: "certain-debt-securities",
      taxBase: 400000,
      baseTax: 60000,
      surcharge: 0,
      calculatedTax: 60000,
      detailsJson: JSON.stringify({
        capitalGainsEvidenceFingerprint: built.ok ? built.evidence.fingerprint : "invalid",
        isFinalTax: false,
        appliedRuleIds: ["TY2026-151A-DEBT-SECURITY-GAIN"],
      }),
    },
  ];
  const credits = overrides.credits ?? [];
  const packets = [];
  const prismaMock = {
    user: { findUnique: async () => ({ id: "owner", email: "o@example.com", dateOfBirth: null, cnic: overrides.profileCnic ?? "4210112345678" }) },
    filingDraft: {
      findFirst: async () => draft,
      findUnique: async () => draft,
      update: async ({ data }) => Object.assign(draft, data),
    },
    document: {
      findFirst: async () => null,
      findMany: async ({ where }) => {
        const dt = where?.documentType;
        if (typeof dt === "string") return docs.filter((d) => d.documentType === dt);
        if (dt && Array.isArray(dt.in)) return docs.filter((d) => dt.in.includes(d.documentType));
        return docs;
      },
    },
    ledgerEntry: { findMany: async () => ledger },
    filingPacket: {
      findFirst: async () => packets.at(-1) ?? null,
      create: async ({ data }) => {
        const created = { id: `pkt-${packets.length + 1}`, createdAt: new Date(), updatedAt: new Date(), fileUrl: null, ...data };
        packets.push(created);
        return created;
      },
      updateMany: async () => ({ count: 0 }),
    },
    filingTaxCredit: { findMany: async () => credits },
    filingIncomeSelection: {
      findMany: async ({ where }) => {
        const src = where?.source;
        if (typeof src === "string") return selections.filter((s) => s.source === src);
        return selections;
      },
    },
    bankAccount: { findMany: async () => [{ id: "acct-1", iban: "PK00TEST0000000000000001" }] },
    bankTransaction: { findMany: async () => [] },
    servicesInvoiceEvidence: { findMany: async () => [] },
    filingTaxCalculationLine: {
      findMany: async () => calcLines,
      deleteMany: async () => ({ count: calcLines.length }),
      createMany: async ({ data }) => {
        calcLines.splice(0, calcLines.length, ...data);
        return { count: data.length };
      },
    },
    localAgentJob: { updateMany: async () => ({ count: 0 }) },
    fbrConnection: { updateMany: async () => ({ count: 0 }) },
    $transaction: async (fn) => fn(prismaMock),
  };

  const stubs = {
    "next-auth/next": { getServerSession: async () => ({ user: { email: "o@example.com" } }) },
    "@/lib/auth": { authOptions: {} },
    "@/lib/prisma": { prisma: prismaMock },
    "next/cache": { revalidatePath: () => {} },
    "@/lib/tax/filing-completeness": { validateFilingCompleteness: async () => ({ success: true, blockers: [] }) },
    "@/lib/tax/reconciliation-calculation": {
      validateAuthoritativeReconciliation: async () => ({
        success: true,
        preview: { netCashMovement: 0, accountBalances: [] },
      }),
    },
    "@/app/actions/notifications": { createNotification: async () => {} },
  };
  const taxActions = loadTs("app/actions/tax-calculation.ts", stubs);
  const packetActions = loadTs("app/actions/packet.ts", stubs);
  const validationMod = loadTs("lib/tax/capital-gain-packet-validation.ts", {
    "@/lib/prisma": { prisma: prismaMock },
  });
  return {
    calculate: () => taxActions.calculateTaxAction("cg-draft", "ATL"),
    generate: (opts) => packetActions.generateFilingPacketAction("cg-draft", opts),
    validate: (snapshot) => validationMod.capitalGainPacketValidationError(snapshot, "cg-draft", "owner"),
    packets,
    draft,
    docs,
    calcLines,
  };
}

test("Phase 2B: CG-only §151A ATL packet generates cleanly, covers ASSET_SALE_PROCEEDS, and emits 7098 u/s 151A + 64220158 EED", async () => {
  const h = cgPacketHarness();
  const out = await h.generate();
  assert.equal(out.success, true, out.error);
  assert.equal(h.packets.length, 1);
  const snapshot = JSON.parse(h.packets[0].snapshotJson);

  assert.equal(snapshot.otherSources?.capitalGainFinalTax?.version, "capital-gain-final-tax-v1");
  assert.equal(snapshot.otherSources.capitalGainFinalTax.agentFields.length, 1);
  assert.equal(snapshot.otherSources.capitalGainFinalTax.agentFields[0].irisCode, "64220158");
  assert.equal(snapshot.otherSources.capitalGainFinalTax.agentFields[0].headerRowId, "999916");
  assert.equal(snapshot.otherSources.capitalGainFinalTax.agentFields[0].cells, "EED");
  assert.deepEqual(
    snapshot.otherSources.capitalGainFinalTax.agentFields[0].values.map((v) => [v.column, v.value]),
    [
      ["Taxable Amount", "400000"],
      ["Tax Deducted", "50000"],
    ],
  );
  assert.equal(snapshot.portalFieldMap.mappingGaps.unmappedCategories.length, 0);
  const outflows = snapshot.portalFieldMap.wealthFields.filter((f) => f.irisCode === "7098");
  assert.equal(outflows.length, 1);
  assert.equal(outflows[0].rowDescriptionIncludes, "Income tax deducted u/s 151A");
  assert.equal(outflows[0].ourAmount, 50000);
  assert.equal(await h.validate(snapshot), null);

  // Zero-withholding CG omits 7098 outflow and passes validation cleanly
  const hZero = cgPacketHarness({ wht: "0", storedWht: 0 });
  const outZero = await hZero.generate();
  assert.equal(outZero.success, true, outZero.error);
  const snapZero = JSON.parse(hZero.packets[0].snapshotJson);
  assert.equal(snapZero.portalFieldMap.wealthFields.filter((f) => f.irisCode === "7098").length, 0);
  assert.equal(await hZero.validate(snapZero), null);
});

test("Phase 2B: CG packet refuses mixed sources, NON_ATL, stale calc, duplicate tax credit, and override attempts", async () => {
  for (const [label, cfg] of [
    ["mixed sources", { sources: ["capital_gains", "salary"] }],
    ["NON_ATL filer", { filerStatus: "NON_ATL" }],
    ["LATE_FILER", { filerStatus: "LATE_FILER" }],
    ["stale WHT", { storedWht: 0 }],
    ["duplicate FilingTaxCredit", { credits: [{ id: "tc1", section: "151A", subcategory: null, amount: 50000, source: "MANUAL", sourceDocumentId: null }] }],
    ["unmapped cgt_statement", { docStatus: "COMPLETED" }],
  ]) {
    const h = cgPacketHarness(cfg);
    const out = await h.generate({ acceptUnmappedPortalSources: true });
    assert.equal(out.success, false, `Expected refusal for ${label}`);
  }

  // Tampered snapshot fails capitalGainPacketValidationError
  const h = cgPacketHarness();
  assert.equal((await h.generate()).success, true);
  const forged = JSON.parse(h.packets[0].snapshotJson);
  forged.otherSources.capitalGainFinalTax.agentFields[0].values[0].value = "1";
  assert.ok(await h.validate(forged));
});

test("Phase 2B: Electron CG entry contract, handoff route, singular/plural census readback, and 703000=0 gate", async () => {
  const cgEntry = require(path.join(root, "tr-filing-agent/iris-capital-gain-entry.js"));
  const { buildFbrHandoffRoute } = require(path.join(root, "tr-filing-agent/fbr-handoff-route.js"));
  const census = require(path.join(root, "tr-filing-agent/iris-tour-census.js"));

  assert.deepEqual(buildFbrHandoffRoute(["capital_gains"]), {
    id: "capital_gains",
    label: "Capital Gains",
    incomeSources: ["capital_gains"],
  });

  const h = cgPacketHarness();
  assert.equal((await h.generate()).success, true);
  const snap = JSON.parse(h.packets[0].snapshotJson);
  const route = cgEntry.getCapitalGainPacketRoute(snap);
  assert.equal(route.active, true, route.reason);

  // Reject unexpected extra schedules
  const withBusiness = structuredClone(snap);
  withBusiness.business = { version: "business-entry-v9" };
  assert.equal(cgEntry.getCapitalGainPacketRoute(withBusiness).active, false);

  // Reject missing evidenceFingerprint or wealth proof
  const noFingerprint = structuredClone(snap);
  delete noFingerprint.otherSources.capitalGainFinalTax.evidenceFingerprint;
  assert.equal(cgEntry.getCapitalGainPacketRoute(noFingerprint).active, false);

  const noWealth = structuredClone(snap);
  delete noWealth.otherSources.capitalGainFinalTax.wealth;
  assert.equal(cgEntry.getCapitalGainPacketRoute(noWealth).active, false);

  // Reject wrong 7098 outflow
  const badOutflow = structuredClone(snap);
  badOutflow.portalFieldMap.wealthFields[0].ourAmount = 99999;
  assert.equal(cgEntry.getCapitalGainPacketRoute(badOutflow).active, false);

  // Singular "Tax Deduction" census readback matches "Capital Gain > Tax Deductions"
  const results = [
    { key: "64220158|taxable", irisCode: "64220158", columnIndex: 0, status: "filled", plannedValue: "400000", censusView: "Capital Gain > Tax Deductions" },
    { key: "64220158|deducted", irisCode: "64220158", columnIndex: 1, status: "filled", plannedValue: "50000", censusView: "Capital Gain > Tax Deductions" },
  ];
  const tour = {
    complete: true,
    views: [
      {
        key: "Capital Gain > Tax Deduction",
        rows: [{ code: "64220158", cells: [{ value: "400,000" }, { value: "50,000" }, { value: "60,000" }] }],
      },
      {
        key: "116 - Wealth Statement > Reconciliation of Net Assets",
        rows: [
          { code: "7033", cells: [{ value: "400,000" }] },
          { code: "703000", cells: [{ value: "0" }] },
        ],
      },
    ],
  };
  const cmp = census.compareTypedEntries(tour, results);
  assert.equal(cmp.length, 2);
  assert.equal(cmp.every((c) => c.status === "match"), true);
  assert.equal(
    cgEntry.checkCapitalGainCompletion(route, {
      saveOutcome: { clicked: true, dialog: { closed: true } },
      censusAfterSave: tour,
      results,
      census,
    }).ok,
    true,
  );
  const wrong7033 = structuredClone(tour);
  wrong7033.views[1].rows[0].cells[0].value = "350,000";
  assert.equal(
    cgEntry.checkCapitalGainCompletion(route, {
      saveOutcome: { clicked: true, dialog: { closed: true } },
      censusAfterSave: wrong7033,
      results,
      census,
    }).ok,
    false,
  );
  const nonZero703000 = structuredClone(tour);
  nonZero703000.views[1].rows[1].cells[0].value = "500";
  assert.equal(
    cgEntry.checkCapitalGainCompletion(route, {
      saveOutcome: { clicked: true, dialog: { closed: true } },
      censusAfterSave: nonZero703000,
      results,
      census,
    }).ok,
    false,
  );
});

test("Phase 2B real calc -> packet -> validation -> Electron CG handoff (live Step 13->15 regression)", async () => {
  const cgEntry = require(path.join(root, "tr-filing-agent/iris-capital-gain-entry.js"));
  const h = cgPacketHarness({
    cost: "1000000",
    sale: "1200000",
    gain: "200000",
    wht: "30000",
    storedWht: 0,
    calcRevision: null,
    approved: false,
    calcLines: [],
    ledgerEntries: [],
  });
  const calc = await h.calculate();
  assert.equal(calc.success, true, calc.error);
  assert.equal(calc.result.status, "ESTIMATE");
  assert.equal(calc.result.taxableIncome, 200000);
  assert.equal(calc.result.taxWithheld, 30000);
  assert.equal(calc.result.taxPayable, 0);
  assert.equal(h.calcLines.length, 1);
  assert.equal(JSON.parse(h.calcLines[0].detailsJson).isFinalTax, false);

  h.draft.packetApprovalConfirmed = true;
  const pkt = await h.generate();
  assert.equal(pkt.success, true, pkt.error);
  assert.equal(h.packets.length, 1);

  const snapshot = JSON.parse(h.packets[0].snapshotJson);
  assert.equal(await h.validate(snapshot), null);
  assert.equal(cgEntry.getCapitalGainPacketRoute(snapshot).active, true);
  assert.deepEqual(
    snapshot.otherSources.capitalGainFinalTax.agentFields[0].values.map((v) => [v.column, v.value]),
    [
      ["Taxable Amount", "200000"],
      ["Tax Deducted", "30000"],
    ],
  );

  // Forged calc line missing TY2026-151A-DEBT-SECURITY-GAIN (and isFinalTax=false) must still fail
  const details = JSON.parse(h.calcLines[0].detailsJson);
  details.appliedRuleIds = [];
  h.calcLines[0].detailsJson = JSON.stringify(details);
  assert.ok(await h.validate(snapshot));
});

test("Phase 3/2B: real main.js runRealIrisAutofill executes CG §151A + Wealth -> Save -> post-Save readback -> handoffScope (no ReferenceError)", async () => {
  const mainSource = fs.readFileSync(path.join(root, "tr-filing-agent/main.js"), "utf8");
  const ast = ts.createSourceFile("main.js", mainSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const fnText = (name) => {
    const found = ast.statements.find((node) => ts.isFunctionDeclaration(node) && node.name?.text === name);
    assert.ok(found, `Function ${name} exists in tr-filing-agent/main.js`);
    return found.getText(ast);
  };
  const { buildCapitalGainsApprovedEvidence } = require(path.join(root, "lib/tax/capital-gains-approved-evidence.ts"));
  const { buildCapitalGainPacketEvidence } = require(path.join(root, "lib/tax/capital-gain-packet-validation.ts"));
  const nav = require(path.join(root, "tr-filing-agent/iris-navigation.js"));
  const census = require(path.join(root, "tr-filing-agent/iris-tour-census.js"));
  const driver = require(path.join(root, "tr-filing-agent/iris-tax-deduction-driver.js"));
  const cgEntry = require(path.join(root, "tr-filing-agent/iris-capital-gain-entry.js"));
  const fields = Object.entries({
    "Capital Asset Type": "Pakistan Investment Bonds (PIB 3-Year Debt Security)",
    "Asset Description / Scrip": "PIB 3-Year 2025",
    "Date of Acquisition": "2025-08-15",
    "Date of Disposal": "2026-03-20",
    "Cost of Acquisition (PKR)": "1000000",
    "Sale / Transfer Value (PKR)": "1200000",
    "Tax Deducted (PKR)": "30000",
    "Exempt Gain (PKR)": "0",
    "Evidence Reference": "CG-151A-001",
    "Tax Year": 2026,
    Currency: "PKR",
    "Taxpayer CNIC": "42201-0697093-3",
  }).map(([label, value]) => ({ label, value }));
  const built = buildCapitalGainsApprovedEvidence({
    userId: "owner", filingDraftId: "cg-draft", documentId: "cgt-doc",
    taxpayerCnic: "4220106970933", taxYear: 2026, filerType: "myself", fields,
  });
  assert.equal(built.ok, true);
  const evidence = buildCapitalGainPacketEvidence({
    userId: "owner",
    filingDraftId: "cg-draft",
    taxYear: 2026,
    filerType: "myself",
    taxpayerCnic: "4220106970933",
    taxpayerListStatus: "ATL",
    incomeSources: ["capital_gains"],
    selectedSubcategories: ["certain-debt-securities"],
    documents: [{ id: "cgt-doc", extractionStatus: "MAPPED", extractedData: JSON.stringify({ fields, approvedCapitalGainsEvidence: built.evidence }) }],
    ledgerEntries: [{ entryType: "EXPENSE", category: "UTILITIES_OR_RENT", amount: 50000 }],
    taxCredits: [],
    calculationRevision: "rev-1",
    calculationLines: [{
      source: "capital_gains",
      subcategory: "certain-debt-securities",
      taxBase: 200000,
      calculatedTax: 30000,
      detailsJson: JSON.stringify({
        capitalGainsEvidenceFingerprint: built.evidence.fingerprint,
        isFinalTax: false,
        appliedRuleIds: ["TY2026-151A-DEBT-SECURITY-GAIN"],
      }),
    }],
    storedTaxWithheld: 30000,
  });
  assert.equal(evidence.ok, true, evidence.reason);
  const snapshot = {
    filing: { taxYear: 2026, filerType: "myself", taxpayerListStatus: "ATL", incomeSources: JSON.stringify(["capital_gains"]), taxCalculationRevision: "rev-1" },
    otherSources: { capitalGainFinalTax: evidence.envelope },
    portalFieldMap: {
      wealthFields: [
        { irisCode: "7058", ourAmount: 50000, rowDescriptionIncludes: "Electricity", label: "Electricity" },
        { irisCode: "7030", ourAmount: 120000, rowDescriptionIncludes: "PK35HABB0018067900476803", label: "HBL 6803" },
        { irisCode: "7098", ourAmount: 30000, rowDescriptionIncludes: "Income tax deducted u/s 151A", label: "Tax u/s 151A" },
      ],
    },
  };
  snapshot.portalFieldMapDetailed = snapshot.portalFieldMap;

  const makeCtx = ({ dryRun = false, cgDriverFails = false, tourOverride = null } = {}) => {
    let saves = 0;
    const os = require("node:os");
    const tour = tourOverride || {
      complete: true,
      views: [
        {
          key: "Capital Gain > Tax Deductions",
          rows: [{ code: "64220158", cells: [{ value: "200,000" }, { value: "30,000" }, { value: "30,000" }] }],
        },
        {
          key: "116 - Wealth Statement > Personal Assets / Liabilities",
          rows: [{ code: "7030", cells: [{ value: "120,000" }] }],
        },
        {
          key: "116 - Wealth Statement > Reconciliation of Net Assets",
          rows: [
            { code: "7058", cells: [{ value: "50,000" }] },
            { code: "7098", cells: [{ value: "30,000" }] },
            { code: "7033", cells: [{ value: "200,000" }] },
            { code: "703000", cells: [{ value: "0" }] },
          ],
        },
      ],
      totals: { 7033: "200,000", 703000: "0" },
    };
    const ctx = vm.createContext({
      AGENT_NAME: require(path.join(root, "tr-filing-agent/branding.js")).AGENT_NAME,
      brandWindow: require(path.join(root, "tr-filing-agent/branding.js")).brandWindow,
      console, Promise, Date, setTimeout, clearTimeout,
      fs, path, process: { env: {} },
      getAgentLogDir: () => fs.mkdtempSync(path.join(os.tmpdir(), "cg-main-")),
      ensureWorkerWindow: async () => ({
        isDestroyed: () => false,
        webContents: { executeJavaScript: async () => ({ returnWorkspace: true, inputs: 157 }) },
      }),
      launchState: { accountReference: "4220106970933" },
      activeJobExecutionLog: null,
      pushStatus: () => {},
      captureWindowScreenshot: async () => null,
      lastSectionTour: { complete: true, sections: [{ id: "capital_gain", rows: [{ code: "64220158" }], mappingVerified: true, status: "captured", transition: "structure_changed" }] },
      ensureNavigationJobActive: async () => {},
      getCensusTourEnabled: () => true,
      getWealthAutofillEnabled: () => true,
      getEmployerAutofillEnabled: () => false,
      TAX_DEDUCTION_GRID_BY_CODE: Object.freeze({ "64020004": "Adjustable Tax", "64020007": "Final Tax" }),
      pensionEntryHold: require(path.join(root, "tr-filing-agent/pension-guard.js")).pensionEntryHold,
      irisNavigation: {
        ...nav,
        navigateToSection: async () => ({ ok: true }),
        probeFrames: async () => ({ frames: [{ document: { present: true, taxYear: 2026, originalFullYear: true, identityStatus: "match" } }] }),
      },
      irisRowFiller: {
        FILL_STATUS: { FILLED: "filled", ROW_NOT_FOUND: "row_not_found", OVERWRITE_NEEDS_CONFIRMATION: "overwrite_needs_confirmation", ALREADY_CORRECT: "already_correct", UNVERIFIED_TARGET: "unverified_target" },
        SUCCESS_STATUSES: new Set(["filled", "already_correct"]),
        packetPromisedIrisCodes: () => [],
        summarise: (r) => ({ total: r.length, filled: r.filter((x) => ["filled", "already_correct"].includes(x.status)).length, skipped: r.filter((x) => !["filled", "already_correct"].includes(x.status)).length }),
        describeFillSummary: () => "5/5 verified",
        snapshotIrisRows: async () => [],
        findUnexpectedPrefill: () => [],
        fillIrisRows: async () => ({ results: [], summary: {} }),
      },
      irisEmployerDriver: require(path.join(root, "tr-filing-agent/iris-employer-driver.js")),
      irisWealthDriver: {
        runWealthDriverStepwise: async (_w, fieldsIn) => ({
          results: fieldsIn.map((f) => ({ ...f, status: "filled" })),
          setup: [],
          stopped: false,
        }),
      },
      wealthReconciliation: require(path.join(root, "tr-filing-agent/wealth-reconciliation-check.js")),
      cashBaselineStore: require(path.join(root, "tr-filing-agent/cash-baseline-store.js")),
      irisCapitalGainEntry: cgEntry,
      irisTaxDeductionDriver: {
        ...driver,
        fillTaxDeductions: async (_w, agentFields) => {
          if (cgDriverFails) {
            return {
              ok: false,
              reason: "existing_value_conflict",
              results: driver.untouchedResults(agentFields, "unverified_target", "existing_value_conflict", {
                sectionId: "capital_gain_tax_deduction",
                sourceGroup: "capitalGainFinalTaxFields",
                censusView: driver.CAPITAL_GAIN_CENSUS_VIEW,
              }),
            };
          }
          return {
            ok: true,
            results: agentFields.flatMap((f) => f.values.map((v) => ({
              key: `${f.irisCode}|${v.columnIndex === 0 ? "taxable" : "deducted"}`,
              irisCode: f.irisCode,
              columnIndex: v.columnIndex,
              status: "filled",
              plannedValue: v.value,
              censusView: driver.CAPITAL_GAIN_CENSUS_VIEW,
            }))),
          };
        },
      },
      irisTourCensus: { ...census, runCensusTour: async () => tour, saveCensusReport: () => null },
      irisSaveDraft: {
        saveReturnDraft: async () => { saves++; return { clicked: true, status: "saved_confirmed", message: "Saved" }; },
        describeSaveOutcome: () => "Saved",
      },
      buildFbrHandoffRoute: require(path.join(root, "tr-filing-agent/fbr-handoff-route.js")).buildFbrHandoffRoute,
    });
    for (const fn of [
      "getServicesPacketRoute", "getServicesAutofillFields", "getSalaryFieldsForServicesRoute",
      "resolveAutofillComputationsPlan", "getHandoffReviewAction", "hasConfirmedHandoffReview",
      "getEmployerReviewAction", "hasConfirmedEmployerReview", "runHandoffReviewTour",
      "buildHandoffReviewMessage", "autofillItemKey", "checkTakenOverEntry",
      "buildHandoffScopeSummary", "runRealIrisAutofill",
    ]) {
      vm.runInContext(fnText(fn), ctx);
    }
    return { ctx, getSaves: () => saves, dryRun };
  };

  // 1) Happy path: CG §151A + Wealth -> Save -> post-Save readback -> handoffScope.capitalGain="filled"
  const happy = makeCtx();
  const out = await happy.ctx.runRealIrisAutofill({ filingPacket: { taxYear: 2026, snapshot } }, { id: "job-cg-1", type: "tax_assisted_filing" }, "live");
  assert.equal(out.paused, false, out.pauseMessage);
  assert.equal(happy.getSaves(), 1);
  assert.equal(out.result.capitalGain.outcome.ok, true);
  assert.equal(out.result.capitalGain.completion.ok, true);
  const scope = happy.ctx.buildHandoffScopeSummary(out.result.summary, false, out.result.wealthPrepared, {
    route: out.result.routeScope,
    capitalGain: out.result.capitalGain,
    save: out.result.save,
  });
  assert.equal(scope.capitalGain, "filled");

  // 2) Dry run: capitalGainFinalTaxOutcome stays null without ReferenceError
  const dry = makeCtx({ dryRun: true });
  const dryOut = await dry.ctx.runRealIrisAutofill({ filingPacket: { taxYear: 2026, snapshot } }, { id: "job-cg-2", type: "tax_dry_run" }, "dry");
  assert.equal(dry.getSaves(), 0);
  assert.equal(dryOut.result.capitalGain.outcome, null);

  // 3) Driver conflict: pauses before Save and never completes with missing CG entry
  const conflict = makeCtx({ cgDriverFails: true });
  const conflictOut = await conflict.ctx.runRealIrisAutofill({ filingPacket: { taxYear: 2026, snapshot } }, { id: "job-cg-3", type: "tax_assisted_filing" }, "live");
  assert.equal(conflictOut.paused, true);
  assert.equal(conflict.getSaves(), 0);
  assert.equal(conflictOut.result.reviewRequired, true);
  assert.equal(conflictOut.result.capitalGain.outcome.ok, false);
});
