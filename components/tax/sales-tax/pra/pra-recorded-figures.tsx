"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getPraCalculationSnapshotAction } from "@/app/actions/sales-tax-pra-calculation";
import { summarizePraWorkpapers, type PraAmountSummary, type PraEntrySummary } from "@/lib/sales-tax/pra/workpaper-summary";
import { groupPraPreparationRecords, praPreparationGroup, type PraPreparationGroupKey, type PraPreparationGroups } from "@/lib/sales-tax/pra/annexure-preparation";

type FigureGroup = Exclude<PraPreparationGroupKey, "invalidDirection">;
type View = { key: string; summary: PraEntrySummary; groups: PraPreparationGroups; groupSummaries: Record<FigureGroup, PraEntrySummary> };
const FIGURE_GROUPS: ReadonlyArray<{ key: FigureGroup; label: string; direction: "sales" | "purchase" }> = [
  { key: "domesticSales", label: "Domestic sales · possible Annex C", direction: "sales" },
  { key: "exportSales", label: "Service exports · annexure to confirm", direction: "sales" },
  { key: "unassignedSales", label: "Sales needing grouping", direction: "sales" },
  { key: "domesticPurchases", label: "Domestic purchases · possible Annex A", direction: "purchase" },
  { key: "importedGoods", label: "Imported goods · possible Annex B", direction: "purchase" },
  { key: "unassignedPurchases", label: "Purchases needing grouping", direction: "purchase" },
];

function GroupAmount({ label, value }: { label: string; value: PraAmountSummary }) {
  return <div><dt className="text-xs text-muted-foreground">{label}</dt><dd className="font-medium">{value.entered ? `Rs ${value.amount}` : "Not entered"}{value.missing > 0 && <span className="ml-1 text-xs text-amber-800">({value.missing} missing)</span>}</dd></div>;
}

function Amount({ label, value }: { label: string; value: PraAmountSummary }) {
  return <div className="rounded-lg border bg-background p-3">
    <p className="text-sm text-muted-foreground">{label}</p>
    <p className="mt-1 font-semibold">{value.entered ? `Rs ${value.amount}` : "No amount entered"}</p>
    <p className="mt-1 text-xs text-muted-foreground">
      {value.rowCount === 0 ? "No records" : `${value.entered} of ${value.rowCount} records have an amount`}
      {value.missing > 0 && <span className="font-medium text-amber-800"> · Partial: {value.missing} missing</span>}
    </p>
  </div>;
}

/** A point-in-time sum of recorded amounts. Not a calculation of PRA tax. */
export function PraRecordedFigures({ draftId, periodStart, periodEnd }: { draftId: string; periodStart: string; periodEnd: string }) {
  const key = JSON.stringify([draftId, periodStart, periodEnd]);
  const [view, setView] = useState<View | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const sequence = useRef(0);
  const load = useCallback(async () => {
    const current = ++sequence.current;
    setLoading(true); setError(""); setView(null);
    try {
      // This existing owner-scoped action refuses snapshots over the 500-record
      // limit or containing invalid versions, rather than silently truncating.
      const result = await getPraCalculationSnapshotAction(draftId);
      if (sequence.current !== current) return;
      if (result.success === false) { setError(result.error); return; }
      if (result.periodStart !== periodStart || result.periodEnd !== periodEnd) {
        setError("Saved return period does not match this screen. Reopen the return before continuing.");
        return;
      }
      const groupSummaries = Object.fromEntries(FIGURE_GROUPS.map(({ key: group }) => [group,
        summarizePraWorkpapers(result.rows.filter((row) => praPreparationGroup(row) === group), periodStart, periodEnd),
      ])) as Record<FigureGroup, PraEntrySummary>;
      setView({ key, summary: summarizePraWorkpapers(result.rows, periodStart, periodEnd), groups: groupPraPreparationRecords(result.rows), groupSummaries });
    } catch {
      if (sequence.current === current) setError("Could not load saved invoice amounts. Try again.");
    } finally {
      if (sequence.current === current) setLoading(false);
    }
  }, [draftId, key, periodStart, periodEnd]);
  useEffect(() => {
    void load();
    return () => { sequence.current += 1; };
  }, [load]);
  const summary = view?.key === key ? view.summary : null;
  return <section aria-labelledby="pra-recorded-figures-title" className="space-y-3 rounded-xl border bg-muted/20 p-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div><h3 id="pra-recorded-figures-title" className="font-semibold">Recorded invoice figures</h3><p className="mt-1 text-xs text-muted-foreground">A snapshot of saved workpapers. Reload after changing records.</p></div>
      <button type="button" className="text-sm underline" disabled={loading} onClick={() => void load()}>Reload figures</button>
    </div>
    <p className="text-sm">These totals add the amounts as entered, including possible duplicates or invoices outside the month. They are <strong>not verified PRA return figures or tax payable</strong>; purchase tax is not automatically eligible input.</p>
    {loading && <p role="status" className="text-sm">Loading saved figures…</p>}
    {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
    {summary && <>
      <div className="grid gap-2 sm:grid-cols-2">
        <Amount label="Sales value entered" value={summary.salesValue} />
        <Amount label="Sales tax entered" value={summary.salesTax} />
        <Amount label="Purchase value entered" value={summary.purchaseValue} />
        <Amount label="Purchase tax entered" value={summary.purchaseTax} />
        {summary.withheld.rowCount > 0 && <Amount label="Withholding reported" value={summary.withheld} />}
      </div>
      <p className="text-xs text-muted-foreground">{summary.warnings.length} {summary.warnings.length === 1 ? "check" : "checks"} to review on Check problems. No checks does not prove completeness or a nil return.</p>
      {view?.key === key && <div className="space-y-2 rounded-lg border bg-background p-3">
        <h4 className="font-semibold">Return groups to review</h4>
        <p className="text-xs text-muted-foreground">Values and tax are added from your saved invoices by your selected grouping. Missing amounts are not zero. These are not prepared annexures; PRA classification, eligibility and portal fields remain unverified.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {FIGURE_GROUPS.map(({ key: group, label, direction }) => {
            const figures = view.groupSummaries[group];
            const value = direction === "sales" ? figures.salesValue : figures.purchaseValue;
            const tax = direction === "sales" ? figures.salesTax : figures.purchaseTax;
            return <div key={group} className="rounded-lg border p-3 text-sm">
              <p className="font-medium">{label} <span className="text-xs font-normal text-muted-foreground">· {view.groups[group]} {view.groups[group] === 1 ? "record" : "records"}</span></p>
              {view.groups[group] === 0 ? <p className="mt-1 text-xs text-muted-foreground">No records in this group</p> : <dl className="mt-2 grid grid-cols-2 gap-2"><GroupAmount label="Value entered" value={value} /><GroupAmount label="Tax entered" value={tax} /></dl>}
            </div>;
          })}
        </div>
        {view.groups.invalidDirection > 0 && <p role="alert" className="text-xs text-red-800">{view.groups.invalidDirection} invoice(s) have an invalid direction. Correct them before using these counts.</p>}
        <p className="text-xs text-muted-foreground">Edit an invoice to select a return group. Imported goods need their goods declaration reviewed separately. Empty groups do not prove a nil return.</p>
      </div>}
    </>}
  </section>;
}
