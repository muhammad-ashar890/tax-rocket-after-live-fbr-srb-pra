// Test real function declarations in isolation with fake filesystem/window services.
const {test}=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const root=path.resolve(__dirname,'..');
const text=fs.readFileSync(path.join(root,'tr-filing-agent/main.js'),'utf8');
const ast=ts.createSourceFile('main.js',text,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
const fn=name=>{const node=ast.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text===name);assert.ok(node,name);return node.getText(ast)};
function harness(flow='fbr'){
 const calls=[];const ctx=vm.createContext({launchState:{flow},console,process:{env:{TAXROCKET_AGENT_DEBUG_ARTIFACTS:'1'}},fs:{mkdirSync:()=>calls.push('mkdir'),writeFileSync:()=>calls.push('write')},path,app:{getPath:()=>'/test'},lastTourStateKey:null,navigationStates:new Map(),lastSectionTour:null,AGENT_BUILD_TAG:'test',irisNavigation:{BUILD_TAG:'test'},lastNavigationOptions:{},Date,JSON});
 vm.runInContext(['getAgentLogDir','writePortalInspectionToDisk','saveHtmlSnapshot','writeCensusToDisk','writeJobLogToDisk'].map(fn).join('\n'),ctx);return{ctx,calls};
}
test('automatic FBR inspection, snapshots, census and job reports do not write even if debug is enabled',async()=>{
 const {ctx,calls}=harness();const job={id:'job'};
 assert.equal(ctx.writePortalInspectionToDisk({},job),null);
 assert.equal(await ctx.saveHtmlSnapshot({},job,'x'),null);
 assert.equal(ctx.writeCensusToDisk(job,{}),null);
 assert.equal(await ctx.writeJobLogToDisk(job,{}),null);
 assert.equal(calls.length,0);
});
test('explicit structure export path can still write',()=>{
 const {ctx,calls}=harness();const result=ctx.writePortalInspectionToDisk({});
 assert.match(result,/latest-portal-inspection\.json$/);assert.deepEqual(calls,['mkdir','write']);
});
test('pause-evidence disk write is FBR-gated and bank guard has no automatic disk logger',()=>{
 assert.match(fn('pauseAssistedPilot'),/if \(launchState\.flow !== "fbr"\)/);
 const guard=fs.readFileSync(path.join(root,'tr-filing-agent/iris-bank-cross-section-guard.js'),'utf8');
 assert.doesNotMatch(guard,/appendFileSync|bank-guard-diagnostic\.log/);
});
test('other flows retain their portal inspection write',()=>{
 const {ctx,calls}=harness('srb');assert.ok(ctx.writePortalInspectionToDisk({}, {id:'job'}));assert.deepEqual(calls,['mkdir','write']);
});
