/* Offline-maintenance integration test; isolated local PostgreSQL and synthetic data only. */
const assert=require('node:assert/strict');
const {spawn,spawnSync}=require('node:child_process');
const {randomUUID}=require('node:crypto');
const {PrismaClient}=require('@prisma/client');
const {load}=require('./lib/sales-tax-test-kit.cjs');
const {encryptSrbEvidence,decryptSrbEvidence}=load('lib/sales-tax/srb/evidence-crypto.ts');
const db=new URL(process.env.DATABASE_URL||'postgresql://invalid.invalid/no_test');
if(!['127.0.0.1','localhost','::1','[::1]'].includes(db.hostname)||!db.pathname.toLowerCase().includes('test'))throw Error('Only an isolated local test database is permitted.');
const prisma=new PrismaClient(), suffix=randomUUID(), email=`maintenance-${suffix}@example.invalid`;
const key1=Buffer.alloc(32,7),key2=Buffer.alloc(32,8),bad=Buffer.alloc(32,9);
const env={...process.env,SRB_EVIDENCE_KEY_V1:key1.toString('base64'),SRB_EVIDENCE_KEY_V2:key2.toString('base64')};
const cli='scripts/srb-evidence-maintenance.cjs';
const apply=['--apply','--acknowledge-backup','--writers-stopped'];
function run(args=[],override={}){return spawnSync(process.execPath,[cli,...args],{cwd:process.cwd(),env:{...env,...override},encoding:'utf8',timeout:45000});}
function runAsync(args=[]){return new Promise((resolve,reject)=>{const p=spawn(process.execPath,[cli,...args],{cwd:process.cwd(),env,stdio:['ignore','pipe','pipe']});let stdout='',stderr='';p.stdout.on('data',d=>stdout+=d);p.stderr.on('data',d=>stderr+=d);p.on('error',reject);p.on('close',status=>resolve({status,stdout,stderr}));});}
(async()=>{
 try {
  assert.equal(await prisma.srbBankEvidence.count(),0,'requires a clean isolated test database');
  const user=await prisma.user.create({data:{email}});
  const profile=await prisma.salesTaxProfile.create({data:{userId:user.id,businessName:'Synthetic',registrationNo:suffix,authorities:'["SRB"]'}});
  const filing=await prisma.salesTaxFiling.create({data:{userId:user.id,businessId:profile.id,authority:'SRB',periodYear:2026,periodMonth:9}});
  const plain=Buffer.from('%PDF-synthetic-maintenance-secret');
  const make=(id)=>({id,userId:user.id,filingId:filing.id,statementId:'s',rowId:'r',allocationId:'a',fileName:'sensitive-filename.pdf',mimeType:'application/pdf',sizeBytes:plain.length});
  const a=make(`a-${suffix}`),b=make(`b-${suffix}`),c=make(`c-${suffix}`);
  await prisma.srbBankEvidence.create({data:{...a,storageVersion:0,content:plain}});
  await prisma.srbBankEvidence.create({data:{...b,storageVersion:1,content:encryptSrbEvidence(plain,b,key1,1)}});
  await prisma.srbBankEvidence.create({data:{...c,storageVersion:2,content:encryptSrbEvidence(plain,c,key2,2)}});
  let result=run();assert.equal(result.status,0,result.stderr);assert.match(result.stdout,/V0=1, encrypted V1=1, encrypted V2=1/);
  assert.equal((await prisma.srbBankEvidence.findUnique({where:{id:a.id}})).storageVersion,0,'dry run changes nothing');
  result=run(['--apply']);assert.equal(result.status,2,'explicit acknowledgements required');
  result=run(apply,{SRB_EVIDENCE_KEY_V1:bad.toString('base64')});assert.equal(result.status,1,'wrong source key aborts in preflight');
  assert.equal((await prisma.srbBankEvidence.findUnique({where:{id:a.id}})).storageVersion,0,'wrong key makes no changes');
  result=run(apply,{SRB_EVIDENCE_KEY_V2:key1.toString('base64')});assert.equal(result.status,1,'identical keys refused');
  result=run(apply,{SRB_EVIDENCE_KEY_V2:bad.toString('base64')});assert.equal(result.status,1,'wrong target key rejected against existing V2');
  assert.equal((await prisma.srbBankEvidence.findUnique({where:{id:a.id}})).storageVersion,0);
  await prisma.$executeRawUnsafe(`ALTER TABLE "TaxAuditEvent" ADD CONSTRAINT "srb_rotation_test_fail" CHECK ("eventType" <> 'SRB_BANK_EVIDENCE_REENCRYPTED') NOT VALID`);
  try {result=run(apply);assert.equal(result.status,1);assert.equal((await prisma.srbBankEvidence.findUnique({where:{id:a.id}})).storageVersion,0,'audit failure rolls back migration for row');}
  finally {await prisma.$executeRawUnsafe(`ALTER TABLE "TaxAuditEvent" DROP CONSTRAINT IF EXISTS "srb_rotation_test_fail"`);}
  result=run(apply);assert.equal(result.status,0,result.stderr);assert.match(result.stdout,/Updated 2 record\(s\); 0 legacy\/V1/);
  for(const binding of [a,b,c]){const row=await prisma.srbBankEvidence.findUnique({where:{id:binding.id}});assert.equal(row.storageVersion,2);assert.deepEqual(decryptSrbEvidence(row.content,row,key2,2),plain);assert.equal(Buffer.from(row.content).includes(plain),false);}
  const audit=await prisma.taxAuditEvent.findMany({where:{salesTaxFilingId:filing.id,eventType:'SRB_BANK_EVIDENCE_REENCRYPTED'}});assert.equal(audit.length,2);
  result=run(apply);assert.equal(result.status,0,result.stderr);assert.match(result.stdout,/Updated 0 record\(s\)/,'idempotent retry');
  const locked=make(`d-${suffix}`);await prisma.srbBankEvidence.create({data:{...locked,storageVersion:0,content:plain}});
  await prisma.$transaction(async tx=>{
    await tx.$queryRaw`SELECT id FROM "SrbBankEvidence" WHERE id=${locked.id} FOR UPDATE`;
    const attempt=await runAsync(apply);assert.equal(attempt.status,1,attempt.stderr);assert.match(attempt.stdout,/1 legacy\/V1 record\(s\) remain/);
  },{timeout:45000});
  assert.equal((await prisma.srbBankEvidence.findUnique({where:{id:locked.id}})).storageVersion,0,'locked row not lost');
  result=run(apply);assert.equal(result.status,0,result.stderr);assert.equal((await prisma.srbBankEvidence.findUnique({where:{id:locked.id}})).storageVersion,2);
  for(const output of [result.stdout,result.stderr]){assert.ok(!output.includes(plain.toString()));assert.ok(!output.includes('sensitive-filename'));assert.ok(!output.includes(email));assert.ok(!output.includes(key1.toString('base64')));}
  console.log('SRB maintenance checks passed: dry run, key preflight, V0/V1 migration, rollback, locked rows, audit and idempotence.');
 } finally {await prisma.user.deleteMany({where:{email}});await prisma.$disconnect();}
})().catch(e=>{console.error(e);process.exitCode=1});
