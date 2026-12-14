"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CalendarDays,
  Check,
  CircleAlert,
  ClipboardCheck,
  ExternalLink,
  FileSearch,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Link2,
  LoaderCircle,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from "lucide-react";

import {
  deletePraBankStatementAction,
  deletePraPreparationDraftAction,
  deletePraPreparationEvidenceAction,
  extractPraEvidenceFieldsAction,
  getPraPreparationDraftAction,
  getPraPreparationDraftsAction,
  importPraBankStatementAction,
  linkPraEvidenceToBankRowAction,
  savePraBankTransactionReviewAction,
  savePraPreparationDraftAction,
  unlinkPraEvidenceFromBankRowAction,
  uploadPraPreparationEvidenceAction,
} from "@/app/actions/sales-tax-pra-preparation";
import { Button } from "@/components/ui/button";
import { PraManualWorkpapers } from "@/components/tax/sales-tax/pra/pra-manual-workpapers";
import { PraScenarioTools } from "@/components/tax/sales-tax/pra/pra-scenario-tools";
import { PraWorkpaperSummary } from "@/components/tax/sales-tax/pra/pra-workpaper-summary";
import { PraManualHandoff } from "@/components/tax/sales-tax/pra/pra-manual-handoff";
import { PraManualCalculation } from "@/components/tax/sales-tax/pra/pra-manual-calculation";
import { PraCapitalLedger } from "@/components/tax/sales-tax/pra/pra-capital-ledger";
import { PraDraftCalculation } from "@/components/tax/sales-tax/pra/pra-draft-calculation";
import { PraResearchGuidance } from "@/components/tax/sales-tax/pra/pra-research-guidance";
import {
  PRA_BANK_REVIEW_CATEGORIES,
  type PraBankReviewCategory,
} from "@/lib/sales-tax/pra/local-bank-csv";
import { PRA_PREPARATION_NOTICE } from "@/lib/sales-tax/pra/rollout";
import type { PraEvidenceExtraction } from "@/lib/sales-tax/pra/evidence-extract";
import type {
  PraEvidenceCategory,
  PraPreparationBankStatementInfo,
  PraPreparationBankTransactionInfo,
  PraPreparationDraftDetails,
  PraPreparationDraftInfo,
  PraPreparationEvidenceInfo,
  PraPreparationEvidenceLinkInfo,
} from "@/lib/sales-tax/pra/types";

const BANK_ROWS_PER_PAGE = 100;

type PraSetup = {
  businessName: string;
  registrationNo: string;
  branchBusinessId: string;
  serviceDescription: string;
  periodStart: string;
  periodEnd: string;
};

type WorkspaceBankRow = {
  id: string;
  sourceRow: number;
  date: string;
  description: string;
  debit: string;
  credit: string;
  category: PraBankReviewCategory;
  reviewNote: string | null;
  reviewedAt: string | null;
  statementId: string;
  statementFileName: string;
  evidenceLinks: PraPreparationEvidenceLinkInfo[];
};

const EVIDENCE_KINDS: { value: PraEvidenceCategory; label: string; accept: string }[] = [
  { value: "SALES", label: "Sales/service invoices or export", accept: ".pdf,.jpg,.jpeg,.png" },
  { value: "PURCHASES", label: "Purchase/expense invoices or export", accept: ".pdf,.jpg,.jpeg,.png" },
  { value: "WITHHOLDING", label: "Withholding certificate / STWH evidence", accept: ".pdf,.jpg,.jpeg,.png" },
  { value: "TAX_PAYMENT", label: "Tax payment proof / CPR / PSID", accept: ".pdf,.jpg,.jpeg,.png" },
  { value: "REFUND", label: "Refund, reversal or correction support", accept: ".pdf,.jpg,.jpeg,.png" },
  { value: "OTHER", label: "Other supporting evidence", accept: ".pdf,.jpg,.jpeg,.png" },
];

const EMPTY_SETUP: PraSetup = {
  businessName: "",
  registrationNo: "",
  branchBusinessId: "",
  serviceDescription: "",
  periodStart: "",
  periodEnd: "",
};

