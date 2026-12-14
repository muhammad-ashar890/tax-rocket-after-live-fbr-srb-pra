"use strict";
const {readWealthTotals,checkPreviousReturn}=require("./iris-other-sources-wealth");
const setup = require("./iris-bank-profit-row-driver");
const TARGETS = Object.freeze({
 "bank-or-financial-institution-deposit":{code:"64040052",label:"Profit on Debt u/s 151(1)(b) from Bank Accounts / Deposits",detailMode:"investment"},
 "government-securities-non-individual":{code:"64040053",label:"Profit on Debt u/s 151(1)(c) from Government Securities",detailMode:"investment"},
 "other-profit-on-debt":{code:"64040054",label:"151(1) (d) - Profit on Debt u/s 151 from Others",detailMode:"investment"},
 "sukuk-company":{code:"64330056",label:"Return on Investment in Sukuks u/s 151(1A) @ 25%",detailMode:"direct"},
 "sukuk-individual-aop-above-1m":{code:"64330055",label:"Return on Investment in Sukuks u/s 151(1A) @ 12.5%",detailMode:"direct"},
 "sukuk-individual-aop-below-1m":{code:"64330054",label:"Return on Investment in Sukuks u/s 151(1A) @ 10%",detailMode:"direct"},
});
const HEADERS = ["Taxable Amount","Tax Deducted","Tax Chargeable"];
function getBankProfitPacketRoute(snapshot) {
 let sources=snapshot?.filing?.incomeSources;
 try {if(typeof sources==="string")sources=JSON.parse(sources);}catch{sources=[];}
 const plan=snapshot?.otherSources?.bankProfit;
 const selected=Boolean(plan)||(Array.isArray(sources)&&sources.includes("bank_profit"));
 const fail=reason=>({selected,active:false,reason,rows:[]});
 if(!selected)return fail("not_selected");
 const normalizedSources=Array.isArray(sources)?sources.map(String):[];
 const sortedSources=new Set(normalizedSources).size===normalizedSources.length?[...normalizedSources].sort():[];
 const isBankProfitOnly=sortedSources.length===1&&sortedSources[0]==="bank_profit";
 const isBankProfitDividend=sortedSources.length===2&&sortedSources[0]==="bank_profit"&&sortedSources[1]==="dividend";
 if((!isBankProfitOnly&&!isBankProfitDividend)||snapshot?.filing?.taxYear!==2026||snapshot?.filing?.filerType!=="myself")return fail("unsupported_bank_profit_source_set");
 if(plan?.version!=="bank-profit-final-tax-v1"||!plan.calculationRevision||plan.calculationRevision!==snapshot.filing.taxCalculationRevision||typeof plan.evidenceFingerprint!=="string"||!plan.evidenceFingerprint.trim()||!Array.isArray(plan.rows)||!plan.rows.length)return fail("bank_profit_payload_missing_or_stale");
 const normDesc = value => String(value ?? "").replace(/\s+/g, " ").trim().toLowerCase();
 let gross=0,tax=0;const seenDirect=new Set(),seenDetailDescs=new Set(),documents=new Set();
 for(const row of plan.rows){
  const target=TARGETS[row?.subcategory];
  if(!target||row.irisCode!==target.code||row.label!==target.label||row.detailMode!==target.detailMode||typeof row.documentId!=="string"||!row.documentId||documents.has(row.documentId))return fail("bank_profit_target_invalid_or_duplicate");
  if(target.detailMode==="direct"&&seenDirect.has(row.irisCode))return fail("bank_profit_target_invalid_or_duplicate");
  if(target.detailMode==="direct")seenDirect.add(row.irisCode);
  documents.add(row.documentId);
  if(row.panelTitle!=="Final Tax"||row.headerRowId!=="999919"||JSON.stringify(row.headers)!==JSON.stringify(HEADERS)||!Array.isArray(row.values)||row.values.length!==2)return fail("bank_profit_grid_contract_invalid");
  for(let i=0;i<2;i++)if(row.values[i]?.columnIndex!==i||row.values[i]?.column!==HEADERS[i]||typeof row.values[i]?.value!=="string"||!/^\d+$/.test(row.values[i].value))return fail("bank_profit_cell_invalid");
  const g=Number(row.values[0].value),t=Number(row.values[1].value);
  if(!Number.isSafeInteger(g)||g<=0||!Number.isSafeInteger(t)||t<0||t>g||row.taxChargeable?.columnIndex!==2||row.taxChargeable.readOnly!==true||!Number.isSafeInteger(row.taxChargeable.expected)||row.taxChargeable.expected<0)return fail("bank_profit_amount_invalid");
  if(typeof row.investment!=="string"||!row.investment.trim()||row.investment.length>50||/[\r\n\x00-\x1f]/.test(row.investment)||typeof row.contents!=="string"||!row.contents.trim())return fail("bank_profit_investment_missing");
  if(target.detailMode==="investment"){
   const descKey=`${row.irisCode}::${normDesc(row.label)} - ${normDesc(row.investment)} - ${normDesc(row.contents)}`;
   if(seenDetailDescs.has(descKey))return fail("bank_profit_target_invalid_or_duplicate");
   seenDetailDescs.add(descKey);
  }
  gross+=g;tax+=t;if(!Number.isSafeInteger(gross)||!Number.isSafeInteger(tax))return fail("bank_profit_amount_overflow");
 }
 const wealth=plan.wealth;
 if(wealth?.finalTaxIncome?.irisCode!=="7033"||wealth.finalTaxIncome.readOnly!==true||wealth.finalTaxIncome.expected!==gross||wealth?.taxOutflow?.irisCode!=="7098"||wealth.taxOutflow.section!=="151"||wealth.taxOutflow.amount!==tax||wealth.netBankCredits!==gross-tax)return fail("bank_profit_wealth_proof_invalid");
 const map=snapshot.portalFieldMapDetailed??snapshot.portalFieldMap;
 const outflows=(Array.isArray(map)?map.filter(row=>row.sourceGroup==="wealthFields"):map?.wealthFields??[]).filter(row=>String(row.irisCode)==="7098");
 const bankProfitOutflows=outflows.filter(row=>row.rowDescriptionIncludes==="Income tax deducted u/s 151");
 const otherOutflows=outflows.filter(row=>row.rowDescriptionIncludes!=="Income tax deducted u/s 151");
 const allowedOther=isBankProfitDividend?new Set(["Income tax deducted u/s 150","Income tax deducted u/s 236Z"]):new Set();
 if(otherOutflows.some(row=>!allowedOther.has(String(row.rowDescriptionIncludes))))return fail("bank_profit_outflow_invalid");
 if(tax>0?bankProfitOutflows.length!==1||Number(bankProfitOutflows[0].ourAmount??bankProfitOutflows[0].value)!==tax:bankProfitOutflows.length!==0)return fail("bank_profit_outflow_invalid");
 return {selected:true,active:true,reason:"verified_bank_profit_contract",rows:plan.rows,wealth};
}

