"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { allocateSrbBankPaymentAction, deleteSrbBankEvidenceAction, deleteSrbBankStatementAction, getSrbBankAuditAction, getSrbBankEvidenceAction, getSrbBankIntelligenceAction, getSrbInvoiceLinkSummaryAction, getSrbPriorPurchasesAction, removeSrbBankAllocationAction, reviewSrbBankRowAction, uploadSrbBankEvidenceAction, uploadSrbBankIntelligenceAction } from "@/app/actions/sales-tax-srb-bank";
import { categoryAllowed, srbPossibleMatch, srbPossibleCreditNotes, srbPurchaseKey, srbPurchaseSnapshot, SRB_BANK_CATEGORIES, type SrbBankAllocation, type SrbBankCategory, type SrbBankRow, type SrbBankStatement, type SrbPurchaseCandidate } from "@/lib/sales-tax/srb/bank-intelligence";

import { formatRupees, toPaisa } from "@/lib/sales-tax/money";
import type { SrbInvoiceLinkSummary } from "@/lib/sales-tax/srb/invoice-link-summary";
import type { SrbPurchaseEntry } from "@/lib/sales-tax/srb/types";

type EvidenceItem = { id: string; statementId: string; rowId: string; allocationId: string; fileName: string; sizeBytes: number; storageVersion: number; createdAt: string };

