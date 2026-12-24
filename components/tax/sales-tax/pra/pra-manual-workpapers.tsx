"use client";

import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Download, FileSpreadsheet, Loader2, Paperclip, Pencil, Plus, Trash2, Upload } from "lucide-react";

import { transferPraCarryAction, deletePraWorkpaperAction, importPraInvoiceWorkpapersAction, listPraWorkpapersAction, savePraWorkpaperAction } from "@/app/actions/sales-tax-pra-workpapers";
import { Button } from "@/components/ui/button";
import { SrbEntryField as Field } from "@/components/tax/sales-tax/srb/srb-entry-field";
import { cn } from "@/lib/utils";
import { praLocationReview, praDelayEstimate } from "@/lib/sales-tax/pra/scenario-tools";
import { praWithholdingReview, PRA_LOCATION_FIELDS, PRA_PURCHASE_CHECKS, praLedgerTotals, praLedgerReview, PRA_WORKPAPER_FIELDS, type PraInvoiceDirection, type PraWorkpaper, type PraWorkpaperData, type PraWorkpaperKind } from "@/lib/sales-tax/pra/workpapers";
import { calculatePraInvoiceArithmetic, samePraInvoiceAmount } from "@/lib/sales-tax/pra/invoice-arithmetic";
import { buildPraInvoiceImportTemplate, MAX_PRA_IMPORT_ROWS } from "@/lib/sales-tax/pra/invoice-sheet";
import type { PraImportRowError } from "@/lib/sales-tax/pra/invoice-sheet";
import { buildPraWorkpaperCsv } from "@/lib/sales-tax/pra/workpaper-export";
import type { PraPreparationEvidenceInfo } from "@/lib/sales-tax/pra/types";
import { PraInvoiceDocument } from "./pra-invoice-document";

type Props = {
  draftId: string;
  evidence: PraPreparationEvidenceInfo[];
  onChanged: () => void;
  /** Optional authority-specific wizard step. Without it the legacy workbench is unchanged. */
  initialInvoiceId?: string;
  invoiceDirection?: PraInvoiceDirection;
  /** Unified evidence step edits non-invoice workpapers; invoice steps own invoices. */
  nonInvoiceOnly?: boolean;
  /** Optional focused editor for the monthly wizard; uses the same saved records. */
  withholdingOnly?: boolean;
  /** The future wizard must block navigation while the form has unsaved changes. */
  onDirtyChange?: (dirty: boolean) => void;
  onBusyChange?: (busy: boolean) => void;
  /** Invoice steps can upload evidence; the parent keeps its evidence list current. */
  onEvidenceChange?: (next: PraPreparationEvidenceInfo[]) => void;
};
const inputClass = "mt-1 w-full min-w-0 max-w-full rounded-lg border bg-white px-3 py-2 text-sm font-normal";
/** SRB's field styling, reused so both authorities read the same. */
const fieldClass = "h-10 w-full rounded-lg border bg-background px-3 text-sm outline-none transition-colors focus:border-amanah focus:ring-2 focus:ring-amanah/20";

const INVOICE_FIELDS = PRA_WORKPAPER_FIELDS.INVOICE.filter((field) => field.key !== "direction");
// No fields are dropped: less frequently edited details remain available below.
function withholdingFieldApplies(key: string, scenario: string) {
  if (key === "insurerTreatment") return scenario === "WH-12";
  if (["comparisonMode","comparisonRate"].includes(key)) return ["WH-14","WH-22","WH-17","WH-18"].includes(scenario);
  if (key === "recipientClass") return ["WH-12","WH-16"].includes(scenario);
  if (["defaultPrincipal","agentAnnualRate","providerPaidDate","providerPaymentRef","failureDate"].includes(key)) return scenario === "WH-20";
  if (["claimDueDate","agentClass","agentInvoiceDate"].includes(key)) return scenario === "WH-19";
  if (key === "paymentDate") return ["WH-02","WH-21","WH-12","WH-16","WH-19"].includes(scenario);
  if (key === "rule5Confirmed") return scenario === "WH-01";
  if (key === "grossServiceValue" || key === "serviceRate") return ["WH-06","WH-07"].includes(scenario);
  return true;
}
const WITHHOLDING_BASIC_KEYS = new Set(["comparisonMode","comparisonRate","insurerTreatment","claimDueDate","defaultPrincipal","agentAnnualRate","recipientClass","agentClass","agentInvoiceDate","providerPaidDate","providerPaymentRef","failureDate","paymentDate","rule5Confirmed","grossServiceValue","serviceRate","withholdingCase", "taxShown", "invoiceNumber", "withheld", "verificationStatus", "depositStatus"]);
const ADDITIONAL_INVOICE_KEYS = new Set([...PRA_LOCATION_FIELDS, ...PRA_PURCHASE_CHECKS, "serviceCode", "jurisdictionNote", "treatment", "paymentMethod", "supplierAtl", "classificationSource", "notes"]);
const BASIC_INVOICE_FIELDS = INVOICE_FIELDS.filter((field) => !ADDITIONAL_INVOICE_KEYS.has(field.key));
const ADDITIONAL_INVOICE_FIELDS = INVOICE_FIELDS.filter((field) => ADDITIONAL_INVOICE_KEYS.has(field.key));
const INVOICE_COPY: Record<PraInvoiceDirection, { noun: string; description: string; empty: string }> = {
  SALES: {
    noun: "sales invoice",
    description: "Add one line for each sales or service invoice of the month, exactly as the document shows it. Recorded facts only: nothing is checked against PRA, duplicates are not removed, and no tax, service code or eligibility is calculated.",
    empty: "No sales invoices recorded yet. Add an invoice or import a sheet. If there were none this month, select Continue to confirm.",
  },
  PURCHASE: {
    noun: "purchase invoice",
    description: "Add one line for each purchase or expense invoice of the month, exactly as the document shows it. Recorded facts only: input tax is not claimed, verified or calculated here.",
    empty: "No purchase invoices recorded yet. Add an invoice or import a sheet. If there were none this month, select Continue to confirm.",
  },
};

/** Rupee text as stored, never recalculated. A blank stays visibly blank. */
function moneyText(value: string | undefined): string {
  const text = (value ?? "").trim();
  return text ? `Rs ${text}` : "—";
}

