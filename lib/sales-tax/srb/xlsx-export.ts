/**
 * Multi-sheet Excel (.xlsx) export for Sindh Sales Tax on Services (FORM SST-03)
 * and downloadable Annex-C / Annex-A blank import templates.
 */

import ExcelJS from "exceljs";
import { lastDayOfMonth } from "../dates";
import {
  findAnyRateOption,
  findCpc,
  getSrbDueDates,
  isSrbDueDateProfileMonthlyConfirmed,
  SRB_OPTION_FORMS,
  type SrbDueDateProfile,
} from "../rules/srb-services";
import type { TaxPeriod } from "../types";
import type { SrbAnnualRollup } from "./annual";
import type {
  SrbFigures,
  SrbPurchaseEntry,
  SrbReturnResult,
  SrbSaleEntry,
} from "./types";

const toRupees = (paisa: number): number => Math.round(paisa) / 100;

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function styleHeaderRow(sheet: ExcelJS.Worksheet, rowNo: number) {
  const row = sheet.getRow(rowNo);
  row.font = { bold: true };
  row.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFEFF6FF" },
  };
  sheet.views = [{ state: "frozen", ySplit: rowNo }];
}

function autoFitColumns(sheet: ExcelJS.Worksheet) {
  sheet.columns.forEach((column) => {
    let maxLen = 12;
    column.eachCell?.({ includeEmpty: false }, (cell) => {
      const len = String(cell.value ?? "").length;
      if (len > maxLen) maxLen = len;
    });
    column.width = Math.min(maxLen + 4, 48);
  });
}

function pkrOrBlank(paisa: number | null | undefined): number | null {
  if (paisa === null || paisa === undefined) return null;
  return toRupees(paisa);
}

