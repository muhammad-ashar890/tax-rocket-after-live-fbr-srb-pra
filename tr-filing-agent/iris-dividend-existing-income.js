"use strict";
const VIEW = "Other Sources > Tax Deductions";
const BONUS_VIEW = "Tax Chargeable / Payments > Withholding Tax";
const OTHER_SOURCES_HEADERS = new Set(["999918", "999919"]);
const WITHHOLDING_HEADERS = new Set(["640000", "64000101", "64000102", "64000103"]);
const ADJUSTABLE_WHT_HEADER = "640000";
// FBR MIS pre-populates telecom/utility Adjustable Tax WHT (e.g. 64150002 Cellphone Bill u/s 236(1)(a))
// under Withholding Tax > Adjustable Tax (640000) on fresh returns. It never touches Final Tax (7033)
// or Wealth reconciliation (703000) and never overlaps with §236Z Bonus Shares (64151351 in Final Tax).
const ADJUSTABLE_WHT_PREFILL_CODES = new Set(["64150002"]);

function amount(value) {
  if (value === null || value === undefined || String(value).trim() === "") return 0;
  const text=String(value).trim().replace(/,/g, "");
  return /^-?\d+(\.\d+)?$/.test(text) && Number.isFinite(Number(text)) ? Number(text) : null;
}

function isAdjustableWithholdingRow(row, code, sectionHeader) {
  if (sectionHeader === ADJUSTABLE_WHT_HEADER) return true;
  if (String(row?.gridHeaderCode || "") === ADJUSTABLE_WHT_HEADER) return true;
  if (/^adjustable\s+tax$/i.test(String(row?.panelTitle || "").trim())) return true;
  return sectionHeader === null && ADJUSTABLE_WHT_PREFILL_CODES.has(code);
}

function checkView(census, viewKey, fields, headerCodes, deferredCompanionCodes = null) {
  const views=(census?.views||[]).filter(v=>v.key===viewKey);
  if(!census?.complete||views.length!==1||!views[0].ok||!Array.isArray(views[0].rows)||views[0].dialogsOpen){
    return {ok:false,reason:"Existing IRIS income could not be checked completely. No values will be entered.",conflicts:[]};
  }
  const planned=new Map((fields||[]).map(f=>[String(f.irisCode), f.values]));
  const grouped=new Map();
  let sectionHeader=null;
  for(const row of views[0].rows){
    const code=String(row.code||"");
    if(!/^\d+$/.test(code))return {ok:false,reason:"An IRIS tax row could not be identified.",conflicts:[]};
    if(headerCodes.has(code)){sectionHeader=code;continue;}
    if(viewKey===BONUS_VIEW&&!planned.has(code)&&isAdjustableWithholdingRow(row,code,sectionHeader))continue;
    const a=amount(row.cells?.[0]?.value), t=amount(row.cells?.[1]?.value);
    if(a===null||t===null)return {ok:false,reason:"An existing IRIS amount could not be read safely.",conflicts:[]};
    if(!a&&!t)continue;
    const list=grouped.get(code)||[];list.push({code,description:row.description||code,gross:a,tax:t,detail:/--/.test(row.description||'')});grouped.set(code,list);
  }
  const conflicts=[];
  for(const [code,rows] of grouped){
    const values=planned.get(code);
    if(!values && deferredCompanionCodes?.has(code))continue;
    const summaries=rows.filter(r=>!r.detail);
    // Prefer one parent summary. Multiple detail-only rows need attribution.
    const row=summaries.length===1?summaries[0]:rows.length===1?rows[0]:null;
    if(!row){conflicts.push({...rows[0],reason:'multiple existing rows require review'});continue;}
    if(!values){conflicts.push({...row,reason:deferredCompanionCodes?'not included in the approved Bank Profit + Dividend packet':'not included in the approved Dividend-only packet'});continue;}
    const gross=Number(values.find(v=>v.columnIndex===0)?.value),tax=Number(values.find(v=>v.columnIndex===1)?.value);
    if(row.gross!==gross||row.tax!==tax)conflicts.push({...row,reason:'differs from the approved packet'});
  }
  return {ok:conflicts.length===0,reason:null,conflicts};
}

/** Read-only comparison. Summary/detail repetitions are grouped, never added. */
function checkExistingDividendIncome(census, route, options = {}) {
  const fail=reason=>({ok:false,reason,conflicts:[]});
  if(!route?.active)return fail("Dividend route is not verified.");
  const companionRows=Array.isArray(options?.companionBankProfitRows)?options.companionBankProfitRows:[];
  const companionCodes=companionRows.length?new Set(companionRows.map(r=>String(r.irisCode||"")).filter(Boolean)):null;
  const companionBonusViewFields=[];
  if(companionRows.length){
    const agg=new Map();
    for(const r of companionRows){
      const code=String(r.irisCode||"");
      if(!code)continue;
      const g=Number(r.values?.find(v=>v.columnIndex===0)?.value||0);
      const t=Number(r.values?.find(v=>v.columnIndex===1)?.value||0);
      const prev=agg.get(code)||{gross:0,tax:0};
      prev.gross+=g;prev.tax+=t;
      agg.set(code,prev);
    }
    for(const [code,sums] of agg.entries()){
      companionBonusViewFields.push({
        irisCode:code,
        values:[{columnIndex:0,value:String(sums.gross)},{columnIndex:1,value:String(sums.tax)}],
      });
    }
  }
  const checks=[];
  if(route.agentFields?.length){
    checks.push(checkView(census, VIEW, route.agentFields, OTHER_SOURCES_HEADERS, companionCodes));
  }
  if(route.bonusSharesFields?.length){
    // IRIS mirrors Other Sources Final Tax rows (e.g. §150 Cash Dividends and
    // §151 Bank Profit) as read-only entries under Tax Chargeable / Payments >
    // Withholding Tax > Final Tax (64000101). Accept exact-matching packet rows
    // on re-runs while still refusing any mismatched or non-packet Final Tax rows.
    const allowedInBonusView=[...(route.bonusSharesFields||[]), ...(route.agentFields||[]), ...companionBonusViewFields];
    checks.push(checkView(census, BONUS_VIEW, allowedInBonusView, WITHHOLDING_HEADERS, null));
  }
  if(!checks.length)return fail("Dividend route has no verified income rows.");
  for(const c of checks){
    if(c.reason && !c.conflicts.length)return fail(c.reason);
  }
  const seenConflicts=new Set();
  const conflicts=[];
  for(const c of checks.flatMap(entry=>entry.conflicts)){
    const key=`${c.code}::${c.gross}::${c.tax}`;
    if(seenConflicts.has(key))continue;
    seenConflicts.add(key);
    conflicts.push(c);
  }
  return {ok:conflicts.length===0,reason:conflicts.length?(companionRows.length?'Existing IRIS income or withholding differs from this Bank Profit + Dividend filing.':'Existing IRIS income or withholding differs from this Dividend-only filing.'):'Existing Dividend / §236Z tax rows match the packet or are empty.',conflicts};
}
module.exports={checkExistingDividendIncome,VIEW,BONUS_VIEW};
