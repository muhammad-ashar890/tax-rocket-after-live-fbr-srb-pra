"use server";

import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth/next";
import type { Prisma } from "@prisma/client";

import { authOptions } from "@/lib/auth";
import { SALES_TAX_ENABLED } from "@/lib/feature-flags";
import { prisma } from "@/lib/prisma";
import { consumeRateLimit } from "@/lib/rate-limit";
import {
  detectImageSignature,
  sanitizeDownloadFileName,
} from "@/lib/safe-file-types";
import {
  PRA_BANK_REVIEW_CATEGORIES,
  parseLocalPraBankCsv,
  type PraBankReviewCategory,
} from "@/lib/sales-tax/pra/local-bank-csv";
import {
  decryptPraEvidence,
  encryptPraEvidence,
  getPraEvidenceActiveVersion,
  getPraEvidenceKey,
  type PraEvidenceBinding,
} from "@/lib/sales-tax/pra/evidence-crypto";
import {
  buildPraEvidenceExtractionPrompt,
  parsePraEvidenceExtraction,
} from "@/lib/sales-tax/pra/evidence-extract";
import { parsePraBankXlsx } from "@/lib/sales-tax/pra/bank-statement-xlsx";
import { tryAcquirePraPreparationUpload } from "@/lib/sales-tax/pra/upload-guard";
import { PRA_PREPARATION_WORKSPACE_ENABLED } from "@/lib/sales-tax/pra/rollout";
import {
  PRA_EVIDENCE_CATEGORIES,
  type PraEvidenceCategory,
  type PraPreparationBankStatementInfo,
  type PraPreparationBankTransactionInfo,
  type PraPreparationDraftDetails,
  type PraPreparationDraftInfo,
  type PraPreparationEvidenceInfo,
  type PraPreparationEvidenceLinkInfo,
} from "@/lib/sales-tax/pra/types";

const ROUTE = "/tax/sales-tax/pra";
const MAX_DRAFTS_PER_USER = 100;
const MAX_STATEMENTS_PER_DRAFT = 10;
const MAX_TRANSACTIONS_PER_DRAFT = 5000;
const MAX_CSV_BYTES = 2 * 1024 * 1024;
const MAX_EVIDENCE_BYTES = 4 * 1024 * 1024;
const MAX_EVIDENCE_FILES_PER_DRAFT = 40;
const MAX_EVIDENCE_TOTAL_BYTES_PER_DRAFT = 40 * 1024 * 1024;
const MAX_LINKS_PER_TRANSACTION = 8;
const MAX_REVIEW_NOTE_LENGTH = 280;

const EVIDENCE_CATEGORY_LABELS: Record<PraEvidenceCategory, string> = {
  SALES: "Sales/service evidence",
  PURCHASES: "Purchase/expense evidence",
  WITHHOLDING: "Withholding evidence",
  TAX_PAYMENT: "Tax payment evidence",
  REFUND: "Refund/correction evidence",
  OTHER: "Other supporting evidence",
};

const BANK_REVIEW_CATEGORY_VALUES = new Set<string>(
  PRA_BANK_REVIEW_CATEGORIES.map((category) => category.value),
);
const EVIDENCE_CATEGORY_VALUES = new Set<string>(PRA_EVIDENCE_CATEGORIES);

type ActionError = { success: false; error: string };

async function currentUserId(): Promise<string | null> {
  // Sales Tax module gate — see lib/feature-flags.ts.
  if (!SALES_TAX_ENABLED) throw new Error("Not available");
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) return null;
  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
    select: { id: true },
  });
  return user?.id ?? null;
}

function cleanText(value: unknown, maxLength: number): string {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, maxLength);
}

function parseDateOnly(value: unknown): Date | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    return null;
  }
  return parsed;
}

function dateOnly(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function isoOrNull(value: Date | null): string | null {
  return value ? value.toISOString() : null;
}

function isValidId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 200;
}

function availabilityError(): ActionError | null {
  return PRA_PREPARATION_WORKSPACE_ENABLED
    ? null
    : { success: false, error: "The PRA preparation workspace is not enabled." };
}

async function recordPraEvent(
  tx: Prisma.TransactionClient,
  userId: string,
  draftId: string,
  eventType: string,
  data: Record<string, string | number | boolean | null>,
) {
  await tx.taxAuditEvent.create({
    data: {
      userId,
      praPreparationDraftId: draftId,
      eventType,
      eventDataJson: JSON.stringify(data),
    },
  });
}

function serializeEvidence(row: {
  id: string;
  category: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: Date;
}): PraPreparationEvidenceInfo {
  return {
    id: row.id,
    category: row.category as PraEvidenceCategory,
    fileName: row.fileName,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    createdAt: row.createdAt.toISOString(),
    downloadUrl: `/api/pra-preparation/evidence/${encodeURIComponent(row.id)}`,
  };
}

function serializeTransaction(row: any): PraPreparationBankTransactionInfo {
  return {
    id: row.id,
    sourceRow: row.sourceRow,
    dateText: row.dateText,
    description: row.description,
    debitText: row.debitText,
    creditText: row.creditText,
    category: row.category,
    allocationCount: row._count?.allocations ?? 0,
    reviewNote: row.reviewNote,
    reviewedAt: isoOrNull(row.reviewedAt),
    evidenceLinks: (row.evidenceLinks ?? []).map((link: any): PraPreparationEvidenceLinkInfo => ({
      id: link.id,
      note: link.note,
      evidence: serializeEvidence(link.evidence),
    })),
  };
}

