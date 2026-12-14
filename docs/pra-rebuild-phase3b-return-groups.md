# PRA rebuild Phase 3B — return-group preparation

Apply Phase 1, Phase 2, the checkmarks correction and Phase 3A before this incremental patch. This is an annexure-preparation increment, not completion of Phase 3, a verified return calculation, portal annexure mapping or PRA Connect.

## Changes

- An optional user-selected return group is available on sales and purchase invoice forms and the local CSV/Excel review template. Domestic/export choices on sales and domestic/imported-goods choices on purchases are separated. "Other / unsure" and empty stay unassigned. Invalid direction/group combinations are rejected by the server validator.
- **Your figures** counts the user's selected groups and separately counts sales and purchases needing grouping. The official 2024 PRA manual describes domestic sales Annex C, purchases Annex A and goods declarations Annex B. These are only possible review destinations, not proof a particular record belongs there. Service-export annexure treatment remains unconfirmed; no Annex D mapping is assumed. No actual return or annexure is generated.
- Existing invoice rows are not rewritten or automatically assigned. Existing 15-column spreadsheet templates still import without the new optional column. The current template supports both entered labels and codes. The server still applies its shared validation and append-only import behavior. Blank grouping is not persisted as a new key.
- Saved selections live in existing workpaper JSON; no database migration. Existing ownership and optimistic revision checks are reused and changing a saved invoice resets the existing local review marker. The known exact-view review race still exists.

## Important compatibility/rollback

Older application versions strictly reject unknown workpaper JSON fields. Once a nonblank `returnGroup` has been saved, an older version may be unable to read that draft's workpapers. This patch does not automatically erase data on rollback. Do not roll back the application over selected grouping data without a separately reviewed data-handling plan and backup. Existing rows without the field and legacy CSV templates remain readable under this patch.

## Local check (synthetic draft)

1. Open a sales invoice, choose **Return grouping (your selection)** → **Domestic transaction — review for return**, and save. Existing unedited invoices remain unassigned.
2. On a purchase invoice, check that imported goods is available but service export is not; save only a synthetic choice.
3. Open **Your figures** → **Return groups to review**. The domestic sales and imported goods counts change; unassigned records remain in the two "needing grouping" counts. Counts are not filed or verified annexures.
4. Old template import still works without the new column. New template accepts the new selection. Existing figures, saved records, invoice directions and manual calculation tools remain in place.

Checks: TypeScript; focused PRA jsdom/mocked actions, source grouping and old/new sheet tests; isolated migrated PostgreSQL with synthetic records for legacy JSON, wrong direction, ownership, concurrent edit conflict, review reset, legacy/new sheet import, no unwanted assignment and clearing; existing PRA workpaper/import PostgreSQL suites; selected FBR/SRB rule checks. No production migration, real portal, authenticated mapping, live browser visual test or end-to-end filing performed. Bank Intelligence and PRA Connect behavior were not changed. No UI or screen is declared final for QA by this increment.
