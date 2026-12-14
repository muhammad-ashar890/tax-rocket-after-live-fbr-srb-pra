/**
 * Sindh Sales Tax Special Procedure (Withholding) Rules, 2014
 * (consolidated up to Notification No. SRB-3-4/24/2026, dated 30 June 2026,
 * effective 1 July 2026).
 *
 * Pure statutory rule tables and withholding classification helper.
 */

import type { Paisa } from "../../money";
import type { IsoDate } from "../../types";
import { cpcIsUnder, normalizeCpcCode } from "./cpc";

export type SrbWithholdingAgentType =
  | "COMPANY_STANDARD"
  | "GOVERNMENT_OR_NON_COMPANY_SOE"
  | "BUDGET_FUNDED_ENTITY"
  | "AD_RENT_AUCTION_RECIPIENT"
  | "INSURANCE_OR_COMMISSION_PRINCIPAL"
  | "AGGREGATOR"
  | "REDUCED_CONTRACTOR_RECIPIENT"
  | "REGISTERED_GENERAL";

export type SrbWithholdingSupplierStatus =
  | "REGISTERED_ACTIVE"
  | "REGISTERED_NON_ATL"
  | "UNREGISTERED"
  | "NON_RESIDENT";

export interface SrbWithholdingExemptCategory {
  id: string;
  label: string;
  cpcPrefixes: readonly string[];
  exceptCpcPrefixes?: readonly string[];
  effectiveFrom: IsoDate;
  effectiveTo: IsoDate | null;
  reference: string;
}

export const SRB_WITHHOLDING_RULES_META = {
  rulesTitle: "Sindh Sales Tax Special Procedure (Withholding) Rules, 2014",
  latestAmendment: "Notification No. SRB-3-4/24/2026 (30 June 2026)",
  headOfAccount: "B-02384 — Sindh Sales Tax on Services",
  cprSeries: "S1",
  forms: {
    signupNonSrb: "SSTW-01",
    deSign: "SSTW-02",
    monthlyReturnNonSrb: "SSTW-03",
    challan: "SSTW-04",
    noticeToProvider: "SSTW-05",
    deductionCertificate: "SSTW-06",
    srbRegisteredReturn: "SST-03 (Annex-A / Row 14a)",
  },
  recordRetentionYears: {
    upToJune2025: 8,
    fromJuly2025: 6,
  },
} as const;

/**
 * Proviso to Rule 3(1) of the Withholding Rules 2014:
 * No tax is withheld on services provided by an SRB-registered person
 * falling in these exempt categories.
 */
export const SRB_WITHHOLDING_EXEMPT_CATEGORIES: readonly SrbWithholdingExemptCategory[] = [
  {
    id: "wh-exempt-telecom",
    label: "Telecommunication services",
    cpcPrefixes: ["841", "842"],
    effectiveFrom: "2014-07-01",
    effectiveTo: null,
    reference: "Withholding Rules 2014, Rule 3(1) proviso (i)",
  },
  {
    id: "wh-exempt-power-transmission",
    label: "Electric power transmission services",
    cpcPrefixes: ["69111", "86311"],
    effectiveFrom: "2026-07-01",
    effectiveTo: null,
    reference: "Withholding Rules 2014, Rule 3(1) proviso (ib) via SRB-3-4/24/2026",
  },
  {
    id: "wh-exempt-banking",
    label: "Banking company services",
    cpcPrefixes: ["711"],
    effectiveFrom: "2014-07-01",
    effectiveTo: null,
    reference: "Withholding Rules 2014, Rule 3(1) proviso (ii)",
  },
  {
    id: "wh-exempt-financial-institution",
    label: "Financial institution services",
    cpcPrefixes: ["715"],
    effectiveFrom: "2014-07-01",
    effectiveTo: null,
    reference: "Withholding Rules 2014, Rule 3(1) proviso (iii)",
  },
  {
    id: "wh-exempt-insurance-non-reinsurance",
    label: "Insurance company (other than re-insurance services)",
    cpcPrefixes: ["713"],
    exceptCpcPrefixes: ["714"],
    effectiveFrom: "2014-07-01",
    effectiveTo: null,
    reference: "Withholding Rules 2014, Rule 3(1) proviso (iv)",
  },
  {
    id: "wh-exempt-port-airport-terminal",
    label: "Port, airport, terminal operator & airport ground services",
    cpcPrefixes: ["675", "676", "677"],
    effectiveFrom: "2014-07-01",
    effectiveTo: null,
    reference: "Withholding Rules 2014, Rule 3(1) proviso (v)-(viii)",
  },
];

