// Browser-only UI tests, using a fake desktop bridge; no portal or network.
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
let browser;
before(async()=>{browser=await chromium.launch({headless:true,args:['--no-sandbox']})});
after(async()=>{if(browser)await browser.close()});
async function pageAt(width){
 const page=await browser.newPage({viewport:{width,height:900}});
 await page.addInitScript(()=>{
   window.taxRocketAgent={getLaunchState:async()=>({flow:'fbr'}),onLaunchState:()=>{},onStatusUpdate:fn=>{window.sendStatus=fn},openPortalLogin:async()=>{},exportIrisInspection:async()=>({filePath:'test'}),setAccountReference:async()=>{}};
 });
 await page.goto(pathToFileURL(path.resolve(__dirname,'../tr-filing-agent/renderer.html')).href);
 await page.waitForFunction(()=>typeof window.sendStatus==='function');return page;
}
test('long status does not squeeze left panel or overflow desktop viewport',async()=>{
 const page=await pageAt(1200);try {
  const panels=page.locator('.grid > .panel');const beforeLeft=await panels.nth(0).boundingBox();const beforeRight=await panels.nth(1).boundingBox();
  await page.evaluate(()=>window.sendStatus({kind:'progress',message:'Please review this information: '+('longunbrokentext'.repeat(90))}));
  const afterLeft=await panels.nth(0).boundingBox();const afterRight=await panels.nth(1).boundingBox();
  assert.ok(Math.abs(afterLeft.width-beforeLeft.width)<1);assert.ok(Math.abs(afterRight.width-beforeRight.width)<1);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
 }finally{await page.close()}
});
test('smaller window stacks panels',async()=>{
 const page=await pageAt(800);try {const p=page.locator('.grid > .panel'),a=await p.nth(0).boundingBox(),b=await p.nth(1).boundingBox();assert.ok(b.y>=a.y+a.height);}finally{await page.close()}
});
test('technical progress is hidden but action and error messages stay visible',async()=>{
 const page=await pageAt(1200);try{
  await page.evaluate(()=>window.sendStatus({kind:'progress',message:'Navigation checkpoint: portal_economic_transactions_gate. Local structure file: C:\\Users\\Example\\file.json'}));
  assert.doesNotMatch(await page.locator('#statusHistory').innerText(),/Navigation checkpoint|C:\\/);
  const instruction='In the FBR window, select only Income from Business and choose Yes (Resident). Then choose Continue filing here. Do not submit the return.';
  await page.evaluate(message=>window.sendStatus({kind:'progress',message}),instruction);
  assert.equal(await page.locator('#statusCard').innerText(),instruction);
  await page.evaluate(()=>window.sendStatus({kind:'error',message:'Could not open the return. Try again.'}));
  assert.match(await page.locator('#statusCard').innerText(),/Could not open the return/);
 }finally{await page.close()}
});

test('support export becomes available after FBR sign-in screen is detected',async()=>{
 const page=await pageAt(1200);try {
  const button=page.locator('#exportInspectionButton');assert.equal(await button.isDisabled(),true);
  await page.evaluate(()=>window.sendStatus({kind:'progress',message:'FBR sign-in screen detected. Complete the sign-in.'}));
  assert.equal(await button.isEnabled(),true);
 }finally{await page.close()}
});