/** Runs in IRIS. No selectors, values or actions except this row's fixed contract. */
function bankProfitCellOp({row,op,columnIndex,expectedDescriptions,expectedFbrRows,allowIrisAutoReplace}) {
 const norm=value=>String(value??"").replace(/\s+/g," ").trim();
 const visible=el=>Boolean(el&&el.getClientRects().length&&getComputedStyle(el).visibility!=="hidden"&&getComputedStyle(el).display!=="none");
 const panels=Array.from(document.querySelectorAll("mat-expansion-panel")).filter(panel=>{
  if(!visible(panel))return false;
  const header=panel.querySelector(":scope > mat-expansion-panel-header");
  const title=header?.querySelector("mat-panel-title")||header;
  return Boolean(title&&norm(title.textContent)==="Final Tax");
 });
 if(panels.length!==1)return {ok:false,reason:"final_tax_panel_not_unique"};
 const panel=panels[0];
 if(op==="expand"){
  // Reopening a section elsewhere in the return collapses this accordion, and a
  // collapsed panel hides its 999919 total row and every detail cell. Expand it
  // the way a taxpayer would — a hit-tested click on the header — and refuse
  // when something (IRIS's calculate shield) covers the header instead of
  // forcing a DOM click through it.
  const headerEl=panel.querySelector(":scope > mat-expansion-panel-header");
  if(!headerEl)return {ok:false,reason:"final_tax_header_missing"};
  if(panel.classList.contains("mat-expanded")||headerEl.getAttribute("aria-expanded")==="true")return {ok:true,alreadyExpanded:true};
  const canHitTest=typeof document.elementFromPoint==="function"&&typeof headerEl.getBoundingClientRect==="function";
  const rect=canHitTest?headerEl.getBoundingClientRect():null;
  if(canHitTest&&(!rect||rect.width<2||rect.height<2))return {ok:false,reason:"final_tax_header_not_measurable"};
  if(canHitTest){
   let clear=false,blocker=null;
   const points=[[rect.left+rect.width/2,rect.top+rect.height/2],[rect.left+8,rect.top+rect.height/2],[rect.right-8,rect.top+rect.height/2]];
   for(const [x,y] of points){
    const top=document.elementFromPoint(x,y);
    if(top&&(top===headerEl||headerEl.contains(top)||top.contains(headerEl))){clear=true;break;}
    if(top&&!blocker)blocker=top;
   }
   if(!clear)return {ok:false,reason:"final_tax_header_obstructed",blocker:blocker?{tag:blocker.tagName.toLowerCase(),id:String(blocker.id||""),classes:String(typeof blocker.className==="string"?blocker.className:"")}:null};
  }
  if(typeof headerEl.click==="function")headerEl.click();
  return {ok:true,clicked:true};
 }
 const headings=Array.from(panel.querySelectorAll(".heading-bar strong")).map(el=>norm(el.textContent)).filter(text=>text!=="Description"&&text!=="Code");
 if(JSON.stringify(headings)!==JSON.stringify(row.headers))return {ok:false,reason:"final_tax_headers_mismatch"};
 const all=Array.from(panel.querySelectorAll(".tableRows.dataRow[id]")).filter(visible);
 const header=Array.from(panel.querySelectorAll('[id="999919"]')).filter(visible);
 if(header.length!==1)return {ok:false,reason:"final_tax_999919_missing_or_duplicate"};
 if(op==="scope")return {ok:true,scope:true};
 const matches=all.filter(el=>el.id===row.irisCode);
 if(!matches.length)return {ok:true,present:false};
 const expected=row.detailMode==="investment"?`${row.label} - ${row.investment} - ${row.contents}`:row.label;
 const allowedSet=new Set((Array.isArray(expectedDescriptions)&&expectedDescriptions.length?expectedDescriptions:[expected]).map(norm));
 const digits=value=>String(value??"").trim().replace(/,/g,"");
 const isBlankOrZero=value=>!/[1-9]/.test(digits(value));
 let target;
 if(row.detailMode==="investment"){
  const parents=matches.filter(el=>!el.classList.contains("section-detail-child-row"));
  if(parents.length!==1||norm(parents[0].querySelector(".row-description-text")?.textContent)!==norm(row.label)||Array.from(parents[0].querySelectorAll("input")).some(el=>!el.disabled))return {ok:false,reason:"parent_contract_mismatch"};
  const allDetails=matches.filter(el=>el.classList.contains("section-detail-child-row"));
  const lblNorm=norm(row.label);
  const fbrCandidates=(Array.isArray(expectedFbrRows)&&expectedFbrRows.length?expectedFbrRows:[{values:row.values.map(v=>v.value),expectedChargeable:row.taxChargeable.expected}]).map(c=>({gross:String(c.values?.[0]??""),tax:String(c.values?.[1]??""),chargeable:Number(c.expectedChargeable??c.chargeableExpected)}));
  const matchUniqueFbrCandidateIndex=(el)=>{
   const d=norm(el.querySelector(".row-description-text")?.textContent);
   if(allowedSet.has(d))return -1;
   if(!(d===lblNorm||d.startsWith(`${lblNorm} -`)||d.startsWith(`${lblNorm}--`)||d.startsWith(`${lblNorm}-`)))return -1;
   const c=Array.from(el.querySelectorAll('.columns-parent .data-middle-child-wapper input:not([type="hidden"])'));
   if(c.length!==3||c.slice(0,2).some(inp=>inp.disabled||inp.readOnly))return -1;
   if(digits(c[2].value)==="")return -1;
   const matched=fbrCandidates.map((cand,idx)=>digits(c[0].value)===cand.gross&&digits(c[1].value)===cand.tax&&Number(digits(c[2].value))===cand.chargeable?idx:-1).filter(idx=>idx!==-1);
   return matched.length===1?matched[0]:-1;
  };
  const seenAllowed=new Set();
  const fbrByCandidate=new Map();
  for(const el of allDetails){
   const d=norm(el.querySelector(".row-description-text")?.textContent);
   if(allowedSet.has(d)){
    if(seenAllowed.has(d))return {ok:false,reason:"approved_detail_not_unique_or_mismatched"};
    seenAllowed.add(d);
   }else{
    const candIdx=matchUniqueFbrCandidateIndex(el);
    if(candIdx===-1||fbrByCandidate.has(candIdx))return {ok:false,reason:"approved_detail_not_unique_or_mismatched"};
    fbrByCandidate.set(candIdx,el);
   }
  }
  const exactDetails=allDetails.filter(el=>norm(el.querySelector(".row-description-text")?.textContent)===norm(expected));
  if(exactDetails.length>1)return {ok:false,reason:"approved_detail_not_unique_or_mismatched"};
  if(exactDetails.length===1){
   target=exactDetails[0];
  }else{
   const ownMatchingIndices=fbrCandidates.map((cand,idx)=>cand.gross===row.values[0].value&&cand.tax===row.values[1].value&&cand.chargeable===row.taxChargeable.expected?idx:-1).filter(idx=>idx!==-1);
   const fbrMatch=ownMatchingIndices.length===1?fbrByCandidate.get(ownMatchingIndices[0]):null;
   if(fbrMatch){
    target=fbrMatch;
   }else{
    if(op==="inspect")return {ok:true,present:false};
    return {ok:false,reason:"approved_detail_not_unique_or_mismatched"};
   }
  }
 }else{
  const details=matches.filter(el=>norm(el.querySelector(".row-description-text")?.textContent)===norm(expected)&&!el.classList.contains("section-detail-child-row"));
  if(details.length!==1||matches.length!==1)return {ok:false,reason:"approved_detail_not_unique_or_mismatched"};
  target=details[0];
 }
 if(norm(target.querySelector(".data-first-child")?.textContent)!==row.irisCode)return {ok:false,reason:"row_code_cell_mismatch"};
 const inputs=Array.from(target.querySelectorAll('.columns-parent .data-middle-child-wapper input:not([type="hidden"])'));
 if(inputs.length!==3||inputs.slice(0,2).some(el=>el.disabled||el.readOnly))return {ok:false,reason:"writable_cells_unverified"};
 for(let i=0;i<2;i++){
  if(op==="fill"&&i===columnIndex&&allowIrisAutoReplace)continue;
  const value=digits(inputs[i].value);
  if(!isBlankOrZero(value)&&value!==row.values[i].value)return {ok:false,present:true,reason:"existing_value_conflict",columnIndex:i,values:inputs.map(el=>String(el.value??""))};
 }
 if(op==="fill"){
  if(columnIndex!==0&&columnIndex!==1)return {ok:false,reason:"column_not_allowlisted"};
  const el=inputs[columnIndex],value=row.values[columnIndex].value;
  const curDigits=digits(el.value);
  if(curDigits===value||(value==="0"&&isBlankOrZero(curDigits)))return {ok:true,present:true,status:"already_correct",readback:el.value};
  const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value")?.set;
  if(!setter)return {ok:false,reason:"native_setter_missing"};
  if(typeof el.focus==="function")el.focus();
  setter.call(el,value);
  el.dispatchEvent(new Event("input",{bubbles:true}));
  el.dispatchEvent(new Event("change",{bubbles:true}));
  if(typeof el.blur==="function")el.blur();
  el.dispatchEvent(new Event("blur",{bubbles:true}));
  return {ok:digits(el.value)===value,present:true,status:"filled",readback:el.value,reason:"immediate_readback"};
 }
 if(op!=="inspect")return {ok:false,reason:"operation_not_allowlisted"};
 const values=inputs.map(el=>String(el.value??""));
 return {ok:true,present:true,values,chargeableDisabled:Boolean(inputs[2].disabled||inputs[2].readOnly),chargeableValue:digits(values[2]),chargeableVerified:digits(values[2])!==""&&Number(digits(values[2]))===row.taxChargeable.expected};
}