function serializeStatement(row: any): PraPreparationBankStatementInfo {
  let warnings: string[] = [];
  try {
    const parsed = JSON.parse(row.warningsJson ?? "[]");
    if (Array.isArray(parsed)) warnings = parsed.filter((value) => typeof value === "string").slice(0, 50);
  } catch {
    warnings = [];
  }
  return {
    id: row.id,
    fileName: row.fileName,
    bankName:row.bankName, accountLabel:row.accountLabel,
    sha256: row.sha256,
    rowCount: row.rowCount,
    warnings,
    createdAt: row.createdAt.toISOString(),
    transactions: (row.transactions ?? []).map(serializeTransaction),
  };
}

function serializeDraftSummary(row: any): PraPreparationDraftInfo {
  const transactionCount = row._count?.transactions ??
    (row.statements ?? []).reduce((total: number, statement: any) => total + statement.rowCount, 0);
  return {
    id: row.id,
    salesTaxFilingId: row.salesTaxFilingId ?? null,
    businessName: row.businessName,
    registrationNo: row.registrationNo,
    branchBusinessId: row.branchBusinessId,
    serviceDescription: row.serviceDescription,
    periodStart: dateOnly(row.periodStart),
    periodEnd: dateOnly(row.periodEnd),
    // Historical markers are not a trustworthy representation of the current screen.
    // Keep the stored value intact but do not expose it as an active status.
    reviewedAt: null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    statementCount: row._count?.statements ?? (row.statements?.length ?? 0),
    transactionCount,
    evidenceCount: row._count?.evidence ?? (row.evidence?.length ?? 0),
  };
}

export async function getPraPreparationDraftsAction(offset: number = 0) {
  try {
    const unavailable = availabilityError();
    if (unavailable) return unavailable;
    const userId = await currentUserId();
    if (!userId) return { success: false as const, error: "Sign in to load PRA preparation drafts." };
    if (!Number.isSafeInteger(offset) || offset < 0 || offset > 1_000_000) return { success: false as const, error: "Invalid draft list page. Return to the first page." };

    const rows = await prisma.praPreparationDraft.findMany({
      where: { userId },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      skip: offset,
      take: 26,
      select: {
        id: true,
        salesTaxFilingId: true,
        businessName: true,
        registrationNo: true,
        branchBusinessId: true,
        serviceDescription: true,
        periodStart: true,
        periodEnd: true,
        reviewedAt: true,
        createdAt: true,
        updatedAt: true,
        _count: { select: { statements: true, transactions: true, evidence: true } },
      },
    });
    return { success: true as const, drafts: rows.slice(0, 25).map(serializeDraftSummary), nextOffset: rows.length > 25 ? offset + 25 : null };
  } catch {
    return { success: false as const, error: "Could not load your saved PRA preparation drafts." };
  }
}

export async function getPraPreparationDraftAction(draftId: string) {
  try {
    const unavailable = availabilityError();
    if (unavailable) return unavailable;
    const userId = await currentUserId();
    if (!userId) return { success: false as const, error: "Sign in to open this PRA preparation draft." };
    if (!isValidId(draftId)) return { success: false as const, error: "Choose a valid preparation draft." };

    const row = await prisma.praPreparationDraft.findFirst({
      where: { id: draftId, userId },
      include: {
        _count: { select: { statements: true, transactions: true, evidence: true } },
        statements: {
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          include: {
            transactions: {
              orderBy: [{ sourceRow: "asc" }, { id: "asc" }],
              include: {
                _count: { select: { allocations: true } },
                evidenceLinks: {
                  orderBy: [{ createdAt: "asc" }, { id: "asc" }],
                  include: {
                    evidence: {
                      select: { id: true, category: true, fileName: true, mimeType: true, sizeBytes: true, createdAt: true },
                    },
                  },
                },
              },
            },
          },
        },
        evidence: {
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          select: { id: true, category: true, fileName: true, mimeType: true, sizeBytes: true, createdAt: true },
        },
      },
    });
    if (!row) return { success: false as const, error: "This preparation draft was not found." };

    const summary = serializeDraftSummary(row);
    const draft: PraPreparationDraftDetails = {
      ...summary,
      statements: row.statements.map(serializeStatement),
      evidence: row.evidence.map(serializeEvidence),
    };
    return { success: true as const, draft };
  } catch {
    return { success: false as const, error: "Could not open this PRA preparation draft." };
  }
}

