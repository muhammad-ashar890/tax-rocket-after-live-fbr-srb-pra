const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const dir=path.resolve(__dirname,'..');function load(rel){const f=path.join(dir,rel),m=new Module(f,module);m.filename=f;m.paths=Module._nodeModulePaths(path.dirname(f));const base=m.require.bind(m);m.require=id=>id==='./scenario-tools'?load('lib/sales-tax/pra/scenario-tools.ts'):id==='./research-guidance'?load('lib/sales-tax/pra/research-guidance.ts'):base(id);m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);return m.exports;}
const {calculateDraftAssumptions:c,calculationRows}=load('lib/sales-tax/pra/draft-calculation.ts');
const row=(id,kind,data)=>({id,kind,data,evidenceId:null,revision:1,updatedAt:''}),items=[row('sale','INVOICE',{direction:'SALES',number:'s',tax:'100.01'}),row('purchase','INVOICE',{direction:'PURCHASE',number:'p',tax:'90'}),row('withheld','WITHHOLDING',{invoiceNumber:'s',withheld:'10'}),row('annex','ANNEXURE_NOTE',{})];
const choices={sale:{choice:'include',amount:'100.01'},purchase:{choice:'include',purchaseTreatment:'ordinary',purchaseUse:'taxable',amount:'90.00'},withheld:{choice:'include',withholdingBasis:'other-review',amount:'10.00'}};
const x=c(items,choices,'reference','2026-11-01','2026-11-30');assert.equal(x.ok,true);assert.equal(x.sales,'100.01');assert.equal(x.cap,'80.01');assert.equal(x.inputUsed,'80.01');assert.equal(x.afterCredits,'10.00');assert.equal(x.direction,'remaining');assert.equal(x.included,3);
const y=c(items,choices,'reference','2025-11-01','2025-11-30');assert.equal(y.cap,'90.01');assert.equal(y.inputUsed,'90.00');assert.equal(y.afterCredits,'0.01');
const z=c(items,choices,'none','2026-11-01','2026-11-30');assert.equal(z.cap,null);assert.equal(z.afterCredits,'0.01');
assert.equal(c(items,{},'none','2026-11-01','2026-11-30').ok,false);assert.equal(c([],{},'none','2026-11-01','2026-11-30').ok,false);
assert.equal(c(items,choices,'reference','2026-06-01','2026-07-30').ok,false);
assert.equal(c(items,{...choices,purchase:{choice:'include',purchaseTreatment:'ordinary',purchaseUse:'taxable',amount:'90.01'}},'none','2026-11-01','2026-11-30').ok,false);
assert.equal(c(items,{...choices,purchase:{choice:'include',purchaseTreatment:'ordinary',purchaseUse:'taxable',amount:''}},'none','2026-11-01','2026-11-30').ok,false);
assert.equal(c(items,{...choices,sale:{choice:'exclude'},purchase:{choice:'exclude'},withheld:{choice:'exclude'}},'none','2026-11-01','2026-11-30').ok,false);
const missing=[row('m','INVOICE',{direction:'PURCHASE',tax:''}),items[0]];assert.equal(c(missing,{m:{choice:'include',amount:'0'},sale:choices.sale},'none','2026-11-01','2026-11-30').ok,false);assert.equal(c(missing,{m:{choice:'exclude',amount:''},sale:choices.sale},'none','2026-11-01','2026-11-30').ok,true);
const excess=c(items,{...choices,sale:{choice:'include',amount:'1'}},'none','2026-11-01','2026-11-30');assert.equal(excess.direction,'excess');assert.equal(excess.afterCredits,'99.00');assert.equal(calculationRows(items).length,3);
const withAdjustments=c(items,choices,'none','2026-11-01','2026-11-30',{priorCredit:'3.25',priorCreditTreatment:'other',additions:'5.10',otherCredits:'1.20'});assert.equal(withAdjustments.afterCredits,'0.66');assert.equal(withAdjustments.priorCredit,'3.25');assert.equal(withAdjustments.additions,'5.10');
assert.equal(c(items,choices,'none','2026-11-01','2026-11-30',{priorCredit:'',priorCreditTreatment:'other',additions:'0',otherCredits:'0'}).ok,false);
const rateSale=row('r','INVOICE',{direction:'SALES',number:'r',value:'100',tax:'16'}), ratePurchase=row('p','INVOICE',{direction:'PURCHASE',number:'p',value:'50',tax:'8'});
let rateResult=c([rateSale,ratePurchase],{r:{choice:'include',rateMode:'assumed',assumedRate:'16',amount:''},p:{choice:'include',purchaseTreatment:'ordinary',purchaseUse:'taxable',rateMode:'assumed',assumedRate:'8',amount:''}},'none','2026-11-01','2026-11-30',{priorCredit:'1',priorCreditTreatment:'other',additions:'2',otherCredits:'3'});assert.equal(rateResult.sales,'16.00');assert.equal(rateResult.inputUsed,'4.00');assert.equal(rateResult.afterCredits,'10.00');
assert.equal(c([rateSale],{r:{choice:'include',rateMode:'assumed',assumedRate:'17',amount:''}},'none','2026-11-01','2026-11-30').ok,false);
assert.equal(c([rateSale],{r:{choice:'include',rateMode:'assumed',assumedRate:'100.01',amount:''}},'none','2026-11-01','2026-11-30').ok,false);
assert.equal(c([row('n','INVOICE',{direction:'SALES',tax:'10'})],{n:{choice:'include',rateMode:'assumed',assumedRate:'5',amount:''}},'none','2026-11-01','2026-11-30').ok,false);
const rounding=c([row('half','INVOICE',{direction:'SALES',value:'0.05',tax:'0.01'})],{half:{choice:'include',rateMode:'assumed',assumedRate:'10',amount:''}},'none','2026-11-01','2026-11-30');assert.equal(rounding.sales,'0.01');
const before=c(items,choices,'reference','2026-11-01','2026-11-30',{priorCredit:'10',priorCreditTreatment:'input',additions:'0',otherCredits:'0'});assert.equal(before.inputBeforeCap,'100.00');assert.equal(before.inputUsed,'80.01');assert.equal(before.afterCredits,'10.00');
const after=c(items,choices,'reference','2026-11-01','2026-11-30',{priorCredit:'10',priorCreditTreatment:'other',additions:'0',otherCredits:'0'});assert.equal(after.inputBeforeCap,'90.00');assert.equal(after.afterCredits,'0.00');assert.equal(after.direction,'balanced');
assert.match(c(items,choices,'none','2026-11-01','2026-11-30',{priorCredit:'0',priorCreditTreatment:'',additions:'0',otherCredits:'0'}).error,/Choose how/);
// Purchase/capital placement is explicitly selected, not inferred from the invoice.
const capSale=row('s','INVOICE',{direction:'SALES',value:'1000',tax:'160'}), capital=row('c','INVOICE',{direction:'PURCHASE',value:'1000',tax:'120'});
const capitalChoices={s:{choice:'include',amount:'160'},c:{choice:'include',amount:'10'}};
assert.match(c([capSale,capital],capitalChoices,'reference','2026-11-01','2026-11-30').error,/purchase credit treatment/);
const capitalBefore=c([capSale,capital],{...capitalChoices,c:{...capitalChoices.c,purchaseTreatment:'capital-before'}},'reference','2026-11-01','2026-11-30');assert.equal(capitalBefore.inputUsed,'10.00');assert.equal(capitalBefore.capitalAfterCap,'0.00');assert.equal(capitalBefore.afterCredits,'150.00');
const capitalAfter=c([capSale,capital],{...capitalChoices,c:{...capitalChoices.c,purchaseTreatment:'capital-after'}},'reference','2026-11-01','2026-11-30');assert.equal(capitalAfter.inputUsed,'0.00');assert.equal(capitalAfter.capitalAfterCap,'10.00');assert.equal(capitalAfter.afterCredits,'150.00');
const ordinary=row('o','INVOICE',{direction:'PURCHASE',tax:'120'});const mixed={s:{choice:'include',amount:'160'},o:{choice:'include',amount:'120',purchaseTreatment:'ordinary',purchaseUse:'taxable'},c:{choice:'include',amount:'20',purchaseTreatment:'capital-before'}};
assert.equal(c([capSale,ordinary,capital],mixed,'reference','2026-11-01','2026-11-30').afterCredits,'32.00');
assert.equal(c([capSale,ordinary,capital],{...mixed,c:{...mixed.c,purchaseTreatment:'capital-after'}},'reference','2026-11-01','2026-11-30').afterCredits,'20.00');
assert.match(c([capital],{c:{choice:'include',amount:'10',purchaseTreatment:'capital-after',rateMode:'assumed',assumedRate:'1'}},'none','2026-11-01','2026-11-30').error,/manually/);
assert.equal(c([capital],{c:{choice:'include',amount:'121',purchaseTreatment:'capital-after'}},'none','2026-11-01','2026-11-30').ok,false);
// Conservative safeguards are based on saved facts, not a portal verification.
const rejected=row('w','WITHHOLDING',{withheld:'10',taxShown:'16',verificationStatus:'REPORTED_REJECTED'});
assert.match(c([rejected],{w:{choice:'include',withholdingBasis:'other-review',amount:'10'}},'none','2026-11-01','2026-11-30').error,/recorded as rejected/);
assert.equal(c([rejected,items[0]],{w:{choice:'exclude',amount:''},sale:choices.sale},'none','2026-11-01','2026-11-30').ok,true);
const inconsistent=row('w','WITHHOLDING',{withheld:'10',taxShown:'9',verificationStatus:'UNKNOWN'});
assert.match(c([inconsistent],{w:{choice:'include',withholdingBasis:'other-review',amount:'10'}},'none','2026-11-01','2026-11-30').error,/exceeds/);
assert.equal(c([inconsistent],{w:{choice:'include',withholdingBasis:'other-review',amount:'9'}},'none','2026-11-01','2026-11-30').ok,true);
assert.equal(c([row('w','WITHHOLDING',{withheld:'10',taxShown:'',verificationStatus:'UNKNOWN'})],{w:{choice:'include',withholdingBasis:'other-review',amount:'10'}},'none','2026-11-01','2026-11-30').ok,true);
console.log('PRA selected workpaper arithmetic: record decisions, cap windows, missing source, exclusions, excess and boundaries passed.');

