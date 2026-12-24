import type { PraWorkpaper } from "./workpapers";

/** Review hints, never a legal eligibility decision or verified matching. */
export function calculationReviewHints(items: readonly PraWorkpaper[], periodStart: string, periodEnd: string): Record<string, string[]> {
  const hints: Record<string, string[]> = {};
  const invoices = items.filter((item) => item.kind === "INVOICE");
  const norm = (value: string | undefined) => (value ?? "").trim().toLocaleLowerCase("en-US");
  const numberCounts = new Map<string, number>();
  const certificateCounts = new Map<string, number>();
  for (const item of items) if (item.kind === "WITHHOLDING") {
    const certificate = norm(item.data.certificateNumber);
    if (certificate) certificateCounts.set(certificate, (certificateCounts.get(certificate) ?? 0) + 1);
  }
  for (const item of invoices) {
    const number = norm(item.data.number);
    if (!number) continue;
    const key = `${item.data.direction}:${number}`;
    numberCounts.set(key, (numberCounts.get(key) ?? 0) + 1);
  }
  for (const item of items) {
    if (item.kind !== "INVOICE" && item.kind !== "WITHHOLDING") continue;
    const messages: string[] = [];
    if (!item.evidenceId) messages.push("No evidence linked; a link alone would not prove validity.");
    if (item.kind === "INVOICE") {
      const number = norm(item.data.number);
      if (number && (numberCounts.get(`${item.data.direction}:${number}`) ?? 0) > 1) messages.push("Possible duplicate invoice number in this direction; check the parties and source.");
      if (!item.data.date) messages.push("Invoice date missing; check the source.");
      else if (periodStart && periodEnd && (item.data.date < periodStart || item.data.date > periodEnd)) messages.push("Invoice date outside working period; applicability needs review, not automatic exclusion.");
      if (!item.data.treatment || item.data.treatment === "UNDETERMINED") messages.push("Tax treatment not recorded; user classification is not legal verification.");
      if (!item.data.serviceCode || !item.data.classificationSource) messages.push("Classification code or review source missing; no applicable rate or exception can be established from this record.");
      if (item.data.direction === "SALES" && !item.data.paymentMethod) messages.push("Payment method not recorded; some historical reduced-rate categories depended on payment method. Do not infer a rate.");
      if (item.data.direction === "PURCHASE") {
        if (item.data.utilityReview === "MISSING") messages.push("Utility bill lacks premises or consumption support. Review before including input.");
        if (item.data.supplierDeposit === "UNPAID" || item.data.supplierDeposit === "MISSING") messages.push("Supplier deposit unpaid or unsupported. Check evidence before claiming.");
        if (item.data.bankReview === "MISSING") messages.push("Review cash or missing bank evidence against monthly supplier payments.");
        messages.push("Review taxable-business use, supplier deposit, invoice age, restrictions and applicable reduced-rate conditions; this record cannot establish credit eligibility.");
        if (item.data.supplierAtl === "REPORTED_INACTIVE") messages.push("Supplier recorded as inactive: check the relevant period and authority records before assuming any credit. This is not a portal check.");
        else if (!item.data.supplierAtl || item.data.supplierAtl === "UNKNOWN") messages.push("Supplier active-taxpayer status is unknown or unchecked; review the relevant period and source.");
        if (!item.data.counterpartyRegistration) messages.push("Supplier registration missing; review source and avoid assuming identity or credit eligibility.");
      }
      if (["ZERO_RATED", "EXEMPT", "TAX_FREE"].includes(item.data.treatment) && /[1-9]/.test(item.data.tax || "")) messages.push("Recorded tax is non-zero despite the recorded zero-rated, exempt or tax-free treatment. Review the source and classification; neither is verified.");
      if (!item.data.tax) messages.push("Invoice tax amount missing; it cannot be included until entered.");
      if (!item.data.value) messages.push("Invoice value missing; check the source.");
    } else {
      if (!item.data.withheld) messages.push("Withheld amount missing; it cannot be included until entered.");
      const cert = norm(item.data.certificateNumber);
      if (cert && (certificateCounts.get(cert) ?? 0) > 1) messages.push("Possible repeated withholding certificate reference; review agent, invoice and period. This is not a confirmed duplicate.");
      messages.push("PRA 2024 manual describes claiming STWH in the same period as the sales invoice; check current portal rules and the actual matching invoice period.");
      if (item.data.verificationStatus === "REPORTED_REJECTED") messages.push("Withholding reported rejected; exclude or correct the recorded status after checking the portal before calculating.");
      else if (item.data.verificationStatus !== "REPORTED_VERIFIED") messages.push("Withholding verification is unknown or not reported verified; review the applicable circumstances.");
      if (item.data.depositStatus === "NOT_DEPOSITED") messages.push("Withholding reported not deposited; check PRA and the applicable rules before assuming credit. This is not portal verification.");
      else if (item.data.depositStatus !== "EVIDENCE_REVIEWED") messages.push("Deposit evidence is not marked reviewed; deposit and verification are separate, user-reported facts.");
      const reference = norm(item.data.invoiceNumber);
      const matches = reference ? invoices.filter((invoice) => invoice.data.direction === "SALES" && norm(invoice.data.number) === reference) : [];
      if (matches.length === 0) messages.push("No saved sales invoice with the same number found. This does not prove the invoice is missing from PRA.");
      else if (matches.length > 1) messages.push("Multiple saved sales invoices have this number; match is ambiguous and needs manual review.");
      else {
        messages.push("One saved sales invoice has the same number; this is a review hint, not a verified link or entitlement.");
        const sale = matches[0];
        if (sale.data.date && periodStart && periodEnd && (sale.data.date < periodStart || sale.data.date > periodEnd)) messages.push("The matching-number sales invoice is outside the working period; review its relationship and period.");
        if (item.data.taxShown && sale.data.tax && item.data.taxShown !== sale.data.tax) {
          const toPaisa = (v: string) => { const m = /^(\d{1,15})(?:\.(\d{1,2}))?$/.exec(v); return m ? BigInt(m[1]) * 100n + BigInt((m[2] ?? "").padEnd(2, "0")) : null; };
          const a = toPaisa(item.data.taxShown), b = toPaisa(sale.data.tax);
          if (a !== null && b !== null && a !== b) messages.push("Recorded withholding invoice tax differs from the matching-number sales invoice tax; review both sources.");
        }
      }
    }
    hints[item.id] = messages;
  }
  return hints;
}
