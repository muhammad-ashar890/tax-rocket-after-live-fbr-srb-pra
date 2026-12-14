/**
 * Types for the Sindh services (SRB) return, form SST-03.
 *
 * Amounts are whole paisa. Credit notes are stored as positive amounts with
 * their document type; the engine applies the sign.
 */

import type { Paisa } from "../money";
import type {
  SrbCollectionScheme,
  SrbDueDateProfile,
  SrbOptionFormCode,
  SrbProvinceCode,
} from "../rules/srb-services";
import type { IsoDate, SalesTaxProblem, TaxPeriod } from "../types";

export type SrbBuyerType = "END_CONSUMER" | "INTERMEDIARY";
/** SI sale invoice, CN credit note, DN debit note (Annex-C). */
export type SrbSaleDocType = "SI" | "CN" | "DN";
/** PI purchase invoice, CN credit note, DN debit note (Annex-A). */
export type SrbPurchaseDocType = "PI" | "CN" | "DN";
export type SrbSupplierType = "REGISTERED" | "UNREGISTERED";
/** Services are classified by CPC code; goods bought for the business by HS code. */
export type SrbPurchaseKind = "SERVICES" | "GOODS";

/** Where an entry came from: typed in the form or read from the Excel template. */
export type SrbEntryOrigin = "typed" | "file";
/** How an Annex-A purchase line relates to taxable vs non-taxable services under Rule 22. */
export type SrbInputAttribution = "COMMON" | "TAXABLE" | "INADMISSIBLE";

export type SrbImportType = "TAXABLE" | "COMMERCIAL" | "EXEMPT" | "ZERO_RATED";
export type SrbAnnexESourceType = "LOCAL" | "IMPORT";
export type SrbCollectionRole = "COLLECTION_AGENT" | "PROVIDER_CREDIT";

/** One line of Annex-B: customs GD imports excluding fixed assets (Row 2). */
export interface SrbAnnexBEntry {
  id: string;
  collectorate: string;
  gdType: string;
  gdNo: string;
  gdDate: IsoDate;
  importType: SrbImportType;
  hsCode: string;
  stRatePercent: number;
  taxableValue: Paisa;
  salesTaxPaid: Paisa;
  /** 3% value addition tax on commercial imports. */
  valueAdditionTaxPaid: Paisa;
  /** User-declared ineligible portion of the entered taxes; null means not reviewed. */
  nonCreditableInput: Paisa | null;
  fedPaid: Paisa;
}

/** One line of Annex-E: Chapter 84/85 capital goods, machinery & fixed assets (s.15B 1/12th -> Row 3). */
export interface SrbAnnexEEntry {
  id: string;
  supplierNtn: string;
  supplierName: string;
  sourceType: SrbAnnexESourceType;
  docType: "PI" | "GD";
  docNo: string;
  docDate: IsoDate;
  hsCode: string;
  /** True for PCT Chapters 84 & 85 (12 equal monthly installments under s.15B). */
  isChapter84Or85: boolean;
  ratePercent: number;
  valueExclTax: Paisa;
  salesTaxInvolved: Paisa;
  nonCreditableInput: Paisa;
  /** Section 15A(1)(f): true only when exclusively used for taxable services. */
  exclusiveTaxableUse: boolean;
}

export interface SrbAnnexEInstallmentView {
  entryId: string;
  docNo: string;
  hsCode: string;
  installmentNo: number;
  totalInstallments: number;
  totalAdmissible: Paisa;
  priorClaimed: Paisa;
  thisMonthCredit: Paisa;
  balanceRemaining: Paisa;
  status: "active" | "completed" | "excluded_non_exclusive" | "future";
}

/** One line of Annex-C1: Table-I (collection agent -> Row 14b) or Table-II (provider credit). */
export interface SrbAnnexC1Entry {
  id: string;
  role: SrbCollectionRole;
  scheme: SrbCollectionScheme;
  counterpartyNtn: string;
  counterpartyName: string;
  cpc: string;
  docNo: string;
  docDate: IsoDate;
  grossValue: Paisa;
  baseTaxRatePercent: number;
  collectionRatePercent: number;
  taxCollected: Paisa;
}

/** One Place-of-Provision inter-provincial service allocation (Rules 8–10). */
export interface SrbInterProvinceRow {
  id: string;
  description: string;
  cpc: string;
  originProvince: SrbProvinceCode;
  destinationProvince: SrbProvinceCode;
  isCompany: boolean;
  totalValue: Paisa;
  sindhSharePercent: 0 | 50 | 100;
  sindhValue: Paisa;
  outOfSindhValue: Paisa;
  totalInputTax: Paisa;
  disallowedInputTax: Paisa;
}

