"use server";

import { GoogleGenerativeAI } from "@google/generative-ai";
import { randomUUID } from "crypto";
import { mkdir, readFile, unlink, writeFile } from "fs/promises";
import path from "path";
import { getServerSession } from "next-auth/next";
import { revalidatePath } from "next/cache";

import { authOptions } from "@/lib/auth";
import { SALES_TAX_ENABLED } from "@/lib/feature-flags";
import { toMoneyAmount, toMoneyNumber, toMoneyNumberOrNull } from "@/lib/money";
import { prisma } from "@/lib/prisma";
import { consumeRateLimit } from "@/lib/rate-limit";
import {
  buildSalesTaxGeminiClassificationPrompt,
  classifySalesTaxBankBatch,
  detectDirection,
  parseGeminiSalesTaxClassifications,
  type ClassifiableSalesTaxBankRow,
  type OwnedSalesTaxAccountInfo,
} from "@/lib/sales-tax/bank-classify";
import {
  buildSalesTaxBankExtractionPrompt,
  extractBankReferenceNo,
  normalizeSalesTaxBankExtraction,
  parseBankDate,
  parseSalesTaxBankSpreadsheet,
  type ExtractedBankStatement,
} from "@/lib/sales-tax/bank-extract";
import {
  evaluateSalesTaxBankVerification,
  normalizeInvoiceCandidates,
  rupeesToPaisaSafe,
  suggestSalesTaxInvoiceBankMatches,
  type ReconcileBankTransaction,
  type StoredInvoiceBankMatch,
} from "@/lib/sales-tax/bank-reconcile";
import {
  isCategoryAllowedForDirection,
  SALES_TAX_BANK_CATEGORIES,
  type SalesTaxBankCategory,
  type SalesTaxBankVerificationSummary,
  type SalesTaxClassificationStatus,
  type SalesTaxInvoiceMatchStatus,
  type SalesTaxInvoiceVerificationRow,
} from "@/lib/sales-tax/bank-types";
import { todayInPakistan } from "@/lib/sales-tax/dates";
import { parseStoredFigures } from "@/lib/sales-tax/figures";
import {
  MANUAL_KIND,
  mergeManualGrid,
  parseStoredManual,
} from "@/lib/sales-tax/manual-invoices";
import { toPaisa } from "@/lib/sales-tax/money";
import type { CellGrid } from "@/lib/sales-tax/template-reader";
import { validatePakistaniIban } from "@/lib/tax/iban";

const MAX_STATEMENT_BYTES = 10 * 1024 * 1024;
const STATUS_DRAFT = "DRAFT";

const SPREADSHEET_EXTENSIONS = new Set([".csv", ".xls", ".xlsx"]);
const GEMINI_EXTENSIONS = new Set([".pdf", ".jpg", ".jpeg", ".png"]);
const ALLOWED_EXTENSIONS = new Set([
  ...SPREADSHEET_EXTENSIONS,
  ...GEMINI_EXTENSIONS,
]);

const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "text/csv",
  "application/csv",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/octet-stream",
]);

function sanitizeFileName(fileName: string): string {
  const baseName = path.basename(fileName || "statement");
  const safeName = baseName.replace(/[^a-zA-Z0-9._-]/g, "_");
  return safeName.slice(-100) || "statement";
}

function resolveMimeType(file: File, extension: string): string {
  if (extension === ".pdf") return "application/pdf";
  if (extension === ".png") return "image/png";
  if (extension === ".jpg" || extension === ".jpeg") return "image/jpeg";
  if (extension === ".csv") return "text/csv";
  if (extension === ".xls") return "application/vnd.ms-excel";
  if (extension === ".xlsx") {
    return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  }
  return file.type || "application/octet-stream";
}

async function hasValidStatementSignature(
  buffer: Buffer,
  extension: string,
): Promise<boolean> {
  const header = new Uint8Array(buffer.subarray(0, 8));
  const startsWith = (...bytes: number[]) =>
    header.length >= bytes.length &&
    bytes.every((byte, index) => header[index] === byte);

  if (extension === ".pdf") {
    return new TextDecoder().decode(header.subarray(0, 5)) === "%PDF-";
  }
  if (extension === ".png") {
    return startsWith(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
  }
  if (extension === ".jpg" || extension === ".jpeg") {
    return startsWith(0xff, 0xd8, 0xff);
  }
  if (extension === ".xlsx") {
    return startsWith(0x50, 0x4b, 0x03, 0x04);
  }
  if (extension === ".xls") {
    return startsWith(0xd0, 0xcf, 0x11, 0xe0);
  }
  if (extension === ".csv") {
    return header.length > 0 && !header.includes(0);
  }
  return false;
}

async function getCurrentUserId(): Promise<string> {
  // Sales Tax module gate — see lib/feature-flags.ts.
  if (!SALES_TAX_ENABLED) throw new Error("Not available");
  const session = await getServerSession(authOptions);
  const email = session?.user?.email;
  if (!email) throw new Error("Unauthorized");
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });
  if (!user) throw new Error("User profile not found");
  return user.id;
}

async function getOwnedFbrFiling(userId: string, filingId: string) {
  return prisma.salesTaxFiling.findFirst({
    where: { id: String(filingId ?? ""), userId, authority: "FBR" },
    include: { business: true },
  });
}

export type SalesTaxBankAccountView = {
  id: string;
  businessId: string;
  bankName: string;
  accountLabel: string;
  accountNumberMasked: string | null;
  iban: string | null;
  currency: string;
};

export type SalesTaxBankStatementView = {
  id: string;
  bankAccountId: string;
  bankAccountLabel: string;
  bankName: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  extractionStatus: string;
  extractionProvider: string | null;
  extractionError: string | null;
  extractedAt: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  openingBalance: number;
  closingBalance: number;
  transactionCount: number;
};

export type SalesTaxBankTransactionView = {
  id: string;
  statementId: string;
  bankAccountId: string;
  bankAccountLabel: string;
  transactionDate: string | null;
  description: string;
  debit: number | null;
  credit: number | null;
  balance: number | null;
  source: string;
  classificationStatus: string;
  suggestedCategory: string | null;
  confirmedCategory: string | null;
  classificationReason: string | null;
  exclusionReason: string | null;
  counterpartyName: string | null;
  counterpartyRegNo: string | null;
  referenceNo: string | null;
};

export type SalesTaxBankState = {
  accounts: SalesTaxBankAccountView[];
  statements: SalesTaxBankStatementView[];
  transactions: SalesTaxBankTransactionView[];
  counts: {
    total: number;
    confirmed: number;
    suggested: number;
    unreviewed: number;
    excluded: number;
  };
};

