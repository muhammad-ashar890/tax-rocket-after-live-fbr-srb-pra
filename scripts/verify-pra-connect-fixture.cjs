'use strict';
const assert=require('node:assert/strict');
const {runFixtureScenario}=require('./pra-connect-fixture/lab.cjs');
const unknown={submission:'unknown',acknowledgement:'unknown',psid:'unknown',payment:'unknown'};
(async()=>{
  const normal=await runFixtureScenario('normal');
  assert.deepEqual(normal.result,{source:'synthetic-fixture',connectedToPra:false,ok:true,statuses:{submission:'observed-in-fixture',acknowledgement:'observed-in-fixture',psid:'observed-in-fixture',payment:'observed-in-fixture'}});
  assert.deepEqual(normal.requests,[{method:'GET',path:'/fixture/session'},{method:'GET',path:'/fixture/period'}]);
  const empty=await runFixtureScenario('empty');assert.equal(empty.result.ok,true);assert.deepEqual(empty.result.statuses,unknown);
  const submission=await runFixtureScenario('submission-only');assert.deepEqual(submission.result.statuses,{...unknown,submission:'observed-in-fixture'},'submission must not imply payment or acknowledgement');
  const payment=await runFixtureScenario('payment-only');assert.deepEqual(payment.result.statuses,{...unknown,payment:'observed-in-fixture'},'payment must not imply filing or acknowledgement');
  for(const name of ['wrong-authority','wrong-owner','unauthenticated','invalid-session']){const x=await runFixtureScenario(name);assert.equal(x.result.ok,false,name);assert.equal(x.result.reason,'session-not-matched',name);assert.equal(x.requests.length,1,name);assert.deepEqual(x.result.statuses,unknown,name);}
  const period=await runFixtureScenario('wrong-period');assert.equal(period.result.reason,'period-not-matched');assert.deepEqual(period.result.statuses,unknown);
  for(const name of ['duplicate-event','unknown-event','invalid-event']){const x=await runFixtureScenario(name);assert.equal(x.result.reason,'events-not-understood',name);assert.deepEqual(x.result.statuses,unknown,name);}
  assert.equal((await runFixtureScenario('unexpected-field')).result.reason,'period-not-matched');
  for(const name of ['unavailable','bad-json','redirect','oversize','http-error','timeout']){const x=await runFixtureScenario(name);assert.equal(x.result.reason,'fixture-unavailable',name);assert.deepEqual(x.result.statuses,unknown,name);assert.ok(x.requests.every(r=>r.method==='GET'));}
  await assert.rejects(()=>runFixtureScenario('https://e.pra.punjab.gov.pk/'),/Unknown fixture scenario/);
  for(const result of await Promise.all(Array.from({length:8},()=>runFixtureScenario('normal'))))assert.deepEqual(result,normal,'parallel fixture sessions are isolated and deterministic');
  console.log('PRA Connect synthetic fixture: loopback GET-only contract, separate statuses, identity/period mismatch, errors, duplicates, redirects and session isolation PASS. No PRA contacted.');
})().catch(e=>{console.error(e);process.exitCode=1});
