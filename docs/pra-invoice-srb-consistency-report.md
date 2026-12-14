# PRA invoice steps made SRB-consistent — completion report (Phase 3)

Date: 9 December 2026 · Scope: PRA **Sales invoices** and **Purchase invoices** wizard steps only.

Base project identity (the state this work starts from):

| Item | Value |
| --- | --- |
| Base archive | `TaxRocket-PRA-merge.zip` (delivered at the end of the PRA merge phase) |
| Base size | 4,349,641 bytes · 1,210 archive entries (1,057 files) · root `TaxRocket/` |
| Base md5 | `5f889ea1c7957d92dfd9f26160e9e5cf` |
| Original upload (kept untouched) | `/home/user/uploads/TaxRocket.txt` · 4,398,456 bytes |
| Patch produced from this work | `TaxRocket-phase3-pra-invoice-srb.patch` |

Rules this work was held to, and how each was honoured:

- **Follow SRB's design, never SRB's tax rules.** Only layout, upload plumbing, button/row/review interaction and file-safety patterns were copied. No SRB rate, CPC, section-73, service-tax or classification logic was introduced anywhere in the PRA path. Verified by `scripts/verify-pra-preparation-workspace.cjs` (it forbids `sales-tax-srb`, `sales-tax-fbr` and `tax-calculation` strings in the PRA workspace component) and by `scripts/verify-pra-invoice-sheet.cjs` (PRA sheet reader is its own module, `lib/sales-tax/pra/invoice-sheet.ts`, not `lib/sales-tax/srb/import-sheet.ts`).
- **No PRA field, evidence, withholding or research guidance removed.** Every invoice workpaper field, the evidence link, the direction-aware review reset and the research pointers are still present; see §1.7.
- **Upload reuses the existing PRA evidence feature.** No new upload route, no new storage format, no new encryption key. `uploadPraPreparationEvidenceAction` and `GET /api/pra-preparation/evidence/[id]` are used unchanged.
- **AI extraction optional, consent-first.** Nothing leaves the machine until the owner ticks the consent checkbox after the file is already saved and encrypted locally.
- **No new feature flag.** `grep` over all Phase 3 product files shows zero `process.env` reads and zero new `*_ENABLED` constants; the only gate is the pre-existing `PRA_PREPARATION_WORKSPACE_ENABLED` in `lib/sales-tax/pra/rollout.ts`, unchanged.
- **No production migration, deployment, portal contact or payment.** Tests ran against isolated local PostgreSQL databases and a local `next start` app only.

---

## 1. Implemented

### 1.1 Product code — 4 changed files, 3 new files

| File | State | Lines | Purpose |
| --- | --- | --- | --- |
| `lib/sales-tax/pra/invoice-sheet.ts` | **new** | 321 | PRA-only Excel/CSV reader: strict 15-column template, shared per-row validation, normalisation warnings, all-or-nothing result, size/row caps, template builder |
| `lib/sales-tax/pra/invoice-extract-map.ts` | **new** | 235 | Maps PRA evidence-extraction field keys onto invoice workpaper fields per direction, with confidence, needs-manual and not-applicable buckets |
| `components/tax/sales-tax/pra/pra-invoice-document.tsx` | **new** | 261 | SRB-style document card: upload → encrypted evidence → optional consent-gated extraction → review/apply → link saved evidence to the invoice form |
| `components/tax/sales-tax/pra/pra-manual-workpapers.tsx` | changed | 145 → 461 (+330 / −25) | Invoice step rewritten on SRB's entry layout: rows table, add form, import card, review interaction; still renders the legacy workpaper checklist when used without `invoiceDirection` |
| `app/actions/sales-tax-pra-workpapers.ts` | changed | 106 → 177 (+69) | New `importPraInvoiceWorkpapersAction`: owner check, draft row lock, all-or-nothing insert, limit fail-closed, review reset, audit with counts only |
| `lib/sales-tax/pra/workpapers.ts` | changed | 88 → 90 (+2) | `PraInvoiceDirection` now has a single home and is re-exported (was duplicated) |
| `components/tax/sales-tax/pra/pra-return-flow.tsx` | changed | 222 → 223 (+2 / −1) | Steps 4 and 5 pass `onEvidenceChange={updateEvidence}` so an uploaded document refreshes the step's evidence list |

