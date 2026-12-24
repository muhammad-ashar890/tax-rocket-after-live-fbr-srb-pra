"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { listPraWorkpapersAction } from "@/app/actions/sales-tax-pra-workpapers";
import { calculationReviewHints } from "@/lib/sales-tax/pra/calculation-review";
import { summarizePraWorkpapers, type PraAmountSummary, type PraEntrySummary, type PraEntryWarning } from "@/lib/sales-tax/pra/workpaper-summary";

function Amount({ label, value }: { label: string; value: PraAmountSummary }) {
  return <div className="rounded-lg border bg-white p-3 text-sm">
    <p className="font-medium">{label}</p>
    <p className="mt-1 font-semibold">{value.entered ? `Rs ${value.amount}` : "No amounts entered"}</p>
    <p className="mt-1 text-xs text-muted-foreground">{value.entered} of {value.rowCount} records have an amount{value.missing ? ` · ${value.missing} missing` : ""}.</p>
  </div>;
}

const WARNING_LABELS: Record<PraEntryWarning["code"], string> = {
  JURISDICTION: "Service jurisdiction", SUPPLIER: "Supplier evidence",
  MISSING_AMOUNT: "Missing amounts", POSSIBLE_DUPLICATE: "Possible repeats", OUTSIDE_PERIOD: "Dates to check",
  INVOICE_TOTAL_DIFFERENCE: "Invoice total differences", INVOICE_RATE_DIFFERENCE: "Invoice tax arithmetic",
  UNCLASSIFIED: "Treatment to review", NO_EVIDENCE: "Supporting evidence", WITHHOLDING_UNCONFIRMED: "Withholding to review",
};

export function PraWorkpaperSummary({ draftId, periodStart, periodEnd, onInvoice }: {
  draftId: string; periodStart: string; periodEnd: string;
  onInvoice?: (direction: "SALES" | "PURCHASE", id: string) => void;
}) {
  const [limits, setLimits] = useState<Record<string,number>>({});
  const [withholdingLimit, setWithholdingLimit] = useState(20);
  const [summary, setSummary] = useState<PraEntrySummary | null>(null);
  const [withholding, setWithholding] = useState<Array<{id:string;invoice:string;hints:string[]}>>([]);
  const sequence = useRef(0);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    const current = ++sequence.current;
    setLoading(true); setError(""); setSummary(null); setWithholding([]);
    try {
      const result = await listPraWorkpapersAction(draftId);
      if (current !== sequence.current) return;
      if (result.success === false) { setError(result.error); return; }
      setSummary(summarizePraWorkpapers(result.workpapers, periodStart, periodEnd));
      const hints = calculationReviewHints(result.workpapers, periodStart, periodEnd);
      setWithholding(result.workpapers.filter((record) => record.kind === "WITHHOLDING").map((record) => ({ id: record.id, invoice: record.data.invoiceNumber || "Not entered", hints: hints[record.id] ?? [] })));

    } catch { if (current === sequence.current) setError("Could not load workpaper amounts. Try again."); }
    finally { if (current === sequence.current) setLoading(false); }
  }, [draftId, periodStart, periodEnd]);
  useEffect(() => { void load(); return () => { sequence.current++; }; }, [load]);
  // This screen is read-only; unlike editors, it is safe to clear and refresh
  // after another tab may have changed the saved records.
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === "visible") void load(); };
    const visibility = () => {
      if (document.visibilityState === "visible") refresh();
      else { sequence.current++; setSummary(null); setWithholding([]); setError(""); setLoading(false); }
    };
    window.addEventListener("focus", refresh); window.addEventListener("pageshow", refresh);
    document.addEventListener("visibilitychange", visibility);
    return () => { window.removeEventListener("focus", refresh); window.removeEventListener("pageshow", refresh); document.removeEventListener("visibilitychange", visibility); };
  }, [load]);
  return <section aria-labelledby="pra-entry-summary-heading" className="space-y-3 rounded-xl border bg-card p-4">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 id="pra-entry-summary-heading" className="font-semibold">Entered invoice amounts and checks</h3><button type="button" className="text-sm underline" onClick={() => void load()} disabled={loading}>Reload</button></div>
    <p className="text-sm leading-6">Totals include up to 500 saved records, including possible duplicates and out-of-period invoices. <strong>These figures are not tax payable or return figures.</strong></p>
    {loading && <p className="text-sm" role="status">Loading saved workpapers…</p>}
    {error && <p className="text-sm text-red-800" role="alert">{error}</p>}
    {summary && <>
      <div className="rounded-lg border border-amber-200 bg-white p-3 text-sm"><h4 className="font-semibold">Checks to review ({summary.warnings.length})</h4>
        {summary.warnings.length === 0 ? <p className="mt-1 text-xs text-muted-foreground">No automatic alerts. This does not confirm completeness, eligibility, nil status or correctness.</p> : <><div className="mt-3 space-y-3">{Object.entries(WARNING_LABELS).map(([code, label]) => {
          const group = summary.warnings.filter(warning => warning.code === code);
          const limit = limits[code] ?? 10;
          return group.length ? <section key={code} className="rounded-lg border bg-background p-3"><h5 className="text-xs font-semibold">{label} <span className="font-normal text-muted-foreground">({group.length})</span></h5><ul className="mt-2 list-disc space-y-1 pl-5 text-xs">{group.slice(0,limit).map((warning, index) => <li className="break-words" key={index}>{warning.message}
            {onInvoice && warning.invoiceId && warning.direction && <button type="button" className="ml-2 font-medium text-emerald-800 underline"
              onClick={() => onInvoice(warning.direction!, warning.invoiceId!)}>Open invoice</button>}
          </li>)}</ul>
          {group.length > limit && <button type="button" className="mt-2 text-xs underline" onClick={() => setLimits(old => ({...old,[code]:limit+20}))}>Show more ({group.length-limit} remaining)</button>}
          </section> : null;
        })}</div></>}
      </div>
      <details className="rounded-lg border bg-background p-3"><summary className="cursor-pointer text-sm font-semibold">Entered amounts</summary>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        <Amount label="Sales value entered" value={summary.salesValue} />
        <Amount label="Sales invoice tax entered" value={summary.salesTax} />
        <Amount label="Purchase value entered" value={summary.purchaseValue} />
        <Amount label="Purchase invoice tax entered" value={summary.purchaseTax} />
        <Amount label="Withheld amount reported" value={summary.withheld} />
      </div>
      </details>
      {withholding.length > 0 && <div className="rounded-lg border bg-white p-3 text-sm">
        <h4 className="font-semibold">Withholding records to check ({withholding.length})</h4>
        <p className="mt-1 text-xs text-muted-foreground">Invoice-number matches are suggestions from saved records only. They do not verify PRA status, deposit or eligibility. Edit withholding from the sales step.</p>
        <div className="mt-2 space-y-2">{withholding.slice(0, withholdingLimit).map((record) => <details key={record.id} className="rounded border p-2"><summary className="cursor-pointer break-words">Invoice reference: {record.invoice}</summary><ul className="mt-2 list-disc space-y-1 pl-5 text-xs">{record.hints.map((hint, index) => <li key={index}>{hint}</li>)}</ul></details>)}</div>
        {withholding.length > withholdingLimit && <button type="button" className="mt-2 text-xs underline" onClick={() => setWithholdingLimit(n => n+20)}>Show more withholding records</button>}
      </div>}

    </>}
  </section>;
}
