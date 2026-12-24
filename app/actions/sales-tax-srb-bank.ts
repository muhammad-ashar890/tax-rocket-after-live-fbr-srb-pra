"use server";

import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { refineUnclearBankRows } from "@/lib/sales-tax/bank-ai-review";
import { consumeRateLimit } from "@/lib/rate-limit";
import { tryAcquireSrbBankImport } from "@/lib/sales-tax/srb/bank-import-guard";
import { encryptSrbEvidence, getSrbEvidenceActiveVersion, getSrbEvidenceKey } from "@/lib/sales-tax/srb/evidence-crypto";
import { getServerSession } from "next-auth/next";
import type { Prisma } from "@prisma/client";
import { authOptions } from "@/lib/auth";
import { SALES_TAX_ENABLED } from "@/lib/feature-flags";
import { prisma } from "@/lib/prisma";
import { parseSalesTaxBankSpreadsheet } from "@/lib/sales-tax/bank-extract";
import { summarizeSrbInvoiceLinks } from "@/lib/sales-tax/srb/invoice-link-summary";
import { prepareSrbBankXlsx } from "@/lib/sales-tax/srb/safe-bank-xlsx";
import { toPaisa } from "@/lib/sales-tax/money";
import { isSrbStatusEvidenceMutationEnabled, SRB_STATUS_EVIDENCE_DISABLED_MESSAGE } from "@/lib/sales-tax/srb/rollout";
import { detectDirection } from "@/lib/sales-tax/bank-classify";
import type { SrbPurchaseEntry, SrbSaleEntry } from "@/lib/sales-tax/srb/types";
import { receiptLinks, srbSaleSnapshot, categoryAllowed, isSrbBankCategory, SRB_BANK_CATEGORIES, suggestSrbBankClassification, srbPurchaseSnapshot, srbPotentialOverlapCounts, type SrbBankStatement } from "@/lib/sales-tax/srb/bank-intelligence";

const KIND = "SRB_BANK_INTELLIGENCE";
const MAX_BYTES = 8 * 1024 * 1024;
const MAX_ROWS = 2000;
const MAX_STATEMENTS = 10;
async function currentUserId() {
  // Sales Tax module gate — see lib/feature-flags.ts.
  if (!SALES_TAX_ENABLED) throw new Error("Not available");
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) throw new Error("Unauthorized");
  const user = await prisma.user.findUnique({ where: { email: session.user.email }, select: { id: true } });
  if (!user) throw new Error("Unauthorized");
  return user.id;
}

function statementsOf(grid: unknown): SrbBankStatement[] {
  if (!Array.isArray(grid)) return [];
  return grid.filter((s): s is SrbBankStatement => !!s && typeof s === "object" && typeof s.id === "string" && Array.isArray(s.rows)).map((statement) => ({
    ...statement,
    rows: statement.rows.map((row) => ({
      ...row,
      // Older saved rows predate confidence. Mark as unrecorded, never invent a score.
      confidence: Number.isFinite(row.confidence) ? Math.max(0, Math.min(1, row.confidence)) : 0,
      confidenceSource: row.confidenceSource === "GEMINI" || row.confidenceSource === "RULE" ? row.confidenceSource : "LEGACY",
      confidenceReason: typeof row.confidenceReason === "string" ? row.confidenceReason : "Confidence was not recorded for this older suggestion; review it.",
    })),
  }));
}

const AUDIT_TYPES = ["SRB_BANK_STATEMENT_IMPORTED", "SRB_BANK_CLASSIFICATION_REVIEWED", "SRB_BANK_INVOICE_LINKED", "SRB_BANK_INVOICE_UNLINKED", "SRB_BANK_STATEMENT_REMOVED", "SRB_BANK_EVIDENCE_ADDED", "SRB_BANK_EVIDENCE_REMOVED", "SRB_BANK_EVIDENCE_REENCRYPTED"] as const;

/** Minimal structured history, atomically recorded with each mutation. No narration or reference stored. */
async function recordBankEvent(tx: Prisma.TransactionClient, userId: string, filingId: string, eventType: typeof AUDIT_TYPES[number], data: Record<string, string | number | null>) {
  await tx.taxAuditEvent.create({ data: { userId, salesTaxFilingId: filingId, eventType, eventDataJson: JSON.stringify(data) } });
}

export async function getSrbBankAuditAction(filingId: string) {
  try {
    const userId = await currentUserId();
    const filing = await prisma.salesTaxFiling.findFirst({ where: { id: filingId, userId, authority: "SRB" }, select: { id: true } });
    if (!filing) return { success: false as const, error: "This SRB month was not found." };
    const events = await prisma.taxAuditEvent.findMany({ where: { userId, salesTaxFilingId: filingId, eventType: { in: [...AUDIT_TYPES] } }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 100, select: { id: true, eventType: true, eventDataJson: true, createdAt: true } });
    return { success: true as const, events: events.map((event) => ({ ...event, createdAt: event.createdAt.toISOString() })) };
  } catch { return { success: false as const, error: "Could not load bank review history." }; }
}

