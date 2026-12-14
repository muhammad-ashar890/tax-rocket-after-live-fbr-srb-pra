/**
 * The plain-text worksheet the user keeps beside the SRB portal while typing
 * the return. It lists SST-03 row by row and the Annex-C and Annex-A lines in
 * the order the portal asks for them. Nothing here is sent anywhere.
 */

import { lastDayOfMonth } from "../dates";
import { formatRupees } from "../money";
import { findAnyRateOption, findCpc } from "../rules/srb-services";
import type { TaxPeriod } from "../types";
import { SRB_NON_CREDITABLE_REASONS } from "./entries";
import type {
  SrbFigures,
  SrbPurchaseEntry,
  SrbReturnResult,
  SrbSaleEntry,
} from "./types";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const pad = (text: string, width: number) => (text.length >= width ? text : text + " ".repeat(width - text.length));
const padLeft = (text: string, width: number) => (text.length >= width ? text : " ".repeat(width - text.length) + text);
const amount = (value: number | null) => (value === null ? "" : formatRupees(value));
const signedLabel = (docType: string) => (docType === "CN" ? " (credit note, subtract)" : docType === "DN" ? " (debit note)" : "");

export function buildSrbWorksheet(input: {
  businessName: string;
  registrationNo: string;
  period: TaxPeriod;
  result: SrbReturnResult;
  sales: SrbSaleEntry[];
  purchases: SrbPurchaseEntry[];
  figures?: SrbFigures;
}): string {
  const { result, period } = input;
  const out: string[] = [];
  out.push(`SRB sales tax on services - worksheet for form SST-03`);
  out.push(`${input.businessName} (registration ${input.registrationNo})`);
  out.push(`Tax period: ${MONTHS[period.month - 1]} ${period.year}`);
  out.push("This is an estimate to help you fill the portal. Check every figure against the portal before you submit.");
  out.push("");
  if (!result.canEstimate) {
    out.push("The return cannot be worked out yet. Fix the problems listed in the app first.");
    return out.join("\n");
  }

  out.push("RETURN ROWS");
  out.push(`${pad("Row", 5)}${pad("Description", 74)}${padLeft("Value", 18)}${padLeft("Tax / amount", 18)}  Note`);
  for (const line of result.lines) {
    const flag = line.status === "provisional" ? "PENDING CONFIRMATION" : line.status === "input" ? "entered by you" : "";
    out.push(`${pad(line.sr, 5)}${pad(line.description.slice(0, 72), 74)}${padLeft(amount(line.value), 18)}${padLeft(line.sr === "10" ? "" : amount(line.amount), 18)}  ${flag}`.trimEnd());
  }
  out.push("");
  out.push(`Balance payable (row 26): ${formatRupees(result.balancePayable ?? 0)}  - PENDING CONFIRMATION`);
  out.push("Rows 13, 15, 16, 17, 18, 19, 24 and 26 follow FORM SST-03 and Part II rules; confirm them on the live SRB portal before paying.");
  if (result.exemptOutputValue > 0) {
    out.push(`First Schedule exempt services reported on Annex-C: ${formatRupees(result.exemptOutputValue)} (0% tax).`);
  }
  if (result.rule22Apportionment.applied && result.rule22Apportionment.totalDisallowed > 0) {
    const r22 = result.rule22Apportionment;
    out.push(
      `Rule 22(3) apportionment applied in Row 4: ${formatRupees(r22.totalDisallowed)} (${formatRupees(r22.apportionedCommonDisallowed)} from common inputs + ${formatRupees(r22.inadmissibleInput)} direct inadmissible; non-taxable/reduced turnover ${formatRupees(r22.nonTaxableTurnover)} of ${formatRupees(r22.totalTurnover)}).`,
    );
  }
  out.push("");
  out.push("CROSS-CHECK AFTER YOU ENTER THE ANNEXES ON THE PORTAL");
  out.push("The portal fills these rows from the annexes. They should match the figures above:");
  for (const sr of ["1", "2", "3", "5", "9a", "9b", "11", "14a", "14b"]) {
    const line = result.bySr[sr];
    if (line) out.push(`  Row ${pad(sr, 3)} ${amount(line.amount)}`);
  }
  const r14a = result.bySr["14a"]?.amount ?? 0;
  const r14b = result.bySr["14b"]?.amount ?? 0;
  if (r14a > 0 || r14b > 0 || result.posFeeRupees > 0) {
    out.push("");
    out.push("HEAD OF ACCOUNT DEPOSIT SUMMARY (B-02384)");
    if (r14a > 0) {
      out.push(`  Withheld as agent (Row 14a): ${formatRupees(r14a)} -> Head "B-02384", "S1" series CPR; issue Form SSTW-05 & SSTW-06.`);
    }
    if (r14b > 0) {
      out.push(`  Collection agent tax (Row 14b): ${formatRupees(r14b)} -> Head "B-02384" by 15th without input adjustment.`);
    }
    if (result.posFeeRupees > 0) {
      out.push(`  SRB POS service fee (OIB Rules 2022 Rule 5): ${formatRupees(result.posFeeRupees * 100)} (${result.posFeeRupees} invoices x Re 1).`);
    }
  }
  out.push("");

  out.push("ANNEX-C: SALES");
  if (input.sales.length === 0) out.push("  (none)");
  for (const entry of input.sales) {
    const rate = findAnyRateOption(entry.rateId, lastDayOfMonth(period));
    const cpc = findCpc(entry.cpc);
    out.push(`  ${entry.docDate}  ${entry.docType} ${entry.docNo}${signedLabel(entry.docType)}`);
    out.push(`    Buyer: ${entry.buyerName} (${entry.buyerNtn}, ${entry.buyerType === "INTERMEDIARY" ? "registered / intermediary" : "end consumer"})`);
    out.push(`    Service: ${entry.cpc}${cpc ? ` ${cpc.title}` : ""}`);
    out.push(`    Rate: ${rate ? rate.label : entry.rateId}  (portal row ${rate ? rate.row : "?"})`);
    out.push(`    Value ${formatRupees(entry.valueExclTax)}  Tax ${formatRupees(entry.salesTax)}  Withheld by buyer ${formatRupees(entry.stWithheld)}`);
    if (entry.originalDocNo) out.push(`    Corrects ${entry.originalDocNo}: ${entry.reason}`);
  }
  out.push("");
  out.push("ANNEX-A: PURCHASES");
  if (input.purchases.length === 0) out.push("  (none)");
  for (const entry of input.purchases) {
    out.push(`  ${entry.docDate}  ${entry.docType} ${entry.docNo}${signedLabel(entry.docType)}`);
    out.push(`    Supplier: ${entry.supplierName} (${entry.supplierNtn || "unregistered"})`);
    out.push(entry.kind === "GOODS"
      ? `    Goods: HS ${entry.hsCode} at ${((entry.goodsRate ?? 0) * 100).toFixed(2).replace(/\.?0+$/, "")}%`
      : `    Service: ${entry.cpc}`);
    out.push(`    Value ${formatRupees(entry.valueExclTax)}  Tax ${formatRupees(entry.salesTax)}`);
    if (entry.nonCreditable > 0) {
      const reason = SRB_NON_CREDITABLE_REASONS.find((item) => item.code === entry.nonCreditableReason);
      out.push(`    Not creditable ${formatRupees(entry.nonCreditable)}: ${reason ? reason.label : entry.nonCreditableReason}`);
    }
    if (entry.stWithheldAsAgent > 0) out.push(`    Withheld by you ${formatRupees(entry.stWithheldAsAgent)}`);
    if (entry.originalDocNo) out.push(`    Corrects ${entry.originalDocNo}: ${entry.reason}`);
  }
  if (input.figures) {
    if ((input.figures.annexBImports ?? []).length > 0) {
      out.push("");
      out.push("ANNEX-B: CUSTOMS GD IMPORTS (ROW 2)");
      for (const imp of input.figures.annexBImports) {
        out.push(`  ${imp.gdDate}  ${imp.collectorate} ${imp.gdType} ${imp.gdNo} (${imp.importType})  Value ${formatRupees(imp.taxableValue)}  ST ${formatRupees(imp.salesTaxPaid)}  3% VAT ${formatRupees(imp.valueAdditionTaxPaid)}`);
      }
    }
    if ((input.figures.annexEAssets ?? []).length > 0) {
      out.push("");
      out.push("ANNEX-E: CAPITAL GOODS s.15B 1/12TH SCHEDULE (ROW 3)");
      for (const item of result.annexEInstallments) {
        out.push(`  ${item.docNo} (HS ${item.hsCode})  Installment ${item.installmentNo}/${item.totalInstallments}  Total ${formatRupees(item.totalAdmissible)}  This Month ${formatRupees(item.thisMonthCredit)}  Balance ${formatRupees(item.balanceRemaining)}`);
      }
    }
    if ((input.figures.annexC1Collections ?? []).length > 0) {
      out.push("");
      out.push("ANNEX-C1: COLLECTION AGENT & PROVIDER CREDITS (ROW 14b)");
      for (const c1 of input.figures.annexC1Collections) {
        out.push(`  ${c1.docDate}  ${c1.role === "COLLECTION_AGENT" ? "Table-I Agent (Row 14b)" : "Table-II Credit"}  ${c1.counterpartyName}  CPC ${c1.cpc}  Gross ${formatRupees(c1.grossValue)}  Tax ${formatRupees(c1.taxCollected)}`);
      }
    }
    if ((input.figures.optionElections ?? []).length > 0) {
      out.push("");
      out.push(`E-FILED OPTION FORMS: ${input.figures.optionElections.join(", ")}`);
    }
    if ((input.figures.interProvinceSplits ?? []).length > 0) {
      out.push("");
      out.push("PLACE OF PROVISION INTER-PROVINCE SPLITS (RULES 8-10)");
      for (const split of input.figures.interProvinceSplits) {
        out.push(`  ${split.description} (CPC ${split.cpc}: ${split.originProvince} -> ${split.destinationProvince})  Sindh ${split.sindhSharePercent}% = ${formatRupees(split.sindhValue)}  Out-of-Sindh ${formatRupees(split.outOfSindhValue)}`);
      }
    }
  }
  return out.join("\n");
}
