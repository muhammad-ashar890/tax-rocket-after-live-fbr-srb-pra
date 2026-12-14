/**
 * Official FBR Sales Tax Excel exporters:
 *   1. Domestic Sales Invoices (DSI) workbook (`SALES_INVOICES` sheet) —
 *      round-trips cleanly through `readInvoiceWorkbook` + `readSalesSheet`.
 *   2. Domestic Purchases Invoices (DPI) workbook (`SALES_INVOICES` sheet) —
 *      round-trips cleanly through `readInvoiceWorkbook` + `readPurchaseSheet`.
 *   3. FBR STR-7 Filing Pack workbook (`STR-7 Summary`, `Annex-C (Sales)`,
 *      `Annex-A (Purchases)`, `Annex-B (Imports)`, `Annex-D (Exports)`).
 *
 * Pure: no database, no request state.
 */

import { firstDayOfMonth } from "./dates";
import { paisaToRupees } from "./money";
import {
  PURCHASE_TEMPLATE,
  SALES_TEMPLATE,
  type TemplateReference,
} from "./rules/fbr-goods/reference";
import {
  PURCHASE_COLUMNS,
  SALES_COLUMNS,
  type CellGrid,
} from "./template-reader";
import type {
  SalesTaxFbrPortalMap,
  SalesTaxAnnexCRow,
  SalesTaxAnnexARow,
} from "./fbr-portal-types";
import type { Str10AnnualRollup } from "./str10";
import type { TaxPeriod } from "./types";

const FIRST_DATA_ROW_INDEX = 5;
const DSI_DPI_COLUMN_COUNT = 31;

function parseRateValue(rateText: string): number | string | null {
  const trimmed = String(rateText ?? "").trim();
  if (!trimmed) return null;
  if (trimmed.endsWith("%")) {
    const num = Number(trimmed.slice(0, -1));
    if (Number.isFinite(num)) return Number((num / 100).toFixed(6));
  }
  if (/^\d*\.?\d+$/.test(trimmed)) return Number(trimmed);
  return trimmed;
}

function buildOfficialHeaderRows(input: {
  reference: TemplateReference;
  registrationNo: string;
  period: TaxPeriod;
  recordCount: number;
}): unknown[][] {
  const rows = input.reference.headerRows.map((row) =>
    row.slice(0, DSI_DPI_COLUMN_COUNT).map((cell) => (cell === "" ? null : cell)),
  ) as unknown[][];
  const regNo = input.registrationNo.replace(/\D/g, "") || input.registrationNo;
  const month = String(input.period.month).padStart(2, "0");
  const periodIso = firstDayOfMonth(input.period);

  rows[1][2] = regNo;
  rows[1][5] = periodIso;
  rows[2][1] = `${regNo}-01/${month}/${input.period.year}_~_${input.reference.templateKind}_~_${input.reference.templateVersion}`;
  rows[2][6] = String(input.recordCount);
  rows[2][9] = "0";
  rows[2][12] = "Valid";
  return rows;
}

function annexCRowToCells(row: SalesTaxAnnexCRow, sr: number): unknown[] {
  const cells = new Array<unknown>(DSI_DPI_COLUMN_COUNT).fill(null);
  const c = SALES_COLUMNS;
  cells[c.sr] = sr;
  cells[c.partyRegistrationNo] = row.buyerRegistrationNo || null;
  cells[c.partyName] = row.buyerName || null;
  cells[c.partyType] = row.buyerType || null;
  cells[c.originProvince] = row.originProvince || null;
  cells[c.destinationProvince] = row.destinationProvince || null;
  cells[c.documentType] = row.documentType || null;
  cells[c.documentNo] = row.documentNo || null;
  cells[c.documentDate] = row.documentDate || null;
  cells[c.saleType] = row.saleType || null;
  cells[c.rate] = parseRateValue(row.rate);
  cells[c.value] = row.valueExclTaxRupees;
  cells[c.salesTax] = row.salesTaxRupees;
  cells[c.fixedOrRetailValue] = row.fixedOrRetailValueRupees || null;
  cells[c.furtherTax] = row.furtherTaxRupees || null;
  cells[c.stWithheld] = row.stWithheldAtSourceRupees || null;
  cells[c.exemptionSroNo] = row.exemptionSroNo || null;
  cells[c.exemptionItemSrNo] = row.exemptionItemSrNo || null;
  cells[c.invoiceRefNo] = row.invoiceRefNo || null;
  cells[c.reason] = row.reason || null;
  return cells;
}