export async function getSrbBankIntelligenceAction(filingId: string) {
  try {
    const userId = await currentUserId();
    const filing = await prisma.salesTaxFiling.findFirst({ where: { id: filingId, userId, authority: "SRB" }, select: { id: true } });
    if (!filing) return { success: false as const, error: "This SRB month was not found." };
    const row = await prisma.salesTaxUpload.findUnique({ where: { filingId_kind: { filingId, kind: KIND } }, select: { grid: true } });
    return { success: true as const, statements: statementsOf(row?.grid) };
  } catch {
    return { success: false as const, error: "Could not load bank intelligence." };
  }
}

/** Read-only snapshot across all saved SRB statement months for this business. */
export async function getSrbInvoiceLinkSummaryAction(input: { filingId: string; purchaseFilingId: string; purchaseId: string }) {
  try {
    const userId = await currentUserId();
    if (!input || [input.filingId, input.purchaseFilingId, input.purchaseId].some((v) => typeof v !== "string" || !v || v.length > 200)) return { success: false as const, error: "Choose an invoice to review." };
    return await prisma.$transaction(async (tx) => {
      const source = await tx.salesTaxFiling.findFirst({ where: { id: input.filingId, userId, authority: "SRB" }, select: { businessId: true, periodYear: true, periodMonth: true } });
      if (!source) return { success: false as const, error: "This SRB month was not found." };
      const target = await tx.salesTaxFiling.findFirst({ where: { id: input.purchaseFilingId, userId, businessId: source.businessId, authority: "SRB" }, select: { periodYear: true, periodMonth: true } });
      if (!target || target.periodYear * 12 + target.periodMonth > source.periodYear * 12 + source.periodMonth) return { success: false as const, error: "Choose a current or earlier SRB month belonging to this business." };
      const purchaseUpload = await tx.salesTaxUpload.findUnique({ where: { filingId_kind: { filingId: input.purchaseFilingId, kind: "SRB_PURCHASES" } }, select: { grid: true } });
      const rows = Array.isArray(purchaseUpload?.grid) ? purchaseUpload.grid as unknown as SrbPurchaseEntry[] : [];
      const matching = rows.filter((p) => p && p.id === input.purchaseId);
      if (matching.length !== 1 || (matching[0].docType !== "PI" && matching[0].docType !== "DN")) return { success: false as const, error: "The saved invoice is missing or ambiguous. Save and review the purchases, then retry." };
      const uploads = await tx.salesTaxUpload.findMany({ where: { kind: KIND, filing: { userId, businessId: source.businessId, authority: "SRB" } }, select: { filingId: true, grid: true, filing: { select: { periodYear: true, periodMonth: true, status: true } } } });
      return { success: true as const, summary: summarizeSrbInvoiceLinks(uploads, input.purchaseFilingId, matching[0]) };
    }, { isolationLevel: "RepeatableRead" });
  } catch { return { success: false as const, error: "Could not load the saved invoice-link summary. Retry before relying on it." }; }
}

/** Recent previous months of the same business, for explicit user review only. */
export async function getSrbPriorPurchasesAction(filingId: string) {
  try {
    const userId = await currentUserId();
    const filing = await prisma.salesTaxFiling.findFirst({ where: { id: filingId, userId, authority: "SRB" }, select: { businessId: true, periodYear: true, periodMonth: true } });
    if (!filing) return { success: false as const, error: "This SRB month was not found." };
    const previous = await prisma.salesTaxFiling.findMany({
      where: { userId, businessId: filing.businessId, authority: "SRB", OR: [{ periodYear: { lt: filing.periodYear } }, { periodYear: filing.periodYear, periodMonth: { lt: filing.periodMonth } }] },
      orderBy: [{ periodYear: "desc" }, { periodMonth: "desc" }], take: 37,
      select: { id: true, periodYear: true, periodMonth: true, uploads: { where: { kind: "SRB_PURCHASES" }, select: { grid: true } } },
    });
    const entries = previous.slice(0, 36).flatMap((month) => {
      const grid = month.uploads[0]?.grid;
      const rows = Array.isArray(grid) ? grid as unknown as SrbPurchaseEntry[] : [];
      return rows.filter((p) => p && typeof p.id === "string" && (p.docType === "PI" || p.docType === "DN" || p.docType === "CN"))
        .map((entry) => ({ filingId: month.id, year: month.periodYear, month: month.periodMonth, entry }));
    });
    return { success: true as const, candidates: entries.filter((item) => item.entry.docType !== "CN"), creditNotes: entries.filter((item) => item.entry.docType === "CN"), truncated: previous.length > 36 };
  } catch { return { success: false as const, error: "Could not load previous-month purchases." }; }
}

