// Isolated mocked-action checks; these are not a substitute for PostgreSQL or browser tests.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
require.extensions['.ts'] = (m, f) => m._compile(ts.transpileModule(fs.readFileSync(f, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText, f);
const oldResolve = Module._resolveFilename;
Module._resolveFilename = function(request, ...args) { return oldResolve.call(this, request.startsWith('@/') ? path.join(root, request.slice(2)) : request, ...args); };
let signedIn = true, profiles = [], filings = [], drafts = [], events = [], id = 0;
const date = s => new Date(`${s}T00:00:00Z`);
const owner = 'user-1';
const db = {
 user: { findUnique: async () => ({ id: owner }) },
 salesTaxProfile: { findFirst: async ({where}) => profiles.find(x => x.id === where.id && x.userId === where.userId) || null },
 salesTaxFiling: {
  findUnique: async ({where}) => { const q = where.businessId_authority_periodYear_periodMonth; const f = filings.find(x => Object.keys(q).every(k => x[k] === q[k])); return f ? {...f, praPreparationDraft: drafts.find(d => d.salesTaxFilingId === f.id) || null} : null; },
  findFirst: async ({where}) => { const f = filings.find(x => x.id === where.id && x.userId === where.userId && x.authority === where.authority); return f ? {...f, business: profiles.find(p => p.id === f.businessId), praPreparationDraft: drafts.find(d => d.salesTaxFilingId === f.id) || null} : null; },
  create: async ({data}) => { const f = {id: `f-${++id}`, ...data}; filings.push(f); return {...f, praPreparationDraft: null}; }
 },
 praPreparationDraft: {
  findFirst: async ({where}) => drafts.find(d => d.id === where.id && d.userId === where.userId) || null,
  findMany: async ({where, select, take}) => { const rows = drafts.filter(d => d.userId === where.userId && d.salesTaxFilingId == null && d.periodStart <= where.periodStart.lte && d.periodEnd >= where.periodEnd.gte); return (take ? rows.slice(0,take) : rows).map(d => select.id ? {...d} : ({registrationNo:d.registrationNo})); },
  count: async ({where}) => drafts.filter(d => d.userId === where.userId).length,
  create: async ({data}) => {const d = {id: `d-${++id}`, ...data}; drafts.push(d); return d;},
  update: async ({where, data}) => {const d = drafts.find(x => x.id === where.id); Object.assign(d, data); return d;},
 },
 praCapitalPlan: { findMany: async () => [] },
 taxAuditEvent: { create: async ({data}) => {events.push(data);} },
 $queryRaw: async () => [],
};
db.$transaction = async cb => cb(db);
const oldLoad = Module._load;
Module._load = function(request, ...args) {
 if (request === 'next-auth/next') return {getServerSession: async () => signedIn ? {user:{email:'test@example.invalid'}} : null};
 if (request === 'next/cache') return {revalidatePath(){}};
 if (request === '@/lib/auth') return {authOptions:{}};
 if (request === '@/lib/prisma') return {prisma:db};
 if (request === '@/lib/sales-tax/pra/rollout') return {PRA_PREPARATION_WORKSPACE_ENABLED:true};
 return oldLoad.call(this, request, ...args);
};
const {praMonthBounds, praRegistrationKey, canLinkPraDraft} = require('../lib/sales-tax/pra/return-link.ts');
const {startPraReturnAction, getPraReturnAction, listPraLegacyCandidatesAction} = require('../app/actions/sales-tax-pra-return.ts');
(async () => {
 assert.deepEqual(praMonthBounds(2024,2), {start:'2024-02-01',end:'2024-02-29'});
 assert.deepEqual(praMonthBounds(2025,2), {start:'2025-02-01',end:'2025-02-28'});
 assert.equal(praMonthBounds(2025,13), null);
 assert.equal(praRegistrationKey('12-345 678'), '12345678');
 assert.equal(praRegistrationKey('PRA-12345678'), null);
 assert.equal(canLinkPraDraft({draftRegistration:'12345678',profileRegistration:'12-345-678',periodStart:'2024-02-01',periodEnd:'2024-02-28',year:2024,month:2}), false);
 assert.equal(canLinkPraDraft({draftRegistration:'12345678',profileRegistration:'12-345-678',periodStart:'2024-02-01',periodEnd:'2024-02-29',year:2024,month:2}), false);
 profiles = [{id:'b1',userId:owner,businessName:'Example',registrationNo:'12-345-678'}, {id:'other',userId:'user-2',businessName:'Other',registrationNo:'12345678'}];
 signedIn = false; assert.equal((await startPraReturnAction({businessId:'b1',year:2024,month:2})).success, false); signedIn = true;
 assert.equal((await startPraReturnAction({businessId:'other',year:2024,month:2})).success, false);
 drafts.push({id:'old',userId:owner,salesTaxFilingId:null,businessName:'Old Name',registrationNo:'12-345-678',periodStart:date('2024-02-01'),periodEnd:date('2024-02-29'),reviewedAt:date('2024-03-01')});
 const candidates = await listPraLegacyCandidatesAction({businessId:'b1',year:2024,month:2});
 assert.equal(candidates.success,true); assert.equal(candidates.drafts.length,1); assert.equal(candidates.drafts[0].id,'old'); assert.equal(candidates.drafts[0].linkable,true);
 assert.equal((await listPraLegacyCandidatesAction({businessId:'other',year:2024,month:2})).success,false);
 drafts.push({id:'partial',userId:owner,salesTaxFilingId:null,businessName:'Partial',registrationNo:'12-345-678',periodStart:date('2024-02-10'),periodEnd:date('2024-02-29')}, {id:'unknown',userId:owner,salesTaxFilingId:null,businessName:'Unknown',registrationNo:'PRA??',periodStart:date('2024-02-01'),periodEnd:date('2024-02-29')}, {id:'notmine',userId:'user-2',salesTaxFilingId:null,businessName:'Other owner',registrationNo:'12-345-678',periodStart:date('2024-02-01'),periodEnd:date('2024-02-29')});
 const mixed = await listPraLegacyCandidatesAction({businessId:'b1',year:2024,month:2});
 assert.deepEqual(mixed.drafts.map(d=>[d.id,d.linkable]),[['old',true],['partial',false],['unknown',false]]);
 drafts = drafts.filter(d=>!['partial','unknown','notmine'].includes(d.id));
 const savedDrafts = drafts;
 drafts = Array.from({length:100}, (_,i) => ({...savedDrafts[0], id:`bulk-${i}`}));
 assert.equal((await listPraLegacyCandidatesAction({businessId:'b1',year:2024,month:2})).drafts.length,100);
 drafts.push({...drafts[0],id:'bulk-100'});
 const overflow = await listPraLegacyCandidatesAction({businessId:'b1',year:2024,month:2});
 assert.equal(overflow.success,false); assert.match(overflow.error,/Too many overlapping/);
 assert.match((await startPraReturnAction({businessId:'b1',year:2024,month:2})).error,/overlaps/);
 assert.equal(filings.length,0); drafts = savedDrafts;
 assert.match((await startPraReturnAction({businessId:'b1',year:2024,month:2})).error, /overlaps/);
 assert.equal(filings.length, 0);
 drafts.push({id:'another-owner',userId:'user-2',salesTaxFilingId:null,registrationNo:'12345678',periodStart:date('2024-02-01'),periodEnd:date('2024-02-29')});
 assert.equal((await startPraReturnAction({businessId:'b1',year:2024,month:2,legacyDraftId:'another-owner'})).success, false);
 assert.equal((await startPraReturnAction({businessId:'b1',year:2024,month:3,legacyDraftId:'old'})).success, false);
 const first = await startPraReturnAction({businessId:'b1',year:2024,month:2,legacyDraftId:'old'});
 assert.equal(first.success, true); assert.equal(first.draftId,'old'); assert.equal(first.alreadyExisted,false);
 assert.equal(drafts[0].reviewedAt.toISOString(),date('2024-03-01').toISOString());
 assert.equal(drafts[0].businessName, 'Old Name'); assert.equal(events.length,1);
 const again = await startPraReturnAction({businessId:'b1',year:2024,month:2});
 assert.equal(again.filingId, first.filingId); assert.equal(again.alreadyExisted,true); assert.equal(filings.length,1);
 assert.equal((await getPraReturnAction(first.filingId)).success,true);
 profiles[0].registrationNo='87654321';
 assert.match((await getPraReturnAction(first.filingId)).error,/identity/);
 assert.match((await startPraReturnAction({businessId:'b1',year:2024,month:2})).error,/identity/);
 profiles[0].registrationNo='12-345-678';
 const fresh = await startPraReturnAction({businessId:'b1',year:2024,month:3});
 assert.equal(fresh.success,true); assert.notEqual(fresh.draftId,'old'); assert.equal(drafts.find(d=>d.id===fresh.draftId).periodEnd.toISOString().slice(0,10),'2024-03-31');
 filings.find(f=>f.id===fresh.filingId).status='SUBMITTED';
 assert.equal((await startPraReturnAction({businessId:'b1',year:2024,month:3})).success,false);
 assert.equal((await getPraReturnAction(fresh.filingId)).success,false);
 console.log('PRA return foundation and candidate lookup: mocked/pure checks passed (no PostgreSQL or browser)');
})().catch(error => {console.error(error); process.exitCode=1;});