const useRow=row('use','INVOICE',{direction:'PURCHASE',value:'1000',tax:'100'}); const useDecision={choice:'include',purchaseTreatment:'ordinary',amount:'100'}; const use=(d)=>c([useRow],{use:d},'none','2026-11-01','2026-11-30');
assert.match(use(useDecision).error,/purchase use assumption/);
assert.equal(use({...useDecision,purchaseUse:'taxable'}).inputNotUsed,'100.00');
assert.equal(use({...useDecision,purchaseUse:'restricted'}).inputUsed,'0.00');
assert.equal(use({...useDecision,purchaseUse:'mixed',eligibleAmount:'33.33'}).inputNotUsed,'33.33');
assert.equal(use({...useDecision,purchaseUse:'mixed',eligibleAmount:'100.01'}).ok,false);
assert.equal(use({...useDecision,purchaseUse:'mixed',eligibleAmount:''}).ok,false);
assert.equal(use({...useDecision,purchaseUse:'mixed',eligibleAmount:'0'}).inputUsed,'0.00');
assert.equal(use({...useDecision,rateMode:'assumed',assumedRate:'5',purchaseUse:'mixed',eligibleAmount:'50.01'}).ok,false);
console.log('PRA ordinary purchase use selection, restricted zero and bounded mixed allocation passed.');

