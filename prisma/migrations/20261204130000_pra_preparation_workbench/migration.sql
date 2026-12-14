-- PRA preparation-only records. No tax-calculation or filing fields are stored.
CREATE TABLE "PraPreparationDraft" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "businessName" TEXT NOT NULL,
    "registrationNo" TEXT NOT NULL,
    "branchBusinessId" TEXT,
    "serviceDescription" TEXT,
    "periodStart" DATE NOT NULL,
    "periodEnd" DATE NOT NULL,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PraPreparationDraft_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PraPreparationDraft_period_check" CHECK ("periodEnd" >= "periodStart")
);

CREATE TABLE "PraPreparationBankStatement" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "draftId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "sha256" TEXT NOT NULL,
    "rowCount" INTEGER NOT NULL,
    "warningsJson" TEXT NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PraPreparationBankStatement_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PraPreparationBankStatement_row_count_check" CHECK ("rowCount" > 0 AND "rowCount" <= 5000)
);

CREATE TABLE "PraPreparationBankTransaction" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "draftId" TEXT NOT NULL,
    "statementId" TEXT NOT NULL,
    "sourceRow" INTEGER NOT NULL,
    "dateText" TEXT,
    "description" TEXT NOT NULL,
    "debitText" TEXT,
    "creditText" TEXT,
    "category" TEXT NOT NULL DEFAULT 'UNREVIEWED',
    "reviewNote" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PraPreparationBankTransaction_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PraPreparationBankTransaction_source_row_check" CHECK ("sourceRow" > 0),
    CONSTRAINT "PraPreparationBankTransaction_text_length_check" CHECK (
      char_length("description") <= 800 AND
      ("dateText" IS NULL OR char_length("dateText") <= 800) AND
      ("debitText" IS NULL OR char_length("debitText") <= 800) AND
      ("creditText" IS NULL OR char_length("creditText") <= 800) AND
      ("reviewNote" IS NULL OR char_length("reviewNote") <= 280)
    )
);

CREATE TABLE "PraPreparationEvidence" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "draftId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "storageVersion" INTEGER NOT NULL DEFAULT 1,
    "content" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PraPreparationEvidence_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PraPreparationEvidence_size_check" CHECK (
      "sizeBytes" > 0 AND "sizeBytes" <= 4194304 AND
      "storageVersion" IN (1, 2) AND
      octet_length("content") = "sizeBytes" + 29
    ),
    CONSTRAINT "PraPreparationEvidence_category_check" CHECK (
      "category" IN ('SALES', 'PURCHASES', 'WITHHOLDING', 'TAX_PAYMENT', 'REFUND', 'OTHER')
    )
);

CREATE TABLE "PraPreparationEvidenceLink" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "draftId" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "evidenceId" TEXT NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PraPreparationEvidenceLink_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PraPreparationEvidenceLink_note_check" CHECK ("note" IS NULL OR char_length("note") <= 280)
);

ALTER TABLE "TaxAuditEvent" ADD COLUMN "praPreparationDraftId" TEXT;

