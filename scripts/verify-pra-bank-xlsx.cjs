// Synthetic workbook tests only: no database, external network or PRA portal.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript'),XLSX=require('@e965/xlsx');
function load(file,mocks={}){const f=path.resolve(__dirname,'..',file),m=new Module(f,module);m.filename=f;m.paths=Module._nodeModulePaths(path.dirname(f));const orig=m.require.bind(m);m.require=id=>Object.hasOwn(mocks,id)?mocks[id]:orig(id);m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText,f);return m.exports;}
const sanitizer=load('lib/sales-tax/srb/safe-bank-xlsx.ts'),csv=load('lib/sales-tax/pra/local-bank-csv.ts');
const {parsePraBankXlsx}=load('lib/sales-tax/pra/bank-statement-xlsx.ts',{'../srb/safe-bank-xlsx':sanitizer,'./local-bank-csv':csv});
function book(sheet){const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,sheet,'First');XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([['secret second tab']]),'Second');return XLSX.write(wb,{type:'buffer',bookType:'xlsx'});}
(async()=>{
 const good=book(XLSX.utils.aoa_to_sheet([['Date','Description','Debit','Credit'],['2026-01-02','Loan proceeds','',100],['2026-01-03','Equipment purchase',25,'']]));
 const result=await parsePraBankXlsx(good);assert.equal(result.ok,true,JSON.stringify(result));assert.equal(result.rows.length,2);assert.equal(result.rows[0].credit,'100');assert.equal(result.rows[1].category,'UNREVIEWED');assert.match(result.warnings[0],/first worksheet/i);
 assert.equal((await parsePraBankXlsx(Buffer.from('Date,Description,Debit\n2026-01-01,x,1'))).ok,false);
 assert.equal((await parsePraBankXlsx(Buffer.alloc(0))).ok,false);
 const formula=XLSX.utils.aoa_to_sheet([['Date','Description','Debit'],['2026-01-02','Item',1]]);formula.C2={t:'n',v:1,f:'1+0'};assert.equal((await parsePraBankXlsx(book(formula))).ok,false,'formulas refused');
 const JSZip=require('jszip');const zip=await JSZip.loadAsync(good);let xml=await zip.file('xl/worksheets/sheet1.xml').async('string');xml=xml.replace(/<dimension ref="[^"]+"\s*\/>/,'<dimension ref="A1:ZZ999999"/>');zip.file('xl/worksheets/sheet1.xml',xml);const huge=await zip.generateAsync({type:'nodebuffer'});assert.equal((await parsePraBankXlsx(huge)).ok,false,'huge sparse ranges refused');
 assert.equal((await parsePraBankXlsx(book(XLSX.utils.aoa_to_sheet([['x','y'],['a','b']])))).ok,false,'missing headers refused');
 const raw=fs.readFileSync(path.resolve(__dirname,'../app/actions/sales-tax-pra-preparation.ts'),'utf8');assert.ok(raw.includes('await parsePraBankXlsx(bytes)'));assert.ok(raw.includes('where: { draftId, userId, sha256 }'));assert.ok(raw.includes('category: "UNREVIEWED"'));assert.ok(raw.includes('bytes.length !== file.size'));
 console.log('PRA XLSX import: bounded first-sheet, formula rejection, invalid archives and owner-scoped action checks PASS.');
})().catch(e=>{console.error(e);process.exitCode=1});