const wUnknown=row('w','WITHHOLDING',{withheld:'10',verificationStatus:'UNKNOWN'});
assert.match(c([wUnknown],{w:{choice:'include',amount:'10'}},'none','2026-11-01','2026-11-30').error,/review basis/);
assert.match(c([wUnknown],{w:{choice:'include',amount:'10',withholdingBasis:'verified-reported'}},'none','2026-11-01','2026-11-30').error,/not reported verified/);
assert.equal(c([wUnknown],{w:{choice:'include',amount:'10',withholdingBasis:'provisional'}},'none','2026-11-01','2026-11-30').withholding,'10.00');
assert.equal(c([{...wUnknown,data:{...wUnknown.data,verificationStatus:'REPORTED_VERIFIED'}}],{w:{choice:'include',amount:'10',withholdingBasis:'verified-reported'}},'none','2026-11-01','2026-11-30').ok,true);
assert.equal(x.inputNotUsed,'9.99'); assert.equal(z.inputNotUsed,'0.00');
console.log('PRA withholding basis and unused input scenario passed.');

// Review blockers are server-derived, conditional, and are not filing approval.
const codes = (r) => r.reviewBlockers.map((b) => b.code);
assert.deepEqual(codes(x), ['period-and-portal', 'input-evidence', 'withholding-credit']);
assert.deepEqual(codes(capitalBefore), ['period-and-portal', 'capital-order']);
assert.deepEqual(codes(capitalAfter), ['period-and-portal', 'capital-order']);
assert.ok(codes(withAdjustments).includes('manual-credits'));
assert.ok(!codes(z).includes('capital-order'));
const ledger=c([items[0]],{sale:choices.sale},'reference','2026-11-01','2026-11-30',undefined,[{amount:'1.00',capTreatment:'after'}]);
assert.equal(ledger.ok,true); assert.ok(codes(ledger).includes('capital-order'));
assert.equal(c([wUnknown],{w:{choice:'exclude'}},'none','2026-11-01','2026-11-30').ok,false);

