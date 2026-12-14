/**
 * The figures an SST-03 needs that are not in the invoice lists: carried
 * forward and system-supplied rows, the Annex-E amounts, the penalty rows,
 * the amended-return answer and the exports (Annex-D).
 *
 * The form holds text exactly as typed; validation turns it into paisa.
 * A blank amount is zero; anything unreadable is an error the user can fix.
 */

import { isValidIso } from "../dates";
import { MAX_FIGURE_PAISA, paisaToInput } from "../figures";
import { toPaisa, type Paisa } from "../money";
import {
  SRB_OPTION_FORMS,
  type SrbCollectionScheme,
  type SrbOptionFormCode,
  type SrbProvinceCode,
} from "../rules/srb-services";
import type { TaxPeriod } from "../types";
import {
  checkAnnexBImport,
  checkAnnexC1Entry,
  checkAnnexEAsset,
  checkExport,
  checkInterProvinceSplit,
  type RawAnnexBImport,
  type RawAnnexC1Entry,
  type RawAnnexEAsset,
  type RawExport,
  type RawInterProvinceRow,
} from "./entries";
import type {
  SrbAnnexBEntry,
  SrbAnnexC1Entry,
  SrbAnnexEEntry,
  SrbCollectionRole,
  SrbExportEntry,
  SrbFigures,
  SrbImportType,
  SrbInterProvinceRow,
} from "./types";

export type SrbAmountKey =
  | "creditBroughtForward6"
  | "annexECredit3"
  | "otherNonCreditable4"
  | "outOfSindhValue"
  | "disallowed7a"
  | "allowed7b"
  | "additionalTax21"
  | "arrears22"
  | "penalty23"
  | "taxPaidPrevious25";

export const SRB_FIGURE_FIELDS: {
  key: SrbAmountKey;
  sr: string;
  label: string;
  hint: string;
  group: "credit" | "rule22" | "capital" | "penalty" | "amended";
}[] = [
  {
    key: "creditBroughtForward6",
    sr: "6",
    label: "Credit brought forward",
    hint: "Row 19 (net credit carried forward) of last month's return.",
    group: "credit",
  },
  {
    key: "otherNonCreditable4",
    sr: "4",
    label: "Other manual non-creditable input tax",
    hint: "Do not re-enter non-creditable import amounts already specified on Annex B; add only other adjustments not already counted.",
    group: "credit",
  },
  {
    key: "outOfSindhValue",
    sr: "4 (Rule 22)",
    label: "Services provided or taxed outside Sindh (value)",
    hint: "Value of services provided outside Sindh (not taxable under SSTOS). Used with reduced-rate, exempt, and exported services to apportion common input tax under Rule 22(3).",
    group: "rule22",
  },
  {
    key: "disallowed7a",
    sr: "7a",
    label: "Disallowed credit and output tax reduction",
    hint: "The amount the portal shows in row 7a, when suppliers or buyers have not declared your invoices (section 15A).",
    group: "credit",
  },
  {
    key: "allowed7b",
    sr: "7b",
    label: "Allowed credit and output tax reduction",
    hint: "The amount the portal shows in row 7b, carried over from the previous return's column 7c.",
    group: "credit",
  },
  {
    key: "annexECredit3",
    sr: "3",
    label: "Input tax credit on capital goods (Annex-E), this month",
    hint: "Only if you bought capital goods or fixed assets. Use the amount from your Annex-E working.",
    group: "capital",
  },
  {
    key: "additionalTax21",
    sr: "21",
    label: "Additional tax, default surcharge and others",
    hint: "Only if you are paying these with this return.",
    group: "penalty",
  },
  {
    key: "arrears22",
    sr: "22",
    label: "Arrears",
    hint: "Short-paid tax of earlier returns that you are paying now.",
    group: "penalty",
  },
  {
    key: "penalty23",
    sr: "23",
    label: "Penalty or fine",
    hint: "A penalty or fine you are paying with this return.",
    group: "penalty",
  },
  {
    key: "taxPaidPrevious25",
    sr: "25",
    label: "Tax paid on the normal or previous return",
    hint: "Only for an amended return: what you paid on the first return of this month.",
    group: "amended",
  },
];

export const MAX_SRB_EXPORTS = 200;
export const MAX_SRB_ANNEX_ROWS = 200;

