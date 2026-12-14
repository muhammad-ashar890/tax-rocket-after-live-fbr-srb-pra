import { createHash } from "node:crypto";

import type { Prisma } from "@prisma/client";

/**
 * Legacy aggregate digest retained for compatibility and historical tests only.
 * Counts and maximum timestamps are not a content fingerprint; the token also
 * cannot prove what a reviewer was shown. It omits capital dependencies.
 * Review marking is disabled. Do not use this as an approval contract or issue
 * it independently as proof of a visible snapshot.
 */
export const PRA_REVIEW_STATE_TOKEN_PATTERN = /^[0-9a-f]{32}$/;

/** The subset of the Prisma client this digest needs, so it works inside a transaction. */
type ReviewStateClient = Pick<
  Prisma.TransactionClient,
  | "praPreparationDraft"
  | "praPreparationWorkpaper"
  | "praPreparationEvidence"
  | "praPreparationEvidenceLink"
  | "praPreparationBankStatement"
  | "praPreparationBankTransaction"
>;

function stamp(value: Date | null | undefined): string {
  return value instanceof Date ? value.toISOString() : "-";
}

/** Returns null when the draft does not exist, so callers never mint a token for it. */
export async function computePraReviewStateToken(
  client: ReviewStateClient,
  draftId: string,
): Promise<string | null> {
  const draft = await client.praPreparationDraft.findFirst({
    where: { id: draftId },
    select: { updatedAt: true },
  });
  if (!draft) return null;

  const [workpapers, evidence, links, statements, transactions] = await Promise.all([
    client.praPreparationWorkpaper.aggregate({
      where: { draftId },
      _count: { _all: true },
      _max: { updatedAt: true, revision: true },
    }),
    client.praPreparationEvidence.aggregate({
      where: { draftId },
      _count: { _all: true },
      _max: { createdAt: true },
    }),
    client.praPreparationEvidenceLink.aggregate({
      where: { draftId },
      _count: { _all: true },
      _max: { createdAt: true },
    }),
    client.praPreparationBankStatement.aggregate({
      where: { draftId },
      _count: { _all: true },
      _max: { createdAt: true },
    }),
    client.praPreparationBankTransaction.aggregate({
      where: { draftId },
      _count: { _all: true },
      _max: { updatedAt: true },
    }),
  ]);

  const canonical = [
    stamp(draft.updatedAt),
    `wp:${workpapers._count._all}:${stamp(workpapers._max.updatedAt)}:${workpapers._max.revision ?? 0}`,
    `ev:${evidence._count._all}:${stamp(evidence._max.createdAt)}`,
    `el:${links._count._all}:${stamp(links._max.createdAt)}`,
    `bs:${statements._count._all}:${stamp(statements._max.createdAt)}`,
    `bt:${transactions._count._all}:${stamp(transactions._max.updatedAt)}`,
  ].join("|");

  return createHash("sha256").update(canonical).digest("hex").slice(0, 32);
}
