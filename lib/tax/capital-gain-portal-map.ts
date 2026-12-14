/**
 * Capital gain (§151A debt securities) → IRIS Final Tax mapper.
 *
 * The Capital Gain sheet row 4043 "Capital Gain u/s 37A (Securities)" is
 * disabled on the live return and carries the tooltip:
 *   "Please add Capital Gain on Securities as Final Income on Tax Deduction page"
 *
 * On Capital Gain > Tax Deductions > Final Tax (header row 999916), row
 * 64220158 "Capital Gains on Securities / Mutual Funds / Collective Schemes /
 * REIT u/s 37A @15%" is the only 37A row captured with EED writable cells
 * (Taxable Amount + Tax Deducted enabled, Tax Chargeable disabled).
 *
 * A 30% (non-ATL) gain has NO captured portal row at all and stays a gap.
 */
import { FINAL_TAX_CAPITAL_GAIN_ROWS } from "./iris-capital-gain-codes";

export const CAPITAL_GAIN_FINAL_TAX_ROW_ATL = FINAL_TAX_CAPITAL_GAIN_ROWS.find(
  (row) => row.code === "64220158",
)!;

export const CAPITAL_GAIN_FINAL_TAX_GRID_SPEC = {
  panelTitle: "Final Tax",
  pickerTitle: "Add Final Tax",
  headerRowId: "999916",
  headers: ["Taxable Amount", "Tax Deducted", "Tax Chargeable"] as const,
};

export const CAPITAL_GAIN_FINAL_TAX_ROWS_POSSIBLE = FINAL_TAX_CAPITAL_GAIN_ROWS.filter(
  (row) => ["64220156", "64220158", "64220159", "64220161"].includes(row.code),
);

/** The capital-gain row IRIS fills itself once the Final Tax row exists. */
export const CAPITAL_GAIN_SHEET_ROW_SECURITIES = "4043";

export type CapitalGainLedgerLike = {
  id?: string | null;
  entryType: string;
  category?: string | null;
  amount: unknown;
  description?: string | null;
};

export type CapitalGainFinalTaxRow = {
  irisCode: string;
  irisDescription: string;
  /** IRIS "Taxable Amount" — the gain itself. */
  taxableAmount: number;
  /** IRIS "Tax Deducted" — the §151A withholding. */
  taxDeducted: number;
  /** Row 4043, which IRIS computes from this row and the agent never types. */
  sheetCode: string;
  entryIds: string[];
};

export type CapitalGainPortalPlan =
  | { kind: "rows"; rows: CapitalGainFinalTaxRow[] }
  | { kind: "gap"; category: string; totalAmount: number; reason: string; entryIds: string[] }
  | { kind: "none" };

const normalize = (value: unknown) =>
  String(value ?? "").toUpperCase().replace(/[^A-Z0-9]+/g, "_");

const toAmount = (value: unknown) => {
  const amount = Number(value ?? 0);
  return Number.isFinite(amount) ? amount : 0;
};

/**
 * Builds the Final Tax row directly from owner-verified Capital Gains
 * evidence (without requiring synthetic INCOME/TAX_PAYMENT ledger rows).
 */
