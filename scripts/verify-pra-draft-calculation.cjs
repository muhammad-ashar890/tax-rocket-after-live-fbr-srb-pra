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
assert.equal(use({...useDecision,purchaseUse:'taxable'}).inputUsed,'100.00');
assert.equal(use({...useDecision,purchaseUse:'restricted'}).inputUsed,'0.00');
assert.equal(use({...useDecision,purchaseUse:'mixed',eligibleAmount:'33.33'}).inputUsed,'33.33');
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
