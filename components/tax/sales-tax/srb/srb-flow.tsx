"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Loader2 } from "lucide-react";

import {
  applySrbPreviousMonthCarryForwardAction,
  approveSrbReturnAction,
  getSrbFilingAction,
  prepareSrbAmendedReturnAction,
  recordSrbPortalSubmissionAction,
  reopenSrbDraftAction,
  saveSrbFiguresAction,
  type SrbFilingData,
} from "@/app/actions/sales-tax-srb";
import { WizardShellLayout } from "@/components/tax/filing/wizard-shell-layout";
import { TaxRocketLogo } from "@/components/tax/taxrocket-logo";
import { StepHeading, type StepsRailItem } from "@/components/tax/wizard-ui";
import { Button } from "@/components/ui/button";
import { formatPeriod, getAuthorityName } from "@/lib/sales-tax/profile";
import { formatRupees } from "@/lib/sales-tax/money";
import {
  computeSrbReturn,
  emptySrbFiguresForm,
  figuresForRule22Preview,
  srbFiguresToForm,
  validateSrbFiguresForm,
  validateSrbFiguresStepUi,
  type SrbFiguresForm,
} from "@/lib/sales-tax/srb";
import type { SrbMonthState } from "@/lib/sales-tax/srb/state";
import type { SalesTaxTraceEntry } from "@/lib/sales-tax/trace-shared";

import { formatIsoDate } from "../format";
import {
  emitClientTrace,
  SalesTaxTraceButton,
  type ClientTracePayload,
} from "../trace-drawer";
import { SrbBankIntelligence } from "./srb-bank-intelligence";
import { SrbEntriesStep } from "./srb-entries";
import { SrbFiguresStep } from "./srb-figures-step";
import { SrbConnectStep } from "./srb-connect-step";
import {
  SrbCheckStep,
  SrbReviewStep,
  srbProblemCounts,
} from "./srb-review-steps";

// The same step rail structure as the FBR wizard, so the rail looks the same
// before and after "Create return". The first four are the setup steps and stay ticked.
const SETUP_STEPS = [
  "Business details",
  "Authorities",
  "Return month",
  "Review",
] as const;
const LINE_STEPS = [
  "Sales invoices",
  "Purchase invoices",
  "Check problems",
  "Bank Intelligence",
] as const;
const FINAL_STEPS = ["Your figures", "Review return"] as const;
const SRB_CONNECT_STEPS = ["SRB Connect"] as const;
const SALES_STEP = SETUP_STEPS.length;
const PURCHASES_STEP = SALES_STEP + 1;
const CHECK_STEP = SALES_STEP + 2;
const BANK_STEP = CHECK_STEP + 1;
const FIGURES_STEP = SETUP_STEPS.length + LINE_STEPS.length;
const APPROVE_STEP = FIGURES_STEP + 1;
const SRB_CONNECT_STEP = APPROVE_STEP + 1;

function furthestReachedStep(state: SrbMonthState): number {
  if (state.filingMeta?.status === "SUBMITTED" || state.filingMeta?.status === "USER_REPORTED_SUBMITTED") return SRB_CONNECT_STEP;
  if (state.review.approval) return SRB_CONNECT_STEP;
  if (state.purchases.length > 0) return CHECK_STEP;
  if (state.sales.length > 0) return PURCHASES_STEP;
  return SALES_STEP;
}

function resumeStep(state: SrbMonthState, alreadyStarted: boolean): number {
  if (alreadyStarted) return SALES_STEP;
  if (!state.review.approval && state.sales.length > 0 && state.purchases.length === 0) {
    return PURCHASES_STEP;
  }
  return SALES_STEP;
}

