"use client";

import { useCallback, useEffect, useState } from "react";
import { ConnectConfirmDialog } from "@/components/tax/connect-confirm-dialog";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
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
  cancelSalesTaxJobAction,
  getSalesTaxFbrConnectStateAction,
  markSalesTaxReturnFiledAction,
  queueSalesTaxAssistedFilingJobAction,
  queueSalesTaxDryRunJobAction,
  resumeSalesTaxJobAfterPauseAction,
  startSalesTaxFbrConnectionAction,
  type SalesTaxFbrConnectState,
  type SalesTaxJobView,
} from "@/app/actions/sales-tax-fbr";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatRupees } from "@/lib/sales-tax/money";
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
  session_reconnect: "Sign in to FBR IRIS to continue",
  portal_inspection: "Checking your FBR IRIS Sales Tax screen",
  password_reset: "FBR password update needed",
  otp_captcha_pin: "Complete OTP, CAPTCHA, or PIN in FBR IRIS",
  otp_required: "Enter OTP in FBR IRIS",
  captcha_required: "Solve CAPTCHA in FBR IRIS",
  pin_required: "Enter your FBR IRIS PIN",
  sales_tax_review_pause: "Review your numbers in FBR IRIS",
  payment_psid: "Create or pay your PSID challan in FBR IRIS",
  psid_payment: "Create or pay your PSID challan in FBR IRIS",
  final_submit_confirmation: "Ready for final submission",
  final_review: "Ready for final submission",
};

const JOB_STATUS_LABELS: Record<string, string> = {
  created: "Starting...",
  offered_to_device: "Sending to TR Filing Agent...",
  accepted_by_device: "Opening FBR IRIS...",
  running: "Working in FBR IRIS...",
  awaiting_user_action: "Waiting for you",
  completed: "Completed",
  failed: "Stopped with an issue",
  cancelled: "Stopped",
};

const REVIEW_ACK_TEXT =
  "I have checked the figures inside FBR IRIS and confirm they match my return.";

function isFinalSubmitPause(pauseAction: string | null): boolean {
  const act = (pauseAction || "").toLowerCase();
  return act.includes("final_submit") || act.includes("final_review");
}

function formatWhen(iso: string | null | undefined): string {
  if (!iso) return "";
  return new Date(iso).toLocaleString();
}

