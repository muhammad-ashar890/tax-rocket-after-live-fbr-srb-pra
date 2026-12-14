"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { getPraPreparationDraftAction, savePraPreparationDraftAction } from "@/app/actions/sales-tax-pra-preparation";
import type { getPraReturnAction } from "@/app/actions/sales-tax-pra-return";
import { WizardShellLayout } from "@/components/tax/filing/wizard-shell-layout";
import { TaxRocketLogo } from "@/components/tax/taxrocket-logo";
import { StepHeading } from "@/components/tax/wizard-ui";
import { Button } from "@/components/ui/button";
import { formatPeriod } from "@/lib/sales-tax/profile";
import { installPraHistoryGuard } from "@/lib/sales-tax/pra/navigation-guard";
import { praMonthBounds } from "@/lib/sales-tax/pra/return-link";
import type { PraPreparationDraftDetails, PraPreparationEvidenceInfo } from "@/lib/sales-tax/pra/types";
import { PraManualWorkpapers } from "./pra-manual-workpapers";
import { PraPreparationWorkspace } from "./pra-preparation-workspace";
import { PraWorkpaperSummary } from "./pra-workpaper-summary";
import { PraConditionalCases } from "./pra-conditional-cases";
import { PraReviewSnapshotPanel } from "./pra-review-snapshot";
import { PraCapitalLedger } from "./pra-capital-ledger";
import { PraDraftCalculation } from "./pra-draft-calculation";
import { PraRecordedFigures } from "./pra-recorded-figures";
import { PraPhase3Working } from "./pra-phase3-working";
import { PraManualCalculation } from "./pra-manual-calculation";
import { PraScenarioTools } from "./pra-scenario-tools";
import { PraResearchGuidance } from "./pra-research-guidance";
import { PraManualHandoff } from "./pra-manual-handoff";
import { PraConnectReadiness } from "./pra-connect-readiness";
import { PRA_WIZARD_STEPS, praWizardStepIndex, type PraWizardStepId } from "./pra-wizard-steps";

type Data = Extract<Awaited<ReturnType<typeof getPraReturnAction>>, { success: true }>["data"];
const STEPS = PRA_WIZARD_STEPS.map((item) => item.label);
const BUSINESS = praWizardStepIndex("business"), AUTHORITIES = praWizardStepIndex("authorities"),
  MONTH = praWizardStepIndex("month"), SETUP_REVIEW = praWizardStepIndex("setupReview"),
  SALES = praWizardStepIndex("sales"), PURCHASE = praWizardStepIndex("purchases"),
  CHECK = praWizardStepIndex("checks"), BANK = praWizardStepIndex("bankEvidence"),
  FIGURES = praWizardStepIndex("figures"), REVIEW = praWizardStepIndex("returnReview"),
  HANDOFF = praWizardStepIndex("handoff");

/** Two optional editors share one step. Neither may clear the other's unsaved
 * or in-flight state when it reports its own status. Records remain separate. */
function PraSalesEntryStep({ draftId, evidence, onInvoiceChanged, onWithholdingChanged, onDirtyChange, onBusyChange, onEvidenceChange }: {
  draftId: string;
  evidence: PraPreparationEvidenceInfo[];
  onInvoiceChanged: () => void;
  onWithholdingChanged: () => void;
  onDirtyChange: (dirty: boolean) => void;
  onBusyChange: (busy: boolean) => void;
  onEvidenceChange: (items: PraPreparationEvidenceInfo[]) => void;
}) {
  const dirty = useRef({ invoice: false, withholding: false });
  const busy = useRef({ invoice: false, withholding: false });
  const invoiceDirty = useCallback((value: boolean) => { dirty.current.invoice = value; onDirtyChange(dirty.current.invoice || dirty.current.withholding); }, [onDirtyChange]);
  const withholdingDirty = useCallback((value: boolean) => { dirty.current.withholding = value; onDirtyChange(dirty.current.invoice || dirty.current.withholding); }, [onDirtyChange]);
  const invoiceBusy = useCallback((value: boolean) => { busy.current.invoice = value; onBusyChange(busy.current.invoice || busy.current.withholding); }, [onBusyChange]);
  const withholdingBusy = useCallback((value: boolean) => { busy.current.withholding = value; onBusyChange(busy.current.invoice || busy.current.withholding); }, [onBusyChange]);
  return <div className="space-y-4">
    <PraManualWorkpapers draftId={draftId} evidence={evidence} invoiceDirection="SALES" onChanged={onInvoiceChanged} onDirtyChange={invoiceDirty} onBusyChange={invoiceBusy} onEvidenceChange={onEvidenceChange} />
    <PraConditionalCases draftId={draftId} evidence={evidence} onChanged={onWithholdingChanged} onDirtyChange={withholdingDirty} onBusyChange={withholdingBusy} />
  </div>;
}

