CREATE TABLE "PraBankAllocation" (
  "transactionId" TEXT NOT NULL REFERENCES "PraPreparationBankTransaction"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "workpaperId" TEXT NOT NULL REFERENCES "PraPreparationWorkpaper"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "amountPaisa" BIGINT NOT NULL CHECK ("amountPaisa" > 0),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("transactionId", "workpaperId")
);
CREATE INDEX "PraBankAllocation_workpaperId_idx" ON "PraBankAllocation"("workpaperId");
