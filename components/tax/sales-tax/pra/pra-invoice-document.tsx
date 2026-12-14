"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { FileSearch, Loader2, ShieldCheck, Upload } from "lucide-react";

import { extractPraEvidenceFieldsAction, uploadPraPreparationEvidenceAction } from "@/app/actions/sales-tax-pra-preparation";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  buildPraSuggestionPatch,
  reviewPraInvoiceSuggestions,
  type PraInvoiceDirection,
  type PraInvoiceSuggestionReview,
} from "@/lib/sales-tax/pra/invoice-extract-map";
import type { PraPreparationEvidenceInfo } from "@/lib/sales-tax/pra/types";
import type { PraWorkpaperData } from "@/lib/sales-tax/pra/workpapers";

type Props = {
  draftId: string;
  direction: PraInvoiceDirection;
  /** Evidence already saved in this draft, so an earlier upload can be reused. */
  evidence: PraPreparationEvidenceInfo[];
  /** Live form values: they decide which suggestions start unticked and what an overwrite would replace. */
  current: PraWorkpaperData;
  disabled?: boolean;
  onEvidenceUploaded: (info: PraPreparationEvidenceInfo) => void;
  onApplied: (patch: PraWorkpaperData) => void;
  /** The evidence the invoice form will store, so this panel and the form agree on the link. */
  linkedEvidenceId?: string;
  /** Reusing a saved document links it to the form; clearing the choice unlinks it. */
  onLinkedChange?: (evidenceId: string) => void;
  /** Upload and extraction are in-flight operations: the wizard must not navigate away mid-flight. */
  onBusyChange?: (busy: boolean) => void;
  /** A selected local file is not saved until upload succeeds. */
  onPendingFileChange?: (pending: boolean) => void;
};

const ACCEPT = ".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png";

function confidenceText(score: number | null): string {
  return score == null ? "confidence unavailable" : `${Math.round(score * 100)}% model estimate`;
}

/**
 * Adds the invoice document behind one invoice entry, reusing the existing PRA
 * evidence feature: the file is encrypted at rest by that feature, and reading
 * it with AI stays optional and consent-gated. Suggestions are reviewed here and
 * only ever copied into the form — nothing is saved, calculated or filed by this
 * component, and an existing typed value is never replaced without the user
 * ticking it and confirming.
 */