/** Parse locally and save normalized transactions. This does not store the source file. */
export async function uploadSrbBankIntelligenceAction(formData: FormData) {
  let release: (() => void) | null = null;
  try {
    const userId = await currentUserId();
    const filingId = String(formData.get("filingId") ?? "");
    const file = formData.get("file");
    const bankName = String(formData.get("bankName") ?? "").trim().slice(0, 80);
    const accountLabel = String(formData.get("accountLabel") ?? "").trim().slice(0, 80);
    if (!(file instanceof File) || !file.size || file.size > MAX_BYTES) return { success: false as const, error: "Choose a non-empty CSV or XLSX statement under 8 MB." };
    const name = file.name.toLowerCase();
    if (!name.endsWith(".csv") && !name.endsWith(".xlsx")) return { success: false as const, error: "Only CSV and XLSX statements are supported here." };
    const filing = await prisma.salesTaxFiling.findFirst({ where: { id: filingId, userId, authority: "SRB" }, select: { id: true, businessId: true, status: true, periodYear: true, periodMonth: true } });
    if (!filing || filing.status !== "DRAFT") return { success: false as const, error: "This SRB month is not an editable draft." };
    // Fail fast rather than queue buffers in memory. These controls are local to
    // one Node process and begin after the framework has received the body.
    release = tryAcquireSrbBankImport();
    if (!release) return { success: false as const, error: "Bank imports are busy. Wait a moment and try again." };
    const budget = consumeRateLimit(`srb-bank-import:${userId}`, 30, 10 * 60 * 1000);
    if (!budget.allowed) return { success: false as const, error: `Too many bank import attempts. Try again in ${budget.retryAfterSeconds} seconds.` };
    const bytes = Buffer.from(await file.arrayBuffer());
    if (name.endsWith(".xlsx") && !(bytes[0] === 0x50 && bytes[1] === 0x4b)) return { success: false as const, error: "The file is not a valid XLSX workbook." };
    let extracted;
    try {
      // Prevent a binary workbook renamed as CSV from bypassing XLSX archive checks.
      if (name.endsWith(".csv")) {
        new TextDecoder("utf-8", { fatal: true }).decode(bytes);
        if (bytes.some((byte) => byte < 32 && byte !== 9 && byte !== 10 && byte !== 13)) throw new Error("BANK_CSV_INVALID");
      }
      const parserBytes = name.endsWith(".xlsx") ? await prepareSrbBankXlsx(bytes) : bytes;
      extracted = parseSalesTaxBankSpreadsheet(parserBytes, { year: filing.periodYear, month: filing.periodMonth }, { maxRows: 3000, maxColumns: 100, maxCells: 150000 });
    }
    catch (error) {
      if (error instanceof Error && (error.message === "BANK_XLSX_LIMIT" || error.message === "BANK_XLSX_INVALID")) return { success: false as const, error: "The XLSX is invalid, unsupported, or exceeds the workbook safety limits. Export a smaller standard XLSX or UTF-8 CSV and try again." };
      if (error instanceof Error && error.message === "BANK_CSV_INVALID") return { success: false as const, error: "Use a plain UTF-8 CSV or a standard XLSX file; binary files cannot be uploaded as CSV." };
      if (error instanceof Error && error.message === "BANK_SHEET_RANGE_LIMIT") return { success: false as const, error: "The first sheet is too large or has a very sparse range. Use at most 3,000 rows, 100 columns and 150,000 cells; remove unused rows and columns, then try again." };
      return { success: false as const, error: "Could not parse this statement. Check the date, description and debit/credit columns." };
    }
    if (extracted.transactions.length > MAX_ROWS) return { success: false as const, error: `A statement can contain at most ${MAX_ROWS} transactions.` };
    const digest = createHash("sha256").update(bytes).digest("hex");
    const statement: SrbBankStatement = {
      id: randomUUID(), digest, fileName: file.name.slice(0, 180), bankName, accountLabel,
      warnings: extracted.warnings,
      rows: extracted.transactions.map((row) => {
        const suggested = suggestSrbBankClassification(row);
        return { id: randomUUID(), date: row.date, description: row.description.slice(0, 500), debit: row.debit, credit: row.credit, reference: row.referenceNo?.slice(0, 100) ?? null, suggestion: suggested.category, confidence: suggested.confidence, confidenceSource: suggested.confidenceSource, confidenceReason: suggested.reason, category: null };
      }),
    };
    await refineUnclearBankRows(statement.rows, userId, "srb");
    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "SalesTaxProfile" WHERE id = ${filing.businessId} AND "userId" = ${userId} FOR UPDATE`;
      await tx.$queryRaw`SELECT id FROM "SalesTaxFiling" WHERE id = ${filingId} AND "userId" = ${userId} FOR UPDATE`;
      const locked = await tx.salesTaxFiling.findFirst({ where: { id: filingId, userId, businessId: filing.businessId, authority: "SRB", status: "DRAFT" }, select: { id: true } });
      if (!locked) return { success: false as const, error: "This SRB month is no longer an editable draft." };
      const old = await tx.salesTaxUpload.findUnique({ where: { filingId_kind: { filingId, kind: KIND } }, select: { grid: true } });
      const statements = statementsOf(old?.grid);
      const businessBanks = await tx.salesTaxUpload.findMany({ where: { kind: KIND, filing: { userId, businessId: filing.businessId, authority: "SRB" } }, select: { filingId: true, grid: true } });
      if (businessBanks.some((upload) => statementsOf(upload.grid).some((s) => s.digest === digest))) return { success: false as const, error: "This exact statement is already imported in an SRB month for this business. Review the existing upload instead." };
      const overlaps = srbPotentialOverlapCounts(statement.rows, businessBanks.flatMap((upload) => statementsOf(upload.grid)));
      if (overlaps.earlier) statement.warnings.push(`${overlaps.earlier} row(s) resembled rows in previously imported SRB statements at import time for this business. Compare the original statements, including account and period; these could be different transactions. This is not a duplicate determination.`);
      if (overlaps.within) statement.warnings.push(`${overlaps.within} row(s) resemble an earlier row in this file. Compare the original statement; repeated transactions can be legitimate. This is not a duplicate determination.`);
      if (statements.length >= MAX_STATEMENTS || statements.reduce((n, s) => n + s.rows.length, 0) + statement.rows.length > MAX_ROWS) return { success: false as const, error: "This month has reached the statement or transaction limit." };
      const next = [...statements, statement];
      await tx.salesTaxUpload.upsert({ where: { filingId_kind: { filingId, kind: KIND } }, create: { filingId, kind: KIND, fileName: "Bank intelligence (normalized rows)", fileSize: 0, rowCount: next.reduce((n, s) => n + s.rows.length, 0), grid: next as unknown as Prisma.InputJsonValue }, update: { rowCount: next.reduce((n, s) => n + s.rows.length, 0), grid: next as unknown as Prisma.InputJsonValue } });
      await recordBankEvent(tx, userId, filingId, "SRB_BANK_STATEMENT_IMPORTED", { statementId: statement.id, rowCount: statement.rows.length });
      return { success: true as const, statements: next };
    });
    return result;
  } catch {
    return { success: false as const, error: "Could not import the statement." };
  } finally { release?.(); }
}

export async function reviewSrbBankRowAction(filingId: string, statementId: string, rowId: string, category: string) {
  try {
    const userId = await currentUserId();
    if (!isSrbBankCategory(category)) return { success: false as const, error: "Choose a valid category." };
    return await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "SalesTaxFiling" WHERE id = ${filingId} AND "userId" = ${userId} FOR UPDATE`;
      const filing = await tx.salesTaxFiling.findFirst({ where: { id: filingId, userId, authority: "SRB", status: "DRAFT" }, select: { id: true } });
      if (!filing) return { success: false as const, error: "This SRB month is not an editable draft." };
      const stored = await tx.salesTaxUpload.findUnique({ where: { filingId_kind: { filingId, kind: KIND } }, select: { grid: true } });
      const statements = statementsOf(stored?.grid);
      const row = statements.find((s) => s.id === statementId)?.rows.find((r) => r.id === rowId);
      if (!row) return { success: false as const, error: "Transaction not found." };
      if (!categoryAllowed(category, row.debit, row.credit)) return { success: false as const, error: "That category does not match the debit/credit direction." };
      if (category !== "SUPPLIER_PAYMENT" && (row.allocations?.length ?? 0) > 0) return { success: false as const, error: "Remove the invoice links before changing this category." };
      if (receiptLinks(row).length && category !== "CUSTOMER_RECEIPT") return {success:false as const,error:"Remove the sales invoice link before changing this category."};
      const previousCategory = row.category;
      if (previousCategory === category) return { success: true as const, statements };
      row.category = category;
      await tx.salesTaxUpload.update({ where: { filingId_kind: { filingId, kind: KIND } }, data: { grid: statements as unknown as Prisma.InputJsonValue } });
      await recordBankEvent(tx, userId, filingId, "SRB_BANK_CLASSIFICATION_REVIEWED", { statementId, rowId, previousCategory, category });
      return { success: true as const, statements };
    });
  } catch { return { success: false as const, error: "Could not save the transaction review." }; }
}