`package.json` gained 4 script entries (+4 / −1): `verify:pra-invoice-sheet`, `verify:pra-invoice-upload-ui`, `verify:pra-invoice-import-postgres`, and `verify:pra-preparation` now chains the two non-database ones. **No dependency change**: `exceljs@^4.4.0` was already in `dependencies`, and `package-lock.json` is byte-identical to the base.

### 1.2 What the two invoice steps look like now (SRB patterns mirrored)

Source of the patterns: `components/tax/sales-tax/srb/srb-entries.tsx` (rows table, add form, import card, error focus), `srb-entry-field.tsx` (the labelled field component, imported directly by the PRA step), `srb-invoice-extractor.tsx` (consent + suggestion review interaction).

- **Rows table** — header cells `Other party and invoice` and `Tax shown`; a combined party/invoice cell; `tabular-nums` value and tax columns; ghost `Pencil` / `Trash2` row actions exposed as `Change <number>` and `Remove <number>`; empty state `No purchase invoices recorded yet` (direction-aware).
- **Add form** — `Add a sales invoice` / `Add a purchase invoice` (`Plus`), SRB's `SrbEntryField` with SRB's exact `fieldClass`, `Save sales invoice` / `Save purchase invoice`, plus `Save and add another` and `Cancel` with a discard confirmation when the form is dirty.
- **Validation feedback** — `Complete the required boxes` in a `role="alert"` region with `tabIndex={-1}`, focused and scrolled into view via `requestAnimationFrame`, then focus moved to the first `aria-invalid` control. This is SRB's behaviour, reused verbatim.
- **Amounts are never recalculated** — what the owner types is what is stored and shown (`Rs 1000.00`), because PRA figures come from the PRA portal worksheet, not from a TaxRocket tax engine. SRB's rate/CPC suggestion machinery was deliberately not copied.
- **Deletion** — `window.confirm`, same as SRB.
- **Notice after save** — direction-aware: `Invoice saved. Local checklist review was reset; no tax or filing decision was made.` The legacy workspace (no `invoiceDirection`) still sees the exact original `Workpaper saved. …` string, which older suites assert.
- **Save notice semantics** — every save clears `reviewedAt`, i.e. the local checklist review must be redone. This is the pre-existing PRA safety behaviour, kept.

### 1.3 What was inspected in FBR/SRB before the Excel import decision

- `lib/sales-tax/srb/import-sheet.ts` + `importSrbEntriesAction` (`app/actions/sales-tax-srb.ts:565`): SRB validates rates, CPC codes and section-73 statuses — **tax rules**, so not reusable for PRA.
- `lib/sales-tax/workbook.ts`: FBR-template specific (FBR column names and Annexure shapes) — not reusable for PRA.
- Conclusion: the *plumbing* was reused (hidden `input[accept=".xlsx,.xlsm,.csv"]`, client-side Blob template download, amber warnings plus the first 8 row errors, append-only import, audit) and the *validation* was written PRA-specific in `lib/sales-tax/pra/invoice-sheet.ts`.
- **Portal-upload compatibility was not assumed.** The generated template is TaxRocket's own 15-column sheet; nothing claims the PRA portal accepts it (see §4).

Import behaviour, all asserted by tests:

- Template = every invoice workpaper field except direction. Unrecognised column → `Unrecognised column(s): …`; missing column → `Missing column(s): …`; an `Invoice direction` column → a message telling the owner to remove it because the step imports sales (or purchases) only.
- All-or-nothing: `N row(s) could not be accepted, so nothing was imported`, with `Row N — …` errors. Content outside the template columns raises a row error instead of being silently dropped.
- Note rows (first cell starts with `#` **and** every other cell empty) are skipped and reported: `Skipped template note row(s): …`. The all-others-empty condition was added after review, because a genuine invoice number starting with `#` would otherwise have been discarded — a real data-loss risk.
- Normalisation with one warning per row: `D/M/Y` dates, `Rs`/thousand separators, select labels, control characters stripped.
- Caps: `MAX_PRA_IMPORT_BYTES` 4 MB, `MAX_PRA_IMPORT_ROWS` 500, empty sheet rejected, wrong extension rejected, PDF/JPG/PNG pointed at the upload card, non-ZIP `.xlsx`/`.xlsm` rejected.
- Append-only: `Imported N sales invoice row(s) from <file>` plus `Existing rows were kept; nothing was replaced or deleted.`
- ExcelJS reads `worksheets[0]`, real `Date` cells, rich text and formula cached results (asserted against a real generated `.xlsx`, not a mock).

