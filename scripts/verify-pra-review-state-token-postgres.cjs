/** Synthetic isolated DB test: the old token-only review path is unavailable.
 * This is a safety stopgap, not an exact-data review or filing test. */
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module'), ts = require('typescript');
const {randomUUID} = require('node:crypto');
const url = process.env.PRA_TEST_DATABASE_URL;
if (!url) throw Error('PRA_TEST_DATABASE_URL is required.');
const parsed = new URL(url);
if (parsed.protocol !== 'postgresql:' || parsed.hostname !== '127.0.0.1' || parsed.port !== '55432' || parsed.pathname !== '/pra_regression') throw Error('Refusing non-isolated test database.');
process.env.DATABASE_URL = url;
require('./lib/sales-tax-test-kit.cjs');
const {PrismaClient} = require('@prisma/client');
const db = new PrismaClient();
let email = null;
const mocks = {
  'next-auth/next': {getServerSession: async () => email ? {user:{email}} : null},
  '@/lib/auth': {authOptions:{}}, '@/lib/prisma': {prisma:db},
  '@/lib/sales-tax/pra/rollout': {PRA_PREPARATION_WORKSPACE_ENABLED:true},
  'next/cache': {revalidatePath(){}}, '@/lib/rate-limit': {consumeRateLimit:()=>({allowed:true})},
};
function load(rel) {const file=path.resolve(__dirname,'..',rel),m=new Module(file,module);m.filename=file;m.paths=Module._nodeModulePaths(path.dirname(file));const base=m.require.bind(m);m.require=id=>Object.hasOwn(mocks,id)?mocks[id]:base(id);m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,file);return m.exports;}
const prep=load('app/actions/sales-tax-pra-preparation.ts');
const workpapers=load('app/actions/sales-tax-pra-workpapers.ts');
(async()=>{let owner,other;try {
  const uuid=randomUUID();owner=await db.user.create({data:{email:`review-stop-${uuid}@example.test`}});other=await db.user.create({data:{email:`review-other-${uuid}@example.test`}});email=owner.email;
  const historical=new Date('2026-01-01T00:00:00Z');
  const draft=await db.praPreparationDraft.create({data:{userId:owner.id,businessName:'Synthetic',registrationNo:'12345678',periodStart:new Date('2026-11-01T00:00:00Z'),periodEnd:new Date('2026-11-30T00:00:00Z'),reviewedAt:historical}});
  const loaded=await prep.getPraPreparationDraftAction(draft.id);assert.equal(loaded.success,true);assert.equal(loaded.draft.reviewedAt,null);assert.equal('stateToken' in loaded,false);
  const listed=await prep.getPraPreparationDraftsAction();assert.equal(listed.success,true);assert.equal(listed.drafts.find(d=>d.id===draft.id).reviewedAt,null);
  assert.equal((await db.praPreparationDraft.findUnique({where:{id:draft.id}})).reviewedAt.toISOString(),historical.toISOString(),'old value is preserved at rest');
  // Model Tab B saving a hidden invoice, followed by Tab A trying token-only refresh and mark.
  const wp=await workpapers.savePraWorkpaperAction({draftId:draft.id,kind:'INVOICE',data:{direction:'SALES',number:'Synthetic-1',date:'2026-11-01',counterparty:'Synthetic',value:'1000.00',tax:'160.00',total:'1160.00'}});assert.equal(wp.success,true,JSON.stringify(wp));
  const before=await db.praPreparationDraft.findUnique({where:{id:draft.id}});const audit=await db.taxAuditEvent.count({where:{praPreparationDraftId:draft.id}});
  for(const token of [undefined,'', 'a'.repeat(32)]) {let r=await prep.markPraPreparationReviewedAction(draft.id,token);assert.equal(r.success,false);assert.match(r.error,/temporarily unavailable/);}
  const refreshed=await prep.refreshPraReviewStateTokenAction(draft.id);assert.equal(refreshed.success,false);assert.equal('stateToken' in refreshed,false);
  assert.equal((await db.praPreparationDraft.findUnique({where:{id:draft.id}})).reviewedAt,null);assert.equal((await db.praPreparationDraft.findUnique({where:{id:draft.id}})).updatedAt.toISOString(),before.updatedAt.toISOString());assert.equal(await db.taxAuditEvent.count({where:{praPreparationDraftId:draft.id}}),audit);
  email=other.email;assert.equal((await prep.getPraPreparationDraftAction(draft.id)).success,false);assert.equal((await prep.markPraPreparationReviewedAction(draft.id,'a'.repeat(32))).success,false);
  email=null;assert.equal((await prep.markPraPreparationReviewedAction(draft.id,'a'.repeat(32))).success,false);
  console.log('PRA review stopgap: legacy markers hidden but retained, cross-tab token refresh and mark refused, no audit/write, ownership checked (isolated PostgreSQL).');
} finally {if(owner)await db.user.delete({where:{id:owner.id}});if(other)await db.user.delete({where:{id:other.id}});await db.$disconnect();}})().catch(e=>{console.error(e);process.exitCode=1});
