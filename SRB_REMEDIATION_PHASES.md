# SRB remediation phases — scope, status and acceptance checks

## Purpose and boundaries

This plan tracks offline SRB improvements while preserving the distinction between a calculated draft, a user-reported action, an e-SRB submission, and a portal-verified result. The present work is pre-filing and review support. No authenticated e-SRB access, live portal check, filing, payment, or deployment has occurred.

Product direction clarified on 4 Dec 2026: the taxpayer chooses the tax period; document-derived information should reduce manual entry while remaining reviewable; TaxRocket computes the return; the taxpayer intentionally reviews and approves it. Keep TR Filing Agent field entry, annex upload, payment, and final submission automation on hold until authorized e-SRB access and live validation exist. Do not store or request passwords, PINs, OTPs, or CAPTCHA text.

## Source and legal-scope notes

- The official consolidated SRB Rules amended through 1 July 2026 were directly reviewed at Rules 12, 13, 13A, 14, 16, 22 and 22A: <https://www.srb.gos.pk/srb/wp-content/uploads/2026/08/SSTOS_rules2011.pdf>.
- Rule 13A/14 monthly baseline dates are Annex-C by the 10th, payment by the 15th, and return e-filing within three days (the 18th when the 15th is the due date). SRB may prescribe a different period or notify a changed date; these baselines do not establish a particular taxpayer's frequency or eligibility.
- Rule 12(2) uses four months before 1 July 2026 and six months from 1 July 2026, measured from the prescribed return due date. The 30 June 2026 notification substituting six months effective 1 July was directly fetched. The pre/post cutoff is therefore selected by the due date, not simply the tax period month.
- SRB Circular No. 1/2026 (29 Aug 2026) extended only July/August 2026 SST-03 return e-filing for registered life-insurance services CPC 71311 to 30 Sep 2026. It did not extend payment dates. Official PDF: <https://www.srb.gos.pk/srb/wp-content/uploads/2026/08/CamScanner-29-08-2026-13.08.pdf>. This is a class-limited, expired exception, not a global override.
- The official 16 July 2025 quarterly notification SRB-3-4/40/2025 was reviewed. Quarterly treatment applies only to specified classes; TaxRocket does not have a quarterly return workflow. Never infer frequency from invoice CPCs.
- Act s.30(1)-(3) and s.81 were directly text-checked in the official consolidated Act amended through 1 July 2026: <https://www.srb.gos.pk/srb/wp-content/uploads/2026/08/SSTOS_Act2011.pdf>. This does not establish the live portal state, an individual taxpayer's period, or entitlement to an exception.
- SRB's official e-SRB filing guide page <https://e.srb.gos.pk/HowtoeFile.aspx> says to choose “File Null Return” when nothing is due to pay; the SRB-hosted guide PDF <https://www.srb.gos.pk/srb/wp-content/uploads/2020/07/how-to-efile.pdf> also shows a Null Return control. Neither establishes every current eligibility condition. Direct fetches of the live guide/helpdesk returned HTTP 500. Indexed official guidance is not live-portal verification; no nil-return eligibility has been inferred from an empty invoice list.
- Rule 16's greater-than-20% invoice-scan trigger, Rule 22 apportionment and six succeeding periods, and Rule 22A banking-channel conditions/exceptions were checked against the consolidated Rules. Product prompts remain review aids, not legal determinations or proof of payment/compliance.

## Phase 0 — baseline, source map and test harness

**Status: baseline source review substantially complete; period-specific notices and eligibility still require review.**

- Keep SRB calculations isolated from FBR Goods and Income Tax.
- Link every date/rate/exception to an official source, effective date, and scope. Do not elevate search snippets, old guides, third-party videos, or sample data into current legal or portal facts.
- Maintain synthetic/offline tests and identify database, portal, and provider calls that were not run.

**Acceptance:** no legal/portal uncertainty is silently converted into a taxpayer-specific result; changes pass focused SRB and cross-authority regression checks.

## Phase 1 — truthful submission and payment records

