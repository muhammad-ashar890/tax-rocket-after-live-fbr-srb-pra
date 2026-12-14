"use strict";
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const ts = require("typescript");
const vm = require("node:vm");
const { JSDOM } = require("jsdom");

const root = path.resolve(__dirname, "..");

function createTsLoader(mocks = {}) {
  const cache = new Map();
  const compiled = new Map();
  function resolveFile(request, fromDir) {
    if (Object.hasOwn(mocks, request)) return request;
    const base = request.startsWith("@/")
      ? path.join(root, request.slice(2))
      : request.startsWith("./") || request.startsWith("../")
        ? path.resolve(fromDir, request)
        : path.join(root, request);
    if (!fs.existsSync(base) && !fs.existsSync(`${base}.ts`) && !fs.existsSync(`${base}.tsx`) && !fs.existsSync(path.join(base, "index.ts"))) return null;
    for (const candidate of [base, `${base}.ts`, `${base}.tsx`, `${base}.json`, path.join(base, "index.ts")]) {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
    }
    return null;
  }
  function load(request, fromDir = root) {
    if (Object.hasOwn(mocks, request)) return mocks[request];
    const file = resolveFile(request, fromDir);
    if (!file) return require(request);
    if (file.endsWith(".json")) return JSON.parse(fs.readFileSync(file, "utf8"));
    if (cache.has(file)) return cache.get(file).exports;
    const mod = { exports: {} };
    cache.set(file, mod);
    if (!compiled.has(file)) {
      const source = fs.readFileSync(file, "utf8");
      compiled.set(
        file,
        ts.transpileModule(source, {
          compilerOptions: {
            module: ts.ModuleKind.CommonJS,
            target: ts.ScriptTarget.ES2020,
            esModuleInterop: true,
          },
        }).outputText,
      );
    }
    const ctx = vm.createContext({
      console,
      URL,
      Date,
      crypto,
      process,
      Buffer,
      exports: mod.exports,
      module: mod,
      require: (child) => load(child, path.dirname(file)),
    });
    vm.runInContext(compiled.get(file), ctx, { filename: file });
    return mod.exports;
  }
  return load;
}

const _certLoader = createTsLoader({});
const L = _certLoader("lib/tax/bank-profit-certificate-fields.ts").BANK_PROFIT_CERTIFICATE_LABELS;

function makeBankCertDoc(overrides = {}) {
  const fields = {
    [L.taxYear]: 2026,
    [L.reportingPeriodStart]: "2025-07-01",
    [L.reportingPeriodEnd]: "2026-06-30",
    [L.bankName]: "HBL",
    [L.bankNtn]: "1234567",
    [L.taxpayerName]: "Ayesha Example",
    [L.taxpayerCnic]: "42101-1234567-8",
    [L.taxpayerNtn]: null,
    [L.accountNumber]: "PK00HBL000112233",
    [L.iban]: null,
    [L.instrumentCategory]: "Term Deposit",
    [L.printedSectionSubsection]: "Section 151(1)(b)",
    [L.grossAnnualProfit]: "1,000,000.00",
    [L.taxDeducted]: "200,000.00",
    [L.withholdingRate]: "20%",
    [L.atlStatus]: "ATL",
    [L.netProfitCredited]: "800,000.00",
    [L.currency]: "PKR",
    [L.sukukHolderType]: null,
    [L.sukukReturnBand]: null,
    ...overrides.fields,
  };
  return {
    id: overrides.id || "bp-cert-1",
    documentType: "bank_certificate",
    bankProfitSubcategory: overrides.subcategory || "bank-or-financial-institution-deposit",
    extractionStatus: overrides.extractionStatus || "MAPPED",
    bankAccountId: overrides.bankAccountId || "ba-1",
    extractedData: JSON.stringify({
      fields: Object.entries(fields).map(([label, value]) => ({ label, value })),
    }),
  };
}

function makeDividendCertDoc({
  id,
  subcategory,
  company,
  gross,
  tax,
  net,
  section = subcategory === "bonus-shares" ? "236Z" : "150",
  extractionStatus = "MAPPED",
}) {
  return {
    id,
    documentType: "dividend_certificate",
    dividendSubcategory: subcategory,
    extractionStatus,
    extractedData: JSON.stringify({
      fields: [
        { label: "Company / Fund / Payer", value: company },
        { label: "Tax Year", value: "2026" },
        { label: "Statutory Section", value: section },
        { label: "Gross Dividend Amount (PKR)", value: gross },
        { label: "Tax Withheld (PKR)", value: tax },
        { label: "Net Dividend Received (PKR)", value: net },
      ],
    }),
  };
}

test("1. Source-set helpers, completeness, bank auto-review, and evidence layers support TY2026 Myself bank_profit + dividend while isolating unsupported mixes", async () => {
  const load = createTsLoader({ "@/lib/prisma": { prisma: {} } });
  const cats = load("lib/tax/business-bank-categories.ts");
  assert.equal(cats.isBankProfitDividendFiling({ taxYear: 2026, filerType: "myself", incomeSources: ["bank_profit", "dividend"] }), true);
  assert.equal(cats.isBankProfitDividendFiling({ taxYear: 2026, filerType: "myself", incomeSources: ["dividend", "bank_profit"] }), true);
  assert.equal(cats.isBankProfitDividendFiling({ taxYear: 2026, filerType: "myself", incomeSources: ["bank_profit", "dividend", "salary"] }), false);
  assert.equal(cats.isBankProfitSupportedFiling({ taxYear: 2026, filerType: "myself", incomeSources: ["bank_profit", "dividend"] }), true);
  assert.equal(cats.isDividendSupportedFiling({ taxYear: 2026, filerType: "myself", incomeSources: ["dividend", "bank_profit"] }), true);
  assert.equal(cats.isStandaloneDividendFiling({ taxYear: 2026, filerType: "myself", incomeSources: ["bank_profit", "dividend"] }), false);

  const bpEvidenceMod = load("lib/tax/bank-profit-evidence.ts");
  const divEvidenceMod = load("lib/tax/dividend-packet-evidence.ts");

  const bpDoc = makeBankCertDoc();
  const cashDivDoc = makeDividendCertDoc({ id: "div-cash-1", subcategory: "reit-and-other", company: "Engro Corp", gross: 500000, tax: 75000, net: 425000 });
  const bonusDivDoc = makeDividendCertDoc({ id: "div-bonus-1", subcategory: "bonus-shares", company: "Systems Limited", gross: 100000, tax: 10000, net: 90000 });

  const entriesModeB = [
    { entryType: "INCOME", category: "BANK_PROFIT", amount: 800000 },
    { entryType: "INCOME", category: "DIVIDEND", amount: 425000 },
    { entryType: "EXPENSE", category: "TAX_PAYMENT", amount: 10000 },
  ];

  const divProof = divEvidenceMod.buildDividendPacketEvidence({
    documents: [cashDivDoc, bonusDivDoc],
    selectedSubcategories: ["reit-and-other", "bonus-shares"],
    ledgerEntries: entriesModeB,
    incomeSources: ["bank_profit", "dividend"],
  });
  assert.equal(divProof.ok, true, divProof.reason);
  assert.equal(divProof.bonusTaxPaidInBank, true);
  assert.equal(divProof.taxWithheld, 85000);

  const bpProof = bpEvidenceMod.buildBankProfitEvidence({
    taxYear: 2026,
    filerType: "myself",
    incomeSources: ["bank_profit", "dividend"],
    selectedSubcategories: ["bank-or-financial-institution-deposit"],
    taxpayerCnic: "4210112345678",
    documents: [bpDoc],
    ledgerEntries: entriesModeB,
    allowedBonusSharesTaxPayment: divProof.bonusTaxWithheld,
  });
  assert.equal(bpProof.ok, true, bpProof.reason);
  assert.equal(bpProof.grossAmount, 1000000);
  assert.equal(bpProof.taxWithheld, 200000);

  // Unattributed/mismatched TAX_PAYMENT or foreign salary credit still blocked
  const badTax = bpEvidenceMod.buildBankProfitEvidence({
    taxYear: 2026,
    filerType: "myself",
    incomeSources: ["bank_profit", "dividend"],
    selectedSubcategories: ["bank-or-financial-institution-deposit"],
    taxpayerCnic: "4210112345678",
    documents: [bpDoc],
    ledgerEntries: [...entriesModeB, { entryType: "EXPENSE", category: "TAX_PAYMENT", amount: 1 }],
    allowedBonusSharesTaxPayment: divProof.bonusTaxWithheld,
  });
  assert.equal(badTax.ok, false);

  const badSalary = divEvidenceMod.buildDividendPacketEvidence({
    documents: [cashDivDoc],
    selectedSubcategories: ["reit-and-other"],
    ledgerEntries: [
      { entryType: "INCOME", category: "BANK_PROFIT", amount: 800000 },
      { entryType: "INCOME", category: "DIVIDEND", amount: 425000 },
      { entryType: "INCOME", category: "SALARY", amount: 100000 },
    ],
    incomeSources: ["bank_profit", "dividend"],
  });
  assert.equal(badSalary.ok, false);

  // Filing completeness checks BOTH certificates
  const completeness = load("lib/tax/filing-completeness.ts").validateFilingCompleteness;
  const bsDoc = { id: "bs-doc-1", documentType: "bank_statement", bankAccountId: "ba-1", extractionStatus: "MAPPED" };
  const makeDb = (docs) => ({
    filingDraft: {
      findFirst: async () => ({
        id: "draft-1",
        userId: "user-1",
        taxYear: 2026,
        filerType: "myself",
        incomeSources: JSON.stringify(["bank_profit", "dividend"]),
        incomeSelections: [
          { source: "bank_profit", subcategory: "bank-or-financial-institution-deposit" },
          { source: "dividend", subcategory: "reit-and-other" },
        ],
      }),
    },
    document: { findMany: async () => [...docs, bsDoc] },
    bankAccount: { findMany: async () => [{ id: "ba-1", bankName: "HBL", currency: "PKR", iban: "PK36SCBL0000001123456702", openingBalance: 1000000, closingBalance: 2225000 }] },
    bankStatement: { findMany: async () => [{ id: "bs-1", bankAccountId: "ba-1", sourceDocumentId: "bs-doc-1", extractionStatus: "MAPPED" }] },
    bankTransaction: { findMany: async () => [] },
  });
  const missingDiv = await completeness({ draftId: "draft-1", userId: "user-1" }, makeDb([bpDoc]));
  assert.ok(missingDiv.blockers.some((b) => /dividend/i.test(b)));
  const completeBoth = await completeness({ draftId: "draft-1", userId: "user-1" }, makeDb([bpDoc, cashDivDoc]));
  assert.equal(completeBoth.blockers.filter((b) => /bank profit|dividend/i.test(b)).length, 0);

  // Per-category Dividend completeness across all 8 visible categories
  const allDivCats = [
    "ipp", "reit-and-other", "mutual-fund-proportional", "mutual-fund-debt-50-or-more",
    "reit-receives-from-spv", "other-recipient-from-spv", "exempt-loss-or-credit-company", "bonus-shares",
  ];
  const makeMultiDivDb = (docs) => ({
    filingDraft: {
      findFirst: async () => ({
        id: "draft-multi-div",
        userId: "user-1",
        taxYear: 2026,
        filerType: "myself",
        incomeSources: JSON.stringify(["bank_profit", "dividend"]),
        incomeSelections: [
          { source: "bank_profit", subcategory: "bank-or-financial-institution-deposit" },
          ...allDivCats.map((subcategory) => ({ source: "dividend", subcategory })),
        ],
      }),
    },
    document: { findMany: async () => [...docs, bsDoc] },
    bankAccount: { findMany: async () => [{ id: "ba-1", bankName: "HBL", currency: "PKR", iban: "PK36SCBL0000001123456702", openingBalance: 1000000, closingBalance: 2225000 }] },
    bankStatement: { findMany: async () => [{ id: "bs-1", bankAccountId: "ba-1", sourceDocumentId: "bs-doc-1", extractionStatus: "MAPPED" }] },
    bankTransaction: { findMany: async () => [] },
  });
  const missing7Div = await completeness({ draftId: "draft-multi-div", userId: "user-1" }, makeMultiDivDb([bpDoc, cashDivDoc]));
  for (const cat of allDivCats.filter((c) => c !== "reit-and-other")) {
    assert.ok(missing7Div.blockers.some((b) => b.includes(cat)), `expected missing blocker for ${cat}`);
  }
  const all8DivDocs = allDivCats.map((cat, idx) =>
    makeDividendCertDoc({
      id: `div-all-${idx}`,
      subcategory: cat,
      company: `Co ${idx}`,
      gross: 100000,
      tax: cat === "reit-receives-from-spv" ? 0 : 15000,
      net: cat === "reit-receives-from-spv" ? 100000 : 85000,
    }),
  );
  const completeAll8 = await completeness({ draftId: "draft-multi-div", userId: "user-1" }, makeMultiDivDb([bpDoc, ...all8DivDocs]));
  assert.equal(completeAll8.blockers.filter((b) => /bank profit|dividend/i.test(b)).length, 0);

  const unmappedOne = all8DivDocs.map((d) => (d.dividendSubcategory === "bonus-shares" ? { ...d, extractionStatus: "COMPLETED" } : d));
  const blockedUnmapped = await completeness({ draftId: "draft-multi-div", userId: "user-1" }, makeMultiDivDb([bpDoc, ...unmappedOne]));
  assert.ok(blockedUnmapped.blockers.some((b) => /approve\/map.*bonus-shares/i.test(b)));

  const uncategorizedExtra = makeDividendCertDoc({ id: "div-uncat", subcategory: undefined, company: "Legacy Co", gross: 50000, tax: 7500, net: 42500 });
  uncategorizedExtra.dividendSubcategory = null;
  const blockedUncat = await completeness({ draftId: "draft-multi-div", userId: "user-1" }, makeMultiDivDb([bpDoc, ...all8DivDocs, uncategorizedExtra]));
  assert.ok(blockedUncat.blockers.some((b) => /without its category/i.test(b)));
});