function annexARowToCells(row: SalesTaxAnnexARow, sr: number): unknown[] {
  const cells = new Array<unknown>(DSI_DPI_COLUMN_COUNT).fill(null);
  const c = PURCHASE_COLUMNS;
  cells[c.sr] = sr;
  cells[c.partyRegistrationNo] = row.sellerRegistrationNo || null;
  cells[c.partyName] = row.sellerName || null;
  cells[c.partyType] = row.sellerType || null;
  cells[c.originProvince] = row.originProvince || null;
  cells[c.destinationProvince] = row.destinationProvince || null;
  cells[c.documentType] = row.documentType || null;
  cells[c.documentNo] = row.documentNo || null;
  cells[c.documentDate] = row.documentDate || null;
  cells[c.purchaseType] = row.purchaseType || null;
  cells[c.rate] = parseRateValue(row.rate);
  cells[c.value] = row.valueExclTaxRupees;
  cells[c.salesTax] = row.salesTaxRupees;
  cells[c.fixedRetailValue] = row.fixedRetailValueRupees || null;
  cells[c.stWithheld] = row.stWithheldAsWhAgentRupees || null;
  cells[c.exemptionSroNo] = row.exemptionSroNo || null;
  cells[c.exemptionItemSrNo] = row.exemptionItemSrNo || null;
  cells[c.invoiceRefNo] = row.invoiceRefNo || null;
  cells[c.reason] = row.reason || null;
  return cells;
}

function rowHasContent(row: unknown[] | undefined): boolean {
  if (!row) return false;
  for (let col = 1; col < row.length; col += 1) {
    const val = row[col];
    if (val !== null && val !== undefined && String(val).trim() !== "") {
      return true;
    }
  }
  return false;
}

async function loadExcelJs() {
  const mod = (await import("exceljs")) as {
    default?: typeof import("exceljs");
    Workbook?: typeof import("exceljs").Workbook;
  };
  return (mod.default ?? mod) as typeof import("exceljs");
}

async function renderDsiOrDpiWorkbook(input: {
  reference: TemplateReference;
  registrationNo: string;
  period: TaxPeriod;
  grid: CellGrid | null;
  fallbackRows: unknown[][];
}): Promise<Uint8Array> {
  const ExcelJS = await loadExcelJs();
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "TaxRocket Sales Tax Export";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("SALES_INVOICES");
  const dataRows: unknown[][] = [];

  if (input.grid && input.grid.length > FIRST_DATA_ROW_INDEX) {
    let sr = 1;
    for (let i = FIRST_DATA_ROW_INDEX; i < input.grid.length; i += 1) {
      const row = input.grid[i];
      if (!rowHasContent(row)) continue;
      const cloned = Array.from({ length: DSI_DPI_COLUMN_COUNT }, (_, idx) =>
        row[idx] === undefined || row[idx] === "" ? null : row[idx],
      );
      cloned[0] = sr;
      sr += 1;
      dataRows.push(cloned);
    }
  } else {
    dataRows.push(...input.fallbackRows);
  }

  const headers = buildOfficialHeaderRows({
    reference: input.reference,
    registrationNo: input.registrationNo,
    period: input.period,
    recordCount: dataRows.length,
  });

  const allRows = [...headers, ...dataRows];
  allRows.forEach((row, rowIndex) => {
    const excelRow = sheet.getRow(rowIndex + 1);
    row.forEach((val, colIndex) => {
      if (val === null || val === undefined || val === "") return;
      const cell = excelRow.getCell(colIndex + 1);
      // Registration numbers & document numbers must remain text so leading zeros stay intact.
      if (
        rowIndex >= FIRST_DATA_ROW_INDEX &&
        (colIndex === 1 || colIndex === 7 || colIndex === 22 || colIndex === 23 || colIndex === 24)
      ) {
        cell.value = String(val);
        cell.numFmt = "@";
        return;
      }
      if (typeof val === "string" && /^\d{4}-\d{2}-\d{2}$/.test(val)) {
        cell.value = new Date(`${val}T00:00:00.000Z`);
        cell.numFmt = "yyyy-mm-dd";
        return;
      }
      cell.value = val as string | number | boolean | Date;
    });
  });

  // Preserve FBR template merged header structure
  sheet.mergeCells("A4:A5");
  sheet.mergeCells("B4:D4");
  sheet.mergeCells("E4:E5");
  sheet.mergeCells("F4:F5");
  sheet.mergeCells("G4:J4");
  sheet.mergeCells("K4:K5");
  sheet.mergeCells("L4:L5");
  sheet.mergeCells("W4:X4");

  for (let col = 1; col <= 30; col += 1) {
    const headerCell = sheet.getRow(4).getCell(col);
    headerCell.font = { bold: true };
  }

  sheet.views = [{ state: "frozen", ySplit: 5 }];
  return new Uint8Array(await workbook.xlsx.writeBuffer());
}

