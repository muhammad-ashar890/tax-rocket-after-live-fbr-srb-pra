/**
 * Shared types for the sales tax engine (FBR goods).
 *
 * Phase 1 has no screens and no database. Everything here is plain data so
 * the engine can be tested on its own and wired to the app in a later phase.
 */

import type { Paisa } from "./money";

/** A calendar month, month is 1 to 12. */
export interface TaxPeriod {
  year: number;
  month: number;
}

/** A calendar day as a "YYYY-MM-DD" string. Strings avoid time zone drift. */
export type IsoDate = string;

export type DocumentKind =
  | "sale_invoice"
  | "credit_note"
  | "debit_note"
  | "purchase_invoice"
  | "withholding_document";

/** One row of the official Domestic Sales Invoices (DSI) template. */
export interface SalesInvoiceRow {
  /** Row number in the source sheet, used in messages. */
  sourceRow: number;
  buyerRegistrationNo: string;
  buyerName: string;
  /** One of the template's buyer types, as written in the template. */
  buyerType: string;
  originProvince: string;
  destinationProvince: string;
  /** The template's document type text, for example "Sale Invoice". */
  documentType: string;
  documentNo: string;
  documentDate: IsoDate | null;
  saleType: string;
  /** A fraction such as 0.18, or text such as "Exempt". */
  rate: number | string | null;
  valueExclTax: Paisa | null;
  salesTax: Paisa | null;
  /** Fixed, notified or retail price value, when the sale type needs it. */
  fixedOrRetailValue: Paisa | null;
  extraTax: Paisa | null;
  furtherTax: Paisa | null;
  /** Total value column used only for PFAD. */
  totalValuePfad: Paisa | null;
  stWithheldAtSource: Paisa | null;
  exemptionSroNo: string;
  exemptionItemSrNo: string;
  invoiceRefNo: string;
  reason: string;
  petroleumLevyRate: string;
  additionalSalesTaxRate: string;
  /** Optional S.R.O. 709(I)/2025 FBR Digital Invoice Reference Number (IRN). */
  irn?: string;
  /** Optional S.R.O. 648(I)/2013 flag exempting this supply from 4% Further Tax. */
  furtherTaxExempt?: boolean;
  /** Names of cells that held text that is not an amount (set by the reader). */
  unreadableFields?: string[];
}

/** One row of the official Domestic Purchases Invoices (DPI) template. */
export interface PurchaseInvoiceRow {
  sourceRow: number;
  sellerRegistrationNo: string;
  sellerName: string;
  /** "Registered" or "Unregistered" as written in the template. */
  sellerType: string;
  originProvince: string;
  destinationProvince: string;
  documentType: string;
  documentNo: string;
  documentDate: IsoDate | null;
  purchaseType: string;
  rate: number | string | null;
  valueExclTax: Paisa | null;
  salesTax: Paisa | null;
  fixedRetailValue: Paisa | null;
  extraTax: Paisa | null;
  fedCharged: Paisa | null;
  stWithheldAsWhAgent: Paisa | null;
  exemptionSroNo: string;
  exemptionItemSrNo: string;
  invoiceRefNo: string;
  reason: string;
  /**
   * The official template has no column for fixed assets, so this flag is
   * set by the user in the app. Defaults to false.
   */
  isCapitalGoods?: boolean;
  /** Names of cells that held text that is not an amount (set by the reader). */
  unreadableFields?: string[];
}

/** An import goods declaration (Annex-B). IRIS loads these from customs data. */
export interface ImportRow {
  gdNo: string;
  gdDate: IsoDate | null;
  taxableValue: Paisa;
  salesTaxPaid: Paisa;
  /** 3% Value addition tax on commercial imports under the Twelfth Schedule. */
  valueAdditionTaxPaid: Paisa;
  /** Optional importer classification ("commercial" subjects eligible goods to 3% VAT). */
  importerType?: "manufacturer" | "commercial";
  isCapitalGoods?: boolean;
}

/** An export (Annex-D). Exports are zero rated, so only the value matters. */
export interface ExportRow {
  documentNo: string;
  documentDate: IsoDate | null;
  valueExclTax: Paisa;
}

/**
 * Amounts the user supplies or carries over from the previous return.
 * Every field is paisa and defaults to zero.
 */
export interface ReturnAdjustments {
  /** Sr. 6, credit brought forward from the previous tax period. */
  creditBroughtForward: Paisa;
  /** Sr. 6a, inadmissible input tax, section 8(1)(m). */
  inadmissible6a: Paisa;
  /** Sr. 7, non-creditable inputs (exempt or non-taxed supplies). */
  nonCreditable7: Paisa;
  /** Sr. 7a, inadmissible credit, section 7(2)(i) read with 8(1)(l). */
  inadmissible7a: Paisa;
  /** Sr. 7b, allowance of input credit / reduction of output tax. */
  allowance7b: Paisa;
  /** Sr. 23, arrears (Annex-G). */
  arrears23: Paisa;
  /** Sr. 29, refund claimed. */
  refundClaimed29: Paisa;
  /** Sr. 36, tax paid on the normal return (revised return only). */
  taxPaidPreviousReturn36: Paisa;
}

