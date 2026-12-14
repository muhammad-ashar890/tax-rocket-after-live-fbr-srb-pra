/**
 * IRIS Capital Gain + Final Tax fields — read from the live portal captures.
 *
 * EVIDENCE (uploaded 2026-11-10, return 114(1), taxpayer "Myself", TY2026):
 *   - Capital Gain.txt                                   → the sheet's own rows
 *   - Capital Gain Assets popup all fields selected.txt   → 37 capital-asset entry types
 *   - Capital Gain Assets popup open.txt                  → confirms the popup is the 37 entry list
 *   - Capital Gain property popup open.txt                → 37(1A) property popup (no entry types rendered)
 *   - tax deductions.txt / tax deductions final tax popup*.txt
 *                                                         → Final Tax and Minimum Tax rows
 *
 * THE "37A 15%" CAPTURE (2026-11-10, final upload) — the row that actually types
 *   Rows rendered: 999916 (Final Tax header), 64220050, 64220158,
 *   999917 (Minimum Tax header), 64050050.
 *
 *   Header 999916 columns: Description · Code · Taxable Amount ·
 *   Tax Collected / Deducted · Tax Chargeable · Attributable Taxable Income ·
 *   Tax on Attributable Taxable Income · Difference of Minimum Tax Chargeable.
 *
 *   Row 64220158 "Capital Gains on Securities / Mutual Funds / Collective
 *   Schemes / REIT u/s 37A @15%" renders THREE inputs: Taxable Amount
 *   (enabled), Tax Collected / Deducted (enabled), Tax Chargeable
 *   (disabled="") — pattern "EED", the same shape the dividend Final Tax rows
 *   have. 64220156 never showed a typeable cell in any capture, so the writable
 *   ATL 15% row is 64220158 (proven in lib/tax/portal-row-evidence.ts as
 *   writeableInputIndexes [0, 1]).
 *
 * THE 4043 SCREENSHOT (2026-11-10)
 *   Row 4043 "Capital Gain u/s 37A (Securities)" renders with its amount cell
 *   DISABLED and an amber warning plus the tooltip:
 *     "Please add Capital Gain on Securities as Final Income on Tax Deduction page".
 *   So the Capital Gain sheet cannot be written directly for a 37A gain: the
 *   gain is first entered as FINAL INCOME on Capital Gain > Tax Deductions →
 *   Final Tax (row 64220158), and 4043 then derives from it. 4000 stays
 *   IRIS-computed throughout.
 */

export type IrisCapturedField = {
  code: string;
  label: string;
  /** Sheet / schedule the field is rendered on. */
  area: string;
  section: string;
  /** "Summary" rows are IRIS-computed and read-only. */
  level: "Summary" | "Line item" | "Popup entry type";
  /** Columns the row exposes, in portal order. */
  columns: readonly string[];
};

export const CAPITAL_GAIN_SHEET_ROWS = [
  {
    code: "4000",
    label: "Total Capital Gain /(Loss)",
    area: "Capital Gain (114(1))",
    section: "Capital Gain on Asset / Property / Securities",
    level: "Summary",
    columns: [
      "Total Amount",
      "Subject to Final Tax",
      "Subject to Exemption",
      "Subject to Normal Tax",
    ],
  },
  {
    code: "4041",
    label: "Capital Gain u/s 37(Capital Assets)",
    area: "Capital Gain (114(1))",
    section: "Capital Gain on Asset / Property / Securities",
    level: "Line item",
    columns: ["Taxable Amount / Capital Gain / Loss", "Tax Deducted", "Tax Chargeable"],
  },
  {
    code: "4042",
    label: "Capital Gain u/s 37(1A)(Property)",
    area: "Capital Gain (114(1))",
    section: "Capital Gain on Asset / Property / Securities",
    level: "Line item",
    columns: ["Taxable Amount / Capital Gain / Loss", "Tax Deducted", "Tax Chargeable"],
  },
  {
    code: "4043",
    label: "Capital Gain u/s 37A (Securities)",
    area: "Capital Gain (114(1))",
    section: "Capital Gain on Asset / Property / Securities",
    level: "Line item",
    columns: ["Taxable Amount / Capital Gain / Loss", "Tax Deducted", "Tax Chargeable"],
  },
] as const satisfies readonly IrisCapturedField[];

/**
 * Entry types the 37 (Capital Assets) popup offers. Each entry rolls up into
 * 4041; the description text is the portal's own wording.
 */
export const CAPITAL_ASSET_ENTRY_TYPES = [
  { code: "64340111", label: "Gold", area: "Capital Gain (114(1))", section: "37 Capital Assets entry", level: "Popup entry type", columns: [] },
  { code: "64340213", label: "Jewelry", area: "Capital Gain (114(1))", section: "37 Capital Assets entry", level: "Popup entry type", columns: [] },
  { code: "64340214", label: "Coins", area: "Capital Gain (114(1))", section: "37 Capital Assets entry", level: "Popup entry type", columns: [] },
  { code: "64340215", label: "Painting", area: "Capital Gain (114(1))", section: "37 Capital Assets entry", level: "Popup entry type", columns: [] },
  { code: "64340216", label: "Shares of Company sold outside the preview of NCCPL / PSX", area: "Capital Gain (114(1))", section: "37 Capital Assets entry", level: "Popup entry type", columns: [] },
  { code: "64340217", label: "Shares of Listed Company sold outside the preview of NCCPL / PSX", area: "Capital Gain (114(1))", section: "37 Capital Assets entry", level: "Popup entry type", columns: [] },
  { code: "64340218", label: "Motor Vehicle", area: "Capital Gain (114(1))", section: "37 Capital Assets entry", level: "Popup entry type", columns: [] },
  { code: "64340219", label: "Others", area: "Capital Gain (114(1))", section: "37 Capital Assets entry", level: "Popup entry type", columns: [] },
] as const satisfies readonly IrisCapturedField[];

