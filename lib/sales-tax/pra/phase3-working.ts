import type { PraWorkpaper } from './workpapers';
import { calculateOrdinaryWorkingPaper, type PraOrdinaryResult } from './phase3-arithmetic';

/** This is a working-paper preview, never a verified PRA return or entitlement. */
export type PraOrdinaryDecision = { purchaseUse: 'pending' | 'eligible-assumed' | 'restricted-assumed' | 'mixed-assumed' | 'capital-review'; mixedAmount?: string };
export type PraOrdinaryWorkingInput = {
  rows: readonly PraWorkpaper[];
  capital: readonly { planId: string; sourceStatus: string }[];
  hasActiveCapitalPlan: boolean;
  periodStart: string;
  periodEnd: string;
  cap: 'ordinary-80-assumed'|'ordinary-90-assumed' | 'no-cap-assumed';
  decisions: Record<string, PraOrdinaryDecision>;
  otherCases: 'none-reported' | 'present' | 'unsure';
  recordCompleteness: 'complete-declared' | 'unsure';
};
export type PraOrdinaryWorkingResult =
  | { ok: false; error: string }
  | { ok: true; estimate: { payable: string; excessInput: string } | null; working: Extract<PraOrdinaryResult, {ok:true}> | null; blockers: string[]; filingReady: false; netPayable: null; verifiedReturn: false };

const validId=(id:unknown):id is string=>typeof id==='string' && id.length>0 && id.length<=200;
const norm=(v:unknown)=>typeof v==='string'?v.trim().toLocaleLowerCase('en-US'):'';
const fail=(error:string):PraOrdinaryWorkingResult=>({ok:false,error});
// Compare recorded values only. An arithmetic mismatch can have a legitimate
// explanation (other charges, mixed rates or rounding); it needs review, not
// an automatic correction or a tax eligibility decision.
const recordedPaisa=(v:unknown):bigint|null=>{
  if(typeof v!=='string') return null;
  const m=/^(\d{1,15})(?:\.(\d{1,2}))?$/.exec(v.trim());
  return m?BigInt(m[1])*100n+BigInt((m[2]??'').padEnd(2,'0')):null;
};

/**
 * Always reads amounts from the owned server snapshot; clients send classifications
 * only. Never interprets an unchecked item, missing amount or blank month as zero.
 * Excluded/complex rows are not silently removed from a purported return total.
 */
export function buildPraOrdinaryWorking(input: PraOrdinaryWorkingInput): PraOrdinaryWorkingResult {
  if(!input || !Array.isArray(input.rows) || !Array.isArray(input.capital) || input.rows.length>500 || input.capital.length>500 || !input.decisions || typeof input.decisions!=='object' || Array.isArray(input.decisions)) return fail('A complete bounded saved snapshot and purchase decisions are required.');
  if(typeof input.hasActiveCapitalPlan!=='boolean') return fail('Capital plan status is required. Reload the saved snapshot.');
  if(!['complete-declared','unsure'].includes(input.recordCompleteness)) return fail('Confirm whether all period sales and purchases have been recorded.');
  if(!['none-reported','present','unsure'].includes(input.otherCases)) return fail('Choose whether other credits, adjustments or special cases may apply.');
  if(input.cap!=='ordinary-90-assumed' && input.cap!=='ordinary-80-assumed' && input.cap!=='no-cap-assumed') return fail('Choose the cap assumption.');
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
    const value=recordedPaisa(d.value), tax=recordedPaisa(d.tax);
    if(value===null) blockers.push('Invoice value before tax is missing or invalid; review the saved source before relying on a subtotal.');
    if(d.total && value!==null && tax!==null) {
      const total=recordedPaisa(d.total);
      if(total===null || value+tax!==total) blockers.push('Recorded invoice total differs from value plus tax; other charges or adjustments may explain the difference. Review the source.');
    }
    if(d.invoiceRate && value!==null && tax!==null) {
      const rate=recordedPaisa(d.invoiceRate);
      if(rate===null || rate>10000n || (value*rate+5000n)/10000n!==tax) blockers.push('Recorded tax differs from value times the entered rate using illustrative half-up rounding; mixed rates or adjustments may explain this. Review the source.');
    }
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
  if(input.hasActiveCapitalPlan || input.capital.length) unsupported=true;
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
  // Subtract exact aggregate amounts, including totals over the per-invoice limit.
  // Excess is shown separately and never implies a refund or carry-forward.
  let estimate: { payable: string; excessInput: string } | null = null;
  if (working && !blockers.length && !working.pendingCount) {
    if (!sales.length && working.selectedSalesTax === '0.00' && working.assumedEligibleInput !== '0.00') {
      blockers.push('No output tax with eligible input. Review zero-output treatment before estimating tax.');
      working.ordinarySubtotal = null;
    } else {
      estimate = { payable: working.ordinarySubtotal ?? "0.00", excessInput: working.excessInput };
    }
  }
  return {ok:true,estimate,working,blockers:[...new Set(blockers)],filingReady:false,netPayable:null,verifiedReturn:false};
}
