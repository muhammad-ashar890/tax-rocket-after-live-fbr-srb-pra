/* Synthetic offline tests. Fake database exercises action behavior; not a Prisma integration test. */
const assert = require("node:assert/strict");
const Module = require("node:module");
const kit = require("./lib/sales-tax-test-kit.cjs");
const bank = kit.load("lib/sales-tax/srb/bank-intelligence.ts");
const originalLoad = Module._load;
let geminiMode = "ok";
let stored = null;
const audit = [];
const sale = {id:"sale1",docType:"SI",docNo:"SALE-1",valueExclTax:15000,salesTax:0};
let purchases = [
  { id: "p1", docType: "PI", docNo: "INV-001", docDate: "2026-09-01", supplierNtn: "123", supplierName: "Supplier One", valueExclTax: 5000000, salesTax: 500000, stWithheldAsAgent: 100000 },
  { id: "p2", docType: "PI", docNo: "INV-002", docDate: "2026-09-01", supplierNtn: "456", supplierName: "Supplier Two", valueExclTax: 3500000, salesTax: 500000, stWithheldAsAgent: 0 },
  { id: "cn", docType: "CN", docNo: "CN-001", docDate: "2026-09-01", supplierNtn: "456", supplierName: "Supplier Two", valueExclTax: 100000, salesTax: 0, stWithheldAsAgent: 0 },
];
let owner = "user1";
let authority = "SRB";
let status = "DRAFT";
const filing = { id: "filing1", businessId: "business1", status: "DRAFT", periodYear: 2026, periodMonth: 9 };
const prisma = {
  user: { findUnique: async () => ({ id: "user1" }) },
  salesTaxFiling: { findFirst: async ({ where }) => where.id === filing.id && where.userId === owner && where.authority === authority && (!where.status || where.status === status) ? { ...filing, status } : null },
  salesTaxUpload: {
    findMany: async () => stored ? [{ filingId: "filing1", filing: {periodYear:2026, periodMonth:9}, grid: structuredClone(stored.grid) }] : [],
    findUnique: async ({ where }) => where.filingId_kind.kind === "SRB_SALES" ? {grid:[sale]} : where.filingId_kind.kind === "SRB_PURCHASES" ? { grid: structuredClone(purchases) } : stored && { grid: structuredClone(stored.grid) },
    upsert: async ({ create, update }) => { stored = stored ? { ...stored, ...update } : { ...create }; },
    update: async ({ data }) => { stored = { ...stored, ...data }; },
  },
  srbBankEvidence: { count: async () => 0, findMany: async () => [] },
  taxAuditEvent: {
    create: async ({ data }) => { audit.push({ ...data, id: String(audit.length + 1), createdAt: new Date() }); },
    findMany: async () => [...audit].reverse(),
  },
  $queryRaw: async () => [],
  $transaction: async (fn) => fn(prisma),
};
Module._load = function(request, parent, isMain) {
  if (request === "next-auth/next") return { getServerSession: async () => ({ user: { email: "user@example.test" } }) };
  if (request === "@/lib/auth") return { authOptions: {} };
  if (request === "@/lib/prisma") return { prisma };
  if (request === "@google/generative-ai") return { GoogleGenerativeAI: class { getGenerativeModel() { return { generateContent: async (prompt) => {
    if (geminiMode === "throw") throw new Error("synthetic Gemini outage");
    if (geminiMode === "malformed") return { response: { text: () => "not json" } };
    const rows = JSON.parse(prompt.match(/Rows: (\[.*\])\s*$/s)[1]);
    const confidence = geminiMode === "low" ? 0.3 : 0.88;
    const category = geminiMode === "wrong-direction" ? "SUPPLIER_PAYMENT" : "CUSTOMER_RECEIPT";
    return { response: { text: () => JSON.stringify(rows.map((row) => ({ id: row.id, category, confidence, reason: "Customer remittance wording." }))) } };
  } }; } } };
  return originalLoad.call(this, request, parent, isMain);
};
const actions = kit.load("app/actions/sales-tax-srb-bank.ts");
function form(csv, name = "test.csv") {
  const fd = new FormData(); fd.set("filingId", "filing1"); fd.set("bankName", "Example Bank"); fd.set("accountLabel", "Business");
  fd.set("file", new File([csv], name, { type: "text/csv" })); return fd;
}
(async () => {
  const sample = ["Date,Description,Debit,Credit,Reference", "2026-09-01,loan proceeds,,100000,L01", "2026-09-02,purchase of machinery,50000,,A01", "2026-09-03,loan repayment,10000,,L02", "2026-09-04,unidentified,,1000,", "2026-09-05,Supplier One INV-001,80000,,P03"] .join("\n");
  assert.equal(bank.suggestSrbBankCategory({description:"loan proceeds", date:"2026-09-01", debit:null, credit:100, referenceNo:null}), "LOAN_RECEIVED");
  assert.equal(bank.suggestSrbBankCategory({description:"purchase of machinery", date:"2026-09-01", debit:100, credit:null, referenceNo:null}), "ASSET_PURCHASE");
  assert.equal(bank.suggestSrbBankCategory({description:"director loan", date:"2026-09-01", debit:null, credit:100, referenceNo:null}), "OTHER");
  const clearSuggestion = bank.suggestSrbBankClassification({description:"loan proceeds", date:"2026-09-01", debit:null, credit:100, referenceNo:null});
  assert.equal(clearSuggestion.category, "LOAN_RECEIVED"); assert.ok(clearSuggestion.confidence > 0 && clearSuggestion.confidence <= 1); assert.equal(clearSuggestion.confidenceSource, "RULE");
  const unclearSuggestion = bank.suggestSrbBankClassification({description:"unidentified", date:"2026-09-01", debit:null, credit:100, referenceNo:null});
  assert.equal(unclearSuggestion.category, "OTHER"); assert.equal(unclearSuggestion.confidence, 0.45);
  assert.equal(bank.categoryAllowed("CUSTOMER_RECEIPT", 100, null), false);
  assert.equal(bank.categoryAllowed("LOAN_RECEIVED", null, 100), true);
  const invoice = purchases[0];
  const cn = { filingId:'f2', year:2026, month:8, entry:{ id:'c1', docType:'CN', supplierNtn:' 123 ', originalDocNo:'inv-001' } };
  const wrongSupplier = {...cn, entry:{...cn.entry, id:'c2', supplierNtn:'456'}};
  const wrongRef = {...cn, entry:{...cn.entry, id:'c3', originalDocNo:'INV-002'}};
  assert.deepEqual(bank.srbPossibleCreditNotes(invoice, [cn, wrongSupplier, wrongRef]), [cn]);
  assert.deepEqual(bank.srbPossibleCreditNotes({...invoice, supplierNtn:''}, [cn]), []);
  assert.deepEqual(bank.srbPossibleCreditNotes({...invoice, docNo:''}, [cn]), []);
  assert.deepEqual(bank.srbPossibleCreditNotes(invoice, [{...cn,entry:{...cn.entry,docType:'PI'}}]), []);
  const XLSX = require('@e965/xlsx');
  const sheet = XLSX.utils.aoa_to_sheet([["Date","Description","Debit"], ["2026-09-01","Supplier",100]]);
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, sheet, 'Statement');
  const zip = await require('jszip').loadAsync(XLSX.write(wb, {type:'buffer', bookType:'xlsx'}));
  const xml = await zip.file('xl/worksheets/sheet1.xml').async('string');
  zip.file('xl/worksheets/sheet1.xml', xml.replace('ref="A1:C2"', 'ref="A1:XFD1048576"'));
  const huge = await zip.generateAsync({type:'nodebuffer',compression:'DEFLATE'});
  const limited = await actions.uploadSrbBankIntelligenceAction(form(huge, 'sparse.xlsx'));
  assert.equal(limited.success, false); assert.match(limited.error, /too large or has a very sparse range/);
  const normalWorkbook = XLSX.write(wb, {type:'buffer', bookType:'xlsx'});
  const renamed = await actions.uploadSrbBankIntelligenceAction(form(normalWorkbook, 'renamed.csv'));
  assert.equal(renamed.success, false, 'a binary workbook cannot bypass XLSX guards as CSV');
  const bombZip = await require('jszip').loadAsync(normalWorkbook);
  bombZip.file('xl/oversize.bin', Buffer.alloc(4 * 1024 * 1024 + 1, 65));
  const bomb = await bombZip.generateAsync({type:'nodebuffer', compression:'DEFLATE'});
  const bombResult = await actions.uploadSrbBankIntelligenceAction(form(bomb, 'bomb.xlsx'));
  assert.equal(bombResult.success, false); assert.match(bombResult.error, /workbook safety limits/);
  assert.equal(stored, null, 'rejected workbook does not mutate stored rows');
  const statementOnly = form(normalWorkbook, 'normal.xlsx');
  statementOnly.delete('bankName'); statementOnly.delete('accountLabel');
  const normalImport = await actions.uploadSrbBankIntelligenceAction(statementOnly);
  assert.equal(normalImport.success, true, normalImport.error);
  assert.equal(normalImport.statements[0].rows.length, 1);
  assert.equal((await actions.deleteSrbBankStatementAction('filing1', normalImport.statements[0].id)).success, true);
  const wide = await actions.uploadSrbBankIntelligenceAction(form(Array(101).fill('column').join(',') + '\n1,2,3'));
  assert.equal(wide.success, false); assert.match(wide.error, /too large or has a very sparse range/);
  const imported = await actions.uploadSrbBankIntelligenceAction(form(sample));
  assert.equal(imported.success, true, imported.error);
  assert.equal(imported.statements.length, 1);
  const s = imported.statements[0];
  assert.deepEqual(s.rows.map(r => r.suggestion), ["LOAN_RECEIVED", "ASSET_PURCHASE", "LOAN_REPAYMENT", "OTHER", "SUPPLIER_PAYMENT"]);
  assert.ok(s.rows.every(r => r.category === null));
  assert.ok(s.rows.every(r => Number.isFinite(r.confidence) && r.confidence >= 0 && r.confidence <= 1 && typeof r.confidenceReason === "string" && r.confidenceSource === "RULE"), "every imported deterministic suggestion has confidence metadata");
  assert.equal(s.rows[3].confidence, 0.45);
  const oldGeminiKey = process.env.GEMINI_API_KEY; process.env.GEMINI_API_KEY = "synthetic-test-key";
  geminiMode = "ok";
  const geminiImport = await actions.uploadSrbBankIntelligenceAction(form("Date,Description,Debit,Credit,Reference\n2026-09-06,unfamiliar incoming payment,,123,AI-1", "gemini.csv"));
  assert.equal(geminiImport.success, true, geminiImport.error);
  const geminiStatement = geminiImport.statements.at(-1);
  const geminiRow = geminiStatement.rows[0];
  assert.equal(geminiRow.suggestion, "CUSTOMER_RECEIPT"); assert.equal(geminiRow.confidenceSource, "GEMINI"); assert.equal(geminiRow.confidence, 0.88); assert.equal(geminiRow.category, null, "Gemini does not auto-review the row");
  await actions.deleteSrbBankStatementAction("filing1", geminiStatement.id);
  geminiMode = "low";
  const lowImport = await actions.uploadSrbBankIntelligenceAction(form("Date,Description,Debit,Credit,Reference\n2026-09-07,unfamiliar incoming payment,,124,AI-2", "gemini-low.csv"));
  assert.equal(lowImport.success, true); const lowRow = lowImport.statements.at(-1).rows[0]; assert.equal(lowRow.suggestion, "OTHER"); assert.equal(lowRow.confidence, 0.45); assert.match(lowRow.confidenceReason, /Gemini was uncertain/);
  await actions.deleteSrbBankStatementAction("filing1", lowImport.statements.at(-1).id);
  geminiMode = "wrong-direction";
  const wrongDirection = await actions.uploadSrbBankIntelligenceAction(form("Date,Description,Debit,Credit,Reference\n2026-09-08,unfamiliar incoming payment,,126,AI-4", "gemini-direction.csv"));
  assert.equal(wrongDirection.success, true); assert.equal(wrongDirection.statements.at(-1).rows[0].suggestion, "OTHER", "direction-invalid model category is rejected");
  await actions.deleteSrbBankStatementAction("filing1", wrongDirection.statements.at(-1).id);
  geminiMode = "throw";
  const failedGemini = await actions.uploadSrbBankIntelligenceAction(form("Date,Description,Debit,Credit,Reference\n2026-09-08,unfamiliar incoming payment,,125,AI-3", "gemini-fail.csv"));
  assert.equal(failedGemini.success, true); assert.equal(failedGemini.statements.at(-1).rows[0].suggestion, "OTHER"); assert.equal(failedGemini.statements.at(-1).rows[0].confidence, 0.45, "Gemini failure keeps low-confidence fallback");
  await actions.deleteSrbBankStatementAction("filing1", failedGemini.statements.at(-1).id);
  geminiMode = "ok"; if (oldGeminiKey === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = oldGeminiKey;
  assert.equal((await actions.uploadSrbBankIntelligenceAction(form(sample))).success, false);
  const overlap = await actions.uploadSrbBankIntelligenceAction(form(["Date,Description,Debit,Credit,Reference", "2026-09-05, supplier one INV-001 ,80000,,DIFFERENT", "2026-09-05, supplier one INV-001 ,80000,,DIFFERENT", "2026-09-05, supplier one INV-001 ,80001,,OTHER"].join("\n"), "overlap.csv"));
  assert.equal(overlap.success, true);
  const overlapStatement = overlap.statements[1];
  assert.ok(overlapStatement.warnings.some(w => w.includes("2 row(s) resembled rows in previously imported")));
  assert.ok(overlapStatement.warnings.some(w => w.includes("1 row(s) resemble an earlier row in this file")));
  assert.ok(overlapStatement.warnings.every(w => !w.includes("duplicate determination") || w.includes("not a duplicate determination")));
  assert.equal((await actions.getSrbBankIntelligenceAction("filing1")).statements[1].warnings.length, overlapStatement.warnings.length, "hints persist");
  assert.equal((await actions.deleteSrbBankStatementAction("filing1", overlapStatement.id)).success, true);
  assert.equal((await actions.reviewSrbBankRowAction("filing1", s.id, s.rows[1].id, "CUSTOMER_RECEIPT")).success, false);
  const reviewed = await actions.reviewSrbBankRowAction("filing1", s.id, s.rows[1].id, "ASSET_PURCHASE");
  assert.equal(reviewed.success, true);
  assert.equal(reviewed.statements[0].rows[1].category, "ASSET_PURCHASE");
  assert.equal((await actions.getSrbBankIntelligenceAction("filing1")).statements[0].rows[1].category, "ASSET_PURCHASE");
  const historyBeforeNoop = audit.length;
  assert.equal((await actions.reviewSrbBankRowAction("filing1", s.id, s.rows[1].id, "ASSET_PURCHASE")).success, true);
  assert.equal(audit.length, historyBeforeNoop, "no audit event for unchanged review");

  assert.equal(bank.srbPossibleMatch(s.rows[4], purchases[0]), true);
  assert.equal(bank.srbPossibleMatch(s.rows[4], purchases[1]), false);
  const add = (r, p, amount) => actions.allocateSrbBankPaymentAction({filingId:"filing1", statementId:s.id, rowId:r.id, purchaseId:p, amount});
  assert.equal((await add(s.rows[1], "p1", "100")).success, false, "must review category first");
  assert.equal((await add(s.rows[0], "p1", "100")).success, false, "credit cannot be linked");
  assert.equal((await actions.reviewSrbBankRowAction("filing1", s.id, s.rows[1].id, "SUPPLIER_PAYMENT")).success, true);
  assert.equal((await actions.reviewSrbBankRowAction("filing1", s.id, s.rows[2].id, "SUPPLIER_PAYMENT")).success, true);
  assert.equal((await actions.reviewSrbBankRowAction("filing1", s.id, s.rows[4].id, "SUPPLIER_PAYMENT")).success, true);
  for (const n of ["0", "-1", "1.001", "NaN", "1e3"]) assert.equal((await add(s.rows[1], "p1", n)).success, false);
  assert.equal((await add(s.rows[1], "cn", "1")).success, false);
  assert.equal((await add(s.rows[1], "not-found", "1")).success, false);
  const one = await add(s.rows[1], "p1", "20000.00");
  assert.equal(one.success, true, one.error);
  assert.equal(one.statements[0].rows[1].allocations[0].amountPaisa, 2000000);
  assert.equal((await add(s.rows[1], "p1", "1")).success, false, "duplicate pair denied");
  assert.equal((await add(s.rows[1], "p2", "30001")).success, false, "row over-allocation denied");
  assert.equal((await add(s.rows[1], "p2", "25000")).success, true, "one debit split across invoices");
  assert.equal((await add(s.rows[2], "p1", "10000")).success, true, "invoice split across debits");
  assert.equal((await add(s.rows[4], "p1", "25000.01")).success, false, "gross invoice over-allocation denied");
  assert.equal((await add(s.rows[4], "p1", "25000")).success, true);
  assert.equal((await actions.reviewSrbBankRowAction("filing1", s.id, s.rows[1].id, "ASSET_PURCHASE")).success, false, "remove links first");
  assert.equal(purchases[0].paymentRef, undefined, "no payment reference written");
  const linkId = one.statements[0].rows[1].allocations[0].id;
  purchases[0].supplierName = "Changed supplier";
  assert.equal((await actions.removeSrbBankAllocationAction("filing1", s.id, s.rows[1].id, linkId)).success, true);
  const stale = await add(s.rows[1], "p1", "1");
  assert.equal(stale.success, false, "changed invoice links stale");
  assert.match(stale.error, /changed/);
  assert.equal((await actions.removeSrbBankAllocationAction("filing1", s.id, s.rows[1].id, linkId)).success, false);
  authority = "FBR";
  assert.equal((await actions.getSrbBankIntelligenceAction("filing1")).success, false);
  assert.equal((await actions.reviewSrbBankRowAction("filing1", s.id, s.rows[0].id, "LOAN_RECEIVED")).success, false);
  authority = "SRB"; owner = "other";
  assert.equal((await actions.getSrbBankIntelligenceAction("filing1")).success, false);
  assert.equal((await actions.getSrbBankAuditAction("filing1")).success, false);
  assert.equal((await actions.deleteSrbBankStatementAction("filing1", s.id)).success, false);
  assert.equal((await add(s.rows[1], "p1", "1")).success, false);
  owner = "user1"; status = "FILED";
  assert.equal((await actions.reviewSrbBankRowAction("filing1", s.id, s.rows[0].id, "LOAN_RECEIVED")).success, false);
  assert.equal((await actions.deleteSrbBankStatementAction("filing1", s.id)).success, false);
  assert.equal((await add(s.rows[1], "p1", "1")).success, false);
  status = "DRAFT";
  const removed = await actions.deleteSrbBankStatementAction("filing1", s.id);
  assert.equal(removed.success, true); assert.deepEqual(removed.statements, []);
  assert.equal((await actions.uploadSrbBankIntelligenceAction(form(sample, "statement.pdf"))).success, false);
  const history = await actions.getSrbBankAuditAction("filing1");
  assert.equal(history.success, true);
  for (const type of ["SRB_BANK_STATEMENT_IMPORTED", "SRB_BANK_CLASSIFICATION_REVIEWED", "SRB_BANK_INVOICE_LINKED", "SRB_BANK_INVOICE_UNLINKED", "SRB_BANK_STATEMENT_REMOVED"]) assert.ok(history.events.some(e => e.eventType === type), type);
  assert.ok(audit.every(e => !e.eventDataJson.includes("Supplier One") && !e.eventDataJson.includes("P03")), "no narration or reference in audit metadata");
  const priorRolloutFlag = process.env.SRB_STATUS_EVIDENCE_ENABLED;
  process.env.SRB_STATUS_EVIDENCE_ENABLED = "false";
  const readOnlyEvidence = await actions.getSrbBankEvidenceAction("filing1");
  assert.equal(readOnlyEvidence.success, true); assert.equal(readOnlyEvidence.mutationsEnabled, false, "flag-off keeps evidence metadata readable");
  const deniedEvidenceUpload = await actions.uploadSrbBankEvidenceAction(new FormData());
  assert.equal(deniedEvidenceUpload.success, false); assert.match(deniedEvidenceUpload.error, /temporarily paused/);
  const deniedEvidenceDelete = await actions.deleteSrbBankEvidenceAction("filing1", "evidence-id");
  assert.equal(deniedEvidenceDelete.success, false); assert.match(deniedEvidenceDelete.error, /temporarily paused/);
  if (priorRolloutFlag === undefined) delete process.env.SRB_STATUS_EVIDENCE_ENABLED; else process.env.SRB_STATUS_EVIDENCE_ENABLED = priorRolloutFlag;
  const receiptImport = await actions.uploadSrbBankIntelligenceAction(form("Date,Description,Debit,Credit,Reference\n2026-09-04,Customer receipt SALE-1,,100,R1\n2026-09-05,Customer receipt SALE-1,,100,R2"));
  assert.equal(receiptImport.success,true,receiptImport.error);
  const st = receiptImport.statements[0];
  const snap = bank.srbSaleSnapshot(sale);
  for (const r of st.rows) await actions.reviewSrbBankRowAction("filing1",st.id,r.id,"CUSTOMER_RECEIPT");
  const link = (i,id,token) => actions.saveSrbReceiptLinkAction("filing1",st.id,st.rows[i].id,id,token);
  assert.equal((await link(0,sale.id,"stale")).success,false);
  assert.equal((await link(0,sale.id,snap)).statements[0].rows[0].receiptLinks[0].amountPaisa,10000);
  assert.equal((await link(1,sale.id,snap)).success,false);
  assert.equal((await link(0,null,snap)).success,true);
  assert.equal((await link(1,sale.id,snap)).success,true);
  const otherSale={...sale,id:"sale2",docNo:"S2"};
  await link(1,null,snap);
  assert.equal((await actions.saveSrbReceiptLinkAction("filing1",st.id,st.rows[0].id,sale.id,snap,"40")).success,true);
  Object.assign(sale,otherSale);
  const split=await actions.saveSrbReceiptLinkAction("filing1",st.id,st.rows[0].id,sale.id,bank.srbSaleSnapshot(sale),"60");
  assert.deepEqual(split.statements[0].rows[0].receiptLinks.map(l=>l.amountPaisa),[4000,6000]);
  console.log("SRB Bank Intelligence offline checks passed (synthetic, fake DB).");
})().catch((e) => { console.error(e); process.exitCode = 1; });
