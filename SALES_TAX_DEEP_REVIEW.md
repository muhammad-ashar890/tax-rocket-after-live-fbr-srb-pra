# Sales Tax Deep Review — FBR Goods, SRB Services, and PRA Preparation

**Review type:** Static source-code review  
**Scope:** FBR goods and SRB services return workflows; PRA preparation-only workspace; profiles/setup, invoice inputs/calculations where implemented, validation, bank evidence, approvals/staleness, due dates, exports, portal maps/readiness, and submission/payment records. **Agent data-passing/handoff is excluded from the completeness claim** (some FBR/SRB paths were inspected earlier, but not traced end to end).  
**Review date:** 2026-12-05  
**Code changed:** No  
**Tests/live portals:** No tests completed successfully; no FBR IRIS, SRB e-SRB, or PRA portal was accessed or used.

## Executive summary

The highest-priority issue is a stale-approval control gap in the FBR flow: the approval fingerprint hashes aggregate file summaries and return lines, but not the underlying invoice rows. A same-total/same-count invoice edit can therefore preserve the fingerprint and leave an approval—and queued-agent check—looking current even when invoice details changed. SRB does include full entry arrays in its fingerprint, so the two authorities differ materially here.

Other actionable risks are: FBR readiness permits some warning-only further-tax discrepancies to proceed; an omitted business ID in the FBR month-start action silently selects the first profile; SRB Section 73 review can be satisfied by a manually entered payment reference without independently establishing evidence; and the FBR “mark submitted” path records a submitted status without a required reference/evidence mode. PRA is materially different: the repository currently exposes a local preparation workbench, while its own rollout flags disable PRA tax rules, return calculations, portal submission, and payment. This review therefore assesses PRA preparation controls, not a working PRA tax-return engine. These are source-code findings, not claims that a particular filing was misfiled or that a portal accepted/rejected anything.

## Severity-ranked findings

### 1. High — FBR approval fingerprint can miss invoice-row edits

**Evidence:** `app/actions/sales-tax.ts:724–761` makes each file summary from file name, invoice count, aggregate value, and aggregate tax, then fingerprints that plus figures and the computed return. `lib/sales-tax/estimate.ts:139–161` hashes those values, calculated line totals/balance, and problem codes/row positions—not invoice content. The FBR server loader reconstructs the live grids but feeds only summaries/results to the fingerprint (`lib/sales-tax/fbr-server-loader.ts:105–163`). The job context route compares the queued fingerprint against the newly loaded fingerprint (`app/api/local-agent/jobs/[jobId]/context/route.ts:259–270`).

**Impact:** An invoice replacement/edit that preserves file summary and return totals (for example, changing a supplier, invoice number, or date without changing totals or validation outcome) may leave `approval.current` true and pass the queued-job freshness check. That weakens the “approve the current return” and stale-job guardrails.

**Contrast:** `lib/sales-tax/srb/estimate.ts:60–90` includes full sales and purchase arrays, not only aggregates.

**Action:** Include a canonical digest of normalized source rows (uploaded and manual) in the FBR fingerprint. Canonicalize field order/amounts, retain the digest in the approval packet, and verify it in every readiness/job handoff path. Add regression tests that alter just party ID, date, document number, and one same-total row substitution; approval must become stale and an already queued job must be rejected.

**Confidence:** High (directly visible in fingerprint inputs and their consumers); exploitability depends on an edit preserving all currently fingerprinted outputs.

### 2. Moderate-high — FBR further-tax discrepancies are warning-only while readiness can proceed

**Evidence:** `lib/sales-tax/invoice-checks.ts:490–517` emits `row_further_tax_missing` / `row_further_tax_mismatch` when expected further tax for qualifying unregistered-buyer rows is absent or differs. Their definitions are warnings (`lib/sales-tax/problems.ts:184–194`). FBR readiness blocks on `canEstimate`, approval currency, and authority—not on warning presence (`lib/sales-tax/fbr-portal-map.ts:386–395`); the assisted-job queue uses that readiness (`app/actions/sales-tax-fbr.ts:385–410`).