export function PraInvoiceDocument({ draftId, direction, evidence, current, disabled = false, onEvidenceUploaded, onApplied, onBusyChange, onPendingFileChange, linkedEvidenceId = "", onLinkedChange }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [savedDocument, setSavedDocument] = useState<PraPreparationEvidenceInfo | null>(null);
  const [consent, setConsent] = useState(false);
  const [review, setReview] = useState<PraInvoiceSuggestionReview | null>(null);
  const [selected, setSelected] = useState<string[]>([]);

  useEffect(() => { onBusyChange?.(busy); }, [busy, onBusyChange]);
  useEffect(() => () => onBusyChange?.(false), [onBusyChange]);
  useEffect(() => () => onPendingFileChange?.(false), [onPendingFileChange]);

  function clearSelectedFile() {
    setFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    onPendingFileChange?.(false);
  }

  // The invoice form owns the persisted link, so this panel follows it: opening
  // a saved invoice shows its document, and clearing or cancelling the form
  // clears this panel instead of leaving a document that is not linked.
  useEffect(() => {
    setSavedDocument((chosen) => {
      if (!linkedEvidenceId) return null;
      if (chosen?.id === linkedEvidenceId) return chosen;
      return evidence.find((item) => item.id === linkedEvidenceId) ?? chosen;
    });
  }, [linkedEvidenceId, evidence]);

  const category = direction === "SALES" ? "SALES" : "PURCHASES";
  const reusable = useMemo(() => evidence.filter((item) => item.category === category), [evidence, category]);

  function resetSuggestions(message: string) {
    setReview(null); setSelected([]); setConsent(false); setNotice(message);
  }

  async function upload() {
    if (!file || busy) { if (!file) setError("Choose a PDF, JPG or PNG invoice first."); return; }
    setBusy(true); setError(""); setNotice(""); setReview(null); setSelected([]);
    try {
      const form = new FormData();
      form.set("draftId", draftId);
      form.set("category", category);
      form.set("file", file);
      const result = await uploadPraPreparationEvidenceAction(form);
      if (result.success === false) { setError(result.error); return; }
      setSavedDocument(result.evidence);
      onEvidenceUploaded(result.evidence);
      clearSelectedFile();
      resetSuggestions(`${result.evidence.fileName} was saved encrypted in this draft and linked to this invoice form. Reading it with AI is optional and has not happened.`);
    } catch {
      setError("Could not upload this file. It was not saved; enter the invoice values manually or try again.");
    } finally {
      setBusy(false);
    }
  }

  function selectSavedFile(id: string) {
    const found = evidence.find((item) => item.id === id) ?? null;
    setSavedDocument(found);
    // Without this the panel would claim a link that the form never stores: the
    // saved invoice is what carries evidenceId to the server action.
    onLinkedChange?.(found?.id ?? "");
    setReview(null);
    setSelected([]);
    setConsent(false);
    setError("");
    setNotice(found ? `${found.fileName} is already saved in this draft and is now linked to this invoice form.` : "");
  }

  async function extract() {
    if (!savedDocument || busy) return;
    if (!consent) { setError("Tick the agreement below before this file is sent to an external AI service."); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await extractPraEvidenceFieldsAction(savedDocument.id);
      if (result.success === false) { setError(result.error); return; }
      const reviewed = reviewPraInvoiceSuggestions(result.extraction, direction);
      setReview(reviewed);
      // Only fields that are still empty start ticked, so applying can never
      // silently replace a value the user already typed.
      setSelected(reviewed.applicable.filter((item) => !(current[item.fieldKey] ?? "").trim()).map((item) => item.sourceKey));
    } catch {
      setError("Could not read this file. Nothing was changed; review the saved document yourself and enter the values manually.");
    } finally {
      setBusy(false);
    }
  }

  function apply() {
    if (!review || busy) return;
    const { patch, overwrites } = buildPraSuggestionPatch(review, selected, current);
    if (Object.keys(patch).length === 0) { setError("Tick at least one suggested value to copy into the form."); return; }
    if (overwrites.length > 0) {
      const listed = overwrites.slice(0, 6).map((item) => `${item.fieldLabel}: “${item.from}” → “${item.to}”`).join("\n");
      const more = overwrites.length > 6 ? `\n…and ${overwrites.length - 6} more.` : "";
      if (!window.confirm(`Replace ${overwrites.length} value(s) you already entered with the AI suggestions?\n\n${listed}${more}\n\nThese are unverified suggestions.`)) return;
    }
    setError("");
    onApplied(patch);
    setNotice(`${Object.keys(patch).length} suggested value(s) copied into the form. Nothing is saved until you save this invoice, and no tax was calculated.`);
  }

  function toggle(key: string) {
    setSelected((old) => (old.includes(key) ? old.filter((item) => item !== key) : [...old, key]));
  }

  const locked = disabled || busy;

  return (
    <section className="space-y-3 rounded-xl border bg-card p-4" aria-label="Add the invoice document">
      <div className="space-y-0.5">
        <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
          <Upload className="h-4 w-4 text-amanah" aria-hidden="true" />
          Add the invoice document (PDF, JPG or PNG)
        </p>
        <p className="text-xs text-muted-foreground">
          The file is saved encrypted in this draft by the existing PRA evidence feature and linked to the invoice you are
          entering. Reading it with AI is optional and happens only after you agree below.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={fileInputRef}
          type="file"
          accept={ACCEPT}
          disabled={locked}
          aria-label="Choose an invoice PDF or image"
          onChange={(event) => { const selectedFile = event.target.files?.[0] ?? null; setFile(selectedFile); onPendingFileChange?.(Boolean(selectedFile)); setError(""); resetSuggestions(""); }}
        />
        <Button type="button" variant="outline" size="sm" className="gap-1.5" disabled={locked || !file} onClick={() => void upload()}>
          {busy && !review ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />}
          Upload as encrypted evidence
        </Button>
        {file && <Button type="button" variant="ghost" size="sm" disabled={locked} onClick={clearSelectedFile}>Clear selected file</Button>}
        {reusable.length > 0 && (
          <select
            aria-label="Use a document already saved in this draft"
            className="h-9 rounded-lg border bg-background px-2.5 text-xs"
            disabled={locked}
            value={savedDocument?.id ?? ""}
            onChange={(event) => selectSavedFile(event.target.value)}
          >
            <option value="">Or use a saved {direction === "SALES" ? "sales" : "purchase"} document…</option>
            {reusable.map((item) => <option key={item.id} value={item.id}>{item.category} · {item.fileName}</option>)}
            {savedDocument && !reusable.some((item) => item.id === savedDocument.id) && <option value={savedDocument.id}>{savedDocument.fileName}</option>}
          </select>
        )}
      </div>

      {savedDocument && (
        <div className="space-y-2 rounded-lg border bg-muted/20 p-3">
          <p className="text-xs text-foreground">
            Saved document: <span className="font-medium">{savedDocument.fileName}</span> · {savedDocument.category} · {(savedDocument.sizeBytes / 1024).toFixed(0)} KB.
            This file is the evidence linked to this invoice entry; the link is stored when you save the form.
          </p>
          <label className="flex cursor-pointer items-start gap-2 text-xs text-foreground">
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[hsl(var(--amanah))]" checked={consent} disabled={locked} onChange={(event) => { setConsent(event.target.checked); setError(""); }} />
            <span>
              I agree that this saved file may be decrypted in server memory and sent to <strong>Google Gemini</strong>, an
              external AI service, to read the values printed on it. The file is not sent anywhere until I tick this and
              press the button. Extracted values are suggestions on this screen only.
            </span>
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" className="gap-1.5" disabled={locked || !consent} onClick={() => void extract()}>
              {busy && review === null && consent ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <FileSearch className="h-3.5 w-3.5" aria-hidden="true" />}
              {busy && review === null ? "Reading…" : "Extract visible fields (optional)"}
            </Button>
            <span className="text-[11px] text-muted-foreground">No service code, tax rate, treatment or amount owed is inferred.</span>
          </div>
        </div>
      )}

      {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive">{error}</p>}
      {notice && <p role="status" className="rounded-lg border border-amanah/30 bg-amanah/5 p-2.5 text-xs text-foreground">{notice}</p>}

      {review && (
        <div className="space-y-3 rounded-lg border bg-background p-3" aria-label="Extraction confidence review">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-foreground">Suggested document type: {review.documentType.replace(/_/g, " ")}</p>
            <span className="text-[11px] text-muted-foreground">Temporary review · not saved</span>
          </div>
          {review.cautions.map((caution) => <p key={caution} role="note" className="rounded-md border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900">{caution}</p>)}

          {review.applicable.length > 0 ? (
            <fieldset className="space-y-1.5" disabled={locked}>
              <legend className="text-xs font-medium text-muted-foreground">Copy into this invoice form — tick what you have checked against the original</legend>
              {review.applicable.map((item) => {
                const existing = (current[item.fieldKey] ?? "").trim();
                const replaces = Boolean(existing) && existing !== item.value;
                return (
                  <label key={item.sourceKey} className={cn("flex cursor-pointer items-start gap-2 rounded-md border p-2 text-xs", replaces ? "border-amber-200 bg-amber-50" : "bg-muted/10")}>
                    <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[hsl(var(--amanah))]" checked={selected.includes(item.sourceKey)} onChange={() => toggle(item.sourceKey)} />
                    <span className="min-w-0">
                      <span className="block font-medium text-foreground">{item.fieldLabel}</span>
                      <span className="block break-words">{item.value}</span>
                      <span className="block text-[11px] text-muted-foreground">{confidenceText(item.confidence)} — {item.reason}</span>
                      {replaces && <span className="block text-[11px] text-amber-900">Would replace what you entered: “{existing}”. You will be asked to confirm.</span>}
                    </span>
                  </label>
                );
              })}
            </fieldset>
          ) : (
            <p className="text-xs text-muted-foreground">No printed value could be matched to an invoice field. Enter the invoice manually.</p>
          )}

          {review.needsManual.length > 0 && (
            <div className="space-y-1 rounded-md border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900" aria-label="Suggestions that need manual entry">
              <p className="font-medium">Read, but not stored automatically — re-enter these yourself:</p>
              {review.needsManual.map((item) => <p key={item.sourceKey}><span className="font-medium">{item.label}:</span> “{item.printed}” · {item.destination}</p>)}
            </div>
          )}

          {review.notApplicable.length > 0 && (
            <div className="space-y-1 rounded-md border bg-muted/20 p-2 text-xs text-muted-foreground" aria-label="Suggestions that belong to another record">
              <p className="font-medium text-foreground">Read, but they belong to another PRA record:</p>
              {review.notApplicable.map((item) => <p key={item.sourceKey}><span className="font-medium text-foreground">{item.label}:</span> “{item.printed}” · {item.destination}</p>)}
            </div>
          )}

          <p className="border-t pt-2 text-xs text-amber-900">{review.notice} Model confidence is not proof.</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" className="gap-1.5" disabled={locked || review.applicable.length === 0} onClick={apply}>
              Apply ticked suggestions to the form
            </Button>
            <Button type="button" variant="ghost" size="sm" disabled={locked} onClick={() => { setReview(null); setSelected([]); setNotice(""); }}>
              Dismiss suggestions
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
