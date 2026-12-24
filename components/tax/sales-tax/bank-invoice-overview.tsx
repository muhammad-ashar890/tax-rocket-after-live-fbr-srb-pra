"use client";

import { useMemo, useState } from "react";
import { checkPraBankRows, type PraBankInvoice } from "@/lib/sales-tax/pra/bank-review-suggestion";

type ReviewRow = { id: string; date: string; description: string; debit: string; credit: string };

export function BankInvoiceOverview({ invoices, rows, reviewed, invoiceTab, onTab, message, onRow, currentMonthLinks = false }: {
  currentMonthLinks?: boolean;
  invoices: PraBankInvoice[];
  rows: ReviewRow[];
  reviewed: number;
  invoiceTab: boolean;
  onTab: (showInvoices: boolean) => void;
  message?: string;
  onRow: (row: ReviewRow) => void;
}) {
  const [filter, setFilter] = useState("All");
  const [supplier, setSupplier] = useState("");
  const matches = useMemo(() => {
    const result = new Map<PraBankInvoice, ReviewRow[]>();
    const checks = checkPraBankRows(rows, invoices, true);
    for (const row of rows) {
      for (const invoice of checks.get(row.id)?.candidates ?? []) {
        const candidates = result.get(invoice) ?? [];
        candidates.push(row);
        result.set(invoice, candidates);
      }
    }
    return result;
  }, [invoices, rows]);
  function status(invoice: PraBankInvoice) {
    const total = invoice.total.replaceAll(",", "").trim();
    if (invoice.staleLinks || !/^\d+(\.\d{1,2})?$/.test(total)) return "Review";
    const [whole, fraction = ""] = total.split(".");
    const due = BigInt(whole + fraction.padEnd(2, "0"));
    const linked = BigInt(invoice.linkedPaisa ?? "0");
    if (linked > due) return "Review";
    if (linked > 0n) return linked === due ? "Matched" : "Partial";
    return "Unmatched";
  }
  const suppliers = [...new Set(invoices.filter(i => i.direction === "PURCHASE").map(i => i.party).filter(Boolean))].sort();
  const visible = invoices.filter(invoice => filter === "All" || (filter === "Needs attention" ? status(invoice) !== "Matched" : filter === "Possible matches" ? status(invoice) !== "Matched" && matches.has(invoice) : filter === "By supplier" ? invoice.direction === "PURCHASE" && (!supplier || invoice.party === supplier) : invoice.direction === filter));
  return <section className="my-4 space-y-3" aria-label="Invoice and bank review">
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {[["Transactions reviewed", reviewed + " / " + rows.length], ["Sales invoices", invoices.filter(i => i.direction === "SALES").length], ["Purchase invoices", invoices.filter(i => i.direction === "PURCHASE").length]].map(([label,value], index) =>
        <div key={label} className="rounded-lg bg-muted/50 p-3"><span className="text-xs text-muted-foreground">{label}</span><strong className="block text-sm">{message && index > 0 ? "Unavailable" : value}</strong></div>)}
    </div>
    <div className="inline-flex gap-1 rounded-xl bg-muted p-1">{["Invoices","Bank transactions"].map((name,index) =>
      <button key={name} type="button" aria-pressed={invoiceTab === (index === 0)} onClick={() => onTab(index === 0)} className="rounded-lg px-3 py-2 text-sm aria-pressed:bg-background aria-pressed:shadow-sm">{name} ({index === 0 ? message ? "..." : invoices.length : rows.length})</button>)}</div>
    {invoiceTab && <div className="space-y-3">
      {message ? <p role="status">{message}</p> : <>
        <div className="flex flex-wrap gap-2">{["All","Needs attention","SALES","PURCHASE","By supplier"].map((key,i) => <button key={key} type="button" aria-pressed={filter === key} onClick={()=>setFilter(key)} className="rounded-full border px-3 py-1 text-xs aria-pressed:border-emerald-800">{["All","Needs attention","Sales","Purchases","By supplier"][i]}</button>)}<button type="button" disabled={!rows.length || !invoices.length} aria-pressed={filter === "Possible matches"} onClick={() => setFilter("Possible matches")} className="rounded-full border px-3 py-1 text-xs aria-pressed:border-emerald-800 disabled:opacity-50">Auto-match</button></div>
        {filter === "By supplier" && <select aria-label="Supplier" value={supplier} onChange={e => setSupplier(e.target.value)} className="max-w-full rounded border px-2 py-1 text-sm"><option value="">All suppliers</option>{suppliers.map(name => <option key={name}>{name}</option>)}</select>}
        {filter === "Possible matches" && <p role="status" className="text-sm">{visible.length} invoice(s) with a suggested payment. Select a payment to review and link it.</p>}
        <details className="text-xs text-muted-foreground"><summary className="cursor-pointer">How matching works</summary>Suggestions compare the invoice reference, payment direction and amount, including partial payments. Review the transaction before recording a payment link.</details>
        <ul className="max-h-[32rem] divide-y overflow-y-auto rounded-xl border">{visible.map((invoice,i) => <li key={i} className="space-y-1 p-3 text-sm">
          <div className="flex flex-wrap justify-between gap-2"><strong>{invoice.number}</strong><span className="flex items-center gap-2">Rs {invoice.total}<span className="rounded-full border px-2 py-0.5 text-xs">{status(invoice)}</span></span></div>
          <p className="text-xs text-muted-foreground">{invoice.direction === "SALES" ? "Sale" : "Purchase"} · {invoice.party} · {invoice.date}</p>
          {invoice.linkedPaisa !== undefined && <p className="text-xs">{invoice.staleLinks ? "Invoice changed. Review saved links before using the balance." : linkBalance(invoice.total, invoice.linkedPaisa, currentMonthLinks)}</p>}
          {status(invoice) !== "Matched" && (matches.get(invoice)?.map(row => {
            const amount = Number(row.debit.replaceAll(",", "")) > 0 ? row.debit : row.credit;
            const partial = Number(amount.replaceAll(",", "")) < Number(invoice.total.replaceAll(",", ""));
            return <button type="button" key={row.id} className="block w-full rounded border p-2 text-left text-xs hover:bg-muted" onClick={() => onRow(row)}>Review {partial ? "partial payment" : "possible payment"} · Rs {amount} · {row.date} · {row.description}</button>;
          }) ?? <span className="text-xs">No suggested payment</span>)}
        </li>)}</ul>{!visible.length && <p className="text-sm">No invoices in this view.</p>}
      </>}
    </div>}
  </section>;
}

function linkBalance(total: string, linked: string, currentMonth: boolean) {
  const clean = total.replaceAll(",", "").trim();
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return "Review invoice total.";
  const [whole, fraction = ""] = clean.split(".");
  const remainder = BigInt(whole + fraction.padEnd(2, "0")) - BigInt(linked);
  const format = (n: bigint) => (n / 100n).toLocaleString("en-PK") + "." + String(n % 100n).padStart(2, "0");
  const scope = currentMonth ? " in this statement month" : "";
  return "Linked" + scope + " Rs " + format(BigInt(linked)) + (remainder < 0n ? " / Links exceed invoice total" : " / Unlinked Rs " + format(remainder));
}
