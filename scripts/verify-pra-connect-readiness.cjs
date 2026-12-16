// Mocked UI and action tests only. No PRA, real browser or database access.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const {JSDOM}=require('jsdom');const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:'http://localhost'});global.window=dom.window;global.document=dom.window.document;global.navigator=dom.window.navigator;global.IS_REACT_ACT_ENVIRONMENT=true;
const React=require('react'),{act}=React,{createRoot}=require('react-dom/client');
function compile(file,mocks,jsx=false){const f=path.resolve(__dirname,'..',file),m=new Module(f,module);m.filename=f;m.paths=Module._nodeModulePaths(path.dirname(f));const orig=m.require.bind(m);m.require=id=>Object.hasOwn(mocks,id)?mocks[id]:orig(id);m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:jsx?ts.JsxEmit.ReactJSX:undefined}}).outputText,f);return m.exports;}
let snapshotCalls=[],snapshotResult={success:true,reviewedAt:'2026-12-01',snapshot:{secret:'must not be returned'},token:'do-not-return'};
const actions=compile('app/actions/sales-tax-pra-connect-readiness.ts',{'next-auth/next':{getServerSession:async()=>({user:{email:'session@example.invalid'}})},'@/lib/auth':{authOptions:{}},'@/app/actions/sales-tax-pra-review-snapshot':{getPraReviewSnapshotAction:async id=>{snapshotCalls.push(id);if(snapshotResult instanceof Error)throw snapshotResult;return snapshotResult;}}});
let queue=[];const ui=compile('components/tax/sales-tax/pra/pra-connect-readiness.tsx',{'@/app/actions/sales-tax-pra-connect-readiness':{getPraConnectReadinessAction:id=>new Promise(resolve=>queue.push({id,resolve}))}},true);
(async()=>{
  assert.deepEqual(await actions.getPraConnectReadinessAction('owned-draft'),{success:true,localSnapshotMarkedAt:'2026-12-01'});assert.deepEqual(snapshotCalls,['owned-draft']);
  snapshotResult={success:true,reviewedAt:null};assert.deepEqual(await actions.getPraConnectReadinessAction('owned-draft'),{success:true,localSnapshotMarkedAt:null});
  snapshotResult={success:false,error:'Draft not found.'};assert.deepEqual(await actions.getPraConnectReadinessAction('other'),{success:false,error:'Draft not found.'});
  snapshotResult=new Error('private server data');assert.deepEqual(await actions.getPraConnectReadinessAction('x'),{success:false,error:'Could not check the local review. Try again.'});
  const root=createRoot(document.getElementById('root'));await act(async()=>root.render(React.createElement(ui.PraConnectReadiness,{draftId:'old'})));assert.equal(queue.length,1);assert.match(document.body.textContent,/Checking local review/);
  await act(async()=>root.render(React.createElement(ui.PraConnectReadiness,{draftId:'new'})));assert.equal(queue.length,2);
  await act(async()=>queue[1].resolve({success:true,localSnapshotMarkedAt:null}));assert.match(document.body.textContent,/not marked for the current saved snapshot when checked/);
  await act(async()=>queue[0].resolve({success:true,localSnapshotMarkedAt:'stale'}));assert.doesNotMatch(document.body.textContent,/stale/);
  assert.match(document.body.textContent,/Unknown — not checked with PRA/g);assert.match(document.body.textContent,/does not contact PRA/);assert.match(document.body.textContent,/Not available in this phase/);
  await act(async()=>window.dispatchEvent(new window.Event('focus')));assert.equal(queue.length,3);assert.doesNotMatch(document.body.textContent,/not marked for the current saved snapshot when checked/);
  await act(async()=>queue[2].resolve({success:false,error:'Draft not found.'}));assert.match(document.body.textContent,/Draft not found/);
  await act(async()=>[...document.querySelectorAll('button')].find(b=>b.textContent==='Check local review again').click());assert.equal(queue.length,4);await act(async()=>queue[3].resolve({success:true,localSnapshotMarkedAt:'2026-12-01'}));assert.match(document.body.textContent,/marked at 2026-12-01 when checked/);
  await act(async()=>root.unmount());console.log('PRA Connect local readiness: action delegation/data minimization, stale responses, focus refresh, failures and separate unknown statuses PASS (mocks/jsdom).');
})().catch(e=>{console.error(e);process.exitCode=1});