async function loadBankState(
  userId: string,
  filingId: string,
  businessId: string,
): Promise<SalesTaxBankState> {
  const [accounts, statements, transactions] = await Promise.all([
    prisma.salesTaxBankAccount.findMany({
      where: { userId, businessId },
      orderBy: { createdAt: "asc" },
    }),
    prisma.salesTaxBankStatement.findMany({
      where: { userId, filingId },
      orderBy: { createdAt: "desc" },
      include: {
        bankAccount: { select: { bankName: true, accountLabel: true } },
        _count: { select: { transactions: true } },
      },
    }),
    prisma.salesTaxBankTransaction.findMany({
      where: { userId, filingId },
      orderBy: [{ transactionDate: "asc" }, { createdAt: "asc" }],
      include: {
        bankAccount: { select: { accountLabel: true } },
      },
    }),
  ]);

  let confirmed = 0;
  let suggested = 0;
  let unreviewed = 0;
  let excluded = 0;

  const serializedTxns: SalesTaxBankTransactionView[] = transactions.map(
    (t) => {
      if (t.classificationStatus === "CONFIRMED") confirmed += 1;
      else if (t.classificationStatus === "AUTO_SUGGESTED") suggested += 1;
      else if (t.classificationStatus === "EXCLUDED") excluded += 1;
      else unreviewed += 1;

      return {
        id: t.id,
        statementId: t.statementId,
        bankAccountId: t.bankAccountId,
        bankAccountLabel: t.bankAccount?.accountLabel ?? "Business account",
        transactionDate: t.transactionDate
          ? t.transactionDate.toISOString().slice(0, 10)
          : null,
        description: t.description,
        debit: toMoneyNumberOrNull(t.debit),
        credit: toMoneyNumberOrNull(t.credit),
        balance: toMoneyNumberOrNull(t.balance),
        source: t.source,
        classificationStatus: t.classificationStatus,
        suggestedCategory: t.suggestedCategory,
        confirmedCategory: t.confirmedCategory,
        classificationReason: t.classificationReason,
        exclusionReason: t.exclusionReason,
        counterpartyName: t.counterpartyName,
        counterpartyRegNo: t.counterpartyRegNo,
        referenceNo: t.referenceNo,
      };
    },
  );

  return {
    accounts: accounts.map((a) => ({
      id: a.id,
      businessId: a.businessId,
      bankName: a.bankName,
      accountLabel: a.accountLabel,
      accountNumberMasked: a.accountNumberMasked,
      iban: a.iban,
      currency: a.currency,
    })),
    statements: statements.map((s) => ({
      id: s.id,
      bankAccountId: s.bankAccountId,
      bankAccountLabel: s.bankAccount?.accountLabel ?? "Business account",
      bankName: s.bankAccount?.bankName ?? "",
      fileName: s.fileName,
      mimeType: s.mimeType,
      sizeBytes: s.sizeBytes,
      extractionStatus: s.extractionStatus,
      extractionProvider: s.extractionProvider,
      extractionError: s.extractionError,
      extractedAt: s.extractedAt ? s.extractedAt.toISOString() : null,
      periodStart: s.periodStart
        ? s.periodStart.toISOString().slice(0, 10)
        : null,
      periodEnd: s.periodEnd ? s.periodEnd.toISOString().slice(0, 10) : null,
      openingBalance: toMoneyNumber(s.openingBalance),
      closingBalance: toMoneyNumber(s.closingBalance),
      transactionCount: s._count.transactions,
    })),
    transactions: serializedTxns,
    counts: {
      total: serializedTxns.length,
      confirmed,
      suggested,
      unreviewed,
      excluded,
    },
  };
}

async function runClassificationOnFiling(
  userId: string,
  filingId: string,
  businessId: string,
) {
  const [accounts, rows] = await Promise.all([
    prisma.salesTaxBankAccount.findMany({
      where: { userId, businessId },
      select: {
        id: true,
        bankName: true,
        accountLabel: true,
        iban: true,
        accountNumberMasked: true,
      },
    }),
    prisma.salesTaxBankTransaction.findMany({
      where: {
        userId,
        filingId,
        classificationStatus: { in: ["UNREVIEWED", "AUTO_SUGGESTED"] },
      },
      orderBy: [{ transactionDate: "asc" }, { createdAt: "asc" }],
    }),
  ]);

  if (rows.length === 0) return;

  const ownedAccounts: OwnedSalesTaxAccountInfo[] = accounts;
  const classifiable: ClassifiableSalesTaxBankRow[] = rows.map((r) => ({
    id: r.id,
    bankAccountId: r.bankAccountId,
    transactionDate: r.transactionDate
      ? r.transactionDate.toISOString().slice(0, 10)
      : null,
    description: r.description,
    debit: toMoneyNumberOrNull(r.debit),
    credit: toMoneyNumberOrNull(r.credit),
    referenceNo: r.referenceNo,
  }));

  const deterministic = classifySalesTaxBankBatch(classifiable, ownedAccounts);
  const ambiguousRows = classifiable.filter(
    (r) => deterministic.get(r.id)?.ambiguous === true,
  );

  // Optional Gemini refinement strictly for ambiguous rows.
  let aiOverrides = new Map<
    string,
    {
      category: SalesTaxBankCategory;
      confidence: number;
      reason: string;
      counterpartyName: string | null;
    }
  >();
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (apiKey && ambiguousRows.length > 0) {
    const rateCheck = consumeRateLimit(
      `sales-tax-bank-classify:${userId}`,
      30,
      10 * 60 * 1000,
    );
    if (rateCheck.allowed) {
      try {
        const modelName = process.env.GEMINI_MODEL || "gemini-3.5-flash";
        const model = new GoogleGenerativeAI(apiKey).getGenerativeModel({
          model: modelName,
        });
        const dirMap = new Map(
          ambiguousRows.map((r) => [r.id, detectDirection(r)]),
        );
        const batch = ambiguousRows.slice(0, 100);
        const prompt = buildSalesTaxGeminiClassificationPrompt(
          batch,
          ownedAccounts,
        );
        const res = await model.generateContent([{ text: prompt }]);
        aiOverrides = parseGeminiSalesTaxClassifications(
          res.response.text(),
          dirMap,
        );
      } catch (err) {
        console.error("Sales tax bank Gemini classification fallback:", err);
      }
    }
  }

  await prisma.$transaction(
    rows.map((row) => {
      const det = deterministic.get(row.id)!;
      const ai = aiOverrides.get(row.id);
      const chosenCategory =
        ai && ai.confidence >= 0.65 ? ai.category : det.category;
      const chosenStatus: SalesTaxClassificationStatus =
        det.classificationStatus === "UNREVIEWED"
          ? "UNREVIEWED"
          : "AUTO_SUGGESTED";
      const chosenReason =
        ai && ai.confidence >= 0.65 ? ai.reason : det.reason;

      return prisma.salesTaxBankTransaction.update({
        where: { id: row.id },
        data: {
          suggestedCategory: chosenCategory,
          classificationStatus: chosenStatus,
          classificationReason: chosenReason,
          ...(ai?.counterpartyName && !row.counterpartyName
            ? { counterpartyName: ai.counterpartyName }
            : {}),
        },
      });
    }),
  );
}

