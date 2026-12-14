"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CalendarClock, Download, FileSpreadsheet, Loader2 } from "lucide-react";

import {
  exportSalesTaxStr10ExcelAction,
  getSalesTaxStr10Action,
  type Str10BusinessOption,
} from "@/app/actions/sales-tax-fbr";
import { Button } from "@/components/ui/button";
import { toPaisa } from "@/lib/sales-tax/money";
import type { Str10AnnualRollup, Str10TurnoverAdjustments } from "@/lib/sales-tax/str10";

const inputClass =
  "h-10 w-full rounded-lg border bg-background px-3 text-sm outline-none focus:border-amanah focus:ring-2 focus:ring-amanah/20";

const rs = (n: number) => `Rs ${Math.round(n).toLocaleString("en-PK")}`;

export function Str10AnnualView({
  initialBusinesses,
  initialBusinessId,
  initialStartYear,
  initialRollup,
}: {
  initialBusinesses: Str10BusinessOption[];
  initialBusinessId: string | null;
  initialStartYear: number;
  initialRollup: Str10AnnualRollup | null;
}) {
  const [businesses] = useState(initialBusinesses);
  const [businessId, setBusinessId] = useState(initialBusinessId ?? "");
  const [startYear, setStartYear] = useState(initialStartYear);
  const [rollup, setRollup] = useState<Str10AnnualRollup | null>(initialRollup);
  const [busy, setBusy] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setErrorState] = useState<string | null>(null);
  const [errorTick, setErrorTick] = useState(0);
  const errorRef = useRef<HTMLParagraphElement | null>(null);
  const setError = useCallback((next: string | null) => {
    setErrorState(next);
    if (next) setErrorTick((n) => n + 1);
  }, []);
  useEffect(() => {
    if (!error || errorTick === 0) return;
    const raf = requestAnimationFrame(() => {
      errorRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    });
    return () => cancelAnimationFrame(raf);
  }, [error, errorTick]);

  const [rebates, setRebates] = useState("");
  const [openAdv, setOpenAdv] = useState("");
  const [commission, setCommission] = useState("");
  const [closeAdv, setCloseAdv] = useState("");
  const [refundsReceived, setRefundsReceived] = useState("");

  function readAdjustments(): Str10TurnoverAdjustments {
    return {
      rebatesAndDrawbacksPaisa: toPaisa(rebates || "0") ?? 0,
      openingAdvancesPaisa: toPaisa(openAdv || "0") ?? 0,
      commissionAndBrokeragePaisa: toPaisa(commission || "0") ?? 0,
      closingAdvancesPaisa: toPaisa(closeAdv || "0") ?? 0,
      refundsReceivedPaisa: toPaisa(refundsReceived || "0") ?? 0,
    };
  }

  async function refreshRollup(nextBusinessId = businessId, nextYear = startYear) {
    if (!nextBusinessId) return;
    setBusy(true);
    setError(null);
    try {
      const res = await getSalesTaxStr10Action({
        businessId: nextBusinessId,
        startYear: nextYear,
        adjustments: readAdjustments(),
      });
      if ("error" in res) {
        setError(res.error);
        return;
      }
      setRollup(res.rollup);
    } catch {
      setError("Could not load STR-10 annual rollup.");
    } finally {
      setBusy(false);
    }
  }

  async function handleExportExcel() {
    if (!businessId) return;
    setDownloading(true);
    setError(null);
    try {
      const res = await exportSalesTaxStr10ExcelAction({
        businessId,
        startYear,
        adjustments: readAdjustments(),
      });
      if (res.success === false) {
        setError(res.error);
        return;
      }
      const bin = atob(res.base64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
      const blob = new Blob([bytes], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = res.fileName;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setError("Could not export STR-10 Excel workbook.");
    } finally {
      setDownloading(false);
    }
  }

  const fyOptions = [2024, 2025, 2026];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm" className="gap-1.5">
          <Link href="/tax/sales-tax">
            <ArrowLeft className="h-4 w-4" />
            Back to monthly returns
          </Link>
        </Button>

        {rollup && (
          <Button
            type="button"
            onClick={handleExportExcel}
            disabled={downloading}
            className="gap-2"
          >
            {downloading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            Download STR-10 Excel Pack
          </Button>
        )}
      </div>

      {error && (
        <p
          ref={errorRef}
          role="alert"
          className="scroll-mt-24 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {error}
        </p>
      )}

      {businesses.length === 0 ? (
        <div className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">
          Create a monthly sales tax return first to view its annual STR-10 consolidation.
        </div>
      ) : (
        <>
          <div className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-[1fr_12rem_auto] sm:items-end">
            <div className="space-y-1">
              <label htmlFor="str10-biz" className="text-xs font-medium text-muted-foreground">
                Registered business (STRN)
              </label>
              <select
                id="str10-biz"
                value={businessId}
                onChange={(e) => {
                  const id = e.target.value;
                  setBusinessId(id);
                  refreshRollup(id, startYear);
                }}
                className={inputClass}
              >
                {businesses.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.businessName} (STRN {b.registrationNo})
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="str10-fy" className="text-xs font-medium text-muted-foreground">
                Financial year (Jul–Jun)
              </label>
              <select
                id="str10-fy"
                value={startYear}
                onChange={(e) => {
                  const yr = Number(e.target.value);
                  setStartYear(yr);
                  refreshRollup(businessId, yr);
                }}
                className={inputClass}
              >
                {fyOptions.map((y) => (
                  <option key={y} value={y}>
                    FY {y}-{String(y + 1).slice(-2)}
                  </option>
                ))}
              </select>
            </div>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => refreshRollup()}
              className="gap-2"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4" />}
              Recalculate
            </Button>
          </div>

          <section className="rounded-xl border bg-card p-4 space-y-3">
            <h2 className="text-sm font-semibold text-foreground">
              Section 9(b) &amp; 10(e) Annual Reconciliation Adjustments (optional, Rs)
            </h2>
            <div className="grid gap-3 sm:grid-cols-5">
              {[
                ["Rebates / Duty Drawbacks (+)", rebates, setRebates],
                ["Opening Advances (+)", openAdv, setOpenAdv],
                ["Commission / Brokerage (-)", commission, setCommission],
                ["Closing Advances (-)", closeAdv, setCloseAdv],
                ["Refunds Received (Sec 10e)", refundsReceived, setRefundsReceived],
              ].map(([label, val, setter]) => (
                <div key={String(label)} className="space-y-1">
                  <label className="text-xs text-muted-foreground">{String(label)}</label>
                  <input
                    value={String(val)}
                    onChange={(e) => (setter as (v: string) => void)(e.target.value)}
                    placeholder="0"
                    inputMode="decimal"
                    className={inputClass}
                  />
                </div>
              ))}
            </div>
          </section>

          {rollup && (
            <>
              <div className="grid gap-3 sm:grid-cols-4">
                <div className="rounded-xl border bg-card p-4">
                  <p className="text-xs text-muted-foreground">Rule 17 Due Date</p>
                  <p className="mt-1 flex items-center gap-1.5 text-base font-semibold">
                    <CalendarClock className="h-4 w-4 text-amanah" />
                    {rollup.dueDateIso}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {rollup.coveredMonthCount}/12 monthly returns found
                  </p>
                </div>
                <div className="rounded-xl border bg-card p-4">
                  <p className="text-xs text-muted-foreground">Sec 9(c) Annual Turnover</p>
                  <p className="mt-1 text-base font-semibold tabular-nums">
                    {rs(rollup.section9Turnover.reconciledAnnualTurnoverRupees)}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Output tax: {rs(rollup.section9Turnover.totalMonthlyOutputTaxRupees)}
                  </p>
                </div>
                <div className="rounded-xl border bg-card p-4">
                  <p className="text-xs text-muted-foreground">Sec 10 Total Tax Payable</p>
                  <p className="mt-1 text-base font-semibold tabular-nums">
                    {rs(rollup.section10Summary.totalTaxPayableOrPaidRupees)}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Extra/FED: {rs(rollup.section10Summary.totalExtraAndFedRupees)}
                  </p>
                </div>
                <div className="rounded-xl border bg-card p-4">
                  <p className="text-xs text-muted-foreground">Closing Carry Forward (Jun)</p>
                  <p className="mt-1 text-base font-semibold tabular-nums">
                    {rs(rollup.section10Summary.closingCarryForwardRupees)}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Refunds claimed: {rs(rollup.section10Summary.totalRefundClaimedRupees)}
                  </p>
                </div>
              </div>

              {rollup.warnings.length > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 space-y-1">
                  {rollup.warnings.map((w) => (
                    <p key={w}>{w}</p>
                  ))}
                </div>
              )}

              <div className="overflow-x-auto rounded-xl border bg-card">
                <table className="w-full text-xs">
                  <thead className="bg-muted/40 text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 text-left">Month</th>
                      <th className="px-3 py-2 text-left">Status</th>
                      <th className="px-3 py-2 text-right">Supplies (PKR)</th>
                      <th className="px-3 py-2 text-right">Exports</th>
                      <th className="px-3 py-2 text-right">Output Tax</th>
                      <th className="px-3 py-2 text-right">Input Tax</th>
                      <th className="px-3 py-2 text-right">Disallowed</th>
                      <th className="px-3 py-2 text-right">Adjusted</th>
                      <th className="px-3 py-2 text-right">Payable</th>
                      <th className="px-3 py-2 text-right">Carry Fwd</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rollup.months.map((m) => (
                      <tr key={m.periodLabel} className="border-t">
                        <td className="px-3 py-2 font-medium">
                          {m.filingId ? (
                            <Link
                              href={`/tax/sales-tax/${m.filingId}`}
                              className="text-amanah hover:underline"
                            >
                              {m.periodLabel}
                            </Link>
                          ) : (
                            m.periodLabel
                          )}
                        </td>
                        <td className="px-3 py-2 text-muted-foreground">{m.status}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{rs(m.grossSuppliesRupees)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{rs(m.exportsZeroRatedRupees)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{rs(m.outputTaxRupees)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{rs(m.inputTaxRupees)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{rs(m.inadmissibleDisallowedRupees)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{rs(m.inputAdjustedRupees)}</td>
                        <td className="px-3 py-2 text-right font-medium tabular-nums">{rs(m.taxPaidOrPayableRupees)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{rs(m.carryForwardRupees)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
