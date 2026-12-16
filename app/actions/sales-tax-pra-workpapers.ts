"use server";

import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth/next";
import type { Prisma } from "@prisma/client";
import { authOptions } from "@/lib/auth";
import { SALES_TAX_ENABLED } from "@/lib/feature-flags";
import { prisma } from "@/lib/prisma";
import { PRA_PREPARATION_WORKSPACE_ENABLED } from "@/lib/sales-tax/pra/rollout";
import { validatePraWorkpaper, type PraWorkpaper, type PraWorkpaperKind } from "@/lib/sales-tax/pra/workpapers";
import { MAX_PRA_IMPORT_BYTES, parsePraInvoiceImport, type PraImportRowError } from "@/lib/sales-tax/pra/invoice-sheet";

const ROUTE = "/tax/sales-tax/pra";
const LIMIT = 500;
// The workspace boundary is retained; individual workpaper feature flags are not required.
function enabled() { return PRA_PREPARATION_WORKSPACE_ENABLED; }
function idOk(value: unknown): value is string { return typeof value === "string" && value.length > 0 && value.length <= 200; }
async function currentUserId() {
  // Sales Tax module gate — see lib/feature-flags.ts.
  if (!SALES_TAX_ENABLED) throw new Error("Not available");
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) return null;
  return (await prisma.user.findUnique({ where: { email: session.user.email }, select: { id: true } }))?.id ?? null;
}
function publicRow(row: { id: string; kind: string; schemaVersion: number; revision: number; data: Prisma.JsonValue; evidenceId: string | null; updatedAt: Date }): PraWorkpaper | null {
  if (row.schemaVersion !== 1 && row.schemaVersion !== 2 && row.schemaVersion !== 3) return null;
  const parsed = validatePraWorkpaper(row.kind, row.data);
  if (!parsed.ok) return null;
  return { id: row.id, kind: parsed.kind, data: parsed.data, evidenceId: row.evidenceId, revision: row.revision, updatedAt: row.updatedAt.toISOString() };
}

export async function listPraWorkpapersAction(draftId: string) {
  try {
    if (!enabled()) return { success: false as const, error: "Manual workpapers are not enabled." };
    const userId = await currentUserId();
    if (!userId) return { success: false as const, error: "Sign in to access PRA workpapers." };
    if (!idOk(draftId)) return { success: false as const, error: "Choose a valid draft." };
    const draft = await prisma.praPreparationDraft.findFirst({ where: { id: draftId, userId }, select: { id: true } });
    if (!draft) return { success: false as const, error: "Draft not found." };
    const rows = await prisma.praPreparationWorkpaper.findMany({ where: { draftId, draft: { userId } }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: LIMIT + 1 });
    // Legacy or out-of-band data can exceed the normal create/import limit.
    // Never present a silently truncated list as the entire saved draft.
    if (rows.length > LIMIT) return { success: false as const, error: "This draft has more than 500 workpapers. No partial list was loaded; contact support to review the records safely." };
    const workpapers = rows.map(publicRow);
    if (workpapers.some((row) => row === null)) return { success: false as const, error: "Some workpapers use an unsupported or invalid format. Contact support; no records were changed." };
    return { success: true as const, workpapers: workpapers as PraWorkpaper[] };
  } catch {
    return { success: false as const, error: "Could not load workpapers. Check deployment and migration status." };
  }
}

