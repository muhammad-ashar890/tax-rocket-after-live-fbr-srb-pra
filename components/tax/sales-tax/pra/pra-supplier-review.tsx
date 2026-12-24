"use client";

import { useEffect, useState } from "react";
import { praSupplierReviewAction } from "@/app/actions/sales-tax-pra-allocation";
import type { supplierReview } from "@/lib/sales-tax/pra/supplier-review";

function money(value: string | null) {
  if (value === null) return "Check amount";
  const n = BigInt(value);
  return "Rs " + (n / 100n).toLocaleString("en-US") + "." + String(n % 100n).padStart(2,"0");
}

export function PraSupplierReview({draftId, revision}: {draftId: string; revision: number}) {
  const [report,setReport] = useState<ReturnType<typeof supplierReview>>();
  const [error,setError] = useState("");
  const [reload,setReload] = useState(0);
  const [filter,setFilter] = useState("all");
  const [search,setSearch] = useState("");
  const [limit,setLimit] = useState(25);
  useEffect(() => {
    let current = true;
    setReport(undefined); setError("");
    const refresh = () => setReload(n => n+1);
    window.addEventListener("focus",refresh);
    void praSupplierReviewAction(draftId).then(result => {
      if (!current) return;
      if (result.success === false) setError(result.error);
      else setReport(result.report);
    }).catch(() => { if (current) setError("Could not load supplier payments."); });
    return () => { current = false; window.removeEventListener("focus",refresh); };
  },[draftId,revision,reload]);
  const groups = new Map<string, NonNullable<typeof report>["lines"]>();
  for (const line of report?.lines ?? []) {
    const list = groups.get(line.key) ?? [];
    list.push(line);
    groups.set(line.key,list);
  }
  const suppliers = report?.suppliers.filter(s => {
    const rows = groups.get(s.key)!;
    if (filter === "limit" && !s.reviewLimit) return false;
    if (filter === "evidence" && !rows.some(i => i.checks.length)) return false;
    if (filter === "age" && !rows.some(i => i.late || (i.open !== "0" && (i.age ?? 0) >= 150))) return false;
    if (filter === "missing" && s.registration && !rows.some(i => i.timing === "Check source")) return false;
    if (filter === "open" && s.open === "0") return false;
    return rows.some(i => [i.name,i.number,i.registration].join(" ").toLowerCase().includes(search.trim().toLowerCase()));
  }).sort((a,b) => Number(b.reviewLimit)-Number(a.reviewLimit) || a.name.localeCompare(b.name)) ?? [];
  return <section aria-label="Supplier payment review" className="mt-4 space-y-3 rounded-xl border bg-card p-4 text-sm">
    <div className="flex items-center justify-between gap-2">
      <h3 className="font-semibold">Supplier payments and invoice age</h3>
      <button type="button" className="underline" onClick={() => setReload(n=>n+1)}>Refresh</button>
    </div>
    {error && <p role="alert">{error}</p>}
    {!report && !error && <p role="status">Checking payment splits...</p>}
    {report && <>
      <p className="text-xs text-muted-foreground">Through {report.asOf}. Linked payments are for the selected month. Unmatched balances include earlier purchases. Only saved payment splits count.</p>
      <div className="flex flex-wrap gap-2">
        <input type="search" aria-label="Find supplier or invoice" placeholder="Supplier, registration or invoice"
          className="min-w-0 flex-1 basis-56 rounded-lg border p-2" value={search} onChange={e=>{setSearch(e.target.value);setLimit(25);}} />
        <select aria-label="Supplier review filter" className="rounded-lg border p-2" value={filter} onChange={e=>{setFilter(e.target.value);setLimit(25);}}>
          <option value="all">All suppliers</option>
          <option value="open">Unmatched balance</option>
          <option value="limit">Over Rs 50,000 after utilities</option>
          <option value="evidence">Supplier evidence to review</option>
          <option value="age">Near or past 180 days</option>
          <option value="missing">Check source or ID</option>
        </select>
      </div>
      {!suppliers.length && <p role="status">{report.lines.length ? "No suppliers match these filters." : "No purchase invoices in this or earlier linked months."}</p>}
      {suppliers.slice(0,limit).map(s => <details key={s.key} className="rounded-lg border p-3">
        <summary className="cursor-pointer break-words">
          <strong>{s.name || "Unnamed supplier"}</strong> - {s.registration || "Check ID, shown separately"}
          <span className="mt-1 block text-xs">{s.unknown ? "Partial totals, check source. " : ""}Linked {money(s.linked)} | Unmatched {s.unknown === groups.get(s.key)!.length ? "unknown" : money(s.open)}</span>
          <span className="block text-xs">Threshold review {money(s.thresholdBase)} | Utilities excluded {money(s.utility)}</span>
          {s.unclassified !== "0" && <span className="block text-xs text-amber-800">Includes {money(s.unclassified)} without a utility classification.</span>}
          {s.reviewLimit && <span className="text-xs text-amber-800">Over Rs 50,000. Check banking evidence and utility exclusions.</span>}
        </summary>
        {groups.get(s.key)!.map(i => <div key={i.id} className="mt-2 flex flex-wrap justify-between gap-2 border-t pt-2 text-xs">
          <span>{i.name} / {i.number} / {i.date || "Date missing"} / {i.age === null ? "Check date" : i.age + " days"}</span>
          <span>{i.timing} | Unmatched {money(i.open)}</span>
          {i.utility && <span>Utility payment excluded from threshold only</span>}
          {i.checks.length > 0 && <span className="w-full text-amber-900">{i.checks.join(" / ")}</span>}
        </div>)}
      </details>)}
      {suppliers.length > limit && <button type="button" className="underline" onClick={()=>setLimit(n=>n+25)}>Show more suppliers</button>}
      <p className="text-xs text-muted-foreground">Review reminders only. Check credit terms before applying the 180-day test. Missing or non-ISO payment dates and dates outside the payment month need review. These figures do not change tax eligibility.</p>
    </>}
  </section>;
}
