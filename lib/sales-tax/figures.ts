/**
 * The figures a sales tax return needs that are NOT in the invoice files:
 * the carried-over and adjustment lines, the section 8B answer, which
 * purchases are fixed assets, and the imports and exports of the month.
 *
 * The form holds text exactly as typed; validation turns it into paisa.
 * Nothing here guesses: a blank amount is zero, anything unreadable is an
 * error the user can read and fix.
 */

import { parseAtlStatusList } from "./compliance";
import { isValidIso } from "./dates";
import { toPaisa, type Paisa } from "./money";
import type {
  AnnexHRow,
  AtlCheckConfig,
  AtlRegistryEntry,
  DigitalInvoicingSro709Config,
  ExportRow,
  ExtraTaxFedConfig,
  FurtherTaxExemptionConfig,
  ImportRow,
  NonAdjustableClause,
  NonAdjustablePurchaseItem,
  NonAdjustablePurchasesConfig,
  ReturnAdjustments,
  SectionEightBCapMode,
  Sro2271LinesInput,
  StwhAdjustmentInput,
} from "./types";

export type AdjustmentKey = keyof ReturnAdjustments;

export const ADJUSTMENT_FIELDS: {
  key: AdjustmentKey;
  sr: string;
  label: string;
  hint: string;
}[] = [
  {
    key: "creditBroughtForward",
    sr: "6",
    label: "Credit brought forward",
    hint: "Line 30 of last month's return (credit carried to this month).",
  },
  {
    key: "inadmissible6a",
    sr: "6a",
    label: "Inadmissible input tax",
    hint: "Input tax you cannot claim, section 8(1)(m).",
  },
  {
    key: "nonCreditable7",
    sr: "7",
    label: "Non-creditable input tax",
    hint: "Input tax on purchases used for exempt supplies.",
  },
  {
    key: "inadmissible7a",
    sr: "7a",
    label: "Inadmissible credit",
    hint: "Credit IRIS or the law does not allow, section 7(2)(i).",
  },
  {
    key: "allowance7b",
    sr: "7b",
    label: "Allowance of input credit",
    hint: "An allowance added to your input tax, if you have one.",
  },
  {
    key: "arrears23",
    sr: "23",
    label: "Arrears",
    hint: "Tax from earlier months you are paying now.",
  },
  {
    key: "refundClaimed29",
    sr: "29",
    label: "Refund claimed",
    hint: "Only if you are claiming a refund of unadjusted credit.",
  },
  {
    key: "taxPaidPreviousReturn36",
    sr: "36",
    label: "Tax already paid on this month's earlier return",
    hint: "Only for a revised return: what you paid on the first one.",
  },
];

export interface ReturnFigures {
  adjustments: ReturnAdjustments;
  /** Sr. 24: the business is excluded from the section 8B input tax limit. */
  excludedFrom8B: boolean;
  /** Optional Section 8B cap mode: 90% standard, 95% Table II (SRO 1190), or 100% excluded. */
  section8BCapMode?: SectionEightBCapMode;
  /** Optional Section 8B(6): Tier-1 retailer failing POS integration (60% disallowance on Line 6b). */
  tier1NonPosDisallowance?: boolean;
  /** Optional Line 6c reversal/exclusion under STGO 1/2022 (when Tier-1 disallowance is enabled). */
  reversal6c?: Paisa;
  /** Row numbers of the purchases file that are fixed assets. */
  capitalGoodsRows: number[];
  imports: ImportRow[];
  exports: ExportRow[];
  /** Optional S.R.O. 2271(I)/2026 specialized STR-7 lines & levies (omitted when zero/empty). */
  sro2271?: Sro2271LinesInput;
  /** Optional Annex-H input goods/services stock rows for refund claims (Line 29 > 0). */
  annexH?: AnnexHRow[];
  /** Optional Eleventh Schedule Sales Tax Withholding (Lines 16 & 22). */
  stwh?: StwhAdjustmentInput;
  /** Optional S.R.O. 648(I)/2013 Further Tax exemptions. */
  furtherTaxExemption?: FurtherTaxExemptionConfig;
  /** Optional S.R.O. 709(I)/2025 Digital Invoicing IRN verification settings. */
  digitalInvoicing?: DigitalInvoicingSro709Config;
  /** Optional offline ATL verification registry (Rule 12A / Sec 8(1)(l) -> Line 7a). */
  atlRegistry?: AtlCheckConfig;
  /** Optional Phase 5 Extra Tax & FED in Sales Tax Mode settings. */
  extraTaxFed?: ExtraTaxFedConfig;
  /** Optional Section 8(1) Non-Adjustable Purchases schedule (Line 6a / 100109). */
  nonAdjustablePurchases?: NonAdjustablePurchasesConfig;
}

export interface ExtraTaxFedForm {
  allowExtraTax: boolean;
  extraTax21: string;
  allowFedInStMode: boolean;
  fedSalesTaxMode14: string;
  fedSuppliesTax14a: string;
  fedVatMode14b: string;
  fedPayable18: string;
  fedInput19: string;
  fedBalance20: string;
  fedPayable33: string;
}

export interface NonAdjustableFormRow {
  clause: NonAdjustableClause;
  description: string;
  sourceRow: string;
  tax: string;
}

export interface NonAdjustablePurchasesForm {
  items: NonAdjustableFormRow[];
  autoApplyLine6a: boolean;
}

export interface StwhForm {
  withheldByBuyers16: string;
  withheldAsAgent22: string;
  categoryNote: string;
}

export interface FurtherTaxExemptionForm {
  exemptAll: boolean;
  exemptThirdSchedule: boolean;
  exemptRetailConsumers: boolean;
  exemptDocNosText: string;
}

export interface DigitalInvoicingForm {
  enabled: boolean;
  irnText: string;
}

export interface AtlRegistryForm {
  rawText: string;
  autoApplyLine7a: boolean;
}

export interface Sro2271Form {
  steelMelterInput1a: string;
  balanceDisallowed7c: string;
  eighthSchSpecial10a: string;
  bricksFixedTax12: string;
  extraTaxSro1222_23b: string;
  steelMelterOutput23c: string;
  climateSupportLevy34a: string;
  nevAdoptionLevy34b: string;
  posServiceFee35a: string;
  refundBankIban: string;
}

export interface AnnexHFormRow {
  hsCode: string;
  description: string;
  uom: string;
  openingQty: string;
  openingValue: string;
  openingTax: string;
  purchasedQty: string;
  purchasedValue: string;
  purchasedTax: string;
  consumedLocalQty: string;
  consumedLocalValue: string;
  consumedLocalTax: string;
  consumedExportQty: string;
  consumedExportValue: string;
  consumedExportTax: string;
}

export interface AnnexHRowComputed extends AnnexHRow {
  closingQty: number;
  closingValuePaisa: Paisa;
  closingTaxPaisa: Paisa;
}

export interface AnnexHSummary {
  rows: AnnexHRowComputed[];
  totalOpeningTaxPaisa: Paisa;
  totalPurchasedTaxPaisa: Paisa;
  totalConsumedLocalTaxPaisa: Paisa;
  totalConsumedExportTaxPaisa: Paisa;
  totalClosingTaxPaisa: Paisa;
}