{
// Replay financial amounts, not the legal classification of individual invoices.
const researchCases = require('../docs/pra-research-2026-12-21/gap-review/PRA_Regression_Tests_Corrected.json');
const differences = [];
const cents = value => Math.round(Number(String(value).replaceAll(',','')) * 100);
for (const sample of researchCases.slice(0,84)) {
  const input = sample.inputs_rs;
  const sale = String(input.output ?? input.output_tax);
  const ordinary = String(input.ordinary ?? input.ordinary_input ?? 0);
  const capital = String(input.capital ?? input.capital_instalment ?? 0);
  const wh = String(input.wh ?? input.withholding_credit ?? 0);
  const month = sample.tax_period;
  const [year,m] = month.split('-').map(Number);
  const end = new Date(Date.UTC(year,m,0)).toISOString().slice(0,10);
  const actual = c([
    row('s','INVOICE',{direction:'SALES',tax:sale}),
    row('p','INVOICE',{direction:'PURCHASE',tax:ordinary}),
    row('w','WITHHOLDING',{withheld:wh})
  ],{
    s:{choice:'include',amount:sale},
    p:{choice:'include',purchaseTreatment:'ordinary',purchaseUse:'taxable',amount:ordinary},
    w:{choice:'include',withholdingBasis:'other-review',amount:wh}
  },'reference',month+'-01',end,{
    priorCredit:String(input.prev ?? 0),priorCreditTreatment:'other',additions:'0',
    otherCredits:String(input.digital ?? input.digital_collection_credit ?? 0)
  },[{amount:capital,capTreatment:'before'}]);
  assert.ok(actual.ok,sample.test_id+' '+actual.error);
  const payable = actual.direction==='remaining' ? cents(actual.afterCredits) : 0;
  // The fixture counts unabsorbed prior credit as carry. Only compare when no
  // withholding or digital amount can contribute to that excess.
  const priorExcess = input.prev && !input.wh && !input.digital && actual.direction === 'excess'
    ? Math.min(cents(input.prev), cents(actual.afterCredits)) : 0;
  const unused = cents(actual.inputNotUsed) + priorExcess;
  if (payable!==cents(sample.expected_tax_payable) || unused!==cents(sample.expected_carry_forward))
    differences.push([sample.test_id,payable,unused,cents(sample.expected_tax_payable),cents(sample.expected_carry_forward)]);
}
assert.deepEqual(differences,[['PRA-045',1999980,1999980,2000000,2000000]]);
console.log('PRA-001 to 084: 83 arithmetic comparisons match. PRA-045 differs by PKR 0.20 (paisa vs whole rupee floor).');
const cases = Object.fromEntries(researchCases.map(t=>[t.test_id,t.inputs_rs]));
const tools = load('lib/sales-tax/pra/scenario-tools.ts');
const ledger = load('lib/sales-tax/pra/capital-ledger.ts');
const total = BigInt(cases['PRA-085'].capital_input_paisa);
const parts = Array.from({length:12},(_,i)=>ledger.capitalAmount(total,i,'last'));
assert.equal(parts.reduce((a,b)=>a+b),total);
assert.equal(parts[11],1333334n);
console.log('PRA-085: total matches; residual split across final months instead of lumped in month 12.');
const dateAfter = n => new Date(Date.UTC(2026,7,1+n)).toISOString().slice(0,10);
assert.equal(tools.praDelayEstimate('return','2026-08-01',dateAfter(cases['PRA-086'].days_late)).penalty,'12,000.00');
assert.equal(tools.praDelayEstimate('payment','2026-08-01',dateAfter(cases['PRA-087'].days_late),String(cases['PRA-087'].tax_payable)).penalty,'3,500.00');
const whSplit = tools.praTaxSplit(String(cases['PRA-088'].tax_amount),'specified','2025-08');
assert.equal(whSplit.agent,'128,000.00');
assert.equal(whSplit.provider,'32,000.00');
assert.ok(tools.praTaxSplit('', 'digital:1','2026-07').error);
console.log('PRA-086 to 088: arithmetic passed. PRA-089 original gross-payment rule excluded; substituted /816 needs tax amount.');

}