export async function savePraWorkpaperAction(input: { draftId: string; id?: string | null; expectedRevision?: number | null; kind: PraWorkpaperKind; data: unknown; evidenceId?: string | null }) {
  try {
    if (!enabled()) return { success: false as const, error: "Manual workpapers are not enabled." };
    const userId = await currentUserId();
    if (!userId) return { success: false as const, error: "Sign in to save PRA workpapers." };
    if (!idOk(input?.draftId) || (input.id != null && !idOk(input.id)) || (input.evidenceId != null && !idOk(input.evidenceId))) return { success: false as const, error: "Invalid draft, record or evidence." };
    const parsed = validatePraWorkpaper(input.kind, input.data);
    if (parsed.ok === false) return { success: false as const, error: parsed.error };
    if (input.id && (!Number.isSafeInteger(input.expectedRevision) || (input.expectedRevision ?? 0) < 1)) return { success: false as const, error: "Invalid record version. Refresh and try again." };
    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "PraPreparationDraft" WHERE "id" = ${input.draftId} AND "userId" = ${userId} FOR UPDATE`;
      const draft = await tx.praPreparationDraft.findFirst({ where: { id: input.draftId, userId }, select: { id: true } });
      if (!draft) return "NOT_FOUND";
      if (input.evidenceId) {
        const evidence = await tx.praPreparationEvidence.findFirst({ where: { id: input.evidenceId, draftId: draft.id, userId }, select: { id: true } });
        if (!evidence) return "BAD_EVIDENCE";
      }
      let recordId: string;
      if (input.id) {
        const updated = await tx.praPreparationWorkpaper.updateMany({ where: { id: input.id, draftId: draft.id, kind: parsed.kind, schemaVersion: { in: [1, 2, 3] }, revision: input.expectedRevision! }, data: { schemaVersion: 3, data: parsed.data, evidenceId: input.evidenceId || null, revision: { increment: 1 } } });
        if (updated.count !== 1) return "CONFLICT";
        recordId = input.id;
      } else {
        if (await tx.praPreparationWorkpaper.count({ where: { draftId: draft.id } }) >= LIMIT) return "LIMIT";
        const created = await tx.praPreparationWorkpaper.create({ data: { draftId: draft.id, kind: parsed.kind, schemaVersion: 3, data: parsed.data, evidenceId: input.evidenceId || null } });
        recordId = created.id;
      }
      await tx.praPreparationDraft.update({ where: { id: draft.id }, data: { reviewedAt: null } });
      await tx.taxAuditEvent.create({ data: { userId, praPreparationDraftId: draft.id, eventType: "PRA_PREPARATION_WORKPAPER_SAVED", eventDataJson: JSON.stringify({ recordId, kind: parsed.kind, hasEvidence: Boolean(input.evidenceId) }) } });
      return "OK";
    });
    if (result !== "OK") return { success: false as const, error: result === "CONFLICT" ? "This record changed or was removed. Reload before editing." : result === "BAD_EVIDENCE" ? "Evidence is not available in this draft." : result === "LIMIT" ? "This draft has reached the 500 workpaper limit." : "Draft not found." };
    revalidatePath(ROUTE);
    return { success: true as const };
  } catch {
    return { success: false as const, error: "Could not save this workpaper. Nothing was approved or filed." };
  }
}

export async function deletePraWorkpaperAction(input: { draftId: string; id: string; expectedRevision: number }) {
  try {
    if (!enabled()) return { success: false as const, error: "Manual workpapers are not enabled." };
    const userId = await currentUserId();
    if (!userId) return { success: false as const, error: "Sign in to delete PRA workpapers." };
    if (!idOk(input?.draftId) || !idOk(input?.id) || !Number.isSafeInteger(input.expectedRevision) || input.expectedRevision < 1) return { success: false as const, error: "Invalid draft, record or version." };
    const deleted = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "PraPreparationDraft" WHERE "id" = ${input.draftId} AND "userId" = ${userId} FOR UPDATE`;
      const draft = await tx.praPreparationDraft.findFirst({ where: { id: input.draftId, userId }, select: { id: true } });
      if (!draft) return false;
      const result = await tx.praPreparationWorkpaper.deleteMany({ where: { id: input.id, draftId: draft.id, schemaVersion: { in: [1, 2, 3] }, revision: input.expectedRevision } });
      if (result.count !== 1) return false;
      await tx.praPreparationDraft.update({ where: { id: draft.id }, data: { reviewedAt: null } });
      await tx.taxAuditEvent.create({ data: { userId, praPreparationDraftId: draft.id, eventType: "PRA_PREPARATION_WORKPAPER_DELETED", eventDataJson: JSON.stringify({ recordId: input.id }) } });
      return true;
    });
    if (!deleted) return { success: false as const, error: "Record not found or changed. Reload and try again." };
    revalidatePath(ROUTE);
    return { success: true as const };
  } catch {
    return { success: false as const, error: "Could not delete this workpaper." };
  }
}

/**
 * Bulk import of invoice workpapers for one direction from a TaxRocket review
 * sheet (.xlsx, .xlsm or .csv).
 *
 * Append-only on purpose: this action has no delete path, so an import can
 * never remove or overwrite work the user already saved. Every row is validated
 * with the same rules as the manual form before anything is written, and the
 * whole import is one transaction, so a rejected file changes nothing. The
 * sheet is not a PRA portal format and no tax, rate or classification is
 * derived from it.
 */
