import type { PraWorkpaper } from './workpapers';
import { calculateOrdinaryWorkingPaper, type PraOrdinaryResult } from './phase3-arithmetic';

/** This is a working-paper preview, never a verified PRA return or entitlement. */
export type PraOrdinaryDecision = { purchaseUse: 'pending' | 'eligible-assumed' | 'restricted-assumed' | 'mixed-assumed' | 'capital-review'; mixedAmount?: string };
export type PraOrdinaryWorkingInput = {
  rows: readonly PraWorkpaper[];
  capital: readonly { planId: string; sourceStatus: string }[];
  periodStart: string;
  periodEnd: string;
  cap: 'ordinary-80-assumed' | 'no-cap-assumed';
  decisions: Record<string, PraOrdinaryDecision>;
  otherCases: 'none-reported' | 'present' | 'unsure';
  recordCompleteness: 'complete-declared' | 'unsure';
};
export type PraOrdinaryWorkingResult =
  | { ok: false; error: string }
  | { ok: true; working: Extract<PraOrdinaryResult, {ok:true}> | null; blockers: string[]; filingReady: false; netPayable: null; verifiedReturn: false };

const validId=(id:unknown):id is string=>typeof id==='string' && id.length>0 && id.length<=200;
const norm=(v:unknown)=>typeof v==='string'?v.trim().toLocaleLowerCase('en-US'):'';
const fail=(error:string):PraOrdinaryWorkingResult=>({ok:false,error});

/**
 * Always reads amounts from the owned server snapshot; clients send classifications
 * only. Never interprets an unchecked item, missing amount or blank month as zero.
 * Excluded/complex rows are not silently removed from a purported return total.
 */
