/** Integration test: only synthetic data in a purpose-created loopback database. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const { randomUUID } = require('node:crypto');
const url = process.env.PRA_TEST_DATABASE_URL;
if (!url) throw new Error('Set PRA_TEST_DATABASE_URL to the dedicated local pra_regression database.');
const parsed = new URL(url);
if (parsed.protocol !== 'postgresql:' || parsed.hostname !== '127.0.0.1' || parsed.port !== '55432' || parsed.pathname !== '/pra_regression') throw new Error('Refusing: this test only runs against 127.0.0.1:55432/pra_regression.');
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
const id = randomUUID(); const emailA = `pra-test-${id}-a@example.test`; const emailB = `pra-test-${id}-b@example.test`;
let currentEmail = emailA;
const shared = { 'next/cache': { revalidatePath() {} }, 'next-auth/next': { getServerSession: async () => currentEmail ? { user: { email: currentEmail } } : null }, '@/lib/feature-flags':{SALES_TAX_ENABLED:true},'@/lib/auth': { authOptions: {} }, '@/lib/prisma': { prisma }, '@/lib/sales-tax/pra/rollout': { PRA_PREPARATION_WORKSPACE_ENABLED: true } };
const work = load('lib/sales-tax/pra/workpapers.ts');
// Real module: the preparation action now digests the review state through it.
const reviewToken = load('lib/sales-tax/pra/review-token.ts');
const sheet = load('lib/sales-tax/pra/invoice-sheet.ts', { './workpapers': work });
const actions = load('app/actions/sales-tax-pra-workpapers.ts', { ...shared, '@/lib/sales-tax/pra/workpapers': work, '@/lib/sales-tax/pra/invoice-sheet': sheet });
const existing = load('app/actions/sales-tax-pra-preparation.ts', {
  ...shared,
  '@/lib/rate-limit': {}, '@/lib/safe-file-types': {},
  '@/lib/sales-tax/pra/local-bank-csv': { PRA_BANK_REVIEW_CATEGORIES: [] },
  '@/lib/sales-tax/pra/evidence-crypto': {}, '@/lib/sales-tax/pra/evidence-extract': {},
  '@/lib/sales-tax/pra/upload-guard': {},
  '@/lib/sales-tax/pra/bank-statement-xlsx': {},
  '@/lib/sales-tax/pra/review-token': reviewToken,
  '@/lib/sales-tax/pra/types': { PRA_EVIDENCE_CATEGORIES: ['SALES', 'PURCHASES', 'WITHHOLDING', 'TAX_PAYMENT', 'REFUND', 'OTHER'] },
});
const invoice = { direction: 'SALES', number: 'TEST-INVOICE', date: '2026-11-12', value: '100.00', tax: '16.00' };
(async () => {
  let a, b, draftA, draftB;
  try {
    a = await prisma.user.create({ data: { email: emailA } }); b = await prisma.user.create({ data: { email: emailB } });
    const draftData = { businessName: 'Synthetic test', registrationNo: 'TEST', periodStart: new Date('2026-11-01T00:00:00Z'), periodEnd: new Date('2026-11-30T00:00:00Z'), reviewedAt: new Date() };
    draftA = await prisma.praPreparationDraft.create({ data: { ...draftData, userId: a.id } });
    draftB = await prisma.praPreparationDraft.create({ data: { ...draftData, userId: b.id } });
    // Size-constrained placeholder bytes only; cryptography itself is tested separately.
    const evA = await prisma.praPreparationEvidence.create({ data: { userId: a.id, draftId: draftA.id, category: 'SALES', fileName: 'synthetic.pdf', mimeType: 'application/pdf', sizeBytes: 1, sha256: `a-${id}`, content: Buffer.alloc(30) } });
    const evB = await prisma.praPreparationEvidence.create({ data: { userId: b.id, draftId: draftB.id, category: 'SALES', fileName: 'synthetic.pdf', mimeType: 'application/pdf', sizeBytes: 1, sha256: `b-${id}`, content: Buffer.alloc(30) } });
    assert.equal((await actions.listPraWorkpapersAction(draftB.id)).success, false);
    assert.equal((await actions.savePraWorkpaperAction({ draftId: draftB.id, kind: 'INVOICE', data: invoice })).success, false);
    assert.equal((await actions.savePraWorkpaperAction({ draftId: draftA.id, kind: 'INVOICE', data: invoice, evidenceId: evB.id })).success, false);
    assert.equal(await prisma.praPreparationWorkpaper.count({ where: { draftId: draftA.id } }), 0);
    // On this dedicated test database only, force audit insertion to fail and prove the transaction rolls back.
    await prisma.$executeRawUnsafe(`ALTER TABLE "TaxAuditEvent" ADD CONSTRAINT "pra_test_audit_failure" CHECK ("eventType" <> 'PRA_PREPARATION_WORKPAPER_SAVED') NOT VALID`);
    try {
      assert.equal((await actions.savePraWorkpaperAction({ draftId: draftA.id, kind: 'INVOICE', data: invoice })).success, false);
      assert.equal(await prisma.praPreparationWorkpaper.count({ where: { draftId: draftA.id } }), 0);
      assert.notEqual((await prisma.praPreparationDraft.findUnique({ where: { id: draftA.id } })).reviewedAt, null);
    } finally {
      await prisma.$executeRawUnsafe(`ALTER TABLE "TaxAuditEvent" DROP CONSTRAINT IF EXISTS "pra_test_audit_failure"`);
    }
    assert.equal((await actions.savePraWorkpaperAction({ draftId: draftA.id, kind: 'INVOICE', data: invoice, evidenceId: evA.id })).success, true);
    assert.equal((await prisma.praPreparationDraft.findUnique({ where: { id: draftA.id } })).reviewedAt, null);
    let list = await actions.listPraWorkpapersAction(draftA.id); assert.equal(list.success, true); assert.equal(list.workpapers.length, 1);
    const record = list.workpapers[0]; assert.equal(record.evidenceId, evA.id); assert.equal(record.revision, 1);
    const request = { draftId: draftA.id, id: record.id, expectedRevision: 1, kind: 'INVOICE', data: invoice, evidenceId: evA.id };
    const concurrent = await Promise.all([actions.savePraWorkpaperAction(request), actions.savePraWorkpaperAction(request)]);
    assert.equal(concurrent.filter((x) => x.success).length, 1, 'Only one stale-revision edit may succeed');
    assert.equal((await prisma.praPreparationWorkpaper.findUnique({ where: { id: record.id } })).revision, 2);
    assert.equal((await actions.deletePraWorkpaperAction({ draftId: draftA.id, id: record.id, expectedRevision: 1 })).success, false);
    // Existing deletion action locks the draft, invalidates its review, and FK sets workpaper evidenceId null.
    await prisma.praPreparationDraft.update({ where: { id: draftA.id }, data: { reviewedAt: new Date() } });
    assert.equal((await existing.deletePraPreparationEvidenceAction(draftA.id, evA.id)).success, true);
    assert.equal((await prisma.praPreparationWorkpaper.findUnique({ where: { id: record.id } })).evidenceId, null);
    assert.equal((await prisma.praPreparationDraft.findUnique({ where: { id: draftA.id } })).reviewedAt, null);
    assert.equal((await actions.savePraWorkpaperAction({ draftId: draftA.id, kind: 'PORTAL_EVENT', data: { event: 'PSID', reference: 'synthetic' } })).success, true);
    list = await actions.listPraWorkpapersAction(draftA.id); assert.equal(list.workpapers.length, 2);
    assert.equal((await actions.savePraWorkpaperAction({ draftId: draftA.id, kind: 'ANNEXURE_NOTE', data: { annexureName: 'Annex C', status: 'REPORTED_SUBMITTED', notes: 'Not verified' } })).success, true);
    list = await actions.listPraWorkpapersAction(draftA.id);
    assert.equal(list.workpapers.length, 3);
    const annexure = list.workpapers.find((entry) => entry.kind === 'ANNEXURE_NOTE');
    assert.equal(annexure.data.status, 'REPORTED_SUBMITTED');
    assert.equal((await prisma.praPreparationWorkpaper.findUniqueOrThrow({where: {id: annexure.id}})).schemaVersion, 3);
    currentEmail = emailB;
    assert.equal((await actions.savePraWorkpaperAction({ draftId: draftA.id, id: annexure.id, expectedRevision: annexure.revision, kind: 'ANNEXURE_NOTE', data: { annexureName: 'stolen' } })).success, false);
    currentEmail = emailA;
    // The 500-row cap is protected by a draft lock, including concurrent creates.
    await prisma.praPreparationWorkpaper.createMany({ data: Array.from({ length: 496 }, (_, i) => ({ draftId: draftA.id, kind: 'INVOICE', schemaVersion: 2, data: { ...invoice, number: `BULK-${i}` } })) });
    assert.equal(await prisma.praPreparationWorkpaper.count({ where: { draftId: draftA.id } }), 499);
    const creates = await Promise.all([actions.savePraWorkpaperAction({ draftId: draftA.id, kind: 'INVOICE', data: invoice }), actions.savePraWorkpaperAction({ draftId: draftA.id, kind: 'INVOICE', data: invoice })]);
    assert.equal(creates.filter((x) => x.success).length, 1, 'Only one create fits the limit');
    assert.equal(await prisma.praPreparationWorkpaper.count({ where: { draftId: draftA.id } }), 500);
    currentEmail = emailB;
    assert.equal((await actions.listPraWorkpapersAction(draftA.id)).success, false);
    assert.equal((await actions.deletePraWorkpaperAction({ draftId: draftA.id, id: record.id, expectedRevision: 2 })).success, false);
    assert.equal((await existing.deletePraPreparationDraftAction(draftA.id)).success, false);
    currentEmail = null; assert.equal((await actions.listPraWorkpapersAction(draftA.id)).success, false);
    currentEmail = emailA;
    assert.equal((await actions.listPraWorkpapersAction(draftA.id)).success, true);
    assert.equal(await prisma.praPreparationWorkpaper.count({ where: { draftId: draftA.id } }), 500);
    // Simulate a legacy/out-of-band extra row only in this synthetic database.
    const extra = await prisma.praPreparationWorkpaper.create({data:{draftId:draftA.id,kind:'INVOICE',schemaVersion:3,data:{...invoice,number:'OUT-OF-BAND-501'}}});
    const overflow = await actions.listPraWorkpapersAction(draftA.id);
    assert.equal(overflow.success,false,'more than 500 must fail closed');assert.match(overflow.error,/No partial list was loaded/);assert.equal('workpapers' in overflow,false);
    assert.equal(await prisma.praPreparationWorkpaper.count({where:{draftId:draftA.id}}),501,'failed listing never deletes records');
    await prisma.praPreparationWorkpaper.delete({where:{id:extra.id}});
    assert.equal((await actions.listPraWorkpapersAction(draftA.id)).success,true,'normal boundary works again');
        const events = await prisma.taxAuditEvent.findMany({ where: { praPreparationDraftId: draftA.id, eventType: 'PRA_PREPARATION_WORKPAPER_SAVED' } });
    assert.ok(events.length >= 3); assert.doesNotMatch(JSON.stringify(events), /TEST-INVOICE|100\.00|16\.00/);
    assert.equal((await existing.deletePraPreparationDraftAction(draftA.id)).success, true);
    assert.equal(await prisma.praPreparationWorkpaper.count({ where: { draftId: draftA.id } }), 0);
    const source = await prisma.praPreparationDraft.create({ data: { ...draftData, userId:a.id } });
    const target = await prisma.praPreparationDraft.create({ data: { ...draftData, userId:a.id, periodStart:new Date('2026-12-01'),periodEnd:new Date('2026-12-31') } });
    const carry = {ledger:'carry',track:'unused',originMonth:'2026-11',annexureName:'Balance A',opening:'100.01',added:'3',used:'2',removed:'0'};
    assert.ok((await actions.savePraWorkpaperAction({draftId:source.id, kind:'ANNEXURE_NOTE',data:carry})).success);
    const preview = await actions.transferPraCarryAction(target.id);
    assert.ok(preview.success,preview.error);
    assert.equal(preview.entries[0].opening,'101.01');
    const copies = await Promise.all([1,2].map(()=>actions.transferPraCarryAction(target.id,preview.token)));
    assert.equal(copies.filter(c=>c.success).length,1);
    assert.equal((await actions.transferPraCarryAction(target.id)).skipped,1);
    const purchase = {...invoice,direction:'PURCHASE',supplyOrigin:'foreign',serviceUse:'punjab',punjabResident:'yes',utilityReview:'OTHER',supplierDeposit:'MISSING'};
    assert.ok((await actions.savePraWorkpaperAction({draftId:target.id,kind:'INVOICE',data:purchase})).success);
    const saved = (await actions.listPraWorkpapersAction(target.id)).workpapers;
    assert.equal(saved.length,2);
    assert.equal(saved.find(r=>r.kind==='INVOICE').data.supplyOrigin,'foreign');
    assert.equal(saved.find(r=>r.kind==='ANNEXURE_NOTE').data.opening,'101.01');
    console.log('PRA PostgreSQL integration passed: ownership, concurrent revisions/limit, review reset, deletion, audit rollback, concurrent transfer and jurisdiction reload.');
  } finally {
    if (a) await prisma.user.deleteMany({ where: { id: a.id } });
    if (b) await prisma.user.deleteMany({ where: { id: b.id } });
    await prisma.$disconnect();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
