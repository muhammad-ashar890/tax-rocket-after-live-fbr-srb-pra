/** Manual source facts only. Nothing here establishes legal classification or tax. */
export type PraWorkpaperKind = "INVOICE" | "WITHHOLDING" | "PORTAL_EVENT" | "ANNEXURE_NOTE";
/** Which side of the invoice this record describes; set by the wizard step, never by a file. */
export type PraInvoiceDirection = "SALES" | "PURCHASE";
export type PraWorkpaperData = Record<string, string>;
export type PraWorkpaper = { id: string; kind: PraWorkpaperKind; data: PraWorkpaperData; evidenceId: string | null; revision: number; updatedAt: string };
type Field = { key: string; label: string; type?: "date" | "money" | "select"; options?: readonly { value: string; label: string }[]; required?: boolean; max?: number };

export const PRA_WORKPAPER_FIELDS: Record<PraWorkpaperKind, readonly Field[]> = {
  INVOICE: [
    { key: "direction", label: "Invoice direction", type: "select", required: true, options: [{ value: "SALES", label: "Sale / service provided" }, { value: "PURCHASE", label: "Purchase / service received" }] },
    { key: "number", label: "Invoice number", required: true, max: 100 },
    { key: "date", label: "Invoice date", type: "date", required: true },
    { key: "counterparty", label: "Other party name", max: 160 },
    { key: "counterpartyRegistration", label: "Other party registration number", max: 100 },
    { key: "description", label: "Service / goods description", max: 280 },
    { key: "serviceCode", label: "Service code from source (if known)", max: 80 },
    { key: "jurisdictionNote", label: "Punjab connection / jurisdiction notes", max: 280 },
    { key: "returnGroup", label: "Return grouping (your selection)", type: "select", options: [
      { value: "DOMESTIC", label: "Domestic transaction — review for return" },
      { value: "EXPORT_SERVICE", label: "Service export — review for return" },
      { value: "IMPORTED_GOODS", label: "Imported goods — review goods declaration" },
      { value: "OTHER", label: "Other / unsure — needs review" },
    ] },
    { key: "treatment", label: "Tax treatment as manually recorded", type: "select", options: [{ value: "UNDETERMINED", label: "Undetermined" }, { value: "TAXABLE", label: "Taxable — user recorded" }, { value: "ZERO_RATED", label: "Zero-rated — user recorded" }, { value: "EXEMPT", label: "Exempt — user recorded" }, { value: "TAX_FREE", label: "Tax-free — user recorded" }, { value: "OTHER", label: "Other — user recorded" }] },
    { key: "paymentMethod", label: "Payment method from source (if relevant)", max: 100 },
    { key: "supplierAtl", label: "Supplier ATL information (user recorded)", type: "select", options: [{ value: "UNKNOWN", label: "Unknown / not checked" }, { value: "REPORTED_ACTIVE", label: "Reported active" }, { value: "REPORTED_INACTIVE", label: "Reported inactive" }] },
    { key: "classificationSource", label: "Classification / input review source and notes", max: 500 },
    { key: "value", label: "Value before tax (PKR)", type: "money" },
    { key: "invoiceRate", label: "Invoice tax rate (%)", type: "money" },
    { key: "tax", label: "Tax shown on invoice (PKR)", type: "money" },
    { key: "total", label: "Total shown on invoice (PKR)", type: "money" },
    { key: "notes", label: "Source / review notes", max: 500 },
  ],
  WITHHOLDING: [
    { key: "invoiceNumber", label: "Related invoice number", required: true, max: 100 },
    { key: "certificateNumber", label: "Certificate or reference number", max: 100 },
    { key: "certificateDate", label: "Certificate date", type: "date" },
    { key: "agent", label: "Withholding agent / recipient", max: 160 },
    { key: "provider", label: "Service provider", max: 160 },
    { key: "taxShown", label: "Invoice tax shown (PKR)", type: "money" },
    { key: "withheld", label: "Withheld amount as reported (PKR)", type: "money" },
    { key: "verificationStatus", label: "Invoice verification (user recorded)", type: "select", options: [{ value: "UNKNOWN", label: "Unknown / not checked" }, { value: "REPORTED_VERIFIED", label: "Reported verified" }, { value: "REPORTED_REJECTED", label: "Reported rejected" }] },
    { key: "depositStatus", label: "Deposit evidence (user recorded)", type: "select", options: [{ value: "UNKNOWN", label: "Unknown / not checked" }, { value: "CLAIMED", label: "Reported but not evidenced" }, { value: "EVIDENCE_REVIEWED", label: "Evidence manually reviewed" }, { value: "NOT_DEPOSITED", label: "Reported not deposited" }] },
    { key: "depositReference", label: "Deposit / CPR reference (if available)", max: 100 },
    { key: "notes", label: "Source / review notes", max: 500 },
  ],
  ANNEXURE_NOTE: [
    { key: "annexureName", label: "Annexure name or identifier (as recorded)", required: true, max: 100 },
    { key: "reference", label: "Reference or source document number", max: 120 },
    { key: "status", label: "Status (user recorded)", type: "select", options: [
      { value: "UNKNOWN", label: "Unknown / not checked" },
      { value: "PREPARING", label: "Preparing" },
      { value: "REPORTED_SUBMITTED", label: "Reported submitted — not portal verified" },
    ] },
    { key: "notes", label: "Source and preparation notes", max: 500 },
  ],
  PORTAL_EVENT: [
    { key: "event", label: "Document or event type (user recorded)", type: "select", required: true, options: [
      { value: "RETURN_VERIFIED", label: "Return verification reported" },
      { value: "RETURN_SUBMISSION", label: "Return submission reported" },
      { value: "RETURN_ACK", label: "Return acknowledgement seen" },
      { value: "PSID", label: "PSID generated" },
      { value: "CPR", label: "Payment CPR seen" },
      { value: "REVISION", label: "Revision / approval reference" },
      { value: "OTHER", label: "Other document or event" },
    ] },
    { key: "date", label: "Event or document date", type: "date" },
    { key: "reference", label: "Reference / acknowledgement number", max: 120 },
    { key: "notes", label: "What was checked and source notes", max: 500 },
  ],
};

