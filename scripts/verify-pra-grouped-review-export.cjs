'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
function load(rel,mocks={}){const f=path.resolve(__dirname,'..',rel),m=new Module(f,module);m.filename=f;m.paths=Module._nodeModulePaths(path.dirname(f));const base=m.require.bind(m);m.require=id=>Object.hasOwn(mocks,id)?mocks[id]:base(id);m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);return m.exports;}
const work=load('lib/sales-tax/pra/workpapers.ts'),csv=load('lib/sales-tax/pra/workpaper-export.ts',{'./workpapers':work}),group=load('lib/sales-tax/pra/annexure-preparation.ts');
const {buildPraGroupedReviewCsv}=load('lib/sales-tax/pra/grouped-review-export.ts',{'./annexure-preparation':group,'./workpaper-export':csv});
const row=(id,direction,returnGroup,number)=>({id,kind:'INVOICE',data:{direction,returnGroup,number,date:'2026-03-01',counterparty:'=SUM(1,1)',value:'100',tax:'',total:'100'},evidenceId:null,revision:1,updatedAt:''});
const data=[row('1','SALES','DOMESTIC','IN,1'),row('2','PURCHASE','IMPORTED_GOODS','"P"'),row('3','SALES','','X'),{id:'w',kind:'WITHHOLDING',data:{withheld:'5'}}];
const before=JSON.stringify(data),out=buildPraGroupedReviewCsv(data);
assert.match(out,/"domesticSales","SALES","IN,1"/);assert.match(out,/"importedGoods","PURCHASE","""P"""/);assert.match(out,/"unassignedSales"/);assert.match(out,/"'=SUM\(1,1\)"/);assert.doesNotMatch(out,/WITHHOLDING/);assert.equal(JSON.stringify(data),before);assert.equal(out.split('\r\n').length,5);
assert.throws(()=>buildPraGroupedReviewCsv([row('bad','UNKNOWN','','X')]),/direction/);assert.throws(()=>buildPraGroupedReviewCsv(Array(501).fill(data[0])),/oversized/);assert.equal(buildPraGroupedReviewCsv([]).split('\r\n').length,2);
console.log('PRA local grouped invoice review CSV: user groups, missing values, quoting, spreadsheet safety, bounded snapshot and invalid direction PASS. Not a PRA template.');
