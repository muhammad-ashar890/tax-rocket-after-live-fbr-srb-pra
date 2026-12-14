"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FileSpreadsheet,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";

import {
  addManualSalesTaxBankTransactionAction,
  autoMatchSalesTaxInvoicesAction,
  confirmAllSalesTaxInvoiceMatchesAction,
  confirmAllSuggestedBankTransactionsAction,
  deleteSalesTaxBankStatementAction,
  getSalesTaxBankVerificationAction,
  reclassifySalesTaxBankTransactionsAction,
  saveSalesTaxBankAccountAction,
  updateSalesTaxBankTransactionCategoryAction,
  updateSalesTaxInvoiceMatchAction,
  uploadSalesTaxBankStatementAction,
  type SalesTaxBankVerificationView,
} from "@/app/actions/sales-tax-bank";
import { StepHeading } from "@/components/tax/wizard-ui";
import { Button } from "@/components/ui/button";
import {
  SALES_TAX_BANK_CATEGORY_LABELS,
  SALES_TAX_BANK_CREDIT_CATEGORIES,
  SALES_TAX_BANK_DEBIT_CATEGORIES,
  type InvoiceVerificationStatus,
  type SalesTaxBankCategory,
  type SalesTaxBankVerificationSummary,
} from "@/lib/sales-tax/bank-types";
import { formatRupees, toPaisa } from "@/lib/sales-tax/money";
import { cn } from "@/lib/utils";

const rupeesPaisa = (value: number) => toPaisa(value) ?? 0;

type Props = {
  filingId: string;
  stepNumber: number;
  initialVerification?: SalesTaxBankVerificationView | null;
  acknowledgedSkipOrWarnings: boolean;
  highlightAckError?: boolean;
  onAcknowledgeChange: (value: boolean) => void;
  onVerificationChange?: (summary: SalesTaxBankVerificationSummary) => void;
  onError?: (error: string | null) => void;
};

const inputClass =
  "h-9 w-full rounded-lg border bg-background px-3 text-xs outline-none transition-colors focus:border-amanah focus:ring-2 focus:ring-amanah/20";

function StatusBadge({
  status,
  daysRemaining,
}: {
  status: InvoiceVerificationStatus;
  daysRemaining?: number | null;
}) {
  if (status === "MATCHED") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
        <CheckCircle2 className="h-3 w-3 shrink-0" /> Matched
      </span>
    );
  }
  if (status === "MATCHED_WITHHOLDING") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
        <CheckCircle2 className="h-3 w-3 shrink-0" /> Matched (WH)
      </span>
    );
  }
  if (status === "PARTIAL") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
        Partial
      </span>
    );
  }
  if (status === "CREDIT_PENDING_180D") {
    return (
      <span
        title="Under Section 73 of the Sales Tax Act, invoices over Rs 50,000 must be settled via banking channel within 180 days."
        className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-800"
      >
        {typeof daysRemaining === "number"
          ? `180d Credit · ${daysRemaining}d left`
          : "180d Credit"}
      </span>
    );
  }
  if (status === "SECTION_73_RISK") {
    return (
      <span
        title="Over 180 days old without verified banking payment — input tax may be disallowed under Section 73."
        className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-700"
      >
        <ShieldAlert className="h-3 w-3 shrink-0" /> Sec 73 Risk
      </span>
    );
  }
  if (status === "NOT_APPLICABLE") {
    return (
      <span className="inline-flex shrink-0 whitespace-nowrap rounded-full border bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
        N/A
      </span>
    );
  }
  return (
    <span className="inline-flex shrink-0 whitespace-nowrap rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
      Unmatched
    </span>
  );
}

