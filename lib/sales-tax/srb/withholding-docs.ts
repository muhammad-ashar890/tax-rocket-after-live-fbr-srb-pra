/**
 * Statutory SRB Withholding Documents (Sindh Sales Tax Special Procedure
 * (Withholding) Rules, 2014):
 *  - Form SSTW-05: Notice of Withholding to the Service Provider
 *  - Form SSTW-06: Certificate of Deduction / Collection (Head B-02384, S1 CPR)
 */

import ExcelJS from "exceljs";

import { formatRupees, paisaToRupees, type Paisa } from "../money";
import { formatPeriod } from "../profile";
import { SRB_WITHHOLDING_RULES_META } from "../rules/srb-services";
import type { TaxPeriod } from "../types";
import type { SrbPurchaseEntry } from "./types";

export interface SrbSstw06Certificate {
  certificateNo: string;
  docType: SrbPurchaseEntry["docType"];
  docNo: string;
  docDate: string;
  supplierName: string;
  supplierNtn: string;
  supplierType: SrbPurchaseEntry["supplierType"];
  cpcOrHs: string;
  valueExclTaxPaisa: Paisa;
  salesTaxPaisa: Paisa;
  withheldPaisa: Paisa;
  headOfAccount: string;
  cprSeries: string;
  cprNumber: string;
  depositDate: string;
}

export interface SrbWithholdingCertificatePack {
  businessName: string;
  registrationNo: string;
  period: TaxPeriod;
  periodLabel: string;
  srbReferenceNo: string;
  cprWithholdingS1: string;
  paymentDate: string;
  certificates: SrbSstw06Certificate[];
  totalValueExclTaxPaisa: Paisa;
  totalSalesTaxPaisa: Paisa;
  totalWithheldPaisa: Paisa;
  missingCprWarning: boolean;
}

export function buildSrbWithholdingCertificates(input: {
  businessName: string;
  registrationNo: string;
  period: TaxPeriod;
  purchases: SrbPurchaseEntry[];
  srbReferenceNo?: string | null;
  cprWithholdingS1?: string | null;
  paymentDate?: string | null;
}): SrbWithholdingCertificatePack {
  const ym = `${input.period.year}${String(input.period.month).padStart(2, "0")}`;
  const cpr = (input.cprWithholdingS1 ?? "").trim();
  const payDate = (input.paymentDate ?? "").trim();
  const srbRef = (input.srbReferenceNo ?? "").trim();

  const withheldLines = input.purchases.filter((p) => p.stWithheldAsAgent > 0);
  const certificates: SrbSstw06Certificate[] = withheldLines.map((p, idx) => {
    const sign = p.docType === "CN" ? -1 : 1;
    return {
      certificateNo: `SSTW06-${ym}-${String(idx + 1).padStart(3, "0")}`,
      docType: p.docType,
      docNo: p.docNo,
      docDate: p.docDate,
      supplierName: p.supplierName,
      supplierNtn: p.supplierNtn || "UNREGISTERED",
      supplierType: p.supplierType,
      cpcOrHs: p.kind === "GOODS" ? p.hsCode : p.cpc,
      valueExclTaxPaisa: sign * p.valueExclTax,
      salesTaxPaisa: sign * p.salesTax,
      withheldPaisa: sign * p.stWithheldAsAgent,
      headOfAccount: SRB_WITHHOLDING_RULES_META.headOfAccount,
      cprSeries: SRB_WITHHOLDING_RULES_META.cprSeries,
      cprNumber: cpr || "PENDING S1 CPR",
      depositDate: payDate || "PENDING PAYMENT",
    };
  });

  const sum = (pick: (c: SrbSstw06Certificate) => Paisa) =>
    certificates.reduce((acc, c) => acc + pick(c), 0);

  return {
    businessName: input.businessName,
    registrationNo: input.registrationNo,
    period: input.period,
    periodLabel: formatPeriod(input.period),
    srbReferenceNo: srbRef,
    cprWithholdingS1: cpr,
    paymentDate: payDate,
    certificates,
    totalValueExclTaxPaisa: sum((c) => c.valueExclTaxPaisa),
    totalSalesTaxPaisa: sum((c) => c.salesTaxPaisa),
    totalWithheldPaisa: sum((c) => c.withheldPaisa),
    missingCprWarning: certificates.length > 0 && !cpr,
  };
}

