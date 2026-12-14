"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { listPraWorkpapersAction } from "@/app/actions/sales-tax-pra-workpapers";
import { listPraCapitalAction, createPraCapitalPlanAction, recordPraCapitalMonthAction, voidPraCapitalMonthAction, voidPraCapitalPlanAction } from "@/app/actions/sales-tax-pra-capital";
import type { PraWorkpaper } from "@/lib/sales-tax/pra/workpapers";

type Ledger = Extract<Awaited<ReturnType<typeof listPraCapitalAction>>, { success: true }>;
/** Local capital-instalment planning. Every mutation here clears the draft's
 * local review marker on the server, so `onChanged` lets the parent screen
 * re-read the state it is asking the owner to review. */
export function PraCapitalLedger({ draftId, onBusyChange, onChanged }: { draftId: string; onBusyChange?: (busy: boolean) => void; onChanged?: () => void }) {
  const [ledger, setLedger] = useState<Ledger | null>(null);
  const [sources, setSources] = useState<PraWorkpaper[]>([]);
  const [source, setSource] = useState(""); const [start, setStart] = useState("");
  const [eligible, setEligible] = useState("");
  const [rounding, setRounding] = useState(""); const [cap, setCap] = useState("");
  const [confirmed, setConfirmed] = useState(false); const [error, setError] = useState("");
  const [busy, setBusy] = useState(false); const [reason, setReason] = useState("");
  useEffect(() => { onBusyChange?.(busy); }, [busy, onBusyChange]);
  const load = useCallback(async () => {
    try {
      const [a, b] = await Promise.all([listPraCapitalAction(draftId), listPraWorkpapersAction(draftId)]);
      if (!a.success || !b.success) { setLedger(null); setError(!a.success ? a.error : !b.success ? b.error : "Unable to load."); return; }
      setLedger(a); setSources(b.workpapers.filter((p) => p.kind === "INVOICE" && p.data.direction === "PURCHASE")); setError("");
    } catch { setLedger(null); setError("Could not load the capital review ledger."); }
  }, [draftId]);
  useEffect(() => { void load(); }, [load]);
  async function create(e: FormEvent) {
    e.preventDefault(); if (!confirmed) { setError("Confirm these are your assumptions first."); return; }
    setBusy(true); try {
      const r = await createPraCapitalPlanAction({ draftId, workpaperId: source, eligibleAmount: eligible, startMonth: start, remainderPolicy: rounding, capTreatment: cap });
      if (!r.success) { setError(r.error); return; }
      setConfirmed(false); setSource(""); setEligible(""); setStart(""); setRounding(""); setCap(""); await load(); onChanged?.();
    } finally { setBusy(false); }
  }
  async function record(planId: string) {
    setBusy(true); try { const r = await recordPraCapitalMonthAction({ draftId, planId }); if (!r.success) setError(r.error); else { await load(); onChanged?.(); } } finally { setBusy(false); }
  }
  async function correct(planId: string, month: string) {
    setBusy(true); try { const r = await voidPraCapitalMonthAction({ draftId, planId, month, reason }); if (!r.success) setError(r.error); else { setReason(""); await load(); onChanged?.(); } } finally { setBusy(false); }
  }
  async function voidPlan(planId: string) {
    setBusy(true); try { const r = await voidPraCapitalPlanAction({ draftId, planId, reason }); if (!r.success) setError(r.error); else { setReason(""); await load(); onChanged?.(); } } finally { setBusy(false); }
  }
  return <section aria-labelledby="pra-capital-ledger-heading" className="space-y-3 rounded-xl border border-indigo-200 bg-indigo-50 p-4">
    <h3 id="pra-capital-ledger-heading" className="font-semibold">Capital instalment review ledger</h3>
    <p className="text-sm">Local planning only: the user chooses the source, start month, remainder allocation and cap placement. This does not establish eligibility, law, an actual claim or PRA status. The 2026–27 compilation section 16CC describes 12 instalments; provenance, start, rounding, exceptions and later changes need review.</p>
    <p className="text-sm font-semibold">For new plans, enter your reviewed eligible amount up to the source invoice tax; partial eligibility is a user assumption, not verified by the app. Existing plans retain the full tax previously snapshotted. Recorded entries can be selected in the calculation after reloading its snapshot. The ledger cannot validate manual credits or external returns. It cannot detect different supplier/invoice spellings, different accounts, past filings or manual credits; review all sources to avoid double counting. Same normalized business registration, supplier registration and invoice number cannot have two active plans here.</p>
    {error && <p role="alert" className="text-red-800">{error}</p>}
    <button type="button" onClick={() => void load()} disabled={busy} className="underline text-sm">Refresh capital ledger</button>
    {ledger && <><p className="text-sm">Current draft month: {ledger.month ?? "not a complete calendar month; recording unavailable"}.</p>
      <form onSubmit={(e) => void create(e)} className="space-y-2 rounded-lg border bg-white p-3"><fieldset disabled={busy} className="space-y-2">
        <label className="block">Saved purchase source<select aria-label="Saved purchase source" className="block w-full rounded border p-1" value={source} onChange={(e) => { setSource(e.target.value); setEligible(""); setConfirmed(false); }}><option value="">Choose</option>{sources.map((p) => <option key={p.id} value={p.id}>{p.data.number} · {p.data.counterpartyRegistration || "supplier registration missing"} · tax {p.data.tax || "missing"}</option>)}</select></label>
        <label className="block">Assumed eligible capital tax (PKR)<input aria-label="Assumed eligible capital tax (PKR)" inputMode="decimal" className="block w-full rounded border p-1" value={eligible} onChange={(e) => { setEligible(e.target.value); setConfirmed(false); }} /></label>
        <label className="block">Assumed start month<input aria-label="Assumed start month" type="month" className="block w-full rounded border p-1" value={start} onChange={(e) => { setStart(e.target.value); setConfirmed(false); }} /></label>
        <label className="block">Assumed remainder allocation<select aria-label="Assumed remainder allocation" className="block w-full rounded border p-1" value={rounding} onChange={(e) => { setRounding(e.target.value); setConfirmed(false); }}><option value="">Choose</option><option value="first">Extra paisa in first months</option><option value="last">Extra paisa in last months</option></select></label>
        <label className="block">Assumed capital cap placement<select aria-label="Assumed capital cap placement" className="block w-full rounded border p-1" value={cap} onChange={(e) => { setCap(e.target.value); setConfirmed(false); }}><option value="">Choose</option><option value="before">Before illustrative cap</option><option value="after">After illustrative cap</option></select></label>
        <label className="flex gap-2"><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />I reviewed the source, assumed eligibility, period and rounding; this is not a verified claim.</label>
        <button className="rounded bg-emerald-800 px-3 py-2 text-white" type="submit">Create capital review plan</button>
      </fieldset></form>
      <label className="block text-sm">Correction reason (3–300 characters)<input aria-label="Capital correction reason" className="block w-full rounded border p-1" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} /></label>
      {ledger.plans.map((plan) => <div key={plan.id} className="space-y-2 rounded-lg border bg-white p-3 text-sm"><h4 className="font-semibold">Invoice {plan.invoice} · Supplier {plan.supplier}</h4><p>Plan assumed eligible tax Rs {plan.total} · starts {plan.start} · extra paisa: {plan.rounding} months · assumed cap: {plan.cap}. Plan uses a source snapshot; review any later invoice edits separately.</p>
        {plan.sourceStatus !== "unchanged" && <div role="status" className="rounded border border-amber-300 bg-amber-50 p-2"><strong>{plan.sourceStatus === "changed" ? "Source invoice changed since plan creation." : plan.sourceStatus === "unknown" ? "Original source revision unavailable for this older plan." : "Source invoice missing or unsupported."}</strong> Review the source in its original draft and the saved plan and recorded months. Nothing was changed automatically. If correction is needed, enter a reason, explicitly void each recorded month, then void the plan and create a replacement from the reviewed source. First check any external filings; voiding a local review record does not reverse a PRA claim.</div>}
        <button type="button" disabled={busy} onClick={() => void voidPlan(plan.id)} className="rounded border px-2 py-1">Void plan after voiding months</button> <button type="button" disabled={busy || !ledger.month} onClick={() => void record(plan.id)} className="rounded border px-2 py-1">Record current month for review</button>
        <ul className="grid gap-1 sm:grid-cols-2">{plan.months.map((m) => <li key={m.month}>{m.month}: Rs {m.amount} · {m.entry} {m.entry === "recorded" && <button type="button" disabled={busy} onClick={() => void correct(plan.id, m.month)} className="underline">Void entry</button>}</li>)}</ul>
      </div>)}
      {!ledger.plans.length && <p className="text-sm">No saved capital review plans for this registration.</p>}
    </>}
  </section>;
}
