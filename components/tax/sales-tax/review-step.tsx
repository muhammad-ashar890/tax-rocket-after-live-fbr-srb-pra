"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, Clock, Landmark, Loader2 } from "lucide-react";

import type { SalesTaxReview } from "@/app/actions/sales-tax";
import { StepHeading } from "@/components/tax/wizard-ui";
import type { SalesTaxBankVerificationSummary } from "@/lib/sales-tax/bank-types";
import { assessReturnTimeliness } from "@/lib/sales-tax/compliance";
import { getSection8BCapMode, summarizeAnnexHRows } from "@/lib/sales-tax/figures";
import { formatRupees } from "@/lib/sales-tax/money";
import type { ReturnLine, TaxPeriod } from "@/lib/sales-tax/types";
import { cn } from "@/lib/utils";

import { formatIsoDate } from "./format";
import { ProblemList } from "./invoice-steps";

/** The return laid out in the order of the IRIS form (including S.R.O. 2271 lines when active). */
const SECTIONS: { title: string; srs: string[] }[] = [
  {
    title: "Input tax (purchases and imports)",
    srs: ["1", "1a", "2", "3", "4", "5", "6", "6a", "6b", "6c", "7", "7a", "7b", "7c", "8"],
  },
  {
    title: "Output tax (sales and exports)",
    srs: ["9", "10", "10a", "11", "12", "14", "14a", "14b", "15", "16", "17", "18", "19", "20", "21"],
  },
  { title: "Other amounts", srs: ["22", "23", "23a", "23b", "23c"] },
  {
    title: "Input tax adjusted against output tax",
    srs: ["24", "25", "26", "27", "28", "29", "30"],
  },
  { title: "Amount payable", srs: ["32", "33", "34a", "34b", "35", "35a", "36", "37", "38"] },
];

const SRO2271_OPTIONAL_SRS = new Set([
  "1a",
  "7c",
  "10a",
  "12",
  "14",
  "14a",
  "14b",
  "18",
  "19",
  "20",
  "21",
  "23b",
  "23c",
  "33",
  "34a",
  "34b",
  "35a",
  "38",
]);

/** Pakistan time with a fixed locale, so the server and the browser print the same text. */
function formatApprovedDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Karachi",
  });
}

const amount = (paisa: number | null) =>
  paisa === null ? "" : formatRupees(paisa).replace("Rs ", "");

