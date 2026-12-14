/* Synthetic in-process guard and action tests. This is not a distributed load test. */
const assert = require('node:assert/strict');
const Module = require('node:module');
const {load} = require('./lib/sales-tax-test-kit.cjs');
const {tryAcquireSrbBankImport} = load('lib/sales-tax/srb/bank-import-guard.ts');
let a = tryAcquireSrbBankImport(), b = tryAcquireSrbBankImport();
assert.ok(a && b); assert.equal(tryAcquireSrbBankImport(),null);
a(); a(); const c = tryAcquireSrbBankImport(); assert.ok(c); assert.equal(tryAcquireSrbBankImport(),null); b(); c();
let sessionEmail = 'synthetic-guard-one@example.invalid', failTransaction = false, stored = null;
const filing = {id:'f1',userId:'test-user',businessId:'b1',authority:'SRB',status:'DRAFT',periodYear:2026,periodMonth:9};
const prisma = {
 user:{findUnique:async ({where})=>({id:where.email})},
 salesTaxFiling:{findFirst:async ({where})=> where.id === 'f1' && where.authority === 'SRB' ? {...filing,userId:where.userId} : null},
 salesTaxUpload:{findUnique:async ()=>stored,findMany:async ()=>stored?[{filingId:'f1',grid:stored.grid}]:[],upsert:async ({create,update})=>{stored=stored?{...stored,...update}:{...create};}},
 srbBankEvidence:{count:async()=>0},
 taxAuditEvent:{create:async()=>{}},
 $queryRaw:async()=>[],
 $transaction:async fn=>{if(failTransaction)throw Error('synthetic transaction error');return fn(prisma);},
};
const old = Module._load;
Module._load = function(request,parent,isMain) {
 if(request==='next-auth/next') return {getServerSession:async()=>sessionEmail?{user:{email:sessionEmail}}:null};
 if(request==='@/lib/auth') return {authOptions:{}};
 if(request==='@/lib/prisma') return {prisma};
 return old.call(this,request,parent,isMain);
};
const actions=load('app/actions/sales-tax-srb-bank.ts');
function form(text,id='f1') {const fd=new FormData();fd.set('filingId',id);fd.set('bankName','Example');fd.set('accountLabel','Synthetic');fd.set('file',new File([text],'statement.csv'));return fd;}
const valid='Date,Description,Debit\n2026-09-01,Supplier,100';
(async()=>{
 const original=File.prototype.arrayBuffer;
 let arrivals=0, unblock, reached;
 const hold=new Promise(resolve=>{unblock=resolve});
 const both=new Promise(resolve=>{reached=resolve});
 let blocking=true;
 File.prototype.arrayBuffer=async function(){ arrivals++; if(blocking){if(arrivals===2)reached();await hold;} return original.call(this); };
 try {
  sessionEmail=null; assert.equal((await actions.uploadSrbBankIntelligenceAction(form(valid))).success,false); assert.equal(arrivals,0);
  sessionEmail='synthetic-guard-one@example.invalid'; assert.equal((await actions.uploadSrbBankIntelligenceAction(form(valid,'not-owned'))).success,false); assert.equal(arrivals,0,'unauthorized filing rejected before reading bytes');
  const first=actions.uploadSrbBankIntelligenceAction(form('bad'));
  const second=actions.uploadSrbBankIntelligenceAction(form('bad'));
  await Promise.race([both,new Promise((_,reject)=>setTimeout(()=>reject(Error('two imports did not reach barrier')),5000))]);
  const third=await actions.uploadSrbBankIntelligenceAction(form(valid));
  assert.equal(third.success,false); assert.match(third.error,/busy/); assert.equal(arrivals,2,'busy request does not read bytes');
  blocking=false; unblock(); assert.equal((await first).success,false); assert.equal((await second).success,false);
  assert.equal((await actions.uploadSrbBankIntelligenceAction(form(valid))).success,true,'slots released after parsing failure');
  for(let i=0;i<27;i++) assert.equal((await actions.uploadSrbBankIntelligenceAction(form('bad'))).success,false);
  const limited=await actions.uploadSrbBankIntelligenceAction(form('bad'));
  assert.equal(limited.success,false); assert.match(limited.error,/Too many bank import attempts/);
  assert.equal(arrivals,30,'busy and denied requests do not consume parse budget or read bytes');
  sessionEmail='synthetic-guard-two@example.invalid'; failTransaction=true;
  assert.equal((await actions.uploadSrbBankIntelligenceAction(form(valid+'\n2026-09-02,Other,1'))).success,false);
  failTransaction=false;
  assert.equal((await actions.uploadSrbBankIntelligenceAction(form(valid+'\n2026-09-02,Other,1'))).success,true,'slot released after DB failure');
  console.log('SRB process-local bank import guard checks passed: auth, capacity, parse budget and failure cleanup.');
 } finally {blocking=false;unblock();File.prototype.arrayBuffer=original;}
})().catch(e=>{console.error(e);process.exitCode=1});
