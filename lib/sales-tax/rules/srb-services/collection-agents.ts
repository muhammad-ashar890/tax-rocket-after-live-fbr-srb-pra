/**
 * SRB Collection Agent Rules 2024 (up to SRB-3-4/26/2026, w.e.f. 1 July 2026),
 * Tax on Specified Services Rules 2023 (up to SRB-3-4/45/2025), and
 * Online Integration of Business (OIB / POS) Rules 2022 (up to SRB-3-4/25/2026).
 */

import type { Paisa } from "../../money";
import type { IsoDate } from "../../types";

export type SrbCollectionScheme =
  | "FOOD_DELIVERY_REGISTERED"
  | "FOOD_DELIVERY_UNREGISTERED"
  | "BANK_REMITTANCE_NON_RESIDENT"
  | "CUSTOM";

export const SRB_COLLECTION_AGENT_META = {
  annexTableForAgent: "Annex-C1 Table-I -> Row 14b",
  annexTableForProvider: "Annex-C1 Table-II (auto-filled credit on SST-03)",
  headOfAccount: "B-02384",
  depositDueDay: 15,
  noInputOffsetRule:
    "Tax collected under Collection Agent Rules 2024 / Specified Services Rules 2023 must be deposited in full in Row 14b (B-02384) without any input tax adjustment or deduction.",
  foodDeliveryCpcs: ["63310", "63320", "63399", "63400"] as const,
  remittanceCpcs: {
    advertising: ["8363"],
    softwareAndCloud: ["7331", "8313", "8314", "8315", "8316", "843"],
    marketResearch: ["83700"],
  },
} as const;

export const SRB_OIB_POS_META = {
  title: "Sindh Sales Tax Special Procedure (Online Integration of Business) Rules, 2022",
  latestAmendment: "Notification No. SRB-3-4/25/2026 (30 June 2026, w.e.f. 1 July 2026)",
  serviceFeeRupeesPerInvoice: 1,
  integrationWindowDays: 45,
  posVendorRequirements:
    "Under substituted Rule 8 (SRB-3-4/25/2026), the POS vendor must be SRB-registered under s.24/24B with a declared physical place of business in Sindh and Active status on SRB ATL.",
} as const;

export interface CollectionTaxComputation {
  baseTaxRatePercent: number;
  collectionRatePercent: number;
  effectivePercentOfGross: number;
  taxCollectedPaisa: Paisa;
  ruleRef: string;
}

/**
 * Computes exact collection tax for Annex-C1 Table-I (Row 14b):
 * - Registered restaurants via food delivery app: 50% of SST payable (8% digital/QR/card or 15% others).
 * - Unregistered restaurants/homechefs via food delivery app:
 *     - before 1 July 2026: 1% of SST payable at 15% (= 0.15% of gross value)
 *     - from 1 July 2026 (SRB-3-4/26/2026): 1% of gross value of specified service
 * - Bank/SBP-authorized remittance agents for non-resident services:
 *     - 3% for IT/software/cloud streaming; 15% for advertising or market research.
 */
export function computeCollectionAgentTax(input: {
  scheme: SrbCollectionScheme;
  grossValuePaisa: Paisa;
  asOf: IsoDate;
  digitalPayment?: boolean;
  cpc?: string;
  customBaseRatePercent?: number;
  customCollectionRatePercent?: number;
}): CollectionTaxComputation {
  const gross = Math.max(0, Math.round(input.grossValuePaisa));

  if (input.scheme === "FOOD_DELIVERY_REGISTERED") {
    const baseRate = input.digitalPayment ? 8 : 15;
    const taxPayable = Math.round((gross * baseRate) / 100);
    const collected = Math.round(taxPayable * 0.5);
    return {
      baseTaxRatePercent: baseRate,
      collectionRatePercent: 50,
      effectivePercentOfGross: baseRate * 0.5,
      taxCollectedPaisa: collected,
      ruleRef:
        "Collection Agent Rules 2024, Rule 3(1) Table S.No. 1 (50% of SST payable)",
    };
  }

  if (input.scheme === "FOOD_DELIVERY_UNREGISTERED") {
    const isNewBasis = input.asOf >= "2026-07-01";
    if (isNewBasis) {
      return {
        baseTaxRatePercent: 15,
        collectionRatePercent: 1,
        effectivePercentOfGross: 1,
        taxCollectedPaisa: Math.round((gross * 1) / 100),
        ruleRef:
          "Collection Agent Rules 2024, Rule 3(1) Table S.No. 2 via SRB-3-4/26/2026 (1% of gross value)",
      };
    }
    // Pre-2026-07-01: 1% of sales tax payable at 15%
    const taxAt15 = Math.round((gross * 15) / 100);
    return {
      baseTaxRatePercent: 15,
      collectionRatePercent: 1,
      effectivePercentOfGross: 0.15,
      taxCollectedPaisa: Math.round((taxAt15 * 1) / 100),
      ruleRef:
        "Collection Agent Rules 2024, Rule 3(1) Table S.No. 2 via SRB-3-4/47/2025 (1% of 15% SST)",
    };
  }

  if (input.scheme === "BANK_REMITTANCE_NON_RESIDENT") {
    const cpc = String(input.cpc ?? "").replace(/\D/g, "");
    const isIt =
      cpc.startsWith("7331") ||
      cpc.startsWith("8313") ||
      cpc.startsWith("8314") ||
      cpc.startsWith("8315") ||
      cpc.startsWith("8316") ||
      cpc.startsWith("843");
    const rate = isIt ? 3 : 15;
    return {
      baseTaxRatePercent: rate,
      collectionRatePercent: 100,
      effectivePercentOfGross: rate,
      taxCollectedPaisa: Math.round((gross * rate) / 100),
      ruleRef:
        "Tax on Specified Services Rules 2023, Rule 3(1) Table (SRB-3-4/45/2025)",
    };
  }

  const base = Math.max(0, input.customBaseRatePercent ?? 15);
  const col = Math.max(0, input.customCollectionRatePercent ?? 100);
  const taxPayable = Math.round((gross * base) / 100);
  const collected = Math.round((taxPayable * col) / 100);
  return {
    baseTaxRatePercent: base,
    collectionRatePercent: col,
    effectivePercentOfGross: (base * col) / 100,
    taxCollectedPaisa: collected,
    ruleRef: "Annex-C1 custom collection entry",
  };
}