export async function getSalesTaxBankStateAction(filingId: string) {
  try {
    const userId = await getCurrentUserId();
    const filing = await getOwnedFbrFiling(userId, filingId);
    if (!filing) {
      return { success: false as const, error: "This month was not found." };
    }
    const state = await loadBankState(userId, filing.id, filing.businessId);
    return { success: true as const, bank: state };
  } catch (error) {
    console.error("Error loading sales tax bank state:", error);
    return {
      success: false as const,
      error: "Could not load bank verification details.",
    };
  }
}

export async function saveSalesTaxBankAccountAction(
  filingId: string,
  input: {
    accountId?: string;
    bankName: string;
    accountLabel: string;
    accountNumberMasked?: string;
    iban?: string;
  },
) {
  try {
    const userId = await getCurrentUserId();
    const filing = await getOwnedFbrFiling(userId, filingId);
    if (!filing) {
      return { success: false as const, error: "This month was not found." };
    }
    if (filing.status !== STATUS_DRAFT) {
      return {
        success: false as const,
        error: "Bank accounts can only be updated while the month is a draft.",
      };
    }

    const bankName = String(input.bankName ?? "").trim().slice(0, 80);
    const accountLabel = String(input.accountLabel ?? "").trim().slice(0, 80);
    const accountNumberMasked =
      String(input.accountNumberMasked ?? "").trim().slice(0, 30) || null;
    const rawIban = String(input.iban ?? "").trim();

    if (!bankName) {
      return { success: false as const, error: "Enter the bank name." };
    }
    if (!accountLabel) {
      return {
        success: false as const,
        error: "Enter a short label for this business account.",
      };
    }

    let cleanIban: string | null = null;
    if (rawIban) {
      const ibanCheck = validatePakistaniIban(rawIban);
      if (!ibanCheck.valid) {
        return {
          success: false as const,
          error:
            ibanCheck.error || "Enter a valid 24-character Pakistani IBAN.",
        };
      }
      cleanIban = ibanCheck.iban;
    }

    if (input.accountId) {
      const existing = await prisma.salesTaxBankAccount.findFirst({
        where: {
          id: input.accountId,
          userId,
          businessId: filing.businessId,
        },
      });
      if (!existing) {
        return { success: false as const, error: "Bank account not found." };
      }
      await prisma.salesTaxBankAccount.update({
        where: { id: existing.id },
        data: {
          bankName,
          accountLabel,
          accountNumberMasked,
          iban: cleanIban,
        },
      });
    } else {
      await prisma.salesTaxBankAccount.upsert({
        where: {
          businessId_accountLabel: {
            businessId: filing.businessId,
            accountLabel,
          },
        },
        update: {
          bankName,
          accountNumberMasked,
          ...(cleanIban ? { iban: cleanIban } : {}),
        },
        create: {
          userId,
          businessId: filing.businessId,
          bankName,
          accountLabel,
          accountNumberMasked,
          iban: cleanIban,
        },
      });
    }

    revalidatePath(`/tax/sales-tax/${filing.id}`);
    const bank = await loadBankState(userId, filing.id, filing.businessId);
    return { success: true as const, bank };
  } catch (error) {
    console.error("Error saving sales tax bank account:", error);
    return {
      success: false as const,
      error: "Could not save this bank account.",
    };
  }
}

export async function deleteSalesTaxBankAccountAction(
  filingId: string,
  accountId: string,
) {
  try {
    const userId = await getCurrentUserId();
    const filing = await getOwnedFbrFiling(userId, filingId);
    if (!filing) {
      return { success: false as const, error: "This month was not found." };
    }
    if (filing.status !== STATUS_DRAFT) {
      return {
        success: false as const,
        error: "Bank accounts can only be removed while the month is a draft.",
      };
    }

    const account = await prisma.salesTaxBankAccount.findFirst({
      where: { id: accountId, userId, businessId: filing.businessId },
      include: { _count: { select: { statements: true } } },
    });
    if (!account) {
      return { success: false as const, error: "Bank account not found." };
    }
    if (account._count.statements > 0) {
      return {
        success: false as const,
        error:
          "Remove the statements linked to this bank account before deleting it.",
      };
    }

    await prisma.salesTaxBankAccount.delete({ where: { id: account.id } });
    revalidatePath(`/tax/sales-tax/${filing.id}`);
    const bank = await loadBankState(userId, filing.id, filing.businessId);
    return { success: true as const, bank };
  } catch (error) {
    console.error("Error deleting sales tax bank account:", error);
    return {
      success: false as const,
      error: "Could not remove this bank account.",
    };
  }
}