export function SrbBankIntelligence({ filingId, period, purchases, readOnly = false }: { filingId: string; period: { year: number; month: number }; purchases: SrbPurchaseEntry[]; readOnly?: boolean }) {
  const [statements, setStatements] = useState<SrbBankStatement[]>([]);
  const [bankName, setBankName] = useState("");
  const [accountLabel, setAccountLabel] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [choices, setChoices] = useState<Record<string, SrbBankCategory>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [previousPurchases, setPreviousPurchases] = useState<SrbPurchaseCandidate[]>([]);
  const [previousCreditNotes, setPreviousCreditNotes] = useState<SrbPurchaseCandidate[]>([]);
  const [previousLoading, setPreviousLoading] = useState(true);
  const [previousError, setPreviousError] = useState("");
  const [previousTruncated, setPreviousTruncated] = useState(false);
  const loadPrevious = useCallback(async () => {
    setPreviousLoading(true);
    try {
      const result = await getSrbPriorPurchasesAction(filingId);
      if (result.success) { setPreviousPurchases(result.candidates); setPreviousCreditNotes(result.creditNotes); setPreviousTruncated(result.truncated); setPreviousError(""); }
      else setPreviousError(result.error);
    } catch { setPreviousError("Could not load previous-month purchases."); }
    finally { setPreviousLoading(false); }
  }, [filingId]);
  const notes = useMemo(() => [...purchases.filter((p) => p.docType === "CN").map((entry) => ({ filingId, year: period.year, month: period.month, entry })), ...previousCreditNotes], [purchases, filingId, period.year, period.month, previousCreditNotes]);
  const candidates = useMemo(() => [...purchases.filter((p) => p.docType === "PI" || p.docType === "DN").map((entry) => ({ filingId, year: period.year, month: period.month, entry })), ...previousPurchases], [purchases, filingId, period.year, period.month, previousPurchases]);
  const [history, setHistory] = useState<{ id: string; eventType: string; eventDataJson: string; createdAt: string }[]>([]);
  const [historyError, setHistoryError] = useState("");
  const [evidence, setEvidence] = useState<EvidenceItem[]>([]);
  const [evidenceMutationsEnabled, setEvidenceMutationsEnabled] = useState(false);
  const [evidenceError, setEvidenceError] = useState("");
  const loadEvidence = useCallback(async () => {
    try {
      const result = await getSrbBankEvidenceAction(filingId);
      if (result.success) { setEvidence(result.evidence); setEvidenceMutationsEnabled(result.mutationsEnabled); setEvidenceError(""); }
      else setEvidenceError(result.error);
    } catch { setEvidenceError("Could not load bank evidence."); }
  }, [filingId]);
  const loadHistory = useCallback(async () => {
    try {
      const result = await getSrbBankAuditAction(filingId);
      if (result.success) { setHistory(result.events); setHistoryError(""); }
      else setHistoryError(result.error);
    } catch { setHistoryError("Could not load bank review history."); }
  }, [filingId]);

  const load = useCallback(async () => {
    setLoaded(false);
    try {
      const result = await getSrbBankIntelligenceAction(filingId);
      if (result.success) setStatements(result.statements);
      else setMessage(result.error);
    } catch { setMessage("Could not load bank intelligence."); }
    finally { setLoaded(true); }
  }, [filingId]);
  useEffect(() => { void load(); void loadHistory(); void loadPrevious(); void loadEvidence(); }, [load, loadHistory, loadPrevious, loadEvidence]);

  async function upload() {
    if (!file) { setMessage("Choose a CSV or XLSX statement."); return; }
    setBusy(true); setMessage("");
    try {
      const fd = new FormData();
      fd.set("filingId", filingId); fd.set("bankName", bankName); fd.set("accountLabel", accountLabel); fd.set("file", file);
      const result = await uploadSrbBankIntelligenceAction(fd);
      if (result.success) { setStatements(result.statements); void loadHistory(); setFile(null); setMessage("Statement imported. Review the transactions against the original statement."); }
      else setMessage(result.error);
    } catch { setMessage("Could not import the statement."); }
    finally { setBusy(false); }
  }
  async function confirm(statementId: string, rowId: string, selected: SrbBankCategory) {
    setBusy(true); setMessage("");
    try {
      const result = await reviewSrbBankRowAction(filingId, statementId, rowId, selected);
      if (result.success) { setStatements(result.statements); void loadHistory(); setMessage("Classification saved. It does not change the return."); }
      else setMessage(result.error);
    } catch { setMessage("Could not save classification."); }
    finally { setBusy(false); }
  }
  const linksByPurchase = useMemo(() => {
    const map = new Map<string, SrbBankAllocation[]>();
    for (const statement of statements) for (const row of statement.rows) for (const link of row.allocations ?? []) {
      const key = srbPurchaseKey(link.purchaseFilingId ?? filingId, link.purchaseId);
      const existing = map.get(key) ?? [];
      existing.push(link); map.set(key, existing);
    }
    return map;
  }, [statements, filingId]);
  async function allocate(statementId: string, rowId: string, purchaseFilingId: string, purchaseId: string, amount: string) {
    setBusy(true); setMessage("");
    try {
      const result = await allocateSrbBankPaymentAction({ filingId, statementId, rowId, purchaseFilingId, purchaseId, amount });
      if (result.success) { setStatements(result.statements); void loadHistory(); setMessage("Invoice link saved for review only; no payment was verified and no return was changed."); }
      else setMessage(result.error);
    } catch { setMessage("Could not save the invoice link."); }
    finally { setBusy(false); }
  }
  async function removeLink(statementId: string, rowId: string, allocationId: string) {
    setBusy(true); setMessage("");
    try {
      const result = await removeSrbBankAllocationAction(filingId, statementId, rowId, allocationId);
      if (result.success) { setStatements(result.statements); void loadHistory(); setMessage("Invoice link removed; the return was not changed."); }
      else setMessage(result.error);
    } catch { setMessage("Could not remove the invoice link."); }
    finally { setBusy(false); }
  }
  async function remove(statementId: string) {
    if (!window.confirm("Remove this statement, its imported transactions, classifications and invoice links? Review-history metadata, including link amounts and identifiers, remains. Attached evidence must be removed first. Keep your original statement separately.")) return;
    setBusy(true); setMessage("");
    try {
      const result = await deleteSrbBankStatementAction(filingId, statementId);
      if (result.success) { setStatements(result.statements); void loadHistory(); setMessage("Imported rows removed."); }
      else setMessage(result.error);
    } catch { setMessage("Could not remove the statement."); }
    finally { setBusy(false); }
  }

  return (
    <section aria-label="SRB bank intelligence" className="space-y-3 rounded-xl border bg-card p-4">
      <div>
        <h3 className="text-sm font-semibold">Bank Intelligence</h3>
        <p className="mt-1 text-xs text-muted-foreground">Review statement transactions, including loans and assets. Categories are suggestions, not proof or return entries. No transaction is sent to SRB.</p>
        <p className="mt-1 text-xs text-muted-foreground">You may manually link reviewed supplier debits to this month’s purchases or purchases from up to 36 earlier SRB filing months of the same business. Links are not proof of payment or Rule 22A compliance; credit notes, withholding and unrecorded payments need separate review.</p>
        <p className="mt-1 text-xs text-muted-foreground">Possible credit-note hints use supplier registration and original invoice number, from this month and the 36 most recent earlier SRB filing months only. They can miss notes or identify the wrong invoice; later and unloaded months are not checked. Refresh earlier months after changes. No note or withholding is automatically deducted.</p>
        <p className="mt-1 text-xs text-muted-foreground">UTF-8 CSV and standard XLSX only, up to 8 MB. XLSX files also have archive size and format limits. The first sheet must fit within 3,000 rows, 100 columns and 150,000 cells; at most 2,000 transactions per month. Parsed rows are saved in this SRB month; the original file is not saved. Direction can be inferred and references may be extracted from narration. Check both against the original statement. Do not upload more personal data than needed.</p>
        <p className="mt-1 text-xs text-muted-foreground">Optional supporting file contents are encrypted before storage in the application database; file names and other metadata are not encrypted. Files remain until removed or the filing is deleted; backups may retain copies. PDF, JPG or PNG only, 2 MiB per file, up to 3 per link and 20 per month. Files are not malware-scanned or verified and are downloaded, not previewed. Storage security and encryption depend on deployment; do not upload sensitive real documents until access, encryption and backups are verified. Attachments do not prove payment or compliance. Remove them before deleting their link or statement.</p>
        <p className="mt-1 text-xs text-muted-foreground">At import, possible overlaps are flagged using date, description and amount across this business, including other accounts and months. These hints can miss duplicates or flag legitimate repeats; compare original statements. Hints are not updated after later changes.</p>
      </div>
      {!readOnly && <div className="grid gap-2 sm:grid-cols-2">
        <label className="text-xs">Bank name<input className="mt-1 h-9 w-full rounded border bg-background px-2" value={bankName} onChange={(e) => setBankName(e.target.value)} maxLength={80} /></label>
        <label className="text-xs">Account label<input className="mt-1 h-9 w-full rounded border bg-background px-2" value={accountLabel} onChange={(e) => setAccountLabel(e.target.value)} maxLength={80} placeholder="e.g. Business account" /></label>
        <label className="text-xs sm:col-span-2">Statement file<input className="mt-1 block w-full text-xs" type="file" accept=".csv,.xlsx" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></label>
        <button type="button" disabled={busy} onClick={upload} className="w-fit rounded border px-3 py-2 text-xs disabled:opacity-50">{busy ? "Working…" : "Import statement"}</button>
      </div>}
      {message && <p role="status" className="rounded border p-2 text-xs">{message}</p>}
      {!loaded && <p className="text-xs">Loading bank intelligence…</p>}
      <button type="button" disabled={previousLoading} className="text-xs underline disabled:opacity-50" onClick={() => void loadPrevious()}>{previousLoading ? "Loading earlier months…" : "Refresh earlier months"}</button>
      {evidenceError && <p role="status" className="text-xs">{evidenceError} <button type="button" className="underline" onClick={() => void loadEvidence()}>Retry evidence</button></p>}
      {previousError && <p role="status" className="text-xs">{previousError} <button type="button" className="underline" onClick={() => void loadPrevious()}>Retry</button></p>}
      {previousTruncated && <p className="text-xs text-amber-700">Only the 36 most recent earlier SRB months are available for selection. Review older invoices separately.</p>}
      <details className="rounded border p-2 text-xs">
        <summary className="cursor-pointer font-medium">Bank review history</summary>
        <p className="mt-2 text-muted-foreground">Last 100 recorded actions after this feature was added. History does not verify a payment; earlier actions are not shown. Action metadata, including identifiers and link amounts, remains after statement removal; deletion records counts, not every removed link.</p>
        {historyError ? <p role="status">{historyError} <button type="button" className="underline" onClick={() => void loadHistory()}>Retry</button></p> : history.length === 0 ? <p className="mt-1">No recorded actions.</p> : <ol className="mt-2 space-y-1">{history.map((event) => <li key={event.id}>{new Date(event.createdAt).toLocaleString()} · {auditDescription(event.eventType, event.eventDataJson)}</li>)}</ol>}
      </details>
      {statements.map((statement) => <div key={statement.id} className="space-y-2 rounded border p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium">{statement.bankName} · {statement.accountLabel} · {statement.fileName}</p>
          {!readOnly && <button type="button" disabled={busy} onClick={() => void remove(statement.id)} className="rounded border px-2 py-1 text-xs">Remove imported rows</button>}
        </div>
        <p className="text-xs text-muted-foreground">{statement.rows.length} transactions · {statement.rows.filter((r) => !r.category).length} not reviewed. New uploads are checked for identical files across this business’s SRB months. Existing duplicates and overlaps in different files still need manual review.</p>
        {statement.warnings.map((warning, index) => <p key={index} className="text-xs text-amber-700">{warning}</p>)}
        <div className="max-h-[32rem] overflow-auto"><table className="w-full min-w-[760px] text-left text-xs">
          <thead><tr><th className="p-2">Date</th><th className="p-2">Description / reference</th><th className="p-2">Debit</th><th className="p-2">Credit</th><th className="p-2">Review category</th></tr></thead>
          <tbody>{statement.rows.map((row) => {
            const selected = choices[row.id] ?? row.category ?? row.suggestion;
            return <tr key={row.id} className="border-t align-top"><td className="p-2">{row.date}</td><td className="max-w-xs p-2">{row.description}{row.reference && <div className="text-muted-foreground">Ref: {row.reference}</div>}</td><td className="p-2">{row.debit == null ? "—" : row.debit.toFixed(2)}</td><td className="p-2">{row.credit == null ? "—" : row.credit.toFixed(2)}</td><td className="p-2"><select aria-label={`Category for ${row.date} ${row.description}`} disabled={readOnly || busy} className="max-w-[15rem] rounded border bg-background p-1" value={selected} onChange={(e) => setChoices((old) => ({ ...old, [row.id]: e.target.value as SrbBankCategory }))}>{Object.entries(SRB_BANK_CATEGORIES).filter(([code]) => categoryAllowed(code as SrbBankCategory, row.debit, row.credit)).map(([code, label]) => <option key={code} value={code}>{label}</option>)}</select><div className="mt-1 flex items-center gap-2"><span>{row.category && selected === row.category ? "Reviewed" : row.category ? "Changed — not saved" : "Suggested — not reviewed"}</span>{!readOnly && <button type="button" disabled={busy} className="rounded border px-2 py-1" onClick={() => void confirm(statement.id, row.id, selected)}>Save review</button>}</div><div className="mt-1 text-muted-foreground">Suggestion: {SRB_BANK_CATEGORIES[row.suggestion]} · {row.confidenceSource === "LEGACY" ? "0% placeholder (legacy confidence not recorded)" : `${Math.round(row.confidence * 100)}% confidence (${row.confidenceSource === "GEMINI" ? "Gemini" : "rules"})`}</div><div className="text-muted-foreground">{row.confidenceReason}</div>{(row.category === "SUPPLIER_PAYMENT" || (row.allocations?.length ?? 0) > 0) && <InvoiceLinks row={row} statementId={statement.id} filingId={filingId} candidates={candidates} notes={notes} evidence={evidence} evidenceMutationsEnabled={evidenceMutationsEnabled} onEvidenceChanged={() => { void loadEvidence(); void loadHistory(); }} linksByPurchase={linksByPurchase} readOnly={readOnly} busy={busy} onAdd={(purchaseFilingId, purchaseId, amount) => allocate(statement.id, row.id, purchaseFilingId, purchaseId, amount)} onRemove={(id) => removeLink(statement.id, row.id, id)} />}</td></tr>;
          })}</tbody>
        </table></div>
      </div>)}
    </section>
  );
}

