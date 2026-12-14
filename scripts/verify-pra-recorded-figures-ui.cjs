// Point-in-time UI behavior with mocked server action; not a live browser or DB.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), Module = require('node:module'), ts = require('typescript');
const { JSDOM } = require('jsdom');
const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'http://localhost' });
global.window = dom.window; global.document = dom.window.document; global.navigator = dom.window.navigator; global.IS_REACT_ACT_ENVIRONMENT = true;
const React = require('react'), { act } = React, { createRoot } = require('react-dom/client');
const rootDir = path.resolve(__dirname, '..');
function load(rel, mocks = {}) {
  const file = path.join(rootDir, rel), m = new Module(file, module); m.filename = file; m.paths = Module._nodeModulePaths(path.dirname(file));
  const original = m.require.bind(m); m.require = (id) => Object.hasOwn(mocks, id) ? mocks[id] : original(id);
  m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX } }).outputText, file);
  return m.exports;
}
const arithmetic = load('lib/sales-tax/pra/invoice-arithmetic.ts');
const summary = load('lib/sales-tax/pra/workpaper-summary.ts', {'./invoice-arithmetic':arithmetic});
const groups = load('lib/sales-tax/pra/annexure-preparation.ts');
const pending = [];
const actions = { getPraCalculationSnapshotAction: (id) => new Promise((resolve) => pending.push({ id, resolve })) };
const { PraRecordedFigures } = load('components/tax/sales-tax/pra/pra-recorded-figures.tsx', { '@/app/actions/sales-tax-pra-calculation': actions, '@/lib/sales-tax/pra/workpaper-summary': summary, '@/lib/sales-tax/pra/annexure-preparation': groups });
const props = { draftId: 'one', periodStart: '2026-03-01', periodEnd: '2026-03-31' };
const row = (id, direction, value, tax, date = '2026-03-10') => ({ id, kind: 'INVOICE', data: { direction, number:id, date, value, tax }, evidenceId:null, revision:1, updatedAt:'' });
const response = (rows = [], start = props.periodStart, end = props.periodEnd) => ({ success:true, periodStart:start, periodEnd:end, rows, capital:[], fingerprint:'a'.repeat(64) });
const reload = () => [...document.querySelectorAll('button')].find((b) => b.textContent === 'Reload figures');
(async () => {
  const root = createRoot(document.getElementById('root'));
  await act(async () => root.render(React.createElement(PraRecordedFigures, props)));
  assert.match(document.body.textContent, /Loading saved figures/); assert.equal(reload().disabled, true);
  await act(async () => pending[0].resolve(response([{...row('a','SALES','100.10','16.02'),data:{...row('a','SALES','100.10','16.02').data,returnGroup:'DOMESTIC'}}, row('b','SALES','0.02','','2026-02-01'), {...row('c','PURCHASE','20','0.00'),data:{...row('c','PURCHASE','20','0.00').data,returnGroup:'IMPORTED_GOODS'}}])));
  assert.match(document.body.textContent, /Rs 100\.12/); assert.match(document.body.textContent, /Rs 16\.02/);
  assert.match(document.body.textContent, /Partial: 1 missing/); assert.match(document.body.textContent, /Rs 0\.00/);
  assert.match(document.body.textContent, /not verified PRA return figures or tax payable/i); assert.match(document.body.textContent, /outside the month/i);
  assert.match(document.body.textContent, /Domestic sales · possible Annex C · 1 record/); assert.match(document.body.textContent, /Value enteredRs 100\.10Tax enteredRs 16\.02/); assert.match(document.body.textContent, /Value enteredRs 20\.00Tax enteredRs 0\.00/); assert.match(document.body.textContent, /Tax enteredNot entered\s*\(1 missing\)/); assert.match(document.body.textContent, /Imported goods · possible Annex B · 1 record/); assert.match(document.body.textContent, /Sales needing grouping · 1 record/); assert.match(document.body.textContent, /not prepared annexures/i);
  await act(async () => reload().click()); assert.doesNotMatch(document.body.textContent, /Rs 100\.12/, 'old amount cleared on reload');
  await act(async () => pending[1].resolve({ success:false, error:'Cannot load complete snapshot.' }));
  assert.match(document.body.textContent, /Cannot load complete snapshot/); assert.doesNotMatch(document.body.textContent, /Rs 100\.12/);
  await act(async () => reload().click()); await act(async () => pending[2].resolve(response([])));
  assert.match(document.body.textContent, /No records/); assert.match(document.body.textContent, /not prove completeness or a nil return/i); assert.doesNotMatch(document.body.textContent, /Rs 0\.00/);
  await act(async () => reload().click()); await act(async () => pending[3].resolve(response([row('s','SALES','9','1')], '2026-02-01','2026-02-28')));
  assert.match(document.body.textContent, /period does not match/); assert.doesNotMatch(document.body.textContent, /Rs 9\.00/);
  await act(async () => root.render(React.createElement(PraRecordedFigures, {...props,draftId:'old'})));
  await act(async () => root.render(React.createElement(PraRecordedFigures, {...props,draftId:'new'})));
  await act(async () => pending[5].resolve(response([row('new','SALES','42','2')])));
  await act(async () => pending[4].resolve(response([row('old','SALES','99','4')])));
  assert.match(document.body.textContent, /Rs 42\.00/); assert.doesNotMatch(document.body.textContent, /Rs 99\.00/);
  await act(async () => root.unmount());
  console.log('Recorded figures: partial/zero/empty, error, period mismatch and reverse response PASS (jsdom/mocked action).');
})().catch((e) => { console.error(e); process.exitCode = 1; });