function portalFrames(windowInstance) {
 const navigation=require("./iris-navigation");
 const wc=windowInstance.webContents;
 const frames=wc.mainFrame?Array.from(wc.mainFrame.framesInSubtree||[wc.mainFrame]):[wc];
 return frames.filter(frame=>{
  const url=frame.url||(wc.getURL&&wc.getURL());
  return navigation.isAllowedPortalUrl(url);
 });
}

/**
 * Finds the one Final Tax grid that may be typed into. On failure the page's own
 * reason travels with the result: "frame not unique" alone hid whether the grid
 * was absent, duplicated, mis-shaped, collapsed or covered by the shield.
 */
async function resolveBankProfitSurface(windowInstance,route) {
 const found=[];const diagnostics=[];
 for(const frame of portalFrames(windowInstance)){
  try{
   const state=await frame.executeJavaScript(`(${bankProfitCellOp.toString()})(${JSON.stringify({row:route.rows[0],op:"scope"})})`);
   if(state?.ok&&state.scope)found.push(frame);
   else diagnostics.push(`${state?.reason||"scope_unverified"}${state?.diagnostics?` ${JSON.stringify(state.diagnostics)}`:""}`);
  }catch(error){diagnostics.push(`scope_throw ${String(error&&error.message||error)}`);}
 }
 if(found.length===1)return {webContents:found[0]};
 // One stable reason for the report; how it failed (none / more than one) stays
 // in the detail so the caller can quote the page's own words.
 return {reason:"bank_profit_frame_not_unique",ambiguous:found.length>1,detail:`${found.length?"more than one portal frame matched":"no portal frame matched"}${diagnostics.length?` :: ${diagnostics.join(" | ")}`:""}`};
}

