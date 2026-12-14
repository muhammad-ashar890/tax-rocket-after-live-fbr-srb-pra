# Business Sales — Deep Analysis

**Scope chosen:** both (1) income-tax business sales / profit / IRIS routing and (2) sales-tax business workflows (FBR goods + SRB services).  
**Review date:** 2026-12-05  
**Method:** static source review of tax calculations, packet construction, sales-tax actions, invoice processing, approval fingerprints and selected UI/server paths. No source changes were made.

## Executive summary

These are two related but separate product flows:

- **Income-tax business profit:** TY2026 / Myself business sales and annual books feed a business-profit estimate, business schedules, and then an IRIS field map. The code deliberately requires Business Books and a positive sales figure, asks whether figures exclude indirect tax, and includes significant safeguards for depreciation, asset sales, expenses/add-backs, brought-forward losses and Section 113 minimum tax.
- **Sales tax:** Separate data model for each business/STRN and monthly FBR goods or SRB services return. FBR workbooks/manual invoices run through a rule-based estimate; SRB stores typed/imported service entries and uses a separate worksheet. Approval is explicitly not the same as portal filing. PRA/KPRA/BRA are disabled in the authority catalog.

The clearest high-impact correctness issue is in **FBR sales-tax approval invalidation**: the fingerprint omits actual invoice rows. A changed invoice can leave approval marked current if the summary totals, result lines and problem-code positions remain the same. The SRB fingerprint, by contrast, hashes the actual sales and purchase entries. Other material risks include a dead guard that silently assigns a missing-business selection to the user's first business, and allowing a business STRN edit to rewrite the identity used by historical returns.

This is a static review, not a tax-law opinion or live-portal validation. Several rule modules themselves mark SRB calculations provisional pending live e-SRB confirmation.

## Severity-ranked findings

### P1 — FBR sales-tax approval fingerprint can miss invoice-level changes

**Evidence:** `lib/sales-tax/estimate.ts:139–161`; its input `files` is built in `app/actions/sales-tax.ts:724–761` from summaries at `652–685`. The fingerprint includes period, normalized registration number, figures, filename/count/value/tax summaries, aggregate result lines/balance, and problem codes/row/sheet. It does **not** include the parsed sales/purchase grids or invoice row contents. FBR approval packets also preserve summary files rather than invoice lines (`lib/sales-tax/estimate.ts:110–133, 168–215`).

**Example:** An otherwise valid invoice buyer ID, date, document number, or two invoice allocations can change while invoice count and total sales/tax stay identical, and no validation problem changes. The fingerprint can remain identical, leaving the approval status `current` even though the user-approved source rows differ. This matters most if the approved state gates later FBR job/portal preparation.

**Contrast:** SRB includes full `sales` and `purchases` arrays in its fingerprint (`lib/sales-tax/srb/estimate.ts:60–90`) and stores those rows in its approval packet (`97–139`).

**Fix:** Hash a canonical normalized representation of every parsed invoice row (or raw grid hash) in the FBR fingerprint and store it in the packet. Include importer/config versions that affect interpretation. Add regression tests that mutate invoice identity/row content without changing totals and assert the approval becomes stale. Preserve stable ordering/normalization so identical data remains stable.

### P2 — Starting a month without `businessId` silently chooses the first business

**Evidence:** `app/actions/sales-tax.ts:396–431`. The action comment says `businessId` is optional only when the user has one business. However, it initializes `profile = businesses[0]`; the intended multi-business rejection is in `else if (false)` (`426–430`), so it can never execute. The UI normally sends `businessId` (`components/tax/sales-tax/sales-tax-wizard.tsx`, around the `startSalesTaxMonthAction` call); the server action itself remains callable without it.

**Impact:** An API/client regression or direct server-action call omitting the ID can attach a return to the wrong STRN/business without asking. This is not cross-user access, but it is an avoidable tax-period attribution error.

**Fix:** When `businessId` is absent, allow only `businesses.length === 1`; otherwise return the existing “Choose which business…” error. Add a behavioral server-action test for 0, 1, and multiple businesses. The current business test appears to check for the error string but would not catch the `false` guard unless it tests actual behavior.

### P2 — STRN/business profile edits can change identity for historical filings