### 1.4 Document upload, encryption and consent-gated extraction

- Card `Add the invoice document (PDF, JPG or PNG)`, input `aria-label="Choose an invoice PDF or image"`, `Upload as encrypted evidence` disabled until a file is chosen; 4 MB limit message reused from the existing action.
- Upload goes through the **existing** `uploadPraPreparationEvidenceAction`: owner-scoped, AES-encrypted at rest, sha256 de-duplicated per draft, rate limited (30 uploads / 10 min), single-flight, 40 files / 40 MiB per draft, category `SALES` for the sales step and `PURCHASES` for the purchase step. Success copy: `saved encrypted in this draft and linked to this invoice form`.
- Read-back asserted end to end in the browser suite: `GET /api/pra-preparation/evidence/<id>` returns the original bytes while the stored row is ciphertext.
- **Consent:** exactly one checkbox appears *after* a successful upload, gating `Extract visible fields (optional)`; the copy names `Google Gemini` and `external AI service`. Nothing is transmitted before it is ticked. Extraction is the existing evidence-first `extractPraEvidenceFieldsAction(evidenceId)` (it decrypts an already-saved file), not SRB's transient-file extractor.
- **Review before apply:** suggestions land in ticked/unticked buckets; nothing is written to the form until `Apply ticked suggestions`. Fields that already hold a value start **unticked**, and applying one triggers `window.confirm` listing `Label: “old” → “new”`; declining changes nothing. `needsManual` and `notApplicable` buckets stay visible with pointers (e.g. `Withholding workpaper — “Bank verification & evidence” step`, or add it to `Source / review notes` yourself). A direction mismatch is flagged, never auto-corrected. `PURCHASE` maps the seller, not the buyer.
- Reusing an already-saved same-direction evidence file uploads nothing and re-asks consent. Failures (40-file limit, `AI extraction is not configured`) apply nothing and clear the busy state.
- **Link option kept for both paths:** `select[aria-label="Link saved evidence"]` persists `workpaper.evidenceId`, so a manually typed invoice and an uploaded document can be linked to the same record; an imported row can be linked afterwards by opening it.

### 1.5 Server action, locking, limits and audit

`importPraInvoiceWorkpapersAction` mirrors the safety of the existing save action: gate → session/owner check → `SELECT … FOR UPDATE` draft lock → schemaVersion 1/2/3 accepted, 3 written → `reviewedAt` cleared → audit `PRA_INVOICE_WORKPAPERS_IMPORTED` storing **counts and direction only** (no amounts, asserted) → `{commit}` closure. Errors: `CONFLICT` (`This record changed or was removed. Reload before editing.`), `BAD_EVIDENCE`, `NOT_FOUND`, and the 500-workpaper limit (`would exceed the 500-workpaper limit`, `499 already saved`, `Nothing was imported`). Prisma `$transaction` callbacks that *return* an error commit instead of rolling back, so validation happens before any write — a trap that was hit and fixed.

### 1.6 Ownership, encryption and unsaved-data protections

Unchanged and re-verified: owner-scoped actions, encrypted evidence, `beforeunload` + capture-phase link guard + `installPraHistoryGuard` (Navigation API cancel, plus the tested same-URL popstate sentinel fallback for browsers without it), fail-closed review-freshness with row locking and `MAX_OWNER_DRAFT_SCAN = 100`. FBR, SRB and income code paths were not touched: `diff -rq` against the pristine original shows zero changed SRB/FBR product files, and `app/actions/sales-tax-srb.ts` is byte-identical.

### 1.7 PRA functionality preserved (nothing removed)

