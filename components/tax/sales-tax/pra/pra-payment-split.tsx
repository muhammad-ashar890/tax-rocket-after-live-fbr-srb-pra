"use client";

import { useEffect, useRef, useState } from "react";
import { praAllocationAction } from "@/app/actions/sales-tax-pra-allocation";

type View = Extract<Awaited<ReturnType<typeof praAllocationAction>>, { saved: false }>;
const money = (n: bigint) => (n / 100n).toLocaleString("en-US") + "." + String(n % 100n).padStart(2, "0");

export function PraPaymentSplit({ draftId, row, close, dirty, busy, evidence }: {
  evidence: readonly {id:string;fileName:string}[];
  draftId: string; row: { id: string; description: string; date: string };
  close: (message?: string, count?: number) => void; dirty: (value: boolean) => void; busy: (value: boolean) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [view, setView] = useState<View>();
  const [values, setValues] = useState<Record<string,string>>({});
  const [proofs,setProofs] = useState<Record<string,string>>({});
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [edited, setEdited] = useState(false);
  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    let active = true;
    void praAllocationAction(draftId, row.id).then(result => {
      if (!active) return;
      if (result.success === false) return setError(result.error);
      if (result.saved === false) {
        setView(result);
        setProofs(Object.fromEntries(result.invoices.map(i=>[i.id,i.evidenceId || ""])));
        setValues(Object.fromEntries(result.invoices.filter(i => i.assigned !== "0")
          .map(i => [i.id, money(BigInt(i.assigned)).replace(/,/g,"")])));
      }
    }).catch(() => { if (active) setError("Could not load invoices. Close and retry."); });
    return () => { active = false; modal.close(); dirty(false); busy(false); };
  }, [draftId, row.id, dirty, busy]);
  const items = Object.entries(values).filter(([,v]) => v.trim()).map(([id,amount]) => ({id,amount:amount.trim(),evidenceId:proofs[id] || null}));
  let used = 0n;
  const invalid = items.some(({id,amount}) => {
    if (!/^\d{1,15}(\.\d{1,2})?$/.test(amount)) return true;
    const [whole, fraction=""] = amount.split(".");
    const value = BigInt(whole + fraction.padEnd(2,"0"));
    used += value;
    return !value || value > BigInt(view?.invoices.find(i => i.id === id)?.available ?? "0");
  });
  const debit = BigInt(view?.debit ?? "0");
  function cancel() {
    if (!saving && (!edited || window.confirm("Discard your payment changes?"))) close();
  }
  async function save(clear = false) {
    if (!view || saving) return;
    if ((clear || !items.length) && !window.confirm("Remove all allocations for this payment?")) return;
    setSaving(true); busy(true); setError("");
    try {
      const response = await praAllocationAction(draftId, row.id, { token: view.token, items: clear ? [] : items });
      if (response.success === false) setError(response.error);
      else close(clear || !items.length ? "Payment links removed." : "Payment split saved. No tax figures changed.", clear ? 0 : items.length);
    } catch { setError("Close and reopen to check whether your changes were saved."); }
    finally { busy(false); setSaving(false); }
  }
  return <dialog ref={dialog} aria-labelledby="split-heading" className="m-auto w-[94vw] max-w-2xl rounded-xl border bg-background p-5 text-foreground backdrop:bg-black/40"
    onCancel={e => { e.preventDefault(); cancel(); }}>
    <h3 id="split-heading" className="font-semibold">Link bank transaction to invoices</h3>
    <p className="my-2 break-words text-sm">{row.date} - {row.description}</p>
    {!view && !error && <p role="status">Checking invoices...</p>}
    {view && <fieldset disabled={saving} className="min-w-0 space-y-3 text-sm">
      <div className="flex flex-wrap justify-between gap-2 rounded-lg bg-muted p-3">
        <strong>Transaction Rs {money(debit)}</strong>
        <span role="status">{invalid ? "Enter positive amounts within invoice balances." : used > debit ? "Split exceeds transaction amount." : "Unallocated Rs " + money(debit-used)}</span>
      </div>
      {view.detached > 0 ? <p>Some linked invoices are unavailable. Remove existing links before matching again.</p> : <>
        <p>Current and earlier PRA months for this business. Enter full or partial amounts. Available includes this payment's existing share.</p>
        <input type="search" aria-label="Find invoice" placeholder="Invoice, party or YYYY-MM" value={search}
          onChange={e => setSearch(e.target.value)} className="w-full rounded-lg border bg-background p-2" />
        <div className="max-h-[40vh] divide-y overflow-y-auto">
          {view.invoices.filter(i => [i.number,i.party,i.month].join(" ").toLowerCase().includes(search.trim().toLowerCase()))
            .sort((a,b) => b.month.localeCompare(a.month)).map(i =>
            <div key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <span className="min-w-0 break-words">{i.month} / {i.number} {i.party}
                <span className="block text-xs">Available Rs {money(BigInt(i.available))} of {money(BigInt(i.total))}</span></span>
              <input aria-label={"Amount for " + i.number} inputMode="decimal" placeholder="0.00" className="w-32 rounded border bg-background p-2 text-right"
                value={values[i.id] ?? ""} onChange={e => { setValues({...values,[i.id]:e.target.value}); setEdited(true); dirty(true); }} />
              {i.linkedRevision != null && i.linkedRevision !== i.revision && <p>Invoice changed since this payment was linked. Review the amount.</p>}
              {values[i.id] && <label className="block w-full text-xs">Evidence for {i.number}<select className="ml-2 rounded border p-1" value={proofs[i.id] || ""} onChange={e=>{setProofs({...proofs,[i.id]:e.target.value});setEdited(true);dirty(true);}}>
                <option value="">None linked</option>{evidence.map(file=><option key={file.id} value={file.id}>{file.fileName}</option>)}</select></label>}
            </div>)}
          {!view.invoices.length && <p>No open invoices with a saved invoice total.</p>}
        </div>
        <p>{items.length} selected across all search results. This records your reconciliation only.</p>
      </>}
    </fieldset>}
    {error && <p role="alert" className="py-2 text-sm text-red-700">{error}</p>}
    <div className="mt-4 flex flex-wrap justify-end gap-4 text-sm">
      <button type="button" disabled={saving} onClick={cancel}>Cancel</button>
      {view && <button type="button" disabled={saving || (!view.detached && (!edited || invalid || used > debit))}
        className="rounded-lg bg-emerald-800 px-4 py-2 text-white disabled:opacity-50"
        onClick={() => void save(!!view.detached)}>{saving ? "Saving..." : view.detached ? "Remove links" : "Save split"}</button>}
    </div>
  </dialog>;
}
