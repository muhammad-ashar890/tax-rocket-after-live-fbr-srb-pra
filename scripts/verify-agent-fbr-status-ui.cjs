// Offline renderer checks: no FBR connection, account, or filing is used.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const elements=new Map();
function element(id){
 if(!elements.has(id)) elements.set(id,{hidden:false,value:'',textContent:'',className:'',children:[],dataset:{},classList:{toggle(){}},addEventListener(){},appendChild(e){this.children.push(e);this.lastElementChild=e;},remove(){},get firstElementChild(){return this.children[0]}});
 return elements.get(id);
}
const agent={getLaunchState:async()=>({flow:'fbr'}),onLaunchState(){},onStatusUpdate(){}};
const context=vm.createContext({document:{getElementById:element,createElement:()=>({dataset:{}})},window:{taxRocketAgent:agent},console});
vm.runInContext(fs.readFileSync(path.join(root,'tr-filing-agent/renderer.js'),'utf8')+'\n;globalThis.check = {fbrProgressMessage, presentStatus, setStatus, setFlow: v => {launchState.flow = v}};',context);
const ui=context.check;
test('known technical progress and build tags are not shown for FBR',()=>{
 for(const text of ['Navigation checkpoint: portal_economic_transactions_gate. Local structure file: C:\\Users\\Example\\x.json','Main version; navigator version; openReturn=true','draft-tab: already_active.','[{"action":"economic-transactions-start","bounds":{}}]','Start Return Filing: not_interactable.']) assert.equal(ui.fbrProgressMessage('progress',text),null,text);
 const started=ui.fbrProgressMessage('success','Agent started — main version; navigator version. Both versions must match.');
 assert.equal(started,'Agent started.');assert.equal(ui.presentStatus(started).detail,undefined);
 assert.equal(ui.fbrProgressMessage('progress','Job claimed: tax_assisted_filing [build internal]'),'Preparing your filing...');
 assert.equal(ui.fbrProgressMessage('progress','economic-transactions-start: outside_visible_area; no click dispatched (attempt 5/10).'),'Checking your return...');
 assert.equal(ui.fbrProgressMessage('progress','Real FBR mode active for this filing.'),'Connected to FBR for this filing.');
 assert.equal(ui.fbrProgressMessage('progress','{"internal":"build"}'),null);
});
test('action instructions and errors are not hidden',()=>{
 const prompt='In the FBR window, select only Income from Business and choose Yes (Resident). Then choose Continue filing here. Do not submit the return.';
 assert.equal(ui.fbrProgressMessage('progress',prompt),prompt);
 assert.equal(ui.fbrProgressMessage('error','Navigation checkpoint: unexpected error'),'Navigation checkpoint: unexpected error');
 ui.setStatus('progress',prompt);assert.equal(element('statusCard').textContent,prompt);
});
test('other portal status events retain their previous behaviour',()=>{
 ui.setFlow('srb');const msg='Navigation checkpoint: portal_test';assert.equal(ui.fbrProgressMessage('progress',msg),msg);ui.setFlow('fbr');
});
test('layout columns are constrained and long content wraps',()=>{
 const css=fs.readFileSync(path.join(root,'tr-filing-agent/styles.css'),'utf8');
 assert.match(css,/grid-template-columns:\s*minmax\(0,\s*1\.1fr\)\s+minmax\(0,\s*0\.9fr\)/);
 assert.match(css,/\.panel\s*\{\s*min-width:\s*0/);
 assert.match(css,/\.status\s*\{\s*overflow-wrap:\s*anywhere/);
 assert.match(css,/@media\s*\(max-width:\s*900px\)[\s\S]*?grid-template-columns:\s*1fr/);
});
