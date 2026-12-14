/**
 * Maps the existing PRA evidence extraction suggestions onto the **invoice
 * workpaper** fields of one direction, for review before anything is applied.
 *
 * Nothing here decides tax treatment, service classification, eligibility or an
 * amount owed: it only copies text the model said it could read, normalises the
 * format so the ordinary workpaper validator can judge it, and sorts every
 * suggestion into one of three visible buckets so no extracted value is ever
 * dropped silently:
 *
 *  - `applicable`    — can be stored in this direction's invoice form;
 *  - `needsManual`   — was read, but not in a form the validator accepts, so the
 *                      user must re-enter it by hand (the printed text is shown);
 *  - `notApplicable` — belongs to another PRA record (withholding, portal
 *                      evidence) or to the other party on this direction.
 */

import type { PraEvidenceExtraction, PraEvidenceExtractionField } from "./evidence-extract";
import { PRA_WORKPAPER_FIELDS, type PraInvoiceDirection, type PraWorkpaperData } from "./workpapers";

export type { PraInvoiceDirection };

export type PraSuggestedInvoiceValue = {
  /** The extraction field key, for stable React keys. */
  sourceKey: string;
  label: string;
  /** The value as the model read it, before normalisation. */
  printed: string;
  /** The value that would be stored, already normalised. */
  value: string;
  /** The invoice workpaper field it would fill. */
  fieldKey: string;
  fieldLabel: string;
  confidence: number | null;
  reason: string;
};

export type PraUnmappedSuggestion = {
  sourceKey: string;
  label: string;
  printed: string;
  confidence: number | null;
  reason: string;
  /** Where this fact belongs instead, so the user does not lose it. */
  destination: string;
};

export type PraInvoiceSuggestionReview = {
  documentType: string;
  notice: string;
  applicable: PraSuggestedInvoiceValue[];
  needsManual: PraUnmappedSuggestion[];
  notApplicable: PraUnmappedSuggestion[];
  /** Direction mismatch and other read-only cautions. Never blocks the user. */
  cautions: string[];
};

const INVOICE_FIELDS = PRA_WORKPAPER_FIELDS.INVOICE;

function fieldOf(key: string) {
  return INVOICE_FIELDS.find((field) => field.key === key);
}

/** Extracted money arrives "as printed": strip currency words and separators only. */
export function normaliseSuggestedMoney(printed: string): string | null {
  const text = printed.trim();
  if (!text) return null;
  const stripped = text
    .replace(/^(pkr|rs\.?|rupees?)\s*/i, "")
    .replace(/[\s,]/g, "")
    .replace(/(pkr|rs\.?)$/i, "");
  return /^\d{1,15}(?:\.\d{1,2})?$/.test(stripped) ? stripped : null;
}

/** Extracted dates are accepted only when they unambiguously become YYYY-MM-DD. */
export function normaliseSuggestedDate(printed: string): string | null {
  const text = printed.trim();
  if (!text) return null;
  const candidates: string[] = [];
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) candidates.push(text);
  const isoPrefix = text.match(/^(\d{4}-\d{2}-\d{2})T/);
  if (isoPrefix) candidates.push(isoPrefix[1]);
  const dmy = text.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (dmy) candidates.push(`${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`);
  const mdy = text.match(/^([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})$/);
  if (mdy) {
    const months: Record<string, string> = { january: "01", february: "02", march: "03", april: "04", may: "05", june: "06", july: "07", august: "08", september: "09", october: "10", november: "11", december: "12" };
    const month = months[mdy[1].toLowerCase()];
    if (month) candidates.push(`${mdy[3]}-${month}-${mdy[2].padStart(2, "0")}`);
  }
  for (const candidate of candidates) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(candidate)) continue;
    const date = new Date(`${candidate}T00:00:00.000Z`);
    if (Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === candidate) return candidate;
  }
  return null;
}

/** Extracted plain text is accepted only when it fits the stored field unchanged. */
function normaliseSuggestedText(printed: string, fieldKey: string): string | null {
  const field = fieldOf(fieldKey);
  const text = printed.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, " ").trim();
  if (!text || !field) return null;
  if (text.length > (field.max ?? 100)) return null;
  return text;
}

const WITHHOLDING_DESTINATION = "Withholding workpaper — “Bank verification & evidence” step";
const PORTAL_DESTINATION = "Portal evidence workpaper — “Bank verification & evidence” step";
const NOT_AN_INVOICE_FIELD = "Not an invoice workpaper field; add it to “Source / review notes” yourself if it matters";

/** Where each extracted key belongs when it is not this direction's invoice field. */
const OTHER_DESTINATIONS: Record<string, string> = {
  quantity: NOT_AN_INVOICE_FIELD,
  unit_price: NOT_AN_INVOICE_FIELD,
  currency_shown: NOT_AN_INVOICE_FIELD,
  withholding_amount_shown: WITHHOLDING_DESTINATION,
  withholding_section_shown: WITHHOLDING_DESTINATION,
  certificate_number: WITHHOLDING_DESTINATION,
  payer_name: WITHHOLDING_DESTINATION,
  payee_name: WITHHOLDING_DESTINATION,
  tax_period_shown: PORTAL_DESTINATION,
  psid_shown: PORTAL_DESTINATION,
  cpr_shown: PORTAL_DESTINATION,
  payment_date_shown: PORTAL_DESTINATION,
  payment_amount_shown: PORTAL_DESTINATION,
  refund_amount_shown: "Refund or correction evidence — “Bank verification & evidence” step",
  reference_number: PORTAL_DESTINATION,
};

/**
 * The extraction keys that can fill an invoice field, in the order they should
 * be offered. Only the first present key per target field is used, so a document
 * number never overwrites a printed invoice number.
 */
