"use client";

import { PraServiceCatalogue } from "./pra-service-catalogue";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { getPraCalculationSnapshotAction, calculatePraSnapshotAction } from "@/app/actions/sales-tax-pra-calculation";
import { calculationReviewHints } from "@/lib/sales-tax/pra/calculation-review";
import { praLedgerOptions, calculationRows, sourceAmount, type PraDraftCalculationResult, type PraDraftDecision, type PraDraftAdjustments } from "@/lib/sales-tax/pra/draft-calculation";
import { praResearchPeriodNotice } from "@/lib/sales-tax/pra/research-guidance";
import { praConditionalCapReference, PRA_REFERENCE_RATES, calculatePraApportionment, PRA_COLLECTION_SERVICES, praTaxSplit } from "@/lib/sales-tax/pra/scenario-tools";
import type { PraWorkpaper } from "@/lib/sales-tax/pra/workpapers";

const field = "mt-1 w-full min-w-0 rounded border bg-white px-2 py-1 text-sm";

function MixedInput({ tax, start, apply }: { tax: string; start: string; apply: (amount: string) => void }) {
  const [applied, setApplied] = useState(false);
  const [values, setValues] = useState(["", "", "", ""]);
  const result = start < "2025-07-10" ? {ok:false as const,error:"Review this period before applying the 10 July 2025 amendment."} : calculatePraApportionment(values[0], values[1], values[2], values[3], tax);
  return <details className="mt-2 rounded-lg bg-muted/30 p-3 text-xs">
    <summary className="cursor-pointer font-medium">Calculate mixed-use input</summary>
    <p className="my-2">Rule 3(2), Gazette 108 of 2025, /845. Enter period service values in PKR, including zeros. The taxable share applies to PKR {tax || "missing"} of input. Check eligibility and rounding before use.</p>
    <div className="grid gap-2 sm:grid-cols-2">
      {["Taxable", "Non-taxable", "Reduced rate", "Exempt"].map((label, i) =>
        <label key={label}>{label}<input className={field} inputMode="decimal" value={values[i]} onChange={e => {
          const next = [...values];
          next[i] = e.target.value;
          if (applied) { apply(""); setApplied(false); }
          setValues(next);
        }} /></label>)}
    </div>
    <div className="mt-2" aria-live="polite">{result.ok === true ? <>
      Total PKR {result.totalValue}. Proportional input PKR {result.proportionalInput}.
      <button type="button" className="ml-2 font-medium underline" onClick={() => { apply(result.proportionalInput.replaceAll(",", "")); setApplied(true); }}>Use this amount</button>
    </> : result.error}</div>
    <p>Only the applied amount goes into the estimate. Apply again after editing these values.</p>
  </details>;
}

function InvoiceSplit({ tax, month, withholdingOnly, withheld }: { tax: string; month: string; withholdingOnly: boolean; withheld?: string }) {
  const [branch, setBranch] = useState("");
  const [actual, setActual] = useState("");
  const [paymentDate, setPaymentDate] = useState("");
  const result = praTaxSplit(tax, branch, month, withheld || actual, paymentDate);
  return <details className="mt-2 rounded-lg bg-muted/30 p-3 text-xs">
    <summary className="cursor-pointer font-medium">{withholdingOnly ? "Check withholding" : "Check withholding or digital collection"}</summary>
    <p className="my-2">Preview on recorded tax of PKR {tax || "missing"}. Confirm the applicable notification and dates first. This preview does not change credits or payable.</p>
    <label>Applicable case<select className={field} value={branch} onChange={e => { setBranch(e.target.value); setActual(""); }}>
      <option value="">Choose a case</option>
      <optgroup label="Rule 5A - active company provider, excluding advertising">
        <option value="specified">Telecom, bank or insurance company</option>
        <option value="extended">Additional Rule 2(1)(f)(i)-(iii) agent under /823</option>
        <option value="other">Other company outside the specified group</option>
      </optgroup>
      <option value="ad">Advertising services</option>
      {!withholdingOnly && <optgroup label="Digital settlement by a designated agent under /816">
        {PRA_COLLECTION_SERVICES.map((name, i) => <option key={name} value={`digital:${i + 1}`}>{i + 1}. {name}</option>)}
      </optgroup>}
      <option value="review">Other or uncertain</option>
    </select></label>
    {branch && (month === "2026-07" || month === "2025-07") && <label className="block">Payment or settlement date<input type="date" className={field} value={paymentDate} onChange={event => setPaymentDate(event.target.value)} /></label>}
    <div className="mt-2 space-y-1 leading-5" aria-live="polite">
      {branch && (branch === "ad" ? <p>Rule 5A excludes advertising. Check Rule 13(2) before claiming any credit.</p>
        : "error" in result ? result.error : <>
          <p className="font-medium">{result.due ? "Agent collection" : "Recipient withholding"} ({result.percent}% of tax) PKR {result.agent}. Provider share PKR {result.provider}.</p>
          {result.rounded && <p>Agent share rounded half up to paisa for illustration. Confirm rounding.</p>}
          {withheld ? <p>Recorded withholding PKR {withheld}</p> :
            <label className="block">Compare with actual {result.due ? "collection" : "withholding"} (PKR, optional)
              <input className={field} inputMode="decimal" value={actual} onChange={e => setActual(e.target.value)} />
            </label>}
          {result.comparison && <p className="font-medium">{result.comparison}</p>}
          {result.due ? <p>Gazette 166, pp. 600-601. If collected in {month}, agent deposit and statement reference date is {result.due}. Check the monthly certificate and deposit before reviewing merchant credit.</p>
            : <p>Gazettes 109 and 167. Check active company status, non-advertising service, Rule 3 exclusions, /823 transition and actual deposit.</p>}
        </>)}
    </div>
  </details>;
}