All 15 invoice fields including PRA-specific ones; evidence link and evidence categories (`SALES`, `PURCHASES`, `WITHHOLDING`, `TAX_PAYMENT`, `REFUND`, `OTHER`); withholding workpapers and their pointer from the invoice step; research guidance; the legacy `/tax/sales-tax/pra` preparation workspace with its checklist and the original `Workpaper saved.` notice; workpaper kinds `INVOICE | WITHHOLDING | PORTAL_EVENT | ANNEXURE_NOTE`; summary codes `MISSING_AMOUNT | POSSIBLE_DUPLICATE | OUTSIDE_PERIOD | INVOICE_TOTAL_DIFFERENCE | UNCLASSIFIED | NO_EVIDENCE | WITHHOLDING_UNCONFIRMED`; the 11-step rail; capital ledger; manual handoff; the amber note `No PRA portal connection, verified tax calculation, return submission or payment is performed.`

---

## 2. Tested

Environment: local `next start` production build, embedded PostgreSQL on `127.0.0.1:55432` with isolated databases (`pra_regression`, `test_sales_tax`, `test_srb`, `mock_test`, `test_srb_browser`), headless Chromium. `npx next build` exit 0 (1 m 40 s, run with the database stopped — building while it runs is OOM-killed in this sandbox). `npx tsc --noEmit --incremental false` exit 0. `npx eslint` exit 0 on every changed file.

### 2.1 New and updated PRA suites

| Script | Kind | Result |
| --- | --- | --- |
| `scripts/verify-pra-invoice-sheet.cjs` (new, 203 lines) | unit + real `.xlsx` | PASS — `PRA invoice sheet reader: strict headers, shared per-row validation, all-or-nothing, normalisation warnings, note/blank row reporting, caps, file-type guards and real xlsx cells passed.` |
| `scripts/verify-pra-invoice-upload-ui.cjs` (new, 228 lines) | jsdom, mocked actions | PASS — `PRA invoice document panel: encrypted evidence upload, consent-gated extraction, review buckets, no silent overwrite, direction handling, reuse and failure paths passed (jsdom/mocked actions).` |
| `scripts/verify-pra-invoice-import-postgres.cjs` (new, 175 lines) | isolated PostgreSQL | PASS — `…ownership, input guards, all-or-nothing sheets, append-only with review reset and audit counts, direction isolation, fail-closed cap and concurrent import serialisation.` |
| `scripts/verify-pra-scoped-invoice-ui.cjs` (rewritten, 38 → 153) | jsdom | PASS |
| `scripts/verify-pra-manual-workpapers.cjs` / `-ui.cjs` | unit / jsdom | PASS (repaired for the new DOM; 4 legacy suites needed selector updates) |
| `scripts/verify-pra-workpapers-postgres.cjs` | isolated PostgreSQL | PASS — `…ownership, link isolation, concurrent revisions/limit, review reset, deletion cascade and audit rollback.` |

### 2.2 PRA browser journeys (real Chromium, production build)

| Journey | Desktop 1280px | Mobile 390px |
| --- | --- | --- |
| `verify-pra-monthly-browser-postgres.cjs` — full wizard: synthetic new + legacy, SRB-style invoice steps, document upload with evidence link, consent-gated extraction, sheet import, encrypted evidence read-back, bank CSV, rail, review reset, reopen, owner isolation, detach, paginated archive | PASS | PASS |
| `verify-pra-history-browser-postgres.cjs` — reject, in-flight, accept, forward, and the no-Navigation-API sentinel fallback | PASS | PASS |
| `verify-pra-browser-postgres.cjs` — legacy preparation workspace | PASS | PASS |
| `verify-pra-staging-disabled` | PASS | n/a |

`verify-pra-monthly-browser-postgres.cjs` needed one real fix during this phase: the PRA evidence action de-duplicates by sha256 per draft, so a byte-identical second upload is refused and the test hung waiting for a filename. It now uses a distinct PDF buffer per file and asserts the read-back round trip.

### 2.3 Full PRA sweep

32 non-browser PRA scripts (everything matching `verify-pra*` except `*browser-postgres` and `staging-disabled`): **32 pass / 0 fail**.

**Final confirmation run.** After the last edit to this documentation and to `package.json` — i.e. against the exact tree the patch reproduces — the whole PRA non-browser sweep (32/0) and all seven browser configurations above (monthly desktop + mobile, history desktop + mobile, legacy workspace desktop + mobile, flag-free staging smoke) were re-run against the production build and all passed. Product code was not touched between the two runs.

