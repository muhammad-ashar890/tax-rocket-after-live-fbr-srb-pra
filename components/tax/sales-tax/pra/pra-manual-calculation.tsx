"use client";

import { useState, type FormEvent } from "react";
import { calculatePraManualAssumptions, type PraCalculationInputs, type PraCalculationResult } from "@/lib/sales-tax/pra/manual-calculation";

const empty: PraCalculationInputs = { outputTax: "", additions: "", inputCredit: "", withholdingCredit: "", otherCredits: "" };
const fields: { key: keyof PraCalculationInputs; label: string; help: string }[] = [
  { key: "outputTax", label: "Assumed output tax (PKR)", help: "Your reviewed output amount, not automatically taken from invoice totals." },
  { key: "additions", label: "Assumed additional tax adjustments (PKR)", help: "Tax increases you have separately determined; enter 0 if none." },
  { key: "inputCredit", label: "Assumed allowable input credit (PKR)", help: "Determine eligibility, any limit, apportionment and capital treatment yourself; do not copy purchase tax without review." },
  { key: "withholdingCredit", label: "Assumed allowable withholding credit (PKR)", help: "Determine credit eligibility and check proof separately; reported withholding is not automatically eligible." },
  { key: "otherCredits", label: "Assumed other credits or reductions (PKR)", help: "Only amounts you believe applicable and not counted in other fields; enter 0 if none." },
];

/** Unsaved arithmetic only. This does not determine or file a PRA return. */
export function PraManualCalculation() {
  const [inputs, setInputs] = useState<PraCalculationInputs>(empty);
  const [confirmed, setConfirmed] = useState(false);
  const [result, setResult] = useState<PraCalculationResult | null>(null);
  const [confirmationError, setConfirmationError] = useState("");
  function calculate(event: FormEvent) {
    event.preventDefault();
    if (!confirmed) { setConfirmationError("Confirm that these are your own assumptions before calculating."); setResult(null); return; }
    setConfirmationError(""); setResult(calculatePraManualAssumptions(inputs));
  }
  return <section aria-labelledby="pra-manual-calculation-heading" className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4">
    <div><h3 id="pra-manual-calculation-heading" className="font-semibold">Conditional calculation from reviewed amounts</h3>
      <p className="mt-1 text-sm leading-6">Use your independently reviewed assumptions for this period. This is arithmetic, <strong>not a verified PRA tax payable, return or filing figure</strong>. No rates, eligibility, credit caps, exceptions, withholding rules, refunds or carry-forward are determined automatically. Review saved invoice totals and alerts above; no amounts are copied automatically.</p></div>
    <form onSubmit={calculate} className="space-y-3 rounded-lg border bg-white p-3">
      <p className="text-xs leading-5">Enter all five fields; use 0 only if you intend zero. All amounts must be non-negative with at most two decimal places and no commas. Do not count an adjustment or credit twice. User-selected values and results are temporary and will be lost when leaving this screen.</p>
      <div className="grid gap-3 sm:grid-cols-2">{fields.map(({ key, label, help }) => <label key={key} className="block text-sm font-medium">{label}
        <input inputMode="decimal" autoComplete="off" className="mt-1 w-full rounded-lg border px-3 py-2 font-normal" value={inputs[key]} onChange={(event) => { const value = event.target.value; setInputs((old) => ({ ...old, [key]: value })); setResult(null); setConfirmationError(""); setConfirmed(false); }} />
        <span className="mt-1 block text-xs font-normal text-muted-foreground">{help}</span>
      </label>)}</div>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={confirmed} onChange={(event) => { setConfirmed(event.target.checked); setResult(null); setConfirmationError(""); }} /><span>I understand these are my assumptions, not amounts verified by PRA or this app, and that credits and adjustments must not be counted twice.</span></label>
      <button type="submit" className="rounded-lg bg-emerald-800 px-4 py-2 text-sm font-semibold text-white">Calculate conditional result</button>
      {confirmationError && <p role="alert" className="text-sm text-red-700">{confirmationError}</p>}
      {result && (result.ok === false ? <p role="alert" className="text-sm text-red-700">{result.error}</p> : <div role="status" className="space-y-1 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm">
        <p>Assumed output: Rs {result.output} + additions: Rs {result.additions} = <strong>Rs {result.gross}</strong></p>
        <p>Assumed input: Rs {result.inputCredit} + withholding: Rs {result.withholdingCredit} + other reductions: Rs {result.otherCredits} = <strong>Rs {result.totalCredits}</strong></p>
        {result.direction === "remaining" && <p>Arithmetic amount after assumed reductions: <strong>Rs {result.difference}</strong></p>}
        {result.direction === "balanced" && <p>Assumed amounts balance arithmetically: <strong>Rs 0.00</strong></p>}
        {result.direction === "excess" && <p>Assumed reductions exceed output plus additions by <strong>Rs {result.difference}</strong>. Do not treat this as a refund, carry-forward or zero liability; its treatment is not determined here.</p>}
        <p className="text-xs">Conditional arithmetic only. PRA rules, legal entitlement, applicable rounding, tax payable and portal field mapping are not determined. Check with a tax adviser and the current portal before filing or paying.</p>
      </div>)}
    </form>
  </section>;
}