export async function buildSrbReturnWorkbook(input: {
  businessName: string;
  registrationNo: string;
  period: TaxPeriod;
  result: SrbReturnResult;
  sales: SrbSaleEntry[];
  purchases: SrbPurchaseEntry[];
  figures: SrbFigures;
  dueDateProfile?: SrbDueDateProfile | null;
}): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Sindh Sales Tax Workspace (FORM SST-03)";
  wb.created = new Date();

  const asOf = lastDayOfMonth(input.period);
  const periodLabel = `${MONTHS[input.period.month - 1]} ${input.period.year}`;
  const dueDates = getSrbDueDates(input.period, undefined, input.dueDateProfile ?? undefined);
  const monthlyProfileConfirmed = isSrbDueDateProfileMonthlyConfirmed(input.dueDateProfile);
  const pendingProfileNotices = dueDates?.overridesPendingProfileReview ?? [];
  const appliedProfileNotices = dueDates?.overridesApplied ?? [];

  // 1. SST-03 Return Summary
  const sReturn = wb.addWorksheet("SST-03 Return");
  sReturn.addRow(["Sindh Revenue Board — FORM SST-03 Working Sheet"]);
  sReturn.getRow(1).font = { bold: true, size: 13 };
  sReturn.addRow([`Business: ${input.businessName || "Unlisted"}`, `SNTN/NTN: ${input.registrationNo || "Not set"}`, `Tax Period: ${periodLabel}`]);
  if (dueDates) {
    sReturn.addRow([
      `${monthlyProfileConfirmed ? "Annex-C monthly baseline" : "Annex-C monthly baseline reference only"}: ${dueDates.annexC}`,
      `${monthlyProfileConfirmed ? "Payment monthly baseline" : "Payment monthly baseline reference only"}: ${dueDates.payment}`,
      `${pendingProfileNotices.length > 0
        ? "SST-03 monthly baseline reference only (profile/notice review; not a final deadline)"
        : appliedProfileNotices.length > 0
          ? "SST-03 profile-specific date (user-reported profile)"
          : monthlyProfileConfirmed
            ? "SST-03 monthly baseline (user-reported profile)"
            : "SST-03 monthly baseline reference only (frequency not confirmed)"}: ${dueDates.returnFiling}`,
    ]);
    if (!monthlyProfileConfirmed && pendingProfileNotices.length === 0) {
      const profileRow = sReturn.addRow([
        "PROFILE NOT CONFIRMED: These 10th/15th/18th monthly baseline dates are references only, not confirmed applicable deadlines for this taxpayer. TaxRocket does not calculate late-return days or Rule 12 timing until a user-confirmed monthly profile is saved. Confirm profile and deadlines with SRB.",
      ]);
      profileRow.font = { color: { argb: "FF92400E" }, italic: true };
    }
    for (const notice of pendingProfileNotices) {
      const noticeRow = sReturn.addRow([
        `PROFILE-SCOPED SRB NOTICE NOT APPLIED: ${notice.reference} may extend e-filing to ${notice.date} only for ${notice.scope.label}. ${notice.note ?? ""} Source: ${notice.sourceUrl}. Profile not confirmed; baseline is not a final deadline or late/Rule 12 determination.`,
      ]);
      noticeRow.font = { color: { argb: "FF92400E" }, italic: true };
    }
    for (const notice of appliedProfileNotices) {
      const noticeRow = sReturn.addRow([
        `PROFILE-SCOPED SRB NOTICE APPLIED: ${notice.reference} may extend e-filing to ${notice.date} only for ${notice.scope.label}. This relies on the user-reported e-SRB profile; TaxRocket has not verified it. ${notice.note ?? ""} Source: ${notice.sourceUrl}. Confirm applicability with SRB.`,
      ]);
      noticeRow.font = { color: { argb: "FF92400E" }, italic: true };
    }
  } else if (
    input.dueDateProfile?.confirmedByUserFromESrbProfile === true &&
    input.dueDateProfile.returnFrequency === "quarterly"
  ) {
    sReturn.addRow(["Quarterly e-SRB profile reported. This monthly worksheet is not a quarterly return; monthly due dates are not calculated."]);
  } else {
    sReturn.addRow(["Tax period outside supported SRB calendar; due dates are not calculated."]);
  }
  sReturn.addRow([]);
  const headerRowNo = sReturn.rowCount + 1;
  sReturn.addRow(["Sr.", "Description", "Status", "Value (PKR)", "Tax / Amount (PKR)", "Notes"]);
  styleHeaderRow(sReturn, headerRowNo);

  for (const line of input.result.lines) {
    const row = sReturn.addRow([
      line.sr,
      line.description,
      line.status,
      pkrOrBlank(line.value),
      pkrOrBlank(line.amount),
      line.note ?? "",
    ]);
    row.getCell(4).numFmt = "#,##0.00";
    row.getCell(5).numFmt = "#,##0.00";
  }

  const r14a = input.result.bySr["14a"]?.amount ?? 0;
  const r14b = input.result.bySr["14b"]?.amount ?? 0;
  if (r14a > 0 || r14b > 0 || input.result.posFeeRupees > 0) {
    sReturn.addRow([]);
    sReturn.addRow(["Statutory Deposit Guidance (Head B-02384 / POS)"]);
    if (r14a > 0) {
      sReturn.addRow([
        "14a",
        "Withheld by you as withholding agent — deposit under Head B-02384 with S1 CPR; issue Form SSTW-05/06",
        "payable",
        null,
        toRupees(r14a),
        "",
      ]);
    }
    if (r14b > 0) {
      sReturn.addRow([
        "14b",
        "Collected as collection agent (Annex-C1 Table-I) — deposit under Head B-02384 by 15th without input offset",
        "payable",
        null,
        toRupees(r14b),
        "",
      ]);
    }
    if (input.result.posFeeRupees > 0) {
      sReturn.addRow([
        "POS",
        `OIB Rules 2022 Rule 5 POS service fee (${input.figures.posInvoiceCount} invoices x Re 1)`,
        "info",
        null,
        input.result.posFeeRupees,
        "",
      ]);
    }
  }
  autoFitColumns(sReturn);

  // 2. Annex-C Sales
  const sSales = wb.addWorksheet("Annex-C Sales");
  sSales.addRow([
    "Doc Type",
    "Doc No",
    "Doc Date",
    "Buyer NTN/CNIC",
    "Buyer Name",
    "Buyer Type",
    "CPC Code",
    "Service Description",
    "Rate",
    "Portal Row",
    "Value Excl. Tax (PKR)",
    "Sales Tax (PKR)",
    "ST Withheld by Buyer (PKR)",
    "Original Doc No",
    "Reason",
  ]);
  styleHeaderRow(sSales, 1);
  for (const entry of input.sales) {
    const rate = findAnyRateOption(entry.rateId, asOf);
    const cpc = findCpc(entry.cpc);
    const row = sSales.addRow([
      entry.docType,
      entry.docNo,
      entry.docDate,
      entry.buyerNtn,
      entry.buyerName,
      entry.buyerType,
      entry.cpc,
      cpc?.title ?? "",
      rate?.label ?? entry.rateId,
      rate?.row ?? "",
      toRupees(entry.valueExclTax),
      toRupees(entry.salesTax),
      toRupees(entry.stWithheld),
      entry.originalDocNo ?? "",
      entry.reason ?? "",
    ]);
    row.getCell(4).numFmt = "@";
    row.getCell(2).numFmt = "@";
    row.getCell(11).numFmt = "#,##0.00";
    row.getCell(12).numFmt = "#,##0.00";
    row.getCell(13).numFmt = "#,##0.00";
  }
  autoFitColumns(sSales);

  // 3. Annex-A Purchases
  const sPurch = wb.addWorksheet("Annex-A Purchases");
  sPurch.addRow([
    "Doc Type",
    "Doc No",
    "Doc Date",
    "Supplier NTN/CNIC",
    "Supplier Name",
    "Supplier Type",
    "Kind",
    "CPC / HS Code",
    "Attribution",
    "Value Excl. Tax (PKR)",
    "Sales Tax (PKR)",
    "Non-Creditable (PKR)",
    "Non-Creditable Reason",
    "ST Withheld as Agent (PKR)",
    "Sec 73 Bank Payment Ref",
    "Sec 73 Payment Date",
  ]);
  styleHeaderRow(sPurch, 1);
  for (const entry of input.purchases) {
    const paySummary = entry.paymentRef
      ? `${entry.paymentRef.mode}: ${entry.paymentRef.refNo}${entry.paymentRef.bankName ? ` (${entry.paymentRef.bankName})` : ""}`
      : entry.supplierType === "REGISTERED" && entry.valueExclTax + entry.salesTax >= 5_000_000 && entry.docType !== "CN"
        ? "UNVERIFIED (>= Rs 50,000)"
        : "";
    const row = sPurch.addRow([
      entry.docType,
      entry.docNo,
      entry.docDate,
      entry.supplierNtn,
      entry.supplierName,
      entry.supplierType,
      entry.kind,
      entry.kind === "GOODS" ? entry.hsCode : entry.cpc,
      entry.attribution ?? "COMMON",
      toRupees(entry.valueExclTax),
      toRupees(entry.salesTax),
      toRupees(entry.nonCreditable),
      entry.nonCreditableReason ?? "",
      toRupees(entry.stWithheldAsAgent),
      paySummary,
      entry.paymentRef?.paidDate ?? "",
    ]);
    row.getCell(4).numFmt = "@";
    row.getCell(2).numFmt = "@";
    row.getCell(10).numFmt = "#,##0.00";
    row.getCell(11).numFmt = "#,##0.00";
    row.getCell(12).numFmt = "#,##0.00";
    row.getCell(14).numFmt = "#,##0.00";
  }
  autoFitColumns(sPurch);

  // 4. Annex-B Imports
  const sAnnexB = wb.addWorksheet("Annex-B Imports");
  sAnnexB.addRow([
    "Collectorate",
    "GD Type",
    "GD No",
    "GD Date",
    "HS Code",
    "Import Type",
    "Taxable Value (PKR)",
    "Sales Tax Paid (PKR)",
    "3% Commercial VAT Paid (PKR)",
    "Total Admissible Input (PKR)",
  ]);
  styleHeaderRow(sAnnexB, 1);
  for (const imp of input.figures.annexBImports ?? []) {
    const admissible =
      imp.importType === "EXEMPT" || imp.importType === "ZERO_RATED"
        ? 0
        : imp.salesTaxPaid + imp.valueAdditionTaxPaid;
    const row = sAnnexB.addRow([
      imp.collectorate,
      imp.gdType,
      imp.gdNo,
      imp.gdDate,
      imp.hsCode,
      imp.importType,
      toRupees(imp.taxableValue),
      toRupees(imp.salesTaxPaid),
      toRupees(imp.valueAdditionTaxPaid),
      toRupees(admissible),
    ]);
    row.getCell(3).numFmt = "@";
    row.getCell(7).numFmt = "#,##0.00";
    row.getCell(8).numFmt = "#,##0.00";
    row.getCell(9).numFmt = "#,##0.00";
    row.getCell(10).numFmt = "#,##0.00";
  }
  autoFitColumns(sAnnexB);

  // 5. Annex-E Capital Goods (s.15B 1/12th)
  const sAnnexE = wb.addWorksheet("Annex-E Capital (s.15B)");
  sAnnexE.addRow([
    "Source Type",
    "Doc / GD No",
    "Doc Date",
    "HS Code (Ch. 84/85)",
    "Supplier",
    "Exclusive Taxable Use",
    "Total Sales Tax (PKR)",
    "Non-Creditable (PKR)",
    "Installment #",
    "This Month 1/12th Credit (PKR)",
    "Balance Remaining (PKR)",
  ]);
  styleHeaderRow(sAnnexE, 1);
  const viewsById = new Map(
    input.result.annexEInstallments.map((v) => [v.entryId, v]),
  );
  for (const asset of input.figures.annexEAssets ?? []) {
    const view = viewsById.get(asset.id);
    const admissible = Math.max(0, asset.salesTaxInvolved - asset.nonCreditableInput);
    const row = sAnnexE.addRow([
      asset.sourceType,
      asset.docNo,
      asset.docDate,
      asset.hsCode,
      asset.supplierName,
      asset.exclusiveTaxableUse ? "Yes" : "No",
      toRupees(asset.salesTaxInvolved),
      toRupees(asset.nonCreditableInput),
      view ? `${view.installmentNo} / ${view.totalInstallments}` : "0 / 12",
      view ? toRupees(view.thisMonthCredit) : 0,
      view ? toRupees(view.balanceRemaining) : toRupees(admissible),
    ]);
    row.getCell(7).numFmt = "#,##0.00";
    row.getCell(8).numFmt = "#,##0.00";
    row.getCell(10).numFmt = "#,##0.00";
    row.getCell(11).numFmt = "#,##0.00";
  }
  autoFitColumns(sAnnexE);

  // 6. Annex-D Exports
  const sExports = wb.addWorksheet("Annex-D Exports");
  sExports.addRow(["Doc No", "Doc Date", "Buyer Name", "Country", "CPC Code", "Amount (PKR)"]);
  styleHeaderRow(sExports, 1);
  for (const exp of input.figures.exports ?? []) {
    const row = sExports.addRow([
      exp.docNo,
      exp.docDate,
      exp.buyerName,
      exp.country,
      exp.cpc,
      toRupees(exp.amountPkr),
    ]);
    row.getCell(6).numFmt = "#,##0.00";
  }
  autoFitColumns(sExports);

  // 7. Annex-C1 Collections
  const sAnnexC1 = wb.addWorksheet("Annex-C1 Collections");
  sAnnexC1.addRow([
    "Role",
    "Scheme",
    "Doc No",
    "Doc Date",
    "Counterparty NTN",
    "Counterparty Name",
    "CPC Code",
    "Base Tax Rate %",
    "Collection Rate %",
    "Gross Value (PKR)",
    "Tax Collected (PKR)",
  ]);
  styleHeaderRow(sAnnexC1, 1);
  for (const c1 of input.figures.annexC1Collections ?? []) {
    const row = sAnnexC1.addRow([
      c1.role === "COLLECTION_AGENT"
        ? "Table-I Collection Agent (Row 14b)"
        : "Table-II Provider Credit",
      c1.scheme,
      c1.docNo,
      c1.docDate,
      c1.counterpartyNtn,
      c1.counterpartyName,
      c1.cpc,
      c1.baseTaxRatePercent,
      c1.collectionRatePercent,
      toRupees(c1.grossValue),
      toRupees(c1.taxCollected),
    ]);
    row.getCell(10).numFmt = "#,##0.00";
    row.getCell(11).numFmt = "#,##0.00";
  }
  autoFitColumns(sAnnexC1);

  // 8. Options & Place of Provision
  const sOpts = wb.addWorksheet("Options & Place of Prov");
  sOpts.addRow(["E-Filed Option Forms (21-day FY / 14-day pre-commencement)"]);
  sOpts.getRow(1).font = { bold: true };
  sOpts.addRow(["Form", "Title", "Rate Summary"]);
  for (const formCode of input.figures.optionElections ?? []) {
    const form = SRB_OPTION_FORMS.find((item) => item.formCode === formCode);
    sOpts.addRow([
      formCode,
      form?.label ?? formCode,
      form?.rateDescription ?? "",
    ]);
  }
  sOpts.addRow([]);
  sOpts.addRow(["Inter-Province Place of Provision Splits (Rules 8-10)"]);
  sOpts.getRow(sOpts.rowCount).font = { bold: true };
  sOpts.addRow([
    "Description",
    "CPC",
    "Origin",
    "Destination",
    "Provider Type",
    "Total Value (PKR)",
    "Sindh Share %",
    "Sindh Value (PKR)",
    "Out-of-Sindh Value (PKR)",
  ]);
  for (const split of input.figures.interProvinceSplits ?? []) {
    const row = sOpts.addRow([
      split.description,
      split.cpc,
      split.originProvince,
      split.destinationProvince,
      split.isCompany ? "Company (50/50)" : "Non-Company (100% origin)",
      toRupees(split.totalValue),
      split.sindhSharePercent,
      toRupees(split.sindhValue),
      toRupees(split.outOfSindhValue),
    ]);
    row.getCell(6).numFmt = "#,##0.00";
    row.getCell(8).numFmt = "#,##0.00";
    row.getCell(9).numFmt = "#,##0.00";
  }
  sOpts.addRow([]);
  const taxableRatioPct =
    input.result.rule22Apportionment.totalTurnover > 0
      ? (input.result.rule22Apportionment.taxable9aValue /
          input.result.rule22Apportionment.totalTurnover) *
        100
      : 100;
  sOpts.addRow([
    "Rule 22 Input Apportionment Summary",
    `Taxable Ratio: ${taxableRatioPct.toFixed(2)}%`,
    `Disallowed Common Input (PKR): ${toRupees(input.result.rule22Apportionment.totalDisallowed)}`,
  ]);
  autoFitColumns(sOpts);

  return new Uint8Array(await wb.xlsx.writeBuffer());
}

