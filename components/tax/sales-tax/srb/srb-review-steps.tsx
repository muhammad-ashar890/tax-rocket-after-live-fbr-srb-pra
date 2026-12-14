"use client";

import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCopy,
  Download,
  FileCheck2,
  Loader2,
  RotateCcw,
} from "lucide-react";

import { StepHeading } from "@/components/tax/wizard-ui";
import { Button } from "@/components/ui/button";
import { formatRupees } from "@/lib/sales-tax/money";
import type { SrbMonthState } from "@/lib/sales-tax/srb/state";
import type { SrbReturnLine } from "@/lib/sales-tax/srb";
import { cn } from "@/lib/utils";

import { formatIsoDate } from "../format";
import { ProblemList } from "../invoice-steps";

const amount = (paisa: number | null) => (paisa === null ? "" : formatRupees(paisa).replace("Rs ", ""));

/** How many problems stop the estimate, and how many are reminders. */
export function srbProblemCounts(state: SrbMonthState) {
  const mustFix = state.review.problems.filter((problem) => problem.severity !== "warning").length;
  return { mustFix, toCheck: state.review.problems.length - mustFix };
}

export function SrbCheckStep({ stepNumber, state }: { stepNumber: number; state: SrbMonthState }) {
  const { mustFix, toCheck } = srbProblemCounts(state);
  const problems = state.review.problems;
  const group = (sheet: string) => problems.filter((problem) => problem.sheet === sheet);
  const groups = [
    { title: "Sales", items: group("sales") },
    { title: "Purchases", items: group("purchases") },
    { title: "Whole return", items: problems.filter((problem) => problem.sheet !== "sales" && problem.sheet !== "purchases") },
  ].filter((entry) => entry.items.length > 0);
  return (
    <div className="space-y-6">
      <StepHeading
        eyebrow={`Step ${stepNumber}`}
        title="Check your lines"
        description="Fix anything marked Must fix or Blocks the estimate. Items marked Please check are reminders."
      />
      {groups.length === 0 ? (
        <p className="flex items-center gap-2 rounded-xl border border-amanah/20 bg-amanah/5 p-4 text-sm text-amanah">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          No problems found. Your lines are ready for the next step.
        </p>
      ) : (
        <div className="space-y-6">
          <p className="text-sm text-foreground">
            <span className="font-semibold">{mustFix}</span> to fix · <span className="font-semibold">{toCheck}</span> to check.
            {mustFix > 0 ? " Correct the marked items in sales, purchases or Your figures as indicated." : " Nothing here needs a change."}
          </p>
          {groups.map((entry) => (
            <section key={entry.title} className="space-y-2">
              <h3 className="text-sm font-semibold text-foreground">
                {entry.title} <span className="font-normal text-muted-foreground">({entry.items.length})</span>
              </h3>
              <ProblemList problems={entry.items} />
            </section>
          ))}
        </div>
      )}
      <p className="rounded-xl border bg-muted/30 p-3 text-sm text-muted-foreground">
        Next, you will add the figures that are not on any line, and then review your return worksheet.
      </p>
    </div>
  );
}

/** Row groups in the order of form SST-03. */
const SECTIONS: { title: string; srs: string[] }[] = [
  { title: "Input tax (purchases)", srs: ["1", "2", "3", "4", "5", "6", "7", "7a", "7b", "8"] },
  { title: "Output tax (sales and exports)", srs: ["9a", "9b", "10", "11", "12", "13", "14", "14a", "14b", "15"] },
  { title: "Credit carried forward and refunds", srs: ["16", "17", "18", "19"] },
  { title: "Additional amounts and total", srs: ["20", "21", "22", "23", "24", "25", "26", "27"] },
];

function formatApprovedDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Karachi" });
}

