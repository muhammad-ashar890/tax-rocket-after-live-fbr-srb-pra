import { restaurantPaymentTax } from "./delivery-tax.js";
import { withholding } from "./research-tables.json";

export function praWithholdingReview(data: Record<string,string>) {
  let rule = withholding.find(r => r.id === data.withholdingCase);
  if (!rule) return null;
  // Only unambiguous invoice-tax arithmetic is suggested. Never infer an applicable case.
  const rates: Record<string,number> = {"WH-03":80, "WH-04":20, "WH-05":100, "WH-08":0, "WH-09":0,
    "WH-10":0, "WH-11":0, "WH-13":100, "WH-15":100, "WH-24":100};
  let rate: number | undefined = rates[rule.id];
  let base = "invoice tax";
  if (["WH-02","WH-21"].includes(rule.id)) {
    rate = data.paymentDate >= "2026-07-03" ? 80 : undefined;
    rule = {...rule, condition:"Eligible public-sector agent paying an ATL company for non-advertising services. From 3 July 2026 use 80%. Earlier payments require review.", reference:"Gazette 167 of 2026, p.604, /823/26."};
  }
  if (rule.id === "WH-01" && data.rule5Confirmed === "yes") rate = 100;
  if (["WH-06","WH-07"].includes(rule.id)) {
    base = "gross service value";
    rate = /^\d{1,2}(?:\.\d{1,2})?$/.test(data.serviceRate || "") ? Number(data.serviceRate) : undefined;
  }
  if (["WH-12","WH-16"].includes(rule.id)) {
    const recipientRates: Record<string,number> = {specified:80, other:20, government:80};
    const begins = data.recipientClass === "government" ? "2026-07-03" : "2025-07-10";
    rate = data.paymentDate >= begins ? recipientRates[data.recipientClass] : undefined;
    rule = {...rule, condition: "Apply Rule 5A to a non-advertising invoice from an ATL company after confirming the recipient class. Use the actual invoice tax, including a reduced-rate invoice. For WH-12 confirm the insurer is outside Punjab and the risk is in Punjab.", reference:"Withholding Rules 3(2), 5A. Gazettes 109 and 167."};
  }
  if (rule.id === "WH-12" && data.insurerTreatment === "rule5") {
    rate = 100;
    rule = {...rule, condition:"Rule 5 comparison for a registered non-company insurer outside Punjab with a Punjab risk, after confirming applicability.", reference:"Withholding Rules 3(2) and 5."};
  }
  const assumed = ["WH-14","WH-22","WH-17","WH-18"].includes(rule.id);
  if (assumed && data.comparisonMode === "percentage" && /^\d{1,2}(?:\.\d{1,2})?$|^100(?:\.0{1,2})?$/.test(data.comparisonRate || "")) {
    rate = Number(data.comparisonRate);
  }
  if (assumed && data.comparisonMode === "amount" && /^\d{1,15}(?:\.\d{1,2})?$/.test(data.expectedWithholding || "")) {
    return {rule,rate:undefined,amount:data.expectedWithholding,base:"entered amount",assumed};
  }
  const tax = (base === "invoice tax" ? data.taxShown : data.grossServiceValue) || "";
  const amount = rate !== undefined && /^\d{1,15}(\.\d{1,2})?$/.test(tax)
    ? ledgerDisplay((ledgerMoney(tax)*BigInt(Math.round(rate*100))+5000n)/10000n).replaceAll(",","") : "";
  return {rule,rate,amount,base,assumed};
}

/** Manual source facts only. Nothing here establishes legal classification or tax. */
export type PraWorkpaperKind = "INVOICE" | "WITHHOLDING" | "PORTAL_EVENT" | "ANNEXURE_NOTE";
/** Which side of the invoice this record describes; set by the wizard step, never by a file. */
export type PraInvoiceDirection = "SALES" | "PURCHASE";
export type PraWorkpaperData = Record<string, string>;
export type PraWorkpaper = { id: string; kind: PraWorkpaperKind; data: PraWorkpaperData; evidenceId: string | null; revision: number; updatedAt: string };
export type PraLedger = "digital" | "carry" | "charge";
type Field = { key: string; label: string; type?: "date" | "money" | "select"; options?: readonly { value: string; label: string }[]; required?: boolean; max?: number; ledger?: PraLedger };

