# PRA merge — completion report

Date: 9 December 2026 (Asia/Karachi). Analysis was approved, then the merge was implemented and tested. No production migration, deployment or ZIP was performed.

Everything below is separated into **implemented**, **tested**, **failed (pre-existing)** and **pending**. Test-environment facts are stated where they limit a claim.

---

## 1. Implemented

### 1.1 Product code — 8 changed files, 1 new file

| File | Change |
|---|---|
| `lib/sales-tax/pra/rollout.ts` | `PRA_MONTHLY_RETURN_ENABLED` **removed** (not flipped). `PRA_PREPARATION_WORKSPACE_ENABLED` and the dead `PRA_TAX_RULES_ENABLED` / `PRA_RETURN_CALCULATION_ENABLED` / `PRA_PAYMENT_ENABLED` constants left untouched, as instructed. |
| `lib/sales-tax/profile.ts` | PRA `enabled: true` unconditionally; rollout import dropped. PRA is now a normal selectable authority. |
| `app/actions/sales-tax-pra-return.ts` | Flag checks removed from `startPraReturnAction`, `getPraReturnAction`, `listPraLegacyCandidatesAction`. All transactional safety kept: advisory lock, user-row lock, capital identity checks, explicit legacy link only, no copy/merge, audit events. |
| `components/tax/sales-tax/sales-tax-wizard.tsx` | PRA special "preparation only" card removed — PRA now uses the ordinary `toggleAuthority` path (exclusive). Flag conditions dropped from the prefill filter, the in-flight setup guard, the Cancel link and the rail click handler. The browser refusal in `handleCreate` for missing Navigation API removed (the fallback now covers it). |
| `components/tax/sales-tax/pra/pra-return-flow.tsx` | Uses the new shared history guard; unsupported-browser refusal shell removed; cross-tab re-read of the authoritative review marker; review and handoff steps state the marker's UTC time and whether any saved record changed since. |
| `app/actions/sales-tax-pra-capital.ts` | Cross-period review invalidation (see 1.3). |
| `app/tax/sales-tax/[id]/page.tsx` | PRA reopen no longer gated; sparse `[, authority]` array replaced with `[authority]`. |
| `app/tax/sales-tax/page.tsx` | Linked-draft dedup no longer gated: a linked monthly draft is listed once, as a return. |
| `lib/sales-tax/pra/navigation-guard.ts` | **New.** Shared history protection with a Firefox/Safari fallback. |

No FBR engine, SRB engine, annual view, export route, agent route or income file was modified. A full recursive diff against the pristine original confirms the change set is exactly the nine files above plus test scripts.

### 1.2 What a normal PRA selection does now

PRA is an authority card in Step 2 of the **same** Sales Tax wizard as FBR and SRB. Selecting it is exclusive per return. "Create return" runs the monthly lifecycle: a `SalesTaxFiling` for a complete calendar month plus a linked `PraPreparationDraft`, then `PraReturnFlow` opens on the same screen. The separate preparation workspace is no longer reachable from a normal PRA selection.

The existing PRA functionality is reused, mapped onto the shared wizard steps:

| Wizard step | PRA content reused |
|---|---|
| Business details / Authorities / Return month / Review | Shared wizard setup; monthly period is a complete calendar month, not free-form dates |
| Sales invoices | `PraManualWorkpapers` scoped to `SALES` |
| Purchase invoices | `PraManualWorkpapers` scoped to `PURCHASE` |
| Check problems | `PraWorkpaperSummary` |
| Bank verification & evidence | Embedded `PraPreparationWorkspace` with `nonInvoiceOnly` (bank CSV + encrypted evidence, no second invoice editor) |
| Your figures | `PraCapitalLedger`, `PraDraftCalculation`, `PraManualCalculation`, `PraScenarioTools`, `PraResearchGuidance` |
| Review return | `PraWorkpaperSummary` + local review marker |
| PRA handoff | `PraManualHandoff` + official portal link |

Legacy non-monthly drafts keep their existing entry points (`/tax/sales-tax/pra` and `/tax/sales-tax/new?praDraft=<id>`) and are never silently converted, merged, overwritten or deleted. Linking a legacy draft still requires an exact calendar-month match, a numeric registration match and a matching capital-ledger key, chosen explicitly by the owner.

Filing remains manual: no portal automation, no payment, no credential capture, no status inference, and no verified tax rule was enabled. Illustrative calculations are still labelled as user assumptions, never as a verified liability.

### 1.3 Review freshness — fixed, not warned about

Two real holes existed. Both are closed server-side:

