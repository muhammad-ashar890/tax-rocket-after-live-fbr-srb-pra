// Release safety check: isolated synthetic DB/app only. Tests Next app-router history.
const assert=require('node:assert/strict'),{randomUUID}=require('node:crypto'),{PrismaClient}=require('@prisma/client'),{encode}=require('next-auth/jwt'),{chromium}=require('playwright');
const url=process.env.PRA_TEST_DATABASE_URL,p=new URL(url||'postgres://invalid');
if(p.hostname!=='127.0.0.1'||p.port!=='55432'||p.pathname!=='/pra_regression')throw Error('Only isolated test DB permitted');
process.env.DATABASE_URL=url;const db=new PrismaClient(),origin='http://127.0.0.1:3388',secret='local-synthetic-test-secret-not-production';
(async()=>{let browser,user;try{
 user=await db.user.create({data:{email:`history-${randomUUID()}@example.test`,name:'Synthetic History'}});
 const business=await db.salesTaxProfile.create({data:{userId:user.id,businessName:'History Synthetic',registrationNo:'12345678',authorities:'["FBR"]'}});
 const filing=await db.salesTaxFiling.create({data:{userId:user.id,businessId:business.id,authority:'PRA',periodYear:2024,periodMonth:2,status:'DRAFT'}});
 await db.praPreparationDraft.create({data:{userId:user.id,salesTaxFilingId:filing.id,businessName:'History Synthetic',registrationNo:'12345678',periodStart:new Date('2024-02-01T00:00:00Z'),periodEnd:new Date('2024-02-29T00:00:00Z')}});
 browser=await chromium.launch({executablePath:process.env.PRA_TEST_CHROMIUM||'/opt/playwright/browsers/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell',headless:true,args:['--no-sandbox']});
 const context=await browser.newContext({viewport:process.env.PRA_TEST_MOBILE==='true'?{width:390,height:844}:{width:1280,height:800}});
 const token=await encode({secret,token:{email:user.email,name:user.name,sub:user.id}});await context.addCookies([{name:'next-auth.session-token',value:token,url:origin}]);
 const page=await context.newPage();
 page.setDefaultTimeout(60000);
 page.on("dialog", dialog => dialog.accept());
 const openDraft=async()=>{
   await page.goto(origin+"/tax/sales-tax");
   await page.locator("article").filter({hasText:"PRA (Punjab)"}).getByRole("link",{name:"Open"}).click();
   await page.locator('[data-pra-invoice-step="SALES"]').waitFor();
 };
 const next=()=>page.getByRole("button",{name:"Continue",exact:true}).click();
 await openDraft();
 await page.getByRole("button",{name:"Add a sales invoice"}).click();
 await next();
 await page.getByRole("alert").filter({hasText:"Save or cancel the open invoice"}).waitFor();
 await page.getByLabel("Invoice number",{exact:false}).first().fill("QA-ADV-1");
 await page.getByLabel("Invoice date").fill("2024-02-10");
 await page.getByLabel("Value before tax (PKR)").fill("1000");
 await page.getByLabel("Tax shown on invoice (PKR)").fill("160");
 await page.getByRole("button",{name:"Save sales invoice"}).click();
 await page.getByText("QA-ADV-1",{exact:true}).first().waitFor();
 async function figures(){
   await next();
   for (const label of [/Confirm there are no purchase invoices/,/Confirm you reviewed the flagged/,/Upload a bank statement or confirm/]) {
     await next();
     await page.getByRole("checkbox",{name:label}).check();
     await next();
   }
   await page.getByText("Advanced assumptions (optional)",{exact:true}).waitFor();
 }
 async function calculate(){
 await figures();
 await page.getByText("Advanced assumptions (optional)",{exact:true}).click();
 await page.getByLabel("Record 1 decision",{exact:true}).selectOption("include");
 for(const label of ["Assumed prior-period credit","Assumed additions","Assumed other credits"]) await page.getByLabel(label,{exact:true}).fill("0");
 await page.getByLabel("Prior credit treatment assumption").selectOption("input");
 await page.getByLabel("Input cap assumption",{exact:true}).selectOption("none");
 await page.getByLabel(/I understand my selections/).check();
 await page.getByRole("button",{name:"Calculate selected records"}).click();
 await page.getByText(/Arithmetic difference after selected credits/).waitFor();
 await next();
 }
 await calculate();
 await next();
 await page.getByRole("alert").filter({hasText:"Mark local snapshot reviewed"}).waitFor();
 await page.getByText("Estimated balance PKR 160.00").waitFor();
 await page.getByRole("button",{name:"Save advanced estimate"}).click();
 await page.getByRole("heading",{name:"Saved advanced estimates"}).waitFor();
 await page.getByRole("button",{name:"Save advanced estimate"}).click();
 await page.getByRole("heading",{name:"Saved advanced estimates"}).waitFor();
 const persisted=await db.salesTaxFiling.findUniqueOrThrow({where:{id:filing.id}});
 assert.equal(persisted.figures.advanced.length,1);
 assert.equal(persisted.figures.advanced[0].result.afterCredits,"160.00");
 await openDraft();
 await page.getByText("QA-ADV-1",{exact:true}).first().waitFor();
 await figures();await next();
 await page.locator("summary").filter({hasText:"Balance PKR 160.00"}).click();
 await page.getByRole("button",{name:"Review saved advanced calculation"}).click();
 await page.getByText("Estimated balance PKR 160.00").waitFor();
 await openDraft();
 await page.getByRole("button",{name:"Change QA-ADV-1"}).click();
 await page.getByLabel("Tax shown on invoice (PKR)").fill("170");
 await page.locator("[data-pra-invoice-form] button[type=submit]").first().click();
 await page.locator("[data-pra-invoice-form]").waitFor({state:"hidden"});
 await calculate();
 await page.locator("summary").filter({hasText:"Balance PKR 160.00"}).click();
 await page.getByText("Source records changed since saving.").waitFor();
 assert.equal(await page.getByRole("button",{name:"Review saved advanced calculation"}).count(),0);
 console.log("Chrome and PostgreSQL: saved invoice, calculated balance, saved advanced estimate, reopened draft and restored PKR 160.00.");
 }finally{if(browser)await browser.close();if(user)await db.user.deleteMany({where:{id:user.id}});await db.$disconnect()}})().catch(e=>{console.error(e);process.exitCode=1});