export async function uploadSalesTaxBankStatementAction(formData: FormData) {
  let savedFilePath: string | null = null;
  try {
    const userId = await getCurrentUserId();
    const filingId = String(formData.get("filingId") ?? "");
    const requestedAccountId = String(formData.get("bankAccountId") ?? "").trim();
    const customBankName = String(formData.get("bankName") ?? "").trim().slice(0, 80);
    const customAccountLabel = String(formData.get("accountLabel") ?? "").trim().slice(0, 80);
    const fileEntry = formData.get("file");

    const filing = await getOwnedFbrFiling(userId, filingId);
    if (!filing) {
      return { success: false as const, error: "This month was not found." };
    }
    if (filing.status !== STATUS_DRAFT) {
      return {
        success: false as const,
        error:
          "Bank statements can only be uploaded while the month is a draft.",
      };
    }

    if (!(fileEntry instanceof File)) {
      return {
        success: false as const,
        error: "Choose a bank statement file (PDF, image, CSV, or Excel).",
      };
    }
    if (fileEntry.size === 0) {
      return { success: false as const, error: "That file is empty." };
    }
    if (fileEntry.size > MAX_STATEMENT_BYTES) {
      return {
        success: false as const,
        error: "This file is larger than the 10 MB limit.",
      };
    }

    const extension = path.extname(fileEntry.name).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(extension)) {
      return {
        success: false as const,
        error:
          "Unsupported file format. Upload PDF, JPG, PNG, CSV, XLS, or XLSX.",
      };
    }
    if (fileEntry.type && !ALLOWED_MIME_TYPES.has(fileEntry.type)) {
      return {
        success: false as const,
        error: "Unsupported file type for bank statement upload.",
      };
    }

    const buffer = Buffer.from(await fileEntry.arrayBuffer());
    const validSignature = await hasValidStatementSignature(buffer, extension);
    if (!validSignature) {
      return {
        success: false as const,
        error:
          "The file contents do not match its file extension. Export a fresh statement from your bank and try again.",
      };
    }

    const period = { year: filing.periodYear, month: filing.periodMonth };
    let extracted: ExtractedBankStatement;
    let provider: string;

    if (SPREADSHEET_EXTENSIONS.has(extension)) {
      provider = "structured-parser";
      extracted = parseSalesTaxBankSpreadsheet(buffer, period);
    } else {
      const apiKey = process.env.GEMINI_API_KEY?.trim();
      if (!apiKey) {
        return {
          success: false as const,
          error:
            "PDF/Image bank statement extraction requires GEMINI_API_KEY. You can upload a CSV/XLSX bank statement or add rows manually.",
        };
      }
      const limit = consumeRateLimit(
        `sales-tax-bank-extract:${userId}`,
        20,
        10 * 60 * 1000,
      );
      if (!limit.allowed) {
        return {
          success: false as const,
          error: `Too many extraction requests. Try again in ${limit.retryAfterSeconds} seconds.`,
        };
      }
      provider = "gemini";
      const modelName = process.env.GEMINI_MODEL || "gemini-3.5-flash";
      const model = new GoogleGenerativeAI(apiKey).getGenerativeModel({
        model: modelName,
      });
      const mimeType = resolveMimeType(fileEntry, extension);
      const res = await model.generateContent([
        {
          text: buildSalesTaxBankExtractionPrompt(
            period,
            filing.business?.businessName ?? "",
          ),
        },
        {
          inlineData: {
            data: buffer.toString("base64"),
            mimeType,
          },
        },
      ]);
      extracted = normalizeSalesTaxBankExtraction(res.response.text(), period);
    }

    // Resolve or create the target SalesTaxBankAccount on this business.
    let bankAccount = requestedAccountId
      ? await prisma.salesTaxBankAccount.findFirst({
          where: {
            id: requestedAccountId,
            userId,
            businessId: filing.businessId,
          },
        })
      : null;

    if (!bankAccount) {
      const label =
        customAccountLabel ||
        extracted.accountLabel ||
        (extracted.iban ? `Account ${extracted.iban.slice(-4)}` : null) ||
        "Primary Business Account";
      const bankName =
        customBankName || extracted.bankName || "Business Bank";
      bankAccount = await prisma.salesTaxBankAccount.upsert({
        where: {
          businessId_accountLabel: {
            businessId: filing.businessId,
            accountLabel: label,
          },
        },
        update: {
          ...(extracted.iban ? { iban: extracted.iban } : {}),
        },
        create: {
          userId,
          businessId: filing.businessId,
          bankName,
          accountLabel: label,
          iban: extracted.iban,
        },
      });
    }

    // Store raw statement file safely inside uploads/.
    const uploadsDir = path.join(process.cwd(), "uploads");
    await mkdir(uploadsDir, { recursive: true });
    const safeName = sanitizeFileName(fileEntry.name);
    const storedName = `sales-tax-${randomUUID()}-${safeName}`;
    savedFilePath = path.join(uploadsDir, storedName);
    await writeFile(savedFilePath, buffer);

    const mimeType = resolveMimeType(fileEntry, extension);
    const periodStart = extracted.periodStart
      ? parseBankDate(extracted.periodStart)
      : null;
    const periodEnd = extracted.periodEnd
      ? parseBankDate(extracted.periodEnd)
      : null;

    const statement = await prisma.salesTaxBankStatement.create({
      data: {
        userId,
        filingId: filing.id,
        bankAccountId: bankAccount.id,
        fileName: safeName,
        mimeType,
        sizeBytes: fileEntry.size,
        fileUrl: `/api/sales-tax-bank-files/${storedName}`,
        extractionStatus: "COMPLETED",
        extractionProvider: provider,
        extractedAt: new Date(),
        periodStart,
        periodEnd,
        openingBalance: toMoneyAmount(extracted.openingBalance),
        closingBalance: toMoneyAmount(extracted.closingBalance),
        transactions: {
          create: extracted.transactions.map((t) => ({
            userId,
            filingId: filing.id,
            bankAccountId: bankAccount!.id,
            transactionDate: parseBankDate(t.date),
            description: t.description,
            debit: t.debit !== null ? toMoneyAmount(t.debit) : null,
            credit: t.credit !== null ? toMoneyAmount(t.credit) : null,
            balance: t.balance !== null ? toMoneyAmount(t.balance) : null,
            source: "PARSED",
            classificationStatus: "UNREVIEWED",
            counterpartyName: t.counterpartyName,
            counterpartyRegNo: t.counterpartyRegNo,
            referenceNo: t.referenceNo,
          })),
        },
      },
    });

    await runClassificationOnFiling(userId, filing.id, filing.businessId);
    revalidatePath(`/tax/sales-tax/${filing.id}`);

    const bank = await loadBankState(userId, filing.id, filing.businessId);
    return {
      success: true as const,
      statementId: statement.id,
      warnings: extracted.warnings,
      bank,
    };
  } catch (error) {
    if (savedFilePath) {
      await unlink(savedFilePath).catch(() => {});
    }
    console.error("Error uploading sales tax bank statement:", error);
    const message =
      error instanceof Error && error.message
        ? error.message
        : "Could not read this bank statement. Check the columns and try again.";
    return { success: false as const, error: message };
  }
}

export async function deleteSalesTaxBankStatementAction(
  filingId: string,
  statementId: string,
) {
  try {
    const userId = await getCurrentUserId();
    const filing = await getOwnedFbrFiling(userId, filingId);
    if (!filing) {
      return { success: false as const, error: "This month was not found." };
    }
    if (filing.status !== STATUS_DRAFT) {
      return {
        success: false as const,
        error:
          "Bank statements can only be removed while the month is a draft.",
      };
    }

    const statement = await prisma.salesTaxBankStatement.findFirst({
      where: { id: statementId, userId, filingId: filing.id },
    });
    if (!statement) {
      return { success: false as const, error: "Bank statement not found." };
    }

    await prisma.salesTaxBankStatement.delete({ where: { id: statement.id } });
    if (statement.fileUrl) {
      const storedPath = path.join(
        process.cwd(),
        "uploads",
        path.basename(statement.fileUrl),
      );
      await unlink(storedPath).catch(() => {});
    }

    revalidatePath(`/tax/sales-tax/${filing.id}`);
    const bank = await loadBankState(userId, filing.id, filing.businessId);
    return { success: true as const, bank };
  } catch (error) {
    console.error("Error deleting sales tax bank statement:", error);
    return {
      success: false as const,
      error: "Could not remove this bank statement.",
    };
  }
}

