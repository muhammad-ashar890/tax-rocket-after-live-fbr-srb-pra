"use client";

import { useState } from "react";
import { FileSearch, Loader2 } from "lucide-react";
import { extractSrbInvoiceFieldsAction } from "@/app/actions/sales-tax-srb";
import type { SrbInvoiceExtractKind, SrbInvoiceExtractResult } from "@/lib/sales-tax/srb/invoice-extract";
import { Button } from "@/components/ui/button";

type Props = { filingId: string; kind: SrbInvoiceExtractKind; onExtract: (result: SrbInvoiceExtractResult) => void };
const LABELS: Record<keyof SrbInvoiceExtractResult["fields"], string> = {
  docType: "Document type", docNo: "Document number", docDate: "Document date",
  counterpartyName: "Customer / supplier name", counterpartyRegistrationNo: "Customer / supplier registration number",
  valueExclTax: "Value excluding tax", salesTax: "Sales tax shown", taxWithheld: "Withholding shown",
};

export function SrbInvoiceExtractor({ filingId, kind, onExtract }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [extraction, setExtraction] = useState<SrbInvoiceExtractResult | null>(null);

  async function extract() {
    if (!file) { setNotice("Choose a PDF, JPG or PNG invoice first."); return; }
    setBusy(true); setNotice(""); setExtraction(null);
    try {
      const form = new FormData();
      form.set("filingId", filingId); form.set("kind", kind); form.set("file", file);
      const result = await extractSrbInvoiceFieldsAction(form);
      if (!result.success) { setNotice(result.error); return; }
      setExtraction(result.extraction);
      onExtract(result.extraction);
      setNotice(result.message);
    } catch {
      setNotice("Could not extract fields. The file was not saved; enter the invoice values manually.");
    } finally { setBusy(false); }
  }

  return <section className="space-y-2 rounded-lg border bg-muted/20 p-3" aria-label="Prefill from invoice document">
    <div className="flex items-center gap-2 text-sm font-medium"><FileSearch className="h-4 w-4" aria-hidden="true" />Fill from invoice document</div>
    <p className="text-xs text-muted-foreground">The selected file is sent to Google Gemini, an external AI service, to read visible fields. TaxRocket does not save the file. Review every value against the original. No CPC, rate or tax treatment is inferred, and nothing is saved until you review and save this form.</p>
    <div className="flex flex-wrap items-center gap-2">
      <input type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={(event) => { setFile(event.target.files?.[0] ?? null); setExtraction(null); setNotice(""); }} aria-label="Choose an invoice PDF or image" />
      <Button type="button" variant="outline" size="sm" disabled={busy || !file} onClick={() => void extract()}>
        {busy ? <><Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />Reading…</> : "Prefill fields"}
      </Button>
    </div>
    {notice && <p role="status" className="text-xs text-muted-foreground">{notice}</p>}
    {extraction && <div className="grid gap-x-4 gap-y-1 rounded-md border bg-background p-2 text-xs sm:grid-cols-2" aria-label="Extraction confidence review">
      {Object.keys(extraction.fields).map((key) => {
        const field = key as keyof typeof extraction.fields;
        const value = extraction.fields[field];
        if (value == null) return null;
        const score = extraction.confidence[field];
        return <p key={field}><span className="font-medium">{LABELS[field]}:</span> {value} · {score == null ? "confidence unavailable" : `${Math.round(score * 100)}% model estimate`}{extraction.reasons[field] ? ` — ${extraction.reasons[field]}` : ""}</p>;
      })}
      <p className="sm:col-span-2 text-muted-foreground">Model confidence is not a guarantee. Fields the model leaves blank are not extracted; any existing form values or defaults remain unchanged. Check especially the date and document type, then verify party, amounts and tax fields before saving.</p>
    </div>}
  </section>;
}