{
  const base = row('s','INVOICE',{direction:'SALES',tax:'1000'});
  const entry = (id, fields) => row(id,'ANNEXURE_NOTE',{annexureName:id,notes:'Manual review',...fields});
  const collection = entry('bank',{ledger:'digital',settlementDate:'2026-11-12',agent:'Bank',grossPaid:'1100',taxShown:'100',fees:'5',bankNet:'995',collectionCase:'full',collected:'100',certificateTax:'100',certificateNumber:'C',depositAmount:'100',depositReference:'D'});
  const balance = entry('balance',{ledger:'carry',track:'unused',originMonth:'2026-10',opening:'300',used:'250'});
  const priorWh = entry('priorWh',{ledger:'carry',track:'withheld',originMonth:'2026-10',opening:'10',used:'5'});
  const charge = entry('fee',{ledger:'charge',chargeType:'payment',chargeAmount:'500'});
  const rows = [base,collection,balance,priorWh,charge];
  const run = (ledgerIds,patch={},source=rows)=>c(source,{s:{choice:'include',amount:'1000'}},'reference','2026-11-01','2026-11-30',
    {priorCredit:'0',priorCreditTreatment:'input',additions:'0',otherCredits:'0',ledgerIds,...patch});
  assert.equal(run([]).afterCredits,'1,000.00');
  const delivery = {...collection,data:{...collection.data,collectionCase:"delivery1313",deliveryMethod:"digital",deliveryValue:"1250",deliveryPaymentDate:"2026-07-01"}};
  assert.equal(run(["bank"],{},[base,delivery]).afterCredits,"900.00");
  assert.equal(run(["bank"],{},[base,{...delivery,data:{...delivery.data,deliveryPaymentDate:"2026-06-30"}}]).ok,false);
  const full=run(['balance','bank','priorWh','fee']);
  assert.equal(full.afterCredits,'1,145.00');
  assert.equal(full.inputUsed,'250.00');
  assert.equal(run(['bank','bank']).ok,false);
  assert.equal(run(['bank'],{otherCredits:'100'}).ok,false);
  assert.equal(run(['balance'],{priorCredit:'250'}).ok,false);
  assert.equal(run(['fee'],{additions:'500'}).ok,false);
  assert.equal(run(['unowned']).ok,false);
  for (const change of [{depositReference:''},{bankNet:'12'},{certificateTax:'50'},{settlementDate:'2026-10-31'},{notes:''}])
    assert.equal(run(['bank'],{},[base,entry('bank',{...collection.data,...change})]).ok,false);
  assert.equal(run(['bank'],{},[...rows,{...collection,id:'dup'}]).ok,false);
  const work = load('lib/sales-tax/pra/workpapers.ts');
  assert.equal(work.praWithholdingReview({withholdingCase:'WH-03',taxShown:'16000'}).amount,'12800.00');
  assert.equal(work.praWithholdingReview({withholdingCase:'WH-04',taxShown:'16000'}).amount,'3200.00');
  assert.equal(work.praWithholdingReview({withholdingCase:'WH-02',taxShown:'16000'}).amount,'');
  for (const withheld of [{withholdingCase:'WH-24'}, {depositStatus:'NOT_DEPOSITED'}])
    assert.equal(c([base,row('w','WITHHOLDING',{withheld:'100',...withheld})],{s:{choice:'include',amount:'1000'},w:{choice:'include',amount:'100',withholdingBasis:'other-review'}},'reference','2026-11-01','2026-11-30').ok,false);
  console.log('Reviewed digital, prior input, prior withholding, penalty and duplicate checks passed.');
}

{
  const {digitalReceiptMatches: match} = load('lib/sales-tax/pra/draft-calculation.ts');
  const settlement = row('settlement','ANNEXURE_NOTE',{ledger:'digital',settlementDate:'2026-10-15',bankNet:'12345.67'});
  const deposit = {id:'deposit',dateText:'2026-10-15',creditText:'12,345.67',debitText:'0.00',category:'CUSTOMER_RECEIPT'};
  assert.equal(match([settlement],[deposit])[0].receiptId,'deposit');
  for(const patch of [{creditText:'12,34,5.67'},{creditText:'12345.66'},{debitText:'5'},{category:'UNREVIEWED'},{dateText:'2026-10-16'}])
    assert.equal(match([settlement],[{...deposit,...patch}])[0].receiptId,null);
  assert.equal(match([settlement],[deposit,{...deposit,id:'second'}])[0].receiptId,null);
  assert.equal(match([settlement,{...settlement,id:'other'}],[deposit])[0].receiptId,null);
  console.log('Settlement matching: date, amount, category and ambiguity checks passed.');
}
