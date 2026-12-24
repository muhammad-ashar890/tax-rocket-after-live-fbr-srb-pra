import { validatePraWorkpaper } from "./workpapers";
import type { PraReviewSnapshot } from "./review-snapshot";

/** Internal source-data packet only, NOT a PRA field map, authorization, portal
 * payload, legal calculation or proof of filing. Caller must use an owner-scoped
 * snapshot and recheck its token under lock at any future agent launch. This
 * builder performs no portal operation and does not start an agent. */
export type PraConnectInvoice = {
  localWorkpaperId: string;
  revision: number;
  direction: "SALES" | "PURCHASE";
  number: string;
  date: string;
  counterparty: string;
  counterpartyRegistration: string;
  description: string;
  serviceCode: string;
  recordedGroup: string;
  recordedTreatment: string;
  paymentMethod: string;
  reportedSupplierAtl: string;
  invoiceRate: string;
  value: string;
  tax: string;
  total: string;
};
/** Raw source facts only. Statuses are user-reported, not portal verification,
 * and the related invoice number is not an automatically confirmed match. */
export type PraConnectWithholding = {
  localWorkpaperId: string;
  revision: number;
  reportedInvoiceNumber: string;
  certificateNumber: string;
  certificateDate: string;
  agent: string;
  provider: string;
  reportedTax: string;
  reportedWithheld: string;
  reportedVerificationStatus: string;
  reportedDepositStatus: string;
  depositReference: string;
};
export type PraConnectPacket = {
  version: 1;
  sourceSnapshotToken: string;
  context: { registrationNo: string; periodStart: string; periodEnd: string };
  invoices: PraConnectInvoice[];
  withholding: PraConnectWithholding[];
  activeCapitalPlanCount: number;
  review: { incompleteAmounts: number; duplicateNumbers: number };
};

function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** All invoice values remain source text; no amount, rate or eligibility is inferred.
 * Duplicate numbers are a review hint only: repeated numbers are not necessarily
 * duplicates and no invoice is omitted. Never add credentials or portal selectors. */
export function buildPraConnectPacket(snapshot: PraReviewSnapshot, sourceSnapshotToken: string): PraConnectPacket {
  if (!snapshot || typeof snapshot !== "object" || !snapshot.draft || !Array.isArray(snapshot.workpapers) || snapshot.workpapers.length > 500 || !Array.isArray(snapshot.capital) || snapshot.capital.length > 500 ||
      typeof sourceSnapshotToken !== "string" || !/^[a-f0-9]{64}$/.test(sourceSnapshotToken)) throw new Error("Invalid snapshot or token.");
  const { registrationNo, periodStart, periodEnd } = snapshot.draft;
  if (typeof registrationNo !== "string" || !registrationNo.trim() || registrationNo.length > 100 ||
      !validDate(periodStart) || !validDate(periodEnd) || periodStart > periodEnd) throw new Error("Invalid draft context.");
  const invoices: PraConnectInvoice[] = [], withholding: PraConnectWithholding[] = [];
  const seenIds = new Set<string>(), seenNumbers = new Set<string>();
  let incompleteAmounts = 0, duplicateNumbers = 0;
  for (const item of snapshot.workpapers) {
    if (!item || typeof item !== "object") throw new Error("Invalid workpaper.");
    if (item.kind !== "INVOICE" && item.kind !== "WITHHOLDING") continue;
    if (typeof item.id !== "string" || !item.id || item.id.length > 200 || seenIds.has(item.id) ||
        !Number.isSafeInteger(item.revision) || item.revision < 1) throw new Error("Invalid workpaper identity.");
    const parsed = validatePraWorkpaper(item.kind, item.data);
    if (!parsed.ok) throw new Error("Invalid workpaper source.");
    const d = parsed.data;
    seenIds.add(item.id);
    if (parsed.kind === "WITHHOLDING") {
      withholding.push({ localWorkpaperId:item.id, revision:item.revision, reportedInvoiceNumber:d.invoiceNumber,
        certificateNumber:d.certificateNumber ?? "", certificateDate:d.certificateDate ?? "", agent:d.agent ?? "", provider:d.provider ?? "",
        reportedTax:d.taxShown ?? "", reportedWithheld:d.withheld ?? "", reportedVerificationStatus:d.verificationStatus ?? "",
        reportedDepositStatus:d.depositStatus ?? "", depositReference:d.depositReference ?? "" });
      continue;
    }
    if (d.direction !== "SALES" && d.direction !== "PURCHASE") throw new Error("Invalid invoice source.");
    const comparison = `${d.direction}\u0000${d.number.trim().toLocaleUpperCase("en-US")}`;
    if (seenNumbers.has(comparison)) duplicateNumbers++; else seenNumbers.add(comparison);
    if (!d.value || !d.tax || !d.total) incompleteAmounts++;
    invoices.push({localWorkpaperId:item.id,revision:item.revision,direction:d.direction,number:d.number,date:d.date,
      counterparty:d.counterparty ?? "",counterpartyRegistration:d.counterpartyRegistration ?? "",description:d.description ?? "",
      serviceCode:d.serviceCode ?? "",recordedGroup:d.returnGroup ?? "",recordedTreatment:d.treatment ?? "",
      paymentMethod:d.paymentMethod ?? "",reportedSupplierAtl:d.supplierAtl ?? "",invoiceRate:d.invoiceRate ?? "",value:d.value ?? "",tax:d.tax ?? "",total:d.total ?? ""});
  }
  return {version:1,sourceSnapshotToken,context:{registrationNo:registrationNo.trim(),periodStart,periodEnd},invoices,withholding,activeCapitalPlanCount:snapshot.capital.length,
    review:{incompleteAmounts,duplicateNumbers}};
}
