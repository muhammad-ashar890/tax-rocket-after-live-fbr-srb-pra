"use server";

import { getServerSession } from "next-auth/next";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { revalidatePath } from "next/cache";

import type { Prisma } from "@prisma/client";

import { createNotification } from "@/app/actions/notifications";
import { authOptions } from "@/lib/auth";
import { SALES_TAX_ENABLED } from "@/lib/feature-flags";
import { prisma } from "@/lib/prisma";
import {
  loadSalesTaxSrbContext,
  loadSrbDueDateProfile,
} from "@/lib/sales-tax/srb/server-loader";
import { formatPeriod, parseStoredAuthorities } from "@/lib/sales-tax/profile";
import { isLiveFilingEnabledByDeployment } from "@/lib/tax/fbr-agent-config";
import { consumeRateLimit } from "@/lib/rate-limit";
import { buildSrbInvoiceExtractionPrompt, parseSrbInvoiceExtraction, type SrbInvoiceExtractKind } from "@/lib/sales-tax/srb/invoice-extract";
import {
  generateSrbPartitionKey,
  isSrbJobType,
  JOB_SCOPES,
  JOB_STATUSES,
  JOB_TYPES,
} from "@/lib/tax/fbr-desktop";
import { getNextFbrPilotPhase } from "@/lib/tax/fbr-job-resume";
import {
  applyCarryForwardToFigures,
  buildSrbAnnualRollup,
  buildSrbAnnualWorkbook,
  buildSrbApprovalPacket,
  buildSrbMonthState,
  checkPurchase,
  checkSale,
  computeSrbPreviousMonthCarryForward,
  computeSrbReturn,
  isSrbEntryKind,
  MAX_SRB_ENTRIES,
  MAX_SRB_IMPORT_BYTES,
  parseSrbAnnexImport,
  parseStoredSrbEntries,
  parseStoredSrbFigures,
  previousTaxPeriod,
  SRB_UPLOAD_KIND,
  validateSrbFiguresForm,
  validateSrbSubmissionInput,
  type SrbAnnualMonthInput,
  type SrbAnnualRollup,
  type SrbEntryKind,
  type SrbFilingMeta,
  type SrbImportRowError,
  type SrbMonthState,
  type SrbPortalMap,
  type SrbPortalReadiness,
  type SrbPurchaseEntry,
  type SrbSaleEntry,
  type SrbSubmittedSnapshot,
} from "@/lib/sales-tax/srb";
import { todayInPakistan } from "@/lib/sales-tax/dates";
import {
  normalizeSrbDueDateProfile,
  parseSrbDueDateProfileConfirmation,
  sameSrbDueDateProfile,
} from "@/lib/sales-tax/rules/srb-services";
import { isSrbStatusEvidenceMutationEnabled, SRB_STATUS_EVIDENCE_DISABLED_MESSAGE } from "@/lib/sales-tax/srb/rollout";

// The Sindh services (SRB) return keeps its lines in SalesTaxUpload rows of
// kind SRB_SALES and SRB_PURCHASES (the grid column holds the lines) and its
// figures in SalesTaxFiling.figures. The FBR actions never see these months.

const STATUS_DRAFT = "DRAFT";

async function getCurrentUserId() {
  // Sales Tax module gate — see lib/feature-flags.ts.
  if (!SALES_TAX_ENABLED) throw new Error("Not available");
  const session = await getServerSession(authOptions);
  const email = session?.user?.email;
  if (!email) throw new Error("Unauthorized");
  const user = await prisma.user.upsert({
    where: { email },
    update: {},
    create: { email, name: session.user?.name ?? null, image: session.user?.image ?? null },
    select: { id: true },
  });
  return user.id;
}

const SELECT_MONTH = {
  id: true,
  userId: true,
  status: true,
  periodYear: true,
  periodMonth: true,
  figures: true,
  approvedAt: true,
  approvedPacket: true,
  filedAt: true,
  fbrReferenceNo: true,
  authority: true,
  business: true,
  uploads: { select: { kind: true, grid: true } },
} as const;

async function loadSrbMonth(userId: string, filingId: string) {
  return prisma.salesTaxFiling.findFirst({
    where: { id: String(filingId ?? ""), userId, authority: "SRB" },
    select: SELECT_MONTH,
  });
}

type LoadedMonth = NonNullable<Awaited<ReturnType<typeof loadSrbMonth>>>;

async function loadPreviousSrbMonthContext(filing: LoadedMonth) {
  const prevPeriod = previousTaxPeriod({
    year: filing.periodYear,
    month: filing.periodMonth,
  });
  const prev = await prisma.salesTaxFiling.findUnique({
    where: {
      businessId_authority_periodYear_periodMonth: {
        businessId: filing.business.id,
        authority: "SRB",
        periodYear: prevPeriod.year,
        periodMonth: prevPeriod.month,
      },
    },
    select: {
      status: true,
      periodYear: true,
      periodMonth: true,
      figures: true,
      uploads: { select: { kind: true, grid: true } },
    },
  });
  if (!prev) return null;
  const gridOf = (k: SrbEntryKind) =>
    prev.uploads.find((row) => row.kind === SRB_UPLOAD_KIND[k])?.grid;
  return {
    period: { year: prev.periodYear, month: prev.periodMonth },
    status: prev.status,
    sales: parseStoredSrbEntries<SrbSaleEntry>(gridOf("SALES")),
    purchases: parseStoredSrbEntries<SrbPurchaseEntry>(gridOf("PURCHASES")),
    figures: parseStoredSrbFigures(prev.figures),
  };
}

async function loadSrbFilingMeta(filing: LoadedMonth): Promise<SrbFilingMeta> {
  let psidNo: string | null = null;
  let cprMain: string | null = null;
  let cprWithholdingS1: string | null = null;
  let paymentDate: string | null = null;
  let notes: string | null = null;
  let srbReferenceNo: string | null = null;
  let submittedSnapshot: SrbSubmittedSnapshot | null = null;

  const [lastFiledEvent, lastPaymentEvent] = await Promise.all([
    prisma.taxAuditEvent.findFirst({
      where: {
        salesTaxFilingId: filing.id,
        userId: filing.userId,
        eventType: { in: ["SRB_RETURN_FILED", "SRB_RETURN_SUBMISSION_REPORTED"] },
      },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true, eventDataJson: true },
    }),
    prisma.taxAuditEvent.findFirst({
      where: {
        salesTaxFilingId: filing.id,
        userId: filing.userId,
        eventType: "SRB_PAYMENT_DETAILS_REPORTED",
      },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true, eventDataJson: true },
    }),
  ]);
  if (lastFiledEvent?.eventDataJson) {
    try {
      const parsed = JSON.parse(lastFiledEvent.eventDataJson) as Record<string, unknown>;
      if (!lastPaymentEvent) {
        if (typeof parsed.psidNo === "string" && parsed.psidNo) psidNo = parsed.psidNo;
        if (typeof parsed.cprMain === "string" && parsed.cprMain) cprMain = parsed.cprMain;
        if (typeof parsed.cprWithholdingS1 === "string" && parsed.cprWithholdingS1) {
          cprWithholdingS1 = parsed.cprWithholdingS1;
        }
        if (typeof parsed.paymentDate === "string" && parsed.paymentDate) {
          paymentDate = parsed.paymentDate;
        }
        if (typeof parsed.notes === "string" && parsed.notes) notes = parsed.notes;
      }
      if (typeof parsed.srbReferenceNo === "string" && parsed.srbReferenceNo) {
        srbReferenceNo = parsed.srbReferenceNo;
      }
      if (
        parsed.submittedSnapshot &&
        typeof parsed.submittedSnapshot === "object" &&
        Array.isArray((parsed.submittedSnapshot as { lines?: unknown }).lines)
      ) {
        submittedSnapshot = parsed.submittedSnapshot as SrbSubmittedSnapshot;
      }
    } catch {
      // ignore malformed audit payload
    }
  }
  if (lastPaymentEvent?.eventDataJson) {
    try {
      const paymentData = JSON.parse(lastPaymentEvent.eventDataJson) as Record<string, unknown>;
      if (typeof paymentData.psidNo === "string" && paymentData.psidNo) psidNo = paymentData.psidNo;
      if (typeof paymentData.cprMain === "string" && paymentData.cprMain) cprMain = paymentData.cprMain;
      if (typeof paymentData.cprWithholdingS1 === "string" && paymentData.cprWithholdingS1) {
        cprWithholdingS1 = paymentData.cprWithholdingS1;
      }
      if (typeof paymentData.paymentDate === "string" && paymentData.paymentDate) {
        paymentDate = paymentData.paymentDate;
      }
      if (typeof paymentData.notes === "string" && paymentData.notes) notes = paymentData.notes;
    } catch {
      // ignore malformed payment metadata
    }
  }
  const legacyPaymentRecorded = Boolean(
    !lastPaymentEvent && (psidNo || cprMain || cprWithholdingS1 || paymentDate || notes),
  );

  return {
    status: filing.status,
    filedAt: filing.filedAt ? filing.filedAt.toISOString() : null,
    submissionRecordedAt: lastFiledEvent?.createdAt.toISOString() ?? null,
    paymentDetailsRecordedAt:
      lastPaymentEvent?.createdAt.toISOString() ??
      (legacyPaymentRecorded ? lastFiledEvent?.createdAt.toISOString() ?? null : null),
    referenceNo: srbReferenceNo ?? filing.fbrReferenceNo ?? null,
    psidNo,
    cprMain,
    cprWithholdingS1,
    paymentDate,
    notes,
    submittedSnapshot,
  };
}