export async function addManualSalesTaxBankTransactionAction(
  filingId: string,
  input: {
    bankAccountId: string;
    transactionDate: string;
    description: string;
    direction: "CREDIT" | "DEBIT";
    amount: number;
    category?: string;
    referenceNo?: string;
  },
) {
  try {
    const userId = await getCurrentUserId();
    const filing = await getOwnedFbrFiling(userId, filingId);
    if (!filing) {
      return { success: false as const, error: "This month was not found." };
    }
    if (filing.status !== STATUS_DRAFT) {
      return {
        success: false as const,
        error: "Transactions can only be added while the month is a draft.",
      };
    }

    const account = await prisma.salesTaxBankAccount.findFirst({
      where: {
        id: input.bankAccountId,
        userId,
        businessId: filing.businessId,
      },
    });
    if (!account) {
      return {
        success: false as const,
        error: "Select a valid business bank account first.",
      };
    }

    const parsedDate = parseBankDate(input.transactionDate);
    if (!parsedDate) {
      return {
        success: false as const,
        error: "Enter a valid transaction date.",
      };
    }
    const description = String(input.description ?? "").trim().slice(0, 300);
    if (!description) {
      return {
        success: false as const,
        error: "Enter a short narration or description.",
      };
    }
    const amount = toMoneyAmount(input.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return {
        success: false as const,
        error: "Amount must be greater than zero.",
      };
    }
    const direction = input.direction === "CREDIT" ? "CREDIT" : "DEBIT";
    const category = input.category?.trim();
    if (category && !isCategoryAllowedForDirection(category, direction)) {
      return {
        success: false as const,
        error: "Selected category does not match the transaction direction.",
      };
    }

    // Reuse an existing manual statement container for this account+filing or create one.
    let manualStatement = await prisma.salesTaxBankStatement.findFirst({
      where: {
        userId,
        filingId: filing.id,
        bankAccountId: account.id,
        extractionProvider: "manual-entry",
      },
    });
    if (!manualStatement) {
      manualStatement = await prisma.salesTaxBankStatement.create({
        data: {
          userId,
          filingId: filing.id,
          bankAccountId: account.id,
          fileName: "Manual bank entries",
          mimeType: "text/plain",
          sizeBytes: 0,
          fileUrl: "manual://entries",
          extractionStatus: "COMPLETED",
          extractionProvider: "manual-entry",
          extractedAt: new Date(),
          openingBalance: 0,
          closingBalance: 0,
        },
      });
    }

    await prisma.salesTaxBankTransaction.create({
      data: {
        userId,
        filingId: filing.id,
        statementId: manualStatement.id,
        bankAccountId: account.id,
        transactionDate: parsedDate,
        description,
        debit: direction === "DEBIT" ? amount : null,
        credit: direction === "CREDIT" ? amount : null,
        source: "MANUAL",
        classificationStatus: category ? "CONFIRMED" : "UNREVIEWED",
        suggestedCategory: category || null,
        confirmedCategory: category || null,
        classificationReason: category
          ? "Entered and confirmed manually."
          : "Entered manually.",
        referenceNo:
          String(input.referenceNo ?? "").trim().slice(0, 40) ||
          extractBankReferenceNo(description),
      },
    });

    if (!category) {
      await runClassificationOnFiling(userId, filing.id, filing.businessId);
    }
    revalidatePath(`/tax/sales-tax/${filing.id}`);
    const bank = await loadBankState(userId, filing.id, filing.businessId);
    return { success: true as const, bank };
  } catch (error) {
    console.error("Error adding manual sales tax bank transaction:", error);
    return {
      success: false as const,
      error: "Could not add this bank transaction.",
    };
  }
}

export async function updateSalesTaxBankTransactionCategoryAction(
  filingId: string,
  transactionId: string,
  input: {
    action: "CONFIRM" | "EXCLUDE";
    category?: string;
    exclusionReason?: string;
  },
) {
  try {
    const userId = await getCurrentUserId();
    const filing = await getOwnedFbrFiling(userId, filingId);
    if (!filing) {
      return { success: false as const, error: "This month was not found." };
    }
    if (filing.status !== STATUS_DRAFT) {
      return {
        success: false as const,
        error:
          "Transactions can only be reclassified while the month is a draft.",
      };
    }

    const txn = await prisma.salesTaxBankTransaction.findFirst({
      where: { id: transactionId, userId, filingId: filing.id },
    });
    if (!txn) {
      return { success: false as const, error: "Transaction not found." };
    }

    if (input.action === "EXCLUDE") {
      const reason = String(input.exclusionReason ?? "")
        .trim()
        .slice(0, 200);
      if (!reason) {
        return {
          success: false as const,
          error: "Enter a short reason before excluding this transaction.",
        };
      }
      await prisma.salesTaxBankTransaction.update({
        where: { id: txn.id },
        data: {
          classificationStatus: "EXCLUDED",
          confirmedCategory: null,
          exclusionReason: reason,
        },
      });
    } else {
      const dir = detectDirection({
        debit: toMoneyNumberOrNull(txn.debit),
        credit: toMoneyNumberOrNull(txn.credit),
      });
      if (dir === "INVALID") {
        return {
          success: false as const,
          error: "Cannot confirm a row without a valid debit or credit amount.",
        };
      }
      const category = String(
        input.category ?? txn.confirmedCategory ?? txn.suggestedCategory ?? "",
      ).trim();
      if (
        !(SALES_TAX_BANK_CATEGORIES as readonly string[]).includes(category) ||
        !isCategoryAllowedForDirection(category, dir)
      ) {
        return {
          success: false as const,
          error: "Choose a valid category matching this transaction's direction.",
        };
      }

      await prisma.salesTaxBankTransaction.update({
        where: { id: txn.id },
        data: {
          classificationStatus: "CONFIRMED",
          confirmedCategory: category,
          exclusionReason: null,
        },
      });
    }

    revalidatePath(`/tax/sales-tax/${filing.id}`);
    const bank = await loadBankState(userId, filing.id, filing.businessId);
    return { success: true as const, bank };
  } catch (error) {
    console.error("Error updating sales tax bank classification:", error);
    return {
      success: false as const,
      error: "Could not save this classification.",
    };
  }
}