**Impact:** A return with a flagged further-tax undercharge can still be approved and prepared for assisted filing without an explicit resolution/acknowledgement gate. The code does provide a visible warning, so this is a control-strength issue rather than proof the amount is legally due in every flagged case; exemptions and the correctness of the rule inputs have not been independently validated here.

**Action:** For warnings that indicate a calculated tax shortfall, either block approval/portal preparation until the user records a reason/exemption, or require an explicit per-warning sign-off. Preserve the reason in the approved packet/audit trail. Add a test showing a missing further-tax case cannot silently pass the filing-readiness gate.

**Confidence:** High about the warning/readiness path; the legal correctness and scope of each rule require current FBR-law review.

### 3. Moderate — Missing FBR business ID silently defaults to the first profile

**Evidence:** `startSalesTaxMonthAction` initializes `profile = businesses[0]`; when no `businessId` is supplied, the “choose which business” rejection is guarded by `else if (false)` (`app/actions/sales-tax.ts:396–431`). A provided ID is correctly checked against the user’s profiles, but the omitted-ID multi-profile case is not rejected.

**Impact:** A caller that omits the ID can create/open a filing against the wrong business profile, especially for a user with multiple STRNs. The UI may normally send the ID; this review did not execute all UI callers.

**Action:** Restore the missing-ID guard when `businesses.length > 1`; require a valid ID for multiple profiles and test the server action directly for zero, one, multiple, invalid, and valid selections.

**Confidence:** High for the server-action behavior; real-world exposure depends on callers.

### 4. Moderate — SRB Section 73 review can be suppressed by an unverified typed payment reference

**Evidence:** In `lib/sales-tax/srb/checks.ts:236–256`, a registered purchase with creditable input tax gets the no-payment-reference review problem only when `entry.paymentRef` is absent. When present, the code checks its entered date for lateness, but does not require a matched statement transaction or attached evidence in this check. Payment reference data is accepted as ordinary purchase-entry fields (`lib/sales-tax/srb/entries.ts:425–449`). Separate bank-intelligence and evidence actions exist, but the invoice check does not consume their verified state.

**Impact:** A manually typed mode/reference/date can remove the “payment evidence missing” warning without a corroborating bank record. This can make a payment-evidence review look resolved when it is only self-reported. The code’s own comment correctly says invoice-only data cannot establish payment evidence; the check currently uses reference presence as a proxy for that missing-evidence question.

**Action:** Distinguish “reference recorded” from “bank evidence matched/reviewed”; keep a warning until evidence is linked or an authorized reviewer records an exception. Do not let an unverified reference alone satisfy a compliance/evidence gate. Add tests for reference-only, linked bank payment, partial payment, late payment, and documented exception cases.

**Confidence:** High about the distinction in code; no legal conclusion about the exact evidence standard is made here.

### 5. Moderate — FBR submitted status is not explicitly distinguished from user-reported filing

**Evidence:** `markSalesTaxReturnFiledAction` sets `status: "SUBMITTED"`, `filedAt`, and an optional trimmed reference after readiness checks (`app/actions/sales-tax-fbr.ts:725–797`). A reference is not required, and the audit event stores the packet fingerprint but no `userReported` / `portalVerified` marker. Separately, the desktop driver’s own final check only returns `submitted: true` when a visible submission banner is detected (`tr-filing-agent/iris-sales-tax-driver.js:525–557`).

**Impact:** The database status/audit history can represent a manual assertion and a portal-confirmed submission with the same status semantics. This can mislead later operators/reconciliation if the manual action is used without a portal reference or acknowledgement. The desktop path has a stronger screen check, but this source review did not verify how every UI or agent result is ultimately recorded.

**Action:** Use an explicit evidence mode such as `USER_REPORTED` vs `PORTAL_CONFIRMED`; capture acknowledgement/reference where available; avoid marking an unverified manual report as the same state as a confirmed submission. Add audit/UI tests that ensure the displayed status preserves this distinction.

**Confidence:** High for the action’s stored fields; downstream presentation and agent-to-record wiring were not fully exercised.

### 6. Low-moderate — Editing an existing profile changes the identity used by historical filings