export type PraAdvancedRequest = Parameters<typeof calculatePraSnapshotAction>[0];

export function PraAdvancedReview({request}: {request:PraAdvancedRequest}) {
  const [report,setReport] = useState<PraDraftCalculationResult | null>(null);
  useEffect(() => {
    let seq = 0;
    const refresh = () => {
      const current = ++seq;
      setReport(null);
      if (document.visibilityState === "hidden") return;
      void calculatePraSnapshotAction(request).then(response => {
        if (current !== seq) return;
        setReport(response.success === false ? {ok:false,error:response.error} : response.result);
      }).catch(() => { if (current === seq) setReport({ok:false,error:"Could not recheck the estimate. Return to Your figures."}); });
    };
    refresh();
    document.addEventListener("visibilitychange",refresh);
    window.addEventListener("focus",refresh);
    return () => { seq++; document.removeEventListener("visibilitychange",refresh); window.removeEventListener("focus",refresh); };
  },[request]);
  return <section className="space-y-2 rounded-xl border bg-white p-4 text-sm">
    <h3 className="font-semibold">Selected records estimate</h3>
    {!report ? <p role="status">Checking the latest saved records...</p> : report.ok === false ? <p role="alert">{report.error}</p> : <>
      <p className="text-lg font-semibold">{report.direction === "excess" ? "Excess credits" : "Estimated balance"} PKR {report.afterCredits}</p>
      <p>Sales tax {report.sales} / Input used {report.inputUsed} / Capital after cap {report.capitalAfterCap} / Withholding {report.withholding}</p>
      <p>Manual adjustments: prior credit {report.priorCredit} ({report.priorCreditTreatment}), additions {report.additions}, credits {report.otherCredits}</p>
      {report.reviewed && <p>Ledger: opening used {report.reviewed.opening}, digital {report.reviewed.digital}, prior withholding {report.reviewed.withheld}, charges {report.reviewed.charges}</p>}
      <details><summary className="cursor-pointer">Review assumptions ({report.reviewBlockers.length})</summary>
        <ul className="list-disc pl-4">{report.reviewBlockers.map(item => <li key={item.code}>{item.message}</li>)}</ul>
      </details>
      <p className="text-xs">Use Save advanced estimate below to keep this calculation.</p>
    </>}
  </section>;
}