**Evidence:** `saveSalesTaxProfileAction` accepts any validated `registrationNo` for an existing `businessId` and updates the profile at `app/actions/sales-tax.ts:287–338`. Monthly filings reference that business record, and many review/action paths load its current registration number for invoice checks and estimates. Updating the STRN therefore changes the context used by old returns; the FBR fingerprint will often become stale, but already user-reported/filed months are not versioned with an immutable business identity snapshot.

**Impact:** A correction or re-registration can make historical periods appear to belong to a different registration. Old invoice validation, annual rollups, and re-opened submissions may use the new STRN. The issue is a data-history integrity concern; no cross-user leak was identified.

**Fix:** Make STRN immutable after any filing exists, or introduce effective-dated registration identities and pin each filing/approval/submission to the identity at creation/approval. If business transfer/merger is supported, require explicit audited migration. Test old filed and draft months after profile identity changes.

### P2 — No visible annual reconciliation between income-tax business sales and monthly sales-tax returns

**Evidence:** Income-tax annual figures are read from approved Business Books (`lib/tax/business-books-figures.ts:1–18`; business intake/packet paths include `app/actions/business-intake.ts` and `lib/tax/business-filing.ts`). The separate sales-tax module explicitly uses its own tables and “never touches FilingDraft” (`app/actions/sales-tax.ts` comment near the top). I found no path in the reviewed business-income packet that reconciles annual book sales to monthly FBR/SRB approved sales returns.

**Impact:** The product can accept a Business Books annual sales amount that differs from monthly sales-tax turnover, with no cross-flow warning. This may be intentional because taxable scope, tax bases, timing, exempt/zero-rated supplies, and registration coverage differ; therefore mismatch is not automatically an error. The gap is absence of a reconciliation/explanation, not proof that figures should be equal.

**Fix:** Add an optional annual reconciliation showing book turnover vs monthly sales-tax return totals by authority/period, with explicit adjustment categories and a clear “not necessarily equal” explanation. Never silently overwrite either tax base. Record user-reviewed differences and block only where evidence/rules warrant.

### P2 — FBR STRN validation is format-level, not a registry/identity verification

**Evidence:** `lib/sales-tax/profile.ts` accepts 7–15 digits after stripping dashes/spaces and checks enabled authorities; it does not validate against an authoritative registry. This is reasonable as input validation but does not establish that the STRN belongs to the user or that its FBR registration type matches the business profile.

**Impact:** User typos and wrong/expired registration IDs may progress until invoice checks or portal review. No automatic government registry verification was found in this scope.

**Fix:** Keep the current syntax check but label it as format-only. If a trusted registry/API is available, add verified status + verification date/source; do not imply verification from formatting. Add a profile confirmation step against official registration evidence.

### P2 — Tax outcomes rely on a legal/rule catalog with explicit unsupported areas

**Evidence:** Income-tax business route is hard-scoped to TY2026 / Myself (`lib/tax/business-filing.ts:300–304`), relies on `business-profit.ts`, `minimum-tax-113.ts`, depreciation and loss rules, and rejects unsupported/ambiguous cases in several places. FBR sales-tax rule catalogs are date-keyed. SRB `compute.ts:17–19` explicitly says several SST-03 rows remain provisional until checked against a live e-SRB summary. These modules cite legal amendments through 31-Jul-2025 in comments, while this review date is Dec 2026.

**Impact:** This is a maintenance/assurance risk, not proof that a rate is wrong. Tax law, notifications, portal form layouts and effective dates can change after the code's stated legal research date. A calculation may be internally consistent but still stale.

**Fix:** Maintain an explicit law/notification source date and review owner for each active rule bundle; require a legal-content review before extending a period; add date-boundary tests and a “rule version/as-of” display in every estimate/approval. Keep SRB provisional flags prominent until live behavior is verified.

### P3 — Sales-tax duplicate profile race for differently formatted registration numbers

**Evidence:** `saveSalesTaxProfileAction` searches existing records by normalized digits (`app/actions/sales-tax.ts:307–334`) and then performs a separate create. Database uniqueness is on the stored registration string per user (the several-business migration/test references `userId_registrationNo`), not necessarily on normalized digits.

**Impact:** Two concurrent requests using `1234567` and `123-4567` can both observe no match and create duplicate profiles if the DB key is raw-string-based. A sequential save catches the duplicate in application logic; this is a concurrency edge case.

**Fix:** Store a canonical digits-only registration key with a unique `(userId, normalizedRegistrationNo)` database constraint, or transact/lock around normalized-match/create. Add a concurrent registration-format test.

