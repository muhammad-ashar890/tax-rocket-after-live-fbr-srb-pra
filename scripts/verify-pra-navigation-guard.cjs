/**
 * PRA history guard: both browser paths must protect unsaved work.
 *
 * Chromium exposes the Navigation API and can cancel a same-document
 * traversal before the app unmounts. Firefox and Safari do not, so the guard
 * falls back to a same-URL history sentinel: the first pop lands while the URL
 * is still the PRA route, and the guard either stays (unsaved/in-flight) or
 * completes the departure (clean). This suite pins both paths, the in-flight
 * "no choice offered" rule, and the case where history itself is unavailable.
 *
 * Synthetic jsdom only. No browser, database, portal or live filing.
 */
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
require('./lib/sales-tax-test-kit.cjs');

function makeEnv({ withNavigationApi }) {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'http://localhost/tax/sales-tax/draft-1' });
  global.window = dom.window;
  global.document = dom.window.document;
  if (withNavigationApi) dom.window.navigation = new dom.window.EventTarget();
  else Object.defineProperty(dom.window, 'navigation', { value: undefined, configurable: true });

  const calls = { push: 0, back: 0, confirm: 0 };
  const realPush = dom.window.history.pushState.bind(dom.window.history);
  dom.window.history.pushState = (...args) => { calls.push += 1; return realPush(...args); };
  dom.window.history.back = () => { calls.back += 1; };
  dom.window.confirm = () => { calls.confirm += 1; return calls.confirmResult === true; };
  calls.confirmResult = false;

  const popstate = () => dom.window.dispatchEvent(new dom.window.Event('popstate'));
  const traverse = ({ sameDocument = true, cancelable = true, navigationType = 'traverse' } = {}) => {
    const event = new dom.window.Event('navigate', { cancelable });
    event.navigationType = navigationType;
    event.destination = { sameDocument };
    dom.window.navigation.dispatchEvent(event);
    return event;
  };
  return { dom, calls, popstate, traverse, url: () => dom.window.location.href };
}

const guard = require('../lib/sales-tax/pra/navigation-guard.ts');
const { hasNavigationApi, installPraHistoryGuard } = guard;

// --- detection -------------------------------------------------------------
{
  const env = makeEnv({ withNavigationApi: true });
  assert.equal(hasNavigationApi(), true, 'Chromium-like window must be detected');
  void env;
}
{
  makeEnv({ withNavigationApi: false });
  assert.equal(hasNavigationApi(), false, 'Firefox/Safari-like window must be detected as unsupported');
}

// --- Navigation API path: cancels the traversal, pushes no sentinel --------
{
  const env = makeEnv({ withNavigationApi: true });
  const remove = installPraHistoryGuard(() => true);
  assert.equal(env.calls.push, 0, 'Navigation API path must not need a history sentinel');
  assert.equal(env.traverse().defaultPrevented, true, 'unsaved work must cancel same-document traversal');
  assert.equal(env.calls.back, 0);
  remove();
  assert.equal(env.traverse().defaultPrevented, false, 'cleanup must stop cancelling');
}
{
  const env = makeEnv({ withNavigationApi: true });
  let blocked = false;
  const remove = installPraHistoryGuard(() => blocked);
  assert.equal(env.traverse().defaultPrevented, false, 'clean state must allow traversal');
  blocked = true;
  assert.equal(env.traverse().defaultPrevented, true);
  // Only same-document traversals are this guard's job; cross-document
  // departures belong to beforeunload, and non-cancelable events cannot be
  // prevented, so neither may be treated as blocked here.
  blocked = true;
  assert.equal(env.traverse({ sameDocument: false }).defaultPrevented, false);
  assert.equal(env.traverse({ cancelable: false }).defaultPrevented, false);
  assert.equal(env.traverse({ navigationType: 'push' }).defaultPrevented, false);
  remove();
}

