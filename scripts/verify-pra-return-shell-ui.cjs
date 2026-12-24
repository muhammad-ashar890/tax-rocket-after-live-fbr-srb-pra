// Standalone PRA shell test with mocked actions/components, not full browser E2E.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const {JSDOM}=require('jsdom');const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:'http://localhost'});global.window=dom.window;global.document=dom.window.document;global.navigator=dom.window.navigator;global.IS_REACT_ACT_ENVIRONMENT=true;window.navigation=new window.EventTarget();Object.defineProperty(document,'visibilityState',{value:'visible',configurable:true});
const React=require('react'),{act}=React,{createRoot}=require('react-dom/client');const rootDir=path.resolve(__dirname,'..');
let confirmAnswers=[],marks=0,reviewTokens=[],directions=[],lastRail=[],dirtyFn,busyFn,capitalBusyFn,embeddedProps,conditionalProps,summaryMounts=0,deferred=false,pending=[],loadCalls=0,reviewBusyFn,setManual,setInvoice,setBank;window.confirm=()=>confirmAnswers.shift()??true;
const draft={id:'d1',businessName:'Legacy business',registrationNo:'12345678',branchBusinessId:null,serviceDescription:null,periodStart:'2024-02-01',periodEnd:'2024-02-29',reviewedAt:null,evidence:[],statements:[]};
const actions={getPraPreparationDraftAction:async(id)=>(loadCalls++,deferred?new Promise(resolve=>pending.push({id,resolve})):({success:true,draft:{...draft},stateToken:'tok-shell-1'})),markPraPreparationReviewedAction:async(id,stateToken)=>{marks++;reviewTokens.push(stateToken);draft.reviewedAt='2024-02-29';return {success:true,reviewedAt:draft.reviewedAt}},savePraPreparationDraftAction:async(input)=>{draft.branchBusinessId=input.branchBusinessId;draft.serviceDescription=input.serviceDescription;draft.reviewedAt=null;return{success:true,draftId:'d1'}}};
const component=(text)=>(()=>React.createElement('div',null,text));
// Load the real history guard so this shell test exercises the same code the
// browser does instead of a stub that could silently drift from it.
const guardFile=path.join(rootDir,'lib/sales-tax/pra/navigation-guard.ts'),guardModule=new Module(guardFile,module);guardModule.filename=guardFile;guardModule.paths=Module._nodeModulePaths(path.dirname(guardFile));guardModule._compile(ts.transpileModule(fs.readFileSync(guardFile,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText,guardFile);
const stepsFile=path.join(rootDir,'components/tax/sales-tax/pra/pra-wizard-steps.ts'),stepsModule=new Module(stepsFile,module);stepsModule.filename=stepsFile;stepsModule.paths=Module._nodeModulePaths(path.dirname(stepsFile));stepsModule._compile(ts.transpileModule(fs.readFileSync(stepsFile,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,stepsFile);
const records = ["SALES","PURCHASE"].map(direction=>({kind:"INVOICE",data:{direction,number:direction,date:"2024-02-09",value:"100",tax:"0"}}));
const snapshot = {workpapers:records,statements:[{}],rows:[],capital:[]};
let warnings=[], savedCurrent=true;
const replacements={
 '@/app/actions/sales-tax-pra-review-snapshot':{getPraReviewSnapshotAction:async()=>({success:true,snapshot,reviewedAt:draft.reviewedAt})},
 '@/app/actions/sales-tax-pra-calculation':{praEstimateAction:async()=>({success:true,current:savedCurrent,advanced:[]})},
 '@/lib/sales-tax/pra/workpaper-summary':{summarizePraWorkpapers:()=>({warnings})},
 './pra-wizard-steps':stepsModule.exports,
 '@/lib/sales-tax/pra/navigation-guard':guardModule.exports,
 'next/link':{__esModule:true,default:({children,href,onClick})=>React.createElement('a',{href,onClick},children)},
 '@/app/actions/sales-tax-pra-preparation':actions,
 '@/components/tax/filing/wizard-shell-layout':{WizardShellLayout:({children,railItems,onRailItemClick})=>{lastRail=railItems;return React.createElement('div',null,React.createElement('nav',null,railItems.map((item,i)=>React.createElement('button',{key:i,onClick:()=>onRailItemClick(i)},item.label))),children)}},
 '@/components/tax/taxrocket-logo':{TaxRocketLogo:()=>null},'@/components/tax/wizard-ui':{StepHeading:({title})=>React.createElement('h2',null,title)},
 '@/components/ui/button':{Button:({children,asChild,...p})=>asChild?children:React.createElement('button',p,children)},
 '@/lib/sales-tax/profile':{formatPeriod:()=> 'February 2024'}, '@/lib/sales-tax/pra/return-link':{praMonthBounds:()=>({start:'2024-02-01',end:'2024-02-29'})},
 './pra-manual-workpapers':{PraManualWorkpapers:({invoiceDirection,onDirtyChange,onBusyChange})=>{directions.push(invoiceDirection);dirtyFn=onDirtyChange;busyFn=onBusyChange;const [value,setValue]=React.useState('');setInvoice=setValue;return React.createElement('p',null,`invoice ${invoiceDirection}`,React.createElement('input',{'data-test':'invoice-local',value,readOnly:true}))}},
 './pra-preparation-workspace':{PraPreparationWorkspace:(props)=>{embeddedProps=props;const [value,setValue]=React.useState('');setBank=setValue;return React.createElement('p',null,'embedded bank evidence',React.createElement('input',{'data-test':'bank-local',value,readOnly:true}))}},
 './pra-review-snapshot':{PraReviewSnapshotPanel:({onBusyChange})=>{reviewBusyFn=onBusyChange;return React.createElement('div',null,'snapshot review')}}, './pra-conditional-cases':{PraConditionalCases:(props)=>{conditionalProps=props;return React.createElement('p',null,'conditional withholding')}}, './pra-workpaper-summary':{PraWorkpaperSummary:()=>{React.useEffect(()=>{summaryMounts++},[]);return React.createElement('p',null,'workpaper checks')}},'./pra-capital-ledger':{PraCapitalLedger:({onBusyChange})=>{capitalBusyFn=onBusyChange;return React.createElement('p',null,'capital ledger')}},
 './pra-connect-step':{PraConnectStep:({draftId,periodLabel})=>React.createElement('p',null,`PRA Connect card ${draftId} ${periodLabel}`)}, './pra-connect-readiness':{PraConnectReadiness:component('local connect readiness')}, './pra-estimate-history':{PraEstimateHistory:component('estimate history')}, './pra-phase3-working':{PraPhase3Working:component('ordinary working')}, './pra-recorded-figures':{PraRecordedFigures:component('recorded figures')}, './pra-draft-calculation':{PraDraftCalculation:component('draft calculation')},'./pra-manual-calculation':{PraManualCalculation:()=>{const [value,setValue]=React.useState('');setManual=setValue;return React.createElement('div',null,'manual calculation',React.createElement('input',{'data-test':'scenario',value,readOnly:true}))}},'./pra-scenario-tools':{PraScenarioTools:component('scenarios')},'./pra-research-guidance':{PraResearchGuidance:component('guidance')},'./pra-manual-handoff':{PraManualHandoff:component('manual handoff')},
};
const file=path.join(rootDir,'components/tax/sales-tax/pra/pra-return-flow.tsx'),m=new Module(file,module);m.filename=file;m.paths=Module._nodeModulePaths(path.dirname(file));const orig=m.require.bind(m);m.require=id=>Object.hasOwn(replacements,id)?replacements[id]:orig(id);m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,file);
const {PraReturnFlow}=m.exports;const nav=(name)=>[...document.querySelectorAll('nav button')].find(x=>x.textContent===name); const btn=(name)=>[...document.querySelectorAll('button')].find(x=>x.textContent===name);
(async()=>{const root=createRoot(document.getElementById('root'));await act(async()=>root.render(React.createElement(PraReturnFlow,{todayIso:'2024-03-01',data:{filingId:'f1',draftId:'d1',businessId:'b1',businessName:'Business',registrationNo:'12345678',year:2024,month:2,status:'DRAFT'}})));
assert.match(document.body.textContent,/invoice SALES/);assert.match(document.body.textContent,/conditional withholding/,'optional withholding appears with sales invoices');assert.doesNotMatch(document.body.textContent,/PRA preparation workspace/);
assert.deepEqual(lastRail.slice(0,4).map(item=>item.completed),[true,true,true,true],'step 5 restores checkmarks for the prior four setup steps');assert.equal(lastRail[0].canNavigate,true);assert.equal(lastRail[4].completed,false,'current step is not checked');assert.equal(lastRail[5].completed,false,'unvisited next step is not checked');assert.match(document.body.textContent,/Calculate monthly tax in Your figures/i);
await act(async()=>setInvoice('selected-file'));const initialLoads=loadCalls;await act(async()=>window.dispatchEvent(new window.Event('focus')));assert.equal(loadCalls,initialLoads,'focus must not unmount an open invoice editor or selected file');assert.equal(document.querySelector('[data-test=invoice-local]').value,'selected-file');
const outside=document.createElement('a');outside.href='/other';outside.textContent='Other app area';document.body.appendChild(outside);
// Each editor's dirty and busy flags are independent: one editor reporting
// false must never hide a pending edit or operation in the other.
await act(async()=>{dirtyFn(true);conditionalProps.onDirtyChange(true);dirtyFn(false)});confirmAnswers=[false];await act(async()=>nav('Purchase invoices').click());assert.match(document.body.textContent,/invoice SALES/,'withholding dirty remains after invoice becomes clean');
await act(async()=>{conditionalProps.onDirtyChange(false);dirtyFn(true);conditionalProps.onDirtyChange(false)});confirmAnswers=[false];await act(async()=>nav('Purchase invoices').click());assert.match(document.body.textContent,/invoice SALES/,'invoice dirty remains after withholding becomes clean');await act(async()=>dirtyFn(false));
await act(async()=>{busyFn(true);conditionalProps.onBusyChange(true);busyFn(false)});await act(async()=>nav('Purchase invoices').click());assert.match(document.body.textContent,/invoice SALES/,'withholding in flight remains after invoice operation ends');await act(async()=>conditionalProps.onBusyChange(false));
await act(async()=>{conditionalProps.onBusyChange(true);busyFn(true);conditionalProps.onBusyChange(false)});await act(async()=>nav('Purchase invoices').click());assert.match(document.body.textContent,/invoice SALES/,'invoice in flight remains after withholding operation ends');await act(async()=>busyFn(false));
records[0].data.tax="";
await act(async()=>btn("Continue").click());
assert.match(document.body.textContent,/Complete the invoice number, date, value and tax/);
records[0].data.tax="0";
await act(async()=>conditionalProps.onChanged());
await act(async()=>busyFn(true));const busyLink=new window.MouseEvent('click',{bubbles:true,cancelable:true,button:0});outside.dispatchEvent(busyLink);assert.equal(busyLink.defaultPrevented,true,'in-flight action blocks app link outside shell');await act(async()=>nav('Purchase invoices').click());assert.match(document.body.textContent,/invoice SALES/);await act(async()=>busyFn(false));
await act(async()=>dirtyFn(true));confirmAnswers=[false];const dirtyLink=new window.MouseEvent('click',{bubbles:true,cancelable:true,button:0});outside.dispatchEvent(dirtyLink);assert.equal(dirtyLink.defaultPrevented,true,'unsaved work blocks rejected app navigation');confirmAnswers=[false];await act(async()=>nav('Purchase invoices').click());assert.match(document.body.textContent,/invoice SALES/);
await act(async()=>dirtyFn(false));await act(async()=>nav('Purchase invoices').click());assert.match(document.body.textContent,/invoice PURCHASE/);const purchaseLoads=loadCalls;await act(async()=>window.dispatchEvent(new window.Event('pageshow')));assert.equal(loadCalls,purchaseLoads,'purchase editor is not auto-unmounted');
assert.equal(lastRail[4].canNavigate,true,'visited sales remains navigable');assert.equal(lastRail[4].completed,true,'visited sales checkmark represents navigation only');assert.equal(lastRail[5].completed,false,'current purchase step is not checked');
await act(async()=>nav('Check problems').click());assert.match(document.body.textContent,/workpaper checks/);assert.doesNotMatch(document.body.textContent,/conditional withholding/,'withholding editor is not duplicated on checks');assert.ok(summaryMounts>0,'checks mount after sales changes and load the saved summary');const checkLoads=loadCalls;await act(async()=>document.dispatchEvent(new window.Event('visibilitychange')));assert.equal(loadCalls,checkLoads,'checks editor is not auto-unmounted');await act(async()=>btn('Go to sales invoices').click());assert.match(document.body.textContent,/invoice SALES/);assert.match(document.body.textContent,/conditional withholding/);await act(async()=>conditionalProps.onDirtyChange(true));confirmAnswers=[false];await act(async()=>nav('Check problems').click());assert.match(document.body.textContent,/invoice SALES/,'unsaved withholding blocks navigation when discard is declined');await act(async()=>conditionalProps.onDirtyChange(false));await act(async()=>nav('Purchase invoices').click());await act(async()=>nav('Check problems').click());await act(async()=>btn('Go to purchase invoices').click());assert.match(document.body.textContent,/invoice PURCHASE/);
await act(async()=>nav('Check problems').click());await act(async()=>nav('Bank Intelligence').click());assert.match(document.body.textContent,/embedded bank evidence/);assert.equal(embeddedProps.embedded,true);assert.equal(embeddedProps.initialDraftId,'d1');await act(async()=>nav('Purchase invoices').click());
const removedPurchase = records.pop();
await act(async()=>btn('Continue').click());
assert.match(document.body.textContent,/Confirm there are no purchase invoices/);
assert.ok(lastRail.slice(5).every(item=>!item.completed),'deleting the only purchase must leave all dependent steps unchecked');
await act(async()=>nav('Bank Intelligence').click());
assert.match(document.body.textContent,/invoice PURCHASE/,'bank shortcut cannot bypass the incomplete purchase step');
records.push(removedPurchase);
await act(async()=>nav('Bank Intelligence').click());
assert.match(document.body.textContent,/embedded bank evidence/,'visited bank step opens directly after revalidation');
await act(async()=>setBank('temporary-bank-selection'));const bankLoads=loadCalls;await act(async()=>window.dispatchEvent(new window.Event('focus')));assert.equal(loadCalls,bankLoads,'bank workspace is not auto-unmounted');assert.equal(document.querySelector('[data-test=bank-local]').value,'temporary-bank-selection');
snapshot.rows=[{category:"UNREVIEWED"}];await act(async()=>btn("Continue").click());assert.match(document.body.textContent,/categorize 1 bank transaction/);
snapshot.rows=[];snapshot.statements=[];await act(async()=>btn("Continue").click());assert.match(document.body.textContent,/Upload a bank statement or confirm/);
await act(async()=>document.querySelector('input[type=checkbox]').click());
await act(async()=>nav('Your figures').click());assert.match(document.body.textContent,/recorded figures/);assert.match(document.body.textContent,/ordinary working/);assert.match(document.body.textContent,/capital ledger/);assert.match(document.body.textContent,/draft calculation/);
await act(async()=>setManual('123.45'));const figureLoads=loadCalls;await act(async()=>window.dispatchEvent(new window.Event('pageshow')));assert.equal(loadCalls,figureLoads,'pageshow must not discard temporary figure inputs');assert.equal(document.querySelector('[data-test=scenario]').value,'123.45');
assert.match(document.body.textContent,/ordinary working/);assert.doesNotMatch(document.querySelector("details").textContent,/ordinary working/);assert.equal([...document.querySelectorAll('details')].find(d=>d.querySelector('summary')?.textContent.includes('Other calculation and research tools')).open,false,'existing scenario tools start collapsed');
await act(async()=>capitalBusyFn(true));confirmAnswers=[true];await act(async()=>nav('Review return').click());assert.match(document.body.textContent,/capital ledger/);await act(async()=>capitalBusyFn(false));
// A read-only visit has no edits to discard.
savedCurrent=false;await act(async()=>btn("Continue").click());assert.match(document.body.textContent,/Calculate the monthly or advanced/);
savedCurrent=true;confirmAnswers=[false];draft.reviewedAt='2024-02-29';await act(async()=>nav('Review return').click());assert.match(document.body.textContent,/snapshot review/);assert.equal(marks,0,'legacy marker action must not be used');
await act(async()=>reviewBusyFn(true));const heldLoads=loadCalls;await act(async()=>window.dispatchEvent(new window.Event('focus')));assert.equal(loadCalls,heldLoads,'focus must not unmount a pending child operation');await act(async()=>reviewBusyFn(false));await act(async()=>document.dispatchEvent(new window.Event('visibilitychange')));assert.equal(loadCalls,heldLoads+1,'safe review step must still refresh when tab becomes visible');assert.match(document.body.textContent,/snapshot review/);
draft.reviewedAt=null;await act(async()=>nav('PRA Connect').click());assert.match(document.body.textContent,/Mark local snapshot reviewed/);
draft.reviewedAt="2024-02-29";await act(async()=>nav('PRA Connect').click());assert.match(document.body.textContent,/PRA Connect card d1 February 2024/);assert.doesNotMatch(document.body.textContent,/manual handoff/);assert.doesNotMatch(document.body.textContent,/no saved record has changed since/i,'local marker must not claim no unseen changes');
await act(async()=>root.unmount());outside.remove();
// Reverse resolution of a previous draft request must not overwrite the new draft.
deferred=true;pending=[];const r2=createRoot(document.getElementById('root'));const data={filingId:'f1',draftId:'old',businessId:'b1',businessName:'Business',registrationNo:'12345678',year:2024,month:2,status:'DRAFT'};
await act(async()=>r2.render(React.createElement(PraReturnFlow,{todayIso:'2024-03-01',data})));assert.equal(pending.length,1);
await act(async()=>r2.render(React.createElement(PraReturnFlow,{todayIso:'2024-03-01',data:{...data,draftId:'new'}})));assert.equal(pending.length,2);
await act(async()=>pending[1].resolve({success:true,draft:{...draft,id:'new',businessName:'New draft'}}));
// Two clicks in the same synchronous turn cannot start two navigations/loads.
await act(async()=>{nav('Business details').click();nav('Review return').click()});assert.equal(pending.length,3);assert.equal(pending[2].id,'new');
await act(async()=>pending[2].resolve({success:true,draft:{...draft,id:'new',businessName:'New draft'}}));assert.match(document.body.textContent,/New draft/);assert.doesNotMatch(document.body.textContent,/Local checklist not marked/);
await act(async()=>pending[0].resolve({success:true,draft:{...draft,id:'old',businessName:'Old response'}}));assert.match(document.body.textContent,/New draft/);assert.doesNotMatch(document.body.textContent,/Old response/);await act(async()=>r2.unmount());
// No Navigation API (Firefox/Safari): the monthly shell must still open and
// protect unsaved work through the same-URL history sentinel, rather than
// refusing to render. Refusing would push owners back to the separate
// preparation workspace, which is what this merge removes.
deferred=false;pending=[];
delete window.navigation;
const sentinelUrls=[];let backs=0,confirms=0;
const realPush=window.history.pushState.bind(window.history),realConfirm=window.confirm;
window.history.pushState=(...args)=>{sentinelUrls.push(args[2]);return realPush(...args)};
// A real back() delivers its own popstate; mimic that so the guard's
// pass-through bookkeeping is exercised the way a browser would.
window.history.back=()=>{backs+=1;queueMicrotask(()=>window.dispatchEvent(new window.Event('popstate')))};
window.confirm=(...args)=>{confirms+=1;return realConfirm(...args)};
const r3=createRoot(document.getElementById('root'));
await act(async()=>r3.render(React.createElement(PraReturnFlow,{todayIso:'2024-03-01',data:{...data,draftId:'fallback'}})));
assert.match(document.body.textContent,/invoice SALES/,'browsers without the Navigation API must still open the monthly shell');
assert.doesNotMatch(document.body.textContent,/cannot safely protect unsaved PRA edits/,'the shell must no longer refuse those browsers');
assert.equal(sentinelUrls.length,1,'exactly one same-URL sentinel must be installed');
assert.equal(sentinelUrls[0],window.location.href,'the sentinel must not change the visible URL');
const pop=()=>act(async()=>{window.dispatchEvent(new window.Event('popstate'))});
// Clean state: a back press leaves normally, without a prompt.
await pop();assert.equal(backs,1,'a clean back press must complete the departure');assert.equal(confirms,0,'clean state must not prompt');
// Unsaved work: ask first, and cancelling keeps the owner on the route.
await act(async()=>dirtyFn(true));confirmAnswers=[false];
await pop();assert.equal(confirms,1,'unsaved work must ask before leaving');assert.equal(backs,1,'cancelling must not continue the traversal');assert.equal(sentinelUrls.length,2,'cancelling must restore the sentinel');assert.match(document.body.textContent,/invoice SALES/,'the unsaved form must still be on screen');
// In-flight work: blocked outright, with no choice offered.
await act(async()=>busyFn(true));confirmAnswers=[true];
await pop();assert.equal(confirms,1,'an in-flight operation must not offer to discard work');assert.equal(backs,1,'an in-flight operation must not leave');assert.equal(sentinelUrls.length,3);
await act(async()=>busyFn(false));
// Accepted discard: the departure completes.
confirmAnswers=[true];
await pop();assert.equal(confirms,2,'the owner must still be asked');assert.equal(backs,2,'an accepted discard must complete the traversal');
window.confirm=realConfirm;
await act(async()=>r3.unmount());
console.log('PRA return shell: guarded navigation, reverse-response race, review and Connect card delegation passed (jsdom/mocks, no real DB).');})().catch(e=>{console.error(e);process.exitCode=1});
