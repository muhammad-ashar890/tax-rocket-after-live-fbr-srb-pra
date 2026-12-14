/* Synthetic JSDOM checks: manual invoice link controls and stale warning. No browser layout or real DB. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const ts = require("typescript");
const { JSDOM } = require("jsdom");
const dom = new JSDOM("<!doctype html><div id='root'></div>", { url: "https://example.test" });
global.window = dom.window; global.document = dom.window.document; global.navigator = dom.window.navigator; global.HTMLElement = dom.window.HTMLElement; global.IS_REACT_ACT_ENVIRONMENT = true;
const React = require("react"); const { act } = React; const { createRoot } = require("react-dom/client");
require.extensions[".tsx"] = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText, file);
const { load } = require("./lib/sales-tax-test-kit.cjs");
const old = Module._load;
const purchase = { id:"p1", docType:"PI", docNo:"INV-001", docDate:"2026-09-01", supplierNtn:"123", supplierName:"Supplier One", valueExclTax:5000000, salesTax:500000, stWithheldAsAgent:100000 };
const statement = { id:"s1", fileName:"s.csv", bankName:"Example", accountLabel:"Business", warnings:[], rows:[{id:"r1", date:"2026-09-05", description:"Supplier One INV-001", debit:10000, credit:null, reference:null, suggestion:"SUPPLIER_PAYMENT", category:"SUPPLIER_PAYMENT", allocations:[]}] };
let received = null;
let priorNotes = [{ filingId:'older', year:2026, month:8, entry:{id:'cn-prior', docType:'CN', docNo:'CN-PRIOR', originalDocNo:'INV-001', supplierNtn:'123', valueExclTax:100000, salesTax:50000} }];
const actions = {
  getSrbPriorPurchasesAction: async () => ({success:true, candidates:[], creditNotes:structuredClone(priorNotes), truncated:false}),
  getSrbBankEvidenceAction: async () => ({success:true,evidence:[]}),
  uploadSrbBankEvidenceAction: async () => ({success:true}),
  deleteSrbBankEvidenceAction: async () => ({success:true}),
  getSrbBankAuditAction: async () => ({success:true, events:[{id:"h1", eventType:"SRB_BANK_INVOICE_LINKED", eventDataJson:JSON.stringify({amountPaisa:100000}), createdAt:"2026-09-06T00:00:00Z"}]}),
  getSrbBankIntelligenceAction: async () => ({success:true, statements:[structuredClone(statement)]}),
  getSrbInvoiceLinkSummaryAction: async () => ({success:true, summary:{generatedAt:'2026-09-06T00:00:00Z',linkCount:2,totalPaisa:150000,staleCount:1,incomplete:true,truncated:false,items:[{period:'2026-10',status:'SUBMITTED',bankName:'Example',accountLabel:'Other account',statementName:'other.csv',transactionDate:'2026-10-01',amountPaisa:150000,stale:true}]}}),
  allocateSrbBankPaymentAction: async (input) => { received = input; const s = structuredClone(statement); s.rows[0].allocations = [{id:"a1", purchaseId:"p1", purchaseSnapshot:"old details", purchaseLabel:"Supplier One · INV-001", amountPaisa:100000, createdAt:"2026-09-06"}]; return {success:true, statements:[s]}; },
  removeSrbBankAllocationAction: async () => ({success:true, statements:[structuredClone(statement)]}),
};
Module._load = function(request, parent, isMain) { return request === "@/app/actions/sales-tax-srb-bank" ? actions : old.call(this, request, parent, isMain); };
const { SrbBankIntelligence } = load("components/tax/sales-tax/srb/srb-bank-intelligence.tsx");
const root = createRoot(document.getElementById("root"));
async function flush() { await act(async () => { await new Promise(r => setTimeout(r, 10)); }); }
(async () => {
  await act(async () => root.render(React.createElement(SrbBankIntelligence, {filingId:"f1", period:{year:2026,month:9}, purchases:[purchase, {id:'cn-current',docType:'CN',docNo:'CN-CURRENT',originalDocNo:'INV-001',supplierNtn:'123',valueExclTax:200000,salesTax:50000}]}))); await flush();
  assert.match(document.body.textContent, /not proof of payment/);
  assert.match(document.body.textContent, /Manual invoice link added · Rs 1,000.00/);
  assert.match(document.body.textContent, /debit unallocated Rs 10,000.00/);
  const select = [...document.querySelectorAll("select")].find(el => [...el.options].some(opt => opt.value.includes('p1')));
  assert.match(select.textContent, /Possible text match/);
  await act(async () => { select.value = JSON.stringify(["f1", "p1"]); select.dispatchEvent(new dom.window.Event("change", {bubbles:true})); });
  assert.match(document.body.textContent, /sales tax withheld Rs 1,000.00/);
  assert.match(document.body.textContent, /2 possible credit note\(s\) to review — not verified or deducted/);
  assert.match(document.body.textContent, /CN-CURRENT/);
  assert.match(document.body.textContent, /CN-PRIOR/);
  assert.match(document.body.textContent, /later and unloaded months are not checked/);
  await act(async () => { [...document.querySelectorAll('button')].find(b => b.textContent === 'Load saved links across months').click(); }); await flush();
  assert.match(document.body.textContent, /Saved link snapshot: 2 known link\(s\) · Rs 1,500.00 · 1 stale/);
  assert.match(document.body.textContent, /2026-10 \(SUBMITTED\)/);
  assert.match(document.body.textContent, /Some stored link data could not be summarized/);
  priorNotes = [];
  await act(async () => { [...document.querySelectorAll('button')].find(b => b.textContent === 'Refresh earlier months').click(); }); await flush();
  assert.match(document.body.textContent, /1 possible credit note\(s\) to review/);
  assert.doesNotMatch(document.body.textContent, /CN-PRIOR/);
  const input = [...document.querySelectorAll("input")].find(el => el.placeholder === "0.00");
  const setter = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, "value").set;
  await act(async () => { setter.call(input, "1000.00"); input.dispatchEvent(new dom.window.Event("input", {bubbles:true})); });
  const button = [...document.querySelectorAll("button")].find(el => el.textContent === "Save manual link");
  assert.equal(button.disabled, false);
  await act(async () => { button.dispatchEvent(new dom.window.MouseEvent("click", {bubbles:true})); }); await flush();
  assert.deepEqual(received, {filingId:"f1", statementId:"s1", rowId:"r1", purchaseFilingId:"f1", purchaseId:"p1", amount:"1000.00"});
  assert.match(document.body.textContent, /Invoice changed/);
  assert.doesNotMatch(document.body.textContent, /Saved link snapshot:/, 'summary cleared after adding link');
  assert.equal((document.body.textContent.match(/possible credit note\(s\) to review/g) || []).length, 2, 'both saved link and selector show hint');
  assert.match(document.body.textContent, /no payment was verified/);
  await act(async () => root.render(React.createElement(SrbBankIntelligence, {filingId:'f1', period:{year:2026,month:9}, purchases:[purchase], readOnly:true}))); await flush();
  assert.equal([...document.querySelectorAll('button')].some(b=>b.textContent === 'Save manual link'), false, 'read-only mode cannot create a link');
  const readOnlySelect = [...document.querySelectorAll('select')].find(el => [...el.options].some(opt => opt.value.includes('p1')));
  await act(async () => { readOnlySelect.value = JSON.stringify(['f1','p1']); readOnlySelect.dispatchEvent(new dom.window.Event('change',{bubbles:true})); });
  assert.ok([...document.querySelectorAll('button')].some(b=>b.textContent === 'Load saved links across months'), 'read-only mode can inspect summary');
  await act(async () => root.unmount());
  console.log("SRB allocation UI checks passed (JSDOM, mocked actions).");
})().catch(e => { console.error(e); process.exitCode = 1; });