/** List metadata only. File bytes are returned exclusively by the owned download route. */
export async function getSrbBankEvidenceAction(filingId: string) {
  try {
    const userId = await currentUserId();
    const filing = await prisma.salesTaxFiling.findFirst({ where: { id: filingId, userId, authority: "SRB" }, select: { id: true } });
    if (!filing) return { success: false as const, error: "This SRB month was not found." };
    const items = await prisma.srbBankEvidence.findMany({ where: { filingId, userId }, orderBy: { createdAt: "asc" }, select: { id: true, statementId: true, rowId: true, allocationId: true, fileName: true, sizeBytes: true, storageVersion: true, createdAt: true } });
    return { success: true as const, evidence: items.map((item) => ({ ...item, createdAt: item.createdAt.toISOString() })), mutationsEnabled: isSrbStatusEvidenceMutationEnabled() };
  } catch { return { success: false as const, error: "Could not load bank evidence." }; }
}

/** Signature check only, not antivirus, proof of authenticity, or document validation. */
function evidenceMime(fileName: string, bytes: Buffer): string | null {
  const name = fileName.toLowerCase();
  if (name.endsWith(".pdf") && bytes.subarray(0, 5).toString("ascii") === "%PDF-") return "application/pdf";
  if (name.endsWith(".png") && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if ((name.endsWith(".jpg") || name.endsWith(".jpeg")) && bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "image/jpeg";
  return null;
}

export async function uploadSrbBankEvidenceAction(formData: FormData) {
  let release: (() => void) | null = null;
  try {
    const userId = await currentUserId();
    if (!isSrbStatusEvidenceMutationEnabled()) return { success: false as const, error: SRB_STATUS_EVIDENCE_DISABLED_MESSAGE };
    const filingId = String(formData.get("filingId") ?? ""), statementId = String(formData.get("statementId") ?? ""), rowId = String(formData.get("rowId") ?? ""), allocationId = String(formData.get("allocationId") ?? "");
    const file = formData.get("file");
    if ([filingId, statementId, rowId, allocationId].some((v) => !v || v.length > 200)) return { success: false as const, error: "Choose a saved invoice link." };
    if (!(file instanceof File) || !file.size || file.size > 2 * 1024 * 1024) return { success: false as const, error: "Choose a non-empty PDF, JPG or PNG up to 2 MiB." };
    const filing = await prisma.salesTaxFiling.findFirst({ where: { id: filingId, userId, authority: "SRB", status: "DRAFT" }, select: { id: true } });
    if (!filing) return { success: false as const, error: "This SRB month is not an editable draft." };
    const version = getSrbEvidenceActiveVersion();
    const key = version ? getSrbEvidenceKey(version) : null;
    const previousKey = version === 2 ? getSrbEvidenceKey(1) : null;
    if (!version || !key || (previousKey && timingSafeEqual(previousKey, key))) return { success: false as const, error: "Evidence encryption is not configured. Contact your administrator before uploading." };
    release = tryAcquireSrbBankImport();
    if (!release) return { success: false as const, error: "Bank uploads are busy. Wait a moment and try again." };
    const budget = consumeRateLimit(`srb-bank-evidence:${userId}`, 30, 10 * 60 * 1000);
    if (!budget.allowed) return { success: false as const, error: `Too many evidence uploads. Try again in ${budget.retryAfterSeconds} seconds.` };
    const bytes = Buffer.from(await file.arrayBuffer());
    const mime = evidenceMime(file.name, bytes);
    if (bytes.length !== file.size || !mime) return { success: false as const, error: "File signature does not match a supported PDF, JPG or PNG." };
    const cleanName = file.name.replace(/^.*[\\/]/, "").replace(/[^A-Za-z0-9._-]/g, "_").slice(-120) || "evidence";
    return await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "SalesTaxFiling" WHERE id = ${filingId} AND "userId" = ${userId} FOR UPDATE`;
      const locked = await tx.salesTaxFiling.findFirst({ where: { id: filingId, userId, authority: "SRB", status: "DRAFT" }, select: { id: true } });
      if (!locked) return { success: false as const, error: "This SRB month is no longer an editable draft." };
      const upload = await tx.salesTaxUpload.findUnique({ where: { filingId_kind: { filingId, kind: KIND } }, select: { grid: true } });
      const row = statementsOf(upload?.grid).find((s) => s.id === statementId)?.rows.find((r) => r.id === rowId);
      if (!row?.allocations?.some((a) => a.id === allocationId)) return { success: false as const, error: "The invoice link no longer exists. Refresh and try again." };
      const [linkCount, filingCount] = await Promise.all([
        tx.srbBankEvidence.count({ where: { filingId, userId, statementId, rowId, allocationId } }),
        tx.srbBankEvidence.count({ where: { filingId, userId } }),
      ]);
      if (linkCount >= 3 || filingCount >= 20) return { success: false as const, error: "Evidence limit reached: up to 3 files per link and 20 per SRB month." };
      const id = randomUUID();
      const binding = { id, userId, filingId, statementId, rowId, allocationId, fileName: cleanName, mimeType: mime, sizeBytes: bytes.length };
      const content = encryptSrbEvidence(bytes, binding, key, version);
      const created = await tx.srbBankEvidence.create({ data: { ...binding, storageVersion: version, content: new Uint8Array(content) }, select: { id: true } });
      await recordBankEvent(tx, userId, filingId, "SRB_BANK_EVIDENCE_ADDED", { evidenceId: created.id, statementId, rowId, allocationId, sizeBytes: bytes.length });
      return { success: true as const };
    });
  } catch { return { success: false as const, error: "Could not save the evidence file." }; }
  finally { release?.(); }
}

export async function deleteSrbBankEvidenceAction(filingId: string, evidenceId: string) {
  try {
    const userId = await currentUserId();
    if (!isSrbStatusEvidenceMutationEnabled()) return { success: false as const, error: SRB_STATUS_EVIDENCE_DISABLED_MESSAGE };
    return await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "SalesTaxFiling" WHERE id = ${filingId} AND "userId" = ${userId} FOR UPDATE`;
      const filing = await tx.salesTaxFiling.findFirst({ where: { id: filingId, userId, authority: "SRB", status: "DRAFT" }, select: { id: true } });
      if (!filing) return { success: false as const, error: "This SRB month is not an editable draft." };
      const evidence = await tx.srbBankEvidence.findFirst({ where: { id: evidenceId, filingId, userId }, select: { id: true, statementId: true, rowId: true, allocationId: true, sizeBytes: true } });
      if (!evidence) return { success: false as const, error: "Evidence not found." };
      await tx.srbBankEvidence.delete({ where: { id: evidence.id } });
      await recordBankEvent(tx, userId, filingId, "SRB_BANK_EVIDENCE_REMOVED", { evidenceId: evidence.id, statementId: evidence.statementId, rowId: evidence.rowId, allocationId: evidence.allocationId, sizeBytes: evidence.sizeBytes });
      return { success: true as const };
    });
  } catch { return { success: false as const, error: "Could not remove the evidence file." }; }
}

