'use strict';
/**
 * Synthetic PRA workflow model for development tests only.
 * No portal access, credentials, real taxpayer IDs, persisted state, driver,
 * or production authorization. The event assertions are invented fixtures;
 * they do not prove that PRA exposes these states or permits automation.
 */
const EVENTS = Object.freeze({
  'idle': 'open',
  'portal-open': 'authenticate',
  'authenticated': 'match-taxpayer',
  'taxpayer-matched': 'match-period',
  'period-matched': 'review',
});
const NEXT = Object.freeze({
  'idle': 'portal-open',
  'portal-open': 'authenticated',
  'authenticated': 'taxpayer-matched',
  'taxpayer-matched': 'period-matched',
  'period-matched': 'review-ready',
});
function initialFixtureWorkflow() {
  return Object.freeze({ state: 'idle', connectedToPra: false, submission: 'unknown', acknowledgement: 'unknown', psid: 'unknown', payment: 'unknown' });
}
function advanceFixtureWorkflow(current, event) {
  const keys = ['state','connectedToPra','submission','acknowledgement','psid','payment'];
  if (!current || typeof current !== 'object' || Array.isArray(current) ||
      Object.keys(current).length !== keys.length || keys.some(k => !Object.hasOwn(current,k)) ||
      current.connectedToPra !== false || ['submission','acknowledgement','psid','payment'].some(k => current[k] !== 'unknown') ||
      !Object.hasOwn(EVENTS,current.state) || !event || typeof event !== 'object' || Array.isArray(event) ||
      Object.keys(event).length !== 2 || !Object.hasOwn(event,'kind') || !Object.hasOwn(event,'fixtureConfirmed') ||
      event.kind !== EVENTS[current.state] || event.fixtureConfirmed !== true) {
    return { ok: false, error: 'fixture-transition-rejected', connectedToPra: false };
  }
  return { ok: true, workflow: Object.freeze({ ...current, state: NEXT[current.state] }) };
}
module.exports = { initialFixtureWorkflow, advanceFixtureWorkflow };
