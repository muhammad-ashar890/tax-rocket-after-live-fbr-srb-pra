'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { getPraCalculationSnapshotAction } from '@/app/actions/sales-tax-pra-calculation';
import { calculatePraOrdinaryWorkingAction } from '@/app/actions/sales-tax-pra-phase3';
import type { PraOrdinaryDecision, PraOrdinaryWorkingResult } from '@/lib/sales-tax/pra/phase3-working';

type Snapshot = Extract<Awaited<ReturnType<typeof getPraCalculationSnapshotAction>>, {success:true}>;
type Result = Extract<PraOrdinaryWorkingResult,{ok:true}>;

/** Saved invoice input is authoritative; choices are temporary, not tax approval. */
export function PraPhase3Working({draftId,periodStart,periodEnd}:{draftId:string;periodStart:string;periodEnd:string}) {
  const [snapshot,setSnapshot]=useState<Snapshot|null>(null), [loading,setLoading]=useState(false), [busy,setBusy]=useState(false), [error,setError]=useState('');
  const [choices,setChoices]=useState<Record<string,PraOrdinaryDecision>>({});
  const [cap,setCap]=useState<''|'ordinary-80-assumed'|'no-cap-assumed'>('');
  const [otherCases,setOtherCases]=useState<''|'none-reported'|'present'|'unsure'>('');
  const [recordCompleteness,setRecordCompleteness]=useState<''|'complete-declared'|'unsure'>('');
  const [result,setResult]=useState<Result|null>(null);
  const sequence=useRef(0), lock=useRef(false);
  const load=useCallback(async()=>{
    const seq=++sequence.current;lock.current=false;setLoading(true);setBusy(false);setError('');setSnapshot(null);setResult(null);setChoices({});setCap('');setOtherCases('');setRecordCompleteness('');
    try {
      const data=await getPraCalculationSnapshotAction(draftId);
      if(seq!==sequence.current)return;
      if(!data.success){setError(data.error);return;}
      if(data.periodStart!==periodStart || data.periodEnd!==periodEnd){setError('Saved period changed. Reopen the return.');return;}
      const decisions:Record<string,PraOrdinaryDecision>={};
      for(const row of data.rows) if(row.kind==='INVOICE' && row.data.direction==='PURCHASE') decisions[row.id]={purchaseUse:'pending'};
      setChoices(decisions);setSnapshot(data);
    } catch {if(seq===sequence.current)setError('Could not load saved records.');}
    finally {if(seq===sequence.current)setLoading(false);}
  },[draftId,periodStart,periodEnd]);
  useEffect(()=>{void load();return()=>{sequence.current++;lock.current=false;}},[load]);
  const changeChoice=(id:string,decision:PraOrdinaryDecision)=>{setChoices(old=>({...old,[id]:decision}));setResult(null);setError('');};
  const calculate=async()=>{
    if(!snapshot||lock.current)return;
    if(!cap||!otherCases||!recordCompleteness){setError('Choose the cap assumption and answer both completeness questions.');return;}
    const seq=sequence.current;lock.current=true;setBusy(true);setResult(null);setError('');
    try {
      const response=await calculatePraOrdinaryWorkingAction({draftId,fingerprint:snapshot.fingerprint,periodStart,periodEnd,decisions:choices,cap,otherCases,recordCompleteness});
      if(seq!==sequence.current)return;
      if(!response.success){setError(response.error);return;}
      setResult(response.result);
    } catch {if(seq===sequence.current)setError('Could not calculate working paper. Reload and try again.');}
    finally {if(seq===sequence.current){lock.current=false;setBusy(false);}}
  };
  const purchases=snapshot?.rows.filter(r=>r.kind==='INVOICE'&&r.data.direction==='PURCHASE') || [];
  return <section aria-labelledby="pra-phase3-title" className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/30 p-4">
    <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 id="pra-phase3-title" className="font-semibold">Ordinary invoice working</h3><p className="text-xs text-muted-foreground">Uses saved invoices; purchase decisions below are temporary and not saved.</p></div><button type="button" className="text-sm underline" onClick={()=>void load()} disabled={loading}>Reload working</button></div>
    <p className="text-sm">Conditional preparation only—not a PRA return, tax payable, refund, verified eligibility or filing approval. Actual PRA mapping and current rules require review.</p>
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
      <label className="block text-sm">Cap assumption<select aria-label="Ordinary input cap assumption" className="mt-1 w-full rounded border bg-white p-2" value={cap} onChange={e=>{setCap(e.target.value as typeof cap);setResult(null);setError('');}}><option value="">Choose after review</option><option value="ordinary-80-assumed">Illustrate 80% cap for the documented window</option><option value="no-cap-assumed">Illustrate no cap — exception must be reviewed</option></select></label>
      <label className="block text-sm">Have you recorded all sales and purchases for this period, including any known zero? <select aria-label="Sales and purchase completeness" className="mt-1 w-full rounded border bg-white p-2" value={recordCompleteness} onChange={e=>{setRecordCompleteness(e.target.value as typeof recordCompleteness);setResult(null);setError('');}}><option value="">Choose</option><option value="complete-declared">Yes, I reviewed the complete records</option><option value="unsure">Not sure / incomplete</option></select></label>
      <label className="block text-sm">Are there prior credits, withholding, capital assets, digital collections, notes or other adjustments?<select aria-label="Other credits and special cases" className="mt-1 w-full rounded border bg-white p-2" value={otherCases} onChange={e=>{setOtherCases(e.target.value as typeof otherCases);setResult(null);setError('');}}><option value="">Choose</option><option value="none-reported">None reported after review</option><option value="present">Yes</option><option value="unsure">Not sure</option></select></label>
      <button type="button" onClick={()=>void calculate()} className="rounded-lg bg-emerald-800 px-4 py-2 text-sm font-semibold text-white">{busy?'Preparing…':'Prepare ordinary working'}</button>
    </fieldset>}
    {result && <div role="status" className="space-y-2 rounded border bg-white p-3 text-sm">
      <p className="font-semibold">Conditional working · not filed</p>
      {result.working && <><p>Recorded sales tax: Rs {result.working.selectedSalesTax} · recorded purchase tax: Rs {result.working.selectedPurchaseTax}</p><p>Assumed eligible: Rs {result.working.assumedEligibleInput} · assumed restricted: Rs {result.working.assumedIneligibleInput} · pending: Rs {result.working.pendingInput}</p><p>Illustrative cap: {result.working.assumedCap===null?'not applied':`Rs ${result.working.assumedCap}`} · assumed input used: Rs {result.working.inputUsed} · not used under assumption: Rs {result.working.inputNotUsedByAssumedCap}</p>{result.working.ordinarySubtotal!==null && <p>Ordinary arithmetic subtotal: <strong>Rs {result.working.ordinarySubtotal}</strong> — not a net payable.</p>}</>}
      {result.blockers.length>0 && <div className="rounded border border-amber-300 bg-amber-50 p-2"><p className="font-semibold">Review needed; no ordinary subtotal</p><ul className="list-disc pl-5">{result.blockers.map(b=><li key={b}>{b}</li>)}</ul></div>}
      {result.working && result.working.ordinarySubtotal===null && !result.blockers.length && <p>Excess or unresolved input: no subtotal, refund or carry-forward has been determined.</p>}
      <p>Net payable and filing readiness are not calculated. Check eligibility, period, portal treatment and source evidence with a qualified reviewer.</p>
    </div>}
  </section>;
}
