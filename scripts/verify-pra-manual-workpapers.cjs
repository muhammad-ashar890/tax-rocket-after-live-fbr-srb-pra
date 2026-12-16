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
const match = (item, where) => Object.entries(where).every(([key, val]) => key === 'draft' ? drafts.some((d) => d.id === item.draftId && d.userId === val.userId) : val && typeof val === 'object' && Array.isArray(val.in) ? val.in.includes(item[key]) : item[key] === val);
const db = {
  user: { findUnique: async ({ where }) => session && where.email === session ? { id: session.split('@')[0] } : null },
  praPreparationDraft: {
    findFirst: async ({ where }) => drafts.find((d) => match(d, where)) || null,
    update: async ({ where, data }) => Object.assign(drafts.find((d) => d.id === where.id), data),
  },
  praPreparationEvidence: { findFirst: async ({ where }) => evidence.find((e) => match(e, where)) || null },
  praPreparationWorkpaper: {
    findMany: async ({ where }) => rows.filter((r) => match(r, where)),
    count: async ({ where }) => rows.filter((r) => match(r, where)).length,
    create: async ({ data }) => { const row = { ...data, id: `w${++counter}`, revision: 1, schemaVersion: data.schemaVersion || 1, updatedAt: new Date() }; rows.push(row); return row; },
    updateMany: async ({ where, data }) => { const row = rows.find((r) => match(r, where)); if (!row) return { count: 0 }; row.data = data.data; row.schemaVersion = data.schemaVersion; row.evidenceId = data.evidenceId; row.revision += data.revision.increment; row.updatedAt = new Date(); return { count: 1 }; },
    deleteMany: async ({ where }) => { const n = rows.findIndex((r) => match(r, where)); if (n < 0) return { count: 0 }; rows.splice(n, 1); return { count: 1 }; },
  },
  taxAuditEvent: { create: async ({ data }) => { audit.push(data); return data; } },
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
  console.log('PRA manual workpaper validation and mocked action checks passed (no real DB).');
})().catch((error) => { console.error(error); process.exitCode = 1; });
