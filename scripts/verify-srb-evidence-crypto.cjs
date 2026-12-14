/* Synthetic tests. Test key is not used outside this script. */
const assert = require('node:assert/strict');
const {load} = require('./lib/sales-tax-test-kit.cjs');
const {getSrbEvidenceKey,getSrbEvidenceActiveVersion,encryptSrbEvidence,decryptSrbEvidence} = load('lib/sales-tax/srb/evidence-crypto.ts');
const original = process.env.SRB_EVIDENCE_KEY_V1, original2 = process.env.SRB_EVIDENCE_KEY_V2, originalActive = process.env.SRB_EVIDENCE_ACTIVE_VERSION;
try {
 delete process.env.SRB_EVIDENCE_KEY_V1; assert.equal(getSrbEvidenceKey(),null);
 for(const value of ['bad','a'.repeat(43)+'=','A'.repeat(44),Buffer.alloc(31).toString('base64')]) { process.env.SRB_EVIDENCE_KEY_V1=value; assert.equal(getSrbEvidenceKey(),null); }
 process.env.SRB_EVIDENCE_KEY_V1=Buffer.alloc(32,7).toString('base64');
 const key=getSrbEvidenceKey(); assert.equal(key.length,32);
 const plain=Buffer.from('%PDF-synthetic confidential content');
 const binding={id:'id1',userId:'user',filingId:'filing',statementId:'statement',rowId:'row',allocationId:'allocation',fileName:'evidence.pdf',mimeType:'application/pdf',sizeBytes:plain.length};
 const one=encryptSrbEvidence(plain,binding,key), two=encryptSrbEvidence(plain,binding,key);
 assert.equal(one.length,plain.length+29); assert.equal(one[0],1); assert.equal(one.includes(plain),false);assert.notDeepEqual(one,two,'fresh random nonce');
 assert.deepEqual(decryptSrbEvidence(one,binding,key),plain);
 process.env.SRB_EVIDENCE_KEY_V2=Buffer.alloc(32,8).toString('base64');
 process.env.SRB_EVIDENCE_ACTIVE_VERSION='2'; assert.equal(getSrbEvidenceActiveVersion(),2);
 const key2=getSrbEvidenceKey(2), v2=encryptSrbEvidence(plain,binding,key2,2);
 assert.equal(v2[0],2); assert.deepEqual(decryptSrbEvidence(v2,binding,key2,2),plain);
 assert.throws(()=>decryptSrbEvidence(v2,binding,key,1),'V2 does not fall back to V1');
 assert.throws(()=>decryptSrbEvidence(v2,binding,key,2),'wrong V2 key');
 process.env.SRB_EVIDENCE_ACTIVE_VERSION='nonsense'; assert.equal(getSrbEvidenceActiveVersion(),null);
 delete process.env.SRB_EVIDENCE_ACTIVE_VERSION; assert.equal(getSrbEvidenceActiveVersion(),1);
 assert.throws(()=>decryptSrbEvidence(one,binding,Buffer.alloc(32,8)));
 for(const field of ['id','userId','filingId','statementId','rowId','allocationId','fileName','mimeType']) assert.throws(()=>decryptSrbEvidence(one,{...binding,[field]:'tampered'},key),`${field} bound`);
 assert.throws(()=>decryptSrbEvidence(one,{...binding,sizeBytes:plain.length-1},key));
 for(const index of [0,1,13,29]) { const changed=Buffer.from(one); changed[index]^=1; assert.throws(()=>decryptSrbEvidence(changed,binding,key),`tamper byte ${index}`); }
 assert.throws(()=>decryptSrbEvidence(one.subarray(0,-1),binding,key));
 assert.throws(()=>encryptSrbEvidence(Buffer.alloc(0),{...binding,sizeBytes:0},key));
 console.log('SRB evidence encryption checks passed: key validation, random nonce, metadata binding and tamper/wrong-key rejection.');
} finally {
 if(original===undefined) delete process.env.SRB_EVIDENCE_KEY_V1; else process.env.SRB_EVIDENCE_KEY_V1=original;
 if(original2===undefined) delete process.env.SRB_EVIDENCE_KEY_V2; else process.env.SRB_EVIDENCE_KEY_V2=original2;
 if(originalActive===undefined) delete process.env.SRB_EVIDENCE_ACTIVE_VERSION; else process.env.SRB_EVIDENCE_ACTIVE_VERSION=originalActive;
}