**Evidence:** `saveSalesTaxProfileAction` updates an existing profile’s business name, registration number, and authorities in place (`app/actions/sales-tax.ts:287–338`). FBR/SRB filing contexts load the current related profile and use that registration number for calculations, portal maps, and exports (for example, `lib/sales-tax/fbr-server-loader.ts:100–104`; `lib/sales-tax/srb/server-loader.ts:100–123, 259–274`). FBR’s fingerprint includes the current registration number, so a change should stale the old approval; however, the filing does not appear to pin an immutable profile/registration snapshot in the reviewed context path.

**Impact:** A legitimate registration-number correction or profile edit can change how older filing records are represented and exported. Staleness helps prevent silent reuse of an old approval, but it does not itself preserve the historical identity or require an explicit correction workflow.

**Action:** Store a filing-time business/registration snapshot (and effective date/history), display a clear historical identity, and require an explicit correction/reapproval decision when profile identity changes. Test past and current returns across a STRN change.

**Confidence:** Moderate; schema and all historical read paths were not exhaustively traced.

## PRA preparation workspace findings

### Product boundary — PRA return calculation and filing are intentionally unavailable

**Evidence:** `lib/sales-tax/pra/rollout.ts:4–15` states the workspace is local and non-filing, with `PRA_TAX_RULES_ENABLED`, `PRA_RETURN_CALCULATION_ENABLED`, `PRA_PORTAL_SUBMISSION_ENABLED`, and `PRA_PAYMENT_ENABLED` all `false`. The notice expressly says there is no tax calculation, eligibility decision, deadline validation, return filing, or payment. PRA is also marked disabled in the sales-tax authority profile and the PRA verification script asserts that it must remain unavailable in the return engine (`lib/sales-tax/profile.ts`, `scripts/verify-pra-preparation-workspace.cjs:81–86`).

**Assessment:** This is a deliberate safety boundary, not a defect. It means there is no PRA services tax calculator, tax-rule engine, deadline checker, return export, payment workflow, or portal filing flow to assess in this repository’s current PRA implementation. Do not treat a PRA preparation draft or “reviewed” timestamp as a tax estimate or filed return. The UI makes this distinction explicit (`components/tax/sales-tax/pra/pra-preparation-workspace.tsx:601–625`).

**Action before enabling a PRA filing product:** Build and independently validate PRA-specific rates, exemptions, withholding, place-of-supply, return lines, periods/due dates, portal map, exports, payment and submission evidence against current PRA sources; require tax-expert sign-off and tests before enabling any rollout flag.

### Low-moderate — PRA preparation can create 100 drafts but only lists the latest 25

**Evidence:** The server allows up to 100 drafts per user (`app/actions/sales-tax-pra-preparation.ts:40`, `329–330`) but `getPraPreparationDraftsAction` fetches only 25 most recently updated drafts (`:201–226`). The workspace selector is populated from that returned list (`components/tax/sales-tax/pra/pra-preparation-workspace.tsx:633–649`).

**Impact:** Once a user has more than 25 drafts, older drafts are not discoverable through the workspace’s normal selector even though they remain saved and count toward the 100-draft cap. This is an access/discoverability issue, not evidence of data loss.

**Action:** Add pagination/search or align the creation cap with the number of drafts the UI can retrieve. Test reopening the oldest draft after creating more than 25.

### Low — PRA CSV import keeps a digest and parsed rows, not the original statement file

**Evidence:** Import stores the sanitized filename, SHA-256, row count and warnings, then persists parsed transaction text (`app/actions/sales-tax-pra-preparation.ts:383–427`). The schema has no source-file bytes/object field for `PraPreparationBankStatement` (`prisma/schema.prisma:824–843`). Evidence attachments are separately encrypted and downloadable, but the imported CSV itself is not.

**Impact:** A reviewer can inspect parsed rows and the digest, but cannot retrieve the exact source CSV from the workspace to reproduce the parse or compare a row with the original. Privacy-by-minimization may be intentional; the current UI should make retention behavior clear.

**Action:** Either state clearly that the original CSV is not retained and instruct users to keep it, or retain it encrypted under a documented retention policy. Preserve the existing digest and parsed-row review controls.

### PRA controls observed

