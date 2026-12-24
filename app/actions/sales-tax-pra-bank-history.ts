"use server";

import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { SALES_TAX_ENABLED } from "@/lib/feature-flags";
import { prisma } from "@/lib/prisma";
import { PRA_PREPARATION_WORKSPACE_ENABLED } from "@/lib/sales-tax/pra/rollout";

// Deliberately return only neutral labels and timestamps, never the audit JSON,
// file names, bank descriptions, amounts, or evidence/transaction identifiers.
const LABELS: Record<string, string> = {
  PRA_PREPARATION_BANK_CSV_IMPORTED: "CSV statement imported",
  PRA_PREPARATION_BANK_XLSX_IMPORTED: "XLSX statement imported",
  PRA_PREPARATION_BANK_ROW_REVIEWED: "Bank row review saved",
  PRA_PREPARATION_EVIDENCE_LINKED: "Evidence linked to a bank row",
  PRA_PREPARATION_EVIDENCE_UNLINKED: "Evidence unlinked from a bank row",
  PRA_PREPARATION_EVIDENCE_REMOVED: "Supporting evidence removed (bank links may also have been removed)",
  PRA_PREPARATION_BANK_STATEMENT_REMOVED: "Statement and its rows removed",
};

/** Owner-scoped, bounded local activity only; not evidence of PRA status. */
export async function getPraBankHistoryAction(draftId: string) {
  try {
    if (!SALES_TAX_ENABLED || !PRA_PREPARATION_WORKSPACE_ENABLED || typeof draftId !== "string" || !draftId || draftId.length > 200)
      return { success: false as const, error: "Open a valid PRA draft and try again." };
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) return { success: false as const, error: "Sign in and try again." };
    const user = await prisma.user.findUnique({ where: { email: session.user.email }, select: { id: true } });
    if (!user) return { success: false as const, error: "Sign in and try again." };
    const draft = await prisma.praPreparationDraft.findFirst({ where: { id: draftId, userId: user.id }, select: { id: true } });
    if (!draft) return { success: false as const, error: "This PRA draft was not found." };
    const events = await prisma.taxAuditEvent.findMany({
      where: { userId: user.id, praPreparationDraftId: draftId, praPreparationDraft: { is: { userId: user.id } }, eventType: { in: Object.keys(LABELS) } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 101,
      select: { id: true, eventType: true, createdAt: true },
    });
    return { success: true as const, truncated: events.length > 100, events: events.slice(0, 100).map(event => ({ id: event.id, label: LABELS[event.eventType] ?? "Bank activity", createdAt: event.createdAt.toISOString() })) };
  } catch {
    return { success: false as const, error: "Could not load bank review history. Try again." };
  }
}
