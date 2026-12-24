'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {getPraConnectReadinessAction} from '@/app/actions/sales-tax-pra-connect-readiness';

type Check=Extract<Awaited<ReturnType<typeof getPraConnectReadinessAction>>,{success:true}>;
/** Local preparation information only. No portal state is inferred. */
export function PraConnectReadiness({draftId}:{draftId:string}) {
  const [check,setCheck]=useState<Check|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(false);
  const seq=useRef(0);
  const load=useCallback(async()=>{
    const n=++seq.current;setCheck(null);setError('');setLoading(true);
    try {const r=await getPraConnectReadinessAction(draftId);if(n!==seq.current)return;if(r.success)setCheck(r);else setError(r.error);}
    catch {if(n===seq.current)setError('Could not check the local review. Try again.');}
    finally {if(n===seq.current)setLoading(false);}
  },[draftId]);
  useEffect(()=>{void load();return()=>{seq.current++;};},[load]);
  useEffect(()=>{
    const refresh=()=>void load();const visible=()=>{if(document.visibilityState==='visible')refresh();else {seq.current++;setCheck(null);setError('');setLoading(false);}};
    window.addEventListener('focus',refresh);window.addEventListener('pageshow',refresh);document.addEventListener('visibilitychange',visible);
    return()=>{window.removeEventListener('focus',refresh);window.removeEventListener('pageshow',refresh);document.removeEventListener('visibilitychange',visible);};
  },[load]);
  return <section className="space-y-3 rounded-xl border bg-card p-4" aria-labelledby="pra-connect-readiness">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 id="pra-connect-readiness" className="font-semibold">Before PRA Connect</h3><button type="button" className="text-sm underline" disabled={loading} onClick={()=>void load()}>Check local review again</button></div>
    <p className="text-sm">This checks saved information locally only. It does not contact PRA, approve a return or enable a connection. Changes after this check may make it outdated.</p>
    {loading&&<p role="status" className="text-sm">Checking local review…</p>}
    {error&&<p role="alert" className="text-sm text-red-800">{error}</p>}
    {check&&<p className="text-sm">Local snapshot: {check.localSnapshotMarkedAt?`marked at ${check.localSnapshotMarkedAt} when checked`:'not marked for the current saved snapshot when checked'}.</p>}
    {check&&<p className="text-sm">Saved business and month: {check.localContext==='matched' ? 'consistent with the linked PRA draft when checked' : check.localContext==='unlinked' ? 'not linked to a monthly PRA return' : 'need review before continuing'}. This is a local check, not a match against PRA.</p>}
    {check?.source?.status==='checked'&&<p className="text-sm">Local Connect source checked: {check.source.invoiceCount} invoice(s), {check.source.incompleteAmounts} with incomplete amounts, {check.source.duplicateNumbers} repeated number(s) to review. Nothing was sent to PRA.</p>}
    {check?.source?.status==='unavailable'&&<p role="status" className="text-sm">Local Connect source could not be checked. Refresh after saved information is up to date; nothing was sent to PRA.</p>}
    <dl className="grid gap-2 text-sm sm:grid-cols-2">
      <div><dt className="font-medium">Verified return and authorization</dt><dd>Not available in this phase</dd></div>
      <div><dt className="font-medium">Automated PRA connection</dt><dd>Not available</dd></div>
      <div><dt className="font-medium">Portal submission / acknowledgement</dt><dd>Unknown — not checked with PRA</dd></div>
      <div><dt className="font-medium">PSID / payment</dt><dd>Unknown — not checked with PRA</dd></div>
    </dl>
  </section>;
}
