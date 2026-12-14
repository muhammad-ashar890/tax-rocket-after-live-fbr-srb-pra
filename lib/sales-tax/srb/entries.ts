/**
 * Reading and checking one Annex-C sale, Annex-A purchase or Annex-D export
 * that the user typed or imported.
 *
 * The same functions run when a line is saved and again every time the month
 * is read, so a stored line can never slip past a rule that was added later.
 * Messages are plain English: what is wrong and what to do.
 */

import { firstDayOfMonth, isValidIso, lastDayOfMonth } from "../dates";
import { formatRupees, toPaisa, type Paisa } from "../money";
import {
  allSelectableRatesForCpc,
  computeInterProvinceSplit,
  expectedTax,
  findAnyRateOption,
  findCpc,
  normalizeCpcCode,
  type SrbCollectionScheme,
  type SrbProvinceCode,
  type SrbRateOption,
} from "../rules/srb-services";
import type { IsoDate, TaxPeriod } from "../types";
import type {
  SrbAnnexBEntry,
  SrbAnnexC1Entry,
  SrbAnnexEEntry,
  SrbAnnexEInstallmentView,
  SrbAnnexESourceType,
  SrbBuyerType,
  SrbCollectionRole,
  SrbExportEntry,
  SrbImportType,
  SrbInputAttribution,
  SrbInterProvinceRow,
  SrbPurchaseDocType,
  SrbPurchaseEntry,
  SrbPurchaseKind,
  SrbPurchasePaymentMode,
  SrbPurchasePaymentRef,
  SrbSaleDocType,
  SrbSaleEntry,
  SrbSupplierType,
} from "./types";

/** Whole rupees of difference allowed between the tax on an invoice and the tax the rate gives. */
export const SRB_TAX_TOLERANCE_PAISA = 100;
/** Unregistered end consumers may be grouped on one line under this number (Annex-C notes). */
export const SRB_UNREGISTERED_BUYER_NTN = "99999981";
/** An input tax claim may be carried into this many tax periods after the invoice month (rule 22(1)). */
export const SRB_CLAIM_WINDOW_MONTHS = 6;

export type FieldErrors = Record<string, string>;
export type CheckResult<T> =
  | { ok: true; entry: T }
  | { ok: false; errors: FieldErrors; first: string };

/** What a form sends. Everything is text so a half-typed form can be checked. */
export type RawSale = Partial<Record<
  | "buyerNtn" | "buyerName" | "buyerType" | "docType" | "docNo" | "docDate" | "cpc"
  | "rateId" | "valueExclTax" | "salesTax" | "stWithheld" | "units" | "squareYards"
  | "squareFeet" | "originalDocNo" | "reason",
  unknown
>>;
export type RawPurchase = Partial<Record<
  | "supplierNtn" | "supplierName" | "supplierType" | "docType" | "docNo" | "docDate"
  | "kind" | "cpc" | "hsCode" | "rateId" | "goodsRatePercent" | "valueExclTax"
  | "salesTax" | "nonCreditable" | "nonCreditableReason" | "stWithheldAsAgent"
  | "attribution" | "paymentMode" | "paymentBank" | "paymentRefNo" | "paymentDate"
  | "originalDocNo" | "reason",
  unknown
>>;
export type RawExport = Partial<Record<
  "buyerName" | "country" | "cpc" | "docNo" | "docDate" | "amountPkr",
  unknown
>>;

const text = (value: unknown, max: number): string =>
  String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);

/** Digits only; registration numbers are compared and stored without dashes. */
export function cleanRegistration(value: unknown): string {
  return String(value ?? "").replace(/\D/g, "");
}