export type SectionEightBCapMode =
  | "standard_90"
  | "table2_95"
  | "excluded_100";

export interface SectionEightB {
  /** Sr. 24: true when the person is excluded from the section 8B(1) cap. */
  excluded: boolean;
  /** The cap percentage for this person. The Act default is 90 (95 for S.R.O. 1190 Table II). */
  capPercent: number;
}

export interface Tier1NonPosInput {
  /** True for Tier-1 retailers failing POS integration (60% disallowance u/s 8B(6)). */
  enabled: boolean;
  /** Optional Line 6c reversal/exclusion under STGO 1/2022 (must be <= Line 6b). */
  reversal6c?: Paisa;
}

/** Optional S.R.O. 2271(I)/2026 specialized STR-7 return lines & levies. */
export interface Sro2271LinesInput {
  /** Sr. 1a (100117): Additional ST input on electricity to Steel Melters & Re-Rollers. */
  steelMelterInput1a?: Paisa;
  /** Sr. 7c (100113): Balance of earlier disallowed credit through row 7a. */
  balanceDisallowed7c?: Paisa;
  /** Sr. 10a (100006): Local supplies under 8th Schedule Table-I Sr. 78, 81, 82. */
  eighthSchSpecial10a?: Paisa;
  /** Sr. 12 (100227): Fixed rate tax on supply of bricks (Tenth Schedule). */
  bricksFixedTax12?: Paisa;
  /** Sr. 23b (100222): Extra tax under SRO 1222(I)/2021 on Electricity & Gas. */
  extraTaxSro1222_23b?: Paisa;
  /** Sr. 23c (100229): Additional ST output on electricity to Steel Melters & Re-Rollers. */
  steelMelterOutput23c?: Paisa;
  /** Sr. 34a (100417): Climate Support Levy (Annex-L). */
  climateSupportLevy34a?: Paisa;
  /** Sr. 34b (100418): NEV Adoption Levy. */
  nevAdoptionLevy34b?: Paisa;
  /** Sr. 35a (100402): POS Service Fee at Re. 1 per invoice (SRO 1006(I)/2021). */
  posServiceFee35a?: Paisa;
  /** Sr. 38 (100407): IBAN of bank account for refund receipt. */
  refundBankIban?: string;
}

/** One input-material stock row for Annex-H (FASTER Sales Tax Refund Statement). */
export interface AnnexHRow {
  hsCode: string;
  description: string;
  uom: string;
  openingQty: number;
  openingValuePaisa: Paisa;
  openingTaxPaisa: Paisa;
  purchasedQty: number;
  purchasedValuePaisa: Paisa;
  purchasedTaxPaisa: Paisa;
  consumedLocalQty: number;
  consumedLocalValuePaisa: Paisa;
  consumedLocalTaxPaisa: Paisa;
  consumedExportQty: number;
  consumedExportValuePaisa: Paisa;
  consumedExportTaxPaisa: Paisa;
}

/** Optional Eleventh Schedule Sales Tax Withholding (Lines 16 & 22) entries. */
export interface StwhAdjustmentInput {
  /** Additional tax withheld by buyers / e-commerce couriers or payment gateways (Line 16). */
  withheldByBuyers16?: Paisa;
  /** Additional tax withheld by you as Eleventh Schedule withholding agent (Line 22). */
  withheldAsAgent22?: Paisa;
  /** Optional note describing the Eleventh Schedule category applied. */
  categoryNote?: string;
}

/** Optional S.R.O. 648(I)/2013 / Section 3(1A) Further Tax exemption rules. */
export interface FurtherTaxExemptionConfig {
  /** Exempt all unregistered sales from the 4% Further Tax warning (specified SRO 648 goods). */
  exemptAll?: boolean;
  /** Exempt Third Schedule printed retail price goods from 4% Further Tax (S.R.O. 648(I)/2013). */
  exemptThirdSchedule?: boolean;
  /** Exempt direct supplies to end Retail Consumers from 4% Further Tax (S.R.O. 648(I)/2013). */
  exemptRetailConsumers?: boolean;
  /** Document numbers explicitly exempted under S.R.O. 648(I)/2013. */
  exemptDocNos?: string[];
}

/** Optional S.R.O. 709(I)/2025 Digital Invoicing IRN verification settings. */
export interface DigitalInvoicingSro709Config {
  enabled: boolean;
  /** Map of invoice document number -> FBR IRN from PRAL JSON or manual mapping. */
  irnByDocNo?: Record<string, string>;
}

export type AtlStatus = "active" | "inactive" | "suspended";

export interface AtlRegistryEntry {
  regNoDigits: string;
  status: AtlStatus;
  name?: string;
}

