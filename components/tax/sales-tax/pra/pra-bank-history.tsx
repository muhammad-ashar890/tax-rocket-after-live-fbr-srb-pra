"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getPraBankHistoryAction } from "@/app/actions/sales-tax-pra-bank-history";

type Result = Extract<Awaited<ReturnType<typeof getPraBankHistoryAction>>, { success: true }>;
/** On-demand local audit view. Changes reload while open; older replies cannot
 * replace data from the current draft. This is not portal or payment proof. */
export function PraBankHistory({ draftId, revision }: { draftId: string; revision: number }) {
  const [open, setOpen] = useState(false), [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Result | null>(null), [error, setError] = useState("");
  const sequence = useRef(0);
  const load = useCallback(async () => {
    const n = ++sequence.current; setLoading(true); setResult(null); setError("");
    try {
      const response = await getPraBankHistoryAction(draftId);
      if (n !== sequence.current) return;
      if (response.success) setResult(response); else setError(response.error);
    } catch { if (n === sequence.current) setError("Could not load bank review history. Try again."); }
    finally { if (n === sequence.current) setLoading(false); }
  }, [draftId]);
  useEffect(() => { if (open) void load(); return () => { sequence.current++; }; }, [open, load, revision]);
  return <details className="rounded-lg border bg-muted/20 p-3" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary className="cursor-pointer text-sm font-semibold">Bank review history</summary>
    {open && <div className="mt-3 space-y-2 text-xs">
      <p className="text-muted-foreground">Recent recorded actions for this local PRA draft, up to 100. Older or unrecorded actions may not appear. History is not proof of payment, tax treatment or PRA filing.</p>
      <button type="button" className="underline" disabled={loading} onClick={() => void load()}>Refresh history</button>
      {loading && <p role="status">Loading bank review history…</p>}
      {error && <p role="alert" className="text-red-800">{error}</p>}
      {result && (result.events.length ? <ol className="space-y-1">{result.events.map(event => <li key={event.id}><time dateTime={event.createdAt}>{new Date(event.createdAt).toLocaleString()}</time> · {event.label}</li>)}</ol> : <p>No recorded bank actions found.</p>)}
      {result?.truncated && <p>Only the most recent 100 recorded actions are shown.</p>}
    </div>}
  </details>;
}
