#!/usr/bin/env node
/* Offline administrative tool: V0 plaintext and V1 evidence -> V2.
 * Requires TypeScript dev dependency to load the same crypto implementation as the app.
 * Dry-run by default. Never logs files, filenames, record IDs, credentials or errors.
 * Stop all application writers, verify and test backup/recovery before --apply.
 */
const {PrismaClient, Prisma} = require('@prisma/client');
const {timingSafeEqual} = require('node:crypto');
const {load} = require('./lib/sales-tax-test-kit.cjs');
const {getSrbEvidenceKey,encryptSrbEvidence,decryptSrbEvidence} = load('lib/sales-tax/srb/evidence-crypto.ts');
const args = new Set(process.argv.slice(2));
const allowed = new Set(['--dry-run','--apply','--acknowledge-backup','--writers-stopped','--allow-remote']);
if ([...args].some(arg=>!allowed.has(arg)) || (args.has('--dry-run') && args.has('--apply'))) {
 console.error('Invalid options. Use --dry-run or --apply with the documented safety acknowledgements.'); process.exit(2);
}
if (args.has('--apply') && (!args.has('--acknowledge-backup') || !args.has('--writers-stopped'))) {
 console.error('Apply requires --acknowledge-backup and --writers-stopped.'); process.exit(2);
}
let dbUrl;
try { dbUrl = new URL(process.env.DATABASE_URL || ''); } catch { console.error('DATABASE_URL is missing or invalid.'); process.exit(2); }
if (!['localhost','127.0.0.1','::1','[::1]'].includes(dbUrl.hostname) && !args.has('--allow-remote')) {
 console.error('Remote database requires explicit --allow-remote.'); process.exit(2);
}
const prisma=new PrismaClient({log:[]});
const key1=getSrbEvidenceKey(1), key2=getSrbEvidenceKey(2);
const select={id:true,userId:true,filingId:true,statementId:true,rowId:true,allocationId:true,fileName:true,mimeType:true,sizeBytes:true,content:true,storageVersion:true,filing:{select:{userId:true,authority:true}}};
function checkRecord(row) {
 if (row.filing.userId !== row.userId || row.filing.authority !== 'SRB') throw Error('ownership mismatch');
 if (!Number.isSafeInteger(row.sizeBytes) || row.sizeBytes < 1 || row.sizeBytes > 2*1024*1024) throw Error('size');
 if(row.storageVersion===0) { if(row.content.length!==row.sizeBytes) throw Error('legacy size'); return Buffer.from(row.content); }
 if(row.storageVersion===1 && key1) return decryptSrbEvidence(row.content,row,key1,1);
 if(row.storageVersion===2 && key2) return decryptSrbEvidence(row.content,row,key2,2);
 throw Error('key or version');
}
(async()=>{
 try {
  const grouped=await prisma.srbBankEvidence.groupBy({by:['storageVersion'],_count:{_all:true},orderBy:{storageVersion:'asc'}});
  const counts=new Map(grouped.map(r=>[r.storageVersion,r._count._all]));
  if([...counts.keys()].some(v=>![0,1,2].includes(v))) throw Error('unsupported version');
  console.log(`Evidence inventory: legacy V0=${counts.get(0)||0}, encrypted V1=${counts.get(1)||0}, encrypted V2=${counts.get(2)||0}.`);
  if(!args.has('--apply')) { console.log('Dry run only; no records were changed or decrypted.'); return; }
  if (!key2 || ((counts.get(1)||0)>0 && !key1) || (key1 && timingSafeEqual(key1,key2))) throw Error('keys unavailable or identical');
  // Before any changes, authenticate every V1/V2 row and validate every V0 row.
  // This requires writers stopped; per-row checks are repeated under lock below.
  let last=null, checked=0;
  for(;;) {
   const batch=await prisma.srbBankEvidence.findMany({where:last === null ? {} : {id:{gt:last}},orderBy:{id:'asc'},take:10,select});
   if(!batch.length) break;
   for(const row of batch) { checkRecord(row); checked++; last=row.id; }
  }
  console.log(`Preflight validated ${checked} record(s); processing eligible rows.`);
  let changed=0;
  for(;;) {
   const migrated=await prisma.$transaction(async tx=>{
    const [entry]=await tx.$queryRaw`SELECT "id" FROM "SrbBankEvidence" WHERE "storageVersion" IN (0, 1) ORDER BY "id" FOR UPDATE SKIP LOCKED LIMIT 1`;
    if(!entry) return false;
    const row=await tx.srbBankEvidence.findUnique({where:{id:entry.id},select});
    if(!row || (row.storageVersion!==0 && row.storageVersion!==1)) throw Error('concurrent change');
    const plain=checkRecord(row);
    const encrypted=encryptSrbEvidence(plain,row,key2,2);
    if(!decryptSrbEvidence(encrypted,row,key2,2).equals(plain)) throw Error('verification');
    await tx.srbBankEvidence.update({where:{id:row.id},data:{storageVersion:2,content:encrypted}});
    await tx.taxAuditEvent.create({data:{userId:row.userId,salesTaxFilingId:row.filingId,eventType:'SRB_BANK_EVIDENCE_REENCRYPTED',eventDataJson:JSON.stringify({evidenceId:row.id,fromVersion:row.storageVersion,toVersion:2})}});
    return true;
   },{isolationLevel:Prisma.TransactionIsolationLevel.ReadCommitted,timeout:30000});
   if(!migrated) break;
   changed++;
  }
  const remaining=await prisma.srbBankEvidence.count({where:{storageVersion:{in:[0,1]}}});
  console.log(`Updated ${changed} record(s); ${remaining} legacy/V1 record(s) remain.`);
  if(remaining) { console.error('Some rows remain locked or were added concurrently. Keep writers stopped and retry.'); process.exitCode=1; }
 } catch {
  console.error('Maintenance stopped safely. Check key configuration, row integrity, database access and backup; completed rows may already be V2. No file details are printed.');
  process.exitCode=1;
 } finally {await prisma.$disconnect();}
})().catch(()=>{console.error('Maintenance could not finish safely.');process.exitCode=1;});
