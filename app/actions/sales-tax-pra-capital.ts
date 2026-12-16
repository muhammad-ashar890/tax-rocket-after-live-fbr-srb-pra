"use server";

import { getServerSession } from "next-auth/next";
import type { Prisma } from "@prisma/client";
import { authOptions } from "@/lib/auth";
import { SALES_TAX_ENABLED } from "@/lib/feature-flags";
import { prisma } from "@/lib/prisma";
import { PRA_PREPARATION_WORKSPACE_ENABLED } from "@/lib/sales-tax/pra/rollout";
import { validatePraWorkpaper } from "@/lib/sales-tax/pra/workpapers";
import { capitalKey, numericPraRegistration, capitalMoney, capitalMonth, capitalMonths, capitalAmount, capitalFormat, capitalDraftMonth, capitalSourceStatus, type CapitalRemainder } from "@/lib/sales-tax/pra/capital-ledger";

const validId = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= 200;
/** Matches the per-owner draft cap enforced by both draft-creation paths, so a
 * scan of this size is provably complete; one extra row means the cap was
 * exceeded and the invalidation would be guesswork. */
const MAX_OWNER_DRAFT_SCAN = 100;
async function owner() { if (!SALES_TAX_ENABLED) throw new Error("Not available"); const s = await getServerSession(authOptions); return s?.user?.email ? (await prisma.user.findUnique({ where: { email: s.user.email }, select: { id: true } }))?.id ?? null : null; }

/**
 * A capital plan belongs to the business registration, not to one draft: the
 * cross-period review inside every other draft of the same business lists that
 * plan and whether each of its months is recorded. Creating, recording or
 * voiding from one draft therefore changes what the other drafts show, so the
 * local review marker is reset on all of them, not only on the draft that made
 * the change.
 *
 * The scan runs *before* the caller writes anything and returns either the ids
 * to invalidate or an error. These transactions signal failure by returning a
 * string, which Prisma commits rather than rolls back, so a completeness
 * problem must be detected while nothing has been written yet. Callers then run
 * commit() after their own writes, inside the same transaction.
 *
 * Both steps run under the owner's user-row lock (taken by every caller) plus
 * this owner's draft-row locks, so concurrent capital changes are serialized
 * against each other and a "mark reviewed" committing in another tab cannot
 * land after the change and leave a marker that never saw it. The reset is
 * deliberately broad: a stale "reviewed" marker is the unsafe direction, while
 * a cleared marker only asks the owner to look again.
 */
type CapitalReviewInvalidation =
  | { error: string; commit?: undefined }
  | { error?: undefined; commit: () => Promise<unknown> };

async function prepareBusinessCapitalReview(
  tx: Prisma.TransactionClient,
  userId: string,
  businessKey: string,
  primaryDraftId: string,
): Promise<CapitalReviewInvalidation> {
  // Lock this owner's draft rows before reading them, so a concurrent
  // "mark reviewed" on any of those drafts cannot commit after this
  // invalidation and leave a marker that never saw the capital change.
  // Lock order matches the rest of the module: user row, then draft rows.
  await tx.$queryRaw`SELECT "id" FROM "PraPreparationDraft" WHERE "userId" = ${userId} FOR UPDATE`;
  const drafts = await tx.praPreparationDraft.findMany({
    where: { userId },
    select: { id: true, registrationNo: true },
    take: MAX_OWNER_DRAFT_SCAN + 1,
  });
  if (drafts.length > MAX_OWNER_DRAFT_SCAN) {
    return {
      error: "Saved PRA drafts exceed the review-invalidation scan limit, so other drafts of this business could not be checked. Delete unused drafts before changing the capital ledger.",
    };
  }
  const ids = new Set(
    drafts
      .filter((draft) => capitalKey(draft.registrationNo) === businessKey)
      .map((draft) => draft.id),
  );
  ids.add(primaryDraftId);
  return {
    commit: () =>
      tx.praPreparationDraft.updateMany({
        where: { id: { in: [...ids] } },
        data: { reviewedAt: null },
      }),
  };
}

