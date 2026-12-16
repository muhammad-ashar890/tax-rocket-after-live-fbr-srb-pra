"use client";

import { ArrowDownToLine, Loader2, Plus, Trash2 } from "lucide-react";

import { StepHeading } from "@/components/tax/wizard-ui";
import { Button } from "@/components/ui/button";
import { firstDayOfMonth, lastDayOfMonth } from "@/lib/sales-tax/dates";
import { formatRupees } from "@/lib/sales-tax/money";
import { formatPeriod } from "@/lib/sales-tax/profile";
import { cn } from "@/lib/utils";
import {
  MAX_SRB_EXPORTS,
  SRB_FIGURE_FIELDS,
  type SrbCarryForwardSuggestion,
  type SrbExportForm,
  type SrbFiguresForm,
  type SrbRule22Summary,
} from "@/lib/sales-tax/srb";
import { SrbComplianceSections } from "./srb-compliance-sections";

const inputClass =
  "h-11 w-full rounded-lg border bg-background px-3 text-sm outline-none transition-colors placeholder:text-muted-foreground/60 focus:border-amanah focus:ring-2 focus:ring-amanah/20";

const EMPTY_EXPORT: SrbExportForm = { buyerName: "", country: "", cpc: "", docNo: "", docDate: "", amountPkr: "" };

const GROUPS: { group: (typeof SRB_FIGURE_FIELDS)[number]["group"]; title: string; description: string }[] = [
  { group: "credit", title: "Credit and adjustments", description: "Amounts in rupees. Blank means zero." },
  { group: "rule22", title: "Rule 22 input tax apportionment", description: "Only needed if you had reduced-rate, exempt, exported, or out-of-Sindh services alongside standard-rate taxable services." },
  { group: "capital", title: "Capital goods (Annex-E)", description: "Only if you bought capital goods or fixed assets." },
  { group: "penalty", title: "Additional tax, arrears and penalty", description: "Only if you are paying these with this return." },
];

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="space-y-0.5">
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
        {description && <p className="text-xs text-muted-foreground">{description}</p>}
      </div>
      {children}
    </section>
  );
}

