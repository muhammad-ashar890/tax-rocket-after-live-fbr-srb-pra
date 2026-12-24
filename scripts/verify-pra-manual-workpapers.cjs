const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
function load(relative, replacements = {}) {
  const filename = path.join(root, relative);
  const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  const mod = new Module(filename, module); mod.filename = filename; mod.paths = Module._nodeModulePaths(path.dirname(filename));
  const base = mod.require.bind(mod); mod.require = (id) => Object.hasOwn(replacements, id) ? replacements[id] : base(id);
  mod._compile(compiled, filename); return mod.exports;
}
const work = load('lib/sales-tax/pra/workpapers.ts');
const { validatePraWorkpaper: validate } = work;
const insurance = {withholdingCase:"WH-12",insurerTreatment:"rule5",taxShown:"123.45"};
assert.equal(work.praWithholdingReview(insurance).amount,"123.45");
assert.equal(work.praWithholdingReview({...insurance,insurerTreatment:""}).amount,"");
for (const [date,method,rate] of [["2026-06-30","digital",5],["2026-07-01","digital",8],["2026-07-01","other",16]]) {
  const data={ledger:"digital",collectionCase:"delivery1313",settlementDate:"2026-07-03",deliveryPaymentDate:date,deliveryMethod:method,deliveryValue:"100"};
  assert.ok(work.praLedgerReview("ANNEXURE_NOTE",data).includes("Restaurant tax at " + rate + "%: PKR " + rate + ".00"));
}
for (const withholdingCase of ["WH-14","WH-17","WH-18","WH-22"]) {
  assert.equal(work.praWithholdingReview({withholdingCase,comparisonMode:"percentage",comparisonRate:"12.50",taxShown:"100"}).amount,"12.50");
}
const reviewWithholding = data => work.praLedgerReview("WITHHOLDING",data).join(" ");
assert.equal(work.praWithholdingReview({withholdingCase:"WH-16",taxShown:"8000",recipientClass:"other",paymentDate:"2026-08-02"}).amount,"1600.00");
assert.match(reviewWithholding({withholdingCase:"WH-19",agentClass:"fbr",agentInvoiceDate:"2026-01-31",paymentDate:"2026-08-01",claimDueDate:"2026-06-15"}),/Deposit due 2026-05-31/);
assert.match(reviewWithholding({withholdingCase:"WH-20",failureDate:"2026-08-01",providerPaidDate:"2026-08-31",providerPaymentRef:"receipt",defaultPrincipal:"100000",agentAnnualRate:"12"}),/986.30/);
assert.match(work.praLedgerReview("INVOICE",{direction:"PURCHASE",franchiseService:"yes",date:"2026-06-08",supplyOrigin:"foreign",serviceUse:"punjab"}).join(" "),/Gazette 125/);
assert.match(work.praLedgerReview("ANNEXURE_NOTE",{ledger:"digital",collectionCase:"delivery1313",settlementDate:"2026-02-19",grossPaid:"105",collected:"5",fees:"0",bankNet:"100",taxShown:"5"}).join(" "),/Expected collection PKR 5.00/);
for (const withholdingCase of ['WH-02','WH-21']) {
  const record = {withholdingCase, taxShown:'1000'};
  assert.equal(work.praWithholdingReview({...record,paymentDate:'2026-07-02'}).amount,'');
  assert.equal(work.praWithholdingReview({...record,paymentDate:'2026-07-03'}).amount,'800.00');
}
assert.equal(work.praWithholdingReview({withholdingCase:'WH-07',grossServiceValue:'1000',serviceRate:'19.5',taxShown:'1'}).amount,'195.00');
const invoice = { direction: 'SALES', number: 'INV-1', date: '2026-11-12', value: '1200.25', tax: '192.00' };
assert.equal(validate('INVOICE', invoice).ok, true);
assert.equal(validate('INVOICE', { ...invoice, tax: '2e9' }).ok, false);
assert.equal(validate('INVOICE', { ...invoice, tax: '-2' }).ok, false);
assert.equal(validate('INVOICE', { ...invoice, tax: '1.001' }).ok, false);
assert.equal(validate('INVOICE', { ...invoice, date: '2026-02-30' }).ok, false);
assert.equal(validate('INVOICE', { ...invoice, direction: 'HACK' }).ok, false);
assert.equal(validate('INVOICE', { ...invoice, inventedTaxDecision: 'yes' }).ok, false);
assert.equal(validate('WITHHOLDING', { invoiceNumber: 'INV-1', depositStatus: 'EVIDENCE_REVIEWED', withheld: '23' }).ok, true);
assert.equal(validate('WITHHOLDING', { invoiceNumber: 'INV-1', depositStatus: 'PRA_VERIFIED' }).ok, false);
assert.equal(validate('WITHHOLDING', { invoiceNumber: 'INV-1', verificationStatus: 'REPORTED_VERIFIED', depositStatus: 'UNKNOWN' }).ok, true);
assert.equal(validate('ANNEXURE_NOTE', { annexureName: 'Annex C', status: 'REPORTED_SUBMITTED', notes: 'User report only' }).ok, true);
assert.equal(validate('ANNEXURE_NOTE', { annexureName: '' }).ok, false);
assert.equal(validate('ANNEXURE_NOTE', { annexureName: 'C', status: 'PRA_VERIFIED' }).ok, false);
assert.equal(validate('ANNEXURE_NOTE', { annexureName: 'C', invented: 'x' }).ok, false);
assert.equal(validate('INVALID', invoice).ok, false);
assert.equal(validate('PORTAL_EVENT', { event: 'PSID', reference: 'psid-1' }).ok, true);
assert.equal(validate('PORTAL_EVENT', { event: 'FILED_CONFIRMED' }).ok, false);

