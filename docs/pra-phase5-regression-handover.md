# PRA Phase 5: isolated regression and handover

Date: 7 December 2026. Overall status: **incomplete / failures require investigation**. Testing was performed on a separate copy with synthetic data and local PostgreSQL; no PC deployment, real portal submission, payment, or production migration was performed. PRA remains provisional and is not filing-ready.

## Migrations and preservation
- Applied all six PRA migrations to an isolated database after selected pre-existing synthetic user, business profile, FBR and SRB filings, upload, income draft and audit event were seeded. Immediately before/after selected-row snapshots were byte-identical. Clean all-migrations database also passed.
- On a separate synthetic legacy PRA database, applying the capital-source-revision migration kept the existing plan and entry unchanged, with the new sourceRevision null.
- This checks selected synthetic rows only, not real customer data, every database table, concurrency or production compatibility. Full snapshot diff has unrelated pre-existing index-name differences; no unrelated indexes changed.
- Subsequent exploratory browser interactions intentionally modified the original synthetic income draft and user name; the final snapshot differs because of those interactions, not the migration. Income classification reset set taxableIncome null and invalidated calculations; this is implemented behavior in app/actions/filing.ts, not proof of preservation failure during migration. The later asserted browser checks used a separate temporary synthetic user.

## Regression execution
- TypeScript and production build passed in the isolated copy; build emitted React hook warnings.
- PRA tests: calculation, source guards, UI, PostgreSQL and Chromium desktop/mobile passed; see phase5-regression-logs/phase5_pra_results.txt and browser logs.
- SRB unit/module, PostgreSQL evidence/bank and Chromium desktop/mobile checks passed. FBR Goods desktop/mobile: synthetic purchase form opens and empty invoice validation blocks save. Income desktop/mobile: new wizard opens, selects myself and salary. These browser smoke checks do not establish full end-to-end calculation, persistence, filing, or payment correctness. Tests used local synthetic data only.
- Other passed suites include FBR rules/intake/return/dates/module/uploads/review; multiple-filings; SRB rules/return/module/rollout/phase7-connect/bank-intelligence/e2e-pack/invoice-extract/status-loading/connect-ux; income TY2026 rates/data-model/subcategories/tax-calculation, pension-routing, business-profit, salary certificate/business services, route-protection, money-precision and services-business-gate-parity. See results and individual logs for detail. In the TSV, CHECK-SKIP classifications for Node outputs with zero skipped are false positives.

## Five failed suites (original results; not fixed or rerun)
1. `verify:sales-tax-businesses` 2/60 failed. With two businesses and no explicit selection, code in `app/actions/sales-tax.ts` uses `else if (false)` and selects the first; the subsequent creation assertion then observes an already-existing filing. This is an observable code/test contract mismatch and potentially wrong-business selection; whether it predates PRA has not been established. Review business-selection design before release.
2. `verify:sales-tax-manual` 2/181 failed: assertions hard-code INV-001/003/004 while fixture produces INV-801/803/804. Likely fixture/expectation drift, but underlying manual-invoice behavior still needs independent review.
3. `verify:ty2026-filer-status` failed a static source string check for `Calculate a current ATL, Late Filer or Non-ATL tax estimate first` in `app/actions/packet.ts`; determine if wording changed or a required guard is missing. Not established as harmless.
4. `verify:pension-review` 244/248 passed. Three tests blocked by fixture loader: directory import `lib/sales-tax/rules/srb-services` exists with index.ts but loader checks only the path and file extensions, not directory index. Fourth failed assertion that replacement pension upload removes the previous document. Investigate document lifecycle and whether test expectation remains valid; do not assume implementation or test is correct.
5. `verify:money-database` failed a source regex expecting direct `storedTaxWithheld: toMoneyAmount(draft.taxWithheld)`; the source now uses a conditional expression in `app/actions/tax-calculation.ts`. Regex drift is plausible; confirm the route-specific money logic with behavioral tests before dismissing.

No baseline comparison was established, so attribution to PRA changes or pre-existing defects is unknown. Failure logs and complete suite results are in `docs/phase5-regression-logs/`.

## Handover / next steps
1. Investigate the five failures and the impact of the no-business-choice behavior; agree intended behavior, make only authorized targeted fixes, then rerun failures plus related regression suites and desktop/mobile scenarios. Review React hook warnings.
2. Expand FBR/income browser coverage to realistic draft persistence and complete workflows on synthetic fixtures; exercise additional migration scenarios and verified backups in an approved staging environment. Never infer real-data preservation from these limited tests.
3. Obtain and authenticate current official PRA 2026 Act/notifications and relevant rules; resolve rate conflicts and user-specific eligibility. See `pra-phase3-source-register.md` and `pra-phase3-case-gaps.md`. PRA calculations are review aids, not authoritative portal verification.
4. Only after explicit permission and deployment planning: back up the actual target, verify exact target/version and migration status, rehearse and obtain acceptance, then approve any production migration/deployment separately. PRA filing/payment remains disabled; no filing-ready claim.
