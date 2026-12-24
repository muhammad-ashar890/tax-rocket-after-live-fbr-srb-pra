import type { PraBankReviewCategory } from "./local-bank-csv";

/** Conservative, local narration hints only. This neither changes the saved
 * label nor verifies direction, payment, tax treatment, eligibility or identity.
 * Ambiguous/unparseable source cells do not produce a suggestion. */
type Suggestion = { category: PraBankReviewCategory; reason: string };
function positiveCell(value: string): boolean | null {
  const v = value.trim();
  if (!v || v === "-") return false;
  // Accept plain decimal strings or consistently grouped thousands only.
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(v)) return null;
  return /[1-9]/.test(v);
}
export function suggestPraBankReview(row: { description: string; debit: string; credit: string }): Suggestion | null {
  if (!row || typeof row.description !== "string" || typeof row.debit !== "string" || typeof row.credit !== "string") return null;
  const debit = positiveCell(row.debit), credit = positiveCell(row.credit);
  if (debit === null || credit === null || debit === credit) return null;
  const text = row.description.toLowerCase().replace(/\s+/g, " ").trim();
  if (/\b(reversed|cancelled|returned|chargeback|failed|declined|unsuccessful|not received)\b/.test(text)) return null;
  const rules: Array<[boolean, RegExp, PraBankReviewCategory, string]> = [
    [credit, /\b(customer receipt|customer payment received|payment from customer)\b/, "CUSTOMER_RECEIPT", "Narration explicitly mentions a customer receipt."],
    [debit, /\b(supplier payment|payment to supplier|vendor payment)\b/, "SUPPLIER_PAYMENT", "Narration explicitly mentions a supplier payment."],
    [credit, /\b(loan proceeds|loan received|loan disbursement|financing facility)\b/, "LOAN_RECEIVED", "Narration mentions loan proceeds."],
    [debit, /\b(loan repayment|loan instalment|loan installment|finance repayment)\b/, "LOAN_REPAYMENT", "Narration mentions loan repayment."],
    [true, /\b(owner capital|capital injection|capital introduced|owner drawings|owner drawing)\b/, "OWNER_CAPITAL", "Narration mentions owner capital or drawings."],
    [debit, /\b(asset purchase|purchase of machinery|machinery purchase|purchase of equipment|equipment purchase|fixed asset)\b/, "ASSET_PURCHASE", "Narration mentions an asset purchase."],
    [true, /\b(own account transfer|own-account transfer|transfer between own accounts)\b/, "OWN_TRANSFER", "Narration mentions an own-account transfer."],
    [debit, /\b(bank charges|bank charge|service charges|service charge)\b/, "BANK_CHARGE", "Narration mentions a bank or service charge."],
    [credit, /\b(export proceeds|export receipt)\b/, "EXPORT_RECEIPT", "Narration mentions export proceeds."],
    [debit, /\b(customs duty|import duty)\b/, "IMPORT_CUSTOMS", "Narration mentions customs or import duty."],
    [true, /\b(refund|reversal)\b/, "REFUND", "Narration mentions a refund or reversal."],
  ];
  const matches = rules.filter(([, pattern]) => pattern.test(text));
  return matches.length === 1 && matches[0][0] ? { category: matches[0][2], reason: matches[0][3] } : null;
}

export type PraBankInvoice = { number: string; direction: string; total: string; linkedPaisa?: string; staleLinks?: boolean; party: string; date: string };
type BankLine = { id: string; date: string; description: string; debit: string; credit: string };
type Check = { repeated: boolean; invalid: boolean; candidates: PraBankInvoice[] };

function amount(raw: string): bigint | null {
  const valid = positiveCell(raw);
  if (valid === null) return null;
  if (!valid) return 0n;
  const [whole, fraction = ""] = raw.trim().replace(/,/g, "").split(".");
  if (whole.length > 18) return null;
  return BigInt(whole + fraction.padEnd(2, "0"));
}

/** Hints only. A matching reference and total never allocate a payment. */
export function checkPraBankRows(rows: readonly BankLine[], invoices: readonly PraBankInvoice[], includePartial = false) {
  const result = new Map<string, Check>();
  const first = new Map<string, Check>();
  const byAmount = new Map<string, PraBankInvoice[]>();
  const byReference = new Map<string, PraBankInvoice[]>();
  for (const invoice of invoices) {
    const total = amount(invoice.total);
    const ref = invoice.number.trim();
    if (!total || ref.length < 4 || !/[a-z0-9]/i.test(ref)) continue;
    if (includePartial && /^[a-z0-9_./-]+$/i.test(ref)) {
      const refKey = invoice.direction + ":" + ref.toLowerCase();
      const group = byReference.get(refKey) ?? [];
      group.push(invoice);
      byReference.set(refKey, group);
    }
    const key = invoice.direction + ":" + total;
    const list = byAmount.get(key) ?? [];
    list.push(invoice);
    byAmount.set(key, list);
  }
  for (const row of rows) {
    const debit = amount(row.debit), credit = amount(row.credit);
    const check: Check = { repeated: false, invalid: false, candidates: [] };
    result.set(row.id, check);
    if (debit === null || credit === null || Boolean(debit) === Boolean(credit)) {
      check.invalid = true;
      continue;
    }
    const text = row.description.toLowerCase().trim().replace(/\s+/g, " ");
    if (!text) continue;
    if (row.date.trim()) {
      const key = JSON.stringify([row.date.trim(), text, String(debit), String(credit)]);
      const prior = first.get(key);
      if (prior) prior.repeated = check.repeated = true;
      else first.set(key, check);
    }
    if (/\b(refund|reversal|reversed|cancelled|returned|chargeback|failed|declined|unsuccessful|not received|loan|own[- ]account transfer|bank charges?|capital injection)\b/.test(text)) continue;
    const pool = byAmount.get((debit ? "PURCHASE:" : "SALES:") + (debit || credit)) ?? [];
    const possible = [...pool];
    if (includePartial) {
      const direction = debit ? "PURCHASE:" : "SALES:";
      for (const token of new Set(text.match(/[a-z0-9_./-]+/g) ?? [])) {
        for (const invoice of byReference.get(direction + token) ?? []) {
          if ((debit || credit) < (amount(invoice.total) ?? 0n)) possible.push(invoice);
        }
      }
    }
    check.candidates = possible.filter(invoice => {
      const ref = invoice.number.toLowerCase().trim().replace(/\s+/g, " ");
      // Never accept a prefix of a longer invoice reference.
      if (/^\d+$/.test(ref) && !/\b(?:inv|invoice|bill|ref)\b/.test(text)) return false;
      const pos = text.indexOf(ref);
      const part = /[\p{L}\p{N}_./-]/u;
      return pos >= 0 && !part.test(text[pos - 1] ?? "") && !part.test(text[pos + ref.length] ?? "");
    });
  }
  return result;
}
