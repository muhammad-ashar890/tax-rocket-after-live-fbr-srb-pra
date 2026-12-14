# Approved FBR selection fix and regression report

## Changes
- `startSalesTaxMonthAction`: for FBR only, when a user owns more than one business and no business ID is supplied, return a clear selection error before any return is started or reused. A single business continues to be selected automatically; an explicit ID must belong to the user. Existing returns are not modified by the refusal. The shared SRB behavior was deliberately left unchanged under the FBR-specific approval; its implicit first-business selection in a multi-business/no-ID call remains a separate risk requiring review.
- Business regression now checks that refusing a missing selection leaves existing returns unchanged as well as testing explicit business, foreign IDs, same-period reuse and single-business use.
- Four pre-existing test issues corrected, without changing income product code: manual invoice expected numbers match the existing 801/803/804 fixture; filer-status text now matches existing wording and asserts the four existing gate conditions; money database static check covers the actual pension/dividend/bank-profit conditional and conversion; pension harness resolves directory index modules and represents the nullable pension-document slot field as null, as PostgreSQL does.
- No schema or migration change. Existing customer data was not accessed or edited.

## Original five suite reruns (isolated PostgreSQL)
All original suite commands passed after the source/test changes:
- `verify:sales-tax-businesses`: 62 checks, passed.
- `verify:sales-tax-manual`: 181 checks, passed.
- `verify:ty2026-filer-status`: passed.
- `verify:pension-review`: 248/248 passed, 0 skipped.
- `verify:money-database`: 170 assertions passed.

## Other results
- TypeScript and production build passed in the isolated copy; existing React-hook build warnings remain.
- FBR: rules, intake, return, dates, module, uploads, review, packet lifecycle and multiple-filings passed. Desktop/mobile synthetic FBR purchase save/reopen passed. The real-database business tests test no-ID rejection and that existing returns remain unchanged, but this is not a full multi-business browser end-to-end test.
- SRB: rules, return, module, sample-pack, real-PostgreSQL bank/evidence and desktop/mobile browser passed. Browser used local-only evidence feature opt-in and synthetic key; this says nothing about production configuration.
- PRA: preparation, calculation, research guidance, capital and workpapers real-PostgreSQL checks passed; desktop and mobile synthetic browser checks passed. PRA still has unverified legal rules and filing/payment disabled.
- Income: TY2026 rates, data model, subcategories, tax calculation, pension routing, business profit, salary certificate fields, withholding sources, money precision and route protection passed. Salary/business/services packet test passed with a mock database and completeness. Real-PostgreSQL pension replacement passed, with mock session only.
- **Additional failure:** `verify-bank-profit-certificate.cjs` failed 2/11: the tests expect Government Securities and multi-Sukuk categories to be disabled without a legacy feature switch, but those calls return allowed. The original supplied archive was independently rerun and failed the same 2 cases (9/11 pass). Product and test expectations need review; neither was changed. It is pre-existing relative to that archive, not proven safe nor attributable to this FBR fix.

## Income browser journey: PASS up to upload, BLOCKED at extraction
With synthetic users, isolated database, network requests blocked and deliberately no extraction API key: desktop and mobile completed salary setup, created a local filing and uploaded a synthetic salary PDF; actual database recorded it as PENDING. Clicking Extract returned `GEMINI_API_KEY is not configured` and marked extraction FAILED, as checked in the UI and database. No external provider was contacted. Mapping, tax calculation, reconciliation, approval and packet generation were therefore not exercised in this browser journey. A synthetic packet action test passed separately using mocked persistence/completeness, and must not be confused with full browser-to-packet coverage. To complete this journey, use an approved isolated test environment with a suitable synthetic extraction service or deterministic provider fixture and complete synthetic document set; then continue through review, calculation, reconciliation and packet. Do not send real taxpayer documents or use a live service without authorization.

## Handover / risks
1. Review the FBR fix, separate SRB implicit-selection risk and new bank-profit test failure; decide intended feature-switch policy and add behavioral tests before making any unrelated change.
2. Resolve the blocked full income browser journey and investigate build warnings. Re-run full regressions on an approved staging setup.
3. Confirm authoritative current PRA law and applicability; PRA results remain provisional, not filing-ready.
4. Before any PC or production work: confirm actual target and version, preserve and verify a restorable backup, inspect migration state, rehearse with sanitized data and obtain explicit permission. No production migration, deployment, real filing, payment or ZIP was done.

Detailed outputs and synthetic test scripts are in `docs/approved-regression-logs/`. All tests ran on a disposable copy and isolated local databases; copied scripts are test artifacts, not production files.