export async function buildSalesTaxAnnexDsiWorkbook(input: {
  registrationNo: string;
  period: TaxPeriod;
  salesGrid?: CellGrid | null;
  annexC?: SalesTaxAnnexCRow[];
}): Promise<Uint8Array> {
  const fallbackRows = (input.annexC ?? []).map((row, index) =>
    annexCRowToCells(row, index + 1),
  );
  return renderDsiOrDpiWorkbook({
    reference: SALES_TEMPLATE,
    registrationNo: input.registrationNo,
    period: input.period,
    grid: input.salesGrid ?? null,
    fallbackRows,
  });
}

export async function buildSalesTaxAnnexDpiWorkbook(input: {
  registrationNo: string;
  period: TaxPeriod;
  purchaseGrid?: CellGrid | null;
  annexA?: SalesTaxAnnexARow[];
}): Promise<Uint8Array> {
  const fallbackRows = (input.annexA ?? []).map((row, index) =>
    annexARowToCells(row, index + 1),
  );
  return renderDsiOrDpiWorkbook({
    reference: PURCHASE_TEMPLATE,
    registrationNo: input.registrationNo,
    period: input.period,
    grid: input.purchaseGrid ?? null,
    fallbackRows,
  });
}

export async function buildSalesTaxFbrSummaryPackWorkbook(
  portalMap: SalesTaxFbrPortalMap,
): Promise<Uint8Array> {
  const ExcelJS = await loadExcelJs();
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "TaxRocket FBR Sales Tax Pack";
  workbook.created = new Date();

  const summary = workbook.addWorksheet("STR-7 Summary");
  summary.columns = [
    { header: "Sr.", key: "sr", width: 10 },
    { header: "IRIS Code", key: "code", width: 14 },
    { header: "Return Line Description", key: "description", width: 58 },
    { header: "Gross Value (PKR)", key: "gross", width: 20 },
    { header: "Taxable Value (PKR)", key: "taxable", width: 20 },
    { header: "Sales Tax / Amount (PKR)", key: "tax", width: 24 },
    { header: "Source", key: "status", width: 14 },
  ];

  summary.insertRow(1, ["FBR Sales Tax Return (STR-7) Filing Pack"]);
  summary.insertRow(2, [
    "Business:",
    portalMap.businessName,
    "STRN:",
    portalMap.registrationNo,
    "Tax Period:",
    portalMap.periodLabel,
  ]);
  summary.insertRow(3, [
    "Packet Fingerprint:",
    portalMap.packetFingerprint,
    "Section 8B Limit:",
    portalMap.section8BCapMode === "excluded_100" || portalMap.excludedFrom8B
      ? "Excluded (100%)"
      : portalMap.section8BCapMode === "table2_95" ||
          portalMap.section8BCapPercent === 95
        ? "95% (Table II)"
        : "90% (Standard)",
    "Balance Payable (PKR):",
    paisaToRupees(portalMap.totals.balancePayablePaisa),
  ]);
  summary.insertRow(4, []);
  summary.getRow(1).font = { bold: true, size: 13 };
  summary.getRow(5).font = { bold: true };

  for (const line of portalMap.str7Lines) {
    summary.addRow({
      sr: line.sr,
      code: line.irisCode ?? "",
      description: line.description,
      gross: line.grossValueRupees,
      taxable: line.taxableValueRupees,
      tax: line.salesTaxRupees,
      status: line.status,
    });
  }

  if (portalMap.bankVerification) {
    const b = portalMap.bankVerification;
    summary.addRow({});
    summary.addRow({
      sr: "BANK-1",
      code: "RECON",
      description: `Bank Reconciliation: ${b.statementCount} statement(s) | Sales matched ${b.salesMatchedCount}/${b.salesTotalCount} | Purchases matched ${b.purchasesMatchedCount}/${b.purchasesTotalCount} | Sec 73 risks: ${b.section73RiskCount} | 180d credit pending: ${b.section73CreditPending180dCount ?? 0} | Unmatched receipts: ${b.unmatchedCustomerReceiptCount}`,
      tax: null,
      status: b.verificationDigest ? b.verificationDigest.slice(0, 12) : "summary",
    });
    summary.addRow({
      sr: "BANK-2",
      code: "SEC-73",
      description:
        "Input GST on Section 73 At-Risk Registered Purchases (> Rs 50k / > 180d without confirmed bank payment)",
      tax: paisaToRupees(b.section73RiskTaxPaisa ?? 0),
      status: b.section73RiskCount > 0 ? "attention" : "clear",
    });
    summary.addRow({
      sr: "BANK-3",
      code: "CHALLAN",
      description: "FBR Sales Tax Challan (PSID / CPR) Payments Found in Bank Statements",
      tax: paisaToRupees(b.taxPaidInBankPaisa),
      status: b.taxPaidInBankPaisa > 0 ? "verified" : "none",
    });
  }

  const annexCSheet = workbook.addWorksheet("Annex-C (Sales)");
  annexCSheet.columns = [
    { header: "Row #", key: "sourceRow", width: 10 },
    { header: "Buyer Reg No", key: "buyerRegistrationNo", width: 18 },
    { header: "Buyer Name", key: "buyerName", width: 28 },
    { header: "Buyer Type", key: "buyerType", width: 14 },
    { header: "Doc Type", key: "documentType", width: 14 },
    { header: "Doc No", key: "documentNo", width: 18 },
    { header: "Doc Date", key: "documentDate", width: 14 },
    { header: "Sale Type", key: "saleType", width: 28 },
    { header: "Rate", key: "rate", width: 10 },
    { header: "Value Excl Tax", key: "valueExclTaxRupees", width: 18 },
    { header: "Sales Tax", key: "salesTaxRupees", width: 16 },
    { header: "Further Tax", key: "furtherTaxRupees", width: 14 },
    { header: "ST Withheld", key: "stWithheldAtSourceRupees", width: 14 },
  ];
  annexCSheet.getRow(1).font = { bold: true };
  for (const row of portalMap.annexC) annexCSheet.addRow(row);

  const annexASheet = workbook.addWorksheet("Annex-A (Purchases)");
  annexASheet.columns = [
    { header: "Row #", key: "sourceRow", width: 10 },
    { header: "Seller Reg No", key: "sellerRegistrationNo", width: 18 },
    { header: "Seller Name", key: "sellerName", width: 28 },
    { header: "Seller Type", key: "sellerType", width: 14 },
    { header: "Doc Type", key: "documentType", width: 14 },
    { header: "Doc No", key: "documentNo", width: 18 },
    { header: "Doc Date", key: "documentDate", width: 14 },
    { header: "Purchase Type", key: "purchaseType", width: 28 },
    { header: "Rate", key: "rate", width: 10 },
    { header: "Value Excl Tax", key: "valueExclTaxRupees", width: 18 },
    { header: "Sales Tax", key: "salesTaxRupees", width: 16 },
    { header: "ST Withheld WH", key: "stWithheldAsWhAgentRupees", width: 16 },
    { header: "Fixed Asset (Cap)", key: "isCapitalGoods", width: 16 },
  ];
  annexASheet.getRow(1).font = { bold: true };
  for (const row of portalMap.annexA) annexASheet.addRow(row);

  const annexBSheet = workbook.addWorksheet("Annex-B (Imports)");
  annexBSheet.columns = [
    { header: "GD Number", key: "gdNo", width: 22 },
    { header: "GD Date", key: "gdDate", width: 14 },
    { header: "Importer Type", key: "importerType", width: 16 },
    { header: "Taxable Value (PKR)", key: "taxableValueRupees", width: 20 },
    { header: "Sales Tax Paid (PKR)", key: "salesTaxPaidRupees", width: 20 },
    { header: "3% Value Addition Tax (PKR)", key: "valueAdditionTaxPaidRupees", width: 24 },
    { header: "Capital Goods", key: "isCapitalGoods", width: 14 },
  ];
  annexBSheet.getRow(1).font = { bold: true };
  for (const row of portalMap.annexB) {
    annexBSheet.addRow({
      ...row,
      importerType:
        row.importerType ??
        ((row.valueAdditionTaxPaidRupees ?? 0) > 0 ? "commercial" : "manufacturer"),
      valueAdditionTaxPaidRupees: row.valueAdditionTaxPaidRupees ?? 0,
    });
  }

  const annexDSheet = workbook.addWorksheet("Annex-D (Exports)");
  annexDSheet.columns = [
    { header: "Document / GD No", key: "documentNo", width: 22 },
    { header: "Date", key: "documentDate", width: 14 },
    { header: "Value (PKR)", key: "valueExclTaxRupees", width: 20 },
  ];
  annexDSheet.getRow(1).font = { bold: true };
  for (const row of portalMap.annexD) annexDSheet.addRow(row);

  if (portalMap.headWisePayable && portalMap.headWisePayable.some((h) => h.payableRupees > 0)) {
    summary.addRow({});
    for (const h of portalMap.headWisePayable) {
      if (h.payableRupees <= 0) continue;
      summary.addRow({
        sr: h.headCode,
        code: h.irisCode,
        description: `Head-Wise Payable: ${h.description}`,
        tax: h.payableRupees,
        status: "head_wise",
      });
    }
  }

  if (portalMap.phase4Compliance) {
    const p4 = portalMap.phase4Compliance;
    if (p4.stwhBuyers16Rupees > 0 || p4.stwhAgent22Rupees > 0) {
      summary.addRow({
        sr: "STWH",
        code: "11TH-SCH",
        description: `Eleventh Schedule Withholding Additions (Line 16: Rs ${p4.stwhBuyers16Rupees.toLocaleString()} | Line 22: Rs ${p4.stwhAgent22Rupees.toLocaleString()})`,
        tax: p4.stwhAgent22Rupees,
        status: "stwh",
      });
    }
    if (p4.digitalInvoicingEnabled || p4.irnMatchedCount > 0) {
      summary.addRow({
        sr: "IRN",
        code: "SRO-709",
        description: `FBR Digital Invoicing IRN Coverage (${p4.irnMatchedCount}/${portalMap.annexC.length} Annex-C rows matched)`,
        tax: null,
        status: p4.digitalInvoicingEnabled ? "enabled" : "mapped",
      });
    }
    if (p4.atlEntriesCount > 0) {
      summary.addRow({
        sr: "ATL",
        code: "RULE-12A",
        description: `Offline ATL Check (${p4.atlEntriesCount} parties; ${p4.atlInactivePurchaseCount} inactive/suspended supplier invoice(s) -> Line 7a risk)`,
        tax: p4.atlDisallowed7aRupees,
        status: p4.atlInactivePurchaseCount > 0 ? "attention" : "clear",
      });
    }
  }

  if (portalMap.phase5Compliance) {
    const p5 = portalMap.phase5Compliance;
    if (p5.extraTax21Rupees > 0 || p5.extraTaxEnabled) {
      summary.addRow({
        sr: "21",
        code: "100228",
        description: "Extra Tax on specified goods u/s 3(5)",
        tax: p5.extraTax21Rupees,
        status: p5.extraTaxEnabled ? "enabled" : "computed",
      });
    }
    if (
      p5.fedInStModeEnabled ||
      p5.fedVatMode14bRupees > 0 ||
      p5.fedPayable18Rupees > 0 ||
      p5.fedPayable33Rupees > 0
    ) {
      summary.addRow({
        sr: "FED",
        code: "100503/504",
        description: `FED in ST Mode (14b: Rs ${p5.fedVatMode14bRupees.toLocaleString()} | 18: Rs ${p5.fedPayable18Rupees.toLocaleString()} | 19: Rs ${p5.fedInput19Rupees.toLocaleString()} | 33: Rs ${p5.fedPayable33Rupees.toLocaleString()})`,
        tax: p5.fedVatMode14bRupees + p5.fedPayable18Rupees + p5.fedPayable33Rupees,
        status: "fed",
      });
    }
    if (p5.nonAdjustableItemCount > 0) {
      summary.addRow({
        sr: "6a-SCH",
        code: "SEC-8(1)",
        description: `Non-Adjustable Purchases Schedule (${p5.nonAdjustableItemCount} item(s); Auto-applied to Line 6a: Rs ${p5.nonAdjustableAuto6aRupees.toLocaleString()})`,
        tax: p5.nonAdjustableAuto6aRupees,
        status: p5.nonAdjustableAuto6aRupees > 0 ? "computed" : "memo",
      });
    }
  }

  if (portalMap.annexH && portalMap.annexH.length > 0) {
    const annexHSheet = workbook.addWorksheet("Annex-H (Refund Stock)");
    annexHSheet.columns = [
      { header: "HS Code", key: "hsCode", width: 14 },
      { header: "Description", key: "description", width: 32 },
      { header: "UoM", key: "uom", width: 10 },
      { header: "Open Qty", key: "openingQty", width: 12 },
      { header: "Open Value", key: "openingValueRupees", width: 14 },
      { header: "Open Tax", key: "openingTaxRupees", width: 14 },
      { header: "Purch Qty", key: "purchasedQty", width: 12 },
      { header: "Purch Value", key: "purchasedValueRupees", width: 14 },
      { header: "Purch Tax", key: "purchasedTaxRupees", width: 14 },
      { header: "Local Qty", key: "consumedLocalQty", width: 12 },
      { header: "Local Value", key: "consumedLocalValueRupees", width: 14 },
      { header: "Local Tax", key: "consumedLocalTaxRupees", width: 14 },
      { header: "Export Qty", key: "consumedExportQty", width: 12 },
      { header: "Export Value", key: "consumedExportValueRupees", width: 14 },
      { header: "Export Tax", key: "consumedExportTaxRupees", width: 14 },
      { header: "Closing Qty", key: "closingQty", width: 12 },
      { header: "Closing Value", key: "closingValueRupees", width: 14 },
      { header: "Closing Tax", key: "closingTaxRupees", width: 14 },
    ];
    annexHSheet.getRow(1).font = { bold: true };
    for (const row of portalMap.annexH) annexHSheet.addRow(row);
  }

  return new Uint8Array(await workbook.xlsx.writeBuffer());
}