export function findWithholdingExemptCategory(
  cpcRaw: string,
  asOf: IsoDate,
): SrbWithholdingExemptCategory | null {
  const code = normalizeCpcCode(cpcRaw);
  if (!code) return null;
  for (const cat of SRB_WITHHOLDING_EXEMPT_CATEGORIES) {
    if (cat.effectiveFrom > asOf) continue;
    if (cat.effectiveTo !== null && cat.effectiveTo < asOf) continue;
    if (cat.exceptCpcPrefixes?.some((ex) => cpcIsUnder(code, ex))) continue;
    if (cat.cpcPrefixes.some((p) => cpcIsUnder(code, p))) return cat;
  }
  return null;
}

const isRule12fCpc = (code: string): boolean =>
  (cpcIsUnder(code, "8363") &&
    !cpcIsUnder(code, "83631") &&
    !cpcIsUnder(code, "83633")) ||
  cpcIsUnder(code, "83620") ||
  cpcIsUnder(code, "7211");

const isRule12hToIaCpc = (code: string): boolean =>
  cpcIsUnder(code, "71610") ||
  cpcIsUnder(code, "612") ||
  cpcIsUnder(code, "62") ||
  cpcIsUnder(code, "64115") ||
  cpcIsUnder(code, "85514");

export interface SrbWithholdingClassification {
  withholdingFraction: 0 | 0.2 | 0.8 | 1;
  fractionLabel: "0% (Exempt)" | "20% (1/5th)" | "80% (4/5th)" | "100% (Full)";
  expectedWithheldPaisa: Paisa;
  ruleRef: string;
  exemptCategory: SrbWithholdingExemptCategory | null;
  requiresTaxFractionIfInvoiceOmitsTax: boolean;
  depositNotes: string;
}

/**
 * Classifies an SRB service procurement under Withholding Rules 2014 and computes
 * the statutory withholding fraction and expected withheld paisa.
 */
