/** Synthetic local PostgreSQL only; no real account, bank data or portal access. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript'),{randomUUID}=require('node:crypto'),XLSX=require('@e965/xlsx');
const url=process.env.PRA_TEST_DATABASE_URL;const parsed=new URL(url||'postgres://invalid');
if(parsed.protocol!=='postgresql:'||parsed.hostname!=='127.0.0.1'||parsed.port!=='55432'||parsed.pathname!=='/pra_regression')throw Error('Refusing non-isolated test database.');
process.env.DATABASE_URL=url;const {PrismaClient}=require('@prisma/client'),prisma=new PrismaClient(),root=path.resolve(__dirname,'..');let email=null;
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText,f);
const oldResolve=Module._resolveFilename;Module._resolveFilename=function(req,...rest){return oldResolve.call(this,req.startsWith('@/')?path.join(root,req.slice(2)):req,...rest)};
const oldLoad=Module._load;Module._load=function(req,...rest){
 if(req==='next-auth/next')return {getServerSession:async()=>email?{user:{email}}:null};
 if(req==='next/cache')return {revalidatePath(){}};
 if(req==='@/lib/auth')return {authOptions:{}};
 if(req==='@/lib/prisma')return {prisma};
 if(req==='@/lib/feature-flags')return {SALES_TAX_ENABLED:true};
 if(req==='server-only')return {};
 return oldLoad.call(this,req,...rest);
};
const {importPraBankStatementAction,savePraBankTransactionReviewAction}=require('../app/actions/sales-tax-pra-preparation.ts');
const {getPraBankHistoryAction}=require('../app/actions/sales-tax-pra-bank-history.ts');
function file(draftId,name,buffer){const f=new FormData();f.set('draftId',draftId);f.set('bankName','Synthetic bank');f.set('accountLabel','Operating');f.set('file',new File([buffer],name));return f;}
function workbook(formula=false){const book=XLSX.utils.book_new(),sheet=XLSX.utils.aoa_to_sheet([['Date','Description','Debit','Credit'],['2026-11-12','Synthetic loan proceeds','',200]]);if(formula)sheet.D2={t:'n',v:200,f:'100+100'};XLSX.utils.book_append_sheet(book,sheet,'First');XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([['ignored second worksheet']]),'Second');return XLSX.write(book,{type:'buffer',bookType:'xlsx'});}
(async()=>{const tag=randomUUID(),emails=[`pra-bank-${tag}-a@example.invalid`,`pra-bank-${tag}-b@example.invalid`];let users=[];try{
 for(const e of emails)users.push(await prisma.user.create({data:{email:e}}));
 const draft=await prisma.praPreparationDraft.create({data:{userId:users[0].id,businessName:'Synthetic Bank',registrationNo:'12345678',periodStart:new Date('2026-11-01T00:00:00Z'),periodEnd:new Date('2026-11-30T00:00:00Z'),reviewedAt:new Date('2026-12-01T00:00:00Z')}});
 const bytes=workbook(),csv=Buffer.from('Date,Description,Debit,Credit\n2026-11-12,Synthetic receipt,,100\n');
 email=emails[1];assert.equal((await importPraBankStatementAction(file(draft.id,'synthetic.xlsx',bytes))).success,false);assert.equal((await getPraBankHistoryAction(draft.id)).success,false);
 email=emails[0];let result=await importPraBankStatementAction(file(draft.id,'synthetic.xlsx',bytes));assert.equal(result.success,true,JSON.stringify(result));assert.equal(result.statement.rowCount,1);assert.equal(result.statement.accountLabel,"Operating");assert.equal(result.statement.transactions[0].category,'UNREVIEWED');
 assert.equal((await prisma.praPreparationDraft.findUniqueOrThrow({where:{id:draft.id}})).reviewedAt,null);assert.equal(await prisma.praPreparationBankTransaction.count({where:{draftId:draft.id}}),1);
 let duplicate=await importPraBankStatementAction(file(draft.id,'duplicate.xlsx',bytes));assert.equal(duplicate.success,false);assert.match(duplicate.error,/already imported/);
 let rejected=await importPraBankStatementAction(file(draft.id,'formula.xlsx',workbook(true)));assert.equal(rejected.success,false);assert.equal(await prisma.praPreparationBankStatement.count({where:{draftId:draft.id}}),1);
 result=await importPraBankStatementAction(file(draft.id,'synthetic.csv',csv));assert.equal(result.success,true,JSON.stringify(result));const rows=await prisma.praPreparationBankTransaction.findMany({where:{draftId:draft.id}});assert.equal(rows.length,2);const loan=rows.find(r=>r.description==='Synthetic loan proceeds');assert.ok(loan);assert.equal(loan.category,'UNREVIEWED');
 email=emails[1];assert.equal((await savePraBankTransactionReviewAction({draftId:draft.id,transactionId:loan.id,category:'LOAN_RECEIVED'})).success,false);
 email=emails[0];assert.equal((await savePraBankTransactionReviewAction({draftId:draft.id,transactionId:loan.id,category:'LOAN_RECEIVED',note:'Synthetic private note'})).success,true);assert.equal((await prisma.praPreparationBankTransaction.findUniqueOrThrow({where:{id:loan.id}})).category,'LOAN_RECEIVED');
 const history=await getPraBankHistoryAction(draft.id);assert.equal(history.success,true,JSON.stringify(history));assert.deepEqual(new Set(history.events.map(e=>e.label)),new Set(['XLSX statement imported','CSV statement imported','Bank row review saved']));assert.doesNotMatch(JSON.stringify(history),/Synthetic|private|loan/i);for(const event of history.events)assert.deepEqual(Object.keys(event).sort(),['createdAt','id','label']);
 email=null;assert.equal((await getPraBankHistoryAction(draft.id)).success,false);console.log('PRA synthetic PostgreSQL bank import, explicit review, owner isolation, formula rejection and redacted history PASS.');
 }finally{if(users.length)await prisma.user.deleteMany({where:{id:{in:users.map(u=>u.id)}}});await prisma.$disconnect()}})().catch(e=>{console.error(e);process.exitCode=1});
