-- Adds user-recorded annexure notes. Does not change or delete existing records.
ALTER TABLE "PraPreparationWorkpaper" DROP CONSTRAINT "PraPreparationWorkpaper_kind_check";
ALTER TABLE "PraPreparationWorkpaper" ADD CONSTRAINT "PraPreparationWorkpaper_kind_check"
  CHECK ("kind" IN ('INVOICE', 'WITHHOLDING', 'PORTAL_EVENT', 'ANNEXURE_NOTE'));
