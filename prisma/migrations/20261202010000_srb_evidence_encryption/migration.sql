-- Preserve old plaintext rows for a deliberate, administrator-controlled migration.
-- New uploads are marked v1 by the application and must have a 29-byte GCM envelope.
ALTER TABLE "SrbBankEvidence" ADD COLUMN "storageVersion" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "SrbBankEvidence" DROP CONSTRAINT "SrbBankEvidence_size_check";
ALTER TABLE "SrbBankEvidence" ADD CONSTRAINT "SrbBankEvidence_size_check" CHECK (
  "sizeBytes" > 0 AND "sizeBytes" <= 2097152 AND
  (("storageVersion" = 0 AND octet_length("content") = "sizeBytes") OR
   ("storageVersion" = 1 AND octet_length("content") = "sizeBytes" + 29))
);