export async function savePraPreparationDraftAction(input: {
  draftId?: string | null;
  businessName?: unknown;
  registrationNo?: unknown;
  branchBusinessId?: unknown;
  serviceDescription?: unknown;
  periodStart?: unknown;
  periodEnd?: unknown;
}) {
  try {
    const unavailable = availabilityError();
    if (unavailable) return unavailable;
    const userId = await currentUserId();
    if (!userId) return { success: false as const, error: "Sign in to save a PRA preparation draft." };

    const businessName = cleanText(input?.businessName, 120);
    const registrationNo = cleanText(input?.registrationNo, 80);
    const branchBusinessId = cleanText(input?.branchBusinessId, 80) || null;
    const serviceDescription = cleanText(input?.serviceDescription, 160) || null;
    const periodStart = parseDateOnly(input?.periodStart);
    const periodEnd = parseDateOnly(input?.periodEnd);
    if (!businessName) return { success: false as const, error: "Enter the business / registered person name." };
    if (!registrationNo) return { success: false as const, error: "Enter the PRA registration number shown on your profile/certificate." };
    if (!periodStart || !periodEnd || periodEnd.getTime() < periodStart.getTime()) {
      return { success: false as const, error: "Enter valid working-period dates; the end date cannot be before the start date." };
    }

    const values = { businessName, registrationNo, branchBusinessId, serviceDescription, periodStart, periodEnd, reviewedAt: null };
    if (input?.draftId && !isValidId(input.draftId)) {
      return { success: false as const, error: "Choose a valid preparation draft." };
    }

    const draftId = await prisma.$transaction(async (tx) => {
      // Serialize setup changes with monthly PRA linking for this owner.
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`pra-draft:${userId}`}, 0))::text`;
      if (input?.draftId) {
        await tx.$queryRaw`SELECT "id" FROM "PraPreparationDraft" WHERE "id" = ${input.draftId} AND "userId" = ${userId} FOR UPDATE`;
        const existing = await tx.praPreparationDraft.findFirst({
          where: { id: input.draftId, userId },
          select: { id: true, salesTaxFilingId: true, businessName: true, registrationNo: true, periodStart: true, periodEnd: true },
        });
        if (!existing) return null;
        if (existing.salesTaxFilingId && (existing.businessName !== businessName || existing.registrationNo !== registrationNo || existing.periodStart.getTime() !== periodStart.getTime() || existing.periodEnd.getTime() !== periodEnd.getTime())) return "LINKED_IDENTITY";
        await tx.praPreparationDraft.update({ where: { id: existing.id }, data: values });
        await recordPraEvent(tx, userId, existing.id, "PRA_PREPARATION_PROFILE_SAVED", {
          changedSections: "business_period",
        });
        return existing.id;
      }

      const count = await tx.praPreparationDraft.count({ where: { userId } });
      if (count >= MAX_DRAFTS_PER_USER) return "LIMIT_REACHED";
      const created = await tx.praPreparationDraft.create({ data: { userId, ...values } });
      await recordPraEvent(tx, userId, created.id, "PRA_PREPARATION_DRAFT_CREATED", {
        changedSections: "business_period",
      });
      return created.id;
    });

    if (draftId === "LINKED_IDENTITY") return { success: false as const, error: "Business and period cannot be changed on a linked PRA draft." };
    if (draftId === "LIMIT_REACHED") return { success: false as const, error: "You have reached the saved preparation draft limit. Delete an unused draft before creating another." };
    if (!draftId) return { success: false as const, error: "This preparation draft was not found." };
    revalidatePath(ROUTE);
    return { success: true as const, draftId };
  } catch {
    return { success: false as const, error: "Could not save this PRA preparation draft." };
  }
}

function parseSafeCsvBytes(bytes: Buffer): { ok: true; text: string } | ActionError {
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    if (bytes.some((byte) => byte < 32 && byte !== 9 && byte !== 10 && byte !== 13)) {
      return { success: false, error: "Use a plain UTF-8 CSV; binary files cannot be imported as a statement." };
    }
    return { ok: true, text };
  } catch {
    return { success: false, error: "Use a plain UTF-8 CSV file." };
  }
}

export async function importPraBankStatementAction(formData: FormData) {
  let release: (() => void) | null = null;
  try {
    const unavailable = availabilityError();
    if (unavailable) return unavailable;
    const userId = await currentUserId();
    if (!userId) return { success: false as const, error: "Sign in to import a bank statement." };
    const draftId = String(formData.get("draftId") ?? "");
    const bankName = String(formData.get("bankName") ?? "").trim();
    const accountLabel = String(formData.get("accountLabel") ?? "").trim();
    if (bankName.length > 80 || accountLabel.length > 80)
      return { success:false as const,error:"Bank name and account label must be 80 characters or fewer." };
    const file = formData.get("file");
    if (!isValidId(draftId)) return { success: false as const, error: "Save the preparation setup before importing a statement." };
    if (typeof File === "undefined" || !(file instanceof File) || !file.size || file.size > MAX_CSV_BYTES) {
      return { success: false as const, error: "Choose a non-empty CSV or XLSX up to 2 MiB." };
    }
    const isXlsx = file.name.toLowerCase().endsWith(".xlsx");
    if (!isXlsx && !file.name.toLowerCase().endsWith(".csv")) {
      return { success: false as const, error: "Choose a CSV or standard XLSX statement." };
    }
    const draft = await prisma.praPreparationDraft.findFirst({ where: { id: draftId, userId }, select: { id: true } });
    if (!draft) return { success: false as const, error: "This preparation draft was not found." };

    const budget = consumeRateLimit(`pra-bank-csv:${userId}`, 12, 10 * 60 * 1000);
    if (!budget.allowed) return { success: false as const, error: `Too many statement imports. Try again in ${budget.retryAfterSeconds} seconds.` };
    release = tryAcquirePraPreparationUpload();
    if (!release) return { success: false as const, error: "Another preparation upload is in progress. Wait a moment and try again." };

    const bytes = Buffer.from(await file.arrayBuffer());
    if (bytes.length !== file.size || bytes.length > MAX_CSV_BYTES) return { success: false as const, error: "The uploaded statement size could not be verified." };
    let parsed: ReturnType<typeof parseLocalPraBankCsv>;
    if (isXlsx) {
      parsed = await parsePraBankXlsx(bytes);
    } else {
      const safeText = parseSafeCsvBytes(bytes);
      if ("success" in safeText) return safeText;
      parsed = parseLocalPraBankCsv(safeText.text);
    }
    if (parsed.ok === false) return { success: false as const, error: parsed.error };
    const fileName = sanitizeDownloadFileName(file.name);
    const sha256 = createHash("sha256").update(bytes).digest("hex");

    const saved = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "PraPreparationDraft" WHERE "id" = ${draftId} AND "userId" = ${userId} FOR UPDATE`;
      const ownedDraft = await tx.praPreparationDraft.findFirst({ where: { id: draftId, userId }, select: { id: true } });
      if (!ownedDraft) return { error: "This preparation draft was not found." } as const;
      const duplicate = await tx.praPreparationBankStatement.findFirst({ where: { draftId, userId, sha256 }, select: { id: true } });
      if (duplicate) return { error: "This exact statement file is already imported in this preparation draft." } as const;
      const [statementCount, transactionCount] = await Promise.all([
        tx.praPreparationBankStatement.count({ where: { draftId, userId } }),
        tx.praPreparationBankTransaction.count({ where: { draftId, userId } }),
      ]);
      if (statementCount >= MAX_STATEMENTS_PER_DRAFT) return { error: "This draft has reached the 10 statement limit." } as const;
      if (transactionCount + parsed.rows.length > MAX_TRANSACTIONS_PER_DRAFT) return { error: "This draft has reached the 5,000 transaction-row limit." } as const;

      const statementId = randomUUID();
      const transactions = parsed.rows.map((row, index) => ({
        id: randomUUID(),
        userId,
        draftId,
        statementId,
        sourceRow: index + 1,
        dateText: row.date || null,
        description: row.description.slice(0, 800),
        debitText: row.debit || null,
        creditText: row.credit || null,
        category: "UNREVIEWED",
      }));
      await tx.praPreparationBankStatement.create({
        data: { id: statementId, userId, draftId, fileName, bankName, accountLabel, sha256, rowCount: transactions.length, warningsJson: JSON.stringify(parsed.warnings.slice(0, 50)) },
      });
      await tx.praPreparationBankTransaction.createMany({ data: transactions });
      await tx.praPreparationDraft.update({ where: { id: draftId }, data: { reviewedAt: null } });
      await recordPraEvent(tx, userId, draftId, isXlsx ? "PRA_PREPARATION_BANK_XLSX_IMPORTED" : "PRA_PREPARATION_BANK_CSV_IMPORTED", {
        statementId,
        rowCount: transactions.length,
        digestPrefix: sha256.slice(0, 12),
      });
      return {
        statement: {
          id: statementId,
          fileName, bankName, accountLabel,
          sha256,
          rowCount: transactions.length,
          warnings: parsed.warnings,
          createdAt: new Date().toISOString(),
          transactions: transactions.map((row): PraPreparationBankTransactionInfo => ({
            id: row.id,
            sourceRow: row.sourceRow,
            dateText: row.dateText,
            description: row.description,
            debitText: row.debitText,
            creditText: row.creditText,
            category: row.category,
            reviewNote: null,
            reviewedAt: null,
            evidenceLinks: [],
          })),
        },
        warnings: parsed.warnings,
      } as const;
    });
    if ("error" in saved) return { success: false as const, error: saved.error };
    revalidatePath(ROUTE);
    return { success: true as const, statement: saved.statement, warnings: saved.warnings };
  } catch {
    return { success: false as const, error: "Could not import this statement. Check the file and columns, then try again." };
  } finally {
    release?.();
  }
}

