> Phase 1 record; see `pra-unified-flow-phase2.md` for later data-entry changes and the additional migration.

# PRA in the existing Sales Tax flow — Phase 1

## Implemented in the project workspace

- In the existing New sales tax return wizard, PRA is selectable after business setup. It opens the existing PRA preparation component on the same screen, with business name and registration number carried forward. FBR and SRB remain on their existing paths. PRA is deliberately *not* enabled in the existing FBR/SRB return engine, because that would route it into a calculation that does not implement PRA rules.
- Existing PRA preparation drafts appear under Your returns, explicitly labelled “Preparation draft, not filed”, with links that reopen the corresponding draft through the unified New return screen. The existing PRA owner-scoped action authorizes the draft lookup. Up to the 25 most recently updated drafts are listed; they are not yet linked to a saved SalesTaxProfile business nor stored as SalesTaxFiling records. Existing legacy `/tax/sales-tax/pra` URLs remain available for compatibility, but the separate preview button was removed from the sales-tax landing page.
- Removed the added `PRA_MANUAL_WORKPAPERS_ENABLED` and `PRA_SCENARIO_TOOLS_ENABLED` environment gates from active code. Existing workspace access/owner checks and tax-engine restrictions are unchanged. Workpapers and scenario tools remain non-filing preparation; no return, tax liability or portal submission is created by selecting PRA. Existing manual workpaper values are stored in plaintext JSON; uploaded evidence retains its existing encryption.
- Existing migration files remain necessary on an actual target database before use, particularly `20261205110000_pra_manual_workpapers` and `20261205120000_pra_portal_evidence_workpapers`, after prior migrations. Regenerate Prisma and protect/verify the real database backup before any deployment. Do not run migrations against an unspecified database. Disabling flags is no longer a rollback mechanism. Older code may not read version 2 workpapers; preserve records and assess compatibility before any rollback.

## Verification in this phase

- Full TypeScript check, focused ESLint, and Next.js production build passed with generated Prisma and dummy, non-connected database configuration.
- `verify-pra-unified-flow.cjs`: jsdom with mocked dependencies: FBR/SRB choices remain visible; selecting PRA opens same-screen preparation with prefilled business; back and draft link prop work; source check for owner-scope.
- `verify-pra-unified-reopen.cjs`: jsdom with mocked actions: initial prefill, opening a saved draft, and rejection of another/unknown draft.
- PRA workpaper validation/actions (mock database), PRA scenario UI/calculation, existing preparation/research, sales-tax intake/return/rules, and SRB return/rules tests passed. These are not full FBR/SRB/income browser or real-database regressions.
- `verify-pra-browser-postgres.cjs` passed against fresh synthetic PostgreSQL and a local app in desktop (1280×800) and mobile (390×844): new wizard → PRA selection, prefill, draft creation, unified list/reopening, cross-user denial, encrypted evidence, workpapers, CSV, scenarios and local review. These tests use synthetic identities, not real authentication or portal access.
- The existing owner-scoped workpaper PostgreSQL test passed; the local browser smoke passed with panels available without the two removed flags. On synthetic PostgreSQL, `verify-sales-tax-module.cjs` passed 139 assertions, `verify-srb-module.cjs` 84, and `verify-sales-tax-review.cjs` 153. Expected duplicate/unauthorized errors were emitted by negative test cases; all three exited successfully. This is not a complete income-tax regression.
- The synthetic cluster and local test app were stopped and removed after testing; no external staging, production or user data was touched.

## Still pending

PRA remains a preparation draft, not a normal SalesTaxFiling record. Month/duplicate semantics, identity association, data entry integration, statutory calculation, review and filing are later phases. No legal sign-off, current portal integration, real submission, live deployment or actual data migration has been performed. The PRA wizard selection currently follows the existing shared business-details validation before the PRA screen. Draft lists are capped at 25 and do not yet paginate. No staging environment was created.
