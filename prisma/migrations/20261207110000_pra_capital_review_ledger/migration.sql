-- Additive PRA-only local review ledger; no existing data is altered.
CREATE TABLE "PraCapitalPlan" (
 "id" TEXT NOT NULL, "userId" TEXT NOT NULL, "businessKey" TEXT NOT NULL,
 "supplierKey" TEXT NOT NULL, "invoiceKey" TEXT NOT NULL, "sourceWorkpaperId" TEXT NOT NULL,
 "sourceInvoice" TEXT NOT NULL, "sourceSupplier" TEXT NOT NULL, "totalPaisa" BIGINT NOT NULL,
 "startMonth" TEXT NOT NULL, "remainderPolicy" TEXT NOT NULL, "capTreatment" TEXT NOT NULL,
 "status" TEXT NOT NULL DEFAULT 'ACTIVE', "voidReason" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "PraCapitalPlan_pkey" PRIMARY KEY ("id"),
 CONSTRAINT "PraCapitalPlan_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "PraCapitalPlan_userId_businessKey_supplierKey_invoiceKey_idx" ON "PraCapitalPlan"("userId", "businessKey", "supplierKey", "invoiceKey");
CREATE TABLE "PraCapitalEntry" (
 "id" TEXT NOT NULL, "planId" TEXT NOT NULL, "month" TEXT NOT NULL, "draftId" TEXT NOT NULL,
 "amountPaisa" BIGINT NOT NULL, "status" TEXT NOT NULL DEFAULT 'ACTIVE', "voidReason" TEXT,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "PraCapitalEntry_pkey" PRIMARY KEY ("id"),
 CONSTRAINT "PraCapitalEntry_planId_fkey" FOREIGN KEY ("planId") REFERENCES "PraCapitalPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "PraCapitalEntry_planId_month_key" ON "PraCapitalEntry"("planId", "month");
