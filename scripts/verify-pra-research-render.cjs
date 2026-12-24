const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const root = path.resolve(__dirname, '..');
function load(relative, replacements = {}) {
  const filename = path.join(root, relative);
  const source = fs.readFileSync(filename, 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX,
  }}).outputText;
  const loaded = new Module(filename, module);
  loaded.filename = filename;
  loaded.paths = Module._nodeModulePaths(path.dirname(filename));
  const originalRequire = loaded.require.bind(loaded);
  loaded.require = (id) => Object.hasOwn(replacements, id) ? replacements[id] : originalRequire(id);
  loaded._compile(compiled, filename);
  return loaded.exports;
}
const guidance = load('lib/sales-tax/pra/research-guidance.ts');
const { PraResearchGuidance } = load('components/tax/sales-tax/pra/pra-research-guidance.tsx', {
  '@/lib/sales-tax/pra/research-guidance': guidance,
});
const html = renderToStaticMarkup(React.createElement(PraResearchGuidance, { periodStart: '2025-01-01', periodEnd: '2025-01-31' }));
assert.match(html, /outside the compilation/);
assert.match(html, /not been authenticated as an official current edition/);
assert.match(html, /Rule 3 versus Rule 5A remains ambiguous/);
assert.match(html, /not a submitted return/);
assert.equal((html.match(/<details/g) || []).length, 10);
const within = renderToStaticMarkup(React.createElement(PraResearchGuidance, { periodStart: '2026-07-01', periodEnd: '2026-07-31' }));
assert.match(within, /does not establish legal effective dates/);
console.log('PRA research render checks passed (10 topics and period warnings).');
