/** Display payment-review statuses derived from the same problems as the review. */
import type { SalesTaxProblem } from "../types";
import type { SrbPurchaseEntry } from "./types";

export type Section73RowStatus = "needs_reference" | "late_payment" | "reference_recorded";

export function section73RowStatuses(
  purchases: SrbPurchaseEntry[],
  problems: SalesTaxProblem[],
): Map<string, Section73RowStatus> {
  const statuses = new Map<string, Section73RowStatus>();
  const invalidRows = new Set(problems
    .filter((p) => p.sheet === "purchases" && p.code === "srb_line_invalid")
    .map((p) => p.row));
  const reviewRows = new Set<number>();
  for (const problem of problems) {
    if (problem.sheet !== "purchases" || problem.row === null) continue;
    const entry = purchases[problem.row - 1];
    if (!entry) continue;
    if (problem.code === "srb_section73_threshold") reviewRows.add(problem.row);
    if (problem.code === "srb_section73_late_payment") statuses.set(entry.id, "late_payment");
  }
  purchases.forEach((entry, index) => {
    if (invalidRows.has(index + 1) || statuses.has(entry.id)) return;
    if (entry.paymentRef) statuses.set(entry.id, "reference_recorded");
    else if (reviewRows.has(index + 1)) statuses.set(entry.id, "needs_reference");
  });

  return statuses;
}
