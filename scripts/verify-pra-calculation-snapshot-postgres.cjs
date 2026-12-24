'use strict';
/** Synthetic local PostgreSQL only. No production or portal access. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript'),{randomUUID}=require('node:crypto');
const url=process.env.PRA_TEST_DATABASE_URL;if(!url)throw Error('PRA_TEST_DATABASE_URL required');const parsed=new URL(url);
if(parsed.protocol!=='postgresql:'||parsed.hostname!=='127.0.0.1'||parsed.port!=='55432'||parsed.pathname!=='/pra_regression')throw Error('Only the isolated synthetic PRA database is permitted');
process.env.DATABASE_URL=url;require('./lib/sales-tax-test-kit.cjs');const {PrismaClient}=require('@prisma/client');const db=new PrismaClient();let email;
const mocks={'next-auth/next':{getServerSession:async()=>email?{user:{email}}:null},'@/lib/auth':{authOptions:{}},'@/lib/prisma':{prisma:db},'@/lib/feature-flags':{SALES_TAX_ENABLED:true},'@/lib/sales-tax/pra/rollout':{PRA_PREPARATION_WORKSPACE_ENABLED:true}};
function load(rel){const f=path.resolve(__dirname,'..',rel),m=new Module(f,module);m.filename=f;m.paths=Module._nodeModulePaths(path.dirname(f));const base=m.require.bind(m);m.require=id=>Object.hasOwn(mocks,id)?mocks[id]:base(id);m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);return m.exports;}
const calculation=load('app/actions/sales-tax-pra-calculation.ts');
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
(async()=>{let owner,other;try{
 owner=await db.user.create({data:{email:`calc-synthetic-${randomUUID()}@example.test`}});other=await db.user.create({data:{email:`calc-other-${randomUUID()}@example.test`}});email=owner.email;
 const draft=await db.praPreparationDraft.create({data:{userId:owner.id,businessName:'Synthetic',registrationNo:'12345678',periodStart:new Date('2026-11-01T00:00:00Z'),periodEnd:new Date('2026-11-30T00:00:00Z')}});
 const source=await db.praPreparationWorkpaper.create({data:{draftId:draft.id,kind:'INVOICE',schemaVersion:3,data:{direction:'PURCHASE',number:'CAP',date:'2026-11-01',value:'100',tax:'16'}}});
 const first=await calculation.getPraCalculationSnapshotAction(draft.id);assert.equal(first.success,true);assert.equal(first.activeCapitalPlanCount,0);
 const plan=await db.praCapitalPlan.create({data:{userId:owner.id,businessKey:'12345678',supplierKey:'synthetic',invoiceKey:'cap',sourceWorkpaperId:source.id,sourceRevision:source.revision,sourceInvoice:'CAP',sourceSupplier:'Synthetic',totalPaisa:1600n,startMonth:'2026-11',remainderPolicy:'first',capTreatment:'after'}});
 const next=await calculation.getPraCalculationSnapshotAction(draft.id);assert.equal(next.success,true);assert.equal(next.activeCapitalPlanCount,1);assert.equal(next.capital.length,0);assert.notEqual(first.fingerprint,next.fingerprint);
 await db.praCapitalPlan.delete({where:{id:plan.id}});
 email=other.email;assert.equal((await calculation.getPraCalculationSnapshotAction(draft.id)).success,false);email=owner.email;
 // A writer owns the draft and later inserts an audit event, whose FK needs a
 // user key-share lock. Snapshot may wait for the draft but must not deadlock.
 let release,locked;const hold=new Promise(r=>release=r),ready=new Promise(r=>locked=r);
 const writer=db.$transaction(async tx=>{await tx.$queryRaw`SELECT "id" FROM "PraPreparationDraft" WHERE "id" = ${draft.id} FOR UPDATE`;locked();await hold;await tx.taxAuditEvent.create({data:{userId:owner.id,praPreparationDraftId:draft.id,eventType:'SYNTHETIC_CALC_LOCK'}});},{timeout:10000});
 await ready;let finished=false;const pending=calculation.getPraCalculationSnapshotAction(draft.id).then(x=>{finished=true;return x});await delay(150);assert.equal(finished,false,'snapshot should wait for the held draft');release();await writer;assert.equal((await pending).success,true,'snapshot must succeed after writer and audit commit');
 console.log('PRA calculation snapshot PostgreSQL: owner isolation, active plan without entry, fingerprint, and held-writer audit lock PASS (synthetic database).');
}finally{if(owner)await db.user.delete({where:{id:owner.id}});if(other)await db.user.delete({where:{id:other.id}});await db.$disconnect();}})().catch(e=>{console.error(e);process.exitCode=1});
