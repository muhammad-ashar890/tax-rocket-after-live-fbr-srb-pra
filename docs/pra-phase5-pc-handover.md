# Isolated workflow checks and PC handover

## Scope and result
Synthetic testing only, using a disposable copy and PostgreSQL on 127.0.0.1:55432, with synthetic local secrets and records. No product source code was changed, and there was no real-data access, PC deployment, production migration, external portal submission, payment or ZIP creation. The production build passed with React hook warnings. Migrations applied successfully to the disposable databases only.

### Pension replacement — PASS with real PostgreSQL
The actual upload action and database were exercised with a mock authenticated session and a synthetic PDF, not a mock database. A second user was denied. Replacement created a PENDING pension document; the old document, its file and its document-derived ledger row were removed. An unrelated bank document and bank ledger row remained. The income calculation and approval were invalidated, the packet superseded, the active synthetic agent job cancelled and the synthetic connection reset. New file existence was checked. This confirms the tested transaction and file-handling path; extraction, recalculation, concurrency, crash/rollback and all other combinations were not tested here.

### Workflow results
- **PRA preparation**: desktop 1280x800 and mobile 390x844 Chromium plus real database passed draft creation, evidence, isolation, workpapers, calculations, review reset and reopen. Capital and workpaper real-PostgreSQL tests passed. PRA remains provisional preparation only: no filing/payment.
- **FBR Goods**: real-database action suites passed 139 module, 107 upload and 153 review checks. The review suite uploads synthetic sales/purchase files, computes an estimate, saves figures, approves a local review packet, reopens and tests invalidation/reapproval. Packet-lifecycle helper suite passed 20/20. Desktop/mobile browser separately passed synthetic purchase invoice save and reopen. These are complementary checks, not a single complete end-to-end browser journey.
- **Income**: desktop/mobile browser completed synthetic salary setup through local draft creation and the upload-documents screen; filer, residency, income source and bank details were checked in the database. Draft save/reopen passed separately. TY2026 calculation suite passed 183 assertions and pension routing 14/14. A synthetic salary/business/services packet test passed using the real action code with a mock database and mocked completeness; envelope tests passed 13/13 and salary/pension/services routing 9/9. The pension replacement test above uses a real database.
- **SRB**: synthetic sample-pack pipeline passed 13 checks; real PostgreSQL bank and evidence tests passed. Desktop/mobile Chromium passed bank import, manual link, evidence and persistence after enabling the SRB evidence test flag and synthetic key for the isolated production-mode server.
- **Multiple filings**: 82 assertions passed with isolated PostgreSQL, including preserving an existing approved filing when another draft is created.

### Failed, blocked and incomplete
- The first two SRB browser attempts failed at the evidence upload control because the isolated production-mode server had evidence mutation disabled by default. A third run with the explicit local-only opt-in and synthetic key passed. No production setting was changed; opt-in results do not establish production configuration.
- Initial income browser automation attempts timed out on page transitions; after waiting for UI transitions, desktop/mobile setup passed. Review logs if diagnosing responsiveness; no product defect established by these automation timeouts.
- Full income browser flow from actual document upload through extraction, mapping, tax calculation, reconciliation, approval and packet has **not** been completed. Real extraction requires configured external services and a complete verified synthetic document fixture; it was not attempted against a live provider. Full FBR and SRB portal submissions and payments were intentionally not tested. Thus do not describe all workflows as fully end-to-end passed.
- The five original regression suites remain failed as reported in `pra-regression-followup.md`; this turn did not change or rerun them. Diagnostic-only copies previously isolated four test/fixture mismatches, while FBR wrong-business selection remains a product risk. The new real-DB pension replacement test passes, but does not change the original suite result.

## Short plan for old failures and FBR business issue — approval required
1. Confirm desired multi-business behavior, then with explicit approval require business selection when more than one exists; test no selection, valid/foreign business, same-month duplicates, existing legacy callers and desktop/mobile wizard. Preserve single-business behavior and data.
2. With approval, correct manual invoice fixture expectations, filer-status message assertion, money conditional regex and pension harness directory resolution/null fixture. Keep diagnostics separate from behavior tests; do not silently weaken checks.
3. Run all five original suites unchanged after agreed corrections, plus FBR, SRB, income and PRA regressions; add real-DB pension replacement to maintained test tooling, and expand behavioral withholding/filer tests and full workflow coverage.

## PC handover — still required
1. Review failure/risk report and obtain user approval for any non-PRA product or test changes. Review build warnings.
2. Authenticate current PRA 2026 legal sources and settle outstanding rule questions; no filing-ready claim.
3. Verify the exact PC target, environment, Node/PostgreSQL versions, secrets and current data. Independently verify which project version is deployed; the provided archive is only the available baseline.
4. Prepare and verify a restorable backup, confirm migration status and pending SQL; rehearse on an approved staging copy with representative sanitized data and check rollback/recovery.
5. Obtain explicit permission before any PC deployment or production migration. Configure keys/feature flags securely for the target, run approved smoke tests, document results and rollback plan. Do not enable PRA filing or payment.

Detailed test outputs and the new synthetic test scripts are in `docs/phase5-handover-tests/`. They are test artifacts only, not application changes.