export function PraDraftCalculation({ draftId, periodStart, periodEnd, onAdvanced }: { draftId: string; periodStart: string; periodEnd: string; onAdvanced?:(request:PraAdvancedRequest|null)=>void }) {
  const [matches,setMatches] = useState<Array<{id:string;status:string;receiptId:string|null}>>([]);
  const [ledger,setLedger] = useState<ReturnType<typeof praLedgerOptions>>([]);
  const [rows, setRows] = useState<PraWorkpaper[] | null>(null);
  const [capital, setCapital] = useState<Array<{ planId: string; sourceWorkpaperId: string; invoice: string; supplier: string; amount: string; capTreatment: string; recordedDraftId: string; month: string; sourceStatus: "missing" | "unknown" | "changed" | "unchanged"; currentSourceRevision: number | null }>>([]);
  const [capitalPlanIds, setCapitalPlanIds] = useState<string[]>([]);
  const [choices, setChoices] = useState<Record<string, PraDraftDecision>>({});
  const [adjustments, setAdjustments] = useState<PraDraftAdjustments>({ priorCredit: "", priorCreditTreatment: "", additions: "", otherCredits: "" });
  const [capMode, setCapMode] = useState<"" | "none" | "reference">("");
  const [agreed, setAgreed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [calculating, setCalculating] = useState(false);
  const [fingerprint, setFingerprint] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState<PraDraftCalculationResult | null>(null);
  useEffect(() => { if (!result?.ok) onAdvanced?.(null); }, [result,onAdvanced]);
  const sequence = useRef(0), inFlight = useRef(false);
  const cap = praConditionalCapReference(periodStart, periodEnd);
  const load = useCallback(async () => {
    const current = ++sequence.current; inFlight.current = false; setCalculating(false);
    setLoading(true); setError(""); setRows(null); setCapital([]); setCapitalPlanIds([]); setFingerprint(""); setChoices({}); setAdjustments({ priorCredit: "", priorCreditTreatment: "", additions: "", otherCredits: "" }); setCapMode(""); setAgreed(false); setResult(null);
    try { const response = await getPraCalculationSnapshotAction(draftId); if (current !== sequence.current) return; if (!response.success) { setError(response.error); return; } if (response.periodStart !== periodStart || response.periodEnd !== periodEnd) { setError("Saved working period changed. Reopen the draft before calculating."); return; } setMatches(response.receiptMatches || []); setLedger(praLedgerOptions(response.rows,periodStart,periodEnd)); setRows(calculationRows(response.rows)); setCapital(response.capital ?? []); setFingerprint(response.fingerprint); }
    catch { if (current === sequence.current) setError("Could not load saved records. Retry before calculating."); }
    finally { if (current === sequence.current) setLoading(false); }
  }, [draftId, periodStart, periodEnd]);
  useEffect(() => { void load(); return () => { sequence.current++; inFlight.current = false; }; }, [load]);
  // Other tabs can change the saved source. Discard the visible result and
  // any pending response when this tab is hidden; reload before using it.
  useEffect(() => {
    const invalidate = () => {
      if (document.visibilityState !== "hidden") return;
      sequence.current++; inFlight.current = false;
      setLoading(false); setCalculating(false); setRows(null); setCapital([]);
      setFingerprint(""); setChoices({}); setCapitalPlanIds([]); setAgreed(false); setResult(null);
      setError("Saved records may have changed. Reload and review your temporary selections again.");
    };
    document.addEventListener("visibilitychange", invalidate);
    return () => document.removeEventListener("visibilitychange", invalidate);
  }, []);
  function updateChoice(item: PraWorkpaper, choice: string) {
    setChoices((old) => {
      const next = { ...old };
      if (choice !== "include" && choice !== "exclude") delete next[item.id];
      else next[item.id] = { choice, amount: choice === "include" ? sourceAmount(item) : "" };
      return next;
    }); setAgreed(false); setResult(null);
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (inFlight.current || !rows || !fingerprint) return;
    if (!agreed) { setResult({ ok: false, error: "Confirm that selections and amounts are your assumptions before calculating." }); return; }
    const current = sequence.current; inFlight.current = true;
    setCalculating(true); setResult(null); setError("");
    try {
      const request = { draftId, fingerprint, periodStart, periodEnd, decisions: choices, capitalPlanIds, adjustments, capMode };
      const response = await calculatePraSnapshotAction(request);
      if (current !== sequence.current) return;
      if (!response.success) { setError(response.error); setRows(null); setFingerprint(""); setChoices({}); setCapMode(""); setAgreed(false); return; }
      setResult(response.result);
      onAdvanced?.(response.result.ok ? request : null);
    } catch { if (current === sequence.current) { setError("Could not verify the saved snapshot. Reload and review again."); setRows(null); setFingerprint(""); setChoices({}); setCapMode(""); setAgreed(false); } }
    finally { if (current === sequence.current) { inFlight.current = false; setCalculating(false); } }
  }
  const hints = calculationReviewHints(rows ?? [], periodStart, periodEnd);
  return <section aria-labelledby="pra-draft-calculation-heading" className="space-y-3 rounded-xl border border-indigo-200 bg-indigo-50 p-4">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 id="pra-draft-calculation-heading" className="font-semibold">Calculate from saved invoice and withholding records</h3><button type="button" onClick={() => void load()} disabled={loading || calculating} className="text-sm underline">Reload saved records</button></div>
    <p className="text-sm leading-6">Choose every record and review the amounts. <strong>Result is conditional arithmetic, not a verified PRA return or tax payable.</strong> Classification, invoice rates, eligible input, withheld credits and exceptions are not determined by this app. Saved records and period are checked when calculating; changes after that check are still possible. Reload before using any result. Reload or leaving this screen clears selections and results.</p>
    <p className="text-xs leading-5">Select saved invoices, withholding, capital instalments and reviewed ledger entries. Add any missing adjustments once only. A zero result does not establish a nil return. No portal mapping or filing is performed.</p>
    <p className="text-xs leading-5">Rule review: the <a href="https://punjablaws.gov.pk/laws/2956.html" target="_blank" rel="noreferrer" className="underline">Punjab Finance Act 2025</a> lists a general rate and category-specific conditions, including some reduced rates without input adjustment. Later amendments and notifications must be checked for the transaction date. The <a href="https://e.pra.punjab.gov.pk/templates/PRA_Iris_Sales_Tax_Return_FAQs.pdf" target="_blank" rel="noreferrer" className="underline">PRA Iris FAQ (2024), questions 49–57</a>, distinguishes rejection, verification, provisional credit and deposit. User-recorded statuses are not portal checks. A reported rejected withholding must be excluded or corrected; selected withholding cannot exceed its recorded invoice tax when entered.</p>
    {loading && <p role="status" className="text-sm">Loading saved records…</p>}
    {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
    {rows && rows.length === 0 && capital.length === 0 && <p className="text-sm">No saved invoice, withholding or recorded capital instalment. This does not establish a nil return.</p>}
    {rows && (rows.length > 0 || capital.length > 0) && <form onSubmit={(event) => void submit(event)} className="space-y-3"><fieldset disabled={calculating} className="space-y-3">
      <div className="space-y-2 rounded-lg border bg-white p-3 text-sm"><h4 className="font-semibold">Recorded capital ledger instalments for this month</h4><p>Choose only instalments to include. The same source workpaper cannot also be included. A different workpaper, another draft, manual credits or external filing may refer to the same input; review and avoid double counting. This does not verify any claim or PRA status.</p>{capital.length === 0 && <p>No recorded instalments found for this complete calendar month.</p>}{capital.map((entry) => <label key={entry.planId} className="block"><input type="checkbox" aria-label={`Include ledger instalment ${entry.invoice} ${entry.supplier}`} checked={capitalPlanIds.includes(entry.planId)} onChange={(e) => { setCapitalPlanIds((old) => e.target.checked ? [...old, entry.planId] : old.filter((id) => id !== entry.planId)); setAgreed(false); setResult(null); }} /> {entry.invoice} · {entry.supplier} · {entry.month} · Rs {entry.amount} · assumed {entry.capTreatment} cap{entry.recordedDraftId !== draftId ? " · recorded in another draft: verify same input and period" : ""}{entry.sourceStatus !== "unchanged" ? ` · SOURCE REVIEW REQUIRED: ${entry.sourceStatus === "changed" ? "source invoice changed" : entry.sourceStatus === "unknown" ? "original revision unavailable" : "source missing or unsupported"}; inspect ledger and source before selecting. Nothing was automatically corrected.` : ""}</label>)}</div>
      <div className="space-y-2">{rows.map((item, index) => {
        const type = item.kind === "WITHHOLDING" ? "Withholding" : item.data.direction === "SALES" ? "Sales invoice" : "Purchase invoice";
        const name = item.data.number || item.data.invoiceNumber || "unnumbered";
        const decision = choices[item.id];
        return <div key={item.id} className="rounded-lg border bg-white p-3 text-sm">
          <p className="break-words font-semibold">{index + 1}. {type} · {name}</p>
          <p className="mt-1 text-xs">Date: {item.data.date || item.data.certificateDate || "Not entered"} · Recorded {item.kind === "WITHHOLDING" ? "withheld amount" : "invoice tax"}: {sourceAmount(item) || "Missing"} · Evidence link: {item.evidenceId ? "Yes (not proof)" : "No"}</p>
          {hints[item.id]?.length > 0 && <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-amber-900">{hints[item.id].map((hint) => <li key={hint}>{hint}</li>)}</ul>}
          {(item.kind === "INVOICE" || item.kind === "WITHHOLDING") &&
            <InvoiceSplit month={periodStart.slice(0, 7)} tax={item.kind === "WITHHOLDING" ? item.data.taxShown || "" : sourceAmount(item)}
              withheld={item.kind === "WITHHOLDING" ? item.data.withheld : undefined}
              withholdingOnly={item.kind === "WITHHOLDING" || item.data.direction !== "SALES"} />}
          <div className="mt-2 grid gap-2 sm:grid-cols-2"><label>Record {index + 1} decision<select aria-label={`Record ${index + 1} decision`} className="mt-1 w-full rounded border px-2 py-1" value={decision?.choice ?? ""} onChange={(event) => updateChoice(item, event.target.value)}><option value="">Choose</option><option value="include">Include as my assumption</option><option value="exclude">Exclude from this calculation</option></select></label>
            {decision?.choice === "include" && item.kind === "WITHHOLDING" && <label>Record {index + 1} withholding credit review basis<select aria-label={`Record ${index + 1} withholding credit review basis`} className="mt-1 w-full rounded border px-2 py-1" value={decision.withholdingBasis ?? ""} onChange={(event) => { const withholdingBasis = event.target.value as NonNullable<PraDraftDecision["withholdingBasis"]>; setChoices((old) => ({ ...old, [item.id]: { ...old[item.id], withholdingBasis } })); setAgreed(false); setResult(null); }}><option value="">Choose after review</option><option value="verified-reported">Saved as verified — user reported only</option><option value="provisional">Assume provisional case after checking agent status</option><option value="other-review">Other scenario — manual review required</option></select><span className="block text-xs">PRA FAQ (2024) describes provisional credit where the withholding agent is not registered as service provider and possible later liability if unpaid. No agent status, verification, period or deposit is checked here.</span></label>}
            {decision?.choice === "include" && item.kind === "INVOICE" && item.data.direction === "PURCHASE" && <label>Record {index + 1} purchase credit assumption<select aria-label={`Record ${index + 1} purchase credit assumption`} className="mt-1 w-full rounded border px-2 py-1" value={decision.purchaseTreatment ?? ""} onChange={(event) => { const purchaseTreatment = event.target.value as NonNullable<PraDraftDecision["purchaseTreatment"]>; setChoices((old) => ({ ...old, [item.id]: { ...old[item.id], purchaseTreatment, purchaseUse: "", eligibleAmount: "", amount: purchaseTreatment === "ordinary" ? sourceAmount(item) : "", rateMode: "recorded", assumedRate: "", rateReference: "" } })); setAgreed(false); setResult(null); }}><option value="">Choose an assumption</option><option value="ordinary">Ordinary assumed input before cap</option><option value="capital-before">Capital: assumed monthly instalment before cap</option><option value="capital-after">Capital: assumed monthly instalment after cap</option></select></label>}
            {decision?.choice === "include" && item.kind === "INVOICE" && item.data.direction === "PURCHASE" && decision.purchaseTreatment === "ordinary" && <label>Record {index + 1} ordinary purchase use assumption<select aria-label={`Record ${index + 1} ordinary purchase use assumption`} className="mt-1 w-full rounded border px-2 py-1" value={decision.purchaseUse ?? ""} onChange={(event) => { const purchaseUse = event.target.value as NonNullable<PraDraftDecision["purchaseUse"]>; setChoices((old) => ({ ...old, [item.id]: { ...old[item.id], purchaseUse, eligibleAmount: "" } })); setAgreed(false); setResult(null); }}><option value="">Choose after review</option><option value="taxable">Assume reviewed amount eligible for taxable use</option><option value="restricted">Assume restricted use: zero credit</option><option value="mixed">Mixed use: enter assumed eligible portion</option></select></label>}
            {decision?.choice === "include" && item.kind === "INVOICE" && item.data.direction === "PURCHASE" && decision.purchaseTreatment === "ordinary" && decision.purchaseUse === "mixed" && <label>Record {index + 1} mixed-use assumed eligible amount (PKR)<input aria-label={`Record ${index + 1} mixed-use assumed eligible amount (PKR)`} inputMode="decimal" className="mt-1 w-full rounded border px-2 py-1" value={decision.eligibleAmount ?? ""} onChange={(event) => { const eligibleAmount = event.target.value; setChoices((old) => ({ ...old, [item.id]: { ...old[item.id], eligibleAmount } })); setAgreed(false); setResult(null); }} /></label>}
            {decision?.choice === "include" && item.kind === "INVOICE" && !(item.data.direction === "PURCHASE" && decision.purchaseTreatment?.startsWith("capital-")) && <label>Record {index + 1} amount method<select aria-label={`Record ${index + 1} amount method`} className="mt-1 w-full rounded border px-2 py-1" value={decision.rateMode ?? "recorded"} onChange={(event) => { const rateMode = event.target.value as "recorded" | "assumed"; setChoices((old) => ({ ...old, [item.id]: { ...old[item.id], rateMode, assumedRate: "" } })); setAgreed(false); setResult(null); }}><option value="recorded">Review recorded tax amount</option><option value="assumed">Apply my assumed rate to recorded value</option></select></label>}
            {decision?.choice === "include" && decision.rateMode === "assumed" && item.kind === "INVOICE" &&
              <PraServiceCatalogue key={item.id} invoiceDate={item.data.date} code={item.data.serviceCode} start={periodStart} end={periodEnd} apply={assumedRate => {
                setChoices(old => ({ ...old, [item.id]: { ...old[item.id], assumedRate, rateReference: "", eligibleAmount: "" } }));
                setAgreed(false);
                setResult(null);
              }} />}
            {decision?.choice === "include" && decision.rateMode === "assumed" && item.kind === "INVOICE" && <label>Record {index + 1} optional rate reference<select aria-label={`Record ${index + 1} optional rate reference`} className="mt-1 w-full rounded border px-2 py-1" value={decision.rateReference ?? ""} onChange={(event) => { const rateReference = event.target.value; const ref = PRA_REFERENCE_RATES[Number(rateReference)]; setChoices((old) => ({ ...old, [item.id]: { ...old[item.id], rateReference, assumedRate: rateReference !== "" && ref ? ref.rate.replace("%", "") : "" } })); setAgreed(false); setResult(null); }}><option value="">Enter rate manually</option>{PRA_REFERENCE_RATES.map((ref, i) => <option value={String(i)} key={ref.label}>{ref.label} — {ref.rate}</option>)}</select></label>}
            {decision?.choice === "include" && decision.rateMode === "assumed" && decision.rateReference !== undefined && decision.rateReference !== "" && PRA_REFERENCE_RATES[Number(decision.rateReference)] && <p className="text-xs">{PRA_REFERENCE_RATES[Number(decision.rateReference)].conditions} {PRA_REFERENCE_RATES[Number(decision.rateReference)].source} Selection is your assumption, not a classification or confirmed current rate. {praResearchPeriodNotice(periodStart, periodEnd)} Check the invoice transaction date separately.</p>}
            {decision?.choice === "include" && decision.rateMode === "assumed" && item.kind === "INVOICE" ? <label>Record {index + 1} assumed rate (%)<input aria-label={`Record ${index + 1} assumed rate (%)`} inputMode="decimal" className="mt-1 w-full rounded border px-2 py-1" value={decision.assumedRate ?? ""} onChange={(event) => { const assumedRate = event.target.value; setChoices((old) => ({ ...old, [item.id]: { ...old[item.id], assumedRate, rateReference: "" } })); setAgreed(false); setResult(null); }} /></label> : decision?.choice === "include" && <label>Record {index + 1} assumed amount (PKR)<input aria-label={`Record ${index + 1} assumed amount (PKR)`} inputMode="decimal" className="mt-1 w-full rounded border px-2 py-1" value={decision.amount} onChange={(event) => { const amount = event.target.value; setChoices((old) => ({ ...old, [item.id]: { ...old[item.id], amount, eligibleAmount: "" } })); setAgreed(false); setResult(null); }} /></label>}
          </div>
          {decision?.choice === "include" && item.kind === "INVOICE" && item.data.direction === "PURCHASE" &&
            decision.purchaseTreatment === "ordinary" && decision.purchaseUse === "mixed" && decision.rateMode !== "assumed" &&
            <MixedInput start={periodStart} tax={decision.amount} apply={eligibleAmount => {
              setChoices(old => ({ ...old, [item.id]: { ...old[item.id], eligibleAmount } }));
              setAgreed(false);
              setResult(null);
            }} />}
        </div>;
      })}</div>
      {ledger.length > 0 && <div className="space-y-2 rounded-lg border bg-white p-3 text-sm">
        <h4 className="font-semibold">Saved balances, collections and charges</h4>
        <p className="text-xs">Select reviewed amounts only. Used ordinary balances enter before the cap. Withholding balances and digital credits reduce the balance after input. Charges increase it. Verify each basis and avoid repeating amounts in other fields.</p>
        {ledger.map(entry => <label key={entry.id} className="block break-words border-t pt-2">
          <input type="checkbox" className="mr-2" disabled={!!entry.issue || matches.some(m=>m.id===entry.id && !m.receiptId)} checked={adjustments.ledgerIds?.includes(entry.id) ?? false}
            onChange={event => {
              const checked = event.target.checked;
              setAdjustments(old => ({...old, ledgerIds:checked ? [...(old.ledgerIds || []),entry.id] : old.ledgerIds?.filter(id=>id!==entry.id)}));
              setResult(null); setAgreed(false);
            }} />
          {entry.label} / PKR {entry.amount}
          {entry.bucket === "digital" && <span className="block text-xs">{matches.find(m=>m.id===entry.id)?.status}. Check agent and deposit separately.</span>}
          <span className="block text-xs text-muted-foreground">{entry.issue || entry.basis}</span>
        </label>)}
      </div>}
      <p className="text-xs">Capital instalments are user-entered monthly amounts, not automatically calculated or tracked; check the 12-month schedule, section 16B eligibility, rounding, commencement, cap interaction and duplicate credits. The user-supplied Finance Act 2026 section 5(e) and later law require period-specific review. Ordinary purchase use is your assumption, not proof of eligibility: restricted use contributes zero; for mixed use enter the eligible part of the reviewed amount. A selected sales rate does not automatically restrict purchases, capital or manual credits. Review mixed supplies and all restrictions. The IT reference is disputed by secondary sources; check the official law for the transaction period. A selected reference rate does not determine classification. A rate is chosen by you, not determined by the app. Assumed rate × recorded invoice value is rounded half-up to paisa; it cannot exceed recorded invoice tax. For purchases it is an assumed credit, not proof of eligibility. Enter manual amounts if partial credit applies. Rates, tax treatment and rounding must be independently reviewed.</p>
      <div className="grid gap-3 sm:grid-cols-3">{([ ["priorCredit", "Assumed prior-period credit"], ["additions", "Assumed additions"], ["otherCredits", "Assumed other credits"] ] as const).map(([key, label]) => <label key={key} className="text-sm">{label} (PKR)<input aria-label={label} inputMode="decimal" className="mt-1 w-full rounded border bg-white px-2 py-1" value={adjustments[key]} onChange={(event) => { const value = event.target.value; setAdjustments((old) => ({ ...old, [key]: value })); setAgreed(false); setResult(null); }} /></label>)}</div>
      <label className="block text-sm font-medium">Prior credit treatment assumption<select aria-label="Prior credit treatment assumption" className="mt-1 w-full rounded border bg-white px-2 py-2 font-normal" value={adjustments.priorCreditTreatment} onChange={(event) => { const priorCreditTreatment = event.target.value as PraDraftAdjustments["priorCreditTreatment"]; setAdjustments((old) => ({ ...old, priorCreditTreatment })); setAgreed(false); setResult(null); }}><option value="">Choose even for zero</option><option value="input">Assume prior input: add before illustrative cap</option><option value="other">Assume other prior credit: subtract after illustrative cap</option></select></label>
      <p className="text-xs">This choice does not determine whether the credit is valid, input, subject to a cap, exempt from it, or usable in this period. Capital goods and notified exceptions require separate review; do not count this credit twice. Sections 16C and 16CC require period-specific review; the user-supplied Finance Act 2026 text is a source, not a verified return calculation.</p>
      <p className="text-xs">Enter 0 explicitly where assumed zero. These amounts are not verified or saved; do not repeat selected input or withholding. Their placement relative to the illustrative cap and return heads is an assumption, not PRA law.</p>
      <label className="block text-sm font-medium">Input cap assumption<select aria-label="Input cap assumption" className="mt-1 w-full rounded border bg-white px-2 py-2 font-normal" value={capMode} onChange={(event) => { setCapMode(event.target.value as typeof capMode); setAgreed(false); setResult(null); }}><option value="">Choose an assumption</option><option value="none">Do not apply a cap in this calculation</option>{cap.ok && <option value="reference">Illustrate the {cap.percent}% period reference</option>}</select></label>
      <p className="text-xs leading-5">{cap.ok === true ? `${cap.label}: ${cap.percent}% of selected sales invoice tax, rounded half-up to paisa as an assumption. ${cap.source}` : cap.error} This does not decide applicability, exceptions or capital-goods treatment.</p>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={agreed} onChange={(event) => { setAgreed(event.target.checked); setResult(null); }} /><span>I understand my selections and cap choice are assumptions, not confirmed rates, eligibility or PRA status. I checked ledger entries, other workpapers, prior/other credits, external filings, duplicates and omitted adjustments.</span></label>
      <button type="submit" className="rounded-lg bg-emerald-800 px-4 py-2 text-sm font-semibold text-white">Calculate selected records</button>
      </fieldset>
      {result && (result.ok === false ? <p role="alert" className="text-sm text-red-800">{result.error}</p> : <div role="status" className="space-y-1 rounded-lg border border-indigo-200 bg-white p-3 text-sm">
        {result.reviewed && <p className="text-sm">Selected amounts (PKR): ordinary opening used {result.reviewed.opening}, digital {result.reviewed.digital}, prior withholding {result.reviewed.withheld}, charges {result.reviewed.charges}.</p>}
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-3"><p className="font-semibold">Review needed before a verified PRA return</p><ul className="mt-1 list-disc space-y-1 pl-5 text-xs">{Array.isArray(result.reviewBlockers) ? result.reviewBlockers.map((blocker) => <li key={blocker.code}>{blocker.message}</li>) : <li>Detailed checks are unavailable; reload on a matching server version and obtain qualified review.</li>}</ul></div><p>Included: {result.included}; excluded: {result.excluded}.</p><p>Selected sales tax: <strong>Rs {result.sales}</strong></p><p>Selected input before assumption: Rs {result.inputBeforeCap}{result.cap !== null ? ` · illustrative cap: Rs ${result.cap}` : " · no cap assumed"} · input used: <strong>Rs {result.inputUsed}</strong> · input not used in this scenario: Rs {result.inputNotUsed} (not an established carry-forward)</p><p>Assumed capital instalments outside illustrative cap: <strong>Rs {result.capitalAfterCap}</strong></p><p>Selected withholding: <strong>Rs {result.withholding}</strong></p><p>Assumed prior-period credit: Rs {result.priorCredit} ({result.priorCreditTreatment === "input" ? "included before cap" : "subtracted after cap"}) · additions: Rs {result.additions} · other credits: Rs {result.otherCredits}</p>
        {result.direction === "remaining" ? <p>Arithmetic difference after selected credits: <strong>Rs {result.afterCredits}</strong></p> : result.direction === "excess" ? <p>Credits exceed selected sales tax by <strong>Rs {result.afterCredits}</strong>. This is not a refund, carry-forward or determined zero liability.</p> : <p>Selected amounts balance to <strong>Rs 0.00</strong>; this does not establish a nil return.</p>}
        <p className="text-xs">Conditional result only; not tax payable, return figures or a portal submission. Confirm omitted adjustments, period, current rules, caps and eligibility with your adviser and PRA portal.</p>
      </div>)}
    </form>}
  </section>;
}
