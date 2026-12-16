"use client";

import { useEffect, useState } from "react";
import { ChevronDown, ChevronRight, Plus, Trash2 } from "lucide-react";

import { StepHeading } from "@/components/tax/wizard-ui";
import { Button } from "@/components/ui/button";
import {
  computeEleventhScheduleWithholding,
  ELEVENTH_SCHEDULE_CATEGORIES,
  parseAtlStatusList,
  type EleventhScheduleCategory,
} from "@/lib/sales-tax/compliance";
import { isValidIso } from "@/lib/sales-tax/dates";
import { parseFbrDigitalInvoicesJson } from "@/lib/sales-tax/einvoice";
import {
  ADJUSTMENT_FIELDS,
  FIRST_DATA_ROW,
  getSection8BCapMode,
  MAX_ANNEX_H_ROWS,
  MAX_EXPORT_ROWS,
  MAX_IMPORT_ROWS,
  type AnnexHFormRow,
  type AtlRegistryForm,
  type DigitalInvoicingForm,
  type ExportForm,
  type ExtraTaxFedForm,
  type FiguresForm,
  type FurtherTaxExemptionForm,
  type ImportForm,
  type NonAdjustableFormRow,
  type Sro2271Form,
  type StwhForm,
} from "@/lib/sales-tax/figures";
import { formatRupees, toPaisa } from "@/lib/sales-tax/money";
import type { NonAdjustableClause, SectionEightBCapMode } from "@/lib/sales-tax/types";
import { cn } from "@/lib/utils";

const inputClass =
  "h-11 w-full rounded-lg border bg-background px-3 text-sm outline-none transition-colors placeholder:text-muted-foreground/60 focus:border-amanah focus:ring-2 focus:ring-amanah/20";

const EMPTY_IMPORT: ImportForm = {
  gdNo: "",
  gdDate: "",
  taxableValue: "",
  salesTaxPaid: "",
  valueAdditionTaxPaid: "",
  importerType: "manufacturer",
  isCapitalGoods: false,
};

const EMPTY_EXPORT: ExportForm = {
  documentNo: "",
  documentDate: "",
  valueExclTax: "",
};

const EMPTY_SRO_2271: Sro2271Form = {
  steelMelterInput1a: "",
  balanceDisallowed7c: "",
  eighthSchSpecial10a: "",
  bricksFixedTax12: "",
  extraTaxSro1222_23b: "",
  steelMelterOutput23c: "",
  climateSupportLevy34a: "",
  nevAdoptionLevy34b: "",
  posServiceFee35a: "",
  refundBankIban: "",
};

const EMPTY_ANNEX_H: AnnexHFormRow = {
  hsCode: "",
  description: "",
  uom: "Units",
  openingQty: "",
  openingValue: "",
  openingTax: "",
  purchasedQty: "",
  purchasedValue: "",
  purchasedTax: "",
  consumedLocalQty: "",
  consumedLocalValue: "",
  consumedLocalTax: "",
  consumedExportQty: "",
  consumedExportValue: "",
  consumedExportTax: "",
};

const SRO_2271_NUMERIC_FIELDS: Array<{
  key: Exclude<keyof Sro2271Form, "refundBankIban">;
  sr: string;
  label: string;
  hint: string;
}> = [
  {
    key: "steelMelterInput1a",
    sr: "1a",
    label: "Additional ST input on electricity (Steel Melters & Re-Rollers)",
    hint: "IRIS code 100117; added to Line 5 input tax.",
  },
  {
    key: "balanceDisallowed7c",
    sr: "7c",
    label: "Balance of earlier disallowed credit through row 7a",
    hint: "IRIS code 100113.",
  },
  {
    key: "eighthSchSpecial10a",
    sr: "10a",
    label: "Eighth Schedule Table-I Sr. 78, 81 & 82 local supply tax",
    hint: "IRIS code 100006; added to Line 32 net payable.",
  },
  {
    key: "bricksFixedTax12",
    sr: "12",
    label: "Supply of bricks (fixed rates)",
    hint: "IRIS code 100227; Tenth Schedule fixed tax added to Line 32.",
  },
  {
    key: "extraTaxSro1222_23b",
    sr: "23b",
    label: "Extra tax under S.R.O. 1222(I)/2021 (Electricity & Gas)",
    hint: "IRIS code 100222; added to Line 32.",
  },
  {
    key: "steelMelterOutput23c",
    sr: "23c",
    label: "Additional ST output on electricity (Steel Melters & Re-Rollers)",
    hint: "IRIS code 100229; added to Line 32.",
  },
  {
    key: "climateSupportLevy34a",
    sr: "34a",
    label: "Climate Support Levy (Annex-L)",
    hint: "IRIS code 100417; payable under head C03924.",
  },
  {
    key: "nevAdoptionLevy34b",
    sr: "34b",
    label: "NEV Adoption Levy",
    hint: "IRIS code 100418; payable under head C0350D.",
  },
  {
    key: "posServiceFee35a",
    sr: "35a",
    label: "POS Service Fee at Re. 1 per invoice (S.R.O. 1006(I)/2021)",
    hint: "IRIS code 100402; deposited separately in IRS Common Pool Fund.",
  },
];

const EMPTY_EXTRA_FED: ExtraTaxFedForm = {
  allowExtraTax: false,
  extraTax21: "",
  allowFedInStMode: false,
  fedSalesTaxMode14: "",
  fedSuppliesTax14a: "",
  fedVatMode14b: "",
  fedPayable18: "",
  fedInput19: "",
  fedBalance20: "",
  fedPayable33: "",
};

const EMPTY_NON_ADJ_ROW: NonAdjustableFormRow = {
  clause: "8(1)(a)",
  description: "",
  sourceRow: "",
  tax: "",
};

const NON_ADJ_CLAUSES: Array<{ value: NonAdjustableClause; label: string }> = [
  { value: "8(1)(a)", label: "8(1)(a) — Not used for taxable supplies" },
  { value: "8(1)(h)", label: "8(1)(h) — Building / construction materials" },
  { value: "8(1)(i)", label: "8(1)(i) — Vehicles (non-leasing / non-transport)" },
  { value: "8(1)(j)", label: "8(1)(j) — Food, beverages & entertainment" },
  { value: "8(1)(m)", label: "8(1)(m) — Unverified / non-adjustable inputs" },
  { value: "8(1)(other)", label: "8(1) — Other disallowed input tax" },
];

function parseNumericPreview(raw: string): number {
  const cleaned = raw.replace(/,/g, "").trim();
  if (!cleaned) return 0;
  const n = Number(cleaned);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

const COMMON_ADJUSTMENT_KEYS = new Set<keyof FiguresForm["adjustments"]>([
  "creditBroughtForward",
  "taxPaidPreviousReturn36",
]);

function isInvalidAmount(raw: string): boolean {
  if (!raw.trim()) return false;
  const paisa = toPaisa(raw);
  return paisa === null || paisa < 0;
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
        {description && (
          <p className="text-xs text-muted-foreground">{description}</p>
        )}
      </div>
      {children}
    </section>
  );
}