function RunSummaryCard({ job }: { job: SalesTaxJobView }) {
  const [showTechnical, setShowTechnical] = useState(false);
  const summary = job.resultSummary as {
    dryRun?: boolean;
    submitted?: boolean;
    fbrReferenceNo?: string | null;
    censusPath?: string | null;
    analysis?: {
      url?: string;
      annexTabsFound?: string[];
      str7Check?: { matched?: number; differs?: number; notSeen?: number };
      identity?: {
        registrationMatch?: string;
        portalTaxpayerName?: string | null;
        taxpayerNameMatch?: string;
      };
      screen?: {
        isDashboard?: boolean;
        hasStr7Screen?: boolean;
        annexTabsFound?: string[];
      };
      warnings?: string[];
    };
  } | null;

  const analysis = summary?.analysis;
  const hasTechnical = Boolean(
    analysis?.url ||
      summary?.censusPath ||
      (Array.isArray(job.logs) && job.logs.length > 0),
  );
  if (!analysis && !summary?.fbrReferenceNo && !hasTechnical) return null;

  const annexTabs =
    analysis?.annexTabsFound || analysis?.screen?.annexTabsFound || [];

  return (
    <div className="space-y-2 rounded-lg border bg-background p-3 text-xs">
      {analysis?.str7Check && (
        <div className="flex flex-wrap gap-4 text-foreground">
          <span>
            Matched lines: <strong>{analysis.str7Check.matched ?? 0}</strong>
          </span>
          {(analysis.str7Check.differs ?? 0) > 0 && (
            <span className="text-amber-700">
              Differences found: <strong>{analysis.str7Check.differs}</strong>
            </span>
          )}
          {analysis.identity?.registrationMatch === "matched" && (
            <span className="text-emerald-700">STRN verified</span>
          )}
          {analysis.identity?.registrationMatch === "mismatch" && (
            <span className="font-medium text-red-700">
              Signed-in FBR account STRN does not match this business
            </span>
          )}
        </div>
      )}

      {analysis?.identity?.portalTaxpayerName && (
        <p className="text-muted-foreground">
          Signed in to FBR IRIS as:{" "}
          <strong className="text-foreground">
            {analysis.identity.portalTaxpayerName}
          </strong>
        </p>
      )}

      {Array.isArray(analysis?.warnings) && analysis.warnings.length > 0 && (
        <div className="space-y-1 rounded-md border border-amber-200 bg-amber-50 p-2.5 text-amber-950">
          {analysis.warnings.map((w, idx) => (
            <p key={idx}>{w}</p>
          ))}
        </div>
      )}

      {summary?.fbrReferenceNo && (
        <p className="font-medium text-emerald-700">
          FBR Reference / PSID: {summary.fbrReferenceNo}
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
            {showTechnical ? "Hide details" : "Show activity details"}
          </button>

          {showTechnical && (
            <div className="mt-2 space-y-1.5 rounded-md border bg-muted/30 p-2.5 text-[11px] text-muted-foreground">
              {annexTabs.length > 0 && (
                <p>Tabs detected: {annexTabs.join(", ")}</p>
              )}
              {analysis?.url && <p className="truncate">Page: {analysis.url}</p>}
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

export function FbrConnectStep({
  filingId,
  stepNumber,
  onError,
  onFiledStatusChange,
}: {
  filingId: string;
  stepNumber: number;
  onError: (msg: string | null) => void;
  onFiledStatusChange?: (status: string) => void;
}) {
  const [state, setState] = useState<SalesTaxFbrConnectState | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [session, setSession] = useState<DesktopSession | null>(null);
  const [connectConfirmOpen, setConnectConfirmOpen] = useState(false);
  const [pendingDeepLink, setPendingDeepLink] = useState("");
  const [installedAck, setInstalledAck] = useState(false);
  const [reviewAcked, setReviewAcked] = useState(false);
  const [rule14Acked, setRule14Acked] = useState(false);
  const [manualRefNo, setManualRefNo] = useState("");
  const [confirmManualSubmit, setConfirmManualSubmit] = useState(false);
  const [showManualCard, setShowManualCard] = useState(false);

  const loadState = useCallback(async () => {
    const res = await getSalesTaxFbrConnectStateAction(filingId);
    if (!res.success) {
      onError(res.error);
      setLoading(false);
      return;
    }
    setState(res.state);
    onFiledStatusChange?.(res.state.status);
    setLoading(false);
  }, [filingId, onError, onFiledStatusChange]);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  const activeJob: SalesTaxJobView | null =
    state?.jobs.find((j) => ACTIVE_JOB_STATUSES.has(j.status)) ?? null;
  const latestJob: SalesTaxJobView | null = state?.jobs[0] ?? null;

  useEffect(() => {
    if (!state) return;
    const shouldPoll =
      Boolean(session) ||
      Boolean(activeJob) ||
      state.connection?.status === "WAITING_FOR_AGENT" ||
      state.connection?.status === "AGENT_CONNECTED";
    if (!shouldPoll) return;

    const timer = window.setInterval(() => {
      void loadState();
    }, 3000);
    return () => window.clearInterval(timer);
  }, [activeJob, loadState, session, state]);

  async function handleStartAndConnect() {
    if (busyAction) return;
    setBusyAction("connect");
    onError(null);
    try {
      const startRes = await startSalesTaxFbrConnectionAction(filingId, {
        rule14Confirmed: rule14Acked,
      });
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

  async function handleQueueDryRun() {
    if (busyAction) return;
    setBusyAction("dry_run");
    onError(null);
    try {
      const res = await queueSalesTaxDryRunJobAction(filingId, {
        rule14Confirmed: rule14Acked,
      });
      if (!res.success) onError(res.error);
      await loadState();
    } finally {
      setBusyAction(null);
    }
  }

  async function handleQueueAssisted() {
    if (busyAction) return;
    setBusyAction("assisted");
    onError(null);
    try {
      const res = await queueSalesTaxAssistedFilingJobAction(filingId, {
        rule14Confirmed: rule14Acked,
      });
      if (!res.success) onError(res.error);
      await loadState();
    } finally {
      setBusyAction(null);
    }
  }

  async function handleResume(
    job: SalesTaxJobView,
    options?: { finalSubmitConfirmed?: boolean },
  ) {
    if (busyAction) return;
    setBusyAction("resume");
    onError(null);
    try {
      const isReviewPause =
        (job.pauseAction || "").toLowerCase() === "sales_tax_review_pause";
      const res = await resumeSalesTaxJobAfterPauseAction(job.id, {
        ...(options?.finalSubmitConfirmed
          ? { finalSubmitConfirmed: true }
          : {}),
        ...(isReviewPause
          ? {
              acknowledged: reviewAcked,
              acknowledgementText: REVIEW_ACK_TEXT,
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
      const res = await cancelSalesTaxJobAction(jobId);
      if (!res.success) onError(res.error);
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
      const res = await markSalesTaxReturnFiledAction(filingId, manualRefNo, {
        rule14Confirmed: rule14Acked,
      });
      if (!res.success) {
        onError(res.error);
        return;
      }
      await loadState();
    } finally {
      setBusyAction(null);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 rounded-xl border bg-card p-6 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        Getting your return ready for FBR IRIS...
      </div>
    );
  }

  if (!state) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        Could not load your FBR filing status. Please refresh and try again.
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
  const irisAuthenticated = Boolean(activeDevice?.localFbrConnectedAt);
  const windowOpenOnly = Boolean(
    activeDevice && !irisAuthenticated && state.fbrWindowOpen,
  );
  const connectedLive = irisAuthenticated;
  const pauseActionLower = (activeJob?.pauseAction || "").toLowerCase();
  const needsReviewAck = pauseActionLower === "sales_tax_review_pause";
  const atFinalGate = isFinalSubmitPause(activeJob?.pauseAction ?? null);
  const rule14Blocked =
    Boolean(state.readiness.rule14ThreeRequired) && !rule14Acked;
  const actionsDisabled =
    !state.readiness.ready || rule14Blocked || busyAction !== null;

  const currentFlowStep =
    state.status === "SUBMITTED" || Boolean(activeJob)
      ? 3
      : connectedLive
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

  return (
    <div className="space-y-6">
      <ConnectConfirmDialog
        open={connectConfirmOpen}
        portalLabel="FBR"
        onCancel={() => setConnectConfirmOpen(false)}
        onConfirm={() => {
          if (pendingDeepLink) {
            window.location.href = pendingDeepLink;
          }
          setConnectConfirmOpen(false);
        }}
      />
      <div>
        <p className="text-xs font-medium uppercase tracking-wide text-amanah">
          Step {stepNumber} · File with FBR
        </p>
        <h2 className="mt-1 text-xl font-semibold text-foreground">
          Submit your {state.periodLabel} return to FBR IRIS
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Use TR Filing Agent to send your approved figures into FBR
          IRIS, or download the Excel files to upload them yourself.
        </p>
      </div>

      {state.status === "SUBMITTED" && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          <div className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="h-4 w-4 text-emerald-700" />
            Return submitted to FBR IRIS
          </div>
          <p className="mt-1 text-xs text-emerald-800">
            Recorded on {state.filedAt ? formatWhen(state.filedAt) : "file"}
            {state.fbrReferenceNo
              ? ` · FBR Reference / PSID: ${state.fbrReferenceNo}`
              : ""}
          </p>
        </div>
      )}

      {!state.readiness.ready && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {state.readiness.blockers.join(" ")}
        </div>
      )}

      {state.readiness.warnings.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4 text-amber-700" />
            Before you submit
          </div>
          <ul className="mt-1.5 list-disc space-y-1 pl-5">
            {state.readiness.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Clean return snapshot */}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border bg-card p-3.5">
          <p className="text-xs text-muted-foreground">Sales invoices</p>
          <p className="mt-1 text-lg font-semibold">
            {state.readiness.annexCCount}
          </p>
        </div>
        <div className="rounded-xl border bg-card p-3.5">
          <p className="text-xs text-muted-foreground">Purchase invoices</p>
          <p className="mt-1 text-lg font-semibold">
            {state.readiness.annexACount}
          </p>
        </div>
        <div className="rounded-xl border bg-card p-3.5">
          <p className="text-xs text-muted-foreground">Imports / Exports</p>
          <p className="mt-1 text-lg font-semibold">
            {state.readiness.annexBCount} / {state.readiness.annexDCount}
          </p>
        </div>
        <div className="rounded-xl border bg-card p-3.5">
          <p className="text-xs text-muted-foreground">Tax payable</p>
          <p className="mt-1 text-lg font-semibold text-amanah">
            {formatRupees(state.totals.balancePayablePaisa)}
          </p>
        </div>
      </div>

      {state.readiness.rule14ThreeRequired && (
        <div className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
          <p className="font-semibold">
            Late-filing approval required (past 6-month limit)
          </p>
          <p className="text-amber-900">
            This return is past the 6-month late window (
            {state.readiness.rule14ThreeCutoffIso}). FBR rules require
            Commissioner Inland Revenue permission before submitting in IRIS.
          </p>
          <label className="flex cursor-pointer items-start gap-2 pt-1 font-medium text-amber-950">
            <input
              type="checkbox"
              checked={rule14Acked}
              onChange={(e) => setRule14Acked(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[#094b30]"
            />
            <span>
              I confirm I have Commissioner Inland Revenue permission (or an open
              filing window in IRIS) to submit this return.
            </span>
          </label>
        </div>
      )}

      {/* Primary Guided TR Filing Agent Flow */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-base">
            <span className="flex items-center gap-2">
              <Monitor className="h-4 w-4 text-amanah" />
              File directly with TR Filing Agent
            </span>
            <span
              className={cn(
                "rounded-full border px-2.5 py-0.5 text-xs font-medium",
                connectedLive
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : windowOpenOnly
                    ? "border-amber-200 bg-amber-50 text-amber-800"
                    : "border-border bg-muted text-muted-foreground",
              )}
            >
              {connectedLive
                ? "Signed in to FBR IRIS"
                : windowOpenOnly
                  ? "Sign in to FBR IRIS"
                  : activeDevice
                    ? "App open"
                    : "Not connected yet"}
            </span>
          </CardTitle>
        </CardHeader>

        <CardContent className="space-y-5">
          {/* 3-step simple guide */}
          <ol className="grid gap-2 text-xs sm:grid-cols-3">
            <li className={cn("rounded-lg border px-3 py-2 font-medium", chipStyle(1))}>
              1. Connect TR Filing Agent
            </li>
            <li className={cn("rounded-lg border px-3 py-2 font-medium", chipStyle(2))}>
              2. Sign in to FBR IRIS
            </li>
            <li className={cn("rounded-lg border px-3 py-2 font-medium", chipStyle(3))}>
              3. Review &amp; Submit
            </li>
          </ol>

          {!connectedLive && !windowOpenOnly && !activeJob && (
            <div className="space-y-3 rounded-xl border bg-muted/20 p-4 text-sm">
              <p className="text-xs text-muted-foreground">
                {activeDevice
                  ? "TR Filing Agent is running, but the FBR IRIS window is closed. Click below to open FBR IRIS and sign in."
                  : "You always log in to FBR IRIS yourself inside TR Filing Agent. Your password is never saved, and nothing is submitted until you click confirm at the end."}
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
                  {activeDevice ? "Open FBR IRIS Window" : "Connect & Open FBR IRIS"}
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
                    click here to open TR Filing Agent
                  </a>
                  .
                </p>
              )}
            </div>
          )}

          {windowOpenOnly && !activeJob && (
            <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950">
              <p className="font-medium">
                FBR IRIS is open — please sign in inside that window.
              </p>
              <p className="text-amber-900">
                Enter your CNIC/NTN, password, and CAPTCHA in the FBR window.
                This screen updates automatically once you are logged in.
              </p>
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
            </div>
          )}

          {connectedLive && !activeJob && (
            <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
              <p className="text-sm font-medium text-emerald-950">
                Signed in to FBR IRIS — ready to{" "}
                {state.liveFilingEnabled ? "prepare your return" : "check your return"}
              </p>
              <p className="text-xs text-emerald-900">
                {state.liveFilingEnabled
                  ? "TaxRocket will open your return inside FBR IRIS, verify all amounts, and pause for your final confirmation before submitting."
                  : "Safe preview mode is active — TaxRocket will open FBR IRIS and check your return without submitting it."}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={actionsDisabled || Boolean(activeJob)}
                  onClick={handleQueueAssisted}
                  className="gap-1.5"
                >
                  {busyAction === "assisted" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Play className="h-3.5 w-3.5" />
                  )}
                  {state.liveFilingEnabled
                    ? "Start Filing in FBR IRIS"
                    : "Check & Preview in FBR IRIS"}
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
                  Quick Check Only
                </Button>
              </div>
            </div>
          )}

          {/* Active run status & simple pause prompts */}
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
                    {activeJob.jobType === "sales_tax_dry_run"
                      ? "Checking your return in FBR IRIS"
                      : "Filing your return in FBR IRIS"}{" "}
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
                      "Your action is needed in FBR IRIS"}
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
                      <span>{REVIEW_ACK_TEXT}</span>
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
                        Confirm &amp; Submit Return to FBR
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
                  {latestJob.jobType === "sales_tax_dry_run"
                    ? "Return Check"
                    : "FBR Filing"}{" "}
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

      {/* Secondary option: Download Excel files & mark manual filing */}
      <Card>
        <CardHeader className="pb-3">
          <button
            type="button"
            onClick={() => setShowManualCard((v) => !v)}
            className="flex w-full items-center justify-between text-left"
          >
            <CardTitle className="flex items-center gap-2 text-base">
              <FileSpreadsheet className="h-4 w-4 text-amanah" />
              Prefer to upload files manually in FBR IRIS?
            </CardTitle>
            {showManualCard ? (
              <ChevronDown className="h-4 w-4 text-muted-foreground" />
            ) : (
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            )}
          </button>
          <p className="text-xs text-muted-foreground">
            Download ready-to-upload FBR Excel files or record your submission
            if you already filed on the IRIS website.
          </p>
        </CardHeader>

        {showManualCard && (
          <CardContent className="space-y-5 border-t pt-4">
            <div className="space-y-2">
              <p className="text-xs font-medium text-foreground">
                1. Download your FBR Excel files
              </p>
              <div className="flex flex-wrap gap-2">
                <Button asChild variant="outline" size="sm" className="gap-1.5">
                  <a href={`/api/sales-tax/${filingId}/export?kind=pack`}>
                    <Download className="h-3.5 w-3.5" />
                    Full Return Summary (.xlsx)
                  </a>
                </Button>
                {state.dsiAvailable ? (
                  <Button asChild variant="outline" size="sm" className="gap-1.5">
                    <a href={`/api/sales-tax/${filingId}/export?kind=dsi`}>
                      <Download className="h-3.5 w-3.5" />
                      Sales Invoices — DSI (.xlsx)
                    </a>
                  </Button>
                ) : (
                  <Button variant="outline" size="sm" disabled>
                    No Sales invoices
                  </Button>
                )}
                {state.dpiAvailable ? (
                  <Button asChild variant="outline" size="sm" className="gap-1.5">
                    <a href={`/api/sales-tax/${filingId}/export?kind=dpi`}>
                      <Download className="h-3.5 w-3.5" />
                      Purchase Invoices — DPI (.xlsx)
                    </a>
                  </Button>
                ) : (
                  <Button variant="outline" size="sm" disabled>
                    No Purchase invoices
                  </Button>
                )}
              </div>
            </div>

            {state.status !== "SUBMITTED" && (
              <div className="space-y-3 border-t pt-4">
                <p className="text-xs font-medium text-foreground">
                  2. Already submitted inside FBR IRIS?
                </p>
                <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
                  <div className="space-y-1">
                    <label
                      htmlFor="fbr-ref-no"
                      className="block text-xs font-medium text-muted-foreground"
                    >
                      FBR Reference / PSID Number (optional)
                    </label>
                    <input
                      id="fbr-ref-no"
                      type="text"
                      className="h-9 w-full rounded-lg border bg-background px-3 text-sm outline-none transition-colors focus:border-amanah focus:ring-2 focus:ring-amanah/20"
                      placeholder="e.g. IRIS-ST-202610-12345"
                      value={manualRefNo}
                      onChange={(e) => setManualRefNo(e.target.value)}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!confirmManualSubmit || actionsDisabled}
                    onClick={handleMarkSubmitted}
                  >
                    {busyAction === "mark_submitted" ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      "Mark Return as Submitted"
                    )}
                  </Button>
                </div>
                <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={confirmManualSubmit}
                    onChange={(e) => setConfirmManualSubmit(e.target.checked)}
                    className="h-4 w-4 accent-[#094b30]"
                  />
                  I confirm I have filed this return inside FBR IRIS.
                </label>
              </div>
            )}
          </CardContent>
        )}
      </Card>
    </div>
  );
}
