// Exercise actual agent writers with fake services; no real portal or data.
const {test}=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const root=path.resolve(__dirname,'..');const text=fs.readFileSync(path.join(root,'tr-filing-agent/main.js'),'utf8');
const ast=ts.createSourceFile('main.js',text,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
const fn=name=>{const node=ast.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text===name);assert.ok(node,name);return node.getText(ast)};
function harness(flow='fbr',enabled=false){
 const calls=[];const ctx=vm.createContext({launchState:{flow},console,process:{env:{TAXROCKET_AGENT_DEBUG_ARTIFACTS:enabled?'1':'0'}},fs:{mkdirSync:()=>calls.push('mkdir'),writeFileSync:()=>calls.push('write')},path,app:{getPath:()=>'/test'},lastTourStateKey:null,navigationStates:new Map(),lastSectionTour:null,AGENT_BUILD_TAG:'test',irisNavigation:{BUILD_TAG:'test'},lastNavigationOptions:{},Date,JSON});
 vm.runInContext(['agentDebugArtifactsEnabled','getAgentLogDir','writePortalInspectionToDisk','saveHtmlSnapshot','writeCensusToDisk','writeJobLogToDisk','captureWindowScreenshot'].map(fn).join('\n'),ctx);return{ctx,calls};
}
for(const flow of ['fbr','srb','dld']){
 test(`${flow}: debug off blocks automatic files and screenshot capture`,async()=>{
  const {ctx,calls}=harness(flow,false),job={id:'job'};let screenshots=0;
  assert.equal(ctx.writePortalInspectionToDisk({},job),null);assert.equal(await ctx.saveHtmlSnapshot({},job,'x'),null);assert.equal(ctx.writeCensusToDisk(job,{}),null);assert.equal(await ctx.writeJobLogToDisk(job,{}),null);
  assert.equal(await ctx.captureWindowScreenshot({capturePage:async()=>{screenshots++;}},'x'),null);assert.equal(screenshots,0);assert.deepEqual(calls,[]);
 });
 test(`${flow}: debug on enables inspection, census and screenshots`,async()=>{
  const {ctx,calls}=harness(flow,true);const job={id:'job'};assert.ok(ctx.writePortalInspectionToDisk({},job));assert.ok(ctx.writeCensusToDisk(job,{}));
  const screenshot=await ctx.captureWindowScreenshot({capturePage:async()=>({toDataURL:()=> 'data:image/png;base64,test'})},'test');assert.equal(screenshot.label,'test');assert.ok(calls.includes('write'));
 });
}
test('manual support export remains available with debug off',()=>{const {ctx,calls}=harness('fbr',false);assert.match(ctx.writePortalInspectionToDisk({}),/latest-portal-inspection\.json$/);assert.deepEqual(calls,['mkdir','write']);});
test('pause evidence and bank-guard file use master opt-in',()=>{assert.match(fn('pauseAssistedPilot'),/if \(agentDebugArtifactsEnabled\(\)\)/);const guard=fs.readFileSync(path.join(root,'tr-filing-agent/iris-bank-cross-section-guard.js'),'utf8');assert.match(guard,/TAXROCKET_AGENT_DEBUG_ARTIFACTS/);assert.match(guard,/bank-guard-diagnostic\.log/);});
test('status keeps user-facing messages but prints only in debug mode',()=>{
 let messages=[],output=[];const ctx=vm.createContext({process:{env:{}},console:{log:x=>output.push(x)},notifyRenderer:(...x)=>messages.push(x),redactForLog:x=>x});
 vm.runInContext([fn('agentDebugArtifactsEnabled'),fn('pushStatus')].join('\n'),ctx);ctx.pushStatus('progress','Working');assert.equal(messages.length,1);assert.equal(output.length,0);ctx.process.env.TAXROCKET_AGENT_DEBUG_ARTIFACTS='1';ctx.pushStatus('error','Stopped');assert.equal(messages.length,2);assert.equal(output.length,1);
});
for(const enabled of [false,true])test(`status transfer preserves functional state, debug ${enabled?'on':'off'}`,async()=>{
 let sent;const ctx=vm.createContext({process:{env:{TAXROCKET_AGENT_DEBUG_ARTIFACTS:enabled?'1':'0'}},launchState:{deviceAuthToken:'token'},loadAgentState:()=>({}),getApiBaseUrl:()=> 'https://example.test',fetchJson:async(_url,opts)=>{sent=JSON.parse(opts.body);return{}},JSON,Array});
 vm.runInContext([fn('agentDebugArtifactsEnabled'),fn('updateLocalJobStatus')].join('\n'),ctx);
 await ctx.updateLocalJobStatus('job','awaiting_user_action',{pauseAction:'otp',result:{requiredAction:'otp',captures:[{dataUrl:'sensitive'}],domEvidence:{value:'sensitive'}},executionLog:[{detail:'debug'}]});
 assert.equal(sent.status,'awaiting_user_action');assert.equal(sent.pauseAction,'otp');assert.equal(sent.result.requiredAction,'otp');assert.equal(!!sent.executionLog,enabled);assert.equal(!!sent.result.captures,enabled);assert.equal(!!sent.result.domEvidence,enabled);
});
test('debug on writes allowed-portal HTML snapshot; off does not inspect page',async()=>{
 for(const enabled of [false,true]){let calls=[];const ctx=vm.createContext({process:{env:{TAXROCKET_AGENT_DEBUG_ARTIFACTS:enabled?'1':'0'}},Date,path,getAgentLogDir:()=>'/test',HTML_SNAPSHOT_SCRIPT:'snapshot',irisNavigation:{isAllowedPortalUrl:()=>true},redactForLog:String,console,fs:{mkdirSync:()=>calls.push('mkdir'),writeFileSync:()=>calls.push('write'),readdirSync:()=>[]}});vm.runInContext(fn('saveHtmlSnapshot'),ctx);const win={webContents:{getURL:()=> 'https://iris.fbr.gov.pk/',executeJavaScript:async()=>{calls.push('capture');return '<html>test</html>';}}};let result=await ctx.saveHtmlSnapshot(win,{id:'job'},'test');assert.equal(!!result,enabled);assert.equal(calls.includes('write'),enabled);assert.equal(calls.includes('capture'),enabled);}
});
