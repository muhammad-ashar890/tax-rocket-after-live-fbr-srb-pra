'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { initialFixtureWorkflow, advanceFixtureWorkflow } = require('./pra-connect-fixture/workflow.cjs');
const event = kind => ({kind,fixtureConfirmed:true});
const path = ['open','authenticate','match-taxpayer','match-period','review'];
test('synthetic workflow requires each step in order and never claims real PRA connection or filing',()=>{
  let state=initialFixtureWorkflow();
  for(const kind of path){const out=advanceFixtureWorkflow(state,event(kind));assert.equal(out.ok,true);state=out.workflow;assert.equal(state.connectedToPra,false);for(const k of ['submission','acknowledgement','psid','payment'])assert.equal(state[k],'unknown');}
  assert.equal(state.state,'review-ready');
  for(const kind of ['submit','pay','review','open'])assert.equal(advanceFixtureWorkflow(state,event(kind)).ok,false);
});
test('mismatch, failed assertion, unexpected input and illegal sequencing fail closed',()=>{
  let state=initialFixtureWorkflow();
  for(const kind of ['authenticate','match-taxpayer','match-period','review','submit','pay'])assert.equal(advanceFixtureWorkflow(state,event(kind)).ok,false);
  assert.equal(advanceFixtureWorkflow(state,{kind:'open',fixtureConfirmed:false}).ok,false);
  assert.equal(advanceFixtureWorkflow(state,{...event('open'),id:'sensitive'}).ok,false);
  assert.equal(advanceFixtureWorkflow({...state,connectedToPra:true},event('open')).ok,false);
  assert.equal(advanceFixtureWorkflow({...state,submission:'submitted'},event('open')).ok,false);
  state=advanceFixtureWorkflow(state,event('open')).workflow;
  assert.equal(advanceFixtureWorkflow(state,event('match-taxpayer')).ok,false);
  state=advanceFixtureWorkflow(state,event('authenticate')).workflow;
  assert.equal(advanceFixtureWorkflow(state,event('match-period')).ok,false);
  state=advanceFixtureWorkflow(state,event('match-taxpayer')).workflow;
  assert.equal(advanceFixtureWorkflow(state,{kind:'match-period',fixtureConfirmed:false}).ok,false);
});
test('independent synthetic workflows cannot affect one another',()=>{
  const a=initialFixtureWorkflow(),b=initialFixtureWorkflow();
  const advanced=advanceFixtureWorkflow(a,event('open')).workflow;
  assert.equal(a.state,'idle');assert.equal(b.state,'idle');assert.equal(advanced.state,'portal-open');
});