export interface SrbExportForm {
  buyerName: string;
  country: string;
  cpc: string;
  docNo: string;
  docDate: string;
  amountPkr: string;
}

export interface SrbAnnexBForm {
  collectorate: string;
  gdType: string;
  gdNo: string;
  gdDate: string;
  importType: string;
  hsCode: string;
  stRatePercent: string;
  taxableValue: string;
  salesTaxPaid: string;
  valueAdditionTaxPaid: string;
  nonCreditableInput: string;
  fedPaid: string;
}

export interface SrbAnnexEForm {
  supplierNtn: string;
  supplierName: string;
  sourceType: string;
  docNo: string;
  docDate: string;
  hsCode: string;
  isChapter84Or85: boolean;
  ratePercent: string;
  valueExclTax: string;
  salesTaxInvolved: string;
  nonCreditableInput: string;
  exclusiveTaxableUse: boolean;
}

export interface SrbAnnexC1Form {
  role: string;
  scheme: string;
  counterpartyNtn: string;
  counterpartyName: string;
  cpc: string;
  docNo: string;
  docDate: string;
  grossValue: string;
  baseTaxRatePercent: string;
  collectionRatePercent: string;
  taxCollected: string;
}

export interface SrbInterProvinceForm {
  description: string;
  cpc: string;
  originProvince: string;
  destinationProvince: string;
  isCompany: boolean;
  totalValue: string;
  totalInputTax: string;
}

export interface SrbFiguresForm {
  amounts: Record<SrbAmountKey, string>;
  carryForwardCapital14: boolean;
  rule22AutoApportion: boolean;
  amended: boolean;
  exports: SrbExportForm[];
  annexBImports: SrbAnnexBForm[];
  annexEAssets: SrbAnnexEForm[];
  annexC1Collections: SrbAnnexC1Form[];
  optionElections: SrbOptionFormCode[];
  posIntegrated: boolean;
  posInvoiceCount: string;
  interProvinceSplits: SrbInterProvinceForm[];
}

export function emptySrbFigures(): SrbFigures {
  return {
    creditBroughtForward6: 0,
    annexECredit3: 0,
    otherNonCreditable4: 0,
    outOfSindhValue: 0,
    rule22AutoApportion: false,
    disallowed7a: 0,
    allowed7b: 0,
    carryForwardCapital14: true,
    annexEBalance14: 0,
    additionalTax21: 0,
    arrears22: 0,
    penalty23: 0,
    amended: false,
    taxPaidPrevious25: 0,
    exports: [],
    annexBImports: [],
    annexEAssets: [],
    annexC1Collections: [],
    optionElections: [],
    posIntegrated: false,
    posInvoiceCount: 0,
    interProvinceSplits: [],
  };
}

export function emptySrbFiguresForm(): SrbFiguresForm {
  return srbFiguresToForm(emptySrbFigures());
}