export function SalesTaxBankStep({
  filingId,
  stepNumber,
  initialVerification = null,
  acknowledgedSkipOrWarnings,
  highlightAckError = false,
  onAcknowledgeChange,
  onVerificationChange,
  onError,
}: Props) {
  const [data, setData] = useState<SalesTaxBankVerificationView | null>(
    initialVerification,
  );
  const [loading, setLoading] = useState(!initialVerification);
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [localErrorTick, setLocalErrorTick] = useState(0);
  const localErrorRef = useRef<HTMLDivElement | null>(null);
  const summaryCardRef = useRef<HTMLDivElement | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [uploadWarnings, setUploadWarnings] = useState<string[]>([]);
  const [showWarnings, setShowWarnings] = useState(false);
  const [showAccountTools, setShowAccountTools] = useState(false);

  const [selectedAccountId, setSelectedAccountId] = useState<string>("");
  const [showAddAccount, setShowAddAccount] = useState(false);
  const [accTouched, setAccTouched] = useState(false);
  const [accBankName, setAccBankName] = useState("");
  const [accLabel, setAccLabel] = useState("");
  const [accIban, setAccIban] = useState("");
  const [accMask, setAccMask] = useState("");

  const [showAddManualTxn, setShowAddManualTxn] = useState(false);
  const [manualTouched, setManualTouched] = useState(false);
  const [manualDate, setManualDate] = useState("");
  const [manualDesc, setManualDesc] = useState("");
  const [manualDir, setManualDir] = useState<"CREDIT" | "DEBIT">("CREDIT");
  const [manualAmount, setManualAmount] = useState("");
  const [manualRef, setManualRef] = useState("");

  const [tab, setTab] = useState<"invoices" | "transactions">("invoices");
  const [invoiceFilter, setInvoiceFilter] = useState<
    "all" | "sales" | "purchases" | "attention"
  >("all");
  const [groupBySupplier, setGroupBySupplier] = useState(false);
  const [txnFilter, setTxnFilter] = useState<
    "all" | "review" | "credits" | "debits" | "fbr"
  >("all");

  const [linkingRowKey, setLinkingRowKey] = useState<string | null>(null);
  const [linkTxnId, setLinkTxnId] = useState<string>("");
  const [linkAmount, setLinkAmount] = useState<string>("");
  const [linkWithholding, setLinkWithholding] = useState<string>("0");

  function setErr(msg: string | null) {
    setLocalError(msg);
    if (msg) setLocalErrorTick((n) => n + 1);
    onError?.(msg);
  }

  useEffect(() => {
    if (!localError || localErrorTick === 0 || onError) return;
    const raf = requestAnimationFrame(() => {
      localErrorRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    });
    return () => cancelAnimationFrame(raf);
  }, [localError, localErrorTick, onError]);

  function applyVerification(next: SalesTaxBankVerificationView) {
    setData(next);
    if (!selectedAccountId && next.bank.accounts.length > 0) {
      setSelectedAccountId(next.bank.accounts[0].id);
    }
    onVerificationChange?.(next.summary);
  }

  async function refresh() {
    setLoading(true);
    setErr(null);
    try {
      const res = await getSalesTaxBankVerificationAction(filingId);
      if (res.success === false) {
        setErr(res.error);
      } else {
        applyVerification(res.verification);
      }
    } catch {
      setErr("Could not load bank statement verification.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filingId]);

  async function handleSaveAccount() {
    if (busy) return;
    if (!accBankName.trim() || !accLabel.trim()) {
      setAccTouched(true);
      setErr("Fill in both Bank name * and Account label * before saving.");
      return;
    }
    setAccTouched(false);
    setBusy(true);
    setErr(null);
    try {
      const res = await saveSalesTaxBankAccountAction(filingId, {
        bankName: accBankName,
        accountLabel: accLabel,
        accountNumberMasked: accMask,
        iban: accIban,
      });
      if (res.success === false) {
        setErr(res.error);
        return;
      }
      setAccBankName("");
      setAccLabel("");
      setAccIban("");
      setAccMask("");
      setShowAddAccount(false);
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleUploadStatement(
    event: React.ChangeEvent<HTMLInputElement>,
  ) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || busy) return;
    setBusy(true);
    setErr(null);
    setUploadWarnings([]);
    try {
      const form = new FormData();
      form.set("filingId", filingId);
      if (selectedAccountId) form.set("bankAccountId", selectedAccountId);
      form.set("file", file);

      const up = await uploadSalesTaxBankStatementAction(form);
      if (up.success === false) {
        setErr(up.error);
        return;
      }
      if (up.warnings?.length) setUploadWarnings(up.warnings);
      const matched = await autoMatchSalesTaxInvoicesAction(filingId);
      if (matched.success) {
        applyVerification(matched.verification);
      } else {
        await refresh();
      }
    } catch {
      setErr("Could not upload and extract this bank statement.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteStatement(statementId: string) {
    if (busy) return;
    if (!window.confirm("Remove this bank statement and its transactions?")) {
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      const res = await deleteSalesTaxBankStatementAction(filingId, statementId);
      if (res.success === false) {
        setErr(res.error);
        return;
      }
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleAddManualTxn() {
    if (busy) return;
    const amount = Number(manualAmount.replace(/,/g, "").trim());
    if (
      !manualDate.trim() ||
      !manualDesc.trim() ||
      !Number.isFinite(amount) ||
      amount <= 0
    ) {
      setManualTouched(true);
      setErr(
        "Fill in Date *, Narration *, and a valid positive Amount * before adding.",
      );
      return;
    }
    setManualTouched(false);
    setBusy(true);
    setErr(null);
    try {
      const res = await addManualSalesTaxBankTransactionAction(filingId, {
        bankAccountId: selectedAccountId,
        transactionDate: manualDate,
        description: manualDesc,
        direction: manualDir,
        amount,
        referenceNo: manualRef,
      });
      if (res.success === false) {
        setErr(res.error);
        return;
      }
      setManualDesc("");
      setManualAmount("");
      setManualRef("");
      setShowAddManualTxn(false);
      await autoMatchSalesTaxInvoicesAction(filingId);
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmAllTxns() {
    if (busy) return;
    setBusy(true);
    setErr(null);
    setStatusNotice(null);
    try {
      const res = await confirmAllSuggestedBankTransactionsAction(filingId);
      if (res.success === false) {
        setErr(res.error);
        return;
      }
      applyVerification(res.verification);
      setStatusNotice(
        res.confirmedCount > 0
          ? `Confirmed ${res.confirmedCount} bank transaction${res.confirmedCount === 1 ? "" : "s"}.`
          : "All bank transactions are already confirmed.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleReclassify() {
    if (busy) return;
    setBusy(true);
    setErr(null);
    setStatusNotice(null);
    try {
      const res = await reclassifySalesTaxBankTransactionsAction(filingId);
      if (res.success === false) {
        setErr(res.error);
        return;
      }
      await refresh();
      setStatusNotice("Re-classified pending bank transactions.");
    } finally {
      setBusy(false);
    }
  }

  async function handleUpdateTxn(
    txnId: string,
    action: "CONFIRM" | "EXCLUDE",
    category?: string,
  ) {
    if (busy) return;
    setBusy(true);
    setErr(null);
    try {
      let exclusionReason: string | undefined;
      if (action === "EXCLUDE") {
        const typed = window.prompt(
          "Reason for excluding this bank row from Sales Tax verification:",
          "Personal / non-GST item",
        );
        if (!typed || !typed.trim()) {
          setBusy(false);
          return;
        }
        exclusionReason = typed.trim();
      }
      const res = await updateSalesTaxBankTransactionCategoryAction(
        filingId,
        txnId,
        { action, category, exclusionReason },
      );
      if (res.success === false) {
        setErr(res.error);
        return;
      }
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleAutoMatch() {
    if (busy) return;
    setBusy(true);
    setErr(null);
    setStatusNotice(null);
    try {
      const res = await autoMatchSalesTaxInvoicesAction(filingId);
      if (res.success === false) {
        setErr(res.error);
        return;
      }
      applyVerification(res.verification);
      setStatusNotice(
        res.suggestedCount > 0
          ? `Found ${res.suggestedCount} suggested invoice match${res.suggestedCount === 1 ? "" : "es"}.`
          : "No new suggested invoice matches were found.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmAllMatches() {
    if (busy) return;
    setBusy(true);
    setErr(null);
    setStatusNotice(null);
    try {
      const res = await confirmAllSalesTaxInvoiceMatchesAction(filingId);
      if (res.success === false) {
        setErr(res.error);
        return;
      }
      applyVerification(res.verification);
      setStatusNotice(
        res.confirmedCount > 0
          ? `Confirmed ${res.confirmedCount} suggested invoice match${res.confirmedCount === 1 ? "" : "es"}.`
          : "All suggested invoice matches are already confirmed.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleMatchAction(
    matchId: string,
    action: "CONFIRM" | "REJECT",
  ) {
    if (busy) return;
    setBusy(true);
    setErr(null);
    try {
      const res = await updateSalesTaxInvoiceMatchAction(filingId, {
        action,
        matchId,
      });
      if (res.success === false) {
        setErr(res.error);
        return;
      }
      applyVerification(res.verification);
    } finally {
      setBusy(false);
    }
  }

  async function handleManualLink(
    side: "SALES" | "PURCHASES",
    rowKey: string,
  ) {
    if (busy || !linkTxnId) return;
    setBusy(true);
    setErr(null);
    try {
      const res = await updateSalesTaxInvoiceMatchAction(filingId, {
        action: "MANUAL_LINK",
        invoiceSide: side,
        invoiceRowKey: rowKey,
        transactionId: linkTxnId,
        matchedAmountRupees: Number(linkAmount.replace(/,/g, "").trim()),
        withholdingAmountRupees: Number(
          linkWithholding.replace(/,/g, "").trim() || "0",
        ),
      });
      if (res.success === false) {
        setErr(res.error);
        return;
      }
      setLinkingRowKey(null);
      setLinkTxnId("");
      setLinkAmount("");
      setLinkWithholding("0");
      applyVerification(res.verification);
    } finally {
      setBusy(false);
    }
  }

  const filteredInvoices = useMemo(() => {
    const rows = data?.invoiceRows ?? [];
    if (invoiceFilter === "sales") return rows.filter((r) => r.side === "SALES");
    if (invoiceFilter === "purchases") {
      return rows.filter((r) => r.side === "PURCHASES");
    }
    if (invoiceFilter === "attention") {
      return rows.filter(
        (r) =>
          r.status === "UNMATCHED" ||
          r.status === "PARTIAL" ||
          r.status === "CREDIT_PENDING_180D" ||
          r.status === "SECTION_73_RISK",
      );
    }
    return rows;
  }, [data, invoiceFilter]);

  const supplierGroups = useMemo(() => {
    const groups = new Map<
      string,
      {
        key: string;
        partyName: string;
        partyRegNo: string;
        invoiceCount: number;
        totalGrossPaisa: number;
        totalTaxPaisa: number;
        matchedBankPaisa: number;
        isUtility: boolean;
        hasRisk: boolean;
        hasPending180d: boolean;
      }
    >();
    for (const r of filteredInvoices) {
      if (r.side !== "PURCHASES" || r.status === "NOT_APPLICABLE") continue;
      const key =
        r.supplierKey ||
        r.partyRegNo ||
        r.partyName.trim().toLowerCase() ||
        r.rowKey;
      const existing = groups.get(key) ?? {
        key,
        partyName: r.partyName || "Unnamed supplier",
        partyRegNo: r.partyRegNo || r.partyType,
        invoiceCount: 0,
        totalGrossPaisa: 0,
        totalTaxPaisa: 0,
        matchedBankPaisa: 0,
        isUtility: Boolean(r.isUtilityBill),
        hasRisk: false,
        hasPending180d: false,
      };
      existing.invoiceCount += 1;
      existing.totalGrossPaisa += r.grossInvoiceAmount;
      existing.totalTaxPaisa += r.salesTax;
      existing.matchedBankPaisa += r.matchedBankAmount;
      if (r.status === "SECTION_73_RISK") existing.hasRisk = true;
      if (r.status === "CREDIT_PENDING_180D") existing.hasPending180d = true;
      groups.set(key, existing);
    }
    return Array.from(groups.values()).sort(
      (a, b) => b.totalGrossPaisa - a.totalGrossPaisa,
    );
  }, [filteredInvoices]);

  const filteredTransactions = useMemo(() => {
    const txns = data?.bank.transactions ?? [];
    if (txnFilter === "review") {
      return txns.filter(
        (t) =>
          t.classificationStatus === "UNREVIEWED" ||
          t.classificationStatus === "AUTO_SUGGESTED",
      );
    }
    if (txnFilter === "credits") return txns.filter((t) => (t.credit ?? 0) > 0);
    if (txnFilter === "debits") return txns.filter((t) => (t.debit ?? 0) > 0);
    if (txnFilter === "fbr") {
      return txns.filter(
        (t) =>
          (t.confirmedCategory ?? t.suggestedCategory) ===
          "FBR_SALES_TAX_PAYMENT",
      );
    }
    return txns;
  }, [data, txnFilter]);

  if (loading || !data) {
    return (
      <div className="space-y-6">
        <StepHeading
          eyebrow={`Step ${stepNumber}`}
          title="Bank statement verification"
        />
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading bank verification…
        </p>
      </div>
    );
  }

  const { bank, summary } = data;
  const hasStatements = bank.statements.length > 0;
  const pendingSuggestedMatches = data.invoiceRows.reduce(
    (sum, row) =>
      sum + row.matches.filter((m) => m.matchStatus === "SUGGESTED").length,
    0,
  );
  const pendingMatches =
    summary.pendingSuggestedMatchCount ?? pendingSuggestedMatches;
  const needsMatchOrTxnReview =
    hasStatements &&
    (pendingMatches > 0 || summary.unreviewedTransactionCount > 0);
  const confirmedTxns = bank.counts.confirmed + bank.counts.excluded;
  const hasAnyAttention =
    !hasStatements ||
    summary.salesUnmatchedCount > 0 ||
    summary.purchasesUnmatchedCount > 0 ||
    summary.section73RiskCount > 0 ||
    (summary.section73CreditPending180dCount ?? 0) > 0 ||
    summary.unmatchedCustomerReceiptCount > 0;

  return (
    <div className="space-y-5">
      <StepHeading
        eyebrow={`Step ${stepNumber}`}
        title="Verify invoices with your bank statement"
        description="Upload your business bank statement to verify payments against your sales, purchases (Section 73), and FBR challans."
      />

      {localError && (
        <div
          ref={localErrorRef}
          role="alert"
          className="scroll-mt-24 rounded-lg border border-destructive/25 bg-destructive/10 p-3 text-sm text-destructive"
        >
          {localError}
        </div>
      )}

      {statusNotice && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            {statusNotice}
          </span>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            className="text-emerald-700 hover:text-emerald-900"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {uploadWarnings.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <ul className="list-disc space-y-1 pl-5">
            {uploadWarnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {/* 1. Statement & Account Card (Calm, compact once uploaded) */}
      <div className="space-y-3 rounded-xl border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 shrink-0 text-amanah" />
            <h3 className="text-sm font-semibold text-foreground">
              Bank statement
            </h3>
            {hasStatements && (
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                {bank.statements.length} uploaded
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <label
              className={cn(
                "inline-flex h-8 shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-amanah px-3 text-xs font-medium text-white shadow-sm transition hover:bg-amanah/90",
                busy && "pointer-events-none opacity-60",
              )}
            >
              {busy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Upload className="h-3.5 w-3.5" />
              )}
              {hasStatements ? "Upload another" : "Upload bank statement"}
              <input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.csv,.xls,.xlsx"
                onChange={handleUploadStatement}
                className="hidden"
              />
            </label>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowAccountTools((v) => !v)}
              className="h-8 gap-1 px-2 text-xs text-muted-foreground"
            >
              {showAccountTools ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
              Account &amp; manual entry
            </Button>
          </div>
        </div>

        {!hasStatements && (
          <p className="text-xs text-muted-foreground">
            Accepted formats: PDF, JPG/PNG, CSV, or Excel (.xls / .xlsx). You
            can also continue without one if this return has no bank activity.
          </p>
        )}

        {showAccountTools && (
          <div className="space-y-3 rounded-lg border bg-muted/20 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Business bank account"
                value={selectedAccountId}
                onChange={(e) => setSelectedAccountId(e.target.value)}
                className="h-9 min-w-[200px] flex-1 rounded-lg border bg-background px-3 text-xs"
              >
                <option value="">Auto-detect or create account</option>
                {bank.accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.bankName} — {acc.accountLabel}
                    {acc.iban ? ` (${acc.iban.slice(-4)})` : ""}
                  </option>
                ))}
              </select>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowAddAccount((v) => !v)}
                className="h-9 gap-1 px-2.5 text-xs"
              >
                <Plus className="h-3.5 w-3.5" />
                Add account
              </Button>
              {bank.accounts.length > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowAddManualTxn((v) => !v)}
                  className="h-9 gap-1 px-2.5 text-xs"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Manual row
                </Button>
              )}
            </div>

            {showAddAccount && (
              <div className="grid gap-2 rounded-lg border bg-background p-3 sm:grid-cols-2">
                <input
                  placeholder="Bank name * (e.g. HBL, Meezan)"
                  value={accBankName}
                  onChange={(e) => setAccBankName(e.target.value)}
                  aria-required="true"
                  className={cn(
                    inputClass,
                    accTouched && !accBankName.trim() && "border-destructive",
                  )}
                />
                <input
                  placeholder="Account label * (e.g. Business Current)"
                  value={accLabel}
                  onChange={(e) => setAccLabel(e.target.value)}
                  aria-required="true"
                  className={cn(
                    inputClass,
                    accTouched && !accLabel.trim() && "border-destructive",
                  )}
                />
                <input
                  placeholder="Pakistani IBAN (optional, 24 chars)"
                  value={accIban}
                  onChange={(e) => setAccIban(e.target.value)}
                  className={inputClass}
                />
                <div className="flex gap-2">
                  <input
                    placeholder="Last 4 digits (optional)"
                    value={accMask}
                    onChange={(e) => setAccMask(e.target.value)}
                    className={inputClass}
                  />
                  <Button
                    type="button"
                    disabled={busy}
                    onClick={handleSaveAccount}
                    size="sm"
                    className="h-9 shrink-0 px-3 text-xs"
                  >
                    Save
                  </Button>
                </div>
              </div>
            )}

            {showAddManualTxn && (
              <div className="grid gap-2 rounded-lg border bg-background p-3 sm:grid-cols-2">
                <input
                  type="date"
                  value={manualDate}
                  onChange={(e) => setManualDate(e.target.value)}
                  aria-label="Transaction date *"
                  aria-required="true"
                  className={cn(
                    inputClass,
                    manualTouched && !manualDate.trim() && "border-destructive",
                  )}
                />
                <select
                  value={manualDir}
                  onChange={(e) =>
                    setManualDir(e.target.value === "DEBIT" ? "DEBIT" : "CREDIT")
                  }
                  className={inputClass}
                >
                  <option value="CREDIT">Credit (Money In)</option>
                  <option value="DEBIT">Debit (Money Out)</option>
                </select>
                <input
                  placeholder="Narration / party / invoice # *"
                  value={manualDesc}
                  onChange={(e) => setManualDesc(e.target.value)}
                  aria-required="true"
                  className={cn(
                    inputClass,
                    "sm:col-span-2",
                    manualTouched && !manualDesc.trim() && "border-destructive",
                  )}
                />
                <input
                  placeholder="Reference / cheque / PSID (optional)"
                  value={manualRef}
                  onChange={(e) => setManualRef(e.target.value)}
                  className={inputClass}
                />
                <div className="flex gap-2">
                  <input
                    placeholder="Amount (Rs) *"
                    value={manualAmount}
                    onChange={(e) => setManualAmount(e.target.value)}
                    aria-required="true"
                    className={cn(
                      inputClass,
                      manualTouched &&
                        (!manualAmount.trim() ||
                          !Number.isFinite(
                            Number(manualAmount.replace(/,/g, "").trim()),
                          ) ||
                          Number(manualAmount.replace(/,/g, "").trim()) <= 0) &&
                        "border-destructive",
                    )}
                  />
                  <Button
                    type="button"
                    size="sm"
                    disabled={busy}
                    onClick={handleAddManualTxn}
                    className="h-9 shrink-0 px-3 text-xs"
                  >
                    Add
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}

        {bank.statements.length > 0 && (
          <div className="divide-y rounded-lg border bg-background">
            {bank.statements.map((st) => (
              <div
                key={st.id}
                className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <FileSpreadsheet className="h-4 w-4 shrink-0 text-amanah" />
                  <div className="min-w-0">
                    <p className="truncate font-medium text-foreground">
                      {st.fileName}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {st.bankName} · {st.transactionCount} txns ·{" "}
                      {st.periodStart || "?"} to {st.periodEnd || "?"} · Open{" "}
                      {formatRupees(rupeesPaisa(st.openingBalance))} → Close{" "}
                      {formatRupees(rupeesPaisa(st.closingBalance))}
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={`Remove ${st.fileName}`}
                  onClick={() => handleDeleteStatement(st.id)}
                  className="h-7 w-7 shrink-0 p-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 2. Guided Next Action + Slim 4-metric Strip */}
      {hasStatements && (
        <div
          ref={summaryCardRef}
          className="scroll-mt-24 space-y-3 rounded-xl border bg-card p-4"
        >
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-lg bg-muted/40 px-3 py-2">
              <p className="text-[11px] text-muted-foreground">Transactions</p>
              <p className="mt-0.5 text-sm font-semibold tabular-nums text-foreground">
                {confirmedTxns} / {bank.counts.total}{" "}
                <span className="text-[11px] font-normal text-muted-foreground">
                  confirmed
                </span>
              </p>
            </div>
            <div className="rounded-lg bg-muted/40 px-3 py-2">
              <p className="text-[11px] text-muted-foreground">Sales verified</p>
              <p className="mt-0.5 text-sm font-semibold tabular-nums text-foreground">
                {summary.salesMatchedCount} / {summary.salesTotalCount}
              </p>
            </div>
            <div className="rounded-lg bg-muted/40 px-3 py-2">
              <p className="text-[11px] text-muted-foreground">
                Purchases verified
              </p>
              <p className="mt-0.5 text-sm font-semibold tabular-nums text-foreground">
                {summary.purchasesMatchedCount} / {summary.purchasesTotalCount}
              </p>
            </div>
            <div className="rounded-lg bg-muted/40 px-3 py-2">
              <p className="text-[11px] text-muted-foreground">
                Sec 73 (&gt; Rs 50k)
              </p>
              <p
                className={cn(
                  "mt-0.5 text-sm font-semibold tabular-nums",
                  summary.section73RiskCount > 0
                    ? "text-destructive"
                    : "text-emerald-700",
                )}
              >
                {summary.section73RiskCount} risk
                {summary.section73RiskCount === 1 ? "" : "s"}
                {(summary.section73CreditPending180dCount ?? 0) > 0 && (
                  <span className="ml-1 text-[11px] font-normal text-sky-700">
                    ({summary.section73CreditPending180dCount} in 180d)
                  </span>
                )}
              </p>
            </div>
          </div>

          {/* Single Clear Guided Action */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amanah/20 bg-amanah/5 px-3.5 py-2.5 text-xs">
            <div className="flex min-w-0 flex-1 items-start gap-2 text-foreground">
              <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amanah" />
              <span>
                {pendingSuggestedMatches > 0 ? (
                  <>
                    <strong>Next step:</strong> We matched{" "}
                    {pendingSuggestedMatches} invoice
                    {pendingSuggestedMatches === 1 ? "" : "s"} automatically.
                    Confirm to link them.
                  </>
                ) : summary.unreviewedTransactionCount > 0 ? (
                  <>
                    <strong>Next step:</strong>{" "}
                    {summary.unreviewedTransactionCount} bank transaction
                    {summary.unreviewedTransactionCount === 1 ? "" : "s"} still
                    need confirmation. Confirm all in one click or review
                    individual rows.
                  </>
                ) : hasAnyAttention ? (
                  <>
                    <strong>Ready when you are:</strong> Bank rows are
                    confirmed. Review any credit/unmatched invoices below, then
                    tick the confirmation box at the bottom to continue.
                  </>
                ) : (
                  <>
                    <strong>All verified:</strong> All bank transactions and
                    invoices are reconciled cleanly. Click Continue below.
                  </>
                )}
              </span>
            </div>
            <div className="flex shrink-0 flex-wrap gap-1.5">
              {pendingSuggestedMatches > 0 && (
                <Button
                  type="button"
                  size="sm"
                  disabled={busy}
                  onClick={handleConfirmAllMatches}
                  className="h-8 gap-1.5 whitespace-nowrap text-xs"
                >
                  <Check className="h-3.5 w-3.5" />
                  Confirm {pendingSuggestedMatches} match
                  {pendingSuggestedMatches === 1 ? "" : "es"}
                </Button>
              )}
              {summary.unreviewedTransactionCount > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant={pendingSuggestedMatches > 0 ? "outline" : "default"}
                  disabled={busy}
                  onClick={handleConfirmAllTxns}
                  className="h-8 gap-1.5 whitespace-nowrap text-xs"
                >
                  <Check className="h-3.5 w-3.5" />
                  Confirm {summary.unreviewedTransactionCount} transaction
                  {summary.unreviewedTransactionCount === 1 ? "" : "s"}
                </Button>
              )}
            </div>
          </div>

          {/* Collapsible Warnings instead of a wall of bullets */}
          {summary.warnings.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50/80 text-xs text-amber-900">
              <button
                type="button"
                onClick={() => setShowWarnings((v) => !v)}
                className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left font-medium"
              >
                <span className="flex items-center gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                  {summary.warnings.length} item
                  {summary.warnings.length === 1 ? "" : "s"} to check before
                  filing
                </span>
                {showWarnings ? (
                  <ChevronDown className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                )}
              </button>
              {showWarnings && (
                <ul className="list-disc space-y-1 border-t border-amber-200/70 px-7 py-2.5 text-xs">
                  {summary.warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}

      {/* 3. Segmented View: Invoices vs Bank Transactions */}
      {hasStatements && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2.5">
            <div className="inline-flex rounded-lg bg-muted p-0.5">
              <button
                type="button"
                onClick={() => setTab("invoices")}
                className={cn(
                  "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                  tab === "invoices"
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                Invoices ({data.invoiceRows.length})
              </button>
              <button
                type="button"
                onClick={() => setTab("transactions")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                  tab === "transactions"
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                Bank transactions ({bank.counts.total})
                {summary.unreviewedTransactionCount > 0 && (
                  <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                    {summary.unreviewedTransactionCount}
                  </span>
                )}
              </button>
            </div>

            {tab === "invoices" ? (
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {(
                  [
                    ["all", "All"],
                    ["attention", "Needs attention"],
                    ["sales", "Sales"],
                    ["purchases", "Purchases"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setInvoiceFilter(key)}
                    className={cn(
                      "rounded-full border px-2.5 py-1 transition-colors",
                      invoiceFilter === key
                        ? "border-amanah bg-amanah/10 font-medium text-amanah"
                        : "bg-card text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {label}
                  </button>
                ))}
                {invoiceFilter !== "sales" && (
                  <button
                    type="button"
                    onClick={() => setGroupBySupplier((v) => !v)}
                    className={cn(
                      "rounded-full border px-2.5 py-1 transition-colors",
                      groupBySupplier
                        ? "border-amanah bg-amanah/10 font-medium text-amanah"
                        : "bg-card text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {groupBySupplier ? "Flat list" : "By supplier"}
                  </button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  onClick={handleAutoMatch}
                  className="h-7 gap-1 px-2 text-xs text-muted-foreground"
                >
                  <RefreshCw className="h-3 w-3" />
                  Auto-match
                </Button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {(
                  [
                    ["all", "All"],
                    ["review", "Needs review"],
                    ["credits", "Money in"],
                    ["debits", "Money out"],
                    ["fbr", "FBR tax"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setTxnFilter(key)}
                    className={cn(
                      "rounded-full border px-2.5 py-1 transition-colors",
                      txnFilter === key
                        ? "border-amanah bg-amanah/10 font-medium text-amanah"
                        : "bg-card text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {label}
                  </button>
                ))}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  onClick={handleReclassify}
                  className="h-7 gap-1 px-2 text-xs text-muted-foreground"
                >
                  <RefreshCw className="h-3 w-3" />
                  Re-classify
                </Button>
              </div>
            )}
          </div>

          {tab === "invoices" ? (
            groupBySupplier && invoiceFilter !== "sales" ? (
              supplierGroups.length === 0 ? (
                <p className="rounded-xl border bg-muted/20 p-4 text-xs text-muted-foreground">
                  No purchase invoices in this filter to group by supplier.
                </p>
              ) : (
                <div className="divide-y rounded-xl border bg-card">
                  {supplierGroups.map((g) => (
                    <div
                      key={g.key}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium text-foreground">
                            {g.partyName}
                          </span>
                          <span className="text-muted-foreground">
                            {g.partyRegNo}
                          </span>
                          <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                            {g.invoiceCount} inv
                          </span>
                          {g.isUtility && (
                            <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
                              Utility exempt
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                          Total {formatRupees(g.totalGrossPaisa)} · Input GST{" "}
                          {formatRupees(g.totalTaxPaisa)} · Bank matched{" "}
                          {formatRupees(g.matchedBankPaisa)}
                        </p>
                      </div>
                      <div className="shrink-0">
                        {g.isUtility ? (
                          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                            Exempt
                          </span>
                        ) : g.hasRisk ? (
                          <span className="rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-700">
                            Sec 73 Risk
                          </span>
                        ) : g.hasPending180d ? (
                          <span className="rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-800">
                            180d Credit
                          </span>
                        ) : (
                          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                            Compliant
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )
            ) : filteredInvoices.length === 0 ? (
              <p className="rounded-xl border bg-muted/20 p-4 text-xs text-muted-foreground">
                No invoices in this filter.
              </p>
            ) : (
              <div className="divide-y rounded-xl border bg-card">
                {filteredInvoices.map((row) => (
                  <div key={row.rowKey} className="space-y-2 px-4 py-3 text-xs">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={cn(
                              "inline-flex shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase",
                              row.side === "SALES"
                                ? "bg-blue-50 text-blue-700"
                                : "bg-purple-50 text-purple-700",
                            )}
                          >
                            {row.side === "SALES" ? "Sale" : "Purchase"}
                          </span>
                          <span className="text-sm font-medium text-foreground">
                            {row.documentNo || `Row ${row.sourceRow}`}
                          </span>
                          {row.documentDate && (
                            <span className="text-muted-foreground">
                              · {row.documentDate}
                            </span>
                          )}
                          {row.isUtilityBill && (
                            <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
                              Utility exempt
                            </span>
                          )}
                          {row.section73Subject && !row.isUtilityBill && (
                            <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                              Sec 73 &gt;50k
                            </span>
                          )}
                          {row.section73Overdue180d && (
                            <span className="rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-medium text-red-700">
                              &gt;180d overdue
                            </span>
                          )}
                        </div>
                        <p className="truncate text-muted-foreground">
                          <span className="font-medium text-foreground/90">
                            {row.partyName || "—"}
                          </span>
                          {row.partyRegNo ? ` · ${row.partyRegNo}` : ""}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2.5">
                        <div className="text-right tabular-nums">
                          <p className="text-sm font-semibold text-foreground">
                            {formatRupees(row.expectedBankAmount)}
                          </p>
                          {row.stWithheld > 0 && (
                            <p className="text-[10px] text-muted-foreground">
                              WH {formatRupees(row.stWithheld)}
                            </p>
                          )}
                        </div>
                        <StatusBadge
                          status={row.status}
                          daysRemaining={row.section73DaysRemaining}
                        />
                        {row.status !== "NOT_APPLICABLE" &&
                          linkingRowKey !== row.rowKey && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setLinkingRowKey(row.rowKey);
                                setLinkTxnId("");
                                setLinkAmount(
                                  String(
                                    Math.round(row.remainingAmount) / 100 ||
                                      Math.round(row.expectedBankAmount) / 100,
                                  ),
                                );
                                setLinkWithholding("0");
                              }}
                              className="h-7 gap-1 px-2 text-[11px] text-amanah"
                              title="Link bank transaction"
                            >
                              <Link2 className="h-3 w-3" />
                              Link
                            </Button>
                          )}
                      </div>
                    </div>

                    {row.matches.length > 0 && (
                      <div className="space-y-1.5 pl-1">
                        {row.matches.map((m) => (
                          <div
                            key={m.matchId}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/25 px-2.5 py-1.5"
                          >
                            <div className="min-w-0 flex-1 truncate">
                              <span className="font-medium text-foreground">
                                {formatRupees(m.matchedAmount)}
                              </span>
                              {m.withholdingAmount > 0 && (
                                <span className="text-muted-foreground">
                                  {" "}
                                  (+{formatRupees(m.withholdingAmount)} WH)
                                </span>
                              )}
                              <span className="text-muted-foreground">
                                {" "}
                                · {m.transactionDate || "?"} · {m.description}
                              </span>
                            </div>
                            {m.matchStatus === "SUGGESTED" ? (
                              <div className="flex shrink-0 gap-1">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={busy}
                                  onClick={() =>
                                    handleMatchAction(m.matchId, "CONFIRM")
                                  }
                                  className="h-6 px-2 text-[11px] text-emerald-700"
                                >
                                  <Check className="mr-1 h-3 w-3" />
                                  Confirm
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  disabled={busy}
                                  onClick={() =>
                                    handleMatchAction(m.matchId, "REJECT")
                                  }
                                  className="h-6 w-6 p-0 text-destructive"
                                >
                                  <X className="h-3 w-3" />
                                </Button>
                              </div>
                            ) : (
                              <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
                                {m.matchStatus}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {linkingRowKey === row.rowKey && (
                      <div className="space-y-2 rounded-lg border bg-muted/20 p-2.5">
                        <select
                          value={linkTxnId}
                          onChange={(e) => setLinkTxnId(e.target.value)}
                          className="h-8 w-full rounded border bg-background px-2 text-xs"
                        >
                          <option value="">
                            Choose matching bank transaction…
                          </option>
                          {bank.transactions
                            .filter((t) =>
                              row.side === "SALES"
                                ? (t.credit ?? 0) > 0
                                : (t.debit ?? 0) > 0,
                            )
                            .map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.transactionDate || "?"} · Rs{" "}
                                {(row.side === "SALES"
                                  ? t.credit
                                  : t.debit
                                )?.toLocaleString()}{" "}
                                · {t.description.slice(0, 50)}
                              </option>
                            ))}
                        </select>
                        <div className="flex flex-wrap gap-1.5">
                          <input
                            placeholder="Matched Rs"
                            value={linkAmount}
                            onChange={(e) => setLinkAmount(e.target.value)}
                            className="h-8 w-28 rounded border bg-background px-2 text-xs"
                          />
                          <input
                            placeholder="WH Rs"
                            value={linkWithholding}
                            onChange={(e) =>
                              setLinkWithholding(e.target.value)
                            }
                            className="h-8 w-20 rounded border bg-background px-2 text-xs"
                          />
                          <Button
                            type="button"
                            size="sm"
                            disabled={busy || !linkTxnId}
                            onClick={() =>
                              handleManualLink(row.side, row.rowKey)
                            }
                            className="h-8 px-2.5 text-xs"
                          >
                            Link
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => setLinkingRowKey(null)}
                            className="h-8 px-2 text-xs"
                          >
                            Cancel
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )
          ) : filteredTransactions.length === 0 ? (
            <p className="rounded-xl border bg-muted/20 p-4 text-xs text-muted-foreground">
              No bank transactions in this filter.
            </p>
          ) : (
            <div className="divide-y rounded-xl border bg-card">
              {filteredTransactions.map((t) => {
                const isCredit = (t.credit ?? 0) > 0;
                const options = isCredit
                  ? SALES_TAX_BANK_CREDIT_CATEGORIES
                  : SALES_TAX_BANK_DEBIT_CATEGORIES;
                const activeCat = (t.confirmedCategory ??
                  t.suggestedCategory ??
                  (isCredit
                    ? "OTHER_CREDIT"
                    : "OTHER_DEBIT")) as SalesTaxBankCategory;

                return (
                  <div key={t.id} className="space-y-2 px-4 py-3 text-xs">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="whitespace-nowrap font-medium text-muted-foreground">
                            {t.transactionDate || "—"}
                          </span>
                          <span
                            className={cn(
                              "inline-flex shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium",
                              t.classificationStatus === "CONFIRMED"
                                ? "bg-emerald-50 text-emerald-700"
                                : t.classificationStatus === "EXCLUDED"
                                  ? "bg-muted text-muted-foreground"
                                  : "bg-amber-50 text-amber-800",
                            )}
                          >
                            {t.classificationStatus}
                          </span>
                        </div>
                        <p className="break-words text-sm font-medium text-foreground">
                          {t.description}
                        </p>
                        {t.classificationReason && (
                          <p className="text-[11px] text-muted-foreground">
                            {t.classificationReason}
                          </p>
                        )}
                        {t.exclusionReason && (
                          <p className="text-[11px] text-amber-700">
                            Excluded: {t.exclusionReason}
                          </p>
                        )}
                      </div>
                      <div className="shrink-0 whitespace-nowrap text-right text-sm font-semibold tabular-nums">
                        {isCredit ? (
                          <span className="text-emerald-700">
                            +{formatRupees(rupeesPaisa(t.credit ?? 0))}
                          </span>
                        ) : (
                          <span className="text-foreground">
                            -{formatRupees(rupeesPaisa(t.debit ?? 0))}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <select
                        aria-label="Transaction category"
                        disabled={busy || t.classificationStatus === "EXCLUDED"}
                        value={activeCat}
                        onChange={(e) =>
                          handleUpdateTxn(t.id, "CONFIRM", e.target.value)
                        }
                        className="h-8 min-w-[190px] flex-1 rounded-md border bg-background px-2 text-xs"
                      >
                        {options.map((cat) => (
                          <option key={cat} value={cat}>
                            {SALES_TAX_BANK_CATEGORY_LABELS[cat]}
                          </option>
                        ))}
                      </select>

                      <div className="flex shrink-0 gap-1">
                        {t.classificationStatus !== "CONFIRMED" && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() =>
                              handleUpdateTxn(t.id, "CONFIRM", activeCat)
                            }
                            className="h-8 px-2.5 text-xs"
                          >
                            Confirm
                          </Button>
                        )}
                        {t.classificationStatus !== "EXCLUDED" && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={busy}
                            onClick={() => handleUpdateTxn(t.id, "EXCLUDE")}
                            className="h-8 px-2.5 text-xs text-muted-foreground"
                          >
                            Exclude
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 4. Compact pending notice (until top confirmations finish) or credit/skip confirmation */}
      {needsMatchOrTxnReview ? (
        <div
          className={cn(
            "flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-muted/30 px-3.5 py-2.5 text-xs text-muted-foreground",
            highlightAckError &&
              "border-destructive bg-destructive/5 text-destructive",
          )}
        >
          <span>
            Before continuing, confirm or resolve{" "}
            {[
              pendingMatches > 0
                ? `${pendingMatches} suggested invoice match${pendingMatches === 1 ? "" : "es"}`
                : null,
              summary.unreviewedTransactionCount > 0
                ? `${summary.unreviewedTransactionCount} bank transaction${summary.unreviewedTransactionCount === 1 ? "" : "s"}`
                : null,
            ]
              .filter(Boolean)
              .join(" and ")}{" "}
            above.
          </span>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              summaryCardRef.current?.scrollIntoView({
                behavior: "smooth",
                block: "start",
              });
            }}
            className="h-7 shrink-0 px-2 text-xs text-amanah hover:text-amanah"
          >
            Go to actions ↑
          </Button>
        </div>
      ) : hasAnyAttention ? (
        <label
          className={cn(
            "flex cursor-pointer items-start gap-2.5 rounded-xl border bg-card p-3.5 text-sm text-foreground",
            highlightAckError &&
              !acknowledgedSkipOrWarnings &&
              "border-destructive bg-destructive/5",
          )}
        >
          <input
            type="checkbox"
            checked={acknowledgedSkipOrWarnings}
            onChange={(e) => onAcknowledgeChange(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-amanah"
          />
          <span className="space-y-1">
            <span className="block">
              {hasStatements
                ? "I have reviewed the bank verification results (remaining unmatched items are credit-term or non-bank settlements) and want to continue."
                : "Continue without uploading a bank statement for this month."}
            </span>
            {highlightAckError && !acknowledgedSkipOrWarnings && (
              <span className="block text-xs font-medium text-destructive">
                Tick this box above before clicking Continue.
              </span>
            )}
          </span>
        </label>
      ) : (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          All bank transactions and invoices are verified. Click Continue to
          proceed.
        </div>
      )}
    </div>
  );
}