/**
 * Presses IRIS's own Calculate once on the active Data body (e.g. 116 - Wealth
 * Statement), after every figure is in, and waits for IRIS's calculation shield
 * to clear and any 7030 detail rows to roll up into 7030 / 7019 / 703003 /
 * 703000. Unlike `resolveBankProfitSurface`, this does NOT require Final Tax
 * (999919) to be the active tab. Nothing else is touched: no Save, no Submit,
 * no typing.
 */
function workflowCalculateProbe(op) {
 const norm=v=>String(v==null?"":v).replace(/\s+/g," ").trim().toLowerCase();
 const visible=el=>{
  if(!el||!el.isConnected)return false;
  if(el.closest('[hidden], [inert], [aria-hidden="true"]'))return false;
  const tab=el.closest('.custom-tabs .body, .body');
  if(tab&&Array.from(tab.classList).some(name=>/^interface_\d+$/.test(name))&&!tab.classList.contains('active'))return false;
  const panelContent=el.closest('.mat-expansion-panel-content');
  const owningPanel=panelContent&&panelContent.closest('mat-expansion-panel');
  const owningHeader=owningPanel&&owningPanel.querySelector(':scope > mat-expansion-panel-header');
  if(owningHeader&&!owningHeader.classList.contains('mat-expanded')&&owningHeader.getAttribute('aria-expanded')!=='true')return false;
  for(let node=el;node&&node.nodeType===1;node=node.parentElement){
   if(node.hidden)return false;
   const s=window.getComputedStyle(node);
   if(s.display==='none'||s.visibility==='hidden'||(s.opacity!==''&&Number(s.opacity)===0))return false;
  }
  return true;
 };
 const disabled=el=>Boolean(el.disabled||el.getAttribute('aria-disabled')==='true'||el.classList.contains('mat-button-disabled')||el.classList.contains('mdc-button--disabled'));
 const dialogNodes=Array.from(document.querySelectorAll('mat-dialog-container, [role="dialog"], [aria-modal="true"], .modal.show')).filter(visible);
 const dialogs=dialogNodes.filter(el=>!dialogNodes.some(other=>other!==el&&el.contains(other)));
 const busy=Array.from(document.querySelectorAll('.nitr-calculate-click-shield, #nitr-calculate-click-shield, [aria-busy="true"], app-global-loader [role="progressbar"], .loading-overlay')).some(visible);
 const rawBodies=Array.from(document.querySelectorAll('app-nitr-wf-body .body.interface_21.active, .body.interface_21.active'));
 const bodies=rawBodies.filter((el,i,all)=>!all.some((other,j)=>i!==j&&other.contains(el))&&visible(el));
 const activeBody=bodies.length===1?bodies[0]:null;
 const buttons=activeBody?Array.from(activeBody.querySelectorAll('button.calbtn')).filter(button=>visible(button)&&norm(button.textContent)==='calculate'):[];
 const calcButton=buttons.length===1?buttons[0]:null;
 const calcDisabled=calcButton?disabled(calcButton):null;
 const parseVal=raw=>{
  const text=String(raw??'').replace(/[\s,]/g,'').trim();
  if(!text)return null;
  const n=Number(text);
  return Number.isFinite(n)?n:null;
 };
 let pendingChildRollup=false;
 if(activeBody){
  const rows7030=Array.from(activeBody.querySelectorAll('.tableRows.dataRow[id="7030"], .tableRows[id="7030"]')).filter(visible);
  const parents=rows7030.filter(r=>!r.classList.contains('section-detail-child-row'));
  const children=rows7030.filter(r=>r.classList.contains('section-detail-child-row'));
  if(parents.length===1&&children.length>=1){
   const childSum=children.reduce((sum,row)=>{
    const inp=row.querySelector('.data-middle-child-wapper input:not([type="hidden"]), input:not([type="hidden"])');
    const n=inp?parseVal(inp.value):null;
    return sum+(n||0);
   },0);
   const pInp=parents[0].querySelector('.data-middle-child-wapper input:not([type="hidden"]), input:not([type="hidden"])');
   const parentNum=pInp?parseVal(pInp.value):null;
   if(childSum>0&&(parentNum===null||parentNum<childSum))pendingChildRollup=true;
  }
 }
 const state={
  status:'ok',
  activeBodyCount:bodies.length,
  dialogs:dialogs.length,
  busy,
  calculateButtons:buttons.length,
  calculateDisabled:calcDisabled,
  pendingChildRollup,
 };
 if(op!=='click')return state;
 if(dialogs.length)return {...state,status:'dialog_already_open'};
 if(busy)return {...state,status:'page_busy'};
 if(bodies.length!==1)return {...state,status:'active_body_not_unique'};
 if(buttons.length!==1)return {...state,status:buttons.length?'calculate_button_ambiguous':'calculate_button_missing'};
 if(calcDisabled)return {...state,status:'calculate_button_disabled'};
 calcButton.click();
 return {...state,status:'clicked'};
}

