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
 // Keep a bounded, synthetic-only traversal timeline for diagnosing rapid
 // back/forward failures. Do not delay navigation or change the guard.
 await context.addInitScript(() => {
  const events=[]; window.__praHistoryTrace=events;
  const record=(type, extra={})=>{events.push({type,path:location.pathname,time:Math.round(performance.now()),...extra});if(events.length>100)events.shift()};
  addEventListener('popstate',e=>record('popstate',{nextEntry:Boolean(e.state?.__NA)}));
  addEventListener('pageshow',e=>record('pageshow',{persisted:e.persisted}));
  if(window.navigation)window.navigation.addEventListener('navigate',e=>record('navigate',{navigationType:e.navigationType,cancelable:e.cancelable,destinationPath:(()=>{try{return new URL(e.destination.url).pathname}catch{return null}})()}));
 });
 const page=await context.newPage();const browserErrors=[];page.on('pageerror',e=>browserErrors.push({url:page.url(),message:e.message}));page.setDefaultTimeout(30000);await page.goto(`${origin}/tax/sales-tax`,{waitUntil:'networkidle'});
 await page.locator('article').filter({hasText:'PRA (Punjab)'}).getByRole('link',{name:'Open'}).click();const salesStep=page.locator('[data-pra-invoice-step="SALES"]');await salesStep.waitFor();
 await page.getByRole('button',{name:'Add a sales invoice'}).click();await salesStep.locator('[data-pra-invoice-form]').waitFor();
 const field=page.getByLabel('Invoice number',{exact:false}).first();await field.fill('UNSAVED-HISTORY-CHECK');let dialogs=0,accept=false;page.on('dialog',async d=>{dialogs++;if(accept)await d.accept();else await d.dismiss()});
 await page.goBack({waitUntil:'domcontentloaded',timeout:5000}).catch(()=>{});await page.waitForTimeout(300);
 assert.equal(dialogs,1,'Back navigation must prompt before discarding the unsaved invoice');
 assert.equal(await field.inputValue(),'UNSAVED-HISTORY-CHECK','Rejecting back must preserve the invoice form');
 // Hold a real server action in flight; history must not leave even if the
 // user would otherwise accept losing unsaved fields.
 await page.getByLabel('Invoice date').fill('2024-02-12');let release,signal;const held=new Promise(resolve=>signal=resolve);let blocked=false;
 await page.route('**/tax/sales-tax/**',async route=>{if(!blocked && route.request().method()==='POST'){blocked=true;signal();await new Promise(resolve=>release=resolve)}await route.continue()});
 await page.getByRole('button',{name:'Save sales invoice'}).click();await Promise.race([held,new Promise((_,reject)=>setTimeout(()=>reject(Error('server action was not held')),10000))]);
 accept=true;const before=dialogs;await page.goBack({waitUntil:'domcontentloaded',timeout:5000}).catch(()=>{});await page.waitForTimeout(300);
 assert.equal(dialogs,before,'in-flight operation must block rather than offer to leave');assert.equal(await field.inputValue(),'UNSAVED-HISTORY-CHECK');
 release();await salesStep.getByRole('button',{name:'Change UNSAVED-HISTORY-CHECK'}).waitFor();await page.unrouteAll({behavior:'wait'});
 assert.equal(await salesStep.locator('[data-pra-invoice-form]').count(),0,'a completed save closes the form');
 await page.getByRole('button',{name:'Add a sales invoice'}).click();
 await field.fill('INTENTIONALLY-DISCARDED');await page.goBack({waitUntil:'domcontentloaded',timeout:5000}).catch(()=>{});await page.waitForURL(`${origin}/tax/sales-tax`);assert.equal(dialogs,before+1);
 await page.goForward({waitUntil:'domcontentloaded',timeout:5000});try {await salesStep.waitFor();await salesStep.getByRole('button',{name:'Change UNSAVED-HISTORY-CHECK'}).waitFor();} catch(e) {const body=await page.locator('body').innerText({timeout:2000}).catch(()=>'<body unavailable>');const step=await salesStep.innerText({timeout:2000}).catch(()=>'<sales step disappeared>');const draft=await db.praPreparationDraft.findFirst({where:{salesTaxFilingId:filing.id}});const count=draft?await db.praPreparationWorkpaper.count({where:{draftId:draft.id}}):null;const historyTrace=await page.evaluate(()=>window.__praHistoryTrace||[]).catch(()=>[]);console.error('Forward diagnostic:',JSON.stringify({url:page.url(),body:body.slice(0,1200),step:step.slice(0,1200),savedCount:count,browserErrors,historyTrace}));throw e;}
 // Next may restore transient React state from its router cache on forward;
 // the saved workpaper must remain available, without treating the form as saved.
 // Hold the setup profile/start request and try browser Back and Cancel.
 const setupContext=await browser.newContext({viewport:process.env.PRA_TEST_MOBILE==='true'?{width:390,height:844}:{width:1280,height:800}});await setupContext.addCookies([{name:'next-auth.session-token',value:token,url:origin}]);const setup=await setupContext.newPage();setup.setDefaultTimeout(30000);
 await setup.goto(`${origin}/tax/sales-tax`,{waitUntil:'networkidle'});await setup.getByRole('link',{name:'New return',exact:true}).click();await setup.getByRole('button',{name:'Continue',exact:true}).click();await setup.getByRole('button',{name:/PRA \(Punjab\)/}).click();await setup.getByRole('button',{name:'Continue',exact:true}).click();await setup.getByRole('button',{name:'Continue',exact:true}).click();
 let resumeSetup,notifySetup,heldSetup=false;const setupHeld=new Promise(resolve=>notifySetup=resolve);await setup.route('**/tax/sales-tax/new**',async route=>{if(!heldSetup&&route.request().method()==='POST'){heldSetup=true;notifySetup();await new Promise(resolve=>resumeSetup=resolve)}await route.continue()});
 await setup.getByRole('button',{name:'Create return'}).click();await Promise.race([setupHeld,new Promise((_,reject)=>setTimeout(()=>reject(Error('setup request was not held')),10000))]);
 const setupUrl=setup.url();await setup.goBack({waitUntil:'domcontentloaded',timeout:5000}).catch(()=>{});await setup.waitForTimeout(300);assert.equal(setup.url(),setupUrl,'in-flight setup must block browser Back');await setup.getByRole('link',{name:'Cancel'}).click();assert.equal(setup.url(),setupUrl,'in-flight setup must block app navigation');resumeSetup();await setup.locator('[data-pra-invoice-step="SALES"]').waitFor();await setup.getByRole('button',{name:'Add a sales invoice'}).waitFor();await setup.unrouteAll({behavior:'wait'});await setupContext.close();
 // Simulate a browser without the Navigation API (Firefox, Safari). The monthly
 // editor must still open and still protect unsaved work through the same-URL
 // history sentinel, instead of refusing to render. Refusing would push owners
 // back to the separate preparation workspace, which this merge removes.
 const unsupported=await browser.newContext({viewport:process.env.PRA_TEST_MOBILE==='true'?{width:390,height:844}:{width:1280,height:800}});await unsupported.addInitScript(()=>Object.defineProperty(window,'navigation',{value:undefined,configurable:true}));await unsupported.addCookies([{name:'next-auth.session-token',value:token,url:origin}]);
 const noApi=await unsupported.newPage();noApi.setDefaultTimeout(30000);await noApi.goto(`${origin}/tax/sales-tax/${filing.id}`,{waitUntil:'networkidle'});
 await noApi.locator('[data-pra-invoice-step="SALES"]').waitFor();
 await noApi.getByRole('button',{name:'Add a sales invoice'}).click();
 assert.equal(await noApi.getByRole('alert').filter({hasText:'cannot safely protect unsaved PRA edits'}).count(),0,'the monthly shell must no longer refuse browsers without the Navigation API');
 const fallbackField=noApi.getByLabel('Invoice number',{exact:false}).first();await fallbackField.fill('FALLBACK-UNSAVED');
 let fallbackDialogs=0;noApi.on('dialog',async d=>{fallbackDialogs++;await d.dismiss()});
 await noApi.goBack({waitUntil:'domcontentloaded',timeout:5000}).catch(()=>{});await noApi.waitForTimeout(500);
 assert.equal(fallbackDialogs,1,'fallback browsers must prompt before discarding unsaved work');
 assert.equal(await fallbackField.inputValue(),'FALLBACK-UNSAVED','rejecting back must preserve the unsaved invoice form');
 assert.equal(new URL(noApi.url()).pathname,`/tax/sales-tax/${filing.id}`,'rejecting back must stay on the PRA return');
 // Repeated presses must each be judged again, not swallowed by the first.
 await noApi.goBack({waitUntil:'domcontentloaded',timeout:5000}).catch(()=>{});await noApi.waitForTimeout(500);
 assert.equal(fallbackDialogs,2,'a second back press must prompt again');
 assert.equal(await fallbackField.inputValue(),'FALLBACK-UNSAVED');
 // Accepting the discard completes the departure.
 const acceptContext=await browser.newContext({viewport:process.env.PRA_TEST_MOBILE==='true'?{width:390,height:844}:{width:1280,height:800}});await acceptContext.addInitScript(()=>Object.defineProperty(window,'navigation',{value:undefined,configurable:true}));await acceptContext.addCookies([{name:'next-auth.session-token',value:token,url:origin}]);
 const acceptPage=await acceptContext.newPage();acceptPage.setDefaultTimeout(30000);
 await acceptPage.goto(`${origin}/tax/sales-tax`,{waitUntil:'networkidle'});await acceptPage.goto(`${origin}/tax/sales-tax/${filing.id}`,{waitUntil:'networkidle'});
 await acceptPage.locator('[data-pra-invoice-step="SALES"]').waitFor();
 await acceptPage.getByRole('button',{name:'Add a sales invoice'}).click();
 await acceptPage.getByLabel('Invoice number',{exact:false}).first().fill('ACCEPTED-DISCARD');
 acceptPage.on('dialog',async d=>d.accept());
 await acceptPage.goBack({waitUntil:'domcontentloaded',timeout:8000}).catch(()=>{});
 await acceptPage.waitForURL(`${origin}/tax/sales-tax`,{timeout:10000});
 assert.equal(new URL(acceptPage.url()).pathname,'/tax/sales-tax','an accepted discard must leave the return');
 await acceptContext.close();
 // A clean draft must leave normally, with no prompt and no stranded sentinel.
 const cleanPage=await unsupported.newPage();cleanPage.setDefaultTimeout(30000);
 await cleanPage.goto(`${origin}/tax/sales-tax`,{waitUntil:'networkidle'});await cleanPage.goto(`${origin}/tax/sales-tax/${filing.id}`,{waitUntil:'networkidle'});
 await cleanPage.locator('[data-pra-invoice-step="SALES"]').waitFor();
 assert.equal(await cleanPage.locator('[data-pra-invoice-form]').count(),0,'a clean page starts with the form closed');
 let cleanDialogs=0;cleanPage.on('dialog',async d=>{cleanDialogs++;await d.dismiss()});
 await cleanPage.goBack({waitUntil:'domcontentloaded',timeout:8000}).catch(()=>{});
 await cleanPage.waitForURL(`${origin}/tax/sales-tax`,{timeout:10000});
 assert.equal(cleanDialogs,0,'a clean back press must not prompt');
 await unsupported.close();
 console.log(`PRA browser history guard passed (${process.env.PRA_TEST_MOBILE==='true'?'mobile':'desktop'}; reject, in-flight, accept, forward, and the no-Navigation-API sentinel fallback protects unsaved work).`);
 }finally{if(browser)await browser.close();if(user)await db.user.delete({where:{id:user.id}});await db.$disconnect();}})().catch(e=>{console.error(e);process.exitCode=1});
