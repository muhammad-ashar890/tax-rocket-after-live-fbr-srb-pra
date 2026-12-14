# Unified monthly PRA integration — phase status and exit criteria

Scope: a local **monthly** PRA draft inside the existing Sales Tax wizard, with a manual portal handoff. Legacy non-monthly/overlapping drafts remain accessible and are never silently merged, overwritten or deleted. Official tax liability, verified eligibility, filing, payment, portal automation and actual deployment remain outside the approved scope.

**There is no PRA feature flag.** `PRA_MONTHLY_RETURN_ENABLED` was removed (not flipped) once the blocking safety issues below were fixed and verified. The pre-existing `PRA_PREPARATION_WORKSPACE_ENABLED` and the deliberately dead `PRA_TAX_RULES_ENABLED` / `PRA_RETURN_CALCULATION_ENABLED` / `PRA_PAYMENT_ENABLED` constants were left untouched.

The earlier `pra-unified-flow-phase1.md`–`phase4.md` and `pra-phase5-regression-handover.md` describe an older preparation-workspace iteration. Their historical statuses and tests do not by themselves establish completion of the linked monthly-return integration.

## What selecting PRA does now

PRA is an ordinary authority card in Step 2 of the shared Sales Tax wizard, alongside FBR and SRB. Selecting it is exclusive (one authority per return), and "Create return" runs `startPraReturnAction`, which creates a `SalesTaxFiling` for a complete calendar month plus a linked `PraPreparationDraft`, then opens `PraReturnFlow` on the same screen. The separate preparation workspace is no longer reachable from a normal PRA selection; it remains available for legacy non-monthly drafts through `/tax/sales-tax/pra` and `/tax/sales-tax/new?praDraft=<id>`.

`PraReturnFlow` maps the existing PRA functionality onto the shared wizard steps: sales invoices and purchase invoices use scoped `PraManualWorkpapers` in the SRB-consistent layout described below; check problems uses `PraWorkpaperSummary`; bank verification and evidence uses the embedded preparation workspace (`nonInvoiceOnly`, so no second invoice editor); your figures carries the capital ledger, draft calculation, manual calculation, scenario tools and research guidance; review return carries the summary and the local review marker; PRA handoff carries `PraManualHandoff` plus the official portal link.

## Sales and purchase invoice steps — SRB-consistent design (9 December 2026)

**Status: complete and tested.** Full detail, evidence labels and the test matrix are in `pra-invoice-srb-consistency-report.md`.

The two invoice steps now follow the **design** of the SRB entry step — rows table with a combined party/invoice cell and ghost edit/remove actions, `Add a sales invoice` / `Add a purchase invoice`, SRB's `SrbEntryField` and field styling, `role="alert"` validation with focus moved to the first invalid control, Save / Save and add another / Cancel with a discard confirmation, and an import card with a downloadable template, amber warnings and per-row errors. **No SRB tax rule was copied**: no rates, CPC codes, section-73 logic, service-tax suggestions or classification. Amounts are stored and displayed exactly as the owner enters them, because PRA figures come from the PRA portal worksheet rather than from a TaxRocket calculation.

Document upload reuses the existing PRA evidence feature (encrypted at rest, owner-scoped, de-duplicated, rate limited) and offers **optional** AI extraction behind an explicit consent checkbox that names Google Gemini as an external service. Suggestions are reviewed in ticked/unticked buckets and nothing reaches the form until `Apply ticked suggestions`; a field that already holds a value starts unticked and replacing it asks for confirmation listing old → new. Manual entry and uploaded evidence can both be linked to the same invoice through `Link saved evidence`.

Excel/CSV import is PRA-specific (`lib/sales-tax/pra/invoice-sheet.ts`) after inspecting `lib/sales-tax/srb/import-sheet.ts` and `lib/sales-tax/workbook.ts` and finding both tied to SRB/FBR tax templates. It is strict and all-or-nothing, append-only, normalises dates and currency with one warning per row, and refuses content outside its 15-column template instead of dropping it. Two data-loss risks were found and fixed while building it: a genuine invoice number beginning with `#` is no longer mistaken for a template note row, and out-of-template content now raises a row error. Compatibility with any PRA portal upload format was **not** assumed and remains unverified.