export function srbFiguresToForm(figures: SrbFigures): SrbFiguresForm {
  const amounts = {} as Record<SrbAmountKey, string>;
  for (const field of SRB_FIGURE_FIELDS) amounts[field.key] = paisaToInput(figures[field.key]);
  return {
    amounts,
    carryForwardCapital14: figures.carryForwardCapital14 !== false,
    rule22AutoApportion: figures.rule22AutoApportion === true,
    amended: figures.amended,
    exports: figures.exports.map((row) => ({
      buyerName: row.buyerName,
      country: row.country,
      cpc: row.cpc,
      docNo: row.docNo,
      docDate: row.docDate,
      amountPkr: paisaToInput(row.amountPkr, true),
    })),
    annexBImports: figures.annexBImports.map((row) => ({
      collectorate: row.collectorate,
      gdType: row.gdType,
      gdNo: row.gdNo,
      gdDate: row.gdDate,
      importType: row.importType,
      hsCode: row.hsCode,
      stRatePercent: String(row.stRatePercent),
      taxableValue: paisaToInput(row.taxableValue, true),
      salesTaxPaid: paisaToInput(row.salesTaxPaid, true),
      valueAdditionTaxPaid: paisaToInput(row.valueAdditionTaxPaid, true),
      nonCreditableInput: row.nonCreditableInput == null ? "" : paisaToInput(row.nonCreditableInput, true),
      fedPaid: paisaToInput(row.fedPaid, true),
    })),
    annexEAssets: figures.annexEAssets.map((row) => ({
      supplierNtn: row.supplierNtn,
      supplierName: row.supplierName,
      sourceType: row.sourceType,
      docNo: row.docNo,
      docDate: row.docDate,
      hsCode: row.hsCode,
      isChapter84Or85: row.isChapter84Or85,
      ratePercent: String(row.ratePercent),
      valueExclTax: paisaToInput(row.valueExclTax, true),
      salesTaxInvolved: paisaToInput(row.salesTaxInvolved, true),
      nonCreditableInput: paisaToInput(row.nonCreditableInput, true),
      exclusiveTaxableUse: row.exclusiveTaxableUse,
    })),
    annexC1Collections: figures.annexC1Collections.map((row) => ({
      role: row.role,
      scheme: row.scheme,
      counterpartyNtn: row.counterpartyNtn,
      counterpartyName: row.counterpartyName,
      cpc: row.cpc,
      docNo: row.docNo,
      docDate: row.docDate,
      grossValue: paisaToInput(row.grossValue, true),
      baseTaxRatePercent: String(row.baseTaxRatePercent),
      collectionRatePercent: String(row.collectionRatePercent),
      taxCollected: paisaToInput(row.taxCollected, true),
    })),
    optionElections: [...figures.optionElections],
    posIntegrated: figures.posIntegrated === true,
    posInvoiceCount: figures.posInvoiceCount > 0 ? String(figures.posInvoiceCount) : "",
    interProvinceSplits: figures.interProvinceSplits.map((row) => ({
      description: row.description,
      cpc: row.cpc,
      originProvince: row.originProvince,
      destinationProvince: row.destinationProvince,
      isCompany: row.isCompany,
      totalValue: paisaToInput(row.totalValue, true),
      totalInputTax: paisaToInput(row.totalInputTax, true),
    })),
  };
}

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const VALID_OPTION_CODES = new Set<string>(SRB_OPTION_FORMS.map((f) => f.formCode));

export type SrbFiguresResult =
  | { ok: true; value: SrbFigures }
  | { ok: false; error: string };

