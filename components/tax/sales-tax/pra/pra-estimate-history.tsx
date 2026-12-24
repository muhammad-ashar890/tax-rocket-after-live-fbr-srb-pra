'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { praEstimateAction } from '@/app/actions/sales-tax-pra-calculation';
import type { PraAdvancedRequest } from "./pra-draft-calculation";
import type { PraMonthlyRequest } from './pra-phase3-working';

type History = Extract<Awaited<ReturnType<typeof praEstimateAction>>, {success:true}>;
type Command = Parameters<typeof praEstimateAction>[1];

export function PraEstimateHistory({ draftId, monthly, advanced, onRestoreAdvanced, onRestore, onBusyChange }: {
  draftId: string;
  advanced?: PraAdvancedRequest | null;
  onRestoreAdvanced?: (request:PraAdvancedRequest) => void;
  monthly: PraMonthlyRequest | null;
  onRestore: (request: PraMonthlyRequest) => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const [history, setHistory] = useState<History | null>(null);
  const [error, setError] = useState('');
  const [advancedLimit, setAdvancedLimit] = useState(10);
  const [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const seq = useRef(0);
  const run = useCallback(async (command: Command) => {
    const token = ++seq.current;
    setBusy(true);
    onBusyChange(true);
    setError('');
    setConfirmed(false);
    setHistory(null);
    try {
      const response = await praEstimateAction(draftId, command);
      if (seq.current !== token) return;
      if (response.success === false) setError(response.error);
      else setHistory(response);
    } catch {
      if (seq.current === token) setError('Unable to check saved estimates. Try again.');
    } finally {
      if (seq.current === token) {
        setBusy(false);
        onBusyChange(false);
      }
    }
  }, [draftId, onBusyChange]);
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) void run({kind:'read'});
      else { setHistory(null); setConfirmed(false); }
    };
    void run({kind:'read'});
    document.addEventListener('visibilitychange', refresh);
    return () => {
      seq.current++;
      document.removeEventListener('visibilitychange', refresh);
      onBusyChange(false);
    };
  }, [run]);
  const latest = history?.entries[0];
  const saved = history?.choices;
  const matches = saved && monthly && saved.draftId === monthly.draftId && saved.periodStart === monthly.periodStart && saved.periodEnd === monthly.periodEnd && saved.fingerprint === monthly.fingerprint &&
    saved.cap === monthly.cap && Object.keys(saved.decisions).length === Object.keys(monthly.decisions).length &&
    Object.entries(saved.decisions).every(([id, d]) => {
      const other = monthly.decisions[id];
      return other?.purchaseUse === d.purchaseUse &&
        (d.purchaseUse !== 'mixed-assumed' || other.mixedAmount === d.mixedAmount);
    });
  const button = 'rounded-lg bg-emerald-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50';
  return <section className="space-y-3 rounded-xl border bg-card p-4 text-sm" aria-label="Estimate history">
    <div className="flex items-center justify-between gap-3">
      <h3 className="font-semibold">Saved estimates</h3>
      <button type="button" disabled={busy} className="underline" onClick={() => void run({kind:'read'})}>Refresh</button>
    </div>
    {busy && <p role="status">Checking saved records...</p>}
    {error && <p role="alert">{error}</p>}
    {history && <>
      {advanced && <button type="button" className={button} onClick={() => void run({kind:"save-advanced",request:advanced,previous:history.advanced?.[0]?.id ?? null})}>Save advanced estimate</button>}
      {!!history.advanced?.length && <div className="space-y-2"><h4 className="font-medium">Saved advanced estimates</h4>{history.advanced.slice(0,advancedLimit).map(entry => <details key={entry.id}>
        <summary>{new Date(entry.savedAt).toLocaleString()} - {entry.result.direction === "excess" ? "Excess credits" : "Balance"} PKR {entry.result.afterCredits}</summary>
        <p>Sales tax {entry.result.sales} / Input used {entry.result.inputUsed} / Withholding {entry.result.withholding}</p>
        <p>{entry.current ? "Source records match." : "Source records changed since saving."}</p>
        {entry.current && onRestoreAdvanced && <button type="button" className="underline" onClick={() => onRestoreAdvanced(entry.request)}>Review saved advanced calculation</button>}
      </details>)}{history.advanced.length > advancedLimit && <button type="button" className="underline" onClick={() => setAdvancedLimit(limit => limit + 10)}>Show older advanced estimates</button>}</div>}
      {latest && <p role="status">{!history.current ? 'Records changed. Recalculate before approval.' :
        monthly && !matches ? 'This calculation differs from the saved estimate.' : latest.approvedAt ? 'Latest saved estimate approved locally.' : 'Latest saved estimate awaiting approval.'}</p>}
      {!latest && !monthly && !advanced && !history.advanced?.length && <p>Calculate monthly tax in Your figures to save an estimate.</p>}
      {monthly && !matches && <button type="button" className={button}
        onClick={() => void run({kind:'save',choices:monthly,previous:latest?.id ?? null})}>Save this estimate</button>}
      {!monthly && saved && <button type="button" className={button} onClick={() => onRestore(saved)}>Review saved calculation</button>}
      {latest && matches && !latest.approvedAt && <>
        <label className="flex items-start gap-2"><input type="checkbox" checked={confirmed}
          onChange={e => setConfirmed(e.target.checked)} />
          I reviewed the invoice choices and estimated payable of Rs {latest.payable}.
        </label>
        <button type="button" className={button} disabled={!confirmed}
          onClick={() => void run({kind:'approve',id:latest.id,confirmed:true})}>Approve estimate</button>
      </>}
      {!!latest && <details>
        <summary className="cursor-pointer">Recent versions (up to 10)</summary>
        <ol className="divide-y">{history.entries.map(entry => <li key={entry.id} className="py-2">
          <p>{new Date(entry.savedAt).toLocaleString()} - Rs {entry.payable} estimated payable</p>
          <p className="text-xs text-muted-foreground">{entry.cap === 'ordinary-90-assumed' ? '90% limit' : entry.cap === 'ordinary-80-assumed' ? '80% limit' : 'No limit'} - Excess input Rs {entry.excessInput}
            {entry.approvedAt && ' - Approved on ' + new Date(entry.approvedAt).toLocaleString()}</p>
        </li>)}</ol>
      </details>}
      <p className="text-xs text-muted-foreground">Approval records your review only. Filing and payment are separate.</p>
    </>}
  </section>;
}
