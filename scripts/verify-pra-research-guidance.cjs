const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const filename = path.join(root, 'lib/sales-tax/pra/research-guidance.ts');
const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const loaded = new Module(filename, module);
loaded.filename = filename;
loaded.paths = Module._nodeModulePaths(path.dirname(filename));
loaded._compile(compiled, filename);
const { PRA_RESEARCH_TOPICS: topics, praResearchPeriodNotice: notice } = loaded.exports;
assert.deepEqual(topics.map((topic) => topic.id), ['classification', 'hospitality', 'input', 'credit-timing', 'advertising-credit', 'withholding', 'collection', 'dates', 'nil-revision', 'eims']);
assert.match(topics.find(t=>t.id==='credit-timing').reference,/audit confirmation/);
assert.match(topics.find(t=>t.id==='advertising-credit').reference,/13\(2\)/);
for (const topic of topics) {
  assert.ok(topic.title && topic.reference && topic.review && topic.source);
  if (topic.sourceUrl) assert.match(topic.sourceUrl, /^https:\/\/(?:e\.pra\.punjab\.gov\.pk|punjablaws\.punjab\.gov\.pk|punjabcode\.punjab\.gov\.pk)\//);
}
assert.match(notice('', ''), /valid working period/);
assert.match(notice('2026-02-30', '2026-03-31'), /valid working period/);
assert.match(notice('2026-09-30', '2026-09-01'), /valid working period/);
assert.match(notice('2026-07-01', '2027-06-30'), /does not establish legal effective dates/);
assert.match(notice('2026-06-30', '2026-07-01'), /outside/);
assert.match(notice('2027-06-30', '2027-07-01'), /outside/);
assert.match(topics.find((topic) => topic.id === 'withholding').review, /ambiguous/);
assert.match(topics.find((topic) => topic.id === 'withholding').reference, /Rule 2\(1\)\(f\)\(i\)/);
const collection = topics.find((topic) => topic.id === 'collection');
assert.match(collection.reference, /100% of the tax/);
assert.match(collection.reference, /clubs.*50%/);
assert.match(collection.review, /No current merchant return field/);
assert.doesNotMatch(collection.reference, /8%|5%|MCC/);
assert.match(topics.find((topic) => topic.id === 'input').reference, /notwithstanding section 16C/);
assert.match(topics.find((topic) => topic.id === 'dates').review, /not calculated deadlines/);
assert.match(topics.find((topic) => topic.id === 'nil-revision').review, /not a submitted return/);
const workspace = fs.readFileSync(path.join(root, 'components/tax/sales-tax/pra/pra-preparation-workspace.tsx'), 'utf8');
assert.match(workspace, /<PraResearchGuidance periodStart=\{setup.periodStart\} periodEnd=\{setup.periodEnd\} \/>/);
const ui = fs.readFileSync(path.join(root, 'components/tax/sales-tax/pra/pra-research-guidance.tsx'), 'utf8');
assert.match(ui, /Nothing below determines your tax/);
assert.doesNotMatch(ui, /useState|fetch\(|Action\(|localStorage|sessionStorage/);
console.log('PRA research guidance checks passed (reference only; no state changes).');
