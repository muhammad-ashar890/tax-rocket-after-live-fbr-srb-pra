// Synthetic agent window test. No Electron session or network request is made.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {PRA_PORTAL_LINK,PRA_LOGIN_URL,isPraPortalUrl,createPraPortalLauncher} = require('../tr-filing-agent/pra-portal-window');
assert.equal(PRA_PORTAL_LINK,'taxrocket-connect://pra-portal');
assert.equal(PRA_LOGIN_URL,'https://e.pra.punjab.gov.pk/public/txplogin.xhtml');
for(const url of [PRA_LOGIN_URL,'https://e.pra.punjab.gov.pk/iris/home']) assert.equal(isPraPortalUrl(url),true);
for(const url of ['http://e.pra.punjab.gov.pk/','https://e.pra.punjab.gov.pk.evil.test/','https://e.pra.punjab.gov.pk:444/','https://e.pra.punjab.gov.pk@evil.test/','file:///tmp/a','javascript:alert(1)','invalid']) assert.equal(isPraPortalUrl(url),false);
const windows=[], dialogs=[];let response=0,busy=false, fail=false;
class Window {
 constructor(options){this.options=options;this.listeners={};this.webContents={handlers:{},on:(n,f)=>this.webContents.handlers[n]=f,setWindowOpenHandler:f=>this.popup=f};windows.push(this)}
 on(n,f){this.listeners[n]=f} isDestroyed(){return false} show(){this.shown=true} focus(){this.focused=true}
 async loadURL(url){this.url=url;if(fail)throw Error('synthetic failure')}
}
const dialog={async showMessageBox(_parent,options){dialogs.push(options);return {response}}};
(async()=>{
 const open=createPraPortalLauncher({BrowserWindow:Window,dialog,getParent:()=>null,isBusy:()=>busy});
 busy=true;await open();assert.equal(windows.length,0);
 busy=false;response=1;await open();assert.equal(windows.length,0);
 response=0;await open();assert.equal(windows.length,1);const win=windows[0];assert.equal(win.url,PRA_LOGIN_URL);
 assert.deepEqual(win.options.webPreferences,{partition:'pra-portal-only',nodeIntegration:false,contextIsolation:true,sandbox:true});
 for(const event of ['will-navigate','will-redirect']) {let blocked=false;win.webContents.handlers[event]({preventDefault(){blocked=true}},'https://evil.test');assert.equal(blocked,true);blocked=false;win.webContents.handlers[event]({preventDefault(){blocked=true}},PRA_LOGIN_URL);assert.equal(blocked,false)}
 assert.deepEqual(win.popup(),{action:'deny'});await open();assert.equal(windows.length,1);assert.equal(win.focused,true);
 win.listeners.closed();fail=true;await open();assert.equal(windows.length,2);assert.match(dialogs.at(-1).message,/could not be loaded/i);
 const main=fs.readFileSync(require.resolve('../tr-filing-agent/main.js'),'utf8');
 assert.ok(main.includes('rawValue === "taxrocket-connect://pra-portal"'));assert.ok(main.includes('void openPraPortal(); return true;'));
 assert.ok(JSON.parse(fs.readFileSync(require.resolve('../tr-filing-agent/package.json'),'utf8')).build.files.includes('pra-portal-window.js'));
 console.log('PRA portal-only launcher synthetic checks passed. No portal contacted.');
})().catch(e=>{console.error(e);process.exitCode=1});