const drafts = [{ id: 'd1', userId: 'u1', reviewedAt: new Date() }, { id: 'd2', userId: 'u2', reviewedAt: new Date() }];
const evidence = [{ id: 'ev1', draftId: 'd1', userId: 'u1' }, { id: 'ev2', draftId: 'd2', userId: 'u2' }];
const rows = []; const audit = []; let session = 'u1@example.test'; let counter = 0; let queries = 0;
const match = (item, where) => Object.entries(where).every(([key, val]) => key === 'bankAllocations' && val.none ? !item.bankAllocations?.length : key === 'draft' ? drafts.some((d) => d.id === item.draftId && d.userId === val.userId) : val && typeof val === 'object' && Array.isArray(val.in) ? val.in.includes(item[key]) : val instanceof Date ? item[key]?.getTime() === val.getTime() : item[key] === val);
const db = {
  user: { findUnique: async ({ where }) => session && where.email === session ? { id: session.split('@')[0] } : null },
  praPreparationDraft: {
    findMany: async ({ where }) => drafts.filter(d => match(d, where)),
    findFirst: async ({ where }) => drafts.find((d) => match(d, where)) || null,
    update: async ({ where, data }) => Object.assign(drafts.find((d) => d.id === where.id), data),
  },
  praPreparationEvidence: { findFirst: async ({ where }) => evidence.find((e) => match(e, where)) || null },
  praPreparationWorkpaper: {
    findFirst: async ({where}) => rows.find(r => match(r,where)) || null,
    findMany: async ({ where }) => rows.filter((r) => match(r, where)),
    count: async ({ where }) => rows.filter((r) => match(r, where)).length,
    create: async ({ data }) => { const row = { ...data, id: `w${++counter}`, revision: 1, schemaVersion: data.schemaVersion || 1, updatedAt: new Date() }; rows.push(row); return row; },
    updateMany: async ({ where, data }) => { const row = rows.find((r) => match(r, where)); if (!row) return { count: 0 }; row.data = data.data; row.schemaVersion = data.schemaVersion; row.evidenceId = data.evidenceId; row.revision += data.revision.increment; row.updatedAt = new Date(); return { count: 1 }; },
    deleteMany: async ({ where }) => { const n = rows.findIndex((r) => match(r, where)); if (n < 0) return { count: 0 }; rows.splice(n, 1); return { count: 1 }; },
  },
  taxAuditEvent: { findMany: async () => audit, create: async ({ data }) => { audit.push(data); return data; } },
  $queryRaw: async () => { queries++; return []; },
};
db.$transaction = async (fn) => fn(db); // Unit-test fake, not a real database transaction.
const actions = load('app/actions/sales-tax-pra-workpapers.ts', {
  'next/cache': { revalidatePath() {} }, 'next-auth/next': { getServerSession: async () => session ? { user: { email: session } } : null },
  '@/lib/feature-flags':{SALES_TAX_ENABLED:true},'@/lib/auth': { authOptions: {} }, '@/lib/prisma': { prisma: db }, '@/lib/sales-tax/pra/rollout': { PRA_PREPARATION_WORKSPACE_ENABLED: true }, '@/lib/sales-tax/pra/workpapers': work,
  // Spreadsheet import has its own suites (verify-pra-invoice-sheet, verify-pra-invoice-import-postgres).
  '@/lib/sales-tax/pra/invoice-sheet': { MAX_PRA_IMPORT_BYTES: 4 * 1024 * 1024, parsePraInvoiceImport: async () => ({ ok: false, error: 'Stubbed sheet reader', rowErrors: [] }) },
});
(async () => {
  delete process.env.PRA_MANUAL_WORKPAPERS_ENABLED;
  assert.equal((await actions.listPraWorkpapersAction('d1')).success, true);
  assert.equal(queries, 0);
  session = null; assert.equal((await actions.listPraWorkpapersAction('d1')).success, false);
  session = 'u1@example.test';
  assert.equal((await actions.listPraWorkpapersAction('d2')).success, false);
  assert.equal((await actions.savePraWorkpaperAction({ draftId: 'd2', kind: 'INVOICE', data: invoice })).success, false);
  assert.equal((await actions.savePraWorkpaperAction({ draftId: 'd1', kind: 'INVOICE', data: invoice, evidenceId: 'ev2' })).success, false);
  assert.equal(rows.length, 0);
  assert.equal((await actions.savePraWorkpaperAction({ draftId: 'd1', kind: 'INVOICE', data: invoice, evidenceId: 'ev1' })).success, true);
  assert.equal(drafts[0].reviewedAt, null);
  assert.equal(rows.length, 1); assert.equal(rows[0].evidenceId, 'ev1');
  const list = await actions.listPraWorkpapersAction('d1'); assert.equal(list.success, true); assert.equal(list.workpapers[0].revision, 1);
  const update = { draftId: 'd1', id: 'w1', expectedRevision: 1, kind: 'INVOICE', data: { ...invoice, number: 'INV-2' }, evidenceId: 'ev1' };
  assert.equal((await actions.savePraWorkpaperAction(update)).success, true);
  assert.equal(rows[0].revision, 2);
  assert.equal((await actions.savePraWorkpaperAction(update)).success, false);
  assert.equal((await actions.deletePraWorkpaperAction({ draftId: 'd1', id: 'w1', expectedRevision: 1 })).success, false);
  session = 'u2@example.test';
  assert.equal((await actions.deletePraWorkpaperAction({ draftId: 'd1', id: 'w1', expectedRevision: 2 })).success, false);
  assert.equal((await actions.listPraWorkpapersAction('d2')).workpapers.length, 0);
  session = 'u1@example.test';
  assert.equal((await actions.deletePraWorkpaperAction({ draftId: 'd1', id: 'w1', expectedRevision: 2 })).success, true);
  assert.equal(rows.length, 0); assert.equal(evidence.length, 2);
  assert.equal((await actions.savePraWorkpaperAction({ draftId: 'd1', kind: 'PORTAL_EVENT', data: { event: 'PSID', reference: 'psid-1' } })).success, true);
  assert.equal(rows[0].schemaVersion, 3);
  assert.equal((await actions.listPraWorkpapersAction('d1')).workpapers[0].kind, 'PORTAL_EVENT');
  rows.push({ id: 'legacy', draftId: 'd1', kind: 'INVOICE', schemaVersion: 1, revision: 1, data: invoice, evidenceId: null, updatedAt: new Date() });
  const old = await actions.listPraWorkpapersAction('d1');
  assert.equal(old.success, true); assert.equal(old.workpapers.length, 2);
  assert.equal((await actions.savePraWorkpaperAction({ draftId: 'd1', id: 'legacy', expectedRevision: 1, kind: 'INVOICE', data: invoice })).success, true);
  assert.equal(rows.find((row) => row.id === 'legacy').schemaVersion, 3);
  assert.equal((await actions.savePraWorkpaperAction({ draftId: 'd1', kind: 'ANNEXURE_NOTE', data: { annexureName: 'Annex C', status: 'PREPARING' } })).success, true);
  assert.equal(rows.find(row => row.kind === 'ANNEXURE_NOTE').schemaVersion, 3);
  assert.equal((await actions.listPraWorkpapersAction('d1')).workpapers.find(row => row.kind === 'ANNEXURE_NOTE').data.status, 'PREPARING');
  rows.push({ id: 'future', draftId: 'd1', kind: 'INVOICE', schemaVersion: 99, revision: 1, data: invoice, evidenceId: null, updatedAt: new Date() });
  assert.equal((await actions.listPraWorkpapersAction('d1')).success, false);
  rows.pop();
  assert.equal(audit.length, 6); assert.doesNotMatch(JSON.stringify(audit), /INV-1|INV-2|1200/);
  const sql = fs.readFileSync(path.join(root, 'prisma/migrations/20261205110000_pra_manual_workpapers/migration.sql'), 'utf8');
  assert.match(sql, /ON DELETE CASCADE/); assert.match(sql, /ON DELETE SET NULL/);
  assert.doesNotMatch(sql, /DROP TABLE|ALTER TABLE "PraPreparationDraft"/);
  session = 'u1@example.test';
  const linked = {id:'locked',draftId:'d1',kind:'INVOICE',schemaVersion:3,revision:1,evidenceId:null,updatedAt:new Date(),bankAllocations:[{}],data:{...invoice,direction:'PURCHASE'}};
  rows.push(linked);
  const edit = data => actions.savePraWorkpaperAction({draftId:'d1',id:linked.id,kind:'INVOICE',expectedRevision:linked.revision,data});
  assert.equal((await edit({...linked.data,utilityReview:'SUPPORTED'})).success,true);
  assert.equal((await edit({...linked.data,total:'99'})).success,false);
  assert.equal((await edit({...linked.data,utilityReview:''})).success,true);
  const common = { userId:'u1', registrationNo:'1234567', branchBusinessId:'A', businessName:'Test' };
  const prev = { ...common, id:'prev', periodStart:new Date('2026-12-01'), periodEnd:new Date('2026-12-31') };
  const target = { ...common, id:'new', periodStart:new Date('2027-01-01'), periodEnd:new Date('2027-01-31'), reviewedAt:new Date() };
  drafts.push(prev, target, {...prev,id:'foreign',userId:'u2'}, {...prev,id:'other',branchBusinessId:'B'});
  const transfer = token => actions.transferPraCarryAction('new',token);
  const balance = { ledger:'carry', annexureName:'A-1', track:'unused', originMonth:'2026-11', opening:'100.33',added:'10',used:'10',removed:'0.33' };
  const source = { id:'balance', kind:'ANNEXURE_NOTE', draftId:'prev', schemaVersion:3, revision:1, data:balance, updatedAt:new Date(), evidenceId:'old' };
  rows.push(source, {...source,id:'zero',data:{...balance,annexureName:'A-2',used:'110'}});
  const preview = await transfer();
  assert.equal(preview.success,true,preview.error);
  assert.deepEqual(preview.entries,[{reference:'A-1',origin:'2026-11',track:'unused',opening:'100.00'}]);
  assert.ok(target.reviewedAt);
  source.revision++;
  assert.equal((await transfer(preview.token)).success,false);
  assert.equal(rows.filter(r=>r.draftId==='new').length,0);
  const token = (await transfer()).token;
  assert.equal((await transfer(token)).count,1);
  assert.equal(target.reviewedAt,null);
  const copied = rows.find(r=>r.draftId==='new');
  assert.equal(copied.evidenceId,null);
  assert.equal(copied.data.used,'0');
  assert.equal((await transfer(token)).success,false);
  assert.equal((await transfer()).skipped,1);
  balance.annexureName = 'Renamed';
  assert.match((await transfer()).error,/source has changed/);
  balance.annexureName = 'A-1';
  copied.data.opening = '10';
  assert.match((await transfer()).error,/differs/);
  drafts.push({...prev,id:'again'});
  assert.match((await transfer()).error,/Multiple/);
  session = 'u2@example.test';
  assert.equal((await transfer()).success,false);
  console.log('PRA manual workpaper and previous-month transfer checks passed (mock database).');
})().catch((error) => { console.error(error); process.exitCode = 1; });