/**
 * Tax Deductions → Final Tax, the rows that exist on this return. 999916 and
 * 999917 are schedule headers, not amounts.
 */
export const FINAL_TAX_CAPITAL_GAIN_ROWS = [
  { code: "999916", label: "Final Tax", area: "Tax Deductions", section: "Final Tax", level: "Summary", columns: ["Amount"] },
  { code: "64220050", label: "Capital Gains on Immovable Property u/s 37(1A)", area: "Tax Deductions", section: "Final Tax", level: "Line item", columns: ["Amount"] },
  { code: "64220151", label: "Capital Gains on Securities u/s 37A @0% (where security was acquired prior to July 01,2013)", area: "Tax Deductions", section: "Final Tax", level: "Line item", columns: ["Amount"] },
  { code: "64220152", label: "Capital Gains on Securities u/s 37A @2.5%", area: "Tax Deductions", section: "Final Tax", level: "Line item", columns: ["Amount"] },
  { code: "64220153", label: "Capital Gains on Securities u/s 37A @5% (PMEX/Cash Settled Securities)", area: "Tax Deductions", section: "Final Tax", level: "Line item", columns: ["Amount"] },
  { code: "64220157", label: "Capital Gains on Securities u/s 37A @7.5%", area: "Tax Deductions", section: "Final Tax", level: "Line item", columns: ["Amount"] },
  { code: "64220158", label: "Capital Gains on Securities / Mutual Funds / Collective Schemes / REIT u/s 37A @15%", area: "Tax Deductions", section: "Final Tax", level: "Line item", columns: ["Amount"] },
  { code: "64220161", label: "Capital Gains on Securities / Mutual Funds / Collective Schemes / REIT (For stock funds) u/s 37A", area: "Tax Deductions", section: "Final Tax", level: "Line item", columns: ["Amount"] },
  { code: "64220159", label: "Capital Gains on Securities / Mutual Funds / Collective Schemes / REIT (Other than stock funds) u/s 37A", area: "Tax Deductions", section: "Final Tax", level: "Line item", columns: ["Amount"] },
  { code: "64220155", label: "Capital Gains on Securities u/s 37A @12.5% (where securities acquired between July 01, 2013 to June 30,2022)", area: "Tax Deductions", section: "Final Tax", level: "Line item", columns: ["Amount"] },
  { code: "64220162", label: "Capital Gains on Securities u/s 37A @10%(where securities acquired between 1st day of July, 2022 and 30th June, 2024)", area: "Tax Deductions", section: "Final Tax", level: "Line item", columns: ["Amount"] },
  { code: "64220156", label: "Capital Gains on Securities u/s 37A @15%", area: "Tax Deductions", section: "Final Tax", level: "Line item", columns: ["Amount"] },
  { code: "999917", label: "Minimum Tax", area: "Tax Deductions", section: "Minimum Tax", level: "Summary", columns: ["Amount"] },
  { code: "64050050", label: "Tax Deductible from Non-Residents on Capital Gains on Disposal of Debt Instruments/Government Securities/Certificates Invested through FCVA/NRVA u/s 152(1DA) /Division II, Part III,1st Schedule", area: "Tax Deductions", section: "Final Tax", level: "Line item", columns: ["Amount"] },
] as const satisfies readonly IrisCapturedField[];

/** Every code captured from the portal pages, for the mapping document/tests. */
export const CAPITAL_GAIN_CAPTURED_FIELDS = [
  ...CAPITAL_GAIN_SHEET_ROWS,
  ...CAPITAL_ASSET_ENTRY_TYPES,
  ...FINAL_TAX_CAPITAL_GAIN_ROWS,
] as const;

/** The row IRIS computes — never written by the agent. */
export const CAPITAL_GAIN_SUMMARY_CODE = "4000";

/**
 * A resident's Section 151A debt-security gain, and the reason no code is
 * assigned automatically without portal verification.
 */
export const SECTION_151A_DEBT_SECURITY_GAP_REASON =
  "The IRIS Capital Gain sheet exposes three rows only — 4041 u/s 37 (Capital Assets), 4042 u/s 37(1A) (Property) and 4043 u/s 37A (Securities) — and Tax Deductions > Final Tax exposes 64220050 (37(1A)) and the 6422015x 37A rates. None of them is a resident's Section 151A gain on disposal of debt securities (T-bills / PIBs), and 4000 is an IRIS-computed summary. So the gain (and its withholding) is a manual entry: confirm the row it belongs to on the live return, or confirm it is not entered anywhere.";

/** True when a code is one of the IRIS-computed summary rows. */
export function isIrisSummaryRow(code: string) {
  return (
    code === CAPITAL_GAIN_SUMMARY_CODE ||
    code === "999916" ||
    code === "999917"
  );
}