export function SrbFiguresStep({
  stepNumber,
  form,
  onChange,
  period,
  rule22Preview,
  showRequiredErrors = false,
  continuity = null,
  onPullPreviousMonth,
  pullingContinuity = false,
  readOnly = false,
}: {
  stepNumber: number;
  form: SrbFiguresForm;
  onChange: (next: SrbFiguresForm) => void;
  period: { year: number; month: number };
  rule22Preview?: SrbRule22Summary;
  showRequiredErrors?: boolean;
  continuity?: SrbCarryForwardSuggestion | null;
  onPullPreviousMonth?: () => void;
  pullingContinuity?: boolean;
  readOnly?: boolean;
}) {
  const setExport = (index: number, patch: Partial<SrbExportForm>) =>
    onChange({ ...form, exports: form.exports.map((row, i) => (i === index ? { ...row, ...patch } : row)) });

  return (
    <div className="space-y-8">
      <StepHeading
        eyebrow={`Step ${stepNumber}`}
        title="Your other figures"
        description="Your invoice lines do not hold everything. Fill in what applies to you; leave the rest blank."
      />

      {continuity && !readOnly && (
        <div className="space-y-2 rounded-xl border border-amanah/25 bg-amanah/5 p-4 text-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="font-semibold text-foreground">
                Previous month continuity ({formatPeriod(continuity.previousPeriod)})
              </p>
              <ul className="space-y-0.5 text-xs text-muted-foreground">
                <li>
                  Prior Row 19 credit carried forward:{" "}
                  <span className="font-medium text-foreground">
                    {formatRupees(continuity.previousRow19Paisa)}
                  </span>
                  {continuity.row6Matches ? " (matches Row 6)" : " (differs from current Row 6)"}
                </li>
                {continuity.carryForwardAnnexEAssets.length > 0 && (
                  <li>
                    Active Ch. 84/85 s.15B 1/12th capital goods to carry over:{" "}
                    <span className="font-medium text-foreground">
                      {continuity.carryForwardAnnexEAssets.length} asset(s)
                    </span>
                  </li>
                )}
                {continuity.sameFyOptionForms.length > 0 && (
                  <li>
                    Same-FY Option Forms available:{" "}
                    <span className="font-medium text-foreground">
                      {continuity.sameFyOptionForms.join(", ")}
                    </span>
                  </li>
                )}
              </ul>
            </div>
            {continuity.hasAnythingToPull && onPullPreviousMonth && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onPullPreviousMonth}
                disabled={pullingContinuity}
                className="gap-1.5 bg-background"
              >
                {pullingContinuity ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ArrowDownToLine className="h-3.5 w-3.5" />
                )}
                Pull from previous month
              </Button>
            )}
          </div>
        </div>
      )}

      {readOnly && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-foreground">
          Editing is locked after a submission record was saved in TaxRocket. e-SRB acceptance is not verified. Reopen the draft on the Review step if you need to change local figures.
        </p>
      )}

      {GROUPS.map((group) => (
        <Section key={group.group} title={group.title} description={group.description}>
          <div className="grid gap-4 sm:grid-cols-2">
            {SRB_FIGURE_FIELDS.filter((field) => field.group === group.group).map((field) => (
              <label key={field.key} className="flex flex-col justify-between gap-1.5 text-sm font-medium text-foreground">
                <span>
                  <span className="text-muted-foreground">Row {field.sr} · </span>
                  {field.label}
                </span>
                <input
                  value={form.amounts[field.key]}
                  onChange={(event) => onChange({ ...form, amounts: { ...form.amounts, [field.key]: event.target.value } })}
                  placeholder="0.00"
                  inputMode="decimal"
                  maxLength={20}
                  className={inputClass}
                />
                <span className="block text-xs font-normal text-muted-foreground">{field.hint}</span>
              </label>
            ))}
          </div>
          {group.group === "rule22" && (
            <div className="space-y-3 rounded-xl border bg-card p-3.5 text-sm">
              {rule22Preview && (
                <div className="grid gap-2 text-xs text-muted-foreground sm:grid-cols-2">
                  <p>
                    Taxable services (9a):{" "}
                    <span className="font-medium text-foreground">{formatRupees(rule22Preview.taxable9aValue)}</span>
                  </p>
                  <p>
                    Reduced-rate, exempt, export &amp; out-of-Sindh:{" "}
                    <span className="font-medium text-foreground">{formatRupees(rule22Preview.nonTaxableTurnover)}</span>
                  </p>
                  <p>
                    Common residual Annex-A input tax:{" "}
                    <span className="font-medium text-foreground">{formatRupees(rule22Preview.commonInput)}</span>
                  </p>
                  <p>
                    Rule 22(3) non-creditable calculated:{" "}
                    <span className="font-semibold text-foreground">{formatRupees(rule22Preview.totalDisallowed)}</span>
                  </p>
                </div>
              )}
              <label className="flex items-start gap-3 text-sm text-foreground">
                <input
                  type="checkbox"
                  checked={form.rule22AutoApportion}
                  onChange={(event) =>
                    onChange({ ...form, rule22AutoApportion: event.target.checked })
                  }
                  className="mt-0.5 h-5 w-5 shrink-0 accent-[#094b30]"
                />
                <span>
                  Automatically apply Rule 22 apportionment to Row 4.
                  <span className="block text-xs text-muted-foreground">
                    Adds the apportioned non-creditable amount above into Row 4 so you do not have to compute it manually.
                  </span>
                </span>
              </label>
            </div>
          )}
          {group.group === "capital" && (
            <div className="space-y-2 rounded-xl border bg-card p-3.5 text-sm">
              <span className="block font-medium text-foreground">
                <span className="text-muted-foreground">Row 14 · </span>
                Carry forward capital / fixed assets input tax (Row 3)?
              </span>
              <select
                aria-label="Row 14 carry forward capital assets input tax"
                className={inputClass}
                value={form.carryForwardCapital14 ? "YES" : "NO"}
                onChange={(event) =>
                  onChange({ ...form, carryForwardCapital14: event.target.value !== "NO" })
                }
              >
                <option value="YES">Yes — carry forward unused capital goods credit</option>
                <option value="NO">No — claim capital goods refund in Row 16</option>
              </select>
              <span className="block text-xs text-muted-foreground">
                FORM SST-03 Row 14 election: choosing No claims a refund in Row 16 for the smaller of Row 3 and your available credit balance.
              </span>
            </div>
          )}
        </Section>
      ))}

      <Section title="Services you exported (Annex-D)" description="Services supplied to buyers outside Pakistan. Exports carry no tax; only the value is reported.">
        {form.exports.length === 0 && <p className="text-sm text-muted-foreground">No exports added.</p>}
        {form.exports.map((row, index) => (
          <div key={index} className="space-y-3 rounded-xl border bg-card p-3.5">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-sm font-medium text-foreground">
                <span>
                  Buyer name
                  <span aria-hidden="true" className="ml-0.5 text-destructive">*</span>
                </span>
                <input
                  className={cn(inputClass, showRequiredErrors && !row.buyerName.trim() && "border-destructive")}
                  value={row.buyerName}
                  maxLength={120}
                  aria-required="true"
                  onChange={(event) => setExport(index, { buyerName: event.target.value })}
                />
              </label>
              <label className="block space-y-1 text-sm font-medium text-foreground">
                <span>
                  Country
                  <span aria-hidden="true" className="ml-0.5 text-destructive">*</span>
                </span>
                <input
                  className={cn(inputClass, showRequiredErrors && !row.country.trim() && "border-destructive")}
                  value={row.country}
                  maxLength={60}
                  aria-required="true"
                  onChange={(event) => setExport(index, { country: event.target.value })}
                />
              </label>
              <label className="block space-y-1 text-sm font-medium text-foreground">
                <span>
                  Service code (CPC)
                  <span aria-hidden="true" className="ml-0.5 text-destructive">*</span>
                </span>
                <input
                  className={cn(inputClass, showRequiredErrors && !row.cpc.trim() && "border-destructive")}
                  inputMode="numeric"
                  value={row.cpc}
                  maxLength={10}
                  aria-required="true"
                  onChange={(event) => setExport(index, { cpc: event.target.value })}
                />
              </label>
              <label className="block space-y-1 text-sm font-medium text-foreground">
                <span>
                  Document number
                  <span aria-hidden="true" className="ml-0.5 text-destructive">*</span>
                </span>
                <input
                  className={cn(inputClass, showRequiredErrors && !row.docNo.trim() && "border-destructive")}
                  value={row.docNo}
                  maxLength={40}
                  aria-required="true"
                  onChange={(event) => setExport(index, { docNo: event.target.value })}
                />
              </label>
              <label className="block space-y-1 text-sm font-medium text-foreground">
                <span>
                  Document date
                  <span aria-hidden="true" className="ml-0.5 text-destructive">*</span>
                </span>
                <input
                  type="date"
                  className={cn(inputClass, showRequiredErrors && !row.docDate.trim() && "border-destructive")}
                  value={row.docDate}
                  min={firstDayOfMonth(period)}
                  max={lastDayOfMonth(period)}
                  aria-required="true"
                  onChange={(event) => setExport(index, { docDate: event.target.value })}
                />
              </label>
              <label className="block space-y-1 text-sm font-medium text-foreground">
                <span>
                  Amount in rupees
                  <span aria-hidden="true" className="ml-0.5 text-destructive">*</span>
                </span>
                <input
                  className={cn(inputClass, showRequiredErrors && !row.amountPkr.trim() && "border-destructive")}
                  inputMode="decimal"
                  value={row.amountPkr}
                  placeholder="0.00"
                  aria-required="true"
                  onChange={(event) => setExport(index, { amountPkr: event.target.value })}
                />
              </label>
            </div>
            <Button type="button" size="sm" variant="ghost" className="gap-1.5 text-muted-foreground" onClick={() => onChange({ ...form, exports: form.exports.filter((_, i) => i !== index) })}>
              <Trash2 className="h-3.5 w-3.5" />
              Remove this export
            </Button>
          </div>
        ))}
        {form.exports.length < MAX_SRB_EXPORTS && (
          <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => onChange({ ...form, exports: [...form.exports, { ...EMPTY_EXPORT }] })}>
            <Plus className="h-3.5 w-3.5" />
            Add an export
          </Button>
        )}
      </Section>

      <SrbComplianceSections
        form={form}
        onChange={onChange}
        period={period}
        showRequiredErrors={showRequiredErrors}
      />

      <Section title="Amended return" description="Choose this only if you are filing a revised return for a month you already filed.">
        <label className="flex items-start gap-3 rounded-xl border bg-card p-3.5 text-sm text-foreground">
          <input
            type="checkbox"
            checked={form.amended}
            onChange={(event) =>
              onChange({
                ...form,
                amended: event.target.checked,
                amounts: event.target.checked ? form.amounts : { ...form.amounts, taxPaidPrevious25: "" },
              })
            }
            className="mt-0.5 h-5 w-5 shrink-0 accent-[#094b30]"
          />
          <span>This is an amended return.</span>
        </label>
        {form.amended &&
          SRB_FIGURE_FIELDS.filter((field) => field.group === "amended").map((field) => (
            <label key={field.key} className="block space-y-1.5 text-sm font-medium text-foreground">
              <span>
                <span className="text-muted-foreground">Row {field.sr} · </span>
                {field.label}
              </span>
              <input
                value={form.amounts[field.key]}
                onChange={(event) => onChange({ ...form, amounts: { ...form.amounts, [field.key]: event.target.value } })}
                placeholder="0.00"
                inputMode="decimal"
                maxLength={20}
                className={inputClass}
              />
              <span className="block text-xs font-normal text-muted-foreground">{field.hint}</span>
            </label>
          ))}
      </Section>
    </div>
  );
}
