# PRA rebuild Phase 3D — invoice entry and arithmetic review

Prerequisite: rebuild patches Phase 1, Phase 2, checkmarks correction, Phase 3A, Phase 3B and Phase 3C. This is an incremental preparation improvement, not a completed or verified PRA calculation/annexure engine.

## Changes

- On sales/purchase invoice forms the main invoice fields remain visible. Service code, jurisdiction, recorded treatment, payment method, supplier ATL, classification notes and other notes are grouped in **Additional invoice details**. Values remain mounted and are still saved; the heading indicates when any detail was entered. These fields may be legally necessary where applicable even though the current form does not require them before saving. The section opens for a validation error if an additional field becomes required in the future.
- On **Check problems**, when an invoice has a saved value, entered rate and saved tax, a warning appears if tax differs from the single-rate half-up-to-paisa arithmetic from Phase 3C. This is an advisory comparison only: mixed rates, adjustments or other invoice facts may explain a difference. It does not automatically alter saved amounts, establish the applicable rate, validate legal rounding or calculate a PRA liability.
- The owner-scoped workpaper listing now fails closed if more than 500 records are present, rather than silently returning only the first 500. No records are deleted. Affected legacy/out-of-band drafts need safe support/admin review before the app can list their records. On list failure the invoice screen hides stale rows, avoids a false empty/zero count, and allows retry; an open unsaved form is not cleared by that failure.
- No schema/migration, Bank Intelligence, PRA Connect, income-tax or FBR/SRB source changes. Existing exact-view review race and navigation-history limitation remain.

## Local check (synthetic test draft)

1. On sales or purchase invoice form, open **Additional invoice details**, enter a service code or note, collapse it and save. Reopen to verify it was retained.
2. Save a sales invoice with value `1000`, entered rate `16`, and recorded tax `150` (do not apply the preview). In **Check problems**, the rate/tax difference should appear. It is a prompt to review, not proof the invoice is wrong. If tax is `160`, this particular warning should not appear.
3. If loading fails, retry instead of treating the missing list as an empty draft. An over-500 draft is deliberately not listed; do not remove records just to bypass the limit.

## Checks and limitations

TypeScript and focused PRA jsdom/mocked-action tests, including retained hidden fields, failure/retry, rate comparisons and single-rate rounding; isolated PostgreSQL with synthetic 500/501 records, ownership, concurrent saves, rollback and prior invoice imports; selected FBR/SRB rule/return regressions. No real browser visual test, live PRA, production database migration, full build, or end-to-end filing was performed. Invoice UI remains an iteration, not declared final QA-ready; PRA Connect is unchanged and not ready. Old user-entered rates remain assumptions and the earlier JSON rollback compatibility warning remains.