- The setup only asks for business name, registration number, optional branch/service description, and a working date range. The UI explicitly says these values are not verified against PRA and do not choose a rate or deadline (`components/tax/sales-tax/pra/pra-preparation-workspace.tsx:683–697`).
- CSV intake is bounded (2 MiB and 5,000 transactions), validates UTF-8/CSV structure, requires date/description plus debit or credit columns, preserves amounts as text, and labels all imported rows `UNREVIEWED` (`lib/sales-tax/pra/local-bank-csv.ts:2–6, 35–38, 116–225`; `app/actions/sales-tax-pra-preparation.ts:359–427`). It intentionally does not total/import tax amounts or infer tax treatment.
- Bank row classifications are explicitly user labels, not inferred legal conclusions (`lib/sales-tax/pra/local-bank-csv.ts:8–17`). Evidence upload is constrained to PDF/JPG/PNG, file signatures are checked, encryption fails closed without configured keys, and per-file/per-draft caps are enforced (`app/actions/sales-tax-pra-preparation.ts:40–48, 506–580`).
- Evidence uses AES-256-GCM with random nonce and binding metadata as authenticated additional data; download checks ownership, decrypts, verifies SHA-256, and uses private/no-store plus `nosniff` headers (`lib/sales-tax/pra/evidence-crypto.ts:17–92`; `app/api/pra-preparation/evidence/[id]/route.ts:21–87`).
- Mutations are owner-scoped and generally lock the parent draft, reset the local reviewed timestamp on changes, and record audit events. The review marker itself is clearly described as local preparation only.

## What appears well controlled in the reviewed code

- **FBR calculations and validation:** Money is represented in paisa, many adjustment inputs require safe nonnegative integers, rule lookup can refuse unsupported rule dates, invoice checks cover period/template/duplicate/party/rate/tax issues, and unsupported structures can refuse an estimate rather than guess (`lib/sales-tax/compute-return.ts`, `lib/sales-tax/invoice-checks.ts`).
- **Import bounds:** Invoice workbook processing has row/file-size limits (including the previously inspected 8 MiB and 20,000-row caps); some supplementary FBR schedules have explicit 200-row caps (`lib/sales-tax/workbook.ts`, `lib/sales-tax/figures.ts`).
- **FBR approval action:** The server recomputes the estimate before writing its approval packet and explicitly says approval does not submit to FBR (`app/actions/sales-tax.ts:1494–1579`).
- **SRB approval freshness:** SRB fingerprint includes full sale/purchase entries and due-date profile fields (`lib/sales-tax/srb/estimate.ts:60–90`).
- **SRB provisional status:** SRB computation labels its result an estimate and `payableUnconfirmed: true`; import-tax and other provisional treatment is called out in output (`lib/sales-tax/srb/compute.ts:119–127, 177–186`).
- **SRB reporting semantics:** Submission/payment records explicitly identify user-reported metadata and `portalVerified: false` (`app/actions/sales-tax-srb.ts:775–805`).
- **Agent handoff:** The FBR job context is owner-scoped, checks return readiness and queued fingerprint freshness, and the desktop driver has human pause gates; its documented flow avoids claiming submission absent a portal confirmation (`app/api/local-agent/jobs/[jobId]/context/route.ts:221–299`; `tr-filing-agent/iris-sales-tax-driver.js`).
- **Bank review safeguards:** FBR statement uploads have a 10 MiB limit, file-signature checks and draft-only mutation; parsed transactions begin unreviewed (`app/actions/sales-tax-bank.ts:601–660, 769–803`). SRB allocations use business/filing locks, cap amounts against debit and invoice gross, and snapshot the linked invoice (`app/actions/sales-tax-srb-bank.ts:359–415`). These are useful controls, but they do not eliminate the finding above about typed references being treated like evidence in the SRB invoice check.

## Coverage notes and verification limits

