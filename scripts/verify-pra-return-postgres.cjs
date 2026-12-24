// Dedicated throwaway local PostgreSQL only. No remote database is accepted.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const Module = require('node:module');
const ts = require('typescript');
const { PrismaClient } = require('@prisma/client');
const {randomBytes} = require('node:crypto');
process.env.PRA_PREPARATION_EVIDENCE_KEY_V1 = randomBytes(32).toString('base64');
const url = process.env.PRA_TEST_DATABASE_URL;
if (!url) throw new Error('Set PRA_TEST_DATABASE_URL to a dedicated local pra_regression database.');
const parsed = new URL(url);
if (!['localhost','127.0.0.1'].includes(parsed.hostname) || parsed.pathname !== '/pra_regression') throw new Error('Refusing a non-local or non-pra_regression database.');
process.env.DATABASE_URL = url;
const prisma = new PrismaClient();
const root = path.resolve(__dirname, '..');
require.extensions['.ts'] = (m, f) => m._compile(ts.transpileModule(fs.readFileSync(f, 'utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText, f);
const oldResolve = Module._resolveFilename;
Module._resolveFilename = function(req,...args){return oldResolve.call(this,req.startsWith('@/')?path.join(root,req.slice(2)):req,...args)};
let email = '';
const oldLoad = Module._load;
Module._load = function(req,...args){
 if(req==='next-auth/next') return {getServerSession:async()=>email?{user:{email}}:null};
 if(req==='next/cache') return {revalidatePath(){}};
 if(req==='@/lib/auth') return {authOptions:{}};
 if(req==='@/lib/prisma') return {prisma};
 if(req==='@/lib/sales-tax/pra/rollout') return {PRA_PREPARATION_WORKSPACE_ENABLED:true};
 if(req==='server-only') return {};
 return oldLoad.call(this,req,...args);
};
const {startPraReturnAction,getPraReturnAction} = require('../app/actions/sales-tax-pra-return.ts');
const {getPraConnectReadinessAction} = require('../app/actions/sales-tax-pra-connect-readiness.ts');
const {preparePraConnectSourceAction} = require('../app/actions/sales-tax-pra-connect-packet.ts');
const {getPraReviewSnapshotAction} = require('../app/actions/sales-tax-pra-review-snapshot.ts');
const {savePraPreparationDraftAction,deletePraPreparationDraftAction,uploadPraPreparationEvidenceAction} = require('../app/actions/sales-tax-pra-preparation.ts');
const {GET: downloadEvidence} = require('../app/api/pra-preparation/evidence/[id]/route.ts');
const {saveSalesTaxProfileAction,deleteSalesTaxBusinessAction,deleteSalesTaxMonthAction} = require('../app/actions/sales-tax.ts');
const {createPraCapitalPlanAction} = require('../app/actions/sales-tax-pra-capital.ts');
(async()=>{
 const tag = `pra-foundation-${Date.now()}`;
 const a = await prisma.user.create({data:{email:`${tag}-a@example.invalid`}});
 const b = await prisma.user.create({data:{email:`${tag}-b@example.invalid`}});
 try {
  email=a.email;
  const business=await prisma.salesTaxProfile.create({data:{userId:a.id,businessName:'Example',registrationNo:'12345678',authorities:'["FBR"]'}});
  const legacy=await prisma.praPreparationDraft.create({data:{userId:a.id,businessName:'Legacy',registrationNo:'12345678',periodStart:new Date('2024-02-01T00:00:00Z'),periodEnd:new Date('2024-02-29T00:00:00Z'),reviewedAt:new Date('2024-03-05T00:00:00Z')}});
  const workpaper=await prisma.praPreparationWorkpaper.create({data:{draftId:legacy.id,kind:'INVOICE',schemaVersion:1,data:{number:'INV'},revision:2}});
  const syntheticPdf=Buffer.from('%PDF-1.4\nsynthetic evidence\n%%EOF');
  const form=new FormData(); form.set('draftId',legacy.id); form.set('category','SALES'); form.set('file',new File([syntheticPdf],'invoice.pdf',{type:'application/pdf'}));
  const upload=await uploadPraPreparationEvidenceAction(form);
  assert.equal(upload.success,true,JSON.stringify(upload));
  const beforeEvidence=await prisma.praPreparationEvidence.findUnique({where:{id:upload.evidence.id}});
  assert.notDeepEqual(Buffer.from(beforeEvidence.content),syntheticPdf);
  await prisma.praPreparationDraft.update({where:{id:legacy.id},data:{reviewedAt:new Date('2024-03-05T00:00:00Z')}});

  const blocked=await startPraReturnAction({businessId:business.id,year:2024,month:2});
  assert.equal(blocked.success,false,JSON.stringify(blocked)); assert.match(blocked.error,/overlaps/);
  assert.equal(await prisma.salesTaxFiling.count({where:{userId:a.id}}),0);
  const linked=await startPraReturnAction({businessId:business.id,year:2024,month:2,legacyDraftId:legacy.id});
  assert.equal(linked.success,true,JSON.stringify(linked)); assert.equal(linked.draftId,legacy.id);
  assert.equal((await prisma.praPreparationWorkpaper.findUnique({where:{id:workpaper.id}})).revision,2);
  assert.equal((await prisma.praPreparationDraft.findUnique({where:{id:legacy.id}})).reviewedAt.toISOString(),'2024-03-05T00:00:00.000Z');
  assert.equal((await getPraReturnAction(linked.filingId)).success,true);

  const downloaded=await downloadEvidence(new Request('http://localhost/'),{params:{id:upload.evidence.id}});
  assert.equal(downloaded.status,200); assert.deepEqual(Buffer.from(await downloaded.arrayBuffer()),syntheticPdf);
  const rename=await savePraPreparationDraftAction({draftId:legacy.id,businessName:'Legacy',registrationNo:'12345678',periodStart:'2024-02-01',periodEnd:'2024-03-01'});
  assert.equal(rename.success,false); assert.match(rename.error,/cannot be changed/);
  assert.match((await deletePraPreparationDraftAction(legacy.id)).error,/linked/);
  email=b.email; assert.equal((await downloadEvidence(new Request('http://localhost/'),{params:{id:upload.evidence.id}})).status,404); assert.equal((await getPraReturnAction(linked.filingId)).success,false); assert.equal((await startPraReturnAction({businessId:business.id,year:2024,month:2})).success,false);
  email=a.email;
  const results=await Promise.all(Array.from({length:4},()=>startPraReturnAction({businessId:business.id,year:2024,month:3})));
  for(const r of results) assert.equal(r.success,true,JSON.stringify(r));
  assert.equal(new Set(results.map(r=>r.filingId)).size,1); assert.equal(new Set(results.map(r=>r.draftId)).size,1);
  const localContext=await getPraConnectReadinessAction(results[0].draftId);
  assert.equal(localContext.success,true,JSON.stringify(localContext)); assert.equal(localContext.localContext,'matched');
  assert.deepEqual(Object.keys(localContext).sort(),['localContext','localSnapshotMarkedAt','source','success']);
  assert.deepEqual(localContext.source,{status:'checked',invoiceCount:0,incompleteAmounts:0,duplicateNumbers:0});
  // Real isolated database path: the source action locks and re-reads the
  // owner-scoped snapshot; a stale token or different owner yields no packet.
  const sourceSnapshot=await getPraReviewSnapshotAction(results[0].draftId);
  assert.equal(sourceSnapshot.success,true,JSON.stringify(sourceSnapshot));
  const initialSource=await preparePraConnectSourceAction(results[0].draftId,sourceSnapshot.token);
  assert.equal(initialSource.success,true,JSON.stringify(initialSource));
  assert.equal(initialSource.portalConnected,false);assert.equal(initialSource.launchAuthorized,false);
  assert.equal(initialSource.packet.invoices.length,0);
  await prisma.praPreparationWorkpaper.create({data:{draftId:results[0].draftId,kind:'INVOICE',schemaVersion:3,revision:1,data:{direction:'SALES',number:'SYN-1',date:'2024-03-05',value:'100',tax:'16',total:'116'}}});
  const staleSource=await preparePraConnectSourceAction(results[0].draftId,sourceSnapshot.token);
  assert.equal(staleSource.success,false);assert.match(staleSource.error,/changed/);assert.equal('packet' in staleSource,false);
  const updatedSnapshot=await getPraReviewSnapshotAction(results[0].draftId);
  const updatedSource=await preparePraConnectSourceAction(results[0].draftId,updatedSnapshot.token);
  assert.equal(updatedSource.success,true,JSON.stringify(updatedSource));assert.equal(updatedSource.packet.invoices[0].number,'SYN-1');
  email=b.email;const wrongOwner=await preparePraConnectSourceAction(results[0].draftId,updatedSnapshot.token);assert.equal(wrongOwner.success,false);assert.equal('packet' in wrongOwner,false);email=a.email;
  await prisma.salesTaxFiling.update({where:{id:results[0].filingId},data:{status:'FILED'}});
  const filedSource=await preparePraConnectSourceAction(results[0].draftId,updatedSnapshot.token);assert.equal(filedSource.success,false);assert.equal('packet' in filedSource,false);
  assert.equal((await getPraConnectReadinessAction(results[0].draftId)).localContext,'needs-review');
  await prisma.salesTaxFiling.update({where:{id:results[0].filingId},data:{status:'DRAFT',periodMonth:4}});
  assert.equal((await getPraConnectReadinessAction(results[0].draftId)).localContext,'needs-review');
  await prisma.salesTaxFiling.update({where:{id:results[0].filingId},data:{periodMonth:3}});
  email=b.email;assert.equal((await getPraConnectReadinessAction(results[0].draftId)).success,false);email=a.email;

  // A linked month freezes the ledger-significant registration identity.
  const deniedChange = await saveSalesTaxProfileAction({businessId:business.id,businessName:'Example',registrationNo:'87654321',authorities:['FBR']});
  assert.equal(deniedChange.success,false); assert.match(deniedChange.error,/capital ledger/);
  const allowedName = await saveSalesTaxProfileAction({businessId:business.id,businessName:'Renamed',registrationNo:'12345678',authorities:['FBR']});
  assert.equal(allowedName.success,true);

  // Exact-key mismatch would invisibly split the capital ledger: reject it.
  const guarded=await prisma.salesTaxProfile.create({data:{userId:a.id,businessName:'Guarded',registrationNo:'22222222',authorities:'["FBR"]'}});
  const formatted=await prisma.praPreparationDraft.create({data:{userId:a.id,businessName:'Guarded',registrationNo:'22-222-222',periodStart:new Date('2024-04-01T00:00:00Z'),periodEnd:new Date('2024-04-30T00:00:00Z')}});
  const badLink=await startPraReturnAction({businessId:guarded.id,year:2024,month:4,legacyDraftId:formatted.id});
  assert.equal(badLink.success,false); assert.match(badLink.error,/capital-ledger registration format/);
  assert.equal((await prisma.praPreparationDraft.findUnique({where:{id:formatted.id}})).salesTaxFilingId,null);
  await prisma.praCapitalPlan.create({data:{userId:a.id,businessKey:'22-222-222',supplierKey:'supplier',invoiceKey:'invoice',sourceWorkpaperId:workpaper.id,sourceRevision:2,sourceInvoice:'invoice',sourceSupplier:'supplier',totalPaisa:1000n,startMonth:'2024-04',remainderPolicy:'first',capTreatment:'before'}});
  const badLedger=await startPraReturnAction({businessId:guarded.id,year:2024,month:5});
  assert.equal(badLedger.success,false); assert.match(badLedger.error,/capital ledger/);

  // A later legacy capital-plan creation must not introduce a split key.
  const capBusiness=await prisma.salesTaxProfile.create({data:{userId:a.id,businessName:'Capital guard',registrationNo:'66666666',authorities:'["FBR"]'}});
  const capMonth=await startPraReturnAction({businessId:capBusiness.id,year:2024,month:8});
  assert.equal(capMonth.success,true,JSON.stringify(capMonth));
  const capLegacy=await prisma.praPreparationDraft.create({data:{userId:a.id,businessName:'Capital guard',registrationNo:'66-666-666',periodStart:new Date('2024-09-01T00:00:00Z'),periodEnd:new Date('2024-09-30T00:00:00Z')}});
  const capSource=await prisma.praPreparationWorkpaper.create({data:{draftId:capLegacy.id,kind:'INVOICE',schemaVersion:3,data:{direction:'PURCHASE',number:'INV-44',date:'2024-09-01',counterpartyRegistration:'SUP-1',tax:'100.00'}}});
  const blockedPlan=await createPraCapitalPlanAction({draftId:capLegacy.id,workpaperId:capSource.id,eligibleAmount:'50',startMonth:'2024-09',remainderPolicy:'first',capTreatment:'before'});
  assert.equal(blockedPlan.success,false); assert.match(blockedPlan.error,/different registration format/);

  // Unknown overlapping identity must not be silently ignored.
  const ambiguous=await prisma.praPreparationDraft.create({data:{userId:a.id,businessName:'Unknown',registrationNo:'PRA-UNKNOWN',periodStart:new Date('2024-10-01T00:00:00Z'),periodEnd:new Date('2024-10-31T00:00:00Z')}});
  const blockedUnknown=await startPraReturnAction({businessId:capBusiness.id,year:2024,month:10});
  assert.equal(blockedUnknown.success,false); assert.match(blockedUnknown.error,/cannot be compared safely/);
  await prisma.praPreparationDraft.delete({where:{id:ambiguous.id}});
  // Competing profile edit and PRA creation serialize under the same lock.
  const race=await prisma.salesTaxProfile.create({data:{userId:a.id,businessName:'Race',registrationNo:'33333333',authorities:'["FBR"]'}});
  const [created, edited]=await Promise.all([
    startPraReturnAction({businessId:race.id,year:2024,month:6}),
    saveSalesTaxProfileAction({businessId:race.id,businessName:'Race',registrationNo:'44444444',authorities:['FBR']})
  ]);
  assert.equal(created.success,true,JSON.stringify(created));
  const savedProfile=await prisma.salesTaxProfile.findUnique({where:{id:race.id}});
  const savedDraft=await prisma.praPreparationDraft.findUnique({where:{id:created.draftId}});
  assert.equal(savedProfile.registrationNo,savedDraft.registrationNo);
  if (!edited.success) assert.match(edited.error,/capital ledger/);
  assert.equal((await getPraReturnAction(created.filingId)).success,true);

  // Delete either wins before creation, or is refused after creation; it must
  // never cascade a successfully-created PRA month.
  const raceDelete=await prisma.salesTaxProfile.create({data:{userId:a.id,businessName:'Delete race',registrationNo:'55555555',authorities:'["FBR"]'}});
  const [started, removed]=await Promise.all([
    startPraReturnAction({businessId:raceDelete.id,year:2024,month:7}),
    deleteSalesTaxBusinessAction(raceDelete.id)
  ]);
  if (started.success) {
    assert.equal(removed.success,false);
    assert.ok(await prisma.salesTaxFiling.findUnique({where:{id:started.filingId}}));
    assert.ok(await prisma.praPreparationDraft.findUnique({where:{id:started.draftId}}));
  } else {
    assert.equal(removed.success,true);
    assert.equal(await prisma.salesTaxFiling.count({where:{businessId:raceDelete.id}}),0);
  }
  // Race explicit legacy linking with deletion of that same legacy draft.
  // The common owner lock ensures the winner either links it intact or deletes
  // it before linking can succeed. Never accept a successful link to lost data.
  for (let i=0;i<5;i++) {
    const year=2020+i;
    const old=await prisma.praPreparationDraft.create({data:{userId:a.id,businessName:'Race link delete',registrationNo:'12345678',periodStart:new Date(`${year}-01-01T00:00:00Z`),periodEnd:new Date(`${year}-01-31T00:00:00Z`)}});
    const item=await prisma.praPreparationWorkpaper.create({data:{draftId:old.id,kind:'INVOICE',schemaVersion:1,data:{number:'KEEP'},revision:1}});
    const [linkResult,deleteResult]=await Promise.all([startPraReturnAction({businessId:business.id,year,month:1,legacyDraftId:old.id}),deletePraPreparationDraftAction(old.id)]);
    const after=await prisma.praPreparationDraft.findUnique({where:{id:old.id}});
    if (linkResult.success) {
      assert.equal(deleteResult.success,false); assert.ok(after);assert.equal(after.salesTaxFilingId,linkResult.filingId);
      assert.ok(await prisma.praPreparationWorkpaper.findUnique({where:{id:item.id}}));
    } else {
      assert.equal(deleteResult.success,true,JSON.stringify({linkResult,deleteResult}));assert.equal(after,null);
      assert.equal(await prisma.salesTaxFiling.count({where:{businessId:business.id,authority:'PRA',periodYear:year,periodMonth:1}}),0);
    }
  }
  // Existing return delete versus reopen/link may both succeed in sequence;
  // either outcome must preserve the preparation ID and workpaper, and leave
  // at most one linked month (never a dangling relation or duplicate month).
  for (let i=0;i<5;i++) {
    const year=2020+i, month=12;
    const old=await prisma.praPreparationDraft.create({data:{userId:a.id,businessName:'Race month delete',registrationNo:'12345678',periodStart:new Date(`${year}-12-01T00:00:00Z`),periodEnd:new Date(`${year}-12-31T00:00:00Z`)}});
    const item=await prisma.praPreparationWorkpaper.create({data:{draftId:old.id,kind:'INVOICE',schemaVersion:1,data:{number:'PRESERVE'},revision:1}});
    const initial=await startPraReturnAction({businessId:business.id,year,month,legacyDraftId:old.id});assert.equal(initial.success,true,JSON.stringify(initial));
    const [reopen,deleted]=await Promise.all([startPraReturnAction({businessId:business.id,year,month,legacyDraftId:old.id}),deleteSalesTaxMonthAction(initial.filingId)]);
    assert.equal(deleted.success,true,JSON.stringify(deleted));
    const after=await prisma.praPreparationDraft.findUnique({where:{id:old.id}});assert.ok(after);assert.ok(await prisma.praPreparationWorkpaper.findUnique({where:{id:item.id}}));
    const months=await prisma.salesTaxFiling.findMany({where:{businessId:business.id,authority:'PRA',periodYear:year,periodMonth:month}});assert.ok(months.length<=1);
    if (after.salesTaxFilingId) {assert.equal(months.length,1);assert.equal(after.salesTaxFilingId,months[0].id);assert.equal(reopen.success,true);}
    else assert.equal(months.length,0);
  }
  const deletion = await deleteSalesTaxMonthAction(linked.filingId);
  assert.equal(deletion.success,true,JSON.stringify(deletion));
  const detached=await prisma.praPreparationDraft.findUnique({where:{id:legacy.id}});
  assert.equal(detached.salesTaxFilingId,null); assert.equal(await prisma.praPreparationWorkpaper.count({where:{draftId:legacy.id}}),1);
  const finalEvidence=await prisma.praPreparationEvidence.findUnique({where:{id:upload.evidence.id}});
  assert.deepEqual(Buffer.from(finalEvidence.content),Buffer.from(beforeEvidence.content));
  const afterDownload=await downloadEvidence(new Request('http://localhost/'),{params:{id:upload.evidence.id}});
  assert.equal(afterDownload.status,200); assert.deepEqual(Buffer.from(await afterDownload.arrayBuffer()),syntheticPdf);
  console.log('PRA foundation PostgreSQL: ownership, ledger-format guard, profile edit/delete races, link/delete and reopen/delete races, explicit link, concurrent start and preservation passed.');
 } finally {await prisma.user.deleteMany({where:{id:{in:[a.id,b.id]}}});}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>prisma.$disconnect());