export async function savePraBankTransactionReviewAction(input: {
  draftId: string;
  transactionId: string;
  category: string;
  note?: string | null;
}) {
  try {
    const unavailable = availabilityError();
    if (unavailable) return unavailable;
    const userId = await currentUserId();
    if (!userId) return { success: false as const, error: "Sign in to save this bank-row review." };
    if (!isValidId(input?.draftId) || !isValidId(input?.transactionId)) return { success: false as const, error: "Choose a valid bank row." };
    if (!BANK_REVIEW_CATEGORY_VALUES.has(String(input.category))) return { success: false as const, error: "Choose one of the review labels shown." };
    const category = input.category as PraBankReviewCategory;
    const note = cleanText(input.note, MAX_REVIEW_NOTE_LENGTH) || null;

    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "PraPreparationDraft" WHERE "id" = ${input.draftId} AND "userId" = ${userId} FOR UPDATE`;
      const row = await tx.praPreparationBankTransaction.findFirst({
        where: { id: input.transactionId, draftId: input.draftId, userId },
        select: { id: true, category:true, statementId: true, allocations: { take: 1, select: { workpaperId: true } } },
      });
      if (!row) return false;
      if (row.allocations?.length && category !== row.category) return "ALLOCATED";
      await tx.praPreparationBankTransaction.update({
        where: { id: row.id },
        data: { category, reviewNote: note, reviewedAt: category === "UNREVIEWED" ? null : new Date() },
      });
      await tx.praPreparationDraft.update({ where: { id: input.draftId }, data: { reviewedAt: null } });
      await recordPraEvent(tx, userId, input.draftId, "PRA_PREPARATION_BANK_ROW_REVIEWED", {
        transactionId: row.id,
        statementId: row.statementId,
        category,
        hasNote: Boolean(note),
      });
      return true;
    });
    if (result === "ALLOCATED") return { success: false as const, error: "Remove this payment split before changing the label." };
    if (!result) return { success: false as const, error: "This bank row was not found in your preparation draft." };
    revalidatePath(ROUTE);
    return { success: true as const };
  } catch {
    return { success: false as const, error: "Could not save this bank-row review." };
  }
}

function detectedEvidenceMime(fileName: string, bytes: Buffer): string | null {
  const lower = fileName.toLowerCase();
  const detected = detectImageSignature(bytes);
  if (lower.endsWith(".pdf") && detected === "application/pdf") return "application/pdf";
  if (lower.endsWith(".png") && detected === "image/png") return "image/png";
  if ((lower.endsWith(".jpg") || lower.endsWith(".jpeg")) && detected === "image/jpeg") return "image/jpeg";
  return null;
}

export async function uploadPraPreparationEvidenceAction(formData: FormData) {
  let release: (() => void) | null = null;
  try {
    const unavailable = availabilityError();
    if (unavailable) return unavailable;
    const userId = await currentUserId();
    if (!userId) return { success: false as const, error: "Sign in to save supporting evidence." };
    const draftId = String(formData.get("draftId") ?? "");
    const categoryValue = String(formData.get("category") ?? "");
    const file = formData.get("file");
    if (!isValidId(draftId) || !EVIDENCE_CATEGORY_VALUES.has(categoryValue)) return { success: false as const, error: "Choose a saved draft and an evidence category." };
    if (typeof File === "undefined" || !(file instanceof File) || !file.size || file.size > MAX_EVIDENCE_BYTES) {
      return { success: false as const, error: "Choose a non-empty PDF, JPG or PNG up to 4 MiB." };
    }
    const draft = await prisma.praPreparationDraft.findFirst({ where: { id: draftId, userId }, select: { id: true } });
    if (!draft) return { success: false as const, error: "This preparation draft was not found." };

    const version = getPraEvidenceActiveVersion();
    const key = version ? getPraEvidenceKey(version) : null;
    const previousKey = version === 2 ? getPraEvidenceKey(1) : null;
    if (!version || !key || (previousKey && timingSafeEqual(previousKey, key))) {
      return { success: false as const, error: "Encrypted evidence storage is not configured. Contact your administrator before uploading files." };
    }
    const budget = consumeRateLimit(`pra-preparation-evidence:${userId}`, 30, 10 * 60 * 1000);
    if (!budget.allowed) return { success: false as const, error: `Too many evidence uploads. Try again in ${budget.retryAfterSeconds} seconds.` };
    release = tryAcquirePraPreparationUpload();
    if (!release) return { success: false as const, error: "Another preparation upload is in progress. Wait a moment and try again." };

    const bytes = Buffer.from(await file.arrayBuffer());
    const mimeType = detectedEvidenceMime(file.name, bytes);
    if (bytes.length !== file.size || !mimeType) return { success: false as const, error: "File signature does not match a supported PDF, JPG or PNG." };
    const fileName = sanitizeDownloadFileName(file.name);
    const category = categoryValue as PraEvidenceCategory;
    const id = randomUUID();
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    const binding: PraEvidenceBinding = { id, userId, draftId, category, fileName, mimeType, sizeBytes: bytes.length };
    const content = encryptPraEvidence(bytes, binding, key, version);

    const saved = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "PraPreparationDraft" WHERE "id" = ${draftId} AND "userId" = ${userId} FOR UPDATE`;
      const ownedDraft = await tx.praPreparationDraft.findFirst({ where: { id: draftId, userId }, select: { id: true } });
      if (!ownedDraft) return { error: "This preparation draft was not found." } as const;
      const [duplicate, evidenceCount, evidenceBytes] = await Promise.all([
        tx.praPreparationEvidence.findFirst({ where: { draftId, userId, sha256 }, select: { id: true } }),
        tx.praPreparationEvidence.count({ where: { draftId, userId } }),
        tx.praPreparationEvidence.aggregate({ where: { draftId, userId }, _sum: { sizeBytes: true } }),
      ]);
      if (duplicate) return { error: "This exact evidence file is already attached to this preparation draft." } as const;
      if (evidenceCount >= MAX_EVIDENCE_FILES_PER_DRAFT) return { error: "This preparation draft has reached the 40-file evidence limit." } as const;
      if ((evidenceBytes._sum.sizeBytes ?? 0) + bytes.length > MAX_EVIDENCE_TOTAL_BYTES_PER_DRAFT) return { error: "This preparation draft has reached the 40 MiB total evidence limit." } as const;
      const created = await tx.praPreparationEvidence.create({
        data: { ...binding, sha256, storageVersion: version, content: new Uint8Array(content) },
        select: { id: true, category: true, fileName: true, mimeType: true, sizeBytes: true, createdAt: true },
      });
      await tx.praPreparationDraft.update({ where: { id: draftId }, data: { reviewedAt: null } });
      await recordPraEvent(tx, userId, draftId, "PRA_PREPARATION_EVIDENCE_ADDED", {
        evidenceId: created.id,
        category,
        sizeBytes: bytes.length,
        digestPrefix: sha256.slice(0, 12),
      });
      return { evidence: serializeEvidence(created) } as const;
    });
    if ("error" in saved) return { success: false as const, error: saved.error };
    revalidatePath(ROUTE);
    return { success: true as const, evidence: saved.evidence };
  } catch {
    return { success: false as const, error: "Could not securely save this evidence file." };
  } finally {
    release?.();
  }
}