export async function deleteSrbBankStatementAction(filingId: string, statementId: string) {
  try {
    const userId = await currentUserId();
    return await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "SalesTaxFiling" WHERE id = ${filingId} AND "userId" = ${userId} FOR UPDATE`;
      const filing = await tx.salesTaxFiling.findFirst({ where: { id: filingId, userId, authority: "SRB", status: "DRAFT" }, select: { id: true } });
      if (!filing) return { success: false as const, error: "This SRB month is not an editable draft." };
      const stored = await tx.salesTaxUpload.findUnique({ where: { filingId_kind: { filingId, kind: KIND } }, select: { grid: true } });
      const statements = statementsOf(stored?.grid);
      if (!stored || !statements.some((s) => s.id === statementId)) return { success: false as const, error: "Statement not found." };
      if (await tx.srbBankEvidence.count({ where: { filingId, userId, statementId } })) return { success: false as const, error: "Remove the attached evidence files before removing this statement." };
      const removed = statements.find((s) => s.id === statementId)!;
      const next = statements.filter((s) => s.id !== statementId);
      await tx.salesTaxUpload.update({ where: { filingId_kind: { filingId, kind: KIND } }, data: { grid: next as unknown as Prisma.InputJsonValue, rowCount: next.reduce((n, s) => n + s.rows.length, 0) } });
      await recordBankEvent(tx, userId, filingId, "SRB_BANK_STATEMENT_REMOVED", { statementId, rowCount: removed.rows.length, linkCount: removed.rows.reduce((n, row) => n + (row.allocations?.length ?? 0), 0) });
      return { success: true as const, statements: next };
    });
  } catch { return { success: false as const, error: "Could not remove the statement." }; }
}

/** Explicit, review-only allocation: no purchase reference or tax figure is updated. */
export async function allocateSrbBankPaymentAction(input: { filingId: string; statementId: string; rowId: string; purchaseId: string; purchaseFilingId?: string; amount: string }) {
  try {
    const userId = await currentUserId();
    if (!input || typeof input.amount !== "string" || !/^\d{1,13}(?:\.\d{1,2})?$/.test(input.amount.trim())) return { success: false as const, error: "Enter a positive rupee amount with at most two decimal places." };
    const amount = toPaisa(input.amount.trim());
    if (amount === null || amount <= 0 || !Number.isSafeInteger(amount)) return { success: false as const, error: "Enter a positive rupee amount." };
    const targetFilingId = input.purchaseFilingId || input.filingId;
    const initial = await prisma.salesTaxFiling.findFirst({ where: { id: input.filingId, userId, authority: "SRB" }, select: { businessId: true } });
    if (!initial) return { success: false as const, error: "This SRB month was not found." };
    return await prisma.$transaction(async (tx) => {
      // Serialize allocations across every month of this business, then lock both
      // filing rows in stable order to coordinate with invoice edits/deletes.
      await tx.$queryRaw`SELECT id FROM "SalesTaxProfile" WHERE id = ${initial.businessId} AND "userId" = ${userId} FOR UPDATE`;
      for (const id of [...new Set([input.filingId, targetFilingId])].sort()) {
        await tx.$queryRaw`SELECT id FROM "SalesTaxFiling" WHERE id = ${id} AND "userId" = ${userId} FOR UPDATE`;
      }
      const filing = await tx.salesTaxFiling.findFirst({ where: { id: input.filingId, userId, businessId: initial.businessId, authority: "SRB", status: "DRAFT" }, select: { id: true, periodYear: true, periodMonth: true } });
      const target = await tx.salesTaxFiling.findFirst({ where: { id: targetFilingId, userId, businessId: initial.businessId, authority: "SRB" }, select: { id: true, periodYear: true, periodMonth: true } });
      if (!filing) return { success: false as const, error: "This SRB month is not an editable draft." };
      if (!target || target.periodYear * 12 + target.periodMonth > filing.periodYear * 12 + filing.periodMonth) return { success: false as const, error: "Choose a current or earlier SRB month belonging to this business." };
      const [bank, purchasesRow, businessBanks] = await Promise.all([
        tx.salesTaxUpload.findUnique({ where: { filingId_kind: { filingId: input.filingId, kind: KIND } }, select: { grid: true } }),
        tx.salesTaxUpload.findUnique({ where: { filingId_kind: { filingId: targetFilingId, kind: "SRB_PURCHASES" } }, select: { grid: true } }),
        tx.salesTaxUpload.findMany({ where: { kind: KIND, filing: { userId, businessId: initial.businessId, authority: "SRB" } }, select: { filingId: true, grid: true, filing: { select: { periodYear: true, periodMonth: true } } } }),
      ]);
      const statements = statementsOf(bank?.grid);
      const row = statements.find((s) => s.id === input.statementId)?.rows.find((r) => r.id === input.rowId);
      const purchases = Array.isArray(purchasesRow?.grid) ? purchasesRow.grid as unknown as SrbPurchaseEntry[] : [];
      const matching = purchases.filter((p) => p && p.id === input.purchaseId);
      const purchase = matching.length === 1 ? matching[0] : undefined;
      if (!row || !purchase || (purchase.docType !== "PI" && purchase.docType !== "DN")) return { success: false as const, error: "Transaction or eligible purchase was not found. Refresh and try again." };
      if (row.category !== "SUPPLIER_PAYMENT" || detectDirection(row) !== "DEBIT") return { success: false as const, error: "First review this debit as a supplier payment." };
      const debit = toPaisa(row.debit);
      const gross = purchase.valueExclTax + purchase.salesTax;
      if (!Number.isSafeInteger(gross) || gross <= 0 || debit === null || debit <= 0) return { success: false as const, error: "The transaction or invoice amount is invalid." };
      const current = row.allocations ?? [];
      if (current.length >= 40) return { success: false as const, error: "This transaction has reached its invoice-link limit." };
      if (current.some((a) => a.purchaseId === purchase.id && (a.purchaseFilingId ?? input.filingId) === targetFilingId)) return { success: false as const, error: "This invoice is already linked to this transaction. Remove the link to change its amount." };
      const links = businessBanks.flatMap((upload) => {
        const period = `${upload.filing.periodYear}-${String(upload.filing.periodMonth).padStart(2, "0")}`;
        return statementsOf(upload.grid).flatMap((statement) => statement.rows.flatMap((r) =>
          (r.allocations ?? [])
            .filter((a) => a.purchaseId === purchase.id && (a.purchaseFilingId ?? upload.filingId) === targetFilingId)
            .map((allocation) => ({ allocation, period })),
        ));
      });
      const stalePeriods = [...new Set(links.filter(({ allocation }) => allocation.purchaseSnapshot !== srbPurchaseSnapshot(purchase)).map(({ period }) => period))];
      if (stalePeriods.length) return { success: false as const, error: `This invoice changed after linking in statement month(s) ${stalePeriods.join(", ")}. Remove and review the old links there; submitted months may require reopening.` };
      const rowUsed = current.reduce((sum, a) => sum + a.amountPaisa, 0);
      const invoiceUsed = links.reduce((sum, item) => sum + item.allocation.amountPaisa, 0);
      if (!Number.isSafeInteger(rowUsed) || !Number.isSafeInteger(invoiceUsed) || amount > debit - rowUsed) return { success: false as const, error: "Allocation exceeds the unallocated part of this debit." };
      if (amount > gross - invoiceUsed) return { success: false as const, error: "Allocations exceed the invoice gross amount. Review credit notes, withholding and prior payments separately." };
      const allocationId = randomUUID();
      row.allocations = [...current, { id: allocationId, purchaseId: purchase.id, purchaseFilingId: targetFilingId, purchaseSnapshot: srbPurchaseSnapshot(purchase), purchaseLabel: `${targetFilingId === input.filingId ? "" : `${target.periodYear}-${String(target.periodMonth).padStart(2, "0")} · `}${purchase.supplierName} · ${purchase.docNo}`.slice(0, 220), amountPaisa: amount, createdAt: new Date().toISOString() }];
      await tx.salesTaxUpload.update({ where: { filingId_kind: { filingId: input.filingId, kind: KIND } }, data: { grid: statements as unknown as Prisma.InputJsonValue } });
      await recordBankEvent(tx, userId, input.filingId, "SRB_BANK_INVOICE_LINKED", { statementId: input.statementId, rowId: input.rowId, purchaseId: purchase.id, purchaseFilingId: targetFilingId, allocationId, amountPaisa: amount });
      return { success: true as const, statements };
    });
  } catch { return { success: false as const, error: "Could not save the invoice link." }; }
}

export async function removeSrbBankAllocationAction(filingId: string, statementId: string, rowId: string, allocationId: string) {
  try {
    const userId = await currentUserId();
    return await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "SalesTaxFiling" WHERE id = ${filingId} AND "userId" = ${userId} FOR UPDATE`;
      const filing = await tx.salesTaxFiling.findFirst({ where: { id: filingId, userId, authority: "SRB", status: "DRAFT" }, select: { id: true } });
      if (!filing) return { success: false as const, error: "This SRB month is not an editable draft." };
      const stored = await tx.salesTaxUpload.findUnique({ where: { filingId_kind: { filingId, kind: KIND } }, select: { grid: true } });
      const statements = statementsOf(stored?.grid);
      const row = statements.find((s) => s.id === statementId)?.rows.find((r) => r.id === rowId);
      if (!row?.allocations?.some((a) => a.id === allocationId)) return { success: false as const, error: "Invoice link not found." };
      if (await tx.srbBankEvidence.count({ where: { filingId, userId, statementId, rowId, allocationId } })) return { success: false as const, error: "Remove the attached evidence files before removing this invoice link." };
      const removed = row.allocations.find((a) => a.id === allocationId)!;
      row.allocations = row.allocations.filter((a) => a.id !== allocationId);
      await tx.salesTaxUpload.update({ where: { filingId_kind: { filingId, kind: KIND } }, data: { grid: statements as unknown as Prisma.InputJsonValue } });
      await recordBankEvent(tx, userId, filingId, "SRB_BANK_INVOICE_UNLINKED", { statementId, rowId, allocationId, purchaseId: removed.purchaseId, purchaseFilingId: removed.purchaseFilingId ?? filingId, amountPaisa: removed.amountPaisa });
      return { success: true as const, statements };
    });
  } catch { return { success: false as const, error: "Could not remove the invoice link." }; }
}

