"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ConnectConfirmDialog } from "@/components/tax/connect-confirm-dialog";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Loader2,
  Monitor,
  PauseCircle,
  Play,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from "lucide-react";

import {
  cancelSrbJobAction,
  getSrbConnectStateAction,
  queueSrbAssistedFilingJobAction,
  queueSrbDryRunJobAction,
  recordSrbDueDateProfileAction,
  recordSrbAnnexCProgressAction,
  recordSrbPortalSubmissionAction,
  resumeSrbJobAfterPauseAction,
  startSrbPortalConnectionAction,
  type SrbJobView,
  type SrbPortalConnectState,
} from "@/app/actions/sales-tax-srb";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatRupees } from "@/lib/sales-tax/money";
import {
  normalizeSrbDueDateProfile,
  sameSrbDueDateProfile,
  type SrbDueDateProfile,
} from "@/lib/sales-tax/rules/srb-services";
import { cn } from "@/lib/utils";

type DesktopSession = {
  launchToken: string;
  partitionKey: string;
  deepLink: string;
  localhostUrl: string;
  expiresAt: string;
};

const ACTIVE_JOB_STATUSES = new Set([
  "created",
  "offered_to_device",
  "accepted_by_device",
  "running",
  "awaiting_user_action",
]);

const HEARTBEAT_FRESH_MS = 25_000;

const PAUSE_TITLES: Record<string, string> = {
  session_reconnect: "Sign in to e.srb.gos.pk to continue",
  portal_inspection: "Inspecting your e-SRB return screen",
  password_reset: "e-SRB password update needed",
  otp_captcha_pin: "Complete OTP, CAPTCHA, or PIN in e-SRB",
  otp_required: "Enter OTP in e-SRB",
  captcha_required: "Solve CAPTCHA in e-SRB",
  pin_required: "Enter your e-SRB PIN",
  srb_review_pause: "Verify your SST-03 rows in e-SRB",
  payment_psid: "Create and pay your Head B-02384 PSID challan in e-SRB",
  psid_payment: "Create and pay your Head B-02384 PSID challan in e-SRB",
  final_submit_confirmation: "Ready for final submission on e-SRB",
  final_review: "Ready for final submission on e-SRB",
};

const JOB_STATUS_LABELS: Record<string, string> = {
  created: "Starting...",
  offered_to_device: "Sending to TR Filing Agent...",
  accepted_by_device: "Opening e.srb.gos.pk...",
  running: "Working in e-SRB...",
  awaiting_user_action: "Waiting for you",
  completed: "Completed",
  failed: "Stopped with an issue",
  cancelled: "Stopped",
};

const SRB_REVIEW_ACK_TEXT =
  "I have verified the SST-03 rows and Annexes inside e.srb.gos.pk and confirm they match my approved TaxRocket summary.";

function isFinalSubmitPause(pauseAction: string | null): boolean {
  const act = (pauseAction || "").toLowerCase();
  return act.includes("final_submit") || act.includes("final_review");
}

function formatWhen(iso: string | null | undefined): string {
  if (!iso) return "";
  return new Date(iso).toLocaleString();
}

function parseRegisteredServiceCpcs(value: string): string[] | null {
  const parts = value.trim() ? value.trim().split(/[\s,;]+/) : [];
  if (parts.length > 50 || parts.some((part) => !/^\d{5}$/.test(part))) return null;
  return Array.from(new Set(parts)).sort();
}