export function FiguresStep({
  stepNumber,
  form,
  onChange,
  showRequiredErrors = false,
}: {
  stepNumber: number;
  form: FiguresForm;
  onChange: (next: FiguresForm) => void;
  showRequiredErrors?: boolean;
}) {
  const hasSroValues = Boolean(
    form.sro2271 &&
      Object.values(form.sro2271).some((v) => typeof v === "string" && v.trim() !== ""),
  );
  const hasPhase4Values = Boolean(
    form.stwh?.withheldByBuyers16?.trim() ||
      form.stwh?.withheldAsAgent22?.trim() ||
      form.furtherTaxExemption?.exemptAll ||
      form.furtherTaxExemption?.exemptThirdSchedule ||
      form.furtherTaxExemption?.exemptRetailConsumers ||
      form.furtherTaxExemption?.exemptDocNosText?.trim() ||
      form.digitalInvoicing?.enabled ||
      form.digitalInvoicing?.irnText?.trim() ||
      form.atlRegistry?.rawText?.trim() ||
      form.atlRegistry?.autoApplyLine7a,
  );
  const refundPaisa = toPaisa(form.adjustments.refundClaimed29 || "0") ?? 0;
  const annexHRows = form.annexH ?? [];
  const hasPhase5Values = Boolean(
    form.extraTaxFed?.allowExtraTax ||
      form.extraTaxFed?.allowFedInStMode ||
      form.extraTaxFed?.extraTax21?.trim() ||
      form.extraTaxFed?.fedSalesTaxMode14?.trim() ||
      form.extraTaxFed?.fedSuppliesTax14a?.trim() ||
      form.extraTaxFed?.fedVatMode14b?.trim() ||
      form.extraTaxFed?.fedPayable18?.trim() ||
      form.extraTaxFed?.fedInput19?.trim() ||
      form.extraTaxFed?.fedBalance20?.trim() ||
      form.extraTaxFed?.fedPayable33?.trim() ||
      (form.nonAdjustablePurchases?.items.length ?? 0) > 0 ||
      form.nonAdjustablePurchases?.autoApplyLine6a,
  );
  const [showSro2271, setShowSro2271] = useState(hasSroValues);
  const [showPhase4, setShowPhase4] = useState(hasPhase4Values);
  const [showPhase5, setShowPhase5] = useState(hasPhase5Values);
  const [showAnnexH, setShowAnnexH] = useState(
    refundPaisa > 0 || annexHRows.length > 0,
  );
  const hasRareAdjustmentValues = ADJUSTMENT_FIELDS.some(
    (f) => !COMMON_ADJUSTMENT_KEYS.has(f.key) && form.adjustments[f.key].trim() !== "",
  );
  const hasRareAdjustmentError = ADJUSTMENT_FIELDS.some(
    (f) => !COMMON_ADJUSTMENT_KEYS.has(f.key) && isInvalidAmount(form.adjustments[f.key]),
  );
  const [showMoreAdjustments, setShowMoreAdjustments] = useState(
    hasRareAdjustmentValues || hasRareAdjustmentError,
  );
  const hasAnyAdvancedValues = Boolean(
    hasSroValues ||
      hasPhase4Values ||
      hasPhase5Values ||
      refundPaisa > 0 ||
      annexHRows.length > 0,
  );
  const [showAdvanced, setShowAdvanced] = useState(hasAnyAdvancedValues);
  const activeAdvancedCount = [
    hasSroValues,
    refundPaisa > 0 || annexHRows.length > 0,
    hasPhase4Values,
    hasPhase5Values,
  ].filter(Boolean).length;
  const [stwhCalcCategory, setStwhCalcCategory] =
    useState<EleventhScheduleCategory>("ecommerce_cod_or_digital");
  const [stwhCalcGross, setStwhCalcGross] = useState("");
  const [stwhCalcTax, setStwhCalcTax] = useState("");
  const [irnJsonPaste, setIrnJsonPaste] = useState("");
  const [irnJsonMessage, setIrnJsonMessage] = useState<string | null>(null);

  const hasInvalidCapitalRows =
    form.capitalGoodsRows.trim() !== "" &&
    form.capitalGoodsRows
      .split(/[,;\s]+/)
      .filter(Boolean)
      .some((part) => !/^\d{1,7}$/.test(part) || Number(part) < FIRST_DATA_ROW);

  const missingRefundIban =
    refundPaisa > 0 && !(form.sro2271?.refundBankIban ?? "").trim();
  const missingAtlEntries =
    Boolean(form.atlRegistry?.autoApplyLine7a) &&
    parseAtlStatusList(form.atlRegistry?.rawText ?? "").entries.length === 0;
  const missingNonAdjSetup =
    Boolean(form.nonAdjustablePurchases?.autoApplyLine6a) &&
    (form.nonAdjustablePurchases?.items ?? []).length === 0;
  const hasNonAdjRowError = (form.nonAdjustablePurchases?.items ?? []).some(
    (r) => !r.description.trim() || !r.tax.trim() || isInvalidAmount(r.tax),
  );
  const hasAnnexHRowError = annexHRows.some((r) => !r.description.trim());

  useEffect(() => {
    if (!showRequiredErrors) return;
    if (hasRareAdjustmentError) setShowMoreAdjustments(true);
    if (missingRefundIban) {
      setShowAdvanced(true);
      setShowSro2271(true);
    }
    if (missingAtlEntries) {
      setShowAdvanced(true);
      setShowPhase4(true);
    }
    if (missingNonAdjSetup || hasNonAdjRowError) {
      setShowAdvanced(true);
      setShowPhase5(true);
    }
    if (hasAnnexHRowError) {
      setShowAdvanced(true);
      setShowAnnexH(true);
    }
  }, [
    showRequiredErrors,
    hasRareAdjustmentError,
    missingRefundIban,
    missingAtlEntries,
    missingNonAdjSetup,
    hasNonAdjRowError,
    hasAnnexHRowError,
  ]);

  function setStwhField<K extends keyof StwhForm>(key: K, value: string) {
    onChange({
      ...form,
      stwh: {
        withheldByBuyers16: form.stwh?.withheldByBuyers16 ?? "",
        withheldAsAgent22: form.stwh?.withheldAsAgent22 ?? "",
        categoryNote: form.stwh?.categoryNote ?? "",
        [key]: value,
      },
    });
  }

  function setFurtherField<K extends keyof FurtherTaxExemptionForm>(
    key: K,
    value: FurtherTaxExemptionForm[K],
  ) {
    onChange({
      ...form,
      furtherTaxExemption: {
        exemptAll: form.furtherTaxExemption?.exemptAll ?? false,
        exemptThirdSchedule: form.furtherTaxExemption?.exemptThirdSchedule ?? false,
        exemptRetailConsumers: form.furtherTaxExemption?.exemptRetailConsumers ?? false,
        exemptDocNosText: form.furtherTaxExemption?.exemptDocNosText ?? "",
        [key]: value,
      },
    });
  }

  function setDigitalField<K extends keyof DigitalInvoicingForm>(
    key: K,
    value: DigitalInvoicingForm[K],
  ) {
    onChange({
      ...form,
      digitalInvoicing: {
        enabled: form.digitalInvoicing?.enabled ?? false,
        irnText: form.digitalInvoicing?.irnText ?? "",
        [key]: value,
      },
    });
  }

  function setAtlField<K extends keyof AtlRegistryForm>(
    key: K,
    value: AtlRegistryForm[K],
  ) {
    onChange({
      ...form,
      atlRegistry: {
        rawText: form.atlRegistry?.rawText ?? "",
        autoApplyLine7a: form.atlRegistry?.autoApplyLine7a ?? false,
        [key]: value,
      },
    });
  }

  function setExtraFedField<K extends keyof ExtraTaxFedForm>(
    key: K,
    value: ExtraTaxFedForm[K],
  ) {
    onChange({
      ...form,
      extraTaxFed: {
        ...EMPTY_EXTRA_FED,
        ...(form.extraTaxFed ?? {}),
        [key]: value,
      },
    });
  }

  const nonAdjItems = form.nonAdjustablePurchases?.items ?? [];
  function setNonAdjRow(index: number, patch: Partial<NonAdjustableFormRow>) {
    onChange({
      ...form,
      nonAdjustablePurchases: {
        autoApplyLine6a: form.nonAdjustablePurchases?.autoApplyLine6a ?? false,
        items: nonAdjItems.map((row, i) => (i === index ? { ...row, ...patch } : row)),
      },
    });
  }

  function setSroField<K extends keyof Sro2271Form>(key: K, value: string) {
    const base = { ...EMPTY_SRO_2271, ...(form.sro2271 ?? {}), [key]: value };
    onChange({ ...form, sro2271: base });
  }

  function setAnnexHRow(index: number, patch: Partial<AnnexHFormRow>) {
    onChange({
      ...form,
      annexH: annexHRows.map((row, i) =>
        i === index ? { ...row, ...patch } : row,
      ),
    });
  }

  function setImport(index: number, patch: Partial<ImportForm>) {
    onChange({
      ...form,
      imports: form.imports.map((row, i) =>
        i === index ? { ...row, ...patch } : row,
      ),
    });
  }
  function setExport(index: number, patch: Partial<ExportForm>) {
    onChange({
      ...form,
      exports: form.exports.map((row, i) =>
        i === index ? { ...row, ...patch } : row,
      ),
    });
  }

  const commonAdjustments = ADJUSTMENT_FIELDS.filter((f) =>
    COMMON_ADJUSTMENT_KEYS.has(f.key),
  );
  const rareAdjustments = ADJUSTMENT_FIELDS.filter(
    (f) => !COMMON_ADJUSTMENT_KEYS.has(f.key),
  );
  const activeRareCount = rareAdjustments.filter(
    (f) => form.adjustments[f.key].trim() !== "",
  ).length;

  const renderAdjustmentField = (field: (typeof ADJUSTMENT_FIELDS)[number]) => {
    const invalid = showRequiredErrors && isInvalidAmount(form.adjustments[field.key]);
    const displayLabel =
      field.key === "taxPaidPreviousReturn36"
        ? "Tax paid on earlier return"
        : field.label;
    return (
      <label
        key={field.key}
        className="grid gap-y-1.5 text-sm font-medium text-foreground sm:row-span-3 sm:grid-rows-subgrid"
      >
        <span className="sm:self-end">
          <span className="text-muted-foreground">Line {field.sr} · </span>
          {displayLabel}
        </span>
        <input
          value={form.adjustments[field.key]}
          onChange={(event) =>
            onChange({
              ...form,
              adjustments: {
                ...form.adjustments,
                [field.key]: event.target.value,
              },
            })
          }
          placeholder="0.00"
          inputMode="decimal"
          maxLength={20}
          aria-invalid={invalid}
          className={cn(inputClass, invalid && "border-destructive")}
        />
        <span className="block text-xs font-normal text-muted-foreground">
          {field.hint}
        </span>
      </label>
    );
  };

  const rareAdjustmentPairs: (typeof ADJUSTMENT_FIELDS)[] = [];
  for (let i = 0; i < rareAdjustments.length; i += 2) {
    rareAdjustmentPairs.push(rareAdjustments.slice(i, i + 2));
  }

  return (
    <div className="space-y-6">
      <StepHeading
        eyebrow={`Step ${stepNumber}`}
        title="Your figures"
        description="Your invoice files do not hold everything. Only fill in what applies to your business; leave the rest blank."
      />

      <Section
        title="Carried over and adjustment amounts"
        description="Amounts in rupees. Blank means zero."
      >
        <div className="grid grid-cols-1 gap-x-4 gap-y-4 sm:grid-cols-2 sm:gap-y-1.5">
          {commonAdjustments.map(renderAdjustmentField)}
        </div>
        <div className="rounded-xl border bg-card/60 px-3.5 py-2.5">
          <button
            type="button"
            onClick={() => setShowMoreAdjustments((v) => !v)}
            className="flex w-full items-center justify-between text-left text-xs font-medium text-foreground"
          >
            <span>
              {showMoreAdjustments
                ? "Hide other adjustment lines (6a, 7, 7a, 7b, 23, 29)"
                : `Show 6 other adjustment lines (6a, 7, 7a, 7b, 23, 29)${
                    activeRareCount > 0 ? ` · ${activeRareCount} filled` : ""
                  }`}
            </span>
            {showMoreAdjustments ? (
              <ChevronDown className="h-4 w-4 text-muted-foreground" />
            ) : (
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            )}
          </button>
          {showMoreAdjustments && (
            <div className="mt-3 space-y-4 border-t pt-3">
              {rareAdjustmentPairs.map((pair, pairIdx) => (
                <div
                  key={pairIdx}
                  className="grid grid-cols-1 gap-x-4 gap-y-4 sm:grid-cols-2 sm:gap-y-1.5"
                >
                  {pair.map(renderAdjustmentField)}
                </div>
              ))}
            </div>
          )}
        </div>
      </Section>

      <Section
        title="Input tax limit (section 8B)"
        description="Choose how the section 8B input tax adjustment limit applies to your business under S.R.O. 1190(I)/2019."
      >
        <div className="grid gap-3 sm:grid-cols-3">
          {(
            [
              {
                mode: "standard_90",
                title: "Standard 90% limit",
                hint: "Default under section 8B(1). Input tax is capped at 90% of output tax (fixed assets stay outside the cap).",
              },
              {
                mode: "table2_95",
                title: "95% limit (Table II)",
                hint: "Qualifying sectors under Table II of S.R.O. 1190(I)/2019 — input tax capped at 95% of output tax.",
              },
              {
                mode: "excluded_100",
                title: "100% excluded",
                hint: "Commercial importers, >50% zero-rated exporters, or notified Table I excluded businesses.",
              },
            ] as { mode: SectionEightBCapMode; title: string; hint: string }[]
          ).map((option) => {
            const active = getSection8BCapMode(form) === option.mode;
            return (
              <button
                key={option.mode}
                type="button"
                onClick={() =>
                  onChange({
                    ...form,
                    section8BCapMode: option.mode,
                    excludedFrom8B: option.mode === "excluded_100",
                  })
                }
                className={cn(
                  "rounded-xl border-2 p-3.5 text-left text-sm transition-all duration-150",
                  active
                    ? "border-amanah bg-amanah/5 shadow-sm"
                    : "border-border bg-card hover:border-amanah/35",
                )}
              >
                <span className="block font-medium text-foreground">
                  {option.title}
                </span>
                <span className="mt-1 block text-xs text-muted-foreground">
                  {option.hint}
                </span>
              </button>
            );
          })}
        </div>

        <div className="rounded-xl border bg-card p-3.5 space-y-3">
          <label className="flex items-start gap-2.5 text-sm text-foreground">
            <input
              type="checkbox"
              checked={form.tier1NonPosDisallowance === true}
              onChange={(event) =>
                onChange({
                  ...form,
                  tier1NonPosDisallowance: event.target.checked,
                  ...(event.target.checked ? {} : { reversal6c: "" }),
                })
              }
              className="mt-0.5 h-4 w-4 accent-[#094b30]"
            />
            <span>
              <span className="font-medium">
                Tier-1 Retailer without POS integration (Section 8B(6) / Line 6b)
              </span>
              <span className="block text-xs text-muted-foreground">
                Disallows 60% of adjustable input tax automatically when a Tier-1
                retailer has not integrated with FBR&apos;s real-time POS system.
              </span>
            </span>
          </label>
          {form.tier1NonPosDisallowance === true && (
            <label className="block space-y-1.5 text-sm font-medium text-foreground pl-6">
              <span>
                <span className="text-muted-foreground">Line 6c · </span>
                Reversal of inadmissible input tax (STGO 1/2022)
              </span>
              <input
                value={form.reversal6c ?? ""}
                onChange={(event) =>
                  onChange({ ...form, reversal6c: event.target.value })
                }
                placeholder="0.00"
                inputMode="decimal"
                maxLength={20}
                aria-invalid={showRequiredErrors && isInvalidAmount(form.reversal6c ?? "")}
                className={cn(
                  inputClass,
                  showRequiredErrors &&
                    isInvalidAmount(form.reversal6c ?? "") &&
                    "border-destructive",
                )}
              />
              <span className="block text-xs font-normal text-muted-foreground">
                Only enter if part of your Line 6b disallowance is excluded under
                STGO 1/2022 para 2 (cannot exceed Line 6b).
              </span>
            </label>
          )}
        </div>
      </Section>

      <Section
        title="Fixed assets, imports & exports (optional)"
        description="Leave blank unless you bought machinery/fixed assets in your purchase rows or had customs imports or zero-rated exports this month."
      >
        <div className="space-y-4 rounded-xl border bg-card p-4">
          <div className="space-y-1.5">
            <label
              htmlFor="figures-capital-goods-rows"
              className="block text-sm font-medium text-foreground"
            >
              Fixed asset purchase rows
            </label>
            <input
              id="figures-capital-goods-rows"
              value={form.capitalGoodsRows}
              onChange={(event) =>
                onChange({ ...form, capitalGoodsRows: event.target.value })
              }
              placeholder="Row numbers from your purchases file, e.g. 7, 9"
              maxLength={200}
              aria-invalid={showRequiredErrors && hasInvalidCapitalRows}
              className={cn(
                inputClass,
                showRequiredErrors && hasInvalidCapitalRows && "border-destructive",
              )}
              aria-label="Fixed asset rows"
            />
            <p className="text-xs text-muted-foreground">
              Row numbers of machinery/fixed asset purchases (rows start at {FIRST_DATA_ROW}). Kept outside the 90% section 8B cap.
            </p>
          </div>

          <div className="grid gap-4 border-t pt-4 sm:grid-cols-2">
            <div className={cn("flex flex-col justify-between gap-2.5", form.imports.length > 0 && "sm:col-span-2")}>
              <div className="space-y-2.5">
                <div>
                  <h4 className="text-sm font-medium text-foreground">
                    Imports (customs GD)
                  </h4>
                  <p className="text-xs text-muted-foreground">
                    Goods imported this month so sales tax paid at customs is included.
                  </p>
                </div>
              {form.imports.map((row, index) => (
                <div
                  key={index}
                  className="space-y-3 rounded-xl border bg-background p-3.5"
                >
                  <div className="grid gap-3 sm:grid-cols-2">
                    <input
                      value={row.gdNo}
                      onChange={(event) =>
                        setImport(index, { gdNo: event.target.value })
                      }
                      placeholder="GD number *"
                      maxLength={40}
                      aria-required="true"
                      className={cn(inputClass, showRequiredErrors && !row.gdNo.trim() && "border-destructive")}
                      aria-label={`Import ${index + 1} GD number`}
                    />
                    <input
                      value={row.gdDate}
                      onChange={(event) =>
                        setImport(index, { gdDate: event.target.value })
                      }
                      placeholder="Date (2026-08-14), optional"
                      maxLength={10}
                      className={cn(
                        inputClass,
                        showRequiredErrors &&
                          row.gdDate.trim() !== "" &&
                          !isValidIso(row.gdDate.trim()) &&
                          "border-destructive",
                      )}
                      aria-label={`Import ${index + 1} date`}
                    />
                    <input
                      value={row.taxableValue}
                      onChange={(event) =>
                        setImport(index, { taxableValue: event.target.value })
                      }
                      placeholder="Value of goods (Rs) *"
                      inputMode="decimal"
                      maxLength={20}
                      aria-required="true"
                      className={cn(
                        inputClass,
                        showRequiredErrors &&
                          (!row.taxableValue.trim() || isInvalidAmount(row.taxableValue)) &&
                          "border-destructive",
                      )}
                      aria-label={`Import ${index + 1} value`}
                    />
                    <input
                      value={row.salesTaxPaid}
                      onChange={(event) =>
                        setImport(index, { salesTaxPaid: event.target.value })
                      }
                      placeholder="Sales tax paid (Rs) *"
                      inputMode="decimal"
                      maxLength={20}
                      aria-required="true"
                      className={cn(
                        inputClass,
                        showRequiredErrors &&
                          (!row.salesTaxPaid.trim() || isInvalidAmount(row.salesTaxPaid)) &&
                          "border-destructive",
                      )}
                      aria-label={`Import ${index + 1} sales tax paid`}
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 sm:items-center">
                    <select
                      value={row.importerType ?? "manufacturer"}
                      onChange={(event) => {
                        const nextType =
                          event.target.value === "commercial"
                            ? "commercial"
                            : "manufacturer";
                        setImport(index, {
                          importerType: nextType,
                          ...(nextType === "manufacturer"
                            ? { valueAdditionTaxPaid: "" }
                            : {}),
                        });
                      }}
                      aria-label={`Import ${index + 1} importer type`}
                      className={inputClass}
                    >
                      <option value="manufacturer">
                        Manufacturer / Exempt from 3% VAT
                      </option>
                      <option value="commercial">
                        Commercial Import (Twelfth Schedule 3% VAT)
                      </option>
                    </select>
                    {(row.importerType === "commercial" ||
                      (row.valueAdditionTaxPaid ?? "").trim() !== "") && (
                      <div className="flex gap-2">
                        <input
                          value={row.valueAdditionTaxPaid ?? ""}
                          onChange={(event) =>
                            setImport(index, {
                              valueAdditionTaxPaid: event.target.value,
                            })
                          }
                          placeholder={
                            row.importerType === "commercial"
                              ? "3% Value addition tax (Rs) *"
                              : "3% Value addition tax (Rs)"
                          }
                          inputMode="decimal"
                          maxLength={20}
                          aria-required={row.importerType === "commercial"}
                          className={cn(
                            inputClass,
                            showRequiredErrors &&
                              ((row.importerType === "commercial" &&
                                !(row.valueAdditionTaxPaid ?? "").trim()) ||
                                isInvalidAmount(row.valueAdditionTaxPaid ?? "")) &&
                              "border-destructive",
                          )}
                          aria-label={`Import ${index + 1} 3% value addition tax`}
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            const rawVal = Number(
                              row.taxableValue.replace(/,/g, "").trim(),
                            );
                            if (Number.isFinite(rawVal) && rawVal > 0) {
                              setImport(index, {
                                valueAdditionTaxPaid: (rawVal * 0.03).toFixed(2),
                              });
                            }
                          }}
                          className="h-11 shrink-0 text-xs"
                        >
                          Fill 3%
                        </Button>
                      </div>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <label className="flex items-center gap-2 text-sm text-foreground">
                      <input
                        type="checkbox"
                        checked={row.isCapitalGoods}
                        onChange={(event) =>
                          setImport(index, { isCapitalGoods: event.target.checked })
                        }
                        className="h-4 w-4 accent-[#094b30]"
                      />
                      These are fixed assets
                    </label>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        onChange({
                          ...form,
                          imports: form.imports.filter((_, i) => i !== index),
                        })
                      }
                      className="gap-1.5 text-xs text-muted-foreground"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove
                    </Button>
                  </div>
                </div>
              ))}
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={form.imports.length >= MAX_IMPORT_ROWS}
                onClick={() =>
                  onChange({
                    ...form,
                    imports: [...form.imports, { ...EMPTY_IMPORT }],
                  })
                }
                className="w-fit gap-1.5"
              >
                <Plus className="h-4 w-4" />
                Add an import
              </Button>
            </div>

            <div className={cn("flex flex-col justify-between gap-2.5", form.exports.length > 0 && "sm:col-span-2")}>
              <div className="space-y-2.5">
                <div>
                  <h4 className="text-sm font-medium text-foreground">
                    Exports (zero-rated)
                  </h4>
                  <p className="text-xs text-muted-foreground">
                    Goods exported this month (exports are zero-rated, value only).
                  </p>
                </div>
              {form.exports.map((row, index) => (
                <div
                  key={index}
                  className="space-y-3 rounded-xl border bg-background p-3.5"
                >
                  <div className="grid gap-3 sm:grid-cols-3">
                    <input
                      value={row.documentNo}
                      onChange={(event) =>
                        setExport(index, { documentNo: event.target.value })
                      }
                      placeholder="Document number *"
                      maxLength={40}
                      aria-required="true"
                      className={cn(inputClass, showRequiredErrors && !row.documentNo.trim() && "border-destructive")}
                      aria-label={`Export ${index + 1} document number`}
                    />
                    <input
                      value={row.documentDate}
                      onChange={(event) =>
                        setExport(index, { documentDate: event.target.value })
                      }
                      placeholder="Date (2026-08-14), optional"
                      maxLength={10}
                      className={cn(
                        inputClass,
                        showRequiredErrors &&
                          row.documentDate.trim() !== "" &&
                          !isValidIso(row.documentDate.trim()) &&
                          "border-destructive",
                      )}
                      aria-label={`Export ${index + 1} date`}
                    />
                    <input
                      value={row.valueExclTax}
                      onChange={(event) =>
                        setExport(index, { valueExclTax: event.target.value })
                      }
                      placeholder="Value (Rs) *"
                      inputMode="decimal"
                      maxLength={20}
                      aria-required="true"
                      className={cn(
                        inputClass,
                        showRequiredErrors &&
                          (!row.valueExclTax.trim() || isInvalidAmount(row.valueExclTax)) &&
                          "border-destructive",
                      )}
                      aria-label={`Export ${index + 1} value`}
                    />
                  </div>
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        onChange({
                          ...form,
                          exports: form.exports.filter((_, i) => i !== index),
                        })
                      }
                      className="gap-1.5 text-xs text-muted-foreground"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove
                    </Button>
                  </div>
                </div>
              ))}
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={form.exports.length >= MAX_EXPORT_ROWS}
                onClick={() =>
                  onChange({
                    ...form,
                    exports: [...form.exports, { ...EMPTY_EXPORT }],
                  })
                }
                className="w-fit gap-1.5"
              >
                <Plus className="h-4 w-4" />
                Add an export
              </Button>
            </div>
          </div>
        </div>
      </Section>

      <div className="rounded-xl border bg-card/50 p-4 space-y-4">
        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          className="flex w-full items-start justify-between gap-3 text-left"
        >
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold text-foreground">
                Advanced &amp; sector-specific schedules (optional)
              </h3>
              {activeAdvancedCount > 0 && (
                <span className="rounded-full bg-amanah/15 px-2 py-0.5 text-[11px] font-medium text-amanah">
                  {activeAdvancedCount} active
                </span>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Only for S.R.O. 2271 levies / Refund IBAN, FASTER Annex-H stock statement, Eleventh Schedule STWH, S.R.O. 648/709, ATL checks, Extra Tax, FED, or Section 8(1) exclusions.
            </p>
          </div>
          {showAdvanced ? (
            <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
          ) : (
            <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
          )}
        </button>

        {showAdvanced && (
          <div className="space-y-6 border-t pt-4">
      <Section
        title="S.R.O. 2271(I)/2026 specialized lines & levies (optional)"
        description="Only needed for Steel Melters, Brick Kilns, Electricity/Gas Extra Tax, Eighth Schedule Sr. 78/81/82, POS fee, Climate/NEV levies, or Refund Bank IBAN."
      >
        <div className="space-y-3 rounded-xl border bg-card p-3.5">
          <button
            type="button"
            onClick={() => setShowSro2271((v) => !v)}
            className="flex w-full items-center justify-between text-left text-sm font-medium text-foreground"
          >
            <span>
              {showSro2271
                ? "Hide S.R.O. 2271(I)/2026 optional lines"
                : "Show S.R.O. 2271(I)/2026 optional lines (1a, 7c, 10a, 12, 23b, 23c, 34a, 34b, 35a, 38)"}
            </span>
            {showSro2271 ? (
              <ChevronDown className="h-4 w-4 text-muted-foreground" />
            ) : (
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            )}
          </button>

          {showSro2271 && (
            <div className="space-y-3 pt-2 border-t">
              {SRO_2271_NUMERIC_FIELDS.map((field) => (
                <div
                  key={field.key}
                  className="grid gap-1.5 rounded-lg border bg-background p-3 sm:grid-cols-[1fr_11rem] sm:items-center"
                >
                  <div>
                    <label
                      htmlFor={`sro-${field.key}`}
                      className="text-sm font-medium text-foreground"
                    >
                      <span className="mr-1.5 text-muted-foreground">
                        Line {field.sr}.
                      </span>
                      {field.label}
                    </label>
                    <p className="text-xs text-muted-foreground">{field.hint}</p>
                  </div>
                  <input
                    id={`sro-${field.key}`}
                    value={form.sro2271?.[field.key] ?? ""}
                    onChange={(event) =>
                      setSroField(field.key, event.target.value)
                    }
                    placeholder="0.00"
                    inputMode="decimal"
                    maxLength={20}
                    className={cn(inputClass, "text-right tabular-nums")}
                  />
                </div>
              ))}
              <div
                className={cn(
                  "grid gap-1.5 rounded-lg border bg-background p-3 sm:grid-cols-[1fr_16rem] sm:items-center",
                  showRequiredErrors && missingRefundIban && "border-destructive",
                )}
              >
                <div>
                  <label
                    htmlFor="sro-refundBankIban"
                    className="text-sm font-medium text-foreground"
                  >
                    <span className="mr-1.5 text-muted-foreground">
                      Line 38.
                    </span>
                    Bank account IBAN for receipt of refund
                    {refundPaisa > 0 && (
                      <span className="ml-0.5 text-destructive" aria-hidden="true">
                        *
                      </span>
                    )}
                  </label>
                  <p className="text-xs text-muted-foreground">
                    IRIS code 100407; required when claiming a refund on Line 29.
                  </p>
                </div>
                <input
                  id="sro-refundBankIban"
                  value={form.sro2271?.refundBankIban ?? ""}
                  onChange={(event) =>
                    setSroField("refundBankIban", event.target.value)
                  }
                  placeholder="PK36SCBL0000001123456702"
                  maxLength={34}
                  aria-required={refundPaisa > 0}
                  className={cn(
                    inputClass,
                    "uppercase font-mono text-xs",
                    showRequiredErrors && missingRefundIban && "border-destructive",
                  )}
                />
              </div>
            </div>
          )}
        </div>
      </Section>

      {(refundPaisa > 0 || annexHRows.length > 0 || showAnnexH) ? (
        <Section
          title="Annex-H: Input Stock Statement (FASTER refund prep)"
          description="Required in IRIS when claiming a refund (Line 29 > 0). Tracks input goods/services only: Opening + Purchased - Consumed in Exports - Consumed in Local = Closing."
        >
          <div className="space-y-3 rounded-xl border bg-card p-3.5">
            <button
              type="button"
              onClick={() => setShowAnnexH((v) => !v)}
              className="flex w-full items-center justify-between text-left text-sm font-medium text-foreground"
            >
              <span>
                {showAnnexH
                  ? `Hide Annex-H input stock items (${annexHRows.length})`
                  : `Show Annex-H input stock items (${annexHRows.length})`}
              </span>
              {showAnnexH ? (
                <ChevronDown className="h-4 w-4 text-muted-foreground" />
              ) : (
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              )}
            </button>

            {showAnnexH && (
              <div className="space-y-3 pt-2 border-t">
                {annexHRows.map((row, index) => {
                  const closeQty =
                    parseNumericPreview(row.openingQty) +
                    parseNumericPreview(row.purchasedQty) -
                    parseNumericPreview(row.consumedLocalQty) -
                    parseNumericPreview(row.consumedExportQty);
                  const closeTaxPaisa =
                    (toPaisa(row.openingTax || "0") ?? 0) +
                    (toPaisa(row.purchasedTax || "0") ?? 0) -
                    (toPaisa(row.consumedLocalTax || "0") ?? 0) -
                    (toPaisa(row.consumedExportTax || "0") ?? 0);

                  return (
                    <div
                      key={index}
                      className="space-y-3 rounded-xl border bg-background p-3"
                    >
                      <div className="grid gap-2.5 sm:grid-cols-3">
                        <input
                          value={row.hsCode}
                          onChange={(e) =>
                            setAnnexHRow(index, { hsCode: e.target.value })
                          }
                          placeholder="HS Code (e.g. 5205.1100)"
                          maxLength={20}
                          className={inputClass}
                          aria-label={`Annex-H item ${index + 1} HS Code`}
                        />
                        <input
                          value={row.description}
                          onChange={(e) =>
                            setAnnexHRow(index, { description: e.target.value })
                          }
                          placeholder="Input item description *"
                          maxLength={80}
                          aria-required="true"
                          className={cn(
                            inputClass,
                            showRequiredErrors && !row.description.trim() && "border-destructive",
                          )}
                          aria-label={`Annex-H item ${index + 1} description`}
                        />
                        <input
                          value={row.uom}
                          onChange={(e) =>
                            setAnnexHRow(index, { uom: e.target.value })
                          }
                          placeholder="UoM (Kg, Units)"
                          maxLength={16}
                          className={inputClass}
                          aria-label={`Annex-H item ${index + 1} unit`}
                        />
                      </div>

                      <div className="grid gap-2 sm:grid-cols-4 text-xs">
                        <div className="space-y-1.5 rounded-lg border p-2">
                          <p className="font-medium text-muted-foreground">Opening Stock</p>
                          <input
                            value={row.openingQty}
                            onChange={(e) => setAnnexHRow(index, { openingQty: e.target.value })}
                            placeholder="Qty"
                            inputMode="decimal"
                            className={inputClass}
                          />
                          <input
                            value={row.openingValue}
                            onChange={(e) => setAnnexHRow(index, { openingValue: e.target.value })}
                            placeholder="Value (Rs)"
                            inputMode="decimal"
                            className={inputClass}
                          />
                          <input
                            value={row.openingTax}
                            onChange={(e) => setAnnexHRow(index, { openingTax: e.target.value })}
                            placeholder="Tax (Rs)"
                            inputMode="decimal"
                            className={inputClass}
                          />
                        </div>

                        <div className="space-y-1.5 rounded-lg border p-2">
                          <p className="font-medium text-muted-foreground">Purchased / Imported</p>
                          <input
                            value={row.purchasedQty}
                            onChange={(e) => setAnnexHRow(index, { purchasedQty: e.target.value })}
                            placeholder="Qty"
                            inputMode="decimal"
                            className={inputClass}
                          />
                          <input
                            value={row.purchasedValue}
                            onChange={(e) => setAnnexHRow(index, { purchasedValue: e.target.value })}
                            placeholder="Value (Rs)"
                            inputMode="decimal"
                            className={inputClass}
                          />
                          <input
                            value={row.purchasedTax}
                            onChange={(e) => setAnnexHRow(index, { purchasedTax: e.target.value })}
                            placeholder="Tax (Rs)"
                            inputMode="decimal"
                            className={inputClass}
                          />
                        </div>

                        <div className="space-y-1.5 rounded-lg border p-2">
                          <p className="font-medium text-muted-foreground">Consumed (Local)</p>
                          <input
                            value={row.consumedLocalQty}
                            onChange={(e) => setAnnexHRow(index, { consumedLocalQty: e.target.value })}
                            placeholder="Qty"
                            inputMode="decimal"
                            className={inputClass}
                          />
                          <input
                            value={row.consumedLocalValue}
                            onChange={(e) => setAnnexHRow(index, { consumedLocalValue: e.target.value })}
                            placeholder="Value (Rs)"
                            inputMode="decimal"
                            className={inputClass}
                          />
                          <input
                            value={row.consumedLocalTax}
                            onChange={(e) => setAnnexHRow(index, { consumedLocalTax: e.target.value })}
                            placeholder="Tax (Rs)"
                            inputMode="decimal"
                            className={inputClass}
                          />
                        </div>

                        <div className="space-y-1.5 rounded-lg border p-2">
                          <p className="font-medium text-muted-foreground">Consumed (Export / Zero)</p>
                          <input
                            value={row.consumedExportQty}
                            onChange={(e) => setAnnexHRow(index, { consumedExportQty: e.target.value })}
                            placeholder="Qty"
                            inputMode="decimal"
                            className={inputClass}
                          />
                          <input
                            value={row.consumedExportValue}
                            onChange={(e) => setAnnexHRow(index, { consumedExportValue: e.target.value })}
                            placeholder="Value (Rs)"
                            inputMode="decimal"
                            className={inputClass}
                          />
                          <input
                            value={row.consumedExportTax}
                            onChange={(e) => setAnnexHRow(index, { consumedExportTax: e.target.value })}
                            placeholder="Tax (Rs)"
                            inputMode="decimal"
                            className={inputClass}
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                        <span>
                          Closing Balance:{" "}
                          <strong className={closeQty < 0 || closeTaxPaisa < 0 ? "text-destructive" : "text-foreground"}>
                            {closeQty} {row.uom || "Units"} · Tax {formatRupees(closeTaxPaisa)}
                          </strong>
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            onChange({
                              ...form,
                              annexH: annexHRows.filter((_, i) => i !== index),
                            })
                          }
                          className="gap-1.5 text-xs text-muted-foreground"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Remove
                        </Button>
                      </div>
                    </div>
                  );
                })}

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={annexHRows.length >= MAX_ANNEX_H_ROWS}
                  onClick={() =>
                    onChange({
                      ...form,
                      annexH: [...annexHRows, { ...EMPTY_ANNEX_H }],
                    })
                  }
                  className="gap-1.5"
                >
                  <Plus className="h-4 w-4" />
                  Add Annex-H input item
                </Button>
              </div>
            )}
          </div>
        </Section>
      ) : (
        <div className="text-xs text-muted-foreground">
          <button
            type="button"
            onClick={() => setShowAnnexH(true)}
            className="underline underline-offset-4 hover:text-foreground"
          >
            Claiming a FASTER refund? Prepare Annex-H stock statement
          </button>
        </div>
      )}

      <Section
        title="Withholding (Eleventh Schedule), S.R.O. 648, Digital Invoicing & ATL checks (optional)"
        description="Configure Eleventh Schedule STWH additions (Lines 16/22), S.R.O. 648(I)/2013 Further Tax exemptions, S.R.O. 709 IRN verification, and offline ATL checks (Rule 12A -> Line 7a)."
      >
        <div className="space-y-3 rounded-xl border bg-card p-3.5">
          <button
            type="button"
            onClick={() => setShowPhase4((v) => !v)}
            className="flex w-full items-center justify-between text-left text-sm font-medium text-foreground"
          >
            <span>
              {showPhase4
                ? "Hide withholding, exemption, e-invoicing & ATL controls"
                : "Show Eleventh Schedule STWH, S.R.O. 648, S.R.O. 709 IRN & Offline ATL controls"}
            </span>
            {showPhase4 ? (
              <ChevronDown className="h-4 w-4 text-muted-foreground" />
            ) : (
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            )}
          </button>

          {showPhase4 && (
            <div className="space-y-5 pt-3 border-t text-xs">
              {/* 1. Eleventh Schedule STWH */}
              <div className="space-y-2.5 rounded-lg border bg-background p-3">
                <p className="text-sm font-medium text-foreground">
                  Eleventh Schedule Sales Tax Withholding (Lines 16 &amp; 22)
                </p>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <div>
                    <label className="block font-medium text-foreground mb-1">
                      Line 16 addition: ST withheld by buyers / e-commerce (Rs)
                    </label>
                    <input
                      value={form.stwh?.withheldByBuyers16 ?? ""}
                      onChange={(e) => setStwhField("withheldByBuyers16", e.target.value)}
                      placeholder="0.00"
                      inputMode="decimal"
                      className={cn(inputClass, "text-right tabular-nums")}
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-foreground mb-1">
                      Line 22 addition: ST withheld as agent (Rs)
                    </label>
                    <input
                      value={form.stwh?.withheldAsAgent22 ?? ""}
                      onChange={(e) => setStwhField("withheldAsAgent22", e.target.value)}
                      placeholder="0.00"
                      inputMode="decimal"
                      className={cn(inputClass, "text-right tabular-nums")}
                    />
                  </div>
                </div>
                <div className="grid gap-2 sm:grid-cols-[1.5fr_1fr_1fr_auto] items-end pt-1">
                  <div>
                    <label className="block text-muted-foreground mb-1">
                      Quick Eleventh Schedule rate calculator
                    </label>
                    <select
                      value={stwhCalcCategory}
                      onChange={(e) => setStwhCalcCategory(e.target.value as EleventhScheduleCategory)}
                      className={inputClass}
                    >
                      {ELEVENTH_SCHEDULE_CATEGORIES.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <input
                    value={stwhCalcGross}
                    onChange={(e) => setStwhCalcGross(e.target.value)}
                    placeholder="Gross value (Rs)"
                    inputMode="decimal"
                    className={inputClass}
                  />
                  <input
                    value={stwhCalcTax}
                    onChange={(e) => setStwhCalcTax(e.target.value)}
                    placeholder="Sales tax (Rs)"
                    inputMode="decimal"
                    className={inputClass}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-11"
                    onClick={() => {
                      const calc = computeEleventhScheduleWithholding({
                        category: stwhCalcCategory,
                        grossValuePaisa: toPaisa(stwhCalcGross) ?? 0,
                        salesTaxPaisa: toPaisa(stwhCalcTax) ?? 0,
                      });
                      const formatted = `${Math.floor(calc.withheldPaisa / 100)}.${String(calc.withheldPaisa % 100).padStart(2, "0")}`;
                      if (calc.targetLine === "16") {
                        setStwhField("withheldByBuyers16", formatted);
                      } else {
                        setStwhField("withheldAsAgent22", formatted);
                      }
                    }}
                  >
                    Apply to Line
                  </Button>
                </div>
              </div>

              {/* 2. Further Tax Exemptions (SRO 648) */}
              <div className="space-y-2 rounded-lg border bg-background p-3">
                <p className="text-sm font-medium text-foreground">
                  Further Tax exemptions (Section 3(1A) &amp; S.R.O. 648(I)/2013)
                </p>
                <div className="space-y-1.5 text-foreground">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={form.furtherTaxExemption?.exemptThirdSchedule ?? false}
                      onChange={(e) => setFurtherField("exemptThirdSchedule", e.target.checked)}
                      className="h-4 w-4 accent-[#094b30]"
                    />
                    Exempt Third Schedule printed retail goods from 4% Further Tax
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={form.furtherTaxExemption?.exemptRetailConsumers ?? false}
                      onChange={(e) => setFurtherField("exemptRetailConsumers", e.target.checked)}
                      className="h-4 w-4 accent-[#094b30]"
                    />
                    Exempt direct supplies to end Retail Consumers from 4% Further Tax
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={form.furtherTaxExemption?.exemptAll ?? false}
                      onChange={(e) => setFurtherField("exemptAll", e.target.checked)}
                      className="h-4 w-4 accent-[#094b30]"
                    />
                    Exempt all unregistered supplies (S.R.O. 648 specified goods: electricity, gas, sugar, fertilizer, petroleum)
                  </label>
                </div>
                <input
                  value={form.furtherTaxExemption?.exemptDocNosText ?? ""}
                  onChange={(e) => setFurtherField("exemptDocNosText", e.target.value)}
                  placeholder="Specific exempt invoice numbers (comma-separated, optional)"
                  className={inputClass}
                />
              </div>

              {/* 3. Digital Invoicing SRO 709 IRN */}
              <div className="space-y-2 rounded-lg border bg-background p-3">
                <p className="text-sm font-medium text-foreground">
                  FBR Digital Invoicing (S.R.O. 709(I)/2025 &amp; STGO 01/2026)
                </p>
                <label className="flex items-center gap-2 text-foreground">
                  <input
                    type="checkbox"
                    checked={form.digitalInvoicing?.enabled ?? false}
                    onChange={(e) => setDigitalField("enabled", e.target.checked)}
                    className="h-4 w-4 accent-[#094b30]"
                  />
                  Warn if any Annex-C sales invoice lacks an FBR IRN
                </label>
                <textarea
                  value={form.digitalInvoicing?.irnText ?? ""}
                  onChange={(e) => setDigitalField("irnText", e.target.value)}
                  rows={2}
                  placeholder="Optional Invoice No, IRN mapping (one per line, e.g. INV-101, FBR-IRN-9988)"
                  className="w-full rounded-lg border bg-card p-2 font-mono text-xs outline-none focus:border-amanah"
                />
                <div className="space-y-1.5">
                  <div className="flex gap-2">
                    <input
                      value={irnJsonPaste}
                      onChange={(e) => setIrnJsonPaste(e.target.value)}
                      placeholder="Paste PRAL e-invoice JSON here to import IRNs..."
                      className={inputClass}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-11 shrink-0"
                      onClick={() => {
                        const parsed = parseFbrDigitalInvoicesJson(irnJsonPaste);
                        if (parsed.ok === false) {
                          setIrnJsonMessage(parsed.error);
                          return;
                        }
                        const entries = Object.entries(parsed.irnByDocNo);
                        if (entries.length === 0) {
                          setIrnJsonMessage("JSON parsed, but no IRN fields were present.");
                          return;
                        }
                        const existing = (form.digitalInvoicing?.irnText ?? "").trim();
                        const added = entries.map(([doc, irn]) => `${doc}, ${irn}`).join("\n");
                        setDigitalField("irnText", existing ? `${existing}\n${added}` : added);
                        setIrnJsonMessage(`Imported ${entries.length} IRN mapping(s).`);
                      }}
                    >
                      Import IRNs
                    </Button>
                  </div>
                  {irnJsonMessage && (
                    <p className="text-muted-foreground">{irnJsonMessage}</p>
                  )}
                </div>
              </div>

              {/* 4. Offline ATL Verification */}
              <div className="space-y-2 rounded-lg border bg-background p-3">
                <p className="text-sm font-medium text-foreground">
                  Offline Active Taxpayer List (ATL) check (Rule 12A &amp; Section 8(1)(l) → Line 7a)
                </p>
                <p className="text-muted-foreground">
                  Paste supplier/buyer ATL statuses checked from FBR IRIS (`STRN/NTN, ACTIVE | INACTIVE | SUSPENDED[, Name]`).
                </p>
                <textarea
                  value={form.atlRegistry?.rawText ?? ""}
                  onChange={(e) => setAtlField("rawText", e.target.value)}
                  rows={3}
                  placeholder={"1234567890123, ACTIVE, ABC Supplies\n9988776655443, INACTIVE, Non-Filer Co"}
                  aria-required={form.atlRegistry?.autoApplyLine7a ?? false}
                  className={cn(
                    "w-full rounded-lg border bg-card p-2 font-mono text-xs outline-none focus:border-amanah",
                    showRequiredErrors && missingAtlEntries && "border-destructive",
                  )}
                />
                {(() => {
                  const parsed = parseAtlStatusList(form.atlRegistry?.rawText ?? "");
                  return parsed.entries.length > 0 ? (
                    <p className="text-muted-foreground">
                      Loaded {parsed.entries.length} ATL status entries (
                      {parsed.entries.filter((e) => e.status === "active").length} active,{" "}
                      {parsed.entries.filter((e) => e.status !== "active").length} inactive/suspended).
                    </p>
                  ) : null;
                })()}
                <label className="flex items-center gap-2 text-foreground">
                  <input
                    type="checkbox"
                    checked={form.atlRegistry?.autoApplyLine7a ?? false}
                    onChange={(e) => setAtlField("autoApplyLine7a", e.target.checked)}
                    className="h-4 w-4 accent-[#094b30]"
                  />
                  Automatically disallow input tax from inactive/suspended suppliers on Line 7a
                </label>
              </div>
            </div>
          )}
        </div>
      </Section>

      <Section
        title="Extra Tax (s.3(5)), FED in Sales Tax Mode & Section 8(1) Non-Adjustable Purchases (optional)"
        description="Enable only if you collect general Extra Tax (Line 21), file FED in Sales Tax Mode (Lines 14-20, 33), or want an itemized Section 8(1) non-adjustable input schedule feeding Line 6a."
      >
        <div className="space-y-3 rounded-xl border bg-card p-3.5">
          <button
            type="button"
            onClick={() => setShowPhase5((v) => !v)}
            className="flex w-full items-center justify-between text-left text-sm font-medium text-foreground"
          >
            <span>
              {showPhase5
                ? "Hide Extra Tax, FED in ST Mode & Section 8(1) Non-Adjustable schedule"
                : "Show Extra Tax (Line 21), FED in ST Mode (14-20, 33) & Non-Adjustable schedule (Line 6a)"}
            </span>
            {showPhase5 ? (
              <ChevronDown className="h-4 w-4 text-muted-foreground" />
            ) : (
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            )}
          </button>

          {showPhase5 && (
            <div className="space-y-4 border-t pt-3 text-xs">
              <div className="space-y-2.5 rounded-lg border bg-background p-3">
                <p className="text-sm font-medium text-foreground">
                  Extra Tax u/s 3(5) (Line 21) &amp; FED in Sales Tax Mode (Lines 14-20, 33)
                </p>
                <div className="space-y-1.5 text-foreground">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={form.extraTaxFed?.allowExtraTax ?? false}
                      onChange={(e) => setExtraFedField("allowExtraTax", e.target.checked)}
                      className="h-4 w-4 accent-[#094b30]"
                    />
                    Allow &ldquo;Extra Tax&rdquo; column in uploaded sales/purchase workbooks (feeds Line 21 / 100228)
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={form.extraTaxFed?.allowFedInStMode ?? false}
                      onChange={(e) => setExtraFedField("allowFedInStMode", e.target.checked)}
                      className="h-4 w-4 accent-[#094b30]"
                    />
                    Allow &ldquo;FED Charged&rdquo; column in uploaded purchase workbooks (feeds Line 19 / 100209)
                  </label>
                </div>
                <div className="grid gap-2.5 pt-1 sm:grid-cols-2">
                  {[
                    ["extraTax21", "Line 21 (100228) — Extra Tax u/s 3(5)"],
                    ["fedSalesTaxMode14", "Line 14 (100217) — Services under FED in ST Mode"],
                    ["fedSuppliesTax14a", "Line 14a (100218) — Supplies subject to FED in ST Mode"],
                    ["fedVatMode14b", "Line 14b (100219) — FED payable in VAT mode"],
                    ["fedPayable18", "Line 18 (100223) — FED in Sales Tax Mode"],
                    ["fedInput19", "Line 19 (100209) — FED input tax adjusted"],
                    ["fedBalance20", "Line 20 (100208) — Net FED in ST mode balance"],
                    ["fedPayable33", "Line 33 (100408) — Total FED payable (non-ST mode)"],
                  ].map(([k, label]) => (
                    <div key={k} className="space-y-1">
                      <label htmlFor={`p5-${k}`} className="text-muted-foreground">
                        {label}
                      </label>
                      <input
                        id={`p5-${k}`}
                        value={
                          String(
                            form.extraTaxFed?.[
                              k as Exclude<keyof ExtraTaxFedForm, "allowExtraTax" | "allowFedInStMode">
                            ] ?? "",
                          )
                        }
                        onChange={(e) =>
                          setExtraFedField(
                            k as Exclude<keyof ExtraTaxFedForm, "allowExtraTax" | "allowFedInStMode">,
                            e.target.value,
                          )
                        }
                        placeholder="0.00"
                        inputMode="decimal"
                        className={cn(inputClass, "text-right tabular-nums")}
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5 rounded-lg border bg-background p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium text-foreground">
                    Non-Adjustable Purchases Schedule (Section 8(1) → Line 6a)
                  </p>
                  <span className="rounded-full border bg-card px-2.5 py-0.5 text-[11px] font-medium tabular-nums">
                    Schedule total:{" "}
                    {formatRupees(
                      nonAdjItems.reduce(
                        (s, item) => s + (toPaisa(item.tax || "0") ?? 0),
                        0,
                      ),
                    )}
                  </span>
                </div>
                <p className="text-muted-foreground">
                  Itemize disallowed input tax on construction materials, non-commercial vehicles, entertainment, or non-taxable inputs under Section 8(1).
                </p>

                {nonAdjItems.map((row, idx) => (
                  <div
                    key={idx}
                    className="grid gap-2 rounded-lg border bg-card p-2.5 sm:grid-cols-[14rem_1fr_6rem_8rem_auto]"
                  >
                    <select
                      value={row.clause}
                      onChange={(e) =>
                        setNonAdjRow(idx, {
                          clause: e.target.value as NonAdjustableClause,
                        })
                      }
                      className={inputClass}
                      aria-label={`Non-adjustable item ${idx + 1} clause`}
                    >
                      {NON_ADJ_CLAUSES.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                    <input
                      value={row.description}
                      onChange={(e) => setNonAdjRow(idx, { description: e.target.value })}
                      placeholder="Description * (e.g. Staff canteen / renovation)"
                      maxLength={120}
                      aria-required="true"
                      className={cn(
                        inputClass,
                        showRequiredErrors && !row.description.trim() && "border-destructive",
                      )}
                    />
                    <input
                      value={row.sourceRow}
                      onChange={(e) => setNonAdjRow(idx, { sourceRow: e.target.value })}
                      placeholder="Row #"
                      inputMode="numeric"
                      className={cn(inputClass, "tabular-nums")}
                    />
                    <input
                      value={row.tax}
                      onChange={(e) => setNonAdjRow(idx, { tax: e.target.value })}
                      placeholder="Tax (Rs) *"
                      inputMode="decimal"
                      aria-required="true"
                      className={cn(
                        inputClass,
                        "text-right tabular-nums",
                        showRequiredErrors && !row.tax.trim() && "border-destructive",
                      )}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() =>
                        onChange({
                          ...form,
                          nonAdjustablePurchases: {
                            autoApplyLine6a:
                              form.nonAdjustablePurchases?.autoApplyLine6a ?? false,
                            items: nonAdjItems.filter((_, i) => i !== idx),
                          },
                        })
                      }
                      aria-label={`Remove non-adjustable item ${idx + 1}`}
                    >
                      <Trash2 className="h-4 w-4 text-muted-foreground" />
                    </Button>
                  </div>
                ))}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      onChange({
                        ...form,
                        nonAdjustablePurchases: {
                          autoApplyLine6a:
                            form.nonAdjustablePurchases?.autoApplyLine6a ?? true,
                          items: [...nonAdjItems, { ...EMPTY_NON_ADJ_ROW }],
                        },
                      })
                    }
                    className="gap-1.5"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Section 8(1) disallowed purchase
                  </Button>
                  <label className="flex items-center gap-2 text-foreground">
                    <input
                      type="checkbox"
                      checked={form.nonAdjustablePurchases?.autoApplyLine6a ?? false}
                      onChange={(e) =>
                        onChange({
                          ...form,
                          nonAdjustablePurchases: {
                            autoApplyLine6a: e.target.checked,
                            items: nonAdjItems,
                          },
                        })
                      }
                      className="h-4 w-4 accent-[#094b30]"
                    />
                    Add this schedule total automatically to Line 6a (100109)
                  </label>
                </div>
              </div>
            </div>
          )}
        </div>
      </Section>
          </div>
        )}
      </div>
    </div>
  );
}