export function formatSstw06TextPack(pack: SrbWithholdingCertificatePack): string {
  const out: string[] = [
    `SINDH REVENUE BOARD — WITHHOLDING RULES, 2014`,
    `FORM SSTW-05 (NOTICE) & FORM SSTW-06 (CERTIFICATE OF DEDUCTION / COLLECTION)`,
    `============================================================================`,
    `Withholding Agent: ${pack.businessName} (SNTN/NTN: ${pack.registrationNo})`,
    `Tax Period: ${pack.periodLabel}`,
    `Head of Account: ${SRB_WITHHOLDING_RULES_META.headOfAccount} | CPR Series: ${SRB_WITHHOLDING_RULES_META.cprSeries}`,
    pack.cprWithholdingS1
      ? `Recorded S1 CPR: ${pack.cprWithholdingS1}${pack.paymentDate ? ` (Paid ${pack.paymentDate})` : ""}`
      : `S1 CPR: Pending portal deposit — update S1 CPR after bank payment before issuing signed certificates.`,
    pack.srbReferenceNo ? `SST-03 Return Reference: ${pack.srbReferenceNo}` : "",
    "",
  ].filter((line) => line !== "");

  if (pack.certificates.length === 0) {
    out.push("No tax withheld as withholding agent (Row 14a = Rs 0.00) in this period.");
    return out.join("\n");
  }

  for (const cert of pack.certificates) {
    out.push(
      `--- ${cert.certificateNo} ----------------------------------------------------`,
    );
    out.push(`Provider:       ${cert.supplierName} (NTN/CNIC: ${cert.supplierNtn}, ${cert.supplierType})`);
    out.push(`Invoice:        ${cert.docType} ${cert.docNo} dated ${cert.docDate} (CPC/HS: ${cert.cpcOrHs || "—"})`);
    out.push(`Gross Value:    ${formatRupees(cert.valueExclTaxPaisa)}`);
    out.push(`Sales Tax:      ${formatRupees(cert.salesTaxPaisa)}`);
    out.push(`Tax Withheld:   ${formatRupees(cert.withheldPaisa)} (Declared in SST-03 Row 14a)`);
    out.push(`Deposit Ref:    Head B-02384 | CPR ${cert.cprNumber} | Date ${cert.depositDate}`);
    out.push(
      `Notice (SSTW-05): Pursuant to Rule 3 of the SST Withholding Rules 2014, ${formatRupees(cert.withheldPaisa)} has been deducted from your invoice above and deposited/payable to SRB under Head B-02384.`,
    );
    out.push("");
  }

  out.push(
    `TOTAL TAX WITHHELD (ROW 14a): ${formatRupees(pack.totalWithheldPaisa)} across ${pack.certificates.length} line(s).`,
  );
  return out.join("\n");
}

export async function buildSrbWithholdingWorkbook(
  pack: SrbWithholdingCertificatePack,
): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Sindh Sales Tax Workspace (Form SSTW-06)";
  wb.created = new Date();

  const styleHdr = (ws: ExcelJS.Worksheet, rowIndex: number) => {
    const r = ws.getRow(rowIndex);
    r.font = { bold: true };
    r.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFEFF6F2" },
    };
  };

  const sCerts = wb.addWorksheet("Form SSTW-06 Certificates");
  sCerts.addRow([
    `Form SSTW-06 — Certificate of Deduction of Sindh Sales Tax (${pack.periodLabel})`,
  ]);
  sCerts.getRow(1).font = { bold: true, size: 13 };
  sCerts.addRow([
    `Withholding Agent: ${pack.businessName}`,
    `SNTN/NTN: ${pack.registrationNo}`,
    `Head: ${SRB_WITHHOLDING_RULES_META.headOfAccount}`,
    `S1 CPR: ${pack.cprWithholdingS1 || "Pending"}`,
  ]);
  sCerts.addRow([]);
  sCerts.addRow([
    "Certificate No",
    "Doc Type",
    "Invoice No",
    "Invoice Date",
    "Supplier NTN/CNIC",
    "Supplier Name",
    "Supplier Status",
    "CPC / HS Code",
    "Value Excl. Tax (PKR)",
    "Sales Tax (PKR)",
    "Withheld Amount (PKR)",
    "Head of Account",
    "S1 CPR No",
    "Deposit Date",
  ]);
  styleHdr(sCerts, 4);

  for (const c of pack.certificates) {
    const row = sCerts.addRow([
      c.certificateNo,
      c.docType,
      c.docNo,
      c.docDate,
      c.supplierNtn,
      c.supplierName,
      c.supplierType,
      c.cpcOrHs,
      paisaToRupees(c.valueExclTaxPaisa),
      paisaToRupees(c.salesTaxPaisa),
      paisaToRupees(c.withheldPaisa),
      c.headOfAccount,
      c.cprNumber,
      c.depositDate,
    ]);
    for (const col of [9, 10, 11]) row.getCell(col).numFmt = "#,##0.00";
  }

  const sSummary = wb.addWorksheet("Supplier Summary");
  sSummary.addRow([
    "Supplier NTN/CNIC",
    "Supplier Name",
    "Invoices Count",
    "Total Value (PKR)",
    "Total Sales Tax (PKR)",
    "Total Withheld (PKR)",
  ]);
  styleHdr(sSummary, 1);

  const bySupplier = new Map<
    string,
    {
      ntn: string;
      name: string;
      count: number;
      value: Paisa;
      tax: Paisa;
      withheld: Paisa;
    }
  >();
  for (const c of pack.certificates) {
    const key = `${c.supplierNtn}|${c.supplierName.toLowerCase()}`;
    const existing = bySupplier.get(key) ?? {
      ntn: c.supplierNtn,
      name: c.supplierName,
      count: 0,
      value: 0,
      tax: 0,
      withheld: 0,
    };
    existing.count += 1;
    existing.value += c.valueExclTaxPaisa;
    existing.tax += c.salesTaxPaisa;
    existing.withheld += c.withheldPaisa;
    bySupplier.set(key, existing);
  }
  for (const s of bySupplier.values()) {
    const row = sSummary.addRow([
      s.ntn,
      s.name,
      s.count,
      paisaToRupees(s.value),
      paisaToRupees(s.tax),
      paisaToRupees(s.withheld),
    ]);
    for (const col of [4, 5, 6]) row.getCell(col).numFmt = "#,##0.00";
  }

  for (const sheet of [sCerts, sSummary]) {
    for (const col of sheet.columns) {
      let max = 12;
      col.eachCell?.({ includeEmpty: false }, (cell) => {
        max = Math.max(max, Math.min(48, String(cell.value ?? "").length + 2));
      });
      col.width = max;
    }
  }

  return new Uint8Array(await wb.xlsx.writeBuffer());
}
