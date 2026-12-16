"use server";

import { createHash } from "node:crypto";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { SALES_TAX_ENABLED } from "@/lib/feature-flags";
import { prisma } from "@/lib/prisma";
import { PRA_PREPARATION_WORKSPACE_ENABLED } from "@/lib/sales-tax/pra/rollout";
import { capitalKey, capitalDraftMonth, capitalFormat, capitalSourceStatus } from "@/lib/sales-tax/pra/capital-ledger";
import { validatePraWorkpaper, type PraWorkpaper } from "@/lib/sales-tax/pra/workpapers";
import { calculateDraftAssumptions, type PraDraftDecision, type PraDraftAdjustments } from "@/lib/sales-tax/pra/draft-calculation";

const LIMIT = 500;
type CapitalRow = { planId: string; sourceWorkpaperId: string; invoice: string; supplier: string; amount: string; capTreatment: string; recordedDraftId: string; month: string; sourceStatus: "missing" | "unknown" | "changed" | "unchanged"; currentSourceRevision: number | null };
type Snapshot = { periodStart: string; periodEnd: string; rows: PraWorkpaper[]; capital: CapitalRow[]; fingerprint: string };
const dateOnly = (value: Date) => value.toISOString().slice(0, 10);

/** Lock the draft while reading the complete bounded workpaper snapshot. */
async function readSnapshot(draftId: string, userId: string): Promise<Snapshot | null> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
    await tx.$queryRaw`SELECT "id" FROM "PraPreparationDraft" WHERE "id" = ${draftId} AND "userId" = ${userId} FOR UPDATE`;
    const draft = await tx.praPreparationDraft.findFirst({ where: { id: draftId, userId }, select: { periodStart: true, periodEnd: true, registrationNo: true } });
    if (!draft) return null;
    const records = await tx.praPreparationWorkpaper.findMany({ where: { draftId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: LIMIT + 1 });
    if (records.length > LIMIT) throw new Error("Workpaper limit exceeded.");
    const rows: PraWorkpaper[] = records.map((row) => {
      if (![1, 2, 3].includes(row.schemaVersion)) throw new Error("Unsupported workpaper version.");
      const parsed = validatePraWorkpaper(row.kind, row.data);
      if (!parsed.ok) throw new Error("Invalid workpaper.");
      return { id: row.id, kind: parsed.kind, data: parsed.data, evidenceId: row.evidenceId, revision: row.revision, updatedAt: row.updatedAt.toISOString() };
    });
    const periodStart = dateOnly(draft.periodStart), periodEnd = dateOnly(draft.periodEnd);
    const month = capitalDraftMonth(draft.periodStart, draft.periodEnd);
    const businessKey = capitalKey(draft.registrationNo);
    if (!businessKey) throw new Error("Missing business registration.");
    const plans = await tx.praCapitalPlan.findMany({ where: { userId, businessKey, status: "ACTIVE" }, include: { entries: { where: { month: month ?? "", status: "ACTIVE" } } }, orderBy: { id: "asc" }, take: LIMIT + 1 });
    if (plans.length > LIMIT) throw new Error("Capital plan limit exceeded.");
    const sources = await tx.praPreparationWorkpaper.findMany({ where: { id: { in: plans.map((p) => p.sourceWorkpaperId) }, draft: { userId } }, select: { id: true, revision: true, kind: true, schemaVersion: true } });
    const sourceById = new Map(sources.map((source) => [source.id, source]));
    const capital: CapitalRow[] = plans.flatMap((p) => p.entries.map((entry) => ({ planId: p.id, sourceWorkpaperId: p.sourceWorkpaperId, invoice: p.sourceInvoice, supplier: p.sourceSupplier, amount: capitalFormat(entry.amountPaisa), capTreatment: p.capTreatment, recordedDraftId: entry.draftId, month: entry.month, sourceStatus: capitalSourceStatus(p.sourceRevision, sourceById.get(p.sourceWorkpaperId)), currentSourceRevision: sourceById.get(p.sourceWorkpaperId)?.revision ?? null })));
    const fingerprint = createHash("sha256").update(JSON.stringify({ periodStart, periodEnd, rows, capital })).digest("hex");
    return { periodStart, periodEnd, rows, capital, fingerprint };
  });
}
async function ownerId(): Promise<string | null> {
  // Sales Tax module gate — see lib/feature-flags.ts.
  if (!SALES_TAX_ENABLED) throw new Error("Not available");
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) return null;
  return (await prisma.user.findUnique({ where: { email: session.user.email }, select: { id: true } }))?.id ?? null;
}
function validId(value: unknown): value is string { return typeof value === "string" && value.length > 0 && value.length <= 200; }

