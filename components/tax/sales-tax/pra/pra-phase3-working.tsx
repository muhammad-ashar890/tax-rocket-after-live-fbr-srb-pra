'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { getPraCalculationSnapshotAction } from '@/app/actions/sales-tax-pra-calculation';
import { calculatePraOrdinaryWorkingAction } from '@/app/actions/sales-tax-pra-phase3';
import type { PraOrdinaryDecision, PraOrdinaryWorkingResult } from '@/lib/sales-tax/pra/phase3-working';

type Snapshot = Extract<Awaited<ReturnType<typeof getPraCalculationSnapshotAction>>, {success:true}>;
export type PraMonthlyRequest = Parameters<typeof calculatePraOrdinaryWorkingAction>[0];
type Result = Extract<PraOrdinaryWorkingResult,{ok:true}>;

/** Saved invoice input is authoritative; choices are temporary, not tax approval. */
export function PraPhase3Working({draftId,periodStart,periodEnd,review,onCalculated}:{draftId:string;periodStart:string;periodEnd:string;review?:PraMonthlyRequest;onCalculated?:(request:PraMonthlyRequest|null)=>void}) {
  const [snapshot,setSnapshot]=useState<Snapshot|null>(null), [loading,setLoading]=useState(false), [busy,setBusy]=useState(false), [error,setError]=useState('');
  const [choices,setChoices]=useState<Record<string,PraOrdinaryDecision>>({});
  const [cap,setCap]=useState<''|'ordinary-80-assumed'|'ordinary-90-assumed'|'no-cap-assumed'>('');
  const [otherCases,setOtherCases]=useState<''|'none-reported'|'present'|'unsure'>('');
  const [recordCompleteness,setRecordCompleteness]=useState<''|'complete-declared'|'unsure'>('');
  const [result,setResult]=useState<Result|null>(null);
  const sequence=useRef(0), lock=useRef(false);
  const load=useCallback(async()=>{
    const seq=++sequence.current;lock.current=false;setLoading(true);setBusy(false);setError('');setSnapshot(null);setResult(null);setChoices({});setCap('');setOtherCases('');setRecordCompleteness('');
    try {
      if (review) {
        if (review.draftId !== draftId || review.periodStart !== periodStart || review.periodEnd !== periodEnd) {
          setError('Period changed. Recalculate in Your figures.');
          return;
        }
        const checked = await calculatePraOrdinaryWorkingAction(review);
        if (seq !== sequence.current) return;
        if (!checked.success) setError(checked.error + ' Return to Your figures.');
        else setResult(checked.result);
        return;
      }
      const data=await getPraCalculationSnapshotAction(draftId);
      if(seq!==sequence.current)return;
      if(!data.success){setError(data.error);return;}
      if(data.periodStart!==periodStart || data.periodEnd!==periodEnd){setError('Saved period changed. Reopen the return.');return;}
      const decisions:Record<string,PraOrdinaryDecision>={};
      for(const row of data.rows) if(row.kind==='INVOICE' && row.data.direction==='PURCHASE') decisions[row.id]={purchaseUse:'pending'};
      setChoices(decisions);setSnapshot(data);
    } catch {if(seq===sequence.current)setError('Could not load saved records.');}
    finally {if(seq===sequence.current)setLoading(false);}
  },[draftId,periodStart,periodEnd,review]);
  useEffect(() => { if (!result?.estimate) onCalculated?.(null); }, [result, onCalculated]);
  useEffect(()=>{void load();return()=>{sequence.current++;lock.current=false;}},[load]);
  // A different tab can change saved invoices while this tab is hidden.
  // Do not continue displaying an old subtotal on return or allow a late
  // calculation response to restore it. Reload is explicit because choices
  // are temporary and the user needs to review them again.
  useEffect(()=>{
    const invalidate=()=>{
      if(document.visibilityState!=='hidden')return;
      sequence.current++;lock.current=false;setLoading(false);setBusy(false);
      setSnapshot(null);setResult(null);
      setError('This working may be out of date. Reload saved invoices and review the temporary choices again.');
    };
    document.addEventListener('visibilitychange',invalidate);
    return()=>document.removeEventListener('visibilitychange',invalidate);
  },[]);
  const changeChoice=(id:string,decision:PraOrdinaryDecision)=>{setChoices(old=>({...old,[id]:decision}));setResult(null);setError('');};
  const calculate=async()=>{
    if(!snapshot||lock.current)return;
    if(!cap||!otherCases||!recordCompleteness){setError('Choose the cap assumption and answer both completeness questions.');return;}
    const seq=sequence.current;lock.current=true;setBusy(true);setResult(null);setError('');
    try {
      const request = {draftId,fingerprint:snapshot.fingerprint,periodStart,periodEnd,decisions:choices,cap,otherCases,recordCompleteness};
      const response=await calculatePraOrdinaryWorkingAction(request);
      if(seq!==sequence.current)return;
      if(!response.success){setError(response.error);return;}
      setResult(response.result);
      onCalculated?.(response.result.estimate ? request : null);
    } catch {if(seq===sequence.current)setError('Could not calculate working paper. Reload and try again.');}
    finally {if(seq===sequence.current){lock.current=false;setBusy(false);}}
  };
  const purchases=snapshot?.rows.filter(r=>r.kind==='INVOICE'&&r.data.direction==='PURCHASE') || [];
  return <section aria-labelledby="pra-phase3-title" className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/30 p-4">
    <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 id="pra-phase3-title" className="font-semibold">Monthly PRA calculation</h3><p className="text-xs text-muted-foreground">Domestic taxable invoices only. Save your estimate and choices in Review return.</p></div><button type="button" className="text-sm underline" onClick={()=>void load()} disabled={loading}>Reload working</button></div>
    <p className="text-sm">An estimate based on your invoice tax and input choices, not a PRA return or filing approval.</p>
    {loading && <p role="status">Loading saved invoices…</p>}
    {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
    {snapshot && <fieldset disabled={busy || loading} className="space-y-3">
      <p className="text-xs">All saved sales and purchases are considered. Changing records in another tab requires reloading; calculation checks the server snapshot again.</p>
      {purchases.length===0 ? <p className="text-sm">No purchase invoice saved. This does not prove purchases or credits are zero.</p> : <div className="space-y-2">{purchases.map((row,index)=>{
        const choice=choices[row.id] || {purchaseUse:'pending' as const};
        return <div key={row.id} className="rounded border bg-white p-3"><label className="block text-sm">Purchase {index+1}: {row.data.number || 'unnumbered'} · recorded tax {row.data.tax ? `Rs ${row.data.tax}` : 'not entered'}
          <select aria-label={`Purchase ${index+1} input treatment`} className="mt-1 w-full rounded border bg-white p-2" value={choice.purchaseUse} onChange={e=>changeChoice(row.id,{purchaseUse:e.target.value as PraOrdinaryDecision['purchaseUse']})}>
            <option value="pending">Needs review</option><option value="eligible-assumed">Assume ordinary input eligible</option><option value="restricted-assumed">Assume input restricted / zero</option><option value="mixed-assumed">Mixed use — enter assumed eligible part</option><option value="capital-review">Capital / fixed asset — review</option>
          </select></label>
          {choice.purchaseUse==='mixed-assumed' && <label className="mt-2 block text-sm">Assumed eligible amount (PKR)<input aria-label={`Purchase ${index+1} assumed eligible amount`} inputMode="decimal" className="mt-1 w-full rounded border p-2" value={choice.mixedAmount || ''} onChange={e=>changeChoice(row.id,{purchaseUse:'mixed-assumed',mixedAmount:e.target.value})}/></label>}
        </div>;
      })}</div>}
      <label className="block text-sm">Cap assumption<select aria-label="Ordinary input cap assumption" className="mt-1 w-full rounded border bg-white p-2" value={cap} onChange={e=>{setCap(e.target.value as typeof cap);setResult(null);setError('');}}><option value="">Select your input limit</option>{periodStart >= "2025-07-01" && periodEnd <= "2026-06-30" && <option value="ordinary-90-assumed">Apply 90% for this estimate (Jul 2025 to Jun 2026)</option>}{periodStart >= "2026-07-01" && periodEnd <= "2027-06-30" && <option value="ordinary-80-assumed">Apply 80% for this estimate (Jul 2026 to Jun 2027)</option>}<option value="no-cap-assumed">Illustrate no cap — exception must be reviewed</option></select></label>
      <label className="block text-sm">Have you recorded all sales and purchases for this period, including any known zero? <select aria-label="Sales and purchase completeness" className="mt-1 w-full rounded border bg-white p-2" value={recordCompleteness} onChange={e=>{setRecordCompleteness(e.target.value as typeof recordCompleteness);setResult(null);setError('');}}><option value="">Choose</option><option value="complete-declared">Yes, I reviewed the complete records</option><option value="unsure">Not sure / incomplete</option></select></label>
      <label className="block text-sm">Are there prior credits, withholding, capital assets, digital collections, notes or other adjustments?<select aria-label="Other credits and special cases" className="mt-1 w-full rounded border bg-white p-2" value={otherCases} onChange={e=>{setOtherCases(e.target.value as typeof otherCases);setResult(null);setError('');}}><option value="">Choose</option><option value="none-reported">None reported after review</option><option value="present">Yes</option><option value="unsure">Not sure</option></select></label>
      <button type="button" onClick={()=>void calculate()} className="rounded-lg bg-emerald-800 px-4 py-2 text-sm font-semibold text-white">{busy?'Preparing…':'Calculate monthly tax'}</button>
    </fieldset>}
    {result && <div role="status" className="space-y-2 rounded border bg-white p-3 text-sm">
      <p className="font-semibold">Conditional working · not filed</p>
      {result.estimate && <div className="rounded-lg bg-emerald-900 p-4 text-white">
        <p>Estimated tax payable</p>
        <p className="break-words text-2xl font-semibold tabular-nums">Rs {result.estimate.payable}</p>
        {result.estimate.excessInput !== '0.00' && <p>Excess input Rs {result.estimate.excessInput}. Confirm treatment before claiming credit.</p>}
      </div>}
      {result.working && <dl className="divide-y">
        {[
          ['Sales tax',result.working.selectedSalesTax],
          ['Purchase tax',result.working.selectedPurchaseTax],
          ['Eligible input selected',result.working.assumedEligibleInput],
          ['Restricted input',result.working.assumedIneligibleInput],
          ['Pending review',result.working.pendingInput],
          ['Input limit',result.working.assumedCap],
          ['Input deducted',result.working.inputUsed],
          ['Above limit',result.working.inputNotUsedByAssumedCap],
        ].map(([label,value])=><div key={label} className="flex flex-wrap justify-between gap-2 py-2">
          <dt>{label}</dt><dd className="font-medium tabular-nums">{value == null ? 'Not applied' : 'Rs ' + value}</dd>
        </div>)}
      </dl>}
      {result.blockers.length>0 && <div className="rounded border border-amber-300 bg-amber-50 p-2"><p className="font-semibold">Review needed; no ordinary subtotal</p><ul className="list-disc pl-5">{result.blockers.map(b=><li key={b}>{b}</li>)}</ul></div>}
      {!result.estimate && result.working && result.working.ordinarySubtotal===null && !result.blockers.length && <p>Excess or unresolved input: no subtotal, refund or carry-forward has been determined.</p>}
      <p>Confirm input eligibility and the applicable limit before filing. No payment or submission has been made.</p>
    </div>}
  </section>;
}