/** One line of Annex-C: a sale of services. */
export interface SrbSaleEntry {
  id: string;
  origin: SrbEntryOrigin;
  buyerNtn: string;
  buyerName: string;
  buyerType: SrbBuyerType;
  docType: SrbSaleDocType;
  docNo: string;
  docDate: IsoDate;
  cpc: string;
  /** The rate option chosen for the line (see rules/srb-services/rates.ts). */
  rateId: string;
  valueExclTax: Paisa;
  salesTax: Paisa;
  /** Sales tax withheld by the buyer as withholding agent. */
  stWithheld: Paisa;
  /** Bills or persons, for specific-rate entries. */
  units: number | null;
  squareYards: number | null;
  squareFeet: number | null;
  /** Credit and debit notes: the invoice they correct, and why. */
  originalDocNo: string;
  reason: string;
}

export type SrbPurchasePaymentMode = "IBFT" | "CHEQUE" | "PAY_ORDER" | "ONLINE";

export interface SrbPurchasePaymentRef {
  mode: SrbPurchasePaymentMode;
  bankName: string;
  refNo: string;
  paidDate: IsoDate;
}

export interface SrbSubmittedSnapshot {
  balancePayable: Paisa;
  row15Payable: Paisa;
  row14aWithheld: Paisa;
  row14bCollection: Paisa;
  row19CarryForward: Paisa;
  lines: { sr: string; amount: Paisa | null }[];
}

/** One line of Annex-A: a purchase. */
export interface SrbPurchaseEntry {
  id: string;
  origin: SrbEntryOrigin;
  supplierNtn: string;
  supplierName: string;
  supplierType: SrbSupplierType;
  docType: SrbPurchaseDocType;
  docNo: string;
  docDate: IsoDate;
  kind: SrbPurchaseKind;
  /** CPC code for services. Empty for goods. */
  cpc: string;
  /** HS code for goods. Empty for services. */
  hsCode: string;
  /** Rate option for services. Empty for goods. */
  rateId: string;
  /** Goods: the rate on the supplier's invoice, as a fraction such as 0.18. */
  goodsRate: number | null;
  valueExclTax: Paisa;
  salesTax: Paisa;
  /** The part of the tax that cannot be claimed as input tax. */
  nonCreditable: Paisa;
  /** Annex-A reason code, "1" to "4". Empty when nothing is non-creditable. */
  nonCreditableReason: "" | "1" | "2" | "3" | "4";
  /** Tax withheld by this business as a withholding agent. */
  stWithheldAsAgent: Paisa;
  /** Rule 22 attribution: COMMON (default when omitted), TAXABLE (100% 9a), or INADMISSIBLE (0% 9a). */
  attribution?: SrbInputAttribution;
  /** Optional recorded payment reference; not independently verified evidence. */
  paymentRef?: SrbPurchasePaymentRef;
  originalDocNo: string;
  reason: string;
}

/** One line of Annex-D: an export of services. */
export interface SrbExportEntry {
  id: string;
  buyerName: string;
  country: string;
  cpc: string;
  docNo: string;
  docDate: IsoDate;
  /** Value in rupees (paisa) after conversion. */
  amountPkr: Paisa;
}

