const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript'),{JSDOM}=require('jsdom');
const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:'http://localhost'});global.window=dom.window;global.document=dom.window.document;global.navigator=dom.window.navigator;global.IS_REACT_ACT_ENVIRONMENT=true;
const React=require('react'),{act}=React,{createRoot}=require('react-dom/client'),rootDir=path.resolve(__dirname,'..');
function load(rel,mocks={}){const f=path.join(rootDir,rel),m=new Module(f,module);m.filename=f;m.paths=Module._nodeModulePaths(path.dirname(f));const base=m.require.bind(m);m.require=id=>Object.hasOwn(mocks,id)?mocks[id]:base(id);m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX}}).outputText,f);return m.exports;}

const request={draftId:'draft',fingerprint:'abc',decisions:{p:{purchaseUse:'eligible-assumed'}},cap:'no-cap-assumed'};
const entry={id:'v1',payable:'12,000.00',excessInput:'0.00',savedAt:new Date().toISOString(),approvedAt:null,cap:request.cap};
const state={success:true,entries:[],current:false,choices:null};
const commands=[];
async function praEstimateAction(id,cmd){
  assert.equal(id,'draft');
  commands.push(cmd.kind);
  if(cmd.kind==='save') Object.assign(state,{entries:[entry],current:true,choices:request});
  if(cmd.kind==='approve'){
    assert.equal(cmd.confirmed,true);
    assert.equal(cmd.id,entry.id);
    entry.approvedAt=new Date().toISOString();
  }
  return structuredClone(state);
}
const {PraEstimateHistory}=load('components/tax/sales-tax/pra/pra-estimate-history.tsx',{
  '@/app/actions/sales-tax-pra-calculation':{praEstimateAction}
});
const root=createRoot(document.getElementById('root'));
let restored=null;
const props={draftId:'draft',monthly:request,onBusyChange:()=>{},onRestore:value=>restored=value};
const render=monthly=>act(async()=>root.render(React.createElement(PraEstimateHistory,{...props,monthly})));
const find=label=>Array.from(document.querySelectorAll('button')).find(b=>b.textContent===label);
const click=label=>act(async()=>find(label).click());
(async()=>{
  await render(request);
  await click('Save this estimate');
  assert.equal(find('Approve estimate').disabled,true);
  await act(async()=>document.querySelector('input').click());
  await click('Approve estimate');
  assert.match(document.body.textContent,/approved locally/);
  assert.deepEqual(commands,['read','save','approve']);
  await render(null);
  await click('Review saved calculation');
  assert.deepEqual(restored,request);
  Object.assign(state,{current:false,choices:null});
  await click('Refresh');
  assert.match(document.body.textContent,/Records changed/);
  assert.equal(find('Review saved calculation'),undefined);
  assert.equal(find('Approve estimate'),undefined);
  await act(async()=>root.unmount());
  console.log('PRA estimate history save, confirm, restore and stale state passed (mocked actions).');
})().catch(e=>{console.error(e);process.exitCode=1});