export async function buildSrbBlankImportTemplate(
  kind: "SRB_SALES" | "SRB_PURCHASES",
): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  const isSales = kind === "SRB_SALES";
  const sheet = wb.addWorksheet(isSales ? "Annex-C Sales Template" : "Annex-A Purchases Template");

  if (isSales) {
    sheet.addRow([
      "docType",
      "docNo",
      "docDate",
      "buyerNtn",
      "buyerName",
      "buyerType",
      "cpc",
      "ratePercent",
      "valueExclTax",
      "salesTax",
      "stWithheld",
      "units",
      "squareYards",
      "squareFeet",
      "originalDocNo",
      "reason",
    ]);
    styleHeaderRow(sheet, 1);
    const sampleRow = sheet.addRow([
      "SI",
      "INV-1001",
      "2026-09-15",
      "1234567",
      "Sample Buyer (Pvt) Ltd",
      "INTERMEDIARY",
      "83211",
      "15",
      100000,
      15000,
      3000,
      "",
      "",
      "",
      "",
      "",
    ]);
    sampleRow.getCell(4).numFmt = "@";
    sampleRow.getCell(7).numFmt = "@";
  } else {
    sheet.addRow([
      "docType",
      "docNo",
      "docDate",
      "supplierNtn",
      "supplierName",
      "supplierType",
      "kind",
      "cpc",
      "hsCode",
      "ratePercent",
      "valueExclTax",
      "salesTax",
      "nonCreditable",
      "nonCreditableReason",
      "stWithheldAsAgent",
      "attribution",
    ]);
    styleHeaderRow(sheet, 1);
    const sampleRow = sheet.addRow([
      "PI",
      "BILL-2001",
      "2026-09-12",
      "7654321",
      "Sample Vendor Ltd",
      "REGISTERED",
      "SERVICES",
      "84110",
      "",
      "19.5",
      50000,
      9750,
      0,
      "",
      0,
      "COMMON",
    ]);
    sampleRow.getCell(4).numFmt = "@";
    sampleRow.getCell(8).numFmt = "@";
  }
  autoFitColumns(sheet);

  const notes = wb.addWorksheet("Instructions");
  notes.addRow(["SRB Annex Bulk Import Instructions"]);
  notes.getRow(1).font = { bold: true, size: 12 };
  notes.addRow(["1. Keep the header row intact on Sheet 1 and replace or append your invoice rows starting at row 2."]);
  notes.addRow(["2. Dates must be inside the tax period (YYYY-MM-DD, or DD/MM/YYYY) for Annex-C Sales, or within the last 6 months for Annex-A Purchases."]);
  notes.addRow(["3. Monetary columns (valueExclTax, salesTax, stWithheld, etc.) are in whole/decimal PKR (not paisa)."]);
  notes.addRow(["4. Replace the sample row on Sheet 1 with your real invoices before uploading."]);
  autoFitColumns(notes);

  return new Uint8Array(await wb.xlsx.writeBuffer());
}

