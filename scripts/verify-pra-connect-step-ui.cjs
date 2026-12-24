// Server-rendered component structure only: no agent, database or PRA access.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
const button=({asChild,children,...props})=>asChild?React.cloneElement(React.Children.only(children),props):React.createElement('button',props,children);
const elem=tag=>({children,...props})=>React.createElement(tag,props,children);
const f=path.resolve(__dirname,'../components/tax/sales-tax/pra/pra-connect-step.tsx'),m=new Module(f,module);m.filename=f;m.paths=Module._nodeModulePaths(path.dirname(f));const original=m.require.bind(m);
const mocks={'@/components/ui/button':{Button:button},'@/components/ui/card':{Card:elem('section'),CardContent:elem('div'),CardHeader:elem('div'),CardTitle:elem('h3')},'./pra-connect-readiness':{PraConnectReadiness:({draftId})=>React.createElement('div',{'data-draft':draftId},'Local check')}};
m.require=id=>Object.hasOwn(mocks,id)?mocks[id]:original(id);m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX}}).outputText,f);
const html=renderToStaticMarkup(React.createElement(m.exports.PraConnectStep,{draftId:'test-draft',periodLabel:'January 2026'}));
for(const text of ['Connect to PRA','Login status not checked','January 2026','Download TR Filing Agent (Windows)','Open PRA sign-in','Automatic PRA entry is not available yet','Local preparation details'])assert.ok(html.includes(text),text);
assert.ok(html.includes('href="taxrocket-connect://pra-portal"'));assert.ok(html.includes('href="/api/downloads/taxrocket-agent/windows"'));assert.match(html,/<details class=/);assert.doesNotMatch(html,/Signed in to PRA|Start guided filing|Mark Return as Submitted/);assert.ok(html.includes('data-draft="test-draft"'));
const shell=fs.readFileSync(path.resolve(__dirname,'../components/tax/sales-tax/pra/pra-return-flow.tsx'),'utf8');assert.ok(shell.includes('<PraConnectStep draftId={data.draftId} periodLabel={periodLabel} />'));assert.doesNotMatch(shell,/Existing manual guide and portal notes/);
console.log('PRA Connect card UI: portal-only, honest status, download and local details PASS (static render).');