export async function confirmAllSuggestedBankTransactionsAction(
  filingId: string,
) {
  try {
    const userId = await getCurrentUserId();
    const filing = await getOwnedFbrFiling(userId, filingId);
    if (!filing) {
      return { success: false as const, error: "This month was not found." };
    }
    if (filing.status !== STATUS_DRAFT) {
      return {
        success: false as const,
        error:
          "Transactions can only be confirmed while the month is a draft.",
      };
    }

    const unreviewedMissingSuggestion =
      await prisma.salesTaxBankTransaction.count({
        where: {
          userId,
          filingId: filing.id,
          classificationStatus: { in: ["UNREVIEWED", "AUTO_SUGGESTED"] },
          suggestedCategory: null,
        },
      });
    if (unreviewedMissingSuggestion > 0) {
      await runClassificationOnFiling(userId, filing.id, filing.businessId);
    }

    const pending = await prisma.salesTaxBankTransaction.findMany({
      where: {
        userId,
        filingId: filing.id,
        classificationStatus: { in: ["AUTO_SUGGESTED", "UNREVIEWED"] },
      },
    });

    const validUpdates = pending
      .map((txn) => {
        const dir = detectDirection({
          debit: toMoneyNumberOrNull(txn.debit),
          credit: toMoneyNumberOrNull(txn.credit),
        });
        if (dir === "INVALID") return null;
        const fallbackCategory =
          dir === "CREDIT" ? "OTHER_CREDIT" : "OTHER_DEBIT";
        const candidateCategory =
          txn.confirmedCategory ?? txn.suggestedCategory ?? fallbackCategory;
        if (!isCategoryAllowedForDirection(candidateCategory, dir)) {
          return { id: txn.id, category: fallbackCategory };
        }
        return { id: txn.id, category: candidateCategory };
      })
      .filter((item): item is { id: string; category: string } =>
        Boolean(item),
      );

    if (validUpdates.length > 0) {
      await prisma.$transaction(
        validUpdates.map((item) =>
          prisma.salesTaxBankTransaction.update({
            where: { id: item.id },
            data: {
              classificationStatus: "CONFIRMED",
              confirmedCategory: item.category,
              suggestedCategory: item.category,
            },
          }),
        ),
      );
    }

    revalidatePath(`/tax/sales-tax/${filing.id}`);
    const verification = await buildVerificationView(userId, filing);
    return {
      success: true as const,
      confirmedCount: validUpdates.length,
      bank: verification.bank,
      verification,
    };
  } catch (error) {
    console.error("Error confirming suggested transactions:", error);
    return {
      success: false as const,
      error: "Could not confirm suggested transactions.",
    };
  }
}

export async function reclassifySalesTaxBankTransactionsAction(
  filingId: string,
) {
  try {
    const userId = await getCurrentUserId();
    const filing = await getOwnedFbrFiling(userId, filingId);
    if (!filing) {
      return { success: false as const, error: "This month was not found." };
    }
    if (filing.status !== STATUS_DRAFT) {
      return {
        success: false as const,
        error:
          "Transactions can only be reclassified while the month is a draft.",
      };
    }

    await runClassificationOnFiling(userId, filing.id, filing.businessId);
    revalidatePath(`/tax/sales-tax/${filing.id}`);
    const bank = await loadBankState(userId, filing.id, filing.businessId);
    return { success: true as const, bank };
  } catch (error) {
    console.error("Error reclassifying sales tax bank transactions:", error);
    return {
      success: false as const,
      error: "Could not re-classify transactions.",
    };
  }
}

// ---------------------------------------------------------------------------
// Phase 3: Invoice <-> Bank Transaction Matching & Verification
// ---------------------------------------------------------------------------

export type SalesTaxBankVerificationView = {
  bank: SalesTaxBankState;
  invoiceRows: SalesTaxInvoiceVerificationRow[];
  unmatchedCustomerReceiptIds: string[];
  fbrPaymentTransactionIds: string[];
  summary: SalesTaxBankVerificationSummary;
};

async function buildVerificationView(
  userId: string,
  filing: {
    id: string;
    businessId: string;
    periodYear: number;
    periodMonth: number;
    figures: unknown;
    business: { registrationNo: string } | null;
  },
): Promise<SalesTaxBankVerificationView> {
  const [bank, uploads, savedMatches] = await Promise.all([
    loadBankState(userId, filing.id, filing.businessId),
    prisma.salesTaxUpload.findMany({
      where: { filingId: filing.id },
      select: { kind: true, grid: true },
    }),
    prisma.salesTaxInvoiceBankMatch.findMany({
      where: { userId, filingId: filing.id },
      orderBy: [{ matchScore: "desc" }, { createdAt: "asc" }],
    }),
  ]);

  const period = { year: filing.periodYear, month: filing.periodMonth };
  const regNo = filing.business?.registrationNo ?? "";

  const mergeSide = (kind: "SALES" | "PURCHASES"): CellGrid | null => {
    const file = uploads.find((u) => u.kind === kind);
    const manual = uploads.find((u) => u.kind === MANUAL_KIND[kind]);
    const entries = manual ? parseStoredManual(manual.grid) : [];
    const fileGrid = file ? (file.grid as CellGrid) : null;
    return mergeManualGrid({
      kind,
      fileGrid,
      entries,
      registrationNo: regNo,
      period,
    });
  };

  const candidates = normalizeInvoiceCandidates(
    mergeSide("SALES"),
    mergeSide("PURCHASES"),
  );

  const reconcileTxns: ReconcileBankTransaction[] = bank.transactions.map(
    (t) => ({
      id: t.id,
      bankAccountId: t.bankAccountId,
      bankAccountLabel: t.bankAccountLabel,
      transactionDate: t.transactionDate,
      description: t.description,
      debitPaisa: rupeesToPaisaSafe(t.debit),
      creditPaisa: rupeesToPaisaSafe(t.credit),
      classificationStatus: t.classificationStatus,
      effectiveCategory: t.confirmedCategory ?? t.suggestedCategory,
      counterpartyName: t.counterpartyName,
      counterpartyRegNo: t.counterpartyRegNo,
      referenceNo: t.referenceNo,
    }),
  );

  const storedMatches: StoredInvoiceBankMatch[] = savedMatches.map((m) => ({
    id: m.id,
    transactionId: m.transactionId,
    invoiceSide:
      m.invoiceSide === "PURCHASES"
        ? "PURCHASES"
        : m.invoiceSide === "TAX_PAYMENT"
          ? "TAX_PAYMENT"
          : "SALES",
    invoiceRowKey: m.invoiceRowKey,
    matchedAmountPaisa: rupeesToPaisaSafe(toMoneyNumber(m.matchedAmount)),
    withholdingAmountPaisa: rupeesToPaisaSafe(
      toMoneyNumber(m.withholdingAmount),
    ),
    matchStatus: (["SUGGESTED", "CONFIRMED", "REJECTED"].includes(
      m.matchStatus,
    )
      ? m.matchStatus
      : "SUGGESTED") as SalesTaxInvoiceMatchStatus,
    matchScore: m.matchScore,
    matchReason: m.matchReason,
  }));

  const figures = parseStoredFigures(filing.figures);
  const evaluated = evaluateSalesTaxBankVerification({
    statementCount: bank.statements.length,
    candidates,
    transactions: reconcileTxns,
    matches: storedMatches,
    taxPaidPreviousReturn36Paisa: figures.adjustments.taxPaidPreviousReturn36,
    referenceDateIso: todayInPakistan(),
  });

  return {
    bank,
    invoiceRows: evaluated.invoiceRows,
    unmatchedCustomerReceiptIds: evaluated.unmatchedCustomerReceiptIds,
    fbrPaymentTransactionIds: evaluated.fbrPaymentTransactionIds,
    summary: evaluated.summary,
  };
}