async function stateOf(
  filing: LoadedMonth,
  overrides: Partial<Pick<LoadedMonth, "figures" | "approvedAt" | "approvedPacket" | "uploads" | "status" | "filedAt" | "fbrReferenceNo">> = {},
): Promise<SrbMonthState> {
  const merged = { ...filing, ...overrides };
  const currentFigures = parseStoredSrbFigures(merged.figures);
  const [prevContext, filingMeta, dueDateProfile] = await Promise.all([
    loadPreviousSrbMonthContext(merged),
    loadSrbFilingMeta(merged),
    loadSrbDueDateProfile(merged.userId, merged.id),
  ]);
  const continuity = computeSrbPreviousMonthCarryForward({
    currentPeriod: { year: merged.periodYear, month: merged.periodMonth },
    currentFigures,
    previousFiling: prevContext,
  });

  return buildSrbMonthState({
    period: { year: merged.periodYear, month: merged.periodMonth },
    businessName: merged.business.businessName,
    registrationNo: merged.business.registrationNo,
    uploads: merged.uploads,
    figures: merged.figures,
    approvedAt: merged.approvedAt,
    approvedPacket: merged.approvedPacket,
    today: todayInPakistan(),
    continuity,
    filingMeta,
    dueDateProfile,
  });
}

export type SrbFilingData = {
  statusEvidenceMutationsEnabled: boolean;
  filing: {
    id: string;
    businessId: string;
    authority: "SRB";
    periodYear: number;
    periodMonth: number;
    status: string;
  };
  profile: { id: string; businessName: string; registrationNo: string; authorities: string[] };
  state: SrbMonthState;
};

export async function getSrbFilingAction(filingId: string) {
  try {
    const userId = await getCurrentUserId();
    const filing = await loadSrbMonth(userId, filingId);
    if (!filing) return { success: false as const, error: "This month was not found." };
    const data: SrbFilingData = {
      statusEvidenceMutationsEnabled: isSrbStatusEvidenceMutationEnabled(),
      filing: {
        id: filing.id,
        businessId: filing.business.id,
        authority: "SRB",
        periodYear: filing.periodYear,
        periodMonth: filing.periodMonth,
        status: filing.status,
      },
      profile: {
        id: filing.business.id,
        businessName: filing.business.businessName,
        registrationNo: filing.business.registrationNo,
        authorities: parseStoredAuthorities(filing.business.authorities),
      },
      state: await stateOf(filing),
    };
    return { success: true as const, data };
  } catch (error) {
    console.error("Error loading the SRB month:", error);
    return { success: false as const, error: "Could not load this month. Please try again." };
  }
}

const MAX_SRB_INVOICE_EXTRACT_BYTES = 6 * 1024 * 1024;

/** Extracts visible invoice fields into an unsaved review draft; never saves a file or changes tax figures. */
export async function extractSrbInvoiceFieldsAction(formData: FormData) {
  try {
    const userId = await getCurrentUserId();
    const filingId = String(formData.get("filingId") ?? "");
    const kindValue = String(formData.get("kind") ?? "");
    const kind: SrbInvoiceExtractKind | null = kindValue === "SALES" || kindValue === "PURCHASES" ? kindValue : null;
    const file = formData.get("file");
    if (!filingId || !kind) return { success: false as const, error: "Choose the current SRB month and sales or purchase document type." };
    if (!(file instanceof File) || !file.size || file.size > MAX_SRB_INVOICE_EXTRACT_BYTES) return { success: false as const, error: "Choose a non-empty PDF, JPG or PNG invoice up to 6 MiB." };
    const name = file.name.toLowerCase();
    const mimeType = name.endsWith(".pdf") ? "application/pdf" : name.endsWith(".jpg") || name.endsWith(".jpeg") ? "image/jpeg" : name.endsWith(".png") ? "image/png" : null;
    if (!mimeType) return { success: false as const, error: "Only PDF, JPG or PNG invoices are supported for extraction." };
    const filing = await prisma.salesTaxFiling.findFirst({ where: { id: filingId, userId, authority: "SRB", status: STATUS_DRAFT }, select: { id: true } });
    if (!filing) return { success: false as const, error: "This SRB month is not an editable draft." };
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) return { success: false as const, error: "Invoice extraction needs GEMINI_API_KEY. You can still enter the invoice manually or import a sheet." };
    const budget = consumeRateLimit(`srb-invoice-extract:${userId}`, 8, 10 * 60 * 1000);
    if (!budget.allowed) return { success: false as const, error: `Too many invoice extraction requests. Try again in ${budget.retryAfterSeconds} seconds.` };
    const bytes = Buffer.from(await file.arrayBuffer());
    const validSignature = mimeType === "application/pdf"
      ? bytes.subarray(0, 5).toString("ascii") === "%PDF-"
      : mimeType === "image/png"
        ? bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
        : bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
    if (bytes.length !== file.size || !validSignature) return { success: false as const, error: "File contents do not match a supported PDF, JPG or PNG invoice." };
    const model = new GoogleGenerativeAI(apiKey).getGenerativeModel({
      model: process.env.GEMINI_MODEL || "gemini-3.5-flash",
      generationConfig: { responseMimeType: "application/json", maxOutputTokens: 1024, temperature: 0 },
    });
    const result = await model.generateContent([
      { text: buildSrbInvoiceExtractionPrompt(kind) },
      { inlineData: { data: bytes.toString("base64"), mimeType } },
    ], { timeout: 15_000 });
    const extraction = parseSrbInvoiceExtraction(result.response.text(), kind);
    if (!extraction) return { success: false as const, error: "Could not read a valid field-only response. Check the invoice and enter its values manually." };
    return { success: true as const, extraction, message: "Fields are only prefilled for review. Nothing was saved, and no CPC, rate or tax treatment was inferred." };
  } catch {
    return { success: false as const, error: "Invoice extraction could not complete. Your file was not saved; check it and enter the values manually." };
  }
}

/**
 * Saves one line (adds it, or replaces the line with `entryId`). A line that
 * fails its checks is refused with the plain-English reason for each field, and
 * nothing is stored.
 */
export async function saveSrbEntryAction(input: {
  filingId: string;
  kind: SrbEntryKind;
  entryId?: string | null;
  raw: unknown;
}) {
  try {
    const userId = await getCurrentUserId();
    if (!isSrbEntryKind(input.kind)) {
      return { success: false as const, error: "Choose whether this is a sale or a purchase.", fieldErrors: {} as Record<string, string> };
    }
    const kind = input.kind;
    const filing = await loadSrbMonth(userId, input.filingId);
    if (!filing) return { success: false as const, error: "This month was not found.", fieldErrors: {} as Record<string, string> };
    if (filing.status !== STATUS_DRAFT) {
      return { success: false as const, error: "Lines can only be changed while the month is a draft.", fieldErrors: {} as Record<string, string> };
    }
    const period = { year: filing.periodYear, month: filing.periodMonth };
    const raw = (input.raw && typeof input.raw === "object" ? input.raw : {}) as Record<string, unknown>;
    const editing = input.entryId ? String(input.entryId) : undefined;

    const checked =
      kind === "SALES"
        ? checkSale(raw, period, { id: editing, origin: "typed" })
        : checkPurchase(raw, period, { id: editing, origin: "typed" });
    if (checked.ok === false) {
      return { success: false as const, error: checked.first, fieldErrors: checked.errors };
    }

    const outcome = await prisma.$transaction(async (tx) => {
      // Two saves at once must not overwrite each other's list.
      await tx.$queryRaw`SELECT id FROM "SalesTaxFiling" WHERE id = ${filing.id} FOR UPDATE`;
      const stored = await tx.salesTaxUpload.findUnique({
        where: { filingId_kind: { filingId: filing.id, kind: SRB_UPLOAD_KIND[kind] } },
      });
      const entries = parseStoredSrbEntries<{ id: string }>(stored?.grid);
      if (editing) {
        const position = entries.findIndex((entry) => entry.id === editing);
        if (position < 0) {
          return { ok: false as const, error: "This line was not found. Refresh the page and try again." };
        }
        entries[position] = checked.entry;
      } else {
        if (entries.length >= MAX_SRB_ENTRIES) {
          return { ok: false as const, error: `You can enter up to ${MAX_SRB_ENTRIES} lines a month here.` };
        }
        entries.push(checked.entry);
      }
      const data = {
        fileName: "Entered by hand",
        fileSize: 0,
        rowCount: entries.length,
        grid: entries as unknown as Prisma.InputJsonValue,
      };
      const row = await tx.salesTaxUpload.upsert({
        where: { filingId_kind: { filingId: filing.id, kind: SRB_UPLOAD_KIND[kind] } },
        update: data,
        create: { filingId: filing.id, kind: SRB_UPLOAD_KIND[kind], ...data },
        select: { kind: true, grid: true },
      });
      return { ok: true as const, row };
    });
    if (outcome.ok === false) {
      return { success: false as const, error: outcome.error, fieldErrors: {} as Record<string, string> };
    }
    revalidatePath(`/tax/sales-tax/${filing.id}`);
    const uploads = [...filing.uploads.filter((row) => row.kind !== outcome.row.kind), outcome.row];
    return { success: true as const, state: await stateOf(filing, { uploads }) };
  } catch (error) {
    console.error("Error saving an SRB line:", error);
    return { success: false as const, error: "Could not save this line. Please try again.", fieldErrors: {} as Record<string, string> };
  }
}

