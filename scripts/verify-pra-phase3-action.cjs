const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');const root=path.resolve(__dirname,'..');
function load(rel,mocks={}){const f=path.join(root,rel),m=new Module(f,module);m.filename=f;m.paths=Module._nodeModulePaths(path.dirname(f));const base=m.require.bind(m);m.require=id=>Object.hasOwn(mocks,id)?mocks[id]:base(id);m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);return m.exports;}
const work=load('lib/sales-tax/pra/workpapers.ts'),capital=load('lib/sales-tax/pra/capital-ledger.ts'),research=load('lib/sales-tax/pra/research-guidance.ts'),scenario=load('lib/sales-tax/pra/scenario-tools.ts',{'./research-guidance':research}),draft=load('lib/sales-tax/pra/draft-calculation.ts',{'./scenario-tools':scenario}),arithmetic=load('lib/sales-tax/pra/phase3-arithmetic.ts'),phase=load('lib/sales-tax/pra/phase3-working.ts',{'./phase3-arithmetic':arithmetic});
const mk=(id,direction,tax)=>({id,kind:'INVOICE',schemaVersion:3,revision:1,updatedAt:new Date('2026-11-05T00:00:00Z'),evidenceId:'e1',data:{number:id,direction,tax,value:'100000',date:'2026-11-01',counterparty:'supplier',counterpartyRegistration:'123',serviceCode:'code',classificationSource:'source',returnGroup:'DOMESTIC',treatment:'TAXABLE',supplierAtl:'REPORTED_ACTIVE'}});
const sale=mk('s','SALES','16000'),purchase=mk('p','PURCHASE','4000');let rows=[sale,purchase],plans=[],session='u1@example.test',locks=0;
const db={user:{findUnique:async()=>session?{id:session.split('@')[0]}:null},praPreparationDraft:{findFirst:async({where})=>where.id==='d1'&&where.userId==='u1'?{periodStart:new Date('2026-11-01T00:00:00Z'),periodEnd:new Date('2026-11-30T00:00:00Z'),registrationNo:'12345678'}:null},praPreparationWorkpaper:{findMany:async(q)=>q.where.id?[]:rows.slice(0,q.take)},praCapitalPlan:{findMany:async()=>plans},$queryRaw:async()=>{locks++;return[];}};db.$transaction=async fn=>fn(db);
const source=load('app/actions/sales-tax-pra-calculation.ts',{'next-auth/next':{getServerSession:async()=>session?{user:{email:session}}:null},'@/lib/feature-flags':{SALES_TAX_ENABLED:true},'@/lib/auth':{authOptions:{}},'@/lib/prisma':{prisma:db},'@/lib/sales-tax/pra/rollout':{PRA_PREPARATION_WORKSPACE_ENABLED:true},'@/lib/sales-tax/pra/capital-ledger':capital,'@/lib/sales-tax/pra/workpapers':work,'@/lib/sales-tax/pra/draft-calculation':draft,'@/lib/sales-tax/pra/phase3-working':phase,'@/lib/sales-tax/pra/return-link':load('lib/sales-tax/pra/return-link.ts',{'./capital-ledger':capital})});
const target=load('app/actions/sales-tax-pra-phase3.ts',{'next-auth/next':{getServerSession:async()=>({user:{email:'session@example.invalid'}})},'@/lib/auth':{authOptions:{}},'@/app/actions/sales-tax-pra-calculation':source,'@/lib/sales-tax/pra/phase3-working':phase});
(async()=>{const snapshot=await source.getPraCalculationSnapshotAction('d1');assert.equal(snapshot.success,true);const req={draftId:'d1',fingerprint:snapshot.fingerprint,periodStart:snapshot.periodStart,periodEnd:snapshot.periodEnd,cap:'ordinary-80-assumed',otherCases:'none-reported',recordCompleteness:'complete-declared',decisions:{p:{purchaseUse:'eligible-assumed'}}};let r=await target.calculatePraOrdinaryWorkingAction(req);assert.equal(r.success,true);assert.equal(r.result.working.ordinarySubtotal,'12,000.00');
const filing={id:'f',figures:null,business:{userId:'u1',registrationNo:'12345678'},praPreparationDraft:{registrationNo:'12345678'},periodYear:2026,periodMonth:11};
db.salesTaxFiling={findFirst:async()=>filing,updateMany:async({data})=>{filing.figures=structuredClone(data.figures);return {count:1}}};
const action=cmd=>source.praEstimateAction('d1',cmd);
const save={kind:'save',choices:{...req,payable:'1'},previous:null};
const saved=await action(save);
assert.equal(saved.success,true,saved.error);
assert.equal(saved.entries[0].payable,'12,000.00');
assert.equal((await action(save)).success,false);
const approve={kind:'approve',id:saved.entries[0].id,confirmed:true};
assert.equal((await action({...approve,confirmed:false})).success,false);
assert.ok((await action(approve)).entries[0].approvedAt);
purchase.revision++;
assert.equal((await action({kind:'read'})).current,false);
assert.equal((await action(approve)).success,false);
assert.equal((await action({...save,previous:approve.id})).success,false);
purchase.revision--;
filing.business.registrationNo='99999999';
assert.equal((await action({kind:'read'})).success,false);
filing.business.registrationNo='12345678';
for(let i=0;i<11;i++){
  const next=await action({...save,previous:filing.figures.entries[0].id});
  assert.equal(next.success,true);
  assert.equal(next.entries[0].approvedAt,null);
}
assert.equal(filing.figures.entries.length,10);
assert.equal((await action(approve)).success,false);
plans=[{id:'not-recorded',sourceWorkpaperId:'p',sourceInvoice:'P',sourceSupplier:'S',entries:[]}];let planSnapshot=await source.getPraCalculationSnapshotAction('d1');assert.equal(planSnapshot.capital.length,0);assert.equal(planSnapshot.activeCapitalPlanCount,1);assert.equal((await target.calculatePraOrdinaryWorkingAction(req)).success,false);let guarded=await target.calculatePraOrdinaryWorkingAction({...req,fingerprint:planSnapshot.fingerprint});assert.equal(guarded.success,true);assert.equal(guarded.result.working.ordinarySubtotal,null);assert.match(guarded.result.blockers.join(' '),/Capital/);plans=[];purchase.data.tax='5000';r=await target.calculatePraOrdinaryWorkingAction(req);assert.equal(r.success,false);assert.match(r.error,/changed/);purchase.data.tax='4000';purchase.revision++;assert.equal((await target.calculatePraOrdinaryWorkingAction(req)).success,false);purchase.revision--;purchase.evidenceId='e2';assert.equal((await target.calculatePraOrdinaryWorkingAction(req)).success,false);purchase.evidenceId='e1';session='u2@example.test';assert.equal((await target.calculatePraOrdinaryWorkingAction(req)).success,false);session=null;assert.equal((await target.calculatePraOrdinaryWorkingAction(req)).success,false);session='u1@example.test';rows.push({...sale,id:'bad',schemaVersion:99});assert.equal((await target.calculatePraOrdinaryWorkingAction(req)).success,false);rows.pop();rows=Array.from({length:501},(_,i)=>({...sale,id:'record-'+i}));assert.equal((await target.calculatePraOrdinaryWorkingAction(req)).success,false);assert.ok(locks>=10);console.log('Integrated phase3 action + real snapshot loader: owner, stale amount/revision/evidence, unknown version and capacity passed (mock transaction; no DB).');})().catch(e=>{console.error(e);process.exitCode=1;});