export function validatePraWorkpaper(kind: unknown, input: unknown): { ok: true; kind: PraWorkpaperKind; data: PraWorkpaperData } | { ok: false; error: string } {
  if (kind !== "INVOICE" && kind !== "WITHHOLDING" && kind !== "PORTAL_EVENT" && kind !== "ANNEXURE_NOTE") return { ok: false, error: "Choose a valid workpaper type." };
  if (!input || typeof input !== "object" || Array.isArray(input)) return { ok: false, error: "Enter valid workpaper fields." };
  const obj = input as Record<string, unknown>;
  const fields = PRA_WORKPAPER_FIELDS[kind];
  if (Object.keys(obj).some((key) => !fields.some((field) => field.key === key))) return { ok: false, error: "Unexpected workpaper field." };
  const data: PraWorkpaperData = {};
  for (const field of fields) {
    const raw = obj[field.key];
    if (raw != null && typeof raw !== "string") return { ok: false, error: `${field.label} must be text.` };
    const value = (raw as string | undefined ?? "").trim();
    if (value.length > (field.max ?? 100)) return { ok: false, error: `${field.label} is too long.` };
    if (!value && field.required) return { ok: false, error: `${field.label} is required.` };
    if (value && field.type === "select" && !field.options?.some((option) => option.value === value)) return { ok: false, error: `Choose a valid ${field.label.toLowerCase()}.` };
    if (value && field.type === "money" && !/^\d{1,15}(?:\.\d{1,2})?$/.test(value)) return { ok: false, error: `${field.label}: use a non-negative number with up to two decimal places, without commas.` };
    if (value && field.type === "date") {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return { ok: false, error: `${field.label} is invalid.` };
      const date = new Date(`${value}T00:00:00.000Z`);
      if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) return { ok: false, error: `${field.label} is invalid.` };
    }
    // Do not rewrite legacy rows merely because this optional field is new.
    if ((field.key !== "returnGroup" && field.key !== "invoiceRate") || value) data[field.key] = value;
  }
  if (kind === "INVOICE" && data.invoiceRate) {
    const [whole, fraction = ""] = data.invoiceRate.split(".");
    if (BigInt(whole) > 100n || (BigInt(whole) === 100n && Number(fraction || "0") > 0)) return { ok: false, error: "Invoice tax rate: enter a percentage from 0 to 100 with up to two decimal places." };
  }
  if (kind === "INVOICE" && ((data.direction === "SALES" && data.returnGroup === "IMPORTED_GOODS") || (data.direction === "PURCHASE" && data.returnGroup === "EXPORT_SERVICE"))) {
    return { ok: false, error: "Choose a return grouping that matches this sales or purchase step." };
  }
  return { ok: true, kind, data };
}
