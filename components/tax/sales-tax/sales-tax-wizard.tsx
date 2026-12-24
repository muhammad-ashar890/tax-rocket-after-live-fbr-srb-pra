"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Landmark,
  Loader2,
  Rocket,
} from "lucide-react";

import {
  getSrbFilingAction,
  type SrbFilingData,
} from "@/app/actions/sales-tax-srb";
import { getSalesTaxBankVerificationAction } from "@/app/actions/sales-tax-bank";
import { getPraReturnAction, listPraLegacyCandidatesAction, startPraReturnAction } from "@/app/actions/sales-tax-pra-return";
import {
  approveSalesTaxReturnAction,
  getSalesTaxFilingAction,
  saveSalesTaxFiguresAction,
  saveSalesTaxProfileAction,
  startSalesTaxMonthAction,
  type SalesTaxBusiness,
  type SalesTaxInvoiceState,
  type SalesTaxReview,
} from "@/app/actions/sales-tax";
import { TaxRocketLogo } from "@/components/tax/taxrocket-logo";
import { WizardShellLayout } from "@/components/tax/filing/wizard-shell-layout";
import {
  SelectableCard,
  StepHeading,
  type StepsRailItem,
} from "@/components/tax/wizard-ui";
import { Button } from "@/components/ui/button";
import {
  AUTHORITIES,
  EARLIEST_PERIOD_YEAR,
  formatPeriod,
  getAuthorityName,
  monthName,
  validateAuthoritySelection,
  validateBusinessDetails,
  validateRequestedPeriod,
} from "@/lib/sales-tax/profile";
import {
  emptyFiguresForm,
  figuresToForm,
  validateFiguresStepUi,
  type FiguresForm,
} from "@/lib/sales-tax/figures";
import { formatRupees } from "@/lib/sales-tax/money";
import { installPraHistoryGuard } from "@/lib/sales-tax/pra/navigation-guard";
import { cn } from "@/lib/utils";

import { FiguresStep } from "./figures-step";
import { formatIsoDate } from "./format";
import {
  CheckStep,
  EMPTY_INVOICES,
  UploadStep,
  invoiceBlockers,
  problemCounts,
  invoiceSummaryRows,
} from "./invoice-steps";
import { ReviewStep } from "./review-step";
import { SalesTaxBankStep } from "./sales-tax-bank-step";
import { FbrConnectStep } from "./fbr-connect-step";
import { SrbFlow } from "./srb/srb-flow";
import { PraPreparationWorkspace } from "./pra/pra-preparation-workspace";
import { PraReturnFlow } from "./pra/pra-return-flow";
import {
  emitClientTrace,
  SalesTaxTraceButton,
  type ClientTracePayload,
} from "./trace-drawer";
import type { SalesTaxBankVerificationSummary } from "@/lib/sales-tax/bank-types";
import type {
  SalesTaxTraceEntry,
  TraceFieldValue,
} from "@/lib/sales-tax/trace-shared";

type DueDates = { annexC: string; payment: string; returnFiling: string };

type ExistingFilingSummary = {
  id: string;
  businessId: string;
  businessName: string;
  registrationNo: string;
  authority: string;
  periodYear: number;
  periodMonth: number;
  status: string;
  approval: string;
};

type TraceContext = {
  selectionOrigin: string;
  queryBusinessParam: string | null;
  totalBusinessesInDb: number;
  existingFilingsForStartBusiness: Array<{
    id: string;
    authority: string;
    periodYear: number;
    periodMonth: number;
    status: string;
    approval: string;
  }>;
};

type Props = {
  /** The business saved earlier, if any; its details fill step 1. */
  savedBusiness?: SalesTaxBusiness | null;
  /** Existing drafts in DB for this user so Step 3/4 can badge and warn cleanly. */
  existingFilings?: ExistingFilingSummary[];
  /** "Today" as the server saw it, so the first render matches on both sides. */
  currentYear: number;
  currentMonth: number;
  /** Today's YYYY-MM-DD date in Asia/Karachi passed from the server component. */
  todayIso?: string;
  /** Set when an existing month is reopened: the wizard resumes at the invoices. */
  existing?: {
    filingId: string;
    businessId: string;
    authority: string;
    year: number;
    month: number;
    dueDates: DueDates | null;
    invoices: SalesTaxInvoiceState;
    review: SalesTaxReview;
  } | null;
  /** Diagnostic provenance metadata passed from the server page. */
  traceContext?: TraceContext;
  initialPraDraftId?: string;
};

// The wizard has two parts in one screen, like the income-tax wizard: the
// setup questions, then (after "Create return") the invoice steps.
const SETUP_STEPS = [
  "Business details",
  "Authorities",
  "Return month",
  "Review",
] as const;
const INVOICE_STEPS = [
  "Sales invoices",
  "Purchase invoices",
  "Check problems",
] as const;
const BANK_STEPS = ["Bank verification"] as const;
const FINAL_STEPS = ["Your figures", "Review return"] as const;
const FBR_CONNECT_STEPS = ["FBR Connect"] as const;
const REVIEW_STEP = SETUP_STEPS.length - 1;
const BANK_STEP = SETUP_STEPS.length + INVOICE_STEPS.length;
const FIGURES_STEP = BANK_STEP + BANK_STEPS.length;
const APPROVE_STEP = FIGURES_STEP + 1;
const FBR_CONNECT_STEP = APPROVE_STEP + 1;

/** Furthest step a draft has already completed (drives green rail checkmarks). */
function furthestReachedStep(
  invoices: SalesTaxInvoiceState,
  review: SalesTaxReview | null,
): number {
  if (review?.approval?.current) return FBR_CONNECT_STEP;
  if (review?.approval) return APPROVE_STEP;
  return (
    SETUP_STEPS.length + (invoices.sales ? (invoices.purchases ? 2 : 1) : 0)
  );
}

/** Where a reopened month lands: starts at Sales invoices (Step 5) instead of jumping to Review return. */
function resumeStep(
  invoices: SalesTaxInvoiceState,
  review: SalesTaxReview | null,
): number {
  if (!review?.approval && invoices.sales && !invoices.purchases) {
    return SETUP_STEPS.length + 1;
  }
  return SETUP_STEPS.length;
}

const digitsOnly = (value: string) => value.replace(/\D/g, "");

const inputClass =
  "h-11 w-full rounded-lg border bg-background px-3 text-sm outline-none transition-colors focus:border-amanah focus:ring-2 focus:ring-amanah/20";