export function validateSrbFiguresForm(input: unknown, period: TaxPeriod): SrbFiguresResult {
  if (!input || typeof input !== "object") {
    return { ok: false, error: "Your figures could not be read. Please try again." };
  }
  const form = input as Partial<SrbFiguresForm>;
  const figures = emptySrbFigures();
  const typed = (form.amounts && typeof form.amounts === "object" ? form.amounts : {}) as Record<string, unknown>;
  for (const field of SRB_FIGURE_FIELDS) {
    const raw = typed[field.key];
    const label = `Row ${field.sr} (${field.label})`;
    if (text(raw) === "") continue;
    if (typeof raw !== "string" && typeof raw !== "number") {
      return { ok: false, error: `${label}: enter an amount in rupees, for example 12,500.50.` };
    }
    const paisa = toPaisa(raw);
    if (paisa === null) {
      return { ok: false, error: `${label}: "${String(raw).trim().slice(0, 30)}" is not an amount. Use digits only, for example 12,500.50.` };
    }
    if (paisa < 0) return { ok: false, error: `${label}: the amount cannot be negative.` };
    if (paisa > MAX_FIGURE_PAISA) return { ok: false, error: `${label}: this amount is too large. Check the digits.` };
    figures[field.key] = paisa as Paisa;
  }
  figures.carryForwardCapital14 = form.carryForwardCapital14 !== false;
  figures.rule22AutoApportion = form.rule22AutoApportion === true;
  figures.amended = form.amended === true;
  if (!figures.amended && figures.taxPaidPrevious25 > 0) {
    return { ok: false, error: "Row 25 (tax paid on the previous return) is only for an amended return. Tick \"This is an amended return\" or clear the amount." };
  }

  const rows = Array.isArray(form.exports) ? form.exports : [];
  let number = 0;
  const exportsOut: SrbExportEntry[] = [];
  for (const raw of rows) {
    const row = (raw && typeof raw === "object" ? raw : {}) as Partial<SrbExportForm>;
    if (Object.values(row).every((value) => text(value) === "")) continue;
    number += 1;
    if (number > MAX_SRB_EXPORTS) return { ok: false, error: `Exports: list at most ${MAX_SRB_EXPORTS} export invoices.` };
    // A fixed id per position keeps the approval fingerprint stable when the same figures are saved again.
    const checked = checkExport(row as RawExport, period, { id: `export-${number}` });
    if (checked.ok === false) return { ok: false, error: `Export ${number}: ${checked.first}` };
    exportsOut.push(checked.entry);
  }
  figures.exports = exportsOut;

  // Annex-B imports (Row 2)
  const rawImports = Array.isArray(form.annexBImports) ? form.annexBImports : [];
  let impNum = 0;
  const importsOut: SrbAnnexBEntry[] = [];
  for (const raw of rawImports) {
    const row = (raw && typeof raw === "object" ? raw : {}) as Partial<SrbAnnexBForm>;
    const textVals = [row.gdNo, row.gdDate, row.taxableValue, row.salesTaxPaid, row.valueAdditionTaxPaid, row.fedPaid, row.hsCode];
    if (textVals.every((v) => text(v) === "")) continue;
    impNum += 1;
    if (impNum > MAX_SRB_ANNEX_ROWS) return { ok: false, error: `Annex-B: list at most ${MAX_SRB_ANNEX_ROWS} imports.` };
    const checked = checkAnnexBImport(row as RawAnnexBImport, period, { id: `import-${impNum}` });
    if (checked.ok === false) return { ok: false, error: `Annex-B import ${impNum}: ${checked.first}` };
    importsOut.push(checked.entry);
  }
  figures.annexBImports = importsOut;

  // Annex-E capital goods s.15B (Row 3)
  const rawAssets = Array.isArray(form.annexEAssets) ? form.annexEAssets : [];
  let assetNum = 0;
  const assetsOut: SrbAnnexEEntry[] = [];
  for (const raw of rawAssets) {
    const row = (raw && typeof raw === "object" ? raw : {}) as Partial<SrbAnnexEForm>;
    const textVals = [row.supplierNtn, row.supplierName, row.docNo, row.docDate, row.hsCode, row.valueExclTax, row.salesTaxInvolved];
    if (textVals.every((v) => text(v) === "")) continue;
    assetNum += 1;
    if (assetNum > MAX_SRB_ANNEX_ROWS) return { ok: false, error: `Annex-E: list at most ${MAX_SRB_ANNEX_ROWS} capital assets.` };
    const checked = checkAnnexEAsset(row as RawAnnexEAsset, period, { id: `asset-${assetNum}` });
    if (checked.ok === false) return { ok: false, error: `Annex-E asset ${assetNum}: ${checked.first}` };
    assetsOut.push(checked.entry);
  }
  figures.annexEAssets = assetsOut;

  // Annex-C1 collection agents (Row 14b / Table-II)
  const rawC1 = Array.isArray(form.annexC1Collections) ? form.annexC1Collections : [];
  let c1Num = 0;
  const c1Out: SrbAnnexC1Entry[] = [];
  for (const raw of rawC1) {
    const row = (raw && typeof raw === "object" ? raw : {}) as Partial<SrbAnnexC1Form>;
    const textVals = [row.counterpartyName, row.cpc, row.docNo, row.docDate, row.grossValue, row.taxCollected];
    if (textVals.every((v) => text(v) === "")) continue;
    c1Num += 1;
    if (c1Num > MAX_SRB_ANNEX_ROWS) return { ok: false, error: `Annex-C1: list at most ${MAX_SRB_ANNEX_ROWS} entries.` };
    const checked = checkAnnexC1Entry(row as RawAnnexC1Entry, period, { id: `c1-${c1Num}` });
    if (checked.ok === false) return { ok: false, error: `Annex-C1 row ${c1Num}: ${checked.first}` };
    c1Out.push(checked.entry);
  }
  figures.annexC1Collections = c1Out;

  // Option elections (Form B/C/F/G/I/L/R/S)
  const rawOptions = Array.isArray(form.optionElections) ? form.optionElections : [];
  figures.optionElections = Array.from(
    new Set(rawOptions.filter((c): c is SrbOptionFormCode => typeof c === "string" && VALID_OPTION_CODES.has(c))),
  ).sort() as SrbOptionFormCode[];

  // OIB POS integration status & invoice fee count
  figures.posIntegrated = form.posIntegrated === true;
  const rawPosCount = text(form.posInvoiceCount);
  if (rawPosCount !== "") {
    const n = Number(rawPosCount.replace(/,/g, ""));
    if (!Number.isInteger(n) || n < 0 || n > 10_000_000) {
      return { ok: false, error: "POS invoices count must be a whole non-negative number." };
    }
    figures.posInvoiceCount = n;
  }

  // Place of Provision inter-province splits
  const rawSplits = Array.isArray(form.interProvinceSplits) ? form.interProvinceSplits : [];
  let splitNum = 0;
  const splitsOut: SrbInterProvinceRow[] = [];
  for (const raw of rawSplits) {
    const row = (raw && typeof raw === "object" ? raw : {}) as Partial<SrbInterProvinceForm>;
    const textVals = [row.cpc, row.totalValue, row.totalInputTax];
    if (textVals.every((v) => text(v) === "")) continue;
    splitNum += 1;
    if (splitNum > MAX_SRB_ANNEX_ROWS) return { ok: false, error: `Place of Provision: list at most ${MAX_SRB_ANNEX_ROWS} routes.` };
    const checked = checkInterProvinceSplit(row as RawInterProvinceRow, { id: `pop-${splitNum}` });
    if (checked.ok === false) return { ok: false, error: `Inter-province route ${splitNum}: ${checked.first}` };
    splitsOut.push(checked.entry);
  }
  figures.interProvinceSplits = splitsOut;

  return { ok: true, value: figures };
}

