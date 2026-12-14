"use client";

import { Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { firstDayOfMonth, lastDayOfMonth } from "@/lib/sales-tax/dates";
import { formatRupees, toPaisa } from "@/lib/sales-tax/money";
import {
  computeCollectionAgentTax,
  computeInterProvinceSplit,
  cpcIsUnder,
  normalizeCpcCode,
  SRB_OPTION_FORMS,
  SRB_PROVINCE_LABELS,
  type SrbCollectionScheme,
  type SrbOptionFormCode,
  type SrbProvinceCode,
} from "@/lib/sales-tax/rules/srb-services";
import {
  computeAnnexEInstallment,
  isHsChapter84Or85,
  MAX_SRB_ANNEX_ROWS,
  type SrbAnnexBForm,
  type SrbAnnexC1Form,
  type SrbAnnexEForm,
  type SrbFiguresForm,
  type SrbInterProvinceForm,
} from "@/lib/sales-tax/srb";
import { cn } from "@/lib/utils";

const inputClass =
  "h-11 w-full rounded-lg border bg-background px-3 text-sm outline-none transition-colors placeholder:text-muted-foreground/60 focus:border-amanah focus:ring-2 focus:ring-amanah/20";

const SRB_COLLECTORATES = [
  "Karachi Appraisement (East)",
  "Karachi Appraisement (West)",
  "Port Muhammad Bin Qasim",
  "Karachi Appraisement (SAPT)",
  "Air Freight Unit (Jinnah Intl)",
  "Hyderabad Collectorate",
  "Sukkur Collectorate",
  "Other Customs Collectorate",
] as const;

const EMPTY_ANNEX_B: SrbAnnexBForm = {
  collectorate: "Karachi Appraisement (East)",
  gdType: "IM",
  gdNo: "",
  gdDate: "",
  hsCode: "",
  importType: "TAXABLE",
  stRatePercent: "",
  taxableValue: "",
  salesTaxPaid: "",
  valueAdditionTaxPaid: "",
  nonCreditableInput: "",
  fedPaid: "",
};

const EMPTY_ANNEX_E: SrbAnnexEForm = {
  supplierNtn: "",
  supplierName: "",
  sourceType: "LOCAL",
  docNo: "",
  docDate: "",
  hsCode: "",
  isChapter84Or85: true,
  ratePercent: "18",
  valueExclTax: "",
  salesTaxInvolved: "",
  nonCreditableInput: "",
  exclusiveTaxableUse: true,
};

const EMPTY_ANNEX_C1: SrbAnnexC1Form = {
  role: "COLLECTION_AGENT",
  scheme: "FOOD_DELIVERY_REGISTERED",
  counterpartyNtn: "",
  counterpartyName: "",
  cpc: "63310",
  docNo: "",
  docDate: "",
  grossValue: "",
  baseTaxRatePercent: "15",
  collectionRatePercent: "50",
  taxCollected: "",
};

const EMPTY_SPLIT: SrbInterProvinceForm = {
  description: "",
  cpc: "6511",
  originProvince: "SINDH",
  destinationProvince: "PUNJAB",
  isCompany: true,
  totalValue: "",
  totalInputTax: "",
};

function ReqMark() {
  return (
    <span aria-hidden="true" className="ml-0.5 text-destructive">
      *
    </span>
  );
}

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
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

function isInterProvinceSplitCpc(cpcRaw: string): boolean {
  const code = normalizeCpcCode(cpcRaw);
  return (
    cpcIsUnder(code, "6511") ||
    cpcIsUnder(code, "6513") ||
    cpcIsUnder(code, "69111") ||
    cpcIsUnder(code, "86311")
  );
}

export function SrbComplianceSections({
  form,
  onChange,
  period,
  showRequiredErrors = false,
}: {
  form: SrbFiguresForm;
  onChange: (next: SrbFiguresForm) => void;
  period: { year: number; month: number };
  showRequiredErrors?: boolean;
}) {
  const asOf = lastDayOfMonth(period);
  const minDate = firstDayOfMonth(period);

  const setAnnexB = (index: number, patch: Partial<SrbAnnexBForm>) =>
    onChange({
      ...form,
      annexBImports: form.annexBImports.map((r, i) => i === index ? { ...r, ...(Object.keys(patch).some((key) => key !== "nonCreditableInput") ? { nonCreditableInput: "" } : {}), ...patch } : r),
    });

  const setAnnexE = (index: number, patch: Partial<SrbAnnexEForm>) =>
    onChange({
      ...form,
      annexEAssets: form.annexEAssets.map((r, i) => (i === index ? { ...r, ...patch } : r)),
    });

  const setAnnexC1 = (index: number, patch: Partial<SrbAnnexC1Form>) =>
    onChange({
      ...form,
      annexC1Collections: form.annexC1Collections.map((r, i) =>
        i === index ? { ...r, ...patch } : r,
      ),
    });

  const setSplit = (index: number, patch: Partial<SrbInterProvinceForm>) =>
    onChange({
      ...form,
      interProvinceSplits: form.interProvinceSplits.map((r, i) =>
        i === index ? { ...r, ...patch } : r,
      ),
    });

  const toggleOption = (formCode: SrbOptionFormCode) => {
    const exists = form.optionElections.includes(formCode);
    onChange({
      ...form,
      optionElections: exists
        ? form.optionElections.filter((item) => item !== formCode)
        : [...form.optionElections, formCode],
    });
  };

  return (
    <div className="space-y-8">
      {/* 1. Annex-B Customs GD Imports (Row 2) */}
      <Section
        title="Goods imported through customs (Annex-B · Row 2)"
        description="Enter Goods Declarations (GDs) for imports other than fixed assets. Enter tax amounts from the GD; the app cannot determine whether they qualify for input credit. Review restrictions and non-creditable amounts."
      >
        <p className="text-xs text-muted-foreground">Check the GD rate, including rates previously saved by the app. Review tax eligibility and enter the non-creditable part below; it flows to Row 4. Remove any duplicate import amount previously included in other manual Row 4. Changing the GD details clears this review amount.</p>
        {form.annexBImports.length === 0 && (
          <p className="text-sm text-muted-foreground">No customs imports added.</p>
        )}
        {form.annexBImports.map((row, index) => (
          <div key={index} className="space-y-3 rounded-xl border bg-card p-3.5">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-sm font-medium text-foreground">
                <span>Collectorate</span>
                <select
                  className={inputClass}
                  value={row.collectorate}
                  onChange={(e) => setAnnexB(index, { collectorate: e.target.value })}
                >
                  {SRB_COLLECTORATES.map((col) => (
                    <option key={col} value={col}>
                      {col}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1 text-sm font-medium text-foreground">
                <span>Import type</span>
                <select
                  className={inputClass}
                  value={row.importType}
                  onChange={(e) => setAnnexB(index, { importType: e.target.value })}
                >
                  <option value="TAXABLE">Taxable (industrial / own use)</option>
                  <option value="COMMERCIAL">Commercial (check GD and applicable rules)</option>
                  <option value="EXEMPT">Exempt (0% tax)</option>
                  <option value="ZERO_RATED">Zero-rated (0% tax)</option>
                </select>
              </label>
              <label className="block space-y-1 text-sm font-medium text-foreground">
                <span>
                  GD number
                  <ReqMark />
                </span>
                <input
                  className={cn(
                    inputClass,
                    showRequiredErrors && !row.gdNo.trim() && "border-destructive",
                  )}
                  value={row.gdNo}
                  maxLength={40}
                  placeholder="KAPE-HC-12345-15-09-2026"
                  onChange={(e) => setAnnexB(index, { gdNo: e.target.value })}
                />
              </label>
              <label className="block space-y-1 text-sm font-medium text-foreground">
                <span>
                  GD date
                  <ReqMark />
                </span>
                <input
                  type="date"
                  className={cn(
                    inputClass,
                    showRequiredErrors && !row.gdDate.trim() && "border-destructive",
                  )}
                  value={row.gdDate}
                  max={asOf}
                  onChange={(e) => setAnnexB(index, { gdDate: e.target.value })}
                />
              </label>
              <label className="block space-y-1 text-sm font-medium text-foreground">
                <span>
                  HS code
                  <ReqMark />
                </span>
                <input
                  className={cn(
                    inputClass,
                    showRequiredErrors && !row.hsCode.trim() && "border-destructive",
                  )}
                  value={row.hsCode}
                  maxLength={16}
                  placeholder="8517.6270"
                  onChange={(e) => setAnnexB(index, { hsCode: e.target.value })}
                />
              </label>
              <label className="block space-y-1 text-sm font-medium text-foreground">
                <span>
                  Taxable import value (Rs)
                  <ReqMark />
                </span>
                <input
                  className={cn(
                    inputClass,
                    showRequiredErrors && !row.taxableValue.trim() && "border-destructive",
                  )}
                  inputMode="decimal"
                  value={row.taxableValue}
                  placeholder="0.00"
                  onChange={(e) => setAnnexB(index, { taxableValue: e.target.value })}
                />
              </label>
              <label className="block space-y-1 text-sm font-medium text-foreground">
                <span>Sales tax rate shown on GD (%)<ReqMark /></span>
                <input className={cn(inputClass, showRequiredErrors && !row.stRatePercent.trim() && "border-destructive")} inputMode="decimal" value={row.stRatePercent} placeholder="Enter GD rate, or 0" onChange={(e) => setAnnexB(index, { stRatePercent: e.target.value })} />
              </label>
              <label className="block space-y-1 text-sm font-medium text-foreground">
                <span>
                  Sales tax paid on GD (Rs)
                  <ReqMark />
                </span>
                <input
                  className={cn(
                    inputClass,
                    showRequiredErrors && !row.salesTaxPaid.trim() && "border-destructive",
                  )}
                  inputMode="decimal"
                  value={row.salesTaxPaid}
                  placeholder="0.00"
                  onChange={(e) => setAnnexB(index, { salesTaxPaid: e.target.value })}
                />
              </label>
              <label className="block space-y-1 text-sm font-medium text-foreground">
                <span>Value addition tax paid, if applicable (Rs)</span>
                <input
                  className={inputClass}
                  inputMode="decimal"
                  value={row.valueAdditionTaxPaid}
                  placeholder="0.00"
                  onChange={(e) =>
                    setAnnexB(index, { valueAdditionTaxPaid: e.target.value })
                  }
                />
              </label>
              <label className="block space-y-1 text-sm font-medium text-foreground">
                <span>Non-creditable import tax (Rs)<ReqMark /></span>
                <input className={cn(inputClass, showRequiredErrors && !row.nonCreditableInput.trim() && "border-destructive")} inputMode="decimal" value={row.nonCreditableInput} placeholder="Enter reviewed amount, or 0" onChange={(e) => setAnnexB(index, { nonCreditableInput: e.target.value })} />
                <span className="block text-xs font-normal text-muted-foreground">From sales tax and value addition tax above only. Do not include FED; do not duplicate it in other Row 4 adjustments. This is your assessment, not verified eligibility.</span>
              </label>
            </div>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="gap-1.5 text-muted-foreground"
              onClick={() =>
                onChange({
                  ...form,
                  annexBImports: form.annexBImports.filter((_, i) => i !== index),
                })
              }
            >
              <Trash2 className="h-3.5 w-3.5" />
              Remove this import
            </Button>
          </div>
        ))}
        {form.annexBImports.length < MAX_SRB_ANNEX_ROWS && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-1.5"
            onClick={() =>
              onChange({
                ...form,
                annexBImports: [
                  ...form.annexBImports,
                  { ...EMPTY_ANNEX_B, gdDate: minDate },
                ],
              })
            }
          >
            <Plus className="h-3.5 w-3.5" />
            Add a customs import (Annex-B)
          </Button>
        )}
      </Section>

      {/* 2. Annex-E Capital Goods & Machinery (s.15B 1/12th monthly schedule) */}
      <Section
        title="Capital goods & machinery 1/12th schedule (Annex-E · Section 15B)"
        description="Plant, machinery, and equipment under HS Chapters 84 or 85 used exclusively for taxable services are claimed in 12 equal monthly installments."
      >
        {form.annexEAssets.length === 0 && (
          <p className="text-sm text-muted-foreground">No capital goods schedule added.</p>
        )}
        {form.annexEAssets.map((row, index) => {
          const taxPaisa = toPaisa(row.salesTaxInvolved) ?? 0;
          const nonCredPaisa = toPaisa(row.nonCreditableInput) ?? 0;
          const valuePaisa = toPaisa(row.valueExclTax) ?? 0;
          const preview =
            row.docDate && taxPaisa > 0
              ? computeAnnexEInstallment(
                  {
                    id: String(index),
                    supplierNtn: row.supplierNtn,
                    supplierName: row.supplierName,
                    sourceType: row.sourceType === "IMPORT" ? "IMPORT" : "LOCAL",
                    docType: row.sourceType === "IMPORT" ? "GD" : "PI",
                    docNo: row.docNo,
                    docDate: row.docDate,
                    hsCode: row.hsCode,
                    isChapter84Or85: isHsChapter84Or85(row.hsCode),
                    ratePercent: Number(row.ratePercent) || 18,
                    valueExclTax: valuePaisa,
                    salesTaxInvolved: taxPaisa,
                    nonCreditableInput: nonCredPaisa,
                    exclusiveTaxableUse: row.exclusiveTaxableUse,
                  },
                  period,
                )
              : null;
          const chOk = !row.hsCode.trim() || isHsChapter84Or85(row.hsCode);
          return (
            <div key={index} className="space-y-3 rounded-xl border bg-card p-3.5">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block space-y-1 text-sm font-medium text-foreground">
                  <span>Acquisition source</span>
                  <select
                    className={inputClass}
                    value={row.sourceType}
                    onChange={(e) => setAnnexE(index, { sourceType: e.target.value })}
                  >
                    <option value="LOCAL">Local taxable purchase</option>
                    <option value="IMPORT">Imported capital machinery (GD)</option>
                  </select>
                </label>
                <label className="block space-y-1 text-sm font-medium text-foreground">
                  <span>
                    HS code (Chapter 84 or 85)
                    <ReqMark />
                  </span>
                  <input
                    className={cn(
                      inputClass,
                      (!chOk || (showRequiredErrors && !row.hsCode.trim())) &&
                        "border-destructive",
                    )}
                    value={row.hsCode}
                    maxLength={16}
                    placeholder="8471.3010"
                    onChange={(e) =>
                      setAnnexE(index, {
                        hsCode: e.target.value,
                        isChapter84Or85: isHsChapter84Or85(e.target.value),
                      })
                    }
                  />
                  {!chOk && (
                    <span className="block text-xs font-normal text-muted-foreground">
                      Outside HS Chapters 84 &amp; 85: claimed in 1 installment rather than 12 monthly s.15B installments.
                    </span>
                  )}
                </label>
                <label className="block space-y-1 text-sm font-medium text-foreground">
                  <span>
                    Supplier / importer NTN
                    <ReqMark />
                  </span>
                  <input
                    className={cn(
                      inputClass,
                      showRequiredErrors && !row.supplierNtn.trim() && "border-destructive",
                    )}
                    value={row.supplierNtn}
                    maxLength={20}
                    placeholder="1234567"
                    onChange={(e) => setAnnexE(index, { supplierNtn: e.target.value })}
                  />
                </label>
                <label className="block space-y-1 text-sm font-medium text-foreground">
                  <span>
                    Supplier name
                    <ReqMark />
                  </span>
                  <input
                    className={cn(
                      inputClass,
                      showRequiredErrors && !row.supplierName.trim() && "border-destructive",
                    )}
                    value={row.supplierName}
                    maxLength={120}
                    placeholder="Hardware Equipment Pvt Ltd"
                    onChange={(e) => setAnnexE(index, { supplierName: e.target.value })}
                  />
                </label>
                <label className="block space-y-1 text-sm font-medium text-foreground">
                  <span>
                    Invoice / GD number
                    <ReqMark />
                  </span>
                  <input
                    className={cn(
                      inputClass,
                      showRequiredErrors && !row.docNo.trim() && "border-destructive",
                    )}
                    value={row.docNo}
                    maxLength={40}
                    onChange={(e) => setAnnexE(index, { docNo: e.target.value })}
                  />
                </label>
                <label className="block space-y-1 text-sm font-medium text-foreground">
                  <span>
                    Invoice / GD date
                    <ReqMark />
                  </span>
                  <input
                    type="date"
                    className={cn(
                      inputClass,
                      showRequiredErrors && !row.docDate.trim() && "border-destructive",
                    )}
                    value={row.docDate}
                    max={asOf}
                    onChange={(e) => setAnnexE(index, { docDate: e.target.value })}
                  />
                </label>
                <label className="block space-y-1 text-sm font-medium text-foreground">
                  <span>
                    Value excluding tax (Rs)
                    <ReqMark />
                  </span>
                  <input
                    className={cn(
                      inputClass,
                      showRequiredErrors && !row.valueExclTax.trim() && "border-destructive",
                    )}
                    inputMode="decimal"
                    value={row.valueExclTax}
                    placeholder="0.00"
                    onChange={(e) => setAnnexE(index, { valueExclTax: e.target.value })}
                  />
                </label>
                <label className="block space-y-1 text-sm font-medium text-foreground">
                  <span>
                    Sales tax involved on asset (Rs)
                    <ReqMark />
                  </span>
                  <input
                    className={cn(
                      inputClass,
                      showRequiredErrors &&
                        !row.salesTaxInvolved.trim() &&
                        "border-destructive",
                    )}
                    inputMode="decimal"
                    value={row.salesTaxInvolved}
                    placeholder="120000.00"
                    onChange={(e) => setAnnexE(index, { salesTaxInvolved: e.target.value })}
                  />
                </label>
              </div>
              <label className="flex items-start gap-3 text-sm text-foreground">
                <input
                  type="checkbox"
                  checked={row.exclusiveTaxableUse}
                  onChange={(e) =>
                    setAnnexE(index, { exclusiveTaxableUse: e.target.checked })
                  }
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[#376952]"
                />
                <span>
                  Used exclusively for taxable services (Section 15A(1)(f) requirement).
                </span>
              </label>
              {preview && (
                <p className="rounded-lg bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                  Installment{" "}
                  <span className="font-semibold text-foreground">
                    {preview.installmentNo} of 12
                  </span>
                  {" · "}This month&apos;s Row 3 credit:{" "}
                  <span className="font-semibold text-foreground">
                    {formatRupees(preview.thisMonthCredit)}
                  </span>
                  {" · "}Remaining balance:{" "}
                  <span className="font-medium text-foreground">
                    {formatRupees(preview.balanceRemaining)}
                  </span>
                </p>
              )}
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="gap-1.5 text-muted-foreground"
                onClick={() =>
                  onChange({
                    ...form,
                    annexEAssets: form.annexEAssets.filter((_, i) => i !== index),
                  })
                }
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove this asset
              </Button>
            </div>
          );
        })}
        {form.annexEAssets.length < MAX_SRB_ANNEX_ROWS && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-1.5"
            onClick={() =>
              onChange({
                ...form,
                annexEAssets: [
                  ...form.annexEAssets,
                  { ...EMPTY_ANNEX_E, docDate: minDate },
                ],
              })
            }
          >
            <Plus className="h-3.5 w-3.5" />
            Add a capital asset (Annex-E)
          </Button>
        )}
      </Section>

      {/* 3. Annex-C1 Collection Agents & Provider Credits (Row 14b) */}
      <Section
        title="Collection agent & aggregator tax (Annex-C1 · Row 14b)"
        description="For food delivery platforms / aggregators / banks collecting SST under Collection Agent Rules (Table-I Row 14b) or service providers claiming Table-II credit."
      >
        {form.annexC1Collections.length === 0 && (
          <p className="text-sm text-muted-foreground">No Annex-C1 collection entries added.</p>
        )}
        {form.annexC1Collections.map((row, index) => {
          const grossPaisa = toPaisa(row.grossValue) ?? 0;
          const expected =
            grossPaisa > 0 && row.docDate
              ? computeCollectionAgentTax({
                  scheme: row.scheme as SrbCollectionScheme,
                  grossValuePaisa: grossPaisa,
                  asOf: row.docDate,
                  digitalPayment: true,
                  cpc: row.cpc,
                })
              : null;
          return (
            <div key={index} className="space-y-3 rounded-xl border bg-card p-3.5">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block space-y-1 text-sm font-medium text-foreground">
                  <span>Your role</span>
                  <select
                    className={inputClass}
                    value={row.role}
                    onChange={(e) => setAnnexC1(index, { role: e.target.value })}
                  >
                    <option value="COLLECTION_AGENT">
                      Table-I: Collection agent (report in Row 14b)
                    </option>
                    <option value="PROVIDER_CREDIT">
                      Table-II: Service provider claiming agent-collected credit
                    </option>
                  </select>
                </label>
                <label className="block space-y-1 text-sm font-medium text-foreground">
                  <span>Collection scheme</span>
                  <select
                    className={inputClass}
                    value={row.scheme}
                    onChange={(e) => setAnnexC1(index, { scheme: e.target.value })}
                  >
                    <option value="FOOD_DELIVERY_REGISTERED">
                      Registered food delivery aggregator (50% of 8% digital / 15% cash SST)
                    </option>
                    <option value="FOOD_DELIVERY_UNREGISTERED">
                      Unregistered restaurant deduction (1% gross from 1 Jul 2026)
                    </option>
                    <option value="BANK_REMITTANCE_NON_RESIDENT">
                      Bank foreign remittance (IT 3% / Ads 15% / Research 15%)
                    </option>
                    <option value="CUSTOM">Other collection agent entry</option>
                  </select>
                </label>
                <label className="block space-y-1 text-sm font-medium text-foreground">
                  <span>
                    Counterparty NTN / CNIC
                    <ReqMark />
                  </span>
                  <input
                    className={cn(
                      inputClass,
                      showRequiredErrors &&
                        !row.counterpartyNtn.trim() &&
                        "border-destructive",
                    )}
                    value={row.counterpartyNtn}
                    maxLength={20}
                    onChange={(e) => setAnnexC1(index, { counterpartyNtn: e.target.value })}
                  />
                </label>
                <label className="block space-y-1 text-sm font-medium text-foreground">
                  <span>
                    Counterparty name
                    <ReqMark />
                  </span>
                  <input
                    className={cn(
                      inputClass,
                      showRequiredErrors &&
                        !row.counterpartyName.trim() &&
                        "border-destructive",
                    )}
                    value={row.counterpartyName}
                    maxLength={120}
                    onChange={(e) =>
                      setAnnexC1(index, { counterpartyName: e.target.value })
                    }
                  />
                </label>
                <label className="block space-y-1 text-sm font-medium text-foreground">
                  <span>
                    Service CPC code
                    <ReqMark />
                  </span>
                  <input
                    className={cn(
                      inputClass,
                      showRequiredErrors && !row.cpc.trim() && "border-destructive",
                    )}
                    value={row.cpc}
                    maxLength={10}
                    onChange={(e) => setAnnexC1(index, { cpc: e.target.value })}
                  />
                </label>
                <label className="block space-y-1 text-sm font-medium text-foreground">
                  <span>
                    Document / settlement no
                    <ReqMark />
                  </span>
                  <input
                    className={cn(
                      inputClass,
                      showRequiredErrors && !row.docNo.trim() && "border-destructive",
                    )}
                    value={row.docNo}
                    maxLength={40}
                    onChange={(e) => setAnnexC1(index, { docNo: e.target.value })}
                  />
                </label>
                <label className="block space-y-1 text-sm font-medium text-foreground">
                  <span>
                    Document date
                    <ReqMark />
                  </span>
                  <input
                    type="date"
                    className={cn(
                      inputClass,
                      showRequiredErrors && !row.docDate.trim() && "border-destructive",
                    )}
                    value={row.docDate}
                    min={minDate}
                    max={asOf}
                    onChange={(e) => setAnnexC1(index, { docDate: e.target.value })}
                  />
                </label>
                <label className="block space-y-1 text-sm font-medium text-foreground">
                  <span>
                    Gross transaction value (Rs)
                    <ReqMark />
                  </span>
                  <input
                    className={cn(
                      inputClass,
                      showRequiredErrors && !row.grossValue.trim() && "border-destructive",
                    )}
                    inputMode="decimal"
                    value={row.grossValue}
                    placeholder="0.00"
                    onChange={(e) => setAnnexC1(index, { grossValue: e.target.value })}
                  />
                </label>
                <label className="block space-y-1 text-sm font-medium text-foreground sm:col-span-2">
                  <span>
                    Tax collected / deducted (Rs)
                    <ReqMark />
                  </span>
                  <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                    <input
                      className={cn(
                        inputClass,
                        "min-w-0 flex-1",
                        showRequiredErrors &&
                          !row.taxCollected.trim() &&
                          "border-destructive",
                      )}
                      inputMode="decimal"
                      value={row.taxCollected}
                      placeholder="0.00"
                      onChange={(e) => setAnnexC1(index, { taxCollected: e.target.value })}
                    />
                    {expected && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="shrink-0"
                        onClick={() =>
                          setAnnexC1(index, {
                            baseTaxRatePercent: String(expected.baseTaxRatePercent),
                            collectionRatePercent: String(expected.collectionRatePercent),
                            taxCollected: (expected.taxCollectedPaisa / 100).toFixed(2),
                          })
                        }
                      >
                        Use {formatRupees(expected.taxCollectedPaisa)}
                      </Button>
                    )}
                  </div>
                </label>
              </div>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="gap-1.5 text-muted-foreground"
                onClick={() =>
                  onChange({
                    ...form,
                    annexC1Collections: form.annexC1Collections.filter(
                      (_, i) => i !== index,
                    ),
                  })
                }
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove this entry
              </Button>
            </div>
          );
        })}
        {form.annexC1Collections.length < MAX_SRB_ANNEX_ROWS && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-1.5"
            onClick={() =>
              onChange({
                ...form,
                annexC1Collections: [
                  ...form.annexC1Collections,
                  { ...EMPTY_ANNEX_C1, docDate: minDate },
                ],
              })
            }
          >
            <Plus className="h-3.5 w-3.5" />
            Add an Annex-C1 collection
          </Button>
        )}
      </Section>

      {/* 4. E-Filed Option Forms (Forms B-S) */}
      <Section
        title="E-filed statutory Option Forms (Second Schedule Part II)"
        description="Reduced rates in Part II (IT/software 3%, call centres 3%, RMC 8%, road transport 8%, IP 8%, beauty/gym 5% POS) require e-filing the matching Option Form on e.srb.gos.pk within 21 days of FY start (or 14 days before commencement), witnessed by 2 witnesses."
      >
        <div className="grid gap-2.5 sm:grid-cols-2">
          {SRB_OPTION_FORMS.filter(
            (opt) => !opt.effectiveTo || opt.effectiveTo >= asOf,
          ).map((opt) => {
            const checked = form.optionElections.includes(opt.formCode);
            return (
              <label
                key={opt.formCode}
                className="flex items-start gap-2.5 rounded-xl border bg-card p-3 text-sm text-foreground"
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleOption(opt.formCode)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[#376952]"
                />
                <span>
                  <span className="font-semibold">{opt.label}</span>
                  <span className="block text-xs text-muted-foreground">
                    {opt.rateDescription}. {opt.deadlineRule}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </Section>

      {/* 5. Place of Provision Rules 2023 (Rules 8, 9 & 10) */}
      <Section
        title="Inter-province Place of Provision splits (Rules 8, 9 & 10)"
        description="Inter-province road/pipeline goods transport (CPC 6511 / 6513) or electric power transmission (CPC 69111 / 86311) by a company splits 50% origin / 50% destination. Out-of-Sindh shares feed into Rule 22 input tax apportionment automatically."
      >
        {form.interProvinceSplits.length === 0 && (
          <p className="text-sm text-muted-foreground">No inter-province splits added.</p>
        )}
        {form.interProvinceSplits.map((row, index) => {
          const totalValuePaisa = toPaisa(row.totalValue) ?? 0;
          const totalInputPaisa = toPaisa(row.totalInputTax) ?? 0;
          const preview =
            totalValuePaisa > 0
              ? computeInterProvinceSplit({
                  cpc: row.cpc,
                  originProvince: row.originProvince as SrbProvinceCode,
                  destinationProvince: row.destinationProvince as SrbProvinceCode,
                  isCompany: row.isCompany,
                  totalValuePaisa,
                  totalInputTaxPaisa: totalInputPaisa,
                })
              : null;
          const splitEligible = isInterProvinceSplitCpc(row.cpc);
          return (
            <div key={index} className="space-y-3 rounded-xl border bg-card p-3.5">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block space-y-1 text-sm font-medium text-foreground">
                  <span>
                    Service CPC code
                    <ReqMark />
                  </span>
                  <input
                    className={cn(
                      inputClass,
                      showRequiredErrors && !row.cpc.trim() && "border-destructive",
                    )}
                    value={row.cpc}
                    maxLength={10}
                    onChange={(e) => setSplit(index, { cpc: e.target.value })}
                  />
                  {!splitEligible && row.cpc.trim() !== "" && (
                    <span className="block text-xs font-normal text-amber-700">
                      Rules 8 &amp; 9 specifically cover road/pipeline transport (6511/6513) and electric power transmission (69111/86311).
                    </span>
                  )}
                </label>
                <label className="block space-y-1 text-sm font-medium text-foreground">
                  <span>
                    Route / contract description
                    <ReqMark />
                  </span>
                  <input
                    className={cn(
                      inputClass,
                      showRequiredErrors && !row.description.trim() && "border-destructive",
                    )}
                    value={row.description}
                    maxLength={120}
                    placeholder="Karachi to Lahore freight"
                    onChange={(e) => setSplit(index, { description: e.target.value })}
                  />
                </label>
                <label className="block space-y-1 text-sm font-medium text-foreground">
                  <span>Origin province</span>
                  <select
                    className={inputClass}
                    value={row.originProvince}
                    onChange={(e) =>
                      setSplit(index, { originProvince: e.target.value })
                    }
                  >
                    {SRB_PROVINCE_LABELS.map((item) => (
                      <option key={item.code} value={item.code}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1 text-sm font-medium text-foreground">
                  <span>Destination province</span>
                  <select
                    className={inputClass}
                    value={row.destinationProvince}
                    onChange={(e) =>
                      setSplit(index, { destinationProvince: e.target.value })
                    }
                  >
                    {SRB_PROVINCE_LABELS.map((item) => (
                      <option key={item.code} value={item.code}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1 text-sm font-medium text-foreground">
                  <span>
                    Total contract value (Rs)
                    <ReqMark />
                  </span>
                  <input
                    className={cn(
                      inputClass,
                      showRequiredErrors && !row.totalValue.trim() && "border-destructive",
                    )}
                    inputMode="decimal"
                    value={row.totalValue}
                    placeholder="0.00"
                    onChange={(e) => setSplit(index, { totalValue: e.target.value })}
                  />
                </label>
                <label className="flex items-center gap-2.5 self-end pb-2 text-sm text-foreground">
                  <input
                    type="checkbox"
                    checked={row.isCompany}
                    onChange={(e) => setSplit(index, { isCompany: e.target.checked })}
                    className="h-4 w-4 shrink-0 accent-[#376952]"
                  />
                  <span>Service provider is a company (50/50 split)</span>
                </label>
              </div>
              {preview && (
                <p className="rounded-lg bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                  Sindh taxable share ({preview.sindhSharePercent}%):{" "}
                  <span className="font-semibold text-foreground">
                    {formatRupees(preview.sindhValuePaisa)}
                  </span>
                  {" · "}Out-of-Sindh (Rule 10):{" "}
                  <span className="font-semibold text-foreground">
                    {formatRupees(preview.outOfSindhValuePaisa)}
                  </span>
                  {" — "}
                  {preview.explanation}
                </p>
              )}
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="gap-1.5 text-muted-foreground"
                onClick={() =>
                  onChange({
                    ...form,
                    interProvinceSplits: form.interProvinceSplits.filter(
                      (_, i) => i !== index,
                    ),
                  })
                }
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove this split
              </Button>
            </div>
          );
        })}
        {form.interProvinceSplits.length < MAX_SRB_ANNEX_ROWS && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-1.5"
            onClick={() =>
              onChange({
                ...form,
                interProvinceSplits: [...form.interProvinceSplits, { ...EMPTY_SPLIT }],
              })
            }
          >
            <Plus className="h-3.5 w-3.5" />
            Add an inter-province split
          </Button>
        )}
      </Section>

      {/* 6. SRB OIB POS Integration Rules 2022 */}
      <Section
        title="SRB Point-of-Sale (OIB POS Rules 2022)"
        description="Applicable to restaurants, beauty parlours, fitness centres, clinics, and hotels integrated with SRB POS (SRB-3-4/25/2026: Re 1 service fee per POS invoice)."
      >
        <div className="space-y-3 rounded-xl border bg-card p-3.5">
          <label className="flex items-start gap-3 text-sm text-foreground">
            <input
              type="checkbox"
              checked={form.posIntegrated}
              onChange={(e) =>
                onChange({
                  ...form,
                  posIntegrated: e.target.checked,
                  posInvoiceCount: e.target.checked ? form.posInvoiceCount : "",
                })
              }
              className="mt-0.5 h-4 w-4 shrink-0 accent-[#376952]"
            />
            <span>
              Business is integrated with SRB Point-of-Sale (OIB Rules 2022).
            </span>
          </label>
          {form.posIntegrated && (
            <label className="block space-y-1 text-sm font-medium text-foreground">
              <span>Number of POS invoices issued this month</span>
              <input
                className={inputClass}
                inputMode="numeric"
                value={form.posInvoiceCount}
                placeholder="0"
                onChange={(e) => onChange({ ...form, posInvoiceCount: e.target.value })}
              />
              <span className="block text-xs font-normal text-muted-foreground">
                POS service fee (Rule 5): Re 1 per invoice. Must use an Active ATL Sindh-registered POS vendor.
              </span>
            </label>
          )}
        </div>
      </Section>
    </div>
  );
}