function InvoiceLinks({ row, statementId, filingId, candidates, notes, evidence, evidenceMutationsEnabled, onEvidenceChanged, linksByPurchase, readOnly, busy, onAdd, onRemove }: {
  row: SrbBankRow; statementId: string; filingId: string; candidates: SrbPurchaseCandidate[]; notes: SrbPurchaseCandidate[]; evidence: EvidenceItem[]; evidenceMutationsEnabled: boolean; onEvidenceChanged: () => void; linksByPurchase: Map<string, SrbBankAllocation[]>; readOnly: boolean; busy: boolean;
  onAdd: (purchaseFilingId: string, purchaseId: string, amount: string) => Promise<void>; onRemove: (id: string) => Promise<void>;
}) {
  const [selection, setSelection] = useState("");
  const [amount, setAmount] = useState("");
  const [summary, setSummary] = useState<SrbInvoiceLinkSummary | null>(null);
  const [summaryError, setSummaryError] = useState("");
  const [summaryBusy, setSummaryBusy] = useState(false);
  const summaryVersion = useRef(0);
  const selectedCandidate = candidates.find((candidate) => srbPurchaseKey(candidate.filingId, candidate.entry.id) === selection);
  const purchase = selectedCandidate?.entry;
  const used = (row.allocations ?? []).reduce((n, a) => n + a.amountPaisa, 0);
  const debit = toPaisa(row.debit) ?? 0;
  const related = selectedCandidate ? linksByPurchase.get(srbPurchaseKey(selectedCandidate.filingId, selectedCandidate.entry.id)) ?? [] : [];
  const purchaseUsed = related.reduce((n, a) => n + a.amountPaisa, 0);
  async function loadSummary() {
    if (!selectedCandidate) return;
    const version = ++summaryVersion.current;
    setSummaryBusy(true); setSummaryError(""); setSummary(null);
    try {
      const result = await getSrbInvoiceLinkSummaryAction({ filingId, purchaseFilingId: selectedCandidate.filingId, purchaseId: selectedCandidate.entry.id });
      if (version !== summaryVersion.current) return;
      if (result.success) setSummary(result.summary); else setSummaryError(result.error);
    } catch { if (version === summaryVersion.current) setSummaryError("Could not load the saved invoice-link summary."); }
    finally { if (version === summaryVersion.current) setSummaryBusy(false); }
  }
  function clearSummary() { summaryVersion.current++; setSummary(null); setSummaryError(""); setSummaryBusy(false); }
  return <div className="mt-3 space-y-2 rounded border bg-muted/20 p-2">
    <p className="font-medium">Manual invoice links · debit unallocated {formatRupees(debit - used)}</p>
    {(row.allocations ?? []).map((link) => {
      const current = candidates.find((p) => p.filingId === (link.purchaseFilingId ?? filingId) && p.entry.id === link.purchaseId)?.entry;
      const stale = current && srbPurchaseSnapshot(current) !== link.purchaseSnapshot;
      return <div key={link.id} className="rounded border p-1.5">
        <span>{link.purchaseLabel} · {formatRupees(link.amountPaisa)}</span>
        {!current && <p className="font-medium text-amber-700">Invoice is not in the loaded months or was removed. Refresh and review this link.</p>}
        {stale && <p className="font-medium text-amber-700">Invoice changed. Remove this stale link and review again.</p>}
        {current && <CreditNoteHints purchase={current} notes={notes} />}
        <EvidencePanel filingId={filingId} statementId={statementId} rowId={row.id} allocationId={link.id} items={evidence.filter((item) => item.statementId === statementId && item.rowId === row.id && item.allocationId === link.id)} readOnly={readOnly} mutationsEnabled={evidenceMutationsEnabled} onChanged={onEvidenceChanged} />
        {!readOnly && <button type="button" disabled={busy} className="ml-2 underline" onClick={() => { clearSummary(); void onRemove(link.id); }}>Remove link</button>}
      </div>;
    })}
    {row.category === "SUPPLIER_PAYMENT" && <>
      <label className="block">Purchase<select className="mt-1 block w-full rounded border bg-background p-1" value={selection} onChange={(e) => { clearSummary(); setSelection(e.target.value); }}>
        <option value="">Choose an invoice</option>
        {candidates.map((item) => <option key={srbPurchaseKey(item.filingId, item.entry.id)} value={srbPurchaseKey(item.filingId, item.entry.id)}>{srbPossibleMatch(row, item.entry) ? "Possible text match — " : ""}{item.year}-{String(item.month).padStart(2, "0")} · {item.entry.supplierName} · {item.entry.docNo}</option>)}
      </select></label>
      {purchase && <p>Invoice gross {formatRupees(purchase.valueExclTax + purchase.salesTax)} · linked in this statement month {formatRupees(purchaseUsed)} · sales tax withheld {formatRupees(purchase.stWithheldAsAgent)}. Withholding is not automatically allocated or treated as payment proof.</p>}
      {purchase && <CreditNoteHints purchase={purchase} notes={notes} />}
      {purchase && <div className="space-y-1 rounded border p-2">
        <button type="button" disabled={summaryBusy} className="underline disabled:opacity-50" onClick={() => void loadSummary()}>{summaryBusy ? "Loading saved links…" : "Load saved links across months"}</button>
        <p className="text-muted-foreground">Uses the saved invoice and saved links for this business, including later statement months. This is a snapshot; refresh after changes. Links are not proof of payment, a legal balance or a complete payment history.</p>
        {summaryError && <p role="status" className="text-amber-700">{summaryError}</p>}
        {summary && <div aria-live="polite" className="space-y-1"><p>Saved link snapshot: {summary.linkCount} known link(s) · {formatRupees(summary.totalPaisa)} · {summary.staleCount} stale. Loaded {new Date(summary.generatedAt).toLocaleString()}.</p>
          {summary.incomplete && <p className="font-medium text-amber-700">Some stored link data could not be summarized; these totals may be incomplete. Review the original records.</p>}
          {summary.truncated && <p>Showing the first 100 links; the total includes all valid saved links.</p>}
          <ul className="space-y-1">{summary.items.map((item, index) => <li key={`${item.period}-${index}`} className="rounded border p-1">Statement month {item.period} ({item.status}) · {item.bankName} · {item.accountLabel} · {item.statementName} · {item.transactionDate} · {formatRupees(item.amountPaisa)}{item.stale ? " · Stale invoice details — review in that month" : ""}</li>)}</ul>
        </div>}
      </div>}
      {purchase && related.some((a) => a.purchaseSnapshot !== srbPurchaseSnapshot(purchase)) && <p className="font-medium text-amber-700">Existing link(s) refer to earlier invoice details; remove and review them first.</p>}
      {!readOnly && <><label className="block">Debit amount to link (Rs)<input className="mt-1 block w-full rounded border bg-background p-1" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" /></label>
      <button type="button" disabled={busy || !selectedCandidate || !amount} className="rounded border px-2 py-1 disabled:opacity-50" onClick={() => { if (selectedCandidate) { clearSummary(); void onAdd(selectedCandidate.filingId, selectedCandidate.entry.id, amount); } }}>Save manual link</button></>}
      <p className="text-muted-foreground">A text hint is not a match. Check the original statement and invoice. Multiple debits can be linked to one invoice, or one debit split across invoices. Other months may also have links; duplicate invoices and overlapping statement files need manual review.</p>
    </>}
  </div>;
}

