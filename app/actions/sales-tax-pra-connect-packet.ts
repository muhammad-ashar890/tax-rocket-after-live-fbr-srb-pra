"use server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { SALES_TAX_ENABLED } from "@/lib/feature-flags";
import { prisma } from "@/lib/prisma";
import { PRA_PREPARATION_WORKSPACE_ENABLED } from "@/lib/sales-tax/pra/rollout";
import { praLocalContextStatus } from "@/lib/sales-tax/pra/connect-local-context";
import { buildPraConnectPacket } from "@/lib/sales-tax/pra/connect-packet";
import { lockReviewOwnerDrafts, praSnapshotToken, readPraReviewSnapshot } from "@/lib/sales-tax/pra/review-snapshot";

/** Source packet preview, not a job, portal authorization or a live connection.
 * The draft and its source snapshot are locked during the read. The linked
 * filing/profile may change independently: a future agent launch must recheck
 * owner, linkage, filing state and token under its own appropriate locks, then
 * match the logged-in PRA taxpayer and period. Never use this as launch approval. */
export async function preparePraConnectSourceAction(draftId: string, expectedToken: string) {
  try {
    if (!SALES_TAX_ENABLED || !PRA_PREPARATION_WORKSPACE_ENABLED ||
        typeof draftId !== "string" || !draftId || draftId.length > 200 ||
        typeof expectedToken !== "string" || !/^[a-f0-9]{64}$/.test(expectedToken)) {
      return { success: false as const, error: "Open a valid PRA draft and try again." };
    }
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) return { success: false as const, error: "Sign in and try again." };
    const user = await prisma.user.findUnique({ where: { email: session.user.email }, select: { id: true } });
    if (!user) return { success: false as const, error: "Sign in and try again." };
    const result = await prisma.$transaction(async (tx) => {
      await lockReviewOwnerDrafts(tx, user.id);
      const { snapshot, version } = await readPraReviewSnapshot(tx, user.id, draftId);
      const token = praSnapshotToken(snapshot, version);
      if (token !== expectedToken) return { state: "stale" as const };
      const filing = await tx.salesTaxFiling.findFirst({
        where: { userId: user.id, praPreparationDraft: { id: draftId, userId: user.id } },
        select: { authority: true, status: true, periodYear: true, periodMonth: true, business: { select: { userId: true, registrationNo: true } } },
      });
      if (praLocalContextStatus(user.id, snapshot.draft, filing) !== "matched") return { state: "unmatched" as const };
      return { state: "prepared" as const, packet: buildPraConnectPacket(snapshot, token) };
    }, { timeout: 30000 });
    if (result.state === "stale") return { success: false as const, error: "Saved information changed. Refresh and try again." };
    if (result.state === "unmatched") return { success: false as const, error: "The saved business, period or return link needs review." };
    return { success: true as const, packet: result.packet, portalConnected: false as const, launchAuthorized: false as const };
  } catch {
    return { success: false as const, error: "Could not prepare complete PRA source data. Nothing was sent to PRA." };
  }
}