/**
 * Sends one already-encrypted, owner-scoped evidence file to Gemini only after
 * an explicit user request. The plaintext is decrypted in memory and is never
 * written back; extracted values are returned for on-screen review only.
 */
export async function extractPraEvidenceFieldsAction(evidenceId: string) {
  try {
    const unavailable = availabilityError();
    if (unavailable) return unavailable;
    const userId = await currentUserId();
    if (!userId) return { success: false as const, error: "Sign in to extract fields from this evidence." };
    if (!isValidId(evidenceId)) return { success: false as const, error: "Choose a valid evidence file." };

    const budget = consumeRateLimit(`pra-evidence-extract:${userId}`, 8, 10 * 60 * 1000);
    if (!budget.allowed) return { success: false as const, error: `Too many extraction requests. Try again in ${budget.retryAfterSeconds} seconds.` };

    const row = await prisma.praPreparationEvidence.findFirst({
      where: { id: evidenceId, userId },
      select: {
        id: true,
        userId: true,
        draftId: true,
        category: true,
        fileName: true,
        mimeType: true,
        sizeBytes: true,
        sha256: true,
        storageVersion: true,
        content: true,
      },
    });
    if (!row) return { success: false as const, error: "This evidence file was not found in your account." };
    if (!EVIDENCE_CATEGORY_VALUES.has(row.category)) return { success: false as const, error: "This evidence category is not supported for extraction." };
    if (row.mimeType !== "application/pdf" && row.mimeType !== "image/jpeg" && row.mimeType !== "image/png") {
      return { success: false as const, error: "Only PDF, JPG or PNG evidence can be extracted." };
    }

    const version = row.storageVersion === 1 || row.storageVersion === 2 ? row.storageVersion : null;
    const key = version ? getPraEvidenceKey(version) : null;
    if (!version || !key) return { success: false as const, error: "Encrypted evidence cannot be opened because its storage key is unavailable." };
    const binding: PraEvidenceBinding = {
      id: row.id,
      userId: row.userId,
      draftId: row.draftId,
      category: row.category,
      fileName: row.fileName,
      mimeType: row.mimeType,
      sizeBytes: row.sizeBytes,
    };
    const bytes = decryptPraEvidence(row.content, binding, key, version);
    const digest = createHash("sha256").update(bytes).digest("hex");
    if (bytes.length !== row.sizeBytes || digest !== row.sha256) {
      return { success: false as const, error: "Evidence integrity check failed. The file was not sent for extraction." };
    }
    const detectedMime = detectImageSignature(bytes);
    if (detectedMime !== row.mimeType) {
      return { success: false as const, error: "The saved file signature does not match its evidence type." };
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) return { success: false as const, error: "AI extraction needs GEMINI_API_KEY. You can still review the saved file manually." };
    const model = new GoogleGenerativeAI(apiKey).getGenerativeModel({
      model: process.env.GEMINI_MODEL || "gemini-3.5-flash",
      generationConfig: { responseMimeType: "application/json", maxOutputTokens: 2048, temperature: 0 },
    });
    const result = await model.generateContent([
      { text: buildPraEvidenceExtractionPrompt(row.category) },
      { inlineData: { data: bytes.toString("base64"), mimeType: row.mimeType } },
    ], { timeout: 20_000 });
    const extraction = parsePraEvidenceExtraction(result.response.text());
    if (!extraction) return { success: false as const, error: "AI did not return a safe field list. Compare the document manually." };
    return {
      success: true as const,
      extraction,
      message: "Extracted suggestions are shown for this screen only; they are not saved or used to calculate tax.",
    };
  } catch {
    return { success: false as const, error: "Could not extract this evidence. The original remains saved; review it manually." };
  }
}

