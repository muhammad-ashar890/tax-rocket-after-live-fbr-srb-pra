import type { PraWorkpaper } from "./workpapers";
import { calculatePraInvoiceArithmetic, samePraInvoiceAmount } from "./invoice-arithmetic";

/** Arithmetic on entered source figures only; never computes a PRA liability. */
export type PraAmountSummary = { rowCount: number; entered: number; missing: number; amount: string };
export type PraEntryWarning = { invoiceId?: string; direction?: "SALES" | "PURCHASE"; code: "JURISDICTION" | "SUPPLIER" | "MISSING_AMOUNT" | "POSSIBLE_DUPLICATE" | "OUTSIDE_PERIOD" | "INVOICE_TOTAL_DIFFERENCE" | "INVOICE_RATE_DIFFERENCE" | "UNCLASSIFIED" | "NO_EVIDENCE" | "WITHHOLDING_UNCONFIRMED"; message: string };
export type PraEntrySummary = {
  salesValue: PraAmountSummary; salesTax: PraAmountSummary;
  purchaseValue: PraAmountSummary; purchaseTax: PraAmountSummary;
  withheld: PraAmountSummary; warnings: PraEntryWarning[];
};

type Accumulator = { rowCount: number; entered: number; paisa: bigint };
function money(value: string | undefined): bigint | null {
  const match = /^(\d{1,15})(?:\.(\d{1,2}))?$/.exec((value ?? "").trim());
  return match ? BigInt(match[1]) * 100n + BigInt((match[2] ?? "").padEnd(2, "0")) : null;
}
function formatPaisa(value: bigint): string {
  const rupees = (value / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${rupees}.${(value % 100n).toString().padStart(2, "0")}`;
}
function add(amount: Accumulator, value: bigint | null): void {
  amount.rowCount++;
  if (value !== null) { amount.entered++; amount.paisa += value; }
}
function finish(amount: Accumulator): PraAmountSummary {
  return { rowCount: amount.rowCount, entered: amount.entered, missing: amount.rowCount - amount.entered, amount: formatPaisa(amount.paisa) };
}

export function summarizePraWorkpapers(items: readonly PraWorkpaper[], periodStart: string, periodEnd: string): PraEntrySummary {
  const make = (): Accumulator => ({ rowCount: 0, entered: 0, paisa: 0n });
  const salesValue = make(), salesTax = make(), purchaseValue = make(), purchaseTax = make(), withheld = make();
  const warnings: PraEntryWarning[] = [];
  const numbers = new Set<string>();
  for (const item of items) {
    if (item.kind === "INVOICE") {
      const firstWarning = warnings.length;
      const isSale = item.data.direction === "SALES";
      if (!isSale && item.data.direction !== "PURCHASE") continue; // Validation is enforced by the source action.
      const label = `${isSale ? "Sales" : "Purchase"} invoice ${item.data.number || "(unnumbered)"}`;
      const value = money(item.data.value), tax = money(item.data.tax), total = money(item.data.total);
      add(isSale ? salesValue : purchaseValue, value);
      add(isSale ? salesTax : purchaseTax, tax);
      if (value === null || tax === null) warnings.push({ code: "MISSING_AMOUNT", message: `${label}: value or tax amount is missing; totals include entered amounts only.` });
      const normalized = (item.data.number ?? "").trim().toLocaleLowerCase("en-US");
      if (normalized) {
        const key = `${item.data.direction}:${normalized}`;
        if (numbers.has(key)) warnings.push({ code: "POSSIBLE_DUPLICATE", message: `${label}: same direction and invoice number appear more than once; check manually.` });
        numbers.add(key);
      }
      if (item.data.date && periodStart && periodEnd && (item.data.date < periodStart || item.data.date > periodEnd)) warnings.push({ code: "OUTSIDE_PERIOD", message: `${label}: invoice date is outside the selected working period; check applicability manually.` });
      if (value !== null && tax !== null && total !== null && value + tax !== total) warnings.push({ code: "INVOICE_TOTAL_DIFFERENCE", message: `${label}: value plus tax differs from the recorded total; other charges or adjustments may explain it.` });
      if (value !== null && tax !== null && item.data.invoiceRate) {
        const expected = calculatePraInvoiceArithmetic(item.data.value, item.data.invoiceRate);
        if (expected.ok && !samePraInvoiceAmount(item.data.tax, expected.amount)) warnings.push({ code: "INVOICE_RATE_DIFFERENCE", message: `${label}: entered tax differs from value × entered rate (half-up to paisa). Check mixed rates, adjustments and the invoice before changing it.` });
      }
      if (!item.data.treatment || item.data.treatment === "UNDETERMINED") warnings.push({ code: "UNCLASSIFIED", message: `${label}: tax treatment has not been recorded. Any user choice still requires independent verification.` });
      if (!item.evidenceId) warnings.push({ code: "NO_EVIDENCE", message: `${label}: no supporting file is linked; a link alone would not prove validity.` });
      const {supplyOrigin, serviceUse, punjabResident, jurisdictionNote, returnGroup} = item.data;
      const started = supplyOrigin || serviceUse || punjabResident || returnGroup === "EXPORT_SERVICE";
      if (started && !(supplyOrigin && serviceUse && punjabResident)) {
        warnings.push({code:"JURISDICTION", message: label + ": complete the supplying location, place of use and recipient residence."});
      } else if (started && returnGroup === "EXPORT_SERVICE" && serviceUse !== "foreign") {
        warnings.push({code:"JURISDICTION", message: label + ": check the export grouping against the recorded place of use."});
      } else if (started && (supplyOrigin !== "punjab" || serviceUse !== "punjab" || punjabResident === "no") && !jurisdictionNote?.trim()) {
        warnings.push({code:"JURISDICTION", message: label + ": record the basis for this cross-border or non-resident transaction in jurisdiction notes."});
      }
      if (!isSale) {
        const flags = [
          item.data.supplierAtl === "REPORTED_INACTIVE" && "supplier reported inactive",
          item.data.utilityReview === "MISSING" && "utility evidence missing",
          item.data.bankReview === "MISSING" && "banking evidence missing",
          ["MISSING","UNPAID"].includes(item.data.supplierDeposit) && "supplier deposit needs review"
        ].filter(Boolean);
        if (flags.length) warnings.push({code:"SUPPLIER", message: label + ": " + flags.join(", ") + "."});
      }
      for (let i = firstWarning; i < warnings.length; i++) {
        warnings[i].invoiceId = item.id;
        warnings[i].direction = isSale ? "SALES" : "PURCHASE";
      }
    } else if (item.kind === "WITHHOLDING") {
      const value = money(item.data.withheld);
      add(withheld, value);
      const label = `Withholding ${item.data.invoiceNumber || "(no invoice reference)"}`;
      if (value === null) warnings.push({ code: "MISSING_AMOUNT", message: `${label}: withheld amount is missing.` });
      if (item.data.depositStatus !== "EVIDENCE_REVIEWED" || item.data.verificationStatus !== "REPORTED_VERIFIED") warnings.push({ code: "WITHHOLDING_UNCONFIRMED", message: `${label}: verification or deposit evidence has not been marked reviewed by the user. No PRA status is checked.` });
      if (!item.evidenceId) warnings.push({ code: "NO_EVIDENCE", message: `${label}: no supporting file is linked; a link alone would not prove deposit.` });
    }
  }
  return { salesValue: finish(salesValue), salesTax: finish(salesTax), purchaseValue: finish(purchaseValue), purchaseTax: finish(purchaseTax), withheld: finish(withheld), warnings };
}