export function summarizeAnnexHRows(rows: AnnexHRow[]): AnnexHSummary {
  let totalOpeningTaxPaisa = 0;
  let totalPurchasedTaxPaisa = 0;
  let totalConsumedLocalTaxPaisa = 0;
  let totalConsumedExportTaxPaisa = 0;
  let totalClosingTaxPaisa = 0;

  const computed: AnnexHRowComputed[] = rows.map((row) => {
    const closingQty =
      row.openingQty +
      row.purchasedQty -
      row.consumedLocalQty -
      row.consumedExportQty;
    const closingValuePaisa =
      row.openingValuePaisa +
      row.purchasedValuePaisa -
      row.consumedLocalValuePaisa -
      row.consumedExportValuePaisa;
    const closingTaxPaisa =
      row.openingTaxPaisa +
      row.purchasedTaxPaisa -
      row.consumedLocalTaxPaisa -
      row.consumedExportTaxPaisa;

    totalOpeningTaxPaisa += row.openingTaxPaisa;
    totalPurchasedTaxPaisa += row.purchasedTaxPaisa;
    totalConsumedLocalTaxPaisa += row.consumedLocalTaxPaisa;
    totalConsumedExportTaxPaisa += row.consumedExportTaxPaisa;
    totalClosingTaxPaisa += closingTaxPaisa;

    return {
      ...row,
      closingQty,
      closingValuePaisa,
      closingTaxPaisa,
    };
  });

  return {
    rows: computed,
    totalOpeningTaxPaisa,
    totalPurchasedTaxPaisa,
    totalConsumedLocalTaxPaisa,
    totalConsumedExportTaxPaisa,
    totalClosingTaxPaisa,
  };
}

export function getSection8BCapMode(figures: {
  excludedFrom8B?: boolean;
  section8BCapMode?: SectionEightBCapMode;
}): SectionEightBCapMode {
  if (figures.excludedFrom8B || figures.section8BCapMode === "excluded_100") {
    return "excluded_100";
  }
  if (figures.section8BCapMode === "table2_95") {
    return "table2_95";
  }
  return "standard_90";
}

export interface ImportForm {
  gdNo: string;
  gdDate: string;
  taxableValue: string;
  salesTaxPaid: string;
  valueAdditionTaxPaid?: string;
  importerType?: "manufacturer" | "commercial";
  isCapitalGoods: boolean;
}

export interface ExportForm {
  documentNo: string;
  documentDate: string;
  valueExclTax: string;
}

export interface FiguresForm {
  adjustments: Record<AdjustmentKey, string>;
  excludedFrom8B: boolean;
  section8BCapMode?: SectionEightBCapMode;
  tier1NonPosDisallowance?: boolean;
  reversal6c?: string;
  /** Row numbers typed as text, for example "7, 9". */
  capitalGoodsRows: string;
  imports: ImportForm[];
  exports: ExportForm[];
  sro2271?: Sro2271Form;
  annexH?: AnnexHFormRow[];
  stwh?: StwhForm;
  furtherTaxExemption?: FurtherTaxExemptionForm;
  digitalInvoicing?: DigitalInvoicingForm;
  atlRegistry?: AtlRegistryForm;
  extraTaxFed?: ExtraTaxFedForm;
  nonAdjustablePurchases?: NonAdjustablePurchasesForm;
}

export const MAX_IMPORT_ROWS = 200;
export const MAX_EXPORT_ROWS = 200;
export const MAX_ANNEX_H_ROWS = 200;
export const MAX_CAPITAL_ROWS = 500;
/** The first data row of both official templates. */
export const FIRST_DATA_ROW = 6;
/** Rs 1,000,000,000,000 in paisa: far beyond any real monthly return. */
export const MAX_FIGURE_PAISA = 100_000_000_000_000;

export function emptyAdjustments(): ReturnAdjustments {
  return {
    creditBroughtForward: 0,
    inadmissible6a: 0,
    nonCreditable7: 0,
    inadmissible7a: 0,
    allowance7b: 0,
    arrears23: 0,
    refundClaimed29: 0,
    taxPaidPreviousReturn36: 0,
  };
}

export function emptyFigures(): ReturnFigures {
  return {
    adjustments: emptyAdjustments(),
    excludedFrom8B: false,
    capitalGoodsRows: [],
    imports: [],
    exports: [],
  };
}

/** Plain number text for an input box: 1234.5 becomes "1234.50"; zero is blank. */
export function paisaToInput(paisa: Paisa, keepZero = false): string {
  if (paisa === 0 && !keepZero) return "";
  const sign = paisa < 0 ? "-" : "";
  const absolute = Math.abs(paisa);
  return `${sign}${Math.floor(absolute / 100)}.${String(absolute % 100).padStart(2, "0")}`;
}

export function emptyFiguresForm(): FiguresForm {
  return figuresToForm(emptyFigures());
}

