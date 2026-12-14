/**
 * Shared portal handoff types for FBR Sales Tax (STR-7, Annex-C, Annex-A,
 * Annex-B, Annex-D) via the TaxRocket FBR Connect Desktop Agent.
 */

import type { Paisa } from "./money";
import type { SalesTaxBankVerificationSummary } from "./bank-types";
import type { SectionEightBCapMode, TaxPeriod } from "./types";

export const SALES_TAX_JOB_TYPES = {
  DRY_RUN: "sales_tax_dry_run",
  ASSISTED_FILING: "sales_tax_assisted_filing",
} as const;

export const SALES_TAX_PAUSE_ACTIONS = {
  PORTAL_INSPECTION: "portal_inspection",
  PASSWORD_RESET: "password_reset",
  OTP_CAPTCHA_PIN: "otp_captcha_pin",
  SECTION_REVIEW: "sales_tax_review_pause",
  PAYMENT_PSID: "payment_psid",
  FINAL_SUBMIT_CONFIRMATION: "final_submit_confirmation",
} as const;

export interface SalesTaxAnnexCRow {
  sourceRow: number;
  buyerRegistrationNo: string;
  buyerName: string;
  buyerType: string;
  originProvince: string;
  destinationProvince: string;
  documentType: string;
  documentNo: string;
  documentDate: string | null;
  saleType: string;
  rate: string;
  valueExclTaxRupees: number;
  salesTaxRupees: number;
  fixedOrRetailValueRupees: number;
  furtherTaxRupees: number;
  extraTaxRupees?: number;
  stWithheldAtSourceRupees: number;
  exemptionSroNo: string;
  exemptionItemSrNo: string;
  invoiceRefNo: string;
  reason: string;
  irn?: string;
}

export interface SalesTaxAnnexARow {
  sourceRow: number;
  sellerRegistrationNo: string;
  sellerName: string;
  sellerType: string;
  originProvince: string;
  destinationProvince: string;
  documentType: string;
  documentNo: string;
  documentDate: string | null;
  purchaseType: string;
  rate: string;
  valueExclTaxRupees: number;
  salesTaxRupees: number;
  fixedRetailValueRupees: number;
  fedChargedRupees?: number;
  stWithheldAsWhAgentRupees: number;
  exemptionSroNo: string;
  exemptionItemSrNo: string;
  invoiceRefNo: string;
  reason: string;
  isCapitalGoods: boolean;
}

export interface SalesTaxAnnexBRow {
  gdNo: string;
  gdDate: string | null;
  taxableValueRupees: number;
  salesTaxPaidRupees: number;
  valueAdditionTaxPaidRupees?: number;
  importerType?: "manufacturer" | "commercial";
  isCapitalGoods: boolean;
}

export interface SalesTaxAnnexDRow {
  documentNo: string;
  documentDate: string | null;
  valueExclTaxRupees: number;
}

export interface SalesTaxAnnexHRow {
  hsCode: string;
  description: string;
  uom: string;
  openingQty: number;
  openingValueRupees: number;
  openingTaxRupees: number;
  purchasedQty: number;
  purchasedValueRupees: number;
  purchasedTaxRupees: number;
  consumedLocalQty: number;
  consumedLocalValueRupees: number;
  consumedLocalTaxRupees: number;
  consumedExportQty: number;
  consumedExportValueRupees: number;
  consumedExportTaxRupees: number;
  closingQty: number;
  closingValueRupees: number;
  closingTaxRupees: number;
}

export interface SalesTaxHeadWisePayableRow {
  irisCode: string;
  headCode: string;
  description: string;
  payableRupees: number;
}

export interface SalesTaxStr7PortalLine {
  sr: string;
  irisCode: string | null;
  description: string;
  grossValueRupees: number | null;
  taxableValueRupees: number | null;
  salesTaxRupees: number | null;
  status: string;
}

export interface SalesTaxFbrPortalMap {
  version: 1;
  authority: "FBR";
  formType: "STR-7";
  period: TaxPeriod;
  periodLabel: string;
  businessName: string;
  registrationNo: string;
  excludedFrom8B: boolean;
  section8BCapMode?: SectionEightBCapMode;
  section8BCapPercent?: number;
  annexC: SalesTaxAnnexCRow[];
  annexA: SalesTaxAnnexARow[];
  annexB: SalesTaxAnnexBRow[];
  annexD: SalesTaxAnnexDRow[];
  annexH?: SalesTaxAnnexHRow[];
  str7Lines: SalesTaxStr7PortalLine[];
  headWisePayable?: SalesTaxHeadWisePayableRow[];
  phase4Compliance?: {
    stwhBuyers16Rupees: number;
    stwhAgent22Rupees: number;
    furtherTaxExemptionActive: boolean;
    digitalInvoicingEnabled: boolean;
    irnMatchedCount: number;
    atlEntriesCount: number;
    atlInactivePurchaseCount: number;
    atlDisallowed7aRupees: number;
  };
  phase5Compliance?: {
    extraTaxEnabled: boolean;
    extraTax21Rupees: number;
    fedInStModeEnabled: boolean;
    fedVatMode14bRupees: number;
    fedPayable18Rupees: number;
    fedInput19Rupees: number;
    fedBalance20Rupees: number;
    fedPayable33Rupees: number;
    nonAdjustableItemCount: number;
    nonAdjustableAuto6aRupees: number;
  };
  totals: {
    outputTaxPaisa: Paisa;
    inputTaxPaisa: Paisa;
    furtherTaxPaisa: Paisa;
    balancePayablePaisa: Paisa;
    carryForwardPaisa: Paisa;
    refundClaimedPaisa: Paisa;
  };
  bankVerification: SalesTaxBankVerificationSummary | null;
  packetFingerprint: string;
}

export interface SalesTaxFbrJobPayload {
  jobScope: "SALES_TAX";
  salesTaxFilingId: string;
  periodYear: number;
  periodMonth: number;
  registrationNo: string;
  packetFingerprint: string;
  dryRun: boolean;
  requiresHumanConfirmation: boolean;
  livePilotState: {
    phase: string;
    confirmations: {
      action: string;
      confirmedAt: string;
      confirmedByUserId: string;
    }[];
  };
}