export async function removeSrbEntryAction(filingId: string, kind: SrbEntryKind, entryId: string) {
  try {
    const userId = await getCurrentUserId();
    if (!isSrbEntryKind(kind)) {
      return { success: false as const, error: "Choose whether this is a sale or a purchase." };
    }
    const filing = await loadSrbMonth(userId, filingId);
    if (!filing) return { success: false as const, error: "This month was not found." };
    if (filing.status !== STATUS_DRAFT) {
      return { success: false as const, error: "Lines can only be changed while the month is a draft." };
    }
    const outcome = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "SalesTaxFiling" WHERE id = ${filing.id} FOR UPDATE`;
      const stored = await tx.salesTaxUpload.findUnique({
        where: { filingId_kind: { filingId: filing.id, kind: SRB_UPLOAD_KIND[kind] } },
      });
      const entries = parseStoredSrbEntries<{ id: string }>(stored?.grid);
      const position = entries.findIndex((entry) => entry.id === String(entryId));
      if (position < 0) return { ok: false as const };
      entries.splice(position, 1);
      if (entries.length === 0) {
        await tx.salesTaxUpload.deleteMany({ where: { filingId: filing.id, kind: SRB_UPLOAD_KIND[kind] } });
        return { ok: true as const, row: null };
      }
      const row = await tx.salesTaxUpload.update({
        where: { filingId_kind: { filingId: filing.id, kind: SRB_UPLOAD_KIND[kind] } },
        data: { rowCount: entries.length, grid: entries as unknown as Prisma.InputJsonValue },
        select: { kind: true, grid: true },
      });
      return { ok: true as const, row };
    });
    if (outcome.ok === false) {
      return { success: false as const, error: "This line was not found. Refresh the page and try again." };
    }
    revalidatePath(`/tax/sales-tax/${filing.id}`);
    const others = filing.uploads.filter((row) => row.kind !== SRB_UPLOAD_KIND[kind]);
    const uploads = outcome.row ? [...others, outcome.row] : others;
    return { success: true as const, state: await stateOf(filing, { uploads }) };
  } catch (error) {
    console.error("Error removing an SRB line:", error);
    return { success: false as const, error: "Could not remove this line. Please try again." };
  }
}

/** Saves the figures that are not on any line. Invalid figures are refused and nothing is stored. */
export async function saveSrbFiguresAction(filingId: string, form: unknown) {
  try {
    const userId = await getCurrentUserId();
    const filing = await loadSrbMonth(userId, filingId);
    if (!filing) return { success: false as const, error: "This month was not found." };
    if (filing.status !== STATUS_DRAFT) {
      return { success: false as const, error: "Figures can only be changed while the month is a draft." };
    }
    const checked = validateSrbFiguresForm(form, { year: filing.periodYear, month: filing.periodMonth });
    if (checked.ok === false) return { success: false as const, error: checked.error };
    await prisma.salesTaxFiling.update({
      where: { id: filing.id },
      data: { figures: checked.value as unknown as Prisma.InputJsonValue },
    });
    revalidatePath(`/tax/sales-tax/${filing.id}`);
    return { success: true as const, state: await stateOf(filing, { figures: checked.value as unknown as Prisma.JsonValue }) };
  } catch (error) {
    console.error("Error saving the SRB figures:", error);
    return { success: false as const, error: "Could not save your figures. Please try again." };
  }
}

/**
 * Approves the estimate the user has just reviewed. It is worked out again
 * here, so only what the server computes can be approved. Nothing is sent to
 * SRB.
 */
export async function approveSrbReturnAction(filingId: string, confirmed: boolean) {
  try {
    if (confirmed !== true) {
      return { success: false as const, error: "Tick the box to confirm that you have reviewed the return." };
    }
    const userId = await getCurrentUserId();
    const filing = await loadSrbMonth(userId, filingId);
    if (!filing) return { success: false as const, error: "This month was not found." };
    if (filing.status !== STATUS_DRAFT) {
      return { success: false as const, error: "Only a draft return can be approved." };
    }
    const period = { year: filing.periodYear, month: filing.periodMonth };
    const gridOf = (kind: SrbEntryKind) => filing.uploads.find((row) => row.kind === SRB_UPLOAD_KIND[kind])?.grid;
    const sales = parseStoredSrbEntries<SrbSaleEntry>(gridOf("SALES"));
    const purchases = parseStoredSrbEntries<SrbPurchaseEntry>(gridOf("PURCHASES"));
    const figures = parseStoredSrbFigures(filing.figures);
    const dueDateProfile = await loadSrbDueDateProfile(userId, filing.id);
    const result = computeSrbReturn({
      period, sales, purchases, figures, today: todayInPakistan(), dueDateProfile,
    });
    const built = buildSrbApprovalPacket({
      approvedAt: new Date(),
      period,
      businessName: filing.business.businessName,
      registrationNo: filing.business.registrationNo,
      figures,
      sales,
      purchases,
      result,
      dueDateProfile,
    });
    if (built.ok === false) return { success: false as const, error: built.error };

    const updated = await prisma.salesTaxFiling.update({
      where: { id: filing.id },
      data: {
        approvedAt: new Date(built.packet.approvedAt),
        approvedPacket: built.packet as unknown as Prisma.InputJsonValue,
      },
      select: { approvedAt: true, approvedPacket: true },
    });
    revalidatePath(`/tax/sales-tax/${filing.id}`);
    return { success: true as const, state: await stateOf(filing, updated) };
  } catch (error) {
    console.error("Error approving the SRB return:", error);
    return { success: false as const, error: "Could not approve this return. Please try again." };
  }
}

/**
 * Bulk imports Annex-C (Sales) or Annex-A (Purchases) from an .xlsx, .xlsm, or
 * .csv file uploaded via FormData (`filingId`, `kind`, `mode` = append|replace,
 * and `file`). Runs inside FOR UPDATE so concurrent saves never clobber lines.
 */
export async function importSrbEntriesAction(formData: FormData) {
  try {
    const userId = await getCurrentUserId();
    const filingId = String(formData.get("filingId") ?? "");
    const rawKind = String(formData.get("kind") ?? "");
    const mode = String(formData.get("mode") ?? "append") === "replace" ? "replace" : "append";
    const file = formData.get("file");

    if (!isSrbEntryKind(rawKind)) {
      return {
        success: false as const,
        error: "Choose whether this spreadsheet is for Annex-C (Sales) or Annex-A (Purchases).",
        rowErrors: [] as SrbImportRowError[],
      };
    }
    const kind = rawKind;
    const filing = await loadSrbMonth(userId, filingId);
    if (!filing) {
      return {
        success: false as const,
        error: "This month was not found.",
        rowErrors: [] as SrbImportRowError[],
      };
    }
    if (filing.status !== STATUS_DRAFT) {
      return {
        success: false as const,
        error: "Lines can only be imported while the month is a draft.",
        rowErrors: [] as SrbImportRowError[],
      };
    }
    if (!(file instanceof File) || file.size === 0) {
      return {
        success: false as const,
        error: "Choose a non-empty .xlsx, .xlsm, or .csv file to upload.",
        rowErrors: [] as SrbImportRowError[],
      };
    }
    if (file.size > MAX_SRB_IMPORT_BYTES) {
      return {
        success: false as const,
        error: "File exceeds the 8 MB limit.",
        rowErrors: [] as SrbImportRowError[],
      };
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const period = { year: filing.periodYear, month: filing.periodMonth };
    const importKind = kind === "SALES" ? "SRB_SALES" : "SRB_PURCHASES";
    const parsed = await parseSrbAnnexImport({
      bytes,
      filename: file.name || "annex.xlsx",
      kind: importKind,
      period,
      maxEntries: MAX_SRB_ENTRIES,
    });
    if (parsed.ok === false) {
      return {
        success: false as const,
        error: parsed.error,
        rowErrors: parsed.rowErrors,
      };
    }

    const outcome = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "SalesTaxFiling" WHERE id = ${filing.id} FOR UPDATE`;
      const stored = await tx.salesTaxUpload.findUnique({
        where: { filingId_kind: { filingId: filing.id, kind: SRB_UPLOAD_KIND[kind] } },
      });
      const existing = mode === "replace" ? [] : parseStoredSrbEntries<SrbSaleEntry | SrbPurchaseEntry>(stored?.grid);
      const combined = [...existing, ...parsed.entries];
      if (combined.length > MAX_SRB_ENTRIES) {
        return {
          ok: false as const,
          error: `Importing ${parsed.entries.length} row(s) would exceed the ${MAX_SRB_ENTRIES}-line monthly limit (${existing.length} already saved). Switch to Replace mode or split the file.`,
        };
      }
      const data = {
        fileName: (file.name || "Imported file").slice(0, 180),
        fileSize: bytes.byteLength,
        rowCount: combined.length,
        grid: combined as unknown as Prisma.InputJsonValue,
      };
      const row = await tx.salesTaxUpload.upsert({
        where: { filingId_kind: { filingId: filing.id, kind: SRB_UPLOAD_KIND[kind] } },
        update: data,
        create: { filingId: filing.id, kind: SRB_UPLOAD_KIND[kind], ...data },
        select: { kind: true, grid: true },
      });
      return { ok: true as const, row };
    });

    if (!outcome.ok) {
      return {
        success: false as const,
        error: outcome.error,
        rowErrors: [] as SrbImportRowError[],
      };
    }
    revalidatePath(`/tax/sales-tax/${filing.id}`);
    const uploads = [...filing.uploads.filter((row) => row.kind !== outcome.row.kind), outcome.row];
    return {
      success: true as const,
      importedCount: parsed.entries.length,
      warnings: parsed.warnings,
      state: await stateOf(filing, { uploads }),
    };
  } catch (error) {
    console.error("Error importing SRB spreadsheet:", error);
    return {
      success: false as const,
      error: "Could not import this file. Please try again.",
      rowErrors: [] as SrbImportRowError[],
    };
  }
}

