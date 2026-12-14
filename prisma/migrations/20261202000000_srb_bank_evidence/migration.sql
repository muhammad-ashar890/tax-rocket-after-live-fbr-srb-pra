-- Review-only files, stored in the application database. No compliance inference.
CREATE TABLE "SrbBankEvidence" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "filingId" TEXT NOT NULL,
    "statementId" TEXT NOT NULL,
    "rowId" TEXT NOT NULL,
    "allocationId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "content" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SrbBankEvidence_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "SrbBankEvidence_size_check" CHECK ("sizeBytes" > 0 AND "sizeBytes" <= 2097152 AND octet_length("content") = "sizeBytes")
);
CREATE INDEX "SrbBankEvidence_filingId_statementId_rowId_allocationId_idx" ON "SrbBankEvidence"("filingId", "statementId", "rowId", "allocationId");
CREATE INDEX "SrbBankEvidence_userId_idx" ON "SrbBankEvidence"("userId");
ALTER TABLE "SrbBankEvidence" ADD CONSTRAINT "SrbBankEvidence_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SrbBankEvidence" ADD CONSTRAINT "SrbBankEvidence_filingId_fkey" FOREIGN KEY ("filingId") REFERENCES "SalesTaxFiling"("id") ON DELETE CASCADE ON UPDATE CASCADE;
