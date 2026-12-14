const assert = require('node:assert/strict'); const fs = require('node:fs'); const path = require('node:path'); const Module = require('node:module'); const ts = require('typescript');
const filename = path.join(__dirname,'../lib/sales-tax/pra/workpaper-summary.ts');
const js = ts.transpileModule(fs.readFileSync(filename,'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const arithmeticFile=path.join(__dirname,'../lib/sales-tax/pra/invoice-arithmetic.ts');
const arithmeticMod=new Module(arithmeticFile,module);arithmeticMod.filename=arithmeticFile;arithmeticMod.paths=Module._nodeModulePaths(path.dirname(arithmeticFile));arithmeticMod._compile(ts.transpileModule(fs.readFileSync(arithmeticFile,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,arithmeticFile);
const mod = new Module(filename,module); mod.filename=filename; mod.paths=Module._nodeModulePaths(path.dirname(filename));const base=mod.require.bind(mod);mod.require=id=>id==='./invoice-arithmetic'?arithmeticMod.exports:base(id);mod._compile(js,filename);
const {summarizePraWorkpapers:summarize}=mod.exports;
const row=(kind,data,evidenceId=null)=>({kind,data,evidenceId,id:'x',revision:1,updatedAt:''});
const empty=summarize([], '2026-11-01','2026-11-30'); assert.deepEqual(empty.salesValue,{rowCount:0,entered:0,missing:0,amount:'0.00'});assert.equal(empty.warnings.length,0);
const rows=[
 row('INVOICE',{direction:'SALES',number:'Ab-1',date:'2026-11-01',value:'999999999999999.99',tax:'0.01',total:'1000000000000000.00',treatment:'TAXABLE'},'ev'),
 row('INVOICE',{direction:'SALES',number:'ab-1',date:'2026-10-30',value:'0.01',tax:'',total:'1.00'}),
 row('INVOICE',{direction:'PURCHASE',number:'AB-1',date:'2026-11-15',value:'42.50',tax:'2.5',total:'50.00',treatment:'UNDETERMINED'}),
 row('WITHHOLDING',{invoiceNumber:'Ab-1',withheld:'9.50',verificationStatus:'UNKNOWN',depositStatus:'CLAIMED'}),
 row('WITHHOLDING',{invoiceNumber:'p',withheld:'',verificationStatus:'REPORTED_VERIFIED',depositStatus:'EVIDENCE_REVIEWED'},'ev'),
 row('ANNEXURE_NOTE',{annexureName:'C'}), row('PORTAL_EVENT',{event:'CPR'})
];
const result=summarize(rows,'2026-11-01','2026-11-30');
assert.deepEqual(result.salesValue,{rowCount:2,entered:2,missing:0,amount:'1,000,000,000,000,000.00'});
assert.deepEqual(result.salesTax,{rowCount:2,entered:1,missing:1,amount:'0.01'});
assert.equal(result.purchaseValue.amount,'42.50'); assert.equal(result.purchaseTax.amount,'2.50');
assert.deepEqual(result.withheld,{rowCount:2,entered:1,missing:1,amount:'9.50'});
const codes=result.warnings.map(w=>w.code);
assert.equal(codes.filter(x=>x==='POSSIBLE_DUPLICATE').length,1);
for (const code of ['MISSING_AMOUNT','OUTSIDE_PERIOD','INVOICE_TOTAL_DIFFERENCE','NO_EVIDENCE','WITHHOLDING_UNCONFIRMED','UNCLASSIFIED']) assert.ok(codes.includes(code),code);
const zero=summarize([row('INVOICE',{direction:'SALES',number:'0',value:'0',tax:'0.00',treatment:'TAXABLE'},'ev')],'2026-11-01','2026-11-30');
assert.equal(zero.salesTax.entered,1);assert.equal(zero.salesTax.amount,'0.00');assert.equal(zero.warnings.length,0);
const rateRows=[
 row('INVOICE',{direction:'SALES',number:'MATCH',value:'1000',invoiceRate:'16',tax:'160.00'},'ev'),
 row('INVOICE',{direction:'SALES',number:'DIFF',value:'1000',invoiceRate:'16',tax:'150'},'ev'),
 row('INVOICE',{direction:'PURCHASE',number:'HALF',value:'0.05',invoiceRate:'10',tax:'0.01'},'ev'),
 row('INVOICE',{direction:'PURCHASE',number:'ZERO',value:'0',invoiceRate:'0',tax:'0.00'},'ev'),
 row('INVOICE',{direction:'SALES',number:'MISSING',value:'500',tax:'100'},'ev'),
 row('INVOICE',{direction:'SALES',number:'MIXED',value:'50',invoiceRate:'10',tax:'0'},'ev'),
];
const rateWarnings=summarize(rateRows,'2026-11-01','2026-11-30').warnings.filter(w=>w.code==='INVOICE_RATE_DIFFERENCE');
assert.equal(rateWarnings.length,2);assert.match(rateWarnings[0].message,/DIFF/);assert.match(rateWarnings[1].message,/MIXED/);assert.match(rateWarnings[0].message,/half-up/);assert.match(rateWarnings[0].message,/mixed rates/i);
console.log('PRA source-entry arithmetic and advisory validation passed; no PRA liability is calculated.');
