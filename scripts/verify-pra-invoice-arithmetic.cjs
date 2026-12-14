const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const root=path.resolve(__dirname,'..');function load(rel){const f=path.join(root,rel),m=new Module(f,module);m.filename=f;m.paths=Module._nodeModulePaths(path.dirname(f));m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);return m.exports;}
const a=load('lib/sales-tax/pra/invoice-arithmetic.ts'), {validatePraWorkpaper:validate}=load('lib/sales-tax/pra/workpapers.ts');
for(const [value,rate,expected] of [['1000','16','160.00'],['0','0','0.00'],['0.05','10','0.01'],['0.04','10','0.00'],['999999999999999.99','100','999999999999999.99'],['1','0.01','0.00'],['100','19.5','19.50']])assert.deepEqual(a.calculatePraInvoiceArithmetic(value,rate),{ok:true,amount:expected});
for(const [value,rate] of [['','16'],['1',''],['1','100.01'],['-1','16'],['1.234','16'],['1000000000000000','1'],['1','NaN']])assert.deepEqual(a.calculatePraInvoiceArithmetic(value,rate),{ok:false});
assert.equal(a.samePraInvoiceAmount('001.0','1.00'),true);assert.equal(a.samePraInvoiceAmount('1.01','1.00'),false);assert.equal(a.samePraInvoiceAmount('','0'),false);
for(const [rate,ok] of [['0',true],['16.5',true],['100',true],['100.00',true],['100.01',false],['101',false],['-1',false],['1.001',false],['999999999999999',false]]){
 const result=validate('INVOICE',{direction:'SALES',number:'X',date:'2026-03-01',invoiceRate:rate});assert.equal(result.ok,ok,rate);assert.equal(a.validPraInvoiceRate(rate),ok,rate);
}
const legacy=validate('INVOICE',{direction:'SALES',number:'X',date:'2026-03-01'});assert.equal(legacy.ok,true);assert.equal(Object.hasOwn(legacy.data,'invoiceRate'),false);
console.log('PRA invoice arithmetic: integer paisa, boundaries, half-up assumption, legacy absence and validator parity PASS.');
