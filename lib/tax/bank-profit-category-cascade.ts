import type { Prisma } from "@prisma/client";

import { invalidateFilingForDocumentChange } from "./document-invalidation";

/**
 * A Bank Profit certificate belongs to the category it was uploaded for, so the
 * certificate now travels with that category the way a removed bank account
 * carries its statement.
 *
 * Reported 23-Nov-2026 on the operator's own filing: unticking the company
 * Sukuk category left its certificate in the database. The Documents checklist
 * only paints a slot for a ticked category, so the certificate became
 * invisible, while `buildBankProfitEvidence()` kept reading it and refused
 * every calculation with "Every Bank Profit certificate must be bound to its
 * selected category". No screen could remove it either, because a bank
 * certificate is a required document type and the Remove guard only allows the
 * additional certificate of a category that is still selected.
 *
 * A certificate uploaded before categories were bound carries no subcategory.
 * It stays valid only while one category is selected, which is the same rule
 * the evidence builder applies, so it is kept in that case.
 */
export async function dropUnselectedBankProfitCertificates(
  tx: Prisma.TransactionClient,
  input: {
    draftId: string;
    userId: string;
    selections: readonly { source: string; subcategory: string }[];
  },
): Promise<string[]> {
  const selectedCategories = new Set(
    input.selections
      .filter((selection) => selection.source === "bank_profit")
      .map((selection) => selection.subcategory),
  );
  const certificates = await tx.document.findMany({
    where: {
      filingDraftId: input.draftId,
      userId: input.userId,
      documentType: "bank_certificate",
    },
    select: { id: true, bankProfitSubcategory: true },
  });
  const keepUnboundLegacy = selectedCategories.size === 1;
  const droppedIds = certificates
    .filter((document) =>
      document.bankProfitSubcategory
        ? !selectedCategories.has(document.bankProfitSubcategory)
        : !keepUnboundLegacy,
    )
    .map((document) => document.id);
  if (droppedIds.length === 0) return [];

  // Money this certificate fed must not outlive it, exactly like a manual
  // removal: those relations are SetNull on delete, so they go first.
  await tx.ledgerEntry.deleteMany({
    where: {
      filingDraftId: input.draftId,
      userId: input.userId,
      sourceDocumentId: { in: droppedIds },
    },
  });
  await tx.filingTaxCredit.deleteMany({
    where: { userId: input.userId, sourceDocumentId: { in: droppedIds } },
  });
  await tx.filingIncomeRecord.deleteMany({
    where: { userId: input.userId, sourceDocumentId: { in: droppedIds } },
  });
  await tx.document.deleteMany({
    where: {
      id: { in: droppedIds },
      filingDraftId: input.draftId,
      userId: input.userId,
    },
  });
  await invalidateFilingForDocumentChange(tx, input.draftId, input.userId);
  return droppedIds;
}