// --- fallback path: sentinel keeps the user on the route -------------------
{
  const env = makeEnv({ withNavigationApi: false });
  const before = env.url();
  const remove = installPraHistoryGuard(() => true);
  assert.equal(env.calls.push, 1, 'fallback must install one same-URL sentinel');
  assert.equal(env.url(), before, 'sentinel must not change the visible URL');

  // In-flight work blocks outright and never offers a choice.
  env.popstate();
  assert.equal(env.calls.confirm, 0, 'in-flight work must not offer to discard');
  assert.equal(env.calls.push, 2, 'blocked pop must restore the sentinel');
  assert.equal(env.calls.back, 0, 'blocked pop must not continue the traversal');
  assert.equal(env.url(), before, 'blocked pop must stay on the PRA route');

  // Repeated presses each get their own decision (no swallowed events).
  env.popstate();
  assert.equal(env.calls.push, 3);
  assert.equal(env.calls.back, 0);
  remove();
}
{
  const env = makeEnv({ withNavigationApi: false });
  // Dirty state asks first; cancelling keeps the work.
  const remove = installPraHistoryGuard(() => !window.confirm('Leave this return?'));
  env.calls.confirmResult = false;
  env.popstate();
  assert.equal(env.calls.confirm, 1, 'unsaved work must ask before leaving');
  assert.equal(env.calls.back, 0, 'cancelling must not leave');
  assert.equal(env.calls.push, 2, 'cancelling must restore the sentinel');

  // Accepting completes the departure.
  env.calls.confirmResult = true;
  env.popstate();
  assert.equal(env.calls.confirm, 2);
  assert.equal(env.calls.back, 1, 'accepted discard must complete the traversal');
  remove();
}
{
  const env = makeEnv({ withNavigationApi: false });
  // Clean state leaves normally, with exactly one pass-through pop.
  const remove = installPraHistoryGuard(() => false);
  env.popstate();
  assert.equal(env.calls.confirm, 0, 'clean state must not prompt');
  assert.equal(env.calls.back, 1, 'clean back press must leave the route');
  assert.equal(env.calls.push, 1, 'clean departure must not add sentinels');
  remove();
  env.popstate();
  assert.equal(env.calls.back, 1, 'cleanup must stop intercepting pops');
}

// --- history unavailable: fail safe, do not crash --------------------------
{
  const env = makeEnv({ withNavigationApi: false });
  env.dom.window.history.pushState = () => { throw new Error('history unavailable'); };
  const remove = installPraHistoryGuard(() => true);
  assert.doesNotThrow(() => env.popstate(), 'popstate with no history must not throw');
  assert.equal(env.calls.back, 0, 'must not fabricate a departure it cannot protect');
  assert.doesNotThrow(() => remove());
}
{
  const env = makeEnv({ withNavigationApi: false });
  // A throw while restoring the sentinel must also be contained.
  const remove = installPraHistoryGuard(() => true);
  env.dom.window.history.pushState = () => { throw new Error('history unavailable'); };
  assert.doesNotThrow(() => env.popstate());
  remove();
}

// --- pass-through bookkeeping cannot swallow a later press -----------------
// A completed departure calls history.back(), which in a real browser fires its
// own popstate. If that event never arrives (no earlier entry), the flag must
// clear by itself so the owner's next press is evaluated on its own merits.
(async () => {
  const env = makeEnv({ withNavigationApi: false });
  // Faithful mock: back() delivers its own popstate on a later microtask.
  env.dom.window.history.back = () => {
    env.calls.back += 1;
    queueMicrotask(() => env.dom.window.dispatchEvent(new env.dom.window.Event('popstate')));
  };
  const settle = async () => { await Promise.resolve(); await Promise.resolve(); };

  let blocked = false;
  const remove = installPraHistoryGuard(() => blocked);
  env.popstate();
  await settle();
  assert.equal(env.calls.back, 1, 'clean pop must complete the departure');
  assert.equal(env.calls.push, 1, 'a completed departure must not add a sentinel');

  // The departure's own popstate consumed the pass-through, so the next press
  // is judged fresh rather than being waved through.
  blocked = true;
  env.popstate();
  await settle();
  assert.equal(env.calls.back, 1, 'a later blocked press must not be swallowed by the earlier departure');
  assert.equal(env.calls.push, 2, 'a later blocked press must restore the sentinel');
  remove();

  // No earlier entry: back() fires nothing, so the self-heal must clear it.
  const stuck = makeEnv({ withNavigationApi: false });
  stuck.dom.window.history.back = () => { stuck.calls.back += 1; };
  let stuckBlocked = false;
  const removeStuck = installPraHistoryGuard(() => stuckBlocked);
  stuck.popstate();
  assert.equal(stuck.calls.back, 1);
  await new Promise((resolve) => setTimeout(resolve, 5));
  stuckBlocked = true;
  stuck.popstate();
  assert.equal(stuck.calls.push, 2, 'a dead-ended departure must not swallow the next press');
  assert.equal(stuck.calls.back, 1);
  removeStuck();

  console.log('PRA history guard passed: Navigation API cancel path and Firefox/Safari sentinel fallback both protect unsaved and in-flight work.');
})().catch((error) => { console.error(error); process.exitCode = 1; });