export function buildPraOrdinaryWorking(input: PraOrdinaryWorkingInput): PraOrdinaryWorkingResult {
  if(!input || !Array.isArray(input.rows) || !Array.isArray(input.capital) || input.rows.length>500 || input.capital.length>500 || !input.decisions || typeof input.decisions!=='object' || Array.isArray(input.decisions)) return fail('A complete bounded saved snapshot and purchase decisions are required.');
  if(!['complete-declared','unsure'].includes(input.recordCompleteness)) return fail('Confirm whether all period sales and purchases have been recorded.');
  if(!['none-reported','present','unsure'].includes(input.otherCases)) return fail('Choose whether other credits, adjustments or special cases may apply.');
  if(input.cap!=='ordinary-80-assumed' && input.cap!=='no-cap-assumed') return fail('Choose the cap assumption.');
  const purchaseIds=new Set(input.rows.filter(r=>r && r.kind==='INVOICE' && r.data?.direction==='PURCHASE').map(r=>r.id));
  if(Object.keys(input.decisions).length>500 || Object.keys(input.decisions).some(id=>!purchaseIds.has(id))) return fail('Purchase decisions do not match the saved snapshot. Reload.');
  const allIds=new Set<string>(), invoices=new Set<string>(), blockers:string[]=[];
  let allAmountsPresent=true, unsupported=false;
  const sales: {id:string;tax:string}[]=[];
  const purchases: {id:string;tax:string;treatment:'eligible'|'partial'|'ineligible'|'pending';partialAmount?:string}[]=[];
  for (const row of input.rows) {
    if(!row || !validId(row.id) || allIds.has(row.id) || !row.data || typeof row.data!=='object') return fail('Saved record references are invalid or duplicated. Reload.');
    allIds.add(row.id);
    if(row.kind==='WITHHOLDING') { unsupported=true; continue; }
    if(row.kind==='PORTAL_EVENT' || row.kind==='ANNEXURE_NOTE') { unsupported=true; continue; }
    if(row.kind!=='INVOICE' || !['SALES','PURCHASE'].includes(row.data.direction)) return fail('Unsupported saved record.');
    const d=row.data;
    const invoiceNo=norm(d.number);
    const party=norm(d.counterpartyRegistration) || norm(d.counterparty);
    // Same numbers on same direction are suspicious; do not certify duplicate detection.
    if(invoiceNo){const key=JSON.stringify([d.direction,invoiceNo]);if(invoices.has(key))blockers.push('Possible repeated invoice number: review the saved records before relying on any subtotal.');invoices.add(key);}
    if(!invoiceNo || !d.date || d.date<input.periodStart || d.date>input.periodEnd) blockers.push('Invoice number or in-period date needs review; the correct tax period is not inferred.');
    if(!party || !row.evidenceId || !d.serviceCode || !d.classificationSource || !d.treatment || d.treatment==='UNDETERMINED') blockers.push('Invoice identity, supporting evidence, service classification or recorded tax treatment needs review.');
    if(d.returnGroup!=='DOMESTIC' || d.treatment!=='TAXABLE') blockers.push('Export, imported, ungrouped, exempt, reduced or other treatment needs specific review; this ordinary preview does not decide it.');
    const decision=d.direction==='PURCHASE' ? input.decisions[row.id] : undefined;
    if(d.direction==='PURCHASE' && (!decision || !['pending','eligible-assumed','restricted-assumed','mixed-assumed','capital-review'].includes(decision.purchaseUse))) return fail('Every purchase requires a valid explicit choice.');
    if(!/^\d{1,15}(?:\.\d{1,2})?$/.test(d.tax || '')) {allAmountsPresent=false;continue;}
    if(d.direction==='SALES') sales.push({id:row.id,tax:d.tax});
    else {
      if (!decision) return fail('Every purchase requires a valid explicit choice.');
      if(decision.purchaseUse==='capital-review') {unsupported=true; purchases.push({id:row.id,tax:d.tax,treatment:'pending'});continue;}
      if((decision.purchaseUse==='eligible-assumed' || decision.purchaseUse==='mixed-assumed') && d.supplierAtl!=='REPORTED_ACTIVE') blockers.push('An assumed eligible purchase does not have a reported active supplier. Verify actual status and deposit.');
      if(decision.purchaseUse==='pending') blockers.push('Purchase use is unknown. Review it before computing an ordinary subtotal.');
      purchases.push({id:row.id,tax:d.tax,treatment:decision.purchaseUse==='eligible-assumed'?'eligible':decision.purchaseUse==='restricted-assumed'?'ineligible':decision.purchaseUse==='mixed-assumed'?'partial':'pending',...(decision.purchaseUse==='mixed-assumed'?{partialAmount:decision.mixedAmount}: {})});
    }
  }
  if(input.capital.length) unsupported=true;
  if(unsupported) blockers.push('Capital, withholding, portal events or other special records need separate review; no combined return amount is calculated.');
  if(input.recordCompleteness!=='complete-declared') blockers.push('Sales or purchase completeness is unknown; missing records are not zero.');
  if(input.otherCases!=='none-reported') blockers.push('Prior credit, digital collection, adjustments or other cases are present or unknown; review them separately.');
  if(!allAmountsPresent) blockers.push('A saved invoice tax amount is missing or invalid; it is not treated as zero.');
  if(!sales.length && !purchases.length) blockers.push('No saved invoice amounts: an empty draft does not establish a nil return.');
  // A preview of source arithmetic is permitted only for complete recorded amounts.
  let working:Extract<PraOrdinaryResult,{ok:true}>|null=null;
  if(allAmountsPresent && (sales.length || purchases.length)) {
    const result=calculateOrdinaryWorkingPaper({periodStart:input.periodStart,periodEnd:input.periodEnd,sales,purchases,cap:input.cap});
    if(result.ok === false) return fail(result.error);
    working={...result,ordinarySubtotal:blockers.length?null:result.ordinarySubtotal};
  } else {
    // Validate period and cap even on empty snapshots, never produce an implicit zero.
    const valid=calculateOrdinaryWorkingPaper({periodStart:input.periodStart,periodEnd:input.periodEnd,sales:[],purchases:[],cap:input.cap});
    if(valid.ok === false) return fail(valid.error);
  }
  return {ok:true,working,blockers:[...new Set(blockers)],filingReady:false,netPayable:null,verifiedReturn:false};
}