No new feature flag, no new dependency (`exceljs@^4.4.0` was already present and `package-lock.json` is unchanged), no schema migration, and no change to FBR, SRB or income code — `diff -rq` against the untouched original shows zero changed SRB/FBR product files.

## Tier 0 defect fixes — review-state digest and saved-evidence link (9 December 2026)

**Status: complete and tested.** Full detail, the digest contract and the test matrix are in `pra-tier0-defect-fixes.md`.

Two confirmed defects were fixed. A document chosen from the *use a document already saved in this draft* picker was displayed but never stored on the invoice; the panel is now controlled for that value (`linkedEvidenceId` / `onLinkedChange`) and the parent form owns the link it already sends to `savePraWorkpaperAction`. And the local review marker could be set on data the reviewer's screen no longer held: `markPraPreparationReviewedAction` now requires a 32-hex review-state digest (`lib/sales-tax/pra/review-token.ts`) and compares it inside the row-locked transaction before writing, refusing a stale or missing digest without writing anything. The digest is issued by the draft loader and by `refreshPraReviewStateTokenAction`, and successful markers record it in audit metadata.

Supporting rules that keep the digest from blocking the owner's own work: the workspace awaits the post-save refresh, the marker button is disabled while a refresh is in flight, and components that write report upward (`PraManualWorkpapers.onChanged`, and now `PraCapitalLedger.onChanged`, because capital planning clears `reviewedAt` server-side). The mark action never refreshes the digest itself — that would defeat the check. No migration, no new flag, no PRA rule.

## Phase 2 — integrated setup and data entry

**Status: complete.** Monthly setup and creation, explicit legacy candidate choice, shared-shell rail, scoped sales/purchases, non-invoice workpapers, evidence/bank and reopening are live with no gate. Draft discovery keeps 25-item pages on the dashboard and the legacy workspace; ordering may shift between pages when drafts are edited, and the UI advises refreshing.

Resolved since the previous status: the flag is gone; PRA reaches the monthly wizard from the normal selector; browsers without the Navigation API are protected instead of refused (see the history section below).

Still accepted as-is, deliberately: the user accepts >100 overlapping candidates as an exceptional fail-closed limitation, so no complex recovery was built for it; uncomparable ledger identities still fail closed with an explanatory error rather than offering a recovery workflow; pagination is offset-based, not a transactional snapshot.

## Phase 1 — foundation and preservation

**Status: complete for the synthetic scope; production rehearsal still a release gate.** Nullable unique link, additive migration, owner-scoped monthly start/reopen, advisory locks, identity checks and detach-on-delete are in place. All migrations applied cleanly to four fresh isolated synthetic databases. Exhaustive rollback/upgrade rehearsal, every-table verification, unsupported out-of-band mutations and an actual customer database remain explicit release gates and were not performed.

## Phase 3 — local checks, figures and review

**Status: complete.** The review-freshness blocker is fixed rather than warned about.

- **Cross-period capital.** A capital plan belongs to the business registration, not to one draft, so creating a plan, recording a month, voiding a month or voiding a plan now clears the local review marker on **every** draft of that owner whose registration key matches — not only the draft that made the change. A different business registration and a different owner are never touched.
- **Concurrency safety.** The invalidation runs inside the caller's transaction, after the owner's user-row lock and after locking that owner's draft rows `FOR UPDATE`. A "mark reviewed" committing in another tab therefore cannot land after a capital change and leave a marker that never saw it: whichever transaction commits last determines the stored marker, and the outcome always matches the real ordering. This is verified by a held-transaction PostgreSQL test, not inferred from timestamps.
- **Completeness fails closed.** The scan is bounded by the same per-owner draft cap both creation paths enforce. If more rows than the cap appear, the action returns an error and commits nothing, rather than silently invalidating only the drafts it happened to see. Because these transactions signal failure by *returning* a string (which Prisma commits), the scan deliberately runs before any write; a test pins that a failed scan leaves no plan and no workpaper change behind.
- **Cross-tab client state.** The server marker is the only authority. `PraReturnFlow` re-reads it on every step change and again when the tab regains visibility or focus, and skips the re-read while the form is dirty so unsaved business notes are never overwritten. The review and handoff steps state the marker's UTC time and whether any saved record has changed since.

