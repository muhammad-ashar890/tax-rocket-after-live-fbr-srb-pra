/* Local synthetic browser regression for receipt persistence. */
require('dotenv').config();
const assert=require('node:assert/strict'),{randomUUID}=require('node:crypto'),{PrismaClient}=require('@prisma/client'),{chromium}=require('playwright'),{encode}=require('next-auth/jwt');
const host='http://127.0.0.1:3388',db=new PrismaClient();
if(!['127.0.0.1','localhost'].includes(new URL(process.env.DATABASE_URL).hostname)) throw Error('Local test database required');
const secret=process.env.RECEIPT_BROWSER_SECRET;
if(!secret)throw Error('Provide the synthetic test server secret');
(async()=>{
let user,browser;
try{
browser=await chromium.launch({channel:'chrome',headless:true});
user=await db.user.create({data:{email:randomUUID()+'@example.invalid',name:'Receipt Test'}});
const ctx=await browser.newContext({viewport:{width:1366,height:860}});
await ctx.route('**/*',route=>new URL(route.request().url()).origin===host?route.continue():route.abort());
await ctx.addCookies([{url:host,name:'next-auth.session-token',value:await encode({secret,token:{email:user.email,sub:user.id,name:user.name}})}]);
const page=await ctx.newPage();page.setDefaultTimeout(20000);
const business=await db.salesTaxProfile.create({data:{userId:user.id,businessName:'Receipt test',registrationNo:'12345678',authorities:'["PRA","SRB"]'}});
for(const authority of (process.env.RECEIPT_BROWSER_AUTHORITY==='SRB'?['SRB']:['PRA','SRB'])){
const filing=await db.salesTaxFiling.create({data:{userId:user.id,businessId:business.id,authority,periodYear:2026,periodMonth:9}});
const date='2026-09-04',number='SALE-1001',description='Customer receipt SALE-1001';
if(authority==='PRA'){
const draft=await db.praPreparationDraft.create({data:{userId:user.id,salesTaxFilingId:filing.id,businessName:'Receipt test',registrationNo:'12345678',periodStart:new Date('2026-09-01'),periodEnd:new Date('2026-09-30')}});
for(const direction of ['SALES','PURCHASE'])await db.praPreparationWorkpaper.create({data:{draftId:draft.id,kind:'INVOICE',schemaVersion:3,data:{direction,number:direction==='SALES'?number:'PUR-1001',date,counterparty:'Test customer',value:'100',tax:'16',total:'116'}}});
const st=await db.praPreparationBankStatement.create({data:{userId:user.id,draftId:draft.id,fileName:'test.csv',sha256:randomUUID(),rowCount:1}});
await db.praPreparationBankTransaction.create({data:{userId:user.id,draftId:draft.id,statementId:st.id,sourceRow:2,description,dateText:date,creditText:'40',category:'CUSTOMER_RECEIPT'}});
}else{
const {load}=require('./lib/sales-tax-test-kit.cjs'),entries=load('lib/sales-tax/srb/entries.ts'),common={docDate:date,cpc:'83131',rateId:'standard',valueExclTax:'100',salesTax:'15',kind:'SERVICES'};
const sale=entries.checkSale({...common,docType:'SI',docNo:number,buyerType:'INTERMEDIARY',buyerName:'Test buyer',buyerNtn:'7654321-0'},{year:2026,month:9},{id:'sale1'});
const purchase=entries.checkPurchase({...common,docType:'PI',docNo:'PUR-1001',supplierName:'Supplier',supplierType:'REGISTERED',supplierNtn:'7654321-0'},{year:2026,month:9},{id:'purchase1'});
assert.ok(sale.ok,sale.first);assert.ok(purchase.ok,purchase.first);
for(const [kind,grid] of [['SRB_SALES',[sale.entry,{...sale.entry,id:'sale2',docNo:'SALE-1002'}]],['SRB_PURCHASES',[purchase.entry]],['SRB_BANK_INTELLIGENCE',[{id:'st',fileName:'test.csv',bankName:'Example',accountLabel:'Business',warnings:[],rows:[{id:'row',date,description,credit:100,debit:null,category:'CUSTOMER_RECEIPT',suggestion:'CUSTOMER_RECEIPT',confidence:.9}]}]]])await db.salesTaxUpload.create({data:{filingId:filing.id,kind,fileName:'synthetic',fileSize:0,rowCount:1,grid}});
}
async function openBank(){
await page.goto(host+'/tax/sales-tax/'+filing.id,{timeout:120000});
for(const name of ['Purchase invoices','Check problems','Bank Intelligence']){
const btn=page.getByRole('navigation',{name:'Wizard steps'}).getByRole('button',{name:new RegExp(name+'$')});await btn.click();
if(name==='Bank Intelligence' && authority==='PRA'){const ack=page.getByRole('checkbox',{name:/Confirm you reviewed/});await ack.waitFor({timeout:5000}).catch(()=>{});if(await ack.isVisible()){await ack.check();await btn.click();}}
await page.getByRole('heading',{name:new RegExp(name,'i')}).first().waitFor({timeout:5000}).catch(()=>{});
}
await page.getByRole('button',{name:/Review partial payment/}).first().waitFor();
}
try{await openBank();
if(authority==='PRA'){
  const pick=page.getByRole('button',{name:'Import statement',exact:true});
  const [chooser]=await Promise.all([page.waitForEvent('filechooser'),pick.click()]);
  await chooser.setFiles([]);
  console.log('PRA import button opens the file picker without account details');
}
await page.getByRole('button',{name:/Review partial payment/}).click();
if(authority==='PRA'){await page.getByRole('button',{name:'Match or split payment'}).click();await page.getByLabel('Amount for '+number).fill('40');await page.getByRole('button',{name:'Save split'}).click();await page.getByRole('dialog').waitFor({state:'hidden'});}
else{
  for(const [id,amount] of [['sale1','40'],['sale2','60']]){
    await page.getByRole('combobox',{name:'Sales invoice'}).selectOption(id);
    await page.getByRole('spinbutton',{name:/Amount to link/}).fill(amount);
    await page.getByRole('button',{name:'Confirm receipt link'}).click();
    await page.getByRole('button',{name:'Remove receipt link'}).nth(id==='sale1'?0:1).waitFor();
  }
  await openBank();
  for(const [number,amount,balance] of [['SALE-1001','40','75'],['SALE-1002','60','55']]){
    const invoice=page.getByRole('listitem').filter({has:page.getByText(number,{exact:true})});
    await invoice.getByText('Linked in this statement month Rs '+amount+'.00 / Unlinked Rs '+balance+'.00',{exact:true}).waitFor();
  }
  console.log('SRB split 40/60 saved and both invoice balances verified after reopen');continue;
}
await openBank();await page.getByText(authority==='PRA'?'Linked Rs 40.00 / Unlinked Rs 76.00':'Linked in this statement month Rs 40.00 / Unlinked Rs 75.00',{exact:true}).waitFor();console.log(authority+' receipt persisted across reopen');
}catch(e){console.error('Page state:',(await page.locator('body').innerText()).slice(-2200));throw e;}
}
}finally{await browser?.close();if(user)await db.user.delete({where:{id:user.id}});await db.$disconnect();}
})().catch(e=>{console.error(e.message);process.exitCode=1});
