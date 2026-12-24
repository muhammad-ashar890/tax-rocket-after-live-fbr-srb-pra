"use client";

import { PraServiceCatalogue } from "./pra-service-catalogue";

import { useEffect, useState, type FormEvent } from "react";
import { praResearchPeriodNotice } from "@/lib/sales-tax/pra/research-guidance";
import { praDelayEstimate, praLocationReview, calculatePraScenario, calculatePraApportionment, calculatePraCapitalSplit, praConditionalCapReference, praConditionalDateReferences, PRA_REFERENCE_RATES, PRA_REFERENCE_VERSION, type PraScenarioResult, type PraApportionmentResult, type PraCapitalResult } from "@/lib/sales-tax/pra/scenario-tools";

export function PraScenarioTools({ periodStart, periodEnd }: { periodStart: string; periodEnd: string }) {
  const [value, setValue] = useState("");
  const [rate, setRate] = useState("");
  const [eligibleInput, setEligibleInput] = useState("");
  const [includeCap, setIncludeCap] = useState(false);
  const [result, setResult] = useState<PraScenarioResult | null>(null);
  const [mixed, setMixed] = useState({ taxable: "", nonTaxable: "", reduced: "", exempt: "", input: "" });
  const [mixedResult, setMixedResult] = useState<PraApportionmentResult | null>(null);
  const [capital, setCapital] = useState("");
  const [capitalResult, setCapitalResult] = useState<PraCapitalResult | null>(null);
  const dates = praConditionalDateReferences(periodStart, periodEnd);
  const capReference = praConditionalCapReference(periodStart, periodEnd);
  useEffect(() => { setResult(null); setIncludeCap(false); }, [periodStart, periodEnd]);
  function submit(event: FormEvent) {
    event.preventDefault();
    if (includeCap && capReference.ok === false) { setResult({ ok: false, error: capReference.error }); return; }
    setResult(calculatePraScenario(value, rate, eligibleInput, includeCap, capReference.ok ? capReference.percent : 80));
  }
  // Clear old results on every input change; no stale computation can look current.
  const changed = () => setResult(null);
  return <section className="space-y-4 rounded-xl border border-amber-200 bg-amber-50 p-4" aria-labelledby="pra-scenario-heading">
    <div><h3 id="pra-scenario-heading" className="font-semibold">Illustrative rate, input and date tools</h3>
      <p className="mt-1 text-sm leading-6">Manual scenarios only—not a return, liability, deadline or eligibility decision. Figures are not saved, transferred to a return or sent to PRA. Verify the relevant period, facts, law and notices with PRA or a tax adviser before use.</p></div>
    <details className="rounded-lg border border-amber-200 bg-white p-3"><summary className="cursor-pointer text-sm font-semibold">Rate references from user-supplied 2026–27 compilation</summary>
      <p className="mt-2 text-xs leading-5">Reference {PRA_REFERENCE_VERSION}. Official provenance and subsequent changes are not verified. Edition name is not proof of a rate’s effective dates; rates are not applied automatically.</p>
      <p className="mt-2 text-xs leading-5">{praResearchPeriodNotice(periodStart, periodEnd)}</p>
      <ul className="mt-2 space-y-3">{PRA_REFERENCE_RATES.map((item) => <li key={item.label} className="text-sm"><strong>{item.label}: {item.rate}</strong> — {item.conditions}<p className="mt-1 text-xs">Source: {item.source}</p></li>)}</ul>
    </details>
    <form className="space-y-3 rounded-lg border border-amber-200 bg-white p-3" onSubmit={submit}>
      <h4 className="text-sm font-semibold">Single-amount arithmetic scenario</h4>
      <p className="text-xs leading-5">Enter a tax-exclusive value and a rate you choose. This does not determine the correct rate, invoice rounding, input entitlement, tax payable, withholding, carry-forward or return figures. Results are rounded half-up to paisa for illustration only; PRA rounding may differ.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-medium">Value before tax (PKR)<input required inputMode="decimal" className="mt-1 w-full rounded-lg border px-3 py-2 font-normal" value={value} onChange={(event) => { setValue(event.target.value); changed(); }} placeholder="100000.00" /></label>
        <label className="text-sm font-medium">Manually chosen rate (%)<input required inputMode="decimal" className="mt-1 w-full rounded-lg border px-3 py-2 font-normal" value={rate} onChange={(event) => { setRate(event.target.value); changed(); }} placeholder="16" /></label>
      </div>
      <PraServiceCatalogue start={periodStart} end={periodEnd} apply={chosen => { setRate(chosen); setResult(null); }} />
      {capReference.ok === true ? <><label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={includeCap} onChange={(event) => { setIncludeCap(event.target.checked); changed(); }} />Illustrate the {capReference.percent}% research reference using this scenario’s output tax and separately assumed eligible input.</label><p className="text-xs leading-5">{capReference.label}. {capReference.source} The selected research window does not establish eligibility, exceptions, effective dates or current validity.</p></> : <p className="text-xs leading-5 text-amber-950">{capReference.error}</p>}
      {includeCap && <><p className="text-xs leading-5 text-amber-950">Only a conditional arithmetic comparison. Exceptions, capital instalments, reduced-rate input restrictions, admissibility, adjustments and applicable rounding are not checked. Do not use this as a return input figure.</p><label className="block text-sm font-medium">Assumed eligible input (PKR)<input required inputMode="decimal" className="mt-1 w-full rounded-lg border px-3 py-2 font-normal" value={eligibleInput} onChange={(event) => { setEligibleInput(event.target.value); changed(); }} /></label></>}
      <button type="submit" className="rounded-lg bg-emerald-800 px-4 py-2 text-sm font-semibold text-white">Calculate illustration</button>
      {result && (result.ok === false ? <p role="alert" className="text-sm text-red-700">{result.error}</p> : <div role="status" className="space-y-1 rounded-lg bg-sky-50 p-3 text-sm"><p><strong>Illustrative tax:</strong> Rs {result.tax}</p><p><strong>Value plus illustrative tax:</strong> Rs {result.valuePlusTax}</p>{includeCap && capReference.ok && <><p><strong>Illustrative {capReference.percent}% of scenario tax:</strong> Rs {capReference.percent === 80 ? result.cap80 : result.cap90}</p><p><strong>Lesser of assumed input and illustrative cap:</strong> Rs {result.lesserInput}</p></>}<p className="text-xs">Not tax payable, an eligibility decision, or a return figure.</p></div>)}
    </form>
    <form className="space-y-3 rounded-lg border border-amber-200 bg-white p-3" onSubmit={(event) => { event.preventDefault(); setMixedResult(periodStart < "2025-07-10" ? {ok:false,error:"Review the period before applying the 10 July 2025 amendment."} : calculatePraApportionment(mixed.taxable, mixed.nonTaxable, mixed.reduced, mixed.exempt, mixed.input)); }}>
      <h4 className="text-sm font-semibold">Mixed-use input apportionment illustration</h4>
      <p className="text-xs leading-5">Assumes the Rule 3(2) formula applies: taxable value divided by the sum of taxable, non-taxable, reduced-rate and exempt service values, multiplied by the total common input. User must classify values and assess eligibility; exceptions, Punjab allocation, other restrictions and rounding are not checked. Gazette 108 of 2025, notification /845, effective 10 July 2025.</p>
      <div className="grid gap-3 sm:grid-cols-2">{([ ["taxable", "Taxable value"], ["nonTaxable", "Non-taxable value"], ["reduced", "Reduced-rate value"], ["exempt", "Exempt value"], ["input", "Assumed common input tax"] ] as const).map(([key, label]) => <label key={key} className="text-sm font-medium">{label} (PKR)<input required inputMode="decimal" className="mt-1 w-full rounded-lg border px-3 py-2 font-normal" value={mixed[key]} onChange={(event) => { setMixed((old) => ({ ...old, [key]: event.target.value })); setMixedResult(null); }} placeholder="0.00" /></label>)}</div>
      <button type="submit" className="rounded-lg bg-emerald-800 px-4 py-2 text-sm font-semibold text-white">Calculate apportionment illustration</button>
      {mixedResult && (mixedResult.ok === false ? <p role="alert" className="text-sm text-red-700">{mixedResult.error}</p> : <p role="status" className="rounded-lg bg-sky-50 p-3 text-sm">Illustrative proportional input: <strong>Rs {mixedResult.proportionalInput}</strong>. This is not an approved credit or return figure.</p>)}
    </form>
    <form className="space-y-3 rounded-lg border border-amber-200 bg-white p-3" onSubmit={(event) => { event.preventDefault(); setCapitalResult(calculatePraCapitalSplit(capital)); }}>
      <h4 className="text-sm font-semibold">Capital input: 12-way arithmetic</h4>
      <p className="text-xs leading-5">Section 16CC in the user-supplied compilation (PDF p. 99) describes 12 equal monthly instalments subject to section 16B and notwithstanding section 16C. Eligibility, effective period, cap interaction, instalment start and rounding are not determined here. This division does not distribute a rounding remainder.</p>
      <label className="block text-sm font-medium">Assumed capital input (PKR)<input required inputMode="decimal" className="mt-1 w-full rounded-lg border px-3 py-2 font-normal" value={capital} onChange={(event) => { setCapital(event.target.value); setCapitalResult(null); }} /></label>
      <button type="submit" className="rounded-lg bg-emerald-800 px-4 py-2 text-sm font-semibold text-white">Calculate 12-way illustration</button>
      {capitalResult && (capitalResult.ok === false ? <p role="alert" className="text-sm text-red-700">{capitalResult.error}</p> : <p role="status" className="rounded-lg bg-sky-50 p-3 text-sm">Floor per division: <strong>Rs {capitalResult.floorPerMonth}</strong>; undistributed remainder: {capitalResult.remainderPaisa} paisa. Do not treat this as a filing schedule.</p>)}
    </form>
    <div className="rounded-lg border border-amber-200 bg-white p-3"><h4 className="text-sm font-semibold">Conditional monthly date references</h4>
      {dates.ok === false ? <p className="mt-2 text-sm">{dates.error}</p> : <><p className="mt-2 text-sm">For the selected complete calendar month, the next month’s reference dates are:</p><ul className="mt-2 space-y-1 text-sm"><li>Annex C: {dates.annexC} — 2017 notice; continued applicability not confirmed.</li><li>Payment: {dates.payment} — only where a 15th due date applies.</li><li>Return: {dates.returnDate} — conditional Filing Rule 11(2).</li></ul><p className="mt-2 text-xs leading-5">Not validated due dates. These do not account for extensions, holidays, sectors, special frequencies or later amendments. Confirm the relevant notice and portal.</p></>}
    </div>
    <PraComplianceTools key={periodStart + periodEnd} start={periodStart} end={periodEnd} />
    <div className="rounded-lg border border-amber-200 bg-white p-3 text-sm"><h4 className="font-semibold">Official portal handoff — manual only</h4><ol className="mt-2 list-decimal space-y-1 pl-5"><li>Review the relevant invoices, annexures, nil/revision rules and evidence for the period.</li><li>Use PRA Iris to verify and submit if required; verification alone is not submission.</li><li>Keep the actual submitted-return acknowledgement and payment CPR separately. A PSID is not proof of payment.</li></ol><p className="mt-2 text-xs">No portal connection, automated entry, submission, status verification or payment is performed here. e-IMS is a separate obligation.</p></div>
  </section>;
}