/**
 * Pulls previous month's Row 19 (net credit carried forward), active Annex-E
 * s.15B 1/12th capital goods installments, and same-FY Option Forms into this draft.
 */
export async function applySrbPreviousMonthCarryForwardAction(filingId: string) {
  try {
    const userId = await getCurrentUserId();
    const filing = await loadSrbMonth(userId, filingId);
    if (!filing) return { success: false as const, error: "This month was not found." };
    if (filing.status !== STATUS_DRAFT) {
      return { success: false as const, error: "Carry-forward can only be applied while the month is a draft." };
    }
    const prevContext = await loadPreviousSrbMonthContext(filing);
    if (!prevContext) {
      return { success: false as const, error: "No immediately preceding SRB month was found for this business." };
    }
    const currentFigures = parseStoredSrbFigures(filing.figures);
    const suggestion = computeSrbPreviousMonthCarryForward({
      currentPeriod: { year: filing.periodYear, month: filing.periodMonth },
      currentFigures,
      previousFiling: prevContext,
    });
    if (!suggestion) {
      return { success: false as const, error: "Nothing to pull from the previous month." };
    }
    const updatedFigures = applyCarryForwardToFigures(currentFigures, suggestion);
    await prisma.salesTaxFiling.update({
      where: { id: filing.id },
      data: { figures: updatedFigures as unknown as Prisma.InputJsonValue },
    });
    revalidatePath(`/tax/sales-tax/${filing.id}`);
    return {
      success: true as const,
      state: await stateOf(filing, { figures: updatedFigures as unknown as Prisma.JsonValue }),
    };
  } catch (error) {
    console.error("Error applying SRB carry-forward:", error);
    return { success: false as const, error: "Could not apply previous month's carry-forward." };
  }
}

/**
 * Records a user-reported e-SRB submission for an approved SRB draft.
 * This is not an SRB-verified filing status; preserve that distinction.
 */
export async function recordSrbPortalSubmissionAction(input: {
  filingId: string;
  psidNo?: string;
  srbReferenceNo?: string;
  cprMain?: string;
  cprWithholdingS1?: string;
  paymentDate?: string;
  notes?: string;
  acknowledgementReviewed: boolean;
}) {
  try {
    const userId = await getCurrentUserId();
    if (!isSrbStatusEvidenceMutationEnabled()) return { success: false as const, error: SRB_STATUS_EVIDENCE_DISABLED_MESSAGE };
    const filing = await loadSrbMonth(userId, input.filingId);
    if (!filing) return { success: false as const, error: "This month was not found." };
    if (filing.status !== STATUS_DRAFT) {
      return { success: false as const, error: "Only a draft return can record a user-reported submission." };
    }

    const currentState = await stateOf(filing);
    if (!currentState.review.canEstimate || currentState.review.approval?.current !== true) {
      return {
        success: false as const,
        error: "Approve the current worksheet before recording your e-SRB submission.",
      };
    }

    const validated = validateSrbSubmissionInput(input);
    if (validated.ok === false) {
      return { success: false as const, error: validated.error };
    }
    const sub = validated.value;
    const refToStore = sub.srbReferenceNo.slice(0, 80);

    const hasPaymentDetails = Boolean(
      sub.psidNo || sub.cprMain || sub.cprWithholdingS1 || sub.paymentDate || sub.notes,
    );
    const updated = await prisma.$transaction(async (tx) => {
      const updatedFiling = await tx.salesTaxFiling.update({
        where: { id: filing.id },
        data: {
          status: "USER_REPORTED_SUBMITTED",
          filedAt: null,
          fbrReferenceNo: null,
        },
        select: { status: true, filedAt: true, fbrReferenceNo: true },
      });

      await tx.taxAuditEvent.create({
        data: {
          userId,
          salesTaxFilingId: filing.id,
          eventType: "SRB_RETURN_SUBMISSION_REPORTED",
          eventDataJson: JSON.stringify({
            srbReferenceNo: refToStore,
            acknowledgementReviewedByUser: sub.acknowledgementReviewed,
            evidenceMode: "USER_REPORTED_METADATA_ONLY",
            userReported: true,
            portalVerified: false,
          }),
        },
      });

      if (hasPaymentDetails) {
        await tx.taxAuditEvent.create({
          data: {
            userId,
            salesTaxFilingId: filing.id,
            eventType: "SRB_PAYMENT_DETAILS_REPORTED",
            eventDataJson: JSON.stringify({
              psidNo: sub.psidNo,
              cprMain: sub.cprMain,
              cprWithholdingS1: sub.cprWithholdingS1,
              paymentDate: sub.paymentDate,
              notes: sub.notes,
              evidenceMode: "USER_REPORTED_PAYMENT_METADATA",
              userReported: true,
              portalVerified: false,
            }),
          },
        });
      }

      return updatedFiling;
    });

    revalidatePath("/tax/sales-tax");
    revalidatePath(`/tax/sales-tax/${filing.id}`);
    return {
      success: true as const,
      state: await stateOf(filing, updated),
    };
  } catch (error) {
    console.error("Error recording SRB submission:", error);
    return { success: false as const, error: "Could not record this submission. Please try again." };
  }
}

/** Records a user-reported Annex-C upload checkpoint; it does not verify e-SRB. */
export async function recordSrbAnnexCProgressAction(input: {
  filingId: string;
  status: "PARTIAL" | "COMPLETE";
  portalReference?: string;
}) {
  try {
    const userId = await getCurrentUserId();
    if (!isSrbStatusEvidenceMutationEnabled()) return { success: false as const, error: SRB_STATUS_EVIDENCE_DISABLED_MESSAGE };
    const filing = await loadSrbMonth(userId, input.filingId);
    if (!filing) return { success: false as const, error: "This month was not found." };
    if (filing.status !== STATUS_DRAFT) {
      return { success: false as const, error: "Only an open SRB draft can record Annex-C progress." };
    }
    if (input.status !== "PARTIAL" && input.status !== "COMPLETE") {
      return { success: false as const, error: "Choose partial or complete Annex-C progress." };
    }
    const portalReference = String(input.portalReference ?? "")
      .replace(/\\s+/g, " ")
      .trim()
      .slice(0, 80);
    await prisma.taxAuditEvent.create({
      data: {
        userId,
        salesTaxFilingId: filing.id,
        eventType: "SRB_ANNEX_C_PROGRESS_REPORTED",
        eventDataJson: JSON.stringify({
          status: input.status,
          portalReference: portalReference || null,
          userReported: true,
          portalVerified: false,
        }),
      },
    });
    revalidatePath(`/tax/sales-tax/${filing.id}`);
    return { success: true as const };
  } catch (error) {
    console.error("Error recording SRB Annex-C progress:", error);
    return { success: false as const, error: "Could not record Annex-C progress." };
  }
}

/** Reopens a submitted or user-reported SRB month to DRAFT for correction/revision. */
export async function reopenSrbDraftAction(filingId: string) {
  try {
    const userId = await getCurrentUserId();
    const filing = await loadSrbMonth(userId, filingId);
    if (!filing) return { success: false as const, error: "This month was not found." };
    if (filing.status !== STATUS_DRAFT && !isSrbStatusEvidenceMutationEnabled()) return { success: false as const, error: SRB_STATUS_EVIDENCE_DISABLED_MESSAGE };
    if (filing.status === STATUS_DRAFT) {
      return { success: true as const, state: await stateOf(filing) };
    }
    const updated = await prisma.salesTaxFiling.update({
      where: { id: filing.id },
      data: { status: STATUS_DRAFT },
      select: { status: true },
    });
    await prisma.taxAuditEvent.create({
      data: {
        userId,
        salesTaxFilingId: filing.id,
        eventType: "SRB_DRAFT_REOPENED",
        eventDataJson: JSON.stringify({ previousStatus: filing.status }),
      },
    });
    revalidatePath("/tax/sales-tax");
    revalidatePath(`/tax/sales-tax/${filing.id}`);
    return {
      success: true as const,
      state: await stateOf(filing, updated),
    };
  } catch (error) {
    console.error("Error reopening SRB draft:", error);
    return { success: false as const, error: "Could not reopen this draft. Please try again." };
  }
}

/**
 * Sets amended=true and fills Row 25 (taxPaidPrevious25) from the previously
 * submitted SRB snapshot so the taxpayer can prepare a revised return (SST-03A).
 */
