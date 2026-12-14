const assert = require('node:assert/strict');
const { PRA_LOGIN_URL, isAllowedPraUrl, launchManualObservation } = require('../tr-filing-agent/pra-manual-observation-core');
const tick = () => new Promise(resolve => setImmediate(resolve));
function fixture({packaged=false, response=1, rejectLoad=false}={}) {
  const v = { quits:0, switches:[], windows:[], sessions:[], prompts:[], errors:[] };
  const app = { isPackaged:packaged, commandLine:{appendSwitch:x=>v.switches.push(x)}, whenReady:()=>Promise.resolve(), quit:()=>v.quits++ };
  const dialog = { showMessageBox:async x=>{v.prompts.push(x);return {response}}, showErrorBox:(...x)=>v.errors.push(x) };
  const session = { fromPartition:(name,options)=>{
    const s = {name,options, handlers:{}, webRequest:{onBeforeRequest(fn){s.request=fn}}, setPermissionRequestHandler(fn){s.permission=fn}, setPermissionCheckHandler(fn){s.check=fn}, on(k,fn){s.handlers[k]=fn}, clearStorageData:async()=>{s.cleared=true} };
    v.sessions.push(s); return s;
  }};
  class BrowserWindow {
    constructor(opts){ this.opts=opts;this.events={};this.webEvents={};this.webContents={on:(k,f)=>{this.webEvents[k]=f},setWindowOpenHandler:f=>{this.popup=f}};v.windows.push(this) }
    setMenuBarVisibility(value){this.menu=value} on(k,f){this.events[k]=f}
    async loadURL(url){this.url=url;if(rejectLoad)throw Error('do not leak error details')}
  }
  return {v, electron:{app,dialog,session,BrowserWindow}};
}
(async()=>{
  assert.equal(isAllowedPraUrl(PRA_LOGIN_URL),true);
  for (const url of ['http://e.pra.punjab.gov.pk/public/txplogin.xhtml','https://e.pra.punjab.gov.pk.attacker.test/','https://attacker.test@e.pra.punjab.gov.pk/','https://e.pra.punjab.gov.pk:444/','https://reg.pra.punjab.gov.pk/','file:///tmp/x','javascript:alert(1)','not a url','']) assert.equal(isAllowedPraUrl(url),false,url);
  let f=fixture(); assert.equal(launchManualObservation(f.electron,{}).started,false); await tick(); assert.equal(f.v.windows.length,0); assert.equal(f.v.prompts.length,0);
  f=fixture({packaged:true});assert.equal(launchManualObservation(f.electron,{TAXROCKET_PRA_DEV_MANUAL:'1'}).started,false); await tick();assert.equal(f.v.windows.length,0);
  f=fixture({response:0});assert.equal(launchManualObservation(f.electron,{TAXROCKET_PRA_DEV_MANUAL:'1'}).started,true);await tick();assert.equal(f.v.quits,1);assert.equal(f.v.sessions.length,0);
  f=fixture();launchManualObservation(f.electron,{TAXROCKET_PRA_DEV_MANUAL:'1'});await tick();
  const {v}=f, win=v.windows[0], s=v.sessions[0];
  assert.equal(v.windows.length,1);assert.match(s.name,/^pra-manual-observation-/);assert.ok(!s.name.startsWith('persist:'));assert.equal(s.options.cache,false);
  assert.equal(win.url,PRA_LOGIN_URL);assert.match(win.opts.title,/authentication not verified/);assert.equal(win.opts.webPreferences.session,s);
  for(const [key,value] of Object.entries({sandbox:true,contextIsolation:true,nodeIntegration:false,webSecurity:true,devTools:false,spellcheck:false})) assert.equal(win.opts.webPreferences[key],value);
  assert.equal(win.opts.webPreferences.preload,undefined);assert.equal(win.menu,false);assert.equal(win.popup().action,'deny');
  assert.match(v.prompts[0].detail,/cannot prevent manual changes/);assert.equal(v.prompts[0].defaultId,0);
  let grant; s.permission(null,'anything',x=>grant=x);assert.equal(grant,false);assert.equal(s.check(),false);
  let cancel; s.request({url:PRA_LOGIN_URL},x=>cancel=x.cancel);assert.equal(cancel,false);
  s.request({url:'https://example.com/'},x=>cancel=x.cancel);assert.equal(cancel,true);
  for(const name of ['will-navigate','will-redirect']) {let stopped=false;win.webEvents[name]({preventDefault(){stopped=true}},'https://example.com');assert.equal(stopped,true);stopped=false;win.webEvents[name]({preventDefault(){stopped=true}},PRA_LOGIN_URL);assert.equal(stopped,false)}
  let stopped=false;s.handlers['will-download']({preventDefault(){stopped=true}});assert.equal(stopped,true);
  stopped=false;win.webEvents['page-title-updated']({preventDefault(){stopped=true}});assert.equal(stopped,true);
  win.events.closed();await tick();assert.equal(s.cleared,true);assert.equal(v.quits,1);
  f=fixture({rejectLoad:true});launchManualObservation(f.electron,{TAXROCKET_PRA_DEV_MANUAL:'1'});await tick();assert.equal(f.v.errors.length,1);assert.doesNotMatch(JSON.stringify(f.v.errors),/do not leak error details/);
  console.log('PRA developer manual window mocked contracts pass: opt-in, isolation, exact-origin, denial and no auth claim. No real Electron/browser or logged-in portal tested.');
})().catch(e=>{console.error(e);process.exitCode=1});