export async function getSalesTaxBankVerificationAction(filingId: string) {
  try {
    const userId = await getCurrentUserId();
    const filing = await getOwnedFbrFiling(userId, filingId);
    if (!filing) {
      return { success: false as const, error: "This month was not found." };
    }
    const verification = await buildVerificationView(userId, filing);
    return { success: true as const, verification };
  } catch (error) {
    console.error("Error loading sales tax bank verification:", error);
    return {
      success: false as const,
      error: "Could not load bank invoice verification.",
    };
  }
}

export async function autoMatchSalesTaxInvoicesAction(filingId: string) {
  try {
    const userId = await getCurrentUserId();
    const filing = await getOwnedFbrFiling(userId, filingId);
    if (!filing) {
      return { success: false as const, error: "This month was not found." };
    }
    if (filing.status !== STATUS_DRAFT) {
      return {
        success: false as const,
        error: "Matches can only be updated while the month is a draft.",
      };
    }

    const [bank, uploads, existingMatches] = await Promise.all([
      loadBankState(userId, filing.id, filing.businessId),
      prisma.salesTaxUpload.findMany({
        where: { filingId: filing.id },
        select: { kind: true, grid: true },
      }),
      prisma.salesTaxInvoiceBankMatch.findMany({
        where: { userId, filingId: filing.id },
      }),
    ]);

    const period = { year: filing.periodYear, month: filing.periodMonth };
    const regNo = filing.business?.registrationNo ?? "";
    const mergeSide = (kind: "SALES" | "PURCHASES"): CellGrid | null => {
      const file = uploads.find((u) => u.kind === kind);
      const manual = uploads.find((u) => u.kind === MANUAL_KIND[kind]);
      const entries = manual ? parseStoredManual(manual.grid) : [];
      const fileGrid = file ? (file.grid as CellGrid) : null;
      return mergeManualGrid({
        kind,
        fileGrid,
        entries,
        registrationNo: regNo,
        period,
      });
    };

    const candidates = normalizeInvoiceCandidates(
      mergeSide("SALES"),
      mergeSide("PURCHASES"),
    );
    const reconcileTxns: ReconcileBankTransaction[] = bank.transactions.map(
      (t) => ({
        id: t.id,
        bankAccountId: t.bankAccountId,
        bankAccountLabel: t.bankAccountLabel,
        transactionDate: t.transactionDate,
        description: t.description,
        debitPaisa: rupeesToPaisaSafe(t.debit),
        creditPaisa: rupeesToPaisaSafe(t.credit),
        classificationStatus: t.classificationStatus,
        effectiveCategory: t.confirmedCategory ?? t.suggestedCategory,
        counterpartyName: t.counterpartyName,
        counterpartyRegNo: t.counterpartyRegNo,
        referenceNo: t.referenceNo,
      }),
    );

    const stored: StoredInvoiceBankMatch[] = existingMatches.map((m) => ({
      id: m.id,
      transactionId: m.transactionId,
      invoiceSide:
        m.invoiceSide === "PURCHASES"
          ? "PURCHASES"
          : m.invoiceSide === "TAX_PAYMENT"
            ? "TAX_PAYMENT"
            : "SALES",
      invoiceRowKey: m.invoiceRowKey,
      matchedAmountPaisa: rupeesToPaisaSafe(toMoneyNumber(m.matchedAmount)),
      withholdingAmountPaisa: rupeesToPaisaSafe(
        toMoneyNumber(m.withholdingAmount),
      ),
      matchStatus: (["SUGGESTED", "CONFIRMED", "REJECTED"].includes(
        m.matchStatus,
      )
        ? m.matchStatus
        : "SUGGESTED") as SalesTaxInvoiceMatchStatus,
      matchScore: m.matchScore,
      matchReason: m.matchReason,
    }));

    const proposals = suggestSalesTaxInvoiceBankMatches(
      candidates,
      reconcileTxns,
      stored,
    );

    await prisma.$transaction(async (tx) => {
      // Remove stale unconfirmed suggestions before storing fresh suggestions,
      // while keeping every CONFIRMED and REJECTED decision untouched.
      await tx.salesTaxInvoiceBankMatch.deleteMany({
        where: {
          userId,
          filingId: filing.id,
          matchStatus: "SUGGESTED",
        },
      });
      for (const p of proposals) {
        await tx.salesTaxInvoiceBankMatch.upsert({
          where: {
            filingId_invoiceSide_invoiceRowKey_transactionId: {
              filingId: filing.id,
              invoiceSide: p.invoiceSide,
              invoiceRowKey: p.invoiceRowKey,
              transactionId: p.transactionId,
            },
          },
          update: {
            matchedAmount: Math.round(p.matchedAmountPaisa) / 100,
            withholdingAmount: Math.round(p.withholdingAmountPaisa) / 100,
            matchScore: p.matchScore,
            matchReason: p.matchReason,
            matchStatus: "SUGGESTED",
          },
          create: {
            userId,
            filingId: filing.id,
            transactionId: p.transactionId,
            invoiceSide: p.invoiceSide,
            invoiceRowKey: p.invoiceRowKey,
            invoiceNo: p.invoiceNo || null,
            partyName: p.partyName || null,
            partyRegNo: p.partyRegNo || null,
            invoiceGrossAmount: Math.round(p.invoiceGrossAmountPaisa) / 100,
            matchedAmount: Math.round(p.matchedAmountPaisa) / 100,
            withholdingAmount: Math.round(p.withholdingAmountPaisa) / 100,
            matchStatus: "SUGGESTED",
            matchScore: p.matchScore,
            matchReason: p.matchReason,
          },
        });
      }
    });

    revalidatePath(`/tax/sales-tax/${filing.id}`);
    const verification = await buildVerificationView(userId, filing);
    return {
      success: true as const,
      suggestedCount: proposals.length,
      verification,
    };
  } catch (error) {
    console.error("Error auto-matching sales tax invoices:", error);
    return {
      success: false as const,
      error: "Could not auto-match invoices against bank statements.",
    };
  }
}

