// Real shared rail component, rendered with jsdom. UI only; no browser or DB.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const { JSDOM } = require('jsdom');
const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'http://localhost' });
global.window = dom.window; global.document = dom.window.document; global.navigator = dom.window.navigator; global.IS_REACT_ACT_ENVIRONMENT = true;
const React = require('react'); const { act } = React; const { createRoot } = require('react-dom/client');
const icon = (name) => () => React.createElement('svg', { 'data-icon': name });
const icons = Object.fromEntries(['Check','ChevronDown','ChevronUp','AlertTriangle','CheckCircle2'].map((name) => [name, icon(name)]));
const file = path.join(__dirname, '..', 'components/tax/wizard-ui.tsx');
const mod = new Module(file, module); mod.filename = file; mod.paths = Module._nodeModulePaths(path.dirname(file));
const base = mod.require.bind(mod); mod.require = (id) => id === 'lucide-react' ? icons : id === '@/lib/utils' ? { cn: (...a) => a.filter(Boolean).join(' ') } : base(id);
mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText, file);
const { WizardStepsRail, WizardStepsRailCompact } = mod.exports;
const findButton = (text) => [...document.querySelectorAll('nav button')].find((node) => node.textContent.includes(text));
(async () => {
  const root = createRoot(document.getElementById('root')); const clicks = [];
  const items = [
    { label: 'Setup complete', completed: true, current: false },
    { label: 'Visited invoice', completed: false, current: false, canNavigate: true },
    { label: 'Current review', completed: false, current: true },
    { label: 'Upcoming', completed: false, current: false },
  ];
  await act(async () => root.render(React.createElement(WizardStepsRail, { items, onItemClick: (i) => clicks.push(i) })));
  assert.ok(findButton('Setup complete')); assert.equal(findButton('Setup complete').querySelectorAll('[data-icon="Check"]').length, 1);
  const visited = findButton('Visited invoice'); assert.ok(visited, 'visited step must be clickable');
  assert.equal(visited.querySelectorAll('[data-icon="Check"]').length, 0, 'visiting must not display a completion check');
  assert.equal(findButton('Upcoming'), undefined); assert.equal(findButton('Current review'), undefined);
  await act(async () => visited.click()); assert.deepEqual(clicks, [1]);
  // FBR/SRB and other existing callers do not pass canNavigate: preserve old behavior.
  await act(async () => root.render(React.createElement(WizardStepsRail, { items: [
    {label:'Completed legacy', completed:true,current:false},
    {label:'Incomplete legacy', completed:false,current:false},
  ], onItemClick: (i) => clicks.push(i) })));
  assert.ok(findButton('Completed legacy')); assert.equal(findButton('Incomplete legacy'), undefined);
  // Compact rail delegates to the same behavior after expansion.
  await act(async () => root.render(React.createElement(WizardStepsRailCompact, { items, onItemClick: (i) => clicks.push(i) })));
  assert.match(document.body.textContent, /Step 3 of 4/);
  const toggle = [...document.querySelectorAll('button')].find((n) => n.textContent.includes('View all steps'));
  await act(async () => toggle.click()); assert.ok(findButton('Visited invoice')); assert.equal(findButton('Visited invoice').querySelectorAll('[data-icon="Check"]').length, 0);
  await act(async () => root.unmount());
  console.log('Phase 2 rail: visited navigation, no false completion ticks, compact and legacy behavior PASS (jsdom).');
})().catch((e) => { console.error(e); process.exitCode = 1; });