export const PRA_LOCATION_FIELDS = ["supplyOrigin", "serviceUse", "punjabResident"];
const places = [{value:"punjab", label:"Punjab"}, {value:"province", label:"Elsewhere in Pakistan"}, {value:"foreign", label:"Outside Pakistan"}];
export const PRA_PURCHASE_CHECKS = ["franchiseService","utilityReview", "bankReview", "supplierDeposit"];
export const PRA_WORKPAPER_FIELDS: Record<PraWorkpaperKind, readonly Field[]> = {
  INVOICE: [
    { key: "direction", label: "Invoice direction", type: "select", required: true, options: [{ value: "SALES", label: "Sale / service provided" }, { value: "PURCHASE", label: "Purchase / service received" }] },
    { key: "number", label: "Invoice number", required: true, max: 100 },
    { key: "date", label: "Invoice date", type: "date", required: true },
    { key: "counterparty", label: "Other party name", max: 160 },
    { key: "counterpartyRegistration", label: "Other party registration number", max: 100 },
    { key: "description", label: "Service / goods description", max: 280 },
    { key: "serviceCode", label: "Service code from source (if known)", max: 80 },
    { key: "supplyOrigin", label: "Supplying establishment", type: "select", options: places },
    { key: "serviceUse", label: "Place of use or termination", type: "select", options: places },
    { key: "punjabResident", label: "Punjab resident recipient?", type: "select", options: [{ value: "yes", label: "Yes" }, { value: "no", label: "No" }] },
    { key: "jurisdictionNote", label: "Punjab connection / jurisdiction notes", max: 280 },
    { key: "returnGroup", label: "Return grouping (your selection)", type: "select", options: [
      { value: "DOMESTIC", label: "Domestic transaction — review for return" },
      { value: "EXPORT_SERVICE", label: "Service export — review for return" },
      { value: "IMPORTED_GOODS", label: "Imported goods — review goods declaration" },
      { value: "OTHER", label: "Other / unsure — needs review" },
    ] },
    { key: "treatment", label: "Tax treatment as manually recorded", type: "select", options: [{ value: "UNDETERMINED", label: "Undetermined" }, { value: "TAXABLE", label: "Taxable — user recorded" }, { value: "ZERO_RATED", label: "Zero-rated — user recorded" }, { value: "EXEMPT", label: "Exempt — user recorded" }, { value: "TAX_FREE", label: "Tax-free — user recorded" }, { value: "OTHER", label: "Other — user recorded" }] },
    { key:"franchiseService", label:"Franchise service", type:"select", options:[{value:"yes",label:"Franchise under review"}] },
    { key: "utilityReview", label: "Utility bill review", type: "select", options: [
      { value: "OTHER", label: "Not a utility payment" },
      { value: "SUPPORTED", label: "Utility bill with registered premises or consumption evidence" },
      { value: "MISSING", label: "Utility bill without supporting evidence" },
    ] },
    { key: "bankReview", label: "Banking channel evidence", type: "select", options: [
      { value: "REVIEWED", label: "Reviewed payment trail for this invoice" },
      { value: "MISSING", label: "Cash or missing banking evidence" },
    ] },
    { key: "supplierDeposit", label: "Supplier tax deposit", type: "select", options: [
      { value: "REVIEWED", label: "Evidence manually reviewed" },
      { value: "MISSING", label: "Missing evidence" },
      { value: "UNPAID", label: "Reported unpaid" },
    ] },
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
    { key: "withholdingCase", label: "Withholding scenario (reviewed manually)", type: "select",
      options: withholding.map(r => ({value:r.id,label:r.id + " / " + r.scenario})) },
    { key:"insurerTreatment", label:"WH-12 insurer treatment", type:"select", options:[{value:"rule5",label:"Rule 5 applies: registered non-company insurer outside Punjab, risk in Punjab"},{value:"company",label:"ATL company insurer under Rule 5A"}] },
    { key:"comparisonMode", label:"Withholding comparison method", type:"select", options:[{value:"percentage",label:"Percentage of recorded invoice tax"},{value:"amount",label:"Enter expected withholding amount"}] },
    { key:"comparisonRate", label:"Percentage of invoice tax", max:6 },
    { key:"recipientClass", label:"Confirmed ATL company supplier and recipient class", type:"select", options:[
      {value:"specified",label:"Telecom, bank or insurance company"}, {value:"other",label:"Other company"}, {value:"government",label:"Government agent covered by /823"}] },
    { key:"failureDate", label:"Date agent failed to withhold or deposit", type:"date" },
    { key:"providerPaidDate", label:"Date provider paid the full tax (if evidenced)", type:"date" },
    { key:"providerPaymentRef", label:"Provider payment evidence reference", max:100 },
    { key:"claimDueDate", label:"Prescribed claim-period due date (PRA) or 15th after FBR claim period", type:"date" },
    { key:"defaultPrincipal", label:"Tax the agent failed to deposit (PKR)", type:"money" },
    { key:"agentAnnualRate", label:"Reviewed annual surcharge rate (%) including statutory increment", type:"money" },
    { key:"agentClass", label:"Withholding agent registration", type:"select", options:[
      {value:"pra",label:"PRA registered"}, {value:"fbr",label:"FBR registered"}, {value:"other",label:"Other agent"}] },
    { key:"agentInvoiceDate", label:"Date of invoice", type:"date" },
    { key: "paymentDate", label: "Withholding payment date", type: "date" },
    { key: "rule5Confirmed", label: "Rule 5 applies after checking service exclusions and active-company status", type: "select", options: [{value:"yes",label:"Confirmed"}] },
    { key: "grossServiceValue", label: "Gross service value (PKR)", type: "money" },
    { key: "serviceRate", label: "Applicable service rate (%)", max: 5 },
    { key: "expectedWithholding", label: "Expected withholding after review (PKR)", type: "money" },
    { key: "certificateTax", label: "Certificate amount for this invoice (PKR)", type: "money" },
    { key: "depositAmount", label: "Deposit allocated to this invoice (PKR)", type: "money" },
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
    { key: "ledger", label: "Record type", type: "select", options: [{ value: "digital", label: "Digital settlement" }, { value: "carry", label: "Carry-forward" }, { value: "charge", label: "Penalty or surcharge" }] },
    { ledger: "charge", key: "chargeType", label: "Charge type", type: "select", required: true, options: [
      {value:"filing",label:"Late filing penalty"}, {value:"payment",label:"Late payment penalty"}, {value:"surcharge",label:"Default surcharge"}
    ] },
    { ledger: "charge", key: "chargeAmount", label: "Reviewed charge (PKR)", type: "money", required: true },
    { ledger: "charge", key: "dueDate", label: "Confirmed due date", type: "date", required: true },
    { ledger: "charge", key: "actualDate", label: "Filing or payment date", type: "date", required: true },
    { ledger: "charge", key: "principal", label: "Tax due before penalties (PKR)", type: "money" },
    { ledger: "charge", key: "annualRate", label: "Annual inter-bank rate (%)", type: "money" },
    { ledger: "digital", key: "settlementDate", label: "Settlement date", type: "date", required: true },
    { ledger: "digital", key: "agent", label: "Collecting bank or agent", required: true, max: 160 },
    { ledger:"digital", key:"deliveryPaymentDate", label:"Restaurant payment date", type:"date" },
    { ledger:"digital", key:"deliveryValue", label:"Restaurant taxable value excluding tax (PKR)", type:"money" },
    { ledger:"digital", key:"deliveryMethod", label:"Restaurant payment method", type:"select", options:[{value:"digital",label:"Debit or credit card, wallet or QR"},{value:"other",label:"Other payment method"}] },
    { ledger: "digital", key: "grossPaid", label: "Gross payment including tax (PKR)", type: "money", required: true },
    { ledger: "digital", key: "taxShown", label: "Tax included in payment (PKR)", type: "money", required: true },
    { ledger: "digital", key: "collectionCase", label: "Reviewed collection case", type: "select", options: [
      { value:"delivery1313", label:"Food delivery platform collecting restaurant tax under /1313 (100% of invoice tax)" },
      { value: "full", label: "Listed service excluding serial 13 (100% of tax)" },
      { value: "clubs", label: "Serial 13 membership services (50% of tax)" },
    ] },
    { ledger: "digital", key: "collected", label: "Actual tax retained (PKR)", type: "money", required: true },
    { ledger: "digital", key: "fees", label: "Fees and other deductions (PKR, enter 0 if none)", type: "money", required: true },
    { ledger: "digital", key: "bankNet", label: "Net bank receipt (PKR)", type: "money", required: true },
    { ledger: "digital", key: "certificateNumber", label: "Monthly certificate number" },
    { ledger: "digital", key: "certificateTax", label: "Certificate share for this settlement (PKR)", type: "money" },
    { ledger: "digital", key: "depositReference", label: "Treasury deposit reference" },
    { ledger: "digital", key: "depositAmount", label: "Deposit share for this settlement (PKR)", type: "money" },
    { ledger: "carry", key: "track", label: "Balance category", type: "select", required: true, options: [
      { value: "unused", label: "Unused ordinary input" }, { value: "missed", label: "Missed claim under review" },
      { value: "capital", label: "Matured capital instalment" }, { value: "withheld", label: "Unapplied withholding" },
    ] },
    { ledger:"carry", key:"capitalEvent", label:"Capital treatment under review", type:"select", options:[
      {value:"unused",label:"Unused matured instalment"}, {value:"disposal",label:"Disposal or loss"}, {value:"transition",label:"Pre-amendment asset"}, {value:"rule5",label:"General fixed asset under Rule 5"}] },
    { ledger: "carry", key: "originMonth", label: "Origin period (YYYY-MM)", required: true, max: 7 },
    { ledger: "carry", key: "opening", label: "Opening balance (PKR)", type: "money", required: true },
    { ledger: "carry", key: "added", label: "Added this month (PKR)", type: "money", required: true },
    { ledger: "carry", key: "used", label: "Used this month (PKR)", type: "money", required: true },
    { ledger: "carry", key: "removed", label: "Reversed or removed (PKR)", type: "money", required: true },
    { ledger: "carry", key: "reviewDate", label: "Next review date", type: "date" },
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
  const fields = PRA_WORKPAPER_FIELDS[kind].filter(f => !f.ledger || f.ledger === obj.ledger);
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
    if (field.key === "comparisonRate" && value && !/^(?:\d{1,2}(?:\.\d{1,2})?|100(?:\.0{1,2})?)$/.test(value)) return {ok:false,error:"Enter an assumed percentage from 0 to 100."};
    if (field.key === "serviceRate" && value && !/^\d{1,2}(?:\.\d{1,2})?$/.test(value)) return {ok:false,error:"Enter a valid percentage with up to two decimal places."};
    if (value && field.type === "date") {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return { ok: false, error: `${field.label} is invalid.` };
      const date = new Date(`${value}T00:00:00.000Z`);
      if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) return { ok: false, error: `${field.label} is invalid.` };
    }
    if (kind === "INVOICE" && PRA_PURCHASE_CHECKS.includes(field.key)) {
      if (!value) continue;
      if (data.direction !== "PURCHASE") return { ok: false, error: "Supplier checks apply to purchases only." };
    }
    // Do not rewrite legacy rows merely because this optional field is new.
    if (![...PRA_LOCATION_FIELDS, "returnGroup", "invoiceRate", "ledger","capitalEvent","deliveryMethod","deliveryValue","deliveryPaymentDate","comparisonRate","comparisonMode","insurerTreatment", "claimDueDate","defaultPrincipal","agentAnnualRate","recipientClass","failureDate","providerPaidDate","providerPaymentRef","agentClass","agentInvoiceDate","paymentDate", "grossServiceValue", "serviceRate", "rule5Confirmed", "withholdingCase", "expectedWithholding", "certificateTax", "depositAmount"].includes(field.key) || value) data[field.key] = value;
  }
  if (data.ledger && obj.ledger !== data.ledger) return { ok: false, error: "Invalid ledger type." };
  if (data.ledger === "charge" && (!data.notes || data.actualDate <= data.dueDate))
    return {ok:false,error:"Enter the review basis in notes and an actual date after the due date."};
  if (data.ledger === "carry") {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(data.originMonth)) return { ok: false, error: "Enter origin period as YYYY-MM." };
    if (ledgerBalance(data) < 0n) return { ok: false, error: "Usage and reversals exceed available balance." };
  }
  if (data.ledger === "digital" && ledgerMoney(data.taxShown) > ledgerMoney(data.grossPaid))
    return { ok: false, error: "Included tax cannot exceed gross payment." };
  if (kind === "INVOICE" && data.invoiceRate) {
    const [whole, fraction = ""] = data.invoiceRate.split(".");
    if (BigInt(whole) > 100n || (BigInt(whole) === 100n && Number(fraction || "0") > 0)) return { ok: false, error: "Invoice tax rate: enter a percentage from 0 to 100 with up to two decimal places." };
  }
  if (kind === "INVOICE" && ((data.direction === "SALES" && data.returnGroup === "IMPORTED_GOODS") || (data.direction === "PURCHASE" && data.returnGroup === "EXPORT_SERVICE"))) {
    return { ok: false, error: "Choose a return grouping that matches this sales or purchase step." };
  }
  return { ok: true, kind, data };
}