/** Authority-specific return shell for a linked monthly PRA draft. There is no
 * rollout gate: PRA reaches this shell through the shared Sales Tax wizard, the
 * same way FBR and SRB reach their own shells. It prepares locally only and
 * never calculates a verified liability, files, or pays. */
export function PraReturnFlow({ data, todayIso }: { data: Data; todayIso: string }) {
  const [step, setStep] = useState(SALES);
  // As in the earlier PRA wizard, the rail checkmark represents screen
  // navigation only. It does not certify tax data or portal readiness.
  const [furthest, setFurthest] = useState(SALES);
  const [draft, setDraft] = useState<PraPreparationDraftDetails | null>(null);
  const [checksRevision, setChecksRevision] = useState(0);
  const [evidence, setEvidence] = useState<PraPreparationEvidenceInfo[]>([]);
  const [branch, setBranch] = useState("");
  const [service, setService] = useState("");
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [childBusy, setChildBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  // Refs close the gap before React commits state, and the sequence prevents
  // an older draft request from overwriting the currently displayed draft.
  // The history guard is installed once, so it reads these refs instead of
  // re-subscribing on every render.
  const loadSequence = useRef(0);
  const loadingRef = useRef(false);
  const operationRef = useRef(false);
  const childBusyRef = useRef(false);
  const dirtyRef = useRef(false);
  const stepRef = useRef(SALES);
  const bounds = praMonthBounds(data.year, data.month);
  const periodLabel = formatPeriod({ year: data.year, month: data.month });
  const updateDirty = useCallback((value: boolean) => { dirtyRef.current = value; setDirty(value); }, []);
  const updateChildBusy = useCallback((value: boolean) => { childBusyRef.current = value; setChildBusy(value); }, []);
  const updateEvidence = useCallback((value: PraPreparationEvidenceInfo[]) => setEvidence(value), []);
  const withholdingChanged = useCallback(() => { setChecksRevision((value) => value + 1); setDraft((old) => old ? { ...old, reviewedAt: null } : old); }, []);
  const load = useCallback(async () => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    const sequence = ++loadSequence.current;
    setLoading(true); setError("");
    try {
      const result = await getPraPreparationDraftAction(data.draftId);
      if (sequence !== loadSequence.current) return;
      if (result.success === false) { setDraft(null); setError(result.error); return; }
      setDraft(result.draft); setEvidence(result.draft.evidence);
      setBranch(result.draft.branchBusinessId ?? ""); setService(result.draft.serviceDescription ?? "");
    } catch {
      if (sequence === loadSequence.current) { setDraft(null); setError("Could not load saved PRA records."); }
    } finally {
      if (sequence === loadSequence.current) { loadingRef.current = false; setLoading(false); }
    }
  }, [data.draftId]);
  useEffect(() => {
    void load();
    return () => { loadSequence.current += 1; loadingRef.current = false; };
  }, [load]);
  useEffect(() => {
    if (!dirty && !busy && !childBusy && step !== FIGURES) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, busy, childBusy, step]);

  // Re-reading the whole draft unmounts the active child while loading. The
  // invoice/document editor, check card, bank workspace and figure tools can
  // contain temporary state not covered by the shared dirty flag (for example
  // a chosen file or scenario inputs). Never unmount them merely because the
  // window regained focus. Re-entering a step still reloads through moveTo().
  // Read-only/setup and snapshot review screens continue to refresh; the
  // server's exact-token mark remains authoritative for a stale review.
  useEffect(() => {
    const refresh = () => {
      if (dirtyRef.current || loadingRef.current || operationRef.current || childBusyRef.current) return;
      if ([SALES, PURCHASE, CHECK, BANK, FIGURES].includes(stepRef.current)) return;
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      void load();
    };
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, [load]);

  useEffect(() => { stepRef.current = step; }, [step]);

  // Capture same-tab app links even when they live outside the wizard shell.
  // New tabs/downloads are not destructive. Browser history and imperative
  // router navigation need independent protection and must not be assumed safe.
  useEffect(() => {
    const guardLink = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target;
      if (!(target instanceof window.Element)) return;
      const anchor = target.closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor || anchor.hasAttribute("download") || (anchor.target && anchor.target.toLowerCase() !== "_self")) return;
      const destination = new URL(anchor.href, window.location.href);
      if (destination.origin !== window.location.origin || (destination.pathname === window.location.pathname && destination.search === window.location.search)) return;
      if (busy || operationRef.current || childBusyRef.current || loading || loadingRef.current ||
          ((dirtyRef.current || step === FIGURES) && !window.confirm("Leave this return? Unsaved changes will be lost."))) {
        event.preventDefault(); event.stopPropagation();
      }
    };
    document.addEventListener("click", guardLink, true);
    return () => document.removeEventListener("click", guardLink, true);
  }, [busy, loading, step]);

  // Same-document back/forward guard. The sentinel fallback has a known
  // multi-entry history traversal limitation and is not a guarantee against
  // losing unsaved data. Cross-document departures use beforeunload.
  useEffect(() => installPraHistoryGuard(() => {
    // An in-flight operation or load blocks outright; no choice is offered.
    if (operationRef.current || childBusyRef.current || loadingRef.current) return true;
    // Unsaved form edits and temporary scenario inputs need explicit consent.
    if (dirtyRef.current || stepRef.current === FIGURES) {
      return !window.confirm("Leave this return? Unsaved changes will be lost.");
    }
    return false;
  }), []);

  function moveTo(next: number) {
    if (next === step || busy || operationRef.current || childBusyRef.current || childBusy || loading || loadingRef.current || next < 0 || next >= STEPS.length) return;
    if ((dirty || step === FIGURES) && !window.confirm("Leave this step? Unsaved form changes and temporary scenario inputs will be lost.")) return;
    updateDirty(false); setError(""); setMessage(""); setFurthest((value) => Math.max(value, next)); setStep(next);
    // Refresh the owner-scoped draft and saved evidence after a step.
    void load();
  }
  async function saveBusinessNotes() {
    if (!draft || busy || operationRef.current || loadingRef.current) return;
    operationRef.current = true; setBusy(true); setError("");
    try {
      const result = await savePraPreparationDraftAction({ draftId: data.draftId, businessName: draft.businessName, registrationNo: draft.registrationNo, periodStart: draft.periodStart, periodEnd: draft.periodEnd, branchBusinessId: branch, serviceDescription: service });
      if (result.success === false) { setError(result.error); return; }
      updateDirty(false); await load(); setMessage("Business notes saved.");
    } catch { setError("Could not save the business notes."); }
    finally { operationRef.current = false; setBusy(false); }
  }
  if (!bounds) return <p role="alert">Invalid PRA month. This return cannot be opened.</p>;
  const railItems = STEPS.map((label, index) => ({
    label,
    current: index === step,
    // Restores the existing wizard's visited-step checkmarks; these are
    // navigation indicators, not proof of validation or filing readiness.
    completed: index <= furthest && index !== step,
    canNavigate: index <= furthest && index !== step,
  }));
  const summary = [{ label: "Business", value: data.businessName }, { label: "Registration", value: data.registrationNo }, { label: "Authority", value: "PRA (Punjab)" }, { label: "Period", value: periodLabel }, { label: "Status", value: "Draft · not filed" }];
  const descriptions: Record<PraWizardStepId, string> = {
    business: "Your saved business information for this return.",
    authorities: "The authority selected for this return.",
    month: "The month covered by this return.",
    setupReview: "Check the return setup before continuing.",
    sales: "Add the sales and service invoices for this month.",
    purchases: "Add the purchase and expense invoices for this month.",
    checks: "Review the saved records and address any alerts.",
    bankEvidence: "Review supporting records and bank evidence.",
    figures: "See what is available for your return figures.",
    returnReview: "Review the saved records for this month.",
    handoff: "PRA portal connection and filing status.",
  };

  return <div>
    <div className="flex items-center justify-between gap-3"><div className="flex items-center gap-3"><TaxRocketLogo showWordmark={false} /><div><h1 className="text-lg font-semibold">Sales tax return · {periodLabel}</h1><p className="text-xs text-muted-foreground">PRA local preparation only</p></div></div><Link href="/tax/sales-tax" className="text-sm underline">All returns</Link></div>
    <WizardShellLayout showRail railItems={railItems} summaryRows={summary} blockers={[...(dirty ? ["Save or discard the current unsaved form before leaving this step."] : []), "Verified PRA return calculation and portal connection are not available yet."]} onRailItemClick={moveTo}>
      <div className="space-y-5">
        <StepHeading eyebrow={`Step ${step + 1}`} title={STEPS[step]} description={descriptions[PRA_WIZARD_STEPS[step].id]} />
        <div role="note" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <span className="font-semibold">Draft only · Not filed.</span>{" "}
          Verified PRA return calculation and portal connection are not available yet; no return or payment is submitted from this app.
        </div>
        {step >= SALES && step <= FIGURES && <p className="text-xs text-muted-foreground">Changes saved in another tab may not appear until you leave and reopen this step.</p>}
        {loading && <p role="status">Loading saved PRA records…</p>}
        {error && <p role="alert" className="rounded bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        {message && <p role="status" className="rounded bg-emerald-50 p-3 text-sm">{message}</p>}
        {!loading && !draft && <Button type="button" variant="outline" onClick={() => void load()}>Retry loading</Button>}
        {draft && !loading && <>
          {step === BUSINESS && <div className="space-y-4">
            <dl className="grid gap-3 sm:grid-cols-2"><div className="rounded-xl border bg-muted/20 p-4"><dt className="text-xs text-muted-foreground">Business</dt><dd className="mt-1 text-sm font-semibold">{draft.businessName}</dd></div><div className="rounded-xl border bg-muted/20 p-4"><dt className="text-xs text-muted-foreground">Registration number</dt><dd className="mt-1 text-sm font-semibold">{draft.registrationNo}</dd></div></dl>
            <p className="text-sm text-muted-foreground">Business identity and period are locked for this linked month. You can update the notes below.</p>
            <div className="grid gap-3 sm:grid-cols-2"><label className="block text-sm font-medium">Branch / business ID<input className="mt-1 w-full rounded-lg border bg-background p-2 font-normal" value={branch} maxLength={80} onChange={(e) => {setBranch(e.target.value); updateDirty(true);}} /></label><label className="block text-sm font-medium">Service description<input className="mt-1 w-full rounded-lg border bg-background p-2 font-normal" value={service} maxLength={160} onChange={(e) => {setService(e.target.value); updateDirty(true);}} /></label></div><Button type="button" disabled={busy || !dirty} onClick={() => void saveBusinessNotes()}>Save notes</Button></div>}
          {step === AUTHORITIES && <div className="rounded-xl border border-amanah/25 bg-amanah/5 p-4"><p className="text-xs text-muted-foreground">Selected authority</p><p className="mt-1 font-semibold">PRA (Punjab)</p><p className="mt-2 text-sm text-muted-foreground">The authority is locked for this return month.</p></div>}
          {step === MONTH && <div className="rounded-xl border bg-muted/20 p-4"><p className="text-xs text-muted-foreground">Return month</p><p className="mt-1 font-semibold">{periodLabel}</p><p className="mt-1 text-sm text-muted-foreground">{bounds.start} to {bounds.end}</p><p className="mt-3 text-xs text-muted-foreground">PRA due dates are not verified in this draft.</p></div>}
          {step === SETUP_REVIEW && <div className="rounded-xl border bg-muted/20 p-4"><dl className="space-y-3 text-sm"><div className="flex justify-between gap-3"><dt className="text-muted-foreground">Business</dt><dd className="text-right font-medium">{draft.businessName}</dd></div><div className="flex justify-between gap-3"><dt className="text-muted-foreground">Registration</dt><dd className="text-right font-medium">{draft.registrationNo}</dd></div><div className="flex justify-between gap-3"><dt className="text-muted-foreground">Authority</dt><dd className="text-right font-medium">PRA (Punjab)</dd></div><div className="flex justify-between gap-3"><dt className="text-muted-foreground">Month</dt><dd className="text-right font-medium">{periodLabel}</dd></div></dl></div>}
          {/* Invoice steps can upload a document as encrypted evidence, so they keep the shared evidence list current. */}
          {step === SALES && <PraSalesEntryStep key={`${data.draftId}:sales`} draftId={data.draftId} evidence={evidence} onInvoiceChanged={() => setDraft((old) => old ? { ...old, reviewedAt: null } : old)} onWithholdingChanged={withholdingChanged} onDirtyChange={updateDirty} onBusyChange={updateChildBusy} onEvidenceChange={updateEvidence} />}
          {step === PURCHASE && <PraManualWorkpapers key={`${data.draftId}:purchase`} draftId={data.draftId} evidence={evidence} invoiceDirection="PURCHASE" onChanged={() => setDraft((old) => old ? { ...old, reviewedAt: null } : old)} onDirtyChange={updateDirty} onBusyChange={updateChildBusy} onEvidenceChange={updateEvidence} />}
          {step === CHECK && <div className="space-y-4"><PraWorkpaperSummary key={`${data.draftId}:${checksRevision}`} draftId={data.draftId} periodStart={bounds.start} periodEnd={bounds.end} /><div className="flex flex-wrap gap-2"><Button type="button" variant="outline" disabled={busy || childBusy || loading} onClick={() => moveTo(SALES)}>Go to sales invoices</Button><Button type="button" variant="outline" disabled={busy || childBusy || loading} onClick={() => moveTo(PURCHASE)}>Go to purchase invoices</Button></div></div>}
          {step === BANK && <PraPreparationWorkspace key={data.draftId} todayIso={todayIso} initialDraftId={data.draftId} embedded onDirtyChange={updateDirty} onBusyChange={updateChildBusy} onEvidenceChange={updateEvidence} />}
          {step === FIGURES && <div className="space-y-4">
            <section className="rounded-xl border bg-card p-4"><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">PRA return figures</p><h3 className="mt-1 font-semibold">Verified PRA return calculation is not available yet</h3><p className="mt-2 text-sm text-muted-foreground">Saved invoices are not yet converted into a verified PRA return or tax payable. The existing tools below are preparation tools, not verified tax results.</p></section>
            <PraRecordedFigures draftId={data.draftId} periodStart={bounds.start} periodEnd={bounds.end} />
            <PraPhase3Working draftId={data.draftId} periodStart={bounds.start} periodEnd={bounds.end} />
            <details className="rounded-xl border bg-muted/20 p-4"><summary className="cursor-pointer text-sm font-semibold">Advanced assumptions (optional)</summary><div className="mt-4"><PraDraftCalculation draftId={data.draftId} periodStart={bounds.start} periodEnd={bounds.end} /></div></details>
            <details className="rounded-xl border bg-muted/20 p-4"><summary className="cursor-pointer text-sm font-semibold">Other calculation and research tools</summary><p className="mt-2 text-xs text-muted-foreground">These tools do not produce verified return figures. Capital ledger entries are saved; unsaved and temporary scenario inputs are lost when you leave this step.</p><div className="mt-4 space-y-5"><PraCapitalLedger draftId={data.draftId} onBusyChange={updateChildBusy} /><PraManualCalculation /><PraScenarioTools periodStart={bounds.start} periodEnd={bounds.end} /><PraResearchGuidance periodStart={bounds.start} periodEnd={bounds.end} /></div></details>
          </div>}
          {step === REVIEW && <div className="space-y-4"><section className="rounded-xl border bg-muted/20 p-4"><h3 className="font-semibold">Return calculation is not ready</h3><p className="mt-1 text-sm text-muted-foreground">A calculated PRA return and approval are not available yet.</p></section><PraReviewSnapshotPanel draftId={data.draftId} onBusyChange={updateChildBusy} /></div>}
          {step === HANDOFF && <div className="space-y-4">
            <section className="rounded-xl border bg-card p-4"><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">PRA Connect</p><h3 className="mt-1 font-semibold">Open PRA sign-in</h3><p className="mt-2 text-sm text-muted-foreground">The official PRA portal opens in a new tab. Sign in there to access your PRA dashboard. TaxRocket cannot verify the login or access the dashboard, and does not automatically enter, submit or pay a return.</p><Button asChild className="mt-4"><a href="https://e.pra.punjab.gov.pk/public/txplogin.xhtml" target="_blank" rel="noopener noreferrer">Open PRA sign-in</a></Button></section>
            <PraConnectReadiness draftId={data.draftId} />
            <p role="note" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">Local snapshot review is available on the Review return step. It is not PRA approval; no return has been submitted or paid here.</p>
            <details className="rounded-xl border bg-muted/20 p-4"><summary className="cursor-pointer text-sm font-semibold">Existing manual guide and portal notes</summary><div className="mt-4"><PraManualHandoff draftId={data.draftId} evidence={evidence} onBackToEvidence={() => moveTo(BANK)} /><a href="https://e.pra.punjab.gov.pk/Home.aspx" target="_blank" rel="noreferrer" className="mt-3 inline-block text-sm underline">Open official PRA portal</a></div></details></div>}
          <div className="flex justify-between gap-3 border-t pt-4"><Button type="button" variant="outline" disabled={busy || childBusy || loading || step === BUSINESS} onClick={() => moveTo(step - 1)}>Back</Button>{step < HANDOFF ? <Button type="button" disabled={busy || childBusy || loading} onClick={() => moveTo(step + 1)}>Continue</Button> : <Button asChild variant="outline"><Link href="/tax/sales-tax">All returns</Link></Button>}</div>
        </>}
      </div>
    </WizardShellLayout>
  </div>;
}