async function refreshIrisTotals(windowInstance, route, options = {}) {
 const sleep=typeof options.sleep==="function"?options.sleep:(ms=>new Promise(resolve=>setTimeout(resolve,ms)));
 const guard=async()=>{
  if(typeof options.beforeStep==="function")await options.beforeStep();
  if(typeof options.verifyDocument==="function"){
   const identity=await options.verifyDocument();
   if(!identity?.ok){
    const err=Error("bank_profit_totals_identity_unverified");
    err.reason="bank_profit_totals_identity_unverified";
    err.detail=identity?.detail;
    throw err;
   }
  }
 };
 try{
  await guard();
  const frames=portalFrames(windowInstance);
  if(!frames.length){
   const wc=windowInstance?.webContents;
   if(wc&&!wc.mainFrame&&typeof wc.getURL!=="function")return {ok:true,status:"nothing_to_calculate"};
   return {ok:false,reason:"bank_profit_frame_not_unique",detail:"no portal frame matched"};
  }
  const runOn=(frame,op)=>frame.executeJavaScript(`(${workflowCalculateProbe.toString()})(${JSON.stringify(op)})`);
  const activeFrames=[];
  for(const frame of frames){
   try{
    const probed=await runOn(frame,"inspect");
    if(probed?.status==="ok"&&probed.activeBodyCount===1)activeFrames.push({frame,probed});
   }catch{}
  }
  if(activeFrames.length!==1){
   return {ok:false,reason:"bank_profit_frame_not_unique",detail:activeFrames.length?"more than one active IRIS workflow frame matched":"no active IRIS workflow frame matched"};
  }
  const targetFrame=activeFrames[0].frame;
  let state=activeFrames[0].probed;
  const pollMs=Math.max(25,Number(options.pollMs)||250);
  const waitShieldMs=Math.min(Number(options.timeoutMs)||8000,4000);
  const preDeadline=Date.now()+waitShieldMs;
  while((state?.busy||state?.dialogs>0)&&Date.now()<preDeadline){
   await sleep(pollMs);
   await guard();
   state=await runOn(targetFrame,"inspect");
  }
  if(state?.dialogs>0)return {ok:false,reason:"iris_calculate_unavailable",detail:"dialog_already_open"};
  if(state?.busy)return {ok:false,reason:"iris_calculate_unavailable",detail:"page_busy"};
  if(state?.calculateButtons!==1){
   return {ok:false,reason:"iris_calculate_unavailable",detail:state?.calculateButtons?"calculate_button_ambiguous":"calculate_button_missing"};
  }
  const waitForSettledCalculation=async()=>{
   const settleDeadline=Date.now()+(Number(options.timeoutMs)||12000);
   let stable=0;
   let after=state;
   while(Date.now()<settleDeadline){
    await sleep(pollMs);
    await guard();
    after=await runOn(targetFrame,"inspect");
    if(after?.status==="ok"&&!after.busy&&after.calculateDisabled===true&&!after.pendingChildRollup){
     stable+=1;
     if(stable>=2)return {settled:true,after};
    }else{
     stable=0;
    }
   }
   return {settled:Boolean(after?.status==="ok"&&!after.busy&&after.calculateDisabled===true),after};
  };
  if(!state.calculateDisabled){
   await guard();
   const clicked=await runOn(targetFrame,"click");
   if(clicked?.status==="clicked"){
    const {after}=await waitForSettledCalculation();
    return {ok:true,status:"calculated",...(after?.pendingChildRollup?{detail:"pending_child_rollup"}:{})};
   }
   if(clicked?.status!=="calculate_button_disabled"){
    return {ok:false,reason:"iris_calculate_unavailable",detail:clicked?.status||"no_result"};
   }
  }
  // Calculate is disabled right now. If 7030 child->parent rollup is still
  // pending (e.g., blur calculation or Auto Calculate preparing on tab switch),
  // wait briefly in case IRIS enables Calculate or completes the rollup.
  if(state.pendingChildRollup){
   const briefDeadline=Date.now()+Math.min(Number(options.timeoutMs)||1200,1200);
   while(Date.now()<briefDeadline){
    await sleep(pollMs);
    await guard();
    state=await runOn(targetFrame,"inspect");
    if(state?.status==="ok"&&!state.busy&&state.calculateButtons===1&&!state.calculateDisabled){
     await guard();
     const clicked=await runOn(targetFrame,"click");
     if(clicked?.status==="clicked"){
      const {after}=await waitForSettledCalculation();
      return {ok:true,status:"calculated",...(after?.pendingChildRollup?{detail:"pending_child_rollup"}:{})};
     }
    }
    if(state?.status==="ok"&&!state.busy&&!state.pendingChildRollup){
     return {ok:true,status:"calculated"};
    }
   }
   return {ok:true,status:"nothing_to_calculate",detail:"pending_tab_auto_calculate"};
  }
  return {ok:true,status:"nothing_to_calculate"};
 }catch(error){
  return {ok:false,reason:error?.reason||"iris_calculate_unavailable",detail:error?.detail||String(error?.message||error)};
 }
}

/**
 * Lists the IRIS dialogs that are open, read-only. Used before the identity
 * probe: with a dialog open IRIS reports no open return at all, and the probe's
 * navigation fallback clicks the page — which dismisses the dialog the row
 * driver is about to use.
 */
async function bankProfitOpenDialogs(windowInstance) {
 for(const frame of portalFrames(windowInstance)){
  let state;
  try{state=await frame.executeJavaScript(setup.buildPageScript({op:"inspect"}));}catch{continue;}
  if(state?.status!=="ok")continue;
  const titles=Array.isArray(state.dialogs)?state.dialogs.map(title=>String(title)):[];
  if(titles.length)return {titles};
 }
 return {titles:[]};
}

/**
 * Cancels a leftover "Add Final Tax" chooser. The row driver opens that dialog
 * to look for an existing row and cancels it again; while it stays open IRIS
 * reports no open return at all (documents=0), so the very next identity check
 * fails for a reason that has nothing to do with the taxpayer. Only that one
 * known dialog is cancelled, and only through its own Cancel button — an
 * unknown dialog is reported instead of clicked.
 */