let sharedRealSnapshot = null;

test("2. Real calculateTaxAction & generateFilingPacketAction build, sum WHT once, validate & protect bank_profit + dividend (Cash + §236Z Mode B)", async () => {
  const { Prisma } = require("@prisma/client");
  const bpDoc = makeBankCertDoc();
  const cashDivDoc = makeDividendCertDoc({ id: "div-cash-1", subcategory: "reit-and-other", company: "Engro Corp", gross: 500000, tax: 75000, net: 425000 });
  const bonusDivDoc = makeDividendCertDoc({ id: "div-bonus-1", subcategory: "bonus-shares", company: "Systems Limited", gross: 100000, tax: 10000, net: 90000 });

  const state = {
    draft: {
      id: "draft-1",
      userId: "user-1",
      taxYear: 2026,
      filerType: "myself",
      residencyStatus: "resident",
      incomeSources: JSON.stringify(["bank_profit", "dividend"]),
      readinessChecks: "[]",
      servicesAccountingMethod: "CASH",
      salaryPercentage: 0,
      taxWithheld: new Prisma.Decimal(0),
      taxPayable: new Prisma.Decimal(0),
      refundDue: new Prisma.Decimal(0),
      totalIncome: new Prisma.Decimal(0),
      taxableIncome: new Prisma.Decimal(0),
      taxCalculationStatus: "ESTIMATE",
      taxRuleSetVersion: "ty2026-v1",
      taxCalculationRevision: "rev-0",
      packetApprovalConfirmed: true,
      netAssetsPreviousYear: new Prisma.Decimal(1000000),
      previousReturnTaxYear: 2025,
      previousReturnDocumentId: "prev-1",
      taxpayerListStatus: "ATL",
      reconciliationStatus: "RECONCILED",
      reconciliationGap: new Prisma.Decimal(0),
      otherAssetsTotal: 0,
      personalExpensesTotal: 0,
      netCashMovement: null,
      businessOpeningCapital: null,
      businessDrawings: null,
      businessClosingCapital: null,
      businessAccountsReady: null,
      salaryCertificateTaxWithheld: null,
      salaryCertificateGrossSalary: null,
      pensionDetailsJson: null,
      updatedAt: new Date("2026-11-01T00:00:00Z"),
    },
    docs: [bpDoc, cashDivDoc, bonusDivDoc],
    selections: [
      { source: "bank_profit", subcategory: "bank-or-financial-institution-deposit", status: "SELECTED", services154AFinalTaxConfirmed: false, detailsJson: "{}" },
      { source: "dividend", subcategory: "reit-and-other", status: "SELECTED", services154AFinalTaxConfirmed: false, detailsJson: "{}" },
      { source: "dividend", subcategory: "bonus-shares", status: "SELECTED", services154AFinalTaxConfirmed: false, detailsJson: "{}" },
    ],
    ledger: [
      { id: "le-1", entryType: "INCOME", category: "BANK_PROFIT", amount: new Prisma.Decimal(800000), description: "HBL Profit", bankAccountId: "ba-1", entryDate: new Date("2026-03-01"), sourceDocumentId: "bs-1", sourceTransactionId: null, giftDonorId: null },
      { id: "le-2", entryType: "INCOME", category: "DIVIDEND", amount: new Prisma.Decimal(425000), description: "Engro Div", bankAccountId: "ba-1", entryDate: new Date("2026-04-01"), sourceDocumentId: "bs-1", sourceTransactionId: null, giftDonorId: null },
      { id: "le-3", entryType: "EXPENSE", category: "TAX_PAYMENT", amount: new Prisma.Decimal(10000), description: "Systems Bonus 236Z Tax", bankAccountId: "ba-1", entryDate: new Date("2026-05-01"), sourceDocumentId: "bs-1", sourceTransactionId: null, giftDonorId: null },
    ],
    lines: [],
    packets: [],
    driftInTx: null,
  };

  const prisma = {
    user: { findUnique: async () => ({ id: "user-1", dateOfBirth: null, cnic: "4210112345678" }) },
    filingDraft: {
      findFirst: async () => ({ ...state.draft, taxpayerCnic: "4210112345678", taxpayerListStatus: "ATL", incomeSelections: state.selections }),
      findUnique: async () => ({ ...state.draft, taxpayerCnic: "4210112345678" }),
      update: async ({ data }) => { Object.assign(state.draft, data); return state.draft; },
    },
    ledgerEntry: { findMany: async () => state.ledger },
    taxCredit: { findMany: async () => [] },
    filingTaxCredit: { findMany: async () => [] },
    document: {
      findMany: async ({ where } = {}) => {
        if (where?.documentType === "bank_certificate") {
          if (state.driftInTx?.tamperBankDoc) {
            return [makeBankCertDoc({ fields: { [L.grossAnnualProfit]: "1,000,001.00", [L.netProfitCredited]: "800,001.00" } })];
          }
          return state.docs.filter((d) => d.documentType === "bank_certificate");
        }
        if (where?.documentType === "dividend_certificate") {
          if (state.driftInTx?.tamperDivDoc) {
            return state.docs
              .filter((d) => d.documentType === "dividend_certificate")
              .map((d) => d.id === "div-cash-1" ? makeDividendCertDoc({ id: "div-cash-1", subcategory: "reit-and-other", company: "Engro Corp", gross: 500001, tax: 75000, net: 425001 }) : d);
          }
          return state.docs.filter((d) => d.documentType === "dividend_certificate");
        }
        if (where?.documentType) return [];
        return state.docs;
      },
      findFirst: async () => ({ id: "prev-1", extractionStatus: "MAPPED", extractedData: JSON.stringify({ fields: [{ label: "Net Assets Previous Year (PKR)", value: 1000000 }, { label: "Tax Year", value: 2025 }] }) }),
    },
    filingIncomeSelection: {
      findMany: async ({ where } = {}) => {
        if (where?.source) return state.selections.filter((s) => s.source === where.source);
        return state.selections;
      },
    },
    filingTaxCalculationLine: {
      findMany: async () => state.lines,
      deleteMany: async () => { state.lines = []; },
      createMany: async ({ data }) => { state.lines.push(...data); },
    },
    bankAccount: {
      findMany: async () => [{ id: "ba-1", bankName: "HBL", accountTitle: "HBL", accountNumberMasked: "****1234", openingBalance: new Prisma.Decimal(1000000), closingBalance: new Prisma.Decimal(2215000), currency: "PKR" }],
    },
    filingExpense: { findMany: async () => [] },
    filingAsset: { findMany: async () => [] },
    bankTransaction: { findMany: async () => [] },
    filingPacket: {
      findFirst: async () => null,
      updateMany: async () => ({ count: 0 }),
      create: async ({ data }) => { const row = { id: `pkt-${state.packets.length + 1}`, ...data }; state.packets.push(row); return row; },
    },
    localAgentJob: { updateMany: async () => ({ count: 0 }) },
    fbrConnection: { updateMany: async () => ({ count: 0 }) },
    $transaction: async (fn) => {
      const tx = {
        ...prisma,
        filingDraft: {
          ...prisma.filingDraft,
          findFirst: async () => state.driftInTx ? { ...state.draft, taxpayerCnic: "4210112345678", ...(state.driftInTx.draft || {}) } : prisma.filingDraft.findFirst(),
          findUnique: async () => state.driftInTx ? { ...state.draft, ...(state.driftInTx.draft || {}) } : prisma.filingDraft.findUnique(),
          update: async ({ data }) => { Object.assign(state.draft, data); return state.draft; },
        },
        document: {
          ...prisma.document,
          findMany: async ({ where } = {}) => {
            const base = await prisma.document.findMany({ where });
            if (state.driftInTx?.tamperBankDoc && where?.documentType === "bank_certificate") {
              return [makeBankCertDoc({ fields: { [L.grossAnnualProfit]: "1,000,001.00", [L.netProfitCredited]: "800,001.00" } })];
            }
            if (state.driftInTx?.tamperDividendDoc && where?.documentType === "dividend_certificate") {
              return [cashDivDoc, makeDividendCertDoc({ id: "div-bonus-1", subcategory: "bonus-shares", company: "Systems Limited", gross: 100001, tax: 10000, net: 90001 })];
            }
            return base;
          },
        },
        filingTaxCalculationLine: { ...prisma.filingTaxCalculationLine, findMany: async () => state.lines },
        filingPacket: prisma.filingPacket,
        localAgentJob: prisma.localAgentJob,
        fbrConnection: prisma.fbrConnection,
      };
      return fn(tx);
    },
  };

  const load = createTsLoader({
    "@/lib/prisma": { prisma },
    "next-auth/next": { getServerSession: async () => ({ user: { email: "test@example.com" } }) },
    "@/lib/auth": { authOptions: {} },
    "next/cache": { revalidatePath: () => {} },
    "@/app/actions/notifications": { createNotification: async () => {} },
    "@/app/actions/fbr": { refreshFilingPacketSummary: async () => {} },
    "@/lib/tax/business-ownership-packet-validation": { currentBusinessOwnershipStamp: async () => ({ stamp: null }), businessOwnershipPacketValidationError: async () => null },
    "@/lib/tax/filing-completeness": { validateFilingCompleteness: async () => ({ blockers: [] }) },
    "@/lib/tax/reconciliation-calculation": { validateAuthoritativeReconciliation: async () => ({ success: true, preview: { accountBalances: [{ id: "ba-1", bankName: "HBL", accountTitle: "HBL", accountNumberMasked: "****1234", openingBalance: 1000000, closingBalance: 2215000, currency: "PKR" }], netCashMovement: 0 } }) },
    "@/lib/tax/bank-profit-enablement": { bankProfitEnablement: () => ({ enabled: true, source: "default_on" }), isBankProfitPacketEnabled: () => true },
  });

  const calcRes = await load("app/actions/tax-calculation.ts").calculateTaxAction("draft-1", "ATL");
  assert.equal(calcRes.success, true, calcRes.error);
  assert.equal(calcRes.result.status, "ESTIMATE", calcRes.result.note);
  assert.equal(calcRes.result.taxWithheld, 285000); // 200,000 + 75,000 + 10,000
  assert.equal(calcRes.result.taxDue, 285000);
  assert.equal(calcRes.result.taxPayable, 0);

  state.draft.packetApprovalConfirmed = true;
  const packetAction = load("app/actions/packet.ts").generateFilingPacketAction;
  const pktRes = await packetAction("draft-1", { approvalConfirmed: true });
  assert.equal(pktRes.success, true, pktRes.error);
  assert.equal(state.packets.length, 1);

  const snapshot = JSON.parse(state.packets[0].snapshotJson);
  sharedRealSnapshot = snapshot;
  assert.ok(snapshot.otherSources?.bankProfit, "snapshot carries bankProfit");
  assert.ok(snapshot.otherSources?.taxDeductions, "snapshot carries cash dividend taxDeductions");
  assert.ok(snapshot.otherSources?.bonusShares, "snapshot carries §236Z bonusShares");

  // Validate BOTH domain packet validators on the produced snapshot
  const bpVal = load("lib/tax/bank-profit-packet-validation.ts").bankProfitPacketValidationError;
  const divVal = load("lib/tax/dividend-packet-validation.ts").dividendPacketValidationError;
  assert.equal(await bpVal(snapshot, "draft-1", "user-1"), null);
  assert.equal(await divVal(snapshot, "draft-1", "user-1"), null);

  state.driftInTx = { tamperBankDoc: true };
  assert.notEqual(await bpVal(snapshot, "draft-1", "user-1"), null);
  state.driftInTx = { tamperDivDoc: true };
  assert.notEqual(await divVal(snapshot, "draft-1", "user-1"), null);
  state.driftInTx = null;

  // Verify 7098 outflows contain all 3 sections cleanly (151, 150, 236Z) + 7034 + 7006
  const wealth = (Array.isArray(snapshot.portalFieldMap) ? snapshot.portalFieldMap.filter((f) => f.sourceGroup === "wealthFields") : snapshot.portalFieldMap?.wealthFields ?? snapshot.portalFieldMapDetailed?.wealthFields) || [];
  const out151 = wealth.find((f) => f.irisCode === "7098" && f.rowDescriptionIncludes === "Income tax deducted u/s 151");
  const out150 = wealth.find((f) => f.irisCode === "7098" && f.rowDescriptionIncludes === "Income tax deducted u/s 150");
  const out236z = wealth.find((f) => f.irisCode === "7098" && f.rowDescriptionIncludes === "Income tax deducted u/s 236Z");
  const adj7034 = wealth.find((f) => f.irisCode === "7034");
  const inv7006 = wealth.find((f) => f.irisCode === "7006");
  assert.equal(Number(out151?.ourAmount ?? out151?.value), 200000);
  assert.equal(Number(out150?.ourAmount ?? out150?.value), 75000);
  assert.equal(Number(out236z?.ourAmount ?? out236z?.value), 10000);
  assert.equal(Number(adj7034?.ourAmount ?? adj7034?.value), 100000);
  assert.equal(Number(inv7006?.ourAmount ?? inv7006?.value), 100000);

  // Both routes validate cleanly in Electron entry layers
  const bpEntry = require("../tr-filing-agent/iris-bank-profit-entry");
  const divEntry = require("../tr-filing-agent/iris-dividend-entry");
  const bpRoute = bpEntry.getBankProfitPacketRoute(snapshot);
  const divRoute = divEntry.getDividendPacketRoute(snapshot);
  assert.equal(bpRoute.active, true, bpRoute.reason);
  assert.equal(divRoute.active, true, divRoute.reason);

  // Transaction freshness catches mid-tx drift on EITHER source
  state.driftInTx = { tamperBankDoc: true };
  const bpDrift = await packetAction("draft-1", { approvalConfirmed: true });
  assert.equal(bpDrift.success, false);
  state.driftInTx = { tamperDividendDoc: true };
  const divDrift = await packetAction("draft-1", { approvalConfirmed: true });
  assert.equal(divDrift.success, false);
  state.driftInTx = null;
});