function applicableTargets(direction: PraInvoiceDirection): { sourceKey: string; fieldKey: string }[] {
  const party = direction === "SALES"
    ? [{ sourceKey: "buyer_name", fieldKey: "counterparty" }, { sourceKey: "buyer_registration_number", fieldKey: "counterpartyRegistration" }]
    : [{ sourceKey: "seller_name", fieldKey: "counterparty" }, { sourceKey: "seller_registration_number", fieldKey: "counterpartyRegistration" }];
  return [
    { sourceKey: "invoice_number", fieldKey: "number" },
    { sourceKey: "document_number", fieldKey: "number" },
    { sourceKey: "invoice_date", fieldKey: "date" },
    { sourceKey: "document_date", fieldKey: "date" },
    ...party,
    { sourceKey: "service_description", fieldKey: "description" },
    { sourceKey: "amount_before_tax", fieldKey: "value" },
    { sourceKey: "sales_tax_shown", fieldKey: "tax" },
    { sourceKey: "total_shown", fieldKey: "total" },
  ];
}

/** The party keys that belong to the *other* side of this direction's invoice. */
function otherPartyKeys(direction: PraInvoiceDirection): Record<string, string> {
  return direction === "SALES"
    ? { seller_name: "This is the seller's detail — on the sales step the other party is the buyer", seller_registration_number: "This is the seller's registration number — on the sales step the other party is the buyer" }
    : { buyer_name: "This is the buyer's detail — on the purchase step the other party is the seller", buyer_registration_number: "This is the buyer's registration number — on the purchase step the other party is the seller" };
}

const SALES_TYPES = new Set(["sales_invoice"]);
const PURCHASE_TYPES = new Set(["purchase_invoice"]);

export function reviewPraInvoiceSuggestions(extraction: PraEvidenceExtraction, direction: PraInvoiceDirection): PraInvoiceSuggestionReview {
  const byKey = new Map<string, PraEvidenceExtractionField>(extraction.fields.map((field) => [field.key, field]));
  const applicable: PraSuggestedInvoiceValue[] = [];
  const needsManual: PraUnmappedSuggestion[] = [];
  const notApplicable: PraUnmappedSuggestion[] = [];
  const cautions: string[] = [];
  const usedTargets = new Set<string>();
  const consumed = new Set<string>();

  if (direction === "SALES" && PURCHASE_TYPES.has(extraction.documentType)) {
    cautions.push("The document was read as a purchase invoice, but you are on the Sales invoices step. Check which side of the transaction this is before saving.");
  }
  if (direction === "PURCHASE" && SALES_TYPES.has(extraction.documentType)) {
    cautions.push("The document was read as a sales invoice, but you are on the Purchase invoices step. Check which side of the transaction this is before saving.");
  }

  for (const target of applicableTargets(direction)) {
    const field = byKey.get(target.sourceKey);
    if (!field || usedTargets.has(target.fieldKey)) continue;
    consumed.add(target.sourceKey);
    const fieldDef = fieldOf(target.fieldKey);
    if (!fieldDef) continue;
    let value: string | null = null;
    if (fieldDef.type === "money") value = normaliseSuggestedMoney(field.value);
    else if (fieldDef.type === "date") value = normaliseSuggestedDate(field.value);
    else value = normaliseSuggestedText(field.value, target.fieldKey);
    if (value === null) {
      needsManual.push({ sourceKey: target.sourceKey, label: field.label, printed: field.value, confidence: field.confidence, reason: field.reason, destination: `Could not be stored in “${fieldDef.label}” as read — re-enter it in the form yourself` });
      continue;
    }
    usedTargets.add(target.fieldKey);
    applicable.push({ sourceKey: target.sourceKey, label: field.label, value, printed: field.value, fieldKey: target.fieldKey, fieldLabel: fieldDef.label, confidence: field.confidence, reason: field.reason });
  }

  const otherParty = otherPartyKeys(direction);
  for (const field of extraction.fields) {
    if (consumed.has(field.key)) continue;
    if (otherParty[field.key]) {
      notApplicable.push({ sourceKey: field.key, label: field.label, printed: field.value, confidence: field.confidence, reason: field.reason, destination: otherParty[field.key] });
      continue;
    }
    const destination = OTHER_DESTINATIONS[field.key];
    if (destination) {
      notApplicable.push({ sourceKey: field.key, label: field.label, printed: field.value, confidence: field.confidence, reason: field.reason, destination });
      continue;
    }
    needsManual.push({ sourceKey: field.key, label: field.label, printed: field.value, confidence: field.confidence, reason: field.reason, destination: NOT_AN_INVOICE_FIELD });
  }

  return { documentType: extraction.documentType, notice: extraction.notice, applicable, needsManual, notApplicable, cautions };
}

/**
 * Builds the patch for the suggestions the user ticked. Only ticked keys are
 * included, and `overwrites` lists the target fields that already hold a
 * different value so the caller can ask before replacing anything.
 */
export function buildPraSuggestionPatch(
  review: PraInvoiceSuggestionReview,
  selectedSourceKeys: readonly string[],
  current: PraWorkpaperData,
): { patch: PraWorkpaperData; overwrites: { fieldLabel: string; from: string; to: string }[] } {
  const selected = new Set(selectedSourceKeys);
  const patch: PraWorkpaperData = {};
  const overwrites: { fieldLabel: string; from: string; to: string }[] = [];
  for (const suggestion of review.applicable) {
    if (!selected.has(suggestion.sourceKey)) continue;
    const existing = (current[suggestion.fieldKey] ?? "").trim();
    if (existing && existing !== suggestion.value) overwrites.push({ fieldLabel: suggestion.fieldLabel, from: existing, to: suggestion.value });
    patch[suggestion.fieldKey] = suggestion.value;
  }
  return { patch, overwrites };
}