export async function prepareSrbAmendedReturnAction(filingId: string) {
  try {
    const userId = await getCurrentUserId();
    const filing = await loadSrbMonth(userId, filingId);
    if (!filing) return { success: false as const, error: "This month was not found." };
    if (filing.status !== STATUS_DRAFT) {
      return { success: false as const, error: "Reopen the submitted return as a draft first." };
    }
    const meta = await loadSrbFilingMeta(filing);
    if (!meta.submittedSnapshot) {
      return { success: false as const, error: "No prior submitted snapshot found for this month." };
    }
    const currentFigures = parseStoredSrbFigures(filing.figures);
    const updatedFigures = {
      ...currentFigures,
      amended: true,
      taxPaidPrevious25: Math.max(0, meta.submittedSnapshot.balancePayable),
    };
    await prisma.salesTaxFiling.update({
      where: { id: filing.id },
      data: { figures: updatedFigures as unknown as Prisma.InputJsonValue },
    });
    revalidatePath(`/tax/sales-tax/${filing.id}`);
    return {
      success: true as const,
      state: await stateOf(filing, { figures: updatedFigures as unknown as Prisma.JsonValue }),
    };
  } catch (error) {
    console.error("Error preparing SRB amended return:", error);
    return { success: false as const, error: "Could not prepare revised SST-03A figures." };
  }
}

export interface SrbAnnualBusinessOption {
  id: string;
  businessName: string;
  registrationNo: string;
  hasFbr?: boolean;
}

export async function getSrbAnnualRollupAction(input?: {
  businessId?: string;
  startYear?: number;
}): Promise<
  | {
      success: true;
      businesses: SrbAnnualBusinessOption[];
      selectedBusinessId: string | null;
      rollup: SrbAnnualRollup | null;
      fbrFySummary?: {
        hasFbr: boolean;
        fbrMonthsCount: number;
        fbrSubmittedCount: number;
      };
    }
  | { success: false; error: string }
> {
  try {
    const userId = await getCurrentUserId();
    const allBusinesses = await prisma.salesTaxProfile.findMany({
      where: { userId },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        businessName: true,
        registrationNo: true,
        authorities: true,
      },
    });
    const businesses: SrbAnnualBusinessOption[] = allBusinesses
      .filter((b) => parseStoredAuthorities(b.authorities).includes("SRB"))
      .map((b) => ({
        id: b.id,
        businessName: b.businessName,
        registrationNo: b.registrationNo,
        hasFbr: parseStoredAuthorities(b.authorities).includes("FBR"),
      }));
    if (businesses.length === 0) {
      return {
        success: true,
        businesses: [],
        selectedBusinessId: null,
        rollup: null,
      };
    }

    const chosen =
      businesses.find((b) => b.id === input?.businessId) ?? businesses[0];
    const startYear =
      typeof input?.startYear === "number" &&
      Number.isInteger(input.startYear) &&
      input.startYear >= 2025 &&
      input.startYear <= 2040
        ? input.startYear
        : 2026;

    const fyFilings = await prisma.salesTaxFiling.findMany({
      where: {
        userId,
        businessId: chosen.id,
        authority: "SRB",
        OR: [
          { periodYear: startYear, periodMonth: { gte: 7, lte: 12 } },
          { periodYear: startYear + 1, periodMonth: { gte: 1, lte: 6 } },
        ],
      },
      select: {
        id: true,
        status: true,
        periodYear: true,
        periodMonth: true,
        figures: true,
        fbrReferenceNo: true,
        uploads: { select: { kind: true, grid: true } },
      },
    });

    const monthlyFilings: SrbAnnualMonthInput[] = fyFilings.map((f) => {
      const gridOf = (k: SrbEntryKind) =>
        f.uploads.find((row) => row.kind === SRB_UPLOAD_KIND[k])?.grid;
      return {
        filingId: f.id,
        period: { year: f.periodYear, month: f.periodMonth },
        status: f.status,
        referenceNo: f.fbrReferenceNo,
        sales: parseStoredSrbEntries<SrbSaleEntry>(gridOf("SALES")),
        purchases: parseStoredSrbEntries<SrbPurchaseEntry>(gridOf("PURCHASES")),
        figures: parseStoredSrbFigures(f.figures),
      };
    });

    // Check prior June (month 6 of startYear) if it exists to audit July opening Row 6.
    let priorJuneRow19Paisa: number | null = null;
    const priorJune = await prisma.salesTaxFiling.findUnique({
      where: {
        businessId_authority_periodYear_periodMonth: {
          businessId: chosen.id,
          authority: "SRB",
          periodYear: startYear,
          periodMonth: 6,
        },
      },
      select: {
        periodYear: true,
        periodMonth: true,
        figures: true,
        uploads: { select: { kind: true, grid: true } },
      },
    });
    if (priorJune) {
      const gridOf = (k: SrbEntryKind) =>
        priorJune.uploads.find((row) => row.kind === SRB_UPLOAD_KIND[k])?.grid;
      const juneRes = computeSrbReturn({
        period: { year: priorJune.periodYear, month: priorJune.periodMonth },
        sales: parseStoredSrbEntries<SrbSaleEntry>(gridOf("SALES")),
        purchases: parseStoredSrbEntries<SrbPurchaseEntry>(gridOf("PURCHASES")),
        figures: parseStoredSrbFigures(priorJune.figures),
      });
      if (juneRes.canEstimate) {
        priorJuneRow19Paisa = juneRes.bySr["19"]?.amount ?? 0;
      }
    }

    const rollup = buildSrbAnnualRollup({
      businessName: chosen.businessName,
      registrationNo: chosen.registrationNo,
      startYear,
      monthlyFilings,
      priorJuneRow19Paisa,
    });

    let fbrFySummary: { hasFbr: boolean; fbrMonthsCount: number; fbrSubmittedCount: number } | undefined;
    if (chosen.hasFbr) {
      const fbrMonths = await prisma.salesTaxFiling.findMany({
        where: {
          userId,
          businessId: chosen.id,
          authority: "FBR",
          OR: [
            { periodYear: startYear, periodMonth: { gte: 7, lte: 12 } },
            { periodYear: startYear + 1, periodMonth: { gte: 1, lte: 6 } },
          ],
        },
        select: { status: true },
      });
      fbrFySummary = {
        hasFbr: true,
        fbrMonthsCount: fbrMonths.length,
        fbrSubmittedCount: fbrMonths.filter(
          (f) => f.status === "SUBMITTED" || f.status === "FILED",
        ).length,
      };
    }

    return {
      success: true,
      businesses,
      selectedBusinessId: chosen.id,
      rollup,
      fbrFySummary,
    };
  } catch (error) {
    console.error("Error computing SRB annual rollup:", error);
    return { success: false, error: "Could not load SRB annual summary." };
  }
}

/** Legacy automatic matching is disabled: a guessed bank row is not verified payment evidence. */
export async function verifySrbBankPaymentsAction(_formData: FormData) {
  return { success: false as const, error: "Automatic bank matching is disabled. Use Bank Intelligence to review transactions; record verified payment details separately." };
}

export async function exportSrbAnnualExcelAction(input: {
  businessId: string;
  startYear: number;
}): Promise<
  | { success: true; fileName: string; base64: string }
  | { success: false; error: string }
> {
  try {
    const res = await getSrbAnnualRollupAction({
      businessId: input.businessId,
      startYear: input.startYear,
    });
    if (res.success === false) {
      return { success: false as const, error: res.error };
    }
    if (!res.rollup) {
      return { success: false as const, error: "No SRB business found for annual export." };
    }
    const bytes = await buildSrbAnnualWorkbook(res.rollup);
    const safeStrn = (res.rollup.registrationNo.replace(/\D/g, "") || "SNTN").slice(0, 20);
    return {
      success: true,
      fileName: `SRB-SST03-${safeStrn}-FY${res.rollup.startYear}-${String(res.rollup.endYear).slice(-2)}.xlsx`,
      base64: Buffer.from(bytes).toString("base64"),
    };
  } catch (error) {
    console.error("Error exporting SRB annual workbook:", error);
    return { success: false as const, error: "Could not generate SRB annual Excel workbook." };
  }
}

// ---------------------------------------------------------------------------
// Phase 7: e-SRB Portal Connect & Desktop Agent Handoff
// ---------------------------------------------------------------------------

export interface SrbPortalConnectionView {
  id: string;
  status: string;
  agentId: string | null;
  message: string | null;
  errorMessage: string | null;
  lastHeartbeat: string | null;
  startedAt: string | null;
  completedAt: string | null;
}

export interface SrbJobLogEntry {
  step?: string;
  label?: string;
  detail?: string;
}

export interface SrbJobView {
  id: string;
  jobType: string;
  status: string;
  pauseAction: string | null;
  pauseMessage: string | null;
  errorMessage: string | null;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  resultSummary: Record<string, unknown> | null;
  logs: SrbJobLogEntry[];
}

export interface SrbDeviceView {
  id: string;
  deviceName: string | null;
  partitionKey: string;
  status: string;
  localFbrConnectedAt: string | null;
  lastSeenAt: string | null;
  createdAt: string;
}

export interface SrbPortalConnectState {
  statusEvidenceMutationsEnabled: boolean;
  filingId: string;
  status: string;
  filedAt: string | null;
  submissionRecordedAt: string | null;
  paymentDetailsRecordedAt: string | null;
  srbReferenceNo: string | null;
  psidNo: string | null;
  cprMain: string | null;
  cprWithholdingS1: string | null;
  paymentDate: string | null;
  businessName: string;
  registrationNo: string;
  periodLabel: string;
  packetFingerprint: string;
  readiness: SrbPortalReadiness;
  portalMap: SrbPortalMap;
  dueDateProfile: SrbMonthState["dueDateProfile"];
  connection: SrbPortalConnectionView | null;
  jobs: SrbJobView[];
  devices: SrbDeviceView[];
  srbWindowOpen: boolean;
  liveFilingEnabled: boolean;
  annexCProgress: {
    status: "PARTIAL" | "COMPLETE" | null;
    recordedAt: string | null;
    portalReference: string | null;
  };
}

