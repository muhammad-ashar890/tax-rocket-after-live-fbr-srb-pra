-- Extend the prior additive workpaper table with a user-recorded document type.
-- This never enables portal submission or establishes a return/payment status.
ALTER TABLE "PraPreparationWorkpaper" DROP CONSTRAINT "PraPreparationWorkpaper_kind_check";
ALTER TABLE "PraPreparationWorkpaper" ADD CONSTRAINT "PraPreparationWorkpaper_kind_check"
  CHECK ("kind" IN ('INVOICE', 'WITHHOLDING', 'PORTAL_EVENT'));
