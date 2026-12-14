// Isolated component test for the PRA invoice document panel: encrypted evidence
// upload, consent-gated AI extraction, and applying reviewed suggestions to the
// invoice form without ever overwriting a typed value silently.
// jsdom + mocked server actions; not a browser or database test.
const assert = require('node:assert/strict');
const fs = require('node:fs'); const path = require('node:path'); const Module = require('node:module'); const ts = require('typescript');
const { JSDOM } = require('jsdom');
const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'http://localhost' });
global.window = dom.window; global.document = dom.window.document; global.navigator = dom.window.navigator;
global.IS_REACT_ACT_ENVIRONMENT = true;
global.FormData = dom.window.FormData; global.File = dom.window.File; global.Blob = dom.window.Blob;
global.requestAnimationFrame = (cb) => setTimeout(cb, 0); global.cancelAnimationFrame = clearTimeout;
dom.window.HTMLElement.prototype.scrollIntoView = () => {};
let confirmAnswer = true; const confirmCalls = [];
dom.window.confirm = (message) => { confirmCalls.push(message); return confirmAnswer; };
global.confirm = dom.window.confirm;
const React = require('react'); const { act } = React; const { createRoot } = require('react-dom/client');
const rootDir = path.resolve(__dirname, '..');
function load(relative, replacements = {}) { const f = path.join(rootDir, relative); const m = new Module(f, module); m.filename = f; m.paths = Module._nodeModulePaths(path.dirname(f)); const orig = m.require.bind(m); m.require = (id) => Object.hasOwn(replacements, id) ? replacements[id] : orig(id); m._compile(ts.transpileModule(fs.readFileSync(f, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText, f); return m.exports; }

const work = load('lib/sales-tax/pra/workpapers.ts');
const extractMap = load('lib/sales-tax/pra/invoice-extract-map.ts', { './workpapers': work });
const Icon = () => React.createElement('svg', { 'data-icon': 'true' });
const icons = { FileSearch: Icon, Loader2: Icon, ShieldCheck: Icon, Upload: Icon };
const Button = (props) => React.createElement('button', { type: props.type ?? 'button', disabled: props.disabled, onClick: props.onClick, className: props.className, 'aria-label': props['aria-label'] }, props.children);

const uploadedInfo = { id: 'ev-1', category: 'SALES', fileName: 'invoice-7.pdf', mimeType: 'application/pdf', sizeBytes: 20480, createdAt: '2026-12-09T00:00:00.000Z', downloadUrl: '/api/pra-evidence/ev-1' };
let uploadCalls = []; let extractCalls = [];
let uploadResult = { success: true, evidence: uploadedInfo };
let extractResult = null;
const preparationActions = {
  uploadPraPreparationEvidenceAction: async (form) => { uploadCalls.push({ draftId: form.get('draftId'), category: form.get('category'), fileName: form.get('file')?.name }); return uploadResult; },
  extractPraEvidenceFieldsAction: async (evidenceId) => { extractCalls.push(evidenceId); return extractResult; },
};
const { PraInvoiceDocument } = load('components/tax/sales-tax/pra/pra-invoice-document.tsx', {
  '@/app/actions/sales-tax-pra-preparation': preparationActions,
  '@/components/ui/button': { Button },
  'lucide-react': icons,
  '@/lib/utils': { cn: (...parts) => parts.filter(Boolean).join(' ') },
  '@/lib/sales-tax/pra/invoice-extract-map': extractMap,
});

const fileInput = () => document.querySelector('input[aria-label="Choose an invoice PDF or image"]');
const byText = (text) => [...document.querySelectorAll('button')].find((button) => button.textContent.trim() === text);
const consentBox = () => document.querySelectorAll('input[type="checkbox"]')[0];
const suggestionBoxes = () => [...document.querySelectorAll('fieldset input[type="checkbox"]')];
const boxFor = (labelText) => suggestionBoxes().find((box) => box.closest('label').textContent.includes(labelText));
/** The live invoice form values. Passed by reference and never reassigned, exactly like the real parent. */
const formValues = {};
function resetForm(values = {}) { for (const key of Object.keys(formValues)) delete formValues[key]; Object.assign(formValues, values); }
// React drives a checkbox from its click event, so toggle by clicking.
async function tick(box, checked) { if (box.checked === checked) return; await act(async () => box.click()); }
async function setFile(name) { await act(async () => { Object.defineProperty(fileInput(), 'files', { value: [new dom.window.File(['bytes'], name, { type: 'application/pdf' })], configurable: true }); fileInput().dispatchEvent(new dom.window.Event('change', { bubbles: true })); }); }
async function upload(name) { await setFile(name); await act(async () => byText('Upload as encrypted evidence').click()); }
async function consentAndExtract() { await tick(consentBox(), true); await act(async () => byText('Extract visible fields (optional)').click()); }
function extraction(documentType, fields) { return { success: true, extraction: { documentType, notice: 'AI suggestions only. Verify every value against the original.', fields } }; }
const read = (key, value, confidence = 0.9, reason = 'Printed on the document') => ({ key, label: key.replace(/_/g, ' '), value, confidence, reason });

(async () => {
  const root = createRoot(document.getElementById('root'));
  const applied = []; const uploaded = []; const busyLog = []; const linkLog = []; const pendingLog = [];
  const onPendingFileChange = (value) => pendingLog.push(value);
  // Stands in for the invoice form, which owns the persisted link: the panel
  // reports a choice here and reads the stored value back on the next render.
  let linkedId = '';
  const render = (props) => act(async () => root.render(React.createElement(PraInvoiceDocument, {
    draftId: 'draft-1', direction: 'SALES', evidence: [], current: formValues,
    linkedEvidenceId: linkedId,
    onLinkedChange: (id) => { linkedId = id; linkLog.push(id); },
    onEvidenceUploaded: (info) => { uploaded.push(info); linkedId = info.id; },
    onApplied: (patch) => { applied.push(patch); Object.assign(formValues, patch); },
    onBusyChange: (value) => busyLog.push(value), onPendingFileChange, ...props,
  })));

  // --- before any file: nothing is sent anywhere ------------------------------
  resetForm();
  await render({ key: 'a' });
  assert.match(document.body.textContent, /Add the invoice document \(PDF, JPG or PNG\)/);
  assert.match(document.body.textContent, /encrypted in this draft by the existing PRA evidence feature/);
  assert.match(document.body.textContent, /Reading it with AI is optional/);
  assert.equal(fileInput().getAttribute('accept'), '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png');
  assert.equal(byText('Upload as encrypted evidence').disabled, true, 'no file chosen yet');
  assert.equal(document.body.textContent.includes('Google Gemini'), false, 'no consent text before a document exists');
  assert.equal(uploadCalls.length, 0); assert.equal(extractCalls.length, 0);

  // A chosen local file is unsaved until upload succeeds; clearing is explicit.
  await setFile('unuploaded.pdf');
  assert.equal(pendingLog.at(-1), true);
  assert.ok(byText('Clear selected file'));
  await act(async () => byText('Clear selected file').click());
  assert.equal(pendingLog.at(-1), false);
  assert.equal(byText('Upload as encrypted evidence').disabled, true);
  assert.equal(uploadCalls.length, 0, 'clearing does not upload');

  // --- upload reuses the existing encrypted evidence action --------------------
  await upload('invoice-7.pdf');
  assert.equal(pendingLog.at(-1), false, 'successful upload clears the pending file');
  assert.deepEqual(uploadCalls, [{ draftId: 'draft-1', category: 'SALES', fileName: 'invoice-7.pdf' }], 'the step decides the evidence category');
  assert.deepEqual(uploaded, [uploadedInfo], 'the parent keeps its evidence list current');
  assert.equal(extractCalls.length, 0, 'uploading never triggers AI extraction');
  assert.match(document.body.textContent, /saved encrypted in this draft and linked to this invoice form/);
  assert.match(document.body.textContent, /has not happened/, 'the notice states extraction did not run');
  assert.ok(busyLog.includes(true), 'the in-flight state was reported');
  assert.equal(busyLog.at(-1), false, 'and cleared afterwards');

  // --- extraction needs explicit consent first --------------------------------
  assert.match(document.body.textContent, /Google Gemini/);
  assert.match(document.body.textContent, /external AI service/);
  assert.match(document.body.textContent, /decrypted in server memory/);
  assert.equal(consentBox().checked, false);
  assert.equal(byText('Extract visible fields (optional)').disabled, true, 'consent gates the external call');
  extractResult = extraction('sales_invoice', [read('invoice_number', 'INV-77'), read('invoice_date', '2026-11-04')]);
  await act(async () => byText('Extract visible fields (optional)').click());
  assert.equal(extractCalls.length, 0, 'pressing it without consent must not send the file');
  assert.equal(byText('Extract visible fields (optional)').disabled, true, 'the button stays disabled until consent is given');
  assert.equal(suggestionBoxes().length, 0, 'and no suggestions exist yet');
  await consentAndExtract();
  assert.deepEqual(extractCalls, ['ev-1'], 'the saved evidence id, not a raw file, is sent');

  // --- suggestions are reviewed, and only empty fields start ticked ------------
  assert.match(document.body.textContent, /Suggested document type: sales invoice/);
  assert.match(document.body.textContent, /Temporary review · not saved/);
  assert.match(document.body.textContent, /90% model estimate/);
  assert.match(document.body.textContent, /Model confidence is not proof/);
  assert.equal(suggestionBoxes().length, 2);
  assert.equal(suggestionBoxes().every((box) => box.checked), true, 'both targets are empty, so both start ticked');
  assert.equal(applied.length, 0, 'nothing is copied into the form until the user applies it');

  // A value the user already typed is never ticked by default.
  resetForm({ number: 'TYPED-BY-HAND' });
  await render({ key: 'b' });
  await upload('invoice-8.pdf');
  await consentAndExtract();
  assert.equal(boxFor('Invoice number').checked, false, 'a field that already holds a value starts unticked');
  assert.equal(boxFor('Invoice date').checked, true);
  assert.match(document.body.textContent, /Would replace what you entered: “TYPED-BY-HAND”/);

  // Applying only the ticked suggestion leaves the typed value alone.
  await act(async () => byText('Apply ticked suggestions to the form').click());
  assert.deepEqual(applied.at(-1), { date: '2026-11-04' });
  assert.equal(formValues.number, 'TYPED-BY-HAND');
  assert.equal(confirmCalls.length, 0, 'no confirmation is needed when nothing is replaced');
  assert.match(document.body.textContent, /1 suggested value\(s\) copied into the form/);
  assert.match(document.body.textContent, /Nothing is saved until you save this invoice/);

  // Ticking the conflicting one asks first, and a refusal changes nothing.
  confirmAnswer = false;
  await tick(boxFor('Invoice number'), true);
  const appliedBefore = applied.length;
  await act(async () => byText('Apply ticked suggestions to the form').click());
  assert.equal(applied.length, appliedBefore, 'a declined confirmation must not change the form');
  assert.equal(formValues.number, 'TYPED-BY-HAND');
  assert.equal(confirmCalls.length, 1);
  assert.match(confirmCalls[0], /Replace 1 value\(s\) you already entered with the AI suggestions\?/);
  assert.match(confirmCalls[0], /Invoice number: “TYPED-BY-HAND” → “INV-77”/);
  assert.match(confirmCalls[0], /unverified suggestions/);
  confirmAnswer = true;
  await act(async () => byText('Apply ticked suggestions to the form').click());
  assert.equal(formValues.number, 'INV-77', 'accepting the confirmation applies it');
  assert.deepEqual(applied.at(-1), { date: '2026-11-04', number: 'INV-77' });

  // --- values that cannot be stored, and values that belong elsewhere ----------
  resetForm();
  await render({ key: 'c' });
  await upload('invoice-9.pdf');
  extractResult = extraction('purchase_invoice', [
    read('invoice_number', 'INV-9'),
    read('amount_before_tax', 'Rs 1,250.50'),
    read('total_shown', 'about 1400'),
    read('withholding_amount_shown', '75.00'),
    read('psid_shown', 'PSID-1'),
    read('seller_name', 'Some Seller'),
    read('quantity', '3'),
  ]);
  await consentAndExtract();
  assert.match(document.body.textContent, /read as a purchase invoice, but you are on the Sales invoices step/, 'a direction mismatch is flagged, never auto-corrected');
  assert.match(document.body.textContent, /1250\.50/, 'currency labels and separators are normalised for review');
  assert.match(document.body.textContent, /Could not be stored in “Total shown on invoice \(PKR\)” as read/, 'an unusable amount is shown, not dropped');
  assert.match(document.body.textContent, /about 1400/);
  assert.match(document.body.textContent, /Withholding workpaper — “Bank verification & evidence” step/);
  assert.match(document.body.textContent, /Portal evidence workpaper — “Bank verification & evidence” step/);
  assert.match(document.body.textContent, /This is the seller[’']s detail/, 'the other party on this direction is not applied');
  assert.match(document.body.textContent, /add it to “Source \/ review notes” yourself/, 'unmapped facts stay visible');
  const reviewed = extractMap.reviewPraInvoiceSuggestions(extractResult.extraction, 'SALES');
  assert.deepEqual(reviewed.applicable.map((item) => item.fieldKey).sort(), ['number', 'value'], 'only storable invoice fields are offered');
  assert.equal(reviewed.needsManual.length, 1);
  assert.equal(reviewed.notApplicable.length, 4);
  assert.equal(reviewed.cautions.length, 1);
  await act(async () => byText('Apply ticked suggestions to the form').click());
  assert.deepEqual(applied.at(-1), { number: 'INV-9', value: '1250.50' });
  assert.equal(formValues.total, undefined, 'an unreadable amount is never guessed into the form');

  // --- purchase direction maps the seller, not the buyer -----------------------
  resetForm();
  await render({ key: 'g', direction: 'PURCHASE' });
  await upload('bill-3.pdf');
  assert.equal(uploadCalls.at(-1).category, 'PURCHASES', 'the purchase step stores purchase evidence');
  extractResult = extraction('sales_invoice', [read('seller_name', 'Vendor Ltd'), read('seller_registration_number', '3520100123456'), read('buyer_name', 'My Business')]);
  await consentAndExtract();
  assert.match(document.body.textContent, /read as a sales invoice, but you are on the Purchase invoices step/);
  await act(async () => byText('Apply ticked suggestions to the form').click());
  assert.deepEqual(applied.at(-1), { counterparty: 'Vendor Ltd', counterpartyRegistration: '3520100123456' });
  assert.equal(formValues.counterparty, 'Vendor Ltd');
  assert.match(document.body.textContent, /This is the buyer[’']s detail/, 'the other side is listed, not applied');

  // --- reusing a document already saved in the draft ---------------------------
  resetForm(); linkedId = ''; linkLog.length = 0;
  const reusableEvidence = [uploadedInfo, { ...uploadedInfo, id: 'ev-2', category: 'WITHHOLDING', fileName: 'wh.pdf' }];
  await render({ key: 'd', evidence: reusableEvidence });
  const reuse = document.querySelector('select[aria-label="Use a document already saved in this draft"]');
  assert.ok(reuse, 'saved documents of this direction can be reused');
  assert.equal(reuse.querySelectorAll('option').length, 2, 'only same-direction evidence is offered');
  uploadCalls = []; extractCalls = [];
  await act(async () => { reuse.value = 'ev-1'; reuse.dispatchEvent(new dom.window.Event('change', { bubbles: true })); });
  assert.equal(uploadCalls.length, 0, 'reusing uploads nothing');
  assert.match(document.body.textContent, /is already saved in this draft and is now linked to this invoice form/);
  // The claim on screen has to be true: the form must actually receive the link,
  // otherwise the saved invoice stores no evidence at all.
  assert.deepEqual(linkLog, ['ev-1'], 'choosing a saved document links it to the invoice form');
  await render({ key: 'd1', evidence: reusableEvidence });
  assert.equal(document.querySelector('select[aria-label="Use a document already saved in this draft"]').value, 'ev-1', 'the panel shows the link the form stores');
  assert.equal(consentBox().checked, false, 'consent is asked again for each extraction');
  extractResult = extraction('sales_invoice', [read('invoice_number', 'INV-REUSED')]);
  await consentAndExtract();
  assert.deepEqual(extractCalls, ['ev-1']);
  assert.match(document.body.textContent, /INV-REUSED/);
  await act(async () => byText('Dismiss suggestions').click());
  assert.equal(suggestionBoxes().length, 0, 'suggestions can be dismissed without saving anything');
  assert.equal(applied.length, 4, 'dismissing applied nothing');

  // --- the parent owns the link, so the panel follows it both ways ------------
  await act(async () => { const chooser = document.querySelector('select[aria-label="Use a document already saved in this draft"]'); chooser.value = ''; chooser.dispatchEvent(new dom.window.Event('change', { bubbles: true })); });
  assert.deepEqual(linkLog.at(-1), '', 'clearing the choice unlinks the document instead of leaving a silent claim');
  await render({ key: 'd2', evidence: [] });
  assert.equal(document.querySelector('select[aria-label="Use a document already saved in this draft"]'), null, 'no reuse picker while the draft has no saved document of this direction');
  await render({ key: 'd3', evidence: reusableEvidence, linkedEvidenceId: 'ev-1' });
  assert.match(document.body.textContent, /invoice-7\.pdf/, 'opening an invoice that already has a document shows it in the panel');

  // --- failures are reported and change nothing --------------------------------
  resetForm();
  uploadResult = { success: false, error: 'This preparation draft has reached the 40-file evidence limit.' };
  await render({ key: 'e' });
  await upload('invoice-10.pdf');
  assert.match(document.body.textContent, /40-file evidence limit/);
  assert.equal(pendingLog.at(-1), true, 'a failed upload retains the pending file');
  assert.equal(consentBox(), undefined, 'no consent UI without a saved document');
  uploadResult = { success: true, evidence: uploadedInfo };
  extractResult = { success: false, error: 'AI extraction is not configured on this deployment.' };
  resetForm();
  await render({ key: 'f' });
  await upload('invoice-11.pdf');
  await consentAndExtract();
  assert.match(document.body.textContent, /AI extraction is not configured/);
  assert.equal(applied.length, 4, 'a failed extraction applies nothing');
  assert.equal(busyLog.at(-1), false);

  await act(async () => root.unmount());
  console.log('PRA invoice document panel: encrypted evidence upload, consent-gated extraction, review buckets, no silent overwrite, direction handling, reuse and failure paths passed (jsdom/mocked actions).');
})().catch((error) => { console.error(error); process.exitCode = 1; });
