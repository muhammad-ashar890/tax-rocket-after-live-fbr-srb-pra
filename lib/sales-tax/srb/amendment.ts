/**
 * Amended / Revised Sindh Sales Tax Return (FORM SST-03A) Comparison & Row 25
 * Carry-Over Helper.
 *
 * Compares the previously submitted SST-03 snapshot against the current revised
 * computation so taxpayers see every modified row and the net additional tax
 * payable (or refundable overpayment).
 */

import type { Paisa } from "../money";
import type {
  SrbFigures,
  SrbReturnResult,
  SrbSubmittedSnapshot,
} from "./types";

export interface SrbAmendmentRowDelta {
  sr: string;
  description: string;
  originalPaisa: Paisa;
  revisedPaisa: Paisa;
  deltaPaisa: Paisa;
}

export interface SrbAmendmentDiff {
  originalBalancePayablePaisa: Paisa;
  revisedGrossBeforeRow25Paisa: Paisa;
  row25TaxPaidPreviousPaisa: Paisa;
  revisedNetBalancePaisa: Paisa;
  netAdjustmentDuePaisa: Paisa;
  row25MatchesOriginal: boolean;
  changedRows: SrbAmendmentRowDelta[];
}

export function extractSubmittedSnapshotFromResult(
  result: SrbReturnResult,
): SrbSubmittedSnapshot {
  const amt = (sr: string): Paisa => result.bySr[sr]?.amount ?? 0;
  return {
    balancePayable: result.balancePayable ?? 0,
    row15Payable: amt("15"),
    row14aWithheld: amt("14a"),
    row14bCollection: amt("14b"),
    row19CarryForward: amt("19"),
    lines: result.lines
      .filter((l) => l.amount !== null)
      .map((l) => ({ sr: l.sr, amount: l.amount })),
  };
}

export function buildSrbAmendmentDiff(input: {
  snapshot: SrbSubmittedSnapshot;
  currentResult: SrbReturnResult;
  currentFigures: SrbFigures;
}): SrbAmendmentDiff | null {
  if (!input.currentResult.canEstimate) return null;

  const origBySr = new Map<string, Paisa>();
  for (const item of input.snapshot.lines) {
    if (item.amount !== null) origBySr.set(item.sr, item.amount);
  }

  const changedRows: SrbAmendmentRowDelta[] = [];
  for (const line of input.currentResult.lines) {
    if (line.amount === null) continue;
    const orig = origBySr.get(line.sr) ?? 0;
    const rev = line.amount;
    if (orig !== rev) {
      changedRows.push({
        sr: line.sr,
        description: line.description,
        originalPaisa: orig,
        revisedPaisa: rev,
        deltaPaisa: rev - orig,
      });
    }
  }

  const row24 = input.currentResult.bySr["24"]?.amount ?? 0;
  const row25 = input.currentFigures.amended
    ? input.currentFigures.taxPaidPrevious25
    : 0;
  const revisedNet = input.currentResult.balancePayable ?? 0;
  const origPayable = Math.max(0, input.snapshot.balancePayable);

  return {
    originalBalancePayablePaisa: input.snapshot.balancePayable,
    revisedGrossBeforeRow25Paisa: row24,
    row25TaxPaidPreviousPaisa: row25,
    revisedNetBalancePaisa: revisedNet,
    netAdjustmentDuePaisa: row24 - origPayable,
    row25MatchesOriginal: input.currentFigures.amended && row25 === origPayable,
    changedRows,
  };
}
