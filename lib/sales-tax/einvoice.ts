/**
 * S.R.O. 709(I)/2025 & STGO 01/2026: FBR Digital Invoicing (PRAL JSON)
 * import, IRN extraction, and 72-hour cancellation/edit window helper.
 *
 * Pure & client-safe: zero DB, fs, or Node-only dependencies.
 */

import { isValidIso } from "./dates";
import { toPaisa, type Paisa } from "./money";

export interface FbrDigitalInvoiceItemInput {
  hsCode?: string;
  productDescription?: string;
  rate?: string | number;
  uoM?: string;
  quantity?: number;
  valueSalesExcludingST?: number | string;
  salesTaxApplicable?: number | string;
  furtherTax?: number | string;
  extraTax?: number | string;
  fixedNotifiedValueOrRetailPrice?: number | string;
  salesTaxWithheldAtSource?: number | string;
  saleType?: string;
  sroScheduleNo?: string;
  sroItemSerialNo?: string;
}

export interface FbrDigitalInvoiceMappedRow {
  irn: string;
  documentNo: string;
  documentDate: string;
  issuedAtIso: string | null;
  documentType: "Sale Invoice" | "Credit Note" | "Debit Note";
  buyerRegistrationNo: string;
  buyerName: string;
  buyerType: "Registered" | "Unregistered" | "Unregistered Distributor" | "Retail Consumer";
  originProvince: string;
  destinationProvince: string;
  saleType: string;
  rate: string;
  valueRupees: string;
  salesTaxRupees: string;
  furtherTaxRupees: string;
  fixedValueRupees: string;
  withheldRupees: string;
  exemptionSroNo: string;
  exemptionItemSrNo: string;
  invoiceRefNo: string;
  reason: string;
}

export interface EInvoice72HourAssessment {
  issuedAtIso: string;
  referenceIso: string;
  elapsedHours: number;
  hoursRemaining: number;
  within72Hours: boolean;
  status: "editable" | "locked";
  message: string;
}

/**
 * STGO 01/2026: an integrated person may cancel or edit a valid digital
 * invoice within 72 hours of generation; afterwards Commissioner IR approval
 * (or Credit/Debit Note) is required.
 */
export function assessEInvoice72HourWindow(
  issuedAtIso: string,
  referenceIso?: string,
): EInvoice72HourAssessment | null {
  const issuedMs = Date.parse(issuedAtIso);
  if (!Number.isFinite(issuedMs)) return null;
  const refIso = referenceIso && Number.isFinite(Date.parse(referenceIso))
    ? referenceIso
    : new Date().toISOString();
  const refMs = Date.parse(refIso);
  const elapsedHours = Math.max(0, Math.round(((refMs - issuedMs) / 3_600_000) * 10) / 10);
  const within72Hours = elapsedHours <= 72;
  const hoursRemaining = within72Hours ? Math.round((72 - elapsedHours) * 10) / 10 : 0;

  return {
    issuedAtIso,
    referenceIso: refIso,
    elapsedHours,
    hoursRemaining,
    within72Hours,
    status: within72Hours ? "editable" : "locked",
    message: within72Hours
      ? `Within 72-hour STGO 01/2026 edit window (${hoursRemaining}h remaining).`
      : `72-hour edit window expired (${elapsedHours}h elapsed) — issue a Credit/Debit Note or seek Commissioner approval.`,
  };
}

function paisaToFixedRupees(paisa: Paisa): string {
  const sign = paisa < 0 ? "-" : "";
  const abs = Math.abs(paisa);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

function normalizeRateValue(raw: unknown): string {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return raw > 1 ? String(Number((raw / 100).toFixed(4))) : String(raw);
  }
  const s = String(raw ?? "").trim();
  if (!s) return "0.18";
  if (/exempt/i.test(s)) return "Exempt";
  if (s.endsWith("%")) {
    const num = Number(s.slice(0, -1).trim());
    if (Number.isFinite(num)) return String(Number((num / 100).toFixed(4)));
  }
  const n = Number(s);
  if (Number.isFinite(n)) {
    return n > 1 ? String(Number((n / 100).toFixed(4))) : String(n);
  }
  return s;
}

function normalizeProvince(raw: unknown, fallback = "SINDH"): string {
  const s = String(raw ?? "").trim().toUpperCase();
  if (!s) return fallback;
  if (s.includes("SINDH")) return "SINDH";
  if (s.includes("PUNJAB")) return "PUNJAB";
  if (s.includes("KHYBER") || s === "KPK" || s === "KP") return "KHYBER PAKHTUNKHWA";
  if (s.includes("BALOCH")) return "BALOCHISTAN";
  if (s.includes("ISLAMABAD") || s === "ICT") return "ISLAMABAD";
  if (s.includes("GILGIT")) return "GILGIT BALTISTAN";
  if (s.includes("KASHMIR") || s === "AJK") return "AZAD JAMMU AND KASHMIR";
  if (s.includes("FATA")) return "FATA/PATA";
  return s;
}

function normalizeBuyerType(
  raw: unknown,
): FbrDigitalInvoiceMappedRow["buyerType"] {
  const s = String(raw ?? "").trim().toLowerCase();
  if (s === "registered" || s === "reg") return "Registered";
  if (s.includes("distributor")) return "Unregistered Distributor";
  if (s.includes("retail") || s.includes("consumer")) return "Retail Consumer";
  return "Unregistered";
}