async function closeLeftoverFinalTaxChooser(windowInstance,options={}) {
 const sleep=typeof options.sleep==="function"?options.sleep:(ms=>new Promise(resolve=>setTimeout(resolve,ms)));
 let outcome={ok:true,cancelled:false};
 for(const frame of portalFrames(windowInstance)){
  let state;
  try{state=await frame.executeJavaScript(setup.buildPageScript({op:"inspect"}));}catch{continue;}
  const titles=Array.isArray(state?.dialogs)?state.dialogs.map(title=>String(title)):[];
  if(!titles.length)continue;
  const unknown=titles.filter(title=>title!==setup.DIALOG_TITLE);
  if(unknown.length)return {ok:false,detail:`an unexpected IRIS dialog is open (${unknown.join(", ")}); nothing was clicked`};
  let clicked;
  try{clicked=await frame.executeJavaScript(setup.buildPageScript({op:"dialog_click",title:setup.DIALOG_TITLE,button:"Cancel"}));}catch{}
  if(clicked?.status!=="clicked")return {ok:false,detail:`the leftover ${setup.DIALOG_TITLE} dialog could not be cancelled (${clicked?.status||"no_result"})`};
  await sleep(250);
  let after;
  try{after=await frame.executeJavaScript(setup.buildPageScript({op:"inspect"}));}catch{}
  if((after?.dialogs||[]).map(title=>String(title)).includes(setup.DIALOG_TITLE))return {ok:false,detail:`the leftover ${setup.DIALOG_TITLE} dialog stayed open after Cancel`};
  outcome={ok:true,cancelled:true};
 }
 return outcome;
}

/**
 * Resolves the surface, reopening the Final Tax accordion once when the only
 * thing missing is that the section was collapsed by navigating away. Never
 * clicks when the failure is ambiguous (more than one portal frame matched) and
 * never clicks through an overlay: an obstructed header is returned so the
 * taxpayer can press Calculate in the FBR window himself.
 */
async function openBankProfitSurface(windowInstance,route,options={}) {
 const sleep=typeof options.sleep==="function"?options.sleep:(ms=>new Promise(resolve=>setTimeout(resolve,ms)));
 const attempts=Math.max(1,Number(options.expandAttempts)||5);
 let outcome=await resolveBankProfitSurface(windowInstance,route);
 for(let attempt=1;attempt<=attempts&&!outcome?.webContents;attempt++){
  if(outcome?.ambiguous)break;
  let clicked=false,obstructed=null;
  for(const frame of portalFrames(windowInstance)){
   let state;
   try{state=await frame.executeJavaScript(`(${bankProfitCellOp.toString()})(${JSON.stringify({row:route.rows[0],op:"expand"})})`);}catch{continue;}
   if(state?.ok&&state.clicked)clicked=true;
   else if(state?.reason==="final_tax_header_obstructed")obstructed=state;
  }
  if(obstructed&&!clicked)
   return {reason:"final_tax_header_obstructed",detail:`the Final Tax header is covered by another element${obstructed.blocker?` ${JSON.stringify(obstructed.blocker)}`:""}`};
  if(!clicked)break;
  await sleep(Number(options.expandSettleMs)||350);
  outcome=await resolveBankProfitSurface(windowInstance,route);
 }
 return outcome;
}