**Status: selected offline metadata-only path implemented.**

- Keep return acknowledgement/reference separate from PSID and CPR/payment details.
- Manual status is stored as user-reported (`portalVerified: false`); legacy submitted state is not represented as verified.
- Acknowledgement review attestation is required to save a submission report. No receipt file upload/verification path is included in the selected scope.
- Annual rollup does not count a user-reported submission as officially filed.

**Acceptance:** TaxRocket never labels a local click or user-entered reference as SRB acceptance or proof of payment.

## Phase 2 — profile-aware dates, late safeguards and nil-return boundaries

**Status: active and partially implemented; no live profile/portal verification.**

### Profile and date behavior

- Store return frequency (`monthly`, `quarterly`, or `unknown`) and the complete registered service CPC list as per-filing audit metadata. The taxpayer must affirm they checked the official e-SRB profile. Values are user-reported, not portal-verified, and are never inferred from invoice CPCs.
- Apply a notice scoped to a registered service CPC only when a valid user-confirmed monthly profile contains that CPC. Circular 1/2026 remains restricted to CPC 71311 July/August return filing; payment is unchanged.
- No saved/confirmed monthly frequency means no late-day, penalty, or Rule 12 calculation. For supported periods, monthly 10th/15th/18th values are reference-only: `SrbMonthState.dueDates` and portal-map `dueDates` are null, any shown references are under `baselineDateReferences`, and the filing overview hides the dates until a monthly profile is user-confirmed. The flow summary labels baseline-only values separately; the Review payment-date line receives only `state.dueDates` and labels confirmed monthly dates as user-reported and not portal-verified. Checklist, workbook, flow summary and Connect wording keep caveats adjacent to dates and never call an unknown-profile baseline a confirmed taxpayer deadline.
- A confirmed monthly profile may use the monthly baseline and any matching CPC-scoped date. Any profile-scoped date is labelled as based on the user's report and not portal-verified; current applicability still needs confirmation with SRB.
- A confirmed quarterly profile has no monthly due dates, late-day calculation, or Rule 12 timing. Keep the monthly worksheet read-only for portal checks; do not convert it into a quarterly return.
- Guided filing requires a saved, user-confirmed monthly profile. The queue pins the reported frequency/CPCs; action resume and Local Agent context/status paths compare them with the currently saved profile. Read-only portal checks remain separately available.
- The overview loads profiles for SRB filings in one batched audit query and uses the saved profile both for date display and approval recomputation; do not introduce a query per approved month.

### Nil-return boundaries

- An empty invoice list is not evidence of nil activity or eligibility. Keep the separate nil-return route unimplemented until current SRB eligibility and portal behavior are confirmed.
- Empty invoice worksheets may retain approved read-only readiness, but `guidedFilingAllowed` must stay false for invoice-based filing. The UI, server queue, pause/resume, agent context and liveness paths enforce the safeguard.

### Phase 2 acceptance checks

1. Normalize/attest frequency and up to 50 full five-digit CPCs; reject malformed profile/job data and require `userAttested: true`, `portalVerified: false`.
2. Match notices only within exact documented period/target/profile scope; preserve unchanged payment dates.
3. With missing/unknown frequency, quarterly frequency, or a pending profile-scoped exception, do not calculate monthly lateness/Rule 12. Do not put an unknown profile's baseline in a field or label that implies an applicable due date.
4. Only a saved user-confirmed monthly profile enables assisted filing; unknown/quarterly profiles remain read-only. Pin and recheck the profile in server action, resume, agent context, and status paths.
5. Test helpers, production compute/state/approval fingerprints, overview, portal map, checklist, XLSX, UI, Local Agent flow, and cross-authority regressions. Report database/portal checks that cannot run.

**Known open items:** nil-return eligibility/current UI is unverified; queue active-job lookup/create concurrency and database uniqueness are unassessed; broader current-notice and taxpayer-eligibility review remains open.

## Phase 3 — Annex-C/Annex-C1 progress tracking