export async function deletePraPreparationEvidenceAction(draftId: string, evidenceId: string) {
  try {
    const unavailable = availabilityError();
    if (unavailable) return unavailable;
    const userId = await currentUserId();
    if (!userId) return { success: false as const, error: "Sign in to remove supporting evidence." };
    if (!isValidId(draftId) || !isValidId(evidenceId)) return { success: false as const, error: "Choose a valid evidence file." };
    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "PraPreparationDraft" WHERE "id" = ${draftId} AND "userId" = ${userId} FOR UPDATE`;
      const evidence = await tx.praPreparationEvidence.findFirst({ where: { id: evidenceId, draftId, userId }, select: { id: true, category: true, sizeBytes: true } });
      if (!evidence) return false;
      const linkCount = await tx.praPreparationEvidenceLink.count({ where: { evidenceId: evidence.id, draftId, userId } });
      await recordPraEvent(tx, userId, draftId, "PRA_PREPARATION_EVIDENCE_REMOVED", {
        evidenceId: evidence.id,
        category: evidence.category,
        sizeBytes: evidence.sizeBytes,
        removedLinkCount: linkCount,
      });
      await tx.praPreparationEvidence.delete({ where: { id: evidence.id } });
      await tx.praPreparationDraft.update({ where: { id: draftId }, data: { reviewedAt: null } });
      return true;
    });
    if (!result) return { success: false as const, error: "This evidence file was not found." };
    revalidatePath(ROUTE);
    return { success: true as const };
  } catch {
    return { success: false as const, error: "Could not remove this evidence file." };
  }
}

export async function linkPraEvidenceToBankRowAction(input: {
  draftId: string;
  transactionId: string;
  evidenceId: string;
  note?: string | null;
}) {
  try {
    const unavailable = availabilityError();
    if (unavailable) return unavailable;
    const userId = await currentUserId();
    if (!userId) return { success: false as const, error: "Sign in to link evidence." };
    if (!isValidId(input?.draftId) || !isValidId(input?.transactionId) || !isValidId(input?.evidenceId)) return { success: false as const, error: "Choose a bank row and an evidence file from this draft." };
    const note = cleanText(input.note, MAX_REVIEW_NOTE_LENGTH) || null;

    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "PraPreparationDraft" WHERE "id" = ${input.draftId} AND "userId" = ${userId} FOR UPDATE`;
      const [bankRow, evidence] = await Promise.all([
        tx.praPreparationBankTransaction.findFirst({ where: { id: input.transactionId, draftId: input.draftId, userId }, select: { id: true } }),
        tx.praPreparationEvidence.findFirst({ where: { id: input.evidenceId, draftId: input.draftId, userId }, select: { id: true } }),
      ]);
      if (!bankRow || !evidence) return { error: "The bank row or evidence file was not found in this preparation draft." } as const;
      const existing = await tx.praPreparationEvidenceLink.findFirst({ where: { transactionId: bankRow.id, evidenceId: evidence.id, draftId: input.draftId, userId }, select: { id: true } });
      if (existing) return { error: "This evidence is already linked to that bank row." } as const;
      const linkCount = await tx.praPreparationEvidenceLink.count({ where: { transactionId: bankRow.id, draftId: input.draftId, userId } });
      if (linkCount >= MAX_LINKS_PER_TRANSACTION) return { error: "This bank row has reached the evidence-link limit." } as const;
      const link = await tx.praPreparationEvidenceLink.create({ data: { userId, draftId: input.draftId, transactionId: bankRow.id, evidenceId: evidence.id, note }, select: { id: true } });
      await tx.praPreparationDraft.update({ where: { id: input.draftId }, data: { reviewedAt: null } });
      await recordPraEvent(tx, userId, input.draftId, "PRA_PREPARATION_EVIDENCE_LINKED", {
        linkId: link.id,
        transactionId: bankRow.id,
        evidenceId: evidence.id,
        hasNote: Boolean(note),
      });
      return { ok: true, linkId: link.id } as const;
    });
    if ("error" in result) return { success: false as const, error: result.error };
    revalidatePath(ROUTE);
    return { success: true as const, linkId: result.linkId };
  } catch {
    return { success: false as const, error: "Could not link this evidence to the bank row." };
  }
}