export function figuresToForm(figures: ReturnFigures): FiguresForm {
  const adjustments = {} as Record<AdjustmentKey, string>;
  for (const field of ADJUSTMENT_FIELDS) {
    adjustments[field.key] = paisaToInput(figures.adjustments[field.key]);
  }
  const capMode = getSection8BCapMode(figures);
  return {
    adjustments,
    excludedFrom8B: capMode === "excluded_100",
    ...(capMode === "table2_95" ? { section8BCapMode: "table2_95" as const } : {}),
    ...(figures.tier1NonPosDisallowance
      ? {
          tier1NonPosDisallowance: true,
          reversal6c: paisaToInput(figures.reversal6c ?? 0),
        }
      : {}),
    capitalGoodsRows: figures.capitalGoodsRows.join(", "),
    imports: figures.imports.map((row) => ({
      gdNo: row.gdNo,
      gdDate: row.gdDate ?? "",
      taxableValue: paisaToInput(row.taxableValue, true),
      salesTaxPaid: paisaToInput(row.salesTaxPaid, true),
      valueAdditionTaxPaid: paisaToInput(
        row.valueAdditionTaxPaid,
        row.valueAdditionTaxPaid > 0,
      ),
      importerType:
        row.importerType ??
        (row.valueAdditionTaxPaid > 0 ? "commercial" : "manufacturer"),
      isCapitalGoods: Boolean(row.isCapitalGoods),
    })),
    exports: figures.exports.map((row) => ({
      documentNo: row.documentNo,
      documentDate: row.documentDate ?? "",
      valueExclTax: paisaToInput(row.valueExclTax, true),
    })),
    ...(figures.sro2271
      ? {
          sro2271: {
            steelMelterInput1a: paisaToInput(figures.sro2271.steelMelterInput1a ?? 0),
            balanceDisallowed7c: paisaToInput(figures.sro2271.balanceDisallowed7c ?? 0),
            eighthSchSpecial10a: paisaToInput(figures.sro2271.eighthSchSpecial10a ?? 0),
            bricksFixedTax12: paisaToInput(figures.sro2271.bricksFixedTax12 ?? 0),
            extraTaxSro1222_23b: paisaToInput(figures.sro2271.extraTaxSro1222_23b ?? 0),
            steelMelterOutput23c: paisaToInput(figures.sro2271.steelMelterOutput23c ?? 0),
            climateSupportLevy34a: paisaToInput(figures.sro2271.climateSupportLevy34a ?? 0),
            nevAdoptionLevy34b: paisaToInput(figures.sro2271.nevAdoptionLevy34b ?? 0),
            posServiceFee35a: paisaToInput(figures.sro2271.posServiceFee35a ?? 0),
            refundBankIban: figures.sro2271.refundBankIban ?? "",
          },
        }
      : {}),
    ...(figures.annexH && figures.annexH.length > 0
      ? {
          annexH: figures.annexH.map((row) => ({
            hsCode: row.hsCode,
            description: row.description,
            uom: row.uom,
            openingQty: row.openingQty > 0 ? String(row.openingQty) : "",
            openingValue: paisaToInput(row.openingValuePaisa),
            openingTax: paisaToInput(row.openingTaxPaisa),
            purchasedQty: row.purchasedQty > 0 ? String(row.purchasedQty) : "",
            purchasedValue: paisaToInput(row.purchasedValuePaisa),
            purchasedTax: paisaToInput(row.purchasedTaxPaisa),
            consumedLocalQty: row.consumedLocalQty > 0 ? String(row.consumedLocalQty) : "",
            consumedLocalValue: paisaToInput(row.consumedLocalValuePaisa),
            consumedLocalTax: paisaToInput(row.consumedLocalTaxPaisa),
            consumedExportQty: row.consumedExportQty > 0 ? String(row.consumedExportQty) : "",
            consumedExportValue: paisaToInput(row.consumedExportValuePaisa),
            consumedExportTax: paisaToInput(row.consumedExportTaxPaisa),
          })),
        }
      : {}),
    ...(figures.stwh
      ? {
          stwh: {
            withheldByBuyers16: paisaToInput(figures.stwh.withheldByBuyers16 ?? 0),
            withheldAsAgent22: paisaToInput(figures.stwh.withheldAsAgent22 ?? 0),
            categoryNote: figures.stwh.categoryNote ?? "",
          },
        }
      : {}),
    ...(figures.furtherTaxExemption
      ? {
          furtherTaxExemption: {
            exemptAll: Boolean(figures.furtherTaxExemption.exemptAll),
            exemptThirdSchedule: Boolean(figures.furtherTaxExemption.exemptThirdSchedule),
            exemptRetailConsumers: Boolean(figures.furtherTaxExemption.exemptRetailConsumers),
            exemptDocNosText: (figures.furtherTaxExemption.exemptDocNos ?? []).join(", "),
          },
        }
      : {}),
    ...(figures.digitalInvoicing
      ? {
          digitalInvoicing: {
            enabled: Boolean(figures.digitalInvoicing.enabled),
            irnText: Object.entries(figures.digitalInvoicing.irnByDocNo ?? {})
              .map(([docNo, irn]) => `${docNo}, ${irn}`)
              .join("\n"),
          },
        }
      : {}),
    ...(figures.atlRegistry
      ? {
          atlRegistry: {
            rawText: figures.atlRegistry.entries
              .map((e) =>
                e.name
                  ? `${e.regNoDigits}, ${e.status.toUpperCase()}, ${e.name}`
                  : `${e.regNoDigits}, ${e.status.toUpperCase()}`,
              )
              .join("\n"),
            autoApplyLine7a: Boolean(figures.atlRegistry.autoApplyLine7a),
          },
        }
      : {}),
    ...(figures.extraTaxFed
      ? {
          extraTaxFed: {
            allowExtraTax: Boolean(figures.extraTaxFed.allowExtraTax),
            extraTax21: paisaToInput(figures.extraTaxFed.extraTax21 ?? 0),
            allowFedInStMode: Boolean(figures.extraTaxFed.allowFedInStMode),
            fedSalesTaxMode14: paisaToInput(figures.extraTaxFed.fedSalesTaxMode14 ?? 0),
            fedSuppliesTax14a: paisaToInput(figures.extraTaxFed.fedSuppliesTax14a ?? 0),
            fedVatMode14b: paisaToInput(figures.extraTaxFed.fedVatMode14b ?? 0),
            fedPayable18: paisaToInput(figures.extraTaxFed.fedPayable18 ?? 0),
            fedInput19: paisaToInput(figures.extraTaxFed.fedInput19 ?? 0),
            fedBalance20: paisaToInput(figures.extraTaxFed.fedBalance20 ?? 0),
            fedPayable33: paisaToInput(figures.extraTaxFed.fedPayable33 ?? 0),
          },
        }
      : {}),
    ...(figures.nonAdjustablePurchases
      ? {
          nonAdjustablePurchases: {
            autoApplyLine6a: Boolean(figures.nonAdjustablePurchases.autoApplyLine6a),
            items: figures.nonAdjustablePurchases.items.map((item) => ({
              clause: item.clause,
              description: item.description,
              sourceRow: item.sourceRow !== undefined ? String(item.sourceRow) : "",
              tax: paisaToInput(item.taxPaisa),
            })),
          },
        }
      : {}),
  };
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function isBlank(value: unknown): boolean {
  return text(value) === "";
}

type AmountResult = { ok: true; paisa: Paisa } | { ok: false; error: string };

function readAmount(value: unknown, label: string, allowBlank: boolean): AmountResult {
  if (isBlank(value)) {
    return allowBlank
      ? { ok: true, paisa: 0 }
      : { ok: false, error: `${label}: enter an amount in rupees (0 if there is none).` };
  }
  if (typeof value !== "string" && typeof value !== "number") {
    return { ok: false, error: `${label}: enter an amount in rupees, for example 12,500.50.` };
  }
  const paisa = toPaisa(value);
  if (paisa === null) {
    return { ok: false, error: `${label}: "${String(value).trim().slice(0, 30)}" is not an amount. Use digits only, for example 12,500.50.` };
  }
  if (paisa < 0) return { ok: false, error: `${label}: the amount cannot be negative.` };
  if (paisa > MAX_FIGURE_PAISA) return { ok: false, error: `${label}: this amount is too large. Check the digits.` };
  return { ok: true, paisa };
}

function readDate(value: unknown, label: string): { ok: true; date: string | null } | { ok: false; error: string } {
  if (isBlank(value)) return { ok: true, date: null };
  const date = text(value);
  if (!isValidIso(date)) {
    return { ok: false, error: `${label}: enter the date as year-month-day, for example 2026-08-14.` };
  }
  return { ok: true, date };
}

export type FiguresResult =
  | { ok: true; value: ReturnFigures }
  | { ok: false; error: string };

/** Turns the typed form into figures, or says exactly what to correct. */
export function validateFiguresForm(input: unknown): FiguresResult {
  if (!input || typeof input !== "object") {
    return { ok: false, error: "Your figures could not be read. Please try again." };
  }
  const form = input as Partial<FiguresForm>;

  const adjustments = emptyAdjustments();
  const typed = (form.adjustments && typeof form.adjustments === "object" ? form.adjustments : {}) as Record<string, unknown>;
  for (const field of ADJUSTMENT_FIELDS) {
    const read = readAmount(typed[field.key], `Line ${field.sr} (${field.label})`, true);
    if (read.ok === false) return { ok: false, error: read.error };
    adjustments[field.key] = read.paisa;
  }

  const capitalGoodsRows: number[] = [];
  if (!isBlank(form.capitalGoodsRows)) {
    for (const part of text(form.capitalGoodsRows).split(/[,;\s]+/).filter(Boolean)) {
      if (!/^\d{1,7}$/.test(part)) {
        return { ok: false, error: `Fixed assets: "${part.slice(0, 20)}" is not a row number. Type row numbers from your purchases file, for example 7, 9.` };
      }
      const rowNumber = Number(part);
      if (rowNumber < FIRST_DATA_ROW) {
        return { ok: false, error: `Fixed assets: row ${rowNumber} is a heading row. Invoices start at row ${FIRST_DATA_ROW}.` };
      }
      if (!capitalGoodsRows.includes(rowNumber)) capitalGoodsRows.push(rowNumber);
    }
    if (capitalGoodsRows.length > MAX_CAPITAL_ROWS) {
      return { ok: false, error: `Fixed assets: list at most ${MAX_CAPITAL_ROWS} rows.` };
    }
    capitalGoodsRows.sort((a, b) => a - b);
  }

  const imports: ImportRow[] = [];
  const typedImports = Array.isArray(form.imports) ? form.imports : [];
  let importNumber = 0;
  for (const raw of typedImports) {
    const row = (raw && typeof raw === "object" ? raw : {}) as Partial<ImportForm>;
    const empty =
      isBlank(row.gdNo) &&
      isBlank(row.gdDate) &&
      isBlank(row.taxableValue) &&
      isBlank(row.salesTaxPaid) &&
      isBlank(row.valueAdditionTaxPaid) &&
      !row.isCapitalGoods;
    if (empty) continue;
    importNumber += 1;
    if (importNumber > MAX_IMPORT_ROWS) {
      return { ok: false, error: `Imports: list at most ${MAX_IMPORT_ROWS} goods declarations.` };
    }
    const label = `Import ${importNumber}`;
    const gdNo = text(row.gdNo);
    if (!gdNo) return { ok: false, error: `${label}: enter the goods declaration (GD) number.` };
    if (gdNo.length > 40) return { ok: false, error: `${label}: the GD number is too long.` };
    const date = readDate(row.gdDate, `${label} date`);
    if (date.ok === false) return { ok: false, error: date.error };
    const value = readAmount(row.taxableValue, `${label} value`, false);
    if (value.ok === false) return { ok: false, error: value.error };
    const tax = readAmount(row.salesTaxPaid, `${label} sales tax paid`, false);
    if (tax.ok === false) return { ok: false, error: tax.error };
    const vat = readAmount(
      row.valueAdditionTaxPaid,
      `${label} 3% value addition tax`,
      true,
    );
    if (vat.ok === false) return { ok: false, error: vat.error };
    imports.push({
      gdNo,
      gdDate: date.date,
      taxableValue: value.paisa,
      salesTaxPaid: tax.paisa,
      valueAdditionTaxPaid: vat.paisa,
      ...(row.importerType === "commercial"
        ? { importerType: "commercial" as const }
        : {}),
      isCapitalGoods: Boolean(row.isCapitalGoods),
    });
  }

  const exportRows: ExportRow[] = [];
  const typedExports = Array.isArray(form.exports) ? form.exports : [];
  let exportNumber = 0;
  for (const raw of typedExports) {
    const row = (raw && typeof raw === "object" ? raw : {}) as Partial<ExportForm>;
    if (isBlank(row.documentNo) && isBlank(row.documentDate) && isBlank(row.valueExclTax)) continue;
    exportNumber += 1;
    if (exportNumber > MAX_EXPORT_ROWS) {
      return { ok: false, error: `Exports: list at most ${MAX_EXPORT_ROWS} export documents.` };
    }
    const label = `Export ${exportNumber}`;
    const documentNo = text(row.documentNo);
    if (!documentNo) return { ok: false, error: `${label}: enter the export document number.` };
    if (documentNo.length > 40) return { ok: false, error: `${label}: the document number is too long.` };
    const date = readDate(row.documentDate, `${label} date`);
    if (date.ok === false) return { ok: false, error: date.error };
    const value = readAmount(row.valueExclTax, `${label} value`, false);
    if (value.ok === false) return { ok: false, error: value.error };
    exportRows.push({ documentNo, documentDate: date.date, valueExclTax: value.paisa });
  }

  let excludedFrom8B = form.excludedFrom8B === true;
  let section8BCapMode: SectionEightBCapMode | undefined;
  if (form.section8BCapMode === "table2_95" && !excludedFrom8B) {
    section8BCapMode = "table2_95";
  } else if (form.section8BCapMode === "excluded_100" || excludedFrom8B) {
    excludedFrom8B = true;
  }

  let reversal6cPaisa = 0;
  const tier1Enabled = form.tier1NonPosDisallowance === true;
  if (tier1Enabled) {
    const rev = readAmount(
      form.reversal6c,
      "Line 6c (Reversal of inadmissible input tax)",
      true,
    );
    if (rev.ok === false) return { ok: false, error: rev.error };
    reversal6cPaisa = rev.paisa;
  }

  let sro2271Out: Sro2271LinesInput | undefined;
  if (form.sro2271 && typeof form.sro2271 === "object") {
    const s = form.sro2271 as Partial<Sro2271Form>;
    const numericSpec: Array<[Exclude<keyof Sro2271Form, "refundBankIban">, string]> = [
      ["steelMelterInput1a", "Line 1a (Additional ST input — Steel)"],
      ["balanceDisallowed7c", "Line 7c (Balance of disallowed credit)"],
      ["eighthSchSpecial10a", "Line 10a (8th Schedule Table-I Sr. 78/81/82)"],
      ["bricksFixedTax12", "Line 12 (Fixed tax on bricks)"],
      ["extraTaxSro1222_23b", "Line 23b (Extra tax S.R.O. 1222(I)/2021)"],
      ["steelMelterOutput23c", "Line 23c (Additional ST output — Steel)"],
      ["climateSupportLevy34a", "Line 34a (Climate Support Levy)"],
      ["nevAdoptionLevy34b", "Line 34b (NEV Adoption Levy)"],
      ["posServiceFee35a", "Line 35a (POS Service Fee)"],
    ];
    const parsedSro: Sro2271LinesInput = {};
    let hasSroValue = false;
    for (const [key, label] of numericSpec) {
      const amt = readAmount(s[key], label, true);
      if (amt.ok === false) return { ok: false, error: amt.error };
      if (amt.paisa > 0) {
        parsedSro[key] = amt.paisa;
        hasSroValue = true;
      }
    }
    const iban = text(s.refundBankIban).toUpperCase().replace(/\s+/g, "");
    if (iban) {
      if (iban.length > 34 || !/^[A-Z0-9-]+$/.test(iban)) {
        return {
          ok: false,
          error: "Line 38 (Refund bank IBAN): enter letters and digits only (up to 34 characters).",
        };
      }
      parsedSro.refundBankIban = iban;
      hasSroValue = true;
    }
    if (hasSroValue) sro2271Out = parsedSro;
  }

  const annexHRows: AnnexHRow[] = [];
  if (Array.isArray(form.annexH)) {
    let idx = 0;
    for (const raw of form.annexH) {
      const row = (raw && typeof raw === "object" ? raw : {}) as Partial<AnnexHFormRow>;
      const allEmpty =
        isBlank(row.hsCode) &&
        isBlank(row.description) &&
        isBlank(row.uom) &&
        isBlank(row.openingQty) &&
        isBlank(row.openingValue) &&
        isBlank(row.openingTax) &&
        isBlank(row.purchasedQty) &&
        isBlank(row.purchasedValue) &&
        isBlank(row.purchasedTax) &&
        isBlank(row.consumedLocalQty) &&
        isBlank(row.consumedLocalValue) &&
        isBlank(row.consumedLocalTax) &&
        isBlank(row.consumedExportQty) &&
        isBlank(row.consumedExportValue) &&
        isBlank(row.consumedExportTax);
      if (allEmpty) continue;
      idx += 1;
      if (idx > MAX_ANNEX_H_ROWS) {
        return { ok: false, error: `Annex-H: list at most ${MAX_ANNEX_H_ROWS} stock items.` };
      }
      const label = `Annex-H item ${idx}`;
      const description = text(row.description);
      if (!description) return { ok: false, error: `${label}: enter an item description.` };
      const hsCode = text(row.hsCode);
      const uom = text(row.uom) || "Units";
      const readQty = (val: unknown, name: string): { ok: true; qty: number } | { ok: false; error: string } => {
        if (isBlank(val)) return { ok: true, qty: 0 };
        const n = Number(String(val).replace(/,/g, "").trim());
        if (!Number.isFinite(n) || n < 0) {
          return { ok: false, error: `${label} ${name}: enter zero or a positive quantity.` };
        }
        return { ok: true, qty: Math.round(n * 1000) / 1000 };
      };

      const oq = readQty(row.openingQty, "opening qty");
      if (oq.ok === false) return { ok: false, error: oq.error };
      const pq = readQty(row.purchasedQty, "purchased qty");
      if (pq.ok === false) return { ok: false, error: pq.error };
      const lq = readQty(row.consumedLocalQty, "local consumed qty");
      if (lq.ok === false) return { ok: false, error: lq.error };
      const eq = readQty(row.consumedExportQty, "export consumed qty");
      if (eq.ok === false) return { ok: false, error: eq.error };

      const ov = readAmount(row.openingValue, `${label} opening value`, true);
      if (ov.ok === false) return { ok: false, error: ov.error };
      const ot = readAmount(row.openingTax, `${label} opening tax`, true);
      if (ot.ok === false) return { ok: false, error: ot.error };
      const pv = readAmount(row.purchasedValue, `${label} purchased value`, true);
      if (pv.ok === false) return { ok: false, error: pv.error };
      const pt = readAmount(row.purchasedTax, `${label} purchased tax`, true);
      if (pt.ok === false) return { ok: false, error: pt.error };
      const lv = readAmount(row.consumedLocalValue, `${label} local consumed value`, true);
      if (lv.ok === false) return { ok: false, error: lv.error };
      const lt = readAmount(row.consumedLocalTax, `${label} local consumed tax`, true);
      if (lt.ok === false) return { ok: false, error: lt.error };
      const ev = readAmount(row.consumedExportValue, `${label} export consumed value`, true);
      if (ev.ok === false) return { ok: false, error: ev.error };
      const et = readAmount(row.consumedExportTax, `${label} export consumed tax`, true);
      if (et.ok === false) return { ok: false, error: et.error };

      if (lq.qty + eq.qty > oq.qty + pq.qty + 1e-6) {
        return {
          ok: false,
          error: `${label}: consumed quantity exceeds opening + purchased quantity.`,
        };
      }
      if (lv.paisa + ev.paisa > ov.paisa + pv.paisa) {
        return {
          ok: false,
          error: `${label}: consumed value exceeds opening + purchased value.`,
        };
      }
      if (lt.paisa + et.paisa > ot.paisa + pt.paisa) {
        return {
          ok: false,
          error: `${label}: consumed tax exceeds opening + purchased tax.`,
        };
      }

      annexHRows.push({
        hsCode,
        description,
        uom,
        openingQty: oq.qty,
        openingValuePaisa: ov.paisa,
        openingTaxPaisa: ot.paisa,
        purchasedQty: pq.qty,
        purchasedValuePaisa: pv.paisa,
        purchasedTaxPaisa: pt.paisa,
        consumedLocalQty: lq.qty,
        consumedLocalValuePaisa: lv.paisa,
        consumedLocalTaxPaisa: lt.paisa,
        consumedExportQty: eq.qty,
        consumedExportValuePaisa: ev.paisa,
        consumedExportTaxPaisa: et.paisa,
      });
    }
  }

  let stwhOut: StwhAdjustmentInput | undefined;
  if (form.stwh && typeof form.stwh === "object") {
    const rawStwh = form.stwh as Partial<StwhForm>;
    const w16 = readAmount(rawStwh.withheldByBuyers16, "Line 16 (Sales tax withheld by buyers)", true);
    if (w16.ok === false) return { ok: false, error: w16.error };
    const w22 = readAmount(rawStwh.withheldAsAgent22, "Line 22 (Sales tax withheld as agent)", true);
    if (w22.ok === false) return { ok: false, error: w22.error };
    const note = text(rawStwh.categoryNote).slice(0, 160);
    if (w16.paisa > 0 || w22.paisa > 0 || note) {
      stwhOut = {
        ...(w16.paisa > 0 ? { withheldByBuyers16: w16.paisa } : {}),
        ...(w22.paisa > 0 ? { withheldAsAgent22: w22.paisa } : {}),
        ...(note ? { categoryNote: note } : {}),
      };
    }
  }

  let furtherOut: FurtherTaxExemptionConfig | undefined;
  if (form.furtherTaxExemption && typeof form.furtherTaxExemption === "object") {
    const f = form.furtherTaxExemption as Partial<FurtherTaxExemptionForm>;
    const exemptAll = f.exemptAll === true;
    const exemptThirdSchedule = f.exemptThirdSchedule === true;
    const exemptRetailConsumers = f.exemptRetailConsumers === true;
    const exemptDocNos = text(f.exemptDocNosText)
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 200);
    if (exemptAll || exemptThirdSchedule || exemptRetailConsumers || exemptDocNos.length > 0) {
      furtherOut = {
        ...(exemptAll ? { exemptAll: true } : {}),
        ...(exemptThirdSchedule ? { exemptThirdSchedule: true } : {}),
        ...(exemptRetailConsumers ? { exemptRetailConsumers: true } : {}),
        ...(exemptDocNos.length > 0 ? { exemptDocNos } : {}),
      };
    }
  }

  let digitalOut: DigitalInvoicingSro709Config | undefined;
  if (form.digitalInvoicing && typeof form.digitalInvoicing === "object") {
    const d = form.digitalInvoicing as Partial<DigitalInvoicingForm>;
    const enabled = d.enabled === true;
    const irnByDocNo: Record<string, string> = {};
    for (const rawLine of text(d.irnText).split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line) continue;
      const parts = line.split(/[\t,:=]+/).map((p) => p.trim()).filter(Boolean);
      if (parts.length >= 2) {
        irnByDocNo[parts[0].slice(0, 50)] = parts.slice(1).join("-").slice(0, 80);
      }
    }
    const hasMap = Object.keys(irnByDocNo).length > 0;
    if (enabled || hasMap) {
      digitalOut = {
        enabled,
        ...(hasMap ? { irnByDocNo } : {}),
      };
    }
  }

  let atlOut: AtlCheckConfig | undefined;
  if (form.atlRegistry && typeof form.atlRegistry === "object") {
    const a = form.atlRegistry as Partial<AtlRegistryForm>;
    const parsedAtl = parseAtlStatusList(typeof a.rawText === "string" ? a.rawText : "");
    const autoApplyLine7a = a.autoApplyLine7a === true;
    if (parsedAtl.entries.length > 0 || autoApplyLine7a) {
      atlOut = {
        entries: parsedAtl.entries.slice(0, 500),
        ...(autoApplyLine7a ? { autoApplyLine7a: true } : {}),
      };
    }
  }

  let extraFedOut: ExtraTaxFedConfig | undefined;
  if (form.extraTaxFed && typeof form.extraTaxFed === "object") {
    const e = form.extraTaxFed as Partial<ExtraTaxFedForm>;
    const allowExtraTax = e.allowExtraTax === true;
    const allowFedInStMode = e.allowFedInStMode === true;
    const numericSpec: Array<[
      Exclude<keyof ExtraTaxFedForm, "allowExtraTax" | "allowFedInStMode">,
      string,
    ]> = [
      ["extraTax21", "Line 21 (Extra Tax)"],
      ["fedSalesTaxMode14", "Line 14 (FED in ST Mode)"],
      ["fedSuppliesTax14a", "Line 14a (Supplies subject to FED)"],
      ["fedVatMode14b", "Line 14b (FED VAT mode payable)"],
      ["fedPayable18", "Line 18 (FED in ST mode payable)"],
      ["fedInput19", "Line 19 (FED input adjusted)"],
      ["fedBalance20", "Line 20 (Net FED balance)"],
      ["fedPayable33", "Line 33 (Total FED payable)"],
    ];
    const parsedExtra: ExtraTaxFedConfig = {};
    let hasAny = allowExtraTax || allowFedInStMode;
    if (allowExtraTax) parsedExtra.allowExtraTax = true;
    if (allowFedInStMode) parsedExtra.allowFedInStMode = true;
    for (const [key, label] of numericSpec) {
      const amt = readAmount(e[key], label, true);
      if (amt.ok === false) return { ok: false, error: amt.error };
      if (amt.paisa > 0) {
        parsedExtra[key] = amt.paisa;
        hasAny = true;
      }
    }
    if (hasAny) extraFedOut = parsedExtra;
  }

  let nonAdjOut: NonAdjustablePurchasesConfig | undefined;
  if (form.nonAdjustablePurchases && typeof form.nonAdjustablePurchases === "object") {
    const n = form.nonAdjustablePurchases as Partial<NonAdjustablePurchasesForm>;
    const items: NonAdjustablePurchaseItem[] = [];
    const validClauses = new Set<NonAdjustableClause>([
      "8(1)(a)",
      "8(1)(h)",
      "8(1)(i)",
      "8(1)(j)",
      "8(1)(m)",
      "8(1)(other)",
    ]);
    let idx = 0;
    for (const raw of Array.isArray(n.items) ? n.items : []) {
      const row = (raw && typeof raw === "object" ? raw : {}) as Partial<NonAdjustableFormRow>;
      if (isBlank(row.description) && isBlank(row.tax) && isBlank(row.sourceRow)) continue;
      idx += 1;
      const desc = text(row.description);
      if (!desc) {
        return { ok: false, error: `Non-adjustable item ${idx}: enter a description.` };
      }
      const tax = readAmount(row.tax, `Non-adjustable item ${idx} tax`, false);
      if (tax.ok === false) return { ok: false, error: tax.error };
      let sourceRowNum: number | undefined;
      if (!isBlank(row.sourceRow)) {
        const num = Number(text(row.sourceRow));
        if (!Number.isInteger(num) || num < FIRST_DATA_ROW) {
          return {
            ok: false,
            error: `Non-adjustable item ${idx}: row number must be ${FIRST_DATA_ROW} or above.`,
          };
        }
        sourceRowNum = num;
      }
      const clause: NonAdjustableClause = validClauses.has(row.clause as NonAdjustableClause)
        ? (row.clause as NonAdjustableClause)
        : "8(1)(a)";
      items.push({
        clause,
        description: desc.slice(0, 120),
        ...(sourceRowNum !== undefined ? { sourceRow: sourceRowNum } : {}),
        taxPaisa: tax.paisa,
      });
    }
    const autoApplyLine6a = n.autoApplyLine6a === true;
    if (items.length > 0 || autoApplyLine6a) {
      nonAdjOut = { items: items.slice(0, 200), ...(autoApplyLine6a ? { autoApplyLine6a: true } : {}) };
    }
  }

    return {
      ok: true,
      value: {
        adjustments,
        excludedFrom8B,
        ...(section8BCapMode ? { section8BCapMode } : {}),
        ...(tier1Enabled ? { tier1NonPosDisallowance: true } : {}),
        ...(tier1Enabled && reversal6cPaisa > 0
          ? { reversal6c: reversal6cPaisa }
          : {}),
        capitalGoodsRows,
        imports,
        exports: exportRows,
        ...(sro2271Out ? { sro2271: sro2271Out } : {}),
        ...(annexHRows.length > 0 ? { annexH: annexHRows } : {}),
        ...(stwhOut ? { stwh: stwhOut } : {}),
        ...(furtherOut ? { furtherTaxExemption: furtherOut } : {}),
        ...(digitalOut ? { digitalInvoicing: digitalOut } : {}),
        ...(atlOut ? { atlRegistry: atlOut } : {}),
        ...(extraFedOut ? { extraTaxFed: extraFedOut } : {}),
        ...(nonAdjOut ? { nonAdjustablePurchases: nonAdjOut } : {}),
      },
    };
}