### 2.4 FBR / SRB regressions

44 scripts matching `verify-(sales-tax|srb|multiple)` against `test_sales_tax`: first run **42 pass / 2 fail**; both failures were environmental and both pass once the environment is correct:

- `verify-srb-business-selection-postgres.cjs` requires `DATABASE_URL` with pathname exactly `mock_test` → PASS with that database.
- `verify-srb-browser-local.cjs` requires the app on `http://127.0.0.1:3000` with `NEXTAUTH_SECRET=local-synthetic-test-secret-only`, a freshly migrated database, `SRB_STATUS_EVIDENCE_ENABLED=true` (the SRB rollout gate in `lib/sales-tax/srb/rollout.ts` **fails closed when `NODE_ENV=production`**, so the `Evidence file` input is not rendered at all), and `SRB_EVIDENCE_ACTIVE_VERSION` / `SRB_EVIDENCE_KEY_V1` / `SRB_EVIDENCE_KEY_V2` for evidence encryption → PASS: `SRB local Chromium and PostgreSQL checks passed: desktop/mobile error focus, repeat scroll, upload, manual link and persistence. No portal accessed.`
- `verify-srb-phase7-connect.cjs` → PASS.

So: **44 / 44 with the documented environment**. No SRB or FBR product file was modified.

### 2.5 Income-flow UI journeys (`scripts/ui/*`)

Run against the same local app (`UI_BASE_URL=http://127.0.0.1:3000`):

| Script | Result |
| --- | --- |
| `verify-ui-01-auth.cjs` | PASS |
| `verify-ui-02-wizard-setup.cjs` | PASS |
| `verify-ui-03-calculation.cjs` | PASS |
| `verify-ui-04-security.cjs` | FAIL — pre-existing stale assertion (`All twenty-four action files were inspected`, expected 24, got 34) |
| `verify-ui-05-business-profit.cjs` | FAIL — pre-existing (60 s locator timeout) |
| `verify-ui-06-bank-panel.cjs` | FAIL — pre-existing (`all 40 rows offer a manual category button`, expected 40, got 0) |
| `verify-ui-07-review-label.cjs` | FAIL — pre-existing (tax breakdown / income-type naming / filing packet step assertions) |

All four failures are the same ones recorded in the PRA merge report and reproduce on the untouched original tree; none involve PRA, SRB or sales-tax code.

---

## 3. Failed, pre-existing, and blocked — stated plainly

### 3.1 Pre-existing failures reproduced on the pristine original

Reproduced today on `/tmp/pristine/TaxRocket` (extracted from the original upload, no Phase 2 or Phase 3 code, sharing only `node_modules`):

| Script | Pristine result |
| --- | --- |
| `verify-fbr-contracts.cjs` | FAIL — 11 subtests, identical failures on pristine |
| `verify-fbr-pause-ui.cjs` | FAIL — subtest 7 (`electron main reports live FBR portal status truthfully…`), identical on pristine |
| `verify-ui-04/05/06/07` | FAIL — as in §2.5 |
| `verify-tax-breakdown-surfacing`, `verify-iris-navigation`, `verify-bank-iban`, `verify-property-capture`, `verify-services-ui-phase4`, `verify-services-withholding-prefill`, `verify-services-phase5`, `verify-dividend-autofill-dom` (needs `IRIS_DUMP`) | FAIL — recorded as pre-existing during the PRA merge phase, unchanged |

Full attribution log: `taxrocket_analysis/pristine-baseline.log` (Phase 3 section appended).

### 3.2 Blocked — could not be run at all