function Assumptions({
  review,
  line16Tax,
  line23aTax,
}: {
  review: SalesTaxReview;
  line16Tax: number;
  line23aTax: number;
}) {
  const { figures } = review;
  const capMode = getSection8BCapMode(figures);
  const hasImportVat = figures.imports.some((i) => i.valueAdditionTaxPaid > 0);
  const items = [
    figures.imports.length === 0
      ? "No imports were entered. If you imported goods this month, go back and add them."
      : `${figures.imports.length} import${figures.imports.length === 1 ? "" : "s"} entered.`,
    figures.exports.length === 0
      ? "No exports were entered."
      : `${figures.exports.length} export${figures.exports.length === 1 ? "" : "s"} entered.`,
    figures.capitalGoodsRows.length === 0
      ? "No purchase was marked as a fixed asset."
      : `${figures.capitalGoodsRows.length} purchase${figures.capitalGoodsRows.length === 1 ? "" : "s"} marked as fixed assets.`,
    capMode === "excluded_100"
      ? "Your business is treated as excluded from the section 8B input tax limit."
      : capMode === "table2_95"
        ? "The section 8B Table II limit (95% of output tax, S.R.O. 1190(I)/2019) is applied to your input tax."
        : "The section 8B limit (90% of output tax) is applied to your input tax.",
    ...(figures.tier1NonPosDisallowance
      ? [
          "Tier-1 non-POS disallowance is active: 60% of adjustable input tax is disallowed on Line 6b (section 8B(6)), less any Line 6c reversal.",
        ]
      : []),
    ...(figures.stwh
      ? [
          `Eleventh Schedule STWH additions active (Line 16 buyers: ${formatRupees(figures.stwh.withheldByBuyers16 ?? 0)}, Line 22 agent: ${formatRupees(figures.stwh.withheldAsAgent22 ?? 0)}).`,
        ]
      : []),
    ...(figures.furtherTaxExemption
      ? [
          "S.R.O. 648(I)/2013 Further Tax exemptions are active for selected unregistered supplies.",
        ]
      : []),
    ...(figures.digitalInvoicing?.enabled
      ? [
          `S.R.O. 709(I)/2025 Digital Invoicing IRN verification is enabled (${Object.keys(figures.digitalInvoicing.irnByDocNo ?? {}).length} mapped IRN(s)).`,
        ]
      : []),
    ...(figures.atlRegistry?.entries.length
      ? [
          `Offline ATL verification enabled across ${figures.atlRegistry.entries.length} taxpayer registration(s)${figures.atlRegistry.autoApplyLine7a ? " (auto-disallowing inactive suppliers on Line 7a)" : ""}.`,
        ]
      : []),
    ...(figures.extraTaxFed?.allowExtraTax || (figures.extraTaxFed?.extraTax21 ?? 0) > 0
      ? [
          "Extra Tax (Section 3(5) -> Line 21 / 100228) is active for this return.",
        ]
      : []),
    ...(figures.extraTaxFed?.allowFedInStMode ||
    (figures.extraTaxFed?.fedVatMode14b ?? 0) > 0 ||
    (figures.extraTaxFed?.fedPayable18 ?? 0) > 0 ||
    (figures.extraTaxFed?.fedPayable33 ?? 0) > 0
      ? [
          "FED in Sales Tax Mode (Lines 14-20, 33 and Head-wise Payable 100503/100504) is active.",
        ]
      : []),
    ...(figures.nonAdjustablePurchases &&
    (figures.nonAdjustablePurchases.items.length > 0 ||
      figures.nonAdjustablePurchases.autoApplyLine6a)
      ? [
          `Section 8(1) non-adjustable purchases schedule has ${figures.nonAdjustablePurchases.items.length} item(s)${figures.nonAdjustablePurchases.autoApplyLine6a ? " (auto-applied to Line 6a)" : ""}.`,
        ]
      : []),
    ...(line16Tax > 0 && !figures.stwh
      ? [
          `Sales tax withheld by buyers on your sales invoices is deducted on Line 16 (${formatRupees(line16Tax)}).`,
        ]
      : []),
    ...(line23aTax > 0
      ? [
          `Further tax on supplies to unregistered buyers is added on Line 23a (${formatRupees(line23aTax)}).`,
        ]
      : []),
    hasImportVat
      ? "Twelfth Schedule 3% value addition tax on commercial imports is included in Line 3/5; any unadjusted portion carries forward on Line 27 (non-refundable)."
      : "No 3% commercial import value addition tax was entered (line 27 is Rs 0).",
  ];
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold text-foreground">
        What this estimate assumes
      </h3>
      <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </section>
  );
}

function LineRow({ line }: { line: ReturnLine }) {
  const strong =
    line.sr === "37" || line.sr === "35" || line.sr === "8" || line.sr === "17";
  return (
    <tr className={cn("border-t", strong && "bg-muted/30 font-semibold")}>
      <td className="whitespace-nowrap px-3 py-2 align-top text-muted-foreground">
        {line.sr}
      </td>
      <td className="px-3 py-2 align-top">
        <span className="text-foreground">{line.description}</span>
        {line.status === "estimate" && (
          <span className="ml-2 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-amber-700">
            Estimate
          </span>
        )}
        {line.note && (line.sr === "24" || line.sr === "38" || line.sr === "35a") && (
          <span className="block text-xs font-normal text-muted-foreground">
            {line.note}
          </span>
        )}
      </td>
      <td className="whitespace-nowrap px-3 py-2 text-right align-top tabular-nums">
        {amount(line.grossValue)}
      </td>
      <td className="whitespace-nowrap px-3 py-2 text-right align-top tabular-nums">
        {amount(line.taxableValue)}
      </td>
      <td className="whitespace-nowrap px-3 py-2 text-right align-top tabular-nums">
        {amount(line.salesTax)}
      </td>
    </tr>
  );
}