const ACTIVE_SRB_JOB_STATUSES = [
  JOB_STATUSES.CREATED,
  JOB_STATUSES.OFFERED_TO_DEVICE,
  JOB_STATUSES.ACCEPTED_BY_DEVICE,
  JOB_STATUSES.RUNNING,
  JOB_STATUSES.AWAITING_USER_ACTION,
];

function serializeSrbConnection(row: {
  id: string;
  status: string;
  agentId: string | null;
  message: string | null;
  errorMessage: string | null;
  lastHeartbeat: Date | null;
  startedAt: Date | null;
  completedAt: Date | null;
}): SrbPortalConnectionView {
  return {
    id: row.id,
    status: row.status,
    agentId: row.agentId,
    message: row.message,
    errorMessage: row.errorMessage,
    lastHeartbeat: row.lastHeartbeat?.toISOString() ?? null,
    startedAt: row.startedAt?.toISOString() ?? null,
    completedAt: row.completedAt?.toISOString() ?? null,
  };
}

function safeParseObj(raw: string | null | undefined): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function safeParseLogs(raw: string | null | undefined): SrbJobLogEntry[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item === "object")
      .map((item: Record<string, unknown>) => ({
        step: typeof item.step === "string" ? item.step : undefined,
        label: typeof item.label === "string" ? item.label : undefined,
        detail: typeof item.detail === "string" ? item.detail : undefined,
      }));
  } catch {
    return [];
  }
}

export async function getSrbConnectStateAction(filingId: string) {
  try {
    const userId = await getCurrentUserId();
    const ctx = await loadSalesTaxSrbContext(userId, filingId);
    if (!ctx) {
      return { success: false as const, error: "SRB filing not found." };
    }

    const srbPartitionPrefix = generateSrbPartitionKey(userId);
    const [connection, jobs, devices, annexCProgressEvent] = await Promise.all([
      prisma.fbrConnection.findUnique({
        where: { salesTaxFilingId: ctx.filing.id },
      }),
      prisma.localAgentJob.findMany({
        where: { salesTaxFilingId: ctx.filing.id, userId },
        orderBy: { createdAt: "desc" },
        take: 10,
        select: {
          id: true,
          jobType: true,
          status: true,
          pauseAction: true,
          pauseMessage: true,
          errorMessage: true,
          createdAt: true,
          startedAt: true,
          completedAt: true,
          resultJson: true,
          logsJson: true,
        },
      }),
      prisma.trustedDevice.findMany({
        where: { userId, partitionKey: srbPartitionPrefix },
        orderBy: { lastSeenAt: "desc" },
        take: 5,
        select: {
          id: true,
          deviceName: true,
          partitionKey: true,
          status: true,
          localFbrConnectedAt: true,
          lastSeenAt: true,
          createdAt: true,
        },
      }),
      prisma.taxAuditEvent.findFirst({
        where: {
          salesTaxFilingId: ctx.filing.id,
          userId,
          eventType: "SRB_ANNEX_C_PROGRESS_REPORTED",
        },
        orderBy: { createdAt: "desc" },
        select: { createdAt: true, eventDataJson: true },
      }),
    ]);

    const activeDevice = devices.find(
      (d) => d.status === "ACTIVE" && Boolean(d.lastSeenAt) &&
        Date.now() - d.lastSeenAt!.getTime() <= 25_000,
    );
    let effectiveLocalSrbConnectedAt = activeDevice?.localFbrConnectedAt ?? null;
    let srbWindowOpen = Boolean(effectiveLocalSrbConnectedAt);
    if (activeDevice) {
      try {
        const latestWindowEvent = await prisma.taxAuditEvent.findFirst({
          where: {
            deviceId: activeDevice.id,
            eventType: {
              in: [
                "DEVICE_READY",
                "DEVICE_FBR_WINDOW_OPEN",
                "DEVICE_FBR_DISCONNECTED",
                "DEVICE_REGISTERED",
                "DESKTOP_SESSION_CREATED",
              ],
            },
          },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          select: { eventType: true, createdAt: true, eventDataJson: true },
        });
        if (latestWindowEvent) {
          // A historical ready timestamp or an old agent's heartbeat is not
          // evidence of a current SRB login. Only trust the updated protocol.
          const eventData = safeParseObj(latestWindowEvent.eventDataJson);
          if (latestWindowEvent.eventType === "DEVICE_READY" && eventData?.srbAuthCheckVersion !== 1) {
            effectiveLocalSrbConnectedAt = null;
          }
          const isResetOrUnauthEvent =
            latestWindowEvent.eventType === "DEVICE_FBR_WINDOW_OPEN" ||
            latestWindowEvent.eventType === "DEVICE_FBR_DISCONNECTED" ||
            latestWindowEvent.eventType === "DESKTOP_SESSION_CREATED" ||
            latestWindowEvent.eventType === "DEVICE_REGISTERED";
          if (isResetOrUnauthEvent) {
            effectiveLocalSrbConnectedAt = null;
          }
          if (!effectiveLocalSrbConnectedAt) {
            srbWindowOpen =
              latestWindowEvent.eventType === "DEVICE_FBR_WINDOW_OPEN" ||
              latestWindowEvent.eventType === "DEVICE_READY";
          } else {
            srbWindowOpen = true;
          }
        } else {
          effectiveLocalSrbConnectedAt = null;
          srbWindowOpen = false;
        }
      } catch {
        // If the status evidence cannot be read, do not claim a sign-in.
        effectiveLocalSrbConnectedAt = null;
        srbWindowOpen = false;
      }
    }

    const meta = ctx.state.filingMeta;
    const annexCProgressData = safeParseObj(annexCProgressEvent?.eventDataJson);
    const annexCProgressStatus =
      annexCProgressData?.status === "PARTIAL" || annexCProgressData?.status === "COMPLETE"
        ? annexCProgressData.status
        : null;
    const state: SrbPortalConnectState = {
      statusEvidenceMutationsEnabled: isSrbStatusEvidenceMutationEnabled(),
      filingId: ctx.filing.id,
      status: ctx.filing.status,
      filedAt: ctx.filing.filedAt?.toISOString() ?? null,
      submissionRecordedAt: meta?.submissionRecordedAt ?? null,
      paymentDetailsRecordedAt: meta?.paymentDetailsRecordedAt ?? null,
      srbReferenceNo: meta?.referenceNo ?? ctx.filing.fbrReferenceNo,
      psidNo: meta?.psidNo ?? null,
      cprMain: meta?.cprMain ?? null,
      cprWithholdingS1: meta?.cprWithholdingS1 ?? null,
      paymentDate: meta?.paymentDate ?? null,
      businessName: ctx.business.businessName,
      registrationNo: ctx.business.registrationNo,
      periodLabel: formatPeriod(ctx.period),
      packetFingerprint: ctx.fingerprint,
      readiness: ctx.readiness,
      portalMap: ctx.portalMap,
      dueDateProfile: ctx.state.dueDateProfile ?? null,
      connection: connection ? serializeSrbConnection(connection) : null,
      jobs: jobs.map((j) => ({
        id: j.id,
        jobType: j.jobType,
        status: j.status,
        pauseAction: j.pauseAction,
        pauseMessage: j.pauseMessage,
        errorMessage: j.errorMessage,
        createdAt: j.createdAt.toISOString(),
        startedAt: j.startedAt?.toISOString() ?? null,
        completedAt: j.completedAt?.toISOString() ?? null,
        resultSummary: safeParseObj(j.resultJson),
        logs: safeParseLogs(j.logsJson),
      })),
      devices: devices.map((d) => ({
        id: d.id,
        deviceName: d.deviceName,
        partitionKey: d.partitionKey,
        status: d.status,
        localFbrConnectedAt:
          activeDevice && d.id === activeDevice.id
            ? effectiveLocalSrbConnectedAt?.toISOString() ?? null
            : null,
        lastSeenAt: d.lastSeenAt?.toISOString() ?? null,
        createdAt: d.createdAt.toISOString(),
      })),
      srbWindowOpen,
      liveFilingEnabled: isLiveFilingEnabledByDeployment(),
      annexCProgress: {
        status: annexCProgressStatus,
        recordedAt: annexCProgressStatus ? annexCProgressEvent?.createdAt.toISOString() ?? null : null,
        portalReference:
          annexCProgressStatus && typeof annexCProgressData?.portalReference === "string"
            ? annexCProgressData.portalReference
            : null,
      },
    };

    return { success: true as const, state };
  } catch (error) {
    console.error("Error loading SRB Portal Connect state:", error);
    return {
      success: false as const,
      error: "Could not load e-SRB Portal Connect state.",
    };
  }
}