export async function listPraCapitalAction(draftId: string) {
  try {
    const userId = await owner();
    if (!PRA_PREPARATION_WORKSPACE_ENABLED || !userId || !validId(draftId)) return { success: false as const, error: "Sign in and choose a draft." };
    const draft = await prisma.praPreparationDraft.findFirst({ where: { id: draftId, userId } });
    if (!draft) return { success: false as const, error: "Draft not found." };
    const key = capitalKey(draft.registrationNo);
    if (!key) return { success: false as const, error: "A PRA registration number is needed to review cross-period plans." };
    const plans = await prisma.praCapitalPlan.findMany({ where: { userId, businessKey: key, status: "ACTIVE" }, include: { entries: true }, orderBy: { createdAt: "desc" }, take: 501 });
    if (plans.length > 500) return { success: false as const, error: "More than 500 plans; review cannot be complete." };
    const sources = await prisma.praPreparationWorkpaper.findMany({ where: { id: { in: plans.map((p) => p.sourceWorkpaperId) }, draft: { userId } }, select: { id: true, revision: true, kind: true, schemaVersion: true } });
    const sourceById = new Map(sources.map((source) => [source.id, source]));
    const rows = plans.map((p) => ({ sourceStatus: capitalSourceStatus(p.sourceRevision, sourceById.get(p.sourceWorkpaperId)), id: p.id, invoice: p.sourceInvoice, supplier: p.sourceSupplier, total: capitalFormat(p.totalPaisa), start: p.startMonth, rounding: p.remainderPolicy, cap: p.capTreatment, months: capitalMonths(p.startMonth).map((month, i) => ({ month, amount: capitalFormat(capitalAmount(p.totalPaisa, i, p.remainderPolicy as CapitalRemainder)), entry: p.entries.find((e) => e.month === month && e.status === "ACTIVE") ? "recorded" : "not recorded" })) }));
    return { success: true as const, month: capitalDraftMonth(draft.periodStart, draft.periodEnd), plans: rows };
  } catch { return { success: false as const, error: "Could not load capital review ledger. Check migration and retry." }; }
}

export async function createPraCapitalPlanAction(input: { draftId: string; workpaperId: string; eligibleAmount: string; startMonth: string; remainderPolicy: string; capTreatment: string }) {
  try {
    const userId = await owner();
    if (!PRA_PREPARATION_WORKSPACE_ENABLED || !userId || !validId(input?.draftId) || !validId(input?.workpaperId) || (!capitalMonth(input?.startMonth ?? "") || input.startMonth > "2198-12") || !["first", "last"].includes(input?.remainderPolicy) || !["before", "after"].includes(input?.capTreatment)) return { success: false as const, error: "Choose a source, start month, remainder allocation and cap assumption." };
    const result = await prisma.$transaction(async (tx) => {
      // Serialize identity checks across all of this owner's drafts.
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
      await tx.$queryRaw`SELECT "id" FROM "PraPreparationDraft" WHERE "id" = ${input.draftId} AND "userId" = ${userId} FOR UPDATE`;
      const draft = await tx.praPreparationDraft.findFirst({ where: { id: input.draftId, userId } });
      if (!draft) return "Draft not found.";
      const source = await tx.praPreparationWorkpaper.findFirst({ where: { id: input.workpaperId, draftId: draft.id, kind: "INVOICE", schemaVersion: { in: [1, 2, 3] } } });
      const parsed = source && validatePraWorkpaper(source.kind, source.data);
      if (!parsed || !parsed.ok || parsed.data.direction !== "PURCHASE") return "Choose a saved purchase invoice from this draft.";
      const businessKey = capitalKey(draft.registrationNo), supplierKey = capitalKey(parsed.data.counterpartyRegistration), invoiceKey = capitalKey(parsed.data.number);
      const sourceTax = capitalMoney(parsed.data.tax || "");
      if (!businessKey || !supplierKey || !invoiceKey || sourceTax === null) return "Save business registration, supplier registration, invoice number and invoice tax before creating a plan.";
      // Monthly start also locks the user row before checking ledger keys, so
      // a legacy workspace cannot concurrently create an invisible split key.
      const registration = numericPraRegistration(draft.registrationNo);
      const months = await tx.salesTaxFiling.findMany({ where: { userId, authority: "PRA" }, select: { business: { select: { registrationNo: true } } } });
      if (!registration && months.length > 0) {
        return "This legacy registration cannot be compared safely with the monthly PRA returns. Resolve the capital-ledger identity before creating a plan.";
      }
      if (registration && months.some(({ business }) => !numericPraRegistration(business.registrationNo) || (numericPraRegistration(business.registrationNo) === registration && capitalKey(business.registrationNo) !== businessKey))) {
        return "A monthly PRA return uses a different registration format or an uncomparable identity. Resolve the capital-ledger identity before creating a plan.";
      }
      const total = typeof input.eligibleAmount === "string" ? capitalMoney(input.eligibleAmount) : null;
      if (total === null || total > sourceTax) return "Enter your assumed eligible capital tax amount from zero up to the saved source invoice tax, without commas.";
      if (await tx.praCapitalPlan.count({ where: { userId, businessKey, status: "ACTIVE" } }) >= 500) return "This business has reached the 500-plan limit.";
      if (await tx.praCapitalPlan.findFirst({ where: { userId, businessKey, supplierKey, invoiceKey, status: "ACTIVE" } })) return "A plan with this business, supplier registration and invoice number already exists. Review that plan rather than duplicating it.";
      const invalidation = await prepareBusinessCapitalReview(tx, userId, businessKey, draft.id);
      if (invalidation.error) return invalidation.error;
      const plan = await tx.praCapitalPlan.create({ data: { userId, businessKey, supplierKey, invoiceKey, sourceWorkpaperId: source!.id, sourceRevision: source!.revision, sourceInvoice: parsed.data.number, sourceSupplier: parsed.data.counterpartyRegistration, totalPaisa: total, startMonth: input.startMonth, remainderPolicy: input.remainderPolicy, capTreatment: input.capTreatment } });
      await invalidation.commit();
      await tx.taxAuditEvent.create({ data: { userId, praPreparationDraftId: draft.id, eventType: "PRA_CAPITAL_PLAN_CREATED", eventDataJson: JSON.stringify({ planId: plan.id, sourceTax: capitalFormat(sourceTax), assumedEligibleTax: capitalFormat(total) }) } });
      return null;
    });
    return result ? { success: false as const, error: result } : { success: true as const };
  } catch { return { success: false as const, error: "Could not save the plan; no changes were committed. Check migration and retry." }; }
}