test("3. Electron preflights & row driver coordinate companion rows cleanly and reject drift/foreign rows", async () => {
  const bpExist = require("../tr-filing-agent/iris-bank-profit-existing-income");
  const divExist = require("../tr-filing-agent/iris-dividend-existing-income");
  const rowDriver = require("../tr-filing-agent/iris-bank-profit-row-driver");

  const bpRoute = {
    active: true,
    rows: [
      {
        documentId: "bp-1",
        irisCode: "64040052",
        label: "Profit on Debt u/s 151(1)(b) from Bank Accounts / Deposits",
        detailMode: "investment",
        investment: "HBL",
        contents: "PK001",
        values: [{ columnIndex: 0, value: "1000000" }, { columnIndex: 1, value: "150000" }],
      },
    ],
  };
  const divRoute = {
    active: true,
    agentFields: [
      { irisCode: "64030055", label: "Dividend u/s 150 @15%", values: [{ columnIndex: 0, value: "500000" }, { columnIndex: 1, value: "75000" }] },
    ],
    bonusSharesFields: [
      { irisCode: "64151351", label: "Bonus Shares u/s 236Z", values: [{ columnIndex: 0, value: "100000" }, { columnIndex: 1, value: "10000" }] },
    ],
  };

  // Idempotent preflight census containing BOTH Bank Profit (parent + detail) AND Cash Dividend on VIEW,
  // plus mirrored 64040052 + 64030055 + 64151351 on BONUS_VIEW (64000101)
  const matchingCensus = {
    complete: true,
    views: [
      {
        key: bpExist.VIEW,
        ok: true,
        dialogsOpen: false,
        rows: [
          { code: "64040052", description: "Profit on Debt u/s 151(1)(b) from Bank Accounts / Deposits", cells: [{ value: "1000000" }, { value: "150000" }] },
          { code: "64040052", description: "Profit on Debt u/s 151(1)(b) from Bank Accounts / Deposits - HBL - PK001", cells: [{ value: "1000000" }, { value: "150000" }] },
          { code: "64030055", description: "Dividend u/s 150 @15%", cells: [{ value: "500000" }, { value: "75000" }] },
        ],
      },
      {
        key: divExist.BONUS_VIEW,
        ok: true,
        dialogsOpen: false,
        rows: [
          { code: "64000101", description: "Final Tax", cells: [{ value: "" }, { value: "" }] },
          { code: "64040052", description: "Profit on Debt u/s 151(1)(b)", cells: [{ value: "1000000" }, { value: "150000" }] },
          { code: "64030055", description: "Dividend u/s 150 @15%", cells: [{ value: "500000" }, { value: "75000" }] },
          { code: "64151351", description: "Bonus Shares u/s 236Z", cells: [{ value: "100000" }, { value: "10000" }] },
        ],
      },
    ],
  };

  const divCheck = divExist.checkExistingDividendIncome(matchingCensus, divRoute, { companionBankProfitRows: bpRoute.rows });
  assert.equal(divCheck.ok, true, divCheck.reason);
  const bpCheck = bpExist.checkExistingBankProfitIncome(matchingCensus, bpRoute, { companionOtherSourcesCodes: ["64030055"] });
  assert.equal(bpCheck.ok, true, bpCheck.reason);

  // Foreign unapproved row on VIEW still blocked
  const foreignCensus = JSON.parse(JSON.stringify(matchingCensus));
  foreignCensus.views[0].rows.push({ code: "64040054", description: "Other Profit", cells: [{ value: "50000" }, { value: "7500" }] });
  assert.equal(bpExist.checkExistingBankProfitIncome(foreignCensus, bpRoute, { companionOtherSourcesCodes: ["64030055"] }).ok, false);

  // JSDOM row-driver test: companion 64030055 already checked+disabled in Final Tax picker
  const dom = new JSDOM(`<!doctype html><html><body>
    <app-nitr-wf-body>
      <div class="custom-tabs"><div class="sticky-tabs-head"><div class="head"><span class="title active">Data</span></div></div></div>
      <div class="body interface_21 active">
        <mat-expansion-panel>
          <mat-expansion-panel-header aria-expanded="true"><mat-panel-title>Other Sources</mat-panel-title></mat-expansion-panel-header>
          <button class="data-tab-left-btn active">Tax Deductions</button>
        </mat-expansion-panel>
        <mat-expansion-panel>
          <mat-expansion-panel-header class="mat-expanded" aria-expanded="true">Final Tax</mat-expansion-panel-header>
          <div class="heading-bar"><strong>Description</strong><strong>Code</strong><strong>Taxable Amount</strong><strong>Tax Deducted</strong><strong>Tax Chargeable</strong></div>
          <div class="tableRows dataRow" id="999919"><span class="row-description-text">Final Tax</span><span class="data-first-child">999919</span><button class="btn-section-add">+ Section</button></div>
          <div class="tableRows dataRow" id="64030055"><span class="row-description-text">Dividend u/s 150 @15%</span><span class="data-first-child">64030055</span><span class="columns-parent"><span class="data-middle-child-wapper"><input value="500000"></span><span class="data-middle-child-wapper"><input value="75000"></span><span class="data-middle-child-wapper"><input disabled value="75000"></span></span></div>
        </mat-expansion-panel>
      </div>
      <mat-dialog-container>
        <app-add-amount-code-row>
          <h6><span class="left">Add Final Tax</span></h6>
          <div class="source-card"><p>Dividend u/s 150 @15%</p><input type="checkbox" checked disabled></div>
          <div class="source-card"><p>Profit on Debt u/s 151(1)(b) from Bank Accounts / Deposits</p><input type="checkbox"></div>
          <button>ADD</button><button>Cancel</button>
        </app-add-amount-code-row>
      </mat-dialog-container>
    </app-nitr-wf-body>
  </body></html>`);
  global.window = dom.window;
  global.document = dom.window.document;
  dom.window.getComputedStyle = () => ({ display: "block", visibility: "visible", opacity: "1" });
  const scriptAllowed = rowDriver.buildPageScript({ op: "inspect" }, "64040052", { "64030055": "Dividend u/s 150 @15%" });
  const runDom = (s) => vm.runInNewContext(s, { window: dom.window, document: dom.window.document, Event: dom.window.Event, KeyboardEvent: dom.window.KeyboardEvent, getComputedStyle: dom.window.getComputedStyle });
  const resAllowed = runDom(scriptAllowed);
  assert.deepEqual([...resAllowed.existingSourceLabels], ["Dividend u/s 150 @15%"]);
  const scriptBlocked = rowDriver.buildPageScript({ op: "inspect" }, "64040052");
  const resBlocked = runDom(scriptBlocked);
  assert.deepEqual([...resBlocked.existingSourceLabels], []);
  // Also prove dialog_state flags an unrelated checked checkbox while permitting a companion target
  const dlgScript = rowDriver.buildPageScript({ op: "dialog_state", title: "Add Final Tax" }, "64040052", { "64030055": "Dividend u/s 150 @15%" });
  const dlgRes = runDom(dlgScript);
  assert.equal(dlgRes.status, "ok");
  assert.deepEqual([...dlgRes.checkedLabels], ["Dividend u/s 150 @15%"]);
});