export async function buildSrbAnnualWorkbook(
  rollup: SrbAnnualRollup,
): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Sindh Sales Tax Workspace (Annual FY Summary)";
  wb.created = new Date();

  const sSummary = wb.addWorksheet("FY SST-03 Summary");
  sSummary.addRow([`Sindh Revenue Board — FORM SST-03 Annual Summary (${rollup.financialYearLabel})`]);
  sSummary.getRow(1).font = { bold: true, size: 13 };
  sSummary.addRow([
    `Business: ${rollup.businessName}`,
    `SNTN/NTN: ${rollup.registrationNo}`,
    `Months covered: ${rollup.coveredMonthCount} / 12 (${rollup.submittedMonthCount} submitted)`,
  ]);
  sSummary.addRow([]);
  sSummary.addRow(["Annual Metric", "Amount (PKR)"]);
  styleHeaderRow(sSummary, 4);

  const summaryRows: [string, number][] = [
    ["Standard-Rate Services Value (Row 9a)", rollup.totals.standard9aValueRupees],
    ["Standard-Rate Output Tax (Row 9a)", rollup.totals.standard9aTaxRupees],
    ["Reduced-Rate Services Value (Row 9b)", rollup.totals.reduced9bValueRupees],
    ["Reduced-Rate Output Tax (Row 9b)", rollup.totals.reduced9bTaxRupees],
    ["First Schedule Exempt Value", rollup.totals.exemptValueRupees],
    ["Exported Services Value (Annex-D Row 10)", rollup.totals.exports10ValueRupees],
    ["Total Annual Supplies Value", rollup.totals.totalSuppliesValueRupees],
    ["Total Annual Output Tax (Row 11)", rollup.totals.totalOutputTaxRupees],
    ["Domestic Purchases Input Tax (Annex-A Row 1)", rollup.totals.purchases1TaxRupees],
    ["Customs Imports Input Tax (Annex-B Row 2)", rollup.totals.imports2TaxRupees],
    ["Capital Goods 1/12th Credit (Annex-E Row 3)", rollup.totals.capital3CreditRupees],
    ["Non-Creditable Input Tax (Row 4)", rollup.totals.nonCreditable4Rupees],
    ["Buyer-Withheld Tax Credit (Row 7)", rollup.totals.buyerWithheld7Rupees],
    ["Withheld as Agent (Row 14a Head B-02384)", rollup.totals.withheldAgent14aRupees],
    ["Collection Agent Liability (Row 14b Head B-02384)", rollup.totals.collectionAgent14bRupees],
    ["Total Sales Tax Payable (Row 15)", rollup.totals.salesTaxPayable15Rupees],
    ["Total Refunds Claimed (Rows 16 & 18)", rollup.totals.refunds16And18Rupees],
    ["Closing Carry Forward (June Row 19)", rollup.totals.closingCarryForward19Rupees],
    ["OIB POS Service Fee (Re 1/invoice)", rollup.totals.posFeeRupees],
  ];
  for (const [label, amt] of summaryRows) {
    const r = sSummary.addRow([label, amt]);
    r.getCell(2).numFmt = "#,##0.00";
  }
  if (rollup.warnings.length > 0) {
    sSummary.addRow([]);
    sSummary.addRow(["Reconciliation & Continuity Warnings"]);
    sSummary.getRow(sSummary.rowCount).font = { bold: true };
    for (const w of rollup.warnings) sSummary.addRow([w]);
  }
  autoFitColumns(sSummary);

  const sMonths = wb.addWorksheet("Month-by-Month Schedule");
  sMonths.addRow([
    "Month",
    "Status",
    "e-SRB / PSID Ref",
    "Row 9a Value",
    "Row 9a Tax",
    "Row 9b Value",
    "Row 9b Tax",
    "Exempt Value",
    "Row 10 Exports",
    "Row 1 Input",
    "Row 2 Imports",
    "Row 3 Capital",
    "Row 4 Non-Cred",
    "Row 6 Brought Fwd",
    "Row 7 Buyer WH",
    "Row 14a Agent WH",
    "Row 14b Coll Agent",
    "Row 15 Payable",
    "Rows 16+18 Refund",
    "Row 19 Carried Fwd",
    "Row 26 Net Balance",
    "POS Fee",
  ]);
  styleHeaderRow(sMonths, 1);

  for (const m of rollup.months) {
    const row = sMonths.addRow([
      m.periodLabel,
      m.status,
      m.referenceNo ?? "",
      m.standard9aValueRupees,
      m.standard9aTaxRupees,
      m.reduced9bValueRupees,
      m.reduced9bTaxRupees,
      m.exemptValueRupees,
      m.exports10ValueRupees,
      m.purchases1TaxRupees,
      m.imports2TaxRupees,
      m.capital3CreditRupees,
      m.nonCreditable4Rupees,
      m.broughtForward6Rupees,
      m.buyerWithheld7Rupees,
      m.withheldAgent14aRupees,
      m.collectionAgent14bRupees,
      m.salesTaxPayable15Rupees,
      m.refunds16And18Rupees,
      m.carryForward19Rupees,
      m.balancePayable26Rupees,
      m.posFeeRupees,
    ]);
    for (let c = 4; c <= 22; c += 1) {
      row.getCell(c).numFmt = "#,##0.00";
    }
  }
  autoFitColumns(sMonths);

  return new Uint8Array(await wb.xlsx.writeBuffer());
}
