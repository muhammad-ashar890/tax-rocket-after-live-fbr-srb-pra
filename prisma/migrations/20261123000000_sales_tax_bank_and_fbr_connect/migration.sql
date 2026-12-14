-- AlterTable
ALTER TABLE "FbrConnection" ALTER COLUMN "filingDraftId" DROP NOT NULL,
ADD COLUMN     "salesTaxFilingId" TEXT;

-- AlterTable
ALTER TABLE "LocalAgentJob" ALTER COLUMN "filingDraftId" DROP NOT NULL,
ADD COLUMN     "jobScope" TEXT NOT NULL DEFAULT 'INCOME_TAX',
ADD COLUMN     "salesTaxFilingId" TEXT;

-- AlterTable
ALTER TABLE "TaxAuditEvent" ADD COLUMN     "salesTaxFilingId" TEXT;

-- AlterTable
ALTER TABLE "SalesTaxFiling" ADD COLUMN     "fbrReferenceNo" TEXT,
ADD COLUMN     "filedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "SalesTaxBankAccount" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "bankName" TEXT NOT NULL,
    "accountLabel" TEXT NOT NULL,
    "accountNumberMasked" TEXT,
    "iban" TEXT,
    "currency" TEXT NOT NULL DEFAULT 'PKR',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SalesTaxBankAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalesTaxBankStatement" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "filingId" TEXT NOT NULL,
    "bankAccountId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "fileUrl" TEXT NOT NULL,
    "extractionStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "extractionProvider" TEXT,
    "extractionError" TEXT,
    "extractedAt" TIMESTAMP(3),
    "periodStart" TIMESTAMP(3),
    "periodEnd" TIMESTAMP(3),
    "openingBalance" DECIMAL(18,2) NOT NULL,
    "closingBalance" DECIMAL(18,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SalesTaxBankStatement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalesTaxBankTransaction" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "filingId" TEXT NOT NULL,
    "statementId" TEXT NOT NULL,
    "bankAccountId" TEXT NOT NULL,
    "transactionDate" TIMESTAMP(3),
    "description" TEXT NOT NULL,
    "debit" DECIMAL(18,2),
    "credit" DECIMAL(18,2),
    "balance" DECIMAL(18,2),
    "source" TEXT NOT NULL DEFAULT 'PARSED',
    "classificationStatus" TEXT NOT NULL DEFAULT 'UNREVIEWED',
    "suggestedCategory" TEXT,
    "confirmedCategory" TEXT,
    "classificationReason" TEXT,
    "exclusionReason" TEXT,
    "counterpartyName" TEXT,
    "counterpartyRegNo" TEXT,
    "referenceNo" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SalesTaxBankTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalesTaxInvoiceBankMatch" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "filingId" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "invoiceSide" TEXT NOT NULL,
    "invoiceRowKey" TEXT NOT NULL,
    "invoiceNo" TEXT,
    "partyName" TEXT,
    "partyRegNo" TEXT,
    "invoiceGrossAmount" DECIMAL(18,2) NOT NULL,
    "matchedAmount" DECIMAL(18,2) NOT NULL,
    "withholdingAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "matchStatus" TEXT NOT NULL DEFAULT 'SUGGESTED',
    "matchScore" INTEGER NOT NULL DEFAULT 0,
    "matchReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SalesTaxInvoiceBankMatch_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "FbrConnection_salesTaxFilingId_key" ON "FbrConnection"("salesTaxFilingId");

-- CreateIndex
CREATE INDEX "FbrConnection_salesTaxFilingId_idx" ON "FbrConnection"("salesTaxFilingId");

-- CreateIndex
CREATE INDEX "LocalAgentJob_salesTaxFilingId_idx" ON "LocalAgentJob"("salesTaxFilingId");

-- CreateIndex
CREATE INDEX "LocalAgentJob_jobScope_idx" ON "LocalAgentJob"("jobScope");

-- CreateIndex
CREATE INDEX "TaxAuditEvent_salesTaxFilingId_idx" ON "TaxAuditEvent"("salesTaxFilingId");

-- CreateIndex
CREATE INDEX "SalesTaxBankAccount_userId_idx" ON "SalesTaxBankAccount"("userId");

-- CreateIndex
CREATE INDEX "SalesTaxBankAccount_businessId_idx" ON "SalesTaxBankAccount"("businessId");

-- CreateIndex
CREATE UNIQUE INDEX "SalesTaxBankAccount_businessId_accountLabel_key" ON "SalesTaxBankAccount"("businessId", "accountLabel");

-- CreateIndex
CREATE INDEX "SalesTaxBankStatement_filingId_idx" ON "SalesTaxBankStatement"("filingId");

-- CreateIndex
CREATE INDEX "SalesTaxBankStatement_userId_idx" ON "SalesTaxBankStatement"("userId");

-- CreateIndex
CREATE INDEX "SalesTaxBankStatement_bankAccountId_idx" ON "SalesTaxBankStatement"("bankAccountId");

-- CreateIndex
CREATE INDEX "SalesTaxBankTransaction_filingId_idx" ON "SalesTaxBankTransaction"("filingId");

-- CreateIndex
CREATE INDEX "SalesTaxBankTransaction_userId_idx" ON "SalesTaxBankTransaction"("userId");

-- CreateIndex
CREATE INDEX "SalesTaxBankTransaction_statementId_idx" ON "SalesTaxBankTransaction"("statementId");

-- CreateIndex
CREATE INDEX "SalesTaxBankTransaction_classificationStatus_idx" ON "SalesTaxBankTransaction"("classificationStatus");

-- CreateIndex
CREATE INDEX "SalesTaxInvoiceBankMatch_filingId_idx" ON "SalesTaxInvoiceBankMatch"("filingId");

-- CreateIndex
CREATE INDEX "SalesTaxInvoiceBankMatch_userId_idx" ON "SalesTaxInvoiceBankMatch"("userId");

-- CreateIndex
CREATE INDEX "SalesTaxInvoiceBankMatch_transactionId_idx" ON "SalesTaxInvoiceBankMatch"("transactionId");

-- CreateIndex
CREATE UNIQUE INDEX "SalesTaxInvoiceBankMatch_filingId_invoiceSide_invoiceRowKey_transactionId_key" ON "SalesTaxInvoiceBankMatch"("filingId", "invoiceSide", "invoiceRowKey", "transactionId");

-- AddForeignKey
ALTER TABLE "FbrConnection" ADD CONSTRAINT "FbrConnection_salesTaxFilingId_fkey" FOREIGN KEY ("salesTaxFilingId") REFERENCES "SalesTaxFiling"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LocalAgentJob" ADD CONSTRAINT "LocalAgentJob_salesTaxFilingId_fkey" FOREIGN KEY ("salesTaxFilingId") REFERENCES "SalesTaxFiling"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaxAuditEvent" ADD CONSTRAINT "TaxAuditEvent_salesTaxFilingId_fkey" FOREIGN KEY ("salesTaxFilingId") REFERENCES "SalesTaxFiling"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesTaxBankAccount" ADD CONSTRAINT "SalesTaxBankAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesTaxBankAccount" ADD CONSTRAINT "SalesTaxBankAccount_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "SalesTaxProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesTaxBankStatement" ADD CONSTRAINT "SalesTaxBankStatement_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesTaxBankStatement" ADD CONSTRAINT "SalesTaxBankStatement_filingId_fkey" FOREIGN KEY ("filingId") REFERENCES "SalesTaxFiling"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesTaxBankStatement" ADD CONSTRAINT "SalesTaxBankStatement_bankAccountId_fkey" FOREIGN KEY ("bankAccountId") REFERENCES "SalesTaxBankAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesTaxBankTransaction" ADD CONSTRAINT "SalesTaxBankTransaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesTaxBankTransaction" ADD CONSTRAINT "SalesTaxBankTransaction_filingId_fkey" FOREIGN KEY ("filingId") REFERENCES "SalesTaxFiling"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesTaxBankTransaction" ADD CONSTRAINT "SalesTaxBankTransaction_statementId_fkey" FOREIGN KEY ("statementId") REFERENCES "SalesTaxBankStatement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesTaxBankTransaction" ADD CONSTRAINT "SalesTaxBankTransaction_bankAccountId_fkey" FOREIGN KEY ("bankAccountId") REFERENCES "SalesTaxBankAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesTaxInvoiceBankMatch" ADD CONSTRAINT "SalesTaxInvoiceBankMatch_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesTaxInvoiceBankMatch" ADD CONSTRAINT "SalesTaxInvoiceBankMatch_filingId_fkey" FOREIGN KEY ("filingId") REFERENCES "SalesTaxFiling"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesTaxInvoiceBankMatch" ADD CONSTRAINT "SalesTaxInvoiceBankMatch_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "SalesTaxBankTransaction"("id") ON DELETE CASCADE ON UPDATE CASCADE;
