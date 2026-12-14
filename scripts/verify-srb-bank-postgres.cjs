/* Real PostgreSQL integration tests with synthetic records. Never run on a real customer database. */
const assert = require("node:assert/strict");
const Module = require("node:module");
const { randomUUID } = require("node:crypto");
const kit = require("./lib/sales-tax-test-kit.cjs");
const url = process.env.DATABASE_URL;
if (!url) { console.error("Set DATABASE_URL to an isolated local test database."); process.exit(1); }
const parsed = new URL(url);
if (!['localhost', '127.0.0.1', '::1', '[::1]'].includes(parsed.hostname) || !parsed.pathname.toLowerCase().includes('test')) {
  console.error("Refusing to run: DATABASE_URL must be an isolated localhost database with 'test' in its name."); process.exit(1);
}
let email = null;
const originalLoad = Module._load;
Module._load = function(request, parent, isMain) {
  if (request === 'next-auth/next') return {getServerSession: async () => email ? {user:{email}} : null};
  if (request === '@/lib/auth') return {authOptions:{}};
  return originalLoad.call(this, request, parent, isMain);
};
const { prisma } = kit.load('lib/prisma.ts');
const actions = kit.load('app/actions/sales-tax-srb-bank.ts');
const suffix = randomUUID();
const ownerEmail = `srb-bank-owner-${suffix}@example.invalid`, strangerEmail = `srb-bank-stranger-${suffix}@example.invalid`;
const purchase = { id:'p1', docType:'PI', docNo:'INV-001', docDate:'2026-09-01', supplierNtn:'123', supplierName:'Supplier One', valueExclTax:9000, salesTax:1000, stWithheldAsAgent:1000 };
function form(id, tag = '') {
  const fd = new FormData(); fd.set('filingId',id); fd.set('bankName','Example Bank'); fd.set('accountLabel','Synthetic');
  fd.set('file', new File([`Date,Description,Debit,Credit,Reference\n2026-09-05,Supplier One INV-001,100,,${tag}A1\n2026-09-06,Supplier One INV-001,100,,${tag}A2`], 'synthetic.csv')); return fd;
}
(async () => {
  try {
    const owner = await prisma.user.create({data:{email:ownerEmail}});
    await prisma.user.create({data:{email:strangerEmail}});
    const profile = await prisma.salesTaxProfile.create({data:{userId:owner.id, businessName:'Synthetic', registrationNo:suffix, authorities:'["SRB"]'}});
    const filing = await prisma.salesTaxFiling.create({data:{userId:owner.id,businessId:profile.id,authority:'SRB',periodYear:2026,periodMonth:9,figures:{marker:'unchanged'}}});
    await prisma.salesTaxUpload.create({data:{filingId:filing.id,kind:'SRB_PURCHASES',fileName:'synthetic',fileSize:0,rowCount:1,grid:[purchase]}});
    email = ownerEmail;
    const results = await Promise.all([actions.uploadSrbBankIntelligenceAction(form(filing.id)), actions.uploadSrbBankIntelligenceAction(form(filing.id))]);
    assert.equal(results.filter(r => r.success).length,1, 'concurrent duplicate uploads: only one succeeds');
    const statement = results.find(r=>r.success).statements[0];
    const [a,b] = statement.rows;
    const reviews = await Promise.all([a,b].map(r => actions.reviewSrbBankRowAction(filing.id,statement.id,r.id,'SUPPLIER_PAYMENT')));
    assert.ok(reviews.every(r=>r.success), 'concurrent reviews both succeed');
    const afterReviews = await actions.getSrbBankIntelligenceAction(filing.id);
    assert.deepEqual(afterReviews.statements[0].rows.map(r=>r.category), ['SUPPLIER_PAYMENT','SUPPLIER_PAYMENT']);
    const alloc = r => actions.allocateSrbBankPaymentAction({filingId:filing.id,statementId:statement.id,rowId:r.id,purchaseId:'p1',amount:'80.00'});
    const allocations = await Promise.all([alloc(a),alloc(b)]);
    assert.equal(allocations.filter(r=>r.success).length,1,'concurrent allocations cannot exceed invoice gross');
    assert.match(allocations.find(r=>!r.success).error,/invoice gross/);
    let persisted = await actions.getSrbBankIntelligenceAction(filing.id);
    assert.equal(persisted.statements[0].rows.flatMap(r=>r.allocations ?? []).length,1);
    // Force an audit insert failure in this isolated test database and confirm
    // the preceding JSON update is rolled back in the same transaction.
    const noLinkRow = persisted.statements[0].rows.find(r => !(r.allocations ?? []).length);
    await prisma.$executeRawUnsafe(`ALTER TABLE "TaxAuditEvent" ADD CONSTRAINT "srb_bank_test_audit_fail" CHECK ("eventType" <> 'SRB_BANK_CLASSIFICATION_REVIEWED') NOT VALID`);
    try {
      const blocked = await actions.reviewSrbBankRowAction(filing.id,statement.id,noLinkRow.id,'BANK_CHARGE');
      assert.equal(blocked.success,false,'audit insert failure refuses the mutation');
      const rolledBack = await actions.getSrbBankIntelligenceAction(filing.id);
      assert.equal(rolledBack.statements[0].rows.find(r=>r.id===noLinkRow.id).category,'SUPPLIER_PAYMENT','classification rollback is atomic');
    } finally { await prisma.$executeRawUnsafe(`ALTER TABLE "TaxAuditEvent" DROP CONSTRAINT IF EXISTS "srb_bank_test_audit_fail"`); }
    const original = await prisma.salesTaxUpload.findUnique({where:{filingId_kind:{filingId:filing.id,kind:'SRB_PURCHASES'}}});
    assert.deepEqual(original.grid,[purchase],'purchase and reference are unchanged');
    assert.deepEqual((await prisma.salesTaxFiling.findUnique({where:{id:filing.id}})).figures,{marker:'unchanged'});
    const withLink = persisted.statements[0].rows.find(r=>r.allocations?.length); const link = withLink.allocations[0];
    const audited = await actions.getSrbBankAuditAction(filing.id);
    assert.equal(audited.success, true);
    assert.equal(audited.events.length, 4, "one import, two classifications and one link recorded");
    assert.ok(audited.events.every(e => !e.eventDataJson.includes('Supplier One') && !e.eventDataJson.includes('A1')));
    email = strangerEmail;
    assert.equal((await actions.getSrbBankAuditAction(filing.id)).success,false);
    assert.equal((await actions.getSrbBankIntelligenceAction(filing.id)).success,false);
    assert.equal((await actions.removeSrbBankAllocationAction(filing.id,statement.id,withLink.id,link.id)).success,false);
    assert.equal((await actions.deleteSrbBankStatementAction(filing.id,statement.id)).success,false);
    email = null; assert.equal((await actions.getSrbBankIntelligenceAction(filing.id)).success,false);
    email = ownerEmail;
    await prisma.salesTaxFiling.update({where:{id:filing.id},data:{status:'SUBMITTED'}});
    assert.equal((await actions.removeSrbBankAllocationAction(filing.id,statement.id,withLink.id,link.id)).success,false);
    assert.equal((await actions.uploadSrbBankIntelligenceAction(form(filing.id))).success,false);
    await prisma.salesTaxFiling.update({where:{id:filing.id},data:{status:'DRAFT'}});
    assert.equal((await actions.removeSrbBankAllocationAction(filing.id,statement.id,withLink.id,link.id)).success,true);
    assert.equal((await actions.deleteSrbBankStatementAction(filing.id,statement.id)).success,true);
    persisted = await actions.getSrbBankIntelligenceAction(filing.id); assert.deepEqual(persisted.statements,[]);
    const finalHistory = await actions.getSrbBankAuditAction(filing.id);
    assert.equal(finalHistory.events.length, 6, "unlink and statement deletion recorded, refused actions not recorded");
    assert.ok(finalHistory.events.some(e => e.eventType === 'SRB_BANK_INVOICE_UNLINKED'));
    assert.ok(finalHistory.events.some(e => e.eventType === 'SRB_BANK_STATEMENT_REMOVED'));
    // Cross-month matching: old same-month links and simultaneous allocations from
    // different statement months must count towards the same invoice cap.
    const aug = await prisma.salesTaxFiling.create({data:{userId:owner.id,businessId:profile.id,authority:'SRB',periodYear:2026,periodMonth:8,status:'SUBMITTED'}});
    const oct = await prisma.salesTaxFiling.create({data:{userId:owner.id,businessId:profile.id,authority:'SRB',periodYear:2026,periodMonth:10}});
    const augPurchase = {...purchase, docDate:'2026-08-05'};
    const augNote = {...augPurchase,id:'cn-aug',docType:'CN',docNo:'CN-TEST',originalDocNo:'INV-001'};
    await prisma.salesTaxUpload.create({data:{filingId:aug.id,kind:'SRB_PURCHASES',fileName:'synthetic',fileSize:0,rowCount:2,grid:[augPurchase,augNote]}});
    await prisma.salesTaxUpload.create({data:{filingId:oct.id,kind:'SRB_PURCHASES',fileName:'synthetic',fileSize:0,rowCount:1,grid:[{...augNote,id:'future-note'}]}});
    const bankLib = kit.load('lib/sales-tax/srb/bank-intelligence.ts');
    const oldLink = {id:'legacy-link',purchaseId:'p1',purchaseSnapshot:bankLib.srbPurchaseSnapshot(augPurchase),purchaseLabel:'Old link',amountPaisa:2000,createdAt:'2026-08-10T00:00:00Z'};
    await prisma.salesTaxUpload.create({data:{filingId:aug.id,kind:'SRB_BANK_INTELLIGENCE',fileName:'synthetic',fileSize:0,rowCount:1,grid:[{id:'old-statement',rows:[{id:'old-row',allocations:[oldLink]}]}]}});
    const earlier = await actions.getSrbPriorPurchasesAction(filing.id);
    assert.equal(earlier.success,true);
    assert.ok(earlier.candidates.some(c => c.filingId === aug.id && c.entry.id === 'p1'));
    assert.ok(earlier.candidates.every(c => c.filingId !== oct.id),'future month not suggested');
    assert.ok(earlier.creditNotes.some(c=>c.filingId === aug.id && c.entry.id === 'cn-aug'),'earlier credit note available to the owner');
    assert.ok(earlier.creditNotes.every(c=>c.filingId !== oct.id),'future credit notes not loaded');
    assert.ok(earlier.candidates.every(c=>c.entry.docType !== 'CN'),'credit notes cannot be invoice candidates');
    const otherProfile = await prisma.salesTaxProfile.create({data:{userId:owner.id,businessName:'Other synthetic',registrationNo:`other-${suffix}`,authorities:'["SRB"]'}});
    const otherFiling = await prisma.salesTaxFiling.create({data:{userId:owner.id,businessId:otherProfile.id,authority:'SRB',periodYear:2026,periodMonth:8}});
    await prisma.salesTaxUpload.create({data:{filingId:otherFiling.id,kind:'SRB_PURCHASES',fileName:'synthetic',fileSize:0,rowCount:2,grid:[augPurchase,{...augNote,id:'other-business-note'}]}});
    const afterOther = await actions.getSrbPriorPurchasesAction(filing.id);
    assert.ok(afterOther.creditNotes.every(c=>c.filingId !== otherFiling.id), 'other business notes excluded');
    const sepUpload = await actions.uploadSrbBankIntelligenceAction(form(filing.id,'sep'));
    const octUpload = await actions.uploadSrbBankIntelligenceAction(form(oct.id,'oct'));
    assert.equal(sepUpload.success,true); assert.equal(octUpload.success,true);
    assert.ok(octUpload.statements[0].warnings.some(w => w.includes('2 row(s) resembled rows in previously imported')), 'overlap hints across filing months');
    // Distinct concurrent uploads with the same row: the business lock ensures
    // the second import observes the first one, regardless of which wins.
    const raceForm = (id, ref) => { const fd = new FormData(); fd.set('filingId',id); fd.set('bankName','Example Bank'); fd.set('accountLabel','Synthetic'); fd.set('file',new File([`Date,Description,Debit,Credit,Reference\n2026-09-11,Distinct race row,123,,${ref}`],'race-hint.csv')); return fd; };
    const hintRace = await Promise.all([actions.uploadSrbBankIntelligenceAction(raceForm(filing.id,'X')), actions.uploadSrbBankIntelligenceAction(raceForm(oct.id,'Y'))]);
    assert.ok(hintRace.every(r=>r.success));
    const raceStatements = hintRace.map(r=>r.statements.find(s=>s.rows[0]?.description==='Distinct race row'));
    assert.equal(raceStatements.filter(s=>s.warnings.some(w=>w.includes('resembled rows in previously imported'))).length,1,'concurrent distinct imports: second sees possible overlap');
    const sepBank = sepUpload.statements[0], octBank = octUpload.statements[0];
    assert.equal((await actions.reviewSrbBankRowAction(filing.id,sepBank.id,sepBank.rows[0].id,'SUPPLIER_PAYMENT')).success,true);
    assert.equal((await actions.reviewSrbBankRowAction(oct.id,octBank.id,octBank.rows[0].id,'SUPPLIER_PAYMENT')).success,true);
    const allocCross = (source, statement, target) => actions.allocateSrbBankPaymentAction({filingId:source,statementId:statement.id,rowId:statement.rows[0].id,purchaseFilingId:target,purchaseId:'p1',amount:'80.00'});
    await prisma.salesTaxUpload.update({where:{filingId_kind:{filingId:aug.id,kind:'SRB_PURCHASES'}},data:{grid:[augPurchase,augNote,{...augPurchase}]}});
    assert.equal((await allocCross(filing.id,sepBank,aug.id)).success,false,'duplicate invoice IDs cannot be allocated');
    assert.equal((await actions.getSrbInvoiceLinkSummaryAction({filingId:filing.id,purchaseFilingId:aug.id,purchaseId:'p1'})).success,false,'duplicate invoice IDs cannot be summarized');
    await prisma.salesTaxUpload.update({where:{filingId_kind:{filingId:aug.id,kind:'SRB_PURCHASES'}},data:{grid:[augPurchase,augNote]}});
    assert.equal((await allocCross(filing.id,sepBank,otherFiling.id)).success,false,'other business rejected');
    assert.equal((await allocCross(filing.id,sepBank,oct.id)).success,false,'future month rejected');
    email = strangerEmail; assert.equal((await actions.getSrbPriorPurchasesAction(filing.id)).success,false); email = ownerEmail;
    const concurrent = await Promise.all([allocCross(filing.id,sepBank,aug.id), allocCross(oct.id,octBank,aug.id)]);
    assert.equal(concurrent.filter(r=>r.success).length,1,'business-wide lock prevents cross-month over-allocation');
    assert.match(concurrent.find(r=>!r.success).error,/invoice gross/);
    const success = concurrent.find(r=>r.success), linkRow = success.statements[0].rows[0];
    assert.equal(linkRow.allocations[0].purchaseFilingId,aug.id);
    assert.equal((await prisma.salesTaxFiling.findUnique({where:{id:aug.id}})).status,'SUBMITTED','prior return not modified');
    const summaryInput = {filingId:filing.id,purchaseFilingId:aug.id,purchaseId:'p1'};
    let summary = await actions.getSrbInvoiceLinkSummaryAction(summaryInput);
    assert.equal(summary.success,true, summary.error);
    assert.equal(summary.summary.totalPaisa,10000,'legacy 20 and cross-month 80 both counted');
    assert.equal(summary.summary.linkCount,2); assert.equal(summary.summary.staleCount,0);
    assert.ok(summary.summary.items.some(i=>i.period==='2026-08' && i.status==='SUBMITTED'));
    assert.ok(summary.summary.items.some(i=>i.period==='2026-09' || i.period==='2026-10'));
    assert.equal((await actions.getSrbInvoiceLinkSummaryAction({...summaryInput,filingId:aug.id})).success,true,'submitted month can inspect links without mutation');
    assert.equal((await actions.getSrbInvoiceLinkSummaryAction({...summaryInput,purchaseFilingId:otherFiling.id})).success,false,'other business denied');
    assert.equal((await actions.getSrbInvoiceLinkSummaryAction({...summaryInput,purchaseFilingId:oct.id})).success,false,'future invoice month denied');
    assert.equal((await actions.getSrbInvoiceLinkSummaryAction({...summaryInput,purchaseId:'cn-aug'})).success,false,'credit note not invoice');
    email = strangerEmail; assert.equal((await actions.getSrbInvoiceLinkSummaryAction(summaryInput)).success,false,'other user denied'); email = ownerEmail;
    const changed = {...augPurchase,supplierName:'Changed Supplier'};
    await prisma.salesTaxUpload.update({where:{filingId_kind:{filingId:aug.id,kind:'SRB_PURCHASES'}},data:{grid:[changed]}});
    const rejectedAfterEdit = await (concurrent[0].success ? allocCross(oct.id,octBank,aug.id) : allocCross(filing.id,sepBank,aug.id));
    assert.equal(rejectedAfterEdit.success,false); assert.match(rejectedAfterEdit.error,/changed/);
    summary = await actions.getSrbInvoiceLinkSummaryAction(summaryInput);
    assert.equal(summary.success,true); assert.equal(summary.summary.staleCount,2,'changed invoice makes both saved links stale');
    const oldBank = await prisma.salesTaxUpload.findUnique({where:{filingId_kind:{filingId:aug.id,kind:'SRB_BANK_INTELLIGENCE'}}});
    const corrupted = structuredClone(oldBank.grid); corrupted[0].rows[0].allocations.push({purchaseId:'p1',amountPaisa:'invalid'});
    await prisma.salesTaxUpload.update({where:{filingId_kind:{filingId:aug.id,kind:'SRB_BANK_INTELLIGENCE'}},data:{grid:corrupted}});
    summary = await actions.getSrbInvoiceLinkSummaryAction(summaryInput);
    assert.equal(summary.success,true); assert.equal(summary.summary.incomplete,true,'malformed stored link makes summary incomplete');
    await prisma.salesTaxUpload.update({where:{filingId_kind:{filingId:aug.id,kind:'SRB_BANK_INTELLIGENCE'}},data:{grid:oldBank.grid}});
    assert.equal((await actions.uploadSrbBankIntelligenceAction(form(oct.id,'sep'))).success,false,'same exact statement blocked across months');
    const raceImports = await Promise.all([actions.uploadSrbBankIntelligenceAction(form(filing.id,'race')),actions.uploadSrbBankIntelligenceAction(form(oct.id,'race'))]);
    assert.equal(raceImports.filter(r=>r.success).length,1,'concurrent duplicate imports across months cannot both succeed');
    console.log('Cross-month ownership, legacy allocation, stale and concurrency checks passed.');
    console.log('SRB bank action PostgreSQL checks passed (synthetic isolated local database; no portal).');
  } finally {
    await prisma.user.deleteMany({where:{email:{in:[ownerEmail,strangerEmail]}}});
    await prisma.$disconnect();
  }
})().catch(e=>{console.error(e);process.exitCode=1});