/** Client-side Continue guard before saving figures. */
export function validateSrbFiguresStepUi(form: SrbFiguresForm, period: TaxPeriod): string | null {
  for (let i = 0; i < form.exports.length; i += 1) {
    const row = form.exports[i];
    if (Object.values(row).every((v) => String(v ?? "").trim() === "")) {
      return `Export ${i + 1}: fill in the boxes marked with * or click "Remove this export".`;
    }
  }
  for (let i = 0; i < (form.annexBImports ?? []).length; i += 1) {
    const row = form.annexBImports[i];
    if ([row.gdNo, row.gdDate, row.taxableValue].every((v) => String(v ?? "").trim() === "")) {
      return `Annex-B import ${i + 1}: fill in the GD fields or remove this empty row.`;
    }
  }
  for (let i = 0; i < (form.annexEAssets ?? []).length; i += 1) {
    const row = form.annexEAssets[i];
    if ([row.docNo, row.hsCode, row.valueExclTax].every((v) => String(v ?? "").trim() === "")) {
      return `Annex-E asset ${i + 1}: fill in the capital asset details or remove this empty row.`;
    }
  }
  for (let i = 0; i < (form.annexC1Collections ?? []).length; i += 1) {
    const row = form.annexC1Collections[i];
    if ([row.counterpartyName, row.cpc, row.grossValue].every((v) => String(v ?? "").trim() === "")) {
      return `Annex-C1 row ${i + 1}: fill in the collection details or remove this empty row.`;
    }
  }
  for (let i = 0; i < (form.interProvinceSplits ?? []).length; i += 1) {
    const row = form.interProvinceSplits[i];
    if ([row.cpc, row.totalValue].every((v) => String(v ?? "").trim() === "")) {
      return `Inter-province route ${i + 1}: fill in the CPC code and gross value or remove this empty row.`;
    }
  }
  const checked = validateSrbFiguresForm(form, period);
  return checked.ok === false ? checked.error : null;
}