- **Cross-period capital.** A capital plan belongs to the business registration, not to one draft, so creating a plan, recording a month, voiding a month or voiding a plan now clears `reviewedAt` on **every** draft of that owner whose registration key matches. A different business and a different owner are never touched.
- **Concurrency.** The invalidation runs inside the caller's transaction, after the owner's user-row lock and after locking that owner's draft rows `FOR UPDATE`, so a "mark reviewed" committing in another tab cannot land after a capital change and leave a marker that never saw it. Whichever transaction commits last wins, and the result always matches the real ordering.
- **Fail closed on incompleteness.** The scan is bounded by the same per-owner draft cap both creation paths enforce. If more rows appear than the cap, the action errors and commits nothing.
- **Cross-tab client state.** The stored marker is the only authority; `PraReturnFlow` re-reads it on every step change and when the tab regains visibility or focus, skipping the re-read while the form is dirty so unsaved notes are never overwritten.

A bug found and fixed while implementing this: these transactions signal failure by *returning* a string, which Prisma **commits** rather than rolls back. The completeness scan therefore runs *before* any write, and the reset is applied after. A test pins that a failed scan leaves no plan and no workpaper change behind.

### 1.4 Navigation protection

`installPraHistoryGuard` covers both browser families:

- **Navigation API (Chromium):** cancelable same-document traversals are prevented while work is unsaved or an operation is in flight.
- **No Navigation API (Firefox, Safari):** a same-URL history sentinel is installed on mount, so the first pop is intercepted while the URL is still the PRA route — nothing has been destroyed yet. In-flight work blocks with no prompt; unsaved work prompts and cancelling restores the sentinel; a clean press completes the departure with one pass-through pop. If `history.back()` fires no popstate (no earlier entry), a self-heal clears the flag so the next press is judged fresh. Where `history` is unavailable, the guard degrades to the caller's `beforeunload`/link guards rather than fabricating a departure it cannot protect.

Browsers without the Navigation API are **no longer refused**. The previous fail-closed refusal was removed because the fallback protects the same states, and refusing would have pushed owners back to the separate workspace this merge removes.

Two defects were found by tests during this work and fixed: the pass-through flag could be stranded when `back()` fires no popstate, and the invalidation scan could commit a plan while reporting failure.

---

## 2. Tested

Environment: Node v20.20.2, isolated embedded PostgreSQL 19.0 on `127.0.0.1:55432` (databases `pra_regression`, `test_sales_tax`, `test_srb`, `mock_test` — all synthetic, all disposable), local **production build** of this source, headless Chromium at 1280px and 390px.

### 2.1 Static and build

- `tsc --noEmit` — pass, no errors.
- `eslint` on all nine changed/new product files — pass.
- `next build` (production) — pass.
- `prisma migrate deploy` — all migrations applied cleanly to four fresh isolated databases.

### 2.2 PRA suites — 29 non-browser scripts, 0 failures

Includes three new or rewritten suites:

- `verify-pra-navigation-guard.cjs` (**new**) — both guard paths: Navigation API cancel/cleanup/non-traverse/non-cancelable cases; sentinel install, in-flight block with no prompt, dirty prompt with cancel-stays and accept-leaves, clean departure, repeat presses each judged separately, pass-through consumption, dead-ended `back()` self-heal, and unavailable-history containment.
- `verify-pra-review-freshness-postgres.cjs` (**new**, PostgreSQL) — cross-period reset from create/record/void-month/void-plan; different business and different owner untouched; a **held concurrent review** proving a capital change waits and then clears the marker; and the fail-closed scan limit committing nothing.
- `verify-pra-monthly-gate.cjs` (rewritten) — the flag is gone, PRA/FBR/SRB are enabled, KPRA/BRA are not, no app file reads the removed flag, the wizard routes PRA through the monthly lifecycle, reopen is ungated, and all three actions still fail closed with no session and never reach the database.

Also passing: unified flow (rewritten for the new entry), unified reopen, return foundation, return shell UI (now including the fallback path), scoped invoice UI, monthly setup UI, preparation workspace, draft/manual calculation + UI, calculation snapshot, workpaper summary + UI, scenario tools + UI, research guidance + render, manual workpapers + UI, manual handoff UI, workpaper export, and the five PostgreSQL suites (capital, workpapers, return, draft pagination, review freshness).

### 2.3 PRA browser journeys — 7 runs, 0 failures

Real Chromium against the production build and isolated PostgreSQL:

