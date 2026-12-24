"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {getPraReviewSnapshotAction,markPraReviewSnapshotAction} from "@/app/actions/sales-tax-pra-review-snapshot";
import {capitalAmount,capitalMonths,type CapitalRemainder} from "@/lib/sales-tax/pra/capital-ledger";
import {summarizePraWorkpapers} from "@/lib/sales-tax/pra/workpaper-summary";
import {PRA_WORKPAPER_FIELDS} from "@/lib/sales-tax/pra/workpapers";
import type {PraReviewSnapshot} from "@/lib/sales-tax/pra/review-snapshot";
import {Button} from "@/components/ui/button";

type Loaded=Extract<Awaited<ReturnType<typeof getPraReviewSnapshotAction>>,{success:true}>;
const money=(s:string)=>{const n=BigInt(s);return `${n/100n}.${String(n%100n).padStart(2,"0")}`;};
function Disclosure({title,children,className="rounded border p-2"}:{title:React.ReactNode;children:React.ReactNode;className?:string}) {
  const [open,setOpen]=useState(false);
  return <details className={className} onToggle={e=>{if(e.target===e.currentTarget)setOpen(e.currentTarget.open);}}><summary className="cursor-pointer text-sm font-medium">{title}</summary>{open&&children}</details>;
}
function Section({title,count,children}:{title:string;count:number;children:React.ReactNode}) {
  return <Disclosure className="rounded-lg border bg-white p-3" title={<>{title} <span className="text-muted-foreground">({count})</span></>}><div className="mt-3 space-y-2">{count?children:<p className="text-sm text-muted-foreground">No saved records in this section.</p>}</div></Disclosure>;
}
function warnings(value:string):string {
  try {const parsed=JSON.parse(value);if(Array.isArray(parsed)&&parsed.every(x=>typeof x==="string")) return parsed.length?parsed.join("; "):"No import warnings";} catch {}
  return value;
}
function Lines({items}:{items:Array<[string,string|null|undefined]>}) {return <dl className="grid gap-2 text-sm sm:grid-cols-2">{items.map(([label,value],i)=><div key={`${label}-${i}`}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="break-words">{value || "Not entered"}</dd></div>)}</dl>;}
function ReviewDetails({snapshot}:{snapshot:PraReviewSnapshot}) {
  const [page,setPage]=useState(0);const pageSize=50;const max=Math.max(1,Math.ceil(snapshot.rows.length/pageSize));
  const evidenceName=(id:string|null)=>snapshot.evidence.find(e=>e.id===id)?.fileName??(id?"Unavailable":"None linked");
  const statements=new Map(snapshot.statements.map(s=>[s.id,s.fileName]));
  const totals=summarizePraWorkpapers(snapshot.workpapers,snapshot.draft.periodStart,snapshot.draft.periodEnd);
  return <div className="space-y-4">
    <div className="grid gap-3 sm:grid-cols-2" aria-label="Saved preparation summary">
      <div className="rounded-xl border bg-card p-3.5"><p className="text-xs text-muted-foreground">Sales value entered</p><p className="mt-1 text-lg font-semibold tabular-nums">{totals.salesValue.entered ? `Rs ${totals.salesValue.amount}` : "Not entered"}</p><p className="mt-1 text-xs text-muted-foreground">{totals.salesValue.rowCount} sales invoice(s){totals.salesValue.missing ? ` · ${totals.salesValue.missing} value(s) missing` : ""}</p></div>
      <div className="rounded-xl border bg-card p-3.5"><p className="text-xs text-muted-foreground">Purchase value entered</p><p className="mt-1 text-lg font-semibold tabular-nums">{totals.purchaseValue.entered ? `Rs ${totals.purchaseValue.amount}` : "Not entered"}</p><p className="mt-1 text-xs text-muted-foreground">{totals.purchaseValue.rowCount} purchase invoice(s){totals.purchaseValue.missing ? ` · ${totals.purchaseValue.missing} value(s) missing` : ""}</p></div>
      <div className="rounded-xl border bg-card p-3.5"><p className="text-xs text-muted-foreground">Checks to review</p><p className="mt-1 text-lg font-semibold tabular-nums">{totals.warnings.length}</p><p className="mt-1 text-xs text-muted-foreground">No alerts does not confirm completeness.</p></div>
      <div className="rounded-xl border bg-card p-3.5"><p className="text-xs text-muted-foreground">Supporting files</p><p className="mt-1 text-lg font-semibold tabular-nums">{snapshot.evidence.length}</p><p className="mt-1 text-xs text-muted-foreground">Saved in this draft.</p></div>
    </div>
    <p className="text-xs leading-5 text-muted-foreground">Figures are amounts as entered, including possible duplicates or records outside this month. They are not PRA return figures or tax payable.</p>
    <Section title="Business and month" count={1}><Lines items={[["Business",snapshot.draft.businessName],["Registration",snapshot.draft.registrationNo],["Branch / business ID",snapshot.draft.branchBusinessId],["Service description",snapshot.draft.serviceDescription],["Period start",snapshot.draft.periodStart],["Period end",snapshot.draft.periodEnd]]}/></Section>
    <Disclosure className="rounded-lg border bg-white p-3" title="Entered figures and checks"><div className="mt-3 space-y-2"><p className="text-sm">These are entered amounts only, not verified return figures or tax payable. Missing amounts are not treated as nil.</p><Lines items={[["Sales value",totals.salesValue.entered?`Rs ${totals.salesValue.amount} (${totals.salesValue.missing} missing)`:"No amount entered"],["Sales tax",totals.salesTax.entered?`Rs ${totals.salesTax.amount} (${totals.salesTax.missing} missing)`:"No amount entered"],["Purchase value",totals.purchaseValue.entered?`Rs ${totals.purchaseValue.amount} (${totals.purchaseValue.missing} missing)`:"No amount entered"],["Purchase tax",totals.purchaseTax.entered?`Rs ${totals.purchaseTax.amount} (${totals.purchaseTax.missing} missing)`:"No amount entered"],["Withheld",totals.withheld.entered?`Rs ${totals.withheld.amount} (${totals.withheld.missing} missing)`:"No amount entered"]]}/><details><summary className="cursor-pointer text-sm">Checks to review ({totals.warnings.length})</summary>{totals.warnings.length?<ul className="list-disc space-y-1 pl-5 text-xs">{totals.warnings.map((w,i)=><li key={`${w.code}-${i}`}>{w.message}</li>)}</ul>:<p className="text-xs">No automatic alerts; this does not confirm correctness or completeness.</p>}</details></div></Disclosure>
    <Section title="Invoices and other workpapers" count={snapshot.workpapers.length}>{snapshot.workpapers.map((w,i)=><Disclosure key={w.id} title={<>{w.kind.replaceAll("_"," ")} · {w.data.number||w.data.invoiceNumber||w.data.annexureName||w.data.event||`Record ${i+1}`}</>}><div className="mt-2"><Lines items={[...PRA_WORKPAPER_FIELDS[w.kind].map(f=>[f.label,f.options?.find(option=>option.value===w.data[f.key])?.label??w.data[f.key]] as [string,string|undefined]),["Linked evidence",evidenceName(w.evidenceId)]]}/></div></Disclosure>)}</Section>
    <Section title="Evidence files" count={snapshot.evidence.length}>{snapshot.evidence.map(e=><div key={e.id} className="rounded border p-2 text-sm"><a className="font-medium underline" href={`/api/pra-preparation/evidence/${encodeURIComponent(e.id)}`} target="_blank" rel="noreferrer">{e.fileName}</a><p className="text-xs text-muted-foreground">{e.category} · {e.mimeType} · {e.sizeBytes} bytes</p></div>)}</Section>
    <Section title="Bank statements" count={snapshot.statements.length}>{snapshot.statements.map(s=><div key={s.id} className="rounded border p-2"><Lines items={[["Statement",s.fileName],["Saved row count",String(s.rowCount)],["Import warnings",warnings(s.warningsJson)]]}/></div>)}</Section>
    <Section title="Bank transactions" count={snapshot.rows.length}>
      {snapshot.rows.slice(page*pageSize,(page+1)*pageSize).map(r=><Disclosure key={r.id} title={<>{r.dateText||"No date"} · {r.description||"No description"}</>}><div className="mt-2"><Lines items={[["Statement",statements.get(r.statementId)],["Source row",String(r.sourceRow)],["Date",r.dateText],["Description",r.description],["Debit",r.debitText],["Credit",r.creditText],["Your label",r.category],["Your note",r.reviewNote],...snapshot.links.filter(l=>l.transactionId===r.id).map(l=>["Linked evidence and note",`${evidenceName(l.evidenceId)}${l.note?` · ${l.note}`:""}`] as [string,string])]}/></div></Disclosure>)}
      <div className="flex items-center gap-3 text-sm"><Button type="button" variant="outline" disabled={page===0} onClick={()=>setPage(p=>p-1)}>Previous</Button><span>Page {page+1} of {max}</span><Button type="button" variant="outline" disabled={page+1>=max} onClick={()=>setPage(p=>p+1)}>Next</Button></div>
    </Section>
    <Section title="Capital plans for this business" count={snapshot.capital.length}>{snapshot.capital.map(p=><Disclosure key={p.id} title={<>{p.invoice} · {p.supplier}</>}><div className="mt-2 space-y-2"><Lines items={[["Invoice",p.invoice],["Supplier",p.supplier],["Assumed eligible amount (Rs)",money(p.totalPaisa)],["Start month",p.start],["Remainder assumption",p.rounding],["Cap assumption",p.cap],["Source status",p.sourceStatus]]}/><details><summary className="cursor-pointer text-sm">Assumed 12-month schedule</summary><div className="mt-2 space-y-1">{capitalMonths(p.start).map((month,i)=>{const entry=p.entries.find(e=>e.month===month&&e.status==="ACTIVE");return <p key={month} className="text-sm">{month} · Rs {money(capitalAmount(BigInt(p.totalPaisa),i,p.rounding as CapitalRemainder).toString())} · {entry?"recorded":"not recorded"}</p>;})}</div></details>{p.entries.length? <div className="space-y-2"><p className="text-sm font-medium">Recorded and void entries</p>{p.entries.map(e=><div key={e.id} className="rounded bg-muted/30 p-2"><Lines items={[["Month",e.month],["Amount (Rs)",money(e.amountPaisa)],["Status",e.status],["Correction reason",e.voidReason],["Associated draft ID",e.draftId]]}/></div>)}</div>:<p className="text-sm">No recorded entries.</p>}</div></Disclosure>)}</Section>
  </div>;
}
export function PraReviewSnapshotPanel({draftId,onBusyChange}:{draftId:string;onBusyChange?:(busy:boolean)=>void}) {
  const [loaded,setLoaded]=useState<Loaded|null>(null),[error,setError]=useState(""),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[ack,setAck]=useState(false),[notice,setNotice]=useState("");
  const seq=useRef(0),inFlight=useRef(false),refreshAfterMark=useRef(false),mounted=useRef(false);
  const load=useCallback(async()=>{const n=++seq.current;setLoading(true);setLoaded(null);setAck(false);setNotice("");setError("");try{const r=await getPraReviewSnapshotAction(draftId);if(n!==seq.current)return;if(r.success===false)setError(r.error);else setLoaded(r);}catch{if(n===seq.current)setError("Could not load review. Please retry.");}finally{if(n===seq.current)setLoading(false);}},[draftId]);
  useEffect(()=>{mounted.current=true;void load();return()=>{mounted.current=false;seq.current++;};},[load]);
  // A different tab may have changed the data. Never keep presenting a local
  // marker as current after returning to this tab; re-read the server snapshot.
  // A mark in flight finishes first, then a new read supersedes its result.
  useEffect(()=>{
    const refresh=()=>{if(inFlight.current){seq.current++;refreshAfterMark.current=true;setLoaded(null);setAck(false);setNotice('');return;} void load();};
    const visible=()=>{if(document.visibilityState==='visible')refresh();};
    window.addEventListener('focus',refresh);window.addEventListener('pageshow',refresh);document.addEventListener('visibilitychange',visible);
    return()=>{window.removeEventListener('focus',refresh);window.removeEventListener('pageshow',refresh);document.removeEventListener('visibilitychange',visible);};
  },[load]);
  useEffect(()=>{onBusyChange?.(loading||busy);return()=>onBusyChange?.(false);},[loading,busy,onBusyChange]);
  const mark=async()=>{if(!loaded||!ack||inFlight.current)return;const n=seq.current;inFlight.current=true;onBusyChange?.(true);setBusy(true);setError("");setNotice("");try{const r=await markPraReviewSnapshotAction(draftId,loaded.token);if(!mounted.current||n!==seq.current)return;if(r.success===false){setLoaded(null);setAck(false);setError(r.error);return;}setLoaded({...loaded,reviewedAt:r.reviewedAt,token:r.token});setAck(false);setNotice("Local snapshot marked. This is not return approval, filing or payment.");}catch{if(mounted.current&&n===seq.current){setError("Could not mark this snapshot. Reload and try again.");setLoaded(null);setAck(false);}}finally{inFlight.current=false;if(mounted.current){setBusy(false);if(refreshAfterMark.current){refreshAfterMark.current=false;void load();}}}};
  return <section className="space-y-3 rounded-xl border bg-card p-4" aria-labelledby="snapshot-review-heading">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 id="snapshot-review-heading" className="font-semibold">Review saved information</h3><Button type="button" variant="outline" disabled={loading||busy} onClick={()=>void load()}>Reload review</Button></div>
    <p className="text-sm">Open each section to inspect the saved snapshot. If saved data changes before you mark it, you will be asked to reload. Returning to this tab reloads the snapshot; unsaved acknowledgement is cleared. This is a local checklist, not a calculated return, PRA approval, submission or payment.</p>
    <p className="text-xs text-muted-foreground">Evidence file names and links are listed; marking does not prove that a file was opened or read. Temporary calculations and unsaved forms are not included.</p>
    {loading&&<p role="status">Loading saved review…</p>}{error&&<p role="alert" className="text-sm text-red-800">{error}</p>}{notice&&<p role="status" className="text-sm">{notice}</p>}
    {loaded&&<><ReviewDetails key={loaded.token} snapshot={loaded.snapshot}/><p className="text-sm">{loaded.reviewedAt?`This snapshot was marked locally at ${loaded.reviewedAt}.`:"This snapshot has not been marked locally."}</p><label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={ack} disabled={busy} onChange={e=>setAck(e.target.checked)}/><span>I have reviewed the saved information shown in this snapshot.</span></label><Button type="button" disabled={!ack||busy||loading} onClick={()=>void mark()}>Mark local snapshot reviewed</Button></>}
  </section>;
}
