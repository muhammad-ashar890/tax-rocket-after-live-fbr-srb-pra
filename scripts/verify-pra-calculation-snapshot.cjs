const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), Module = require('node:module'), ts = require('typescript');
const root=path.resolve(__dirname,'..');
function load(rel,mocks={}) { const f=path.join(root,rel), m=new Module(f,module); m.filename=f; m.paths=Module._nodeModulePaths(path.dirname(f)); const base=m.require.bind(m); m.require=id=>Object.hasOwn(mocks,id)?mocks[id]:base(id); m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f); return m.exports; }
const research=load('lib/sales-tax/pra/research-guidance.ts'), scenario=load('lib/sales-tax/pra/scenario-tools.ts',{'./research-guidance':research}), calc=load('lib/sales-tax/pra/draft-calculation.ts',{'./scenario-tools':scenario}), work=load('lib/sales-tax/pra/workpapers.ts'), {calculationReviewHints:hints}=load('lib/sales-tax/pra/calculation-review.ts');
const capitalLib=load('lib/sales-tax/pra/capital-ledger.ts');
const mk=(id,kind,data,evidenceId=null)=>({id,kind,data,evidenceId,revision:1,schemaVersion:3,updatedAt:new Date('2026-12-01T00:00:00Z')});
const sale=mk('s','INVOICE',{direction:'SALES',number:'Inv-A',date:'2026-11-01',value:'100',tax:'16'}), wh=mk('w','WITHHOLDING',{invoiceNumber:'inv-a',withheld:'4',taxShown:'16.00'});
let capitalPlans=[], rows=[sale,wh], session='u1@example.test', periodStart=new Date('2026-11-01T00:00:00Z'), periodEnd=new Date('2026-11-30T00:00:00Z'), locks=0;
const db={user:{findUnique:async()=>session?{id:session.split('@')[0]}:null},praPreparationDraft:{findFirst:async({where})=>where.id==='d1' && where.userId==='u1'?{periodStart,periodEnd,registrationNo:"ABC"}:null},praPreparationWorkpaper:{findMany:async(q)=>q.where.id ? rows.filter(r=>q.where.id.in.includes(r.id)) : rows.slice(0,q.take)},praCapitalPlan:{findMany:async()=>capitalPlans},$queryRaw:async()=>{locks++;return[];}};db.$transaction=async(fn)=>fn(db);
const actions=load('app/actions/sales-tax-pra-calculation.ts',{'next-auth/next':{getServerSession:async()=>session?{user:{email:session}}:null},'@/lib/feature-flags':{SALES_TAX_ENABLED:true},'@/lib/auth':{authOptions:{}},'@/lib/prisma':{prisma:db},'@/lib/sales-tax/pra/rollout':{PRA_PREPARATION_WORKSPACE_ENABLED:true},'@/lib/sales-tax/pra/capital-ledger':capitalLib,'@/lib/sales-tax/pra/workpapers':work,'@/lib/sales-tax/pra/draft-calculation':calc});
(async()=>{
 let snap=await actions.getPraCalculationSnapshotAction('d1'); assert.equal(snap.success,true); assert.equal(snap.rows.length,2); assert.equal(snap.fingerprint.length,64);
 assert.equal(snap.activeCapitalPlanCount,0);
 const input={draftId:'d1',fingerprint:snap.fingerprint,periodStart:'2026-11-01',periodEnd:'2026-11-30',decisions:{s:{choice:'include',amount:'16'},w:{choice:'include',withholdingBasis:'other-review',amount:'4'}},capitalPlanIds:[],capMode:'none',adjustments:{priorCredit:'0',priorCreditTreatment:'input',additions:'0',otherCredits:'0'}};
 let out=await actions.calculatePraSnapshotAction(input); assert.equal(out.success,true);assert.equal(out.result.afterCredits,'12.00');
 {
   const receipts=[{id:'r1',dateText:'2026-11-23',creditText:'100',category:'CUSTOMER_RECEIPT',debitText:null}];
   db.praPreparationBankTransaction={findMany:async ({where})=>{
     assert.equal(where.userId,'u1');assert.equal(where.draftId,'d1');return receipts;
   }};
   rows.push(mk('digital','ANNEXURE_NOTE',{ledger:'digital',annexureName:'SET-01',notes:'Reviewed allocation',agent:'Bank',grossPaid:'102',
     settlementDate:'2026-11-23',bankNet:'100',fees:'0',taxShown:'2',collected:'2',collectionCase:'full',certificateNumber:'C1',certificateTax:'2',depositReference:'D1',depositAmount:'2'}));
   const snapshot=await actions.getPraCalculationSnapshotAction('d1');
   assert.equal(snapshot.receiptMatches[0].receiptId,'r1');
   const request={...input,fingerprint:snapshot.fingerprint,adjustments:{...input.adjustments,ledgerIds:['digital']}};
   assert.equal((await actions.calculatePraSnapshotAction(request)).result.afterCredits,'10.00');
   receipts.push({...receipts[0],id:'r2'});
   assert.equal((await actions.calculatePraSnapshotAction(request)).success,false);
   const again=await actions.getPraCalculationSnapshotAction('d1');
   const duplicate=await actions.calculatePraSnapshotAction({...request,fingerprint:again.fingerprint});
   assert.equal(duplicate.success,false);
   assert.match(duplicate.error,/unique customer receipt/);
   rows.pop();
 }
 capitalPlans=[{id:'pending-plan',sourceWorkpaperId:'s',sourceInvoice:'Inv-A',sourceSupplier:'SUP',capTreatment:'after',entries:[]}];
 let pending=await actions.getPraCalculationSnapshotAction('d1');assert.equal(pending.capital.length,0);assert.equal(pending.activeCapitalPlanCount,1);assert.notEqual(pending.fingerprint,snap.fingerprint);assert.equal((await actions.calculatePraSnapshotAction(input)).success,false);
 capitalPlans=[{id:'plan',sourceWorkpaperId:'s',sourceInvoice:'Inv-A',sourceSupplier:'SUP',capTreatment:'after',entries:[{amountPaisa:100n,draftId:'d1',month:'2026-11'}]}];
 assert.equal((await actions.calculatePraSnapshotAction(input)).success,false); let fresh=await actions.getPraCalculationSnapshotAction('d1'); assert.equal(fresh.capital.length,1);
 let dupReq={...input,fingerprint:fresh.fingerprint,capitalPlanIds:['plan']};assert.match((await actions.calculatePraSnapshotAction(dupReq)).error,/same source purchase/);
 let safeReq={...dupReq,decisions:{s:{choice:'exclude',amount:''},w:{choice:'include',withholdingBasis:'other-review',amount:'4'}}};let safe=await actions.calculatePraSnapshotAction(safeReq);assert.equal(safe.success,true);assert.equal(safe.result.capitalAfterCap,'0.00');assert.match(safe.result.reviewBlockers.map(x=>x.message).join(' '),/1.00 of mature capital input was left unused/);
 assert.equal((await actions.calculatePraSnapshotAction({...safeReq,capitalPlanIds:['plan','plan']})).success,false);
 capitalPlans=[];
 sale.data.tax='17'; out=await actions.calculatePraSnapshotAction(input); assert.equal(out.success,false); assert.match(out.error,/changed/);sale.data.tax='16';
 sale.evidenceId='e1';assert.equal((await actions.calculatePraSnapshotAction(input)).success,false);sale.evidenceId=null;
 rows.push(mk('x','INVOICE',{direction:'SALES',number:'Other',date:'2026-11-03',tax:'1'}));assert.equal((await actions.calculatePraSnapshotAction(input)).success,false);rows.pop();
 periodEnd=new Date('2026-12-31T00:00:00Z');assert.equal((await actions.calculatePraSnapshotAction(input)).success,false);periodEnd=new Date('2026-11-30T00:00:00Z');
 session='u2@example.test';assert.equal((await actions.getPraCalculationSnapshotAction('d1')).success,false);session=null;assert.equal((await actions.getPraCalculationSnapshotAction('d1')).success,false);session='u1@example.test';
 rows.push({...sale,id:'bad',schemaVersion:99});assert.equal((await actions.getPraCalculationSnapshotAction('d1')).success,false);rows.pop();
 const kept=rows; rows=Array.from({length:500},(_,i)=>({...sale,id:'boundary-'+i}));const boundary=await actions.getPraCalculationSnapshotAction('d1');assert.equal(boundary.success,true);assert.equal(boundary.rows.length,500);rows.push({...sale,id:'overflow'});assert.equal((await actions.getPraCalculationSnapshotAction('d1')).success,false,'more than 500 records must fail closed, not return truncated totals'); rows=kept;
 let warnings=hints(rows,'2026-11-01','2026-11-30');assert.match(warnings.w.join(' '),/One saved sales invoice/);assert.match(warnings.w.join(' '),/verification/);assert.match(warnings.s.join(' '),/Classification code or review source missing/);assert.match(warnings.s.join(' '),/Payment method not recorded/);assert.doesNotMatch(warnings.w.join(' '),/differs/);
 const dup=mk('dup','INVOICE',{direction:'SALES',number:' INV-A ',date:'2026-10-01',tax:'15'});warnings=hints([sale,wh,dup],'2026-11-01','2026-11-30');assert.match(warnings.w.join(' '),/ambiguous/);assert.match(warnings.s.join(' '),/duplicate/);assert.match(warnings.dup.join(' '),/outside working period/);
 warnings=hints([wh],'2026-11-01','2026-11-30');assert.match(warnings.w.join(' '),/No saved sales invoice/);
 warnings=hints([sale,{...wh,data:{...wh.data,taxShown:'20',verificationStatus:'REPORTED_REJECTED'}}],'2026-11-01','2026-11-30');assert.match(warnings.w.join(' '),/differs/);assert.match(warnings.w.join(' '),/rejected/);
 const purchase=mk('p','INVOICE',{direction:'PURCHASE',number:'P',date:'2026-11-01',tax:'2'}); assert.match(hints([purchase],'2026-11-01','2026-11-30').p.join(' '),/credit eligibility/);
 const warningPurchase=mk('pw','INVOICE',{direction:'PURCHASE',number:'PW',date:'2026-11-01',tax:'5',supplierAtl:'REPORTED_INACTIVE',treatment:'EXEMPT'});
 const wpHints=hints([warningPurchase],'2026-11-01','2026-11-30').pw.join(' ');assert.match(wpHints,/recorded as inactive/);assert.match(wpHints,/non-zero/);assert.match(wpHints,/Supplier registration missing/);
 const unknownHints=hints([{...warningPurchase,data:{...warningPurchase.data,supplierAtl:'UNKNOWN',tax:'0.00'}}],'2026-11-01','2026-11-30').pw.join(' ');assert.match(unknownHints,/status is unknown/);assert.doesNotMatch(unknownHints,/tax is non-zero/);
 const noDeposit=hints([{...wh,data:{...wh.data,depositStatus:'NOT_DEPOSITED'}}],'2026-11-01','2026-11-30').w.join(' ');assert.match(noDeposit,/reported not deposited/);
 const repeat=hints([{...wh,data:{...wh.data,certificateNumber:' CERT '}},{...wh,id:'w2',data:{...wh.data,certificateNumber:'cert'}}],'2026-11-01','2026-11-30');assert.match(repeat.w.join(' '),/Possible repeated withholding certificate/);assert.match(repeat.w.join(' '),/not a confirmed duplicate/);
 assert.ok(locks>=7); console.log('PRA snapshot owner, stale row/evidence/period, unsupported versions and advisory match hints passed (mock transaction; no real DB).');
})().catch(e=>{console.error(e);process.exitCode=1});