- History guard, desktop and mobile: dirty Back rejected with form preserved, in-flight save blocks without offering to leave, accepted discard leaves, Forward restores saved work, in-flight setup blocks Back and Cancel, **and** a context with `window.navigation` deleted proving the fallback opens the shell, prompts, preserves the unsaved invoice across repeated presses, leaves on accept, and leaves cleanly with no prompt when not dirty.
- Monthly flow, desktop and mobile: fresh and explicitly linked drafts, non-monthly conflict, unchanged original workpaper IDs, sales/purchase separation, bank CSV, encrypted evidence, rail, review reset, reopen, owner isolation, detach, paginated dashboard.
- Legacy preparation suite, desktop and mobile: auth, draft, encrypted evidence at rest and in transit, owner isolation on download, workpapers, review CSV, scenarios, local-review reset, reload.
- Flag-free workspace smoke.

### 2.4 FBR / SRB / income regressions

A full sweep ran every `verify:*` npm script individually (82 scripts), plus targeted re-runs.

Passing and directly relevant to shared code: `sales-tax-rules` (333), `sales-tax-intake` (241), `sales-tax-return` (326), `sales-tax-dates` (82), `sales-tax-module` (**144**, after updating stale assertions — see 3.1), `sales-tax-wizard-required` (**33/33**, after a test-only regex fix — see 3.2), `sales-tax-businesses`, `sales-tax-manual`, `sales-tax-uploads`, `sales-tax-review`, `multiple-filings-per-year`, `srb-rules` (498), `srb-return` (301), `srb-module`, `srb-rollout`, `srb-entry-ui`, `srb-allocation-ui`, `srb-link-summary`, `srb-error-scroll`, `srb-status-loading`, `srb-connect-ux`, `srb-import-guard`, `srb-evidence-crypto`, `srb-invoice-extract`, `srb-safe-xlsx`, plus PostgreSQL suites `srb-evidence-postgres`, `srb-bank-postgres`, `srb-business-selection-postgres`, `srb-evidence-maintenance`.

Income: `ty2026-data-model`, `ty2026-filer-status`, `ty2026-subcategories`, `ty2026-tax-calculation`, `pension-routing`, `pension-statement`, `pension-prefill`, `flat-income-routes`, `money-precision`, `money-database`, `advance-tax`, `business-profit`, `upload-safety`, `withholding-sources`, `route-protection`, `bank-statement-isolation`, `services-business-gate-parity`, `salary-business-services`, `services-phase6`.

UI walkthroughs against a matching-DB app instance: `ui-auth` pass, `ui-wizard` pass (17 assertions), `ui-calculation` pass (44 assertions).

Sweep total: **70 pass, 12 fail** — and all 12 failures are pre-existing (section 3).

---

## 3. Failed — all pre-existing, none caused by this merge

Attribution method: the pristine original was extracted from the untouched ZIP and the same scripts were run against it; a full recursive diff lists every changed file; and the failing tests were checked for any reference to changed code.

### 3.1 Two stale test assertions that pinned the old gated behaviour — corrected

- `verify-sales-tax-module` failed 7 assertions that encoded "PRA is not available yet" (e.g. expecting `["FBR","SRB"]` as the enabled authorities, and using PRA as the example of an unbuilt board). These were updated to the new intended behaviour: PRA is enabled, KPRA/BRA remain refused, PRA is accepted by selection but still refused by the generic FBR/SRB month starter with "This authority requires its own return flow." One further assertion was pre-existing on pristine — it used PRA to test "an authority outside the profile", which the PRA guard legitimately intercepts first; it now uses SRB against an FBR-only profile, restoring the original intent. Result: **144 assertions pass**.
- `verify-sales-tax-wizard-required` failed one assertion whose regex expected `formErrorRef.current?.scrollIntoView` in `srb-entries.tsx`. That file is **byte-identical to pristine** and implements the scroll as `const alert = formErrorRef.current; … target?.scrollIntoView?.(…)` — a stale regex, not a code defect. Test-only fix; no product code touched. Result: **33/33 pass**.

### 3.2 Twelve remaining failures — pre-existing, outside PRA scope

