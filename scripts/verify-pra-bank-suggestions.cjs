// Pure synthetic hints: no account, database or portal access.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const filename=path.resolve(__dirname,'../lib/sales-tax/pra/bank-review-suggestion.ts'),m=new Module(filename,module);m.filename=filename;m.paths=Module._nodeModulePaths(path.dirname(filename));m._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,filename);const {suggestPraBankReview:suggest}=m.exports;
const row=(description,debit='',credit='')=>({description,debit,credit});
assert.equal(suggest(row('Loan proceeds','','1,000.00')).category,'LOAN_RECEIVED');
assert.equal(suggest(row('Loan repayment','500','')).category,'LOAN_REPAYMENT');
assert.equal(suggest(row('Fixed asset purchase','500.00','')).category,'ASSET_PURCHASE');
assert.equal(suggest(row('Bank charge','20','')).category,'BANK_CHARGE');
assert.equal(suggest(row('Loan proceeds','10','')),null);
assert.equal(suggest(row('Loan proceeds','10','10')),null);
assert.equal(suggest(row('Loan proceeds','','Rs 500')),null);
assert.equal(suggest(row('Loan proceeds','','1,00')),null);
assert.equal(suggest(row('Loan proceeds','','-5')),null);
assert.equal(suggest(row('Loan proceeds','','0.00')),null);
assert.equal(suggest(row('Fixed asset purchase bank charge','5','')),null);
assert.equal(suggest(row('ordinary transfer','5','')),null);
const source=fs.readFileSync(path.resolve(__dirname,'../components/tax/sales-tax/pra/pra-preparation-workspace.tsx'),'utf8');
assert.ok(source.indexOf('{embedded && bankPanel}')<source.indexOf('Supporting documents and other records'));assert.match(source,/Bank Intelligence/);assert.match(source,/not saved unless you choose/);assert.match(source,/row\.category === "UNREVIEWED" \? suggestPraBankReview/);assert.match(source,/onClick=\{\(\) => void saveBankCategory\(row, suggestion\.category\)\}/);
console.log('PRA review-only narration suggestions and bank-first layout PASS.');

assert.equal(suggest(row('customer receipt','','150')).category,'CUSTOMER_RECEIPT');
assert.equal(suggest(row('vendor payment','150')).category,'SUPPLIER_PAYMENT');
assert.equal(suggest(row('loan repayment customer receipt','','150')),null);
assert.equal(suggest(row('unidentified','','1000')),null);
const invoice={direction:'PURCHASE',number:'INV-123',total:'1000.10',party:'ABC',date:'2026-12-01'};
const line={id:'1',date:'2026-12-04',description:'Vendor payment inv-123',debit:'1,000.10',credit:''};
const check=(diff={},invoices=[invoice])=>m.exports.checkPraBankRows([{...line,...diff}],invoices).get('1');
assert.equal(check().candidates.length,1);
assert.equal(check({},[invoice,invoice]).candidates.length,2);
for(const diff of [{debit:'1000.11'},{debit:'',credit:'1000.10'},{description:'INV-1234'},{description:'inv-123-A'},{description:'Refund INV-123'},{description:'INV-123 reversed'},{description:'unknown'}])assert.deepEqual(check(diff).candidates,[]);
for(const diff of [{debit:'1,00.00'},{debit:'-12'},{credit:'1'},{debit:'0'}])assert.equal(check(diff).invalid,true);
const repeats=m.exports.checkPraBankRows([line,{...line,id:'2',debit:'1000.1',description:'  VENDOR payment   inv-123 '},{...line,id:'3',date:'2026-12-05'}],[]);
assert.deepEqual([...repeats.values()].map(r=>r.repeated),[true,true,false]);

assert.equal(suggest(row('vendor payment failed','500')),null);
assert.equal(suggest(row('customer receipt reversed','','500')),null);
assert.equal(check({description:'PKR 1000'},[{...invoice,number:'1000'}]).candidates.length,0);
assert.equal(check({description:'Invoice 1000'},[{...invoice,number:'1000'}]).candidates.length,1);