/** Records user-reported e-SRB profile facts for scoped dates and monthly-only guards. */
export async function recordSrbDueDateProfileAction(input: unknown) {
  try {
    if (!input || typeof input !== "object" || Array.isArray(input)) {
      return { success: false as const, error: "Check the profile fields and try again." };
    }
    const payload = input as Record<string, unknown>;
    const filingId = typeof payload.filingId === "string" ? payload.filingId : "";
    if (payload.profileReviewed !== true) {
      return { success: false as const, error: "Confirm that you checked the official e-SRB profile before saving these details." };
    }
    const dueDateProfile = normalizeSrbDueDateProfile({
      returnFrequency: payload.returnFrequency,
      registeredServiceCpcs: payload.registeredServiceCpcs,
      confirmedByUserFromESrbProfile: true,
    });
    if (!dueDateProfile) {
      return {
        success: false as const,
        error: "Choose a return frequency and enter only full five-digit registered service CPC codes (up to 50).",
      };
    }

    const userId = await getCurrentUserId();
    const filing = await loadSrbMonth(userId, filingId);
    if (!filing) return { success: false as const, error: "SRB filing not found." };
    if (filing.status !== STATUS_DRAFT) {
      return { success: false as const, error: "Profile details can only be changed while this SRB month is a draft." };
    }

    const recordedAt = new Date().toISOString();
    await prisma.taxAuditEvent.create({
      data: {
        userId,
        salesTaxFilingId: filing.id,
        eventType: "SRB_DUE_DATE_PROFILE_REPORTED",
        eventDataJson: JSON.stringify({
          authority: "SRB",
          returnFrequency: dueDateProfile.returnFrequency,
          registeredServiceCpcs: [...dueDateProfile.registeredServiceCpcs],
          userAttested: true,
          portalVerified: false,
          recordedAt,
        }),
      },
    });

    revalidatePath(`/tax/sales-tax/${filing.id}`);
    return { success: true as const, state: await stateOf(filing) };
  } catch (error) {
    console.error("Error recording SRB due-date profile confirmation:", error);
    return { success: false as const, error: "Could not save the e-SRB profile details. Please try again." };
  }
}

export async function startSrbPortalConnectionAction(filingId: string) {
  try {
    const userId = await getCurrentUserId();
    const ctx = await loadSalesTaxSrbContext(userId, filingId);
    if (!ctx) {
      return { success: false as const, error: "SRB filing not found." };
    }
    if (!ctx.readiness.ready) {
      return {
        success: false as const,
        error: ctx.readiness.blockers[0] || "Approve your SRB return first.",
      };
    }

    const srbPartitionKey = generateSrbPartitionKey(userId);
    const freshDevice = await prisma.trustedDevice.findFirst({
      where: {
        userId,
        partitionKey: srbPartitionKey,
        status: "ACTIVE",
        localFbrConnectedAt: { not: null },
        lastSeenAt: { gt: new Date(Date.now() - 25_000) },
      },
      orderBy: { lastSeenAt: "desc" },
    });

    const status = freshDevice ? "AGENT_CONNECTED" : "WAITING_FOR_AGENT";
    const message = freshDevice
      ? `TR Filing Agent connected to e-SRB (${freshDevice.partitionKey})`
      : "Waiting for TR Filing Agent to connect to e.srb.gos.pk...";

    const conn = await prisma.fbrConnection.upsert({
      where: { salesTaxFilingId: ctx.filing.id },
      update: {
        status,
        agentId: freshDevice?.id ?? null,
        partitionKey: freshDevice?.partitionKey ?? null,
        deviceId: freshDevice?.id ?? null,
        message,
        errorMessage: null,
        lastHeartbeat: new Date(),
      },
      create: {
        userId,
        salesTaxFilingId: ctx.filing.id,
        status,
        agentId: freshDevice?.id ?? null,
        partitionKey: freshDevice?.partitionKey ?? null,
        deviceId: freshDevice?.id ?? null,
        message,
        startedAt: new Date(),
        lastHeartbeat: new Date(),
      },
    });

    await prisma.taxAuditEvent.create({
      data: {
        userId,
        salesTaxFilingId: ctx.filing.id,
        deviceId: freshDevice?.id ?? null,
        eventType: "SRB_CONNECTION_STARTED",
        eventDataJson: JSON.stringify({
          jobScope: JOB_SCOPES.SALES_TAX,
          authority: "SRB",
          periodLabel: formatPeriod(ctx.period),
          status,
        }),
      },
    });

    revalidatePath(`/tax/sales-tax/${ctx.filing.id}`);
    return { success: true as const, connection: serializeSrbConnection(conn) };
  } catch (error) {
    console.error("Error starting SRB connection:", error);
    return {
      success: false as const,
      error: "Could not start e-SRB Portal connection.",
    };
  }
}

async function queueSrbDesktopJob(
  filingId: string,
  jobType:
    | typeof JOB_TYPES.SRB_DRY_RUN
    | typeof JOB_TYPES.SRB_ASSISTED_FILING,
  monthlyProfileConfirmed = false,
) {
  if (jobType === JOB_TYPES.SRB_ASSISTED_FILING && monthlyProfileConfirmed !== true) {
    return {
      success: false as const,
      error: "Confirm from the official e-SRB profile that this is a monthly return before starting guided filing. TaxRocket cannot verify profile frequency; quarterly or unknown profiles are not supported.",
    };
  }
  const userId = await getCurrentUserId();
  const ctx = await loadSalesTaxSrbContext(userId, filingId);
  if (!ctx) {
    return { success: false as const, error: "SRB filing not found." };
  }
  const dueDateProfile = ctx.state.dueDateProfile;
  if (
    jobType === JOB_TYPES.SRB_ASSISTED_FILING &&
    (!dueDateProfile ||
      dueDateProfile.confirmedByUserFromESrbProfile !== true ||
      dueDateProfile.returnFrequency !== "monthly")
  ) {
    return {
      success: false as const,
      error: "Save a user-confirmed monthly return frequency and registered service CPC list from the official e-SRB profile first. Quarterly or unknown profiles are read-only in this monthly workflow.",
    };
  }
  if (!ctx.readiness.ready) {
    return {
      success: false as const,
      error:
        ctx.readiness.blockers[0] ||
        "Approve this SRB return before queueing an e-SRB job.",
    };
  }
  if (
    jobType === JOB_TYPES.SRB_ASSISTED_FILING &&
    !ctx.readiness.guidedFilingAllowed
  ) {
    const noInvoiceActivity = ctx.state.review.problems.some((problem) => problem.code === "srb_no_invoices");
    const dueDateProfileReview = ctx.state.review.problems.some((problem) => problem.code === "srb_due_date_profile_review");
    const quarterlyProfileUnsupported = ctx.state.review.problems.some((problem) => problem.code === "srb_quarterly_profile_unsupported");
    return {
      success: false as const,
      error: noInvoiceActivity
        ? "No invoice activity is recorded. TaxRocket cannot guide an invoice-based return as a nil return; use the official e-SRB nil-return process if applicable. Read-only checks remain available."
        : quarterlyProfileUnsupported
          ? "The profile is quarterly, but TaxRocket supports monthly worksheets only. Use read-only checks and confirm the prescribed quarterly period with SRB."
          : dueDateProfileReview
            ? "A profile-scoped SRB extension may affect this period. Confirm the registered CPC and applicable due date with SRB; assisted filing stays disabled until the date can be safely determined."
            : "Guided filing is unavailable for this worksheet. Use read-only checks and review the listed pre-filing warnings.",
    };
  }
  if (
    jobType === JOB_TYPES.SRB_ASSISTED_FILING &&
    ctx.filing.status !== STATUS_DRAFT
  ) {
    return {
      success: false as const,
      error:
        "This SRB period is not an open draft. Reopen it on Review return before starting guided filing.",
    };
  }

  const existingRunning = await prisma.localAgentJob.findFirst({
    where: {
      salesTaxFilingId: ctx.filing.id,
      userId,
      status: { in: ACTIVE_SRB_JOB_STATUSES },
    },
  });
  if (existingRunning) {
    return {
      success: false as const,
      error: `A ${existingRunning.jobType} job is already ${existingRunning.status}. Cancel or finish it first.`,
    };
  }

  const payload = {
    jobScope: "SALES_TAX",
    authority: "SRB",
    salesTaxFilingId: ctx.filing.id,
    periodYear: ctx.period.year,
    periodMonth: ctx.period.month,
    registrationNo: ctx.business.registrationNo,
    packetFingerprint: ctx.fingerprint,
    dryRun: jobType === JOB_TYPES.SRB_DRY_RUN,
    monthlyProfileConfirmation: jobType === JOB_TYPES.SRB_ASSISTED_FILING && dueDateProfile
      ? {
          returnFrequency: dueDateProfile.returnFrequency,
          registeredServiceCpcs: [...dueDateProfile.registeredServiceCpcs],
          userAttested: dueDateProfile.confirmedByUserFromESrbProfile,
          portalVerified: false,
          recordedAt: new Date().toISOString(),
        }
      : null,
    requiresHumanConfirmation: true,
    livePilotState: {
      phase: "start",
      confirmations: [],
    },
  };

  const job = await prisma.localAgentJob.create({
    data: {
      userId,
      salesTaxFilingId: ctx.filing.id,
      jobScope: JOB_SCOPES.SALES_TAX,
      jobType,
      status: JOB_STATUSES.CREATED,
      payloadJson: JSON.stringify(payload),
      expiresAt: new Date(Date.now() + 2 * 60 * 60 * 1000),
    },
  });

  const connStatus =
    jobType === JOB_TYPES.SRB_DRY_RUN ? "DRY_RUN_QUEUED" : "FILING_QUEUED";

  const periodLabel = formatPeriod(ctx.period);
  await prisma.fbrConnection.upsert({
    where: { salesTaxFilingId: ctx.filing.id },
    update: {
      status: connStatus,
      message: `${jobType === JOB_TYPES.SRB_DRY_RUN ? "e-SRB dry run & census" : "Guided e-SRB SST-03 filing"} queued for ${periodLabel}`,
      errorMessage: null,
      lastHeartbeat: new Date(),
    },
    create: {
      userId,
      salesTaxFilingId: ctx.filing.id,
      status: connStatus,
      message: `${jobType === JOB_TYPES.SRB_DRY_RUN ? "e-SRB dry run & census" : "Guided e-SRB SST-03 filing"} queued for ${periodLabel}`,
      startedAt: new Date(),
      lastHeartbeat: new Date(),
    },
  });

  await prisma.taxAuditEvent.create({
    data: {
      userId,
      salesTaxFilingId: ctx.filing.id,
      jobId: job.id,
      eventType:
        jobType === JOB_TYPES.SRB_DRY_RUN
          ? "SRB_DRY_RUN_QUEUED"
          : "SRB_FILING_QUEUED",
      eventDataJson: JSON.stringify({
        authority: "SRB",
        periodLabel,
        packetFingerprint: ctx.fingerprint,
        monthlyProfileConfirmation: jobType === JOB_TYPES.SRB_ASSISTED_FILING && dueDateProfile
          ? {
              returnFrequency: dueDateProfile.returnFrequency,
              registeredServiceCpcs: [...dueDateProfile.registeredServiceCpcs],
              userAttested: dueDateProfile.confirmedByUserFromESrbProfile,
              portalVerified: false,
            }
          : null,
      }),
    },
  });

  await createNotification({
    userId,
    type: "FBR_STATUS",
    title:
      jobType === JOB_TYPES.SRB_DRY_RUN
        ? "e-SRB dry run queued"
        : "e-SRB guided filing queued",
    message: `${periodLabel} (${ctx.business.businessName}) is queued for TR Filing Agent.`,
    link: `/tax/sales-tax/${ctx.filing.id}`,
  });

  revalidatePath(`/tax/sales-tax/${ctx.filing.id}`);
  return {
    success: true as const,
    job: {
      id: job.id,
      jobType: job.jobType,
      status: job.status,
    },
  };
}