async function fillBankProfitEntries(windowInstance,route,options={}) {
 const results=[];const fail=(reason,detail)=>{
  if(route?.active&&Array.isArray(route.rows))for(const row of route.rows)for(const cell of row.values){
    const key=`bank_profit:${row.documentId}:${row.irisCode}:${cell.columnIndex}`;
    if(!results.some(result=>result.key===key))results.push({key,irisCode:row.irisCode,label:row.label,columnIndex:cell.columnIndex,plannedValue:cell.value,bankProfitDocumentId:row.documentId,sourceGroup:"bankProfitFields",sectionId:"other_sources_tax_deductions",status:"unverified_target",sectionStatus:reason,...(detail?{reasonDetail:detail}:{})});
  }
  return {ok:false,reason,...(detail?{detail}:{}),results};
 };
 if(!route?.active)return fail("bank_profit_route_not_verified");
 if(typeof options.beforeStep!=="function"||typeof options.verifyDocument!=="function"||typeof options.ensureSection!=="function")return fail("bank_profit_required_guards_missing");
 if(options.mode!=="live")return fail("bank_profit_not_live");
 const guard=async()=>{
  await options.beforeStep();
  const openDialogs=await bankProfitOpenDialogs(windowInstance);
  if(openDialogs.titles.length){
   // Both dialogs the Bank Profit driver itself opens are expected here.
   const knownDialogs=[setup.DIALOG_TITLE,setup.PAGE_CFG&&setup.PAGE_CFG.investmentDialogTitle].filter(Boolean).map(title=>String(title));
   const unknown=openDialogs.titles.filter(title=>!knownDialogs.includes(title));
   if(unknown.length){
    const error=Error(`bank_profit_unexpected_dialog ${unknown.join(", ")}`);
    error.reason="bank_profit_unexpected_dialog";
    error.detail=`an unexpected IRIS dialog is open (${unknown.join(", ")}); nothing was clicked`;
    throw error;
   }
   // Our own chooser / Investment detail dialog is open. Identity was verified
   // before it was opened, so skip the probe: with a dialog open IRIS reports no
   // return and the probe's navigation fallback clicks the page, closing it.
   return;
  }
  let identity=await options.verifyDocument();
  if(!identity?.ok && /dialogs=/.test(String(identity?.detail||""))){
   // The identity probe could not see a return because a chooser is open. That
   // is a leftover, not a mismatch: cancel it and re-probe once.
   const closed=await closeLeftoverFinalTaxChooser(windowInstance,options);
   if(closed.ok&&closed.cancelled){
    await options.beforeStep();
    identity=await options.verifyDocument();
   }else if(!closed.ok){
    identity={ok:false,detail:`${identity.detail} — ${closed.detail}`};
   }
  }
  if(identity?.ok)return;
  // Keep the stable reason for the report; carry the probe's own words so the
  // taxpayer is told whether the return was absent, ambiguous or another
  // taxpayer's, instead of a bare code.
  const error=Error(`bank_profit_identity_year_section_unverified${identity?.detail?` ${identity.detail}`:""}`);
  error.reason="bank_profit_identity_year_section_unverified";
  error.detail=identity?.detail||undefined;
  throw error;
 };
 try{
  await guard();const section=await options.ensureSection();if(!section?.ok)return fail("bank_profit_navigation_unverified");
  const surface=await openBankProfitSurface(windowInstance,route,options);if(!surface?.webContents)return fail(surface?.reason||"bank_profit_frame_not_unique",surface?.detail);
  const expectedByCode=new Map();
  const fbrRowsByCode=new Map();
  for(const r of route.rows){
   const desc=r.detailMode==="investment"?`${r.label} - ${r.investment} - ${r.contents}`:r.label;
   const list=expectedByCode.get(r.irisCode)||[];list.push(desc);expectedByCode.set(r.irisCode,list);
   const fbrList=fbrRowsByCode.get(r.irisCode)||[];
   fbrList.push({values:r.values.map(v=>v.value),expectedChargeable:r.taxChargeable.expected});
   fbrRowsByCode.set(r.irisCode,fbrList);
  }
  const sleep=typeof options.sleep==="function"?options.sleep:(ms)=>new Promise(resolve=>setTimeout(resolve,ms));
  const run=async(row,op,columnIndex,extra={})=>{await guard();return surface.webContents.executeJavaScript(`(${bankProfitCellOp.toString()})(${JSON.stringify({row,op,columnIndex,expectedDescriptions:expectedByCode.get(row.irisCode),expectedFbrRows:fbrRowsByCode.get(row.irisCode),...extra})})`);};
  for(const row of route.rows){
   let state=await run(row,"inspect");if(!state.ok)return fail(state.reason);
   const established=await setup.ensureBankProfitFinalTaxRow(surface,{mode:"live",code:row.irisCode,investment:row.investment,contents:row.contents,allowedDetailDescriptions:expectedByCode.get(row.irisCode),allowedFbrPrepopulatedRows:fbrRowsByCode.get(row.irisCode),expectedValues:row.values.map(v=>v.value),expectedChargeable:row.taxChargeable.expected,companionTargets:options.companionTargets,beforeStep:guard,onStep:options.onStep,sleep:options.sleep,timeoutMs:options.timeoutMs});
   if(!established.ok)return fail(established.status);
   // The driver opens the Add Final Tax chooser to look for an existing row and
   // cancels it itself. A chooser that survives would hide the whole return from
   // the next identity check, so clear it now instead of waiting to fail there.
   try{await closeLeftoverFinalTaxChooser(windowInstance,options);}catch{}
   state=await run(row,"inspect");if(!state.ok||!state.present)return fail(state.reason||"bank_profit_row_missing_after_setup");
   const blankBefore=[0,1].map(i=>!/[1-9]/.test(String(state.values?.[i]??"").replace(/,/g,"").trim()));
   let typedEarlier=false;
   for(const cell of row.values){
    const filled=await run(row,"fill",cell.columnIndex,{allowIrisAutoReplace:Boolean(typedEarlier&&blankBefore[cell.columnIndex])});
    results.push({key:`bank_profit:${row.documentId}:${row.irisCode}:${cell.columnIndex}`,irisCode:row.irisCode,label:row.label,rowDescription:row.detailMode==="investment"?`${row.label} - ${row.investment} - ${row.contents}`:row.label,sourceGroup:"bankProfitFields",sectionId:"other_sources_tax_deductions",censusView:"Other Sources > Tax Deductions",columnIndex:cell.columnIndex,plannedValue:cell.value,readback:filled.readback,status:filled.ok?filled.status:"value_mismatch",bankProfitDocumentId:row.documentId});
    if(!filled.ok)return fail(filled.reason||"bank_profit_cell_readback_failed");
    if(filled.status==="filled")typedEarlier=true;
   }
   state=await run(row,"inspect");
   if(!state.ok)return fail(state.reason||"bank_profit_derived_chargeable_unverified");
   const isSukuk=setup.SUKUK_CODES.includes(row.irisCode);
   const maxPolls=isSukuk?4:12;
   const settleBudgetMs=Math.min(Number(options.timeoutMs)||8000,isSukuk?1000:3000);
   const settleDeadline=Date.now()+settleBudgetMs;
   let pollCount=0;
   while(state.ok&&!state.chargeableVerified&&pollCount<maxPolls&&Date.now()<settleDeadline){
    pollCount+=1;
    await sleep(250);
    state=await run(row,"inspect");
    if(!state.ok)return fail(state.reason||"bank_profit_derived_chargeable_unverified");
   }
   // IRIS leaves Tax Chargeable blank on any row it did not receive from the
   // bank (Sukuk rows and rows the agent created alike) and fills it only when
   // its own Calculate is pressed. Do that once, then verify the readback.
   if(!state.chargeableVerified&&String(state.chargeableValue??"")===""&&state.chargeableDisabled===isSukuk){
    const calculated=await setup.calculateBankProfitFinalTax(surface,{mode:"live",code:row.irisCode,expectedChargeable:row.taxChargeable.expected,gross:row.values[0]&&row.values[0].value,tax:row.values[1]&&row.values[1].value,beforeStep:guard,onStep:options.onStep,sleep:options.sleep,timeoutMs:options.timeoutMs});
    // IRIS re-renders after its Calculate and can collapse the accordion; reopen
    // the section before reading back, then say what col 3 actually shows.
    await run(row,"expand");
    state=await run(row,"inspect");
    if(typeof options.onStep==="function")options.onStep("bank_profit_calculate_readback",`${row.irisCode}: IRIS Calculate ${calculated.status||"no_result"}; Tax Chargeable now ${String(state?.chargeableValue??"")===""?"empty":state.chargeableValue} (expected ${row.taxChargeable.expected}). Nothing was saved or submitted.`);
    if(!calculated.ok&&!state?.chargeableVerified)return fail(calculated.status||"bank_profit_calculate_failed");
   }
   if(!state.ok||!state.chargeableVerified){
    // Say what IRIS actually shows instead of a bare "unverified": an empty or
    // disabled col 3 needs a Calculate, a different number is a rate question.
    const seen=String(state.chargeableValue??"")===""?"empty":String(state.chargeableValue);
    return fail(state.reason||"bank_profit_derived_chargeable_unverified",
     `code ${row.irisCode}: IRIS Tax Chargeable read back ${seen}${state.chargeableDisabled?" (cell disabled)":""} after typing ${row.values.map(cell=>cell.value).join(" / ")}; expected ${row.taxChargeable.expected}; polls=${pollCount}; mode=${isSukuk?"sukuk":"detail"}`);
   }
  }
  return {ok:true,results};
 }catch(error){return fail(error?.reason||String(error?.message||error),error?.detail);}
}
/** Fresh exact-detail, read-only cell check for post-tab and post-Save use. */
async function readBankProfitEntries(windowInstance,route,options={}) {
 const checks=[];
 if(!route?.active||typeof options.beforeStep!=="function"||typeof options.verifyDocument!=="function")return {complete:false,reason:"bank_profit_readback_guards_missing",checks};
 try{
  await options.beforeStep();if(!(await options.verifyDocument())?.ok)return {complete:false,reason:"bank_profit_readback_identity_unverified",checks};
  const surface=await openBankProfitSurface(windowInstance,route,options);if(!surface?.webContents)return {complete:false,reason:surface?.reason||"bank_profit_frame_not_unique",detail:surface?.detail,checks};
  const expectedByCode=new Map();
  const fbrRowsByCode=new Map();
  for(const r of route.rows){
   const desc=r.detailMode==="investment"?`${r.label} - ${r.investment} - ${r.contents}`:r.label;
   const list=expectedByCode.get(r.irisCode)||[];list.push(desc);expectedByCode.set(r.irisCode,list);
   const fbrList=fbrRowsByCode.get(r.irisCode)||[];
   fbrList.push({values:r.values.map(v=>v.value),expectedChargeable:r.taxChargeable.expected});
   fbrRowsByCode.set(r.irisCode,fbrList);
  }
  for(const row of route.rows){
   await options.beforeStep();if(!(await options.verifyDocument())?.ok)return {complete:false,reason:"bank_profit_readback_identity_unverified",checks};
   const state=await surface.webContents.executeJavaScript(`(${bankProfitCellOp.toString()})(${JSON.stringify({row,op:"inspect",expectedDescriptions:expectedByCode.get(row.irisCode),expectedFbrRows:fbrRowsByCode.get(row.irisCode)})})`);
   for(const cell of row.values){const seen=state.values?.[cell.columnIndex];checks.push({key:`bank_profit:${row.documentId}:${row.irisCode}:${cell.columnIndex}`,irisCode:row.irisCode,columnIndex:cell.columnIndex,documentId:row.documentId,expected:cell.value,afterTabValue:seen,status:!state.present||seen===undefined?"not_seen":String(seen).replace(/,/g,"").trim()===cell.value?"match":"mismatch",detail:state.reason});}
   if(!state.ok||!state.present||!state.chargeableVerified)return {complete:false,reason:state.reason||"bank_profit_chargeable_readback_unverified",checks};
  }
  return {complete:checks.length===route.rows.length*2&&checks.every(check=>check.status==="match"),checks};
 }catch(error){return {complete:false,reason:String(error?.message||error),checks};}
}