// Structured local annexure records. Reconciliation never posts credits to the return.
export function ledgerMoney(value: string) {
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
}

function ledgerBalance(d: PraWorkpaperData) {
  return ledgerMoney(d.opening) + ledgerMoney(d.added) - ledgerMoney(d.used) - ledgerMoney(d.removed);
}

function ledgerDisplay(value: bigint) {
  const magnitude = value < 0n ? -value : value;
  return (value < 0n ? "-" : "") + (magnitude / 100n).toLocaleString("en-US") + "." + String(magnitude % 100n).padStart(2, "0");
}

export function praLedgerReview(kind: PraWorkpaperKind, d: PraWorkpaperData): string[] {
  const valid = (v: string) => /^\d{1,15}(\.\d{1,2})?$/.test(v || "");
  if (d.ledger === "carry") {
    if (![d.opening,d.added,d.used,d.removed].every(valid)) return ["Enter all four amounts, including zeros."];
    const balance = ledgerBalance(d);
    const lines = [balance < 0n ? "Usage and reversals exceed available balance." : "Closing balance PKR " + ledgerDisplay(balance)];
    if (d.track === "capital" && d.capitalEvent) lines.push("Capital treatment (" + d.capitalEvent + "): deferred PKR " + ledgerDisplay(balance) + ", used PKR " + ledgerDisplay(ledgerMoney(d.used)) + ", removed PKR " + ledgerDisplay(ledgerMoney(d.removed)) + ". Record the reasoning in notes.");
    if (d.track === "missed") lines.push("Review the claim window and Commissioner intimation separately.");
    if (d.track === "unused") lines.push("Check audit confirmation for unused input. No automatic expiry applied.");
    if (d.reviewDate) lines.push("Review on " + d.reviewDate);
    return lines;
  }
  const digital = d.ledger === "digital";
  if (kind === "INVOICE" && d.direction === "PURCHASE" && d.franchiseService === "yes") {
    if (d.date >= "2026-06-08" && d.supplyOrigin === "foreign" && d.serviceUse === "punjab")
      return ["Foreign franchise received in Punjab. Review input eligibility under the Rule 6 proviso (/690, Gazette 125). Record supporting evidence before including input."];
    return ["Check the franchise invoice date, foreign origin and receipt or use in Punjab before applying the Rule 6 proviso."];
  }
  if (!digital && kind !== "WITHHOLDING") return [];
  const lines: string[] = [];
  if (d.withholdingCase === "WH-20") {
    if (d.failureDate && d.providerPaidDate && d.providerPaidDate >= d.failureDate && d.providerPaymentRef) {
      const days = (Date.parse(d.providerPaidDate) - Date.parse(d.failureDate)) / 86400000;
      if (valid(d.defaultPrincipal) && valid(d.agentAnnualRate) && Number.isFinite(days)) {
        const numerator = ledgerMoney(d.defaultPrincipal) * ledgerMoney(d.agentAnnualRate) * BigInt(days);
        lines.push("Estimated surcharge PKR " + ledgerDisplay((numerator + 1825000n) / 3650000n) + " using the entered annual rate and elapsed days on a 365-day basis.");
      }
      lines.push("Full provider payment evidenced. Tax principal remaining for recovery from agent: PKR 0.00. Review section 49 surcharge from " + d.failureDate + " to " + d.providerPaidDate + " (" + days + " elapsed days). Rule 14(2).");
    } else if (valid(d.defaultPrincipal) && !d.providerPaidDate && !d.providerPaymentRef) lines.push("Recorded unpaid tax principal PKR " + ledgerDisplay(ledgerMoney(d.defaultPrincipal)) + ". Review default surcharge separately.");
    else lines.push("Agent liable for unpaid tax under Rule 14. To account for full payment by the provider, record failure date, payment date and payment reference.");
  }
  if (d.withholdingCase === "WH-19") {
    if (d.agentClass === "pra") lines.push("PRA-registered agent: attach PST-04 with the return under Rule 9.");
    else lines.push("For a withholding-only agent, the Form A statement serves as the return under section 35(1A). Check the deposit channel under Rule 8(2).");
    if (["pra","fbr"].includes(d.agentClass) && d.agentInvoiceDate && d.paymentDate && d.claimDueDate) {
      const invoice = new Date(d.agentInvoiceDate);
      if (Number.isFinite(invoice.getTime())) {
        const lastDay = new Date(Date.UTC(invoice.getUTCFullYear(),invoice.getUTCMonth()+5,0)).getUTCDate();
        const limit = new Date(Date.UTC(invoice.getUTCFullYear(),invoice.getUTCMonth()+4,Math.min(lastDay,invoice.getUTCDate()))).toISOString().slice(0,10);
        lines.push("Deposit due " + [d.claimDueDate,d.paymentDate,limit].sort()[0] + " under Rule 8(2).");
      }
    }
    if (d.agentClass === "other" && d.agentInvoiceDate && d.paymentDate) {
      const date = new Date(d.agentInvoiceDate);
      if (Number.isFinite(date.getTime())) {
        const limit = new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+2,15)).toISOString().slice(0,10);
        lines.push("Deposit due " + (limit < d.paymentDate ? limit : d.paymentDate));
      }
    }
  }
  if (digital && d.collectionCase && d.settlementDate >= (d.collectionCase === "delivery1313" ? "2026-02-19" : "2026-07-28")) {
    const settlement = new Date(d.settlementDate);
    if (Number.isFinite(settlement.getTime())) {
      const due = new Date(Date.UTC(settlement.getUTCFullYear(),settlement.getUTCMonth()+1,10)).toISOString().slice(0,10);
      lines.push("Agent deposit and statement due " + due + ". Match this settlement to the monthly certificate.");
    }
  }
  if (digital && d.collectionCase === "delivery1313") {
    const comparison = restaurantPaymentTax(d);
    if (comparison.error) lines.push(comparison.error);
    else {
      lines.push("Restaurant tax at " + comparison.rate + "%: PKR " + ledgerDisplay(comparison.tax));
      if (valid(d.taxShown) && comparison.tax !== ledgerMoney(d.taxShown)) lines.push("Recorded invoice tax differs from the payment-date calculation.");
    }
  }
  const actual = digital ? d.collected : d.withheld;
  const compare = (name: string, value: string, expected: bigint) => {
    if (!valid(value)) return;
    const delta = ledgerMoney(value) - expected;
    lines.push(name + (delta === 0n ? " matches." : " difference PKR " + ledgerDisplay(delta)));
  };
  if (digital && [d.grossPaid,d.collected,d.fees].every(valid)) {
    const net = ledgerMoney(d.grossPaid) - ledgerMoney(d.collected) - ledgerMoney(d.fees);
    lines.push("Expected bank receipt PKR " + ledgerDisplay(net));
    compare("Bank receipt", d.bankNet, net);
    const firstDate = d.collectionCase === "delivery1313" ? "2026-02-19" : "2026-07-28";
    if (d.collectionCase && d.settlementDate < firstDate) lines.push("Review the settlement date before applying the selected collection notification.");
    if (d.settlementDate >= firstDate && valid(d.taxShown) && d.collectionCase) {
      const tax = ledgerMoney(d.taxShown);
      const share = d.collectionCase === "clubs" ? (tax + 1n) / 2n : tax;
      lines.push("Expected collection PKR " + ledgerDisplay(share));
      compare("Collection", actual, share);
    }
  }
  if (!digital) {
    const suggested = praWithholdingReview(d)?.amount;
    const expected = d.expectedWithholding || suggested;
    if (expected && valid(expected)) compare("Withholding", actual, ledgerMoney(expected));
    if (suggested && valid(d.expectedWithholding)) compare("Manual expectation versus scenario",d.expectedWithholding,ledgerMoney(suggested));
  }
  if (valid(actual)) {
    if (!d.certificateNumber || !valid(d.certificateTax)) lines.push(d.withholdingCase === "WH-23" ? "Form B is optional. Check deduction and deposit evidence." : "Certificate details incomplete.");
    if (!d.depositReference || !valid(d.depositAmount)) lines.push("Deposit details incomplete.");
    compare("Certificate", d.certificateTax, ledgerMoney(actual));
    compare("Deposit", d.depositAmount, ledgerMoney(actual));
    if (valid(d.taxShown) && ledgerMoney(actual) > ledgerMoney(d.taxShown)) lines.push("Amount exceeds invoice tax.");
    if (d.verificationStatus === "REPORTED_REJECTED" || d.depositStatus === "NOT_DEPOSITED") lines.push("Review rejection or non-deposit before using any credit.");
  }
  return lines;
}

