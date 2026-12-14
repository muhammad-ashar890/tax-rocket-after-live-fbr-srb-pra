"use strict";

const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const assert = require("node:assert/strict");
const test = require("node:test");
const ts = require("typescript");

const projectRoot = path.join(__dirname, "..");

const originalResolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  if (request.startsWith("@/")) {
    request = path.join(projectRoot, request.slice(2));
  }
  return originalResolve.call(this, request, ...rest);
};
require.extensions[".ts"] = function (module, filename) {
  const source = fs.readFileSync(filename, "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
    fileName: filename,
  }).outputText;
  module._compile(compiled, filename);
};


const {buildDividendPacketEvidence, dividendEvidenceFingerprint} = require("../lib/tax/dividend-packet-evidence");
const {buildPortalFieldMap} = require("../lib/tax/portal-field-map");
const {planWealthWork} = require("../tr-filing-agent/iris-wealth-driver");
function cert(category = "reit-and-other", gross = 100000, tax = 15000, extra = {}) {
  return {id: `cert-${category}`, dividendSubcategory: category, extractionStatus: "MAPPED", extractedData: JSON.stringify({fields: [{label: "Gross Dividend PKR", value: gross}, {label: "Withholding Tax u/s 150", value: tax}]}), ...extra};
}
const ledger = (amount = 85000) => [{entryType: "INCOME", category: "DIVIDEND", amount, id: "bank-dividend", description: "Net dividend receipt"}];
const proof = (extra = {}) => buildDividendPacketEvidence({documents: [cert()], selectedSubcategories: ["reit-and-other"], ledgerEntries: ledger(), ...extra});
test("cash dividend packet proof: gross 100000 - WHT 15000 = bank net 85000; read-only 7033 expectation", () => {
  const out = proof(); assert.equal(out.ok, true, out.reason);
  assert.equal(out.grossAmount, 100000); assert.equal(out.taxWithheld, 15000); assert.equal(out.netBankCredits, 85000);
  assert.equal(out.agentFields.length, 1);
  assert.equal(out.agentFields[0].headerRowId, "999919");
  assert.deepEqual(out.wealth.finalTaxIncome, {irisCode: "7033", expected: 100000, readOnly: true});
});
test("wealth mapping: one certificate-backed 7098 outflow, no invented 7033 write or 703000 plug", () => {
  const out = proof();
  const map = buildPortalFieldMap({taxYear: 2026, filerType: "myself", taxpayerListStatus: "ATL", ledgerEntries: ledger(), dividendCertificates: out.certificates, dividendSubcategories: ["reit-and-other"]});
  const rows = map.wealthFields.filter(row => row.irisCode === "7098");
  assert.equal(rows.length, 1); assert.equal(rows[0].ourAmount, 15000);
  assert.equal(rows[0].rowDescriptionIncludes, "Income tax deducted u/s 150");
  const prepared = rows.map(row => ({...row, value: String(row.ourAmount)}));
  assert.equal(planWealthWork(prepared).outflows.length, 1);
  assert.equal(planWealthWork(prepared).unsupported.length, 0);
  assert.equal(map.wealthFields.some(row => ["7033", "703000"].includes(row.irisCode)), false);
  assert.equal(out.wealth.finalTaxIncome.expected - rows[0].ourAmount, out.netBankCredits);
});
test("multiple dividend categories merge 7098 by section, not by row or certificate", () => {
  const documents = [cert("ipp", 200000, 15000), cert("reit-and-other", 100000, 15000)];
  const out = proof({documents, selectedSubcategories: ["ipp", "reit-and-other"], ledgerEntries: ledger(270000)});
  assert.equal(out.ok, true, out.reason); assert.equal(out.agentFields.length, 2);
  const map = buildPortalFieldMap({taxYear: 2026, filerType: "myself", ledgerEntries: ledger(270000), dividendCertificates: out.certificates, dividendSubcategories: ["ipp", "reit-and-other"]});
  const rows = map.wealthFields.filter(row => row.irisCode === "7098");
  assert.equal(rows.length, 1); assert.equal(rows[0].ourAmount, 30000); assert.equal(rows[0].sourceEntryCount, 2);
});
test("evidence identity is order independent, but binds document, category, approval and extraction changes", () => {
  const a = cert("ipp", 200000, 15000), b = cert();
  const key = dividendEvidenceFingerprint([a,b], ["ipp", "reit-and-other"]);
  assert.equal(key, dividendEvidenceFingerprint([b,a], ["reit-and-other", "ipp"]));
  for (const changed of [{...a, id:"other"}, {...a, extractionStatus:"COMPLETED"}, {...a, dividendSubcategory:"reit-and-other"}, {...a, extractedData:"{}"}]) {
    assert.notEqual(key, dividendEvidenceFingerprint([changed,b], ["ipp", "reit-and-other"]));
  }
});
for (const [name, config] of [
  ["no certificate", {documents: []}],
  ["malformed JSON", {documents: [cert(undefined, undefined, undefined, {extractedData: "bad-json"})]}],
  ["malformed fields", {documents: [cert(undefined, undefined, undefined, {extractedData: '{"fields":[null]}'})]}],
  ["missing withholding", {documents: [cert("reit-and-other",100000,null)]}],
  ["unapproved certificate", {documents: [cert(undefined, undefined, undefined, {extractionStatus:"COMPLETED"})]}],
  ["no selection", {selectedSubcategories: []}],
  ["missing category evidence", {selectedSubcategories:["ipp","reit-and-other"]}],
  ["bank net mismatch", {ledgerEntries:ledger(100000)}],
  ["tax ledger double credit", {ledgerEntries:[...ledger(),{entryType:"EXPENSE", category:"TAX_PAYMENT",amount:15000}]}],
  ["other income", {ledgerEntries:[...ledger(),{entryType:"INCOME", category:"OTHER_INCOME",amount:100}]}],
  ["bonus shares with cash dividend credit", {selectedSubcategories:["bonus-shares"],documents:[cert("bonus-shares",100000,10000)]}],
  ["bonus shares with mismatched TAX_PAYMENT debit", {selectedSubcategories:["bonus-shares"],documents:[cert("bonus-shares",100000,10000)],ledgerEntries:[{entryType:"EXPENSE",category:"TAX_PAYMENT",amount:9000}]}],
  ["bonus shares with 100% tax withheld leaving zero net investment", {selectedSubcategories:["bonus-shares"],documents:[cert("bonus-shares",100000,100000)],ledgerEntries:[]}],
]) test(`packet proof fails closed: ${name}`, () => {const out=proof(config);assert.equal(out.ok,false);assert.ok(out.reason);});
test("bonus shares (§236Z) Mode A (tax withheld in shares): 0 bank entries -> 64151351 + net 7006 + 7098 u/s 236Z", () => {
  const bonusDoc = {
    id: "cert-bonus",
    dividendSubcategory: "bonus-shares",
    extractionStatus: "MAPPED",
    extractedData: JSON.stringify({
      fields: [
        { label: "Company / Fund / Payer", value: "Systems Limited" },
        { label: "Bonus Shares Quantity", value: "500" },
        { label: "Gross Bonus Shares Value (PKR)", value: 100000 },
        { label: "Withholding Tax u/s 236Z (PKR)", value: 10000 },
        { label: "Net Dividend Paid (PKR)", value: 0 },
      ],
    }),
  };
  const out = buildDividendPacketEvidence({
    documents: [bonusDoc],
    selectedSubcategories: ["bonus-shares"],
    ledgerEntries: [{ entryType: "EXPENSE", category: "UTILITIES", amount: 50000, id: "util-1" }],
  });
  assert.equal(out.ok, true, out.reason);
  assert.equal(out.agentFields.length, 0);
  assert.equal(out.bonusSharesAgentFields.length, 1);
  assert.equal(out.bonusSharesAgentFields[0].irisCode, "64151351");
  assert.equal(out.bonusSharesAgentFields[0].headerRowId, "64000101");
  assert.equal(out.bonusTaxPaidInBank, false);
  assert.equal(out.investmentTargets.length, 1);
  assert.equal(out.investmentTargets[0].investmentTitle, "Systems Limited (236Z Bonus)");
  assert.equal(out.investmentTargets[0].amount, 90000);
  assert.equal(out.bonusSharesWealth.totalInvestmentAmount, 90000);
  assert.deepEqual(out.bonusSharesWealth.inflowAdjustment, {
    irisCode: "7034",
    description: "Bonus shares issued u/s 236Z",
    amount: 100000,
  });

  const map = buildPortalFieldMap({
    taxYear: 2026,
    filerType: "myself",
    taxpayerListStatus: "ATL",
    ledgerEntries: [{ entryType: "EXPENSE", category: "UTILITIES", amount: 50000, id: "util-1" }],
    dividendCertificates: out.certificates,
    dividendSubcategories: ["bonus-shares"],
    dividendInvestments: out.investmentTargets,
    bonusSharesTaxPaidInBank: out.bonusTaxPaidInBank,
  });
  const rows7034 = map.wealthFields.filter((row) => row.irisCode === "7034");
  assert.equal(rows7034.length, 1);
  assert.equal(rows7034[0].ourAmount, 100000);
  assert.equal(rows7034[0].rowDescriptionIncludes, "Bonus shares issued u/s 236Z");
  const rows7098 = map.wealthFields.filter((row) => row.irisCode === "7098");
  assert.equal(rows7098.length, 1);
  assert.equal(rows7098[0].ourAmount, 10000);
  assert.equal(rows7098[0].rowDescriptionIncludes, "Income tax deducted u/s 236Z");
  const rows7006 = map.wealthFields.filter((row) => row.irisCode === "7006");
  assert.equal(rows7006.length, 1);
  assert.equal(rows7006[0].ourAmount, 90000);
  assert.equal(rows7006[0].rowDescriptionIncludes, "Systems Limited (236Z Bonus)");
  assert.equal(rows7006[0].investmentTitle, "Systems Limited (236Z Bonus)");
  assert.match(rows7006[0].investmentContents, /Shares: 500/);
});
test("bonus shares (§236Z) Mode B (tax paid from bank): TAX_PAYMENT === WHT -> gross 7006 & 7052 suppressed", () => {
  const bonusDoc = {
    id: "cert-bonus-b",
    dividendSubcategory: "bonus-shares",
    extractionStatus: "MAPPED",
    extractedData: JSON.stringify({
      fields: [
        { label: "Company / Fund / Payer", value: "Systems Limited" },
        { label: "Gross Bonus Shares Value (PKR)", value: 100000 },
        { label: "Withholding Tax u/s 236Z (PKR)", value: 10000 },
      ],
    }),
  };
  const ledgerB = [{ entryType: "EXPENSE", category: "TAX_PAYMENT", amount: 10000, id: "tax-paid-1" }];
  const out = buildDividendPacketEvidence({
    documents: [bonusDoc],
    selectedSubcategories: ["bonus-shares"],
    ledgerEntries: ledgerB,
  });
  assert.equal(out.ok, true, out.reason);
  assert.equal(out.bonusTaxPaidInBank, true);
  assert.equal(out.investmentTargets[0].amount, 100000);
  const map = buildPortalFieldMap({
    taxYear: 2026,
    filerType: "myself",
    ledgerEntries: ledgerB,
    dividendCertificates: out.certificates,
    dividendSubcategories: ["bonus-shares"],
    dividendInvestments: out.investmentTargets,
    bonusSharesTaxPaidInBank: out.bonusTaxPaidInBank,
  });
  assert.equal(map.wealthFields.some((row) => row.irisCode === "7052"), false);
  assert.equal(map.wealthFields.find((row) => row.irisCode === "7006")?.ourAmount, 100000);
  assert.equal(map.wealthFields.find((row) => row.irisCode === "7098")?.ourAmount, 10000);
});
test("mixed §150 cash + §236Z bonus shares keeps separate 999919/64000101 grids, 7098 rows, and 7006 investments", () => {
  const cashDoc = cert("reit-and-other", 100000, 15000);
  const bonusDoc = {
    id: "cert-bonus-mix",
    dividendSubcategory: "bonus-shares",
    extractionStatus: "MAPPED",
    extractedData: JSON.stringify({
      fields: [
        { label: "Company / Fund / Payer", value: "Lucky Cement Limited" },
        { label: "Gross Bonus Shares Value (PKR)", value: 200000 },
        { label: "Withholding Tax u/s 236Z (PKR)", value: 20000 },
      ],
    }),
  };
  const out = buildDividendPacketEvidence({
    documents: [cashDoc, bonusDoc],
    selectedSubcategories: ["reit-and-other", "bonus-shares"],
    ledgerEntries: ledger(85000),
  });
  assert.equal(out.ok, true, out.reason);
  assert.equal(out.agentFields.length, 1);
  assert.equal(out.bonusSharesAgentFields.length, 1);
  assert.equal(out.grossAmount, 300000);
  assert.equal(out.taxWithheld, 35000);
  assert.equal(out.wealth.finalTaxIncome.expected, 100000);
  assert.equal(out.bonusSharesWealth.finalTaxIncome.expected, 100000);
  assert.equal(out.bonusSharesWealth.inflowAdjustment.amount, 200000);
  assert.equal(out.investmentTargets[0].amount, 180000);
});
test("multiple §236Z certificates from same issuer merge cleanly into one unique 7006 row", () => {
  const makeBonus = (id, gross, tax) => ({
    id,
    dividendSubcategory: "bonus-shares",
    extractionStatus: "MAPPED",
    extractedData: JSON.stringify({
      fields: [
        { label: "Company / Fund / Payer", value: "A Very Long Pakistani Listed Company Name Exceeding Fifty Characters Limited" },
        { label: "Bonus Shares Quantity", value: "100" },
        { label: "Gross Bonus Shares Value (PKR)", value: gross },
        { label: "Withholding Tax u/s 236Z (PKR)", value: tax },
      ],
    }),
  });
  const out = buildDividendPacketEvidence({
    documents: [makeBonus("b1", 50000, 5000), makeBonus("b2", 30000, 3000)],
    selectedSubcategories: ["bonus-shares"],
    ledgerEntries: [],
  });
  assert.equal(out.ok, true, out.reason);
  assert.equal(out.investmentTargets.length, 1);
  assert.ok(out.investmentTargets[0].investmentTitle.length <= 50);
  assert.equal(out.investmentTargets[0].amount, 72000);
});
test("explicit zero certificate withholding creates no fake outflow", () => {
  const out = proof({selectedSubcategories:["reit-receives-from-spv"],documents:[cert("reit-receives-from-spv",100000,0)],ledgerEntries:ledger(100000)});
  assert.equal(out.ok,true,out.reason);
  const map=buildPortalFieldMap({taxYear:2026,filerType:"myself",ledgerEntries:ledger(100000),dividendCertificates:out.certificates,dividendSubcategories:["reit-receives-from-spv"]});
  assert.equal(map.wealthFields.some(row=>row.irisCode==="7098"),false);
});

test("MF packet proof requires a per-certificate split, not legacy calculation declarations",()=>{
 function mf(debt,equity){const doc=cert("mutual-fund-proportional",100000,21000);const payload=JSON.parse(doc.extractedData);payload.fields.push({label:"Debt Portion",value:debt},{label:"Equity Portion",value:equity});doc.extractedData=JSON.stringify(payload);return doc;}
 for(const [debt,equity,ok]of[[60000,40000,true],[0,100000,true],[null,null,false],[60000,40001,false],[-10000,110000,false]]){
  const result=buildDividendPacketEvidence({documents:[mf(debt,equity)],selectedSubcategories:["mutual-fund-proportional"],ledgerEntries:ledger(79000)});assert.equal(result.ok,ok,result.reason);
 }
});
