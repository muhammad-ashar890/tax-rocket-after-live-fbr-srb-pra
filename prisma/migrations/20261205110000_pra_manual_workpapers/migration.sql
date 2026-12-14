-- Additive PRA preparation records only. Existing drafts remain unchanged.
CREATE TABLE "PraPreparationWorkpaper" (
  "id" TEXT NOT NULL,
  "draftId" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "schemaVersion" INTEGER NOT NULL DEFAULT 1,
  "revision" INTEGER NOT NULL DEFAULT 1,
  "data" JSONB NOT NULL,
  "evidenceId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PraPreparationWorkpaper_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PraPreparationWorkpaper_kind_check" CHECK ("kind" IN ('INVOICE', 'WITHHOLDING')),
  CONSTRAINT "PraPreparationWorkpaper_schema_version_check" CHECK ("schemaVersion" > 0 AND "revision" > 0),
  CONSTRAINT "PraPreparationWorkpaper_data_check" CHECK (jsonb_typeof("data") = 'object'),
  CONSTRAINT "PraPreparationWorkpaper_draftId_fkey" FOREIGN KEY ("draftId") REFERENCES "PraPreparationDraft"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "PraPreparationWorkpaper_evidenceId_fkey" FOREIGN KEY ("evidenceId") REFERENCES "PraPreparationEvidence"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "PraPreparationWorkpaper_draftId_createdAt_idx" ON "PraPreparationWorkpaper"("draftId", "createdAt");
CREATE INDEX "PraPreparationWorkpaper_evidenceId_idx" ON "PraPreparationWorkpaper"("evidenceId");