/**
 * Interactive UI validation for the Figures step before "See my estimate"
 * allows advancing. Keeps `validateFiguresForm` backward-compatible for
 * legacy unit suites while blocking incomplete interactive rows/conditional fields.
 */
export function validateFiguresStepUi(form: FiguresForm): string | null {
  const checked = validateFiguresForm(form);
  if (checked.ok === false) return checked.error;

  for (let i = 0; i < (form.imports ?? []).length; i += 1) {
    const row = form.imports[i];
    const completelyBlank =
      isBlank(row.gdNo) &&
      isBlank(row.gdDate) &&
      isBlank(row.taxableValue) &&
      isBlank(row.salesTaxPaid) &&
      isBlank(row.valueAdditionTaxPaid) &&
      !row.isCapitalGoods;
    if (completelyBlank) {
      return `Import ${i + 1}: fill in the required fields marked with * (GD number, value, sales tax paid) or click Remove.`;
    }
    if (row.importerType === "commercial" && isBlank(row.valueAdditionTaxPaid)) {
      return `Import ${i + 1} (Commercial): enter the 3% value addition tax amount * (or click "Fill 3%").`;
    }
  }

  for (let i = 0; i < (form.exports ?? []).length; i += 1) {
    const row = form.exports[i];
    if (isBlank(row.documentNo) && isBlank(row.documentDate) && isBlank(row.valueExclTax)) {
      return `Export ${i + 1}: fill in Document number * and Value * or click Remove.`;
    }
  }

  for (let i = 0; i < (form.annexH ?? []).length; i += 1) {
    const row = form.annexH[i];
    const completelyBlank =
      isBlank(row.hsCode) &&
      isBlank(row.description) &&
      isBlank(row.openingQty) &&
      isBlank(row.openingValue) &&
      isBlank(row.openingTax) &&
      isBlank(row.purchasedQty) &&
      isBlank(row.purchasedValue) &&
      isBlank(row.purchasedTax) &&
      isBlank(row.consumedLocalQty) &&
      isBlank(row.consumedLocalValue) &&
      isBlank(row.consumedLocalTax) &&
      isBlank(row.consumedExportQty) &&
      isBlank(row.consumedExportValue) &&
      isBlank(row.consumedExportTax);
    if (completelyBlank) {
      return `Annex-H item ${i + 1}: enter at least the item Description * or click Remove.`;
    }
  }

  for (let i = 0; i < (form.nonAdjustablePurchases?.items ?? []).length; i += 1) {
    const row = form.nonAdjustablePurchases!.items[i];
    if (isBlank(row.description) && isBlank(row.tax) && isBlank(row.sourceRow)) {
      return `Non-adjustable item ${i + 1}: enter Description * and Tax (Rs) * or click Remove.`;
    }
  }

  if (checked.value.adjustments.refundClaimed29 > 0 && !checked.value.sro2271?.refundBankIban) {
    return "Line 29 (Refund claimed) requires Line 38 (Refund bank IBAN *). Enter your IBAN under S.R.O. 2271(I)/2026 optional lines.";
  }

  if (
    form.atlRegistry?.autoApplyLine7a &&
    parseAtlStatusList(form.atlRegistry.rawText ?? "").entries.length === 0
  ) {
    return "Paste at least one ATL party status line before enabling automatic Line 7a disallowance (or uncheck the option).";
  }

  if (
    form.nonAdjustablePurchases?.autoApplyLine6a &&
    (checked.value.nonAdjustablePurchases?.items.length ?? 0) === 0
  ) {
    return "Add at least one Section 8(1) disallowed purchase item before enabling automatic Line 6a addition (or uncheck the option).";
  }

  return null;
}

