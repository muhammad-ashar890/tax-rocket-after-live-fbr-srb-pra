"use server";

import { getServerSession } from "next-auth/next";
import { revalidatePath } from "next/cache";
import { authOptions } from "@/lib/auth";
import { SALES_TAX_ENABLED } from "@/lib/feature-flags";
import { prisma } from "@/lib/prisma";
import { validateRequestedPeriod } from "@/lib/sales-tax/profile";
import { capitalKey } from "@/lib/sales-tax/pra/capital-ledger";
import { canLinkPraDraft, praMonthBounds, praRegistrationKey } from "@/lib/sales-tax/pra/return-link";

async function ownerId() {
  // Sales Tax module gate — see lib/feature-flags.ts.
  if (!SALES_TAX_ENABLED) throw new Error("Not available");
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) return null;
  return (await prisma.user.findUnique({ where: { email: session.user.email }, select: { id: true } }))?.id ?? null;
}
const dateOnly = (date: Date) => date.toISOString().slice(0, 10);

/**
 * Create/reopen one local monthly PRA draft. A legacy draft is attached only
 * when explicitly identified by the owner; no records are copied or merged.
 * The gated wizard may call it; it does not file or approve.
 */
export async function startPraReturnAction(input: { businessId: string; year: number; month: number; legacyDraftId?: string }) {
  try {
    const userId = await ownerId();
    if (!userId) return { success: false as const, error: "Sign in to start a PRA draft." };
    if (typeof input?.businessId !== "string" || !input.businessId || input.businessId.length > 200 ||
        (input.legacyDraftId !== undefined && (typeof input.legacyDraftId !== "string" || !input.legacyDraftId || input.legacyDraftId.length > 200))) {
      return { success: false as const, error: "Choose a valid business and draft." };
    }
    const checked = validateRequestedPeriod(input.year, input.month);
    if (checked.ok === false) return { success: false as const, error: checked.error };
    const bounds = praMonthBounds(checked.value.year, checked.value.month)!;
    const outcome = await prisma.$transaction(async (tx) => {
      // Share this lock with PRA preparation setup creation and updates. It
      // prevents simultaneous create/link operations for the same owner.
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`pra-draft:${userId}`}, 0))::text`;
      // Capital-plan creation holds this same user row lock. Inspecting plans
      // under it prevents a concurrent, differently keyed ledger from racing.
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
      const business = await tx.salesTaxProfile.findFirst({ where: { id: input.businessId, userId } });
      if (!business) return { error: "Business not found." } as const;
      const registration = praRegistrationKey(business.registrationNo);
      if (!registration) return { error: "The business registration cannot be safely matched to a PRA draft." } as const;
      const plans = await tx.praCapitalPlan.findMany({ where: { userId }, select: { businessKey: true } });
      if (plans.some((plan) => !praRegistrationKey(plan.businessKey))) {
        return { error: "A saved capital ledger has an identity that cannot be compared safely. Review it before creating a monthly PRA return." } as const;
      }
      if (plans.some((plan) => praRegistrationKey(plan.businessKey) === registration && capitalKey(plan.businessKey) !== capitalKey(business.registrationNo))) {
        return { error: "A capital ledger uses a different registration format for this business. Review it before linking; no ledger records were changed." } as const;
      }
      const where = { businessId_authority_periodYear_periodMonth: { businessId: business.id, authority: "PRA", periodYear: checked.value.year, periodMonth: checked.value.month } };
      let filing = await tx.salesTaxFiling.findUnique({ where, include: { praPreparationDraft: true } });
      if (filing && filing.userId !== userId) return { error: "Return not found." } as const;
      if (filing && filing.status !== "DRAFT") return { error: "Only a local PRA draft can be opened here." } as const;
      if (filing?.praPreparationDraft) {
        if (input.legacyDraftId && input.legacyDraftId !== filing.praPreparationDraft.id) return { error: "This return already has a linked PRA draft. Nothing was merged." } as const;
        if (filing.praPreparationDraft.userId !== userId || !canLinkPraDraft({ draftRegistration: filing.praPreparationDraft.registrationNo, profileRegistration: business.registrationNo, periodStart: dateOnly(filing.praPreparationDraft.periodStart), periodEnd: dateOnly(filing.praPreparationDraft.periodEnd), year: filing.periodYear, month: filing.periodMonth })) return { error: "Linked draft identity no longer matches the business or month. Review it before proceeding." } as const;
        return { filingId: filing.id, draftId: filing.praPreparationDraft.id, alreadyExisted: true } as const;
      }
      let draft = input.legacyDraftId ? await tx.praPreparationDraft.findFirst({ where: { id: input.legacyDraftId, userId } }) : null;
      if (input.legacyDraftId) {
        if (!draft || draft.salesTaxFilingId) return { error: "The chosen unlinked PRA draft was not found." } as const;
        if (!canLinkPraDraft({ draftRegistration: draft.registrationNo, profileRegistration: business.registrationNo, periodStart: dateOnly(draft.periodStart), periodEnd: dateOnly(draft.periodEnd), year: checked.value.year, month: checked.value.month })) {
          return { error: "The selected draft must match this complete calendar month and the exact capital-ledger registration format. Its data was not changed." } as const;
        }
      } else {
        const legacy = await tx.praPreparationDraft.findMany({ where: { userId, salesTaxFilingId: null, periodStart: { lte: new Date(`${bounds.end}T00:00:00.000Z`) }, periodEnd: { gte: new Date(`${bounds.start}T00:00:00.000Z`) } }, select: { registrationNo: true } });
        if (legacy.some((item) => !praRegistrationKey(item.registrationNo))) {
          return { error: "An overlapping PRA draft has a registration that cannot be compared safely. Review it before creating a return." } as const;
        }
        if (legacy.some((item) => praRegistrationKey(item.registrationNo) === registration)) {
          return { error: "An unlinked PRA draft overlaps this month. Review it and explicitly choose a matching draft; nothing was merged." } as const;
        }
      }
      if (!draft && await tx.praPreparationDraft.count({ where: { userId } }) >= 100) return { error: "The saved PRA draft limit has been reached." } as const;
      const alreadyExisted = Boolean(filing);
      if (!filing) {
        const created = await tx.salesTaxFiling.create({ data: { userId, businessId: business.id, authority: "PRA", periodYear: checked.value.year, periodMonth: checked.value.month, status: "DRAFT" }, include: { praPreparationDraft: true } });
        filing = created;
      }
      if (draft) {
        draft = await tx.praPreparationDraft.update({ where: { id: draft.id }, data: { salesTaxFilingId: filing.id } });
      } else {
        draft = await tx.praPreparationDraft.create({ data: { userId, salesTaxFilingId: filing.id, businessName: business.businessName, registrationNo: business.registrationNo, periodStart: new Date(`${bounds.start}T00:00:00.000Z`), periodEnd: new Date(`${bounds.end}T00:00:00.000Z`) } });
      }
      await tx.taxAuditEvent.create({ data: { userId, salesTaxFilingId: filing.id, praPreparationDraftId: draft.id, eventType: input.legacyDraftId ? "PRA_LEGACY_DRAFT_LINKED" : "PRA_MONTHLY_DRAFT_CREATED", eventDataJson: "{}" } });
      return { filingId: filing.id, draftId: draft.id, alreadyExisted } as const;
    });
    if ("error" in outcome) return { success: false as const, error: outcome.error };
    revalidatePath("/tax/sales-tax");
    return { success: true as const, ...outcome };
  } catch (error) {
    console.error("Could not create or link PRA draft", error);
    return { success: false as const, error: "Could not finish creating or linking this PRA draft. Refresh and check the return list before retrying." };
  }
}

export async function getPraReturnAction(filingId: string) {
  try {
    const userId = await ownerId();
    if (!userId || typeof filingId !== "string" || !filingId || filingId.length > 200) return { success: false as const, error: "PRA draft not found." };
    const row = await prisma.salesTaxFiling.findFirst({ where: { id: filingId, userId, authority: "PRA" }, include: { business: true, praPreparationDraft: true } });
    if (!row || row.business.userId !== userId || !row.praPreparationDraft || row.praPreparationDraft.userId !== userId) return { success: false as const, error: "PRA draft not found or not linked." };
    if (row.status !== "DRAFT") return { success: false as const, error: "Only a local PRA draft can be opened here." };
    if (!canLinkPraDraft({ draftRegistration: row.praPreparationDraft.registrationNo, profileRegistration: row.business.registrationNo, periodStart: dateOnly(row.praPreparationDraft.periodStart), periodEnd: dateOnly(row.praPreparationDraft.periodEnd), year: row.periodYear, month: row.periodMonth })) return { success: false as const, error: "Linked draft identity no longer matches the business or month. Review it before proceeding." };
    return { success: true as const, data: { filingId: row.id, draftId: row.praPreparationDraft.id, businessId: row.businessId, businessName: row.business.businessName, registrationNo: row.business.registrationNo, year: row.periodYear, month: row.periodMonth, status: row.status } };
  } catch {
    return { success: false as const, error: "Could not load this PRA draft." };
  }
}

/** Owner-scoped candidates only; this never attaches or changes a draft. */
export async function listPraLegacyCandidatesAction(input: { businessId: string; year: number; month: number }) {
  try {
    const userId = await ownerId();
    if (!userId || typeof input?.businessId !== "string" || !input.businessId || input.businessId.length > 200) return { success: false as const, error: "Business not found." };
    const checked = validateRequestedPeriod(input.year, input.month);
    if (checked.ok === false) return { success: false as const, error: checked.error };
    const bounds = praMonthBounds(checked.value.year, checked.value.month)!;
    const business = await prisma.salesTaxProfile.findFirst({ where: { id: input.businessId, userId }, select: { registrationNo: true } });
    if (!business) return { success: false as const, error: "Business not found." };
    const registration = praRegistrationKey(business.registrationNo);
    if (!registration) return { success: false as const, error: "The business registration cannot be safely compared." };
    const rows = await prisma.praPreparationDraft.findMany({
      where: { userId, salesTaxFilingId: null, periodStart: { lte: new Date(`${bounds.end}T00:00:00.000Z`) }, periodEnd: { gte: new Date(`${bounds.start}T00:00:00.000Z`) } },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }], take: 101,
      select: { id: true, businessName: true, registrationNo: true, branchBusinessId: true, periodStart: true, periodEnd: true },
    });
    if (rows.length > 100) return { success: false as const, error: "Too many overlapping PRA drafts to review here. Review the saved preparation drafts manually before continuing." };
    const drafts = rows.filter((row) => !praRegistrationKey(row.registrationNo) || praRegistrationKey(row.registrationNo) === registration).map((row) => ({
      id: row.id, businessName: row.businessName, registrationNo: row.registrationNo, branchBusinessId: row.branchBusinessId,
      periodStart: dateOnly(row.periodStart), periodEnd: dateOnly(row.periodEnd),
      linkable: canLinkPraDraft({ draftRegistration: row.registrationNo, profileRegistration: business.registrationNo, periodStart: dateOnly(row.periodStart), periodEnd: dateOnly(row.periodEnd), year: checked.value.year, month: checked.value.month }),
    }));
    return { success: true as const, drafts };
  } catch {
    return { success: false as const, error: "Could not load PRA legacy drafts." };
  }
}
