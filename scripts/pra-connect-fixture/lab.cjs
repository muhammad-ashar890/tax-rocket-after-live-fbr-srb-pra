'use strict';
/**
 * SYNTHETIC FIXTURE LAB ONLY. This protocol and data are invented and have no
 * relationship to PRA. No export accepts a host, URL, credential, taxpayer
 * data, or port. Each run starts its own loopback-only, in-process server.
 * Not packaged, not used by the web app, desktop jobs, or production agents.
 */
const http=require('node:http');
const crypto=require('node:crypto');

const PATHS=Object.freeze(['/fixture/session','/fixture/period']);
const FIXTURE_ID='FIXTURE-TAXPAYER-001', FIXTURE_PERIOD='2026-11';
const TYPES=Object.freeze(['submission','acknowledgement','psid','payment']);
const CASES=new Set(['normal','empty','submission-only','payment-only','unavailable','wrong-authority','wrong-owner','wrong-period','unauthenticated','invalid-session','duplicate-event','unknown-event','invalid-event','unexpected-field','bad-json','redirect','oversize','http-error','timeout']);
const hasKeys=(o,keys)=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const unknownStatuses=()=>Object.fromEntries(TYPES.map(x=>[x,'unknown']));

/** Only requests made by this same-process lab server can be addressed here.
 * No redirects, cookies, credentials, request bodies, generic methods, generic
 * URLs or portal hostnames are supported. JSON response size is bounded. */
function readFixture(port,path,nonce,timeoutMs) {
  if(!Number.isInteger(port)||port<1||port>65535||!PATHS.includes(path)||!/^\w{32}$/.test(nonce)) return Promise.reject(Error('REQUEST'));
  return new Promise((resolve,reject)=>{
    let settled=false,size=0,chunks=[];
    const done=(err,value)=>{if(settled)return;settled=true;err?reject(err):resolve(value);};
    const req=http.request({hostname:'127.0.0.1',port,path,method:'GET',agent:false,headers:{accept:'application/json','x-fixture-nonce':nonce}},res=>{
      if(res.statusCode!==200||!/^application\/json(?:\s*;|$)/i.test(res.headers['content-type']||'')){res.resume();done(Error('RESPONSE'));return;}
      res.on('data',chunk=>{size+=chunk.length;if(size>8192){res.destroy();done(Error('SIZE'));return;}chunks.push(chunk);});
      res.on('end',()=>{try{done(null,JSON.parse(Buffer.concat(chunks).toString('utf8')))}catch{done(Error('JSON'));}});
      res.on('error',()=>done(Error('RESPONSE')));
    });
    req.on('error',()=>done(Error('NETWORK')));req.setTimeout(timeoutMs,()=>{req.destroy();done(Error('TIMEOUT'));});req.end();
  });
}

/** Test-only synthetic observation; never returns raw fixture payloads or IDs. */
async function observeFixture(port,nonce) {
  const statuses=unknownStatuses();
  try {
    const session=await readFixture(port,PATHS[0],nonce,500);
    if(!hasKeys(session,['authority','authenticated','taxpayer'])||session.authority!=='PRA-FIXTURE'||session.authenticated!==true||session.taxpayer!==FIXTURE_ID) return {source:'synthetic-fixture',connectedToPra:false,ok:false,reason:'session-not-matched',statuses};
    const period=await readFixture(port,PATHS[1],nonce,500);
    if(!hasKeys(period,['taxpayer','period','events'])||period.taxpayer!==FIXTURE_ID||period.period!==FIXTURE_PERIOD||!Array.isArray(period.events)||period.events.length>4) return {source:'synthetic-fixture',connectedToPra:false,ok:false,reason:'period-not-matched',statuses};
    const seen=new Set();
    for(const event of period.events) {
      if(!hasKeys(event,['kind','reported'])||!TYPES.includes(event.kind)||event.reported!==true||seen.has(event.kind)) return {source:'synthetic-fixture',connectedToPra:false,ok:false,reason:'events-not-understood',statuses:unknownStatuses()};
      seen.add(event.kind);
    }
    for(const kind of seen)statuses[kind]='observed-in-fixture';
    return {source:'synthetic-fixture',connectedToPra:false,ok:true,statuses};
  } catch {return {source:'synthetic-fixture',connectedToPra:false,ok:false,reason:'fixture-unavailable',statuses:unknownStatuses()};}
}

/** Starts and owns a private loopback fixture; caller can select only named,
 * predefined synthetic scenarios. No user data or external destinations. */
async function runFixtureScenario(name) {
  if(!CASES.has(name)) throw Error('Unknown fixture scenario');
  const nonce=crypto.randomBytes(16).toString('hex');
  const requests=[];let openSockets=new Set();
  const server=http.createServer((req,res)=>{
    requests.push({method:req.method,path:req.url});
    if(req.socket.remoteAddress!=='127.0.0.1'||req.method!=='GET'||req.headers['x-fixture-nonce']!==nonce||!PATHS.includes(req.url)){res.writeHead(403);res.end();return;}
    if(name==='timeout'){return;}
    if(name==='redirect'){res.writeHead(302,{location:'https://example.invalid/'});res.end();return;}
    if(name==='http-error'){res.writeHead(503);res.end();return;}
    res.setHeader('content-type','application/json');
    if(name==='bad-json'){res.end('{');return;}
    if(name==='oversize'){res.end(' '.repeat(10000));return;}
    if(req.url===PATHS[0]) {
      const session={authority:name==='wrong-authority'?'OTHER':'PRA-FIXTURE',authenticated:name!=='unauthenticated',taxpayer:name==='wrong-owner'?'FIXTURE-OTHER':FIXTURE_ID};
      if(name==='invalid-session')session.unexpected='not allowed';
      res.end(JSON.stringify(session));return;
    }
    const events=name==='empty'||name==='unavailable'?[]:name==='submission-only'?[{kind:'submission',reported:true}]:name==='payment-only'?[{kind:'payment',reported:true}]:name==='duplicate-event'?[{kind:'payment',reported:true},{kind:'payment',reported:true}]:name==='unknown-event'?[{kind:'mystery',reported:true}]:name==='invalid-event'?[{kind:'payment',reported:false}]:[{kind:'submission',reported:true},{kind:'acknowledgement',reported:true},{kind:'psid',reported:true},{kind:'payment',reported:true}];
    const data={taxpayer:FIXTURE_ID,period:name==='wrong-period'?'2026-10':FIXTURE_PERIOD,events};
    if(name==='unexpected-field')data.unexpected='not allowed';
    if(name==='unavailable'){res.statusCode=503;res.end('{}');return;}
    res.end(JSON.stringify(data));
  });
  server.on('connection',socket=>{openSockets.add(socket);socket.on('close',()=>openSockets.delete(socket));});
  try {
    await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
    const result=await observeFixture(server.address().port,nonce);
    return {result,requests};
  } finally {
    for(const s of openSockets)s.destroy();
    if(server.listening)await new Promise(resolve=>server.close(resolve));
  }
}
module.exports={runFixtureScenario};
