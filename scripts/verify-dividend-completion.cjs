"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const {buildFbrHandoffRoute}=require("../tr-filing-agent/fbr-handoff-route");
const {checkDividendCompletion}=require("../tr-filing-agent/iris-dividend-entry");
const route={active:true,agentFields:[{values:[{},{}]}],wealth:{finalTaxIncome:{expected:100000}}};
function fixture(){return {saveOutcome:{clicked:true},censusAfterSave:{complete:true,views:[{key:"116 - Wealth Statement > Reconciliation of Net Assets",rows:[{code:"7033",cells:[{value:"100000"}]},{code:"703000",cells:[{value:"0"}]}]}]},results:[0,1].map(columnIndex=>({censusView:"Other Sources > Tax Deductions",columnIndex})),census:{compareTypedEntries:()=>[{status:"match"},{status:"match"}],collectTotals:()=>({7033:"100000",703000:"0"}),parseIrisAmount:Number}};}
test("Dividend handoff identity is additive and Capital Gains resolves cleanly",()=>{
 assert.deepEqual(buildFbrHandoffRoute(["dividend"]),{id:"dividend",label:"Dividend",incomeSources:["dividend"]});
 assert.equal(buildFbrHandoffRoute(["services","pension","business","salary"]).id,"salary_business_pension_services");
 assert.deepEqual(buildFbrHandoffRoute(["capital_gains"]),{id:"capital_gains",label:"Capital Gains",incomeSources:["capital_gains"]});
 assert.equal(buildFbrHandoffRoute(["unknown_source"]).id,"unscoped");
});
test("Dividend completion requires Save, every cell and fresh Wealth proof",()=>{
 assert.equal(checkDividendCompletion(route,fixture()).ok,true);
 for(const mutate of [f=>f.saveOutcome.clicked=false,f=>f.saveOutcome.dialog={closed:false},f=>f.censusAfterSave.complete=false,f=>f.results.pop(),f=>f.census.compareTypedEntries=()=>[{status:"match"},{status:"not_seen"}],f=>f.censusAfterSave.views[0].rows[0].cells[0].value="85000",f=>f.censusAfterSave.views[0].rows[1].cells[0].value="1"]){const f=fixture();mutate(f);assert.equal(checkDividendCompletion(route,f).ok,false);}
});
test("§236Z bonus-shares and mixed completion require all Withholding Tax cells and 7033 (cash)/7034 (bonus)/703000 proof",()=>{
 const bonusOnlyRoute={
  active:true,
  agentFields:[],
  bonusSharesFields:[{values:[{},{}]}],
  wealth:{finalTaxIncome:{expected:0}},
  bonusSharesWealth:{finalTaxIncome:{expected:0},inflowAdjustment:{irisCode:"7034",description:"Bonus shares issued u/s 236Z",amount:50000}},
 };
 const bonusFixture=(val7033 = "")=>({
  saveOutcome:{clicked:true},
  censusAfterSave:{complete:true,views:[{key:"116 - Wealth Statement > Reconciliation of Net Assets",rows:[
   {code:"7033",cells:[{value:val7033,editable:true}]},
   {code:"7034",cells:[{value:"50,000",editable:false}]},
   {code:"7034",cells:[{value:"50,000",editable:true}]},
   {code:"703000",cells:[{value:"0",editable:false}]},
  ]}]},
  results:[0,1].map(columnIndex=>({censusView:"Tax Chargeable / Payments > Withholding Tax",columnIndex})),
  census:{compareTypedEntries:()=>[{status:"match"},{status:"match"}],parseIrisAmount:(v)=>Number(String(v).replace(/,/g,""))},
 });
 assert.equal(checkDividendCompletion(bonusOnlyRoute,bonusFixture("")).ok,true);
 assert.equal(checkDividendCompletion(bonusOnlyRoute,bonusFixture("0")).ok,true);
 assert.equal(checkDividendCompletion(bonusOnlyRoute,bonusFixture("1000")).ok,false);
 const badBonus=bonusFixture();badBonus.results.pop();
 assert.equal(checkDividendCompletion(bonusOnlyRoute,badBonus).ok,false);
 const bad7034=bonusFixture();bad7034.censusAfterSave.views[0].rows[1].cells[0].value="40,000";
 assert.equal(checkDividendCompletion(bonusOnlyRoute,bad7034).ok,false);

 const mixedRoute={
  active:true,
  agentFields:[{values:[{},{}]}],
  bonusSharesFields:[{values:[{},{}]}],
  wealth:{finalTaxIncome:{expected:100000}},
  bonusSharesWealth:{finalTaxIncome:{expected:100000},inflowAdjustment:{irisCode:"7034",description:"Bonus shares issued u/s 236Z",amount:50000}},
 };
 const mixedFixture=()=>({
  saveOutcome:{clicked:true},
  censusAfterSave:{complete:true,views:[{key:"116 - Wealth Statement > Reconciliation of Net Assets",rows:[
   {code:"7033",cells:[{value:"100,000",editable:true}]},
   {code:"7034",cells:[{value:"50,000",editable:false}]},
   {code:"7034",cells:[{value:"50,000",editable:true}]},
   {code:"703000",cells:[{value:"0",editable:false}]},
  ]}]},
  results:[
   {censusView:"Other Sources > Tax Deductions",columnIndex:0},
   {censusView:"Other Sources > Tax Deductions",columnIndex:1},
   {censusView:"Tax Chargeable / Payments > Withholding Tax",columnIndex:0},
   {censusView:"Tax Chargeable / Payments > Withholding Tax",columnIndex:1},
  ],
  census:{compareTypedEntries:()=>[{status:"match"},{status:"match"},{status:"match"},{status:"match"}],parseIrisAmount:(v)=>Number(String(v).replace(/,/g,""))},
 });
 assert.equal(checkDividendCompletion(mixedRoute,mixedFixture()).ok,true);
 const missingWht=mixedFixture();missingWht.results.pop();
 assert.equal(checkDividendCompletion(mixedRoute,missingWht).ok,false);
 const missing7034Summary=mixedFixture();missing7034Summary.censusAfterSave.views[0].rows[1].cells[0].value="";
 assert.equal(checkDividendCompletion(mixedRoute,missing7034Summary).ok,false);
});
