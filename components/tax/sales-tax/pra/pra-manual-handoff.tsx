"use client";

import { useCallback, useEffect, useState } from "react";
import { listPraWorkpapersAction } from "@/app/actions/sales-tax-pra-workpapers";
import { PRA_WORKPAPER_FIELDS, type PraWorkpaper } from "@/lib/sales-tax/pra/workpapers";
import type { PraPreparationEvidenceInfo } from "@/lib/sales-tax/pra/types";

type Props = { draftId: string; evidence: PraPreparationEvidenceInfo[]; onBackToEvidence: () => void };
const eventLabels = PRA_WORKPAPER_FIELDS.PORTAL_EVENT.find((field) => field.key === "event")?.options ?? [];

/** A local guide and user-entered records, never a portal status. */
export function PraManualHandoff({ draftId, evidence, onBackToEvidence }: Props) {
  const [items, setItems] = useState<PraWorkpaper[] | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true); setError(""); setItems(null);
    try {
      const result = await listPraWorkpapersAction(draftId);
      if (!result.success) { setError(result.error); return; }
      setItems(result.workpapers.filter((item) => item.kind === "PORTAL_EVENT"));
    } catch { setError("Could not load saved portal notes. Try again."); }
    finally { setLoading(false); }
  }, [draftId]);
  useEffect(() => { void load(); }, [load]);

  return <section aria-labelledby="pra-handoff-heading" className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-950">
    <h3 id="pra-handoff-heading" className="font-semibold">Manual PRA portal handoff</h3>
    <p className="text-sm">This is a preparation guide, not portal integration. This app has not contacted PRA and cannot confirm a return, payment or portal status.</p>
    <ol className="list-decimal space-y-2 pl-5 text-sm leading-6">
      <li>Save all edits, then review the business, period, supporting records and alerts above with your tax adviser. Confirm current PRA rates, eligible credits and annexure requirements independently; this app does not calculate the final return.</li>
      <li>In <strong>Invoices &amp; evidence</strong>, download the optional review CSV if useful. It contains sensitive saved workpapers only, not unsaved edits, bank rows or evidence files; it is not a PRA upload template. Download required evidence separately and keep copies secure.</li>
      <li>Open the official PRA portal below, sign in there yourself, and follow its current instructions to enter and review the return. Do not enter portal credentials in this app. Confirm dates, payment and submission requirements for your case.</li>
      <li>After any portal action, save relevant documents and record the reference in <strong>Invoices &amp; evidence → Portal evidence</strong>. Verification, submission, acknowledgement, PSID and payment/CPR are separate events; one does not establish another. Check actual portal records and payment proof independently.</li>
    </ol>
    <button type="button" onClick={onBackToEvidence} className="rounded-lg border border-emerald-700 bg-white px-3 py-2 text-sm font-medium">Back to invoices &amp; evidence</button>
    <div className="rounded-lg border border-emerald-200 bg-white p-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="font-semibold">Saved portal evidence notes</h4><button type="button" onClick={() => void load()} disabled={loading} className="text-sm underline">Reload notes</button></div>
      <p className="mt-1 text-xs">User-entered notes only, not live PRA status or proof. New or edited notes must be saved first; reload to see later changes. The list action returns up to 500 workpapers across all types.</p>
      {loading && <p className="mt-2 text-sm" role="status">Loading notes…</p>}
      {error && <p className="mt-2 text-sm text-red-800" role="alert">{error}</p>}
      {items && items.length === 0 && <p className="mt-2 text-sm">No portal evidence notes saved. This does not establish portal status.</p>}
      {items && items.length > 0 && <ul className="mt-2 space-y-2">{items.map((item) => {
        const linked = evidence.find((entry) => entry.id === item.evidenceId);
        return <li key={item.id} className="break-words rounded border p-2 text-sm">
          <p className="font-medium">{eventLabels.find((option) => option.value === item.data.event)?.label ?? "Other event"}</p>
          <p>Date: {item.data.date || "Not entered"} · Reference: {item.data.reference || "Not entered"}</p>
          {item.data.notes && <p>Notes: {item.data.notes}</p>}
          <p className="text-xs">Linked evidence: {linked ? linked.fileName : item.evidenceId ? "Unavailable" : "None"} (link is not proof)</p>
        </li>;
      })}</ul>}
    </div>
  </section>;
}