export async function unlinkPraEvidenceFromBankRowAction(draftId: string, linkId: string) {
  try {
    const unavailable = availabilityError();
    if (unavailable) return unavailable;
    const userId = await currentUserId();
    if (!userId) return { success: false as const, error: "Sign in to remove this evidence link." };
    if (!isValidId(draftId) || !isValidId(linkId)) return { success: false as const, error: "Choose a valid evidence link." };
    const removed = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "PraPreparationDraft" WHERE "id" = ${draftId} AND "userId" = ${userId} FOR UPDATE`;
      const link = await tx.praPreparationEvidenceLink.findFirst({ where: { id: linkId, draftId, userId }, select: { id: true, transactionId: true, evidenceId: true } });
      if (!link) return false;
      await tx.praPreparationEvidenceLink.delete({ where: { id: link.id } });
      await tx.praPreparationDraft.update({ where: { id: draftId }, data: { reviewedAt: null } });
      await recordPraEvent(tx, userId, draftId, "PRA_PREPARATION_EVIDENCE_UNLINKED", {
        linkId: link.id,
        transactionId: link.transactionId,
        evidenceId: link.evidenceId,
      });
      return true;
    });
    if (!removed) return { success: false as const, error: "This evidence link was not found." };
    revalidatePath(ROUTE);
    return { success: true as const };
  } catch {
    return { success: false as const, error: "Could not remove this evidence link." };
  }
}

export async function deletePraBankStatementAction(draftId: string, statementId: string) {
  try {
    const unavailable = availabilityError();
    if (unavailable) return unavailable;
    const userId = await currentUserId();
    if (!userId) return { success: false as const, error: "Sign in to remove this statement." };
    if (!isValidId(draftId) || !isValidId(statementId)) return { success: false as const, error: "Choose a valid bank statement." };
    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "PraPreparationDraft" WHERE "id" = ${draftId} AND "userId" = ${userId} FOR UPDATE`;
      const statement = await tx.praPreparationBankStatement.findFirst({ where: { id: statementId, draftId, userId }, select: { id: true, rowCount: true, fileName: true } });
      if (!statement) return false;
      const linkCount = await tx.praPreparationEvidenceLink.count({ where: { draftId, userId, transaction: { statementId } } });
      await recordPraEvent(tx, userId, draftId, "PRA_PREPARATION_BANK_STATEMENT_REMOVED", {
        statementId: statement.id,
        rowCount: statement.rowCount,
        linkedEvidenceCount: linkCount,
      });
      await tx.praPreparationBankStatement.delete({ where: { id: statement.id } });
      await tx.praPreparationDraft.update({ where: { id: draftId }, data: { reviewedAt: null } });
      return true;
    });
    if (!result) return { success: false as const, error: "This bank statement was not found." };
    revalidatePath(ROUTE);
    return { success: true as const };
  } catch {
    return { success: false as const, error: "Could not remove this bank statement." };
  }
}

