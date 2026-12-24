import { canLinkPraDraft } from "./return-link";

/** Local-only data consistency hint. It is never authorization, portal identity
 * verification, return calculation, or permission to run an agent job. */
export type PraLocalContextStatus = "matched" | "unlinked" | "needs-review";
type Snapshot = { registrationNo: string; periodStart: string; periodEnd: string };
type Filing = { authority: string; status: string; periodYear: number; periodMonth: number; business: { userId: string; registrationNo: string } | null };
export function praLocalContextStatus(ownerId: string, draft: Snapshot, filing: Filing | null): PraLocalContextStatus {
  if (!filing) return "unlinked";
  if (!ownerId || !draft || !filing.business || filing.business.userId !== ownerId || filing.authority !== "PRA" || filing.status !== "DRAFT") return "needs-review";
  return canLinkPraDraft({ draftRegistration: draft.registrationNo, profileRegistration: filing.business.registrationNo, periodStart: draft.periodStart, periodEnd: draft.periodEnd, year: filing.periodYear, month: filing.periodMonth }) ? "matched" : "needs-review";
}