| Script | Failure | Attribution |
|---|---|---|
| `verify:tax-breakdown-surfacing` | joint total 4,894,100 vs 4,939,000; `NEEDS_USER_INPUT` vs `NEEDS_RULES` | **Reproduced identically on pristine** |
| `verify:iris-navigation` | `TypeError: … reading 'templateVersion'` | **Reproduced identically on pristine** |
| `verify:bank-iban` | fails | **Reproduced identically on pristine** |
| `verify:property-capture` | fails | **Reproduced identically on pristine** |
| `verify:services-ui-phase4` | fails | **Reproduced identically on pristine** |
| `verify:services-withholding-prefill` | fails | **Reproduced identically on pristine** |
| `verify:services-phase5` | `capitalGainsExtractionInstruction is not defined` | **Reproduced identically on pristine** |
| `verify:dividend-autofill-dom` | requires an external `IRIS_DUMP` capture | Identical message and exit code on pristine; needs input that does not exist here |
| `verify:ui` / `verify:ui-security` | "All twenty-four action files were inspected (expected 24, got 34)" | Pristine has **34** action files too, identical listing; a stale hard-coded count. No action file was added by this merge |
| `verify:ui-business-profit` | `TimeoutError` | Script contains **no** sales-tax or PRA reference; all files it exercises are byte-identical to pristine |
| `verify:ui-bank-panel` | 0 of 40 rows offer a manual category button | Same as above |
| `verify:ui-review-label` | tax breakdown not shown | Same as above; mirrors the pre-existing `tax-breakdown-surfacing` failure in the same income feature |

These were **not fixed**: they are income/UI/IRIS/services areas the instructions said not to change unnecessarily. None is weakened or skipped to make the merge look green.

### 3.3 Environment issues resolved during testing (not code defects)

- `verify-srb-evidence-maintenance` and `verify-srb-business-selection-postgres` require specific isolated database names (`test` in the path, and `mock_test`). Created and migrated; both now pass.
- The `verify:ui-*` harness needed a Playwright browser build path and `UI_BASE_URL`/`NEXTAUTH_SECRET` pointing at a running app whose `DATABASE_URL` matches the test's. With those set, `ui-auth`, `ui-wizard` and `ui-calculation` pass.

---

## 4. Pending / not done

Stated plainly, without claiming completeness through a shortcut:

1. **Firefox and Safari were not run as real browsers.** The fallback is verified in jsdom and in real Chromium with `window.navigation` deleted, at 1280px and 390px. Real Firefox/Safari runs are outstanding.
2. **No physical mobile device.** Mobile coverage is a 390px headless Chromium viewport.
3. **No production migration, deployment, backup or rollback rehearsal.** Migrations were applied only to four fresh synthetic databases. Upgrade-from-real-data, every-table verification, rollback and backup/restore remain release gates. Permission and backups are required first.
4. **No portal contact of any kind.** No real PRA account, return, submission, payment or status check.
5. **>100 overlapping legacy candidates still fail closed**, with no recovery workflow — accepted as an exception, deliberately not built.
6. **Uncomparable capital-ledger identities still fail closed** with an explanatory error; no recoverable UX was built.
7. **Draft pagination is still offset-based**, not a transactional snapshot; concurrent edits can shift rows between pages and the UI advises refreshing.
8. **FBR and SRB still have no browser-Back guard** for unsaved in-wizard typing. Pre-existing, outside this merge, deliberately untouched.
9. **Twelve pre-existing failures** listed in 3.2 remain open in income/UI/IRIS/services areas.
10. **A pristine baseline build could not be completed** in this sandbox (≈1.1 GB available RAM; the build was SIGKILLed). Browser-level pre-existing failures were therefore attributed by file identity and by non-browser pristine reproduction rather than by running them against a pristine build.
11. No ZIP was produced and the original upload was not modified.

---

## 5. Changed-file inventory

Product code: `lib/sales-tax/pra/rollout.ts`, `lib/sales-tax/profile.ts`, `lib/sales-tax/pra/navigation-guard.ts` (new), `app/actions/sales-tax-pra-return.ts`, `app/actions/sales-tax-pra-capital.ts`, `app/tax/sales-tax/[id]/page.tsx`, `app/tax/sales-tax/page.tsx`, `components/tax/sales-tax/sales-tax-wizard.tsx`, `components/tax/sales-tax/pra/pra-return-flow.tsx`.

Tests: new `scripts/verify-pra-navigation-guard.cjs`, `scripts/verify-pra-review-freshness-postgres.cjs`; updated `verify-pra-monthly-gate`, `verify-pra-unified-flow`, `verify-pra-return-shell-ui`, `verify-pra-history-browser-postgres`, `verify-pra-browser-postgres`, `verify-pra-monthly-setup-ui`, `verify-pra-preparation-workspace`, `verify-pra-return-foundation`, `verify-pra-return-postgres`, `verify-sales-tax-module`, `verify-sales-tax-wizard-required`.

`package-lock.json` and `logs/sales-tax-trace.log` were changed incidentally by installing dependencies and running the app, and were both restored to their original contents. `uploads/` is gitignored runtime output from the evidence tests.