Existing stale-snapshot and ownership protections are preserved. Illustrative calculations remain user-assumption arithmetic and are never labelled a verified PRA liability.

## Phase 4 — manual handoff

**Status: complete.** `PraManualHandoff` is wired into the handoff step of the shared flow. Portal notes stay user-reported and are never treated as proof; verification, submission, acknowledgement, PSID and payment/CPR remain separate events. There is no portal credential capture, automatic submission, payment or status inference — only a link to the official portal. The handoff step now also shows the authoritative review state, warning when the local checklist is not currently marked reviewed.

## Phase 5 — final unified regression and handover

**Status: complete for the synthetic scope.** Run against isolated PostgreSQL and a local production build of this source:

- Desktop 1280px and mobile 390px Chromium journeys: fresh monthly draft, explicitly linked legacy draft, non-monthly conflict, unchanged original workpaper IDs, sales/purchase separation, dirty-navigation rejection, in-flight blocking, bank CSV, encrypted evidence, rail navigation, review reset, owner isolation, reopen, detach and paginated dashboard.
- History guard journeys on desktop and mobile, including a context with `window.navigation` deleted to exercise the fallback.
- Full legacy preparation browser suite and the flag-free workspace smoke, desktop and mobile.
- FBR/SRB/income regressions: see `pra-merge-completion-report.md` for the complete sweep, the pass/fail split and the pre-existing-failure attribution.

No real PRA account, portal request, production data, live migration or deployment was used. No ZIP was requested or produced.

## History and navigation protection

Chromium exposed a real same-document Back data-loss defect before any guard existed. The shell now uses `lib/sales-tax/pra/navigation-guard.ts`:

- **With the Navigation API (Chromium):** cancelable same-document traversals are prevented while work is unsaved or an operation is in flight.
- **Without it (Firefox, Safari):** a same-URL history sentinel is installed on mount, so the first back/forward pop is intercepted while the URL is still the PRA route and nothing has been destroyed. In-flight work blocks outright with no prompt; unsaved work prompts, and cancelling restores the sentinel so the owner stays put; a clean press completes the departure with one pass-through pop. If `history.back()` fires no popstate (no earlier entry), a self-heal clears the pass-through flag so the next press is judged on its own merits. Where `history` itself is unavailable the guard degrades to the caller's `beforeunload` and link guards instead of fabricating a departure it cannot protect.
- **Cross-document:** `beforeunload` and a document-capture link guard, unchanged.
- Browsers without the Navigation API are **no longer refused** access to the editable shell or to PRA setup creation. The previous fail-closed refusal was removed because the fallback now protects the same states; refusing would have pushed owners back to the separate workspace this merge removes.

**Testing caveat, stated plainly:** Firefox and Safari were not run as real browsers, and no physical mobile device was used. The fallback was verified in jsdom (dedicated guard suite, both paths, repeat presses, pass-through bookkeeping, unavailable history) and in real Chromium with `window.navigation` deleted, at 1280px and 390px. Real Firefox/Safari runs remain outstanding.

The FBR and SRB flows still have no browser-Back guard for unsaved in-wizard typing. That is a pre-existing gap outside this merge; it was deliberately not changed to avoid touching FBR/SRB behaviour.

## Latest safety follow-up (superseded items kept for history)

The attempted offset pagination for overlap candidates was **withdrawn**: concurrent changes can shift pages and make an apparently complete conflict list omit records. Candidate discovery remains capped at 100 and fails closed above that limit. A mocked boundary check covers 100 versus 101 owner drafts and verifies that implicit creation is still blocked.

A failed legacy-link attempt clears the old selected ID before reloading candidates, so a failed refresh cannot leave an invisible choice in the next start request. jsdom coverage includes failure, refresh error and retry without that stale ID.

Earlier notes recorded that `PRA_MONTHLY_RETURN_ENABLED` still existed and that cross-tab/cross-period review freshness was unsolved. Both are now resolved as described above.