function LineRow({ line }: { line: SrbReturnLine }) {
  const strong = line.sr === "15" || line.sr === "26" || line.sr === "8";
  return (
    <tr className={cn("border-t", strong && "bg-muted/30 font-semibold")}>
      <td className="whitespace-nowrap px-3 py-2 align-top text-muted-foreground">{line.sr}</td>
      <td className="px-3 py-2 align-top">
        <span className="text-foreground">{line.description}</span>
        {(line.status === "provisional" || line.status === "input") && (
          <span className="mt-1 flex flex-wrap items-center gap-1.5">
            {line.status === "provisional" && (
              <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-amber-700">
                Pending confirmation
              </span>
            )}
            {line.status === "input" && (
              <span className="rounded-full border px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                Entered by you
              </span>
            )}
          </span>
        )}
        {line.note && line.status !== "provisional" && <span className="block text-xs font-normal text-muted-foreground">{line.note}</span>}
      </td>
      <td className="whitespace-nowrap px-3 py-2 text-right align-top tabular-nums">{amount(line.value)}</td>
      <td className="whitespace-nowrap px-3 py-2 text-right align-top tabular-nums">
        {line.sr === "10"
          ? ""
          : line.sr === "14"
            ? line.note?.startsWith("No")
              ? "No"
              : "Yes"
            : amount(line.amount)}
      </td>
    </tr>
  );
}

