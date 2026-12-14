/* Synthetic end-to-end action and download tests, isolated local PostgreSQL only. */
const assert = require('node:assert/strict');
const Module = require('node:module');
const {randomUUID} = require('node:crypto');
const kit = require('./lib/sales-tax-test-kit.cjs');
// Synthetic key only. Never use this value for a real deployment.
const testKey=Buffer.alloc(32,7).toString('base64'); process.env.SRB_EVIDENCE_KEY_V1=testKey; delete process.env.SRB_EVIDENCE_ACTIVE_VERSION;
const {encryptSrbEvidence}=kit.load('lib/sales-tax/srb/evidence-crypto.ts');
const url = new URL(process.env.DATABASE_URL || 'postgresql://invalid.invalid/no_test');
if (!['127.0.0.1','localhost','::1','[::1]'].includes(url.hostname) || !url.pathname.toLowerCase().includes('test')) throw Error('Requires isolated local test database.');
const suffix=randomUUID(), ownerEmail=`evidence-owner-${suffix}@example.invalid`, otherEmail=`evidence-other-${suffix}@example.invalid`;
let email=ownerEmail;
const old=Module._load;
Module._load=function(request,parent,isMain){
 if(request==='next-auth/next')return {getServerSession:async()=>email?{user:{email}}:null};
 if(request==='@/lib/auth')return {authOptions:{}};
 return old.call(this,request,parent,isMain);
};
const {prisma}=kit.load('lib/prisma.ts');
const actions=kit.load('app/actions/sales-tax-srb-bank.ts');
const route=kit.load('app/api/srb-bank-evidence/[id]/route.ts');
const payload=Buffer.from('%PDF-1.4\nSynthetic evidence, not a real document.\n%%EOF\n');
function form(filingId, statementId, rowId, allocationId, data=payload, name='proof.pdf'){
 const f=new FormData(); for(const [k,v] of Object.entries({filingId,statementId,rowId,allocationId}))f.set(k,v);
 f.set('file',new File([data],name));return f;
}
(async()=>{
 try {
  const owner=await prisma.user.create({data:{email:ownerEmail}}), other=await prisma.user.create({data:{email:otherEmail}});
  const business=await prisma.salesTaxProfile.create({data:{userId:owner.id,businessName:'Synthetic',registrationNo:suffix,authorities:'["SRB"]'}});
  const filing=await prisma.salesTaxFiling.create({data:{userId:owner.id,businessId:business.id,authority:'SRB',periodYear:2026,periodMonth:9,figures:{unchanged:true}}});
  const purchase={id:'p1',docType:'PI',docNo:'INV1',docDate:'2026-09-01',supplierNtn:'123',supplierName:'Supplier',valueExclTax:10000,salesTax:1000,stWithheldAsAgent:0};
  await prisma.salesTaxUpload.create({data:{filingId:filing.id,kind:'SRB_PURCHASES',fileName:'p',fileSize:0,rowCount:1,grid:[purchase]}});
  const fd=new FormData();fd.set('filingId',filing.id);fd.set('bankName','Test');fd.set('accountLabel','Synthetic');fd.set('file',new File(['Date,Description,Debit\n2026-09-05,Supplier,100'],'bank.csv'));
  const imported=await actions.uploadSrbBankIntelligenceAction(fd);assert.equal(imported.success,true,imported.error);
  const s=imported.statements[0],r=s.rows[0];
  assert.equal((await actions.reviewSrbBankRowAction(filing.id,s.id,r.id,'SUPPLIER_PAYMENT')).success,true);
  const linked=await actions.allocateSrbBankPaymentAction({filingId:filing.id,statementId:s.id,rowId:r.id,purchaseId:'p1',amount:'10'});
  assert.equal(linked.success,true,linked.error);const allocation=linked.statements[0].rows[0].allocations[0].id;
  const f=(data=payload,name='proof.pdf',allocationId=allocation)=>form(filing.id,s.id,r.id,allocationId,data,name);
  delete process.env.SRB_EVIDENCE_KEY_V1;
  const missingKey=await actions.uploadSrbBankEvidenceAction(f()); assert.equal(missingKey.success,false); assert.match(missingKey.error,/encryption is not configured/);
  assert.equal(await prisma.srbBankEvidence.count({where:{filingId:filing.id}}),0, 'no plaintext written when key missing');
  process.env.SRB_EVIDENCE_KEY_V1=testKey;
  assert.equal((await actions.uploadSrbBankEvidenceAction(f(Buffer.from('<svg>'),'fake.png'))).success,false);
  assert.equal((await actions.uploadSrbBankEvidenceAction(f(Buffer.alloc(2*1024*1024+1),'big.pdf'))).success,false);
  assert.equal((await actions.uploadSrbBankEvidenceAction(f(payload,'proof.pdf','not-a-link'))).success,false);
  email=otherEmail;assert.equal((await actions.uploadSrbBankEvidenceAction(f())).success,false);assert.equal((await actions.getSrbBankEvidenceAction(filing.id)).success,false);email=ownerEmail;
  await prisma.$executeRawUnsafe(`ALTER TABLE "TaxAuditEvent" ADD CONSTRAINT "srb_evidence_test_audit_fail" CHECK ("eventType" <> 'SRB_BANK_EVIDENCE_ADDED') NOT VALID`);
  try {assert.equal((await actions.uploadSrbBankEvidenceAction(f())).success,false);assert.equal(await prisma.srbBankEvidence.count({where:{filingId:filing.id}}),0,'audit failure rolls back bytes');}
  finally {await prisma.$executeRawUnsafe(`ALTER TABLE "TaxAuditEvent" DROP CONSTRAINT IF EXISTS "srb_evidence_test_audit_fail"`);}
  assert.equal((await actions.uploadSrbBankEvidenceAction(f(payload,'../bank-proof.pdf'))).success,true);
  process.env.SRB_EVIDENCE_ACTIVE_VERSION='2'; delete process.env.SRB_EVIDENCE_KEY_V2;
  assert.equal((await actions.uploadSrbBankEvidenceAction(f())).success,false,'active V2 without V2 key fails closed');
  process.env.SRB_EVIDENCE_KEY_V2=testKey;
  assert.equal((await actions.uploadSrbBankEvidenceAction(f())).success,false,'same V1/V2 key refused');
  process.env.SRB_EVIDENCE_KEY_V2=Buffer.alloc(32,8).toString('base64');
  assert.equal((await actions.uploadSrbBankEvidenceAction(f(Buffer.from([0xff,0xd8,0xff,0x01]),'image.jpg'))).success,true);
  delete process.env.SRB_EVIDENCE_ACTIVE_VERSION;
  const seeds=Array.from({length:18},(_,i)=>({userId:owner.id,filingId:filing.id,statementId:'seed',rowId:'seed',allocationId:'seed-only',fileName:`seed${i}.pdf`,mimeType:'application/pdf',sizeBytes:payload.length,content:payload}));
  await prisma.srbBankEvidence.createMany({data:seeds});
  const monthLimit=await actions.uploadSrbBankEvidenceAction(f());assert.equal(monthLimit.success,false);assert.match(monthLimit.error,/20 per SRB month/);
  await prisma.srbBankEvidence.deleteMany({where:{filingId:filing.id,allocationId:'seed-only'}});
  const concurrent=await Promise.all([actions.uploadSrbBankEvidenceAction(f(payload,'one.pdf')),actions.uploadSrbBankEvidenceAction(f(payload,'two.pdf'))]);
  assert.equal(concurrent.filter(v=>v.success).length,1,'row lock enforces 3-file limit during concurrent uploads');
  let list=await actions.getSrbBankEvidenceAction(filing.id);assert.equal(list.success,true);assert.equal(list.evidence.length,3);
  assert.equal(list.evidence[0].fileName,'bank-proof.pdf'); assert.ok(list.evidence.every(v=>!('content' in v)),'metadata list has no file bytes');
  const version2=list.evidence.find(item=>item.fileName==='image.jpg');assert.equal(version2.storageVersion,2);
  const v2response=await route.GET(new Request('http://localhost/test'),{params:{id:version2.id}}); assert.equal(v2response.status,200); assert.deepEqual(Buffer.from(await v2response.arrayBuffer()),Buffer.from([0xff,0xd8,0xff,0x01]));
  const id=list.evidence[0].id;
  const saved=await prisma.srbBankEvidence.findUnique({where:{id}});
  assert.equal(saved.storageVersion,1); assert.equal(saved.content.length,payload.length+29); assert.equal(Buffer.from(saved.content).includes(payload),false,'database stores ciphertext, not file bytes');
  let response=await route.GET(new Request('http://localhost/test'),{params:{id}});
  assert.equal(response.status,200);assert.equal(response.headers.get('content-type'),'application/octet-stream');assert.match(response.headers.get('content-disposition'),/^attachment;/);assert.equal(response.headers.get('cache-control'),'private, no-store');assert.equal(response.headers.get('x-content-type-options'),'nosniff');assert.deepEqual(Buffer.from(await response.arrayBuffer()),payload);
  delete process.env.SRB_EVIDENCE_KEY_V1; response=await route.GET(new Request('http://localhost/test'),{params:{id}}); assert.equal(response.status,503);
  process.env.SRB_EVIDENCE_KEY_V1=Buffer.alloc(32,8).toString('base64'); response=await route.GET(new Request('http://localhost/test'),{params:{id}}); assert.equal(response.status,500,'wrong key fails closed');
  process.env.SRB_EVIDENCE_KEY_V1=testKey;
  const altered=Buffer.from(saved.content); altered[altered.length-1]^=1;
  await prisma.srbBankEvidence.update({where:{id},data:{content:altered}});
  response=await route.GET(new Request('http://localhost/test'),{params:{id}}); assert.equal(response.status,500,'tampered ciphertext fails closed');
  await prisma.srbBankEvidence.update({where:{id},data:{content:saved.content}});
  await prisma.srbBankEvidence.update({where:{id},data:{fileName:'tampered.pdf'}});
  response=await route.GET(new Request('http://localhost/test'),{params:{id}});assert.equal(response.status,500,'tampered metadata fails closed');
  await prisma.srbBankEvidence.update({where:{id},data:{fileName:saved.fileName}});
  const legacy=await prisma.srbBankEvidence.create({data:{userId:owner.id,filingId:filing.id,statementId:'legacy',rowId:'legacy',allocationId:'legacy',fileName:'legacy.pdf',mimeType:'application/pdf',sizeBytes:payload.length,content:payload,storageVersion:0}});
  response=await route.GET(new Request('http://localhost/test'),{params:{id:legacy.id}}); assert.equal(response.status,409,'legacy plaintext must not be served');
  await prisma.srbBankEvidence.delete({where:{id:legacy.id}});
  email=otherEmail;response=await route.GET(new Request('http://localhost/test'),{params:{id}});assert.equal(response.status,404);assert.equal((await actions.deleteSrbBankEvidenceAction(filing.id,id)).success,false);
  email=null;response=await route.GET(new Request('http://localhost/test'),{params:{id}});assert.equal(response.status,401);email=ownerEmail;
  assert.equal((await actions.removeSrbBankAllocationAction(filing.id,s.id,r.id,allocation)).success,false);
  assert.equal((await actions.deleteSrbBankStatementAction(filing.id,s.id)).success,false);
  await prisma.salesTaxFiling.update({where:{id:filing.id},data:{status:'SUBMITTED'}});
  assert.equal((await route.GET(new Request('http://localhost/test'),{params:{id}})).status,200,'owner can download in submitted read-only filing');
  assert.equal((await actions.deleteSrbBankEvidenceAction(filing.id,id)).success,false);assert.equal((await actions.uploadSrbBankEvidenceAction(f())).success,false);
  await prisma.salesTaxFiling.update({where:{id:filing.id},data:{status:'DRAFT'}});
  for(const item of list.evidence) assert.equal((await actions.deleteSrbBankEvidenceAction(filing.id,item.id)).success,true);
  assert.equal((await route.GET(new Request('http://localhost/test'),{params:{id}})).status,404,'removed evidence no longer retrievable');
  assert.equal((await actions.removeSrbBankAllocationAction(filing.id,s.id,r.id,allocation)).success,true);
  assert.equal((await actions.deleteSrbBankStatementAction(filing.id,s.id)).success,true);
  assert.deepEqual((await prisma.salesTaxFiling.findUnique({where:{id:filing.id}})).figures,{unchanged:true});
  const audit=await prisma.taxAuditEvent.findMany({where:{salesTaxFilingId:filing.id,eventType:{in:['SRB_BANK_EVIDENCE_ADDED','SRB_BANK_EVIDENCE_REMOVED']}}});
  assert.equal(audit.length,6);assert.ok(audit.every(e=>!e.eventDataJson.includes('proof')&&!e.eventDataJson.includes('Synthetic evidence')));
  // Foreign-key cleanup deletes stored database bytes with their filing.
  const extraBinding={id:randomUUID(),userId:owner.id,filingId:filing.id,statementId:'s',rowId:'r',allocationId:'a',fileName:'test.pdf',mimeType:'application/pdf',sizeBytes:payload.length};
  const ciphertext=encryptSrbEvidence(payload,extraBinding,Buffer.from(testKey,'base64'));
  const extra=await prisma.srbBankEvidence.create({data:{...extraBinding,storageVersion:1,content:ciphertext}});
  await assert.rejects(()=>prisma.srbBankEvidence.create({data:{...extraBinding,id:randomUUID(),sizeBytes:1,storageVersion:1,content:ciphertext}}), error => {
    assert.ok(!error.message.includes(payload.toString()), 'database error does not include plaintext');
    assert.ok(!error.message.toLowerCase().includes(payload.toString('hex')), 'database error does not include plaintext hex');
    return true;
  },'SQL length check receives ciphertext only');
  await prisma.salesTaxFiling.delete({where:{id:filing.id}});assert.equal(await prisma.srbBankEvidence.findUnique({where:{id:extra.id}}),null);
  await prisma.user.delete({where:{id:other.id}});
  console.log('SRB evidence PostgreSQL checks passed: ownership, limits/concurrency, audit rollback, opaque download, draft locks and cascade.');
 } finally {await prisma.user.deleteMany({where:{email:{in:[ownerEmail,otherEmail]}}});await prisma.$disconnect();}
})().catch(e=>{console.error(e);process.exitCode=1});