export function praLedgerTotals(items: PraWorkpaper[]): string[] {
  const totals = new Map<string,bigint>();
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  function add(label: string, value: bigint) { totals.set(label, (totals.get(label) ?? 0n) + value); }
  for (const {kind, data: d} of items) {
    if (kind !== "ANNEXURE_NOTE" || !d.ledger) continue;
    const key = JSON.stringify([d.ledger, d.agent, d.chargeType, d.originMonth, d.track, d.annexureName]).toLowerCase();
    if (seen.has(key)) duplicates.add(d.annexureName);
    seen.add(key);
    if (d.ledger === "charge") {
      add("Reviewed charges", ledgerMoney(d.chargeAmount));
    } else if (d.ledger === "carry") {
      const track = PRA_WORKPAPER_FIELDS.ANNEXURE_NOTE.find(f => f.key === "track")?.options?.find(t => t.value === d.track);
      add((track?.label || d.track) + " closing balance", ledgerBalance(d));
    } else {
      add("Tax retained", ledgerMoney(d.collected));
      add("Bank receipts", ledgerMoney(d.bankNet));
      add("Bank difference", ledgerMoney(d.bankNet) + ledgerMoney(d.collected) + ledgerMoney(d.fees) - ledgerMoney(d.grossPaid));
    }
  }
  if (duplicates.size) return ["Check duplicate references before totalling: " + [...duplicates].join(", ")];
  return Array.from(totals, ([name, amount]) => name + ": PKR " + ledgerDisplay(amount));
}

export function praOpeningBalance(d: PraWorkpaperData) {
  const amount = ledgerBalance(d);
  return amount > 0n ? ledgerDisplay(amount).replaceAll(",", "") : "";
}

export function praCarryKey(d: PraWorkpaperData) {
  return JSON.stringify([d.track, d.originMonth, d.annexureName.trim().toLowerCase().replace(/\s+/g, " ")]);
}