export function SrbReviewStep({
  stepNumber,
  filingId,
  state,
  loading,
  paymentDue,
  reviewed,
  onReviewed,
  onRecordSubmission,
  onReopenDraft,
  onPrepareAmendment,
  statusEvidenceMutationsEnabled = true,
  lifecycleBusy = false,
}: {
  stepNumber: number;
  filingId?: string;
  state: SrbMonthState;
  loading: boolean;
  paymentDue: string | null;
  reviewed: boolean;
  onReviewed: (value: boolean) => void;
  onRecordSubmission?: (payload: {
    srbReferenceNo: string;
    psidNo: string;
    cprMain: string;
    cprWithholdingS1: string;
    paymentDate: string;
    notes: string;
    acknowledgementReviewed: boolean;
  }) => Promise<void> | void;
  onReopenDraft?: () => Promise<void> | void;
  onPrepareAmendment?: () => Promise<void> | void;
  statusEvidenceMutationsEnabled?: boolean;
  lifecycleBusy?: boolean;
}) {
  const [copied, setCopied] = useState<"done" | "failed" | null>(null);
  const [srbRef, setSrbRef] = useState("");
  const [psidNo, setPsidNo] = useState("");
  const [cprMain, setCprMain] = useState("");
  const [cprS1, setCprS1] = useState("");
  const [payDate, setPayDate] = useState("");
  const [subNotes, setSubNotes] = useState("");
  const [acknowledgementReviewed, setAcknowledgementReviewed] = useState(false);
  const { review, filingMeta, amendmentDiff, portalMap, portalReadiness } = state;
  const approved = review.approval?.current === true;
  const isSubmitted = filingMeta ? filingMeta.status !== "DRAFT" : false;
  const byLine = new Map(review.lines.map((line) => [line.sr, line]));

  async function copyWorksheet() {
    try {
      await navigator.clipboard.writeText(review.worksheet);
      setCopied("done");
    } catch {
      setCopied("failed");
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <StepHeading eyebrow={`Step ${stepNumber}`} title="Review your return" />
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Preparing your worksheet…
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <StepHeading
        eyebrow={`Step ${stepNumber}`}
        title="Review your return"
        description="This is a worksheet to help you fill form SST-03 on the SRB portal. Nothing has been sent to SRB."
      />
      {!statusEvidenceMutationsEnabled && <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">SRB status/evidence updates are paused in this environment. Existing records are still visible; changing those records is unavailable until the rollout is enabled.</p>}

      {isSubmitted && filingMeta && (
        <div className="space-y-3 rounded-xl border border-amanah/30 bg-amanah/5 p-4 text-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="flex items-center gap-2 font-semibold text-foreground">
                <FileCheck2 className="h-4 w-4 text-amanah" />
                {filingMeta.status === "USER_REPORTED_SUBMITTED"
                  ? "You reported this return as submitted"
                  : "This return was marked submitted in TaxRocket"}
              </p>
              <p className="text-xs text-muted-foreground">
                {filingMeta.submissionRecordedAt
                  ? `Recorded in TaxRocket on ${formatApprovedDate(filingMeta.submissionRecordedAt)}.`
                  : filingMeta.filedAt
                    ? `Recorded in TaxRocket on ${formatApprovedDate(filingMeta.filedAt)}.`
                    : "Recorded in TaxRocket; date unavailable."}
                TaxRocket has not verified the e-SRB acknowledgement; no receipt file is attached.
                {filingMeta.referenceNo ? ` User-reported reference: ${filingMeta.referenceNo}.` : ""}
                {filingMeta.psidNo ? ` PSID: ${filingMeta.psidNo}.` : ""}
                {filingMeta.cprMain ? ` Main CPR: ${filingMeta.cprMain}.` : ""}
                {filingMeta.cprWithholdingS1 ? ` S1 CPR: ${filingMeta.cprWithholdingS1}.` : ""}
                {filingMeta.paymentDate ? ` Paid: ${formatIsoDate(filingMeta.paymentDate)}.` : ""}
              </p>
              {filingMeta.paymentDetailsRecordedAt && (
                <p className="text-xs text-amber-900">
                  Payment details separately reported in TaxRocket on {formatApprovedDate(filingMeta.paymentDetailsRecordedAt)}; SRB payment status is not verified.
                </p>
              )}
              {filingMeta.notes && (
                <p className="text-xs text-muted-foreground">Note: {filingMeta.notes}</p>
              )}
            </div>
            {onReopenDraft && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onReopenDraft}
                disabled={lifecycleBusy || !statusEvidenceMutationsEnabled}
                className="gap-1.5 bg-background"
              >
                {lifecycleBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RotateCcw className="h-3.5 w-3.5" />
                )}
                Reopen draft
              </Button>
            )}
          </div>
        </div>
      )}

      {approved && review.approval && !isSubmitted && (
        <p className="flex items-start gap-2 rounded-xl border border-amanah/20 bg-amanah/5 p-3 text-sm text-foreground">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-amanah" />
          <span>You approved this worksheet on {formatApprovedDate(review.approval.approvedAt)}. Continue to Step 10 (SRB Connect) to review e-SRB yourself or record your acknowledgement metadata after you file.</span>
        </p>
      )}
      {review.approval && !approved && (
        <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-foreground">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>Your lines or figures changed after you approved this worksheet. Review it again and approve it again.</span>
        </p>
      )}

      {!review.canEstimate ? (
        <div className="space-y-3">
          <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-foreground">
            The worksheet could not be prepared. Read the message below, then go back and correct it.
          </p>
          <ProblemList problems={review.problems} />
        </div>
      ) : (
        <>
          <div className="rounded-xl border bg-card p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Estimated balance payable (row 26)</p>
            <p className="mt-1 text-2xl font-semibold text-foreground">{formatRupees(review.balancePayable ?? 0)}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Pending confirmation. Compare it with the figure the portal shows, and pay the amount the portal shows.
              {paymentDue ? ` Monthly payment date based on your user-reported e-SRB profile: ${formatIsoDate(paymentDue)} (not portal-verified; confirm current notices with SRB).` : ""}
            </p>
          </div>

          <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-foreground">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>
              Rows 1 to 12 follow FORM SST-03 directly. Rows 13 to 19, 24 and 26 follow FORM SST-03 formulas and Part II
              input restrictions, and remain flagged pending confirmation against a live SRB portal return. Enter your
              lines on the portal first and compare rows 5, 9a, 9b, 11 and 14a with this worksheet. Calculated credits,
              entered evidence and local readiness checks do not establish legal eligibility, prove payment, or confirm SRB acceptance.
            </span>
          </p>

          {(review.exemptOutputValue > 0 ||
            (review.rule22Apportionment.applied && review.rule22Apportionment.totalDisallowed > 0) ||
            review.annexEInstallments.length > 0 ||
            review.collectionAgentCreditTable2 > 0 ||
            review.posFeeRupees > 0 ||
            (byLine.get("14a")?.amount ?? 0) > 0 ||
            (byLine.get("14b")?.amount ?? 0) > 0) && (
            <div className="space-y-1.5 rounded-xl border bg-card p-3.5 text-xs text-muted-foreground">
              {review.exemptOutputValue > 0 && (
                <p>
                  First Schedule (Section 10(1)) exempt services reported on Annex-C:{" "}
                  <span className="font-semibold text-foreground">{formatRupees(review.exemptOutputValue)}</span> (0% tax; excluded from rows 9a/9b).
                </p>
              )}
              {review.rule22Apportionment.applied && review.rule22Apportionment.totalDisallowed > 0 && (
                <p>
                  Rule 22(3) apportionment applied in Row 4:{" "}
                  <span className="font-semibold text-foreground">{formatRupees(review.rule22Apportionment.totalDisallowed)}</span>{" "}
                  disallowed across non-taxable/reduced/out-of-Sindh turnover ({formatRupees(review.rule22Apportionment.nonTaxableTurnover)} of{" "}
                  {formatRupees(review.rule22Apportionment.totalTurnover)}).
                </p>
              )}
              {review.annexEInstallments.length > 0 && (
                <p>
                  Annex-E Section 15B 1/12th capital goods credit ({review.annexEInstallments.length} asset(s)):{" "}
                  <span className="font-semibold text-foreground">{formatRupees(review.annexEComputed3)}</span> added to Row 3 this month.
                </p>
              )}
              {review.collectionAgentCreditTable2 > 0 && (
                <p>
                  Annex-C1 Table-II collection-agent credit applied in Row 13:{" "}
                  <span className="font-semibold text-foreground">{formatRupees(review.collectionAgentCreditTable2)}</span>.
                </p>
              )}
              {(byLine.get("14a")?.amount ?? 0) > 0 && (
                <p>
                  Row 14a withholding deposit: pay{" "}
                  <span className="font-semibold text-foreground">{formatRupees(byLine.get("14a")?.amount ?? 0)}</span>{" "}
                  under Head &quot;B-02384&quot; (&quot;S1&quot; series CPR) and issue Form SSTW-05 / SSTW-06.
                </p>
              )}
              {(byLine.get("14b")?.amount ?? 0) > 0 && (
                <p>
                  Row 14b collection-agent tax: deposit{" "}
                  <span className="font-semibold text-foreground">{formatRupees(byLine.get("14b")?.amount ?? 0)}</span>{" "}
                  under Head &quot;B-02384&quot; by the 15th with no input offset.
                </p>
              )}
              {review.posFeeRupees > 0 && (
                <p>
                  OIB POS service fee (SRB-3-4/25/2026):{" "}
                  <span className="font-semibold text-foreground">{formatRupees(review.posFeeRupees * 100)}</span> ({review.posFeeRupees} POS invoices at Re 1 each).
                </p>
              )}
            </div>
          )}

          {review.annexEInstallments.length > 0 && (
            <section className="space-y-1.5">
              <h3 className="text-sm font-semibold text-foreground">Annex-E Section 15B 1/12th schedule</h3>
              <div className="overflow-x-auto rounded-xl border bg-card">
                <table className="w-full min-w-[24rem] text-xs">
                  <thead>
                    <tr className="text-left text-muted-foreground">
                      <th className="px-3 py-2 font-medium">Document</th>
                      <th className="px-3 py-2 font-medium">HS Code</th>
                      <th className="px-3 py-2 font-medium">Installment</th>
                      <th className="px-3 py-2 text-right font-medium">This month credit</th>
                      <th className="px-3 py-2 text-right font-medium">Remaining</th>
                    </tr>
                  </thead>
                  <tbody>
                    {review.annexEInstallments.map((item) => (
                      <tr key={item.entryId} className="border-t">
                        <td className="px-3 py-2 font-medium text-foreground">{item.docNo}</td>
                        <td className="px-3 py-2 text-muted-foreground">{item.hsCode}</td>
                        <td className="px-3 py-2 text-muted-foreground">
                          {item.installmentNo} / {item.totalInstallments}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">{formatRupees(item.thisMonthCredit)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{formatRupees(item.balanceRemaining)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <div className="space-y-4">
            {SECTIONS.map((section) => {
              const lines = section.srs.map((sr) => byLine.get(sr)).filter((line): line is SrbReturnLine => Boolean(line));
              return (
                <section key={section.title} className="space-y-1.5">
                  <h3 className="text-sm font-semibold text-foreground">{section.title}</h3>
                  <div className="overflow-x-auto rounded-xl border bg-card">
                    <table className="w-full min-w-[24rem] text-sm">
                      <thead>
                        <tr className="text-left text-xs text-muted-foreground">
                          <th className="px-3 py-2 font-medium">Row</th>
                          <th className="px-3 py-2 font-medium">Description</th>
                          <th className="px-3 py-2 text-right font-medium">Value</th>
                          <th className="px-3 py-2 text-right font-medium">Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {lines.map((line) => (
                          <LineRow key={line.sr} line={line} />
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              );
            })}
          </div>

          <section className="space-y-2 rounded-xl border bg-card p-4">
            <h3 className="text-sm font-semibold text-foreground">e-SRB portal export pack and worksheet</h3>
            <p className="text-xs text-muted-foreground">
              Download TaxRocket CSV review exports, the e-SRB checklist, or the 8-sheet Excel working pack, or copy the text worksheet below. These are preparation aids—not verified portal-upload templates; check the current e-SRB import requirements before uploading.
            </p>
            <div className="flex flex-wrap items-center gap-2.5">
              <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={copyWorksheet}>
                <ClipboardCopy className="h-3.5 w-3.5" />
                Copy worksheet
              </Button>
              {filingId && (
                <>
                  <Button asChild type="button" variant="outline" size="sm" className="gap-1.5">
                    <a href={`/api/sales-tax/srb/${filingId}/export?kind=workbook`}>
                      <Download className="h-3.5 w-3.5" />
                      Excel working pack (.xlsx)
                    </a>
                  </Button>
                  <Button asChild type="button" variant="outline" size="sm" className="gap-1.5">
                    <a href={`/api/sales-tax/srb/${filingId}/export?kind=annex-c-csv`}>
                      <Download className="h-3.5 w-3.5" />
                      Annex-C CSV
                    </a>
                  </Button>
                  <Button asChild type="button" variant="outline" size="sm" className="gap-1.5">
                    <a href={`/api/sales-tax/srb/${filingId}/export?kind=annex-a-csv`}>
                      <Download className="h-3.5 w-3.5" />
                      Annex-A CSV
                    </a>
                  </Button>
                  <Button asChild type="button" variant="outline" size="sm" className="gap-1.5">
                    <a href={`/api/sales-tax/srb/${filingId}/export?kind=portal-checklist`}>
                      <Download className="h-3.5 w-3.5" />
                      Portal checklist (.txt)
                    </a>
                  </Button>
                  <Button asChild type="button" variant="outline" size="sm" className="gap-1.5">
                    <a href={`/api/sales-tax/srb/${filingId}/export?kind=portal-json`}>
                      <Download className="h-3.5 w-3.5" />
                      e-SRB portal map (.json)
                    </a>
                  </Button>
                  {(byLine.get("14a")?.amount ?? 0) > 0 && (
                    <>
                      <Button asChild type="button" variant="outline" size="sm" className="gap-1.5">
                        <a href={`/api/sales-tax/srb/${filingId}/export?kind=sstw06-pack`}>
                          <Download className="h-3.5 w-3.5" />
                          Form SSTW-05/06 (.txt)
                        </a>
                      </Button>
                      <Button asChild type="button" variant="outline" size="sm" className="gap-1.5">
                        <a href={`/api/sales-tax/srb/${filingId}/export?kind=sstw06-xlsx`}>
                          <Download className="h-3.5 w-3.5" />
                          SSTW-06 certificates (.xlsx)
                        </a>
                      </Button>
                    </>
                  )}
                </>
              )}
              {copied === "done" && <span className="text-xs text-amanah">Copied.</span>}
              {copied === "failed" && <span className="text-xs text-destructive">Could not copy. Select the text below and copy it.</span>}
            </div>
            <textarea
              readOnly
              aria-label="Return worksheet"
              value={review.worksheet}
              rows={10}
              className="w-full rounded-lg border bg-muted/30 p-3 font-mono text-xs"
            />
          </section>

          {portalMap && portalMap.challanSplit.totalCashDepositPaisa > 0 && (
            <section className="space-y-2 rounded-xl border bg-card p-4">
              <h3 className="text-sm font-semibold text-foreground">
                PSID payment challan breakdown (e.srb.gos.pk)
              </h3>
              <div className="grid gap-2 text-xs text-muted-foreground sm:grid-cols-2">
                <p>
                  Main SST-03 payable:{" "}
                  <span className="font-semibold text-foreground">
                    {formatRupees(portalMap.challanSplit.mainReturnPayablePaisa)}
                  </span>
                </p>
                <p>
                  Row 14a withholding (Head B-02384 · S1 CPR):{" "}
                  <span className="font-semibold text-foreground">
                    {formatRupees(portalMap.challanSplit.withholdingRow14aPaisa)}
                  </span>
                </p>
                <p>
                  Row 14b collection agent (Head B-02384):{" "}
                  <span className="font-semibold text-foreground">
                    {formatRupees(portalMap.challanSplit.collectionAgentRow14bPaisa)}
                  </span>
                </p>
                <p>
                  OIB POS service fee:{" "}
                  <span className="font-semibold text-foreground">
                    {formatRupees(portalMap.challanSplit.posFeeRupees * 100)}
                  </span>
                </p>
              </div>
              <p className="border-t pt-2 text-xs text-foreground">
                Total estimated cash deposit across PSIDs:{" "}
                <span className="font-semibold">
                  {formatRupees(portalMap.challanSplit.totalCashDepositPaisa)}
                </span>
              </p>
            </section>
          )}

          {portalReadiness && (
            <section className="space-y-2 rounded-xl border bg-card p-4">
              <h3 className="text-sm font-semibold text-foreground">
                TaxRocket pre-filing worksheet checks
              </h3>
              <p className="text-xs leading-5 text-muted-foreground">
                These automated checks help review this draft; they do not determine legal eligibility or confirm anything on e-SRB.
              </p>
              <ul className="space-y-1.5 text-xs">
                {portalReadiness.checks.map((chk) => (
                  <li key={chk.label} className="flex items-start justify-between gap-3">
                    <span className="text-foreground">{chk.label}</span>
                    <span
                      className={cn(
                        "shrink-0 font-medium",
                        chk.ok ? "text-amanah" : "text-amber-700",
                      )}
                    >
                      {chk.detail}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {amendmentDiff && (
            <section className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-foreground">
                    Revised return comparison (Form SST-03A vs original submitted return)
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Original balance payable: {formatRupees(amendmentDiff.originalBalancePayablePaisa)} · Row 25 entered:{" "}
                    {formatRupees(amendmentDiff.row25TaxPaidPreviousPaisa)} · Revised net balance:{" "}
                    {formatRupees(amendmentDiff.revisedNetBalancePaisa)}
                  </p>
                </div>
                {!isSubmitted && !amendmentDiff.row25MatchesOriginal && onPrepareAmendment && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={lifecycleBusy}
                    onClick={onPrepareAmendment}
                    className="bg-background"
                  >
                    Auto-fill Row 25 (SST-03A)
                  </Button>
                )}
              </div>
              {amendmentDiff.changedRows.length > 0 && (
                <div className="overflow-x-auto rounded-lg border bg-background">
                  <table className="w-full min-w-[24rem] text-xs">
                    <thead>
                      <tr className="border-b text-left text-muted-foreground">
                        <th className="px-3 py-1.5 font-medium">Row</th>
                        <th className="px-3 py-1.5 font-medium">Description</th>
                        <th className="px-3 py-1.5 text-right font-medium">Original</th>
                        <th className="px-3 py-1.5 text-right font-medium">Revised</th>
                        <th className="px-3 py-1.5 text-right font-medium">Change</th>
                      </tr>
                    </thead>
                    <tbody>
                      {amendmentDiff.changedRows.map((row) => (
                        <tr key={row.sr} className="border-t">
                          <td className="px-3 py-1.5 text-muted-foreground">{row.sr}</td>
                          <td className="px-3 py-1.5 text-foreground">{row.description}</td>
                          <td className="px-3 py-1.5 text-right tabular-nums">{formatRupees(row.originalPaisa)}</td>
                          <td className="px-3 py-1.5 text-right tabular-nums">{formatRupees(row.revisedPaisa)}</td>
                          <td className="px-3 py-1.5 text-right font-medium tabular-nums">
                            {row.deltaPaisa > 0 ? `+${formatRupees(row.deltaPaisa)}` : formatRupees(row.deltaPaisa)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {review.problems.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-sm font-semibold text-foreground">Please check</h3>
              <ProblemList problems={review.problems} />
            </section>
          )}

          {!approved && !isSubmitted && (
            <label className="flex items-start gap-3 rounded-xl border bg-card p-3.5 text-sm text-foreground">
              <input
                type="checkbox"
                checked={reviewed}
                onChange={(event) => onReviewed(event.target.checked)}
                className="mt-0.5 h-5 w-5 shrink-0 accent-[#376952]"
              />
              <span>
                Yes, I have reviewed these figures and the lines behind them. I understand this is a worksheet, rows 13
                to 26 are pending confirmation, and the SRB portal decides the final amounts.
              </span>
            </label>
          )}

          {approved && !isSubmitted && onRecordSubmission && (
            <section className="space-y-3 rounded-xl border bg-card p-4">
              {!statusEvidenceMutationsEnabled && <p className="rounded-md border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900">Status/evidence updates are paused in this environment. Existing records remain available for review.</p>}
              <fieldset disabled={!statusEvidenceMutationsEnabled} className="space-y-3 disabled:opacity-60">
              <div className="space-y-0.5">
                <h3 className="text-sm font-semibold text-foreground">
                  Record user-reported acknowledgement details
                </h3>
                <p className="text-xs text-muted-foreground">
                  After reviewing the official acknowledgement, enter its return reference and any separate payment metadata. This stores your report only; no receipt file is attached or independently verified by TaxRocket. Do not put your e-SRB password, PIN, OTP, or CAPTCHA text in notes.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <p className="sm:col-span-2 text-xs font-semibold text-foreground">1. Return acknowledgement metadata · user-reported</p>
                <label className="block space-y-1 text-xs font-medium text-foreground">
                  <span>e-SRB return reference no</span>
                  <input
                    value={srbRef}
                    onChange={(e) => setSrbRef(e.target.value)}
                    placeholder="e.g. SST03-202611-000123"
                    maxLength={60}
                    className="h-10 w-full rounded-lg border bg-background px-3 text-sm"
                  />
                </label>
                <p className="sm:col-span-2 text-xs font-semibold text-foreground">2. Payment metadata · entered by you, separate from the return reference</p>
                <label className="block space-y-1 text-xs font-medium text-foreground">
                  <span>PSID number</span>
                  <input
                    value={psidNo}
                    onChange={(e) => setPsidNo(e.target.value)}
                    placeholder="e.g. 2026111500012345"
                    maxLength={40}
                    className="h-10 w-full rounded-lg border bg-background px-3 text-sm"
                  />
                </label>
                <label className="block space-y-1 text-xs font-medium text-foreground">
                  <span>Main return CPR no</span>
                  <input
                    value={cprMain}
                    onChange={(e) => setCprMain(e.target.value)}
                    placeholder="Optional CPR reference"
                    maxLength={40}
                    className="h-10 w-full rounded-lg border bg-background px-3 text-sm"
                  />
                </label>
                <label className="block space-y-1 text-xs font-medium text-foreground">
                  <span>S1 withholding CPR (Head B-02384)</span>
                  <input
                    value={cprS1}
                    onChange={(e) => setCprS1(e.target.value)}
                    placeholder="Optional S1 series CPR"
                    maxLength={40}
                    className="h-10 w-full rounded-lg border bg-background px-3 text-sm"
                  />
                </label>
                <label className="block space-y-1 text-xs font-medium text-foreground">
                  <span>Payment date (YYYY-MM-DD)</span>
                  <input
                    type="date"
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    maxLength={10}
                    className="h-10 w-full rounded-lg border bg-background px-3 text-sm"
                  />
                </label>
                <label className="block space-y-1 text-xs font-medium text-foreground">
                  <span>Filing notes (optional)</span>
                  <input
                    value={subNotes}
                    onChange={(e) => setSubNotes(e.target.value)}
                    placeholder="Challan or bank branch reference"
                    maxLength={240}
                    className="h-10 w-full rounded-lg border bg-background px-3 text-sm"
                  />
                </label>
              </div>
              <label className="flex cursor-pointer items-start gap-2 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={acknowledgementReviewed}
                  onChange={(event) => setAcknowledgementReviewed(event.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#376952]"
                />
                I reviewed the official e-SRB acknowledgement for this period. These details are my report, not a TaxRocket verification.
              </label>
              <Button
                type="button"
                disabled={lifecycleBusy || !acknowledgementReviewed}
                onClick={() =>
                  onRecordSubmission({
                    srbReferenceNo: srbRef,
                    psidNo,
                    cprMain,
                    cprWithholdingS1: cprS1,
                    paymentDate: payDate,
                    notes: subNotes,
                    acknowledgementReviewed,
                  })
                }
                className="gap-2"
              >
                {lifecycleBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                Record acknowledgement details
              </Button>
              </fieldset>
            </section>
          )}
        </>
      )}
    </div>
  );
}
