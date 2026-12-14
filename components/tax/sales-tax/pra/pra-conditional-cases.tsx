"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {listPraWorkpapersAction} from "@/app/actions/sales-tax-pra-workpapers";
import type {PraPreparationEvidenceInfo} from "@/lib/sales-tax/pra/types";
import {Button} from "@/components/ui/button";
import {PraManualWorkpapers} from "./pra-manual-workpapers";

/** Optional, in-wizard entry to the existing withholding records. This is not
 * an applicability decision, formal return head or PRA verification. */
export function PraConditionalCases({draftId,evidence,onChanged,onDirtyChange,onBusyChange}:{draftId:string;evidence:PraPreparationEvidenceInfo[];onChanged:()=>void;onDirtyChange:(dirty:boolean)=>void;onBusyChange:(busy:boolean)=>void}) {
  const [count,setCount]=useState<number|null>(null),[error,setError]=useState(""),[loading,setLoading]=useState(true),[open,setOpen]=useState(false),[dirty,setDirty]=useState(false),[busy,setBusy]=useState(false);
  const seq=useRef(0),dirtyRef=useRef(false),busyRef=useRef(false);
  const load=useCallback(async()=>{const n=++seq.current;setLoading(true);setError("");setCount(null);try{const r=await listPraWorkpapersAction(draftId);if(n!==seq.current)return;if(r.success===false)setError(r.error);else setCount(r.workpapers.filter(w=>w.kind==="WITHHOLDING").length);}catch{if(n===seq.current)setError("Could not check saved withholding records.");}finally{if(n===seq.current)setLoading(false);}},[draftId]);
  useEffect(()=>{void load();return()=>{seq.current++;};},[load]);
  const updateDirty=useCallback((value:boolean)=>{dirtyRef.current=value;setDirty(value);onDirtyChange(value);},[onDirtyChange]);
  const updateBusy=useCallback((value:boolean)=>{busyRef.current=value;setBusy(value);onBusyChange(value);},[onBusyChange]);
  function toggle(){
    if(busyRef.current||busy)return;
    if(open && (dirtyRef.current||dirty) && !window.confirm("Close withholding? Unsaved changes will be lost.")) return;
    if(open){dirtyRef.current=false;setDirty(false);onDirtyChange(false);}
    setOpen(!open);
  }
  const changed=useCallback(()=>{void load();onChanged();},[load,onChanged]);
  return <section className="space-y-3 rounded-xl border bg-card p-4" aria-labelledby="pra-conditional-cases-heading">
    <div><h3 id="pra-conditional-cases-heading" className="font-semibold">Withholding (optional)</h3><p className="mt-1 text-sm text-muted-foreground">Add or review saved withholding records for the month when relevant. They are separate records, not automatically linked to an invoice. An empty list does not establish that withholding is inapplicable.</p></div>
    <div className="rounded-lg border bg-muted/20 p-3"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm font-medium">Saved withholding records</p><p className="text-xs text-muted-foreground">{loading?"Checking saved records…":error?"Saved records could not be checked.":`${count} saved record${count===1?"":"s"}.`}</p></div><Button type="button" variant="outline" disabled={busy} onClick={toggle}>{open?"Close withholding":"Add or review withholding"}</Button></div>
      {error&&<div className="mt-2 text-sm text-red-800" role="alert">{error} <button type="button" className="underline" disabled={loading} onClick={()=>void load()}>Retry</button></div>}
      <p className="mt-2 text-xs text-muted-foreground">An amount withheld, invoice verification and tax deposit are different facts. A saved entry is not a PRA confirmation or automatic credit.</p>
    </div>
    {open&&<PraManualWorkpapers key={`${draftId}:withholding`} draftId={draftId} evidence={evidence} withholdingOnly onChanged={changed} onDirtyChange={updateDirty} onBusyChange={updateBusy} />}
  </section>;
}
