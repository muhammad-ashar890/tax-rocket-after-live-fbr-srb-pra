ALTER TABLE "PraPreparationBankStatement" ADD COLUMN "bankName" TEXT, ADD COLUMN "accountLabel" TEXT;
ALTER TABLE "PraBankAllocation" ADD COLUMN "evidenceId" TEXT REFERENCES "PraPreparationEvidence"("id") ON DELETE SET NULL ON UPDATE CASCADE, ADD COLUMN "invoiceRevision" INTEGER;
CREATE INDEX "PraBankAllocation_evidenceId_idx" ON "PraBankAllocation"("evidenceId");