export function SalesTaxWizard({
  savedBusiness = null,
  existingFilings = [],
  currentYear,
  currentMonth,
  todayIso,
  existing = null,
  traceContext,
  initialPraDraftId,
}: Props) {
  // Default to the month that just ended only when opening a specific business
  // whose previous month has no draft yet; top "+ New sales tax return" starts
  // completely unselected so users never accidentally open an old draft.
  const previous = new Date(currentYear, currentMonth - 2, 1);
  const previousYear = previous.getFullYear();
  const previousMonth = previous.getMonth() + 1;

  const [filingId, setFilingId] = useState<string | null>(
    existing?.filingId ?? null,
  );
  const [dueDates, setDueDates] = useState<DueDates | null>(
    existing?.dueDates ?? null,
  );
  const [alreadyStarted, setAlreadyStarted] = useState(false);
  const [invoices, setInvoices] = useState<SalesTaxInvoiceState>(
    existing?.invoices ?? EMPTY_INVOICES,
  );

  // Steps are numbered across both parts: 0-3 setup, 4-6 invoices.
  const [step, setStep] = useState(() =>
    existing ? resumeStep(existing.invoices, existing.review) : 0,
  );
  const [review, setReview] = useState<SalesTaxReview | null>(
    existing?.review ?? null,
  );
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  const [figuresForm, setFiguresForm] = useState<FiguresForm>(() =>
    existing ? figuresToForm(existing.review.figures) : emptyFiguresForm(),
  );
  const [savedFiguresJson, setSavedFiguresJson] = useState(() =>
    JSON.stringify(
      existing ? figuresToForm(existing.review.figures) : emptyFiguresForm(),
    ),
  );
  const [furthest, setFurthest] = useState(() =>
    existing ? furthestReachedStep(existing.invoices, existing.review) : step,
  );
  // The business step 1 starts from. A top "+ New sales tax return" starts empty.
  const startBusiness = savedBusiness;
  const [businessId, setBusinessId] = useState<string | null>(
    startBusiness?.id ?? null,
  );
  const [businessName, setBusinessName] = useState(
    startBusiness?.businessName ?? "",
  );
  const [registrationNo, setRegistrationNo] = useState(
    startBusiness?.registrationNo ?? "",
  );
  const savedAuthorities = existing
    ? [existing.authority]
    : startBusiness?.authorities?.length
      ? startBusiness.authorities
      : [];
  const initialAuthorities = !existing && savedAuthorities.includes("PRA") && savedAuthorities.length > 1
    ? savedAuthorities.filter((authority) => authority !== "PRA")
    : savedAuthorities;
  const [authorities, setAuthorities] = useState<string[]>(initialAuthorities);
  const previousAlreadyHasDraft =
    startBusiness !== null &&
    initialAuthorities.length > 0 &&
    existingFilings.some(
      (f) =>
        f.businessId === startBusiness.id &&
        f.authority === initialAuthorities[0] &&
        f.periodYear === previousYear &&
        f.periodMonth === previousMonth,
    );
  const initialMonth = existing
    ? existing.month
    : startBusiness !== null && !previousAlreadyHasDraft
      ? previousMonth
      : 0;
  const [year, setYear] = useState(existing?.year ?? previousYear);
  const [month, setMonth] = useState(initialMonth);
  const [traceEntries, setTraceEntries] = useState<SalesTaxTraceEntry[]>([]);
  const originsRef = useRef({
    businessId: existing
      ? "existing_draft"
      : startBusiness
        ? (traceContext?.selectionOrigin ?? "saved_business_prefill")
        : "empty_new",
    businessName: existing
      ? "existing_draft"
      : startBusiness
        ? (traceContext?.selectionOrigin ?? "saved_business_prefill")
        : "empty_new",
    registrationNo: existing
      ? "existing_draft"
      : startBusiness
        ? (traceContext?.selectionOrigin ?? "saved_business_prefill")
        : "empty_new",
    authorities: existing
      ? "existing_draft"
      : startBusiness?.authorities?.length
        ? "saved_business_authorities"
        : "empty_unselected",
    year: existing ? "existing_draft" : "default_current_period_year",
    month: existing
      ? "existing_draft"
      : initialMonth > 0
        ? "default_previous_completed_month"
        : previousAlreadyHasDraft
          ? "unselected_because_previous_has_draft"
          : "empty_unselected",
  });
  const [touched, setTouched] = useState(false);
  const [figuresTouched, setFiguresTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionErrorState] = useState<string | null>(null);
  const [errorScrollTick, setErrorScrollTick] = useState(0);
  const [setupErrorTick, setSetupErrorTick] = useState(0);
  const actionErrorRef = useRef<HTMLDivElement | null>(null);
  const setupErrorRef = useRef<HTMLParagraphElement | null>(null);
  const stepContentRef = useRef<HTMLDivElement | null>(null);

  const setActionError = useCallback((next: string | null) => {
    setActionErrorState(next);
    if (next) {
      setErrorScrollTick((tick) => tick + 1);
    }
  }, []);
  const [editingBusiness, setEditingBusiness] = useState(false);
  // Set after "Create return" for an SRB return: the Sindh services steps then
  // take over on this same screen.
  const [praSelected, setPraSelected] = useState(Boolean(initialPraDraftId));
  const [srbData, setSrbData] = useState<SrbFilingData | null>(null);
  const [praData, setPraData] = useState<Extract<Awaited<ReturnType<typeof getPraReturnAction>>, { success: true }>["data"] | null>(null);
  const [praCandidates, setPraCandidates] = useState<Extract<Awaited<ReturnType<typeof listPraLegacyCandidatesAction>>, { success: true }>["drafts"]>([]);
  const [praCandidateError, setPraCandidateError] = useState("");
  const [praLegacyDraftId, setPraLegacyDraftId] = useState("");
  const selectedAuthoritiesKey = authorities.join(",");
  useEffect(() => { setPraCandidates([]); setPraLegacyDraftId(""); setPraCandidateError(""); }, [registrationNo, year, month, selectedAuthoritiesKey]);
  // An invoice typed into the open form but not saved yet, and the "I had none" confirmations.
  const [manualDirty, setManualDirty] = useState(false);
  const [nilConfirmed, setNilConfirmed] = useState({
    SALES: false,
    PURCHASES: false,
  });
  const [bankSummary, setBankSummary] =
    useState<SalesTaxBankVerificationSummary | null>(null);
  const [bankAcknowledged, setBankAcknowledged] = useState(false);
  const onManualDirty = useCallback(
    (dirty: boolean) => setManualDirty(dirty),
    [],
  );

  const created = filingId !== null;
  const inInvoices =
    created && step >= SETUP_STEPS.length && step < BANK_STEP;
  const inBank = created && step === BANK_STEP;
  const inFinal =
    created && step >= FIGURES_STEP && step <= APPROVE_STEP;
  const inFbrConnect = created && step === FBR_CONNECT_STEP;
  const invoiceStep = step - SETUP_STEPS.length;
  const approvedNow = review?.approval?.current === true;
  const figuresDirty = JSON.stringify(figuresForm) !== savedFiguresJson;

  function invalidateClientApproval() {
    setReviewed(false);
    setReview((current) =>
      current?.approval
        ? { ...current, approval: { ...current.approval, current: false } }
        : current,
    );
  }

  const allSteps = useMemo(
    () => [
      ...SETUP_STEPS,
      ...INVOICE_STEPS,
      ...BANK_STEPS,
      ...FINAL_STEPS,
      ...(created ? FBR_CONNECT_STEPS : []),
    ],
    [created],
  );

  const stepLabelOf = useCallback(
    (index: number, stepsList = allSteps) =>
      stepsList[index] ?? `Step ${index + 1}`,
    [allSteps],
  );

  const fieldSnapshot = useCallback(
    (): Record<string, TraceFieldValue> => ({
      businessId: { value: businessId, origin: originsRef.current.businessId },
      businessName: {
        value: businessName,
        origin: originsRef.current.businessName,
      },
      registrationNo: {
        value: registrationNo,
        origin: originsRef.current.registrationNo,
      },
      authorities: {
        value: authorities,
        origin: originsRef.current.authorities,
      },
      year: { value: year, origin: originsRef.current.year },
      month: { value: month, origin: originsRef.current.month },
    }),
    [businessId, businessName, registrationNo, authorities, year, month],
  );

  const recordTrace = useCallback((payload: ClientTracePayload) => {
    emitClientTrace(payload, (entry) => {
      setTraceEntries((prev) => [...prev.slice(-199), entry]);
    });
  }, []);

  const initLoggedRef = useRef(false);
  useEffect(() => {
    if (initLoggedRef.current) return;
    initLoggedRef.current = true;
    recordTrace({
      scope: "wizard",
      event: "wizard_init",
      route: existing ? `/tax/sales-tax/${existing.filingId}` : "/tax/sales-tax/new",
      step,
      stepLabel: stepLabelOf(step),
      mode: existing ? "reopened_existing_draft" : "new_return_wizard",
      fields: fieldSnapshot(),
      data: {
        created,
        furthest,
        furthestLabel: stepLabelOf(furthest),
        selectionOrigin: traceContext?.selectionOrigin ?? null,
        queryBusinessParam: traceContext?.queryBusinessParam ?? null,
        totalBusinessesInDb: traceContext?.totalBusinessesInDb ?? null,
        existingFilingsForStartBusiness:
          traceContext?.existingFilingsForStartBusiness ?? null,
        existingHasSales: Boolean(existing?.invoices.sales),
        existingHasPurchases: Boolean(existing?.invoices.purchases),
        existingHasApproval: Boolean(existing?.review.approval),
        existingApprovalCurrent: existing?.review.approval?.current ?? false,
      },
    });
  }, [
    created,
    existing,
    fieldSnapshot,
    furthest,
    recordTrace,
    step,
    stepLabelOf,
    traceContext,
  ]);

  useEffect(() => {
    if (!actionError) return;
    recordTrace({
      scope: "wizard",
      event: "step_error_or_blocked",
      step,
      stepLabel: stepLabelOf(step),
      fields: fieldSnapshot(),
      data: { error: actionError },
    });
  }, [actionError, fieldSnapshot, recordTrace, step, stepLabelOf]);

  useEffect(() => {
    if (!actionError || errorScrollTick === 0) return;
    const raf = requestAnimationFrame(() => {
      actionErrorRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    });
    return () => cancelAnimationFrame(raf);
  }, [actionError, errorScrollTick]);

  useEffect(() => {
    if (!touched || setupErrorTick === 0) return;
    const raf = requestAnimationFrame(() => {
      const invalidField = stepContentRef.current?.querySelector<HTMLElement>(
        '[aria-invalid="true"]',
      );
      if (invalidField) {
        invalidField.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      setupErrorRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    });
    return () => cancelAnimationFrame(raf);
  }, [touched, setupErrorTick]);

  const isFbrFiling = Boolean(filingId) && !srbData && authorities[0] === "FBR";

  useEffect(() => {
    if (!filingId || !isFbrFiling) return;
    let cancelled = false;
    void getSalesTaxBankVerificationAction(filingId)
      .then((res) => {
        if (!cancelled && res.success) {
          const nextSummary = res.verification.summary;
          setBankSummary(nextSummary);
          if (
            nextSummary.hasStatements &&
            ((nextSummary.pendingSuggestedMatchCount ?? 0) > 0 ||
              nextSummary.unreviewedTransactionCount > 0)
          ) {
            setBankAcknowledged(false);
          }
        }
      })
      .catch(() => {
        // SalesTaxBankStep reports loading errors explicitly when visiting Step 8.
      });
    return () => {
      cancelled = true;
    };
  }, [filingId, isFbrFiling]);

  function handleInvoicesChange(next: SalesTaxInvoiceState) {
    setNilConfirmed((current) => {
      const nextSales = next.sales
        ? false
        : invoices.sales
          ? false
          : current.SALES;
      const nextPurchases = next.purchases
        ? false
        : invoices.purchases
          ? false
          : current.PURCHASES;
      if (nextSales === current.SALES && nextPurchases === current.PURCHASES) {
        return current;
      }
      return { SALES: nextSales, PURCHASES: nextPurchases };
    });
    setFurthest(previous => Math.min(previous, step));
    setInvoices(next);
    invalidateClientApproval();
    if (filingId && isFbrFiling) {
      void getSalesTaxBankVerificationAction(filingId)
        .then((res) => {
          if (res.success) {
            setBankSummary(res.verification.summary);
          }
        })
        .catch(() => {});
    }
    recordTrace({
      scope: "wizard",
      event: "invoices_changed",
      step,
      stepLabel: stepLabelOf(step),
      data: {
        filingId,
        salesFile: next.sales?.fileName ?? null,
        salesCount: next.sales?.invoiceCount ?? 0,
        purchasesFile: next.purchases?.fileName ?? null,
        purchasesCount: next.purchases?.invoiceCount ?? 0,
        problemsCount: next.problems.length,
      },
    });
  }

  const today = useMemo(
    () => new Date(currentYear, currentMonth - 1, 15),
    [currentYear, currentMonth],
  );
  const years = useMemo(
    () =>
      Array.from(
        { length: currentYear - EARLIEST_PERIOD_YEAR + 1 },
        (_, index) => currentYear - index,
      ),
    [currentYear],
  );

  const business = validateBusinessDetails({ businessName, registrationNo });
  const authorityCheck = validateAuthoritySelection(authorities);
  const periodCheck = validateRequestedPeriod(year, month, today);
  const pendingPraSetup = submitting && authorityCheck.ok && authorityCheck.value[0] === "PRA";
  useEffect(() => {
    if (!pendingPraSetup) return;
    // In-flight PRA setup must not be abandoned by history, links or unload.
    // Navigation API where available, popstate-sentinel fallback otherwise.
    const removeHistory = installPraHistoryGuard(() => true);
    const guardUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    const guardLink = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      if (!(event.target instanceof window.Element)) return;
      const link = event.target.closest("a[href]") as HTMLAnchorElement | null;
      if (!link || link.hasAttribute("download") || (link.target && link.target.toLowerCase() !== "_self")) return;
      const destination = new URL(link.href, window.location.href);
      if (destination.origin === window.location.origin && (destination.pathname !== window.location.pathname || destination.search !== window.location.search)) { event.preventDefault(); event.stopPropagation(); }
    };
    window.addEventListener("beforeunload", guardUnload);
    document.addEventListener("click", guardLink, true);
    return () => { removeHistory(); window.removeEventListener("beforeunload", guardUnload); document.removeEventListener("click", guardLink, true); };
  }, [pendingPraSetup]);

  const setupErrors: (string | null)[] = [
    business.ok === false ? business.error : null,
    authorityCheck.ok === false ? authorityCheck.error : null,
    periodCheck.ok === false ? periodCheck.error : null,
    null,
  ];
  const setupValid = setupErrors.every((error) => error === null);
  const periodLabel = periodCheck.ok ? formatPeriod(periodCheck.value) : "";

  const activeDigits = digitsOnly(
    business.ok ? business.value.registrationNo : registrationNo,
  );
  const selectedAuthority = authorityCheck.ok ? authorityCheck.value[0] : null;
  const draftsForBusinessAuthority = useMemo(() => {
    if (!activeDigits || !selectedAuthority) return [] as ExistingFilingSummary[];
    return existingFilings.filter(
      (f) =>
        digitsOnly(f.registrationNo) === activeDigits &&
        f.authority === selectedAuthority,
    );
  }, [activeDigits, existingFilings, selectedAuthority]);

  const matchingDraft = useMemo(() => {
    if (created || !periodCheck.ok) return null;
    return (
      draftsForBusinessAuthority.find(
        (f) =>
          f.periodYear === periodCheck.value.year &&
          f.periodMonth === periodCheck.value.month,
      ) ?? null
    );
  }, [created, draftsForBusinessAuthority, periodCheck]);

  function bankStepBlock(): string | null {
    if (!bankSummary?.hasStatements) {
      if (bankAcknowledged) return null;
      return "Upload a bank statement to verify your invoices, or tick the box below to continue without bank verification.";
    }
    const pendingMatches = bankSummary.pendingSuggestedMatchCount ?? 0;
    if (pendingMatches > 0) {
      return `Confirm or reject all ${pendingMatches} suggested invoice match${pendingMatches === 1 ? "" : "es"} before continuing.`;
    }
    if (bankSummary.unreviewedTransactionCount > 0) {
      return `Confirm or exclude all ${bankSummary.unreviewedTransactionCount} bank transaction${bankSummary.unreviewedTransactionCount === 1 ? "" : "s"} before continuing.`;
    }
    const remainingToAcknowledge =
      bankSummary.salesUnmatchedCount > 0 ||
      bankSummary.purchasesUnmatchedCount > 0 ||
      bankSummary.section73RiskCount > 0 ||
      (bankSummary?.section73CreditPending180dCount ?? 0) > 0 ||
      bankSummary.unmatchedCustomerReceiptCount > 0;
    if (!remainingToAcknowledge || bankAcknowledged) return null;
    return "Tick the confirmation box at the bottom of Bank verification to acknowledge the remaining credit/unmatched items before continuing.";
  }

  const bankBlockedForRail =
    !srbData && bankSummary !== null && bankStepBlock() !== null;

  // One rail for the whole wizard: the four setup steps, the three invoice
  // steps, bank verification, and the final figures/review steps.
  let progressLimit = furthest;
  if (created) {
    if (!invoices.sales && !nilConfirmed.SALES) progressLimit = Math.min(progressLimit, SETUP_STEPS.length);
    if (!invoices.purchases && !nilConfirmed.PURCHASES) progressLimit = Math.min(progressLimit, SETUP_STEPS.length + 1);
    if (invoiceStepBlock(2)) progressLimit = Math.min(progressLimit, BANK_STEP - 1);
    if (manualDirty) progressLimit = Math.min(progressLimit, step);
    if (bankBlockedForRail) progressLimit = Math.min(progressLimit, BANK_STEP);
    if (figuresDirty) progressLimit = Math.min(progressLimit, FIGURES_STEP);
    if (!approvedNow) progressLimit = Math.min(progressLimit, APPROVE_STEP);
  }
  const railItems: StepsRailItem[] = allSteps.map((label, index) => {
    const current = editingBusiness ? index === 0 : index === step;
    const blockedAtOrAfterBank = bankBlockedForRail && index >= BANK_STEP;
    const completed = created
      ? !current && !blockedAtOrAfterBank && index < progressLimit
      : !current &&
        index <= REVIEW_STEP &&
        index < Math.max(step, Math.min(furthest, REVIEW_STEP)) &&
        setupErrors.slice(0, index + 1).every(error => error === null);
    const provincialBank = index === BANK_STEP && !created && authorities.length === 1 && ["PRA", "SRB", "KPRA"].includes(authorities[0]);
    return { label: provincialBank ? "Bank Intelligence" : label, completed, current, canNavigate: !submitting && (created || index <= REVIEW_STEP) };
  });

  const summaryRows = [
    {
      label: "Business",
      value: business.ok ? business.value.businessName : businessName.trim(),
    },
    { label: "STRN", value: business.ok ? business.value.registrationNo : "" },
    {
      label: "Authority",
      value:
        (step >= 1 || created) && authorityCheck.ok
          ? authorityCheck.value.map(getAuthorityName).join(", ")
          : "",
    },
    {
      label: "Return month",
      value: (step >= 2 || created) && periodCheck.ok ? periodLabel : "",
    },
    ...(created && dueDates
      ? [
          { label: "Annex-C due", value: formatIsoDate(dueDates.annexC) },
          { label: "Payment due", value: formatIsoDate(dueDates.payment) },
          { label: "Return due", value: formatIsoDate(dueDates.returnFiling) },
        ]
      : []),
    ...(created ? invoiceSummaryRows(invoices) : []),
    ...(created && bankSummary?.hasStatements
      ? [
          {
            label: "Bank matched",
            value: `Sales ${bankSummary.salesMatchedCount}/${bankSummary.salesTotalCount} · Purchases ${bankSummary.purchasesMatchedCount}/${bankSummary.purchasesTotalCount}`,
          },
        ]
      : []),
    ...(step >= APPROVE_STEP && review?.estimate.canEstimate
      ? [
          {
            label: "Estimated payable",
            value: formatRupees(review.estimate.balancePayable ?? 0),
          },
          { label: "Approved", value: approvedNow ? "Yes" : "Not yet" },
        ]
      : []),
  ];

  function finalBlockers(): string[] {
    if (step === FIGURES_STEP) {
      const uiErr = validateFiguresStepUi(figuresForm);
      return uiErr ? [uiErr] : [];
    }
    if (!review) return [];
    if (!review.estimate.canEstimate) {
      return [
        "The estimate cannot be prepared yet. Read the message on this step.",
      ];
    }
    if (approvedNow) return [];
    return reviewed
      ? []
      : ["Tick the box to confirm that you have reviewed the return."];
  }

  /** Why the person cannot leave the given invoice step (0, 1 or 2) yet, or null. */
  function invoiceStepBlock(from: number): string | null {
    if (from < 2) {
      if (manualDirty) {
        return "You have an invoice that is not saved yet. Save it, or press Cancel, before you go on.";
      }
      const kind = from === 0 ? "SALES" : "PURCHASES";
      const info = kind === "SALES" ? invoices.sales : invoices.purchases;
      const word = kind === "SALES" ? "sales" : "purchases";
      if (!info && !nilConfirmed[kind]) {
        return `Upload your ${word} file, type your ${word} invoices in, or tick the box to confirm that you had none this month.`;
      }
      return null;
    }
    const { mustFix } = problemCounts(invoices);
    if (mustFix > 0) {
      return `${mustFix} problem${mustFix === 1 ? "" : "s"} still to fix. Fix the file or the typed invoices, then come back here.`;
    }
    if (!invoices.sales && !invoices.purchases) {
      return "Add at least one invoice file or typed invoice.";
    }
    return null;
  }

  /** Why a move from the current step to `target` is not allowed, or null. */
  function moveBlock(target: number): string | null {
    if (target === step) return null;
    if (inBank && target > step) {
      return bankStepBlock();
    }
    if (target > BANK_STEP && bankSummary) {
      const bankErr = bankStepBlock();
      if (bankErr) return bankErr;
    }
    if (created && step === FIGURES_STEP && target > step) {
      const figuresErr = validateFiguresStepUi(figuresForm);
      if (figuresErr) {
        setFiguresTouched(true);
        return figuresErr;
      }
    }
    if (!inInvoices) return null;
    // Unsaved typing is lost by leaving in any direction.
    if (invoiceStep < 2 && manualDirty) return invoiceStepBlock(invoiceStep);
    if (target < step) return null;
    for (let from = step; from < Math.min(target, BANK_STEP); from += 1) {
      const reason = invoiceStepBlock(from - SETUP_STEPS.length);
      if (reason) return reason;
    }
    return null;
  }

  const blockers = inInvoices
    ? invoiceStepBlock(invoiceStep)
      ? [invoiceStepBlock(invoiceStep) as string]
      : invoiceStep < 2 &&
          !(invoiceStep === 0 ? invoices.sales : invoices.purchases)
        ? []
        : invoiceBlockers(invoices, invoiceStep)
    : inBank
      ? bankStepBlock()
        ? [bankStepBlock() as string]
        : []
      : inFinal
        ? finalBlockers()
        : setupErrors[step]
          ? [setupErrors[step] as string]
          : [];

  function moveTo(next: number) {
    setStep(next);
    setFurthest((value) => Math.max(value, next));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  /** Loads the saved month again so the review shows the files as they are now. */
  async function refreshReview() {
    if (!filingId) return;
    setReviewLoading(true);
    try {
      const loaded = await getSalesTaxFilingAction(filingId);
      if (loaded.success) {
        setInvoices(loaded.invoices);
        setReview(loaded.review);
      } else {
        setActionError(loaded.error);
      }
    } catch {
      setActionError("Could not prepare your estimate. Please try again.");
    } finally {
      setReviewLoading(false);
    }
  }

  async function handleSaveFigures() {
    if (!filingId || submitting) return;
    const uiError = validateFiguresStepUi(figuresForm);
    if (uiError) {
      setFiguresTouched(true);
      setActionError(uiError);
      return;
    }
    setFiguresTouched(false);
    setSubmitting(true);
    setActionError(null);
    try {
      const saved = await saveSalesTaxFiguresAction(filingId, figuresForm);
      if (saved.success === false) {
        setFiguresTouched(true);
        setActionError(saved.error);
        return;
      }
      setSavedFiguresJson(JSON.stringify(figuresForm));
      setReview(saved.review);
      setReviewed(false);
      recordTrace({
        scope: "wizard",
        event: "figures_saved",
        step: APPROVE_STEP,
        stepLabel: stepLabelOf(APPROVE_STEP),
        data: {
          filingId,
          canEstimate: saved.review.estimate.canEstimate,
          balancePayable: saved.review.estimate.balancePayable ?? null,
        },
      });
      moveTo(APPROVE_STEP);
    } catch {
      setActionError("Could not save your figures. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleApprove() {
    if (!filingId || submitting || !reviewed) return;
    setSubmitting(true);
    setActionError(null);
    try {
      const approved = await approveSalesTaxReturnAction(filingId, reviewed);
      if (approved.success === false) {
        setActionError(approved.error);
        return;
      }
      setReview(approved.review);
      setReviewed(false);
      setFurthest((current) => Math.max(current, FBR_CONNECT_STEP));
      recordTrace({
        scope: "wizard",
        event: "return_approved",
        step,
        stepLabel: stepLabelOf(step),
        data: {
          filingId,
          approvalCurrent: approved.review.approval?.current ?? false,
          approvedAt: approved.review.approval?.approvedAt ?? null,
        },
      });
    } catch {
      setActionError("Could not approve this return. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  function goNext() {
    setActionError(null);
    if (step < SETUP_STEPS.length && setupErrors[step] !== null) {
      setTouched(true);
      setSetupErrorTick((tick) => tick + 1);
      recordTrace({
        scope: "wizard",
        event: "step_blocked_validation",
        step,
        stepLabel: stepLabelOf(step),
        fields: fieldSnapshot(),
        data: { trigger: "continue", reason: setupErrors[step] },
      });
      return;
    }
    setTouched(false);
    if (created && step === FIGURES_STEP) {
      void handleSaveFigures();
      return;
    }
    const blocked = moveBlock(step + 1);
    if (blocked) {
      setActionError(blocked);
      return;
    }
    const last = created ? APPROVE_STEP : REVIEW_STEP;
    const target = Math.min(step + 1, last);
    recordTrace({
      scope: "wizard",
      event: "step_transition",
      step: target,
      stepLabel: stepLabelOf(target),
      fields: fieldSnapshot(),
      data: {
        trigger: "continue",
        fromStep: step,
        fromLabel: stepLabelOf(step),
        toStep: target,
        toLabel: stepLabelOf(target),
        created,
        alreadyStarted,
        furthest: Math.max(furthest, target),
      },
    });
    moveTo(target);
  }

  function goBack() {
    setActionError(null);
    setTouched(false);
    const blocked = moveBlock(step - 1);
    if (blocked) {
      setActionError(blocked);
      return;
    }
    if (created && step <= 1) {
      recordTrace({
        scope: "wizard",
        event: "step_transition",
        step: 0,
        stepLabel: stepLabelOf(0),
        fields: fieldSnapshot(),
        data: { trigger: "back_to_edit_business", fromStep: step, created },
      });
      setEditingBusiness(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    const target = Math.max(step - 1, created ? 1 : 0);
    recordTrace({
      scope: "wizard",
      event: "step_transition",
      step: target,
      stepLabel: stepLabelOf(target),
      fields: fieldSnapshot(),
      data: {
        trigger: "back",
        fromStep: step,
        fromLabel: stepLabelOf(step),
        toStep: target,
        toLabel: stepLabelOf(target),
        created,
      },
    });
    setStep(target);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function toggleAuthority(code: string) {
    originsRef.current.authorities = "user_toggled";
    setAuthorities((current) => {
      // PRA is one authority per return; do not let a saved FBR selection
      // silently take priority over an explicit PRA choice.
      const next = code === "PRA" || code === "KPRA"
        ? (current.length === 1 && current.includes(code) ? [] : [code])
        : current.includes(code)
          ? current.filter((item) => item !== code)
          : [...current.filter((item) => item !== "PRA" && item !== "KPRA"), code];
      recordTrace({
        scope: "wizard",
        event: "field_changed",
        step,
        stepLabel: stepLabelOf(step),
        fields: {
          ...fieldSnapshot(),
          authorities: { value: next, origin: "user_toggled" },
        },
        data: { changedField: "authorities", toggledCode: code },
      });
      return next;
    });
  }

  async function handleCreate() {
    if (!setupValid || submitting) return;
    if (!business.ok || !authorityCheck.ok || !periodCheck.ok) return;
    setSubmitting(true);
    setActionError(null);
    const sameBusiness =
      startBusiness !== null &&
      digitsOnly(startBusiness.registrationNo) ===
        digitsOnly(business.value.registrationNo);
    recordTrace({
      scope: "wizard",
      event: "create_return_click",
      step,
      stepLabel: stepLabelOf(step),
      fields: fieldSnapshot(),
      data: {
        sameBusinessAsPrefill: sameBusiness,
        startBusinessId: startBusiness?.id ?? null,
        selectedAuthority: authorityCheck.value[0],
        selectedYear: periodCheck.value.year,
        selectedMonth: periodCheck.value.month,
      },
    });
    try {
      // The saved business is changed only while its number stays the same;
      // another number is another business and gets its own return.
      const saved = await saveSalesTaxProfileAction({
        businessId: sameBusiness ? startBusiness.id : null,
        businessName: business.value.businessName,
        registrationNo: business.value.registrationNo,
        authorities: authorityCheck.value,
      });
      if (!saved.success) {
        recordTrace({
          scope: "wizard",
          event: "create_return_profile_error",
          step,
          data: { error: saved.error },
        });
        setActionError(saved.error);
        return;
      }
      setBusinessId(saved.businessId);
      originsRef.current.businessId = sameBusiness
        ? "matched_saved_business"
        : "saved_by_strn_or_created";
      // PRA has a dedicated transactional lifecycle and may need an explicit
      // owner-selected legacy draft. Never send it through FBR/SRB loaders.
      if (authorityCheck.value[0] === "PRA") {
        const startedPra = await startPraReturnAction({ businessId: saved.businessId, year: periodCheck.value.year, month: periodCheck.value.month, ...(praLegacyDraftId ? { legacyDraftId: praLegacyDraftId } : {}) });
        if (startedPra.success === false) {
          setActionError(startedPra.error);
          // A failed link must not leave an invisible or stale choice active
          // when the candidate list changes or the refresh itself fails.
          setPraLegacyDraftId("");
          setPraCandidates([]);
          const candidates = await listPraLegacyCandidatesAction({ businessId: saved.businessId, year: periodCheck.value.year, month: periodCheck.value.month });
          if (candidates.success) { setPraCandidates(candidates.drafts); setPraCandidateError(""); }
          else { setPraCandidates([]); setPraCandidateError(candidates.error); }
          return;
        }
        const loaded = await getPraReturnAction(startedPra.filingId);
        if (loaded.success === false) { setActionError(loaded.error); return; }
        setPraData(loaded.data);
        return;
      }
      // One return per authority; the first selected authority is started
      // here. Further authorities arrive with their own phases.
      const started = await startSalesTaxMonthAction({
        businessId: saved.businessId,
        authority: authorityCheck.value[0],
        year: periodCheck.value.year,
        month: periodCheck.value.month,
      });
      if (!started.success) {
        recordTrace({
          scope: "wizard",
          event: "create_return_month_error",
          step,
          data: { error: started.error },
        });
        setActionError(started.error);
        return;
      }
      if (authorityCheck.value[0] === "KPRA") { window.location.assign("/tax/sales-tax/" + started.id); return; }
      // An SRB return has its own steps; they open on this same screen.
      if (authorityCheck.value[0] === "SRB") {
        const srbLoaded = await getSrbFilingAction(started.id);
        if (!srbLoaded.success) {
          setActionError(srbLoaded.error);
          return;
        }
        recordTrace({
          scope: "wizard",
          event: "create_return_opened_srb",
          step: SETUP_STEPS.length,
          stepLabel: "Sales invoices",
          mode: started.alreadyExisted
            ? "opened_existing_srb_draft"
            : "created_new_srb_draft",
          fields: fieldSnapshot(),
          data: {
            filingId: started.id,
            alreadyExisted: started.alreadyExisted,
            salesLines: srbLoaded.data.state.sales.length,
            purchaseLines: srbLoaded.data.state.purchases.length,
            hasApproval: Boolean(srbLoaded.data.state.review.approval),
          },
        });
        setAlreadyStarted(started.alreadyExisted);
        setSrbData(srbLoaded.data);
        return;
      }
      // Load the month as it is stored (an existing month may have files),
      // then start at Sales invoices (Step 5) on this same screen. Never jump
      // straight to Review return (Step 10) even when an existing draft has an
      // earlier approval. The address is left alone: changing it would reload.
      const loaded = await getSalesTaxFilingAction(started.id);
      if (!loaded.success) {
        setActionError(loaded.error);
        return;
      }
      const initialForm = figuresToForm(loaded.review.figures);
      setInvoices(loaded.invoices);
      setReview(loaded.review);
      setFiguresForm(initialForm);
      setSavedFiguresJson(JSON.stringify(initialForm));
      setDueDates(loaded.filing.dueDates);
      setAlreadyStarted(started.alreadyExisted);
      setFilingId(started.id);
      const next = SETUP_STEPS.length;
      const reached = furthestReachedStep(loaded.invoices, loaded.review);
      setStep(next);
      setFurthest(reached);
      recordTrace({
        scope: "wizard",
        event: "create_return_loaded_fbr",
        step: next,
        stepLabel: stepLabelOf(next),
        mode: started.alreadyExisted
          ? "opened_existing_fbr_draft"
          : "created_new_fbr_draft",
        fields: fieldSnapshot(),
        data: {
          filingId: started.id,
          alreadyExisted: started.alreadyExisted,
          hasSales: Boolean(loaded.invoices.sales),
          salesCount: loaded.invoices.sales?.invoiceCount ?? 0,
          hasPurchases: Boolean(loaded.invoices.purchases),
          purchasesCount: loaded.invoices.purchases?.invoiceCount ?? 0,
          hasApproval: Boolean(loaded.review.approval),
          approvalCurrent: loaded.review.approval?.current ?? false,
          landingStep: next,
          landingLabel: stepLabelOf(next),
          furthestReached: reached,
          furthestLabel: stepLabelOf(reached),
          reason: started.alreadyExisted
            ? "Existing draft matched business+authority+month; landed cleanly at Step 5 (Sales invoices) with furthest preserved."
            : "New month created; landed at Step 5 (Sales invoices).",
        },
      });
    } catch {
      setActionError(
        "Something went wrong while creating your return. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  /** Saves corrected business details of a return that already exists. */
  async function handleSaveBusiness() {
    if (!business.ok || !filingId || submitting) {
      setTouched(true);
      setSetupErrorTick((tick) => tick + 1);
      return;
    }
    setSubmitting(true);
    setActionError(null);
    try {
      const saved = await saveSalesTaxProfileAction({
        businessId,
        businessName: business.value.businessName,
        registrationNo: business.value.registrationNo,
        // Keep the saved authorities; they are fixed once a return exists.
        authorities: authorityCheck.ok ? authorityCheck.value : ["FBR"],
      });
      if (!saved.success) {
        setActionError(saved.error);
        return;
      }
      // The checks compare the file with the registration number, so run
      // them again against the corrected number.
      const loaded = await getSalesTaxFilingAction(filingId);
      if (loaded.success) {
        setInvoices(loaded.invoices);
        setReview(loaded.review);
      }
      recordTrace({
        scope: "wizard",
        event: "business_details_saved",
        step,
        stepLabel: stepLabelOf(step),
        fields: fieldSnapshot(),
        data: { filingId, businessId },
      });
      setEditingBusiness(false);
      setTouched(false);
    } catch {
      setActionError("Could not save your business details. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  function renderBusiness() {
    return (
      <div className="space-y-6">
        <StepHeading
          eyebrow={editingBusiness ? "Business details" : "Step 1"}
          title="Tell us about your business"
          description="Use the details on your sales tax registration certificate."
        />
        {!editingBusiness &&
          startBusiness !== null &&
          (businessName.trim().length > 0 || registrationNo.trim().length > 0) && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amanah/20 bg-amanah/5 p-3 text-xs text-foreground">
              <span>
                Pre-filled from your saved business profile. Keep these details
                for a new month, or clear them to file for another business.
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 bg-background text-xs"
                onClick={() => {
                  originsRef.current.businessId = "user_cleared";
                  originsRef.current.businessName = "user_cleared";
                  originsRef.current.registrationNo = "user_cleared";
                  originsRef.current.authorities = "user_cleared";
                  originsRef.current.month = "user_cleared";
                  setBusinessName("");
                  setRegistrationNo("");
                  setAuthorities([]);
                  setMonth(0);
                  setTouched(false);
                  setActionError(null);
                  recordTrace({
                    scope: "wizard",
                    event: "clear_business_fields",
                    step,
                    stepLabel: stepLabelOf(step),
                    fields: {
                      ...fieldSnapshot(),
                      businessName: { value: "", origin: "user_cleared" },
                      registrationNo: { value: "", origin: "user_cleared" },
                      authorities: { value: [], origin: "user_cleared" },
                      month: { value: 0, origin: "user_cleared" },
                    },
                  });
                }}
              >
                Clear to enter another business
              </Button>
            </div>
          )}
        <div className="space-y-4">
          <label className="block space-y-1.5 text-sm font-medium text-foreground">
            <span>
              Business name
              <span aria-hidden="true" className="ml-0.5 text-destructive">
                *
              </span>
            </span>
            <input
              value={businessName}
              onChange={(event) => {
                originsRef.current.businessName = "user_edited";
                setBusinessName(event.target.value);
              }}
              placeholder="e.g. Technexia Traders"
              maxLength={120}
              required
              aria-required="true"
              aria-invalid={touched && !businessName.trim()}
              autoComplete="organization"
              className={cn(
                inputClass,
                touched && !businessName.trim() && "border-destructive",
              )}
            />
          </label>
          <label className="block space-y-1.5 text-sm font-medium text-foreground">
            <span>
              Sales tax registration number (STRN)
              <span aria-hidden="true" className="ml-0.5 text-destructive">
                *
              </span>
            </span>
            <input
              value={registrationNo}
              onChange={(event) => {
                originsRef.current.registrationNo = "user_edited";
                setRegistrationNo(event.target.value);
              }}
              placeholder="e.g. 3277876123456"
              inputMode="numeric"
              maxLength={30}
              required
              aria-required="true"
              aria-invalid={touched && business.ok === false}
              className={cn(
                inputClass,
                touched &&
                  businessName.trim().length > 0 &&
                  business.ok === false &&
                  "border-destructive",
              )}
            />
            <span className="block text-xs font-normal text-muted-foreground">
              Digits, dashes and spaces are fine. We keep it for your records
              and to cross-check your invoices.
            </span>
          </label>
        </div>
      </div>
    );
  }

  function renderAuthorities() {
    return (
      <div className="space-y-6">
        <StepHeading
          eyebrow="Step 2"
          title="Where do you file sales tax?"
          description="Goods are filed with FBR and services with the provincial boards. Each authority has its own return."
        />
        {created && (
          <p className="rounded-xl border border-amanah/20 bg-amanah/5 p-3 text-sm text-foreground">
            Authority is locked once a return is created. Start a{" "}
            <Link href="/tax/sales-tax/new" className="font-medium underline">
              New return
            </Link>{" "}
            if you need to file with another authority.
          </p>
        )}
        <div className={cn("grid gap-3 sm:grid-cols-2", created && "opacity-80")}>
          {AUTHORITIES.map((authority) =>
            authority.enabled ? (
              <SelectableCard
                key={authority.code}
                icon={Landmark}
                label={authority.name}
                hint={authority.scope}
                selected={authorities.includes(authority.code)}
                onClick={() => {
                  if (!created) toggleAuthority(authority.code);
                }}
              />
            ) : (
              <div
                key={authority.code}
                aria-disabled="true"
                className="flex items-start gap-3 rounded-xl border border-dashed bg-muted/20 p-3.5 text-sm opacity-70"
              >
                <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border bg-muted/30 text-muted-foreground">
                  <Landmark className="h-[18px] w-[18px]" />
                </span>
                <span className="flex-1">
                  <span className="block font-medium text-muted-foreground">
                    {authority.name}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {authority.scope} · Coming soon
                  </span>
                </span>
              </div>
            ),
          )}
        </div>
        {authorities.length > 1 && (
          <p className="rounded-xl border border-amanah/20 bg-amanah/5 p-3 text-sm text-foreground">
            Each authority has its own return. We start the first one now. Start
            the others afterwards from New return.
          </p>
        )}
      </div>
    );
  }

  function renderMonth() {
    return (
      <div className="space-y-6">
        <StepHeading
          eyebrow="Step 3"
          title="Which month is this return for?"
          description={
            initialMonth > 0
              ? "Pick the month your invoices belong to. The month that just ended is selected for you."
              : "Pick the month your invoices belong to."
          }
        />
        {created && (
          <p className="rounded-xl border border-amanah/20 bg-amanah/5 p-3 text-sm text-foreground">
            Return month is locked once a return is created. Start a{" "}
            <Link href="/tax/sales-tax/new" className="font-medium underline">
              New return
            </Link>{" "}
            to file for a different month.
          </p>
        )}
        <div className="space-y-2">
          <span className="text-sm font-medium text-foreground">Year</span>
          <div className="flex flex-wrap gap-2">
            {years.slice(0, 6).map((value) => (
              <button
                key={value}
                type="button"
                disabled={created}
                onClick={() => {
                  if (!created) {
                    originsRef.current.year = "user_selected";
                    setYear(value);
                    recordTrace({
                      scope: "wizard",
                      event: "field_changed",
                      step,
                      stepLabel: stepLabelOf(step),
                      fields: {
                        ...fieldSnapshot(),
                        year: { value, origin: "user_selected" },
                      },
                      data: { changedField: "year" },
                    });
                  }
                }}
                className={cn(
                  "rounded-full border px-4 py-2 text-sm font-medium transition-colors",
                  year === value
                    ? "border-amanah bg-amanah text-white shadow-sm"
                    : "border-border bg-card text-foreground hover:border-amanah/40",
                  created && year !== value && "cursor-not-allowed opacity-50",
                )}
              >
                {value}
              </button>
            ))}
            {years.length > 6 && (
              <select
                aria-label="Earlier years"
                disabled={created}
                value={years.slice(0, 6).includes(year) ? "" : String(year)}
                onChange={(event) => {
                  if (!created && event.target.value) {
                    const nextYear = Number(event.target.value);
                    originsRef.current.year = "user_selected";
                    setYear(nextYear);
                    recordTrace({
                      scope: "wizard",
                      event: "field_changed",
                      step,
                      stepLabel: stepLabelOf(step),
                      fields: {
                        ...fieldSnapshot(),
                        year: { value: nextYear, origin: "user_selected" },
                      },
                      data: { changedField: "year" },
                    });
                  }
                }}
                className="rounded-full border bg-card px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-60"
              >
                <option value="">Earlier…</option>
                {years.slice(6).map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
        <div className="space-y-2">
          <span className="text-sm font-medium text-foreground">Month</span>
          <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
            {Array.from({ length: 12 }, (_, index) => index + 1).map(
              (value) => {
                const future =
                  year > currentYear ||
                  (year === currentYear && value > currentMonth);
                const selected = month === value;
                const hasExistingDraft = draftsForBusinessAuthority.some(
                  (f) => f.periodYear === year && f.periodMonth === value,
                );
                return (
                  <button
                    key={value}
                    type="button"
                    disabled={future}
                    aria-disabled={created || future}
                    onClick={() => {
                      if (!created && !future) {
                        originsRef.current.month = "user_selected";
                        setMonth(value);
                        recordTrace({
                          scope: "wizard",
                          event: "field_changed",
                          step,
                          stepLabel: stepLabelOf(step),
                          fields: {
                            ...fieldSnapshot(),
                            month: { value, origin: "user_selected" },
                          },
                          data: {
                            changedField: "month",
                            hasExistingDraft,
                          },
                        });
                      }
                    }}
                    className={cn(
                      "relative rounded-xl border-2 px-3 py-3 text-sm font-medium transition-all duration-150",
                      selected
                        ? "border-amanah bg-amanah/5 text-amanah shadow-sm"
                        : "border-border bg-card text-foreground hover:border-amanah/35 hover:shadow-sm",
                      (future || (created && !selected)) &&
                        "cursor-not-allowed opacity-40 hover:border-border hover:shadow-none",
                      created && selected && "cursor-default",
                    )}
                  >
                    {selected && (
                      <span className="absolute right-1.5 top-1.5 flex h-[18px] w-[18px] items-center justify-center rounded-full bg-amanah text-white">
                        <Check className="h-3 w-3" />
                      </span>
                    )}
                    <span className="block">{monthName(value)}</span>
                    {!created && hasExistingDraft && (
                      <span className="mt-1 inline-block rounded-full border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                        Draft exists
                      </span>
                    )}
                  </button>
                );
              },
            )}
          </div>
          {!created && matchingDraft && (
            <div className="space-y-1.5 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
              <p>
                A draft for <span className="font-medium">{periodLabel}</span> (
                {getAuthorityName(matchingDraft.authority)}) already exists in
                your database for{" "}
                <span className="font-medium">
                  {matchingDraft.businessName || businessName}
                </span>
                . Continuing opens that existing draft instead of creating a new
                one.
              </p>
              <div className="flex flex-wrap gap-3 font-medium underline">
                <Link href={`/tax/sales-tax/${matchingDraft.id}`}>
                  Open existing draft directly
                </Link>
                <Link href="/tax/sales-tax">
                  View or delete it on Sales Tax dashboard
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  function renderReview() {
    const rows: { label: string; value: string }[] = [
      {
        label: "Business",
        value: business.ok ? business.value.businessName : "",
      },
      {
        label: "STRN",
        value: business.ok ? business.value.registrationNo : "",
      },
      {
        label: "Authority",
        value: authorityCheck.ok
          ? authorityCheck.value.map(getAuthorityName).join(", ")
          : "",
      },
      { label: "Return month", value: periodLabel },
    ];
    return (
      <div className="space-y-6">
        <StepHeading
          eyebrow="Step 4"
          title={
            created
              ? "Return setup summary"
              : matchingDraft
                ? "Existing draft found for this month"
                : "Check and create your return"
          }
          description={
            created
              ? "Your return is already created with these details. Edit business details on Step 1 if needed, or click Continue to go back to your invoices."
              : matchingDraft
                ? "This business already has a draft return for this authority and month. Go back to change the business or month, or open that existing draft below."
                : "Make sure these details are right. You can go back and change any of them."
          }
        />
        <dl className="divide-y rounded-xl border bg-card">
          {rows.map((row) => (
            <div
              key={row.label}
              className="flex items-start justify-between gap-4 px-4 py-3 text-sm"
            >
              <dt className="text-muted-foreground">{row.label}</dt>
              <dd className="text-right font-medium text-foreground">
                {row.value}
              </dd>
            </div>
          ))}
        </dl>
        {authorityCheck.ok && authorityCheck.value[0] === "PRA" && praCandidates.length > 0 && (
          <fieldset className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4">
            <legend className="font-semibold">Review overlapping PRA preparation drafts</legend>
            <p className="text-sm">Choose a matching complete-month draft explicitly. Records are not copied or merged. Non-monthly, ambiguous or differently formatted records remain available in the legacy draft list.</p>
            {praCandidates.map((item) => <div key={item.id} className="space-y-1 text-sm">
              <label className="flex gap-2">
                <input type="radio" name="pra-legacy-draft" value={item.id} disabled={!item.linkable || submitting} checked={praLegacyDraftId === item.id} onChange={() => setPraLegacyDraftId(item.id)} />
                <span>{item.businessName} · {item.registrationNo} · {item.periodStart} to {item.periodEnd}{item.branchBusinessId ? ` · Branch ${item.branchBusinessId}` : ""} · {item.linkable ? "Eligible for explicit linking" : "Manual review required; cannot link automatically"}</span>
              </label>
              <Link href={`/tax/sales-tax/new?praDraft=${encodeURIComponent(item.id)}`} target="_blank" rel="noopener noreferrer" className="ml-5 underline">Review this saved preparation draft in a new tab</Link>
            </div>)}
          </fieldset>
        )}
        {praCandidateError && <p role="alert" className="text-sm text-amber-900">{praCandidateError}</p>}
        <p
          className={cn(
            "rounded-xl border p-3 text-sm",
            matchingDraft && !created
              ? "border-amber-300 bg-amber-50 text-amber-950"
              : "border-amanah/20 bg-amanah/5 text-foreground",
          )}
        >
          {created
            ? "Click Continue below to go back to Sales invoices, or click any step on the left to jump directly to it."
            : matchingDraft
              ? `An existing ${matchingDraft.approval === "current" ? "approved " : ""}draft already exists for ${periodLabel} (${getAuthorityName(matchingDraft.authority)}). Clicking "Open existing draft" opens it at Step 5 (Sales invoices).`
              : authorityCheck.ok && authorityCheck.value[0] === "KPRA"
                ? "Create a local KPRA services worksheet for this month."
                : authorityCheck.ok && authorityCheck.value[0] === "SRB"
                ? "This creates a draft return for the month. Nothing is filed with SRB. Next, you will enter your sales and purchase invoices."
                : authorityCheck.ok && authorityCheck.value[0] === "PRA"
                  ? "This creates a local monthly PRA draft only. Nothing is calculated as an official liability, filed or paid."
                  : "This creates a draft return for the month. Nothing is filed with FBR. Next, you will upload your sales and purchase invoices."}
        </p>
      </div>
    );
  }

  function renderStep() {
    if (editingBusiness) return renderBusiness();
    if ((inInvoices || inBank || inFinal || inFbrConnect) && filingId) {
      if (inFbrConnect) {
        return (
          <FbrConnectStep
            filingId={filingId}
            stepNumber={step + 1}
            onError={setActionError}
          />
        );
      }
      if (inBank) {
        return (
          <SalesTaxBankStep
            filingId={filingId}
            stepNumber={step + 1}
            acknowledgedSkipOrWarnings={bankAcknowledged}
            highlightAckError={Boolean(actionError && !bankAcknowledged)}
            onAcknowledgeChange={(checked) => {
              setBankAcknowledged(checked);
              if (checked) setActionError(null);
            }}
            onVerificationChange={(nextSummary) => {
              setBankSummary(nextSummary);
              if (
                nextSummary.hasStatements &&
                ((nextSummary.pendingSuggestedMatchCount ?? 0) > 0 ||
                  nextSummary.unreviewedTransactionCount > 0)
              ) {
                setBankAcknowledged(false);
              }
            }}
            onError={setActionError}
          />
        );
      }
      if (inFinal) {
        if (step === FIGURES_STEP) {
          return (
            <FiguresStep
              stepNumber={step + 1}
              form={figuresForm}
              showRequiredErrors={figuresTouched}
              onChange={(next) => {
                setFiguresForm(next);
                if (JSON.stringify(next) !== savedFiguresJson) {
                  invalidateClientApproval();
                }
                if (actionError) setActionError(null);
              }}
            />
          );
        }
        return (
          <ReviewStep
            stepNumber={step + 1}
            review={review}
            loading={reviewLoading}
            paymentDue={dueDates?.payment ?? null}
            period={{ year, month }}
            todayIso={todayIso}
            reviewed={reviewed}
            onReviewed={setReviewed}
            bankSummary={bankSummary}
          />
        );
      }
      if (invoiceStep === 2) {
        return (
          <CheckStep
            invoices={invoices}
            stepNumber={SETUP_STEPS.length + 3}
            onGoToInvoiceStep={(index) => {
              setActionError(null);
              moveTo(SETUP_STEPS.length + index);
            }}
          />
        );
      }
      return (
        <UploadStep
          key={invoiceStep}
          filingId={filingId}
          kind={invoiceStep === 0 ? "SALES" : "PURCHASES"}
          stepNumber={step + 1}
          period={{ year, month }}
          invoices={invoices}
          onInvoices={handleInvoicesChange}
          onError={setActionError}
          onDirtyChange={onManualDirty}
          nilConfirmed={nilConfirmed[invoiceStep === 0 ? "SALES" : "PURCHASES"]}
          highlightNilError={Boolean(
            actionError &&
              !nilConfirmed[invoiceStep === 0 ? "SALES" : "PURCHASES"],
          )}
          onNilConfirmedChange={(confirmed) => {
            setNilConfirmed((current) => ({
              ...current,
              [invoiceStep === 0 ? "SALES" : "PURCHASES"]: confirmed,
            }));
            if (confirmed) setActionError(null);
          }}
        />
      );
    }
    return [renderBusiness, renderAuthorities, renderMonth, renderReview][
      step
    ]();
  }

  const businessError = setupErrors[0];

  if (praData) return <PraReturnFlow data={praData} todayIso={todayIso ?? ""} />;

  if (praSelected && !existing) {
    return <div className="space-y-4">
      <Button type="button" variant="outline" onClick={() => {
        if (window.confirm("Leave PRA preparation? Unsaved changes will be lost.")) setPraSelected(false);
      }}>Back to sales tax setup</Button>
      <PraPreparationWorkspace todayIso={todayIso ?? ""} initialBusiness={{ businessName, registrationNo }} initialDraftId={initialPraDraftId} />
    </div>;
  }

  if (srbData) {
    return (
      <SrbFlow
        data={srbData}
        title={
          existing
            ? `Sales tax return · ${periodLabel}`
            : "New sales tax return"
        }
        alreadyStarted={alreadyStarted}
      />
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <TaxRocketLogo showWordmark={false} />
          <div>
            <h1 className="text-lg font-semibold text-foreground">
              {existing
                ? `Sales tax return · ${periodLabel}`
                : "New sales tax return"}
            </h1>
            <p className="text-xs text-muted-foreground">
              One simple question at a time.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <SalesTaxTraceButton
            localEntries={traceEntries}
            onClearedLocal={() => setTraceEntries([])}
          />
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="text-xs text-muted-foreground"
          >
            <Link href="/tax/sales-tax" onClick={(event) => { if (pendingPraSetup) event.preventDefault(); }}>
              {created ? "All returns" : "Cancel"}
            </Link>
          </Button>
        </div>
      </div>

      <WizardShellLayout
        showRail
        railItems={railItems}
        summaryRows={summaryRows}
        blockers={editingBusiness && businessError ? [businessError] : actionError ? [actionError] : blockers}
        onRailItemClick={(index) => {
          if (pendingPraSetup || submitting) return;
          if (!editingBusiness && index === step + 1 && (!created || step < APPROVE_STEP)) {
            if (!created && step === REVIEW_STEP) return;
            goNext();
            return;
          }
          if (!created && index > step && setupErrors.slice(step, index).some(Boolean)) {
            setTouched(true);
            setActionError("Complete the required setup details before opening " + allSteps[index] + ".");
            return;
          }
          if (created && index > step && index > Math.max(step + 1, progressLimit)) {
            setActionError("Open " + allSteps[Math.max(step, progressLimit)] + " and complete it before opening " + allSteps[index] + ".");
            return;
          }
          setActionError(null);
          if (created && (inInvoices || inBank) && index !== step) {
            const blocked =
              index === 0
                ? inInvoices && invoiceStep < 2 && manualDirty
                  ? invoiceStepBlock(invoiceStep)
                  : null
                : moveBlock(index);
            if (blocked) {
              setActionError(blocked);
              return;
            }
          }
          if (created) {
            // Step 1 edits business details (to fix business name or STRN).
            // Steps 2-4 show the created return's fixed authority, month, and
            // setup summary cleanly instead of silently ignoring rail clicks.
            if (index === 0) {
              recordTrace({
                scope: "wizard",
                event: "step_transition",
                step: 0,
                stepLabel: stepLabelOf(0),
                fields: fieldSnapshot(),
                data: { trigger: "rail_click_edit_business", fromStep: step },
              });
              setEditingBusiness(true);
              window.scrollTo({ top: 0, behavior: "smooth" });
              return;
            }
            if (step === FIGURES_STEP && index > FIGURES_STEP) {
              const figErr = validateFiguresStepUi(figuresForm);
              if (figErr) {
                setFiguresTouched(true);
                setActionError(figErr);
                return;
              }
              if (figuresDirty && index === APPROVE_STEP) {
                setEditingBusiness(false);
                void handleSaveFigures();
                return;
              }
              if (figuresDirty && index === FBR_CONNECT_STEP) {
                setActionError(
                  "Save your changed figures ('See my estimate') and approve the updated estimate before opening FBR Connect.",
                );
                return;
              }
            }
            // The last two steps open only after the ones before them.

            if (index === FBR_CONNECT_STEP && !approvedNow) {
              setActionError("Approve this return before opening FBR Connect.");
              return;
            }
          } else if (index > REVIEW_STEP) {
            return;
          }
          recordTrace({
            scope: "wizard",
            event: "step_transition",
            step: index,
            stepLabel: stepLabelOf(index),
            fields: fieldSnapshot(),
            data: {
              trigger: "rail_click",
              fromStep: step,
              fromLabel: stepLabelOf(step),
              toStep: index,
              toLabel: stepLabelOf(index),
              created,
            },
          });
          setEditingBusiness(false);
          setFurthest(previous => Math.max(previous, index));
          setStep(index);
          window.scrollTo({ top: 0, behavior: "smooth" });
          if (created && index === APPROVE_STEP) void refreshReview();
        }}
      >
        {alreadyStarted && created && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amanah/20 bg-amanah/5 p-3 text-sm text-foreground">
            <span>
              You had already started{" "}
              <span className="font-medium">{periodLabel}</span> for{" "}
              <span className="font-medium">
                {business.ok ? business.value.businessName : businessName}
              </span>
              , so we opened that existing draft here instead of creating a
              second one.
            </span>
            {progressLimit > step && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 bg-background text-xs"
                onClick={() => {
                  const target = Math.min(progressLimit, APPROVE_STEP);
                  const blocked = moveBlock(target);
                  if (blocked) { setActionError(blocked); return; }
                  setEditingBusiness(false);
                  setStep(target);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                  if (target === APPROVE_STEP) void refreshReview();
                  recordTrace({
                    scope: "wizard",
                    event: "step_transition",
                    step: target,
                    stepLabel: stepLabelOf(target),
                    data: {
                      trigger: "already_started_jump_shortcut",
                      fromStep: step,
                      toStep: target,
                    },
                  });
                }}
              >
                Jump to {stepLabelOf(Math.min(progressLimit, APPROVE_STEP))}
              </Button>
            )}
          </div>
        )}
        {actionError && (
          <div
            ref={actionErrorRef}
            role="alert"
            className="mb-6 scroll-mt-24 rounded-lg border border-destructive/25 bg-destructive/10 p-3 text-sm text-destructive"
          >
            {actionError}
          </div>
        )}

        <div
          ref={stepContentRef}
          key={editingBusiness ? "business" : step}
          className="animate-in fade-in slide-in-from-right-2 duration-300"
        >
          {renderStep()}
        </div>

        {touched &&
          (editingBusiness
            ? businessError
            : step < SETUP_STEPS.length && setupErrors[step]) && (
            <p
              ref={setupErrorRef}
              role="alert"
              className="mt-4 scroll-mt-24 text-sm text-destructive"
            >
              {editingBusiness ? businessError : setupErrors[step]}
            </p>
          )}

        <div className="sticky bottom-0 z-10 mt-8 flex items-center justify-between gap-3 border-t border-border bg-background/95 py-4 backdrop-blur supports-[backdrop-filter]:bg-background/80">
          {editingBusiness ? (
            <>
              <Button
                type="button"
                variant="ghost"
                disabled={submitting}
                onClick={() => {
                  setEditingBusiness(false);
                  setTouched(false);
                }}
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={handleSaveBusiness}
                disabled={submitting}
                className="gap-2"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Save changes
              </Button>
            </>
          ) : (
            <>
              <Button
                type="button"
                variant="ghost"
                onClick={goBack}
                disabled={(!created && step === 0) || submitting}
                className="gap-2"
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </Button>
              {!created && step === REVIEW_STEP ? (
                <Button
                  type="button"
                  onClick={handleCreate}
                  disabled={submitting || !setupValid}
                  className="gap-2"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Rocket className="h-4 w-4" />
                  )}
                  {matchingDraft ? "Open existing draft" : "Create return"}
                </Button>
              ) : created && step === FBR_CONNECT_STEP ? (
                <Button asChild variant="outline">
                  <Link href="/tax/sales-tax">All returns</Link>
                </Button>
              ) : created && step === APPROVE_STEP ? (
                approvedNow ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button asChild variant="outline">
                      <Link href="/tax/sales-tax">Back to your returns</Link>
                    </Button>
                    <Button
                      type="button"
                      onClick={() => moveTo(FBR_CONNECT_STEP)}
                      className="gap-2"
                    >
                      Continue to FBR Connect
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </div>
                ) : (
                  <Button
                    type="button"
                    onClick={handleApprove}
                    disabled={
                      submitting ||
                      reviewLoading ||
                      !reviewed ||
                      !review?.estimate.canEstimate
                    }
                    className="gap-2"
                  >
                    {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                    Approve return
                  </Button>
                )
              ) : (
                <Button
                  type="button"
                  onClick={goNext}
                  disabled={submitting}
                  className="gap-2"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  {created && step === FIGURES_STEP
                    ? "See my estimate"
                    : "Continue"}
                  {!submitting && <ArrowRight className="h-4 w-4" />}
                </Button>
              )}
            </>
          )}
        </div>
      </WizardShellLayout>
    </div>
  );
}