/** The legacy token did not certify which data had actually been displayed.
 * Keep old action names fail-closed for stale clients; no database write occurs.
 * Do not re-enable until one consistent visible snapshot and its concurrency
 * contract (including capital dependencies) have been independently tested.
 */
export async function refreshPraReviewStateTokenAction(_draftId: string) {
  return { success: false as const, error: "Local checklist review is temporarily unavailable while the review screen is being rebuilt." };
}

export async function markPraPreparationReviewedAction(_draftId: string, _expectedStateToken?: string) {
  return { success: false as const, error: "Local checklist review is temporarily unavailable while the review screen is being rebuilt. Nothing was marked reviewed." };
}

export async function deletePraPreparationDraftAction(draftId: string) {
  try {
    const unavailable = availabilityError();
    if (unavailable) return unavailable;
    const userId = await currentUserId();
    if (!userId) return { success: false as const, error: "Sign in to delete this preparation draft." };
    if (!isValidId(draftId)) return { success: false as const, error: "Choose a valid preparation draft." };
    const deleted = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`pra-draft:${userId}`}, 0))::text`;
      await tx.$queryRaw`SELECT "id" FROM "PraPreparationDraft" WHERE "id" = ${draftId} AND "userId" = ${userId} FOR UPDATE`;
      const draft = await tx.praPreparationDraft.findFirst({ where: { id: draftId, userId }, select: { id: true, salesTaxFilingId: true } });
      if (!draft) return false;
      if (draft.salesTaxFilingId) return "LINKED";
      await recordPraEvent(tx, userId, draft.id, "PRA_PREPARATION_DRAFT_DELETED", {
        relatedRecordsDeleted: true,
      });
      await tx.praPreparationDraft.delete({ where: { id: draft.id } });
      return true;
    });
    if (deleted === "LINKED") return { success: false as const, error: "This PRA draft is linked to a return and cannot be deleted here." };
    if (!deleted) return { success: false as const, error: "This preparation draft was not found." };
    revalidatePath(ROUTE);
    return { success: true as const };
  } catch {
    return { success: false as const, error: "Could not delete this preparation draft." };
  }
}

export async function suggestPraStatementWithAi(draftId:string,statementId:string) {
  try {
    const unavailable=availabilityError();
    if (unavailable) return unavailable;
    const userId=await currentUserId();
    if (!userId || !isValidId(draftId) || !isValidId(statementId)) return {success:false as const,error:"Choose a saved statement."};
    if (!process.env.GEMINI_API_KEY?.trim()) return {success:false as const,error:"Gemini is not configured. Local suggestions are available."};
    const records=await prisma.praPreparationBankTransaction.findMany({where:{userId,draftId,statementId,category:"UNREVIEWED"},orderBy:{sourceRow:"asc"},take:2000});
    const {suggestPraBankReview}=await import("@/lib/sales-tax/pra/bank-review-suggestion");
    const {refineUnclearBankRows}=await import("@/lib/sales-tax/bank-ai-review");
    const parse=(s:string|null)=>s && /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(s.trim()) ? Number(s.replaceAll(",","")) : null;
    const rows:import("@/lib/sales-tax/srb/bank-intelligence").SrbBankRow[]=records.filter(r=>!suggestPraBankReview({description:r.description,debit:r.debitText||"",credit:r.creditText||""})).map(r=>({id:r.id,date:r.dateText,description:r.description,debit:parse(r.debitText),credit:parse(r.creditText),reference:null,suggestion:"OTHER",category:null,confidence:0,confidenceSource:"RULE",confidenceReason:""}));
    await refineUnclearBankRows(rows,userId,"pra");
    return {success:true as const,suggestions:rows.filter(r=>r.confidenceSource==="GEMINI" && r.suggestion!=="OTHER").map(r=>({id:r.id,category:r.suggestion==="REFUND_REVERSAL"?"REFUND" as const:r.suggestion==="INTERNAL_TRANSFER"?"OWN_TRANSFER" as const:r.suggestion,reason:r.confidenceReason,confidence:r.confidence}))};
  } catch {return {success:false as const,error:"Could not load suggestions. Review the rows manually."};}
}
