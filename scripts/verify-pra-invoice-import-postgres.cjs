/**
 * Integration test for bulk PRA invoice import: only synthetic data in a
 * purpose-created loopback database. Proves ownership, append-only behaviour,
 * the per-draft cap failing closed, review invalidation, audit content and
 * serialisation of two concurrent imports. Nothing here touches a real account.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const { randomUUID } = require('node:crypto');
const url = process.env.PRA_TEST_DATABASE_URL;
if (!url) throw new Error('Set PRA_TEST_DATABASE_URL to the dedicated local pra_regression database.');
const parsedUrl = new URL(url);
if (parsedUrl.protocol !== 'postgresql:' || parsedUrl.hostname !== '127.0.0.1' || parsedUrl.port !== '55432' || parsedUrl.pathname !== '/pra_regression') throw new Error('Refusing: this test only runs against 127.0.0.1:55432/pra_regression.');
process.env.DATABASE_URL = url;
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const root = path.resolve(__dirname, '..');
function load(relative, replacements = {}) {
  const filename = path.join(root, relative);
  const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const mod = new Module(filename, module); mod.filename = filename; mod.paths = Module._nodeModulePaths(path.dirname(filename));
  const base = mod.require.bind(mod); mod.require = (id) => Object.hasOwn(replacements, id) ? replacements[id] : base(id);
  mod._compile(compiled, filename); return mod.exports;
}
const id = randomUUID();
const emailA = `pra-import-${id}-a@example.test`;
const emailB = `pra-import-${id}-b@example.test`;
let currentEmail = emailA;
const shared = { 'next/cache': { revalidatePath() {} }, 'next-auth/next': { getServerSession: async () => currentEmail ? { user: { email: currentEmail } } : null }, '@/lib/feature-flags':{SALES_TAX_ENABLED:true},'@/lib/auth': { authOptions: {} }, '@/lib/prisma': { prisma }, '@/lib/sales-tax/pra/rollout': { PRA_PREPARATION_WORKSPACE_ENABLED: true } };
const work = load('lib/sales-tax/pra/workpapers.ts');
const sheet = load('lib/sales-tax/pra/invoice-sheet.ts', { './workpapers': work });
const actions = load('app/actions/sales-tax-pra-workpapers.ts', { ...shared, '@/lib/sales-tax/pra/workpapers': work, '@/lib/sales-tax/pra/invoice-sheet': sheet });
const HEADERS = sheet.PRA_INVOICE_SHEET_HEADERS;
const quote = (value) => `"${String(value).replace(/"/g, '""')}"`;
const csvRow = (cells) => cells.map(quote).join(',');
/** A sheet built from the shipped template, so the test proves the real round trip. */
function sheetFile(rows, direction) {
  const body = rows.map((row) => csvRow(HEADERS.map((header) => row[header] ?? ''))).join('\r\n');
  const text = sheet.buildPraInvoiceImportTemplate(direction) + body + '\r\n';
  return new File([new TextEncoder().encode(text)], `invoices-${direction.toLowerCase()}.csv`, { type: 'text/csv' });
}
function formFor(draftId, direction, file) {
  const form = new FormData();
  form.set('draftId', draftId);
  form.set('direction', direction);
  if (file !== undefined) form.set('file', file);
  return form;
}
const row1 = { 'Invoice number': 'IMP-1', 'Invoice date': '2026-11-04', 'Other party name': 'Synthetic Buyer', 'Value before tax (PKR)': '1000.00', 'Tax shown on invoice (PKR)': '150.00' };
const row2 = { 'Invoice number': 'IMP-2', 'Invoice date': '05/11/2026', 'Other party name': 'Second Buyer', 'Value before tax (PKR)': 'Rs 2,500.00', 'Tax treatment as manually recorded': 'Taxable — user recorded' };
const countOf = (draftId) => prisma.praPreparationWorkpaper.count({ where: { draftId } });