function EvidencePanel({ filingId, statementId, rowId, allocationId, items, readOnly, mutationsEnabled, onChanged }: { filingId: string; statementId: string; rowId: string; allocationId: string; items: EvidenceItem[]; readOnly: boolean; mutationsEnabled: boolean; onChanged: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [fileInputKey, setFileInputKey] = useState(0);
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState("");
  async function uploadEvidence() {
    if (!file) { setMessage("Choose an evidence file."); return; }
    setWorking(true); setMessage("");
    try {
      const data = new FormData(); data.set("filingId", filingId); data.set("statementId", statementId); data.set("rowId", rowId); data.set("allocationId", allocationId); data.set("file", file);
      const result = await uploadSrbBankEvidenceAction(data);
      if (result.success) { setFile(null); setFileInputKey((value) => value + 1); setMessage("Evidence saved for review only; it has not been verified."); onChanged(); } else setMessage(result.error);
    } catch { setMessage("Could not save the evidence file."); } finally { setWorking(false); }
  }
  async function removeEvidence(id: string) {
    if (!window.confirm("Remove this stored evidence file? Backups may retain copies. The bank link and audit metadata remain.")) return;
    setWorking(true); setMessage("");
    try {
      const result = await deleteSrbBankEvidenceAction(filingId, id);
      if (result.success) { setMessage("Evidence removed from the application database; backups may retain copies."); onChanged(); } else setMessage(result.error);
    } catch { setMessage("Could not remove the evidence file."); } finally { setWorking(false); }
  }
  return <details className="mt-2 rounded border p-2"><summary className="cursor-pointer">Supporting evidence ({items.length})</summary>
    <p className="mt-1 text-muted-foreground">Optional and unverified. Download only; keep originals separately.</p>{!mutationsEnabled && <p className="text-xs text-amber-700">Evidence updates are paused in this environment. Existing files remain available for review.</p>}
    <ul className="space-y-1">{items.map((item) => <li key={item.id}><a className="underline" href={`/api/srb-bank-evidence/${encodeURIComponent(item.id)}`}>{item.fileName}</a> · {item.sizeBytes} bytes {item.storageVersion === 0 && <span className="text-amber-700">Legacy file — administrator migration needed before download. </span>}{!readOnly && mutationsEnabled && <button type="button" disabled={working} className="underline" onClick={() => void removeEvidence(item.id)}>Remove evidence</button>}</li>)}</ul>
    {!readOnly && mutationsEnabled && <div className="mt-2 space-y-1"><label className="block">Evidence file <input key={fileInputKey} type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></label><button type="button" disabled={working || !file} className="rounded border px-2 py-1 disabled:opacity-50" onClick={() => void uploadEvidence()}>{working ? "Working…" : "Attach evidence"}</button></div>}
    {message && <p role="status">{message}</p>}
  </details>;
}

function CreditNoteHints({ purchase, notes }: { purchase: SrbPurchaseEntry; notes: SrbPurchaseCandidate[] }) {
  const possibleNotes = srbPossibleCreditNotes(purchase, notes);
  if (!possibleNotes.length) return null;
  return <div className="rounded border border-amber-500 p-2 text-amber-800"><p className="font-medium">{possibleNotes.length} possible credit note(s) to review — not verified or deducted</p><ul className="mt-1 list-inside list-disc">{possibleNotes.slice(0, 5).map((note) => {
    const gross = note.entry.valueExclTax + note.entry.salesTax;
    return <li key={srbPurchaseKey(note.filingId, note.entry.id)}>{note.year}-{String(note.month).padStart(2, "0")} · {note.entry.docNo} · recorded gross {Number.isSafeInteger(gross) && gross >= 0 ? formatRupees(gross) : "unavailable"}</li>;
  })}</ul>{possibleNotes.length > 5 && <p>Showing the first 5 notes; review the others in their filing months.</p>}<p>Confirm the original invoice and effect using the source documents; duplicate invoice numbers may match. Other notes or periods may be missing.</p></div>;
}

function auditDescription(type: string, json: string): string {
  let data: Record<string, unknown> = {};
  try { data = JSON.parse(json) as Record<string, unknown>; } catch { /* retain event label only */ }
  if (type === "SRB_BANK_EVIDENCE_REENCRYPTED") return "Supporting evidence security format updated";
  if (type === "SRB_BANK_EVIDENCE_ADDED") return "Supporting evidence added (not verified)";
  if (type === "SRB_BANK_EVIDENCE_REMOVED") return "Supporting evidence removed";
  if (type === "SRB_BANK_STATEMENT_IMPORTED") return `Statement imported (${Number(data.rowCount) || 0} rows)`;
  if (type === "SRB_BANK_STATEMENT_REMOVED") return `Statement removed (${Number(data.rowCount) || 0} rows, ${Number(data.linkCount) || 0} links)`;
  if (type === "SRB_BANK_CLASSIFICATION_REVIEWED") return `Classification saved: ${typeof data.category === "string" && data.category in SRB_BANK_CATEGORIES ? SRB_BANK_CATEGORIES[data.category as SrbBankCategory] : "reviewed"}`;
  const amount = typeof data.amountPaisa === "number" && Number.isSafeInteger(data.amountPaisa) ? ` · ${formatRupees(data.amountPaisa)}` : "";
  if (type === "SRB_BANK_INVOICE_LINKED") return `Manual invoice link added${amount}`;
  if (type === "SRB_BANK_INVOICE_UNLINKED") return `Manual invoice link removed${amount}`;
  return "Bank review action";
}
