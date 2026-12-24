// Isolated step-component test; not a complete wizard/browser test.
// Covers the SRB-style invoice step: on-demand form, saved-rows table, bulk
// import card, dirty tracking, failed-save preservation, direction isolation and
// the legacy/non-invoice modes staying unchanged.
const assert = require('node:assert/strict');
const fs = require('node:fs'); const path = require('node:path'); const Module = require('node:module'); const ts = require('typescript');
const {JSDOM} = require('jsdom');
const dom = new JSDOM('<!doctype html><div id="root"></div>',{url:'http://localhost'});
global.window=dom.window; global.document=dom.window.document; global.navigator=dom.window.navigator; global.File=dom.window.File; global.Blob=dom.window.Blob; global.FormData=dom.window.FormData; global.IS_REACT_ACT_ENVIRONMENT=true; window.confirm=()=>true;
// Same browser shims the other jsdom suites use: the step scrolls to the first invalid box.
global.requestAnimationFrame=cb=>setTimeout(cb,0); global.cancelAnimationFrame=clearTimeout; dom.window.HTMLElement.prototype.scrollIntoView=()=>{}; dom.window.HTMLElement.prototype.focus=function(){};
const React=require('react'); const {act}=React; const {createRoot}=require('react-dom/client'); const rootDir=path.resolve(__dirname,'..');
function load(relative,replacements={}) {const f=path.join(rootDir,relative);const m=new Module(f,module);m.filename=f;m.paths=Module._nodeModulePaths(path.dirname(f));const orig=m.require.bind(m);m.require=id=>Object.hasOwn(replacements,id)?replacements[id]:orig(id);m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX}}).outputText,f);return m.exports;}
const work=load('lib/sales-tax/pra/workpapers.ts');const arithmetic=load('lib/sales-tax/pra/invoice-arithmetic.ts');
const Icon=()=>React.createElement('svg',{'data-icon':'true'});
const icons={Download:Icon,FileSpreadsheet:Icon,Loader2:Icon,Paperclip:Icon,Pencil:Icon,Plus:Icon,Trash2:Icon,Upload:Icon,FileSearch:Icon,ShieldCheck:Icon};
const Button=(props)=>React.createElement('button',{type:props.type??'button',disabled:props.disabled,onClick:props.onClick,className:props.className,'aria-label':props['aria-label']},props.children);
let saved=[{id:'s',kind:'INVOICE',data:{direction:'SALES',number:'SALE-1',date:'2024-02-01',counterparty:'Buyer One',value:'1000.00',tax:'150.00'},revision:1,evidenceId:null},{id:'p',kind:'INVOICE',data:{direction:'PURCHASE',number:'BUY-1',date:'2024-02-01'},revision:1,evidenceId:null},{id:'w',kind:'WITHHOLDING',data:{invoiceNumber:'WITHHELD'},revision:1,evidenceId:null}], lastInput, lastImport, dirty=[], busy=[], failNextSave=false, listFail=false, changed=0, duplicatePreview=false, importCalls=0;
const actions={listPraWorkpapersAction:async()=>listFail?({success:false,error:'Could not load the complete invoice list.'}):({success:true,workpapers:saved.slice()}),savePraWorkpaperAction:async(input)=>{lastInput=input;if(failNextSave){failNextSave=false;return{success:false,error:'Synthetic save failed'};}const parsed=work.validatePraWorkpaper(input.kind,input.data);if(!parsed.ok)return{success:false,error:parsed.error};saved.push({id:`added-${saved.length}`,kind:input.kind,data:parsed.data,revision:1,evidenceId:input.evidenceId});return{success:true};},deletePraWorkpaperAction:async()=>({success:true}),importPraInvoiceWorkpapersAction:async(form)=>{importCalls++;lastImport={draftId:form.get('draftId'),direction:form.get('direction'),repeatFingerprint:form.get('repeatFingerprint')};if(duplicatePreview && !form.get('repeatFingerprint'))return{success:false,error:'Possible repeated invoices need your review. Nothing was imported.',rowErrors:[],repeatFingerprint:'a'.repeat(64),repeatWarnings:['Possible repeated invoice; review the source.']};return{success:true,importedCount:2,skippedBlankRows:1,skippedCommentRows:3,warnings:['Row 2 — Invoice date: date read as day/month/year and converted to YYYY-MM-DD. Check it against the original document.','Skipped template note row(s): 2, 3, 4.']};}};
// Real document component with mocked upload/extraction actions: this exercises
// pending-file signalling all the way into the invoice form and wizard callback.
const extractMap=load('lib/sales-tax/pra/invoice-extract-map.ts',{'./workpapers':work});
let uploadFailed=false,uploadCalls=0;
const uploaded={id:'ev-synthetic',category:'SALES',fileName:'synthetic.pdf',mimeType:'application/pdf',sizeBytes:1,createdAt:'2024-02-01',downloadUrl:'/synthetic'};
const prep={uploadPraPreparationEvidenceAction:async()=>{uploadCalls++;return uploadFailed?{success:false,error:'Synthetic upload failed'}:{success:true,evidence:uploaded};},extractPraEvidenceFieldsAction:async()=>({success:false,error:'Not requested'})};
const documentPanel=load('components/tax/sales-tax/pra/pra-invoice-document.tsx',{'@/app/actions/sales-tax-pra-preparation':prep,'@/components/ui/button':{Button},'lucide-react':icons,'@/lib/utils':{cn:(...parts)=>parts.filter(Boolean).join(' ')},'@/lib/sales-tax/pra/invoice-extract-map':extractMap}).PraInvoiceDocument;
const {PraManualWorkpapers}=load('components/tax/sales-tax/pra/pra-manual-workpapers.tsx',{'@/app/actions/sales-tax-pra-workpapers':actions,'@/lib/sales-tax/pra/scenario-tools':load('lib/sales-tax/pra/scenario-tools.ts'),'@/lib/sales-tax/pra/workpapers':work,'@/lib/sales-tax/pra/invoice-arithmetic':arithmetic,'@/lib/sales-tax/pra/workpaper-export':{buildPraWorkpaperCsv:()=>'csv'},'@/components/ui/button':{Button},'lucide-react':icons,'@/lib/utils':{cn:(...parts)=>parts.filter(Boolean).join(' ')},'@/lib/sales-tax/pra/invoice-sheet':{buildPraInvoiceImportTemplate:(direction)=>`template:${direction}`,MAX_PRA_IMPORT_ROWS:500},'@/components/tax/sales-tax/srb/srb-entry-field':load('components/tax/sales-tax/srb/srb-entry-field.tsx'),'/pra-invoice-document':{PraInvoiceDocument:documentPanel},'./pra-invoice-document':{PraInvoiceDocument:documentPanel}});
function setInput(el,value){const proto=el.tagName==='SELECT'?window.HTMLSelectElement.prototype:window.HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(el,value);el.dispatchEvent(new window.Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));}
// SrbEntryField links label -> control with htmlFor, like the SRB entries step.
const field=(name)=>{const label=[...document.querySelectorAll('label')].find(x=>x.textContent.trim().replace(/\s*\*$/,'')===name);assert.ok(label,`no field labelled ${name}`);const control=document.getElementById(label.getAttribute('for'));assert.ok(control,`no control wired to ${name}`);return control;};
const byText=(text)=>[...document.querySelectorAll('button')].find(x=>x.textContent.trim()===text);
const byLabel=(label)=>document.querySelector(`[aria-label="${label}"]`);
(async()=>{const root=createRoot(document.getElementById('root')); const onDirtyChange=value=>dirty.push(value); const onBusyChange=value=>busy.push(value); const onChanged=()=>{changed+=1;};
 const render=(props)=>act(async()=>root.render(React.createElement(PraManualWorkpapers,{draftId:'d',evidence:[],onChanged,onDirtyChange,onBusyChange,...props})));

 // --- sales step: SRB-style closed state -----------------------------------
 await render({key:'sales',invoiceDirection:'SALES'});
 assert.ok(document.querySelector('[data-pra-invoice-step="SALES"]'),'the invoice step must announce its direction');
 assert.ok(document.querySelector('[aria-label="Add the invoice document"]')===null,'the form is closed until the user opens it');
 assert.match(document.body.textContent,/SALE-1/,'a saved sales invoice is listed');
 assert.equal(document.body.textContent.includes('No sales invoices recorded yet'),false,'a step with rows shows the table, not the empty state');
 assert.match(document.body.textContent,/Buyer One/);
 assert.doesNotMatch(document.body.textContent,/BUY-1|WITHHELD/,'other directions and kinds stay out of this step');
 assert.equal(document.querySelector('[aria-label="Workpaper type"]'),null,'no kind switcher on a direction step');
 assert.equal([...document.querySelectorAll('label')].some(x=>x.textContent.includes('Invoice direction')),false,'direction is set by the step, never by the user');
 assert.equal(byLabel('Change SALE-1').tagName,'BUTTON','SRB-style row actions');
 assert.equal(byLabel('Remove SALE-1').tagName,'BUTTON');
 assert.ok(document.querySelector('table caption.sr-only'),'the table keeps a screen-reader caption');
 assert.equal(dirty.at(-1),false); assert.equal(busy.at(-1),false);
 // A failed list refresh must not show stale rows, a false zero, or a false empty state.
 listFail=true;await act(async()=>byText('Reload').click());
 assert.match(document.body.textContent,/Could not load the complete invoice list/);assert.doesNotMatch(document.body.textContent,/SALE-1/);assert.doesNotMatch(document.body.textContent,/No sales invoices recorded yet/);assert.doesNotMatch(document.body.textContent,/0 saved/);assert.equal(byText('Add a sales invoice').disabled,true);
 listFail=false;await act(async()=>byText('Reload').click());assert.match(document.body.textContent,/SALE-1/);assert.equal(byText('Add a sales invoice').disabled,false);


 // --- bulk import card ------------------------------------------------------
 assert.match(document.body.textContent,/Bulk import from Excel or CSV/);
 assert.match(document.body.textContent,/never replaces or deletes your existing invoices/,'append-only is stated');
 assert.match(document.body.textContent,/Not a PRA portal upload file/,'no portal compatibility is claimed');
 assert.equal(byText('Download template (.csv)').disabled,false);
 const importInput=document.querySelector('input[accept=".xlsx,.xlsm,.csv"]');
 assert.ok(importInput,'a spreadsheet input exists');
 await act(async()=>{Object.defineProperty(importInput,'files',{value:[{name:'invoices.csv',size:10}],configurable:true});await byText('Choose Excel / CSV file').click();});
 // The hidden input is what receives the file in a browser; drive it directly.
 await act(async()=>{importInput.dispatchEvent(new window.Event('change',{bubbles:true}));});
 assert.equal(lastImport.direction,'SALES','the step, not the file, decides the direction');
 assert.equal(lastImport.draftId,'d');
 assert.match(document.body.textContent,/Imported 2 sales invoice row\(s\) from invoices\.csv\./);
 assert.match(document.body.textContent,/1 blank and 3 template note row\(s\) were skipped/);
 assert.match(document.body.textContent,/Skipped template note row\(s\): 2, 3, 4\./,'skipped rows are reported, never silent');
 assert.match(document.body.textContent,/Existing rows were kept; nothing was replaced or deleted/);
 assert.match(document.body.textContent,/Row 2 — Invoice date/,'format warnings are surfaced');
 assert.ok(changed>=1,'the parent learns that saved records changed, so the review marker goes stale');
 // Duplicate preview requires a real user decision; cancel never retries.
 duplicatePreview=true;window.confirm=()=>false;const callsBeforeCancel=importCalls;
 await act(async()=>importInput.dispatchEvent(new window.Event('change',{bubbles:true})));
 assert.equal(importCalls,callsBeforeCancel+1);assert.match(document.body.textContent,/Import cancelled. No invoices were changed/);
 window.confirm=()=>true;const callsBeforeAccept=importCalls;
 await act(async()=>importInput.dispatchEvent(new window.Event('change',{bubbles:true})));
 assert.equal(importCalls,callsBeforeAccept+2);assert.equal(lastImport.repeatFingerprint,'a'.repeat(64));assert.match(document.body.textContent,/Imported 2 sales invoice/);
 duplicatePreview=false;


 // --- open the form and type -------------------------------------------------
 await act(async()=>byText('Add a sales invoice').click());
 assert.ok(document.querySelector('[data-pra-invoice-form]'),'the form opens on demand');
 assert.ok(document.querySelector('[aria-label="Add the invoice document"]'),'the document panel is inside the form');
 assert.match(document.body.textContent,/New sales invoice/);
 assert.equal(dirty.at(-1),false,'an untouched open form is not dirty');
 const selectFile=async()=>act(async()=>{const input=document.querySelector('input[aria-label="Choose an invoice PDF or image"]');Object.defineProperty(input,'files',{value:[new dom.window.File(['x'],'synthetic.pdf',{type:'application/pdf'})],configurable:true});input.dispatchEvent(new window.Event('change',{bubbles:true}));});
 await selectFile();assert.equal(dirty.at(-1),true,'selected but unuploaded file marks the step dirty');
 await act(async()=>document.querySelector('[data-pra-invoice-form]').dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true})));
 assert.match(document.body.textContent,/selected invoice file is not uploaded/i);assert.equal(lastInput,undefined,'an unuploaded file cannot be silently lost by saving');
 let pendingPrompts=0;window.confirm=()=>{pendingPrompts++;return false};await act(async()=>byText('Cancel').click());assert.equal(pendingPrompts,1);assert.ok(document.querySelector('[data-pra-invoice-form]'),'declining discard keeps the pending file form open');
 uploadFailed=true;await act(async()=>byText('Upload as encrypted evidence').click());assert.match(document.body.textContent,/Synthetic upload failed/);assert.equal(dirty.at(-1),true,'failed upload leaves selection unsaved');await act(async()=>byLabel('Change SALE-1').click());assert.equal(pendingPrompts,2,'switching invoices asks before discarding a selected file');assert.match(document.body.textContent,/New sales invoice/);
 uploadFailed=false;await act(async()=>byText('Upload as encrypted evidence').click());assert.equal(uploadCalls,2);assert.equal(byText('Clear selected file'),undefined,'successful upload clears pending file');assert.equal(dirty.at(-1),true,'uploaded evidence link still needs invoice save');
 window.confirm=()=>true;await act(async()=>byText('Cancel').click());await act(async()=>byText('Add a sales invoice').click());assert.equal(dirty.at(-1),false,'discarding form does not leave a pending selection');
 await selectFile();await act(async()=>byText('Clear selected file').click());assert.equal(dirty.at(-1),false,'clearing file restores clean state');
 const details=document.querySelector('[data-pra-extra-details]');assert.ok(details);assert.equal(details.open,false,'additional details start collapsed');
 assert.ok(details.contains(field('Service code from source (if known)')));assert.equal(details.contains(field('Invoice number')),false,'essential fields remain visible');
 const labels=work.PRA_WORKPAPER_FIELDS.INVOICE.filter(f=>f.key!=='direction'&&!work.PRA_PURCHASE_CHECKS.includes(f.key)).map(f=>f.label);for(const label of labels)assert.ok(field(label),`all invoice fields remain present: ${label}`);
 await act(async()=>{details.open=true;setInput(field('Service code from source (if known)'),'SVC-TEST');});
 await act(async()=>{details.open=false;});assert.match(details.textContent,/details entered/);assert.equal(field('Service code from source (if known)').value,'SVC-TEST','collapsing details preserves unsaved form data');

 assert.equal(dirty.at(-1),true,'entered additional detail is dirty');
 await act(async()=>{setInput(field('Invoice number'),'SALE-2');setInput(field('Invoice date'),'2024-02-10');});
 const salesGroup=field('Return grouping (your selection)');assert.equal([...salesGroup.options].some(o=>o.value==='IMPORTED_GOODS'),false);assert.equal([...salesGroup.options].some(o=>o.value==='EXPORT_SERVICE'),true);await act(async()=>setInput(salesGroup,'DOMESTIC'));
 assert.equal(byText('Use calculated tax').disabled,true, 'missing amount/rate cannot calculate');
 await act(async()=>{setInput(field('Value before tax (PKR)'),'1000');setInput(field('Invoice tax rate (%)'),'16');});
 assert.match(document.body.textContent,/Calculated amount: Rs 160\.00/);
 await act(async()=>byText('Use calculated tax').click());assert.equal(field('Tax shown on invoice (PKR)').value,'160.00');
 await act(async()=>setInput(field('Tax shown on invoice (PKR)'),'150'));
 let prompts=0;window.confirm=()=>{prompts++;return false};await act(async()=>byText('Use calculated tax').click());assert.equal(prompts,1);assert.equal(field('Tax shown on invoice (PKR)').value,'150','rejecting replacement preserves recorded amount');
 window.confirm=()=>true;await act(async()=>byText('Use calculated tax').click());assert.equal(field('Tax shown on invoice (PKR)').value,'160.00','explicit confirmation replaces the form amount');

 assert.equal(dirty.at(-1),true);

 // --- required-field review interaction --------------------------------------
 await act(async()=>{setInput(field('Invoice number'),'');});
 await act(async()=>document.querySelector('[data-pra-invoice-form]').dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true})));
 assert.match(document.body.textContent,/Complete the required boxes/);
 assert.equal(field('Invoice number').getAttribute('aria-invalid'),'true','the missing box is flagged for assistive tech');
 assert.equal(saved.length,3,'nothing was sent to the server');
 await act(async()=>{setInput(field('Invoice number'),'SALE-2');});
 assert.equal(field('Invoice number').getAttribute('aria-invalid'),null,'fixing the box clears its message');

 // --- a failed save keeps what was typed and stays dirty ----------------------
 failNextSave=true;
 await act(async()=>document.querySelector('[data-pra-invoice-form]').dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true})));
 assert.match(document.body.textContent,/Synthetic save failed/);
 assert.equal(field('Invoice number').value,'SALE-2');assert.equal(field('Invoice date').value,'2024-02-10');
 assert.equal(dirty.at(-1),true,'a failed save must not look clean');assert.equal(saved.length,3);
 await act(async()=>document.querySelector('[data-pra-invoice-form]').dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true})));
 assert.equal(lastInput.data.direction,'SALES');assert.equal(lastInput.data.number,'SALE-2');assert.equal(lastInput.data.returnGroup,'DOMESTIC','selected grouping is sent with the invoice');assert.equal(lastInput.data.invoiceRate,'16');assert.equal(lastInput.data.tax,'160.00');assert.equal(lastInput.data.serviceCode,'SVC-TEST','collapsed details still save');
 assert.equal(dirty.at(-1),false);
 assert.equal(document.querySelector('[data-pra-invoice-form]'),null,'saving closes the form');

 // --- save and add another keeps the form open --------------------------------
 await act(async()=>byText('Add a sales invoice').click());
 await act(async()=>{setInput(field('Invoice number'),'SALE-3');setInput(field('Invoice date'),'2024-02-11');});
 await selectFile();await act(async()=>byText('Upload as encrypted evidence').click());
 await act(async()=>byText('Save and add another').click());
 assert.equal(lastInput.data.number,'SALE-3');assert.equal(lastInput.evidenceId,'ev-synthetic','uploaded file is linked to the saved invoice');assert.doesNotMatch(document.querySelector('[aria-label="Add the invoice document"]').textContent,/Saved document:/,'next invoice starts with a fresh document panel');
 assert.ok(document.querySelector('[data-pra-invoice-form]'),'the form stays open for the next invoice');
 assert.equal(field('Invoice number').value,'','the saved values are cleared, not left to be overwritten');
 assert.equal(dirty.at(-1),false);

 // --- editing an existing row loads it into the same form ----------------------
 await act(async()=>byText('Cancel').click());
 await act(async()=>byLabel('Change SALE-1').click());
 assert.match(document.body.textContent,/Change this sales invoice/);
 assert.equal(field('Invoice number').value,'SALE-1');
 assert.equal(byText('Save changes').disabled,false);
 assert.equal(document.body.textContent.includes('Save and add another'),false,'an edit never offers to add another');
 await selectFile();let deletionPrompt='';window.confirm=(message)=>{deletionPrompt=message;return false};await act(async()=>byLabel('Remove SALE-1').click());assert.match(deletionPrompt,/selected document has not been uploaded/);assert.ok(document.querySelector('[data-pra-invoice-form]'),'declining deletion keeps the selected document form');await act(async()=>byText('Clear selected file').click());window.confirm=()=>true;
 await act(async()=>byText('Cancel').click());

 // --- direction change in place is refused, not written ------------------------
 await act(async()=>byText('Add a sales invoice').click());
 await act(async()=>{setInput(field('Invoice number'),'UNSAVED');}); assert.equal(dirty.at(-1),true);
 await render({key:'sales',invoiceDirection:'PURCHASE'});
 assert.match(document.body.textContent,/belongs to another step/);
 assert.equal(document.querySelector('button[type="submit"]').disabled,true);
 assert.equal(busy.at(-1),false);

 // --- purchase step -----------------------------------------------------------
 await render({key:'purchase',invoiceDirection:'PURCHASE'});
 assert.match(document.body.textContent,/BUY-1/,'the saved purchase invoice is listed');
 assert.equal(document.body.textContent.includes('No purchase invoices recorded yet'),false,'a step with rows shows the table, not the empty state');
 assert.doesNotMatch(document.body.textContent,/SALE-1|SALE-2|WITHHELD/);
 await act(async()=>byText('Add a purchase invoice').click());
 for(const f of work.PRA_WORKPAPER_FIELDS.INVOICE.filter(f=>work.PRA_PURCHASE_CHECKS.includes(f.key)))assert.ok(field(f.label));
 const purchaseGroup=field('Return grouping (your selection)');assert.equal([...purchaseGroup.options].some(o=>o.value==='EXPORT_SERVICE'),false);assert.equal([...purchaseGroup.options].some(o=>o.value==='IMPORTED_GOODS'),true);await act(async()=>setInput(purchaseGroup,'IMPORTED_GOODS'));
 await act(async()=>{setInput(field('Invoice number'),'BUY-2');setInput(field('Invoice date'),'2024-02-15');});
 await act(async()=>document.querySelector('[data-pra-invoice-form]').dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true})));
 assert.equal(lastInput.data.direction,'PURCHASE');assert.equal(lastInput.data.returnGroup,'IMPORTED_GOODS'); assert.equal(dirty.at(-1),false);

 // --- legacy modes are untouched ----------------------------------------------
 await render({key:'linkedPurchase',invoiceDirection:'PURCHASE',initialInvoiceId:'p'});
 assert.equal(field('Invoice number').value,'BUY-1');
 await act(async()=>{setInput(field('Supplying establishment'),'foreign');setInput(field('Place of use or termination'),'punjab');setInput(field('Punjab resident recipient?'),'yes')});
 assert.match(document.body.textContent,/Imported service/);
 await act(async()=>document.querySelector('[data-pra-invoice-form]').dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true})));
 assert.equal(lastInput.data.supplyOrigin,'foreign');
 assert.equal(lastInput.data.serviceUse,'punjab');
 assert.equal(lastInput.data.punjabResident,'yes');
 await render({key:'noninvoice',nonInvoiceOnly:true});
 assert.match(document.body.textContent,/Withholding, annexure and portal-evidence workpapers/);
 assert.match(document.body.textContent,/WITHHELD/);
 assert.doesNotMatch(document.body.textContent,/SALE-1|BUY-1|SALE-2|BUY-2/);
 assert.equal([...document.querySelectorAll('button')].some(x=>x.textContent==='Invoice'),false);
 assert.equal([...document.querySelectorAll('button')].some(x=>x.textContent==='Annexure notes'),true);
 assert.equal(document.querySelector('[data-pra-invoice-step]'),null,'the legacy mode keeps its own layout');
 await render({key:'noninvoice',nonInvoiceOnly:false});
 assert.equal(document.querySelector('button[type="submit"]').disabled,true,'an in-place mode change still refuses to save');

 // --- empty state ------------------------------------------------------------
 saved=[];
 await render({key:'empty',invoiceDirection:'SALES'});
 assert.match(document.body.textContent,/No sales invoices recorded yet\. Add one, upload its document, or import a sheet of them\./);
 assert.match(document.body.textContent,/0 saved/); assert.match(document.body.textContent,/Invoice values are stored as ordinary text and are not checked against PRA/);
 assert.equal(byText('Add a sales invoice').disabled,false,'an empty step can still be filled');
 assert.equal(byText('Download review CSV').disabled,true,'nothing to export yet');
 assert.equal(document.querySelector('table'),null);
 await act(async()=>root.unmount());
 assert.equal(busy.at(-1),false);
 console.log('Scoped PRA invoice steps: SRB-style table/add/import interaction, required-field review, failed-save preservation and retry, save-and-add-another, edit, direction isolation and unchanged legacy modes passed (jsdom/mocked actions).');
})().catch(e=>{console.error(e);process.exitCode=1});