function RunSummaryCard({ job }: { job: SrbJobView }) {
  const [showTechnical, setShowTechnical] = useState(false);
  const summary = job.resultSummary as {
    dryRun?: boolean;
    submitted?: boolean;
    submissionReviewRequired?: boolean;
    submissionTextHint?: boolean;
    srbReferenceCandidate?: string | null;
    censusPath?: string | null;
    analysis?: {
      url?: string;
      identity?: {
        registrationMatch?: string;
        periodMatch?: string;
      };
      screen?: {
        hasSst03Screen?: boolean;
        annexTabsFound?: string[];
        psidDetected?: boolean;
        inputCount?: number;
      };
      guidedItems?: string[];
      warnings?: string[];
    };
  } | null;

  const analysis = summary?.analysis;
  const hasTechnical = Boolean(
    analysis?.url ||
      summary?.censusPath ||
      (Array.isArray(job.logs) && job.logs.length > 0),
  );
  if (!analysis && !summary?.srbReferenceCandidate && !hasTechnical) return null;

  const annexTabs = analysis?.screen?.annexTabsFound || [];

  return (
    <div className="space-y-2 rounded-lg border bg-background p-3 text-xs">
      {analysis?.identity && (
        <div className="flex flex-wrap gap-4 text-foreground">
          {analysis.identity.registrationMatch === "matched" && (
            <span className="font-medium text-emerald-700">Registration appears to match on e-SRB</span>
          )}
          {analysis.identity.registrationMatch === "mismatch" && (
            <span className="font-medium text-red-700">
              Signed-in e-SRB account SNTN does not match this business
            </span>
          )}
          {analysis.identity.periodMatch === "matched" && (
            <span className="text-emerald-700">Tax period appears to match</span>
          )}
          {analysis.identity.registrationMatch !== "matched" && analysis.identity.registrationMatch !== "mismatch" && (
            <span className="text-amber-800">Registration not confirmed — check in e-SRB</span>
          )}
          {analysis.identity.periodMatch !== "matched" && (
            <span className="text-amber-800">Tax period not confirmed — check in e-SRB</span>
          )}
          {annexTabs.length > 0 && (
            <span className="text-muted-foreground">
              Annexes detected: <strong className="text-foreground">{annexTabs.join(", ")}</strong>
            </span>
          )}
        </div>
      )}

      {Array.isArray(analysis?.warnings) && analysis.warnings.length > 0 && (
        <div className="space-y-1 rounded-md border border-amber-200 bg-amber-50 p-2.5 text-amber-950">
          {analysis.warnings.map((w, idx) => (
            <p key={idx}>{w}</p>
          ))}
        </div>
      )}

      {summary?.submissionReviewRequired && (
        <p className="rounded-md border border-amber-200 bg-amber-50 p-2 text-amber-950">
          Agent did not verify filing. Check the official e-SRB acknowledgement yourself, then record its return reference below.
          {summary.srbReferenceCandidate ? ` Possible reference seen: ${summary.srbReferenceCandidate}.` : " No return reference was detected."}
        </p>
      )}

      {hasTechnical && (
        <div className="pt-1">
          <button
            type="button"
            onClick={() => setShowTechnical((v) => !v)}
            className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"
          >
            {showTechnical ? (
              <ChevronDown className="h-3 w-3" />
            ) : (
              <ChevronRight className="h-3 w-3" />
            )}
            {showTechnical ? "Hide activity details" : "Show activity details"}
          </button>

          {showTechnical && (
            <div className="mt-2 space-y-1.5 rounded-md border bg-muted/30 p-2.5 text-[11px] text-muted-foreground">
              {analysis?.url && <p className="truncate">Page: {analysis.url}</p>}
              {summary?.censusPath && (
                <p className="truncate">Local census JSON: {summary.censusPath}</p>
              )}
              {Array.isArray(job.logs) && job.logs.length > 0 && (
                <ul className="space-y-0.5 pt-1">
                  {job.logs.map((entry, idx) => (
                    <li key={`${entry.step || "log"}-${idx}`}>
                      <span className="font-medium text-foreground">
                        {entry.label || entry.step || `Step ${idx + 1}`}
                      </span>
                      {entry.detail ? ` — ${entry.detail}` : ""}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function SrbConnectStep({
  filingId,
  stepNumber,
  onError,
  onStatusRefresh,
}: {
  filingId: string;
  stepNumber: number;
  onError: (msg: string | null) => void;
  onStatusRefresh?: () => Promise<void>;
}) {
  const [state, setState] = useState<SrbPortalConnectState | null>(null);
  const stateRequestId = useRef(0);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [session, setSession] = useState<DesktopSession | null>(null);
  const [connectConfirmOpen, setConnectConfirmOpen] = useState(false);
  const [pendingDeepLink, setPendingDeepLink] = useState("");
  const [installedAck, setInstalledAck] = useState(false);
  const [profileFrequency, setProfileFrequency] = useState<SrbDueDateProfile["returnFrequency"]>("unknown");
  const [registeredCpcInput, setRegisteredCpcInput] = useState("");
  const [profileReviewed, setProfileReviewed] = useState(false);
  const [profileFormDirty, setProfileFormDirty] = useState(false);
  const [reviewAcked, setReviewAcked] = useState(false);
  const [copiedRow, setCopiedRow] = useState<string | null>(null);
  const [showManualCard, setShowManualCard] = useState(false);
  const [showPaymentBreakdown, setShowPaymentBreakdown] = useState(false);
  const [showRowReference, setShowRowReference] = useState(false);

  const [srbRef, setSrbRef] = useState("");
  const [psidNo, setPsidNo] = useState("");
  const [cprMain, setCprMain] = useState("");
  const [cprS1, setCprS1] = useState("");
  const [payDate, setPayDate] = useState("");
  const [subNotes, setSubNotes] = useState("");
  const [confirmManualSubmit, setConfirmManualSubmit] = useState(false);
  const [annexCProgressStatus, setAnnexCProgressStatus] = useState<"" | "PARTIAL" | "COMPLETE">("");

  const savedDueDateProfile = state?.dueDateProfile;
  useEffect(() => {
    if (profileFormDirty) return;
    setProfileFrequency(savedDueDateProfile?.returnFrequency ?? "unknown");
    setRegisteredCpcInput(savedDueDateProfile?.registeredServiceCpcs.join(", ") ?? "");
    setProfileReviewed(false);
  }, [filingId, savedDueDateProfile, profileFormDirty]);

  const loadState = useCallback(async () => {
    const requestId = ++stateRequestId.current;
    try {
      const res = await getSrbConnectStateAction(filingId);
      if (requestId !== stateRequestId.current) return;
      if (!res.success) {
        setState(null);
        onError(res.error);
        setLoading(false);
        return;
      }
      setState(res.state);
      setLoading(false);
    } catch {
      if (requestId !== stateRequestId.current) return;
      setState(null);
      setLoading(false);
      onError("Could not check e-SRB status. Please refresh and try again.");
    }
  }, [filingId, onError]);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  const activeJob: SrbJobView | null =
    state?.jobs.find((j) => ACTIVE_JOB_STATUSES.has(j.status)) ?? null;
  const latestJob: SrbJobView | null = state?.jobs[0] ?? null;
  const hasFreshDevice = Boolean(
    state?.devices.some(
      (d) =>
        d.status === "ACTIVE" &&
        d.lastSeenAt &&
        Date.now() - new Date(d.lastSeenAt).getTime() <= HEARTBEAT_FRESH_MS,
    ),
  );

  useEffect(() => {
    if (!state) return;
    const shouldPoll =
      Boolean(session) ||
      Boolean(activeJob) ||
      hasFreshDevice ||
      Boolean(state.srbWindowOpen) ||
      state.connection?.status === "WAITING_FOR_AGENT" ||
      state.connection?.status === "AGENT_CONNECTED";
    if (!shouldPoll) return;

    const timer = window.setInterval(() => {
      void loadState();
    }, 3000);
    return () => window.clearInterval(timer);
  }, [activeJob, hasFreshDevice, loadState, session, state]);

  async function handleStartAndConnect() {
    if (busyAction) return;
    setBusyAction("connect");
    onError(null);
    try {
      const startRes = await startSrbPortalConnectionAction(filingId);
      if (!startRes.success) {
        onError(startRes.error);
        return;
      }
      const resp = await fetch("/api/fbr-connect/desktop/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ salesTaxFilingId: filingId }),
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok || !json?.success || !json?.session) {
        onError(json?.error || "Could not open TR Filing Agent.");
        return;
      }
      setSession(json.session as DesktopSession);
      // H2-C: confirm in-app before the protocol hand-off.
      setPendingDeepLink((json.session as DesktopSession).deepLink);
      setConnectConfirmOpen(true);
      await loadState();
    } catch {
      onError("Could not connect to TR Filing Agent. Please try again.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSaveProfile() {
    if (busyAction) return;
    if (!formDueDateProfile) {
      onError("Enter each registered service CPC as a full five-digit code, separated by commas or spaces; leave blank only if none are listed on the profile.");
      return;
    }
    if (!profileReviewed) {
      onError("Confirm that you checked the official e-SRB profile before saving these details.");
      return;
    }
    setBusyAction("save_profile");
    onError(null);
    try {
      const res = await recordSrbDueDateProfileAction({
        filingId,
        returnFrequency: formDueDateProfile.returnFrequency,
        registeredServiceCpcs: [...formDueDateProfile.registeredServiceCpcs],
        profileReviewed: true,
      });
      if (!res.success) {
        onError(res.error);
        return;
      }
      setProfileFormDirty(false);
      await loadState();
      if (onStatusRefresh) await onStatusRefresh();
    } finally {
      setBusyAction(null);
    }
  }

  async function handleQueueDryRun() {
    if (busyAction) return;
    setBusyAction("dry_run");
    onError(null);
    try {
      const res = await queueSrbDryRunJobAction(filingId);
      if (!res.success) onError(res.error);
      await loadState();
    } finally {
      setBusyAction(null);
    }
  }

  async function handleQueueAssisted() {
    if (busyAction) return;
    if (!monthlyProfileConfirmed) {
      onError("Save a user-confirmed monthly return frequency and registered CPC list from the official e-SRB profile before guided filing. If quarterly or unsure, use read-only checks only.");
      return;
    }
    setBusyAction("assisted");
    onError(null);
    try {
      const res = await queueSrbAssistedFilingJobAction(filingId, monthlyProfileConfirmed);
      if (!res.success) onError(res.error);
      await loadState();
    } finally {
      setBusyAction(null);
    }
  }

  async function handleResume(
    job: SrbJobView,
    options?: { finalSubmitConfirmed?: boolean },
  ) {
    if (busyAction) return;
    setBusyAction("resume");
    onError(null);
    try {
      const isReviewPause =
        (job.pauseAction || "").toLowerCase() === "srb_review_pause";
      const res = await resumeSrbJobAfterPauseAction(job.id, {
        ...(options?.finalSubmitConfirmed ? { finalSubmitConfirmed: true } : {}),
        ...(isReviewPause
          ? {
              acknowledged: reviewAcked,
              acknowledgementText: SRB_REVIEW_ACK_TEXT,
            }
          : {}),
      });
      if (!res.success) {
        onError(res.error);
        return;
      }
      setReviewAcked(false);
      await loadState();
    } finally {
      setBusyAction(null);
    }
  }

  async function handleCancel(jobId: string) {
    if (busyAction) return;
    setBusyAction("cancel");
    onError(null);
    try {
      const res = await cancelSrbJobAction(jobId);
      if (!res.success) onError(res.error);
      await loadState();
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSaveAnnexCProgress() {
    const status = annexCProgressStatus || state?.annexCProgress.status || "";
    if (!status || busyAction) return;
    setBusyAction("annex_c_progress");
    onError(null);
    try {
      const res = await recordSrbAnnexCProgressAction({ filingId, status });
      if (!res.success) {
        onError(res.error);
        return;
      }
      setAnnexCProgressStatus("");
      await loadState();
    } finally {
      setBusyAction(null);
    }
  }

  async function handleMarkSubmitted() {
    if (!confirmManualSubmit || busyAction) return;
    setBusyAction("mark_submitted");
    onError(null);
    try {
      const res = await recordSrbPortalSubmissionAction({
        filingId,
        srbReferenceNo: srbRef,
        psidNo,
        cprMain,
        cprWithholdingS1: cprS1,
        paymentDate: payDate,
        notes: subNotes,
        acknowledgementReviewed: confirmManualSubmit,
      });
      if (!res.success) {
        onError(res.error);
        return;
      }
      await loadState();
      if (onStatusRefresh) await onStatusRefresh();
    } finally {
      setBusyAction(null);
    }
  }

  function copyValue(key: string, val: string) {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(val);
      setCopiedRow(key);
      window.setTimeout(() => setCopiedRow((cur) => (cur === key ? null : cur)), 1500);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 rounded-xl border bg-card p-6 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        Getting your {stepNumber === 10 ? "SRB return" : "return"} ready for e.srb.gos.pk...
      </div>
    );
  }

  if (!state) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        Could not load your e-SRB Portal Connect status. Please refresh and try again.
      </div>
    );
  }

  const nowMs = Date.now();
  const activeDevice = state.devices.find(
    (d) =>
      d.status === "ACTIVE" &&
      d.lastSeenAt &&
      nowMs - new Date(d.lastSeenAt).getTime() <= HEARTBEAT_FRESH_MS,
  );
  const srbAuthenticated = Boolean(activeDevice?.localFbrConnectedAt);
  const windowOpenOnly = Boolean(
    activeDevice && !srbAuthenticated && state.srbWindowOpen,
  );
  const connectedLive = srbAuthenticated;
  const hasSubmissionRecord =
    state.status === "SUBMITTED" || state.status === "USER_REPORTED_SUBMITTED";
  const parsedRegisteredCpcs = parseRegisteredServiceCpcs(registeredCpcInput);
  const formDueDateProfile = parsedRegisteredCpcs
    ? normalizeSrbDueDateProfile({
        returnFrequency: profileFrequency,
        registeredServiceCpcs: parsedRegisteredCpcs,
        confirmedByUserFromESrbProfile: true,
      })
    : null;
  const savedProfileMatchesForm = Boolean(
    formDueDateProfile && state.dueDateProfile &&
    sameSrbDueDateProfile(formDueDateProfile, state.dueDateProfile),
  );
  const profileNeedsSave = !savedProfileMatchesForm;
  const monthlyProfileConfirmed = Boolean(
    savedProfileMatchesForm &&
    state.dueDateProfile?.confirmedByUserFromESrbProfile === true &&
    state.dueDateProfile.returnFrequency === "monthly",
  );
  const savedMonthlyProfileConfirmed = state.portalMap.dueDateReview?.monthlyProfileConfirmed === true;
  const displayDueDates = state.portalMap.dueDates ?? state.portalMap.baselineDateReferences;
  const pauseActionLower = (activeJob?.pauseAction || "").toLowerCase();
  const needsReviewAck = pauseActionLower === "srb_review_pause";
  const atFinalGate = isFinalSubmitPause(activeJob?.pauseAction ?? null);
  const actionsDisabled = !state.readiness.ready || busyAction !== null;

  const currentFlowStep = hasSubmissionRecord
    ? 4
    : Boolean(activeJob) || connectedLive
      ? 3
      : windowOpenOnly || activeDevice
        ? 2
        : 1;

  const chipStyle = (stepNum: number) => {
    if (currentFlowStep > stepNum) {
      return "border-emerald-200 bg-emerald-50 text-emerald-900";
    }
    if (currentFlowStep === stepNum) {
      return "border-amanah/40 bg-amanah/10 text-foreground";
    }
    return "border-border bg-muted/40 text-muted-foreground";
  };

  const split = state.portalMap.challanSplit;

  return (
    <div className="space-y-6">
      <ConnectConfirmDialog
        open={connectConfirmOpen}
        portalLabel="e-SRB"
        onCancel={() => setConnectConfirmOpen(false)}
        onConfirm={() => {
          if (pendingDeepLink) {
            window.location.href = pendingDeepLink;
          }
          setConnectConfirmOpen(false);
        }}
      />
      {!state.statusEvidenceMutationsEnabled && <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">SRB status and evidence updates are temporarily paused. Existing submission records and attached files remain available for review.</p>}
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-amanah">
          Step {stepNumber} · SRB Connect
        </p>
        <h2 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
          Get ready to file on e-SRB
        </h2>
        <p className="text-sm leading-6 text-muted-foreground">
          Your {state.periodLabel} {state.portalMap.formType} worksheet is ready to review.
          Use the steps below to connect, check your figures and review the filing process.
          This TaxRocket SRB workflow is monthly-only. SRB allows quarterly returns for specified classes, but TaxRocket does not support them and cannot read your filing frequency from the profile. If your e-SRB profile is quarterly or you are unsure, do not use this monthly draft for guided filing; a read-only portal check remains available.
        </p>
        {!hasSubmissionRecord && (
          <p className="inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-900">
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            No submission report recorded in TaxRocket
          </p>
        )}
      </div>

      {hasSubmissionRecord && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4 text-amber-700" />
            {state.status === "USER_REPORTED_SUBMITTED"
              ? "You reported this return as submitted"
              : "This return was previously marked submitted in TaxRocket"}
          </div>
          <p className="mt-1 text-xs text-amber-900">
            TaxRocket has not verified the official e-SRB acknowledgement. Recorded on {state.submissionRecordedAt ? formatWhen(state.submissionRecordedAt) : state.filedAt ? formatWhen(state.filedAt) : "date unavailable"}
            {state.srbReferenceNo ? ` · Reported return ref: ${state.srbReferenceNo}` : ""}
            {state.psidNo ? ` · PSID: ${state.psidNo}` : ""}
            {state.cprMain ? ` · Main CPR: ${state.cprMain}` : ""}
            {state.cprWithholdingS1 ? ` · S1 CPR: ${state.cprWithholdingS1}` : ""}
            {state.paymentDate ? ` · Payment date: ${state.paymentDate}` : ""}
          </p>
          {state.paymentDetailsRecordedAt && (
            <p className="mt-2 text-xs text-amber-900">
              Payment details were separately reported in TaxRocket on {formatWhen(state.paymentDetailsRecordedAt)}. They are not verified as paid by SRB.
            </p>
          )}
        </div>
      )}

      {!state.readiness.ready && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {state.readiness.blockers.join(" ")}
        </div>
      )}

      {state.readiness.reminders.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4 text-amber-700" />
            Compliance reminders before filing on e-SRB
          </div>
          <ul className="mt-1.5 list-disc space-y-1 pl-5">
            {state.readiness.reminders.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Keep the estimate visible; the detailed challan split is optional. */}
      <section aria-label="Estimated payment summary" className="rounded-xl border bg-card p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">1 · Check your estimate</p>
            <p className="mt-1 text-sm font-medium text-foreground">Estimated total cash deposit</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-amanah">{formatRupees(split.totalCashDepositPaisa)}</p>
          </div>
          <button
            type="button"
            aria-expanded={showPaymentBreakdown}
            aria-controls="srb-payment-breakdown"
            onClick={() => setShowPaymentBreakdown((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {showPaymentBreakdown ? "Hide breakdown" : "View breakdown"}
            {showPaymentBreakdown ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
          </button>
        </div>
        <p className="mt-2 text-xs leading-5 text-muted-foreground">
          An estimate, not proof of payment. Confirm the final amount, penalties and any separate challans on e-SRB.
        </p>
        {showPaymentBreakdown && (
          <div id="srb-payment-breakdown" className="mt-4 grid gap-2 border-t pt-4 sm:grid-cols-2">
            {[
              ["Main return · B-02384", formatRupees(split.mainReturnPayablePaisa)],
              ["Withholding · Row 14a (S1 CPR)", formatRupees(split.withholdingRow14aPaisa)],
              ["Collection agent · Row 14b", formatRupees(split.collectionAgentRow14bPaisa)],
              ["Total cash deposit · including POS", formatRupees(split.totalCashDepositPaisa)],
            ].map(([label, amount]) => (
              <div key={label} className="rounded-lg bg-muted/40 px-3 py-2.5">
                <p className="text-xs text-muted-foreground">{label}</p>
                <p className="mt-1 text-sm font-semibold tabular-nums text-foreground">{amount}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Primary option: TR Filing Agent e-SRB Connection */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Monitor className="h-4 w-4 text-amanah" />
              2 · Connect to e-SRB
            </CardTitle>
            <span
              className={cn(
                "rounded-full border px-2.5 py-0.5 text-xs font-medium",
                connectedLive
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : windowOpenOnly
                    ? "border-amber-200 bg-amber-50 text-amber-800"
                    : "border-border bg-muted/40 text-muted-foreground",
              )}
            >
              {connectedLive
                ? "Signed in to e-SRB"
                : windowOpenOnly
                  ? "Waiting for e-SRB sign-in"
                  : "Not connected"}
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            Use TR Filing Agent to open e-SRB on your computer. Sign in yourself,
            then check the taxpayer, period and figures in the portal. The agent guides
            the process, with review and submission checkpoints.
          </p>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            <div className={cn("rounded-lg border px-3 py-2 text-xs", chipStyle(1))}>
              <span className="font-semibold">1. Prepare in TaxRocket</span>
              <p className="mt-0.5 opacity-80">Review and approve your worksheet</p>
            </div>
            <div className={cn("rounded-lg border px-3 py-2 text-xs", chipStyle(2))}>
              <span className="font-semibold">2. Sign in yourself</span>
              <p className="mt-0.5 opacity-80">Use the e-SRB window</p>
            </div>
            <div className={cn("rounded-lg border px-3 py-2 text-xs", chipStyle(3))}>
              <span className="font-semibold">3. Check and submit</span>
              <p className="mt-0.5 opacity-80">Review the period and figures in e-SRB</p>
            </div>
            <div className={cn("rounded-lg border px-3 py-2 text-xs", chipStyle(4))}>
              <span className="font-semibold">4. Record acknowledgement</span>
              <p className="mt-0.5 opacity-80">You enter metadata; TaxRocket does not verify or attach a receipt</p>
            </div>
          </div>

          <section className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/50 p-4" aria-labelledby="srb-profile-confirmation-title">
            <div className="space-y-1">
              <h3 id="srb-profile-confirmation-title" className="text-sm font-semibold text-foreground">Confirm the official e-SRB profile</h3>
              <p className="text-xs leading-5 text-muted-foreground">
                TaxRocket supports monthly worksheets only. These user-reported profile details are used for the monthly/quarterly guard and any matching, profile-scoped due-date notice; they are not portal-verified and must not be inferred from invoice CPCs.
              </p>
            </div>
            {savedProfileMatchesForm && state.dueDateProfile && (
              <p role="status" className="rounded-md border border-emerald-200 bg-emerald-50 p-2 text-xs text-emerald-900">
                Saved user-reported profile: {state.dueDateProfile.returnFrequency} frequency{state.dueDateProfile.registeredServiceCpcs.length > 0 ? ` · registered CPCs ${state.dueDateProfile.registeredServiceCpcs.join(", ")}` : " · no registered service CPCs listed"}. TaxRocket has not verified these details.
              </p>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-xs font-medium text-foreground" htmlFor="srb-profile-frequency">
                Return frequency shown on e-SRB
                <select
                  id="srb-profile-frequency"
                  value={profileFrequency}
                  disabled={busyAction !== null}
                  onChange={(event) => {
                    setProfileFrequency(event.target.value as SrbDueDateProfile["returnFrequency"]);
                    setProfileFormDirty(true);
                    setProfileReviewed(false);
                  }}
                  className="block w-full rounded-md border bg-background px-3 py-2 text-sm font-normal"
                >
                  <option value="unknown">Not sure / unknown</option>
                  <option value="monthly">Monthly</option>
                  <option value="quarterly">Quarterly</option>
                </select>
              </label>
              <label className="space-y-1 text-xs font-medium text-foreground" htmlFor="srb-registered-service-cpcs">
                Registered service CPC code(s)
                <input
                  id="srb-registered-service-cpcs"
                  type="text"
                  value={registeredCpcInput}
                  disabled={busyAction !== null}
                  onInput={(event) => {
                    setRegisteredCpcInput(event.currentTarget.value);
                    setProfileFormDirty(true);
                    setProfileReviewed(false);
                  }}
                  placeholder="e.g. 71311, 83131"
                  className="block w-full rounded-md border bg-background px-3 py-2 text-sm font-normal"
                />
                <span className="block font-normal text-muted-foreground">Copy all registered service CPCs from the official profile, not invoice lines. Separate full five-digit codes with commas/spaces; leave blank only if none are listed.</span>
              </label>
            </div>
            {registeredCpcInput.trim() !== "" && parsedRegisteredCpcs === null && (
              <p role="alert" className="text-xs text-red-700">Enter only full five-digit CPC codes, up to 50, separated by commas or spaces.</p>
            )}
            {profileNeedsSave && (
              <>
                <label className="flex cursor-pointer items-start gap-2 rounded-md border bg-background p-3 text-xs text-foreground">
                  <input
                    type="checkbox"
                    checked={profileReviewed}
                    disabled={busyAction !== null}
                    onChange={(event) => setProfileReviewed(event.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[#094b30]"
                  />
                  <span>I checked the official e-SRB profile and confirm the return frequency and complete registered service CPC list above. This is my confirmation only; TaxRocket does not verify the profile.</span>
                </label>
                <div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busyAction !== null || !profileReviewed || !formDueDateProfile}
                    onClick={handleSaveProfile}
                    className="gap-1.5 bg-background"
                  >
                    {busyAction === "save_profile" && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Save profile details
                  </Button>
                </div>
              </>
            )}
            {profileNeedsSave && state.dueDateProfile && (
              <p className="text-xs text-amber-900">The fields have changed since the saved attestation. Guided filing stays disabled until you confirm and save them again.</p>
            )}
            {monthlyProfileConfirmed && state.readiness.blockers.length > 0 && (
              <p className="text-xs text-amber-900">After a profile change, review and approve the updated monthly worksheet before guided filing. {state.readiness.blockers[0]}</p>
            )}
          </section>

          {!connectedLive && !windowOpenOnly && !activeJob && (
            <div className="space-y-3 rounded-xl border bg-muted/20 p-4 text-sm">
              <p className="text-xs text-muted-foreground">
                {activeDevice
                  ? "TR Filing Agent is running, but the e.srb.gos.pk window is closed. Click below to open e-SRB and sign in."
                  : "Sign in to e.srb.gos.pk yourself inside TR Filing Agent. Do not enter your password on this screen."}
              </p>

              <div className="flex flex-wrap items-center gap-2">
                {!activeDevice && (
                  <Button asChild variant="outline" size="sm" className="gap-1.5">
                    <a href="/api/downloads/taxrocket-agent/windows">
                      <Download className="h-3.5 w-3.5" />
                      Download TR Filing Agent (Windows)
                    </a>
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  disabled={actionsDisabled || (!activeDevice && !installedAck)}
                  onClick={handleStartAndConnect}
                  className="gap-1.5"
                >
                  {busyAction === "connect" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ExternalLink className="h-3.5 w-3.5" />
                  )}
                  {activeDevice ? "Open e-SRB Window" : "Connect & Open e-SRB"}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => void loadState()}
                  className="gap-1.5 text-muted-foreground"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Refresh
                </Button>
                <Button asChild variant="ghost" size="sm" className="gap-1.5 text-muted-foreground">
                  <a href="https://e.srb.gos.pk/" target="_blank" rel="noreferrer">
                    <ExternalLink className="h-3.5 w-3.5" />
                    Open e.srb.gos.pk in browser
                  </a>
                </Button>
              </div>

              {!activeDevice && (
                <label className="flex cursor-pointer items-center gap-2 pt-1 text-xs text-foreground">
                  <input
                    type="checkbox"
                    checked={installedAck}
                    onChange={(e) => setInstalledAck(e.target.checked)}
                    className="h-4 w-4 accent-[#094b30]"
                  />
                  I have TR Filing Agent installed on this computer.
                </label>
              )}

              {session && (
                <p className="text-xs text-muted-foreground">
                  If TR Filing Agent did not open automatically,{" "}
                  <a
                    href={session.deepLink}
                    className="font-medium text-amanah underline"
                  >
                    click here to launch e-SRB Desktop session
                  </a>
                  .
                </p>
              )}
            </div>
          )}

          {windowOpenOnly && !activeJob && (
            <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950">
              <p className="font-medium">
                e.srb.gos.pk is open — please sign in inside that window.
              </p>
              <p className="text-amber-900">
                Enter your SRB user ID, password, and CAPTCHA in the e-SRB window.
                This screen detects your authenticated session automatically.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void loadState()}
                  className="gap-1.5 bg-white"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Check login status
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={actionsDisabled}
                  onClick={handleStartAndConnect}
                  className="gap-1.5"
                >
                  {busyAction === "connect" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ExternalLink className="h-3.5 w-3.5" />
                  )}
                  Reopen / focus e-SRB Window
                </Button>
              </div>
            </div>
          )}

          {connectedLive && !activeJob && (
            <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
              <p className="text-sm font-medium text-emerald-950">
                {state.readiness.guidedFilingAllowed
                  ? `Signed in to e-SRB — ready for guided ${state.portalMap.formType} verification`
                  : "Signed in to e-SRB — read-only checks are available"}
              </p>
              <p className="text-xs text-emerald-900">
                Start with a read-only check. Guided filing is only for a saved, user-confirmed monthly SRB profile; TaxRocket cannot verify profile details or legal eligibility. You must review your details and follow the payment and final submission checkpoints.
              </p>
              {!monthlyProfileConfirmed && (
                <p className="rounded-md border border-amber-200 bg-white/80 p-3 text-xs text-amber-950">
                  Confirm and save a monthly profile above before guided filing. Quarterly or unknown profiles should use read-only checks only.
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={actionsDisabled || !state.readiness.guidedFilingAllowed || !monthlyProfileConfirmed || Boolean(activeJob) || hasSubmissionRecord}
                  onClick={handleQueueAssisted}
                  className="gap-1.5"
                >
                  {busyAction === "assisted" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Play className="h-3.5 w-3.5" />
                  )}
                  Start guided filing
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={actionsDisabled || Boolean(activeJob)}
                  onClick={handleQueueDryRun}
                  className="gap-1.5 bg-white"
                >
                  {busyAction === "dry_run" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ShieldCheck className="h-3.5 w-3.5" />
                  )}
                  Run a read-only check
                </Button>
              </div>
              {hasSubmissionRecord && (
                <p className="text-xs text-amber-900">
                  This month is locked after a submission report. TaxRocket cannot confirm the portal accepted it. Reopening only unlocks the local draft; any revised return must be based on the figures and documents actually accepted on e-SRB.
                </p>
              )}
            </div>
          )}

          {activeJob && (
            <div className="space-y-3 rounded-xl border border-amanah/30 bg-amanah/5 p-4 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-medium">
                  {activeJob.status === "awaiting_user_action" ? (
                    <PauseCircle className="h-4 w-4 text-amber-700" />
                  ) : (
                    <Loader2 className="h-4 w-4 animate-spin text-amanah" />
                  )}
                  <span>
                    {activeJob.jobType === "srb_dry_run"
                      ? "Checking e-SRB screen & capturing census"
                      : `Guided ${state.portalMap.formType} filing on e-SRB`}{" "}
                    ·{" "}
                    {JOB_STATUS_LABELS[activeJob.status] ||
                      activeJob.status.replaceAll("_", " ")}
                  </span>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={busyAction !== null}
                  onClick={() => void handleCancel(activeJob.id)}
                  className="gap-1 text-red-700"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  Stop
                </Button>
              </div>

              {activeJob.status === "awaiting_user_action" && (
                <div className="space-y-3 rounded-lg border bg-background p-3.5">
                  <p className="font-medium text-foreground">
                    {PAUSE_TITLES[pauseActionLower] ||
                      "Your action is needed on e.srb.gos.pk"}
                  </p>
                  {activeJob.pauseMessage && (
                    <p className="text-xs text-muted-foreground">
                      {activeJob.pauseMessage}
                    </p>
                  )}

                  {needsReviewAck && (
                    <label className="flex cursor-pointer items-start gap-2 text-xs">
                      <input
                        type="checkbox"
                        className="mt-0.5 h-4 w-4 accent-[#094b30]"
                        checked={reviewAcked}
                        onChange={(e) => setReviewAcked(e.target.checked)}
                      />
                      <span>{SRB_REVIEW_ACK_TEXT}</span>
                    </label>
                  )}

                  {atFinalGate ? (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={busyAction !== null}
                        onClick={() =>
                          void handleResume(activeJob, {
                            finalSubmitConfirmed: true,
                          })
                        }
                        className="gap-1.5"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        I clicked Submit — check acknowledgement
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busyAction !== null}
                        onClick={() => void handleCancel(activeJob.id)}
                      >
                        Not now (keep draft)
                      </Button>
                    </div>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      disabled={
                        busyAction !== null || (needsReviewAck && !reviewAcked)
                      }
                      onClick={() => void handleResume(activeJob)}
                      className="gap-1.5"
                    >
                      <Play className="h-3.5 w-3.5" />
                      Continue in TR Filing Agent
                    </Button>
                  )}
                </div>
              )}

              <RunSummaryCard job={activeJob} />
            </div>
          )}

          {!activeJob && latestJob && (
            <div className="space-y-2 rounded-xl border bg-muted/20 p-3.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-foreground">
                  Last run:{" "}
                  {latestJob.jobType === "srb_dry_run"
                    ? "e-SRB Dry Run & Census"
                    : "Guided e-SRB Filing"}{" "}
                  — {JOB_STATUS_LABELS[latestJob.status] || latestJob.status}
                </span>
                <span className="text-muted-foreground">
                  {formatWhen(latestJob.completedAt || latestJob.createdAt)}
                </span>
              </div>
              {latestJob.errorMessage && (
                <p className="text-red-700">{latestJob.errorMessage}</p>
              )}
              <RunSummaryCard job={latestJob} />
            </div>
          )}
        </CardContent>
      </Card>

      {/* Copy-ready SST-03 Row-by-Row Reference */}
      <Card>
        <CardHeader className="pb-3">
          <button
            type="button"
            onClick={() => setShowRowReference((v) => !v)}
            aria-expanded={showRowReference}
            aria-controls="srb-row-reference"
            className="flex w-full items-center justify-between text-left"
          >
            <CardTitle className="flex items-center gap-2 text-base">
              <Copy className="h-4 w-4 text-amanah" />
              3 · View filing values &amp; downloads
            </CardTitle>
            {showRowReference ? (
              <ChevronDown className="h-4 w-4 text-muted-foreground" />
            ) : (
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            )}
          </button>
          <p className="text-xs text-muted-foreground">
            Use these values and files when you review your {state.portalMap.formType} on e-SRB. Nothing is submitted from here.
          </p>
        </CardHeader>
        {showRowReference && (
          <CardContent id="srb-row-reference" className="space-y-4 border-t pt-4">
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline" size="sm" className="gap-1.5">
                <a href={`/api/sales-tax/srb/${filingId}/export?kind=workbook`}>
                  <Download className="h-3.5 w-3.5" />
                  SST-03 Workbook (.xlsx)
                </a>
              </Button>
              <Button asChild variant="outline" size="sm" className="gap-1.5">
                <a href={`/api/sales-tax/srb/${filingId}/export?kind=annex-c-csv`}>
                  <Download className="h-3.5 w-3.5" />
                  Annex-C Sales (.csv)
                </a>
              </Button>
              <Button asChild variant="outline" size="sm" className="gap-1.5">
                <a href={`/api/sales-tax/srb/${filingId}/export?kind=annex-a-csv`}>
                  <Download className="h-3.5 w-3.5" />
                  Annex-A Purchases (.csv)
                </a>
              </Button>
              <Button asChild variant="outline" size="sm" className="gap-1.5">
                <a href={`/api/sales-tax/srb/${filingId}/export?kind=portal-checklist`}>
                  <Download className="h-3.5 w-3.5" />
                  Portal checklist (.txt)
                </a>
              </Button>
              <Button asChild variant="outline" size="sm" className="gap-1.5">
                <a href={`/api/sales-tax/srb/${filingId}/export?kind=sstw06-xlsx`}>
                  <Download className="h-3.5 w-3.5" />
                  Form SSTW-05/06 (.xlsx)
                </a>
              </Button>
              <Button asChild variant="outline" size="sm" className="gap-1.5">
                <a href={`/api/sales-tax/srb/${filingId}/export?kind=portal-json`}>
                  <Download className="h-3.5 w-3.5" />
                  e-SRB Portal Map (.json)
                </a>
              </Button>
            </div>

            <div className="max-h-72 overflow-auto rounded-lg border">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-muted/80 text-[11px] text-muted-foreground">
                  <tr>
                    <th className="whitespace-nowrap px-3 py-2 font-medium">Row</th>
                    <th className="px-3 py-2 font-medium">Description</th>
                    <th className="whitespace-nowrap px-3 py-2 text-right font-medium">Amount (Rs)</th>
                    <th className="whitespace-nowrap px-3 py-2 text-right font-medium">Copy</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {state.portalMap.sst03Rows.map((row) => {
                    const rupeeVal =
                      row.amountRupees !== null
                        ? String(Math.round(row.amountRupees))
                        : row.valueRupees !== null
                          ? String(Math.round(row.valueRupees))
                          : "";
                    const isCopied = copiedRow === row.sr;
                    return (
                      <tr key={row.sr} className="hover:bg-muted/20">
                        <td className="whitespace-nowrap px-3 py-2 font-medium text-foreground">{row.sr}</td>
                        <td className="px-3 py-2 text-muted-foreground">{row.description}</td>
                        <td className="whitespace-nowrap px-3 py-2 text-right font-medium tabular-nums">
                          {rupeeVal ? Number(rupeeVal).toLocaleString("en-US") : "—"}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-right">
                          {rupeeVal && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-6 px-2 text-[11px]"
                              aria-label={isCopied ? `Copied row ${row.sr}` : `Copy amount for row ${row.sr}`}
                              onClick={() => copyValue(row.sr, rupeeVal)}
                            >
                              {isCopied ? (
                                <Check className="h-3 w-3 text-emerald-700" />
                              ) : (
                                "Copy"
                              )}
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        )}
      </Card>

      {/* SRB-only Annex-C progress note; this is user-reported, not portal-verified. */}
      {!hasSubmissionRecord && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Annex-C upload tracking</CardTitle>
            <p className="text-xs text-muted-foreground">
              {displayDueDates
                ? savedMonthlyProfileConfirmed
                  ? `Monthly dates based on your saved user-reported e-SRB profile (not portal-verified): Annex-C ${displayDueDates.annexC}, payment ${displayDueDates.payment}, return ${displayDueDates.returnFiling}. Confirm current notices with SRB. `
                  : `Monthly Rule 13A/14 baseline references only (profile not confirmed): Annex-C ${displayDueDates.annexC}, payment ${displayDueDates.payment}, return ${displayDueDates.returnFiling}. These are not confirmed deadlines for this taxpayer; check the official profile and confirm dates with SRB. `
                : state.portalMap?.dueDateReview?.status === "quarterly_profile_unsupported"
                  ? "No monthly Annex-C, payment or return dates are calculated for this reported quarterly profile; confirm the prescribed dates with SRB. "
                  : "Dates are not calculated for this unsupported period; confirm the prescribed dates with SRB. "}
              This record is your own note only—TaxRocket cannot see or verify an e-SRB upload.
            </p>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-xs text-foreground">
              Latest user-reported status: <strong>{state.annexCProgress.status ?? "not recorded"}</strong>
              {state.annexCProgress.recordedAt ? ` · ${formatWhen(state.annexCProgress.recordedAt)}` : ""}
              {" · Not verified by e-SRB"}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-xs font-medium" htmlFor="srb-annex-c-progress">Status you reported</label>
              <select
                id="srb-annex-c-progress"
                className="h-9 rounded-lg border bg-background px-3 text-sm"
                disabled={!state.statusEvidenceMutationsEnabled}
                value={annexCProgressStatus || state.annexCProgress.status || ""}
                onChange={(event) => setAnnexCProgressStatus(event.target.value as "" | "PARTIAL" | "COMPLETE")}
              >
                <option value="">Choose status</option>
                <option value="PARTIAL">Partial Annex-C uploaded</option>
                <option value="COMPLETE">Complete Annex-C uploaded</option>
              </select>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={actionsDisabled || !state.statusEvidenceMutationsEnabled || !(annexCProgressStatus || state.annexCProgress.status)}
                onClick={() => void handleSaveAnnexCProgress()}
              >
                {busyAction === "annex_c_progress" ? "Saving…" : "Save my status"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Secondary option: Record manual e-SRB submission */}
      {!hasSubmissionRecord && (
        <Card>
          <CardHeader className="pb-3">
            <button
              type="button"
              onClick={() => setShowManualCard((v) => !v)}
              aria-expanded={showManualCard}
              aria-controls="srb-manual-submission"
              className="flex w-full items-center justify-between text-left"
            >
              <CardTitle className="flex items-center gap-2 text-base">
                <FileSpreadsheet className="h-4 w-4 text-amanah" />
                Already filed on e-SRB?
              </CardTitle>
              {showManualCard ? (
                <ChevronDown className="h-4 w-4 text-muted-foreground" />
              ) : (
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              )}
            </button>
            <p className="text-xs text-muted-foreground">
              Record metadata from the acknowledgement you reviewed. No receipt file is uploaded here; TaxRocket stores your report only and does not verify the portal record. A PSID is payment metadata, not a return acknowledgement. Never enter your e-SRB password, PIN, OTP, or CAPTCHA text in notes.
            </p>
          </CardHeader>

          {showManualCard && (
            <CardContent id="srb-manual-submission" className="space-y-4 border-t pt-4">
              {!state.statusEvidenceMutationsEnabled && <p className="rounded-md border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900">Recording new acknowledgement or payment metadata is paused. Existing records remain visible.</p>}
              <fieldset disabled={!state.statusEvidenceMutationsEnabled} className="space-y-4 disabled:opacity-60">
              <div className="grid gap-3 sm:grid-cols-2">
                <p className="sm:col-span-2 text-xs font-semibold text-foreground">1. Return acknowledgement metadata · user-reported</p>
                <label className="block space-y-1 text-xs font-medium text-foreground">
                  <span>e-SRB return reference no (from acknowledgement) *</span>
                  <input
                    value={srbRef}
                    onChange={(e) => setSrbRef(e.target.value)}
                    placeholder="e.g. SST03-202609-000123"
                    maxLength={60}
                    className="h-9 w-full rounded-lg border bg-background px-3 text-sm"
                  />
                </label>
                <p className="sm:col-span-2 text-xs font-semibold text-foreground">2. Payment metadata · entered by you, separate from the return reference</p>
                <label className="block space-y-1 text-xs font-medium text-foreground">
                  <span>PSID number</span>
                  <input
                    value={psidNo}
                    onChange={(e) => setPsidNo(e.target.value)}
                    placeholder="e.g. 2026091500012345"
                    maxLength={40}
                    className="h-9 w-full rounded-lg border bg-background px-3 text-sm"
                  />
                </label>
                <label className="block space-y-1 text-xs font-medium text-foreground">
                  <span>Main return CPR no</span>
                  <input
                    value={cprMain}
                    onChange={(e) => setCprMain(e.target.value)}
                    placeholder="Optional CPR reference"
                    maxLength={40}
                    className="h-9 w-full rounded-lg border bg-background px-3 text-sm"
                  />
                </label>
                <label className="block space-y-1 text-xs font-medium text-foreground">
                  <span>S1 withholding CPR (Head B-02384)</span>
                  <input
                    value={cprS1}
                    onChange={(e) => setCprS1(e.target.value)}
                    placeholder="Optional S1 series CPR"
                    maxLength={40}
                    className="h-9 w-full rounded-lg border bg-background px-3 text-sm"
                  />
                </label>
                <label className="block space-y-1 text-xs font-medium text-foreground">
                  <span>Payment date (YYYY-MM-DD)</span>
                  <input
                    type="date"
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    maxLength={10}
                    className="h-9 w-full rounded-lg border bg-background px-3 text-sm"
                  />
                </label>
                <label className="block space-y-1 text-xs font-medium text-foreground">
                  <span>Filing notes (optional)</span>
                  <input
                    value={subNotes}
                    onChange={(e) => setSubNotes(e.target.value)}
                    placeholder="Challan or bank branch reference"
                    maxLength={240}
                    className="h-9 w-full rounded-lg border bg-background px-3 text-sm"
                  />
                </label>
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={confirmManualSubmit}
                  onChange={(e) => setConfirmManualSubmit(e.target.checked)}
                  className="h-4 w-4 accent-[#094b30]"
                />
                I reviewed the official e-SRB acknowledgement for this period. These details are my report; TaxRocket has not verified the receipt.
              </label>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!confirmManualSubmit || actionsDisabled}
                onClick={handleMarkSubmitted}
                className="gap-1.5"
              >
                {busyAction === "mark_submitted" && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                Record my acknowledgement details
              </Button>
              </fieldset>
            </CardContent>
          )}
        </Card>
      )}
    </div>
  );
}