export async function queueSrbDryRunJobAction(filingId: string) {
  try {
    return await queueSrbDesktopJob(filingId, JOB_TYPES.SRB_DRY_RUN);
  } catch (error) {
    console.error("Error queueing SRB dry run job:", error);
    return {
      success: false as const,
      error: "Could not queue e-SRB dry run.",
    };
  }
}

export async function queueSrbAssistedFilingJobAction(
  filingId: string,
  monthlyProfileConfirmed: boolean,
) {
  try {
    return await queueSrbDesktopJob(
      filingId,
      JOB_TYPES.SRB_ASSISTED_FILING,
      monthlyProfileConfirmed,
    );
  } catch (error) {
    console.error("Error queueing SRB assisted filing job:", error);
    return {
      success: false as const,
      error: "Could not queue e-SRB guided filing.",
    };
  }
}

export async function resumeSrbJobAfterPauseAction(
  jobId: string,
  resumeData?: Record<string, unknown>,
) {
  try {
    const userId = await getCurrentUserId();
    const job = await prisma.localAgentJob.findFirst({
      where: { id: String(jobId ?? ""), userId },
    });
    if (!job || !isSrbJobType(job.jobType) || !job.salesTaxFilingId) {
      return { success: false as const, error: "SRB job not found." };
    }
    if (job.status !== JOB_STATUSES.AWAITING_USER_ACTION) {
      return {
        success: false as const,
        error: `Job is not awaiting action (status: ${job.status}).`,
      };
    }
    const filingContext = await loadSalesTaxSrbContext(userId, job.salesTaxFilingId);
    if (!filingContext || !filingContext.readiness.ready) {
      return {
        success: false as const,
        error: filingContext?.readiness.blockers[0] || "SRB return is no longer ready for this action.",
      };
    }
    if (
      job.jobType === JOB_TYPES.SRB_ASSISTED_FILING &&
      !filingContext.readiness.guidedFilingAllowed
    ) {
      const noInvoiceActivity = filingContext.state.review.problems.some((problem) => problem.code === "srb_no_invoices");
      const dueDateProfileReview = filingContext.state.review.problems.some((problem) => problem.code === "srb_due_date_profile_review");
      return {
        success: false as const,
        error: noInvoiceActivity
          ? "No invoice activity is recorded. Guided invoice-based filing is unavailable for a nil return."
          : dueDateProfileReview
            ? "A profile-scoped SRB extension may affect this period. Confirm the registered CPC and applicable due date with SRB before continuing."
            : "Guided filing is unavailable for this worksheet; review the current pre-filing checks.",
      };
    }

    const payload = safeParseObj(job.payloadJson) || {};
    const profileConfirmation = parseSrbDueDateProfileConfirmation(payload.monthlyProfileConfirmation);
    if (
      job.jobType === JOB_TYPES.SRB_ASSISTED_FILING &&
      (!profileConfirmation ||
        profileConfirmation.returnFrequency !== "monthly" ||
        !sameSrbDueDateProfile(profileConfirmation, filingContext.state.dueDateProfile))
    ) {
      return {
        success: false as const,
        error: "This guided job has no valid user confirmation of a monthly e-SRB profile. Re-check the official profile and queue a new guided job if monthly.",
      };
    }
    const resultJson = safeParseObj(job.resultJson) || {};
    const requiredAction = String(
      resultJson.requiredAction || job.pauseAction || "",
    ).toLowerCase();

    if (
      (requiredAction.includes("final_review") ||
        requiredAction.includes("final_submit")) &&
      resumeData?.finalSubmitConfirmed !== true
    ) {
      return {
        success: false as const,
        error:
          "Explicitly confirm final e-SRB submission before resuming at the submit gate.",
      };
    }

    if (
      requiredAction === "srb_review_pause" &&
      (resumeData?.acknowledged !== true ||
        typeof resumeData?.acknowledgementText !== "string" ||
        !resumeData.acknowledgementText.trim())
    ) {
      return {
        success: false as const,
        error: "Tick the confirmation box before continuing.",
      };
    }

    const livePilotState =
      (payload.livePilotState as {
        phase?: string;
        confirmations?: unknown[];
      }) || {};
    const currentPhase = livePilotState.phase || "start";
    const nextPhase = getNextFbrPilotPhase(requiredAction, currentPhase);
    const existingConfirmations = Array.isArray(livePilotState.confirmations)
      ? livePilotState.confirmations
      : [];

    const updatedPayload = {
      ...payload,
      livePilotState: {
        phase: nextPhase,
        confirmations: [
          ...existingConfirmations,
          {
            action: requiredAction,
            confirmedAt: new Date().toISOString(),
            confirmedByUserId: userId,
            ...(typeof resumeData?.acknowledgementText === "string"
              ? {
                  acknowledgementText:
                    resumeData.acknowledgementText.slice(0, 1000),
                }
              : {}),
          },
        ],
      },
    };

    const updated = await prisma.localAgentJob.update({
      where: { id: job.id },
      data: {
        status: JOB_STATUSES.OFFERED_TO_DEVICE,
        payloadJson: JSON.stringify(updatedPayload),
        resumeDataJson: resumeData ? JSON.stringify(resumeData) : null,
        pauseAction: null,
        pauseMessage: null,
        resultJson: null,
        startedAt: null,
      },
    });

    await prisma.taxAuditEvent.create({
      data: {
        userId,
        salesTaxFilingId: job.salesTaxFilingId,
        jobId: job.id,
        eventType: "JOB_RESUMED_BY_USER",
        eventDataJson: JSON.stringify({
          authority: "SRB",
          previousPause: job.pauseAction,
          nextPhase,
        }),
      },
    });

    revalidatePath(`/tax/sales-tax/${job.salesTaxFilingId}`);
    return {
      success: true as const,
      job: { id: updated.id, status: updated.status },
    };
  } catch (error) {
    console.error("Error resuming SRB job:", error);
    return {
      success: false as const,
      error: "Could not resume SRB job.",
    };
  }
}

export async function cancelSrbJobAction(jobId: string) {
  try {
    const userId = await getCurrentUserId();
    const job = await prisma.localAgentJob.findFirst({
      where: { id: String(jobId ?? ""), userId },
    });
    if (!job || !isSrbJobType(job.jobType) || !job.salesTaxFilingId) {
      return { success: false as const, error: "SRB job not found." };
    }
    if (!ACTIVE_SRB_JOB_STATUSES.includes(job.status as any)) {
      return {
        success: false as const,
        error: `Cannot cancel job in ${job.status} status.`,
      };
    }

    await prisma.localAgentJob.update({
      where: { id: job.id },
      data: {
        status: JOB_STATUSES.CANCELLED,
        completedAt: new Date(),
      },
    });

    await prisma.fbrConnection.updateMany({
      where: { salesTaxFilingId: job.salesTaxFilingId, userId },
      data: {
        status: "AGENT_CONNECTED",
        message: "Cancelled e-SRB job.",
        lastHeartbeat: new Date(),
      },
    });

    await prisma.taxAuditEvent.create({
      data: {
        userId,
        salesTaxFilingId: job.salesTaxFilingId,
        jobId: job.id,
        eventType: "JOB_CANCELLED",
        eventDataJson: JSON.stringify({ authority: "SRB", jobType: job.jobType }),
      },
    });

    revalidatePath(`/tax/sales-tax/${job.salesTaxFilingId}`);
    return { success: true as const };
  } catch (error) {
    console.error("Error cancelling SRB job:", error);
    return { success: false as const, error: "Could not cancel e-SRB job." };
  }
}
