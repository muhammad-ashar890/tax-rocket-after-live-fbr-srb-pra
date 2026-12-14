/**
 * PRA must enter through the same Sales Tax wizard as FBR and SRB.
 *
 * Selecting PRA is an authority choice in the normal setup, and "Create return"
 * starts the monthly PRA return lifecycle in this same wizard. It must not drop
 * the owner into the separate preparation workspace, and it must never be sent
 * through the FBR/SRB month loader.
 *
 * Legacy non-monthly drafts keep their existing entry point: opening one by id
 * still shows the preparation workspace, because those drafts cannot become a
 * monthly filing and must never be silently converted, merged or deleted.
 *
 * Synthetic jsdom and mocked actions only. No browser, DB, portal or filing.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs'); const path = require('node:path'); const Module = require('node:module'); const ts = require('typescript');
const { JSDOM } = require('jsdom'); const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'http://localhost' });
global.window = dom.window; global.document = dom.window.document; global.navigator = dom.window.navigator; global.IS_REACT_ACT_ENVIRONMENT = true;
window.scrollTo = () => {}; window.confirm = () => true;
const React = require('react'); const { act } = React; const { createRoot } = require('react-dom/client');
require('./lib/sales-tax-test-kit.cjs');
const root = path.resolve(__dirname, '..');
const profile = require('../lib/sales-tax/profile.ts'); const figures = require('../lib/sales-tax/figures.ts');
const wrap = ({children}) => React.createElement('div', null, children);
const Btn = ({children, onClick, disabled, type, asChild}) => asChild ? children : React.createElement('button', { onClick, disabled, type: type || 'button' }, children);
const Card = ({label, onClick, selected}) => React.createElement('button', { onClick, 'data-selected': selected === true }, label);

let praProps = null; let openedReturn = null;
const log = { save: [], praStart: [], praLoad: [], generic: [], fbrLoad: [] };
const salesTaxActions = {
  saveSalesTaxProfileAction: async (input) => { log.save.push(input); return { success: true, businessId: 'b1' }; },
  startSalesTaxMonthAction: async (input) => { log.generic.push(input); throw Error('the FBR/SRB month loader must not be used for PRA'); },
  getSalesTaxFilingAction: async () => { log.fbrLoad.push(1); throw Error('the FBR loader must not be used for PRA'); },
  approveSalesTaxReturnAction: async () => ({ success: false, error: 'unused' }),
  saveSalesTaxFiguresAction: async () => ({ success: false, error: 'unused' }),
};
const praReturnActions = {
  startPraReturnAction: async (input) => { log.praStart.push(input); return { success: true, filingId: 'filing-1', draftId: 'monthly-draft', alreadyExisted: false }; },
  getPraReturnAction: async (filingId) => { log.praLoad.push(filingId); return { success: true, data: { filingId, draftId: 'monthly-draft', businessId: 'b1', businessName: 'Synthetic Business', registrationNo: '12345678', year: 2026, month: 11, status: 'DRAFT' } }; },
  listPraLegacyCandidatesAction: async () => ({ success: true, drafts: [] }),
};

const mocks = {
  'next/link': { __esModule: true, default: ({children, href}) => React.createElement('a', {href}, children) },
  '@/app/actions/sales-tax': salesTaxActions,
  '@/app/actions/sales-tax-pra-return': praReturnActions,
  '@/app/actions/sales-tax-srb': { getSrbFilingAction: async () => ({ success: false, error: 'unused' }) },
  '@/app/actions/sales-tax-bank': { getSalesTaxBankVerificationAction: async () => ({ success: false, error: 'unused' }) },
  '@/components/tax/taxrocket-logo': { TaxRocketLogo: () => null },
  '@/components/tax/filing/wizard-shell-layout': { WizardShellLayout: wrap },
  '@/components/tax/wizard-ui': { SelectableCard: Card, StepHeading: ({title}) => React.createElement('h2', null, title) },
  '@/components/ui/button': { Button: Btn },
  '@/lib/sales-tax/profile': profile, '@/lib/sales-tax/figures': figures,
  '@/lib/utils': { cn: (...x) => x.filter(Boolean).join(' ') },
  '@/lib/sales-tax/money': { formatRupees: () => '' },
  './figures-step': {}, './format': { formatIsoDate: (x) => x }, './review-step': {}, './sales-tax-bank-step': {}, './fbr-connect-step': {}, './srb/srb-flow': {},
  './invoice-steps': { EMPTY_INVOICES: {sales:null,purchases:null}, invoiceBlockers: () => [], problemCounts: () => ({}), invoiceSummaryRows: () => [] },
  './trace-drawer': { emitClientTrace: () => {}, SalesTaxTraceButton: () => null },
  './pra/pra-return-flow': { PraReturnFlow: ({data}) => { openedReturn = data; return React.createElement('div', null, 'PRA MONTHLY RETURN FLOW'); } },
  './pra/pra-preparation-workspace': { PraPreparationWorkspace: (props) => { praProps = props; return React.createElement('div', null, 'PRA SEPARATE WORKSPACE'); } },
};
const filename = path.join(root, 'components/tax/sales-tax/sales-tax-wizard.tsx');
const js = ts.transpileModule(fs.readFileSync(filename,'utf8'), { compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true} }).outputText;
const mod = new Module(filename,module); mod.filename=filename; mod.paths=Module._nodeModulePaths(path.dirname(filename)); const base=mod.require.bind(mod); mod.require=(id) => Object.hasOwn(mocks,id) ? mocks[id] : base(id); mod._compile(js, filename);
const { SalesTaxWizard } = mod.exports;
const btn = (name) => [...document.querySelectorAll('button')].find(el=>el.textContent.trim()===name);
const click = async (name) => { const target = btn(name); assert.ok(target, `missing button ${name}`); assert.equal(target.disabled, false, `${name} is disabled`); await act(async()=>target.click()); };

(async () => {
 const props = { currentYear:2026, currentMonth:12, todayIso:'2026-12-05', savedBusiness:{id:'b1',businessName:'Synthetic Business',registrationNo:'12345678',authorities:[]} };
 const el = createRoot(document.getElementById('root'));
 await act(async()=>el.render(React.createElement(SalesTaxWizard,props)));
 await click('Continue');
 assert.ok(btn('FBR (IRIS)')); assert.ok(btn('SRB (Sindh)')); assert.ok(btn('PRA (Punjab)'));

 // PRA is an ordinary authority choice: selecting it stays in the wizard and
 // never opens the separate preparation workspace.
 await act(async()=>btn('FBR (IRIS)').click());
 assert.equal(btn('FBR (IRIS)').getAttribute('data-selected'), 'true');
 await act(async()=>btn('PRA (Punjab)').click());
 assert.equal(btn('PRA (Punjab)').getAttribute('data-selected'), 'true', 'PRA must be selectable in the shared wizard');
 assert.equal(btn('FBR (IRIS)').getAttribute('data-selected'), 'false', 'PRA is one authority per return');
 assert.doesNotMatch(document.body.textContent, /PRA SEPARATE WORKSPACE/, 'selecting PRA must not leave the shared wizard');
 assert.equal(praProps, null, 'the preparation workspace must not be mounted by an authority choice');

 await click('Continue');
 await click('Continue');
 assert.match(document.body.textContent, /Nothing is calculated as an official liability, filed or paid/);

 // Create return starts the monthly PRA lifecycle inside this same wizard.
 await click('Create return');
 assert.deepEqual(log.save[0].authorities, ['PRA']);
 assert.deepEqual(log.praStart[0], { businessId: 'b1', year: 2026, month: 11 }, 'PRA must be created as a complete calendar month');
 assert.deepEqual(log.praLoad, ['filing-1']);
 assert.equal(log.generic.length, 0, 'PRA must not use the FBR/SRB month loader');
 assert.equal(log.fbrLoad.length, 0, 'PRA must not use the FBR return loader');
 assert.equal(openedReturn.draftId, 'monthly-draft');
 assert.match(document.body.textContent, /PRA MONTHLY RETURN FLOW/, 'the monthly return flow must open in the same wizard');
 assert.doesNotMatch(document.body.textContent, /PRA SEPARATE WORKSPACE/);
 await act(async()=>el.unmount());

 // A saved PRA business that also has other authorities must not prefill a
 // mixed selection, because PRA is exclusive per return.
 const mixed = createRoot(document.getElementById('root'));
 await act(async()=>mixed.render(React.createElement(SalesTaxWizard,{...props, savedBusiness:{...props.savedBusiness, authorities:['FBR','PRA']}})));
 await click('Continue');
 assert.equal(btn('FBR (IRIS)').getAttribute('data-selected'), 'true', 'an existing FBR/SRB prefill must survive unchanged');
 assert.equal(btn('PRA (Punjab)').getAttribute('data-selected'), 'false');
 await act(async()=>mixed.unmount());

 // Legacy non-monthly drafts keep their own entry point and owner-scoped id.
 praProps = null;
 const legacy = createRoot(document.getElementById('root'));
 await act(async()=>legacy.render(React.createElement(SalesTaxWizard,{...props, initialPraDraftId:'draft-owned'})));
 assert.equal(praProps.initialDraftId, 'draft-owned', 'a legacy draft id must still open that draft');
 assert.match(document.body.textContent, /PRA SEPARATE WORKSPACE/, 'legacy drafts keep the preparation workspace');
 assert.deepEqual(praProps.initialBusiness, {businessName:'Synthetic Business',registrationNo:'12345678'});
 // Leaving a legacy draft returns to the shared setup (which starts at its
 // first step), not to a dead end.
 await click('Back to sales tax setup');
 assert.doesNotMatch(document.body.textContent, /PRA SEPARATE WORKSPACE/, 'leaving the legacy draft must close the workspace');
 assert.ok(btn('Continue'), 'the owner must land back in the shared wizard setup');
 await act(async()=>legacy.unmount());

 const page = fs.readFileSync(path.join(root,'app/tax/sales-tax/page.tsx'),'utf8');
 assert.match(page,/getPraPreparationDraftsAction/); assert.match(page,/Preparation draft, not filed/); assert.match(page,/praDraft=\$\{encodeURIComponent\(draft\.id\)\}/);
 assert.ok(!page.includes('PRA_MONTHLY_RETURN_ENABLED'), 'the dashboard must not gate the linked-draft dedup behind a flag');
 assert.match(page,/filter\(\(draft\) => !draft\.salesTaxFilingId/, 'a linked monthly draft must be listed once, as a return');

 const reopen = fs.readFileSync(path.join(root,'app/tax/sales-tax/[id]/page.tsx'),'utf8');
 assert.match(reopen,/getPraReturnAction\(params\.id\)/);
 assert.ok(!reopen.includes('PRA_MONTHLY_RETURN_ENABLED'), 'reopen must not be gated behind a flag');
 assert.ok(!reopen.includes('[\n            ,'), 'reopen must not pass a sparse authorities array');

 const actions = fs.readFileSync(path.join(root,'app/actions/sales-tax-pra-preparation.ts'),'utf8');
 assert.match(actions,/findFirst\(\{\s*where:\s*\{\s*id:\s*draftId,\s*userId/);
 console.log('PRA unified entry passed: same-wizard authority choice, monthly create, no separate workspace for new drafts, legacy drafts still owner-scoped (jsdom/mocks, no real DB).');
})().catch(error=>{ console.error(error); process.exitCode=1; });