export async function saveSrbReceiptLinkAction(filingId:string, statementId:string, rowId:string, saleId:string | null, expectedSnapshot:string, rupees?:string) {
  try {
    const userId = await currentUserId();
    return await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM "SalesTaxFiling" WHERE id = ${filingId} AND "userId" = ${userId} FOR UPDATE`;
      const filing = await tx.salesTaxFiling.findFirst({where:{id:filingId,userId,authority:"SRB",status:"DRAFT"},select:{id:true}});
      if (!filing) return {success:false as const,error:"Choose an editable SRB draft."};
      const bankKey = {filingId_kind:{filingId,kind:KIND}};
      const stored = await tx.salesTaxUpload.findUnique({where:bankKey,select:{grid:true}});
      const statements = statementsOf(stored?.grid);
      const row = statements.find(s=>s.id===statementId)?.rows.find(r=>r.id===rowId);
      if (!row || row.category !== "CUSTOMER_RECEIPT" || detectDirection(row)!=="CREDIT") return {success:false as const,error:"Review this credit as a customer receipt first."};
      const links = receiptLinks(row);
      if (saleId === null) {
        if (!links.some(l=>l.snapshot===expectedSnapshot)) return {success:false as const,error:"Receipt link changed. Reload before removing it."};
        row.receiptLinks = links.filter(l=>l.snapshot!==expectedSnapshot);
      } else {
        if (links.some(l=>l.saleId===saleId)) return {success:false as const,error:"Remove the existing receipt link first."};
        const sales = await tx.salesTaxUpload.findUnique({where:{filingId_kind:{filingId,kind:"SRB_SALES"}},select:{grid:true}});
        const matches = (Array.isArray(sales?.grid) ? sales.grid as unknown as SrbSaleEntry[] : []).filter(s=>s?.id===saleId && s.docType==="SI");
        const sale = matches[0];
        if (matches.length!==1 || srbSaleSnapshot(sale)!==expectedSnapshot) return {success:false as const,error:"Sales invoice changed. Reopen the saved draft before linking."};
        const linked = statements.flatMap(s=>s.rows.flatMap(receiptLinks)).reduce((sum,l)=>sum+(l.saleId===saleId?l.amountPaisa:0),0);
        const remaining = (toPaisa(row.credit) ?? 0) - links.reduce((sum,l)=>sum+l.amountPaisa,0);
        if (rupees !== undefined && !/^\d{1,13}(?:\.\d{1,2})?$/.test(rupees)) return {success:false as const,error:"Enter a positive amount with up to two decimal places."};
        const amount = rupees === undefined ? remaining : toPaisa(rupees);
        if (amount === null || amount > remaining) return {success:false as const,error:"Amount exceeds the unlinked receipt balance."};
        const gross = sale.valueExclTax + sale.salesTax;
        if (!amount || amount<=0 || !Number.isSafeInteger(gross) || !Number.isSafeInteger(linked+amount) || linked+amount>gross) return {success:false as const,error:"This receipt exceeds the unlinked invoice amount."};
        row.receiptLinks=[...links,{saleId,snapshot:expectedSnapshot,amountPaisa:amount}];
      }
      delete row.receiptLink;
      await tx.salesTaxUpload.update({where:bankKey,data:{grid:statements as unknown as Prisma.InputJsonValue}});
      await recordBankEvent(tx,userId,filingId,saleId?"SRB_BANK_INVOICE_LINKED":"SRB_BANK_INVOICE_UNLINKED",{statementId,rowId,saleId});
      return {success:true as const,statements};
    });
  } catch {return {success:false as const,error:"Could not save the receipt link. Reload and try again."};}
}
