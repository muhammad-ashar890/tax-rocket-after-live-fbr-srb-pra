const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const { JSDOM } = require('jsdom');
const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'http://localhost' });
global.window = dom.window; global.document = dom.window.document; global.navigator = dom.window.navigator;
global.IS_REACT_ACT_ENVIRONMENT = true; dom.window.confirm = () => true;
const React = require('react');
const { act } = React;
const { createRoot } = require('react-dom/client');
const rootDir = path.resolve(__dirname, '..');
function load(relative, replacements = {}) {
  const filename = path.join(rootDir, relative);
  const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  const mod = new Module(filename, module); mod.filename = filename; mod.paths = Module._nodeModulePaths(path.dirname(filename));
  const base = mod.require.bind(mod); mod.require = (id) => Object.hasOwn(replacements, id) ? replacements[id] : base(id);
  mod._compile(compiled, filename); return mod.exports;
}
const work = load('lib/sales-tax/pra/workpapers.ts');
const arithmetic = load('lib/sales-tax/pra/invoice-arithmetic.ts');
const saved = []; let changed = 0;
const fakeActions = {
  listPraWorkpapersAction: async () => ({ success: true, workpapers: saved.slice() }),
  savePraWorkpaperAction: async (input) => {
    const parsed = work.validatePraWorkpaper(input.kind, input.data);
    if (!parsed.ok) return { success: false, error: parsed.error };
    saved.push({ id: `w${saved.length + 1}`, kind: input.kind, data: parsed.data, evidenceId: input.evidenceId, revision: 1, updatedAt: '2026-12-05T00:00:00.000Z' });
    return { success: true };
  },
  deletePraWorkpaperAction: async () => { saved.pop(); return { success: true }; },
};
const Icon = () => React.createElement('svg', { 'data-icon': 'true' });
const icons = { Download: Icon, FileSpreadsheet: Icon, Loader2: Icon, Paperclip: Icon, Pencil: Icon, Plus: Icon, Trash2: Icon, Upload: Icon, FileSearch: Icon, ShieldCheck: Icon };
const Button = (props) => React.createElement('button', { type: props.type ?? 'button', disabled: props.disabled, onClick: props.onClick, className: props.className, 'aria-label': props['aria-label'] }, props.children);
const { PraManualWorkpapers } = load('components/tax/sales-tax/pra/pra-manual-workpapers.tsx', {
  '@/app/actions/sales-tax-pra-workpapers': { ...fakeActions, importPraInvoiceWorkpapersAction: async () => ({ success: false, error: 'not used in this mode', rowErrors: [] }) },
  '@/lib/sales-tax/pra/workpapers': work,
  '@/lib/sales-tax/pra/invoice-arithmetic': arithmetic,
  '@/lib/sales-tax/pra/workpaper-export': { buildPraWorkpaperCsv: () => 'test' },
  // Presentational imports shared with the SRB entries step; the invoice step
  // itself is covered by verify-pra-scoped-invoice-ui.cjs.
  '@/components/ui/button': { Button },
  'lucide-react': icons,
  '@/lib/utils': { cn: (...parts) => parts.filter(Boolean).join(' ') },
  '@/lib/sales-tax/pra/invoice-sheet': { buildPraInvoiceImportTemplate: (direction) => `template:${direction}`, MAX_PRA_IMPORT_ROWS: 500 },
  '@/components/tax/sales-tax/srb/srb-entry-field': load('components/tax/sales-tax/srb/srb-entry-field.tsx'),
  './pra-invoice-document': { PraInvoiceDocument: () => React.createElement('div', { 'data-stub': 'invoice-document' }) },
});
function inputValue(el, value) {
  const proto = el.tagName === 'SELECT' ? window.HTMLSelectElement.prototype : window.HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
  el.dispatchEvent(new window.Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
}
(async () => {
  const root = createRoot(document.getElementById('root'));
  await act(async () => { root.render(React.createElement(PraManualWorkpapers, { draftId: 'd1', evidence: [], onChanged: () => { changed++; } })); });
  assert.match(document.body.textContent, /ordinary text/);
  const labels = [...document.querySelectorAll('label')];
  const field = (text) => labels.find((label) => label.textContent.includes(text)).querySelector('input, select');
  await act(async () => {
    inputValue(field('Invoice direction'), 'SALES');
    inputValue(field('Invoice number'), 'INV-123');
    inputValue(field('Invoice date'), '2026-11-12');
  });
  await act(async () => { document.querySelector('form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })); });
  assert.equal(saved.length, 1); assert.equal(saved[0].data.number, 'INV-123'); assert.equal(changed, 1);
  assert.match(document.body.textContent, /INV-123/); assert.match(document.body.textContent, /no tax or filing decision/);
  const withholding = [...document.querySelectorAll('button')].find((b) => b.textContent === 'Withholding');
  await act(async () => withholding.dispatchEvent(new window.MouseEvent('click', { bubbles: true })));
  assert.match(document.body.textContent, /Invoice verification \(user recorded\)/);
  assert.match(document.body.textContent, /Deposit evidence \(user recorded\)/);
  await act(async () => [...document.querySelectorAll('button')].find((b) => b.textContent === 'Annexure notes').click());
  assert.match(document.body.textContent, /not an official Annex C\/C1 form/);
  const annexName = [...document.querySelectorAll('label')].find((label) => label.textContent.includes('Annexure name or identifier')).querySelector('input');
  await act(async () => { inputValue(annexName, 'Annex C'); document.querySelector('form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })); });
  assert.equal(saved.length, 2); assert.equal(saved[1].kind, 'ANNEXURE_NOTE'); assert.equal(saved[1].data.annexureName, 'Annex C');
  await act(async () => { root.unmount(); });
  console.log('PRA workpaper UI interaction passed with mocked actions (jsdom; no database).');
})().catch((error) => { console.error(error); process.exitCode = 1; });
