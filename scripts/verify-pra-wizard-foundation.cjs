// Focused PRA wizard structure check. No browser, tax rule or portal assertion.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const file = path.join(__dirname, '..', 'components/tax/sales-tax/pra/pra-wizard-steps.ts');
const mod = new Module(file, module);
mod.filename = file;
mod.paths = Module._nodeModulePaths(path.dirname(file));
mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, file);
const { PRA_WIZARD_STEPS, praWizardStepIndex } = mod.exports;
const ids = PRA_WIZARD_STEPS.map((item) => item.id);
assert.equal(new Set(ids).size, ids.length, 'step IDs must be unique');
assert.deepEqual(ids, ['business','authorities','month','setupReview','sales','purchases','checks','bankEvidence','figures','returnReview','handoff']);
assert.deepEqual(PRA_WIZARD_STEPS.map((item) => item.label), ['Business details','Authorities','Return month','Review','Sales invoices','Purchase invoices','Check problems','Bank verification & evidence','Your figures','Review return','PRA Connect']);
ids.forEach((id, index) => assert.equal(praWizardStepIndex(id), index));
assert.throws(() => praWizardStepIndex('not-a-step'), /Unknown PRA wizard step/);
console.log('PRA wizard foundation: unique step IDs, expected labels/order and fail-closed lookup PASS');