- **Business profiles/setup:** Reviewed FBR profile save and month selection, and PRA’s isolated preparation-draft setup. The multi-profile omitted-ID guard is the concrete FBR finding. PRA setup is self-entered and explicitly unverified; it is not connected to the FBR/SRB return profile model.
- **FBR goods calculations:** Reviewed calculation entry points, invoice checks, figures validation, approval construction, portal readiness, and selected portal-map lines. This is not a tax-law opinion; rates, notifications, exemptions, and effective-date tables were not independently checked against current FBR circulars/SROs.
- **SRB services calculations:** Reviewed return computation, entry validation, invoice checks, due-date-profile context, and approval fingerprint. Several sections are explicitly provisional. No independent validation of Sindh statutes/rules or e-SRB portal behavior was performed.
- **Bank evidence:** Reviewed FBR statement intake, selected SRB payment-link logic, and PRA CSV/evidence storage paths. This was not an exhaustive forensic audit of every allocation deletion/reversal path, bank matching algorithm, infrastructure-level upload limit, or evidence retention setting.
- **Exports and portal maps:** Inspected FBR/SRB export route structure and readiness/map paths. Export files were not generated and compared against live portal templates.
- **Agent data passing:** Excluded from the completeness claim for all three authorities. Some FBR/SRB context and driver code was inspected in the earlier pass, but there was no full payload-to-agent-to-record trace. PRA has no active filing-agent handoff in the reviewed preparation workspace. No Electron agent was launched, no live autofill was performed, and no FBR/SRB/PRA portal session was tested.
- **Due dates:** Rule/readiness logic was inspected in code, including FBR Rule 14(3) readiness messaging and SRB profile-scoped confirmation. No external legal source was consulted to validate the rules.

## Test status and recommended verification plan

Dependencies were installed into the ignored `node_modules` directory without changing the lockfile; Prisma Client was generated. `npx tsc --noEmit` completed successfully. These are code-level checks only; no live portal verification was performed.

**Passed focused verifier results:**
- FBR/core sales-tax: rules **333**, intake **241**, return **326**, dates **82**, module **99 assertions**, uploads **60**, review **106**, business selection **22**, manual invoices **123**; foundation **21**; compliance phases 1–4 **20 + 16 + 38 + 24**; compliance phase 5 **9 passed, 0 failed**.
- SRB: rules **498**, return **301**.
- PRA preparation: verifier passed (owner-scoped persistence, encrypted evidence, and no tax rules/filing).
- Sales-tax packet lifecycle: **20 passed, 0 failed**, including ordinary invoice edits, stale approval blocking, and stale job context.
- Bank/reconciliation/FBR-connect/Electron focused checks: **26 + 15 + 24 + 22 passed**.

**Limitations/failure:**
- `verify-sales-tax-wizard-required.cjs` reported **32 passed, 1 failed** on a source-pattern assertion expecting a direct `formErrorRef.current?.scrollIntoView`. The SRB component currently focuses the invalid field (or alert fallback) and calls `target?.scrollIntoView`, so the verifier pattern appears stale; this is a test failure and should be repaired/confirmed rather than counted as a clean suite.
- Prisma-dependent checks in several module verifiers were skipped because no database was reachable. SRB module verifier likewise skipped its database checks. No database-backed integration behavior is claimed.
- The packet lifecycle test covers edits that change the fingerprint; it does **not** cover an invoice edit preserving all fingerprinted aggregates. Finding 1 therefore remains open and needs the specific same-summary regression test below.
- The install required `--legacy-peer-deps` because the package tree has a peer dependency conflict; `npm ci` also could not run because the lockfile is out of sync. No lockfile was changed.

**Recommended next checks:**
1. Add FBR fingerprint regression tests for same-summary row edits and prove both current approval and queued-job context become stale.
2. Test direct multi-business `startSalesTaxMonthAction` calls with omitted/invalid IDs.
3. Test warning-to-readiness policy for further-tax anomalies and explicit exemption acknowledgements.
4. Test SRB payment-reference-only vs bank-evidence-linked cases and ensure the UI/audit state distinguishes them.
5. Test FBR manual “mark submitted” and desktop-confirmed submission records for explicit evidence-mode separation.
6. Test profile identity changes against historical filings, exports, STR-10 rollups, and reapproval behavior.
7. Fix/update the brittle scroll verifier, run database-backed integration tests against a disposable test database, and conduct controlled sandbox portal/template checks. Record those results separately from this static review.
