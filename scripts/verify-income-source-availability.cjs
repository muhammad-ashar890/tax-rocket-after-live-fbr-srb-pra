// Offline checks of policy and real server-action entry points; no DB or network.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
function compile(file, requireFn) {
  const source = fs.readFileSync(path.join(root, file), 'utf8');
  const code = ts.transpileModule(source, {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText;
  const module = {exports:{}};
  const context = {module,exports:module.exports,require:requireFn,console,FormData,process,JSON,Number,Set,Array,String,Boolean};
  vm.runInNewContext(code, context, {filename:file});
  return module.exports;
}
const policy = compile('lib/tax/income-source-visibility.ts', require);
const actions = compile('app/actions/filing.ts', (name) => {
  if (name === '@/lib/tax/income-source-visibility') return policy;
  if (name === '@/lib/tax/tax-year-period') return {isSupportedTaxYear: x => x === 2026};
  if (name.startsWith('@/') || name.startsWith('next/')) return {};
  if (name === 'next-auth/next') return {};
  return require(name);
});
const disabled = ['property_rent','bank_profit','dividend','capital_gains','agriculture','foreign_income_assets','aop_company_links','other_income','imports','advance_tax'];
function form(source) { const f=new FormData(); f.set('taxYear','2026'); f.append('incomeSources',source); return f; }
test('exactly ten normal income sources disabled, four available', () => {
  for (const s of disabled) assert.equal(policy.isComingSoonIncomeSource(s),true,s);
  for (const s of ['salary','pension','services','business']) assert.equal(policy.isComingSoonIncomeSource(s),false,s);
  assert.equal(policy.COMING_SOON_INCOME_SOURCES.length,10);
});
test('existing separate category unchanged by normal-income policy', () => {
  assert.equal(policy.validateAvailableIncomeSources(['sales_tax_fed_withholding']),null);
});
test('policy cannot be bypassed by client feature flag and fails on wrong input shape', () => {
  process.env.NEXT_PUBLIC_TAXROCKET_ALL_INCOME_SOURCES='true';
  assert.ok(policy.validateAvailableIncomeSources(['salary','dividend']));
  delete process.env.NEXT_PUBLIC_TAXROCKET_ALL_INCOME_SOURCES;
  assert.ok(policy.validateAvailableIncomeSources('salary'));
  assert.ok(policy.validateAvailableIncomeSources([null]));
});
for (const s of disabled) test(`server actions reject modified request: ${s}`, async () => {
  for (const action of [actions.createFilingDraftAction,actions.saveFilingDraftAction]) {
    const result=await action(form(s)); assert.equal(result.success,false); assert.match(result.error,/not available yet/i);
  }
  const result=await actions.updateFilingDraftAction('test-draft',{incomeSources:[s],incomeSubcategorySelections:[]});
  assert.equal(result.success,false);assert.match(result.error,/not available yet/i);
});
test('UI uses a disabled native button and shared guard', () => {
  const ui=fs.readFileSync(path.join(root,'components/tax/filing/wizard-setup-step.tsx'),'utf8');
  const card=fs.readFileSync(path.join(root,'components/tax/wizard-ui.tsx'),'utf8');
  const wizard=fs.readFileSync(path.join(root,'components/tax/filing/filing-wizard.tsx'),'utf8');
  assert.match(ui,/disabled=\{isComingSoonIncomeSource\(source\.value\)\}/);
  assert.match(card,/disabled=\{disabled\}/);assert.match(card,/Coming soon/);
  assert.match(wizard,/if \(isComingSoonIncomeSource\(value\)\) return/);
});