function optionLabel(kind: PraWorkpaperKind, key: string, value: string | undefined): string {
  const field = PRA_WORKPAPER_FIELDS[kind].find((item) => item.key === key);
  return field?.options?.find((option) => option.value === value)?.label ?? (value ?? "");
}

export function PraManualWorkpapers({ draftId, initialInvoiceId, evidence, onChanged, invoiceDirection, nonInvoiceOnly = false, withholdingOnly = false, onDirtyChange, onBusyChange, onEvidenceChange }: Props) {
  // The parent must confirm unsaved changes and remount this component with a
  // distinct key when switching directions. Never save an old form into a new
  // direction if a future parent accidentally changes the prop in place.
  const mountedMode = useRef({ invoiceDirection, nonInvoiceOnly, withholdingOnly });
  const modeChanged = mountedMode.current.invoiceDirection !== invoiceDirection || mountedMode.current.nonInvoiceOnly !== nonInvoiceOnly || mountedMode.current.withholdingOnly !== withholdingOnly || Boolean(invoiceDirection && (nonInvoiceOnly || withholdingOnly)) || Boolean(nonInvoiceOnly && withholdingOnly);
  const [items, setItems] = useState<PraWorkpaper[]>([]);
  const [loading, setLoading] = useState(true);
  const [listUnavailable, setListUnavailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [kind, setKind] = useState<PraWorkpaperKind>(nonInvoiceOnly || withholdingOnly ? "WITHHOLDING" : "INVOICE");
  const [data, setData] = useState<PraWorkpaperData>({});
  const [evidenceId, setEvidenceId] = useState("");
  const [editing, setEditing] = useState<PraWorkpaper | null>(null);
  // Invoice-step interaction, mirroring the SRB entries step: the form opens on
  // demand, and upload/import/extraction report their own in-flight state.
  const [open, setOpen] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormErrorState] = useState("");
  const [formErrorTick, setFormErrorTick] = useState(0);
  const formErrorRef = useRef<HTMLParagraphElement | null>(null);
  const [documentBusy, setDocumentBusy] = useState(false);
  const [documentPending, setDocumentPending] = useState(false);
  const [documentFormKey, setDocumentFormKey] = useState(0);
  const [importBusy, setImportBusy] = useState(false);
  const [importFeedback, setImportFeedback] = useState<{ ok: boolean; message: string; rowErrors?: PraImportRowError[]; warnings?: string[] } | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const withholdingExtraRef = useRef<HTMLDetailsElement | null>(null);
  const setFormError = useCallback((next: string) => {
    setFormErrorState(next);
    if (next) setFormErrorTick((tick) => tick + 1);
  }, []);
  // Same review interaction as SRB: the first invalid box, or the alert itself,
  // is focused and scrolled into view instead of leaving the user to hunt for it.
  useEffect(() => {
    if (!formError || formErrorTick === 0) return;
    const frame = requestAnimationFrame(() => {
      const alert = formErrorRef.current;
      const form = alert?.closest("[data-pra-invoice-form]");
      const extra = form?.querySelector<HTMLDetailsElement>("details[data-pra-extra-details]");
      // A later required field may live in the expandable section. Reveal it
      // before focusing the error so validation remains accessible.
      if (extra?.querySelector('[aria-invalid="true"]')) extra.open = true;
      const field = form?.querySelector<HTMLElement>('[aria-invalid="true"]');
      const target = field ?? alert;
      target?.focus({ preventScroll: true });
      target?.scrollIntoView?.({ behavior: "smooth", block: "center" });
    });
    return () => cancelAnimationFrame(frame);
  }, [formError, formErrorTick]);

  const visibleItems = invoiceDirection
    ? items.filter((item) => item.kind === "INVOICE" && item.data.direction === invoiceDirection)
    : withholdingOnly ? items.filter((item) => item.kind === "WITHHOLDING") : nonInvoiceOnly ? items.filter((item) => item.kind !== "INVOICE") : items;
  const arithmetic = calculatePraInvoiceArithmetic(data.value ?? "", data.invoiceRate ?? "");
  const inFlight = busy || documentBusy || importBusy;
  const dirty = modeChanged || inFlight || documentPending || Boolean(editing || evidenceId || Object.entries(data).some(([key,value]) => key !== "ledger" && Boolean(value)));
  useEffect(() => { onDirtyChange?.(dirty); }, [dirty, onDirtyChange]);
  useEffect(() => { onBusyChange?.(inFlight); }, [inFlight, onBusyChange]);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const result = await listPraWorkpapersAction(draftId);
      if (result.success) { setItems(result.workpapers); setError(""); setListUnavailable(false); }
      else { setItems([]); setError(result.error); setListUnavailable(true); }
    } catch { setItems([]); setError("Could not load manual workpapers."); setListUnavailable(true); }
    finally { setLoading(false); }
  }, [draftId]);
  useEffect(() => { void refresh(); }, [refresh]);

  const [carryPreview, setCarryPreview] = useState<Extract<Awaited<ReturnType<typeof transferPraCarryAction>>, { saved: false }>>();
  async function transferCarry(token?: string) {
    if (dirty || loading || listUnavailable) return;
    setBusy(true); setNotice(""); setError(""); setCarryPreview(undefined);
    try {
      const result = await transferPraCarryAction(draftId, token);
      if (result.success === false) return setError(result.error);
      if (result.saved === false) return setCarryPreview(result);
      setNotice("Copied " + result.count + " opening balances. Review them before using any credit.");
      onChanged();
      await refresh();
    } catch { setError("Reload saved balances before retrying the transfer."); }
    finally { setBusy(false); }
  }
  function clearForm() { setCarryPreview(undefined); setEditing(null); setData({}); setEvidenceId(""); setDocumentPending(false); setDocumentFormKey((value) => value + 1); setFieldErrors({}); setFormError(""); }
  function closeForm() {
    if ((editing || Object.entries(data).some(([key,value]) => key !== "ledger" && Boolean(value)) || evidenceId || documentPending) && !window.confirm("Discard unsaved invoice changes?")) return;
    clearForm(); setOpen(false); setNotice(""); setError("");
  }
  function openNew() {
    if ((editing || Object.entries(data).some(([key,value]) => key !== "ledger" && Boolean(value)) || evidenceId || documentPending) && !window.confirm("Discard unsaved invoice changes?")) return;
    clearForm(); setKind("INVOICE"); setOpen(true); setNotice(""); setError(""); setImportFeedback(null);
  }
  function changeKind(next: PraWorkpaperKind, ledger = "") {
    if ((editing || Object.entries(data).some(([key,value]) => key !== "ledger" && Boolean(value)) || evidenceId) && !window.confirm("Discard unsaved workpaper changes?")) return;
    clearForm(); setKind(next); if (ledger) setData({ ledger }); setNotice(""); setError("");
  }
  /** One field changed: its own message goes, the rest stay until they are fixed. */
  function update(patch: PraWorkpaperData) {
    setData((old) => ({ ...old, ...patch }));
    setFieldErrors((old) => { const next = { ...old }; for (const key of Object.keys(patch)) delete next[key]; return next; });
    setFormError("");
  }
  /** Copies reviewed AI suggestions into the form. Only ticked fields arrive here. */
  function applySuggestedValues(patch: PraWorkpaperData) {
    setData((old) => ({ ...old, ...patch }));
    setFieldErrors((old) => { const next = { ...old }; for (const key of Object.keys(patch)) delete next[key]; return next; });
    setFormError("");
  }
  function applyInvoiceArithmetic() {
    if (!arithmetic.ok || inFlight || modeChanged) return;
    const previous = (data.tax ?? "").trim();
    if (previous && !samePraInvoiceAmount(previous, arithmetic.amount) && !window.confirm("Replace the tax amount already entered with this calculated amount? Check the invoice first.")) return;
    update({ tax: arithmetic.amount });
  }
  function invoiceField(field: (typeof INVOICE_FIELDS)[number]) {
    return <Field key={field.key} label={field.label} required={field.required} error={fieldErrors[field.key]} hint={field.key === "invoiceRate" ? "Your chosen single rate for this invoice, from 0 to 100. It is not checked against PRA." : field.type === "money" ? "Enter the amount shown on the invoice." : field.key === "returnGroup" ? "Optional here. Your selection helps group records for review; it is not an annexure or PRA verification." : undefined}>
      {field.type === "select"
        ? <select className={fieldClass} value={data[field.key] ?? ""} disabled={inFlight} onChange={(event) => update({ [field.key]: event.target.value })}>
          <option value="">Select / not entered</option>
          {field.options?.filter((option) => field.key !== "returnGroup" || (invoiceDirection === "SALES" ? option.value !== "IMPORTED_GOODS" : option.value !== "EXPORT_SERVICE")).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
        : <input className={fieldClass} type={field.type === "date" ? "date" : "text"} inputMode={field.type === "money" ? "decimal" : undefined} maxLength={field.max ?? 100} value={data[field.key] ?? ""} disabled={inFlight} placeholder={field.type === "money" ? "e.g. 1250.00" : undefined} onChange={(event) => update({ [field.key]: event.target.value })} />}
    </Field>;
  }
  function addUploadedEvidence(info: PraPreparationEvidenceInfo) {
    onEvidenceChange?.([...evidence, info]);
    // The document the user just uploaded is the evidence for this invoice.
    setEvidenceId(info.id);
    onChanged();
  }
  /**
   * Reusing a document already saved in this draft links it to this invoice too.
   * The link is a local form edit: it reaches the database with the next save,
   * which is what the document panel tells the owner.
   */
  function linkSavedEvidence(id: string) {
    setEvidenceId(id);
    setFormError("");
  }
  /** Required-field check the user sees before the server repeats it. */
  function missingRequired(): Record<string, string> {
    const missing: Record<string, string> = {};
    for (const field of INVOICE_FIELDS) {
      if (field.required && !(data[field.key] ?? "").trim()) missing[field.key] = `${field.label} is required.`;
    }
    return missing;
  }
  async function save(event: FormEvent<HTMLFormElement> | null, keepOpen: boolean = false) {
    event?.preventDefault();
    if (modeChanged) { setFormError("This invoice form changed steps. Save or discard it before switching steps."); setError("This invoice form changed steps. Save or discard it before switching steps."); return; }
    if (inFlight || (withholdingOnly && listUnavailable)) return;
    if (invoiceDirection) {
      if (documentPending) { setFormError("The selected invoice file is not uploaded. Upload it or choose Clear selected file before saving."); return; }
      const missing = missingRequired();
      if (Object.keys(missing).length > 0) {
        setFieldErrors(missing);
        setFormError("Complete the required boxes before saving this invoice.");
        return;
      }
    }
    setBusy(true); if (withholdingOnly) onBusyChange?.(true); setError(""); setNotice(""); setFormError("");
    try {
      const result = await savePraWorkpaperAction({ draftId, id: editing?.id, expectedRevision: editing?.revision, kind, data: invoiceDirection ? { ...data, direction: invoiceDirection } : data, evidenceId: evidenceId || null });
      if (!result.success) { if (withholdingOnly && withholdingExtraRef.current) withholdingExtraRef.current.open = true; setError(result.error); setFormError(result.error); return; }
      const wasEditing = Boolean(editing);
      clearForm();
      if (data.ledger) setData({ ledger: data.ledger });
      if (invoiceDirection && keepOpen && !wasEditing) setOpen(true);
      else if (invoiceDirection) setOpen(false);
      onChanged();
      // The legacy workbench keeps its own wording; only the invoice steps say "invoice".
      setNotice(`${invoiceDirection ? "Invoice" : "Workpaper"} saved; no tax or filing decision was made.`);
      await refresh();
    } catch {
      const message = "Could not save the workpaper.";
      setError(message); setFormError(message);
    } finally { setBusy(false); if (withholdingOnly) onBusyChange?.(false); }
  }
  async function remove(item: PraWorkpaper) {
    const pendingWarning = editing?.id === item.id && documentPending ? " The selected document has not been uploaded and will be discarded." : "";
    if (inFlight || !window.confirm(`Delete ${invoiceDirection ? `this ${INVOICE_COPY[invoiceDirection].noun}` : "this manual workpaper"}? ${item.evidenceId ? "The linked evidence file will be kept." : ""}${pendingWarning}`)) return;
    setBusy(true); if (withholdingOnly) onBusyChange?.(true); setError(""); setNotice("");
    try {
      const result = await deletePraWorkpaperAction({ draftId, id: item.id, expectedRevision: item.revision });
      if (!result.success) { setError(result.error); return; }
      if (editing?.id === item.id) clearForm();
      onChanged();
      const deleted = invoiceDirection ? "Invoice deleted." : "Workpaper deleted.";
      setNotice(item.evidenceId ? deleted + " The linked evidence file was kept." : deleted);
      await refresh();
    } catch { setError("Could not delete the workpaper."); }
    finally { setBusy(false); }
  }
  function downloadWorkpapers() {
    if (loading || inFlight || error || visibleItems.length === 0) return;
    const names = Object.fromEntries(evidence.map((item) => [item.id, item.fileName]));
    const file = new Blob(["\uFEFF", buildPraWorkpaperCsv(visibleItems, names)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url; link.download = "pra-review-workpapers.csv";
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  /** The import template is built in the browser, like the review CSV: no new server route, no portal claim. */
  function downloadTemplate() {
    if (!invoiceDirection || inFlight) return;
    const file = new Blob([buildPraInvoiceImportTemplate(invoiceDirection)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url; link.download = `pra-${invoiceDirection === "SALES" ? "sales" : "purchase"}-invoice-template.csv`;
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function handleImport(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || importBusy || !invoiceDirection) return;
    setImportBusy(true); setImportFeedback(null); setError("");
    try {
      const form = new FormData();
      form.set("draftId", draftId);
      form.set("direction", invoiceDirection);
      form.set("file", file);
      let result = await importPraInvoiceWorkpapersAction(form);
      let attempts = 0;
      while (result.success === false && result.repeatFingerprint && attempts < 3) {
        const review = (result.repeatWarnings ?? []).join("\n");
        if (!window.confirm(`${review}\n\nThese are possible repeats, not confirmed duplicates. Import these rows anyway? Cancel leaves all saved records unchanged.`)) {
          setImportFeedback({ ok: false, message: "Import cancelled. No invoices were changed." });
          return;
        }
        form.set("repeatFingerprint", result.repeatFingerprint);
        attempts += 1;
        result = await importPraInvoiceWorkpapersAction(form);
      }
      if (result.success === false) {
        setImportFeedback({ ok: false, message: result.error, rowErrors: result.rowErrors });
        return;
      }
      const skipped = [result.skippedBlankRows > 0 ? `${result.skippedBlankRows} blank` : null, result.skippedCommentRows > 0 ? `${result.skippedCommentRows} template note` : null].filter(Boolean);
      setImportFeedback({ ok: true, message: `Imported ${result.importedCount} ${INVOICE_COPY[invoiceDirection].noun} row(s) from ${file.name}.${skipped.length > 0 ? ` ${skipped.join(" and ")} row(s) were skipped and are listed below if any needed a second look.` : ""} Existing rows were kept; nothing was replaced or deleted.`, warnings: result.warnings });
      onChanged();
      setNotice("Imported rows are saved invoice workpapers. No tax was calculated.");
      await refresh();
    } catch {
      setImportFeedback({ ok: false, message: "Could not upload this file. No invoice workpapers were changed." });
    } finally { setImportBusy(false); }
  }
  function edit(item: PraWorkpaper) {
    if ((editing || Object.entries(data).some(([key,value]) => key !== "ledger" && Boolean(value)) || evidenceId || documentPending) && !window.confirm("Discard unsaved workpaper changes?")) return;
    setDocumentPending(false); setDocumentFormKey((value) => value + 1);
    setKind(item.kind); setEditing(item); setData({ ...item.data }); setEvidenceId(item.evidenceId ?? ""); setNotice(""); setError(""); setFormError(""); setFieldErrors({});
    if (invoiceDirection) setOpen(true);
    if (withholdingOnly && withholdingExtraRef.current && Object.keys(item.data).some((key) => !WITHHOLDING_BASIC_KEYS.has(key) && Boolean(item.data[key]))) withholdingExtraRef.current.open = true;
  }

  const openedInvoice = useRef("");
  useEffect(() => {
    if (!initialInvoiceId || !invoiceDirection || loading || listUnavailable || openedInvoice.current === initialInvoiceId) return;
    openedInvoice.current = initialInvoiceId;
    const item = visibleItems.find(row => row.id === initialInvoiceId);
    if (!item) setError("This invoice is no longer available. Reload the list to check for changes.");
    else if (!dirty) edit(item);
  }, [initialInvoiceId, invoiceDirection, loading, listUnavailable, visibleItems, dirty]);

  // ---------------------------------------------------------------- invoice step
  if (invoiceDirection) {
    const copy = INVOICE_COPY[invoiceDirection];
    return <div className="space-y-3 sm:space-y-5" data-pra-invoice-step={invoiceDirection}>
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border bg-muted/20 p-4">
        <div><p className="font-semibold">{invoiceDirection === "SALES" ? "Sales invoices" : "Purchase invoices"}</p><p className="mt-1 text-sm text-muted-foreground">Add invoices individually or import an Excel / CSV sheet.</p></div>
        {!loading && !error && <span className="rounded-full border bg-background px-3 py-1 text-xs font-medium">{visibleItems.length} saved</span>}
      </div>

      <p className="text-xs text-amber-950">Invoice values are stored as ordinary text and are not checked against PRA.</p>
      <details className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-950">
        <summary className="cursor-pointer font-semibold">Invoice data and privacy details</summary>
        <p className="mt-2">{copy.description}</p>
        <p className="mt-2">Values are stored in your account database as ordinary text; only uploaded evidence files are encrypted by the
        existing evidence feature. Linking a document to an invoice is your own record and is not proof that they match.
        Nothing here is checked against PRA, and no tax, credit or filing decision is made. Save changes before leaving
        this step.</p>
      </details>
      {modeChanged && <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm" role="alert">This invoice form belongs to another step. Return to that step before saving.</p>}
      {error && !formError && <p className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive" role="alert">{error}</p>}
      {notice && <p className="rounded-xl border border-amanah/30 bg-amanah/5 p-3 text-sm text-foreground" role="status">{notice}</p>}

      {loading && <p className="text-sm" role="status">Loading saved invoices…</p>}
      {!loading && !error && visibleItems.length === 0 && !open && (
        <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">{copy.empty}</p>
      )}
      {!loading && !error && visibleItems.length > 0 && (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full text-sm max-sm:block sm:min-w-[24rem]">
            <caption className="sr-only">Saved {invoiceDirection === "SALES" ? "sales" : "purchase"} invoice workpapers</caption>
            <thead className="bg-muted/40 max-sm:sr-only">
              <tr className="text-left text-xs text-muted-foreground">
                <th className="px-3 py-2 font-medium" scope="col">Other party and invoice</th>
                <th className="px-3 py-2 text-right font-medium" scope="col">Value</th>
                <th className="px-3 py-2 text-right font-medium" scope="col">Tax shown</th>
                <th className="w-[4.5rem] px-2 py-2" scope="col"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="max-sm:block">
              {visibleItems.map((item) => {
                const label = item.data.number || "(unnumbered)";
                const linked = evidence.find((entry) => entry.id === item.evidenceId);
                return <tr key={item.id} className="border-t max-sm:grid max-sm:grid-cols-2 max-sm:first:border-t-0">
                  <td className="px-3 py-2.5 align-top max-sm:col-span-2 max-sm:break-all">
                    <span className="block font-medium text-foreground">{item.data.counterparty || "Other party not recorded"}</span>
                    <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      <span className="break-all font-medium text-foreground/80">{label}</span>
                      {item.data.date && <span className="whitespace-nowrap">· {item.data.date}</span>}
                      {item.data.treatment && <span className="whitespace-nowrap rounded-full border px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">{optionLabel("INVOICE", "treatment", item.data.treatment)}</span>}
                      {item.evidenceId && <span className="break-all rounded-full border bg-muted/40 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground"><Paperclip className="mr-0.5 inline h-3 w-3" aria-hidden="true" />{linked ? linked.fileName : "Evidence unavailable"}</span>}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right align-top tabular-nums max-sm:break-all sm:whitespace-nowrap"><span aria-hidden="true" className="block text-xs text-muted-foreground sm:hidden">Value</span>{moneyText(item.data.value)}</td>
                  <td className="px-3 py-2.5 text-right align-top tabular-nums max-sm:break-all sm:whitespace-nowrap"><span aria-hidden="true" className="block text-xs text-muted-foreground sm:hidden">Tax shown</span>{moneyText(item.data.tax)}</td>
                  <td className="whitespace-nowrap px-2 py-2 text-right align-top max-sm:col-span-2 max-sm:border-t max-sm:bg-muted/20">
                    <div className="flex justify-end gap-0.5">
                      <Button type="button" size="sm" variant="ghost" className="h-10 w-10 p-0 sm:h-8 sm:w-8" disabled={inFlight || loading} onClick={() => edit(item)} aria-label={`Change ${label}`}>
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                      <Button type="button" size="sm" variant="ghost" className="h-10 w-10 p-0 sm:h-8 sm:w-8" disabled={inFlight || loading} onClick={() => void remove(item)} aria-label={`Remove ${label}`}>
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </td>
                </tr>;
              })}
            </tbody>
          </table>
        </div>
      )}

      {!open && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" className="gap-2" disabled={inFlight || loading || modeChanged || Boolean(error)} onClick={openNew}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add a {copy.noun}
            </Button>
            <Button type="button" variant="ghost" size="sm" className="gap-1.5 text-xs" disabled={loading || inFlight || Boolean(error) || visibleItems.length === 0} onClick={downloadWorkpapers}>
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Download review CSV
            </Button>
            <Button type="button" variant="ghost" size="sm" className="gap-1.5 text-xs" disabled={loading || inFlight} onClick={() => void refresh()}>
              Reload
            </Button>
          </div>

          <div className="space-y-3 rounded-xl border bg-card p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-0.5">
                <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                  <FileSpreadsheet className="h-4 w-4 text-amanah" aria-hidden="true" />
                  Bulk import from Excel or CSV
                </p>
                <p className="text-xs text-muted-foreground">
                  Upload a .xlsx, .xlsm or .csv sheet to add up to {MAX_PRA_IMPORT_ROWS} {copy.noun} rows at once. Rows are
                  added to what is already saved — an import never replaces or deletes your existing invoices.
                </p>
              </div>
              <Button type="button" variant="ghost" size="sm" className="gap-1.5 text-xs" disabled={inFlight} onClick={downloadTemplate}>
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Download template (.csv)
              </Button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input ref={importInputRef} type="file" accept=".xlsx,.xlsm,.csv" className="hidden" aria-label="Choose an Excel or CSV file of invoices" disabled={inFlight} onChange={(event) => void handleImport(event)} />
              <Button type="button" variant="outline" size="sm" className="gap-1.5" disabled={inFlight || loading || modeChanged || Boolean(error)} onClick={() => importInputRef.current?.click()}>
                {importBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Upload className="h-3.5 w-3.5" aria-hidden="true" />}
                Choose Excel / CSV file
              </Button>
              <span className="text-[11px] text-muted-foreground">TaxRocket review format. Not a PRA portal upload file, and no portal compatibility is claimed.</span>
            </div>
            {importFeedback && (
              <div className={cn("space-y-1 rounded-lg border p-2.5 text-xs", importFeedback.ok ? "border-amanah/30 bg-amanah/5 text-foreground" : "border-destructive/30 bg-destructive/10 text-destructive")} role={importFeedback.ok ? "status" : "alert"}>
                <p className="font-medium">{importFeedback.message}</p>
                {importFeedback.warnings?.map((warning, index) => <p key={index} className="text-amber-700">{warning}</p>)}
                {importFeedback.rowErrors && importFeedback.rowErrors.length > 0 && (
                  <ul className="list-disc space-y-0.5 pl-4">
                    {importFeedback.rowErrors.slice(0, 8).map((row) => <li key={row.rowNumber}>Row {row.rowNumber}: {row.message}</li>)}
                  </ul>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {open && (
        <form data-pra-invoice-form onSubmit={(event) => void save(event)} className="space-y-4 rounded-xl border bg-background p-4">
          <p className="text-sm font-semibold text-foreground">{editing ? `Change this ${copy.noun}` : `New ${copy.noun}`}</p>
          <PraInvoiceDocument key={documentFormKey} draftId={draftId} direction={invoiceDirection} evidence={evidence} current={data} disabled={busy || importBusy || modeChanged} linkedEvidenceId={evidenceId} onLinkedChange={linkSavedEvidence} onEvidenceUploaded={addUploadedEvidence} onApplied={applySuggestedValues} onBusyChange={setDocumentBusy} onPendingFileChange={setDocumentPending} />
          <div className="grid gap-3 sm:grid-cols-2">
            {BASIC_INVOICE_FIELDS.map(invoiceField)}
            <details open={initialInvoiceId && editing?.id === initialInvoiceId ? true : undefined} className="rounded-lg border bg-muted/20 p-3 sm:col-span-2" data-pra-extra-details>
              <summary className="cursor-pointer text-sm font-semibold">Additional invoice details{ADDITIONAL_INVOICE_FIELDS.some((field) => Boolean(data[field.key])) ? " · details entered" : ""}</summary>
              <p className="mt-2 text-xs text-muted-foreground">Review and complete these details where applicable. Some may be needed for a PRA return even though this form does not require them to save.</p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">{ADDITIONAL_INVOICE_FIELDS.filter(f => !PRA_LOCATION_FIELDS.includes(f.key) && f.key !== "jurisdictionNote" && (invoiceDirection === "PURCHASE" || !PRA_PURCHASE_CHECKS.includes(f.key))).map(invoiceField)}</div>
              <fieldset className="mt-4 min-w-0 border-t pt-3">
                <legend className="pr-2 text-sm font-semibold">Service jurisdiction</legend>
                <div className="grid gap-3 sm:grid-cols-2">
                  {ADDITIONAL_INVOICE_FIELDS.filter(f => PRA_LOCATION_FIELDS.includes(f.key) || f.key === "jurisdictionNote").map(invoiceField)}
                </div>
                <p className="mt-2 rounded-lg bg-white p-3 text-xs leading-5" aria-live="polite">{praLocationReview(data.supplyOrigin, data.serviceUse, data.punjabResident)} This check does not change tax treatment.</p>
              </fieldset>
              {data.franchiseService === "yes" && praLedgerReview("INVOICE",data).map(line => <p key={line} className="mt-2 text-xs">{line}</p>)}
            </details>
            <div className="space-y-2 rounded-lg border bg-muted/20 p-3 sm:col-span-2">
              <p className="text-sm font-semibold">Invoice tax arithmetic</p>
              <p className="text-xs text-muted-foreground">Uses one entered rate on the entire value, rounded half-up to paisa. Check mixed-rate invoices and the applicable PRA rate and rounding separately.</p>
              <p className="text-sm">{arithmetic.ok ? `Calculated amount: Rs ${arithmetic.amount}` : "Enter an invoice value and rate to calculate."}</p>
              <Button type="button" size="sm" variant="outline" disabled={!arithmetic.ok || inFlight || modeChanged} onClick={applyInvoiceArithmetic}>Use calculated tax</Button>
              <p className="text-xs text-muted-foreground">This fills the form only; save the invoice to keep it. It is not verified tax payable.</p>
            </div>
            <Field label="Link saved evidence (optional)" hint="A document uploaded above is linked automatically; you can also link one saved earlier. The link is your own record, not proof of a match.">
              <select className={fieldClass} value={evidenceId} disabled={inFlight} aria-label="Link saved evidence" onChange={(event) => { setEvidenceId(event.target.value); setFormError(""); }}>
                <option value="">None</option>
                {evidence.map((item) => <option key={item.id} value={item.id}>{item.category} · {item.fileName}</option>)}
                {evidenceId && !evidence.some((item) => item.id === evidenceId) && <option value={evidenceId}>Evidence no longer available — select None</option>}
              </select>
            </Field>
          </div>
          {formError && <p ref={formErrorRef} role="alert" tabIndex={-1} className="scroll-mt-24 text-sm text-destructive">{formError}</p>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="sm" className="gap-1.5" disabled={inFlight || loading || modeChanged}>
              {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
              {editing ? "Save changes" : `Save ${copy.noun}`}
            </Button>
            {editing === null && <Button type="button" size="sm" variant="outline" disabled={inFlight || loading || modeChanged} onClick={() => void save(null, true)}>Save and add another</Button>}
            <Button type="button" size="sm" variant="ghost" disabled={inFlight} onClick={closeForm}>Cancel</Button>
          </div>
        </form>
      )}

      <div className="border-t pt-3">
        <p className="text-xs text-muted-foreground">
          {!loading && !error ? `Saved ${invoiceDirection === "SALES" ? "sales" : "purchase"} invoice workpapers: ${visibleItems.length} of up to 500 in this draft.` : "Invoice list is not available."} This step’s review CSV contains only the invoices shown here, is not an official PRA portal upload,
          and prefixes formula-like cells for spreadsheet safety — treat the downloaded file as sensitive.
        </p>
      </div>
    </div>;
  }

  function workpaperField(field: (typeof PRA_WORKPAPER_FIELDS)[PraWorkpaperKind][number]) {
    if (["deliveryValue","deliveryMethod","deliveryPaymentDate"].includes(field.key) && data.collectionCase !== "delivery1313") return null;
    if (field.key === "capitalEvent" && data.track !== "capital") return null;
    if (field.key === "comparisonRate" && data.comparisonMode !== "percentage") return null;
    if (["recipientClass","paymentDate"].includes(field.key) && data.withholdingCase === "WH-12" && data.insurerTreatment === "rule5") return null;
    if (field.key === "annexureName" && data.ledger) field = { ...field, label: data.ledger === "charge" ? "Charge reference" : data.ledger === "digital" ? "Settlement or invoice number" : "Source invoice or balance reference" };
    return <label key={field.key} className="min-w-0 text-sm font-medium">{field.label}{field.required ? " *" : ""}
      {field.type === "select" ? <select className={inputClass + " min-w-0 max-w-full"} value={data[field.key] ?? ""} required={field.required} disabled={busy} onChange={(event) => setData((old) => ({ ...old, [field.key]: event.target.value }))}>
        <option value="">Select / not entered</option>{field.options?.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select> : <input className={inputClass} type={field.type === "date" ? "date" : "text"} inputMode={field.type === "money" ? "decimal" : undefined} maxLength={field.max ?? 100} required={field.required} disabled={busy} value={data[field.key] ?? ""} onChange={(event) => setData((old) => ({ ...old, [field.key]: event.target.value }))} placeholder={field.type === "money" ? "e.g. 1250.00" : undefined} />}
    </label>;
  }

  const wh = kind === "WITHHOLDING" ? praWithholdingReview(data) : null;
  const charge = data.ledger === "charge" && data.chargeType
    ? praDelayEstimate(data.chargeType === "filing" ? "return" : "payment", data.dueDate || "", data.actualDate || "", data.principal, data.annualRate)
    : null;
  const chargeEstimate = charge && !("error" in charge)
    ? data.chargeType === "surcharge" ? charge.surcharge : charge.penalty : null;
  // ------------------------------------------------------- legacy / non-invoice modes
  return <section className="space-y-4 rounded-xl border p-4" aria-labelledby="pra-workpapers-heading">
    <div><h3 id="pra-workpapers-heading" className="font-semibold">{withholdingOnly ? "Withholding records" : nonInvoiceOnly ? "Withholding, annexure and portal-evidence workpapers" : "Invoice, withholding, annexure and portal-evidence workpapers"}</h3>
      <p className="mt-1 text-sm text-muted-foreground">Record facts from your documents. These fields are stored in your account database as ordinary text; only uploaded evidence files are encrypted by the existing evidence feature. Entries are not checked against PRA or for duplicates and do not calculate tax, establish credit or file a return. Save changes before leaving this step.</p></div>
    <p className="rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-950">Portal event notes do not verify submission or payment. Withheld, verified and deposited are separate facts. User-entered verification and deposit evidence statuses are not PRA confirmation. Link an existing evidence file if useful; the link is not proof of a match.</p>
    {nonInvoiceOnly && <p className="text-xs text-muted-foreground">Sales and purchase invoices are edited on their respective steps. Other workpapers remain available here.</p>}
    {modeChanged && <p className="rounded-lg bg-amber-50 p-3 text-sm" role="alert">This invoice form belongs to another step. Return to that step before saving.</p>}
    {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800" role="alert">{error}</p>}
    {notice && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900" role="status">{notice}</p>}
    {!withholdingOnly && <div className="flex flex-wrap gap-2" aria-label="Workpaper type">
      {!nonInvoiceOnly && <button type="button" className={`rounded-lg border px-3 py-2 text-sm ${kind === "INVOICE" ? "bg-emerald-800 text-white" : "bg-white"}`} disabled={busy} onClick={() => changeKind("INVOICE")}>Invoice</button>}
      <button type="button" className={`rounded-lg border px-3 py-2 text-sm ${kind === "WITHHOLDING" ? "bg-emerald-800 text-white" : "bg-white"}`} disabled={busy} onClick={() => changeKind("WITHHOLDING")}>Withholding</button>
      <button type="button" className={`rounded-lg border px-3 py-2 text-sm ${kind === "ANNEXURE_NOTE" && !data.ledger ? "bg-emerald-800 text-white" : "bg-white"}`} disabled={busy} onClick={() => changeKind("ANNEXURE_NOTE")}>Annexure notes</button>
      {["digital","carry","charge"].map(type => <button key={type} type="button" disabled={busy}
        className={data.ledger === type ? "rounded-lg bg-emerald-800 px-3 py-2 text-sm text-white" : "rounded-lg border bg-white px-3 py-2 text-sm"}
        onClick={() => changeKind("ANNEXURE_NOTE",type)}>{type === "digital" ? "Digital collections" : type === "charge" ? "Penalties and surcharge" : "Carry-forward"}</button>)}
      <button type="button" className={`rounded-lg border px-3 py-2 text-sm ${kind === "PORTAL_EVENT" ? "bg-emerald-800 text-white" : "bg-white"}`} disabled={busy} onClick={() => changeKind("PORTAL_EVENT")}>Portal evidence</button>
    </div>}
    {data.ledger === "carry" && !editing && <div className="space-y-2 rounded-lg border bg-muted/30 p-3 text-sm">
      <p>Copy positive closing balances from the previous month for the same business and branch. Finish any edits first. Enter usage and your review basis in notes before selecting a balance in Your figures. Copied amounts do not update automatically.</p>
      <button type="button" disabled={dirty || loading || listUnavailable} className="font-medium underline disabled:opacity-50" onClick={() => void transferCarry()}>Preview previous month</button>
      {carryPreview && !dirty && <div className="space-y-2" aria-live="polite">
        <p>{carryPreview.previousMonth} / {carryPreview.entries.length} to copy, {carryPreview.skipped} already recorded</p>
        <ul className="max-h-56 divide-y overflow-auto">{carryPreview.entries.map(entry =>
          <li className="break-words py-2" key={JSON.stringify(entry)}>{entry.reference} / {entry.origin} / {entry.track} / PKR {entry.opening}</li>)}</ul>
        {carryPreview.entries.length > 0 && <button type="button" className="rounded-lg bg-emerald-800 px-3 py-2 text-white" disabled={loading || listUnavailable}
          onClick={() => void transferCarry(carryPreview.token)}>Copy opening balances</button>}
      </div>}
    </div>}
    {kind === "ANNEXURE_NOTE" && !data.ledger && <p className="text-xs text-amber-950">Record an annexure name, reference and notes from your own sources. This is not an official Annex C/C1 form or portal mapping, and a reported status is not proof of submission.</p>}
    <form onSubmit={(event) => void save(event)} className="space-y-3">
      <p className="text-sm font-semibold">{editing ? "Edit saved" : "New"} {kind === "INVOICE" ? "invoice" : kind === "WITHHOLDING" ? "withholding" : data.ledger === "charge" ? "penalty or surcharge" : data.ledger === "digital" ? "digital settlement" : data.ledger === "carry" ? "carry-forward" : kind === "ANNEXURE_NOTE" ? "annexure note" : "portal evidence"} workpaper</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {PRA_WORKPAPER_FIELDS[kind].filter((field) => withholdingFieldApplies(field.key,data.withholdingCase) && (data.direction === "PURCHASE" || !PRA_PURCHASE_CHECKS.includes(field.key)) && field.key !== "ledger" && (!field.ledger || field.ledger === data.ledger) && !(data.ledger && field.key === "status") && (!invoiceDirection || field.key !== "direction") && (!withholdingOnly || WITHHOLDING_BASIC_KEYS.has(field.key))).map(workpaperField)}
        <label className="text-sm font-medium">Link saved evidence (optional)<select className={inputClass} value={evidenceId} disabled={busy} onChange={(event) => setEvidenceId(event.target.value)}>
          <option value="">None</option>{evidence.map((item) => <option key={item.id} value={item.id}>{item.category} · {item.fileName}</option>)}
          {evidenceId && !evidence.some((item) => item.id === evidenceId) && <option value={evidenceId}>Evidence no longer available — select None</option>}
        </select></label>
      </div>
      {wh && <div className="space-y-1 break-words rounded-lg border p-3 text-xs leading-5">
        <strong>{wh.rule.scenario}</strong>
        <p>{wh.rule.condition}</p>
        <p>{wh.rule.reference}</p>
        <p>Research comparison only. Check effective dates, exclusions and /823 recipient changes.</p>
        {wh.amount ? <p className="font-medium">{wh.assumed ? "Withholding comparison" : "Expected withholding"} PKR {wh.amount} {wh.rate !== undefined && ("(" + wh.rate + "% of " + wh.base + ")")}</p> :
          <p>{wh.rate === undefined ? "Review the basis and enter a supported amount separately." : "Enter the calculation base to compare."}</p>}
      </div>}
      {data.ledger === "charge" && <div className="space-y-2 rounded-lg border p-3 text-sm">
        <p>Enter the basis in notes. Sections 48 and 49 scenario for one full payment, excluding relief, fraud and partial payments. Confirm dates and applicability separately.</p>
        {charge && ("error" in charge ? charge.error : <>
          <p>{charge.days} days late. {chargeEstimate ? "Estimate PKR " + chargeEstimate : "Enter the annual inter-bank rate."}</p>
          {charge.alternative && <p>Counting every late day gives PKR {charge.alternative} instead. Review the day count.</p>}
          {chargeEstimate && <button type="button" disabled={busy} className="underline" onClick={() => setData(old => ({...old,chargeAmount:chargeEstimate.replaceAll(",","")}))}>Use estimate</button>}
        </>)}
      </div>}
      {data.ledger === "digital" && <p className="text-xs">Record one settlement at a time. Mark the bank credit as a customer receipt and enter the review basis in notes. Allocate only this settlement share of monthly evidence. Check the selected collecting agent notification. Half-paisa splits round up for comparison.</p>}
      {(data.ledger || data.franchiseService || kind === "WITHHOLDING") && <div className="rounded-lg bg-muted/40 p-3 text-sm" aria-live="polite">
        {praLedgerReview(kind,data).map(line => <p key={line}>{line}</p>)}
        <p className="text-xs">Local review only. No automatic credit or transfer to another return.</p>
      </div>}
      {withholdingOnly && <details ref={withholdingExtraRef} className="rounded-lg border p-3"><summary className="cursor-pointer text-sm font-medium">Additional certificate details (optional)</summary><div className="mt-3 grid gap-3 sm:grid-cols-2">{PRA_WORKPAPER_FIELDS.WITHHOLDING.filter((field) => !WITHHOLDING_BASIC_KEYS.has(field.key)).map(workpaperField)}</div></details>}
      <div className="flex flex-wrap gap-2"><button className="rounded-lg bg-emerald-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50" type="submit" disabled={busy || loading || modeChanged || (withholdingOnly && listUnavailable)}>{busy ? "Saving…" : editing ? "Save changes" : "Save workpaper"}</button>
        {editing && <button type="button" className="rounded-lg border px-4 py-2 text-sm" disabled={busy} onClick={clearForm}>Cancel edit</button>}</div>
    </form>
    <div className="border-t pt-3"><div className="flex flex-wrap items-center justify-between gap-3"><h4 className="text-sm font-semibold">Saved workpapers{!loading && !error ? ` (${visibleItems.length})` : ""}</h4><div className="flex gap-3"><button type="button" className="text-sm underline" disabled={busy || loading || Boolean(error) || visibleItems.length === 0} onClick={downloadWorkpapers}>Download review CSV</button><button type="button" className="text-sm underline" disabled={busy || loading} onClick={() => void refresh()}>Reload</button></div></div>
      <p className="mt-1 text-xs text-muted-foreground">The review CSV contains saved source data only, not unsaved form changes. It is not an official PRA portal upload. Formula-like cells are prefixed for spreadsheet safety; treat the downloaded file as sensitive.</p>
      {loading && <p className="mt-2 text-sm">Loading…</p>}
      {!loading && praLedgerTotals(visibleItems).map(line => <p key={line} className="mt-1 break-words text-sm font-medium">{line}</p>)}
      {!loading && visibleItems.length === 0 && !error && <p className="mt-2 text-sm text-muted-foreground">{withholdingOnly ? "No withholding records in this draft." : "No manual workpapers in this draft."}</p>}
      <ul className="mt-2 space-y-2">{visibleItems.map((item) => <li key={item.id} className="rounded-lg border p-3 text-sm">
        <details><summary className="cursor-pointer font-medium">{item.kind === "INVOICE" ? (item.data.direction === "SALES" ? "Sales invoice" : "Purchase invoice") : item.kind === "WITHHOLDING" ? "Withholding" : item.data.ledger === "charge" ? "Penalty or surcharge" : item.data.ledger === "digital" ? "Digital collection" : item.data.ledger === "carry" ? "Carry-forward" : item.kind === "ANNEXURE_NOTE" ? "Annexure note" : "Portal evidence"} · {item.data.number || item.data.invoiceNumber || item.data.annexureName || item.data.reference || item.data.event}</summary>
          {praLedgerReview(item.kind,item.data).map(line => <p className="text-sm" key={line}>{line}</p>)}
          <dl className="mt-2 space-y-1">{PRA_WORKPAPER_FIELDS[item.kind].filter((field) => item.data[field.key]).map((field) => <div key={field.key} className="break-words"><dt className="inline font-medium">{field.label}: </dt><dd className="inline">{field.options?.find((option) => option.value === item.data[field.key])?.label ?? item.data[field.key]}</dd></div>)}</dl>
          <p className="mt-2 text-xs">Evidence: {evidence.find((entry) => entry.id === item.evidenceId)?.fileName ?? (item.evidenceId ? "Unavailable" : "None")}</p>
        </details>
        <div className="mt-2 flex gap-3"><button type="button" className="underline" disabled={busy || loading} onClick={() => edit(item)}>Edit</button><button type="button" className="text-red-700 underline" disabled={busy || loading} onClick={() => void remove(item)}>Delete</button></div>
      </li>)}</ul>
    </div>
  </section>;
}