/** Reads figures back from the database; anything damaged falls back to "nothing entered". */
export function parseStoredSrbFigures(stored: unknown): SrbFigures {
  const fallback = emptySrbFigures();
  if (!stored || typeof stored !== "object") return fallback;
  const value = stored as Record<string, unknown>;
  const safe = (n: unknown): Paisa =>
    typeof n === "number" && Number.isSafeInteger(n) && n >= 0 ? n : 0;
  for (const field of SRB_FIGURE_FIELDS) fallback[field.key] = safe(value[field.key]);
  fallback.annexEBalance14 = safe(value.annexEBalance14);
  fallback.carryForwardCapital14 = value.carryForwardCapital14 === false ? false : true;
  fallback.rule22AutoApportion = value.rule22AutoApportion === true;
  fallback.amended = value.amended === true;
  const rows = Array.isArray(value.exports) ? value.exports : [];
  fallback.exports = rows
    .filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === "object")
    .slice(0, MAX_SRB_EXPORTS)
    .map((row) => ({
      id: typeof row.id === "string" ? row.id : "",
      buyerName: typeof row.buyerName === "string" ? row.buyerName : "",
      country: typeof row.country === "string" ? row.country : "",
      cpc: typeof row.cpc === "string" ? row.cpc : "",
      docNo: typeof row.docNo === "string" ? row.docNo : "",
      docDate: typeof row.docDate === "string" && isValidIso(row.docDate) ? row.docDate : "",
      amountPkr: safe(row.amountPkr),
    }));

  const rawImports = Array.isArray(value.annexBImports) ? value.annexBImports : [];
  fallback.annexBImports = rawImports
    .filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === "object")
    .slice(0, MAX_SRB_ANNEX_ROWS)
    .map((row) => ({
      id: typeof row.id === "string" ? row.id : "",
      collectorate: typeof row.collectorate === "string" ? row.collectorate : "KAPR",
      gdType: typeof row.gdType === "string" ? row.gdType : "IM",
      gdNo: typeof row.gdNo === "string" ? row.gdNo : "",
      gdDate: typeof row.gdDate === "string" && isValidIso(row.gdDate) ? row.gdDate : "",
      importType: (row.importType === "COMMERCIAL" || row.importType === "EXEMPT" || row.importType === "ZERO_RATED" ? row.importType : "TAXABLE") as SrbImportType,
      hsCode: typeof row.hsCode === "string" ? row.hsCode : "",
      stRatePercent: typeof row.stRatePercent === "number" && Number.isFinite(row.stRatePercent) ? row.stRatePercent : 18,
      taxableValue: safe(row.taxableValue),
      salesTaxPaid: safe(row.salesTaxPaid),
      valueAdditionTaxPaid: safe(row.valueAdditionTaxPaid),
      nonCreditableInput: typeof row.nonCreditableInput === "number" && Number.isSafeInteger(row.nonCreditableInput) && row.nonCreditableInput >= 0 ? row.nonCreditableInput : null,
      fedPaid: safe(row.fedPaid),
    }));

  const rawAssets = Array.isArray(value.annexEAssets) ? value.annexEAssets : [];
  fallback.annexEAssets = rawAssets
    .filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === "object")
    .slice(0, MAX_SRB_ANNEX_ROWS)
    .map((row) => ({
      id: typeof row.id === "string" ? row.id : "",
      supplierNtn: typeof row.supplierNtn === "string" ? row.supplierNtn : "",
      supplierName: typeof row.supplierName === "string" ? row.supplierName : "",
      sourceType: row.sourceType === "IMPORT" ? "IMPORT" : "LOCAL",
      docType: row.docType === "GD" ? "GD" : "PI",
      docNo: typeof row.docNo === "string" ? row.docNo : "",
      docDate: typeof row.docDate === "string" && isValidIso(row.docDate) ? row.docDate : "",
      hsCode: typeof row.hsCode === "string" ? row.hsCode : "",
      isChapter84Or85: row.isChapter84Or85 !== false,
      ratePercent: typeof row.ratePercent === "number" && Number.isFinite(row.ratePercent) ? row.ratePercent : 18,
      valueExclTax: safe(row.valueExclTax),
      salesTaxInvolved: safe(row.salesTaxInvolved),
      nonCreditableInput: safe(row.nonCreditableInput),
      exclusiveTaxableUse: row.exclusiveTaxableUse !== false,
    }));

  const rawC1 = Array.isArray(value.annexC1Collections) ? value.annexC1Collections : [];
  fallback.annexC1Collections = rawC1
    .filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === "object")
    .slice(0, MAX_SRB_ANNEX_ROWS)
    .map((row) => ({
      id: typeof row.id === "string" ? row.id : "",
      role: (row.role === "PROVIDER_CREDIT" ? "PROVIDER_CREDIT" : "COLLECTION_AGENT") as SrbCollectionRole,
      scheme: (typeof row.scheme === "string" ? row.scheme : "FOOD_DELIVERY_REGISTERED") as SrbCollectionScheme,
      counterpartyNtn: typeof row.counterpartyNtn === "string" ? row.counterpartyNtn : "",
      counterpartyName: typeof row.counterpartyName === "string" ? row.counterpartyName : "",
      cpc: typeof row.cpc === "string" ? row.cpc : "",
      docNo: typeof row.docNo === "string" ? row.docNo : "",
      docDate: typeof row.docDate === "string" && isValidIso(row.docDate) ? row.docDate : "",
      grossValue: safe(row.grossValue),
      baseTaxRatePercent: typeof row.baseTaxRatePercent === "number" && Number.isFinite(row.baseTaxRatePercent) ? row.baseTaxRatePercent : 15,
      collectionRatePercent: typeof row.collectionRatePercent === "number" && Number.isFinite(row.collectionRatePercent) ? row.collectionRatePercent : 50,
      taxCollected: safe(row.taxCollected),
    }));

  const rawOptions = Array.isArray(value.optionElections) ? value.optionElections : [];
  fallback.optionElections = Array.from(
    new Set(rawOptions.filter((c): c is SrbOptionFormCode => typeof c === "string" && VALID_OPTION_CODES.has(c))),
  ).sort() as SrbOptionFormCode[];

  fallback.posIntegrated = value.posIntegrated === true;
  fallback.posInvoiceCount = typeof value.posInvoiceCount === "number" && Number.isInteger(value.posInvoiceCount) && value.posInvoiceCount >= 0 ? value.posInvoiceCount : 0;

  const rawSplits = Array.isArray(value.interProvinceSplits) ? value.interProvinceSplits : [];
  fallback.interProvinceSplits = rawSplits
    .filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === "object")
    .slice(0, MAX_SRB_ANNEX_ROWS)
    .map((row) => ({
      id: typeof row.id === "string" ? row.id : "",
      description: typeof row.description === "string" ? row.description : "",
      cpc: typeof row.cpc === "string" ? row.cpc : "",
      originProvince: (typeof row.originProvince === "string" ? row.originProvince : "SINDH") as SrbProvinceCode,
      destinationProvince: (typeof row.destinationProvince === "string" ? row.destinationProvince : "PUNJAB") as SrbProvinceCode,
      isCompany: row.isCompany !== false,
      totalValue: safe(row.totalValue),
      sindhSharePercent: (row.sindhSharePercent === 0 || row.sindhSharePercent === 50 || row.sindhSharePercent === 100 ? row.sindhSharePercent : 50),
      sindhValue: safe(row.sindhValue),
      outOfSindhValue: safe(row.outOfSindhValue),
      totalInputTax: safe(row.totalInputTax),
      disallowedInputTax: safe(row.disallowedInputTax),
    }));

  return fallback;
}