function checkBankProfitWealth(route,totals,parseAmount,options={}) {
 if(!route?.active)return {ok:false,reason:"bank_profit_route_not_verified"};
 const read=code=>{const raw=totals?.[code];if(raw===null||raw===undefined||!String(raw).trim())return null;const value=typeof parseAmount==="function"?parseAmount(raw):Number(String(raw).replace(/,/g,""));return Number.isFinite(value)?value:null;};
 const expected7033=Number.isFinite(Number(options?.expected7033Override))?Number(options.expected7033Override):route.wealth.finalTaxIncome.expected;
 const finalTaxIncome=read("7033"),unreconciled=read("703000");
 const ok=finalTaxIncome===expected7033&&unreconciled===0;
 return {ok,finalTaxIncome,expected:expected7033,unreconciled,reason:ok?"bank_profit_wealth_verified":"Bank Profit Wealth readback requires certified gross on 7033 and zero 703000; missing or mismatched totals block completion. Nothing is plugged."};
}
function checkBankProfitCompletion(route,{saveOutcome,bankReadback,wealthTotals,parseAmount,otherReadbacksComplete,expected7033Override}) {
 if(!route?.active)return {ok:false,reason:"bank_profit_route_not_verified"};
 const fail=reason=>({ok:false,reason});
 if(!saveOutcome?.clicked||saveOutcome.dialog&&!saveOutcome.dialog.closed)return fail("Bank Profit requires one verified draft Save and closed dialogs before completion.");
 if(!otherReadbacksComplete||!bankReadback?.complete)return fail("Bank Profit needs complete post-Save exact-detail and Wealth readback.");
 const expected=new Set(route.rows.flatMap(row=>row.values.map(cell=>`${row.documentId}:${row.irisCode}:${cell.columnIndex}`)));
 const seen=new Set();
 for(const check of bankReadback.checks||[]){const key=`${check.documentId}:${check.irisCode}:${check.columnIndex}`;if(!expected.has(key)||seen.has(key)||check.status!=="match")return fail("Bank Profit post-Save cells are missing, duplicated or mismatched.");seen.add(key);}
 if(seen.size!==expected.size)return fail("Bank Profit post-Save cells are incomplete.");
 const wealth=checkBankProfitWealth(route,wealthTotals,parseAmount,{expected7033Override});
 return {ok:wealth.ok,reason:wealth.ok?"bank_profit_post_save_verified":wealth.reason,wealth};
}

module.exports={readWealthTotals,checkPreviousReturn,getBankProfitPacketRoute,fillBankProfitEntries,readBankProfitEntries,refreshIrisTotals,checkBankProfitWealth,checkBankProfitCompletion,bankProfitCellOp,openBankProfitSurface};