/** Optional offline Active Taxpayer List (ATL) check settings (Rule 12A / Sec 8(1)(l) -> Line 7a). */
export interface AtlCheckConfig {
  entries: AtlRegistryEntry[];
  /** When true, automatically adds inactive/suspended supplier purchase tax to Line 7a. */
  autoApplyLine7a?: boolean;
}

/** Optional Phase 5 Extra Tax (s.3(5)) & FED in Sales Tax Mode settings. */
export interface ExtraTaxFedConfig {
  /** Allow Extra Tax column on Annex-C / Annex-A rows (sums into Line 21). */
  allowExtraTax?: boolean;
  /** Line 21 (100228): General Extra Tax u/s 3(5) added to Line 32. */
  extraTax21?: Paisa;
  /** Allow FED Charged column on Annex-A purchases without refusing. */
  allowFedInStMode?: boolean;
  /** Line 14 (100217): Services/goods subject to FED in ST mode. */
  fedSalesTaxMode14?: Paisa;
  /** Line 14a (100218): Supplies subject to FED payable in ST mode. */
  fedSuppliesTax14a?: Paisa;
  /** Line 14b (100219): Special / FED VAT mode payable (adds to Line 32). */
  fedVatMode14b?: Paisa;
  /** Line 18 (100223): FED in Sales Tax Mode payable (adds to Line 32). */
  fedPayable18?: Paisa;
  /** Line 19 (100209): FED input adjusted in ST mode. */
  fedInput19?: Paisa;
  /** Line 20 (100208): Net FED in ST mode balance. */
  fedBalance20?: Paisa;
  /** Line 33 (100408): Non-ST-mode FED payable (adds to Line 35). */
  fedPayable33?: Paisa;
}

export type NonAdjustableClause =
  | "8(1)(a)"
  | "8(1)(h)"
  | "8(1)(i)"
  | "8(1)(j)"
  | "8(1)(m)"
  | "8(1)(other)";

export interface NonAdjustablePurchaseItem {
  clause: NonAdjustableClause;
  description: string;
  sourceRow?: number;
  taxPaisa: Paisa;
}

/** Optional Section 8(1) Non-Adjustable Purchases schedule (flows to Line 6a / 100109). */
export interface NonAdjustablePurchasesConfig {
  items: NonAdjustablePurchaseItem[];
  autoApplyLine6a?: boolean;
}

export interface ReturnInput {
  period: TaxPeriod;
  sales: SalesInvoiceRow[];
  purchases: PurchaseInvoiceRow[];
  imports: ImportRow[];
  exports: ExportRow[];
  adjustments?: Partial<ReturnAdjustments>;
  section8B?: Partial<SectionEightB>;
  tier1NonPos?: Tier1NonPosInput;
  sro2271?: Sro2271LinesInput;
  annexH?: AnnexHRow[];
  stwh?: StwhAdjustmentInput;
  furtherTaxExemption?: FurtherTaxExemptionConfig;
  digitalInvoicing?: DigitalInvoicingSro709Config;
  atlRegistry?: AtlCheckConfig;
  extraTaxFed?: ExtraTaxFedConfig;
  nonAdjustablePurchases?: NonAdjustablePurchasesConfig;
}

export type ProblemSeverity = "refuse" | "error" | "warning";

export type ProblemSheet =
  | "sales"
  | "purchases"
  | "imports"
  | "exports"
  | "template"
  | "return";

export interface SalesTaxProblem {
  code: string;
  severity: ProblemSeverity;
  sheet: ProblemSheet;
  /** Source sheet row number when the problem belongs to one row. */
  row: number | null;
  /** What happened and why it matters, in plain English. */
  message: string;
  /** What the user should do about it. */
  action: string;
}

export type LineStatus =
  | "computed"
  | "input"
  | "fixed_zero"
  | "estimate";

/** One line of the return as IRIS shows it. */
export interface ReturnLine {
  /** The serial number printed on the return, for example "9" or "23a". */
  sr: string;
  /** The IRIS amount code when it is confirmed from the official guide. */
  code: string | null;
  description: string;
  grossValue: Paisa | null;
  taxableValue: Paisa | null;
  salesTax: Paisa | null;
  status: LineStatus;
  /** Plain note shown next to the line, for example why it is an estimate. */
  note: string | null;
}

export interface ReturnResult {
  /** Always true. Every figure is an estimate; IRIS decides. */
  isEstimate: true;
  /** False when the month cannot be estimated (see problems). */
  canEstimate: boolean;
  period: TaxPeriod;
  problems: SalesTaxProblem[];
  /** Empty when canEstimate is false. */
  lines: ReturnLine[];
  /** Lines by serial number for quick lookup. */
  bySr: Record<string, ReturnLine>;
  /** Sr. 37, the balance payable (positive) or refundable (negative). */
  balancePayable: Paisa | null;
  /** The rule rows used, so a reviewer can see what the numbers rest on. */
  rulesUsed: string[];
}
