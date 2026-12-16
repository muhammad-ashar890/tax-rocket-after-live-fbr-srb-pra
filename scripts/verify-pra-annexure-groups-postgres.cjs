/** Synthetic integration test. Refuses any DB except the dedicated loopback instance. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript'),{randomUUID}=require('node:crypto');
const url=process.env.PRA_TEST_DATABASE_URL;if(!url) throw new Error('PRA_TEST_DATABASE_URL is required');const u=new URL(url);
if(u.protocol!=='postgresql:'||u.hostname!=='127.0.0.1'||u.port!=='55432'||u.pathname!=='/pra_regression')throw new Error('Refusing non-isolated database.');
process.env.DATABASE_URL=url;const {PrismaClient}=require('@prisma/client');const prisma=new PrismaClient();const root=path.resolve(__dirname,'..');
function load(rel,mocks={}){const file=path.join(root,rel),m=new Module(file,module);m.filename=file;m.paths=Module._nodeModulePaths(path.dirname(file));const base=m.require.bind(m);m.require=id=>Object.hasOwn(mocks,id)?mocks[id]:base(id);m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText,file);return m.exports;}
const id=randomUUID(),emailA=`group-${id}-a@example.test`,emailB=`group-${id}-b@example.test`;let currentEmail=emailA;
const work=load('lib/sales-tax/pra/workpapers.ts'),sheet=load('lib/sales-tax/pra/invoice-sheet.ts',{'./workpapers':work});
const actions=load('app/actions/sales-tax-pra-workpapers.ts',{'next/cache':{revalidatePath(){}},'next-auth/next':{getServerSession:async()=>currentEmail?{user:{email:currentEmail}}:null},'@/lib/feature-flags':{SALES_TAX_ENABLED:true},'@/lib/auth':{authOptions:{}},'@/lib/prisma':{prisma},'@/lib/sales-tax/pra/rollout':{PRA_PREPARATION_WORKSPACE_ENABLED:true},'@/lib/sales-tax/pra/workpapers':work,'@/lib/sales-tax/pra/invoice-sheet':sheet});
(async()=>{let a,b;try{
 a=await prisma.user.create({data:{email:emailA}});b=await prisma.user.create({data:{email:emailB}});
 const draft=await prisma.praPreparationDraft.create({data:{userId:a.id,businessName:'Synthetic',registrationNo:'TEST',periodStart:new Date('2026-03-01T00:00:00Z'),periodEnd:new Date('2026-03-31T00:00:00Z'),reviewedAt:new Date()}});
 const old={direction:'SALES',number:'OLD',date:'2026-03-01',value:'100',tax:'16'};
 const legacy=await prisma.praPreparationWorkpaper.create({data:{draftId:draft.id,kind:'INVOICE',schemaVersion:2,data:old}});
 let rows=await actions.listPraWorkpapersAction(draft.id);assert.equal(rows.success,true);assert.equal(Object.hasOwn(rows.workpapers[0].data,'returnGroup'),false,'legacy record remains unassigned');
 assert.deepEqual((await prisma.praPreparationWorkpaper.findUniqueOrThrow({where:{id:legacy.id}})).data,old,'reading does not modify old stored JSON');
 let result=await actions.savePraWorkpaperAction({draftId:draft.id,id:legacy.id,expectedRevision:1,kind:'INVOICE',data:{...old,returnGroup:'IMPORTED_GOODS'}});assert.equal(result.success,false,'wrong-direction selection rejected');assert.equal((await prisma.praPreparationWorkpaper.findUniqueOrThrow({where:{id:legacy.id}})).revision,1);
 currentEmail=emailB;result=await actions.savePraWorkpaperAction({draftId:draft.id,id:legacy.id,expectedRevision:1,kind:'INVOICE',data:{...old,returnGroup:'DOMESTIC'}});assert.equal(result.success,false,'another owner cannot edit');currentEmail=emailA;
 const request={draftId:draft.id,id:legacy.id,expectedRevision:1,kind:'INVOICE',data:{...old,returnGroup:'DOMESTIC'}};
 const both=await Promise.all([actions.savePraWorkpaperAction(request),actions.savePraWorkpaperAction(request)]);assert.equal(both.filter(x=>x.success).length,1,'only one concurrent update wins');
 let stored=await prisma.praPreparationWorkpaper.findUniqueOrThrow({where:{id:legacy.id}});assert.equal(stored.data.returnGroup,'DOMESTIC');assert.equal(stored.revision,2);assert.equal((await prisma.praPreparationDraft.findUniqueOrThrow({where:{id:draft.id}})).reviewedAt,null);
 rows=await actions.listPraWorkpapersAction(draft.id);assert.equal(rows.workpapers[0].data.returnGroup,'DOMESTIC');
 result=await actions.savePraWorkpaperAction({draftId:draft.id,kind:'INVOICE',data:{direction:'PURCHASE',number:'P',date:'2026-03-02',returnGroup:'IMPORTED_GOODS',invoiceRate:'16.00',value:'100',tax:'15'}});assert.equal(result.success,true);
 result=await actions.savePraWorkpaperAction({draftId:draft.id,kind:'INVOICE',data:{direction:'PURCHASE',number:'BADRATE',date:'2026-03-02',invoiceRate:'100.01'}});assert.equal(result.success,false);
 rows=await actions.listPraWorkpapersAction(draft.id);assert.equal(rows.workpapers.find(x=>x.data.number==='P').data.returnGroup,'IMPORTED_GOODS');assert.equal(rows.workpapers.find(x=>x.data.number==='P').data.invoiceRate,'16.00');assert.equal(rows.workpapers.find(x=>x.data.number==='P').data.tax,'15','saving a rate never rewrites stored tax');
 // Import a legacy 15-column file and a new grouped file through the real action.
 const quote=x=>'"'+String(x).replace(/"/g,'""')+'"';
 function form(headers, values, direction) {const text=[headers.map(quote).join(','),headers.map(h=>quote(values[h]||'')).join(',')].join('\r\n');const f=new FormData();f.set('draftId',draft.id);f.set('direction',direction);f.set('file',new File([text],'synthetic.csv',{type:'text/csv'}));return f;}
 const headers=sheet.PRA_INVOICE_SHEET_HEADERS, oldHeaders=headers.filter(h=>!['Return grouping (your selection)','Invoice tax rate (%)'].includes(h));
 result=await actions.importPraInvoiceWorkpapersAction(form(oldHeaders,{'Invoice number':'SHEET-OLD','Invoice date':'2026-03-03'},'SALES'));assert.equal(result.success,true,'old sheet imports');
 result=await actions.importPraInvoiceWorkpapersAction(form(headers,{'Invoice number':'SHEET-EXPORT','Invoice date':'2026-03-04','Return grouping (your selection)':'EXPORT_SERVICE','Invoice tax rate (%)':'16','Tax shown on invoice (PKR)':'15'},'SALES'));assert.equal(result.success,true,'new grouped sheet imports');
 result=await actions.importPraInvoiceWorkpapersAction(form(headers,{'Invoice number':'SHEET-BAD','Invoice date':'2026-03-04','Return grouping (your selection)':'EXPORT_SERVICE'},'PURCHASE'));assert.equal(result.success,false,'wrong direction sheet imports nothing');
 rows=await actions.listPraWorkpapersAction(draft.id);assert.equal(Object.hasOwn(rows.workpapers.find(x=>x.data.number==='SHEET-OLD').data,'returnGroup'),false);assert.equal(rows.workpapers.find(x=>x.data.number==='SHEET-EXPORT').data.returnGroup,'EXPORT_SERVICE');assert.equal(rows.workpapers.find(x=>x.data.number==='SHEET-EXPORT').data.invoiceRate,'16');assert.equal(rows.workpapers.find(x=>x.data.number==='SHEET-EXPORT').data.tax,'15');assert.equal(rows.workpapers.some(x=>x.data.number==='SHEET-BAD'),false);

 result=await actions.savePraWorkpaperAction({draftId:draft.id,id:legacy.id,expectedRevision:2,kind:'INVOICE',data:{...old,returnGroup:''}});assert.equal(result.success,true);
 stored=await prisma.praPreparationWorkpaper.findUniqueOrThrow({where:{id:legacy.id}});assert.equal(Object.hasOwn(stored.data,'returnGroup'),false,'clearing the selection removes only that optional key');assert.equal(stored.data.number,'OLD');
 console.log('PRA grouping PostgreSQL: legacy read, correct/wrong direction, ownership, concurrent revisions, review reset, legacy/new CSV and clear PASS (synthetic data).');
 }finally{if(a)await prisma.user.deleteMany({where:{id:a.id}});if(b)await prisma.user.deleteMany({where:{id:b.id}});await prisma.$disconnect();}})().catch(e=>{console.error(e);process.exitCode=1;});
