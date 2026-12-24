const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('fs'),vm=require('vm'),ts=require('typescript'),path=require('path');
const root=path.resolve(__dirname,'..');
function parse(file){return ts.createSourceFile(file,fs.readFileSync(path.join(root,file),'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TS)}
function nodeText(ast,name){let n=ast.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text===name);assert.ok(n,name);return n.getText(ast)}
test('sales-tax server trace is disabled by default and enabled only explicitly',()=>{
 const ast=parse('lib/sales-tax/trace-server.ts');const declaration=nodeText(ast,'appendServerTrace');const js=ts.transpile(declaration.replace(/^export\s+/,''),{module:ts.ModuleKind.None,target:ts.ScriptTarget.ES2020});let calls=[];
 let ctx=vm.createContext({process:{env:{}},isTestProcess:()=>false,Date,seqCounter:0,formatKarachiStamp:()=> 'stamp',traceUserTag:()=> 'tag',compactSummary:()=> 'summary',console:{info:()=>calls.push('console')},fs:{mkdirSync:()=>calls.push('mkdir'),appendFileSync:()=>calls.push('write')},LOG_DIR:'/test',LOG_FILE:'/test/log',maybeRotateLogFile:()=>{}});vm.runInContext(js,ctx);
 assert.equal(ctx.appendServerTrace('u',{side:'server',scope:'action',event:'test'}),null);assert.deepEqual(calls,[]);ctx.process.env.NEXT_PUBLIC_TAXROCKET_WEB_DIAGNOSTICS='1';assert.ok(ctx.appendServerTrace('u',{side:'server',scope:'action',event:'test'}));assert.deepEqual(calls,['console','mkdir','write']);
});
test('server status strips diagnostic attachments when disabled but retains functional result',()=>{
 const ast=parse('app/api/local-agent/jobs/[jobId]/status/route.ts');const src=ast.getFullText();const begin=src.indexOf('    const agentDiagnosticsEnabled = process.env.TAXROCKET_AGENT_DEBUG_ARTIFACTS');const end=src.indexOf('    if (resumeData) {',begin);assert.ok(begin>0&&end>begin);
 const block=src.slice(begin,end);for(const enabled of [false,true]){
  const ctx=vm.createContext({process:{env:{TAXROCKET_AGENT_DEBUG_ARTIFACTS:enabled?'1':'0'}},result:{requiredAction:'otp',captures:['capture'],domEvidence:{private:'x'}},errorMessage:null,error:null,screenshots:['screenshot'],executionLog:['log'],logs:null,updateData:{},JSON,Array});vm.runInContext(block,ctx);
  const saved=JSON.parse(ctx.updateData.resultJson);assert.equal(saved.requiredAction,'otp');assert.equal(!!saved.captures,enabled);assert.equal(!!saved.domEvidence,enabled);assert.equal(!!ctx.updateData.logsJson,enabled);assert.equal(!!ctx.updateData.screenshotsJson,enabled);
 }
});
test('server keeps non-JSON functional string results when debug disabled',()=>{
 const src=parse('app/api/local-agent/jobs/[jobId]/status/route.ts').getFullText();const begin=src.indexOf('    const agentDiagnosticsEnabled = process.env.TAXROCKET_AGENT_DEBUG_ARTIFACTS');const end=src.indexOf('    const reportedError',begin);const ctx=vm.createContext({process:{env:{}},result:'functional text',updateData:{},JSON,Array});vm.runInContext(src.slice(begin,end),ctx);assert.equal(ctx.updateData.resultJson,'functional text');
});
