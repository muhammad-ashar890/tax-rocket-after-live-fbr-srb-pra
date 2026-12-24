const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript'),{JSDOM}=require('jsdom');
const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:'http://localhost'});global.window=dom.window;global.document=dom.window.document;global.navigator=dom.window.navigator;global.IS_REACT_ACT_ENVIRONMENT=true;
const React=require('react'),{act}=React,{createRoot}=require('react-dom/client'),rootDir=path.resolve(__dirname,'..');
function load(rel,mocks={}){const f=path.join(rootDir,rel),m=new Module(f,module);m.filename=f;m.paths=Module._nodeModulePaths(path.dirname(f));const base=m.require.bind(m);m.require=id=>Object.hasOwn(mocks,id)?mocks[id]:base(id);m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX}}).outputText,f);return m.exports;}
window.HTMLDialogElement.prototype.showModal=function(){this.open=true};
window.HTMLDialogElement.prototype.close=function(){this.open=false};
const invoices=['2026-11','2026-10'].map((month,i)=>({id:String(i),number:'Invoice '+i,month,party:'Test',available:'6000',total:'6000',assigned:'0'}));
let sent,closed;
const {PraPaymentSplit}=load('components/tax/sales-tax/pra/pra-payment-split.tsx',{'@/app/actions/sales-tax-pra-allocation':{praAllocationAction:async(d,t,edit)=>{
  if(edit){sent=edit;return {success:true,saved:true}}
  return {success:true,saved:false,token:'current',debit:'10000',invoices,detached:0}
}}});
const root=createRoot(document.getElementById('root'));
const fill=async(i,v)=>act(async()=>{const el=document.querySelectorAll('input')[i];Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set.call(el,v);el.dispatchEvent(new window.Event('input',{bubbles:true}));});
(async()=>{
  await act(async()=>root.render(React.createElement(PraPaymentSplit,{evidence:[],draftId:'d',row:{id:'p',date:'2026-11-02',description:'test'},close:(note,n)=>closed=n,dirty:()=>{},busy:()=>{}})));
  const save=document.querySelectorAll('button')[1];
  assert.ok(save.disabled);
  await fill(1,'60.01');assert.ok(save.disabled);
  await fill(1,'60');await fill(2,'40.01');assert.ok(save.disabled);
  await fill(2,'40');assert.equal(save.disabled,false);
  await fill(0,'2026-10');assert.equal(document.querySelectorAll('input').length,2);
  assert.match(document.body.textContent,/Unallocated Rs 0.00/);
  await act(async()=>save.click());assert.equal(sent.items.length,2);assert.equal(closed,2);
  await act(async()=>root.unmount());console.log('PRA payment split UI passed');
})().catch(e=>{console.error(e);process.exitCode=1});
