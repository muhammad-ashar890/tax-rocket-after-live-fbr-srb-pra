# PRA data entry in unified flow — Phase 2

## What was implemented

In the existing PRA preparation screen reached through New sales tax return, the second step is labelled “Invoices, annexures and evidence”. Existing invoice fields support manually entered sales and purchase records, withholding records and linking an evidence file. Saved invoice rows visibly distinguish sales and purchases.

A new `ANNEXURE_NOTE` workpaper records a user-supplied annexure name, reference, status and notes, with optional linked evidence. This is a generic note, not a replica of a particular PRA form: fields, annexure classifications and portal mapping remain unverified. A user-reported submission is not a confirmed portal status. Existing evidence and owner/revision/transaction checks are retained, and changes reset the local review marker.

A local review CSV exports saved workpapers with their source values and linked evidence filename; this is **not** a PRA upload template or a tax calculation. Spreadsheet-formula-like text is prefixed with an apostrophe, CSV cells are quoted/escaped, and the UI warns that the download is sensitive and excludes unsaved form changes. Existing user data is not modified by export. Workpaper fields are plaintext database JSON; evidence remains encrypted at rest. Entries are not duplicate-checked, legally validated or reconciled against PRA.

## Database and backward compatibility

Migration `20261205130000_pra_annexure_workpapers` expands the workpaper kind check only; it does not delete existing rows. The new code reads schema versions 1, 2 and 3, fails closed for unknown versions, and writes version 3 on save. Older app versions may be unable to read version 3 records or `ANNEXURE_NOTE` kinds. Do not roll back app code or narrow the database check without a compatible data-preservation plan and verified backup. Actual target deployment requires all pending migrations in order, Prisma generation, proper key management and an independently verified backup. No actual user database was migrated.

## Tests performed

- Full TypeScript, focused ESLint and Next.js production build passed with dummy configuration.
- Fresh synthetic local PostgreSQL: all migrations passed. Separate synthetic upgrade database: seeded a version-1 invoice, version-2 portal record and reviewed draft, applied only the new migration, and verified all survived; version-3 annexure insert succeeded.
- `verify-pra-workpapers-postgres.cjs` passed: owner/evidence isolation, version-3 annexure data, unauthorized edits, concurrent revisions and cap, transaction rollback, review invalidation and cascade. Historical version compatibility and unknown version behavior were also checked by mocked workpaper actions.
- `verify-pra-browser-postgres.cjs` passed on desktop and mobile using synthetic accounts: unified wizard, saved/reopened draft, sales and purchase entry, annexure note and evidence link, owner isolation, download CSV (including formula-like input), withholding, bank CSV and review reset.
- CSV unit tests cover quotes, commas, multiline content and formula prefixes; PRA workpaper UI/action checks pass. FBR/SRB focused validations plus synthetic database module tests passed; existing flat income route and pension routing tests passed. These do not constitute an exhaustive production or all-income regression.
- Local app, synthetic cluster and temporary upgrade copy were stopped and removed. No real PRA login, portal, return submission, staging deployment or production system was used.

## Limitations and later work

PRA records remain preparation drafts, not actual SalesTaxFiling records. Business-profile linking, monthly/duplicate safeguards and official annexure field mapping remain open. No official portal annexure upload or verified PRA calculations have been implemented; the user must not treat a downloaded review CSV as a portal upload. Portal behavior and official fields need verification and qualified legal review before filing automation.