/**
 * Reads figures back from the database. Anything missing or damaged falls
 * back to "nothing entered", never to invented numbers.
 */
export function parseStoredFigures(stored: unknown): ReturnFigures {
  const fallback = emptyFigures();
  if (!stored || typeof stored !== "object") return fallback;
  const value = stored as Record<string, unknown>;
  const safe = (n: unknown): Paisa =>
    typeof n === "number" && Number.isSafeInteger(n) && n >= 0 ? n : 0;
  const safeQty = (n: unknown): number =>
    typeof n === "number" && Number.isFinite(n) && n >= 0 ? n : 0;

  const adjustments = emptyAdjustments();
  const storedAdjustments = (value.adjustments && typeof value.adjustments === "object" ? value.adjustments : {}) as Record<string, unknown>;
  for (const field of ADJUSTMENT_FIELDS) adjustments[field.key] = safe(storedAdjustments[field.key]);

  const rows = Array.isArray(value.capitalGoodsRows) ? value.capitalGoodsRows : [];
  const capitalGoodsRows = rows.filter(
    (n): n is number => typeof n === "number" && Number.isInteger(n) && n >= FIRST_DATA_ROW,
  );

  const imports = (Array.isArray(value.imports) ? value.imports : [])
    .filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === "object")
    .slice(0, MAX_IMPORT_ROWS)
    .map((row) => ({
      gdNo: typeof row.gdNo === "string" ? row.gdNo : "",
      gdDate: typeof row.gdDate === "string" && isValidIso(row.gdDate) ? row.gdDate : null,
      taxableValue: safe(row.taxableValue),
      salesTaxPaid: safe(row.salesTaxPaid),
      valueAdditionTaxPaid: safe(row.valueAdditionTaxPaid),
      ...(row.importerType === "commercial"
        ? { importerType: "commercial" as const }
        : {}),
      isCapitalGoods: row.isCapitalGoods === true,
    }));

  const exportRows = (Array.isArray(value.exports) ? value.exports : [])
    .filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === "object")
    .slice(0, MAX_EXPORT_ROWS)
    .map((row) => ({
      documentNo: typeof row.documentNo === "string" ? row.documentNo : "",
      documentDate: typeof row.documentDate === "string" && isValidIso(row.documentDate) ? row.documentDate : null,
      valueExclTax: safe(row.valueExclTax),
    }));

  const excludedFrom8B =
    value.excludedFrom8B === true || value.section8BCapMode === "excluded_100";
  const section8BCapMode: SectionEightBCapMode | undefined =
    !excludedFrom8B && value.section8BCapMode === "table2_95"
      ? "table2_95"
      : undefined;
  const tier1Enabled = value.tier1NonPosDisallowance === true;
  const reversal6c = tier1Enabled ? safe(value.reversal6c) : 0;

  let sro2271: Sro2271LinesInput | undefined;
  if (value.sro2271 && typeof value.sro2271 === "object") {
    const rawSro = value.sro2271 as Record<string, unknown>;
    const parsed: Sro2271LinesInput = {};
    let hasAny = false;
    const keys: Array<Exclude<keyof Sro2271LinesInput, "refundBankIban">> = [
      "steelMelterInput1a",
      "balanceDisallowed7c",
      "eighthSchSpecial10a",
      "bricksFixedTax12",
      "extraTaxSro1222_23b",
      "steelMelterOutput23c",
      "climateSupportLevy34a",
      "nevAdoptionLevy34b",
      "posServiceFee35a",
    ];
    for (const key of keys) {
      const n = safe(rawSro[key]);
      if (n > 0) {
        parsed[key] = n;
        hasAny = true;
      }
    }
    if (typeof rawSro.refundBankIban === "string" && rawSro.refundBankIban.trim()) {
      parsed.refundBankIban = rawSro.refundBankIban.trim();
      hasAny = true;
    }
    if (hasAny) sro2271 = parsed;
  }

  const annexH = (Array.isArray(value.annexH) ? value.annexH : [])
    .filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === "object")
    .slice(0, MAX_ANNEX_H_ROWS)
    .map((row) => ({
      hsCode: typeof row.hsCode === "string" ? row.hsCode : "",
      description: typeof row.description === "string" ? row.description : "",
      uom: typeof row.uom === "string" && row.uom.trim() ? row.uom : "Units",
      openingQty: safeQty(row.openingQty),
      openingValuePaisa: safe(row.openingValuePaisa),
      openingTaxPaisa: safe(row.openingTaxPaisa),
      purchasedQty: safeQty(row.purchasedQty),
      purchasedValuePaisa: safe(row.purchasedValuePaisa),
      purchasedTaxPaisa: safe(row.purchasedTaxPaisa),
      consumedLocalQty: safeQty(row.consumedLocalQty),
      consumedLocalValuePaisa: safe(row.consumedLocalValuePaisa),
      consumedLocalTaxPaisa: safe(row.consumedLocalTaxPaisa),
      consumedExportQty: safeQty(row.consumedExportQty),
      consumedExportValuePaisa: safe(row.consumedExportValuePaisa),
      consumedExportTaxPaisa: safe(row.consumedExportTaxPaisa),
    }));

  let stwh: StwhAdjustmentInput | undefined;
  if (value.stwh && typeof value.stwh === "object") {
    const raw = value.stwh as Record<string, unknown>;
    const w16 = safe(raw.withheldByBuyers16);
    const w22 = safe(raw.withheldAsAgent22);
    const note = typeof raw.categoryNote === "string" ? raw.categoryNote.trim() : "";
    if (w16 > 0 || w22 > 0 || note) {
      stwh = {
        ...(w16 > 0 ? { withheldByBuyers16: w16 } : {}),
        ...(w22 > 0 ? { withheldAsAgent22: w22 } : {}),
        ...(note ? { categoryNote: note } : {}),
      };
    }
  }

  let furtherTaxExemption: FurtherTaxExemptionConfig | undefined;
  if (value.furtherTaxExemption && typeof value.furtherTaxExemption === "object") {
    const raw = value.furtherTaxExemption as Record<string, unknown>;
    const exemptAll = raw.exemptAll === true;
    const exemptThirdSchedule = raw.exemptThirdSchedule === true;
    const exemptRetailConsumers = raw.exemptRetailConsumers === true;
    const exemptDocNos = Array.isArray(raw.exemptDocNos)
      ? raw.exemptDocNos.filter((d): d is string => typeof d === "string" && d.trim() !== "")
      : [];
    if (exemptAll || exemptThirdSchedule || exemptRetailConsumers || exemptDocNos.length > 0) {
      furtherTaxExemption = {
        ...(exemptAll ? { exemptAll: true } : {}),
        ...(exemptThirdSchedule ? { exemptThirdSchedule: true } : {}),
        ...(exemptRetailConsumers ? { exemptRetailConsumers: true } : {}),
        ...(exemptDocNos.length > 0 ? { exemptDocNos } : {}),
      };
    }
  }

  let digitalInvoicing: DigitalInvoicingSro709Config | undefined;
  if (value.digitalInvoicing && typeof value.digitalInvoicing === "object") {
    const raw = value.digitalInvoicing as Record<string, unknown>;
    const enabled = raw.enabled === true;
    const irnByDocNo: Record<string, string> = {};
    if (raw.irnByDocNo && typeof raw.irnByDocNo === "object") {
      for (const [k, v] of Object.entries(raw.irnByDocNo as Record<string, unknown>)) {
        if (typeof v === "string" && k.trim() && v.trim()) {
          irnByDocNo[k.trim()] = v.trim();
        }
      }
    }
    const hasMap = Object.keys(irnByDocNo).length > 0;
    if (enabled || hasMap) {
      digitalInvoicing = { enabled, ...(hasMap ? { irnByDocNo } : {}) };
    }
  }

  let atlRegistry: AtlCheckConfig | undefined;
  if (value.atlRegistry && typeof value.atlRegistry === "object") {
    const raw = value.atlRegistry as Record<string, unknown>;
    const entries: AtlRegistryEntry[] = Array.isArray(raw.entries)
      ? raw.entries
          .filter((e): e is Record<string, unknown> => Boolean(e) && typeof e === "object")
          .slice(0, 500)
          .flatMap((e) => {
            const digits = typeof e.regNoDigits === "string" ? e.regNoDigits.replace(/\D/g, "") : "";
            const st = e.status === "active" || e.status === "inactive" || e.status === "suspended"
              ? e.status
              : null;
            if (digits.length < 7 || !st) return [];
            return [{
              regNoDigits: digits,
              status: st,
              ...(typeof e.name === "string" && e.name.trim() ? { name: e.name.trim() } : {}),
            }];
          })
      : [];
    const autoApplyLine7a = raw.autoApplyLine7a === true;
    if (entries.length > 0 || autoApplyLine7a) {
      atlRegistry = { entries, ...(autoApplyLine7a ? { autoApplyLine7a: true } : {}) };
    }
  }

  let extraTaxFed: ExtraTaxFedConfig | undefined;
  if (value.extraTaxFed && typeof value.extraTaxFed === "object") {
    const raw = value.extraTaxFed as Record<string, unknown>;
    const parsed: ExtraTaxFedConfig = {};
    let hasAny = false;
    if (raw.allowExtraTax === true) {
      parsed.allowExtraTax = true;
      hasAny = true;
    }
    if (raw.allowFedInStMode === true) {
      parsed.allowFedInStMode = true;
      hasAny = true;
    }
    const keys: Array<Exclude<keyof ExtraTaxFedConfig, "allowExtraTax" | "allowFedInStMode">> = [
      "extraTax21",
      "fedSalesTaxMode14",
      "fedSuppliesTax14a",
      "fedVatMode14b",
      "fedPayable18",
      "fedInput19",
      "fedBalance20",
      "fedPayable33",
    ];
    for (const k of keys) {
      const n = safe(raw[k]);
      if (n > 0) {
        parsed[k] = n;
        hasAny = true;
      }
    }
    if (hasAny) extraTaxFed = parsed;
  }

  let nonAdjustablePurchases: NonAdjustablePurchasesConfig | undefined;
  if (value.nonAdjustablePurchases && typeof value.nonAdjustablePurchases === "object") {
    const raw = value.nonAdjustablePurchases as Record<string, unknown>;
    const validClauses = new Set<NonAdjustableClause>([
      "8(1)(a)",
      "8(1)(h)",
      "8(1)(i)",
      "8(1)(j)",
      "8(1)(m)",
      "8(1)(other)",
    ]);
    const items: NonAdjustablePurchaseItem[] = (Array.isArray(raw.items) ? raw.items : [])
      .filter((i): i is Record<string, unknown> => Boolean(i) && typeof i === "object")
      .slice(0, 200)
      .map((i) => ({
        clause: validClauses.has(i.clause as NonAdjustableClause)
          ? (i.clause as NonAdjustableClause)
          : "8(1)(a)",
        description: typeof i.description === "string" ? i.description : "",
        ...(typeof i.sourceRow === "number" && Number.isInteger(i.sourceRow) && i.sourceRow >= FIRST_DATA_ROW
          ? { sourceRow: i.sourceRow }
          : {}),
        taxPaisa: safe(i.taxPaisa),
      }));
    const autoApplyLine6a = raw.autoApplyLine6a === true;
    if (items.length > 0 || autoApplyLine6a) {
      nonAdjustablePurchases = { items, ...(autoApplyLine6a ? { autoApplyLine6a: true } : {}) };
    }
  }

  return {
    adjustments,
    excludedFrom8B,
    ...(section8BCapMode ? { section8BCapMode } : {}),
    ...(tier1Enabled ? { tier1NonPosDisallowance: true } : {}),
    ...(tier1Enabled && reversal6c > 0 ? { reversal6c } : {}),
    capitalGoodsRows,
    imports,
    exports: exportRows,
    ...(sro2271 ? { sro2271 } : {}),
    ...(annexH.length > 0 ? { annexH } : {}),
    ...(stwh ? { stwh } : {}),
    ...(furtherTaxExemption ? { furtherTaxExemption } : {}),
    ...(digitalInvoicing ? { digitalInvoicing } : {}),
    ...(atlRegistry ? { atlRegistry } : {}),
    ...(extraTaxFed ? { extraTaxFed } : {}),
    ...(nonAdjustablePurchases ? { nonAdjustablePurchases } : {}),
  };
}
