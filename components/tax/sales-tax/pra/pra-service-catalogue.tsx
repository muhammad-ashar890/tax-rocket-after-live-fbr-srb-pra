"use client";

import { useState } from "react";
import entries from "@/docs/pra-research-2026-12-21/gap-review/PRA_Service_Rates_Corrected.json";

type Entry = typeof entries[number];

function rateFor(row: Entry) {
  if (row.tax_free === "True" || row.fixed_rate || row.category === "Respective") return "";
  const rate = row.reduced_rate_pct_2026_27 || (row.category === "STANDARD" ? row.standard_rate_pct : "");
  return /^\d{1,2}(\.\d{1,2})?$/.test(rate) ? String(Number(rate)) : "";
}

function describe(row: Entry) {
  if (row.tax_free === "True") return "Tax-free";
  if (row.fixed_rate) return row.fixed_rate;
  const rate = rateFor(row);
  return rate ? rate + "%" : row.reduced_rate_pct_2026_27 || "Check schedule";
}

const conditionalChoices: Record<string, readonly [string, string][]> = {
  "PS-2S-P3-1": [["Card, mobile wallet or QR payment","8"],["Other payment method","16"]],
  "PS-2S-P3-26": [["Company or authorized dealer","16"],["Other dealer","5"]],
  "FS-6": [["Government registration service","0"]],
  "FS-7": [["Government religion, art, culture or sports service","0"]],
  "FS-18": [["Service provided by a diplomatic mission","0"]],
};

function normalize(value: string) {
  return value.toLowerCase().replace(/[.\-]/g, "").trim();
}

export function PraServiceCatalogue({ start, end, apply, code, invoiceDate }: {
  code?: string; invoiceDate?: string; start: string; end: string; apply: (rate: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(code || "");
  const [selection, setSelection] = useState("");
  const [limit, setLimit] = useState(6);
  const inPeriod = start >= "2026-07-01" && end <= "2027-06-30" && start <= end && (!invoiceDate || (invoiceDate >= start && invoiceDate <= end));
  const row = entries.find(item => item.service_code === selection);
  const terms = normalize(query).split(/\s+/);
  const matches = open ? entries.filter(item => {
    const index = normalize([item.official_description, item.classification_code, item.service_code, item.category].join(" "));
    return terms.every(term => index.includes(term));
  }) : [];
  return <div className="col-span-full min-w-0 rounded-lg border bg-white p-3 text-sm">
    <button type="button" className="font-medium text-emerald-800" aria-expanded={open} onClick={() => setOpen(!open)}>
      {open ? "Close service catalogue" : "Find a service rate"} ({entries.length} entries)
    </button>
    {open && <div className="mt-2 space-y-2">
      <p className="text-xs">2026-27 research references, grade C. Confirm the transaction date, conditions and current amendments before using a rate.</p>
      {!inPeriod && <p className="text-xs text-amber-900">Outside the catalogue period or selected invoice month. Reference only.</p>}
      <label className="block">Search by service or code
        <input type="search" className="mt-1 w-full rounded border p-2" placeholder="Restaurant, software or classification code"
          value={query} onKeyDown={e => { if (e.key === "Enter") e.preventDefault(); }}
          onChange={e => { setQuery(e.target.value); setSelection(""); setLimit(6); }} />
      </label>
      {code && <button type="button" className="text-xs underline" onClick={() => {setQuery(code);setSelection("");}}>Match recorded code {code}</button>}
      {!row ? <>
        <p role="status" className="text-xs">{matches.length} matches</p>
        <ul className="divide-y">
          {matches.slice(0, limit).map(item => <li key={item.service_code}>
            <button type="button" className="w-full break-words py-2 text-left hover:bg-muted" onClick={() => setSelection(item.service_code)}>
              <span className="block text-xs font-medium text-emerald-800">{item.service_code} / {describe(item)}</span>
              {item.official_description}
            </button>
          </li>)}
        </ul>
        {matches.length > limit && <button type="button" className="underline" onClick={() => setLimit(limit + 10)}>Show more</button>}
      </> : <div className="space-y-2 break-words text-xs leading-5">
        <button type="button" className="underline" onClick={() => setSelection("")}>Back to results</button>
        <h5 className="text-sm font-semibold">{row.official_description}</h5>
        <p>{row.service_code} / Classification {row.classification_code || "unspecified"}</p>
        <p className="font-semibold">Reference: {describe(row)}</p>
        <p>{[row.conditions, row.payment_method_condition, row.exceptions].filter(Boolean).join(" ")}</p>
        <p>Input adjustment: {row.input_adjustment_allowed || "Review required"}</p>
        <p>Source: {row.source_section} / {row.schedule_reference_compilation}</p>
        {!conditionalChoices[row.service_code] && row.verification_status !== "VERIFIED" && <p className="text-amber-900">{row.verification_status}: {row.correction_note}</p>}
        {inPeriod && conditionalChoices[row.service_code] ? <fieldset className="space-y-1"><legend>Apply the condition that matches this invoice</legend>{conditionalChoices[row.service_code].map(([label, rate]) => <button key={label} type="button" className="block rounded border px-3 py-2" onClick={() => { apply(rate); setOpen(false); }}>{label} ({rate}%)</button>)}</fieldset> : inPeriod && rateFor(row) && row.verification_status !== "CONDITIONAL"
          ? <button type="button" className="rounded bg-emerald-800 px-3 py-2 font-medium text-white"
              onClick={() => { apply(rateFor(row)); setOpen(false); }}>Use {describe(row)} as an assumption</button>
          : <p>Review separately. No percentage applied.</p>}
      </div>}
    </div>}
  </div>;
}