## Workflow assessment

### Income-tax business sales and profit

- Annual Sales plus other business revenue form turnover in the business-profit engine (`lib/tax/business-profit.ts:187–214`). Profit then subtracts cost of sales and operating expenses; book depreciation is added back and tax depreciation comes from the asset schedule. It adjusts business asset disposal gain/loss and brought-forward losses.
- The code requires a positive annual sales amount (`lib/tax/business-filing.ts:318–336`) and business books/identity/balance-sheet checks before packet creation. Business sales are meant to exclude sales tax/FED; intake reports a missing confirmation (`app/actions/business-intake.ts` around `businessSalesExcludeIndirectTax` checks).
- Section 113 threshold/category logic is wired in the tax-calculation action (`app/actions/tax-calculation.ts:915–974`). It blocks an unanswered earlier-year question and unsupported cotton-ginner route; it labels the selected category as a user choice, not inferred legal eligibility.
- Business books are read-only for annual aggregate figures after mapping (`lib/tax/business-books-figures.ts`); the comment says normal wizard save restores values from books rather than trusting client-submitted stale values.
- Business asset sales have specific duplicate-accounting handling and IRIS mapping, but rely on taxpayer answers for how book gain/loss appears in business totals (`lib/tax/business-asset-sales.ts`; `lib/tax/business-filing.ts:733+`). Those inputs should remain a visible human-review item.
- Weak point: no direct link tying annual Business Books sales to the independently prepared monthly FBR/SRB return totals.

### Sales-tax business workflows

- Business profiles can be multiple and periods are unique per business/authority/month; start-month creation handles uniqueness races by finding the concurrent winner (`app/actions/sales-tax.ts:456+`).
- Server actions generally scope filing reads by the signed-in user's `userId`; FBR invoice uploads are draft-only, `.xlsx/.xlsm`, capped at 8 MiB, and workbook parsing also caps at 20,000 rows (`app/actions/sales-tax.ts:871–929`; `lib/sales-tax/workbook.ts:14–16`).
- Manual FBR invoices go through the same validation/analysis as workbook rows (`lib/sales-tax/manual-invoices.ts`); concurrent edits lock the filing row (`app/actions/sales-tax.ts:1216–1261`).
- FBR estimate labels itself an estimate and notes that IRIS is final (`lib/sales-tax/compute-return.ts`); “approve” recomputes server-side and explicitly does not submit to FBR (`app/actions/sales-tax.ts:1494–1579`).
- SRB has separate typed/imported lines, rate/CPC validation and an approval fingerprint covering complete line arrays. User-reported submission state explicitly says `portalVerified: false` (`app/actions/sales-tax-srb.ts:723–807`).
- Other provinces are currently disabled, rather than partially enabled (`lib/sales-tax/profile.ts`).

## Positive controls observed

- Separate income-tax and sales-tax data models reduce accidental cross-flow writes.
- User-owned filing lookups are used across many action paths; draft status is checked before edits.
- Sales-tax inputs use integer paisa and shared validation pipelines for manual and workbook invoices.
- FBR estimates are not represented as portal-verified; SRB submission/payment metadata is explicitly user-reported.
- SRB approval uses row-level fingerprinting; it is a useful pattern to copy into FBR.
- Business books are reviewed/mapped before they feed the annual business profit packet; expense/add-back/loss/depreciation details have numerous reconcile-or-stop checks.

## Validation and limits

- Attempted `verify-business-profit`, `verify-sales-tax-businesses`, `verify-sales-tax-return`, and `verify-sales-tax-rules`.
- The tests could not run in this workspace: the first and several sales-tax suites require missing `typescript`; the business-profile suite requires missing `exceljs`. No test result should be treated as passing.
- No TypeScript build, full `verify:all`, database-backed action test, FBR/SRB live portal session, or legal-content verification was performed.
- No source code was changed.

## Recommended order

1. Fix and behavior-test the FBR approval fingerprint first; verify every later FBR job consumes only a current approval.
2. Replace the dead multi-business guard and test no-ID calls server-side.
3. Preserve historical STRN identity per filing; add immutability/versioning.
4. Provide optional annual book-sales vs monthly sales-tax reconciliation with explainable adjustments.
5. Add legal rule provenance/review-date controls, prioritizing the explicitly provisional SRB calculations.
6. Normalize registration numbers at the database uniqueness layer and test concurrent saves.
