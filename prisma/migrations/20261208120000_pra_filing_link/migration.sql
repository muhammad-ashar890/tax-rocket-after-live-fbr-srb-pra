-- Additive only: no automatic legacy matching, backfill, copying or deletion.
ALTER TABLE "PraPreparationDraft" ADD COLUMN "salesTaxFilingId" TEXT;
CREATE UNIQUE INDEX "PraPreparationDraft_salesTaxFilingId_key"
  ON "PraPreparationDraft"("salesTaxFilingId");
ALTER TABLE "PraPreparationDraft" ADD CONSTRAINT "PraPreparationDraft_salesTaxFilingId_fkey"
  FOREIGN KEY ("salesTaxFilingId") REFERENCES "SalesTaxFiling"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
