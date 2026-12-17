const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const { resolveLaunchFlow } = require('../tr-filing-agent/launch-flow');
for (const value of [undefined, null, '', 'fbr', 'FBR']) assert.equal(resolveLaunchFlow(value), 'fbr');
assert.equal(resolveLaunchFlow('SRB'), 'srb');
assert.equal(resolveLaunchFlow('dld'), 'dld');
for (const value of ['pra', 'unknown', ' fbr', false, 0, {}, []]) assert.equal(resolveLaunchFlow(value), null);
const main = fs.readFileSync(path.join(root, 'tr-filing-agent/main.js'), 'utf8');
const slice = main.slice(main.indexOf('function applyLaunchUrl('), main.indexOf('async function ensureTrustedDeviceRegistration()'));
assert.ok(slice.includes('function applyLaunchPayload'));
let launches = 0, duplicateChecks = 0, statuses = [];
const context = { URL, resolveLaunchFlow, sameLaunchAlreadyOpening: () => { duplicateChecks++; return true; },
  focusPortalWindow: () => { launches++; }, pushStatus: (...v) => statuses.push(v),
  // H2-A allowlist is covered by verify-h2-apiurl-allowlist.cjs; this test
  // exercises the flow/duplicate guards, so the guard always passes here.
  isApiBaseUrlAllowed: () => true };
vm.createContext(context); vm.runInContext(slice, context);
// Reject before duplicate-launch handling as well as before changing state or opening any portal.
for (const flow of ['pra', 'unknown']) {
  assert.equal(context.applyLaunchUrl(`taxrocket-connect://start?flow=${flow}`), false);
  assert.equal(context.applyLaunchPayload({flow}), false);
}
assert.equal(context.applyLaunchUrl('taxrocket-connect://start?flow=fbr&flow=pra'), false);
assert.equal(launches, 0); assert.equal(duplicateChecks, 0); assert.equal(statuses.length, 5);
// Existing recognized authorities and legacy missing-flow launches retain their duplicate handling.
for (const flow of ['fbr','srb','dld']) {
  assert.equal(context.applyLaunchUrl(`taxrocket-connect://start?flow=${flow}`), true);
  assert.equal(context.applyLaunchPayload({flow}), true);
}
assert.equal(context.applyLaunchUrl('taxrocket-connect://start'), true);
assert.equal(context.applyLaunchPayload({}), true);
assert.equal(launches, 8);
const pkg = JSON.parse(fs.readFileSync(path.join(root,'tr-filing-agent/package.json'),'utf8'));
assert.ok(pkg.build.files.includes('launch-flow.js'), 'packaged agent must include flow guard');
console.log('Agent launch guard checks passed; unsupported/PRA flows rejected before duplicate handling; FBR/SRB/DLD and legacy preserved.');
