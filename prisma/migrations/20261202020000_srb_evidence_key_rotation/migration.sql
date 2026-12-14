-- Allow a second versioned encryption key while retaining legacy and V1 rows.
ALTER TABLE "SrbBankEvidence" DROP CONSTRAINT "SrbBankEvidence_size_check";
ALTER TABLE "SrbBankEvidence" ADD CONSTRAINT "SrbBankEvidence_size_check" CHECK (
  "sizeBytes" > 0 AND "sizeBytes" <= 2097152 AND
  (("storageVersion" = 0 AND octet_length("content") = "sizeBytes") OR
   ("storageVersion" IN (1, 2) AND octet_length("content") = "sizeBytes" + 29))
);
