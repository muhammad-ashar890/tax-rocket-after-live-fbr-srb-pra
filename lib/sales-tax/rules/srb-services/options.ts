/**
 * SRB Option / Election Forms (Rules 2011 amended up to SRB-3-4/41/2025)
 * and Sindh Place of Provision of Services Rules, 2023 (amended up to
 * SRB-3-4/46/2025).
 */

import type { Paisa } from "../../money";
import type { IsoDate } from "../../types";
import { cpcIsUnder, normalizeCpcCode } from "./cpc";

export type SrbOptionFormCode =
  | "FORM_B"
  | "FORM_C"
  | "FORM_F"
  | "FORM_G"
  | "FORM_I"
  | "FORM_L"
  | "FORM_R"
  | "FORM_S";

export interface SrbOptionFormMeta {
  formCode: SrbOptionFormCode;
  label: string;
  ruleRef: string;
  rateDescription: string;
  cpcPrefixes: readonly string[];
  exceptCpcPrefixes?: readonly string[];
  rateIds: readonly string[];
  effectiveFrom: IsoDate;
  effectiveTo: IsoDate | null;
  deadlineRule: string;
  requiresPosIntegration?: boolean;
  witnessesRequired: 2;
}

export const SRB_OPTION_FORMS: readonly SrbOptionFormMeta[] = [
  {
    formCode: "FORM_C",
    label: "Form C — Construction services (8% reduced rate)",
    ruleRef: "Rule 42B(6) of SST Rules 2011 (amended SRB-3-4/41/2025)",
    rateDescription: "8% reduced rate (without input tax credit) instead of 15% standard rate",
    cpcPrefixes: ["54"],
    rateIds: ["p2-1"],
    effectiveFrom: "2025-07-01",
    effectiveTo: "2026-06-30",
    deadlineRule: "E-file on e.srb.gos.pk within 21 days of start of financial year (or 14 days before commencing economic activity); 2 witnesses required.",
    witnessesRequired: 2,
  },
  {
    formCode: "FORM_R",
    label: "Form R — Ready-mix concrete services (8% reduced rate)",
    ruleRef: "Rule 42BB of SST Rules 2011 (amended SRB-3-4/41/2025)",
    rateDescription: "8% reduced rate (without input tax credit) instead of 15% standard rate",
    cpcPrefixes: ["54540"],
    rateIds: ["p2-1"],
    effectiveFrom: "2026-07-01",
    effectiveTo: null,
    deadlineRule: "E-file on e.srb.gos.pk within 21 days of FY start (or 14 days pre-commencement); prior reduced-rate filers deemed opted-in unless revoked 21 days before FY.",
    witnessesRequired: 2,
  },
  {
    formCode: "FORM_I",
    label: "Form I — Inter-city road transport / carriage of goods (8% reduced rate)",
    ruleRef: "Rule 42G of SST Rules 2011 (amended SRB-3-4/41/2025)",
    rateDescription: "8% reduced rate (without input tax credit) instead of 15% standard rate",
    cpcPrefixes: ["6511"],
    rateIds: ["p2-7"],
    effectiveFrom: "2025-07-01",
    effectiveTo: null,
    deadlineRule: "E-file on e.srb.gos.pk within 21 days of FY start (or 14 days pre-commencement); excludes petroleum oil tankers & 3% truck adda rule.",
    witnessesRequired: 2,
  },
  {
    formCode: "FORM_F",
    label: "Form F — Intellectual property, trademarks & franchise services (8% reduced rate)",
    ruleRef: "Rule 36(6) of SST Rules 2011 (amended SRB-3-4/41/2025)",
    rateDescription: "8% reduced rate (without input tax credit) instead of 15% standard rate",
    cpcPrefixes: ["733", "83960"],
    exceptCpcPrefixes: ["7331", "7335"],
    rateIds: ["p2-19"],
    effectiveFrom: "2025-07-01",
    effectiveTo: null,
    deadlineRule: "E-file on e.srb.gos.pk within 21 days of start of financial year (or 14 days before commencing); valid across future FYs until withdrawn 21 days before FY.",
    witnessesRequired: 2,
  },
  {
    formCode: "FORM_S",
    label: "Form S — Software, IT systems & cloud/hosting services (3% reduced rate)",
    ruleRef: "Rule 42I of SST Rules 2011 (amended SRB-3-4/41/2025)",
    rateDescription: "3% reduced rate (without input tax credit) instead of 15% standard rate",
    cpcPrefixes: ["7331", "8313", "8314", "8315", "8316", "843"],
    exceptCpcPrefixes: ["83159"],
    rateIds: ["p2-20"],
    effectiveFrom: "2025-07-01",
    effectiveTo: null,
    deadlineRule: "E-file on e.srb.gos.pk within 21 days of FY start (or 14 days pre-commencement); excludes collocation 83159 (19.5%).",
    witnessesRequired: 2,
  },
  {
    formCode: "FORM_L",
    label: "Form L — Call centres & support services (3% reduced rate)",
    ruleRef: "Rule 42J of SST Rules 2011 (amended SRB-3-4/41/2025)",
    rateDescription: "3% reduced rate (without input tax credit) instead of 15% standard rate",
    cpcPrefixes: ["85931", "85991", "859"],
    rateIds: ["p2-32"],
    effectiveFrom: "2025-07-01",
    effectiveTo: null,
    deadlineRule: "E-file on e.srb.gos.pk within 21 days of FY start (or 14 days pre-commencement); 2 witnesses required.",
    witnessesRequired: 2,
  },
  {
    formCode: "FORM_B",
    label: "Form B — Beauty parlours, clinics & slimming centres (POS-linked reduced rate)",
    ruleRef: "Rule 42C of SST Rules 2011",
    rateDescription: "POS-integrated reduced rate (historical 5% up to 30 June 2026) instead of standard/8%",
    cpcPrefixes: ["972"],
    rateIds: ["p2-45b"],
    effectiveFrom: "2025-07-01",
    effectiveTo: "2026-06-30",
    deadlineRule: "Requires e-filing Form B with 2 witnesses AND real-time SRB POS integration with QR-coded invoices.",
    requiresPosIntegration: true,
    witnessesRequired: 2,
  },
  {
    formCode: "FORM_G",
    label: "Form G — Healthcare centres, gyms & physical fitness centres (reduced rate election)",
    ruleRef: "Rule 42CC of SST Rules 2011 (amended SRB-3-4/41/2025)",
    rateDescription: "Elective reduced rate regime subject to Rule 42CC POS & electronic invoicing",
    cpcPrefixes: ["9723"],
    rateIds: [],
    effectiveFrom: "2025-07-01",
    effectiveTo: null,
    deadlineRule: "E-file Form G on e.srb.gos.pk with 2 witnesses & maintain SRB-linked POS billing.",
    requiresPosIntegration: true,
    witnessesRequired: 2,
  },
];