export async function buildSalesTaxStr10Workbook(
  rollup: Str10AnnualRollup,
): Promise<Uint8Array> {
  const ExcelJS = await loadExcelJs();
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "TaxRocket FBR STR-10 Export";
  workbook.created = new Date();

  const summary = workbook.addWorksheet("STR-10 Summary");
  summary.columns = [
    { header: "Section / Field", key: "field", width: 52 },
    { header: "Amount (PKR)", key: "amount", width: 22 },
  ];
  summary.insertRow(1, ["Annual Sales Tax Return (Form STR-10) — Rule 17 Consolidation"]);
  summary.insertRow(2, [
    `Business: ${rollup.businessName} | STRN: ${rollup.registrationNo}`,
    rollup.financialYearLabel,
  ]);
  summary.insertRow(3, [
    `Due Date (Rule 17): ${rollup.dueDateIso} | Months Covered: ${rollup.coveredMonthCount}/12`,
    rollup.isOverdue ? "Past 30 Sept" : "On Schedule",
  ]);
  summary.insertRow(4, []);
  summary.getRow(1).font = { bold: true, size: 13 };
  summary.getRow(5).font = { bold: true };

  const rows: Array<{ field: string; amount: number }> = [
    { field: "9(a)(i) Local Taxable Supplies (Gross Value)", amount: rollup.section9Turnover.localTaxableGrossRupees },
    { field: "9(a)(ii) Memo: Reduced Rate Supplies", amount: rollup.section9Turnover.reducedRateGrossRupees },
    { field: "9(a)(iii) Zero-Rated / Export Supplies", amount: rollup.section9Turnover.zeroRatedExportRupees },
    { field: "9(a) Total Monthly Supplies (Jul-Jun)", amount: rollup.section9Turnover.totalMonthlySuppliesRupees },
    { field: "9(a) Total Monthly Output Tax", amount: rollup.section9Turnover.totalMonthlyOutputTaxRupees },
    { field: "9(b)(+) Rebates, Duty Drawbacks & Opening Advances", amount: rollup.section9Turnover.additionsRupees },
    { field: "9(b)(-) Commission/Brokerage & Closing Advances", amount: rollup.section9Turnover.deductionsRupees },
    { field: "9(c) Reconciled Annual Turnover / Sales", amount: rollup.section9Turnover.reconciledAnnualTurnoverRupees },
    { field: "10(a) Opening Credit Brought Forward (Jul)", amount: rollup.section10Summary.openingCreditRupees },
    { field: "10(b) Total Monthly Input Tax Claimed (Line 5)", amount: rollup.section10Summary.totalInputTaxRupees },
    { field: "10(b) Total Inadmissible / Disallowed Input Tax (6a/6b/7/7a)", amount: rollup.section10Summary.totalInadmissibleDisallowedRupees },
    { field: "10(b) Total Input Tax Adjusted (Line 25)", amount: rollup.section10Summary.totalInputAdjustedRupees },
    { field: "10(b) Total Further Tax (Line 23a)", amount: rollup.section10Summary.totalFurtherTaxRupees },
    { field: "10(b) Total Extra Tax & FED (14b/18/21/23b/23c/33)", amount: rollup.section10Summary.totalExtraAndFedRupees },
    { field: "10(b) Total Sales Tax / FED Payable (Line 35)", amount: rollup.section10Summary.totalTaxPayableOrPaidRupees },
    { field: "10(c) Total Refund Claimed (Line 29)", amount: rollup.section10Summary.totalRefundClaimedRupees },
    { field: "10(e) Refunds Actually Received", amount: rollup.section10Summary.refundsReceivedRupees },
    { field: "10(f) Closing Carry Forward Credit (Jun)", amount: rollup.section10Summary.closingCarryForwardRupees },
  ];
  for (const row of rows) summary.addRow(row);

  const monthly = workbook.addWorksheet("Monthly Breakdown (Jul-Jun)");
  monthly.columns = [
    { header: "Month", key: "periodLabel", width: 16 },
    { header: "Status", key: "status", width: 12 },
    { header: "FBR Ref / CPR", key: "fbrReferenceNo", width: 18 },
    { header: "Local Supplies (PKR)", key: "grossSuppliesRupees", width: 20 },
    { header: "Exports (PKR)", key: "exportsZeroRatedRupees", width: 18 },
    { header: "Output Tax (PKR)", key: "outputTaxRupees", width: 18 },
    { header: "Input Tax (PKR)", key: "inputTaxRupees", width: 18 },
    { header: "Disallowed (PKR)", key: "inadmissibleDisallowedRupees", width: 16 },
    { header: "Input Adjusted (PKR)", key: "inputAdjustedRupees", width: 18 },
    { header: "Further Tax (PKR)", key: "furtherTaxRupees", width: 16 },
    { header: "Extra/FED (PKR)", key: "extraAndFedRupees", width: 16 },
    { header: "Payable (PKR)", key: "taxPaidOrPayableRupees", width: 18 },
    { header: "Carry Forward (PKR)", key: "carryForwardRupees", width: 18 },
  ];
  monthly.getRow(1).font = { bold: true };
  for (const m of rollup.months) {
    monthly.addRow({
      ...m,
      fbrReferenceNo: m.fbrReferenceNo ?? "",
    });
  }

  return new Uint8Array(await workbook.xlsx.writeBuffer());
}