test("4. Electron combined 7033 (including Bank Profit + Bonus-only non-zero 7033) + main.js end-to-end completion & Save/handoffScope", async () => {
  const bpEntry = require("../tr-filing-agent/iris-bank-profit-entry");
  const divEntry = require("../tr-filing-agent/iris-dividend-entry");
  const tourCensus = require("../tr-filing-agent/iris-tour-census");

  // Bank Profit (1,000,000) + Bonus Shares only (0 cash dividend, 100,000 bonus) -> expected7033 = 1,000,000 (blank 7033 MUST fail!)
  const bonusOnlyDivRoute = {
    active: true,
    agentFields: [],
    bonusSharesFields: [{ irisCode: "64151351", label: "Bonus", values: [{ columnIndex: 0, value: "100000" }, { columnIndex: 1, value: "10000" }] }],
    wealth: null,
    bonusSharesWealth: { finalTaxIncome: { expected: 0 }, inflowAdjustment: { amount: 100000 } },
  };
  const blank7033Tour = {
    complete: true,
    views: [{
      key: "116 - Wealth Statement > Reconciliation of Net Assets",
      rows: [
        { code: "7033", cells: [{ value: "" }] },
        { code: "7034", cells: [{ value: "100,000" }] },
        { code: "703000", cells: [{ value: "0" }] },
      ],
    }],
  };
  assert.equal(divEntry.readDividendWealthTotals(blank7033Tour, tourCensus.parseIrisAmount, bonusOnlyDivRoute, { expected7033Override: 1000000 }).ok, false);

  const filled7033Tour = {
    complete: true,
    views: [{
      key: "116 - Wealth Statement > Reconciliation of Net Assets",
      rows: [
        { code: "7033", cells: [{ value: "1,000,000" }] },
        { code: "7034", cells: [{ value: "100,000" }] },
        { code: "703000", cells: [{ value: "0" }] },
      ],
    }],
  };
  const proof = divEntry.readDividendWealthTotals(filled7033Tour, tourCensus.parseIrisAmount, bonusOnlyDivRoute, { expected7033Override: 1000000 });
  assert.equal(proof.ok, true, proof.reason);
  assert.equal(divEntry.checkDividendWealth(bonusOnlyDivRoute, proof.totals, tourCensus.parseIrisAmount, { expected7033Override: 1000000 }).ok, true);

  // Full main.js sandbox test exercising runRealIrisAutofill + buildHandoffScopeSummary
  const mainSrc = fs.readFileSync(path.join(root, "tr-filing-agent/main.js"), "utf8");
  const mainAst = ts.createSourceFile("main.js", mainSrc, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const extractFn = (name) => {
    const node = mainAst.statements.find((s) => ts.isFunctionDeclaration(s) && s.name?.text === name);
    if (!node) throw new Error(`Could not extract ${name}`);
    return mainSrc.slice(node.pos, node.end);
  };
  const os = require("node:os");

  let saveCalls = 0;
  let wealth7033 = "1500000";
  assert.ok(sharedRealSnapshot, "real snapshot produced by Test 2");
  const snapshot = JSON.parse(JSON.stringify(sharedRealSnapshot));
  const expectedCompanionTargets = Object.fromEntries(
    (snapshot.otherSources.taxDeductions.agentFields || []).map((f) => [String(f.irisCode), String(f.label)]),
  );

  const realNav = require("../tr-filing-agent/iris-navigation");
  const realFiller = require("../tr-filing-agent/iris-row-filler");
  const realTaxDed = require("../tr-filing-agent/iris-tax-deduction-driver");
  const realOtherWealth = require("../tr-filing-agent/iris-other-sources-wealth");
  const realTourCensus = require("../tr-filing-agent/iris-tour-census");
  const realWealthDriver = require("../tr-filing-agent/iris-wealth-driver");
  const censusCalls = [];

  const sandbox = {
    console,
    Date,
    Math,
    JSON,
    Set,
    Map,
    Array,
    Object,
    String,
    Number,
    Boolean,
    RegExp,
    Promise,
    Error,
    setTimeout,
    irisNavigation: {
      ...realNav,
      RETURN_WORKSPACE_PROBE: "workspaceProbe",
      navigateToSection: async () => ({ ok: true }),
      probeFrames: async () => ({
        frames: [{ document: { present: true, taxYear: 2026, originalFullYear: true, identityStatus: "match", formCode: "114(1)" }, dialogs: [] }],
      }),
      waitForTaxDeductionSectionReady: async () => ({ ok: true }),
    },
    irisRowFiller: {
      ...realFiller,
      flattenPortalFieldMap: (map) => Array.isArray(map) ? map : [...(map?.incomeFields || []), ...(map?.adjustableTaxFields || []), ...(map?.businessFields || []), ...(map?.wealthFields || [])],
      planPortalFieldEntries: (coded) => ({ groups: [{ sectionId: "wealth_reconciliation", fields: coded }], unlocated: [] }),
      packetPromisedIrisCodes: () => [],
      summarise: (rows) => ({ total: rows.length, filled: rows.filter((r) => ["filled", "already_correct"].includes(r.status)).length, skipped: rows.filter((r) => !["filled", "already_correct"].includes(r.status)).length, byStatus: {} }),
      describeFillSummary: () => "ok",
    },
    irisTourCensus: {
      ...realTourCensus,
      collectTotals: () => ({ "7033": wealth7033, "7034": "100000", "703000": "0" }),
      compareTypedEntries: (_tour, entries) => entries.map((e) => ({ key: e.key || `${e.irisCode}:${e.columnIndex ?? e.column}`, irisCode: e.irisCode, status: "match", expected: e.plannedValue ?? e.value, afterTabValue: e.plannedValue ?? e.value })),
      allEnteredEntriesReadBack: () => true,
      runCensusTour: async (_win, opts) => {
        const requested = new Set(opts?.onlyViews || []);
        censusCalls.push([...requested]);
        const allViews = [
          { key: "Other Sources > Tax Deductions", ok: true, dialogsOpen: false, rows: [] },
          { key: "Tax Chargeable / Payments > Withholding Tax", ok: true, dialogsOpen: false, rows: [] },
          { key: "116 - Wealth Statement > Personal Assets / Liabilities", ok: true, dialogsOpen: false, rows: [] },
          {
            key: "116 - Wealth Statement > Reconciliation of Net Assets",
            ok: true,
            dialogsOpen: false,
            rows: [
              { code: "7033", cells: [{ value: wealth7033 }] },
              { code: "7034", cells: [{ value: "100000" }] },
              { code: "703000", cells: [{ value: "0" }] },
            ],
          },
        ];
        return {
          complete: true,
          views: allViews.filter((v) => requested.size === 0 || requested.has(v.key)),
        };
      },
    },
    irisBankProfitEntry: {
      ...bpEntry,
      fillBankProfitEntries: async (_win, route, opts) => {
        assert.deepEqual(opts?.companionTargets, expectedCompanionTargets);
        return {
          ok: true,
          results: route.rows[0].values.map((v) => ({
            key: `bank_profit:${route.rows[0].documentId}:${route.rows[0].irisCode}:${v.columnIndex}`,
            irisCode: route.rows[0].irisCode,
            columnIndex: v.columnIndex,
            sourceGroup: "bankProfitFields",
            plannedValue: v.value,
            status: "filled",
          })),
        };
      },
      refreshIrisTotals: async () => ({ ok: true, status: "calculated" }),
      readBankProfitEntries: async (_win, route) => ({
        complete: true,
        checks: route.rows[0].values.map((v) => ({
          key: `bank_profit:${route.rows[0].documentId}:${route.rows[0].irisCode}:${v.columnIndex}`,
          documentId: route.rows[0].documentId,
          irisCode: route.rows[0].irisCode,
          columnIndex: v.columnIndex,
          status: "match",
        })),
      }),
    },
    irisDividendEntry: {
      ...divEntry,
      fillDividendEntries: async (_win, route) => ({
        ok: true,
        results: [
          ...route.agentFields.flatMap((f) => f.values.map((v) => ({ key: `div:${f.irisCode}:${v.columnIndex}`, irisCode: f.irisCode, columnIndex: v.columnIndex, plannedValue: v.value, sourceGroup: "incomeFields", censusView: "Other Sources > Tax Deductions", status: "filled" }))),
          ...route.bonusSharesFields.flatMap((f) => f.values.map((v) => ({ key: `div:${f.irisCode}:${v.columnIndex}`, irisCode: f.irisCode, columnIndex: v.columnIndex, plannedValue: v.value, sourceGroup: "incomeFields", censusView: "Tax Chargeable / Payments > Withholding Tax", status: "filled" }))),
        ],
      }),
    },
    irisBankProfitExistingIncome: { VIEW: "Other Sources > Tax Deductions", checkExistingBankProfitIncome: () => ({ ok: true, reason: "empty", conflicts: [] }) },
    irisDividendExistingIncome: { VIEW: "Other Sources > Tax Deductions", BONUS_VIEW: "Tax Chargeable / Payments > Withholding Tax", checkExistingDividendIncome: () => ({ ok: true, reason: "empty", conflicts: [] }) },
    irisCapitalGainEntry: { getCapitalGainPacketRoute: () => null },
    irisTaxDeductionDriver: realTaxDed,
    irisWealthDriver: {
      ...realWealthDriver,
      fillWealthRows: async (_win, fields) => ({
        ok: true,
        results: fields.map((f) => ({ key: `${f.irisCode}:${f.rowDescriptionIncludes || ""}`, irisCode: f.irisCode, plannedValue: String(f.ourAmount), sourceGroup: "wealthFields", status: "filled" })),
      }),
    },
    irisDepreciationDriver: { extractDepreciationPlan: () => null },
    irisBusinessDetailsDriver: { extractBusinessDetailsPlan: () => null },
    irisBalanceDriver: { extractBalanceSheetPlan: () => null },
    irisOtherSourcesPreviousReturn: { checkPreviousReturn: () => ({ ok: true, required: false }) },
    irisOtherSourcesWealth: realOtherWealth,
    irisSaveDraft: {
      ...require("../tr-filing-agent/iris-save-draft"),
      saveReturnDraft: async () => { saveCalls += 1; return { clicked: true, status: "saved_confirmed", dialog: { closed: true } }; },
      describeSaveOutcome: () => "Saved",
    },
    buildFbrHandoffRoute: (srcs) => ({ id: "bank_profit_dividend", label: "Bank Profit + Dividend", incomeSources: srcs }),
    getServicesAutofillRoute: (s) => ({ selected: false, active: false, incomeSources: s.filing.incomeSources }),
    ensureNavigationJobActive: async () => {},
    pushStatus: async () => {},
    lastSectionTour: null,
    launchState: { accountReference: "4210112345678" },
    activeJobExecutionLog: null,
    TAX_DEDUCTION_GRID_BY_CODE: { "64020004": "Adjustable Tax", "64020007": "Final Tax" },
    fs,
    path,
    getAgentLogDir: () => "/tmp",
    captureWindowScreenshot: async () => null,
    saveHtmlSnapshot: async () => null,
    writeCensusToDisk: async () => null,
    wealthReconciliation: require("../tr-filing-agent/wealth-reconciliation-check"),
    cashBaselineStore: require("../tr-filing-agent/cash-baseline-store"),
    irisBankCrossSectionGuard: { BUILD_TAG: "stub", checkBankCrossSection: async () => ({ paused: false, ok: true, results: [] }) },
    irisBalanceSheetDriver: {},
    irisBusinessDetailsDriver: {},
    irisBusinessRowDriver: {},
    irisDepreciationDriver: {},
    irisEmployerDriver: {},
    getCensusTourEnabled: () => true,
    getWealthAutofillEnabled: () => true,
    getServicesTaxDeductionAutofillEnabled: () => false,
    getRealAutofillMode: () => "live",
    getHandoffReviewAction: () => "portal_handoff_review",
    saveHtmlSnapshot: async () => null,
    loadLiveContext: async () => snapshot,
    loadTakenKeys: () => new Set(),
    captureWindow: async () => null,
    irisEmployerDriver: require("../tr-filing-agent/iris-employer-driver.js"),
    wealthReconciliation: require("../tr-filing-agent/wealth-reconciliation-check.js"),
    cashBaselineStore: require("../tr-filing-agent/cash-baseline-store.js"),
    pensionEntryHold: require("../tr-filing-agent/pension-guard").pensionEntryHold,
    TAX_DEDUCTION_GRID_BY_CODE: Object.freeze({ "64020004": "Adjustable Tax", "64020007": "Final Tax" }),
    getAgentLogDir: () => fs.mkdtempSync(path.join(os.tmpdir(), "agent-logs-")),
    fs,
    path,
    process: { env: {} },
    AGENT_NAME: require("../tr-filing-agent/branding.js").AGENT_NAME,
    brandWindow: require("../tr-filing-agent/branding.js").brandWindow,
    describeAutofillTotals: () => "totals",
    buildFinalTotalsCheck: () => ({ status: "ok" }),
  };

  vm.createContext(sandbox);
  const fns = [
    "runRealIrisAutofill",
    "buildHandoffScopeSummary",
    "getServicesPacketRoute",
    "getServicesAutofillFields",
    "getSalaryFieldsForServicesRoute",
    "resolveAutofillComputationsPlan",
    "getHandoffReviewAction",
    "hasConfirmedHandoffReview",
    "getEmployerReviewAction",
    "hasConfirmedEmployerReview",
    "runHandoffReviewTour",
    "buildHandoffReviewMessage",
    "autofillItemKey",
    "checkTakenOverEntry",
    "getEmployerAutofillEnabled",
  ];
  vm.runInContext(fns.map(extractFn).join("\n"), sandbox);

  const mockWin = { webContents: { executeJavaScript: async (code) => code === "workspaceProbe" ? { returnWorkspace: true, inputs: 4 } : null } };
  sandbox.ensureWorkerWindow = async () => mockWin;
  const jobContext = { filingPacket: { id: "pkt-1", snapshot }, snapshot };
  const job = { id: "job-1", resultJson: {} };

  const out = await sandbox.runRealIrisAutofill(jobContext, job, "live");
  assert.equal(out.paused, false, out.pauseMessage);
  assert.equal(saveCalls, 1);
  assert.equal(out.result.bankProfit.completion.ok, true, out.result.bankProfit.completion.reason);
  assert.equal(out.result.dividend.completion.ok, true, out.result.dividend.completion.reason);

  const scope = sandbox.buildHandoffScopeSummary(out.result.summary, false, [], {
    route: out.result.routeScope,
    bankProfit: out.result.bankProfit,
    dividend: out.result.dividend,
    save: out.result.save,
  });
  assert.equal(scope.bankProfit, "filled");
  assert.equal(scope.dividend, "filled");
  assert.ok(scope.label.includes("Bank Profit + Dividend"), scope.label);

  // Now prove failing closed: if IRIS 7033 reflects ONLY Bank Profit (1,000,000 instead of 1,500,000), Save is NOT clicked and run pauses!
  saveCalls = 0;
  wealth7033 = "1000000";
  const failOut = await sandbox.runRealIrisAutofill(jobContext, job, "live");
  assert.equal(failOut.paused, true);
  assert.equal(saveCalls, 0);
  assert.ok(/7033|1,500,000/.test(failOut.pauseMessage), failOut.pauseMessage);
});

test("5. All 13 visible TY2026 Bank Profit (5) + Dividend (8) categories run end-to-end from calculation/packet through un-mocked Electron runRealIrisAutofill + Save", async () => {
  const { Prisma } = require("@prisma/client");
  const os = require("node:os");
  const { renderWealthModal, renderWealthSection } = require("./lib/iris-wealth-dom-from-contract.cjs");
  const CNIC_DIGITS = "4210112345678";

  const bpCategories = [
    "bank-or-financial-institution-deposit",
    "government-securities-non-individual",
    "other-profit-on-debt",
    "sukuk-company",
    "sukuk-individual-aop-above-1m",
  ];
  const bpDocs = [
    makeBankCertDoc({
      id: "bp-1", subcategory: "bank-or-financial-institution-deposit",
      fields: { [L.printedSectionSubsection]: "Section 151(1)(b)", [L.instrumentCategory]: "Savings Deposit", [L.bankName]: "Meezan Bank", [L.accountNumber]: "0101001", [L.grossAnnualProfit]: 1000000, [L.withholdingRate]: "20%", [L.taxDeducted]: 200000, [L.netProfitCredited]: 800000 },
    }),
    makeBankCertDoc({
      id: "bp-2", subcategory: "government-securities-non-individual",
      fields: { [L.printedSectionSubsection]: "Section 151(1)(c)", [L.instrumentCategory]: "PIB Government Securities", [L.bankName]: "HBL", [L.accountNumber]: "0202002", [L.grossAnnualProfit]: 1000000, [L.withholdingRate]: "15%", [L.taxDeducted]: 150000, [L.netProfitCredited]: 850000 },
    }),
    makeBankCertDoc({
      id: "bp-3", subcategory: "other-profit-on-debt",
      fields: { [L.printedSectionSubsection]: "Section 151(1)(d)", [L.instrumentCategory]: "Term Finance Certificate", [L.bankName]: "UBL", [L.accountNumber]: "0303003", [L.grossAnnualProfit]: 1000000, [L.withholdingRate]: "15%", [L.taxDeducted]: 150000, [L.netProfitCredited]: 850000 },
    }),
    makeBankCertDoc({
      id: "bp-4", subcategory: "sukuk-company",
      fields: { [L.printedSectionSubsection]: "Section 151(1A)", [L.instrumentCategory]: "Corporate Sukuk A", [L.sukukHolderType]: "Company", [L.sukukReturnBand]: "above", [L.bankName]: "MCB", [L.accountNumber]: "0404004", [L.grossAnnualProfit]: 1000000, [L.withholdingRate]: "25%", [L.taxDeducted]: 250000, [L.netProfitCredited]: 750000 },
    }),
    makeBankCertDoc({
      id: "bp-5", subcategory: "sukuk-individual-aop-above-1m",
      fields: { [L.printedSectionSubsection]: "Section 151(1A)", [L.instrumentCategory]: "Individual Sukuk B", [L.sukukHolderType]: "Individual", [L.sukukReturnBand]: "above", [L.bankName]: "Bank Alfalah", [L.accountNumber]: "0505005", [L.grossAnnualProfit]: 2000000, [L.withholdingRate]: "12.5%", [L.taxDeducted]: 250000, [L.netProfitCredited]: 1750000 },
    }),
  ];
  const divCategories = [
    "ipp", "reit-and-other", "mutual-fund-proportional", "mutual-fund-debt-50-or-more",
    "reit-receives-from-spv", "other-recipient-from-spv", "exempt-loss-or-credit-company", "bonus-shares",
  ];
  const divDocs = [
    makeDividendCertDoc({ id: "div-1", subcategory: "ipp", company: "Hubco IPP", gross: 1000000, tax: 75000, net: 925000 }),
    makeDividendCertDoc({ id: "div-2", subcategory: "reit-and-other", company: "Engro Corp", gross: 1000000, tax: 150000, net: 850000 }),
    (() => {
      const d = makeDividendCertDoc({ id: "div-3", subcategory: "mutual-fund-proportional", company: "Meezan Balanced Fund", gross: 1000000, tax: 190000, net: 810000 });
      const parsed = JSON.parse(d.extractedData);
      parsed.fields.push({ label: "Debt-Derived Portion", value: 400000 }, { label: "Equity-Derived Portion", value: 600000 });
      d.extractedData = JSON.stringify(parsed);
      return d;
    })(),
    makeDividendCertDoc({ id: "div-4", subcategory: "mutual-fund-debt-50-or-more", company: "HBL Money Market Fund", gross: 1000000, tax: 250000, net: 750000 }),
    makeDividendCertDoc({ id: "div-5", subcategory: "reit-receives-from-spv", company: "Dolmen REIT", gross: 500000, tax: 0, net: 500000 }),
    makeDividendCertDoc({ id: "div-6", subcategory: "other-recipient-from-spv", company: "SPV Power Ltd", gross: 1000000, tax: 350000, net: 650000 }),
    makeDividendCertDoc({ id: "div-7", subcategory: "exempt-loss-or-credit-company", company: "Exempt Co Ltd", gross: 1000000, tax: 250000, net: 750000 }),
    makeDividendCertDoc({ id: "div-8", subcategory: "bonus-shares", company: "Lucky Cement Bonus", gross: 1000000, tax: 100000, net: 900000 }),
  ];
  const bsDoc = { id: "bs-doc-1", documentType: "bank_statement", bankAccountId: "ba-1", extractionStatus: "MAPPED", extractedData: null };
  const cnicDoc = { id: "cnic-doc-1", documentType: "cnic", bankAccountId: null, extractionStatus: "MAPPED", extractedData: null };
  const stmtTx = [
    { id: "tx-1", bankAccountId: "ba-1", bankStatementId: "bs-1", transactionDate: new Date("2026-03-01"), description: "Profit credit", debit: new Prisma.Decimal(0), credit: new Prisma.Decimal(5000000), classificationStatus: "APPROVED", suggestedEntryType: "INCOME", suggestedCategory: "BANK_PROFIT", giftDonorId: null },
    { id: "tx-2", bankAccountId: "ba-1", bankStatementId: "bs-1", transactionDate: new Date("2026-04-01"), description: "Dividend credit", debit: new Prisma.Decimal(0), credit: new Prisma.Decimal(5235000), classificationStatus: "APPROVED", suggestedEntryType: "INCOME", suggestedCategory: "DIVIDEND", giftDonorId: null },
  ];

  const state = {
    draft: {
      id: "draft-all-13",
      userId: "user-1",
      taxYear: 2026,
      filerType: "myself",
      residencyStatus: "resident",
      incomeSources: JSON.stringify(["bank_profit", "dividend"]),
      taxpayerCnic: CNIC_DIGITS,
      taxpayerName: "All Categories User",
      taxpayerDateOfBirth: null,
      readinessChecks: "[]",
      servicesAccountingMethod: "CASH",
      salaryPercentage: 0,
      taxWithheld: new Prisma.Decimal(0),
      taxPayable: new Prisma.Decimal(0),
      refundDue: new Prisma.Decimal(0),
      totalIncome: new Prisma.Decimal(0),
      taxableIncome: new Prisma.Decimal(0),
      taxCalculationStatus: "ESTIMATE",
      taxRuleSetVersion: "ty2026-v1",
      taxCalculationRevision: "rev-0",
      packetApprovalConfirmed: true,
      netAssetsPreviousYear: new Prisma.Decimal(1000000),
      previousReturnTaxYear: 2025,
      previousReturnDocumentId: "prev-1",
      taxpayerListStatus: "ATL",
      reconciliationStatus: "RECONCILED",
      reconciliationGap: new Prisma.Decimal(0),
      otherAssetsTotal: 0,
      personalExpensesTotal: 0,
      netCashMovement: null,
      businessOpeningCapital: null,
      businessDrawings: null,
      businessClosingCapital: null,
      businessAccountsReady: null,
      salaryCertificateTaxWithheld: null,
      salaryCertificateGrossSalary: null,
      pensionDetailsJson: null,
      updatedAt: new Date("2026-11-01T00:00:00Z"),
    },
    docs: [...bpDocs, ...divDocs],
    selections: [
      ...bpCategories.map((s) => ({ source: "bank_profit", subcategory: s, status: "SELECTED", services154AFinalTaxConfirmed: false, detailsJson: "{}" })),
      ...divCategories.map((s) => ({ source: "dividend", subcategory: s, status: "SELECTED", services154AFinalTaxConfirmed: false, detailsJson: "{}" })),
    ],
    ledger: [
      { id: "le-1", entryType: "INCOME", category: "BANK_PROFIT", amount: new Prisma.Decimal(5000000), description: "BP net", bankAccountId: "ba-1", entryDate: new Date("2026-03-01"), sourceDocumentId: "bs-1", sourceTransactionId: null, giftDonorId: null },
      { id: "le-2", entryType: "INCOME", category: "DIVIDEND", amount: new Prisma.Decimal(5235000), description: "Div net", bankAccountId: "ba-1", entryDate: new Date("2026-04-01"), sourceDocumentId: "bs-1", sourceTransactionId: null, giftDonorId: null },
      { id: "le-3", entryType: "EXPENSE", category: "TAX_PAYMENT", amount: new Prisma.Decimal(100000), description: "Bonus 236Z tax", bankAccountId: "ba-1", entryDate: new Date("2026-05-01"), sourceDocumentId: "bs-1", sourceTransactionId: null, giftDonorId: null },
    ],
    lines: [],
    packets: [],
  };

  const prisma = {
    user: { findUnique: async () => ({ id: "user-1", dateOfBirth: null, cnic: CNIC_DIGITS }) },
    filingDraft: {
      findFirst: async () => ({ ...state.draft, taxpayerCnic: CNIC_DIGITS, taxpayerListStatus: "ATL", incomeSelections: state.selections }),
      findUnique: async () => ({ ...state.draft, taxpayerCnic: CNIC_DIGITS }),
      update: async ({ data }) => { Object.assign(state.draft, data); return state.draft; },
    },
    ledgerEntry: { findMany: async () => state.ledger },
    taxCredit: { findMany: async () => [] },
    filingTaxCredit: { findMany: async () => [] },
    document: {
      findMany: async ({ where } = {}) => {
        if (where?.documentType) return state.docs.filter((d) => d.documentType === where.documentType);
        return [...state.docs, bsDoc, cnicDoc];
      },
      findFirst: async () => ({ id: "prev-1", extractionStatus: "MAPPED", extractedData: JSON.stringify({ fields: [{ label: "Net Assets Previous Year (PKR)", value: 1000000 }, { label: "Tax Year", value: 2025 }] }) }),
    },
    filingIncomeSelection: {
      findMany: async ({ where } = {}) => where?.source ? state.selections.filter((s) => s.source === where.source) : state.selections,
    },
    filingTaxCalculationLine: {
      findMany: async () => state.lines,
      deleteMany: async () => { state.lines = []; },
      createMany: async ({ data }) => { state.lines.push(...data); },
    },
    bankAccount: {
      findMany: async () => [{ id: "ba-1", bankName: "HBL", accountLabel: "Main", accountTitle: "HBL", accountNumberMasked: "****1234", iban: "PK36SCBL0000001123456702", openingBalance: new Prisma.Decimal(1000000), closingBalance: new Prisma.Decimal(11135000), currency: "PKR" }],
    },
    bankStatement: { findMany: async () => [{ id: "bs-1", bankAccountId: "ba-1", sourceDocumentId: "bs-doc-1", currency: "PKR", periodStart: new Date("2025-07-01"), periodEnd: new Date("2026-06-30") }] },
    filingExpense: { findMany: async () => [] },
    filingAsset: { findMany: async () => [] },
    bankTransaction: { findMany: async () => stmtTx },
    filingPacket: {
      findFirst: async () => null,
      updateMany: async () => ({ count: 0 }),
      create: async ({ data }) => { const row = { id: `pkt-${state.packets.length + 1}`, ...data }; state.packets.push(row); return row; },
    },
    localAgentJob: { updateMany: async () => ({ count: 0 }) },
    fbrConnection: { updateMany: async () => ({ count: 0 }) },
    $transaction: async (fn) => fn(prisma),
  };

  const completenessLoader = createTsLoader({ "@/lib/prisma": { prisma } });
  const compRes = await completenessLoader("lib/tax/filing-completeness.ts").validateFilingCompleteness(
    { draftId: "draft-all-13", userId: "user-1" },
    prisma,
  );
  assert.equal(compRes.blockers.length, 0, JSON.stringify(compRes.blockers));

  const load = createTsLoader({
    "@/lib/prisma": { prisma },
    "next-auth/next": { getServerSession: async () => ({ user: { email: "test@example.com" } }) },
    "@/lib/auth": { authOptions: {} },
    "next/cache": { revalidatePath: () => {} },
    "@/app/actions/notifications": { createNotification: async () => {} },
    "@/app/actions/fbr": { refreshFilingPacketSummary: async () => {} },
    "@/lib/tax/business-ownership-packet-validation": { currentBusinessOwnershipStamp: async () => ({ stamp: null }), businessOwnershipPacketValidationError: async () => null },
    "@/lib/tax/reconciliation-calculation": { validateAuthoritativeReconciliation: async () => ({ success: true, preview: { accountBalances: [{ id: "ba-1", bankName: "HBL", accountTitle: "HBL", accountNumberMasked: "****1234", openingBalance: 1000000, closingBalance: 11135000, currency: "PKR" }], netCashMovement: 0 } }) },
    "@/lib/tax/bank-profit-enablement": { bankProfitEnablement: () => ({ enabled: true, source: "default_on" }), isBankProfitPacketEnabled: () => true },
  });

  const calc = await load("app/actions/tax-calculation.ts").calculateTaxAction("draft-all-13", "ATL");
  assert.equal(calc.success, true, calc.error);
  assert.equal(calc.result.status, "ESTIMATE", calc.result.note);
  assert.equal(calc.result.taxableIncome, 13500000);
  assert.equal(calc.result.taxDue, 2365000);
  assert.equal(calc.result.taxWithheld, 2365000);
  assert.equal(calc.result.taxPayable, 0);

  state.draft.packetApprovalConfirmed = true;
  const pktRes = await load("app/actions/packet.ts").generateFilingPacketAction("draft-all-13", { approvalConfirmed: true });
  assert.equal(pktRes.success, true, pktRes.error);

  const rawSnap = JSON.parse(state.packets[0].snapshotJson);
  const { flattenPortalFieldMap } = load("lib/tax/portal-field-map.ts");
  const snapshot = {
    ...rawSnap,
    taxYear: rawSnap.filing.taxYear,
    portalFieldMapDetailed: rawSnap.portalFieldMap,
    portalFieldMap: flattenPortalFieldMap(rawSnap.portalFieldMap),
  };

  const bpRoute = require("../tr-filing-agent/iris-bank-profit-entry").getBankProfitPacketRoute(snapshot);
  const divRoute = require("../tr-filing-agent/iris-dividend-entry").getDividendPacketRoute(snapshot);
  assert.equal(bpRoute.active, true, bpRoute.reason);
  assert.equal(bpRoute.rows.length, 5);
  assert.equal(divRoute.active, true, divRoute.reason);
  assert.equal(divRoute.agentFields.length, 6); // 8 categories merged into 6 Cash Dividend rows + 1 Bonus Shares row
  assert.equal(divRoute.bonusSharesFields.length, 1);

  const bpRowDriver = require("../tr-filing-agent/iris-bank-profit-row-driver");
  const divEntry = require("../tr-filing-agent/iris-dividend-entry");
  const OTHER_SOURCES_CATALOG = [
    ...Object.entries(bpRowDriver.BANK_PROFIT_TARGETS).map(([code, label]) => ({ code, label, direct: bpRowDriver.SUKUK_CODES.includes(code) })),
    ...Object.entries(divEntry.CASH_DIVIDEND_LABELS).map(([code, label]) => ({ code, label, direct: true })),
  ];
  const BONUS_CATALOG = Object.entries(divEntry.BONUS_SHARES_LABELS).map(([code, label]) => ({ code, label, direct: true }));

  const reconDefaultDoc = new JSDOM(renderWealthSection("reconciliation-default.html")).window.document;
  const assetsDefaultDoc = new JSDOM(renderWealthSection("assets-default.html")).window.document;
  const fullReconDoc = new JSDOM(renderWealthSection("reconciliation-with-expenses-and-outflow.html")).window.document;
  const investPageDoc = new JSDOM(renderWealthSection("assets-with-investment.html")).window.document;
  const ddd = `<div class="columns-parent"><div class="data-middle-child-wapper"><input disabled></div><div class="data-middle-child-wapper"><input disabled></div><div class="data-middle-child-wapper"><input disabled></div></div>`;

  const dom = new JSDOM(`<!doctype html><html><body>
    <app-nitr-workflow>
      <app-wf-header><h6>Year 2026</h6><span>114(1) Return</span><p>Registration No: ${CNIC_DIGITS}</p></app-wf-header>
      <app-nitr-wf-body>
        <div class="custom-tabs">
          <div class="sticky-tabs-head"><div class="head"><span class="title active">Data</span></div></div>
          <div class="body interface_21 active">
            <div class="left-nav">
              <mat-expansion-panel id="nav-other">
                <mat-expansion-panel-header class="mat-expanded" aria-expanded="true"><mat-panel-title>Other Sources</mat-panel-title></mat-expansion-panel-header>
                <div class="mat-expansion-panel-content"><button class="data-tab-left-btn active">Tax Deductions</button></div>
              </mat-expansion-panel>
              <mat-expansion-panel id="nav-wht">
                <mat-expansion-panel-header class="mat-expanded" aria-expanded="true"><mat-panel-title>Tax Chargeable / Payments</mat-panel-title></mat-expansion-panel-header>
                <div class="mat-expansion-panel-content"><button class="data-tab-left-btn">Withholding Tax</button></div>
              </mat-expansion-panel>
              <mat-expansion-panel id="nav-wealth">
                <mat-expansion-panel-header class="mat-expanded" aria-expanded="true"><mat-panel-title>116 - Wealth Statement</mat-panel-title></mat-expansion-panel-header>
                <div class="mat-expansion-panel-content">
                  <button class="data-tab-left-btn">Personal Assets / Liabilities</button>
                  <button class="data-tab-left-btn">Reconciliation of Net Assets</button>
                </div>
              </mat-expansion-panel>
            </div>
            <button class="calbtn">Calculate</button>
            <div id="tab-other">
              <mat-expansion-panel id="panel-final-other">
                <mat-expansion-panel-header class="mat-expanded" aria-expanded="true"><mat-panel-title>Final Tax</mat-panel-title></mat-expansion-panel-header>
                <div class="mat-expansion-panel-content">
                  <div class="heading-bar"><strong>Description</strong><strong>Code</strong><strong>Taxable Amount</strong><strong>Tax Deducted</strong><strong>Tax Chargeable</strong></div>
                  <div class="tableRows dataRow" id="999919"><span class="row-description-text">Final Tax</span><span class="data-first-child">999919</span>${ddd}<button class="btn-section-add">+ Section</button></div>
                  <div class="grid-body-other"></div>
                </div>
              </mat-expansion-panel>
            </div>
            <div id="tab-wht" style="display:none">
              <mat-expansion-panel id="panel-final-wht">
                <mat-expansion-panel-header class="mat-expanded" aria-expanded="true"><mat-panel-title>Final Tax</mat-panel-title></mat-expansion-panel-header>
                <div class="mat-expansion-panel-content">
                  <div class="heading-bar"><strong>Description</strong><strong>Code</strong><strong>Taxable Amount</strong><strong>Tax Deducted</strong><strong>Tax Chargeable</strong></div>
                  <div class="tableRows dataRow" id="64000101"><span class="row-description-text">Final Tax</span><span class="data-first-child">64000101</span>${ddd}<button class="btn-section-add">+ Section</button></div>
                  <div class="grid-body-wht"></div>
                </div>
              </mat-expansion-panel>
            </div>
            <div id="tab-wealth-assets" style="display:none"></div>
            <div id="tab-wealth-recon" style="display:none"></div>
          </div>
        </div>
        <div class="lowermenu">
          <button class="correspondance-lowermenu-bar-item" style="opacity:1"><i class="fa fa-save"></i>Save</button>
        </div>
      </app-nitr-wf-body>
    </app-nitr-workflow>
  </body></html>`, { url: "https://iris.fbr.gov.pk/eForm", runScripts: "outside-only" });

  const { window } = dom;
  const doc = window.document;
  window.innerWidth = 1400; window.innerHeight = 900;
  const origGetComputedStyle = window.getComputedStyle.bind(window);
  window.getComputedStyle = (el) => {
    const cs = origGetComputedStyle(el);
    return new Proxy(cs, { get: (t, p) => (p === "opacity" ? (t.opacity || "1") : (typeof t[p] === "function" ? t[p].bind(t) : t[p])) });
  };
  window.HTMLElement.prototype.scrollIntoView = () => {};
  window.HTMLElement.prototype.getClientRects = function () {
    let cur = this;
    while (cur && cur.nodeType === 1) {
      if (cur.style && cur.style.display === "none") return [];
      cur = cur.parentElement;
    }
    return [{ width: 100, height: 20 }];
  };
  window.HTMLElement.prototype.getBoundingClientRect = function () {
    return this.getClientRects().length ? { left: 10, top: 10, right: 110, bottom: 30, width: 100, height: 20 } : { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
  };
  doc.elementFromPoint = () => doc.querySelector("mat-dialog-container") || doc.querySelector("button.correspondance-lowermenu-bar-item") || doc.querySelector("#panel-final-other > mat-expansion-panel-header");

  const assetsHolder = doc.querySelector("#tab-wealth-assets");
  assetsHolder.appendChild(doc.importNode(assetsDefaultDoc.querySelector(".iris-data"), true));
  const reconHolder = doc.querySelector("#tab-wealth-recon");
  reconHolder.appendChild(doc.importNode(reconDefaultDoc.querySelector(".iris-data"), true));
  const reconGrid = reconHolder.querySelector(".iris-data");
  function makeReconSummaryRow(code, desc, initialVal = "0", editable = false) {
    const r = doc.createElement("div"); r.className = "tableRows dataRow"; r.id = code;
    const d = doc.createElement("span"); d.className = "row-description-text"; d.textContent = desc;
    const c = doc.createElement("span"); c.className = "data-first-child"; c.textContent = code;
    const cols = doc.createElement("div"); cols.className = "columns-parent";
    const w = doc.createElement("div"); w.className = "data-middle-child-wapper";
    const inp = doc.createElement("input"); if (!editable) inp.disabled = true; inp.value = initialVal;
    w.appendChild(inp); cols.appendChild(w); r.append(d, c, cols);
    return r;
  }
  if (!reconHolder.querySelector(`[id="7033"]`)) reconGrid.appendChild(makeReconSummaryRow("7033", "Income Declared as per Return for the year subject to Final / Fixed / Minimum / Average / Relevant / Reduced Tax", "0"));
  if (!reconHolder.querySelector(`[id="7034"]`)) {
    const row7034 = doc.importNode(fullReconDoc.querySelector(`[id="7098"]`), true);
    row7034.id = "7034";
    row7034.querySelector(".row-description-text").textContent = "Adjustments in Inflows";
    row7034.querySelector(".data-first-child").textContent = "7034";
    reconGrid.appendChild(row7034);
  }
  if (!reconHolder.querySelector(`[id="703000"]`)) reconGrid.appendChild(makeReconSummaryRow("703000", "Unreconciled Amount", "0"));
  if (!reconHolder.querySelector(`[id="703002"]`)) reconGrid.appendChild(makeReconSummaryRow("703002", "Net Assets Current Year", "0"));
  if (!reconHolder.querySelector(`[id="703001"]`)) reconGrid.appendChild(makeReconSummaryRow("703001", "Net Assets Previous Year", "1000000"));

  const investmentTemplates = [...investPageDoc.querySelectorAll(`[id="7006"]`)];
  const reconOutflowChildTemplate = [...fullReconDoc.querySelectorAll(`[id="7098"]`)].find((r) => r.querySelector(".data-middle-child-wapper input:not([disabled])"));
  const RATE_MAP = {
    "64040052": 0.20, "64040053": 0.15, "64040054": 0.15, "64330056": 0.25, "64330055": 0.125,
    "64030052": 0.075, "64030055": 0.15, "64330066": 0, "64030064": 0.35, "64030090": 0.25, "64151351": 0.10,
  };
  function createGridRow(code, label, isChild, detailAllowed) {
    const row = doc.createElement("div");
    row.className = "tableRows dataRow" + (isChild ? " section-detail-child-row" : "");
    row.id = code;
    const desc = doc.createElement("span"); desc.className = "row-description-text"; desc.textContent = label;
    const ccell = doc.createElement("span"); ccell.className = "data-first-child"; ccell.textContent = code;
    const cols = doc.createElement("div"); cols.className = "columns-parent";
    const disPattern = !detailAllowed ? [false, false, true] : isChild ? [false, false, false] : [true, true, true];
    for (const dis of disPattern) {
      const wrap = doc.createElement("div"); wrap.className = "data-middle-child-wapper";
      const inp = doc.createElement("input"); if (dis) inp.disabled = true;
      wrap.appendChild(inp); cols.appendChild(wrap);
    }
    row.append(desc, ccell, cols);
    if (detailAllowed && !isChild) {
      const add = doc.createElement("button");
      add.id = "add-adjustable-tax-generic"; add.setAttribute("title", "Add"); add.setAttribute("fonticon", "add");
      add.onclick = () => {
        const dlg = doc.createElement("mat-dialog-container");
        dlg.innerHTML = `<h6 mat-dialog-title><span class="left">Investment</span></h6><input placeholder="Investment" maxlength="50"><textarea placeholder="Enter details like Account, Bond or Certificates, Current or Savings, Name of Institution"></textarea><button>Cancel</button><button>ADD</button>`;
        const btns = dlg.querySelectorAll("button");
        btns[0].onclick = () => dlg.remove();
        btns[1].onclick = () => {
          const inv = dlg.querySelector("input").value;
          const cont = dlg.querySelector("textarea").value;
          row.after(createGridRow(code, `${label} - ${inv} - ${cont}`, true, true));
          dlg.remove();
        };
        doc.body.appendChild(dlg);
      };
      row.appendChild(add);
    }
    return row;
  }
  function openSectionPicker(title, catalog, gridBody) {
    const dlg = doc.createElement("mat-dialog-container");
    const app = doc.createElement("app-add-amount-code-row");
    const h = doc.createElement("h6"); h.setAttribute("mat-dialog-title", ""); h.innerHTML = `<span class="left">${title}</span>`;
    app.append(h, Object.assign(doc.createElement("input"), { placeholder: "Search" }));
    const present = new Set(Array.from(gridBody.querySelectorAll(".tableRows.dataRow[id]")).map((r) => r.id));
    for (const item of catalog) {
      const card = doc.createElement("div"); card.className = "source-card";
      const mcb = doc.createElement("mat-checkbox");
      const inp = doc.createElement("input"); inp.type = "checkbox";
      if (present.has(item.code)) { inp.checked = true; inp.disabled = true; card.classList.add("source-card--checked"); mcb.classList.add("mat-mdc-checkbox-checked"); inp.classList.add("mdc-checkbox--selected"); }
      const p = doc.createElement("p"); p.textContent = item.label;
      mcb.append(inp); card.append(mcb, p);
      inp.onchange = () => { card.classList.toggle("source-card--checked", inp.checked); mcb.classList.toggle("mat-mdc-checkbox-checked", inp.checked); };
      app.appendChild(card);
    }
    const cancel = Object.assign(doc.createElement("button"), { textContent: "Cancel", onclick: () => dlg.remove() });
    const add = Object.assign(doc.createElement("button"), {
      textContent: "ADD",
      onclick: () => {
        for (const card of dlg.querySelectorAll(".source-card")) {
          const inp = card.querySelector("input");
          if (inp.checked && !inp.disabled) {
            const item = catalog.find((c) => c.label === card.querySelector("p").textContent);
            gridBody.appendChild(createGridRow(item.code, item.label, false, !item.direct));
          }
        }
        dlg.remove();
      },
    });
    app.append(cancel, add); dlg.appendChild(app); doc.body.appendChild(dlg);
  }
  doc.querySelector(`[id="999919"] .btn-section-add`).onclick = () => openSectionPicker("Add Final Tax", OTHER_SOURCES_CATALOG, doc.querySelector(".grid-body-other"));
  doc.querySelector(`[id="64000101"] .btn-section-add`).onclick = () => openSectionPicker("Add Final Tax", BONUS_CATALOG, doc.querySelector(".grid-body-wht"));

  function refreshWealthButtons(dialog) {
    const kind = dialog.dataset.kind;
    const btns = [...dialog.querySelectorAll("mat-dialog-actions button, .dialog-footer button")];
    const byText = (t) => btns.find((b) => b.textContent.trim().toLowerCase() === t);
    if (kind === "financial") byText("add").disabled = ![...dialog.querySelectorAll(".source-card input[type=checkbox]")].some((b) => b.checked && !b.disabled);
    else if (kind === "inflow") byText("add").disabled = !dialog.querySelector("textarea").value.trim();
    else if (kind === "outflow") byText("save").disabled = !dialog.querySelector("textarea").value.trim();
    else if (kind === "investment") {
      const btn = byText("submit") || byText("add");
      if (btn) btn.disabled = !(dialog.querySelector(`input[placeholder="Investment"]`).value.trim() && dialog.querySelector("textarea").value.trim());
    }
  }
  function openWealthDialog(kind) {
    const map = { financial: "modal-financial-assets.html", inflow: "modal-inflow.html", outflow: "modal-outflow.html", investment: "modal-investment.html" };
    const src = new JSDOM(renderWealthModal(map[kind])).window.document.querySelector("mat-dialog-container");
    const dlg = doc.importNode(src, true);
    dlg.dataset.kind = kind;
    doc.body.appendChild(dlg);
    if (kind === "financial") {
      for (const card of dlg.querySelectorAll(".source-card")) {
        if (/investments \/ stocks/i.test(card.querySelector("p").textContent.trim()) && doc.querySelector(`#tab-wealth-assets [id="7006"]`)) {
          const box = card.querySelector("input[type=checkbox]"); box.checked = true; box.disabled = true;
        }
      }
    }
    refreshWealthButtons(dlg);
  }
  doc.addEventListener("input", (e) => { const d = e.target.closest?.("mat-dialog-container"); if (d && d.dataset.kind) refreshWealthButtons(d); });
  doc.addEventListener("change", (e) => { const d = e.target.closest?.("mat-dialog-container"); if (d && d.dataset.kind) refreshWealthButtons(d); });
  doc.addEventListener("click", (e) => {
    const el = e.target;
    const dlg = el.closest?.("mat-dialog-container");
    const row = el.closest?.(".tableRows");
    if (!dlg && el.matches?.("button.btn-section-add") && row?.id === "999901") { openWealthDialog("financial"); return; }
    if (!dlg && el.matches?.("mat-icon.btn-purple") && row) {
      if (row.id === "7034") openWealthDialog("inflow");
      if (row.id === "7098") openWealthDialog("outflow");
      if (row.id === "7006") openWealthDialog("investment");
      return;
    }
    if (!dlg || !dlg.dataset.kind) return;
    const btn = el.closest("button");
    if (!btn || btn.disabled) return;
    const label = btn.textContent.trim().toLowerCase();
    const kind = dlg.dataset.kind;
    if (label === "cancel" || label === "close") { dlg.remove(); return; }
    if (label === "add" && kind === "financial") {
      const wantsInv = [...dlg.querySelectorAll(".source-card")].some((c) => { const b = c.querySelector("input"); return b.checked && !b.disabled && /investments \/ stocks/i.test(c.querySelector("p").textContent); });
      if (wantsInv) {
        const summary = doc.importNode(investmentTemplates[0], true);
        for (const i of summary.querySelectorAll("input")) { i.value = ""; i.removeAttribute("value"); }
        doc.querySelector(`#tab-wealth-assets [id="999901"]`).after(summary);
      }
      dlg.remove();
    } else if (label === "add" && kind === "inflow") {
      const text = dlg.querySelector("textarea").value.trim();
      const fresh = doc.importNode(reconOutflowChildTemplate, true);
      fresh.id = "7034"; fresh.querySelector("input").value = "";
      fresh.querySelector(".row-description-text").textContent = `Adjustments in Inflows - ${text}`;
      [...doc.querySelectorAll(`#tab-wealth-recon [id="7034"]`)].slice(-1)[0].after(fresh);
      dlg.remove();
    } else if (label === "save" && kind === "outflow") {
      const text = dlg.querySelector("textarea").value.trim();
      const fresh = doc.importNode(reconOutflowChildTemplate, true);
      fresh.querySelector("input").value = "";
      fresh.querySelector(".row-description-text").textContent = `Adjustments in Outflows - ${text}`;
      [...doc.querySelectorAll(`#tab-wealth-recon [id="7098"]`)].slice(-1)[0].after(fresh);
      dlg.remove();
    } else if ((label === "submit" || label === "add") && kind === "investment") {
      const title = dlg.querySelector(`input[placeholder="Investment"]`).value.trim();
      const contents = (dlg.querySelector("textarea")?.value || "").trim();
      const fresh = doc.importNode(investmentTemplates[1], true);
      fresh.querySelector("input").value = "";
      fresh.querySelector(".row-description-text").textContent = contents ? `Investments / Stocks / Bonds / etc. - ${title} - ${contents}` : `Investments / Stocks / Bonds / etc. - ${title}`;
      [...doc.querySelectorAll(`#tab-wealth-assets [id="7006"]`)].slice(-1)[0].after(fresh);
      dlg.remove();
    }
  }, true);

  function recomputeIris() {
    let total7033 = 0;
    for (const row of doc.querySelectorAll("#tab-other .tableRows.dataRow[id]")) {
      if (row.id === "999919") continue;
      if (!row.classList.contains("section-detail-child-row") && ["64040052", "64040053", "64040054"].includes(row.id)) continue;
      const inputs = row.querySelectorAll(".columns-parent input");
      if (inputs.length === 3 && inputs[0].value) {
        const g = Number(inputs[0].value.replace(/,/g, "")) || 0;
        total7033 += g;
        const r = RATE_MAP[row.id];
        if (r !== undefined) inputs[2].value = String(Math.round(g * r));
      }
    }
    const row7033 = doc.querySelector(`#tab-wealth-recon [id="7033"] input`);
    if (row7033) row7033.value = String(total7033);
    const numInputs = (sel) => [...doc.querySelectorAll(sel)].reduce((s, i) => s + (Number(String(i.value || "").replace(/,/g, "")) || 0), 0);
    const sum7034 = numInputs(`#tab-wealth-recon [id="7034"] input:not([disabled])`);
    const parent7034 = doc.querySelector(`#tab-wealth-recon [id="7034"] input[disabled]`);
    if (parent7034) parent7034.value = String(sum7034);
    const sum7098 = numInputs(`#tab-wealth-recon [id="7098"] input:not([disabled])`);
    const parent7098 = doc.querySelector(`#tab-wealth-recon [id="7098"] input[disabled]`);
    if (parent7098) parent7098.value = String(sum7098);
    const sum7006 = numInputs(`#tab-wealth-assets [id="7006"] input:not([disabled])`);
    const parent7006 = doc.querySelector(`#tab-wealth-assets [id="7006"] input[disabled]`);
    if (parent7006) parent7006.value = String(sum7006);
    const row703000 = doc.querySelector(`#tab-wealth-recon [id="703000"] input`);
    if (row703000) row703000.value = (total7033 === 12500000 && sum7034 === 1000000 && sum7098 === 2365000 && sum7006 === 1000000) ? "0" : "999999";
  }
  doc.querySelector("button.calbtn").onclick = recomputeIris;
  const TAB_VIEWS = {
    "Tax Deductions": "#tab-other",
    "Withholding Tax": "#tab-wht",
    "Personal Assets / Liabilities": "#tab-wealth-assets",
    "Reconciliation of Net Assets": "#tab-wealth-recon",
  };
  for (const btn of doc.querySelectorAll(".data-tab-left-btn")) {
    btn.onclick = () => {
      for (const b of doc.querySelectorAll(".data-tab-left-btn")) b.classList.remove("active");
      btn.classList.add("active");
      const name = btn.textContent.replace(/\s+/g, " ").trim();
      for (const [k, sel] of Object.entries(TAB_VIEWS)) doc.querySelector(sel).style.display = k === name ? "" : "none";
      recomputeIris();
    };
  }
  let saveClicks = 0;
  doc.querySelector("button.correspondance-lowermenu-bar-item").onclick = () => {
    saveClicks += 1;
    recomputeIris();
    const toast = doc.createElement("div"); toast.className = "toast-message"; toast.style.opacity = "1"; toast.textContent = "Return saved successfully";
    doc.body.appendChild(toast);
  };

  const fakeFrame = { url: "https://iris.fbr.gov.pk/eForm", executeJavaScript: async (script) => window.eval(script) };
  const win = { webContents: { mainFrame: { framesInSubtree: [fakeFrame] }, getURL: () => "https://iris.fbr.gov.pk/eForm", executeJavaScript: async (script) => window.eval(script) } };

  const mainSrc = fs.readFileSync(path.join(root, "tr-filing-agent/main.js"), "utf8");
  const mainAst = ts.createSourceFile("main.js", mainSrc, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const extractFn = (name) => {
    const node = mainAst.statements.find((s) => ts.isFunctionDeclaration(s) && s.name?.text === name);
    if (!node) throw new Error(`Could not extract ${name}`);
    return mainSrc.slice(node.pos, node.end);
  };
  const realNav = require("../tr-filing-agent/iris-navigation");
  const sandbox = {
    console, Date, Math, JSON, Set, Map, Array, Object, String, Number, Boolean, RegExp, Promise, Error, setTimeout,
    irisNavigation: {
      ...realNav,
      probeFrames: async () => ({ frames: [{ document: { present: true, taxYear: 2026, originalFullYear: true, identityStatus: "match", formCode: "114(1)" }, dialogs: [] }] }),
      navigateToSection: async (_win, { sectionId }) => {
        const target = sectionId === "other_sources_tax_deductions" ? "Tax Deductions"
          : sectionId === "withholding" ? "Withholding Tax"
          : sectionId === "wealth_assets" ? "Personal Assets / Liabilities"
          : sectionId === "wealth_reconciliation" ? "Reconciliation of Net Assets"
          : null;
        if (!target) return { ok: false, status: "section_unknown" };
        [...doc.querySelectorAll(".data-tab-left-btn")].find((b) => b.textContent.trim() === target).click();
        return { ok: true, status: "switched" };
      },
      waitForTaxDeductionSectionReady: async () => ({ ok: true }),
    },
    irisRowFiller: require("../tr-filing-agent/iris-row-filler"),
    irisTaxDeductionDriver: require("../tr-filing-agent/iris-tax-deduction-driver"),
    irisTourCensus: require("../tr-filing-agent/iris-tour-census"),
    irisBankProfitEntry: require("../tr-filing-agent/iris-bank-profit-entry"),
    irisBankProfitExistingIncome: require("../tr-filing-agent/iris-bank-profit-existing-income"),
    irisDividendEntry: require("../tr-filing-agent/iris-dividend-entry"),
    irisDividendExistingIncome: require("../tr-filing-agent/iris-dividend-existing-income"),
    irisWealthDriver: require("../tr-filing-agent/iris-wealth-driver"),
    irisDepreciationDriver: { extractDepreciationPlan: () => null },
    irisBusinessDetailsDriver: { extractBusinessDetailsPlan: () => null },
    irisBalanceDriver: { extractBalanceSheetPlan: () => null },
    irisOtherSourcesPreviousReturn: { checkPreviousReturn: () => ({ ok: true, required: false }) },
    irisOtherSourcesWealth: require("../tr-filing-agent/iris-other-sources-wealth"),
    irisSaveDraft: require("../tr-filing-agent/iris-save-draft"),
    irisEmployerDriver: require("../tr-filing-agent/iris-employer-driver"),
    irisBankCrossSectionGuard: { BUILD_TAG: "stub", checkBankCrossSection: async () => ({ paused: false, ok: true, results: [] }) },
    wealthReconciliation: require("../tr-filing-agent/wealth-reconciliation-check"),
    cashBaselineStore: require("../tr-filing-agent/cash-baseline-store"),
    pensionEntryHold: require("../tr-filing-agent/pension-guard").pensionEntryHold,
    buildFbrHandoffRoute: (srcs) => ({ id: "bank_profit_dividend", label: "Bank Profit + Dividend", incomeSources: srcs }),
    getServicesAutofillRoute: (s) => ({ selected: false, active: false, incomeSources: s.filing.incomeSources }),
    ensureNavigationJobActive: async () => {},
    pushStatus: async () => {},
    ensureWorkerWindow: async () => win,
    lastSectionTour: null,
    launchState: { accountReference: CNIC_DIGITS },
    activeJobExecutionLog: null,
    TAX_DEDUCTION_GRID_BY_CODE: Object.freeze({ "64020004": "Adjustable Tax", "64020007": "Final Tax" }),
    getCensusTourEnabled: () => true,
    getWealthAutofillEnabled: () => true,
    getServicesTaxDeductionAutofillEnabled: () => false,
    getRealAutofillMode: () => "live",
    loadLiveContext: async () => snapshot,
    loadTakenKeys: () => new Set(),
    captureWindow: async () => null,
    captureWindowScreenshot: async () => null,
    saveHtmlSnapshot: async () => null,
    writeCensusToDisk: () => null,
    getAgentLogDir: () => fs.mkdtempSync(path.join(os.tmpdir(), "agent-logs-")),
    fs, path, process: { env: {} },
    AGENT_NAME: require("../tr-filing-agent/branding").AGENT_NAME,
    brandWindow: require("../tr-filing-agent/branding").brandWindow,
    describeAutofillTotals: () => "totals",
    buildFinalTotalsCheck: () => ({ status: "ok" }),
  };
  vm.createContext(sandbox);
  const fns = [
    "runRealIrisAutofill", "buildHandoffScopeSummary", "getServicesPacketRoute",
    "getServicesAutofillFields", "getSalaryFieldsForServicesRoute", "resolveAutofillComputationsPlan",
    "getHandoffReviewAction", "hasConfirmedHandoffReview", "getEmployerReviewAction",
    "hasConfirmedEmployerReview", "runHandoffReviewTour", "buildHandoffReviewMessage",
    "autofillItemKey", "checkTakenOverEntry", "getEmployerAutofillEnabled",
  ];
  vm.runInContext(fns.map(extractFn).join("\n"), sandbox);

  const out = await sandbox.runRealIrisAutofill({ filingPacket: { id: "pkt-all-13", snapshot }, snapshot }, { id: "job-all-13", resultJson: {} }, "live");
  assert.equal(out.paused, false, out.pauseMessage);
  assert.equal(out.result.summary.total, 29);
  assert.equal(out.result.summary.filled, 29);
  assert.equal(saveClicks, 1);
  assert.equal(out.result.save.clicked, true);
  assert.equal(out.result.save.status, "saved_confirmed");
  assert.equal(out.result.save.afterSave.complete, true);
  assert.equal(out.result.save.afterSave.match, 29);
  assert.equal(out.result.bankProfit.completion.ok, true, out.result.bankProfit.completion.reason);
  assert.equal(out.result.dividend.completion.ok, true, out.result.dividend.completion.reason);
  assert.equal(out.result.irisTotals["7033"], 12500000);
  assert.equal(out.result.irisTotals["7034"], 1000000);
  assert.equal(out.result.irisTotals["703000"], 0);
});

test("6. dividend_certificate extraction prompt and slot validator accept Tax Withheld / Tax Deducted / WHT aliases while rejecting non-dividend documents", () => {
  const file = path.join(root, "app/actions/extraction.ts");
  const text = fs.readFileSync(file, "utf8");
  const ast = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const rules = ast.statements
    .filter(ts.isVariableStatement)
    .flatMap((n) => [...n.declarationList.declarations])
    .find((d) => d.name.getText(ast) === "DOCUMENT_SLOT_RULES");
  const fns = ["normalizeDocumentText", "buildExtractionPrompt", "validateExtractedDocument"].map((name) => {
    const fn = ast.statements.find((n) => ts.isFunctionDeclaration(n) && n.name?.text === name);
    assert.ok(fn, `Missing ${name} in extraction.ts`);
    return text.slice(fn.pos, fn.end);
  });
  const mod = { exports: {} };
  const compiled = ts.transpileModule(
    [
      "const EXTRACTION_PROMPT = 'Base';",
      "const BUSINESS_SCHEDULE_LABELS = {};",
      "const BUSINESS_EVIDENCE_PROMPT = '';",
      "const capitalGainsExtractionInstruction = () => '';",
      "const hasStructuredBusinessBooksEvidence = () => false;",
      `const DOCUMENT_SLOT_RULES = ${rules.initializer.getText(ast)};`,
      ...fns,
      "module.exports = { buildExtractionPrompt, validateExtractedDocument };",
    ].join("\n"),
    { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS } },
  ).outputText;
  vm.runInNewContext(compiled, { module: mod, exports: mod.exports });
  const { buildExtractionPrompt, validateExtractedDocument } = mod.exports;

  const prompt = buildExtractionPrompt("dividend_certificate");
  assert.ok(prompt.includes("Withholding Tax u/s 150 (PKR)"));
  assert.ok(prompt.includes("Tax Withheld (PKR)"));
  assert.ok(prompt.includes("Debt-Derived Portion of Dividend (PKR)"));

  // Cash dividend using "Tax Withheld (PKR)" (real certificates & 06..12-DIV PDFs)
  assert.equal(validateExtractedDocument("dividend_certificate", {
    documentType: "dividend_certificate",
    fields: [
      { label: "Gross Dividend Amount (PKR)", value: "200000" },
      { label: "Tax Withheld (PKR)", value: "15000" },
      { label: "Net Dividend Received (PKR)", value: "185000" },
    ],
    transactions: [],
  }).valid, true);

  // Cash dividend using "Tax Deducted (PKR)" or "WHT (PKR)"
  assert.equal(validateExtractedDocument("dividend_certificate", {
    documentType: "dividend_certificate",
    fields: [{ label: "Gross Dividend", value: "100000" }, { label: "Tax Deducted (PKR)", value: "15000" }],
  }).valid, true);
  assert.equal(validateExtractedDocument("dividend_certificate", {
    documentType: "dividend_certificate",
    fields: [{ label: "Dividend Amount", value: "100000" }, { label: "WHT", value: "0" }],
  }).valid, true);

  // Bank Profit ("Tax Deducted / Withheld" WITHOUT "dividend") MUST still be rejected
  const bpWrong = validateExtractedDocument("dividend_certificate", {
    documentType: "bank_certificate",
    fields: [
      { label: "Gross Annual Profit / Yield", value: "1000000" },
      { label: "Tax Deducted / Withheld", value: "150000" },
    ],
  });
  assert.equal(bpWrong.valid, false);

  // Utility bill / random tax deduction WITHOUT "dividend" MUST still be rejected
  assert.equal(validateExtractedDocument("dividend_certificate", {
    documentType: "utility_bill",
    fields: [
      { label: "Electricity Bill", value: "50000" },
      { label: "Tax Withheld", value: "1000" },
    ],
  }).valid, false);
});