export function optionFormsInForce(asOf: IsoDate): SrbOptionFormMeta[] {
  return SRB_OPTION_FORMS.filter(
    (f) => f.effectiveFrom <= asOf && (f.effectiveTo === null || f.effectiveTo >= asOf),
  );
}

/**
 * Returns the prescribed Option Form (`Form B/C/F/G/I/L/R/S`) required for
 * an option-gated reduced rate on `asOf`, or null if none is prescribed.
 */
export function requiredOptionFormForRate(
  rateId: string,
  cpcRaw: string,
  asOf: IsoDate,
): SrbOptionFormMeta | null {
  const code = normalizeCpcCode(cpcRaw);
  const forms = optionFormsInForce(asOf);
  const byRate = forms.find((f) => f.rateIds.includes(rateId));
  if (byRate) return byRate;
  if (rateId === "p2-9" && cpcIsUnder(code, "6513")) {
    // Pipeline transport Part II S.No. 9 requires option under general condition (2)
    return {
      formCode: "FORM_I",
      label: "Option election — Pipeline transport (8% reduced rate)",
      ruleRef: "Second Schedule Part II S.No. 9 & General Condition (2)",
      rateDescription: "8% reduced rate (without input tax credit) instead of 15% standard rate",
      cpcPrefixes: ["6513"],
      rateIds: ["p2-9"],
      effectiveFrom: "2025-07-01",
      effectiveTo: null,
      deadlineRule: "E-file option on e.srb.gos.pk within 21 days of start of financial year.",
      witnessesRequired: 2,
    };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Place of Provision of Services Rules, 2023 (amended up to SRB-3-4/46/2025)
// ---------------------------------------------------------------------------

export type SrbProvinceCode =
  | "SINDH"
  | "PUNJAB"
  | "KPK"
  | "BALOCHISTAN"
  | "ICT"
  | "NON_TARIFF";

export const SRB_PROVINCE_LABELS: ReadonlyArray<{
  code: SrbProvinceCode;
  label: string;
  hasSalesTaxAct: boolean;
}> = [
  { code: "SINDH", label: "Sindh (SRB)", hasSalesTaxAct: true },
  { code: "PUNJAB", label: "Punjab (PRA)", hasSalesTaxAct: true },
  { code: "KPK", label: "Khyber Pakhtunkhwa (KPRA)", hasSalesTaxAct: true },
  { code: "BALOCHISTAN", label: "Balochistan (BRA)", hasSalesTaxAct: true },
  { code: "ICT", label: "Islamabad Capital Territory (FBR)", hasSalesTaxAct: true },
  { code: "NON_TARIFF", label: "Non-Tariff / AJK / GB / Exempt Area", hasSalesTaxAct: false },
];

export interface SrbInterProvinceComputation {
  cpc: string;
  originProvince: SrbProvinceCode;
  destinationProvince: SrbProvinceCode;
  sindhSharePercent: 0 | 50 | 100;
  sindhValuePaisa: Paisa;
  outOfSindhValuePaisa: Paisa;
  admissibleInputPaisa: Paisa;
  disallowedInputPaisa: Paisa;
  ruleRef: string;
  explanation: string;
}

/**
 * Computes Sindh vs out-of-Sindh service value and Rule 10 proportional input tax
 * under the Sindh Place of Provision of Services Rules, 2023 (SRB-3-4/46/2025).
 */
export function computeInterProvinceSplit(input: {
  cpc: string;
  originProvince: SrbProvinceCode;
  destinationProvince: SrbProvinceCode;
  isCompany: boolean;
  totalValuePaisa: Paisa;
  totalInputTaxPaisa: Paisa;
  bookingProvince?: SrbProvinceCode;
}): SrbInterProvinceComputation {
  const code = normalizeCpcCode(input.cpc);
  const value = Math.max(0, Math.round(input.totalValuePaisa));
  const totalInput = Math.max(0, Math.round(input.totalInputTaxPaisa));
  const origin = input.originProvince;
  const dest = input.destinationProvince;

  const isPowerTransmission =
    cpcIsUnder(code, "69111") || cpcIsUnder(code, "86311");
  const isRoadOrPipeline =
    cpcIsUnder(code, "6511") || cpcIsUnder(code, "6513");

  let sindhPct: 0 | 50 | 100 = 0;
  let ruleRef = "Place of Provision Rules, 2023";
  let explanation = "";

  if (isPowerTransmission) {
    // Rule 9: inter-province electric power transmission is split 50% origin / 50% destination
    // if both are taxable provinces; 100% if one is Sindh and the other is non-tariff.
    ruleRef = "Place of Provision Rules, 2023 — Rule 9 & Rule 10";
    if (origin === "SINDH" && dest === "SINDH") {
      sindhPct = 100;
      explanation = "Both origination and termination are in Sindh (100% taxable in Sindh).";
    } else if (origin === "SINDH" || dest === "SINDH") {
      const other = origin === "SINDH" ? dest : origin;
      if (other === "NON_TARIFF") {
        sindhPct = 100;
        explanation = "One end is Sindh and the other is a non-tariff area: 100% taxable in Sindh under Rule 9.";
      } else {
        sindhPct = 50;
        explanation = "Inter-province electric power transmission between two taxable jurisdictions: 50% Sindh / 50% other province under Rule 9.";
      }
    } else {
      sindhPct = 0;
      explanation = "Neither origination nor termination is in Sindh: 0% Sindh taxable value.";
    }
  } else if (isRoadOrPipeline) {
    if (input.isCompany || cpcIsUnder(code, "6513")) {
      ruleRef = "Place of Provision Rules, 2023 — Rule 8(1) & Rule 10";
      if (origin === "SINDH" && dest === "SINDH") {
        sindhPct = 100;
        explanation = "Intra-Sindh goods transport by road/pipeline: 100% taxable in Sindh.";
      } else if (origin === "SINDH" || dest === "SINDH") {
        const other = origin === "SINDH" ? dest : origin;
        if (other === "NON_TARIFF") {
          sindhPct = 100;
          explanation = "Sindh to/from non-tariff area: 100% taxable in Sindh under Rule 8(1).";
        } else {
          sindhPct = 50;
          explanation = "Inter-province road/pipeline goods transport by a company: 50% Sindh / 50% other province under Rule 8(1).";
        }
      } else {
        sindhPct = 0;
        explanation = "Neither origin nor destination is in Sindh: 0% Sindh taxable value.";
      }
    } else {
      ruleRef = "Place of Provision Rules, 2023 — Rule 8(2) & Rule 10";
      const booking = input.bookingProvince ?? origin;
      sindhPct = booking === "SINDH" ? 100 : 0;
      explanation =
        sindhPct === 100
          ? "Non-company road goods transport: 100% taxable where the service is booked (Sindh) under Rule 8(2)."
          : "Non-company road goods transport booked outside Sindh: 0% Sindh taxable value under Rule 8(2).";
    }
  } else {
    // General Rule 3–7 fallback: if provided/consumed outside Sindh, 0%; inside Sindh, 100%
    ruleRef = "Place of Provision Rules, 2023 — Rules 3–7 & Rule 10";
    if (origin === "SINDH" && dest === "SINDH") {
      sindhPct = 100;
      explanation = "Provided and terminated in Sindh (100% Sindh taxable value).";
    } else if (origin === "SINDH" || dest === "SINDH") {
      sindhPct = 50;
      explanation = "Allocated 50% to Sindh and 50% to other jurisdiction.";
    } else {
      sindhPct = 0;
      explanation = "Provided wholly outside Sindh (0% Sindh taxable value).";
    }
  }

  const sindhValuePaisa =
    sindhPct === 100 ? value : sindhPct === 0 ? 0 : Math.round(value / 2);
  const outOfSindhValuePaisa = value - sindhValuePaisa;
  const admissibleInputPaisa =
    value > 0
      ? Math.round((totalInput * sindhValuePaisa) / value)
      : sindhPct === 100
        ? totalInput
        : 0;
  const disallowedInputPaisa = Math.max(0, totalInput - admissibleInputPaisa);

  return {
    cpc: code,
    originProvince: origin,
    destinationProvince: dest,
    sindhSharePercent: sindhPct,
    sindhValuePaisa,
    outOfSindhValuePaisa,
    admissibleInputPaisa,
    disallowedInputPaisa,
    ruleRef,
    explanation,
  };
}