function normalizeDocumentType(
  raw: unknown,
): FbrDigitalInvoiceMappedRow["documentType"] {
  const s = String(raw ?? "").trim().toLowerCase();
  if (s.includes("credit")) return "Credit Note";
  if (s.includes("debit")) return "Debit Note";
  return "Sale Invoice";
}

function normalizeSaleType(raw: unknown): string {
  const s = String(raw ?? "").trim();
  const lower = s.toLowerCase();
  if (!s || lower.includes("standard")) return "Goods at standard rate (default)";
  if (lower.includes("reduced")) return "Goods at Reduced Rate";
  if (lower.includes("zero")) return "Goods at zero-rate";
  if (lower.includes("exempt")) return "Exempt goods";
  if (lower.includes("3rd") || lower.includes("third")) return "3rd Schedule Goods";
  return s;
}

function extractMoneyText(raw: unknown, allowZero = true): string {
  if (raw === null || raw === undefined || raw === "") return allowZero ? "0.00" : "";
  const p = toPaisa(typeof raw === "number" ? raw : String(raw));
  return p === null ? "0.00" : paisaToFixedRupees(p);
}

/**
 * Parses FBR PRAL Digital Invoicing JSON (single invoice, array, or
 * `{ invoices: [...] }` / `{ data: [...] }`) into normalized sales rows + an
 * `irnByDocNo` map ready for Annex-C and Manual Invoices.
 */
export function parseFbrDigitalInvoicesJson(rawJson: string):
  | {
      ok: true;
      rows: FbrDigitalInvoiceMappedRow[];
      irnByDocNo: Record<string, string>;
    }
  | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: "Digital invoice JSON could not be parsed. Check the JSON syntax." };
  }

  let list: unknown[] = [];
  if (Array.isArray(parsed)) {
    list = parsed;
  } else if (parsed && typeof parsed === "object") {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.invoices)) list = obj.invoices;
    else if (Array.isArray(obj.data)) list = obj.data;
    else list = [obj];
  } else {
    return { ok: false, error: "Expected an FBR digital invoice JSON object or array." };
  }

  const rows: FbrDigitalInvoiceMappedRow[] = [];
  const irnByDocNo: Record<string, string> = {};

  for (let i = 0; i < list.length; i += 1) {
    const entry = list[i];
    if (!entry || typeof entry !== "object") continue;
    const inv = entry as Record<string, unknown>;

    const irn = String(
      inv.irn ?? inv.fbrInvoiceNumber ?? inv.IRN ?? inv.invoiceRefNo ?? "",
    ).trim();
    const rawDocNo = String(
      inv.invoiceNumber ?? inv.documentNo ?? inv.sellerInvoiceNo ?? inv.invoiceRefNo ?? irn ?? "",
    ).trim();
    if (!rawDocNo) {
      return { ok: false, error: `Digital invoice #${i + 1}: missing invoiceNumber or IRN.` };
    }

    const rawDate = String(inv.invoiceDate ?? inv.documentDate ?? inv.issuedAt ?? "").trim();
    const docDate = rawDate.slice(0, 10);
    if (!isValidIso(docDate)) {
      return {
        ok: false,
        error: `Digital invoice "${rawDocNo}": invoiceDate must be YYYY-MM-DD.`,
      };
    }

    const issuedAtIso =
      rawDate.length > 10 && Number.isFinite(Date.parse(rawDate))
        ? rawDate
        : typeof inv.issuedAt === "string" && Number.isFinite(Date.parse(inv.issuedAt))
          ? inv.issuedAt
          : null;

    if (irn) irnByDocNo[rawDocNo] = irn;

    const items = Array.isArray(inv.items) && inv.items.length > 0
      ? (inv.items as FbrDigitalInvoiceItemInput[])
      : [inv as FbrDigitalInvoiceItemInput];

    for (const item of items) {
      rows.push({
        irn,
        documentNo: rawDocNo,
        documentDate: docDate,
        issuedAtIso,
        documentType: normalizeDocumentType(inv.invoiceType ?? inv.documentType),
        buyerRegistrationNo: String(inv.buyerNTNCNIC ?? inv.buyerRegistrationNo ?? "").trim(),
        buyerName: String(inv.buyerBusinessName ?? inv.buyerName ?? "").trim(),
        buyerType: normalizeBuyerType(inv.buyerRegistrationType ?? inv.buyerType),
        originProvince: normalizeProvince(inv.sellerProvince ?? inv.originProvince),
        destinationProvince: normalizeProvince(
          inv.buyerProvince ?? inv.destinationOfSupply ?? inv.sellerProvince,
        ),
        saleType: normalizeSaleType(item.saleType ?? inv.saleType),
        rate: normalizeRateValue(item.rate),
        valueRupees: extractMoneyText(item.valueSalesExcludingST ?? inv.valueExclTax, false),
        salesTaxRupees: extractMoneyText(item.salesTaxApplicable ?? inv.salesTax),
        furtherTaxRupees: extractMoneyText(item.furtherTax),
        fixedValueRupees: extractMoneyText(item.fixedNotifiedValueOrRetailPrice),
        withheldRupees: extractMoneyText(item.salesTaxWithheldAtSource),
        exemptionSroNo: String(item.sroScheduleNo ?? "").trim(),
        exemptionItemSrNo: String(item.sroItemSerialNo ?? "").trim(),
        invoiceRefNo: String(inv.invoiceRefNo ?? "").trim(),
        reason: String(inv.reason ?? "").trim(),
      });
    }
  }

  if (rows.length === 0) {
    return { ok: false, error: "No digital invoice items found in JSON." };
  }

  return { ok: true, rows, irnByDocNo };
}
