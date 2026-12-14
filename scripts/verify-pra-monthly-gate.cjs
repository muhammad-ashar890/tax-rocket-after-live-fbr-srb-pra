/**
 * PRA monthly returns must be reachable with no feature flag, and must still
 * fail closed without a session or a database.
 *
 * The removed `PRA_MONTHLY_RETURN_ENABLED` flag used to gate the whole monthly
 * flow. Deleting it is only safe if (a) nothing still reads it, (b) PRA is a
 * normal selectable authority, (c) the wizard routes PRA through the monthly
 * return lifecycle instead of the separate preparation workspace, and (d) the
 * server actions still refuse to touch data without an authenticated owner.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');

require.extensions['.ts'] = (m, f) => m._compile(ts.transpileModule(fs.readFileSync(f, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, f);
const resolve = Module._resolveFilename;
Module._resolveFilename = function (r, ...a) { return resolve.call(this, r.startsWith('@/') ? path.join(root, r.slice(2)) : r, ...a); };

// Any database access means the action did not fail closed on the missing
// session, so every prisma property read is a test failure.
const forbiddenPrisma = new Proxy({}, { get(_t, prop) { throw Error(`prisma.${String(prop)} must not be reached without a session`); } });
const load = Module._load;
Module._load = function (r, ...a) {
  if (r === '@/lib/auth') return { authOptions: {} };
  if (r === '@/lib/prisma') return { prisma: forbiddenPrisma };
  if (r === 'next-auth/next') return { getServerSession: async () => null };
  if (r === 'next/cache') return { revalidatePath() { throw Error('should not revalidate without a session'); } };
  return load.call(this, r, ...a);
};

const rollout = require('../lib/sales-tax/pra/rollout.ts');
const profile = require('../lib/sales-tax/profile.ts');
const actions = require('../app/actions/sales-tax-pra-return.ts');

// (a) the flag is gone, and the tax/payment constants were left alone
assert.equal(rollout.PRA_MONTHLY_RETURN_ENABLED, undefined, 'PRA_MONTHLY_RETURN_ENABLED must be removed, not flipped');
assert.equal(rollout.PRA_PREPARATION_WORKSPACE_ENABLED, true);
assert.equal(rollout.PRA_TAX_RULES_ENABLED, false, 'tax rules must stay disabled');
assert.equal(rollout.PRA_RETURN_CALCULATION_ENABLED, false, 'return calculation must stay disabled');
assert.equal(rollout.PRA_PAYMENT_ENABLED, false, 'payment must stay disabled');

// (b) PRA is a normal enabled authority with no flag behind it
const byCode = Object.fromEntries(profile.AUTHORITIES.map((a) => [a.code, a.enabled]));
assert.equal(byCode.PRA, true, 'PRA must be selectable without a flag');
assert.equal(byCode.FBR, true, 'FBR must stay enabled');
assert.equal(byCode.SRB, true, 'SRB must stay enabled');
assert.equal(byCode.KPRA, false, 'KPRA must stay coming-soon');
assert.equal(byCode.BRA, false, 'BRA must stay coming-soon');
assert.deepEqual(profile.validateAuthoritySelection(['PRA']), { ok: true, value: ['PRA'] });
assert.equal(profile.validateAuthoritySelection([]).ok, false);

// (c) nothing in app code still reads the removed flag, and the wizard sends
// PRA through the monthly lifecycle rather than the separate workspace
const offenders = [];
for (const dir of ['app', 'lib', 'components']) {
  const walk = (current) => {
    for (const entry of fs.readdirSync(path.join(root, current === '' ? dir : `${dir}/${current}`), { withFileTypes: true })) {
      const rel = current === '' ? entry.name : `${current}/${entry.name}`;
      if (entry.isDirectory()) { walk(rel); continue; }
      if (!/\.(ts|tsx)$/.test(entry.name)) continue;
      const text = fs.readFileSync(path.join(root, dir, rel), 'utf8');
      if (text.includes('PRA_MONTHLY_RETURN_ENABLED')) offenders.push(`${dir}/${rel}`);
    }
  };
  walk('');
}
assert.deepEqual(offenders, [], 'no app code may read the removed flag');

const wizard = fs.readFileSync(path.join(root, 'components/tax/sales-tax/sales-tax-wizard.tsx'), 'utf8');
assert.match(wizard, /startPraReturnAction\(\{ businessId: saved\.businessId/, 'wizard must start the monthly PRA return');
assert.match(wizard, /getPraReturnAction\(startedPra\.filingId\)/, 'wizard must load the linked monthly PRA return');
assert.match(wizard, /setPraData\(loaded\.data\)/, 'wizard must render the monthly PRA return flow');
assert.ok(!/authority\.code === "PRA" && !created/.test(wizard), 'PRA must not be routed to a separate workspace card');

const reopen = fs.readFileSync(path.join(root, 'app/tax/sales-tax/[id]/page.tsx'), 'utf8');
assert.match(reopen, /getPraReturnAction\(params\.id\)/, 'reopen must dispatch linked PRA months');
assert.ok(!/PRA_MONTHLY_RETURN_ENABLED/.test(reopen), 'reopen must not be gated');

// (d) all three actions fail closed with no session and never reach the database
(async () => {
  const started = await actions.startPraReturnAction({ businessId: 'x', year: 2024, month: 2 });
  assert.equal(started.success, false);
  assert.match(started.error, /Sign in/);
  const loaded = await actions.getPraReturnAction('x');
  assert.equal(loaded.success, false);
  assert.match(loaded.error, /not found/i);
  const candidates = await actions.listPraLegacyCandidatesAction({ businessId: 'x', year: 2024, month: 2 });
  assert.equal(candidates.success, false);
  assert.match(candidates.error, /not found/i);
  console.log('PRA monthly returns are live with no feature flag and still fail closed without a session or database.');
})().catch((e) => { console.error(e); process.exitCode = 1; });
