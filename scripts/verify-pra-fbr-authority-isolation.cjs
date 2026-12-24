const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const root=path.resolve(__dirname,'..');
function load(rel,mocks){const f=path.join(root,rel),m=new Module(f,module);m.filename=f;m.paths=Module._nodeModulePaths(path.dirname(f));const base=m.require.bind(m);m.require=id=>Object.hasOwn(mocks,id)?mocks[id]:base(id);m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);return m.exports;}
(async()=>{
  // Run actual loader against a DB mock that intentionally ignores the where
  // clause: both query scoping and the independent post-read check matter.
  let seen, record;const loaderMocks={'@/lib/prisma':{prisma:{salesTaxFiling:{findFirst:async q=>{seen=q;return record}}}},'@/lib/money':{},'./analyze-uploads':{},'./dates':{},'./bank-reconcile':{},'./estimate':{},'./fbr-portal-map':{},'./figures':{},'./manual-invoices':{}};
  const {loadSalesTaxFbrContext:ctx}=load('lib/sales-tax/fbr-server-loader.ts',loaderMocks);
  for(const authority of ['PRA','SRB','KPRA','BRA','',null]) {record={authority,business:{},uploads:[]};assert.equal(await ctx('owner-a','filing-1'),null);assert.deepEqual(seen.where,{id:'filing-1',userId:'owner-a',authority:'FBR'});}
  record=null;assert.equal(await ctx('owner-a','missing'),null);
  record={authority:'FBR',business:{registrationNo:''},periodYear:2026,periodMonth:1,uploads:{find(){throw new Error('FBR_PATH_REACHED')}}};
  await assert.rejects(()=>ctx('owner-a','fbr-1'),/FBR_PATH_REACHED/);
  // Run actual session route with mocked auth and persistence. No token may be
  // registered, no device or audit written, and no other authority loader called.
  let authority='PRA', owner='owner-a', signedIn=true, fbrCalls=0,srbCalls=0,writes=0;
  const prisma={user:{findUnique:async()=>signedIn?{id:'owner-a',cnic:null,ntn:null}:null},salesTaxFiling:{findFirst:async q=>q.where.userId===owner?{id:'filing-1',authority}:null},trustedDevice:{findUnique:async()=>null,upsert:async()=>{writes++;throw Error('unexpected')}},taxAuditEvent:{create:async()=>{writes++;throw Error('unexpected')}}};
  const mocks={'next/server':{NextResponse:{json:(data,opts={})=>({data,status:opts.status||200})}},'next-auth/next':{getServerSession:async()=>signedIn?{user:{email:'owner@example.invalid'}}:null},'@/lib/feature-flags':{SALES_TAX_ENABLED:true},'@/lib/auth':{authOptions:{}},'@/lib/prisma':{prisma},'@/lib/sales-tax/profile':{},'@/lib/sales-tax/fbr-server-loader':{loadSalesTaxFbrContext:async()=>{fbrCalls++;return null}},'@/lib/sales-tax/srb/server-loader':{loadSalesTaxSrbContext:async()=>{srbCalls++;return null}},'@/lib/tax/connect-nonce':{issueConnectNonce:()=>{writes++;throw Error('unexpected nonce')}},'@/lib/tax/fbr-desktop':{generateLaunchToken:()=> 'synthetic',generatePartitionKey:()=> 'synthetic',hashToken:()=> 'hash'}};
  const route=load('app/api/fbr-connect/desktop/session/route.ts',mocks);const request={json:async()=>({salesTaxFilingId:'filing-1'})};
  for(authority of ['PRA','KPRA','BRA','',null]){const r=await route.POST(request);assert.equal(r.status,400);assert.match(r.data.error,/not supported/);assert.equal(fbrCalls,0);assert.equal(srbCalls,0);assert.equal(writes,0)}
  authority='SRB';assert.equal((await route.POST(request)).status,404);assert.equal(srbCalls,1);assert.equal(fbrCalls,0);
  authority='FBR';assert.equal((await route.POST(request)).status,404);assert.equal(fbrCalls,1);assert.equal(srbCalls,1);
  owner='owner-b';authority='PRA';assert.equal((await route.POST(request)).status,404);assert.equal(fbrCalls,1);assert.equal(writes,0);
  signedIn=false;assert.equal((await route.POST(request)).status,401);assert.equal(writes,0);
  console.log('PRA/FBR authority isolation: actual loader and session route mock tests pass; no database or live portal.');
})().catch(e=>{console.error(e);process.exitCode=1});