/**
 * Best-effort numeric conversion of an unsaved figures form so the UI can
 * show a live Rule 22 apportionment preview even before the step is saved.
 */
export function figuresForRule22Preview(form: SrbFiguresForm): SrbFigures {
  const out = emptySrbFigures();
  for (const field of SRB_FIGURE_FIELDS) {
    const p = toPaisa(form.amounts[field.key]);
    if (p !== null && p >= 0 && p <= MAX_FIGURE_PAISA) out[field.key] = p;
  }
  out.carryForwardCapital14 = form.carryForwardCapital14 !== false;
  out.rule22AutoApportion = form.rule22AutoApportion === true;
  out.amended = form.amended === true;
  out.exports = form.exports.map((row, i) => {
    const amountPkr = toPaisa(row.amountPkr);
    return {
      id: `preview-${i + 1}`,
      buyerName: row.buyerName,
      country: row.country,
      cpc: row.cpc,
      docNo: row.docNo,
      docDate: row.docDate,
      amountPkr: amountPkr !== null && amountPkr > 0 && amountPkr <= MAX_FIGURE_PAISA ? amountPkr : 0,
    };
  });
  out.interProvinceSplits = (form.interProvinceSplits ?? []).map((row, i) => {
    const checked = checkInterProvinceSplit(row as RawInterProvinceRow, { id: `preview-pop-${i + 1}` });
    if (checked.ok) return checked.entry;
    return {
      id: `preview-pop-${i + 1}`,
      description: row.description,
      cpc: row.cpc,
      originProvince: (row.originProvince || "SINDH") as SrbProvinceCode,
      destinationProvince: (row.destinationProvince || "PUNJAB") as SrbProvinceCode,
      isCompany: row.isCompany,
      totalValue: 0,
      sindhSharePercent: 50,
      sindhValue: 0,
      outOfSindhValue: 0,
      totalInputTax: 0,
      disallowedInputTax: 0,
    };
  });
  return out;
}