export function classifySrbWithholding(input: {
  asOf: IsoDate;
  agentType: SrbWithholdingAgentType;
  supplierStatus: SrbWithholdingSupplierStatus;
  cpc: string;
  rateId?: string;
  valueExclTaxPaisa: Paisa;
  salesTaxPaisa: Paisa;
  invoiceRateFraction?: number;
}): SrbWithholdingClassification {
  const code = normalizeCpcCode(input.cpc);
  const exemptCat =
    input.supplierStatus === "REGISTERED_ACTIVE" ||
    input.supplierStatus === "REGISTERED_NON_ATL"
      ? findWithholdingExemptCategory(code, input.asOf)
      : null;

  // Rule 3(1) proviso exempts active/registered telecom, electric power transmission,
  // banking, FI, non-reinsurance insurance, and port/airport/terminal operators.
  if (
    exemptCat &&
    input.supplierStatus === "REGISTERED_ACTIVE"
  ) {
    return {
      withholdingFraction: 0,
      fractionLabel: "0% (Exempt)",
      expectedWithheldPaisa: 0,
      ruleRef: exemptCat.reference,
      exemptCategory: exemptCat,
      requiresTaxFractionIfInvoiceOmitsTax: false,
      depositNotes:
        "Exempt from withholding under Rule 3(1) proviso when supplier is SRB-registered and Active on ATL.",
    };
  }

  const effectiveTax =
    input.salesTaxPaisa > 0
      ? input.salesTaxPaisa
      : Math.round(
          Math.max(0, input.valueExclTaxPaisa) *
            (input.invoiceRateFraction ?? 0.15),
        );

  // 100% Rule 3(4) & 3(5A): Unregistered or Non-ATL supplier -> 100%
  if (
    input.supplierStatus === "UNREGISTERED" ||
    input.supplierStatus === "REGISTERED_NON_ATL" ||
    input.supplierStatus === "NON_RESIDENT"
  ) {
    const ref =
      input.supplierStatus === "UNREGISTERED" ||
      input.supplierStatus === "REGISTERED_NON_ATL"
        ? "Withholding Rules 2014, Rule 1(2)(g) & Rule 3(4)/(5A)"
        : "Withholding Rules 2014, Rule 3(5) (non-resident provider)";
    return {
      withholdingFraction: 1,
      fractionLabel: "100% (Full)",
      expectedWithheldPaisa: effectiveTax,
      ruleRef: ref,
      exemptCategory: null,
      requiresTaxFractionIfInvoiceOmitsTax: true,
      depositNotes: `Withhold 100% and deposit under Head "${SRB_WITHHOLDING_RULES_META.headOfAccount}" against "S1" CPR (issue Form SSTW-06 certificate).`,
    };
  }

  // 100% Rule 3(5): Advertisement (excl. 83631/83633), Renting (7211), Ad agents (83620), Auctioneers
  if (
    input.agentType === "AD_RENT_AUCTION_RECIPIENT" ||
    isRule12fCpc(code)
  ) {
    return {
      withholdingFraction: 1,
      fractionLabel: "100% (Full)",
      expectedWithheldPaisa: effectiveTax,
      ruleRef: "Withholding Rules 2014, Rule 1(2)(f) & Rule 3(5)",
      exemptCategory: null,
      requiresTaxFractionIfInvoiceOmitsTax: true,
      depositNotes: `Withhold 100% under Rule 3(5) and report in SST-03 Annex-A / Row 14a (Head B-02384, S1 CPR).`,
    };
  }

  // 100% Rule 3(5A): Insurance agents (71610), commission agents, aggregators, 2%/5% construction contractors (p2-2)
  if (
    input.agentType === "INSURANCE_OR_COMMISSION_PRINCIPAL" ||
    input.agentType === "AGGREGATOR" ||
    input.agentType === "REDUCED_CONTRACTOR_RECIPIENT" ||
    isRule12hToIaCpc(code) ||
    input.rateId === "p2-2"
  ) {
    return {
      withholdingFraction: 1,
      fractionLabel: "100% (Full)",
      expectedWithheldPaisa: effectiveTax,
      ruleRef: "Withholding Rules 2014, Rule 1(2)(h)–(j) & Rule 3(5A)",
      exemptCategory: null,
      requiresTaxFractionIfInvoiceOmitsTax: true,
      depositNotes: `Withhold 100% under Rule 3(5A) and deposit in Head B-02384.`,
    };
  }

  // 80% (4/5th) Rule 3(4A): Federal/Provincial/Local Government & non-company autonomous bodies / SOEs
  if (input.agentType === "GOVERNMENT_OR_NON_COMPANY_SOE") {
    return {
      withholdingFraction: 0.8,
      fractionLabel: "80% (4/5th)",
      expectedWithheldPaisa: Math.round(effectiveTax * 0.8),
      ruleRef: "Withholding Rules 2014, Rule 1(2)(a)–(b) & Rule 3(4A)",
      exemptCategory: null,
      requiresTaxFractionIfInvoiceOmitsTax: true,
      depositNotes: `Withhold 80% (4/5th) of invoiced SST under Rule 3(4A); deposit under Head B-02384 (DDO/SSTW-03 or SST-03 Row 14a).`,
    };
  }

  // Default 20% (1/5th) Rule 3(3): Companies & budget-funded entities
  return {
    withholdingFraction: 0.2,
    fractionLabel: "20% (1/5th)",
    expectedWithheldPaisa:
      input.salesTaxPaisa > 0
        ? Math.round(input.salesTaxPaisa * 0.2)
        : effectiveTax,
    ruleRef: "Withholding Rules 2014, Rule 1(2)(d)–(e) & Rule 3(3)",
    exemptCategory: null,
    requiresTaxFractionIfInvoiceOmitsTax: true,
    depositNotes:
      input.salesTaxPaisa > 0
        ? `Withhold 20% (1/5th) of sales tax under Rule 3(3) (or 100% of applicable tax if invoice omits sales tax); issue SSTW-05 notice & SSTW-06 certificate.`
        : `Invoice omits sales tax: Rule 3(3) requires withholding the full applicable sales tax and depositing under Head B-02384.`,
  };
}