export function newEntryId(): string {
  // A random id is enough: it only tells two lines of one month apart.
  const bytes = new Uint8Array(9);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function money(raw: unknown): Paisa | null {
  if (raw === "" || raw === null || raw === undefined) return null;
  return toPaisa(raw);
}

function count(raw: unknown): number | null {
  if (raw === "" || raw === null || raw === undefined) return null;
  const n = Number(String(raw).replace(/,/g, ""));
  return Number.isFinite(n) && n >= 0 ? n : Number.NaN;
}

/** The first day an input tax claim made in `period` may reach back to. */
export function earliestClaimDate(period: TaxPeriod): IsoDate {
  let year = period.year;
  let month = period.month - SRB_CLAIM_WINDOW_MONTHS;
  while (month < 1) {
    month += 12;
    year -= 1;
  }
  return firstDayOfMonth({ year, month });
}

function result<T>(errors: FieldErrors, entry: T): CheckResult<T> {
  const keys = Object.keys(errors);
  if (keys.length === 0) return { ok: true, entry };
  return { ok: false, errors, first: errors[keys[0]] };
}

function checkNtn(label: string, value: string, errors: FieldErrors, field: string) {
  if (!value) {
    errors[field] = `${label} is empty. Enter the NTN or CNIC (digits only).`;
  } else if (value.length < 7 || value.length > 15) {
    errors[field] = `${label} should be 7 to 15 digits. Check the number.`;
  }
}

function checkCpc(
  cpcRaw: unknown,
  errors: FieldErrors,
  field = "cpc",
): string {
  const code = normalizeCpcCode(cpcRaw);
  if (!code) {
    errors[field] = "The service code (CPC) is empty. Search for the service and pick its code.";
  } else if (!findCpc(code)) {
    errors[field] = `${code} is not a service code in the SRB list (CPC version 2.1). Search for the service and pick its code.`;
  }
  return code;
}

function checkRate(
  cpc: string,
  rateIdRaw: unknown,
  asOf: IsoDate,
  errors: FieldErrors,
  opts: { includeExempt: boolean },
): SrbRateOption | null {
  const rateId = text(rateIdRaw, 40);
  if (!rateId) {
    errors.rateId = "Choose the rate that applies to this service.";
    return null;
  }
  const option = findAnyRateOption(rateId, asOf);
  if (!option || (!opts.includeExempt && option.part === "exempt")) {
    errors.rateId = "This rate is not in force for the month of this return. Choose the rate again.";
    return null;
  }
  const allowed = cpc
    ? allSelectableRatesForCpc(cpc, asOf, {
        includeExempt: opts.includeExempt,
        includeNotifications: true,
      })
    : [];
  if (cpc && !allowed.some((o) => o.id === option.id)) {
    errors.rateId = "This rate does not apply to the service code you chose. Choose the rate again.";
    return null;
  }
  return option;
}

function taxMismatchMessage(option: SrbRateOption, expected: Paisa, value: Paisa): string {
  if (option.basis === "percent") {
    const percent = Math.round((option.rate ?? 0) * 10000) / 100;
    return `The tax should be ${formatRupees(expected)} (${percent}% of ${formatRupees(value)}). Check the rate or the amounts.`;
  }
  return `The tax should be ${formatRupees(expected)} for the bills, persons or area you entered. Check the amounts.`;
}

// ---------------------------------------------------------------------------
// Annex-C: sales
// ---------------------------------------------------------------------------

const SALE_DOC_TYPES: SrbSaleDocType[] = ["SI", "CN", "DN"];
const BUYER_TYPES: SrbBuyerType[] = ["END_CONSUMER", "INTERMEDIARY"];

export function checkSale(
  raw: RawSale,
  period: TaxPeriod,
  keep: { id?: string; origin?: "typed" | "file" } = {},
): CheckResult<SrbSaleEntry> {
  const errors: FieldErrors = {};
  const asOf = lastDayOfMonth(period);

  const docType = text(raw.docType, 4) as SrbSaleDocType;
  if (!SALE_DOC_TYPES.includes(docType)) errors.docType = "Choose sale invoice, credit note or debit note.";

  const buyerType = text(raw.buyerType, 20) as SrbBuyerType;
  if (!BUYER_TYPES.includes(buyerType)) errors.buyerType = "Choose whether the buyer is an end consumer or an intermediary.";

  const buyerNtn = cleanRegistration(raw.buyerNtn);
  checkNtn("The buyer's NTN or CNIC", buyerNtn, errors, "buyerNtn");
  const buyerName = text(raw.buyerName, 120);
  if (!buyerName) errors.buyerName = "The buyer's name is empty.";

  const docNo = text(raw.docNo, 40);
  if (!docNo) errors.docNo = "The invoice number is empty.";

  const docDate = text(raw.docDate, 10);
  if (!isValidIso(docDate)) {
    errors.docDate = "Enter the invoice date as a real date.";
  } else if (docDate < firstDayOfMonth(period) || docDate > lastDayOfMonth(period)) {
    errors.docDate = "This date is outside the month of the return. Annex-C lists only the sales of the return month.";
  }

  const cpc = checkCpc(raw.cpc, errors);
  const option = checkRate(cpc, raw.rateId, asOf, errors, { includeExempt: true });

  const value = money(raw.valueExclTax);
  if (value === null) errors.valueExclTax = "The value excluding tax is empty or not an amount.";
  else if (value <= 0) errors.valueExclTax = "The value excluding tax must be more than zero. For a credit note, enter the amount as a positive number.";

  const units = count(raw.units);
  const squareYards = count(raw.squareYards);
  const squareFeet = count(raw.squareFeet);
  for (const [field, n, label] of [
    ["units", units, "The number of bills or persons"],
    ["squareYards", squareYards, "The land area in square yards"],
    ["squareFeet", squareFeet, "The covered area in square feet"],
  ] as const) {
    if (Number.isNaN(n)) errors[field] = `${label} is not a valid number.`;
  }
  if (option && !errors.units && !errors.squareYards && !errors.squareFeet) {
    if ((option.basis === "per_bill" || option.basis === "per_person") && (units === null || units <= 0)) {
      errors.units = option.basis === "per_bill"
        ? "Enter the number of bills. This rate is charged for each bill."
        : "Enter the number of persons. This rate is charged for each person.";
    }
    if (option.basis === "property_developer" && (squareYards === null || squareFeet === null)) {
      errors.squareYards = "Enter the land area in square yards and the covered area in square feet. Enter 0 where there is none.";
    }
  }

  const salesTax = money(raw.salesTax);
  if (salesTax === null) errors.salesTax = "The sales tax is empty or not an amount. Enter 0 if there is none.";
  else if (salesTax < 0) errors.salesTax = "The sales tax cannot be negative. For a credit note, enter the amount as a positive number.";
  if (option && value !== null && salesTax !== null && !errors.salesTax && !errors.units && !errors.squareYards) {
    const expected = expectedTax(option, value, {
      units: units ?? undefined,
      squareYards: squareYards ?? undefined,
      squareFeet: squareFeet ?? undefined,
    });
    if (expected !== null && Math.abs(salesTax - expected) > SRB_TAX_TOLERANCE_PAISA) {
      errors.salesTax = taxMismatchMessage(option, expected, value);
    }
  }

  const stWithheld = money(raw.stWithheld) ?? 0;
  if (money(raw.stWithheld) === null && String(raw.stWithheld ?? "").trim() !== "") {
    errors.stWithheld = "The tax withheld by the buyer is not an amount.";
  } else if (stWithheld < 0) {
    errors.stWithheld = "The tax withheld by the buyer cannot be negative.";
  } else if (salesTax !== null && stWithheld > salesTax) {
    errors.stWithheld = "The tax withheld by the buyer is more than the sales tax on the invoice.";
  }

  const originalDocNo = text(raw.originalDocNo, 40);
  const reason = text(raw.reason, 200);
  if (docType === "CN" || docType === "DN") {
    if (!originalDocNo) errors.originalDocNo = "Enter the number of the invoice this note corrects.";
    if (!reason) errors.reason = "Enter the reason for the note.";
  }

  const entry: SrbSaleEntry = {
    id: keep.id ?? newEntryId(),
    origin: keep.origin ?? "typed",
    buyerNtn,
    buyerName,
    buyerType,
    docType,
    docNo,
    docDate: docDate as IsoDate,
    cpc,
    rateId: option?.id ?? text(raw.rateId, 40),
    valueExclTax: value ?? 0,
    salesTax: salesTax ?? 0,
    stWithheld,
    units,
    squareYards,
    squareFeet,
    originalDocNo: docType === "SI" ? "" : originalDocNo,
    reason: docType === "SI" ? "" : reason,
  };
  return result(errors, entry);
}

// ---------------------------------------------------------------------------
// Annex-A: purchases
// ---------------------------------------------------------------------------

const PURCHASE_DOC_TYPES: SrbPurchaseDocType[] = ["PI", "CN", "DN"];
const SUPPLIER_TYPES: SrbSupplierType[] = ["REGISTERED", "UNREGISTERED"];
const PURCHASE_KINDS: SrbPurchaseKind[] = ["SERVICES", "GOODS"];

export function checkPurchase(
  raw: RawPurchase,
  period: TaxPeriod,
  keep: { id?: string; origin?: "typed" | "file" } = {},
): CheckResult<SrbPurchaseEntry> {
  const errors: FieldErrors = {};
  const asOf = lastDayOfMonth(period);

  const docType = text(raw.docType, 4) as SrbPurchaseDocType;
  if (!PURCHASE_DOC_TYPES.includes(docType)) errors.docType = "Choose purchase invoice, credit note or debit note.";

  const supplierType = text(raw.supplierType, 20) as SrbSupplierType;
  if (!SUPPLIER_TYPES.includes(supplierType)) errors.supplierType = "Choose whether the supplier is registered or unregistered.";

  const supplierNtn = cleanRegistration(raw.supplierNtn);
  if (supplierType === "REGISTERED" || supplierNtn) {
    checkNtn("The supplier's NTN or CNIC", supplierNtn, errors, "supplierNtn");
  }
  const supplierName = text(raw.supplierName, 120);
  if (!supplierName) errors.supplierName = "The supplier's name is empty.";

  const docNo = text(raw.docNo, 40);
  if (!docNo) errors.docNo = "The invoice number is empty.";

  const docDate = text(raw.docDate, 10);
  if (!isValidIso(docDate)) {
    errors.docDate = "Enter the invoice date as a real date.";
  } else if (docDate > lastDayOfMonth(period)) {
    errors.docDate = "This invoice is dated after the return month, so it cannot be claimed in this return.";
  } else if (docDate < earliestClaimDate(period)) {
    errors.docDate = `This invoice is more than ${SRB_CLAIM_WINDOW_MONTHS} months older than the return month. Input tax can be claimed only in the invoice month or the ${SRB_CLAIM_WINDOW_MONTHS} months after it.`;
  }

  const kind = text(raw.kind, 10) as SrbPurchaseKind;
  if (!PURCHASE_KINDS.includes(kind)) errors.kind = "Choose whether you bought services or goods.";

  let cpc = "";
  let hsCode = "";
  let option: SrbRateOption | null = null;
  let goodsRate: number | null = null;
  if (kind === "SERVICES") {
    cpc = checkCpc(raw.cpc, errors);
    option = checkRate(cpc, raw.rateId, asOf, errors, { includeExempt: false });
  } else if (kind === "GOODS") {
    hsCode = text(raw.hsCode, 20).replace(/[^0-9.]/g, "");
    if (!hsCode) errors.hsCode = "The HS code of the goods is empty.";
    const percent = count(raw.goodsRatePercent);
    if (percent === null || Number.isNaN(percent)) {
      errors.goodsRatePercent = "Enter the sales tax rate on the supplier's invoice, for example 18.";
    } else if (percent > 50) {
      errors.goodsRatePercent = "This rate is too high. Enter the percentage shown on the invoice, for example 18.";
    } else {
      goodsRate = Math.round(percent * 100) / 10000;
    }
  }

  const value = money(raw.valueExclTax);
  if (value === null) errors.valueExclTax = "The value excluding tax is empty or not an amount.";
  else if (value <= 0) errors.valueExclTax = "The value excluding tax must be more than zero. For a credit note, enter the amount as a positive number.";

  const salesTax = money(raw.salesTax);
  if (salesTax === null) errors.salesTax = "The sales tax is empty or not an amount. Enter 0 if there is none.";
  else if (salesTax < 0) errors.salesTax = "The sales tax cannot be negative. For a credit note, enter the amount as a positive number.";
  if (value !== null && salesTax !== null && !errors.salesTax) {
    let expected: Paisa | null = null;
    if (option && option.basis === "percent") expected = expectedTax(option, value);
    if (goodsRate !== null) expected = expectedTax({ basis: "percent", rate: goodsRate } as SrbRateOption, value);
    if (expected !== null && Math.abs(salesTax - expected) > SRB_TAX_TOLERANCE_PAISA) {
      errors.salesTax = `The tax should be ${formatRupees(expected)} for this rate and value. Check the rate or the amounts.`;
    }
  }

  let nonCreditable = money(raw.nonCreditable) ?? 0;
  let nonCreditableReason = text(raw.nonCreditableReason, 2) as SrbPurchaseEntry["nonCreditableReason"];
  if (String(raw.nonCreditable ?? "").trim() !== "" && money(raw.nonCreditable) === null) {
    errors.nonCreditable = "The non-creditable tax is not an amount.";
  } else if (nonCreditable < 0) {
    errors.nonCreditable = "The non-creditable tax cannot be negative.";
  } else if (salesTax !== null && nonCreditable > salesTax) {
    errors.nonCreditable = "The non-creditable tax is more than the sales tax on the invoice.";
  }
  if (supplierType === "UNREGISTERED" && salesTax !== null) {
    // No credit can be claimed on tax shown by an unregistered supplier.
    nonCreditable = salesTax;
    nonCreditableReason = salesTax > 0 ? "3" : "";
    delete errors.nonCreditable;
  } else if (!errors.nonCreditable) {
    if (nonCreditable > 0 && !["1", "2", "3", "4"].includes(nonCreditableReason)) {
      errors.nonCreditableReason = "Choose the reason the tax cannot be claimed.";
    }
    if (nonCreditable === 0) nonCreditableReason = "";
  }

  const stWithheldAsAgent = money(raw.stWithheldAsAgent) ?? 0;
  if (String(raw.stWithheldAsAgent ?? "").trim() !== "" && money(raw.stWithheldAsAgent) === null) {
    errors.stWithheldAsAgent = "The tax you withheld is not an amount.";
  } else if (stWithheldAsAgent < 0) {
    errors.stWithheldAsAgent = "The tax you withheld cannot be negative.";
  } else if (salesTax !== null && stWithheldAsAgent > salesTax) {
    errors.stWithheldAsAgent = "The tax you withheld is more than the sales tax on the invoice.";
  }

  const originalDocNo = text(raw.originalDocNo, 40);
  const reason = text(raw.reason, 200);
  if (docType === "CN" || docType === "DN") {
    if (!originalDocNo) errors.originalDocNo = "Enter the number of the invoice this note corrects.";
    if (!reason) errors.reason = "Enter the reason for the note.";
  }

  const rawAttribution = text(raw.attribution, 20);
  let attribution: SrbInputAttribution | undefined;
  if (rawAttribution !== "") {
    if (rawAttribution === "COMMON" || rawAttribution === "TAXABLE" || rawAttribution === "INADMISSIBLE") {
      attribution = rawAttribution;
    } else {
      errors.attribution = "Choose whether this purchase was used for standard taxable services, reduced/exempt services, or common across both.";
    }
  }

  const paymentModes: SrbPurchasePaymentMode[] = ["IBFT", "CHEQUE", "PAY_ORDER", "ONLINE"];
  const rawPayMode = text(raw.paymentMode, 20);
  const rawPayBank = text(raw.paymentBank, 80);
  const rawPayRef = text(raw.paymentRefNo, 60);
  const rawPayDate = text(raw.paymentDate, 10);
  let paymentRef: SrbPurchasePaymentRef | undefined;
  if (rawPayMode || rawPayBank || rawPayRef || rawPayDate) {
    const mode = (rawPayMode || "IBFT") as SrbPurchasePaymentMode;
    if (!paymentModes.includes(mode)) {
      errors.paymentMode = "Choose IBFT, Cheque, Pay Order, or Online banking.";
    }
    if (!rawPayRef) {
      errors.paymentRefNo = "Enter the cheque, IBFT, or pay order reference number.";
    }
    if (!isValidIso(rawPayDate)) {
      errors.paymentDate = "Enter the banking payment date as YYYY-MM-DD.";
    }
    if (!errors.paymentMode && !errors.paymentRefNo && !errors.paymentDate) {
      paymentRef = {
        mode,
        bankName: rawPayBank,
        refNo: rawPayRef,
        paidDate: rawPayDate as IsoDate,
      };
    }
  }

  const entry: SrbPurchaseEntry = {
    id: keep.id ?? newEntryId(),
    origin: keep.origin ?? "typed",
    supplierNtn,
    supplierName,
    supplierType,
    docType,
    docNo,
    docDate: docDate as IsoDate,
    kind,
    cpc,
    hsCode,
    rateId: option?.id ?? "",
    goodsRate,
    valueExclTax: value ?? 0,
    salesTax: salesTax ?? 0,
    nonCreditable,
    nonCreditableReason,
    stWithheldAsAgent,
    ...(attribution ? { attribution } : {}),
    ...(paymentRef ? { paymentRef } : {}),
    originalDocNo: docType === "PI" ? "" : originalDocNo,
    reason: docType === "PI" ? "" : reason,
  };
  return result(errors, entry);
}

// ---------------------------------------------------------------------------
// Annex-D: exports
// ---------------------------------------------------------------------------

export function checkExport(
  raw: RawExport,
  period: TaxPeriod,
  keep: { id?: string } = {},
): CheckResult<SrbExportEntry> {
  const errors: FieldErrors = {};
  const buyerName = text(raw.buyerName, 120);
  if (!buyerName) errors.buyerName = "The foreign buyer's name is empty.";
  const country = text(raw.country, 60);
  if (!country) errors.country = "The buyer's country is empty.";
  const cpc = checkCpc(raw.cpc, errors);
  const docNo = text(raw.docNo, 40);
  if (!docNo) errors.docNo = "The invoice number is empty.";
  const docDate = text(raw.docDate, 10);
  if (!isValidIso(docDate)) {
    errors.docDate = "Enter the invoice date as a real date.";
  } else if (docDate < firstDayOfMonth(period) || docDate > lastDayOfMonth(period)) {
    errors.docDate = "This date is outside the month of the return.";
  }
  const amount = money(raw.amountPkr);
  if (amount === null) errors.amountPkr = "The amount in rupees is empty or not an amount.";
  else if (amount <= 0) errors.amountPkr = "The amount must be more than zero.";
  const entry: SrbExportEntry = {
    id: keep.id ?? newEntryId(),
    buyerName,
    country,
    cpc,
    docNo,
    docDate: docDate as IsoDate,
    amountPkr: amount ?? 0,
  };
  return result(errors, entry);
}

/** The reason codes as printed in the notes of Annex-A. */
export const SRB_NON_CREDITABLE_REASONS: ReadonlyArray<{ code: "1" | "2" | "3" | "4"; label: string }> = [
  { code: "1", label: "Reduced-rate credit disallowed" },
  { code: "2", label: "\"Up to 15%\" credit allowed" },
  { code: "3", label: "Unregistered supplier, credit disallowed" },
  { code: "4", label: "\"Up to 19.5%\" credit allowed" },
];

// ---------------------------------------------------------------------------
// Annex-B: GD Imports (Row 2)
// ---------------------------------------------------------------------------

export type RawAnnexBImport = Partial<Record<
  | "collectorate" | "gdType" | "gdNo" | "gdDate" | "importType" | "hsCode"
  | "stRatePercent" | "taxableValue" | "salesTaxPaid" | "valueAdditionTaxPaid" | "nonCreditableInput" | "fedPaid",
  unknown
>>;

const IMPORT_TYPES: SrbImportType[] = ["TAXABLE", "COMMERCIAL", "EXEMPT", "ZERO_RATED"];

export function checkAnnexBImport(
  raw: RawAnnexBImport,
  period: TaxPeriod,
  keep: { id?: string } = {},
): CheckResult<SrbAnnexBEntry> {
  const errors: FieldErrors = {};
  const collectorate = text(raw.collectorate, 40).toUpperCase() || "KAPR";
  const gdType = text(raw.gdType, 16).toUpperCase() || "IM";
  const gdNo = text(raw.gdNo, 40);
  if (!gdNo) errors.gdNo = "Enter the GD / CRN number.";

  const gdDate = text(raw.gdDate, 10);
  if (!isValidIso(gdDate)) {
    errors.gdDate = "Enter the GD date as a real date.";
  } else if (gdDate > lastDayOfMonth(period)) {
    errors.gdDate = "This GD date is after the return month.";
  } else if (gdDate < earliestClaimDate(period)) {
    errors.gdDate = `This GD is more than ${SRB_CLAIM_WINDOW_MONTHS} months older than the return month.`;
  }

  const importType = (text(raw.importType, 20) || "TAXABLE") as SrbImportType;
  if (!IMPORT_TYPES.includes(importType)) {
    errors.importType = "Choose Taxable, Commercial, Exempt or Zero Rated.";
  }

  const hsCode = text(raw.hsCode, 20).replace(/[^0-9.]/g, "");
  if (!/\d/.test(hsCode)) errors.hsCode = "Enter the HS code shown on the GD.";
  const stRate = String(raw.stRatePercent ?? "").trim() ? count(raw.stRatePercent) : null;
  const stRatePercent = stRate ?? 0;
  if (stRate === null || Number.isNaN(stRatePercent) || stRatePercent < 0 || stRatePercent > 50) {
    errors.stRatePercent = "Enter the sales tax percentage shown on the GD (0 to 50).";
  }

  const taxableValue = money(raw.taxableValue);
  if (taxableValue === null || taxableValue <= 0) {
    errors.taxableValue = "Enter the taxable import value in rupees (more than zero).";
  }

  const salesTaxPaid = money(raw.salesTaxPaid) ?? 0;
  if (String(raw.salesTaxPaid ?? "").trim() === "") {
    errors.salesTaxPaid = "Enter sales tax paid on the GD, or 0.";
  } else if (money(raw.salesTaxPaid) === null) {
    errors.salesTaxPaid = "Sales tax paid at import stage is not a valid amount.";
  } else if (salesTaxPaid < 0) {
    errors.salesTaxPaid = "Sales tax paid cannot be negative.";
  }

  const valueAdditionTaxPaid = money(raw.valueAdditionTaxPaid) ?? 0;
  if (String(raw.valueAdditionTaxPaid ?? "").trim() !== "" && money(raw.valueAdditionTaxPaid) === null) {
    errors.valueAdditionTaxPaid = "Value addition tax is not a valid amount.";
  } else if (valueAdditionTaxPaid < 0) {
    errors.valueAdditionTaxPaid = "Value addition tax cannot be negative.";
  }

  const nonCreditableInput = money(raw.nonCreditableInput);
  if (nonCreditableInput === null) {
    errors.nonCreditableInput = "Review the import taxes and enter the non-creditable amount, or 0.";
  } else if (nonCreditableInput < 0 || !Number.isSafeInteger(salesTaxPaid + valueAdditionTaxPaid) || nonCreditableInput > salesTaxPaid + valueAdditionTaxPaid) {
    errors.nonCreditableInput = "The non-creditable amount must be between 0 and the entered sales and value addition tax total.";
  }

  if ((importType === "EXEMPT" || importType === "ZERO_RATED") && (salesTaxPaid > 0 || valueAdditionTaxPaid > 0 || stRatePercent > 0)) {
    errors.importType = "Exempt or zero-rated imports cannot have a positive rate or tax in this estimate. Check the GD and import type.";
  }

  const fedPaid = money(raw.fedPaid) ?? 0;
  if (String(raw.fedPaid ?? "").trim() !== "" && money(raw.fedPaid) === null) {
    errors.fedPaid = "FED paid at import stage is not a valid amount.";
  } else if (fedPaid < 0) {
    errors.fedPaid = "FED paid cannot be negative.";
  }

  const entry: SrbAnnexBEntry = {
    id: keep.id ?? newEntryId(),
    collectorate,
    gdType,
    gdNo,
    gdDate: gdDate as IsoDate,
    importType,
    hsCode,
    stRatePercent: Number.isFinite(stRatePercent) ? stRatePercent : 0,
    taxableValue: taxableValue ?? 0,
    salesTaxPaid,
    valueAdditionTaxPaid,
    nonCreditableInput,
    fedPaid,
  };
  return result(errors, entry);
}

// ---------------------------------------------------------------------------
// Annex-E: Chapter 84/85 Capital Goods & Machinery (s.15B 1/12th -> Row 3)
// ---------------------------------------------------------------------------

export type RawAnnexEAsset = Partial<Record<
  | "supplierNtn" | "supplierName" | "sourceType" | "docType" | "docNo" | "docDate"
  | "hsCode" | "isChapter84Or85" | "ratePercent" | "valueExclTax"
  | "salesTaxInvolved" | "nonCreditableInput" | "exclusiveTaxableUse",
  unknown
>>;

export function isHsChapter84Or85(hsCodeRaw: string): boolean {
  const digits = String(hsCodeRaw ?? "").replace(/\D/g, "");
  return digits.startsWith("84") || digits.startsWith("85");
}

/**
 * Computes this return period's installment credit u/s 15B (12 equal monthly
 * installments for Chapter 84/85 capital goods, or full single adjustment for
 * non-84/85 fixed assets) subject to exclusive taxable use under s.15A(1)(f).
 */
export function computeAnnexEInstallment(
  entry: SrbAnnexEEntry,
  period: TaxPeriod,
): SrbAnnexEInstallmentView {
  const taxInvolved = Number.isFinite(entry.salesTaxInvolved) ? entry.salesTaxInvolved : 0;
  const nonCred = Number.isFinite(entry.nonCreditableInput) ? entry.nonCreditableInput : 0;
  const totalAdmissible = Math.max(0, taxInvolved - nonCred);
  const totalInstallments = entry.isChapter84Or85 ? 12 : 1;

  if (!entry.exclusiveTaxableUse || totalAdmissible <= 0) {
    return {
      entryId: entry.id,
      docNo: entry.docNo,
      hsCode: entry.hsCode,
      installmentNo: 0,
      totalInstallments,
      totalAdmissible,
      priorClaimed: 0,
      thisMonthCredit: 0,
      balanceRemaining: 0,
      status: "excluded_non_exclusive",
    };
  }

  const acqYear = Number(entry.docDate.slice(0, 4));
  const acqMonth = Number(entry.docDate.slice(5, 7));
  if (!Number.isFinite(acqYear) || !Number.isFinite(acqMonth)) {
    return {
      entryId: entry.id,
      docNo: entry.docNo,
      hsCode: entry.hsCode,
      installmentNo: 0,
      totalInstallments,
      totalAdmissible,
      priorClaimed: 0,
      thisMonthCredit: 0,
      balanceRemaining: totalAdmissible,
      status: "future",
    };
  }

  const k = (period.year - acqYear) * 12 + (period.month - acqMonth) + 1;
  if (k < 1) {
    return {
      entryId: entry.id,
      docNo: entry.docNo,
      hsCode: entry.hsCode,
      installmentNo: 0,
      totalInstallments,
      totalAdmissible,
      priorClaimed: 0,
      thisMonthCredit: 0,
      balanceRemaining: totalAdmissible,
      status: "future",
    };
  }

  if (k > totalInstallments) {
    return {
      entryId: entry.id,
      docNo: entry.docNo,
      hsCode: entry.hsCode,
      installmentNo: totalInstallments,
      totalInstallments,
      totalAdmissible,
      priorClaimed: totalAdmissible,
      thisMonthCredit: 0,
      balanceRemaining: 0,
      status: "completed",
    };
  }

  if (totalInstallments === 1) {
    return {
      entryId: entry.id,
      docNo: entry.docNo,
      hsCode: entry.hsCode,
      installmentNo: 1,
      totalInstallments: 1,
      totalAdmissible,
      priorClaimed: 0,
      thisMonthCredit: totalAdmissible,
      balanceRemaining: 0,
      status: "active",
    };
  }

  const base = Math.round(totalAdmissible / 12);
  const priorClaimed = Math.min(totalAdmissible, base * (k - 1));
  const thisMonthCredit =
    k === 12
      ? Math.max(0, totalAdmissible - priorClaimed)
      : Math.min(base, Math.max(0, totalAdmissible - priorClaimed));
  const balanceRemaining = Math.max(0, totalAdmissible - priorClaimed - thisMonthCredit);

  return {
    entryId: entry.id,
    docNo: entry.docNo,
    hsCode: entry.hsCode,
    installmentNo: k,
    totalInstallments: 12,
    totalAdmissible,
    priorClaimed,
    thisMonthCredit,
    balanceRemaining,
    status: "active",
  };
}

export function checkAnnexEAsset(
  raw: RawAnnexEAsset,
  period: TaxPeriod,
  keep: { id?: string } = {},
): CheckResult<SrbAnnexEEntry> {
  const errors: FieldErrors = {};
  const sourceType = (text(raw.sourceType, 10) || "LOCAL") as SrbAnnexESourceType;
  if (sourceType !== "LOCAL" && sourceType !== "IMPORT") {
    errors.sourceType = "Choose Local purchase or Import.";
  }
  const docType = sourceType === "IMPORT" ? "GD" : "PI";
  const supplierNtn = cleanRegistration(raw.supplierNtn);
  if (sourceType === "LOCAL") {
    checkNtn("The supplier's NTN or CNIC", supplierNtn, errors, "supplierNtn");
  }
  const supplierName = text(raw.supplierName, 120);
  if (!supplierName) errors.supplierName = sourceType === "IMPORT" ? "Enter the customs collectorate or exporter name." : "Enter the supplier name.";
  const docNo = text(raw.docNo, 40);
  if (!docNo) errors.docNo = "Enter the invoice or GD number.";

  const docDate = text(raw.docDate, 10);
  if (!isValidIso(docDate)) {
    errors.docDate = "Enter the acquisition date as a real date.";
  } else if (docDate > lastDayOfMonth(period)) {
    errors.docDate = "Acquisition date cannot be after this return month.";
  }

  const hsCode = text(raw.hsCode, 20).replace(/[^0-9.]/g, "");
  if (!hsCode) errors.hsCode = "Enter the HS / PCT code (for example 8471.3000 or 8502.1100).";
  const isChapter84Or85 =
    typeof raw.isChapter84Or85 === "boolean"
      ? raw.isChapter84Or85
      : hsCode
        ? isHsChapter84Or85(hsCode)
        : true;

  const rate = count(raw.ratePercent);
  const ratePercent = rate === null ? 18 : rate;
  if (Number.isNaN(ratePercent) || ratePercent < 0 || ratePercent > 50) {
    errors.ratePercent = "Enter a valid sales tax percentage (0 to 50).";
  }

  const valueExclTax = money(raw.valueExclTax);
  if (valueExclTax === null || valueExclTax <= 0) {
    errors.valueExclTax = "Enter the asset value excluding sales tax.";
  }

  const salesTaxInvolved = money(raw.salesTaxInvolved);
  if (salesTaxInvolved === null || salesTaxInvolved < 0) {
    errors.salesTaxInvolved = "Enter the sales tax involved on the capital asset.";
  }

  const nonCreditableInput = money(raw.nonCreditableInput) ?? 0;
  if (String(raw.nonCreditableInput ?? "").trim() !== "" && money(raw.nonCreditableInput) === null) {
    errors.nonCreditableInput = "Non-creditable input tax is not a valid amount.";
  } else if (nonCreditableInput < 0 || (salesTaxInvolved !== null && nonCreditableInput > salesTaxInvolved)) {
    errors.nonCreditableInput = "Non-creditable amount must be between 0 and the sales tax involved.";
  }

  const exclusiveTaxableUse = raw.exclusiveTaxableUse !== false && raw.exclusiveTaxableUse !== "false";

  const entry: SrbAnnexEEntry = {
    id: keep.id ?? newEntryId(),
    supplierNtn,
    supplierName,
    sourceType,
    docType,
    docNo,
    docDate: docDate as IsoDate,
    hsCode,
    isChapter84Or85,
    ratePercent: Number.isFinite(ratePercent) ? ratePercent : 18,
    valueExclTax: valueExclTax ?? 0,
    salesTaxInvolved: salesTaxInvolved ?? 0,
    nonCreditableInput,
    exclusiveTaxableUse,
  };
  return result(errors, entry);
}

// ---------------------------------------------------------------------------
// Annex-C1: Collection Agent Table-I (Row 14b) & Provider Table-II Credits
// ---------------------------------------------------------------------------

export type RawAnnexC1Entry = Partial<Record<
  | "role" | "scheme" | "counterpartyNtn" | "counterpartyName" | "cpc"
  | "docNo" | "docDate" | "grossValue" | "baseTaxRatePercent"
  | "collectionRatePercent" | "taxCollected",
  unknown
>>;

const COLLECTION_ROLES: SrbCollectionRole[] = ["COLLECTION_AGENT", "PROVIDER_CREDIT"];
const COLLECTION_SCHEMES: SrbCollectionScheme[] = [
  "FOOD_DELIVERY_REGISTERED",
  "FOOD_DELIVERY_UNREGISTERED",
  "BANK_REMITTANCE_NON_RESIDENT",
  "CUSTOM",
];

export function checkAnnexC1Entry(
  raw: RawAnnexC1Entry,
  period: TaxPeriod,
  keep: { id?: string } = {},
): CheckResult<SrbAnnexC1Entry> {
  const errors: FieldErrors = {};
  const role = (text(raw.role, 24) || "COLLECTION_AGENT") as SrbCollectionRole;
  if (!COLLECTION_ROLES.includes(role)) {
    errors.role = "Choose Collection Agent (Table-I Row 14b) or Provider Credit (Table-II).";
  }
  const scheme = (text(raw.scheme, 36) || "FOOD_DELIVERY_REGISTERED") as SrbCollectionScheme;
  if (!COLLECTION_SCHEMES.includes(scheme)) {
    errors.scheme = "Choose a valid collection scheme.";
  }
  const counterpartyNtn = cleanRegistration(raw.counterpartyNtn);
  if (scheme !== "FOOD_DELIVERY_UNREGISTERED" && scheme !== "BANK_REMITTANCE_NON_RESIDENT") {
    if (counterpartyNtn && (counterpartyNtn.length < 7 || counterpartyNtn.length > 15)) {
      errors.counterpartyNtn = "Counterparty NTN/CNIC should be 7 to 15 digits.";
    }
  }
  const counterpartyName = text(raw.counterpartyName, 120);
  if (!counterpartyName) errors.counterpartyName = "Enter the service provider or collection agent name.";
  const cpc = checkCpc(raw.cpc, errors);
  const docNo = text(raw.docNo, 40) || `C1-${keep.id ?? "1"}`;
  const docDate = text(raw.docDate, 10);
  if (!isValidIso(docDate)) {
    errors.docDate = "Enter a valid transaction or statement date.";
  } else if (docDate < firstDayOfMonth(period) || docDate > lastDayOfMonth(period)) {
    errors.docDate = "Annex-C1 date must fall inside the return month.";
  }
  const grossValue = money(raw.grossValue);
  if (grossValue === null || grossValue <= 0) {
    errors.grossValue = "Enter the gross service value in rupees (more than zero).";
  }
  const baseTaxRatePercent = count(raw.baseTaxRatePercent) ?? 15;
  const collectionRatePercent = count(raw.collectionRatePercent) ?? 50;
  if (Number.isNaN(baseTaxRatePercent) || baseTaxRatePercent < 0 || baseTaxRatePercent > 50) {
    errors.baseTaxRatePercent = "Enter a valid base tax percentage.";
  }
  if (Number.isNaN(collectionRatePercent) || collectionRatePercent < 0 || collectionRatePercent > 100) {
    errors.collectionRatePercent = "Enter a valid collection rate percentage.";
  }
  const taxCollected = money(raw.taxCollected);
  if (taxCollected === null || taxCollected < 0) {
    errors.taxCollected = "Enter the tax collected amount in rupees.";
  }

  const entry: SrbAnnexC1Entry = {
    id: keep.id ?? newEntryId(),
    role,
    scheme,
    counterpartyNtn,
    counterpartyName,
    cpc,
    docNo,
    docDate: docDate as IsoDate,
    grossValue: grossValue ?? 0,
    baseTaxRatePercent: Number.isFinite(baseTaxRatePercent) ? baseTaxRatePercent : 15,
    collectionRatePercent: Number.isFinite(collectionRatePercent) ? collectionRatePercent : 50,
    taxCollected: taxCollected ?? 0,
  };
  return result(errors, entry);
}

// ---------------------------------------------------------------------------
// Place of Provision (Rules 8-10): Inter-province 50/50 split helper
// ---------------------------------------------------------------------------

export type RawInterProvinceRow = Partial<Record<
  | "description" | "cpc" | "originProvince" | "destinationProvince"
  | "isCompany" | "totalValue" | "totalInputTax",
  unknown
>>;

const PROVINCES: SrbProvinceCode[] = ["SINDH", "PUNJAB", "KPK", "BALOCHISTAN", "ICT", "NON_TARIFF"];

export function checkInterProvinceSplit(
  raw: RawInterProvinceRow,
  keep: { id?: string } = {},
): CheckResult<SrbInterProvinceRow> {
  const errors: FieldErrors = {};
  const description = text(raw.description, 120) || "Inter-province service route";
  const cpc = checkCpc(raw.cpc, errors);
  const originProvince = (text(raw.originProvince, 20) || "SINDH") as SrbProvinceCode;
  const destinationProvince = (text(raw.destinationProvince, 20) || "PUNJAB") as SrbProvinceCode;
  if (!PROVINCES.includes(originProvince)) errors.originProvince = "Select a valid origin province.";
  if (!PROVINCES.includes(destinationProvince)) errors.destinationProvince = "Select a valid destination province.";
  const isCompany = raw.isCompany !== false && raw.isCompany !== "false";

  const totalValue = money(raw.totalValue);
  if (totalValue === null || totalValue <= 0) {
    errors.totalValue = "Enter the gross inter-province service value in rupees (more than zero).";
  }
  const totalInputTax = money(raw.totalInputTax) ?? 0;
  if (String(raw.totalInputTax ?? "").trim() !== "" && money(raw.totalInputTax) === null) {
    errors.totalInputTax = "Attributable input tax is not a valid amount.";
  } else if (totalInputTax < 0) {
    errors.totalInputTax = "Attributable input tax cannot be negative.";
  }

  const split = computeInterProvinceSplit({
    cpc: cpc || "6511",
    originProvince,
    destinationProvince,
    isCompany,
    totalValuePaisa: totalValue ?? 0,
    totalInputTaxPaisa: totalInputTax,
  });

  const entry: SrbInterProvinceRow = {
    id: keep.id ?? newEntryId(),
    description,
    cpc,
    originProvince,
    destinationProvince,
    isCompany,
    totalValue: totalValue ?? 0,
    sindhSharePercent: split.sindhSharePercent,
    sindhValue: split.sindhValuePaisa,
    outOfSindhValue: split.outOfSindhValuePaisa,
    totalInputTax,
    disallowedInputTax: split.disallowedInputPaisa,
  };
  return result(errors, entry);
}