**Status: partial.**

- Show the Rule 13A baseline and distinguish partial vs complete Annex-C tracking.
- Collection-agent Annex-C1 applicability is separate. Saved progress is a user report, not an e-SRB upload check.
- Avoid generic deadline fallbacks when a monthly date is unavailable; direct the user to confirm prescribed deadlines with SRB.

**Acceptance:** a status entry cannot be mistaken for portal evidence; quarterly and unsupported periods do not inherit monthly dates.

## Phase 4 — review, acknowledgement and payment handoff

**Status: selected metadata-only path implemented.**

- Separate TaxRocket preparation, user sign-in, user portal review/submission, acknowledgement recording, and payment metadata.
- Keep explicit human review/approval before any filing action. PSID is not a return acknowledgement; CPR is not proof that a return was filed.
- Do not attach/store a receipt or claim portal verification in the current scope.

## Phase 5 — eligibility/evidence and broader compliance review

**Status: incomplete.**

- Rule 16/22/22A, payment references, Annex-B, bank matching, credits, exemptions, late approval, and nil treatment remain prompts/review workflows unless an authoritative calculation and evidence path is validated.
- A bank reference or manual link is not proof of banking-channel compliance or an allowable credit. Do not infer eligibility from a matching invoice or an empty worksheet.
- Continue manual review for period-specific notices, evidence, source authenticity and present portal behavior. No live portal data passing has been validated.

## Phase 6 — safe rollout control

**Status: locally implemented; not deployed.**

- `SRB_STATUS_EVIDENCE_ENABLED` is server-enforced and fail-closed in production unless explicitly enabled. Read/download remain available while new status/evidence mutations are disabled.
- Review deployment configuration, logging/data minimization, rollback, database migration, backups, secrets and infrastructure before release.

## Phase 7 — live e-SRB validation

**Status: HOLD until authorized account access and permission exist.**

- Start with an authorized read-only census of taxpayer, period, SST-03 and annex tabs. Do not write data during this check.
- With explicitly approved test data, human-supervise annex mapping, Annex-C1 applicability, nil/quarterly behavior, verification PIN, PSID/payment, CPR, acknowledgement, and amendment behavior. Stop if the live portal differs from the expected map.
- Sanitize screenshots/receipts before keeping test evidence. Do not retain credentials or unnecessary taxpayer data.

**Acceptance:** taxpayer and period match; official acknowledgement/reference is checked; payment status is not called verified without portal evidence; final submission always has explicit user consent.

## Validation update — Phase 2 profile dates, 4 Dec 2026

- Unconfirmed/missing-frequency SRB cases now have no late-return or Rule 12 calculation. `SrbMonthState` and portal map expose no `dueDates`; supported-month 10th/15th/18th baselines are placed in explicitly named reference-only fields or hidden in the overview. Confirmed matching monthly profiles apply the scoped return date; quarterly profiles receive no monthly dates. The profile remains user-reported (`portalVerified: false`). A final UI review found the Review payment card was passing a baseline fallback into plain “Payment is due on” text; fixed it to pass only an applicable `state.dueDates` value and label any shown date as user-reported/not portal-verified.
- The overview loads profile audit data in one batched query and uses it during approval recomputation. Queue concurrency and nil-return confirmation remain open/deferred. No authenticated portal, filing, payment, Gemini call or deployment occurred.
- Validation after the Review-step fix: SRB rules 498 and return 301; Phase 7 Connect 38; Connect UX and E2E pack 13 passed; `npx tsc --noEmit`, `git diff --check` and `npm run build` passed. The build retains React Hook dependency warnings in other filing-wizard components. Previously run bank-intelligence, status-loading, invoice-extraction, rollout, FBR sales-tax rules (333), FBR sales-tax return (326), and sales-tax module source assertions (99) passed; database subchecks were skipped because no database was reachable. `verify-fbr-contracts.cjs` remains 11/30 failing due missing FBR `templateVersion` harness data and a source-text expectation mismatch; no FBR calculation code was changed.
