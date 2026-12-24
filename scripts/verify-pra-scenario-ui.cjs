const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const { JSDOM } = require('jsdom');
const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'http://localhost' });
global.window = dom.window; global.document = dom.window.document; global.navigator = dom.window.navigator; global.IS_REACT_ACT_ENVIRONMENT = true;
const React = require('react'); const { act } = React; const { createRoot } = require('react-dom/client');
const baseDir = path.resolve(__dirname, '..');
function load(relative, imports = {}) {
  const filename = path.join(baseDir, relative);
  const js = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  const mod = new Module(filename, module); mod.filename = filename; mod.paths = Module._nodeModulePaths(path.dirname(filename));
  const base = mod.require.bind(mod); mod.require = (id) => Object.hasOwn(imports, id) ? imports[id] : base(id); mod._compile(js, filename); return mod.exports;
}
const scenario = load('lib/sales-tax/pra/scenario-tools.ts'); const research = load('lib/sales-tax/pra/research-guidance.ts');
const { PraScenarioTools } = load('components/tax/sales-tax/pra/pra-scenario-tools.tsx', {'./pra-service-catalogue':load('components/tax/sales-tax/pra/pra-service-catalogue.tsx',{'@/docs/pra-research-2026-12-21/gap-review/PRA_Service_Rates_Corrected.json':{default:require('../docs/pra-research-2026-12-21/gap-review/PRA_Service_Rates_Corrected.json')}}), '@/lib/sales-tax/pra/scenario-tools': scenario, '@/lib/sales-tax/pra/research-guidance': research });
const set = (el, value) => { Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(el, value); el.dispatchEvent(new window.Event('input', { bubbles: true })); };
(async () => {
  const root = createRoot(document.getElementById('root'));
  await act(async () => { root.render(React.createElement(PraScenarioTools, { periodStart: '2026-12-01', periodEnd: '2026-12-31' })); });
  assert.match(document.body.textContent, /2027-01-15/); assert.match(document.body.textContent, /Not validated due dates/);
  const inputs = [...document.querySelectorAll('input')];
  const click = async prefix => act(async () => {
    const button = [...document.querySelectorAll('button')].find(b => b.textContent.startsWith(prefix));
    assert.ok(button, prefix);
    button.click();
  });
  const search = async term => act(async () => set(document.querySelector('input[type="search"]'), term));
  await click('Find a service rate');
  assert.match(document.body.textContent, /75 matches/);
  for (const code of ['PS-2S-P2-1', 'PS-2S-P3-8']) {
    await search(code);
    await click(code + ' /');
    assert.match(document.body.textContent, /No percentage applied/);
  }
  for (const [code, label, expected] of [['FS-6','Government registration service','0'],['PS-2S-P3-1','Other payment method','16'],['PS-2S-P3-26','Other dealer','5']]) {
    await search(code);
    await click(code + ' /');
    await click(label);
    assert.equal(inputs[1].value, expected);
    await click('Find a service rate');
  }
  await search('98012000');
  await click('PS-2S-P3-4 /');
  await click('Use 8% as an assumption');
  assert.equal(inputs[1].value, '8');
  const field = label => [...document.querySelectorAll('label')].find(el => el.textContent.startsWith(label)).querySelector('input,select');
  const choose = async (label, value) => act(async () => {
    const el = field(label);
    el.value = value;
    el.dispatchEvent(new window.Event('change', { bubbles: true }));
  });
  await act(async () => {
    set(field('Confirmed due date'),'2027-01-18');
    set(field('Filing date'),'2027-02-03');
  });
  assert.match(document.body.textContent, /Estimated penalty PKR 10,200.00/);
  assert.match(document.body.textContent, /13,200.00/);
  await choose('Estimate type','payment');
  assert.equal(field('Confirmed due date').value,'');
  await act(async () => {
    set(field('Confirmed due date'),'2027-01-15');
    set(field('Payment date'),'2027-02-01');
    set(field('Tax due excluding'),'300000');
  });
  assert.match(document.body.textContent,/Enter an annual rate/);
  await act(async () => set(field('Annual inter-bank'),'14'));
  assert.match(document.body.textContent,/Estimated surcharge PKR 139.73/);
  await choose('Supplying establishment','foreign');
  await choose('Place of use','punjab');
  await choose('Punjab resident','yes');
  assert.match(document.body.textContent,/Imported service/);
  await choose('Supplying establishment','punjab');
  assert.match(document.body.textContent,/Punjab provider review/);
  assert.doesNotMatch(document.body.textContent,/Imported service/);
  await act(async () => { set(inputs[0], '100000'); set(inputs[1], '16'); });
  await act(async () => { document.querySelector('form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })); });
  assert.match(document.body.textContent, /16,000\.00/); assert.match(document.body.textContent, /Not tax payable/);
  await act(async () => { set(inputs[0], '200000'); });
  assert.doesNotMatch(document.body.textContent, /Illustrative tax: Rs 16,000\.00/);
  await act(async () => { root.render(React.createElement(PraScenarioTools, { periodStart: '2026-06-01', periodEnd: '2026-06-30' })); });
  assert.match(document.body.textContent, /Illustrate the 90% research reference/);
  await act(async () => { document.querySelector('input[type="checkbox"]').click(); });
  const eligible = [...document.querySelectorAll('input')].find(el => el.parentElement.textContent.includes('Assumed eligible input'));
  await act(async () => { set(eligible, '20000'); document.querySelector('form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })); });
  assert.match(document.body.textContent, /Illustrative 90% of scenario tax: Rs 28,800\.00/);
  await act(async () => { root.render(React.createElement(PraScenarioTools, { periodStart: '2026-07-01', periodEnd: '2026-07-31' })); });
  assert.match(document.body.textContent, /Illustrate the 80% research reference/);
  assert.doesNotMatch(document.body.textContent, /28,800\.00/);
  assert.equal(document.querySelector('input[type="checkbox"]').checked, false);
  await act(async () => { root.render(React.createElement(PraScenarioTools, { periodStart: '2026-06-30', periodEnd: '2026-07-01' })); });
  assert.match(document.body.textContent, /Cap illustration is unavailable/);
  assert.equal(document.querySelector('input[type="checkbox"]'), null);
  await act(async () => { root.render(React.createElement(PraScenarioTools, { periodStart: '2025-01-01', periodEnd: '2025-01-31' })); });
  assert.match(document.body.textContent, /limited to the compilation/); assert.doesNotMatch(document.body.textContent, /2025-02-15/);
  await click('Find a service rate');
  await search('restaurant');
  await click('PS-2S-P3-4 /');
  assert.match(document.body.textContent, /Outside the catalogue period/);
  assert.doesNotMatch(document.body.textContent, /Use 8% as an assumption/);
  await act(async () => { root.unmount(); });
  console.log('PRA scenario UI interaction passed (jsdom; no portal).');
})().catch((error) => { console.error(error); process.exitCode = 1; });
