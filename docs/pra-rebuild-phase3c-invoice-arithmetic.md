# PRA rebuild Phase 3C — invoice arithmetic

Prerequisite: rebuild Phase 1, Phase 2, Phase 2 checkmark fix, Phase 3A and Phase 3B patches. This is an increment, not a verified PRA liability or a completed Phase 3.

## What changes

- Sales and purchase invoice forms accept an optional user-entered invoice tax rate (0–100, maximum two decimal places). A rate is never guessed, automatically selected or checked against PRA.
- The form previews `value before tax × entered rate`, assuming one rate on the whole base and half-up rounding to paisa using integer arithmetic. This rounding is an implementation assumption, **not verified PRA rounding law**. Mixed-rate invoices, classification, applicable rate and legal rounding require independent review.
- **Use calculated tax** copies the amount into the unsaved form only. If a different tax amount is already there, an explicit confirmation is required. The workpaper must still be saved. No existing records are silently changed, and importing a rate never calculates or replaces tax. Preview is not tax payable or input-credit eligibility.
- The rate is an optional property in the existing workpaper JSON. No DB migration, tax-return posting or PRA portal operation. The old 15-column and previous 16-column CSV templates remain accepted; new templates add a rate column. Unknown/blank rate is not stored as a new key.
- Important rollback limitation: older app versions reject unknown JSON fields. A stored `invoiceRate` (as with Phase 3B's `returnGroup`) can make old versions unable to read the workpaper. Do not roll back over such data without a backup and reviewed data-handling plan. This patch does not silently remove data.

## Local check (synthetic draft)

Open an invoice form: enter value `1000` and rate `16`; the preview is `160.00`. Click **Use calculated tax** and save. Try another value with existing tax, refuse the confirmation and check it is not replaced. Blank and above-100 rates do not produce a valid preview. Editing a rate does not itself overwrite an existing tax amount. User must review the entered rate, base and amount. Reopen the invoice to check the saved selection. Old CSV imports remain supported.

## Testing and boundaries

TypeScript; pure arithmetic/validator boundaries, large values and half-up test vectors; jsdom with mocked actions for preview, accept/reject replacement, save and direction; old/new spreadsheet tests; existing PRA workpaper and calculation regression tests; isolated migrated PostgreSQL with synthetic records for rate persistence and refusal of rates above 100, including review reset, concurrency/ownership and old/new sheet import; selected FBR/SRB rule tests. No browser visual, real portal, production build, live data or end-to-end filing test. Exact-reviewed-data approval and portal integration remain unresolved. No Bank Intelligence, income tax or FBR/SRB source changes.
