const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript'),{JSDOM}=require('jsdom');
const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:'http://localhost'});global.window=dom.window;global.document=dom.window.document;global.navigator=dom.window.navigator;global.IS_REACT_ACT_ENVIRONMENT=true;
const React=require('react'),{act}=React,{createRoot}=require('react-dom/client'),rootDir=path.resolve(__dirname,'..');
function load(rel,mocks={}){const f=path.join(rootDir,rel),m=new Module(f,module);m.filename=f;m.paths=Module._nodeModulePaths(path.dirname(f));const base=m.require.bind(m);m.require=id=>Object.hasOwn(mocks,id)?mocks[id]:base(id);m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX}}).outputText,f);return m.exports;}
const ledger=load('lib/sales-tax/pra/capital-ledger.ts');
const {supplierReview}=load('lib/sales-tax/pra/supplier-review.ts',{'./capital-ledger':ledger});
const invoice=(id,registration='1234567')=>({id,registration,number:id,month:'2026-01',date:'2026-01-01',name:'Synthetic',total:6000000n,payments:[]});
const payment=(amount,date='2026-06-30')=>({amount,date,month:'2026-06'});
const a=invoice('A'),b=invoice('B','123-4567');
a.payments=[payment(4000000n)];b.payments=[payment(1000000n)];
const read=(rows,end='2026-06-30')=>supplierReview(rows,end);
assert.equal(read([a,b]).suppliers[0].reviewLimit,false);
b.payments.push(payment(1n));
const report=read([a,b,invoice('C',''),invoice('D','')]);
assert.equal(report.suppliers.length,3);
assert.equal(report.suppliers[0].linked,'5000001');
assert.equal(report.suppliers[0].reviewLimit,true);
assert.equal(report.lines[0].timing,'Day 180');
assert.equal(read([a],'2026-07-01').lines[0].timing,'Over 180 days');
assert.equal(read([a],'2026-07-01').suppliers[0].linked,'0');
assert.equal(read([a],'2026-05-31').lines[0].open,'6000000');
assert.equal(read([a],'2026-05-31').lines[0].timing,'Within 30 days of day 180');
const late={...a,payments:[{amount:6000000n,date:'2026-07-01',month:'2026-07'}]};
assert.equal(read([late],'2026-07-31').lines[0].timing,'Payment after 180 days');
for(const d of ['','06/05/2026','2026-06-31','2026-05-30']){
  const line=read([{...a,payments:[payment(10n,d)]}]).lines[0];
  assert.equal(line.open,null);assert.equal(line.timing,'Check source');
}
assert.equal(read([{...a,total:null}]).lines[0].open,null);
const {PraSupplierReview}=load('components/tax/sales-tax/pra/pra-supplier-review.tsx',{'@/app/actions/sales-tax-pra-allocation':{praSupplierReviewAction:async()=>({success:true,report})}});
(async()=>{
  const root=createRoot(document.getElementById('root'));
  await act(async()=>root.render(React.createElement(PraSupplierReview,{draftId:'test',revision:1})));
  assert.match(document.body.textContent,/50,000.01/);
  assert.equal(document.querySelectorAll('details').length,3);
  const filter=document.querySelector('select');
  await act(async()=>{filter.value='limit';filter.dispatchEvent(new window.Event('change',{bubbles:true}));});
  assert.equal(document.querySelectorAll('details').length,1);
  await act(async()=>root.unmount());
  console.log('Supplier review boundary, date, grouping and UI checks passed.');
})().catch(e=>{console.error(e);process.exitCode=1});

const vector = require('../docs/pra-research-2026-12-21/gap-review/PRA_Regression_Tests_Corrected.json').find(t => t.test_id === 'PRA-090');
const bills = vector.inputs_rs.payments.map((amount,i)=>({
  ...invoice('bill'+i),utilityReview:'OTHER',payments:[{month:vector.tax_period,date:'2026-07-15',amount:BigInt(amount)*100n}]
}));
const July = rows=>read(rows,'2026-07-31');
assert.equal(July(bills).suppliers[0].thresholdBase,'5500000');
assert.equal(July(bills).suppliers[0].reviewLimit,true);
bills[2].utilityReview='MISSING';
const splitReview=July(bills);
assert.equal(splitReview.suppliers[0].reviewLimit,false);
assert.equal(splitReview.suppliers[0].thresholdBase,'4000000');
assert.equal(splitReview.suppliers[0].linked,'5500000');
assert.equal(splitReview.suppliers[0].utility,'1500000');
assert.match(splitReview.lines[2].checks.join(' '),/consumption/);
assert.equal(read(bills,'2026-07-14').suppliers[0].linked,'0');
assert.equal(July([{...bills[0],supplierAtl:'REPORTED_ACTIVE',bankReview:'REVIEWED',supplierDeposit:'REVIEWED'}]).lines[0].checks.length,0);
console.log('PRA-090 aggregate, utility separation and evidence flags passed.');