export async function confirmAllSalesTaxInvoiceMatchesAction(
  filingId: string,
) {
  try {
    const userId = await getCurrentUserId();
    const filing = await getOwnedFbrFiling(userId, filingId);
    if (!filing) {
      return { success: false as const, error: "This month was not found." };
    }
    if (filing.status !== STATUS_DRAFT) {
      return {
        success: false as const,
        error: "Matches can only be confirmed while the month is a draft.",
      };
    }

    const updated = await prisma.salesTaxInvoiceBankMatch.updateMany({
      where: {
        userId,
        filingId: filing.id,
        matchStatus: "SUGGESTED",
      },
      data: { matchStatus: "CONFIRMED" },
    });

    revalidatePath(`/tax/sales-tax/${filing.id}`);
    const verification = await buildVerificationView(userId, filing);
    return {
      success: true as const,
      confirmedCount: updated.count,
      verification,
    };
  } catch (error) {
    console.error("Error confirming invoice bank matches:", error);
    return {
      success: false as const,
      error: "Could not confirm invoice matches.",
    };
  }
}

export async function updateSalesTaxInvoiceMatchAction(
  filingId: string,
  input:
    | { action: "CONFIRM" | "REJECT"; matchId: string }
    | {
        action: "MANUAL_LINK";
        invoiceSide: "SALES" | "PURCHASES";
        invoiceRowKey: string;
        transactionId: string;
        matchedAmountRupees: number;
        withholdingAmountRupees?: number;
      },
) {
  try {
    const userId = await getCurrentUserId();
    const filing = await getOwnedFbrFiling(userId, filingId);
    if (!filing) {
      return { success: false as const, error: "This month was not found." };
    }
    if (filing.status !== STATUS_DRAFT) {
      return {
        success: false as const,
        error: "Matches can only be changed while the month is a draft.",
      };
    }

    if (input.action === "CONFIRM" || input.action === "REJECT") {
      const existing = await prisma.salesTaxInvoiceBankMatch.findFirst({
        where: { id: input.matchId, userId, filingId: filing.id },
      });
      if (!existing) {
        return { success: false as const, error: "Match record not found." };
      }
      await prisma.salesTaxInvoiceBankMatch.update({
        where: { id: existing.id },
        data: {
          matchStatus: input.action === "CONFIRM" ? "CONFIRMED" : "REJECTED",
        },
      });
    } else if (input.action === "MANUAL_LINK") {
      const manual = input as Extract<
        typeof input,
        { action: "MANUAL_LINK" }
      >;
      const txn = await prisma.salesTaxBankTransaction.findFirst({
        where: { id: manual.transactionId, userId, filingId: filing.id },
      });
      if (!txn || txn.classificationStatus === "EXCLUDED") {
        return {
          success: false as const,
          error: "Choose a valid active bank transaction.",
        };
      }

      const matchedRupees = toMoneyAmount(manual.matchedAmountRupees);
      const withholdingRupees = Math.max(
        0,
        toMoneyAmount(manual.withholdingAmountRupees ?? 0),
      );
      if (!Number.isFinite(matchedRupees) || matchedRupees <= 0) {
        return {
          success: false as const,
          error: "Matched amount must be greater than zero.",
        };
      }

      const debitAmt = toMoneyNumberOrNull(txn.debit) ?? 0;
      const creditAmt = toMoneyNumberOrNull(txn.credit) ?? 0;
      if (manual.invoiceSide === "SALES" && creditAmt <= 0) {
        return {
          success: false as const,
          error: "Sales invoices can only be linked to incoming credit transactions.",
        };
      }
      if (manual.invoiceSide === "PURCHASES" && debitAmt <= 0) {
        return {
          success: false as const,
          error: "Purchase invoices can only be linked to outgoing debit transactions.",
        };
      }

      const uploads = await prisma.salesTaxUpload.findMany({
        where: { filingId: filing.id },
        select: { kind: true, grid: true },
      });
      const period = { year: filing.periodYear, month: filing.periodMonth };
      const regNo = filing.business?.registrationNo ?? "";
      const mergeSide = (kind: "SALES" | "PURCHASES"): CellGrid | null => {
        const file = uploads.find((u) => u.kind === kind);
        const manualRow = uploads.find((u) => u.kind === MANUAL_KIND[kind]);
        const entries = manualRow ? parseStoredManual(manualRow.grid) : [];
        const fileGrid = file ? (file.grid as CellGrid) : null;
        return mergeManualGrid({
          kind,
          fileGrid,
          entries,
          registrationNo: regNo,
          period,
        });
      };
      const candidates = normalizeInvoiceCandidates(
        mergeSide("SALES"),
        mergeSide("PURCHASES"),
      );
      const candidate = candidates.find(
        (c) =>
          c.side === manual.invoiceSide && c.rowKey === manual.invoiceRowKey,
      );
      if (!candidate) {
        return {
          success: false as const,
          error: "The selected invoice row could not be found.",
        };
      }

      const txnMaxPaisa =
        toPaisa(manual.invoiceSide === "SALES" ? creditAmt : debitAmt) ?? 0;
      if ((toPaisa(matchedRupees) ?? 0) > txnMaxPaisa) {
        return {
          success: false as const,
          error: "Matched amount cannot exceed the bank transaction amount.",
        };
      }

      await prisma.salesTaxInvoiceBankMatch.upsert({
        where: {
          filingId_invoiceSide_invoiceRowKey_transactionId: {
            filingId: filing.id,
            invoiceSide: manual.invoiceSide,
            invoiceRowKey: manual.invoiceRowKey,
            transactionId: txn.id,
          },
        },
        update: {
          matchedAmount: matchedRupees,
          withholdingAmount: withholdingRupees,
          matchStatus: "CONFIRMED",
          matchScore: 100,
          matchReason: "Confirmed manually by user",
        },
        create: {
          userId,
          filingId: filing.id,
          transactionId: txn.id,
          invoiceSide: manual.invoiceSide,
          invoiceRowKey: manual.invoiceRowKey,
          invoiceNo: candidate.documentNo || null,
          partyName: candidate.partyName || null,
          partyRegNo: candidate.partyRegNo || null,
          invoiceGrossAmount:
            Math.round(candidate.grossInvoiceAmount) / 100,
          matchedAmount: matchedRupees,
          withholdingAmount: withholdingRupees,
          matchStatus: "CONFIRMED",
          matchScore: 100,
          matchReason: "Confirmed manually by user",
        },
      });
    }

    revalidatePath(`/tax/sales-tax/${filing.id}`);
    const verification = await buildVerificationView(userId, filing);
    return { success: true as const, verification };
  } catch (error) {
    console.error("Error updating invoice bank match:", error);
    return {
      success: false as const,
      error: "Could not save this invoice match.",
    };
  }
}
