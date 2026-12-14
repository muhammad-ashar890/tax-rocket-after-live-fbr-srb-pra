const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const f=path.join(__dirname,'../lib/sales-tax/pra/manual-calculation.ts'),m=new Module(f,module);m.filename=f;m.paths=Module._nodeModulePaths(path.dirname(f));m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {calculatePraManualAssumptions:c}=m.exports;
const base={outputTax:'16000.00',additions:'100',inputCredit:'1000.50',withholdingCredit:'999.50',otherCredits:'100'};
const normal=c(base);assert.equal(normal.ok,true);assert.equal(normal.gross,'16,100.00');assert.equal(normal.totalCredits,'2,100.00');assert.equal(normal.difference,'14,000.00');assert.equal(normal.direction,'remaining');
const excess=c({...base,outputTax:'0',additions:'0'});assert.equal(excess.direction,'excess');assert.equal(excess.difference,'2,100.00');
const balanced=c({...base,outputTax:'2100',additions:'0'});assert.equal(balanced.direction,'balanced');assert.equal(balanced.difference,'0.00');
const large=c({outputTax:'999999999999999.99',additions:'999999999999999.99',inputCredit:'0',withholdingCredit:'0',otherCredits:'0'});assert.equal(large.gross,'1,999,999,999,999,999.98');
for(const x of ['', '-1', '0.001', '1,000', '1e3', '1000000000000000', 'NaN']){const result=c({...base,inputCredit:x});assert.equal(result.ok,false,x);assert.match(result.error,/Input credit/)}
console.log('PRA manual calculation assumptions: exact amounts, zero, balancing, excess, large totals and invalid inputs passed.');
