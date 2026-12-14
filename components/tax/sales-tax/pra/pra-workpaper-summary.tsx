"use client";

import { useCallback, useEffect, useState } from "react";
import { listPraWorkpapersAction } from "@/app/actions/sales-tax-pra-workpapers";
import { summarizePraWorkpapers, type PraAmountSummary, type PraEntrySummary } from "@/lib/sales-tax/pra/workpaper-summary";

function Amount({ label, value }: { label: string; value: PraAmountSummary }) {
  return <div className="rounded-lg border bg-white p-3 text-sm">
    <p className="font-medium">{label}</p>
    <p className="mt-1 font-semibold">{value.entered ? `Rs ${value.amount}` : "No amounts entered"}</p>
    <p className="mt-1 text-xs text-muted-foreground">{value.entered} of {value.rowCount} records have an amount{value.missing ? ` · ${value.missing} missing` : ""}.</p>
  </div>;
}

export function PraWorkpaperSummary({ draftId, periodStart, periodEnd }: { draftId: string; periodStart: string; periodEnd: string }) {
  const [summary, setSummary] = useState<PraEntrySummary | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true); setError(""); setSummary(null);
    try {
      const result = await listPraWorkpapersAction(draftId);
      if (result.success === false) { setError(result.error); return; }
      setSummary(summarizePraWorkpapers(result.workpapers, periodStart, periodEnd));
    } catch { setError("Could not load workpaper amounts. Try again."); }
    finally { setLoading(false); }
  }, [draftId, periodStart, periodEnd]);
  useEffect(() => { void load(); }, [load]);
  return <section aria-labelledby="pra-entry-summary-heading" className="space-y-3 rounded-xl border border-sky-200 bg-sky-50 p-4">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 id="pra-entry-summary-heading" className="font-semibold">Entered invoice amounts and checks</h3><button type="button" className="text-sm underline" onClick={() => void load()} disabled={loading}>Reload</button></div>
    <p className="text-sm leading-6">These are sums of up to 500 returned saved records as entered, including items that may not belong to the period. No service classification, duplicate removal, input eligibility, withholding credit or PRA calculation is performed. <strong>These figures are not tax payable or return figures.</strong></p>
    {loading && <p className="text-sm" role="status">Loading saved workpapers…</p>}
    {error && <p className="text-sm text-red-800" role="alert">{error}</p>}
    {summary && <>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        <Amount label="Sales value entered" value={summary.salesValue} />
        <Amount label="Sales invoice tax entered" value={summary.salesTax} />
        <Amount label="Purchase value entered" value={summary.purchaseValue} />
        <Amount label="Purchase invoice tax entered" value={summary.purchaseTax} />
        <Amount label="Withheld amount reported" value={summary.withheld} />
      </div>
      <div className="rounded-lg border border-amber-200 bg-white p-3 text-sm"><h4 className="font-semibold">Checks to review ({summary.warnings.length})</h4>
        {summary.warnings.length === 0 ? <p className="mt-1 text-xs text-muted-foreground">No automatic alerts. This does not confirm completeness, eligibility, nil status or correctness.</p> : <><ul className="mt-2 list-disc space-y-1 pl-5 text-xs">{summary.warnings.slice(0, 50).map((warning, index) => <li key={`${warning.code}-${index}`}>{warning.message}</li>)}</ul>{summary.warnings.length > 50 && <p className="mt-2 text-xs">Showing the first 50 alerts; {summary.warnings.length - 50} more need review.</p>}</>}
      </div>
    </>}
  </section>;
}