export function SrbFlow({
  data,
  title,
  alreadyStarted = false,
}: {
  data: SrbFilingData;
  title: string;
  alreadyStarted?: boolean;
}) {
  const filingId = data.filing.id;
  const period = {
    year: data.filing.periodYear,
    month: data.filing.periodMonth,
  };
  const [state, setState] = useState<SrbMonthState>(data.state);
  const [step, setStep] = useState(() => resumeStep(data.state, alreadyStarted));
  const [bankBlock, setBankBlock] = useState<string | null>("Open Bank Intelligence and review this month before continuing.");
  const [furthest, setFurthest] = useState(() => furthestReachedStep(data.state));
  const [traceEntries, setTraceEntries] = useState<SalesTaxTraceEntry[]>([]);
  const recordTrace = useCallback((payload: ClientTracePayload) => {
    emitClientTrace(payload, (entry) => {
      setTraceEntries((prev) => [...prev.slice(-199), entry]);
    });
  }, []);
  const srbInitRef = useRef(false);
  useEffect(() => {
    if (srbInitRef.current) return;
    srbInitRef.current = true;
    recordTrace({
      scope: "srb",
      event: "srb_wizard_init",
      step,
      mode: alreadyStarted ? "opened_existing_srb_draft" : "srb_flow_loaded",
      fields: {
        filingId: { value: filingId, origin: "db_draft" },
        businessName: { value: data.profile.businessName, origin: "db_profile" },
        registrationNo: { value: data.profile.registrationNo, origin: "db_profile" },
        periodYear: { value: period.year, origin: "db_draft" },
        periodMonth: { value: period.month, origin: "db_draft" },
      },
      data: {
        alreadyStarted,
        landingStep: step,
        furthestReached: furthest,
        salesLines: data.state.sales.length,
        purchaseLines: data.state.purchases.length,
        hasApproval: Boolean(data.state.review.approval),
      },
    });
  }, [
    alreadyStarted,
    data.profile.businessName,
    data.profile.registrationNo,
    data.state.purchases.length,
    data.state.review.approval,
    data.state.sales.length,
    filingId,
    furthest,
    period.month,
    period.year,
    recordTrace,
    step,
  ]);
  const [figuresForm, setFiguresForm] = useState<SrbFiguresForm>(() =>
    data.state ? srbFiguresToForm(data.state.figures) : emptySrbFiguresForm(),
  );
  const [reviewed, setReviewed] = useState(false);
  const [figuresTouched, setFiguresTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [pullingContinuity, setPullingContinuity] = useState(false);
  const [lifecycleBusy, setLifecycleBusy] = useState(false);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [actionError, setActionErrorState] = useState<string | null>(null);
  const [errorScrollTick, setErrorScrollTick] = useState(0);
  const actionErrorRef = useRef<HTMLDivElement | null>(null);
  const setActionError = useCallback((next: string | null) => {
    setActionErrorState(next);
    if (next) setErrorScrollTick((tick) => tick + 1);
  }, []);
  useEffect(() => {
    if (!actionError || errorScrollTick === 0) return;
    const raf = requestAnimationFrame(() => {
      actionErrorRef.current?.focus({ preventScroll: true });
      actionErrorRef.current?.scrollIntoView?.({
        behavior: "smooth",
        block: "center",
      });
    });
    return () => cancelAnimationFrame(raf);
  }, [actionError, errorScrollTick]);
  // A line typed into the open form but not saved yet, and the "I had none" confirmations.
  const [entryDirty, setEntryDirty] = useState(false);
  const [nilConfirmed, setNilConfirmed] = useState({
    SALES: false,
    PURCHASES: false,
  });
  const onEntryDirty = useCallback(
    (dirty: boolean) => setEntryDirty(dirty),
    [],
  );

  const approvedNow = state.review.approval?.current === true;
  const filingStatus = state.filingMeta?.status ?? data.filing.status;
  const isSubmitted = filingStatus !== "DRAFT";
  const { mustFix, toCheck } = srbProblemCounts(state);
  // Import review is fixed on Your figures, not by going back to invoice lines.
  const lineStepBlockers = state.review.problems.filter((p) => p.severity !== "warning" && p.code !== "srb_import_credit_unreviewed").length;
  const importReviewPending = state.review.problems.some((p) => p.code === "srb_import_credit_unreviewed");
  const dueDates = state.dueDates ?? state.baselineDateReferences;
  const dueDateProfileReview = state.review.problems.some(
    (problem) => problem.code === "srb_due_date_profile_review",
  );
  const quarterlyProfileUnsupported = state.review.problems.some(
    (problem) => problem.code === "srb_quarterly_profile_unsupported",
  );
  const monthlyProfileConfirmed = state.portalMap?.dueDateReview?.monthlyProfileConfirmed === true;
  const appliedDueDateNotices = state.portalMap?.dueDateReview?.appliedNotices ?? [];
  const profileScopedDateApplied = appliedDueDateNotices.length > 0;
  const profileScopedAnnexCDateApplied = appliedDueDateNotices.some((notice) => notice.target === "annex_c");
  const profileScopedPaymentDateApplied = appliedDueDateNotices.some((notice) => notice.target === "payment");

  const allSteps = [...SETUP_STEPS, ...LINE_STEPS, ...FINAL_STEPS, ...SRB_CONNECT_STEPS];
  let progressLimit = furthest;
  if (!isSubmitted) {
    if (!state.sales.length && !nilConfirmed.SALES) progressLimit = Math.min(progressLimit, SALES_STEP);
    if (!state.purchases.length && !nilConfirmed.PURCHASES) progressLimit = Math.min(progressLimit, PURCHASES_STEP);
    if (lineStepBlockers) progressLimit = Math.min(progressLimit, CHECK_STEP);
    if (entryDirty || (step === BANK_STEP && bankBlock)) progressLimit = Math.min(progressLimit, step);
    if (!approvedNow) progressLimit = Math.min(progressLimit, APPROVE_STEP);
  }
  const railItems: StepsRailItem[] = allSteps.map((label, index) => ({
    label,
    current: index === step,
    canNavigate: !submitting && index !== step,
    completed: index !== step && index < progressLimit,
  }));

  const summaryRows = [
    { label: "Business", value: data.profile.businessName },
    { label: "STRN", value: data.profile.registrationNo },
    { label: "Authority", value: getAuthorityName("SRB") },
    { label: "Return month", value: formatPeriod(period) },
    ...(dueDates
      ? [
          {
            label: monthlyProfileConfirmed
              ? profileScopedAnnexCDateApplied ? "Annex-C date (profile-specific; user-reported, not portal-verified)" : "Annex-C monthly baseline (user-reported, not portal-verified)"
              : "Annex-C baseline only",
            value: formatIsoDate(dueDates.annexC),
          },
          {
            label: monthlyProfileConfirmed
              ? profileScopedPaymentDateApplied ? "Payment date (profile-specific; user-reported, not portal-verified)" : "Payment monthly baseline (user-reported, not portal-verified)"
              : "Payment baseline only",
            value: formatIsoDate(dueDates.payment),
          },
          {
            label: !monthlyProfileConfirmed
              ? dueDateProfileReview ? "Return baseline only (profile review)" : "Return baseline only (profile unconfirmed)"
              : profileScopedDateApplied
                ? "Return date (profile-specific; user-reported, not portal-verified)"
                : "Return monthly baseline (user-reported, not portal-verified)",
            value: formatIsoDate(dueDates.returnFiling),
          },
        ]
      : quarterlyProfileUnsupported
        ? [{ label: "Monthly return dates", value: "Not calculated for a quarterly profile" }]
        : []),
    { label: "Sales lines", value: String(state.sales.length) },
    { label: "Purchase lines", value: String(state.purchases.length) },
    ...(step >= APPROVE_STEP && state.review.canEstimate
      ? [
          {
            label: "Estimated payable",
            value: formatRupees(state.review.balancePayable ?? 0),
          },
          {
            label: "Status",
            value: state.filingMeta?.status === "USER_REPORTED_SUBMITTED"
              ? "Submission reported (unverified)"
              : state.filingMeta?.status === "SUBMITTED"
                ? "Legacy submitted status (unverified)"
                : approvedNow
                  ? "Approved (Draft)"
                  : "Draft",
          },
        ]
      : []),
  ];

  /** Why the person cannot leave the given step yet, or null when the step is complete. */
  function stepBlock(from: number): string | null {
    if (from === SALES_STEP || from === PURCHASES_STEP) {
      const sales = from === SALES_STEP;
      if (entryDirty) {
        return `You have a ${sales ? "sale" : "purchase"} that is not saved yet. Save it, or press Cancel, before you go on.`;
      }
      const count = sales ? state.sales.length : state.purchases.length;
      if (count === 0 && !nilConfirmed[sales ? "SALES" : "PURCHASES"]) {
        return sales
          ? "Add your sales, or tick the box to confirm that you had none this month."
          : "Add your purchases, or tick the box to confirm that you had none with sales tax this month.";
      }
      return null;
    }
    if (from === BANK_STEP && !isSubmitted) {
      if (step < BANK_STEP) return "Open Bank Intelligence and review this month before continuing.";
      return bankBlock;
    }
    if (from === CHECK_STEP && lineStepBlockers > 0) {
      return `${lineStepBlockers} problem${lineStepBlockers === 1 ? "" : "s"} still to fix. Go back, correct the lines, and come back here.`;
    }
    return null;
  }

  /** Why a move from the current step to `target` is not allowed, or null. */
  function moveBlock(target: number): string | null {
    if (target === step) return null;
    // Unsaved typing is lost by leaving in any direction.
    if ((step === SALES_STEP || step === PURCHASES_STEP) && entryDirty)
      return stepBlock(step);
    if (target < step) return null;
    for (let from = step; from < target; from += 1) {
      const reason = stepBlock(from);
      if (reason) return reason;
      if (from === FIGURES_STEP) {
        if (importReviewPending) return "Save the reviewed Annex B import amounts in Your figures before continuing.";
        const figErr = checkSrbFiguresUi();
        if (figErr) {
          setFiguresTouched(true);
          return figErr;
        }
      }
      if (from === APPROVE_STEP && !approvedNow && !isSubmitted) {
        return "Approve the return first to open SRB Connect.";
      }
    }
    return null;
  }

  function blockersFor(): string[] {
    if (step < SALES_STEP) return [];
    if (step === SALES_STEP || step === PURCHASES_STEP) {
      const reason = stepBlock(step);
      return reason ? [reason] : [];
    }
    if (step === CHECK_STEP) {
      if (mustFix > 0 && lineStepBlockers === 0 && importReviewPending)
        return ["Review the Annex B import amounts in Your figures."];
      if (mustFix > 0)
        return [
          `${mustFix} to fix${toCheck > 0 ? ` and ${toCheck} to check` : ""}. Go back and correct the lines.`,
        ];
      if (toCheck > 0)
        return [
          `${toCheck} reminder${toCheck === 1 ? "" : "s"} to read. Nothing here needs a change.`,
        ];
      return [];
    }
    if (step === FIGURES_STEP)
      return [
        "Fill in what applies to you, then continue to see your worksheet.",
      ];
    if (step === BANK_STEP) return bankBlock && !isSubmitted ? [bankBlock] : [];
    if (step === SRB_CONNECT_STEP) return [];
    if (!state.review.canEstimate)
      return [
        "The worksheet cannot be prepared yet. Read the message on this step.",
      ];
    if (approvedNow) return [];
    return reviewed
      ? []
      : ["Tick the box to confirm that you have reviewed the return."];
  }

  function moveTo(next: number) {
    setStep(next);
    setFurthest((value) => Math.max(value, next));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function refresh() {
    setReviewLoading(true);
    try {
      const loaded = await getSrbFilingAction(filingId);
      if (loaded.success) setState(loaded.data.state);
      else setActionError(loaded.error);
    } catch {
      setActionError("Could not prepare your worksheet. Please try again.");
    } finally {
      setReviewLoading(false);
    }
  }

  function checkSrbFiguresUi(): string | null {
    const uiErr = validateSrbFiguresStepUi(figuresForm, period);
    if (uiErr) return uiErr;
    const checked = validateSrbFiguresForm(figuresForm, period);
    return checked.ok === false ? checked.error : null;
  }

  async function handleSaveFigures() {
    if (isSubmitted) {
      moveTo(APPROVE_STEP);
      return;
    }
    if (submitting) return;
    const err = checkSrbFiguresUi();
    if (err) {
      setFiguresTouched(true);
      setActionError(err);
      return;
    }
    setFiguresTouched(false);
    setSubmitting(true);
    setActionError(null);
    try {
      const saved = await saveSrbFiguresAction(filingId, figuresForm);
      if (saved.success === false) {
        setFiguresTouched(true);
        setActionError(saved.error);
        return;
      }
      setState(saved.state);
      setReviewed(false);
      moveTo(APPROVE_STEP);
    } catch {
      setActionError("Could not save your figures. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePullPreviousMonth() {
    if (pullingContinuity || isSubmitted) return;
    setPullingContinuity(true);
    setActionError(null);
    try {
      const res = await applySrbPreviousMonthCarryForwardAction(filingId);
      if (res.success === false) {
        setActionError(res.error);
        return;
      }
      setState(res.state);
      setFiguresForm(srbFiguresToForm(res.state.figures));
    } catch {
      setActionError("Could not pull previous month's carry-forward.");
    } finally {
      setPullingContinuity(false);
    }
  }

  async function handleRecordSubmission(payload: {
    srbReferenceNo: string;
    psidNo: string;
    cprMain: string;
    cprWithholdingS1: string;
    paymentDate: string;
    notes: string;
    acknowledgementReviewed: boolean;
  }) {
    if (lifecycleBusy || isSubmitted) return;
    setLifecycleBusy(true);
    setActionError(null);
    try {
      const res = await recordSrbPortalSubmissionAction({
        filingId,
        ...payload,
      });
      if (res.success === false) {
        setActionError(res.error);
        return;
      }
      setState(res.state);
    } catch {
      setActionError("Could not record your e-SRB submission.");
    } finally {
      setLifecycleBusy(false);
    }
  }

  async function handleReopenDraft() {
    if (lifecycleBusy || !isSubmitted) return;
    setLifecycleBusy(true);
    setActionError(null);
    try {
      const res = await reopenSrbDraftAction(filingId);
      if (res.success === false) {
        setActionError(res.error);
        return;
      }
      setState(res.state);
      setFiguresForm(srbFiguresToForm(res.state.figures));
    } catch {
      setActionError("Could not reopen this draft.");
    } finally {
      setLifecycleBusy(false);
    }
  }

  async function handlePrepareAmendment() {
    if (lifecycleBusy || isSubmitted) return;
    setLifecycleBusy(true);
    setActionError(null);
    try {
      const res = await prepareSrbAmendedReturnAction(filingId);
      if (res.success === false) {
        setActionError(res.error);
        return;
      }
      setState(res.state);
      setFiguresForm(srbFiguresToForm(res.state.figures));
    } catch {
      setActionError("Could not prepare revised SST-03A figures.");
    } finally {
      setLifecycleBusy(false);
    }
  }

  async function handleApprove() {
    if (submitting || !reviewed) return;
    setSubmitting(true);
    setActionError(null);
    try {
      const approved = await approveSrbReturnAction(filingId, reviewed);
      if (approved.success === false) {
        setActionError(approved.error);
        return;
      }
      setState(approved.state);
      setReviewed(false);
    } catch {
      setActionError("Could not approve this return. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  function goNext() {
    setActionError(null);
    if (step === FIGURES_STEP) {
      void handleSaveFigures();
      return;
    }
    const blocked = moveBlock(step + 1);
    if (blocked) {
      setActionError(blocked);
      return;
    }
    moveTo(Math.min(step + 1, SRB_CONNECT_STEP));
  }

  function goBack() {
    setActionError(null);
    const blocked = moveBlock(step - 1);
    if (blocked) {
      setActionError(blocked);
      return;
    }
    setStep((value) => Math.max(value - 1, 0));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function renderStep() {
    if (step < SALES_STEP) {
      return (
        <div className="space-y-6">
          <StepHeading
            eyebrow={`Step ${step + 1}`}
            title={SETUP_STEPS[step]}
            description="These details are fixed for this return."
          />
          <dl className="divide-y rounded-xl border bg-card">
            {[
              { label: "Business", value: data.profile.businessName, setupStep: 0 },
              { label: "STRN", value: data.profile.registrationNo, setupStep: 0 },
              { label: "Authority", value: getAuthorityName("SRB"), setupStep: 1 },
              { label: "Return month", value: formatPeriod(period), setupStep: 2 },
            ].filter(row => step === SALES_STEP - 1 || row.setupStep === step).map(row => (
              <div key={row.label} className="flex items-start justify-between gap-4 px-4 py-3 text-sm">
                <dt className="text-muted-foreground">{row.label}</dt>
                <dd className="text-right font-medium text-foreground">{row.value}</dd>
              </div>
            ))}
          </dl>
          <Link href="/tax/sales-tax/new" className="text-sm underline">Start a return for another month or authority</Link>
        </div>
      );
    }
    if (step === SALES_STEP || step === PURCHASES_STEP) {
      const kind = step === SALES_STEP ? "SALES" : "PURCHASES";
      return (
        <SrbEntriesStep
          key={kind}
          stepNumber={step + 1}
          filingId={filingId}
          kind={kind}
          period={period}
          state={state}
          onState={(next) => {
            setNilConfirmed(previous => ({ ...previous, [kind]: false }));
            setFurthest(previous => Math.min(previous, step));
            setState(next);
          }}
          onError={setActionError}
          onDirtyChange={onEntryDirty}
          nilConfirmed={nilConfirmed[kind]}
          onNilConfirmedChange={(confirmed) =>
            setNilConfirmed((current) => ({ ...current, [kind]: confirmed }))
          }
          readOnly={isSubmitted}
        />
      );
    }
    if (step === CHECK_STEP)
      return <SrbCheckStep stepNumber={step + 1} state={state} />;
    if (step === BANK_STEP) {
      return <SrbBankIntelligence sales={state.sales} onBlockChange={setBankBlock} key={filingId} filingId={filingId} period={period} readOnly={isSubmitted} purchases={state.purchases} />;
    }
    if (step === FIGURES_STEP) {
      const rule22Preview = computeSrbReturn({
        period,
        sales: state.sales,
        purchases: state.purchases,
        figures: figuresForRule22Preview(figuresForm),
      }).rule22Apportionment;
      return (
        <SrbFiguresStep
          stepNumber={step + 1}
          form={figuresForm}
          rule22Preview={rule22Preview}
          showRequiredErrors={figuresTouched}
          onChange={(next) => {
            if (isSubmitted) return;
            setFurthest(previous => Math.min(previous, FIGURES_STEP));
            setFiguresForm(next);
            if (actionError) setActionError(null);
          }}
          period={period}
          continuity={state.continuity ?? null}
          onPullPreviousMonth={handlePullPreviousMonth}
          pullingContinuity={pullingContinuity}
          readOnly={isSubmitted}
        />
      );
    }
    if (step === SRB_CONNECT_STEP) {
      return (
        <SrbConnectStep
          filingId={filingId}
          stepNumber={step + 1}
          onError={setActionError}
          onStatusRefresh={refresh}
        />
      );
    }
    return (
      <SrbReviewStep
        stepNumber={step + 1}
        filingId={filingId}
        state={state}
        loading={reviewLoading}
        paymentDue={state.dueDates?.payment ?? null}
        reviewed={reviewed}
        onReviewed={setReviewed}
        onRecordSubmission={handleRecordSubmission}
        onReopenDraft={handleReopenDraft}
        onPrepareAmendment={handlePrepareAmendment}
        statusEvidenceMutationsEnabled={data.statusEvidenceMutationsEnabled}
        lifecycleBusy={lifecycleBusy}
      />
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <TaxRocketLogo showWordmark={false} />
          <div>
            <h1 className="text-lg font-semibold text-foreground">{title}</h1>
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
            <Link href="/tax/sales-tax">All returns</Link>
          </Button>
        </div>
      </div>

      <WizardShellLayout
        showRail
        railItems={railItems}
        summaryRows={summaryRows}
        blockers={actionError ? [actionError] : blockersFor()}
        noBlockersMessage="No app checklist blockers. Live e-SRB checks may still need review."
        onRailItemClick={(index) => {
          setActionError(null);
          if (index === step + 1 && step < APPROVE_STEP) { goNext(); return; }
          if (index > step && index > Math.max(step + 1, progressLimit)) {
            setActionError("Open " + allSteps[Math.max(step, progressLimit)] + " and complete it before opening " + allSteps[index] + ".");
            return;
          }
          if (index === SRB_CONNECT_STEP && !approvedNow && !isSubmitted) {
            setActionError("Approve the return first to open SRB Connect.");
            return;
          }
          const blocked = moveBlock(index);
          if (blocked) {
            setActionError(blocked);
            return;
          }
          recordTrace({
            scope: "srb",
            event: "step_transition",
            step: index,
            data: { trigger: "rail_click", fromStep: step, toStep: index },
          });
          moveTo(index);
          if (index === APPROVE_STEP) void refresh();
        }}
      >
        {isSubmitted && step < APPROVE_STEP && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amanah/30 bg-amanah/5 p-3 text-sm text-foreground">
            <span>
              <span className="font-medium">{formatPeriod(period)}</span> has a submission record in TaxRocket
              {state.filingMeta?.referenceNo ? ` (user-reported ref: ${state.filingMeta.referenceNo})` : ""}. e-SRB acceptance is not verified. Jump to Review return to export files or reopen the draft.
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 bg-background text-xs"
              onClick={() => moveTo(APPROVE_STEP)}
            >
              Go to Review return
            </Button>
          </div>
        )}
        {alreadyStarted && step >= SALES_STEP && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amanah/20 bg-amanah/5 p-3 text-sm text-foreground">
            <span>
              Existing draft opened for {data.profile.businessName} ? {formatPeriod(period)}.
            </span>
            {progressLimit > step && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 bg-background text-xs"
                onClick={() => {
                  const target = Math.min(progressLimit, APPROVE_STEP);
                  const reason = moveBlock(target);
                  if (reason) { setActionError(reason); return; }
                  setStep(target);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                  if (target === APPROVE_STEP) void refresh();
                }}
              >
                Jump to {allSteps[Math.min(progressLimit, APPROVE_STEP)]}
              </Button>
            )}
          </div>
        )}
        {actionError && (
          <div
            ref={actionErrorRef}
            role="alert"
            tabIndex={-1}
            className="mb-6 scroll-mt-24 rounded-lg border border-destructive/25 bg-destructive/10 p-3 text-sm text-destructive"
          >
            {actionError}
          </div>
        )}

        <div
          key={step}
          className="animate-in fade-in slide-in-from-right-2 duration-300"
        >
          {renderStep()}
        </div>

        <div className="sticky bottom-0 z-10 mt-8 flex items-center justify-between gap-3 border-t border-border bg-background/95 py-4 backdrop-blur supports-[backdrop-filter]:bg-background/80">
          <Button
            type="button"
            variant="ghost"
            onClick={goBack}
            disabled={step === 0 || submitting}
            className="gap-2"
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </Button>
          {step === SRB_CONNECT_STEP ? (
            <Button asChild variant="outline">
              <Link href="/tax/sales-tax">Back to your returns</Link>
            </Button>
          ) : step === APPROVE_STEP ? (
            approvedNow || isSubmitted ? (
              <Button
                type="button"
                onClick={() => moveTo(SRB_CONNECT_STEP)}
                className="gap-2"
              >
                Continue to SRB Connect
                <ArrowRight className="h-4 w-4" />
              </Button>
            ) : (
              <Button
                type="button"
                onClick={handleApprove}
                disabled={
                  submitting ||
                  reviewLoading ||
                  !reviewed ||
                  !state.review.canEstimate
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
              {step === FIGURES_STEP ? "See my worksheet" : "Continue"}
              {!submitting && <ArrowRight className="h-4 w-4" />}
            </Button>
          )}
        </div>
      </WizardShellLayout>
    </div>
  );
}