CREATE UNIQUE INDEX "PraPreparationBankStatement_draftId_sha256_key" ON "PraPreparationBankStatement"("draftId", "sha256");
CREATE INDEX "PraPreparationBankStatement_draftId_idx" ON "PraPreparationBankStatement"("draftId");
CREATE INDEX "PraPreparationBankStatement_userId_idx" ON "PraPreparationBankStatement"("userId");
CREATE INDEX "PraPreparationBankStatement_userId_draftId_idx" ON "PraPreparationBankStatement"("userId", "draftId");
CREATE UNIQUE INDEX "PraPreparationBankTransaction_statementId_sourceRow_key" ON "PraPreparationBankTransaction"("statementId", "sourceRow");
CREATE INDEX "PraPreparationBankTransaction_draftId_idx" ON "PraPreparationBankTransaction"("draftId");
CREATE INDEX "PraPreparationBankTransaction_statementId_idx" ON "PraPreparationBankTransaction"("statementId");
CREATE INDEX "PraPreparationBankTransaction_userId_idx" ON "PraPreparationBankTransaction"("userId");
CREATE INDEX "PraPreparationBankTransaction_userId_draftId_idx" ON "PraPreparationBankTransaction"("userId", "draftId");
CREATE UNIQUE INDEX "PraPreparationEvidence_draftId_sha256_key" ON "PraPreparationEvidence"("draftId", "sha256");
CREATE INDEX "PraPreparationEvidence_draftId_idx" ON "PraPreparationEvidence"("draftId");
CREATE INDEX "PraPreparationEvidence_userId_idx" ON "PraPreparationEvidence"("userId");
CREATE INDEX "PraPreparationEvidence_userId_draftId_idx" ON "PraPreparationEvidence"("userId", "draftId");
CREATE UNIQUE INDEX "PraPreparationEvidenceLink_transactionId_evidenceId_key" ON "PraPreparationEvidenceLink"("transactionId", "evidenceId");
CREATE INDEX "PraPreparationEvidenceLink_draftId_idx" ON "PraPreparationEvidenceLink"("draftId");
CREATE INDEX "PraPreparationEvidenceLink_userId_idx" ON "PraPreparationEvidenceLink"("userId");
CREATE INDEX "PraPreparationEvidenceLink_evidenceId_idx" ON "PraPreparationEvidenceLink"("evidenceId");
CREATE INDEX "TaxAuditEvent_praPreparationDraftId_idx" ON "TaxAuditEvent"("praPreparationDraftId");
CREATE INDEX "PraPreparationDraft_userId_idx" ON "PraPreparationDraft"("userId");
CREATE INDEX "PraPreparationDraft_userId_updatedAt_idx" ON "PraPreparationDraft"("userId", "updatedAt");

ALTER TABLE "PraPreparationDraft" ADD CONSTRAINT "PraPreparationDraft_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PraPreparationBankStatement" ADD CONSTRAINT "PraPreparationBankStatement_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PraPreparationBankStatement" ADD CONSTRAINT "PraPreparationBankStatement_draftId_fkey"
  FOREIGN KEY ("draftId") REFERENCES "PraPreparationDraft"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PraPreparationBankTransaction" ADD CONSTRAINT "PraPreparationBankTransaction_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PraPreparationBankTransaction" ADD CONSTRAINT "PraPreparationBankTransaction_draftId_fkey"
  FOREIGN KEY ("draftId") REFERENCES "PraPreparationDraft"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PraPreparationBankTransaction" ADD CONSTRAINT "PraPreparationBankTransaction_statementId_fkey"
  FOREIGN KEY ("statementId") REFERENCES "PraPreparationBankStatement"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PraPreparationEvidence" ADD CONSTRAINT "PraPreparationEvidence_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PraPreparationEvidence" ADD CONSTRAINT "PraPreparationEvidence_draftId_fkey"
  FOREIGN KEY ("draftId") REFERENCES "PraPreparationDraft"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PraPreparationEvidenceLink" ADD CONSTRAINT "PraPreparationEvidenceLink_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PraPreparationEvidenceLink" ADD CONSTRAINT "PraPreparationEvidenceLink_draftId_fkey"
  FOREIGN KEY ("draftId") REFERENCES "PraPreparationDraft"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PraPreparationEvidenceLink" ADD CONSTRAINT "PraPreparationEvidenceLink_transactionId_fkey"
  FOREIGN KEY ("transactionId") REFERENCES "PraPreparationBankTransaction"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PraPreparationEvidenceLink" ADD CONSTRAINT "PraPreparationEvidenceLink_evidenceId_fkey"
  FOREIGN KEY ("evidenceId") REFERENCES "PraPreparationEvidence"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TaxAuditEvent" ADD CONSTRAINT "TaxAuditEvent_praPreparationDraftId_fkey"
  FOREIGN KEY ("praPreparationDraftId") REFERENCES "PraPreparationDraft"("id") ON DELETE SET NULL ON UPDATE CASCADE;