export async function recordPraCapitalMonthAction(input: { draftId: string; planId: string }) {
  try {
    const userId = await owner();
    if (!PRA_PREPARATION_WORKSPACE_ENABLED || !userId || !validId(input?.draftId) || !validId(input?.planId)) return { success: false as const, error: "Choose a valid draft and plan." };
    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
      await tx.$queryRaw`SELECT "id" FROM "PraCapitalPlan" WHERE "id" = ${input.planId} AND "userId" = ${userId} FOR UPDATE`;
      await tx.$queryRaw`SELECT "id" FROM "PraPreparationDraft" WHERE "id" = ${input.draftId} AND "userId" = ${userId} FOR UPDATE`;
      const draft = await tx.praPreparationDraft.findFirst({ where: { id: input.draftId, userId } });
      const plan = await tx.praCapitalPlan.findFirst({ where: { id: input.planId, userId, status: "ACTIVE" } });
      if (!draft || !plan || capitalKey(draft.registrationNo) !== plan.businessKey) return "Plan or matching business draft not found.";
      const month = capitalDraftMonth(draft.periodStart, draft.periodEnd);
      if (!month) return "The draft must cover exactly one calendar month.";
      const index = capitalMonths(plan.startMonth).indexOf(month);
      if (index < 0) return "This draft month is outside the selected 12-month scenario.";
      const old = await tx.praCapitalEntry.findUnique({ where: { planId_month: { planId: plan.id, month } } });
      if (old?.status === "ACTIVE") return "This plan and month are already recorded, including in another draft. Review the existing entry.";
      const invalidation = await prepareBusinessCapitalReview(tx, userId, plan.businessKey, draft.id);
      if (invalidation.error) return invalidation.error;
      const amountPaisa = capitalAmount(plan.totalPaisa, index, plan.remainderPolicy as CapitalRemainder);
      if (old) await tx.praCapitalEntry.update({ where: { id: old.id }, data: { status: "ACTIVE", draftId: draft.id, amountPaisa, voidReason: null } });
      else await tx.praCapitalEntry.create({ data: { planId: plan.id, month, draftId: draft.id, amountPaisa } });
      await invalidation.commit();
      await tx.taxAuditEvent.create({ data: { userId, praPreparationDraftId: draft.id, eventType: "PRA_CAPITAL_MONTH_RECORDED", eventDataJson: JSON.stringify({ planId: plan.id, month }) } });
      return null;
    });
    return result ? { success: false as const, error: result } : { success: true as const };
  } catch { return { success: false as const, error: "Could not record this month; no changes were committed." }; }
}

