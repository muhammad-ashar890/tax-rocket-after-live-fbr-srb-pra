/**
 * The local review marker must never outlive a change it has not seen.
 *
 * Two holes existed here. First, a capital plan belongs to the business
 * registration, so recording or voiding a month from one month's draft also
 * changes what every other month's draft shows — but only the acting draft's
 * marker used to be cleared. Second, a "mark reviewed" committing in another
 * tab could land after a capital change and leave a marker that never saw it.
 *
 * This suite pins both, on an isolated synthetic PostgreSQL database:
 *  - cross-period reset within one business
 *  - no over-invalidation across a different business or a different owner
 *  - reset on create, record, void-month and void-plan alike
 *  - a held concurrent review cannot survive a later capital change
 *  - the owner-draft scan fails closed instead of guessing
 *
 * Everything here is synthetic. It proves code behaviour only and is never
 * evidence for a real return, filing or payment.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs'); const path = require('node:path'); const Module = require('node:module'); const ts = require('typescript');
const { randomUUID } = require('node:crypto');

const url = process.env.PRA_TEST_DATABASE_URL;
if (!url) throw Error('PRA_TEST_DATABASE_URL is required.');
const parsed = new URL(url);
if (parsed.protocol !== 'postgresql:' || parsed.hostname !== '127.0.0.1' || parsed.port !== '55432' || parsed.pathname !== '/pra_regression') throw Error('Refusing non-isolated test database.');
process.env.DATABASE_URL = url;

const { PrismaClient } = require('@prisma/client');
// Installs the "@/" path resolver and the TypeScript require hook, the same way
// the other verify suites load app code outside Next.
require('./lib/sales-tax-test-kit.cjs');
const db = new PrismaClient();
const root = path.resolve(__dirname, '..');

function load(rel, mocks = {}) {
  const file = path.join(root, rel);
  const m = new Module(file, module);
  m.filename = file; m.paths = Module._nodeModulePaths(path.dirname(file));
  const base = m.require.bind(m);
  m.require = (id) => Object.hasOwn(mocks, id) ? mocks[id] : base(id);
  m._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, file);
  return m.exports;
}

let email = null;
const session = { 'next-auth/next': { getServerSession: async () => (email ? { user: { email } } : null) }, '@/lib/auth': { authOptions: {} }, '@/lib/prisma': { prisma: db }, '@/lib/sales-tax/pra/rollout': { PRA_PREPARATION_WORKSPACE_ENABLED: true } };
const helpers = { '@/lib/sales-tax/pra/capital-ledger': load('lib/sales-tax/pra/capital-ledger.ts'), '@/lib/sales-tax/pra/workpapers': load('lib/sales-tax/pra/workpapers.ts') };
const capital = load('app/actions/sales-tax-pra-capital.ts', { ...session, ...helpers, 'next/cache': { revalidatePath() {} } });
const preparation = load('app/actions/sales-tax-pra-preparation.ts', { ...session, 'next/cache': { revalidatePath() {} }, '@/lib/rate-limit': { consumeRateLimit: async () => ({ allowed: true }) } });

const reviewedAt = async (draftId) => (await db.praPreparationDraft.findUnique({ where: { id: draftId }, select: { reviewedAt: true } })).reviewedAt;
// Seed historical values directly: production review marking is disabled.
// This suite exercises capital invalidation, not a functioning approval flow.
const markReviewed = async (draftId) => {
  await db.praPreparationDraft.update({ where: { id: draftId }, data: { reviewedAt: new Date() } });
  assert.notEqual(await reviewedAt(draftId), null);
};
const monthBounds = (month) => ({ periodStart: new Date(`${month}-01T00:00:00.000Z`), periodEnd: new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)) });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

(async () => {
  const uuid = randomUUID();
  let owner = null, stranger = null, flooded = null;
  try {
    owner = await db.user.create({ data: { email: `freshness-${uuid}@example.test` } });
    stranger = await db.user.create({ data: { email: `freshness-other-${uuid}@example.test` } });
    flooded = await db.user.create({ data: { email: `freshness-flood-${uuid}@example.test` } });
    email = owner.email;

    // One business (registration 12345678) across two months, plus a different
    // business of the same owner and the same business of a different owner.
    const makeDraft = async (userId, registrationNo, month) => db.praPreparationDraft.create({ data: { userId, businessName: 'Synthetic', registrationNo, ...monthBounds(month) } });
    const nov = await makeDraft(owner.id, '12345678', '2026-11');
    const dec = await makeDraft(owner.id, '12345678', '2026-12');
    const otherBusiness = await makeDraft(owner.id, '87654321', '2026-11');
    const otherOwner = await makeDraft(stranger.id, '12345678', '2026-11');

    await markReviewed(nov.id); await markReviewed(dec.id);
    await markReviewed(otherBusiness.id);
    // The other owner's draft can only be reviewed by that owner's session.
    email = stranger.email;
    await markReviewed(otherOwner.id);
    email = owner.email;

    // A purchase invoice in December drives a plan that spans both months.
    const source = await db.praPreparationWorkpaper.create({ data: { draftId: dec.id, kind: 'INVOICE', schemaVersion: 3, data: { direction: 'PURCHASE', number: 'Inv-Fresh-1', date: '2026-12-01', counterpartyRegistration: 'SUP-1', tax: '120.00' } } });
    const planInput = { draftId: dec.id, workpaperId: source.id, eligibleAmount: '120.00', startMonth: '2026-11', remainderPolicy: 'first', capTreatment: 'after' };

    // 1. Creating a plan from December clears November's marker too.
    assert.equal((await capital.createPraCapitalPlanAction(planInput)).success, true);
    assert.equal(await reviewedAt(dec.id), null, 'the acting draft must be reset');
    assert.equal(await reviewedAt(nov.id), null, 'a capital plan is cross-period: the other month of the same business must be reset');

    // 2. No over-invalidation: another business and another owner are untouched.
    assert.notEqual(await reviewedAt(otherBusiness.id), null, 'a different business registration must keep its own marker');
    assert.notEqual(await reviewedAt(otherOwner.id), null, 'a different owner must never be touched');

    const planId = (await capital.listPraCapitalAction(dec.id)).plans[0].id;

    // 3. Recording a month from November clears December.
    await markReviewed(dec.id);
    assert.equal((await capital.recordPraCapitalMonthAction({ draftId: nov.id, planId })).success, true);
    assert.equal(await reviewedAt(dec.id), null, 'recording from one month must reset the other month of the same business');

    // 4. Voiding a month clears the other draft as well.
    await markReviewed(dec.id);
    assert.equal((await capital.voidPraCapitalMonthAction({ draftId: nov.id, planId, month: '2026-11', reason: 'synthetic correction' })).success, true);
    assert.equal(await reviewedAt(dec.id), null, 'a voided month must reset the other month of the same business');

    // 5. Voiding the whole plan clears the other draft as well.
    assert.equal((await capital.recordPraCapitalMonthAction({ draftId: nov.id, planId })).success, true);
    assert.equal((await capital.voidPraCapitalMonthAction({ draftId: nov.id, planId, month: '2026-11', reason: 'synthetic correction' })).success, true);
    await markReviewed(dec.id);
    assert.equal((await capital.voidPraCapitalPlanAction({ draftId: nov.id, planId, reason: 'synthetic correction' })).success, true);
    assert.equal(await reviewedAt(dec.id), null, 'a voided plan must reset the other month of the same business');

    // 6. Concurrency: a review held open in another tab must not survive a
    //    capital change that commits after it. The capital action has to wait
    //    for the review's row lock, then clear the marker on its way out.
    const second = await db.praPreparationWorkpaper.create({ data: { draftId: dec.id, kind: 'INVOICE', schemaVersion: 3, data: { direction: 'PURCHASE', number: 'Inv-Fresh-2', date: '2026-12-02', counterpartyRegistration: 'SUP-2', tax: '60.00' } } });
    assert.equal((await capital.createPraCapitalPlanAction({ draftId: dec.id, workpaperId: second.id, eligibleAmount: '60.00', startMonth: '2026-12', remainderPolicy: 'first', capTreatment: 'after' })).success, true);
    const heldPlanId = (await capital.listPraCapitalAction(dec.id)).plans.find((plan) => plan.invoice === 'Inv-Fresh-2').id;

    let releaseHold = null;
    const heldReview = db.$transaction(async (tx) => {
      // Simulate a legacy row-locked marker write while capital changes.
      // The current production mark action is disabled.
      await tx.$queryRaw`SELECT "id" FROM "PraPreparationDraft" WHERE "id" = ${nov.id} AND "userId" = ${owner.id} FOR UPDATE`;
      await tx.praPreparationDraft.update({ where: { id: nov.id }, data: { reviewedAt: new Date() } });
      await new Promise((resolve) => { releaseHold = resolve; });
      return true;
    }, { timeout: 60000 });

    await sleep(200);
    let capitalSettled = false;
    const capitalChange = capital.recordPraCapitalMonthAction({ draftId: dec.id, planId: heldPlanId }).then((result) => { capitalSettled = true; return result; });
    await sleep(600);
    assert.equal(capitalSettled, false, 'a capital change must wait for a concurrent review of another month instead of skipping it');

    releaseHold();
    await heldReview;
    assert.equal((await capitalChange).success, true);
    assert.equal(await reviewedAt(nov.id), null, 'a review that committed before a capital change must not survive it');

    // Directly seeded historical values do not spontaneously change after capital commits.
    await markReviewed(nov.id);
    assert.notEqual(await reviewedAt(nov.id), null, 'a review made after the last capital change must stand');

    // 7. The owner-draft scan fails closed rather than silently invalidating
    //    only the drafts it happened to see.
    email = flooded.email;
    const floodDrafts = [];
    for (let index = 0; index < 101; index += 1) {
      floodDrafts.push(await db.praPreparationDraft.create({ data: { userId: flooded.id, businessName: 'Synthetic Flood', registrationNo: '55555555', ...monthBounds('2026-11') } }));
    }
    const floodSource = await db.praPreparationWorkpaper.create({ data: { draftId: floodDrafts[0].id, kind: 'INVOICE', schemaVersion: 3, data: { direction: 'PURCHASE', number: 'Inv-Flood', date: '2026-11-01', counterpartyRegistration: 'SUP-9', tax: '10.00' } } });
    const floodedResult = await capital.createPraCapitalPlanAction({ draftId: floodDrafts[0].id, workpaperId: floodSource.id, eligibleAmount: '10.00', startMonth: '2026-11', remainderPolicy: 'first', capTreatment: 'after' });
    assert.equal(floodedResult.success, false);
    assert.match(floodedResult.error, /review-invalidation scan limit/);
    assert.equal(await db.praCapitalPlan.count({ where: { userId: flooded.id } }), 0, 'a failed invalidation scan must commit nothing');
    assert.equal(await db.praPreparationWorkpaper.count({ where: { draftId: floodDrafts[0].id } }), 1, 'the source workpaper must be untouched');

    email = null;
    assert.equal((await capital.listPraCapitalAction(nov.id)).success, false, 'another owner must not read this ledger');

    console.log('PRA review freshness passed on isolated PostgreSQL: cross-period reset, business/owner isolation, void paths, held concurrent review, and fail-closed scan limit.');
  } finally {
    for (const user of [owner, stranger, flooded]) if (user) await db.user.deleteMany({ where: { id: user.id } });
    await db.$disconnect();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