- **Real Firefox and Safari.** Not installed in this environment and no browser download was possible. The no-Navigation-API fallback was therefore verified in jsdom and in real Chromium with `window.navigation` deleted, at 1280px and 390px — not in a genuine Firefox/Safari engine.
- **Physical mobile device.** Mobile coverage is headless Chromium at 390×844 with touch emulation only.
- **Mobile mode for `scripts/ui/*`.** The income-flow harness hard-codes desktop viewports (`_harness.cjs` 1440×1000; `verify-ui-06` asserts 1280×720) and exposes no mobile switch, so those journeys cannot be run at a phone width without rewriting the harness — out of scope here.
- **`check-oauth-callback.cjs`.** Requires `GOOGLE_CLIENT_ID` and live Google OAuth credentials: `GOOGLE_CLIENT_ID is empty. Set it in .env, then run this again.` No external account or credential was used.
- **Real PRA portal, real FBR/SRB portals, real Gemini key end-to-end.** Extraction was tested against the configured-path failure message and the mocked/consent flows; no owner file was sent to an external service during testing beyond the configured synthetic path, and no portal was contacted.

### 3.3 Defects found and fixed during this phase (not left as warnings)

1. **Note-row rule could delete a real invoice** — an invoice number beginning with `#` was treated as a template note. Fixed to require *all* other cells empty.
2. **Content outside the template columns was silently discarded** — now produces a row error, so the import fails closed instead of losing data.
3. **Union narrowing** — `tsconfig.json` has `strict: false`, so `if (!union.ok)` does not narrow; the repo idiom `if (x.ok === false)` is used throughout the new code.
4. **Legacy notice string** — hard-coding `Invoice saved.` broke `verify-pra-browser-postgres`; the notice is now direction-aware and the legacy workspace keeps its exact original text.

---

## 4. Pending / not done

- **PRA portal Excel compatibility is unverified.** The template is TaxRocket's own 15-column sheet for internal bulk entry. Whether the PRA portal accepts any spreadsheet, and in what shape, was not tested and is not claimed.
- **No PRA tax calculation, return submission, portal automation or payment** — by design and by instruction. Filing remains manual on the PRA portal.
- **Extraction needs a configured provider.** Without `GEMINI_API_KEY` the action returns `AI extraction is not configured`, nothing is applied and the busy state clears.
- **Caps are fail-closed with no recovery UX:** 4 MB per file, 500 rows per import, 500 workpapers per draft, 40 evidence files / 40 MiB per draft, and (from the merge phase) review-candidate discovery stops at 100 overlapping owner drafts.
- **Import is append-only by design** — there is deliberately no "replace all rows" mode, so a mistaken import must be undone row by row.
- **Offset-based pagination** in the archive remains (pre-existing).
- **FBR/SRB still have no browser-Back guard** for unsaved in-wizard typing (pre-existing, deliberately untouched).
- Real-browser matrix (Firefox, Safari, physical phones) and the four stale income-flow UI suites remain outstanding work outside this phase.

---

## 5. Applying the patch

`TaxRocket-phase3-pra-invoice-srb.patch` — unified diff, 19 files, prefixes `a/…` → `b/…` **relative to the project root** (`TaxRocket/`), produced with `diff -ruN` between the base archive above and this tree. It contains **only** changed and new source, test, documentation and `package.json` files. Excluded: secrets and `.env*`, `uploads/`, `logs/`, `node_modules/`, `.next/`, `*.db`, `tsconfig.tsbuildinfo`, `.git/`. No binary files, no new dependency, no schema migration.

Validated before delivery: `patch -p1 --dry-run` clean, `git apply --check -p1` clean, and applying it to a fresh extraction of the base archive reproduces this tree byte-for-byte (`diff -rq` reports no differences).

```bash
# 1. Start from the delivered base archive
md5sum TaxRocket-PRA-merge.zip          # expect 5f889ea1c7957d92dfd9f26160e9e5cf
unzip -q TaxRocket-PRA-merge.zip        # creates ./TaxRocket

# 2. Dry-run, then apply
cd TaxRocket
patch -p1 --dry-run < ../TaxRocket-phase3-pra-invoice-srb.patch
patch -p1            < ../TaxRocket-phase3-pra-invoice-srb.patch

# 3. Install (unchanged lockfile), build, verify
npm ci
npx tsc --noEmit --incremental false
npm run build
npm run verify:pra-preparation          # workspace + invoice sheet + upload UI
PRA_TEST_DATABASE_URL=postgresql://user:pass@host:5432/pra_isolated \
  npm run verify:pra-invoice-import-postgres
```

The PostgreSQL suites need an **isolated** database they own: they migrate it, create synthetic owners and delete what they create. Never point them at a production or shared database.