export function ReviewStep({
  stepNumber,
  review,
  loading,
  paymentDue,
  period,
  todayIso,
  reviewed,
  onReviewed,
  bankSummary = null,
}: {
  stepNumber: number;
  review: SalesTaxReview | null;
  loading: boolean;
  paymentDue: string | null;
  period?: TaxPeriod;
  todayIso?: string;
  reviewed: boolean;
  onReviewed: (value: boolean) => void;
  bankSummary?: SalesTaxBankVerificationSummary | null;
}) {
  const [kiborInput, setKiborInput] = useState("");

  if (!review || loading) {
    return (
      <div className="space-y-6">
        <StepHeading
          eyebrow={`Step ${stepNumber}`}
          title="Review your return"
        />
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Preparing your estimate…
        </p>
      </div>
    );
  }

  const { estimate, approval } = review;
  const approved = approval?.current === true;
  const byLine = new Map(estimate.lines.map((line) => [line.sr, line]));
  const parsedKibor =
    kiborInput.trim() === "" ? null : Number(kiborInput.trim());
  const kiborValid =
    parsedKibor !== null &&
    Number.isFinite(parsedKibor) &&
    parsedKibor >= 0 &&
    parsedKibor <= 60;
  const kiborInvalid = kiborInput.trim() !== "" && !kiborValid;
  const timeliness = period
    ? assessReturnTimeliness({
        period,
        balancePayablePaisa: estimate.balancePayable ?? 0,
        todayIso,
        kiborPercent: kiborValid ? parsedKibor : null,
      })
    : null;

  return (
    <div className="space-y-6">
      <StepHeading
        eyebrow={`Step ${stepNumber}`}
        title="Review your return"
        description="This is an estimate worked out from your files and figures. IRIS calculates the final amounts, and nothing has been sent to FBR."
      />

      {approved && approval && (
        <p className="flex items-start gap-2 rounded-xl border border-amanah/20 bg-amanah/5 p-3 text-sm text-foreground">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-amanah" />
          <span>
            You approved this return on{" "}
            {formatApprovedDate(approval.approvedAt)}. Nothing has been sent to
            FBR. The IRIS filing step comes next.
          </span>
        </p>
      )}
      {approval && !approved && (
        <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-foreground">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>
            Your files or figures changed after you approved this return. Review
            it again and approve it again.
          </span>
        </p>
      )}

      {!estimate.canEstimate ? (
        <div className="space-y-3">
          <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-foreground">
            {review.fileProblemsBlocking > 0
              ? `Your invoice files have ${review.fileProblemsBlocking} problem${review.fileProblemsBlocking === 1 ? "" : "s"} that stop the estimate. Go back to Check problems, fix the file in Excel and upload it again.`
              : "The estimate could not be prepared. Read the message below, then go back and correct it."}
          </p>
          {estimate.problems.length > 0 && (
            <ProblemList problems={estimate.problems} />
          )}
        </div>
      ) : (
        <>
          <div className="rounded-xl border bg-card p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Estimated balance payable
            </p>
            <p className="mt-1 text-2xl font-semibold text-foreground">
              {formatRupees(estimate.balancePayable ?? 0)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Estimate only; the amount IRIS shows is the one to pay.
              {paymentDue
                ? ` Payment is due on ${formatIsoDate(paymentDue)}.`
                : ""}
            </p>
          </div>

          <div className="space-y-4">
            {SECTIONS.map((section) => {
              const lines = section.srs
                .map((sr) => byLine.get(sr))
                .filter((line): line is ReturnLine => {
                  if (!line) return false;
                  if (!SRO2271_OPTIONAL_SRS.has(line.sr)) return true;
                  return (
                    (line.salesTax !== null && line.salesTax !== 0) ||
                    Boolean(line.note)
                  );
                });
              return (
                <section key={section.title} className="space-y-1.5">
                  <h3 className="text-sm font-semibold text-foreground">
                    {section.title}
                  </h3>
                  <div className="overflow-x-auto rounded-xl border bg-card">
                    <table className="w-full min-w-[24rem] text-sm">
                      <thead>
                        <tr className="text-left text-xs text-muted-foreground">
                          <th className="px-3 py-2 font-medium">Sr.</th>
                          <th className="px-3 py-2 font-medium">Description</th>
                          <th className="px-3 py-2 text-right font-medium">
                            Value
                          </th>
                          <th className="px-3 py-2 text-right font-medium">
                            Taxable value
                          </th>
                          <th className="px-3 py-2 text-right font-medium">
                            Sales tax
                          </th>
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

          {(() => {
            const line32 = byLine.get("32")?.salesTax ?? 0;
            const line36 = byLine.get("36")?.salesTax ?? 0;
            const goodsNet = Math.max(0, line32 - line36);
            const levy34a = byLine.get("34a")?.salesTax ?? 0;
            const levy34b = byLine.get("34b")?.salesTax ?? 0;
            const posFee35a = byLine.get("35a")?.salesTax ?? 0;
            if (goodsNet <= 0 && levy34a <= 0 && levy34b <= 0 && posFee35a <= 0) {
              return null;
            }
            const headCount =
              1 +
              (levy34a > 0 ? 1 : 0) +
              (levy34b > 0 ? 1 : 0) +
              (posFee35a > 0 ? 1 : 0);
            return (
              <section className="rounded-xl border bg-card p-4 space-y-2 text-sm">
                <h3 className="text-sm font-semibold text-foreground">
                  Head-wise payable breakdown (S.R.O. 2271(I)/2026)
                </h3>
                <div
                  className={cn(
                    "grid gap-2 text-xs",
                    headCount > 1 && "sm:grid-cols-2",
                  )}
                >
                  <div className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2">
                    <span className="text-muted-foreground">802341 · Sales Tax on Goods (100501)</span>
                    <strong className="shrink-0 whitespace-nowrap tabular-nums text-foreground">
                      {formatRupees(goodsNet)}
                    </strong>
                  </div>
                  {levy34a > 0 && (
                    <div className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2">
                      <span className="text-muted-foreground">C03924 · Climate Support Levy (100508)</span>
                      <strong className="shrink-0 whitespace-nowrap tabular-nums text-foreground">
                        {formatRupees(levy34a)}
                      </strong>
                    </div>
                  )}
                  {levy34b > 0 && (
                    <div className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2">
                      <span className="text-muted-foreground">C0350D · NEV Adoption Levy (100509)</span>
                      <strong className="shrink-0 whitespace-nowrap tabular-nums text-foreground">
                        {formatRupees(levy34b)}
                      </strong>
                    </div>
                  )}
                  {posFee35a > 0 && (
                    <div className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2">
                      <span className="text-muted-foreground">IRS Pool · POS Service Fee (100402)</span>
                      <strong className="shrink-0 whitespace-nowrap tabular-nums text-foreground">
                        {formatRupees(posFee35a)}
                      </strong>
                    </div>
                  )}
                </div>
              </section>
            );
          })()}

          {review.figures.annexH && review.figures.annexH.length > 0 && (() => {
            const annexSummary = summarizeAnnexHRows(review.figures.annexH);
            return (
              <section className="rounded-xl border bg-card p-4 space-y-2 text-sm">
                <h3 className="text-sm font-semibold text-foreground">
                  Annex-H input stock summary ({annexSummary.rows.length} item{annexSummary.rows.length === 1 ? "" : "s"})
                </h3>
                <div className="grid gap-2 sm:grid-cols-3 text-xs">
                  <div className="rounded-lg border px-3 py-2">
                    <p className="text-muted-foreground">Opening Stock Tax (Line 6)</p>
                    <p className="mt-0.5 font-semibold tabular-nums">{formatRupees(annexSummary.totalOpeningTaxPaisa)}</p>
                  </div>
                  <div className="rounded-lg border px-3 py-2">
                    <p className="text-muted-foreground">Purchased / Imported Tax (Line 5)</p>
                    <p className="mt-0.5 font-semibold tabular-nums">{formatRupees(annexSummary.totalPurchasedTaxPaisa)}</p>
                  </div>
                  <div className="rounded-lg border px-3 py-2">
                    <p className="text-muted-foreground">Closing Stock Tax (Line 30)</p>
                    <p className="mt-0.5 font-semibold tabular-nums">{formatRupees(annexSummary.totalClosingTaxPaisa)}</p>
                  </div>
                </div>
              </section>
            );
          })()}

          <Assumptions
            review={review}
            line16Tax={byLine.get("16")?.salesTax ?? 0}
            line23aTax={byLine.get("23a")?.salesTax ?? 0}
          />

          {timeliness &&
            (timeliness.daysLateReturn > 0 ||
              timeliness.daysLatePayment > 0 ||
              timeliness.requiresRule14ThreeApproval) && (
              <section className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 space-y-2.5 text-sm">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-amber-700 shrink-0" />
                  <h3 className="font-semibold text-amber-950">
                    Late filing preview (Sections 33 &amp; 34)
                  </h3>
                </div>
                <div className="grid gap-2 sm:grid-cols-2 text-xs text-amber-950">
                  <div className="rounded-lg border border-amber-200/80 bg-white/70 p-2.5">
                    <p className="text-muted-foreground">
                      Section 33 late return penalty ({timeliness.daysLateReturn}{" "}
                      day{timeliness.daysLateReturn === 1 ? "" : "s"} past{" "}
                      {formatIsoDate(timeliness.returnDue)})
                    </p>
                    <p className="mt-1 text-sm font-semibold tabular-nums">
                      {timeliness.latePenalty.status === "rule_not_loaded"
                        ? "Manual assessment required"
                        : formatRupees(timeliness.latePenalty.penalty)}
                    </p>
                    {timeliness.latePenalty.status === "late" && (
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {timeliness.latePenalty.basis === "per_day"
                          ? "Rs 2,000/day within first 10 days"
                          : "Fixed Rs 50,000 penalty after 10 days"}
                      </p>
                    )}
                  </div>
                  <div className="rounded-lg border border-amber-200/80 bg-white/70 p-2.5 space-y-1">
                    <p className="text-muted-foreground">
                      Section 34 default surcharge ({timeliness.daysLatePayment}{" "}
                      day{timeliness.daysLatePayment === 1 ? "" : "s"} past{" "}
                      {formatIsoDate(timeliness.paymentDue)})
                    </p>
                    <p className="text-sm font-semibold tabular-nums">
                      {(estimate.balancePayable ?? 0) <= 0
                        ? "Rs 0 (no tax payable)"
                        : timeliness.defaultSurchargeWithKiborPaisa !== null
                          ? formatRupees(timeliness.defaultSurchargeWithKiborPaisa)
                          : timeliness.defaultSurchargeBase12Paisa !== null
                            ? `${formatRupees(timeliness.defaultSurchargeBase12Paisa)} (min 12% p.a.)`
                            : "Rate depends on current KIBOR"}
                    </p>
                    {(estimate.balancePayable ?? 0) > 0 && (
                      <div className="space-y-0.5">
                        <label className="flex items-center gap-2 text-[11px] text-muted-foreground">
                          <span>KIBOR % (optional):</span>
                          <input
                            type="number"
                            min="0"
                            max="60"
                            step="0.1"
                            value={kiborInput}
                            onChange={(e) => setKiborInput(e.target.value)}
                            placeholder="e.g. 11.5"
                            aria-invalid={kiborInvalid}
                            className={cn(
                              "h-6 w-20 rounded border bg-background px-1.5 text-xs text-foreground",
                              kiborInvalid && "border-destructive",
                            )}
                          />
                        </label>
                        {kiborInvalid && (
                          <p className="text-[11px] text-destructive">
                            Enter KIBOR between 0% and 60% (using 12% min).
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
                {timeliness.requiresRule14ThreeApproval && (
                  <p className="rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-800">
                    <strong>Rule 14(3) notice:</strong> This return is more than
                    6 months past its due date ({formatIsoDate(timeliness.returnDue)}
                    ). Prior permission from the Commissioner Inland Revenue is
                    required before IRIS will accept submission.
                  </p>
                )}
              </section>
            )}

          {bankSummary && (
            <section className="rounded-xl border bg-card p-4 space-y-2">
              <div className="flex items-center gap-2">
                <Landmark className="h-4 w-4 text-amanah" />
                <h3 className="text-sm font-semibold text-foreground">
                  Bank verification summary
                </h3>
              </div>
              {bankSummary.hasStatements ? (
                <div className="space-y-1.5 text-sm text-muted-foreground">
                  <p>
                    {bankSummary.statementCount} statement
                    {bankSummary.statementCount === 1 ? "" : "s"} ·{" "}
                    {bankSummary.transactionCount} transaction
                    {bankSummary.transactionCount === 1 ? "" : "s"} · Sales matched{" "}
                    <strong className="text-foreground">
                      {bankSummary.salesMatchedCount}/{bankSummary.salesTotalCount}
                    </strong>{" "}
                    · Purchases matched{" "}
                    <strong className="text-foreground">
                      {bankSummary.purchasesMatchedCount}/
                      {bankSummary.purchasesTotalCount}
                    </strong>
                    {bankSummary.section73RiskCount > 0 && (
                      <span className="ml-2 text-destructive font-medium">
                        · {bankSummary.section73RiskCount} Section 73 (&gt;Rs
                        50k) risk{bankSummary.section73RiskCount === 1 ? "" : "s"}
                      </span>
                    )}
                    {(bankSummary.section73CreditPending180dCount ?? 0) > 0 && (
                      <span className="ml-2 text-sky-700 font-medium">
                        · {bankSummary.section73CreditPending180dCount} in 180d
                        credit window
                      </span>
                    )}
                  </p>
                  {((bankSummary.pendingSuggestedMatchCount ?? 0) > 0 ||
                    bankSummary.unreviewedTransactionCount > 0) && (
                    <p className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900">
                      Pending bank review: resolve remaining suggested matches or unreviewed transactions in Bank verification (Step 8) before FBR filing.
                    </p>
                  )}
                  {bankSummary.warnings.length > 0 && (
                    <ul className="list-disc pl-5 text-xs text-amber-800 space-y-0.5">
                      {bankSummary.warnings.map((w) => (
                        <li key={w}>{w}</li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  No bank statement uploaded for this month (optional check skipped).
                </p>
              )}
            </section>
          )}

          {estimate.problems.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-sm font-semibold text-foreground">
                Please check
              </h3>
              <ProblemList problems={estimate.problems} />
            </section>
          )}

          {!approved && (
            <label className="flex items-start gap-3 rounded-xl border bg-card p-3.5 text-sm text-foreground">
              <input
                type="checkbox"
                checked={reviewed}
                onChange={(event) => onReviewed(event.target.checked)}
                className="mt-0.5 h-5 w-5 shrink-0 accent-[#094b30]"
              />
              <span>
                Yes, I have reviewed these figures and the invoices behind them.
                I understand this is an estimate and IRIS decides the final
                amounts.
              </span>
            </label>
          )}
        </>
      )}
    </div>
  );
}