export function buildCapitalGainFinalTaxPlanFromEvidence(params: {
  grossGain: number;
  taxWithheld: number;
  filerStatus?: string | null;
  sourceId?: string;
}): CapitalGainPortalPlan {
  if (!Number.isSafeInteger(params.grossGain) || params.grossGain <= 0) {
    return { kind: "none" };
  }
  if (!Number.isSafeInteger(params.taxWithheld) || params.taxWithheld < 0) {
    return { kind: "none" };
  }
  const entryIds = params.sourceId ? [params.sourceId] : [];
  const status = String(params.filerStatus ?? "ATL").toUpperCase();
  if (status !== "ATL") {
    return {
      kind: "gap",
      category: "CAPITAL_GAINS_NON_ATL",
      totalAmount: params.grossGain,
      reason:
        "The Final Tax list captured from the portal offers the 37A securities rows at 0% / 2.5% / 5% / 7.5% / 10% / 12.5% / 15% only — there is no 30% (non-ATL) capital-gain row. Enter this non-ATL gain on the live return yourself and confirm the row it belongs to.",
      entryIds,
    };
  }
  return {
    kind: "rows",
    rows: [
      {
        irisCode: CAPITAL_GAIN_FINAL_TAX_ROW_ATL.code,
        irisDescription: CAPITAL_GAIN_FINAL_TAX_ROW_ATL.label,
        taxableAmount: params.grossGain,
        taxDeducted: Math.min(params.taxWithheld, params.grossGain),
        sheetCode: CAPITAL_GAIN_SHEET_ROW_SECURITIES,
        entryIds,
      },
    ],
  };
}

/**
 * Builds the Final Tax row for capital-gain ledger rows (legacy/unit parity).
 */
export function buildCapitalGainFinalTaxPlan(params: {
  entries: readonly CapitalGainLedgerLike[];
  filerStatus?: string | null;
}): CapitalGainPortalPlan {
  const gainEntries = params.entries.filter(
    (entry) =>
      entry.entryType === "INCOME" &&
      ["CAPITAL_GAINS", "CAPITAL_GAIN"].includes(normalize(entry.category)) &&
      toAmount(entry.amount) > 0,
  );
  if (gainEntries.length === 0) return { kind: "none" };

  const gain = gainEntries.reduce((total, entry) => total + toAmount(entry.amount), 0);
  const withheld = params.entries
    .filter(
      (entry) =>
        entry.entryType === "EXPENSE" &&
        ["TAX_PAYMENT", "TAX_DEDUCTED"].includes(normalize(entry.category)),
    )
    .reduce((total, entry) => total + toAmount(entry.amount), 0);
  const entryIds = gainEntries
    .map((entry) => entry.id)
    .filter((id): id is string => typeof id === "string" && id.length > 0);

  return buildCapitalGainFinalTaxPlanFromEvidence({
    grossGain: Math.round(gain),
    taxWithheld: Math.max(0, Math.round(withheld)),
    filerStatus: params.filerStatus,
    sourceId: entryIds[0],
  });
}

export type CapitalGainTaxDeductionAgentField = {
  key: string;
  regime: "final";
  irisCode: string;
  label: string;
  panelTitle: string;
  pickerTitle: string;
  headerRowId: string;
  headers: string[];
  cells: string;
  values: { columnIndex: number; column: string; value: string }[];
};

export function buildCapitalGainTaxDeductionAgentFields(
  plan: CapitalGainPortalPlan,
  evidence: Record<string, { writeableInputIndexes: number[] }>,
): CapitalGainTaxDeductionAgentField[] {
  if (plan.kind !== "rows") return [];
  const spec = CAPITAL_GAIN_FINAL_TAX_GRID_SPEC;
  const fields: CapitalGainTaxDeductionAgentField[] = [];
  for (const row of plan.rows) {
    const writable = evidence[row.irisCode]?.writeableInputIndexes ?? [];
    const cells = spec.headers
      .map((_, index) => (writable.includes(index) ? "E" : "D"))
      .join("");
    if (cells !== "EED") continue;
    fields.push({
      key: `${row.irisCode}:capitalGainFinalTax`,
      regime: "final",
      irisCode: row.irisCode,
      label: row.irisDescription,
      panelTitle: spec.panelTitle,
      pickerTitle: spec.pickerTitle,
      headerRowId: spec.headerRowId,
      headers: [...spec.headers],
      cells,
      values: [
        {
          columnIndex: 0,
          column: spec.headers[0],
          value: String(Math.round(row.taxableAmount)),
        },
        {
          columnIndex: 1,
          column: spec.headers[1],
          value: String(Math.round(row.taxDeducted)),
        },
      ],
    });
  }
  return fields;
}