export async function importPraInvoiceWorkpapersAction(formData: FormData): Promise<
  | { success: true; importedCount: number; skippedBlankRows: number; skippedCommentRows: number; warnings: string[] }
  | { success: false; error: string; rowErrors: PraImportRowError[] }
> {
  try {
    if (!enabled()) return { success: false as const, error: "Manual workpapers are not enabled.", rowErrors: [] };
    const userId = await currentUserId();
    if (!userId) return { success: false as const, error: "Sign in to import PRA invoice workpapers.", rowErrors: [] };
    const draftId = String(formData.get("draftId") ?? "");
    const direction = String(formData.get("direction") ?? "");
    const file = formData.get("file");
    if (!idOk(draftId) || (direction !== "SALES" && direction !== "PURCHASE")) {
      return { success: false as const, error: "Choose a valid draft and the sales or purchase invoice step.", rowErrors: [] };
    }
    if (typeof File === "undefined" || !(file instanceof File) || !file.size) {
      return { success: false as const, error: "Choose a non-empty .xlsx, .xlsm or .csv file.", rowErrors: [] };
    }
    if (file.size > MAX_PRA_IMPORT_BYTES) {
      return { success: false as const, error: `File exceeds the ${MAX_PRA_IMPORT_BYTES / (1024 * 1024)} MB limit.`, rowErrors: [] };
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes.byteLength !== file.size) {
      return { success: false as const, error: "The file changed while it was being read. Choose it again.", rowErrors: [] };
    }
    const parsed = await parsePraInvoiceImport({ bytes, filename: file.name || "pra-invoice-workpapers.xlsx", direction });
    if (parsed.ok === false) return { success: false as const, error: parsed.error, rowErrors: parsed.rowErrors };

    const outcome = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "PraPreparationDraft" WHERE "id" = ${draftId} AND "userId" = ${userId} FOR UPDATE`;
      const draft = await tx.praPreparationDraft.findFirst({ where: { id: draftId, userId }, select: { id: true } });
      // Every failure path below returns before any write, so a rejected import
      // leaves the draft exactly as it was.
      if (!draft) return { error: "Draft not found." } as const;
      const existing = await tx.praPreparationWorkpaper.count({ where: { draftId: draft.id } });
      if (existing + parsed.rows.length > LIMIT) {
        return { error: `Importing ${parsed.rows.length} row(s) would exceed the ${LIMIT}-workpaper limit for this draft (${existing} already saved). Nothing was imported; split the file or delete some saved workpapers first.` } as const;
      }
      await tx.praPreparationWorkpaper.createMany({
        data: parsed.rows.map((data) => ({ draftId: draft.id, kind: "INVOICE", schemaVersion: 3, data: data as Prisma.InputJsonValue, evidenceId: null })),
      });
      await tx.praPreparationDraft.update({ where: { id: draft.id }, data: { reviewedAt: null } });
      await tx.taxAuditEvent.create({
        data: {
          userId,
          praPreparationDraftId: draft.id,
          eventType: "PRA_PREPARATION_WORKPAPER_IMPORTED",
          eventDataJson: JSON.stringify({ direction, imported: parsed.rows.length, skippedBlankRows: parsed.skippedBlankRows, skippedCommentRows: parsed.skippedCommentRows.length, sizeBytes: bytes.byteLength, fileName: (file.name || "").slice(0, 180) }),
        },
      });
      return { importedCount: parsed.rows.length, skippedBlankRows: parsed.skippedBlankRows, skippedCommentRows: parsed.skippedCommentRows.length, warnings: parsed.warnings } as const;
    });
    if ("error" in outcome) return { success: false as const, error: outcome.error, rowErrors: [] };
    revalidatePath(ROUTE);
    return { success: true as const, importedCount: outcome.importedCount, skippedBlankRows: outcome.skippedBlankRows, skippedCommentRows: outcome.skippedCommentRows, warnings: outcome.warnings };
  } catch {
    return { success: false as const, error: "Could not import this file. No invoice workpapers were changed.", rowErrors: [] };
  }
}