const complianceField = "mt-1 block w-full min-w-0 rounded-lg border bg-white px-3 py-2";
const complianceCard = "space-y-3 rounded-lg border bg-white p-3 text-sm";

function PraComplianceTools({start, end}: {start:string; end:string}) {
  const [kind, setKind] = useState<"return" | "payment">("return");
  const [due, setDue] = useState("");
  const [actual, setActual] = useState("");
  const [tax, setTax] = useState("");
  const [rate, setRate] = useState("");
  const [relief, setRelief] = useState(false);
  const [origin, setOrigin] = useState("");
  const [use, setUse] = useState("");
  const [resident, setResident] = useState("");
  const result = praDelayEstimate(kind, due, actual, tax, rate, relief);
  const supported = start >= "2026-07-01" && end <= "2027-06-30" && start <= end;
  const locations = <><option value="">Unknown</option><option value="punjab">Punjab</option>
    <option value="province">Elsewhere in Pakistan</option><option value="foreign">Outside Pakistan</option></>;
  return <>
    <details className={complianceCard}>
      <summary className="cursor-pointer font-semibold">Late filing, payment and surcharge</summary>
      {!supported ? <p>These research estimates cover 2026-27 only.</p> : <>
        <p className="text-xs">Temporary estimate only. Enter the applicable deadline after any extension. Check exemptions separately. Use one full payment at a constant rate. Partial payments, fraud and notices need separate review.</p>
        <label className="block">Estimate type<select className={complianceField} value={kind}
          onChange={e => { setKind(e.target.value === "payment" ? "payment" : "return"); setActual(""); setDue(""); setRelief(false); }}>
          <option value="return">Late return</option><option value="payment">Late tax payment</option>
        </select></label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label>Confirmed due date<input type="date" className={complianceField} value={due} onChange={e => setDue(e.target.value)} /></label>
          <label>{kind === "return" ? "Filing date" : "Payment date"}<input type="date" className={complianceField} value={actual} onChange={e => setActual(e.target.value)} /></label>
          {kind === "payment" && <>
            <label>Tax due excluding penalties (PKR)<input className={complianceField} inputMode="decimal" value={tax} onChange={e => setTax(e.target.value)} /></label>
            <label>Annual inter-bank rate (%)<input className={complianceField} inputMode="decimal" value={rate} onChange={e => setRate(e.target.value)} /></label>
          </>}
        </div>
        {kind === "payment" && <label className="flex items-start gap-2"><input type="checkbox" checked={relief} onChange={e => setRelief(e.target.checked)} />
          Assume first miscalculation relief applies to the payment penalty only</label>}
        <div className="space-y-1 rounded-lg bg-muted/40 p-3" aria-live="polite">
          {"error" in result ? result.error : <>
            <p>{result.days} days late</p>
            <p className="font-medium">Estimated penalty PKR {result.penalty}</p>
            {"alternative" in result && result.alternative && <p>Counting days after day 15 above. Counting every late day instead gives PKR {result.alternative}. Confirm which reading applies.</p>}
            {"surchargeDays" in result && <p>{result.surchargeDays} surcharge days. {result.surcharge === null
              ? "Enter an annual rate from 0 to 100 with up to two decimals to estimate surcharge."
              : "Estimated surcharge PKR " + result.surcharge}</p>}
          </>}
        </div>
        <p className="text-xs">Research basis: sections 48 and 49, 17th edition, grade C. Surcharge assumes inter-bank plus 3 percentage points, 365 days, day 16 through the day before payment. Amounts rounded half up to paisa. No amount is posted.</p>
      </>}
    </details>
    <details className={complianceCard}>
      <summary className="cursor-pointer font-semibold">Service jurisdiction review</summary>
      <p className="text-xs">Review one service at a time. Use the supplying branch and actual delivery, not the bank location. For multiple locations, review each separately.</p>
      <label className="block">Supplying establishment<select className={complianceField} value={origin} onChange={e => setOrigin(e.target.value)}>{locations}</select></label>
      <label className="block">Place of use or termination<select className={complianceField} value={use} onChange={e => setUse(e.target.value)}>{locations}</select></label>
      <label className="block">Punjab resident recipient?<select className={complianceField} value={resident} onChange={e => setResident(e.target.value)}>
        <option value="">Unknown</option><option value="yes">Yes</option><option value="no">No</option></select></label>
      <p className="rounded-lg bg-muted/40 p-3" aria-live="polite">{praLocationReview(origin,use,resident)}</p>
      <p className="text-xs">Temporary checklist only. Record your conclusion and evidence in the invoice jurisdiction notes. No invoice classification changes here.</p>
    </details>
  </>;
}
