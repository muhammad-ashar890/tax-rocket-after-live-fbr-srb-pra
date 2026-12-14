"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Download,
  FileSpreadsheet,
  Loader2,
} from "lucide-react";

import {
  exportSrbAnnualExcelAction,
  getSrbAnnualRollupAction,
  type SrbAnnualBusinessOption,
} from "@/app/actions/sales-tax-srb";
import { Button } from "@/components/ui/button";
import type { SrbAnnualRollup } from "@/lib/sales-tax/srb";

const inputClass =
  "h-10 w-full rounded-lg border border-border bg-background px-3 text-sm outline-none focus:border-amanah focus:ring-2 focus:ring-amanah/20";

function fmtRs(val: number): string {
  return `Rs ${val.toLocaleString("en-PK")}`;
}

export function SrbAnnualView({
  initialBusinesses,
  initialBusinessId,
  initialStartYear,
  initialRollup,
  initialFbrSummary = null,
}: {
  initialBusinesses: SrbAnnualBusinessOption[];
  initialBusinessId: string | null;
  initialStartYear: number;
  initialRollup: SrbAnnualRollup | null;
  initialFbrSummary?: { hasFbr: boolean; fbrMonthsCount: number; fbrSubmittedCount: number } | null;
}) {
  const [businesses] = useState(initialBusinesses);
  const [businessId, setBusinessId] = useState(initialBusinessId ?? "");
  const [startYear, setStartYear] = useState(initialStartYear);
  const [rollup, setRollup] = useState<SrbAnnualRollup | null>(initialRollup);
  const [fbrSummary, setFbrSummary] = useState(initialFbrSummary);
  const [busy, setBusy] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const errorRef = useRef<HTMLParagraphElement | null>(null);

  useEffect(() => {
    if (!error) return;
    errorRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [error]);

  async function refreshRollup(nextBiz = businessId, nextYear = startYear) {
    if (!nextBiz) return;
    setBusy(true);
    setError(null);
    try {
      const res = await getSrbAnnualRollupAction({
        businessId: nextBiz,
        startYear: nextYear,
      });
      if (res.success === false) {
        setError(res.error);
      } else {
        setRollup(res.rollup);
        setFbrSummary(res.fbrFySummary ?? null);
      }
    } catch {
      setError("Could not load SRB annual summary.");
    } finally {
      setBusy(false);
    }
  }

  async function handleExportExcel() {
    if (!businessId || downloading) return;
    setDownloading(true);
    setError(null);
    try {
      const res = await exportSrbAnnualExcelAction({
        businessId,
        startYear,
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
      setError("Could not export SRB annual Excel workbook.");
    } finally {
      setDownloading(false);
    }
  }

  const fyOptions = [2025, 2026, 2027];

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
            Download SRB Annual Excel Pack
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
          Create a monthly SRB return first to view its annual SST-03 summary and continuity audit.
        </div>
      ) : (
        <>
          <div className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-[1fr_12rem_auto] sm:items-end">
            <div className="space-y-1">
              <label htmlFor="srb-annual-biz" className="text-xs font-medium text-muted-foreground">
                Registered SRB business (SNTN / STRN)
              </label>
              <select
                id="srb-annual-biz"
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
              <label htmlFor="srb-annual-fy" className="text-xs font-medium text-muted-foreground">
                Financial year (Jul–Jun)
              </label>
              <select
                id="srb-annual-fy"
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
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileSpreadsheet className="h-4 w-4" />
              )}
              Recalculate
            </Button>
          </div>

          {rollup && (
            <>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border bg-card p-4">
                  <p className="text-xs text-muted-foreground">Annual supplies value</p>
                  <p className="mt-1 text-lg font-semibold text-foreground">
                    {fmtRs(rollup.totals.totalSuppliesValueRupees)}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {rollup.coveredMonthCount}/12 months started · {rollup.submittedMonthCount} submitted
                  </p>
                </div>
                <div className="rounded-xl border bg-card p-4">
                  <p className="text-xs text-muted-foreground">Output tax (Rows 9a + 9b)</p>
                  <p className="mt-1 text-lg font-semibold text-foreground">
                    {fmtRs(rollup.totals.totalOutputTaxRupees)}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Row 10 exports: {fmtRs(rollup.totals.exports10ValueRupees)}
                  </p>
                </div>
                <div className="rounded-xl border bg-card p-4">
                  <p className="text-xs text-muted-foreground">Total SST payable (Row 15)</p>
                  <p className="mt-1 text-lg font-semibold text-foreground">
                    {fmtRs(rollup.totals.salesTaxPayable15Rupees)}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    WH 14a: {fmtRs(rollup.totals.withheldAgent14aRupees)} · Coll 14b: {fmtRs(rollup.totals.collectionAgent14bRupees)}
                  </p>
                </div>
                <div className="rounded-xl border bg-card p-4">
                  <p className="text-xs text-muted-foreground">Closing carry forward (Row 19)</p>
                  <p className="mt-1 text-lg font-semibold text-foreground">
                    {fmtRs(rollup.totals.closingCarryForward19Rupees)}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Refunds 16+18: {fmtRs(rollup.totals.refunds16And18Rupees)}
                  </p>
                </div>
              </div>

              {fbrSummary?.hasFbr && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amanah/25 bg-amanah/5 p-3.5 text-sm">
                  <p className="text-xs text-foreground">
                    Dual-registered business (FBR + SRB): you have{" "}
                    <span className="font-semibold">{fbrSummary.fbrMonthsCount}</span> FBR STR-7 month(s) ({fbrSummary.fbrSubmittedCount} submitted) in {rollup.financialYearLabel}. Compare federal + provincial supplies before filing STR-10.
                  </p>
                  <Button asChild variant="outline" size="sm" className="h-7 bg-background text-xs">
                    <Link href="/tax/sales-tax/annual">View FBR STR-10 Rollup</Link>
                  </Button>
                </div>
              )}

              {rollup.warnings.length > 0 && (
                <div className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-foreground">
                  <p className="flex items-center gap-2 font-semibold">
                    <AlertTriangle className="h-4 w-4 text-amber-600" />
                    Continuity &amp; completeness checks
                  </p>
                  <ul className="list-disc space-y-0.5 pl-5 text-xs text-muted-foreground">
                    {rollup.warnings.map((w, idx) => (
                      <li key={idx}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}

              <section className="space-y-2">
                <h2 className="text-sm font-semibold text-foreground">
                  Month-by-month FORM SST-03 schedule ({rollup.financialYearLabel})
                </h2>
                <div className="overflow-x-auto rounded-xl border bg-card">
                  <table className="w-full min-w-[56rem] text-xs">
                    <thead>
                      <tr className="border-b text-left text-muted-foreground">
                        <th className="px-3 py-2 font-medium">Month</th>
                        <th className="px-3 py-2 font-medium">Status</th>
                        <th className="px-3 py-2 text-right font-medium">9a Value</th>
                        <th className="px-3 py-2 text-right font-medium">9b Value</th>
                        <th className="px-3 py-2 text-right font-medium">Output Tax</th>
                        <th className="px-3 py-2 text-right font-medium">Input (1+2+3)</th>
                        <th className="px-3 py-2 text-right font-medium">Row 6 B/F</th>
                        <th className="px-3 py-2 text-right font-medium">14a+14b</th>
                        <th className="px-3 py-2 text-right font-medium">Row 15</th>
                        <th className="px-3 py-2 text-right font-medium">Row 19 C/F</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rollup.months.map((m) => (
                        <tr key={m.periodLabel} className="border-t">
                          <td className="whitespace-nowrap px-3 py-2 font-medium text-foreground">
                            {m.filingId ? (
                              <Link
                                href={`/tax/sales-tax/${m.filingId}`}
                                className="underline decoration-muted-foreground/40 hover:decoration-foreground"
                              >
                                {m.periodLabel}
                              </Link>
                            ) : (
                              m.periodLabel
                            )}
                          </td>
                          <td className="px-3 py-2 text-muted-foreground">
                            {m.status === "NOT_STARTED" ? "Not started" : m.status}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {m.standard9aValueRupees.toLocaleString("en-PK")}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {m.reduced9bValueRupees.toLocaleString("en-PK")}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {(m.standard9aTaxRupees + m.reduced9bTaxRupees).toLocaleString("en-PK")}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {(
                              m.purchases1TaxRupees +
                              m.imports2TaxRupees +
                              m.capital3CreditRupees
                            ).toLocaleString("en-PK")}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {m.broughtForward6Rupees.toLocaleString("en-PK")}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {(
                              m.withheldAgent14aRupees +
                              m.collectionAgent14bRupees
                            ).toLocaleString("en-PK")}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {m.salesTaxPayable15Rupees.toLocaleString("en-PK")}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {m.carryForward19Rupees.toLocaleString("en-PK")}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}
        </>
      )}
    </div>
  );
}
