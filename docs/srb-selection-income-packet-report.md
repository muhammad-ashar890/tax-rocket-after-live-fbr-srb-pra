# SRB selection fix and synthetic income test

## Change
`startSalesTaxMonthAction` now rejects a missing business ID for SRB when the user has more than one business, just as for FBR. The existing error asks the user to choose. Single-business fallback, explicit ownership/authority checks, and reopening explicitly selected existing returns remain. PRA behavior was not changed. `scripts/verify-srb-business-selection-postgres.cjs` is an isolated-DB-only regression test.

## Results
- SRB PostgreSQL integration passed: single-business create/reopen; multiple-business omission creates/reopens nothing and leaves existing returns unchanged; explicit first reopens and explicit second creates; unknown/foreign IDs and authority mismatch rejected. No multi-business SRB browser journey was rerun for this change.
- FBR/sales tax: businesses 62, manual 181, module 139 and rules 333 checks passed.
- SRB rules 498, return 301, module 84, e2e pack 13, bank intelligence and rollout tests passed.
- PRA preparation, unified flow, manual workpapers and draft calculation checks passed; isolated PostgreSQL capital and workpaper checks passed. `verify-pra-unified-reopen.cjs` failed to load the `@/components/tax/sales-tax/pra/pra-capital-ledger` module in its standalone Node harness; this test is **not verified**, not a demonstrated product regression. It was not modified.
- Isolated Next build and TypeScript check passed.
- Bank-profit certificate and row-setup suites each remain 9/11; the same failures were present in original baseline. No bank-profit policy/code was changed. See `bank-profit-srb-mocked-income-analysis.md`.

## Synthetic income browser journey
Desktop 1280×800 and mobile 390×844 passed: synthetic salary, CNIC and bank PDF upload → deterministic mocked extraction → review/map → classified synthetic salary bank credit → income ledger → zero-gap reconciliation confirmation → calculation estimate → synthetic approval → packet v1 snapshot. DB checks verified packet count/version, 64-character hash, amounts and draft statuses. Fixture: salary PKR 1,200,000, withholding 10,000, salary tax 6,000, refund 4,000, reconciliation gap 0. These are test outcomes, not independently validated tax advice. The synthetic bank credit was PKR 100,000 and used for wealth cashflow, not double-counted as annual salary.

This test used a fake placeholder API key and a local provider interceptor that rejects non-local fetch, with browser requests restricted to local host. It does **not** test actual PDF OCR/provider extraction, real taxpayer data, FBR login, filing, payment or production behavior. The PDF bodies are test placeholders and extracted values are deterministic fixtures. The saved synthetic test scripts and logs are under `srb-selection-test-artifacts/`; they require a dedicated local test DB and test server and are not production configuration.

## Cleanup and integrity
SHA-256 inventory of active project regular files (excluding `.git` and generated dependency/cache directories): 987 files at task start; before cleanup no original file missing, only intended `app/actions/sales-tax.ts` changed and 26 files added (new regression test and saved test artifacts). Immediately before vs after cleanup: 1,013 files, no missing, added or changed files. This report was added afterwards. Confirmed disposable `/home/user/mock_journey`, `/home/user/mock_baseline`, `/home/user/mock_browser`, `/home/user/mock_pg`, `/home/user/mock_logs` and their named mock install/build logs removed after test processes stopped. Those contained only disposable copies, synthetic DB and caches; project files, migrations, tests, docs, uploads, configurations, keys, backups and user data were not removed. Other older or uncertain files/caches were deliberately left untouched.

No production migration, deployment or ZIP. Original archive remains a baseline, not proof of deployed version.