(async () => {
  let a, b, draftA, draftB;
  try {
    a = await prisma.user.create({ data: { email: emailA } });
    b = await prisma.user.create({ data: { email: emailB } });
    const draftData = { businessName: 'Synthetic import test', registrationNo: '3520100999999', periodStart: new Date('2026-11-01T00:00:00Z'), periodEnd: new Date('2026-11-30T00:00:00Z'), reviewedAt: new Date() };
    draftA = await prisma.praPreparationDraft.create({ data: { ...draftData, userId: a.id } });
    draftB = await prisma.praPreparationDraft.create({ data: { ...draftData, userId: b.id } });

    // --- access control -------------------------------------------------------
    currentEmail = null;
    assert.equal((await actions.importPraInvoiceWorkpapersAction(formFor(draftA.id, 'SALES', sheetFile([row1], 'SALES')))).success, false, 'an anonymous import is refused');
    currentEmail = emailB;
    assert.equal((await actions.importPraInvoiceWorkpapersAction(formFor(draftA.id, 'SALES', sheetFile([row1], 'SALES')))).success, false, "another owner's draft is refused");
    assert.equal(await countOf(draftA.id), 0, 'a refused import writes nothing');
    currentEmail = emailA;
    assert.equal((await actions.importPraInvoiceWorkpapersAction(formFor(draftB.id, 'SALES', sheetFile([row1], 'SALES')))).success, false);

    // --- input guards ---------------------------------------------------------
    assert.equal((await actions.importPraInvoiceWorkpapersAction(formFor(draftA.id, 'OTHER', sheetFile([row1], 'SALES')))).success, false, 'an unknown direction is refused');
    assert.equal((await actions.importPraInvoiceWorkpapersAction(formFor(draftA.id, 'SALES'))).success, false, 'a missing file is refused');
    assert.equal((await actions.importPraInvoiceWorkpapersAction(formFor('nope', 'SALES', sheetFile([row1], 'SALES')))).success, false, 'an unknown draft is refused');
    const tooBig = new File([new Uint8Array(sheet.MAX_PRA_IMPORT_BYTES + 1)], 'huge.csv');
    const bigResult = await actions.importPraInvoiceWorkpapersAction(formFor(draftA.id, 'SALES', tooBig));
    assert.equal(bigResult.success, false);
    assert.match(bigResult.error, /exceeds the 4 MB limit/);
    assert.equal(await countOf(draftA.id), 0);

    // --- a rejected sheet changes nothing -------------------------------------
    const badFile = new File([new TextEncoder().encode(csvRow(['Invoice number', 'Surprise column']) + '\r\n' + csvRow(['IMP-X', 'x']))], 'bad.csv');
    const badResult = await actions.importPraInvoiceWorkpapersAction(formFor(draftA.id, 'SALES', badFile));
    assert.equal(badResult.success, false);
    assert.match(badResult.error, /Unrecognised column/);
    assert.equal(await countOf(draftA.id), 0, 'an unusable sheet imports nothing at all');
    assert.notEqual((await prisma.praPreparationDraft.findUnique({ where: { id: draftA.id } })).reviewedAt, null, 'and does not touch the review marker');

    const partialFile = new File([new TextEncoder().encode([csvRow(HEADERS), csvRow(HEADERS.map((header) => row1[header] ?? '')), csvRow(HEADERS.map((header) => (header === 'Invoice number' ? '' : row2[header] ?? '')))].join('\r\n'))], 'partial.csv');
    const partialResult = await actions.importPraInvoiceWorkpapersAction(formFor(draftA.id, 'SALES', partialFile));
    assert.equal(partialResult.success, false);
    assert.equal(partialResult.rowErrors.length, 1);
    assert.equal(partialResult.rowErrors[0].rowNumber, 3, 'the sheet row is named');
    assert.equal(await countOf(draftA.id), 0, 'one bad row blocks the whole import');

    // --- a valid import appends, invalidates review and audits -----------------
    assert.equal((await actions.savePraWorkpaperAction({ draftId: draftA.id, kind: 'INVOICE', data: { direction: 'SALES', number: 'MANUAL-1', date: '2026-11-03' } })).success, true);
    await prisma.praPreparationDraft.update({ where: { id: draftA.id }, data: { reviewedAt: new Date() } });
    const imported = await actions.importPraInvoiceWorkpapersAction(formFor(draftA.id, 'SALES', sheetFile([row1, row2], 'SALES')));
    assert.equal(imported.success, true, JSON.stringify(imported));
    assert.equal(imported.importedCount, 2);
    assert.equal(imported.skippedCommentRows, 3, 'the template note rows are reported');
    assert.ok(imported.warnings.some((warning) => /Skipped template note row/.test(warning)));
    assert.ok(imported.warnings.some((warning) => /day\/month\/year/.test(warning)), 'date conversion is reported');
    assert.ok(imported.warnings.some((warning) => /currency label/.test(warning)), 'amount conversion is reported');
    assert.equal(await countOf(draftA.id), 3, 'the manually saved invoice was kept: import is append-only');
    assert.equal((await prisma.praPreparationDraft.findUnique({ where: { id: draftA.id } })).reviewedAt, null, 'importing invalidates the local review marker');

    const list = await actions.listPraWorkpapersAction(draftA.id);
    assert.equal(list.success, true);
    const numbers = list.workpapers.map((item) => item.data.number).sort();
    assert.deepEqual(numbers, ['IMP-1', 'IMP-2', 'MANUAL-1']);
    const imp2 = list.workpapers.find((item) => item.data.number === 'IMP-2');
    assert.equal(imp2.kind, 'INVOICE');
    assert.equal(imp2.data.direction, 'SALES', 'the step set the direction, not the file');
    assert.equal(imp2.data.date, '2026-11-05', 'the sheet date was normalised before storing');
    assert.equal(imp2.data.value, '2500.00');
    assert.equal(imp2.data.treatment, 'TAXABLE', 'the select label became its stored value');
    assert.equal(imp2.evidenceId, null, 'imported rows carry no evidence link until the user adds one');
    assert.equal(imp2.revision, 1);

    const events = await prisma.taxAuditEvent.findMany({ where: { praPreparationDraftId: draftA.id, eventType: 'PRA_PREPARATION_WORKPAPER_IMPORTED' } });
    assert.equal(events.length, 1);
    assert.equal(JSON.parse(events[0].eventDataJson).imported, 2);
    assert.equal(JSON.parse(events[0].eventDataJson).direction, 'SALES');
    assert.doesNotMatch(JSON.stringify(events), /Synthetic Buyer|1000\.00|150\.00/, 'the audit event holds counts, not invoice content');

    // --- an imported row is editable and deletable like any other --------------
    assert.equal((await actions.savePraWorkpaperAction({ draftId: draftA.id, id: imp2.id, expectedRevision: 1, kind: 'INVOICE', data: { ...imp2.data, notes: 'Checked against the document' } })).success, true);
    assert.equal((await actions.deletePraWorkpaperAction({ draftId: draftA.id, id: imp2.id, expectedRevision: 2 })).success, true);
    assert.equal(await countOf(draftA.id), 2);

    // --- purchase imports stay in their own direction --------------------------
    const purchaseImport = await actions.importPraInvoiceWorkpapersAction(formFor(draftA.id, 'PURCHASE', sheetFile([{ 'Invoice number': 'BILL-1', 'Invoice date': '2026-11-08', 'Other party name': 'Synthetic Vendor' }], 'PURCHASE')));
    assert.equal(purchaseImport.success, true);
    const afterPurchase = await actions.listPraWorkpapersAction(draftA.id);
    const purchaseRows = afterPurchase.workpapers.filter((item) => item.data.direction === 'PURCHASE');
    assert.equal(purchaseRows.length, 1);
    assert.equal(purchaseRows[0].data.number, 'BILL-1');
    assert.equal(afterPurchase.workpapers.filter((item) => item.data.direction === 'SALES').length, 2, 'sales rows are untouched');

    // Same-direction and within-file repeats warn but do not overwrite or
    // silently discard records. Another direction is not a false match.
    const repeatDraft = await prisma.praPreparationDraft.create({ data: { ...draftData, userId: a.id } });
    assert.equal((await actions.savePraWorkpaperAction({ draftId: repeatDraft.id, kind: 'INVOICE', data: { direction: 'SALES', number: 'SAME-1', date: '2026-11-03' } })).success, true);
    const repeatRows = [{...row1, 'Invoice number':'same-1'}, {...row1, 'Invoice number':' SAME-1 '}];
    const repeatForm = formFor(repeatDraft.id, 'SALES', sheetFile(repeatRows, 'SALES'));
    const preview = await actions.importPraInvoiceWorkpapersAction(repeatForm);
    assert.equal(preview.success,false);assert.match(preview.error,/Nothing was imported/);assert.match(preview.repeatWarnings.join(' '),/already saved in this direction/);assert.match(preview.repeatWarnings.join(' '),/repeat a number within this file/);assert.equal(await countOf(repeatDraft.id),1);
    // Another tab edits the invoice list after the preview; an old acceptance
    // is not authority to import against the changed snapshot.
    assert.equal((await actions.savePraWorkpaperAction({ draftId: repeatDraft.id, kind: 'INVOICE', data: { direction:'SALES', number:'OTHER', date:'2026-11-03' } })).success,true);
    repeatForm.set('repeatFingerprint',preview.repeatFingerprint);
    const changedPreview=await actions.importPraInvoiceWorkpapersAction(repeatForm);assert.equal(changedPreview.success,false);assert.notEqual(changedPreview.repeatFingerprint,preview.repeatFingerprint);assert.equal(await countOf(repeatDraft.id),2);
    repeatForm.set('repeatFingerprint',changedPreview.repeatFingerprint);
    const repeated=await actions.importPraInvoiceWorkpapersAction(repeatForm);
    assert.equal(repeated.success,true);assert.equal(repeated.importedCount,2);assert.match(repeated.warnings.join(' '),/already saved in this direction/);assert.match(repeated.warnings.join(' '),/repeat a number within this file/);assert.equal(await countOf(repeatDraft.id),4);
    const otherDirection = await actions.importPraInvoiceWorkpapersAction(formFor(repeatDraft.id, 'PURCHASE', sheetFile([row1], 'PURCHASE')));
    assert.equal(otherDirection.success,true);assert.doesNotMatch(otherDirection.warnings.join(' '),/already saved in this direction/);

    // --- the per-draft cap fails closed ---------------------------------------
    await prisma.praPreparationWorkpaper.createMany({ data: Array.from({ length: 496 }, (unused, index) => ({ draftId: draftA.id, kind: 'INVOICE', schemaVersion: 3, data: { direction: 'SALES', number: `FILL-${index}`, date: '2026-11-09' } })) });
    assert.equal(await countOf(draftA.id), 499);
    const overLimit = await actions.importPraInvoiceWorkpapersAction(formFor(draftA.id, 'SALES', sheetFile([{ 'Invoice number': 'TOO-MANY-1', 'Invoice date': '2026-11-10' }, { 'Invoice number': 'TOO-MANY-2', 'Invoice date': '2026-11-11' }], 'SALES')));
    assert.equal(overLimit.success, false);
    assert.match(overLimit.error, /would exceed the 500-workpaper limit/);
    assert.match(overLimit.error, /499 already saved/);
    assert.match(overLimit.error, /Nothing was imported/);
    assert.equal(await countOf(draftA.id), 499, 'a rejected import leaves the draft exactly as it was');

    // One slot left: two concurrent single-row imports, only one may win.
    const single = () => actions.importPraInvoiceWorkpapersAction(formFor(draftA.id, 'SALES', sheetFile([{ 'Invoice number': `RACE-${randomUUID().slice(0, 8)}`, 'Invoice date': '2026-11-12' }], 'SALES')));
    const raced = await Promise.all([single(), single()]);
    assert.equal(raced.filter((result) => result.success).length, 1, 'the draft lock serialises concurrent imports');
    assert.equal(await countOf(draftA.id), 500, 'and the cap is never exceeded');

    // --- another owner still sees nothing --------------------------------------
    currentEmail = emailB;
    assert.equal((await actions.listPraWorkpapersAction(draftA.id)).success, false);
    assert.equal((await actions.importPraInvoiceWorkpapersAction(formFor(draftA.id, 'SALES', sheetFile([row1], 'SALES')))).success, false);
    assert.equal(await countOf(draftB.id), 0);
    currentEmail = emailA;
    assert.equal(await countOf(draftA.id), 500);

    console.log('PRA invoice import PostgreSQL integration passed: ownership, input guards, all-or-nothing sheets, append-only with review reset and audit counts, direction isolation, fail-closed cap and concurrent import serialisation.');
  } finally {
    if (a) await prisma.user.deleteMany({ where: { id: a.id } });
    if (b) await prisma.user.deleteMany({ where: { id: b.id } });
    await prisma.$disconnect();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