export async function getPraCalculationSnapshotAction(draftId: string) {
  try {
    if (!PRA_PREPARATION_WORKSPACE_ENABLED) return { success: false as const, error: "PRA preparation is unavailable." };
    const userId = await ownerId();
    if (!userId || !validId(draftId)) return { success: false as const, error: "Sign in and choose a valid draft." };
    const snapshot = await readSnapshot(draftId, userId);
    if (!snapshot) return { success: false as const, error: "Draft not found." };
    return { success: true as const, ...snapshot };
  } catch {
    return { success: false as const, error: "Could not load a complete calculation snapshot. No calculation was made." };
  }
}

export async function calculatePraSnapshotAction(input: { draftId: string; fingerprint: string; periodStart: string; periodEnd: string; decisions: Record<string, PraDraftDecision>; capitalPlanIds: string[]; adjustments: PraDraftAdjustments; capMode: "none" | "reference" | "" }) {
  try {
    if (!PRA_PREPARATION_WORKSPACE_ENABLED) return { success: false as const, error: "PRA preparation is unavailable." };
    const userId = await ownerId();
    if (!userId || !validId(input?.draftId) || !/^[a-f0-9]{64}$/.test(input?.fingerprint ?? "") || !input?.decisions || typeof input.decisions !== "object" || Array.isArray(input.decisions)) return { success: false as const, error: "Invalid calculation request." };
    const snapshot = await readSnapshot(input.draftId, userId);
    if (!snapshot) return { success: false as const, error: "Draft not found." };
    if (snapshot.fingerprint !== input.fingerprint || snapshot.periodStart !== input.periodStart || snapshot.periodEnd !== input.periodEnd) return { success: false as const, error: "Saved draft or records changed. Reload the draft and review every selection again." };
    if (!input.adjustments || typeof input.adjustments.priorCredit !== "string" || typeof input.adjustments.additions !== "string" || typeof input.adjustments.otherCredits !== "string") return { success: false as const, error: "Enter all three adjustment assumptions, including explicit zero." };
    if (!Array.isArray(input.capitalPlanIds) || input.capitalPlanIds.length > LIMIT || input.capitalPlanIds.some((id) => !validId(id)) || new Set(input.capitalPlanIds).size !== input.capitalPlanIds.length) return { success: false as const, error: "Choose valid, non-duplicate capital entries." };
    const chosen = snapshot.capital.filter((entry) => input.capitalPlanIds.includes(entry.planId));
    if (chosen.length !== input.capitalPlanIds.length) return { success: false as const, error: "Capital entries changed. Reload and review again." };
    if (chosen.some((entry) => input.decisions[entry.sourceWorkpaperId]?.choice === "include")) return { success: false as const, error: "The same source purchase is included as a workpaper and a ledger instalment. Exclude one before calculating." };
    const result = calculateDraftAssumptions(snapshot.rows, input.decisions, input.capMode, snapshot.periodStart, snapshot.periodEnd, input.adjustments, chosen);
    return { success: true as const, result };
  } catch {
    return { success: false as const, error: "Could not verify saved records. No calculation was made; reload and try again." };
  }
}