function formatBytes(size: number): string {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(0)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function displayValue(value: string | null | undefined): string {
  return value?.trim() || "Not entered";
}

function isSetupComplete(setup: PraSetup): boolean {
  return Boolean(
    setup.businessName.trim() &&
      setup.registrationNo.trim() &&
      setup.periodStart &&
      setup.periodEnd &&
      setup.periodStart <= setup.periodEnd,
  );
}

function validBankCategory(value: string): PraBankReviewCategory {
  return PRA_BANK_REVIEW_CATEGORIES.some((item) => item.value === value)
    ? (value as PraBankReviewCategory)
    : "UNREVIEWED";
}

function rowsFromStatements(
  statements: PraPreparationBankStatementInfo[],
): WorkspaceBankRow[] {
  return statements.flatMap((statement) =>
    statement.transactions.map((transaction) => ({
      id: transaction.id,
      sourceRow: transaction.sourceRow,
      date: transaction.dateText ?? "",
      description: transaction.description,
      debit: transaction.debitText ?? "",
      credit: transaction.creditText ?? "",
      category: validBankCategory(transaction.category),
      reviewNote: transaction.reviewNote,
      reviewedAt: transaction.reviewedAt,
      statementId: statement.id,
      statementFileName: statement.fileName,
      evidenceLinks: transaction.evidenceLinks ?? [],
    })),
  );
}

function setupFromDraft(draft: PraPreparationDraftDetails): PraSetup {
  return {
    businessName: draft.businessName,
    registrationNo: draft.registrationNo,
    branchBusinessId: draft.branchBusinessId ?? "",
    serviceDescription: draft.serviceDescription ?? "",
    periodStart: draft.periodStart,
    periodEnd: draft.periodEnd,
  };
}

export function PraPreparationWorkspace({ todayIso, initialBusiness, initialDraftId, embedded = false, onDirtyChange, onBusyChange, onEvidenceChange }: { todayIso: string; initialBusiness?: { businessName: string; registrationNo: string }; initialDraftId?: string; embedded?: boolean; onDirtyChange?: (dirty: boolean) => void; onBusyChange?: (busy: boolean) => void; onEvidenceChange?: (items: PraPreparationEvidenceInfo[]) => void }) {
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [draftId, setDraftId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<PraPreparationDraftInfo[]>([]);
  const [draftsLoading, setDraftsLoading] = useState(true);
  const [nextDraftOffset, setNextDraftOffset] = useState<number | null>(null);
  const [draftsError, setDraftsError] = useState<string | null>(null);
  const [openingDraftId, setOpeningDraftId] = useState<string | null>(null);
  const [setup, setSetup] = useState<PraSetup>(() => ({ ...EMPTY_SETUP, ...initialBusiness }));
  const openedInitialDraft = useRef<string | null>(null);
  const [statements, setStatements] = useState<PraPreparationBankStatementInfo[]>([]);
  const [bankRows, setBankRows] = useState<WorkspaceBankRow[]>([]);
  const [evidence, setEvidence] = useState<PraPreparationEvidenceInfo[]>([]);
  const [evidenceExtractions, setEvidenceExtractions] = useState<Record<string, PraEvidenceExtraction>>({});
  const [evidenceExtractionErrors, setEvidenceExtractionErrors] = useState<Record<string, string>>({});
  const [extractingEvidenceId, setExtractingEvidenceId] = useState<string | null>(null);
  const [bankPage, setBankPage] = useState(0);
  const [bankWarnings, setBankWarnings] = useState<string[]>([]);
  const [bankError, setBankError] = useState<string | null>(null);
  const [evidenceError, setEvidenceError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [savingSetup, setSavingSetup] = useState(false);
  const [importingBank, setImportingBank] = useState(false);
  const [uploadingEvidence, setUploadingEvidence] = useState(false);
  const [savingBankRowId, setSavingBankRowId] = useState<string | null>(null);
  const [linkingBankRowId, setLinkingBankRowId] = useState<string | null>(null);
  const [selectedEvidenceByRow, setSelectedEvidenceByRow] = useState<Record<string, string>>({});
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [embeddedWorkpaperDirty, setEmbeddedWorkpaperDirty] = useState(false);
  const [embeddedWorkpaperBusy, setEmbeddedWorkpaperBusy] = useState(false);

  const setupComplete = isSetupComplete(setup);
  const unreviewedCount = useMemo(
    () => bankRows.filter((row) => row.category === "UNREVIEWED").length,
    [bankRows],
  );
  const bankPageCount = Math.max(1, Math.ceil(bankRows.length / BANK_ROWS_PER_PAGE));
  const visibleBankRows = useMemo(
    () => bankRows.slice(bankPage * BANK_ROWS_PER_PAGE, (bankPage + 1) * BANK_ROWS_PER_PAGE),
    [bankPage, bankRows],
  );
  const reviewableSteps = ["Business & period", "Invoices & evidence", "Preparation summary"];

  const refreshDrafts = useCallback(async () => {
    setDraftsLoading(true);
    try {
      const result = await getPraPreparationDraftsAction();
      if (result.success === false) {
        setDraftsError(result.error);
        return;
      }
      setDrafts(result.drafts);
      setNextDraftOffset(result.nextOffset ?? null);
      setDraftsError(null);
    } catch {
      setDraftsError("Could not load saved preparation drafts.");
    } finally {
      setDraftsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshDrafts();
  }, [refreshDrafts]);

  async function loadOlderDrafts() {
    if (draftsLoading || nextDraftOffset === null) return;
    setDraftsLoading(true);
    try {
      const result = await getPraPreparationDraftsAction(nextDraftOffset);
      if (result.success === false) { setDraftsError(result.error); return; }
      setDrafts((current) => [...current, ...result.drafts.filter((item) => !current.some((existing) => existing.id === item.id))]);
      setNextDraftOffset(result.nextOffset ?? null);
      setDraftsError(null);
    } catch { setDraftsError("Could not load older preparation drafts."); }
    finally { setDraftsLoading(false); }
  }

  function resetCurrentDraft() {
    setDraftId(null);
    setSetup(EMPTY_SETUP);
    setStatements([]);
    setBankRows([]);
    setEvidence([]);
    setEvidenceExtractions({});
    setEvidenceExtractionErrors({});
    setBankPage(0);
    setBankWarnings([]);
    setBankError(null);
    setEvidenceError(null);
    setSelectedEvidenceByRow({});
    setStep(0);
  }

  async function startNewDraft() {
    if (draftId && !window.confirm("Start a new preparation draft? The current saved draft will remain in your account.")) return;
    resetCurrentDraft();
    setError(null);
    setMessage("New unsaved preparation draft. Save the business and working period before adding evidence.");
  }

  async function openSavedDraft(id: string) {
    if (!id) {
      await startNewDraft();
      return;
    }
    setOpeningDraftId(id);
    setError(null);
    setMessage(null);
    try {
      const result = await getPraPreparationDraftAction(id);
      if (result.success === false) {
        setError(result.error);
        return;
      }
      const draft = result.draft;
      setDraftId(draft.id);
      setSetup(setupFromDraft(draft));
      setStatements(draft.statements);
      setBankRows(rowsFromStatements(draft.statements));
      setEvidence(draft.evidence);
      setEvidenceExtractions({});
      setEvidenceExtractionErrors({});
      setBankPage(0);
      setBankWarnings(draft.statements.flatMap((statement) => statement.warnings ?? []));
      setBankError(null);
      setEvidenceError(null);
      setSelectedEvidenceByRow({});
      setStep(0);
      setMessage("Saved preparation draft opened. These records are not a tax return and are not filed.");
    } catch {
      setError("Could not open this saved preparation draft.");
    } finally {
      setOpeningDraftId(null);
    }
  }

  useEffect(() => {
    if (!initialDraftId || openedInitialDraft.current === initialDraftId) return;
    openedInitialDraft.current = initialDraftId;
    void openSavedDraft(initialDraftId);
    // The initial ID is applied once; the action itself enforces draft ownership.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialDraftId]);

  function updateSetup(field: keyof PraSetup, value: string) {
    setSetup((current) => ({ ...current, [field]: value }));

    setMessage(null);
  }

  async function saveSetupAndContinue() {
    setError(null);
    setMessage(null);
    if (!setupComplete) {
      setError("Enter the business name, PRA registration number and valid working-period dates first.");
      return;
    }
    setSavingSetup(true);
    try {
      const result = await savePraPreparationDraftAction({
        draftId,
        ...setup,
      });
      if (result.success === false) {
        setError(result.error);
        return;
      }
      setDraftId(result.draftId);
      setStep(1);
      setMessage("Business and working-period details saved to your account. No PRA rules or due dates were applied.");
      await refreshDrafts();
    } catch {
      setError("Could not save this preparation draft.");
    } finally {
      setSavingSetup(false);
    }
  }

  function goToStep(next: 0 | 1 | 2) {
    if (next > 0 && !setupComplete) {
      setStep(0);
      setError("Complete the business and working-period fields first.");
      return;
    }
    if (next > 0 && !draftId) {
      setStep(0);
      setError("Save the preparation setup before adding evidence or bank statements.");
      return;
    }
    setStep(next);
    setError(null);
    setMessage(null);
  }

  async function handleEvidenceSelection(
    category: PraEvidenceCategory,
    event: ChangeEvent<HTMLInputElement>,
  ) {
    const input = event.currentTarget;
    const files = Array.from(input.files ?? []);
    input.value = "";
    if (!files.length) return;
    if (!draftId) {
      setEvidenceError("Save the business and period first; evidence is linked to a saved preparation draft.");
      return;
    }

    setUploadingEvidence(true);
    setEvidenceError(null);
    setMessage(null);
    const failures: string[] = [];
    let added = 0;
    for (const file of files.slice(0, 40)) {
      const formData = new FormData();
      formData.set("draftId", draftId);
      formData.set("category", category);
      formData.set("file", file);
      try {
        const result = await uploadPraPreparationEvidenceAction(formData);
        if (result.success === false) {
          failures.push(`${file.name}: ${result.error}`);
          continue;
        }
        setEvidence((current) => current.some((item) => item.id === result.evidence.id)
          ? current
          : [...current, result.evidence]);
        added += 1;
      } catch {
        failures.push(`${file.name}: could not upload the file securely.`);
      }
    }
    if (files.length > 40) failures.push("Select up to 40 files at a time.");
    if (added > 0) {
      setMessage(`${added} supporting file(s) encrypted and saved. The file signatures were checked; the contents were not scanned or treated as proof of tax eligibility.`);
      await refreshDrafts();
    }
    if (failures.length) setEvidenceError(failures.slice(0, 6).join(" "));
    setUploadingEvidence(false);
  }

  async function extractEvidenceFields(item: PraPreparationEvidenceInfo) {
    setExtractingEvidenceId(item.id);
    setEvidenceExtractionErrors((current) => ({ ...current, [item.id]: "" }));
    try {
      const result = await extractPraEvidenceFieldsAction(item.id);
      if (result.success === false) {
        setEvidenceExtractionErrors((current) => ({ ...current, [item.id]: result.error }));
        return;
      }
      setEvidenceExtractions((current) => ({ ...current, [item.id]: result.extraction }));
    } catch {
      setEvidenceExtractionErrors((current) => ({ ...current, [item.id]: "Could not extract fields. Review the saved document manually." }));
    } finally {
      setExtractingEvidenceId(null);
    }
  }

  async function handleBankCsv(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    setBankError(null);
    setBankWarnings([]);
    if (!file) return;
    if (!draftId) {
      setBankError("Save the business and period first; bank rows are stored under a preparation draft.");
      return;
    }
    if (!file.name.toLowerCase().endsWith(".csv") || file.size > 2 * 1024 * 1024 || file.size === 0) {
      setBankError("Choose a non-empty UTF-8 CSV up to 2 MiB. The CSV needs Date, Description and at least one Debit or Credit column.");
      return;
    }

    setImportingBank(true);
    try {
      const formData = new FormData();
      formData.set("draftId", draftId);
      formData.set("file", file);
      const result = await importPraBankStatementAction(formData);
      if (result.success === false) {
        setBankError(result.error);
        return;
      }
      const statement = result.statement;
      setStatements((current) => [...current, statement]);
      setBankRows((current) => [...current, ...rowsFromStatements([statement])]);
      setBankPage(0);
      setBankWarnings(result.warnings);
      setMessage(`Saved ${statement.rowCount} source row(s) from ${statement.fileName}. The original CSV bytes were not retained; no totals or tax conclusions were calculated.`);
      await refreshDrafts();
    } catch {
      setBankError("Could not import this CSV. Check its columns and try again.");
    } finally {
      setImportingBank(false);
    }
  }

  async function saveBankCategory(row: WorkspaceBankRow, category: PraBankReviewCategory) {
    if (!draftId || savingBankRowId) return;
    setSavingBankRowId(row.id);
    setBankError(null);
    try {
      const result = await savePraBankTransactionReviewAction({
        draftId,
        transactionId: row.id,
        category,
        note: row.reviewNote,
      });
      if (result.success === false) {
        setBankError(result.error);
      } else {
        setBankRows((current) => current.map((item) => item.id === row.id
          ? { ...item, category, reviewedAt: category === "UNREVIEWED" ? null : new Date().toISOString() }
          : item));
        setMessage("Manual bank-row label saved. It does not determine taxable turnover, payment compliance or tax credit.");
        void refreshDrafts();
      }
    } catch {
      setBankError("Could not save the bank-row label. Refresh the draft and try again.");
    } finally {
      setSavingBankRowId(null);
    }
  }

  async function linkEvidence(row: WorkspaceBankRow, evidenceId: string) {
    if (!draftId || !evidenceId || linkingBankRowId) return;
    const selected = evidence.find((item) => item.id === evidenceId);
    if (!selected) return;
    setLinkingBankRowId(row.id);
    setBankError(null);
    try {
      const result = await linkPraEvidenceToBankRowAction({
        draftId,
        transactionId: row.id,
        evidenceId,
      });
      if (result.success === false) {
        setBankError(result.error);
      } else {
        const link: PraPreparationEvidenceLinkInfo = {
          id: result.linkId,
          note: null,
          evidence: selected,
        };
        setBankRows((current) => current.map((item) => item.id === row.id
          ? { ...item, evidenceLinks: [...item.evidenceLinks, link] }
          : item));
        setMessage("Evidence linked as a user-created reference only; this is not an invoice match or proof of payment.");
        void refreshDrafts();
      }
    } catch {
      setBankError("Could not link this evidence file. Refresh the draft and try again.");
    } finally {
      setSelectedEvidenceByRow((current) => ({ ...current, [row.id]: "" }));
      setLinkingBankRowId(null);
    }
  }

  async function unlinkEvidence(rowId: string, linkId: string) {
    if (!draftId || linkingBankRowId) return;
    setLinkingBankRowId(rowId);
    setBankError(null);
    try {
      const result = await unlinkPraEvidenceFromBankRowAction(draftId, linkId);
      if (result.success === false) {
        setBankError(result.error);
      } else {
        setBankRows((current) => current.map((row) => row.id === rowId
          ? { ...row, evidenceLinks: row.evidenceLinks.filter((link) => link.id !== linkId) }
          : row));
        void refreshDrafts();
      }
    } catch {
      setBankError("Could not remove this evidence link. Refresh the draft and try again.");
    } finally {
      setLinkingBankRowId(null);
    }
  }

  async function deleteEvidence(item: PraPreparationEvidenceInfo) {
    if (!draftId || deletingId) return;
    if (!window.confirm(`Remove ${item.fileName}? Linked references to this evidence will also be removed.`)) return;
    setDeletingId(item.id);
    setEvidenceError(null);
    try {
      const result = await deletePraPreparationEvidenceAction(draftId, item.id);
      if (result.success === false) {
        setEvidenceError(result.error);
      } else {
        setEvidence((current) => current.filter((entry) => entry.id !== item.id));
        setBankRows((current) => current.map((row) => ({
          ...row,
          evidenceLinks: row.evidenceLinks.filter((link) => link.evidence.id !== item.id),
        })));
        setMessage("Encrypted evidence file removed from this preparation draft.");
        void refreshDrafts();
      }
    } catch {
      setEvidenceError("Could not remove this evidence file. Refresh the draft and try again.");
    } finally {
      setDeletingId(null);
    }
  }

  async function deleteStatement(statement: PraPreparationBankStatementInfo) {
    if (!draftId || deletingId) return;
    if (!window.confirm(`Remove ${statement.fileName} and its saved bank rows and labels? Encrypted evidence files remain in this draft but their links to these rows will be removed.`)) return;
    setDeletingId(statement.id);
    setBankError(null);
    try {
      const result = await deletePraBankStatementAction(draftId, statement.id);
      if (result.success === false) {
        setBankError(result.error);
      } else {
        setStatements((current) => current.filter((item) => item.id !== statement.id));
        setBankRows((current) => current.filter((row) => row.statementId !== statement.id));
        setMessage("Statement and its bank rows removed from this draft.");
        void refreshDrafts();
      }
    } catch {
      setBankError("Could not remove this statement. Refresh the draft and try again.");
    } finally {
      setDeletingId(null);
    }
  }

  async function clearWorkspace() {
    if (!window.confirm(draftId
      ? "Delete this saved PRA preparation draft, its bank rows and encrypted evidence? This cannot be undone."
      : "Clear the unsaved setup from this page?")) return;
    if (draftId) {
      setDeletingId(draftId);
      try {
        const result = await deletePraPreparationDraftAction(draftId);
        if (result.success === false) {
          setError(result.error);
          return;
        }
        await refreshDrafts();
      } catch {
        setError("Could not delete this preparation draft. Try again.");
        return;
      } finally {
        setDeletingId(null);
      }
    }
    resetCurrentDraft();
    setError(null);
    setMessage("Preparation workspace cleared. No PRA return was filed or changed.");
  }

  const embeddedBusy = embeddedWorkpaperBusy || Boolean(uploadingEvidence || importingBank || savingBankRowId || linkingBankRowId || deletingId || extractingEvidenceId || openingDraftId);
  useEffect(() => { if (embedded) onDirtyChange?.(embeddedWorkpaperDirty); }, [embedded, embeddedWorkpaperDirty, onDirtyChange]);
  useEffect(() => { if (embedded) onBusyChange?.(embeddedBusy); }, [embedded, embeddedBusy, onBusyChange]);
  useEffect(() => { if (embedded) onEvidenceChange?.(evidence); }, [embedded, evidence, onEvidenceChange]);
  const evidencePanel = (
              <section className="mt-6 space-y-6" aria-labelledby="pra-evidence-heading">
                <div>
                  <div className="flex items-center gap-2"><FileText className="h-5 w-5 text-emerald-800" aria-hidden="true" /><h2 id="pra-evidence-heading" className="text-lg font-semibold">Invoices, annexures and evidence</h2></div>
                  <p className="mt-1 text-sm text-muted-foreground">Supporting evidence is encrypted before database storage. Bank CSV bytes are parsed server-side and discarded; only raw source cells and manual review labels persist.</p>
                </div>

                <div className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-950">
                  <div className="flex items-start gap-2"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /><p><strong>Secure storage and AI choice:</strong> evidence files are encrypted at rest. AI extraction is optional: only when you click “Extract visible fields” is that saved file decrypted in server memory and sent to Google Gemini. Extracted suggestions stay on this screen and are not saved. Do not use extraction unless you agree to that transfer. Review every value against the original; no service code, tax rate, eligibility or tax payable is determined.</p></div>
                </div>

                {draftId && <PraManualWorkpapers key={draftId} draftId={draftId} evidence={evidence} onChanged={() => {}} onDirtyChange={embedded ? setEmbeddedWorkpaperDirty : undefined} onBusyChange={embedded ? setEmbeddedWorkpaperBusy : undefined} nonInvoiceOnly={embedded} />}

                <div className="grid gap-3 sm:grid-cols-2">
                  {EVIDENCE_KINDS.map((kind) => (
                    <div key={kind.value} className="flex items-center justify-between gap-3 rounded-xl border p-3">
                      <div className="min-w-0"><p className="text-sm font-medium">{kind.label}</p><p className="mt-0.5 text-xs text-muted-foreground">Encrypted at rest · 4 MiB each · 40 MiB per draft</p></div>
                      <label className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold ${uploadingEvidence ? "cursor-wait opacity-60" : "cursor-pointer hover:bg-muted/50"}`}>
                        {uploadingEvidence ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Upload className="h-3.5 w-3.5" aria-hidden="true" />}
                        Select
                        <input type="file" className="sr-only" accept={kind.accept} multiple disabled={!draftId || uploadingEvidence} onChange={(event) => void handleEvidenceSelection(kind.value, event)} />
                      </label>
                    </div>
                  ))}
                </div>
                {!draftId && <p className="text-sm text-amber-800">Save the business and working period in Step 1 before adding evidence.</p>}
                {evidenceError && <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">{evidenceError}</p>}

                {evidence.length > 0 && (
                  <div className="space-y-2" aria-label="Saved evidence">
                    <h3 className="text-sm font-semibold">Saved supporting evidence ({evidence.length})</h3>
                    <ul className="divide-y rounded-xl border">
                      {evidence.map((item) => {
                        const extraction = evidenceExtractions[item.id];
                        return (
                          <li key={item.id} className="space-y-3 px-3 py-3 text-sm">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <div className="min-w-0"><p className="truncate font-medium">{item.fileName}</p><p className="text-xs text-muted-foreground">{EVIDENCE_KINDS.find((kind) => kind.value === item.category)?.label ?? item.category} · {formatBytes(item.sizeBytes)} · encrypted</p></div>
                              <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                                <Button type="button" size="sm" variant="outline" className="gap-1.5" disabled={Boolean(extractingEvidenceId || deletingId)} onClick={() => void extractEvidenceFields(item)}>
                                  {extractingEvidenceId === item.id ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <FileSearch className="h-3.5 w-3.5" aria-hidden="true" />}
                                  {extractingEvidenceId === item.id ? "Reading…" : "Extract visible fields"}
                                </Button>
                                <a href={item.downloadUrl} className="rounded-md border px-2.5 py-1.5 text-xs font-medium hover:bg-muted/50" download>Download</a>
                                <button type="button" className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50" disabled={Boolean(deletingId)} aria-label={`Remove ${item.fileName}`} onClick={() => void deleteEvidence(item)}>
                                  {deletingId === item.id ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <X className="h-4 w-4" aria-hidden="true" />}
                                </button>
                              </div>
                            </div>
                            {evidenceExtractionErrors[item.id] && <p className="rounded-md border border-red-200 bg-red-50 p-2 text-xs text-red-800" role="alert">{evidenceExtractionErrors[item.id]}</p>}
                            {extraction && (
                              <div className="space-y-2 rounded-lg border bg-muted/20 p-3" aria-label={`Extracted review suggestions for ${item.fileName}`}>
                                <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-semibold">Suggested document type: {extraction.documentType.replace(/_/g, " ")}</p><span className="text-[11px] text-muted-foreground">Temporary review · not saved</span></div>
                                {extraction.fields.length > 0 ? (
                                  <dl className="grid gap-x-5 gap-y-2 sm:grid-cols-2">
                                    {extraction.fields.map((field) => <div key={field.key} className="min-w-0"><dt className="text-xs font-medium text-muted-foreground">{field.label}</dt><dd className="break-words">{field.value}<span className="ml-1 text-[11px] text-muted-foreground">{field.confidence == null ? "· confidence unavailable" : `· ${Math.round(field.confidence * 100)}% model estimate`}</span><p className="text-[11px] text-muted-foreground">{field.reason}</p></dd></div>)}
                                  </dl>
                                ) : <p className="text-xs text-muted-foreground">No readable fields were returned. Compare the original manually.</p>}
                                <p className="border-t pt-2 text-xs text-amber-900">{extraction.notice} Model confidence is not proof.</p>
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}

                <div className="rounded-xl border bg-white p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex items-start gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-900"><FileSpreadsheet className="h-4 w-4" aria-hidden="true" /></span><div><h3 className="font-semibold">Bank statement CSV</h3><p className="mt-1 max-w-2xl text-sm text-muted-foreground">The server reads a UTF-8 CSV, stores the source cells and review labels, and discards the original file bytes. Each row starts unreviewed; the values are never summed.</p></div></div>
                    <label className={`inline-flex shrink-0 items-center gap-2 rounded-lg bg-emerald-900 px-3.5 py-2.5 text-sm font-semibold text-white ${importingBank ? "cursor-wait opacity-60" : "cursor-pointer hover:bg-emerald-800"}`}>
                      {importingBank ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Upload className="h-4 w-4" aria-hidden="true" />}
                      Import CSV
                      <input type="file" className="sr-only" accept=".csv,text/csv" disabled={!draftId || importingBank} onChange={(event) => void handleBankCsv(event)} />
                    </label>
                  </div>
                  {bankError && <p className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">{bankError}</p>}
                  {bankWarnings.length > 0 && <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950"><p className="font-semibold">Check the imported statement rows</p><ul className="mt-1 list-disc pl-5">{bankWarnings.slice(0, 8).map((warning) => <li key={warning}>{warning}</li>)}</ul>{bankWarnings.length > 8 && <p className="mt-1">And {bankWarnings.length - 8} more warning(s).</p>}</div>}

                  {statements.length > 0 && <div className="mt-4 space-y-2"><h4 className="text-sm font-semibold">Imported statements ({statements.length})</h4>{statements.map((statement) => <div key={statement.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm"><div className="min-w-0"><p className="truncate font-medium">{statement.fileName}</p><p className="text-xs text-muted-foreground">{statement.rowCount} stored row(s) · imported {new Date(statement.createdAt).toLocaleString()}</p></div><Button type="button" size="sm" variant="outline" className="gap-1.5 text-red-700" disabled={Boolean(deletingId)} onClick={() => void deleteStatement(statement)}>{deletingId === statement.id ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}Remove</Button></div>)}</div>}

                  {bankRows.length > 0 && (
                    <div className="mt-4 overflow-x-auto rounded-lg border">
                      <table className="min-w-[1120px] w-full text-left text-sm">
                        <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground"><tr><th className="min-w-[150px] px-3 py-2.5 font-semibold">Statement</th><th className="px-3 py-2.5 font-semibold">Date</th><th className="px-3 py-2.5 font-semibold">Description</th><th className="px-3 py-2.5 text-right font-semibold">Debit · raw</th><th className="px-3 py-2.5 text-right font-semibold">Credit · raw</th><th className="min-w-[220px] px-3 py-2.5 font-semibold">Your review label</th><th className="min-w-[240px] px-3 py-2.5 font-semibold">Related evidence</th></tr></thead>
                        <tbody className="divide-y">
                          {visibleBankRows.map((row) => (
                            <tr key={row.id} className="align-top">
                              <td className="max-w-[180px] truncate px-3 py-2.5 text-xs" title={row.statementFileName}>{row.statementFileName}</td>
                              <td className="whitespace-nowrap px-3 py-2.5 text-xs">{row.date || <span className="text-amber-800">Missing</span>}</td>
                              <td className="max-w-[260px] px-3 py-2.5 text-xs">{row.description}</td>
                              <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-xs">{row.debit || "—"}</td>
                              <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-xs">{row.credit || "—"}</td>
                              <td className="px-3 py-2">
                                <select className="h-9 w-full rounded-md border bg-background px-2 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring" value={row.category} disabled={savingBankRowId === row.id || Boolean(savingBankRowId)} onChange={(event) => void saveBankCategory(row, event.target.value as PraBankReviewCategory)} aria-label={`Review label for ${row.description}`}>
                                  {PRA_BANK_REVIEW_CATEGORIES.map((category) => <option key={category.value} value={category.value}>{category.label}</option>)}
                                </select>
                                <p className="mt-1 text-[11px] text-muted-foreground">{row.category === "UNREVIEWED" ? "Needs manual review" : "User label saved"}</p>
                              </td>
                              <td className="px-3 py-2">
                                <div className="space-y-1.5">
                                  {row.evidenceLinks.map((link) => <div key={link.id} className="flex items-center justify-between gap-1 rounded border bg-muted/20 px-2 py-1 text-[11px]"><a href={link.evidence.downloadUrl} className="min-w-0 truncate underline" download title={link.evidence.fileName}>{link.evidence.fileName}</a><button type="button" className="shrink-0 rounded p-1 text-muted-foreground hover:bg-muted" disabled={linkingBankRowId === row.id} aria-label={`Unlink ${link.evidence.fileName}`} onClick={() => void unlinkEvidence(row.id, link.id)}><X className="h-3 w-3" aria-hidden="true" /></button></div>)}
                                  {evidence.length > 0 && <select className="h-8 w-full rounded-md border bg-background px-2 text-xs" value={selectedEvidenceByRow[row.id] ?? ""} disabled={linkingBankRowId === row.id || Boolean(linkingBankRowId)} aria-label={`Link supporting evidence to ${row.description}`} onChange={(event) => { const evidenceId = event.target.value; setSelectedEvidenceByRow((current) => ({ ...current, [row.id]: evidenceId })); if (evidenceId) void linkEvidence(row, evidenceId); }}><option value="">Link related evidence…</option>{evidence.filter((item) => !row.evidenceLinks.some((link) => link.evidence.id === item.id)).map((item) => <option key={item.id} value={item.id}>{item.fileName}</option>)}</select>}
                                  {evidence.length === 0 && <span className="text-[11px] text-muted-foreground">No evidence saved</span>}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {bankPageCount > 1 && <div className="flex flex-wrap items-center justify-between gap-2 border-t bg-muted/30 px-3 py-2"><p className="text-xs text-muted-foreground">Rows {bankPage * BANK_ROWS_PER_PAGE + 1}–{Math.min((bankPage + 1) * BANK_ROWS_PER_PAGE, bankRows.length)} of {bankRows.length}</p><div className="flex gap-2"><Button type="button" size="sm" variant="outline" disabled={bankPage === 0} onClick={() => setBankPage((page) => Math.max(0, page - 1))}>Previous</Button><Button type="button" size="sm" variant="outline" disabled={bankPage + 1 >= bankPageCount} onClick={() => setBankPage((page) => Math.min(bankPageCount - 1, page + 1))}>Next</Button></div></div>}
                    </div>
                  )}
                  {bankRows.length > 0 && <p className="mt-2 text-xs text-muted-foreground">Debit/credit strings are shown as provided. This workbench does not parse them into numeric amounts, sum turnover, verify transfers or determine whether a payment qualifies under any sales-tax rule.</p>}
                  {bankRows.length === 0 && statements.length === 0 && <p className="mt-3 rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">No bank statement CSV has been imported into this draft.</p>}
                </div>

                {!embedded && <div className="flex flex-wrap justify-between gap-2 border-t pt-4"><Button type="button" variant="outline" className="gap-2" onClick={() => goToStep(0)}><ArrowLeft className="h-4 w-4" aria-hidden="true" />Back to setup</Button><Button type="button" className="gap-2" onClick={() => goToStep(2)}>Review preparation <ArrowRight className="h-4 w-4" aria-hidden="true" /></Button></div>}
              </section>
  );
  // Reuse the existing secured evidence and bank actions as step contents,
  // without its separate preparation-workspace header, rail or setup screen.
  if (embedded) return <div>
    {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {message && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm">{message}</p>}
    {draftId === initialDraftId ? evidencePanel : !error && <p role="status">Loading the saved PRA records…</p>}
  </div>;

  const currentStepLabel = reviewableSteps[step];

  return (
    <div className="space-y-6" data-testid="pra-preparation-workspace">
      <section className="overflow-hidden rounded-2xl border bg-card shadow-sm">
        <div className="flex flex-col gap-4 border-b bg-gradient-to-r from-emerald-50 via-white to-amber-50 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-900 text-white">
              <ClipboardCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-bold text-foreground">PRA preparation workspace</h1>
                <span className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900">Preparation only · Not filed</span>
              </div>
              <p className="mt-1 max-w-2xl text-sm text-muted-foreground">Save business details, supporting evidence and user-reviewed bank rows while PRA-specific rules remain pending verification.</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" className="gap-2" onClick={() => void startNewDraft()}>
              <FolderOpen className="h-4 w-4" aria-hidden="true" />New draft
            </Button>
            <Button type="button" variant="outline" className="gap-2" disabled={Boolean(deletingId)} onClick={() => void clearWorkspace()}>
              {deletingId ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <RotateCcw className="h-4 w-4" aria-hidden="true" />}
              Clear / delete
            </Button>
          </div>
        </div>

        <div className="grid gap-0 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="p-5 sm:p-6">
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-4" role="note" data-testid="pra-safety-notice">
              <div className="flex items-start gap-3">
                <CircleAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-800" aria-hidden="true" />
                <div>
                  <p className="font-semibold text-amber-950">This is not a PRA return</p>
                  <p className="mt-1 text-sm leading-6 text-amber-950/90">{PRA_PREPARATION_NOTICE} Bank labels and evidence links are user notes only; they do not establish taxable turnover, supplier-payment compliance, withholding credit or eligible input tax.</p>
                </div>
              </div>
            </div>

            <div className="mt-5 rounded-xl border bg-white p-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="font-semibold">Saved preparation drafts</h2>
                  <p className="text-xs text-muted-foreground">Private to your account · shown in pages of 25 · edits can change the order</p>
                </div>
                {draftsLoading && <span className="inline-flex items-center gap-2 text-xs text-muted-foreground"><LoaderCircle className="h-3.5 w-3.5 animate-spin" />Loading</span>}
              </div>
              {draftsError && <p className="mt-2 text-sm text-amber-800" role="status">{draftsError} You can still edit this page, but saving requires the database to be available.</p>}
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <select
                  className="h-10 min-w-0 flex-1 rounded-lg border bg-background px-3 text-sm"
                  value={draftId ?? ""}
                  onChange={(event) => void openSavedDraft(event.target.value)}
                  disabled={Boolean(openingDraftId)}
                  aria-label="Open a saved PRA preparation draft"
                >
                  <option value="">New / unsaved preparation draft</option>
                  {draftId && !drafts.some((item) => item.id === draftId) && <option value={draftId}>{setup.businessName} · current opened draft</option>}
                  {drafts.map((draft) => <option key={draft.id} value={draft.id}>{draft.businessName} · {draft.periodStart} to {draft.periodEnd} · {draft.transactionCount} row(s)</option>)}
                </select>
                {openingDraftId && <span className="inline-flex items-center gap-2 rounded-lg border px-3 text-sm text-muted-foreground"><LoaderCircle className="h-4 w-4 animate-spin" />Opening</span>}
              </div>
              {nextDraftOffset !== null && <button type="button" className="mt-2 text-sm underline" disabled={draftsLoading} onClick={() => void loadOlderDrafts()}>Load older preparation drafts</button>}
              {draftId && <p className="mt-2 text-xs text-emerald-800">Saved draft ID: <span className="font-mono">{draftId}</span> · changes are saved explicitly.</p>}
            </div>

            <div className="mt-5 grid gap-2 sm:grid-cols-3" aria-label="Preparation steps">
              {reviewableSteps.map((label, index) => {
                const active = step === index;
                const complete = index === 0
                  ? setupComplete && Boolean(draftId)
                  : index === 1
                    ? evidence.length > 0 || bankRows.length > 0
                    : false;
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => goToStep(index as 0 | 1 | 2)}
                    aria-current={active ? "step" : undefined}
                    className={`flex min-h-[72px] items-center gap-3 rounded-xl border px-3 py-3 text-left transition ${active ? "border-emerald-800 bg-emerald-50 ring-1 ring-emerald-800" : "bg-white hover:bg-muted/40"}`}
                  >
                    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${complete ? "bg-emerald-800 text-white" : active ? "bg-emerald-100 text-emerald-900" : "bg-muted text-muted-foreground"}`}>
                      {complete ? <Check className="h-4 w-4" aria-hidden="true" /> : index + 1}
                    </span>
                    <span className="min-w-0"><span className="block text-xs text-muted-foreground">Step {index + 1}</span><span className="block text-sm font-semibold text-foreground">{label}</span></span>
                  </button>
                );
              })}
            </div>

            {error && <p className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">{error}</p>}
            {message && <p className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900" role="status">{message}</p>}

            {step === 0 && (
              <section className="mt-6 space-y-5" aria-labelledby="pra-setup-heading">
                <div>
                  <div className="flex items-center gap-2"><Building2 className="h-5 w-5 text-emerald-800" aria-hidden="true" /><h2 id="pra-setup-heading" className="text-lg font-semibold">Business and working period</h2></div>
                  <p className="mt-1 text-sm text-muted-foreground">Enter what appears on your PRA profile/certificate. Details are stored under your account, but not verified against PRA and not used to select a tax rate or deadline.</p>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="space-y-1.5 text-sm font-medium">
                    <span>Business / registered person name <span className="text-red-700">*</span></span>
                    <input className="h-10 w-full rounded-lg border bg-background px-3 font-normal outline-none focus-visible:ring-2 focus-visible:ring-ring" value={setup.businessName} onChange={(event) => updateSetup("businessName", event.target.value)} maxLength={120} autoComplete="organization" required placeholder="As shown on the PRA profile" />
                  </label>
                  <label className="space-y-1.5 text-sm font-medium">
                    <span>PRA registration number <span className="text-red-700">*</span></span>
                    <input className="h-10 w-full rounded-lg border bg-background px-3 font-normal outline-none focus-visible:ring-2 focus-visible:ring-ring" value={setup.registrationNo} onChange={(event) => updateSetup("registrationNo", event.target.value)} maxLength={80} autoComplete="off" required placeholder="As printed on your certificate" />
                    <span className="block text-xs font-normal text-muted-foreground">Reference only; no format or account check is performed.</span>
                  </label>
                  <label className="space-y-1.5 text-sm font-medium">
                    <span>Branch / business ID (if shown)</span>
                    <input className="h-10 w-full rounded-lg border bg-background px-3 font-normal outline-none focus-visible:ring-2 focus-visible:ring-ring" value={setup.branchBusinessId} onChange={(event) => updateSetup("branchBusinessId", event.target.value)} maxLength={80} autoComplete="off" placeholder="Optional — copy from your PRA profile" />
                  </label>
                  <label className="space-y-1.5 text-sm font-medium">
                    <span>Service / activity description</span>
                    <input className="h-10 w-full rounded-lg border bg-background px-3 font-normal outline-none focus-visible:ring-2 focus-visible:ring-ring" value={setup.serviceDescription} onChange={(event) => updateSetup("serviceDescription", event.target.value)} maxLength={160} placeholder="Free-text note; no service code or rate is selected" />
                  </label>
                  <label className="space-y-1.5 text-sm font-medium">
                    <span className="flex items-center gap-1.5">Working-period start <CalendarDays className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" /></span>
                    <input className="h-10 w-full rounded-lg border bg-background px-3 font-normal outline-none focus-visible:ring-2 focus-visible:ring-ring" type="date" value={setup.periodStart} max={todayIso} onChange={(event) => updateSetup("periodStart", event.target.value)} required />
                  </label>
                  <label className="space-y-1.5 text-sm font-medium">
                    <span className="flex items-center gap-1.5">Working-period end <CalendarDays className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" /></span>
                    <input className="h-10 w-full rounded-lg border bg-background px-3 font-normal outline-none focus-visible:ring-2 focus-visible:ring-ring" type="date" value={setup.periodEnd} min={setup.periodStart || undefined} max={todayIso} onChange={(event) => updateSetup("periodEnd", event.target.value)} required />
                  </label>
                </div>
                <div className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-xs leading-5 text-sky-950"><strong>Working dates only:</strong> these dates do not select a PRA filing frequency or validate a due date. Confirm the prescribed period and current deadline separately.</div>
                <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
                  <Button type="button" className="gap-2" disabled={!setupComplete || savingSetup} onClick={() => void saveSetupAndContinue()}>
                    {savingSetup ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Check className="h-4 w-4" aria-hidden="true" />}
                    {draftId ? "Save changes & continue" : "Save draft & continue"}
                  </Button>
                </div>
              </section>
            )}

            {step === 1 && evidencePanel}

            {step === 2 && (
              <section className="mt-6 space-y-5" aria-labelledby="pra-summary-heading">
                <div><div className="flex items-center gap-2"><ClipboardCheck className="h-5 w-5 text-emerald-800" aria-hidden="true" /><h2 id="pra-summary-heading" className="text-lg font-semibold">Preparation summary</h2></div><p className="mt-1 text-sm text-muted-foreground">This records a local workpaper review only. It does not approve or submit a tax return.</p></div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <SummaryCard icon={<Building2 className="h-4 w-4" aria-hidden="true" />} title="Business & identity" lines={[["Business", setup.businessName], ["PRA registration no.", setup.registrationNo], ["Branch/business ID", setup.branchBusinessId], ["Service description", setup.serviceDescription]]} />
                  <SummaryCard icon={<CalendarDays className="h-4 w-4" aria-hidden="true" />} title="Working period" lines={[["Start", setup.periodStart], ["End", setup.periodEnd], ["PRA due date", "Not determined here"], ["Filing frequency", "Not verified here"]]} />
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <CountCard icon={<FileText className="h-4 w-4" aria-hidden="true" />} title="Evidence files" value={evidence.length} note="Encrypted files; signature check only." />
                  <CountCard icon={<FileSpreadsheet className="h-4 w-4" aria-hidden="true" />} title="Statements" value={statements.length} note={`${bankRows.length} source row(s) saved.`} />
                  <CountCard icon={<CircleAlert className="h-4 w-4" aria-hidden="true" />} title="Needs review" value={unreviewedCount} note="User classification only; no tax inference." />
                </div>
                <div className="rounded-xl border p-4">
                  <h3 className="font-semibold">Checklist before handing information to a tax expert</h3>
                  <ul className="mt-3 space-y-2 text-sm">
                    <ChecklistLine complete={setupComplete && Boolean(draftId)} text="Business identity and working-period dates are saved under your account." />
                    <ChecklistLine complete={Boolean(setup.branchBusinessId.trim())} text="Branch/business ID has been compared with the official PRA profile, if applicable." />
                    <ChecklistLine complete={evidence.length > 0} text="Supporting files have been attached for human review." />
                    <ChecklistLine complete={bankRows.length > 0 && unreviewedCount === 0} text="Every imported bank row has a user-entered review label." />
                    <ChecklistLine complete={false} text="Current service mapping, rates, credits, withholding, deadlines and eIMS/POS scope still require authority-specific verification." />
                  </ul>
                  <p className="mt-3 rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">A checked item only reflects the user-entered workpaper state. It is not proof that PRA has accepted a fact or that a tax condition is satisfied.</p>
                </div>
                {draftId && <PraWorkpaperSummary key={`${draftId}:${setup.periodStart}:${setup.periodEnd}`} draftId={draftId} periodStart={setup.periodStart} periodEnd={setup.periodEnd} />}
                {draftId && <PraCapitalLedger key={`${draftId}:${setup.periodStart}:${setup.periodEnd}`} draftId={draftId} />}
                {draftId && <PraDraftCalculation key={`${draftId}:${setup.periodStart}:${setup.periodEnd}`} draftId={draftId} periodStart={setup.periodStart} periodEnd={setup.periodEnd} />}
                {draftId && <PraManualCalculation key={`${draftId}:${setup.periodStart}:${setup.periodEnd}`} />}
                <PraScenarioTools key={`${draftId ?? "new"}:${setup.periodStart}:${setup.periodEnd}`} periodStart={setup.periodStart} periodEnd={setup.periodEnd} />
                <PraResearchGuidance periodStart={setup.periodStart} periodEnd={setup.periodEnd} />
                {draftId && <PraManualHandoff key={draftId} draftId={draftId} evidence={evidence} onBackToEvidence={() => goToStep(1)} />}
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                  <p className="font-semibold text-emerald-950">Filing is not available in this workspace</p>
                  <p className="mt-1 text-sm text-emerald-950/90">Use the official PRA portal for any required filing only after confirming current rules and taxpayer-specific instructions. This action opens the portal only; it does not connect an account, fill fields, submit a return or make a payment.</p>
                  <Link href="https://e.pra.punjab.gov.pk/Home.aspx" target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-950 underline underline-offset-4">Open official PRA portal <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /></Link>
                  <div className="mt-4 border-t border-emerald-200 pt-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-emerald-950">Official PRA technical guides</p>
                    <ul className="mt-2 space-y-1.5 text-sm">
                      <li><Link href="https://e.pra.punjab.gov.pk/templates/PRA_Iris_User_Manual_Version4.pdf" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 underline underline-offset-4">PRA-Iris return user manual · December 2024 <ExternalLink className="h-3 w-3" aria-hidden="true" /></Link></li>
                      <li><Link href="https://e.pra.punjab.gov.pk/templates/POS_COMPONENT_and_eIMS_User_Manual.pdf" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 underline underline-offset-4">POS / e-IMS technical manual · January 2026 <ExternalLink className="h-3 w-3" aria-hidden="true" /></Link></li>
                    </ul>
                    <p className="mt-2 text-xs leading-5 text-emerald-950/80">These explain portal or POS operation; they do not confirm current tax rates, eligibility thresholds or legal obligations. No PRA credentials are requested or stored here.</p>
                  </div>
                </div>
                <p role="note" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">Local checklist marking is temporarily unavailable while exact-data review is rebuilt. Earlier markers do not establish which records were shown and are not treated as a current review. Nothing is approved, filed or paid here.</p>
                <div className="flex flex-wrap justify-between gap-2 border-t pt-4"><Button type="button" variant="outline" className="gap-2" onClick={() => goToStep(1)}><ArrowLeft className="h-4 w-4" aria-hidden="true" />Back to evidence</Button><Button type="button" className="gap-2" disabled><Check className="h-4 w-4" aria-hidden="true" />Mark local checklist reviewed</Button></div>
              </section>
            )}
          </div>

          <aside className="border-t bg-muted/20 p-5 lg:border-l lg:border-t-0">
            <div className="sticky top-6 space-y-4">
              <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-muted-foreground">Workspace status</p><p className="mt-2 inline-flex items-center gap-2 rounded-full border border-amber-300 bg-amber-50 px-3 py-1.5 text-sm font-semibold text-amber-950"><span className="h-2 w-2 rounded-full bg-amber-500" />Preparation preview</p></div>
              <div className="rounded-xl border bg-white p-4"><p className="text-sm font-semibold">Rules not activated</p><ul className="mt-3 space-y-2 text-xs leading-5 text-muted-foreground"><StatusLine text="No service-code/rate mapping" /><StatusLine text="No validated due date or return liability calculation" /><StatusLine text="No input-credit or withholding decision" /><StatusLine text="No eIMS/POS applicability decision" /><StatusLine text="No PRA submission or payment" /></ul></div>
              <div className="rounded-xl border bg-white p-4"><p className="text-sm font-semibold">Current step</p><p className="mt-1 text-sm text-muted-foreground">{currentStepLabel}</p><div className="mt-3 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Preparation workflow progress" aria-valuemin={1} aria-valuemax={3} aria-valuenow={step + 1}><div className="h-full rounded-full bg-emerald-800 transition-all" style={{ width: `${((step + 1) / 3) * 100}%` }} /></div><p className="mt-2 text-xs text-muted-foreground">Step {step + 1} of 3 · Not a return status</p></div>
              <div className="rounded-xl border border-sky-200 bg-sky-50 p-4 text-xs leading-5 text-sky-950"><p className="font-semibold">Storage & reconciliation boundary</p><p className="mt-1">Profile, statement source cells, review labels and evidence links are saved under your account. Evidence files are encrypted at rest; raw bank CSV bytes are discarded. Manual links are not a legal or amount match.</p></div>
              {savingBankRowId && <p className="inline-flex items-center gap-2 text-xs text-muted-foreground"><LoaderCircle className="h-3.5 w-3.5 animate-spin" />Saving bank review</p>}
            </div>
          </aside>
        </div>
      </section>
    </div>
  );
}

function SummaryCard({
  icon,
  title,
  lines,
}: {
  icon: React.ReactNode;
  title: string;
  lines: [string, string | null | undefined][];
}) {
  return <div className="rounded-xl border p-4"><div className="flex items-center gap-2 font-semibold">{icon}{title}</div><dl className="mt-3 space-y-2 text-sm">{lines.map(([label, value]) => <div key={label} className="flex flex-wrap justify-between gap-x-3 gap-y-0.5 border-b border-dashed pb-2 last:border-0 last:pb-0"><dt className="text-muted-foreground">{label}</dt><dd className="break-all text-right font-medium">{displayValue(value)}</dd></div>)}</dl></div>;
}

function CountCard({ icon, title, value, note }: { icon: React.ReactNode; title: string; value: number; note: string }) {
  return <div className="rounded-xl border p-4"><div className="flex items-center gap-2 font-semibold">{icon}{title}</div><p className="mt-2 text-2xl font-bold">{value}</p><p className="text-sm text-muted-foreground">{note}</p></div>;
}

function ChecklistLine({ complete, text }: { complete: boolean; text: string }) {
  return <li className="flex items-start gap-2">{complete ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" /> : <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />}<span>{text}</span></li>;
}

function StatusLine({ text }: { text: string }) {
  return <li className="flex gap-2"><X className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />{text}</li>;
}