/** Amounts the user types; every field is paisa and defaults to zero. */
export interface SrbFigures {
  /** Row 6: credit carried forward from the previous period. */
  creditBroughtForward6: Paisa;
  /** Row 3: input tax credit from Annex-E (capital goods) for this month. */
  annexECredit3: Paisa;
  /** Row 4, the part not taken from Annex-A: for example extra manual adjustments. */
  otherNonCreditable4: Paisa;
  /** Value of services provided/taxed outside Sindh included in the Rule 22(3) denominator. */
  outOfSindhValue: Paisa;
  /** When true, automatically computes Rule 22(3) apportionment into Row 4. */
  rule22AutoApportion: boolean;
  /** Row 7a: disallowed input credit and disallowed reduction of output tax (system figure on the portal). */
  disallowed7a: Paisa;
  /** Row 7b: allowance of input credit and reduction of output tax (system figure on the portal). */
  allowed7b: Paisa;
  /** Row 14: Carry forward capital/fixed assets input credit declared at Row 3? (Yes = true, No = claim refund in Row 16). */
  carryForwardCapital14: boolean;
  /** Legacy Annex-E remaining balance field kept for stored drafts; no longer used in Row 14 calculation. */
  annexEBalance14: Paisa;
  /** Row 21: additional tax, default surcharge and others. */
  additionalTax21: Paisa;
  /** Row 22: arrears. */
  arrears22: Paisa;
  /** Row 23: penalty or fine. */
  penalty23: Paisa;
  /** True when this is an amended (revised) return. */
  amended: boolean;
  /** Row 25: tax paid on the normal or previous return. Amended returns only. */
  taxPaidPrevious25: Paisa;
  exports: SrbExportEntry[];
  /** Annex-B: customs GD imports (Row 2). */
  annexBImports: SrbAnnexBEntry[];
  /** Annex-E: Chapter 84/85 capital goods & machinery (s.15B 1/12th installment -> Row 3). */
  annexEAssets: SrbAnnexEEntry[];
  /** Annex-C1: Collection Agent Table-I (Row 14b) and provider Table-II credits. */
  annexC1Collections: SrbAnnexC1Entry[];
  /** E-filed option / election forms (Form B, C, F, G, I, L, R, S). */
  optionElections: SrbOptionFormCode[];
  /** Online Integration of Business (POS) integration status and invoice count (Rs 1/invoice fee). */
  posIntegrated: boolean;
  posInvoiceCount: number;
  /** Place of Provision Rules 2023 inter-provincial splits (50/50 & Rule 10). */
  interProvinceSplits: SrbInterProvinceRow[];
}

export type SrbLineStatus = "computed" | "input" | "fixed_zero" | "provisional";

export interface SrbReturnLine {
  /** The row number printed on SST-03, for example "9a". */
  sr: string;
  description: string;
  /** Value of supplies (excluding tax) where the row has one. */
  value: Paisa | null;
  /** The amount of the row. */
  amount: Paisa | null;
  status: SrbLineStatus;
  note: string | null;
}

export interface SrbReturnInput {
  period: TaxPeriod;
  sales: SrbSaleEntry[];
  purchases: SrbPurchaseEntry[];
  figures: SrbFigures;
  /** Today as YYYY-MM-DD, to warn about a late return. Left out in tests. */
  today?: IsoDate;
  /** User-reported e-SRB profile facts; never inferred from invoice CPCs. */
  dueDateProfile?: SrbDueDateProfile;
  /** Optional carry-forward snapshot from the immediately preceding SRB month. */
  previousMonthCarryForward?: {
    row19CreditPaisa: Paisa;
    pendingAnnexEAssets?: number;
  };
}

export interface SrbRule22Summary {
  taxable9aValue: Paisa;
  reduced9bValue: Paisa;
  exemptValue: Paisa;
  exportsValue: Paisa;
  outOfSindhValue: Paisa;
  nonTaxableTurnover: Paisa;
  totalTurnover: Paisa;
  taxableInput: Paisa;
  commonInput: Paisa;
  inadmissibleInput: Paisa;
  apportionedCommonDisallowed: Paisa;
  totalDisallowed: Paisa;
  applied: boolean;
}

export interface SrbReturnResult {
  /** Always true: every figure is an estimate. */
  isEstimate: true;
  canEstimate: boolean;
  period: TaxPeriod;
  problems: SalesTaxProblem[];
  lines: SrbReturnLine[];
  bySr: Record<string, SrbReturnLine>;
  /**
   * Row 26, the balance payable (positive) or refundable (negative). It rests
   * on rows 11 to 17, which are provisional until one real portal return
   * confirms exact edge-case handling (such as row 12 exceeding row 9a or June row 18).
   */
  balancePayable: Paisa | null;
  /** True while rows 13 to 19/24/26 await confirmation on a live portal return. */
  payableUnconfirmed: true;
  /** Reduced-rate output tax (row 9b). */
  reducedRateOutput: Paisa;
  /** Value of First Schedule (section 10(1)) exempt services reported on Annex-C. */
  exemptOutputValue: Paisa;
  /** Rule 22(1)–(3) common-input apportionment summary. */
  rule22Apportionment: SrbRule22Summary;
  /** Annex-E s.15B installment schedule summary computed for this return month. */
  annexEInstallments: SrbAnnexEInstallmentView[];
  /** Sum of this month's Annex-E s.15B installments included in Row 3. */
  annexEComputed3: Paisa;
  /** Credit of tax collected by collection agents (Annex-C1 Table-II). */
  collectionAgentCreditTable2: Paisa;
  /** OIB POS service fee in rupees (Rs 1 per POS invoice). */
  posFeeRupees: number;
  rulesUsed: string[];
}