export async function voidPraCapitalMonthAction(input: { draftId: string; planId: string; month: string; reason: string }) {
  try {
    const userId = await owner();
    if (!PRA_PREPARATION_WORKSPACE_ENABLED || !userId || !validId(input?.draftId) || !validId(input?.planId) || !capitalMonth(input?.month ?? "") || typeof input.reason !== "string" || input.reason.trim().length < 3 || input.reason.trim().length > 300) return { success: false as const, error: "Give a correction reason of 3–300 characters." };
    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
      await tx.$queryRaw`SELECT "id" FROM "PraCapitalPlan" WHERE "id" = ${input.planId} AND "userId" = ${userId} FOR UPDATE`;
      const draft = await tx.praPreparationDraft.findFirst({ where: { id: input.draftId, userId } });
      const plan = await tx.praCapitalPlan.findFirst({ where: { id: input.planId, userId, status: "ACTIVE" } });
      if (!draft || !plan || capitalKey(draft.registrationNo) !== plan.businessKey) return "NOT_FOUND";
      const invalidation = await prepareBusinessCapitalReview(tx, userId, plan.businessKey, draft.id);
      if (invalidation.error) return invalidation.error;
      const updated = await tx.praCapitalEntry.updateMany({ where: { planId: plan.id, month: input.month, status: "ACTIVE" }, data: { status: "VOID", voidReason: input.reason.trim() } });
      if (updated.count !== 1) return "NOT_FOUND";
      await invalidation.commit();
      await tx.taxAuditEvent.create({ data: { userId, praPreparationDraftId: draft.id, eventType: "PRA_CAPITAL_MONTH_VOIDED", eventDataJson: JSON.stringify({ planId: plan.id, month: input.month }) } });
      return true;
    });
    if (result === true) return { success: true as const };
    return { success: false as const, error: result === "NOT_FOUND" ? "Entry was not found or already changed." : result };
  } catch { return { success: false as const, error: "Could not correct the entry; no changes were committed." }; }
}

export async function voidPraCapitalPlanAction(input: { draftId: string; planId: string; reason: string }) {
  try {
    const userId = await owner();
    if (!PRA_PREPARATION_WORKSPACE_ENABLED || !userId || !validId(input?.draftId) || !validId(input?.planId) || typeof input.reason !== "string" || input.reason.trim().length < 3 || input.reason.trim().length > 300) return { success: false as const, error: "Give a correction reason of 3–300 characters." };
    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
      await tx.$queryRaw`SELECT "id" FROM "PraCapitalPlan" WHERE "id" = ${input.planId} AND "userId" = ${userId} FOR UPDATE`;
      const draft = await tx.praPreparationDraft.findFirst({ where: { id: input.draftId, userId } });
      const plan = await tx.praCapitalPlan.findFirst({ where: { id: input.planId, userId, status: "ACTIVE" } });
      if (!draft || !plan || capitalKey(draft.registrationNo) !== plan.businessKey) return "Plan or matching business draft not found.";
      if (await tx.praCapitalEntry.count({ where: { planId: plan.id, status: "ACTIVE" } })) return "Void all recorded months before voiding this plan.";
      const invalidation = await prepareBusinessCapitalReview(tx, userId, plan.businessKey, draft.id);
      if (invalidation.error) return invalidation.error;
      await tx.praCapitalPlan.update({ where: { id: plan.id }, data: { status: "VOID", voidReason: input.reason.trim() } });
      await invalidation.commit();
      await tx.taxAuditEvent.create({ data: { userId, praPreparationDraftId: draft.id, eventType: "PRA_CAPITAL_PLAN_VOIDED", eventDataJson: JSON.stringify({ planId: plan.id }) } });
      return null;
    });
    return result ? { success: false as const, error: result } : { success: true as const };
  } catch { return { success: false as const, error: "Could not void the plan; no changes were committed." }; }
}
