# TaxRocket filing and sales-tax engine review

**Review type:** Static code/documentation review of the cloned repository. No code was changed. This is an engineering assessment, not legal advice or a tax-compliance certification.

## Executive summary

| Area | Assessment | Main caveat |
|---|---|---|
| Income-tax filing engine | Strong fail-closed workflow and explicit packet/approval gates; pilot-grade | TY2026-only scope; the Section 4AB surcharge mapping/readback issue is explicitly unresolved and can leave a filing paused for manual completion |
| TR Filing Agent | Thoughtful supervised Electron design with dry-run/live gates, identity checks, readback, and human checkpoints | It is not an unattended filing bot. Local credential-storage fallback and unsigned installer need operational/security attention |
| FBR goods sales tax | Useful invoice-to-estimate pipeline, dated rules, bank/compliance hints, and portal map | Two material source findings: the approval fingerprint omits full invoice-row content, and the current job-context/live-entry gate shape appears to suppress all automated STR-7 writes |
| SRB services sales tax | Broad computation and workflow coverage, with meaningful draft/ownership/security controls | Explicitly provisional and not live-portal validated; submission state is user-recorded, and credit entitlement, Rule 16, bank proof, and parts of the return need human/legal verification |

**Bottom line:** the repository is more than a prototype in breadth, but its own documentation correctly positions it as a pilot. The strongest product design choice is refusing unsupported/unverified data rather than silently guessing. The key release blocker is not lack of feature code; it is closing the known statutory/portal-validation gaps and validating the precise deployed environment.

## Source-of-truth note: README may be stale

I re-checked the current source and recent commit history rather than treating the README as definitive. The checkout’s HEAD is `a7c1bce` (`2026-12-04`, “SRB updated changes”); preceding work includes a major `ad14269` commit dated 2026-12-01 (“fbr goods completed - business sales”) and SRB changes on Dec 2–4. That means the README’s older statements are context only, not proof of current behavior.

A concrete drift signal: the root README’s desktop-agent section identifies a build tag from October 2026, while `tr-filing-agent/main.js` currently declares `pension-services-multifiling-20261106a`. The README also contains statements about which source combinations have been live-run; those must be checked against current route gates and the actual job evidence before release. The findings below are based primarily on current action, calculator, loader, driver, and test source. Historical implementation-status documents are treated as evidence of what their authors recorded, not as independently verified current production state.

## Additional source-level findings (material to readiness)

### A. FBR goods approval fingerprint does not bind to full invoice contents — **High**

The FBR goods approval path fingerprints a compact `FileSummary` (filename, invoice count, aggregate value/tax) plus computed return lines and problem codes; it does not appear to include a canonical hash of every parsed invoice row. See `lib/sales-tax/estimate.ts` (`fingerprintOf`) and `lib/sales-tax/fbr-server-loader.ts` (`summarizeSide`). The file’s `updatedAt` is loaded but is not part of that summary/fingerprint. The approved packet likewise stores the file summaries and computed lines, not the underlying invoice rows.

**Why it matters:** valid invoice details can change while row counts and totals remain constant—for example document number/date, buyer/supplier identity, registration number, or a same-total swap of invoices. Aggregate STR-7 lines may stay identical, allowing the old approval fingerprint to remain “current” even though the annex payload now contains different invoice records. Since the portal map is rebuilt from current rows, the job could carry newly changed annex details under an approval that did not actually review those details. This is a source-integrity gap, not a cryptographic hash collision.

**Recommended fix:** include a stable hash of canonicalized, validated sales and purchase rows (and manual rows) in both the estimate fingerprint and approval packet. Include material fields such as invoice/document identifiers, dates, supplier/customer identities and registration numbers, type/rate, amounts, tax, withholding, and relevant flags. Add a regression test that mutates a non-total-affecting invoice field and asserts approval becomes stale.

### B. Sales-tax spreadsheet decompression limits are weaker than SRB bank-import limits — **High / resource-exhaustion risk**

`lib/sales-tax/workbook.ts` checks the upload’s ZIP signature and an 8 MiB compressed-file cap, then passes the original bytes to ExcelJS. It applies the 20,000-row and 37-column projection only after ExcelJS has loaded the workbook. SRB Annex import (`lib/sales-tax/srb/import-sheet.ts`) also checks an 8 MiB cap and row count in the import pipeline, but the defensive ZIP preflight is specifically in `lib/sales-tax/srb/safe-bank-xlsx.ts` for SRB bank statements, not in the invoice/annex parsers. The SRB status notes themselves call remaining XLSX parser/resource risks out for release review.

**Why it matters:** a small compressed ZIP can expand substantially or consume significant parser CPU/memory before row limits run. Authentication and an 8 MiB body limit reduce exposure but do not establish a safe expansion bound or parser sandbox. The FBR goods upload currently lacks the explicit expanded-size/part-count/CRC controls present in the SRB bank parser.

**Recommended fix:** reuse a carefully reviewed archive preflight for both invoice upload paths, cap expanded bytes/ZIP members/cells, reject unsupported features before invoking ExcelJS, enforce HTTP body limits at the reverse proxy, and test resource behavior under concurrency. The current SRB bank parser’s own documentation says its limits are not a general sandbox, so do not overstate that mitigation either.

### C. “Submitted” is a user-recorded assertion, not consistently portal-verified — **High state-integrity/UX risk**

- FBR goods `markSalesTaxReturnFiledAction` marks a filing `SUBMITTED` after checking current readiness, but accepts an optional reference number and does not require portal evidence. A user may intentionally record a manually completed filing; the resulting database state does not itself prove IRIS acceptance.
- SRB `recordSrbPortalSubmissionAction` marks the filing `SUBMITTED` if the user supplies either an SRB reference **or a PSID**. The other payment fields are optional; the server does not fetch or verify an e-SRB receipt. The UI does say to check the official acknowledgement, which is good, but the stored status remains `SUBMITTED` rather than `USER_REPORTED_SUBMITTED`.
- The SRB desktop driver also relies on a post-action DOM text heuristic: a broad reference-number regex **or** generic text such as “acknowledged” is enough to set `submitted: true`. No live portal validation is documented for those indicators.

**Why it matters:** dashboards, annual continuity, and downstream status summaries can interpret a user-entered PSID/reference or generic portal text as an accepted return. A payment identifier is not necessarily a return receipt, and a generic “acknowledged” message may refer to something else.

**Recommended fix:** distinguish `user_reported_submitted`, `portal_submission_detected`, and (if available) `portal_receipt_verified`; require a return-specific receipt/reference for the strongest state; retain the evidence source and timestamp. For SRB, replace the generic text heuristic with a uniquely identified success element/reference tied to the current taxpayer and period, and validate on authorized live portal examples. Make the UI’s “submission recorded” label consistent with the persisted state.

### D. Compliance readiness is intentionally warning-tolerant; don’t read `ready` as legally compliant

FBR goods `buildSalesTaxReadiness` makes current approval and “can estimate” the principal blockers. Section 73 exposure, unreviewed bank transactions, unmatched receipts, and absence of a bank statement are warnings. `queueSalesTaxJob` checks `readiness.ready`, so those warnings do not prevent the job from being queued. The old-due-date Rule 14(3) path is a separate Boolean confirmation (`rule14Confirmed`), not an uploaded or externally verified Commissioner permission. SRB `buildSrbPortalReadiness` likewise keeps carry-forward mismatch, missing option forms, Rule 22A payment-evidence concerns, and invoice-scan reminders as reminders rather than blockers.

This can be a valid human-in-the-loop policy, but `ready` means “no configured hard blocker,” **not** “Section 73 satisfied,” “credit eligible,” “all options filed,” or “permission evidenced.” Make the gate and downstream screen state this explicitly. If professional policy requires particular matters to be satisfied before assisted filing, promote them to evidence-backed blockers or require a reasoned, logged override rather than a generic acknowledgement.

### E. FBR goods live-entry gate appears disconnected from the server’s config shape — **High functional defect**

The actual FBR sales-tax job context path appears to suppress every automated STR-7 adjustment write, even when both deployment and operator opt-ins are intended to be on:

1. `app/api/local-agent/jobs/[jobId]/context/route.ts` returns `automationConfig` from `getFbrPortalAutomationConfig()`.
2. That config exposes the deployment gate as `automationConfig.livePilot.automaticFilingEnabled` (see `lib/tax/fbr-agent-config.ts`), not as `automationConfig.liveFilingEnabled`.
3. `tr-filing-agent/main.js` passes the server object through as `context.automationConfig` for sales-tax jobs.
4. But `tr-filing-agent/iris-sales-tax-driver.js:isLiveEntryEnabled()` checks `jobContext.automationConfig.liveFilingEnabled`. With the shape returned by the current route, that property is undefined, so `serverAllows` is false and the driver takes the “Safe preview mode — no portal fields written” branch.

This does not make an unsafe write; it makes the advertised assisted auto-entry path nonfunctional and leaves all values for the human to enter. The phase-5 driver tests construct contexts with the flat property, so they can pass without exercising this production response-shape mismatch.

There is a second mismatch: the sales-tax helper accepts only `TAXROCKET_REAL_AUTOFILL=true|1|on|yes`, while the main income-tax mode parser also accepts `live`. That would still suppress writes for an operator using `=live` after the config-shape issue is fixed.

**Recommended fix:** define a shared typed live-mode contract; consume the nested `livePilot.automaticFilingEnabled` (or deliberately return a documented flat property) and use one operator-mode parser. Add an integration test that builds the real `/context` response and runs the real driver gate for deployment-on/off × operator-mode values. Ensure the job log says effective mode and why it was downgraded.

### F. Local diagnostic artifacts contain tax-return values — **Medium privacy/operations risk**

The agent’s local census writer explicitly serializes the values visible in IRIS/e-SRB. Income-tax HTML snapshots copy visible form values (excluding password/hidden inputs), and screenshots are captured in job flows. These are stored under the local user’s `TaxRocketAgentLogs` directory; the source comments label them local-only. This is preferable to uploading raw page data, but it is sensitive tax data in plaintext local artifacts unless the OS volume/user profile protects it.

**Recommended control:** set restrictive file ACLs, define retention/deletion procedures and user-visible warnings before capture, prevent these artifacts from being attached/uploaded by default, and scrub any remote job-result path so a census or screenshot cannot inadvertently be serialized to the server. Confirm screenshot payload handling in the exact production job route.

### G. SRB deadline source itself records an unresolved portal discrepancy

`lib/sales-tax/rules/srb-services/catalog.ts` sets the return due day to the 18th based on the rule and notes that an e-SRB portal banner has been seen showing the 20th but is unconfirmed. The app supports date overrides, but an override must be based on an authoritative notification. For an actual filing, verify the applicable due date for the specific tax period with SRB/official notices rather than relying solely on either the hard-coded day or a remembered banner.

---

## 1. Income-tax filing engine

### Flow and design

The income-tax workflow is a Next.js/Prisma pipeline: taxpayer setup → reviewed documents and bank transactions → reconciled figures → route-specific TY2026 computation → approved, versioned IRIS packet → local desktop handoff. `app/actions/filing.ts` enforces supported tax year and source selection, ownership-scoped drafts, and approval/completeness checks. Packet approval is not just a UI state: the pipeline validates filing completeness and requires explicit taxpayer confirmation before approval. Data changes supersede/invalidate old packets rather than relying on a stale approval.

The TY2026 rate catalog is separated from route calculators, while the portal-field map holds IRIS codes/section/column mappings. The agent’s intended model is “approved values only; verified target only; read back what was entered.” Unsupported routes are deliberately gated. The README says the supported user routes are TY2026 “Myself” combinations, with other years, filer types, and unsupported source combinations blocked.

### Strengths

- Clear separation between calculation, review, packet approval, and portal entry.
- Important source changes are fingerprinted or invalidate dependent decisions, including pension evidence and packet approval.
- Documents, bank classifications, and reconciliation are designed to require human review before downstream use.
- The IRIS agent is explicitly prevented from pressing Calculate, Submit, Prepare PSID, or payment controls for income-tax filing; it saves only a draft under its route policy.
- Permanent portal contracts and build tags reduce accidental selector drift or mixed-version agent files.

### Findings / risks

1. **High — known Section 4AB surcharge issue is still open.** The README records live evidence that IRIS calculates row `923184` using a read-only “Subject to Normal Tax” value and does not accept the packet’s expected amount in the editable Total Income cell. The result can differ from the engine’s expected surcharge, and the job may pause at the computations step for taxpayer handling. The documented surcharge treatment also has unresolved interpretation around pension final-tax income and the relationship between the rate-card calculation and IRIS’s own behavior. Do not represent these routes as hands-off or fully reconciled until the policy and portal mapping are resolved.
2. **High — live verification is route-specific, not implied by passing offline tests.** The README identifies some combined routes as not yet live-tested. A green contract test proves internal consistency against the stored contract, not current IRIS behavior. Keep unverified route combinations blocked until dry-run and authorized live-entry evidence exist.
3. **Medium — supported tax scope is narrow by design.** TY2026 and enumerated “Myself” source combinations only. This is safe but has product implications: users outside the gate need an alternate/manual process, and the UI should keep the boundary unmistakable.
4. **Medium — operational readiness is below production-grade.** The README itself calls out the unsigned Windows installer, backups, production OAuth/HTTPS configuration, rate limiting, calculation audit history, and revised-return support as remaining work.

**Assessment:** Strong workflow control and risk containment, but do not equate an “approved packet” with a filed return or with legal correctness. The open surcharge and route-level live verification are material limitations.

---

## 2. TR Filing Agent (Electron)

### What it does

`tr-filing-agent/main.js` is the local Electron controller. It connects a trusted device to the web app, opens the official portal in an Electron window, manages job progression, and routes work to specialized drivers. The agent has explicit operator modes (`off`, `dry`, `live`) and a separate server/deployment live-entry gate. The income-tax flow is intentionally supervised and human-authenticated; credentials, OTP, CAPTCHA, and PIN are completed in the portal window by the taxpayer.

The agent has specialized IRIS drivers for row filling, wealth, business schedules, employer rows, computations, and sales-tax census. It checks taxpayer identity, avoids overwriting a differing existing figure, verifies target rows/columns, reads values back, and produces job reports. Stable per-user browser partitions preserve portal sessions. Build-tag checks are intended to prevent a mixed set of runtime files.

### Strengths

- Separate dry-run/live controls, with server-side deployment opt-in required in addition to the local operator setting.
- Fail-closed behavior for unverified targets and mismatched taxpayer identity, plus pauses for user review.
- One-save-at-end design for income-tax flows, after readback; no automatic submission or payment.
- Local portal session isolation for FBR and SRB, and structured job reports / census diagnostics.

### Findings / risks

1. **Medium — agent state can fall back to plaintext.** In `tr-filing-agent/portal-agent.js`, `encryptJson()` returns raw JSON if Electron `safeStorage` is unavailable. The state includes the device auth token and backend information. On a supported Windows deployment, verify safeStorage availability and protect the user-data directory; ideally fail closed or use a documented secure fallback rather than silently persisting the token unencrypted.
2. **Medium — unsigned installer / updates.** The README says the Windows installer is unsigned and there is no update channel. Users must obtain the complete, consistent build from a trusted source; signing and update integrity should precede broad distribution.
3. **Medium — portal selectors and DOM behavior are inherently brittle.** Contracts and readbacks are good mitigations, not a guarantee against portal changes. Re-run supervised checks when IRIS changes and do not infer that a successful local contract test proves the live portal’s current markup.
4. **Low/Medium — confidence in completion depends on the individual flow.** Income tax, FBR goods, and SRB have different stopping points and completion semantics. UI wording should distinguish “values prepared,” “entered,” “saved as draft,” “user reports payment,” and “portal submission actually confirmed.”

**Assessment:** Good safety posture for a local supervised agent, but still a privileged desktop component handling persistent portal sessions and a device credential. Treat its deployment and update chain as security-sensitive.

---

## 3. Business sales tax — FBR goods

### What is implemented

The federal goods sales-tax module is separate from the income-tax filing draft. The flow parses FBR invoice-template workbooks into sales/purchase grids, validates invoices and return adjustments, computes an estimated STR-7 result in paisa, builds a fingerprinted approval packet, maps the result and annexes to a normalized IRIS contract, and offers exports/connectivity support. The rule catalog is date-effective and includes standard rate, Section 8B cap, due dates, and penalty-related entries. Workbook intake caps uploads at 8 MiB and rows at 20,000.

### Strengths

- The result is explicitly labeled an **estimate**; the code blocks the estimate when invoices or required rules are invalid/unreadable.
- Calculations use whole paisa internally and produce a rule list and problem list.
- Approval fingerprints include period, registration number, figures, files, computed lines, balance, and problems. A changed file/figure should invalidate the old approval.
- Some special cases are explicit (capital goods, Section 8B, withholding, annexes, digital-invoice metadata) rather than inferred from arbitrary text.
- The portal map separates annex payloads and STR-7 summary lines, which is useful for export and agent handoff.

### Findings / risks

1. **High — the agent is a partial assistant, not end-to-end annex automation.** `tr-filing-agent/iris-sales-tax-driver.js` captures a read-only census, compares STR-7, and can write only mapped editable STR-7 adjustment fields. The user is explicitly asked to open STR-7 and import/verify Annex-C/A/B/D and check the balance, then perform the payment/final portal actions. The application must not describe this as an automatically completed federal return.
2. **High — portal amount is authoritative, not the local estimate.** The calculator itself says IRIS applies the Section 8B limit and its own figure is final. The user must compare portal totals, annexes, and payable/refund values. An approved packet means the local inputs/results were approved, not that FBR accepted them.
3. **Medium — date extensions are manual.** The FBR due-date override list is intentionally empty because an extension had not been verified against an official notification. Users should check period-specific extensions and holidays; do not assume the baseline 10th/15th/18th dates are always current for every filing period.
4. **Medium — rules catalog maintenance is a release dependency.** Catalog entries are cited and date-effective, but the listed verification date is not continuous legal monitoring. Finance Act/SRO changes, client-specific Section 8B limits, exemptions, and invoice template changes need periodic authoritative revalidation.
5. **Medium — sales-tax “assisted filing” can still end in a user action.** The code pauses before portal submission and reports submitted only if the final census shows a submission indicator. Preserve that distinction in UX, logs, and support procedures.

**Assessment:** A credible preparation and review engine for the supported goods-return path, but not a fully automated filing service. The portal is the reconciliation endpoint and users still handle annex and submission steps.

---

## 4. Business sales tax — SRB services

### What is implemented

SRB is a separate monthly services-tax track under `lib/sales-tax/srb/` and `app/actions/sales-tax-srb.ts`. It has a substantial SST-03/SST-03A computation model: Annex-A purchases, Annex-B imports, Annex-C sales, Annex-D exports, Annex-E capital-goods installments, Rule 22 apportionment, withholding, credit continuity, amendments, due dates, portal maps, annual rollups, exports, and review-state fingerprints. The desktop SRB driver uses its own portal host and isolated partition.

The implementation status and offline testing guide describe targeted PostgreSQL, upload-safety, evidence-crypto, and UI tests. SRB bank-import and evidence features are notably more careful than a bare upload flow: ownership checks, draft locks, bounded XLSX parsing, audit metadata, and encrypted evidence storage are described. The status document also explicitly cautions that these tests are not a legal or production-readiness certification.

### Strengths

- The return is explicitly tagged as an estimate and payable as unconfirmed; the approval packet preserves `payableUnconfirmed: true`.
- Unsupported periods and invoice errors block computation. SRB-specific rates and legal-rule selections are not simply copied from the federal goods engine.
- The bank-evidence implementation is relatively mature in its safeguards: owner scoping, file limits, encryption versions, atomic audit writes, and migration procedures.
- Manual invoice/payment links are framed as review notes, not proof of payment or return amounts; overlap hints do not auto-delete or deduplicate.
- Portal operation is guided: the driver captures a read-only census and requests human verification, payment, and submit actions instead of pretending to enter the entire return automatically.

### Findings / risks

1. **High — legal calculations are explicitly provisional.** `lib/sales-tax/srb/compute.ts` marks key rows provisional; the source comments specifically call out portal behavior for Rows 13/15/16/17/18/19/24/26. Annex-B taxes flow into Row 2 provisionally and do not establish input-credit entitlement. Rule 16 is also described in the status document as a provisional estimate. These values need period-specific legal and portal validation before relying on them for a final liability.
2. **High — no live SRB portal validation.** `SRB-IMPLEMENTATION-STATUS.md` says actual portal data passing is on hold pending authorized account access and that no live submission or payment has occurred. Synthetic return tests and a read-only DOM census are not proof that e-SRB accepts the maps, annexes, or formulas.
3. **Medium — SRB desktop flow is guided, not autofill.** `tr-filing-agent/srb-portal-driver.js` collects a read-only census, then asks the human to verify the return, pay, and click Submit. It does not populate SST-03/annex fields. That is an important boundary to communicate clearly.
4. **Medium — submission detection deserves tightening.** The SRB driver treats a reference matching a broad pattern or body text containing “successfully submitted,” “return submitted,” or “acknowledged” as confirmation. Because no live portal validation is recorded, test this against real success and non-success pages; prefer an exact, period-scoped receipt/reference element or official success state so generic “acknowledged” text cannot produce a false positive.
5. **Medium — bank verification is not a compliance determination.** The implementation-status document warns that matching suggestions, stored references, and cross-month invoice links do not establish payment, Rule 22A compliance, legal credit entitlement, or a legal balance. The legacy direct matcher is explicitly not a production path.
6. **Medium — evidence/data operations need deployment proof.** The repository documents encrypted evidence and key rotation, but also flags key-loss/recovery, backup retention, malware scanning, operational logging, DB access, deployment request limits, and multi-process resource exhaustion as unresolved release checks. Do not interpret local synthetic tests as deployed security evidence.

**Assessment:** Broad and thoughtfully safety-scoped, but least ready for live tax reliance among these tracks because the statutory edge cases and portal acceptance have not been validated live. Keep calculations provisional, preserve manual review, and do not claim SRB filing completion without an exact portal-confirmed receipt.

### Official SRB process cross-check (current consolidated Rules linked 4 Dec 2026)

I checked the current consolidated Rules 2011 PDF linked from SRB's Acts/Rules index, which says the Rules are amended through 1 July 2026. This is stronger evidence than the repository README or older portal walkthroughs. Official references: [SRB Acts & Rules index](https://www.srb.gos.pk/srb/acts-rules-amendments/), [current consolidated SST Rules PDF](https://www.srb.gos.pk/srb/wp-content/uploads/2026/08/SSTOS_rules2011.pdf), [e-SRB filing guide](https://e.srb.gos.pk/HowtoeFile.aspx) (direct fetch was unavailable; procedure text was visible only in search-index content), and [SRB circulars](https://www.srb.gos.pk/srb/circulars/).

| Official step/rule | Repository flow | Assessment |
|---|---|---|
| Rule 12: SST-03 plus relevant annexes are required. Rule 13 describes selecting the period, completing relevant annexes, deriving return totals, reviewing, and verifying. | The app computes an SST-03/SST-03A worksheet and annex map/export files. The desktop driver performs a read-only census; it does not fill portal fields. | Good as preparation/checklist, not an electronic return integration. Portal totals and accepted values remain unverified. |
| Rule 13(iii)-(v): taxpayer verifies the prepared return (PIN is specified); after verification the e-payment challan (SST-04) generates a PSID/SID. For payable returns, payment is confirmed to SRB, a CPR is issued, CPR ID is entered on SST-03, and then Submit is enabled; acknowledgement is printed and retained. | The guided flow pauses for human review, asks the user to create/pay a PSID if the estimate is positive, and pauses again before the user clicks Submit. | Correctly human-gated, but it neither automates nor verifies PIN verification, PSID settlement, CPR issuance/entry, or the acknowledgement. The app's “payment_psid” resume is a user confirmation, not payment evidence. |
| Rule 13A: Annex-C domestic sales invoices and debit/credit notes are due by the 10th. An incomplete Annex-C may be filed by the 10th, but must be completed with SST-03 by the return due date. Rule 13A(3) also adds Annex-C1 Table-I reporting for collection agents by the date in sub-rule (1), i.e. the 10th. | The app models sales in Annex-C, dates it at the 10th and provides CSV export. It models Annex-C1 values in the return map, but the local due-date model has only Annex-C/payment/return dates, not a distinct Annex-C1 collection-agent submission deadline. No rule-enforced “complete Annex-C by return due date” state was found. | Partial alignment. Do not imply the 10th upload has to be complete; explicitly track partial vs complete Annex-C and the additional Annex-C1 deadline/applicability from the applicable notification. |
| Rule 14: payment generally due by the 15th; return electronically submitted within three days thereafter (typically the 18th), unless otherwise specified. | `lib/sales-tax/rules/srb-services/due-dates.ts` calculates 10th/15th/18th from the rules catalog. Overrides are an empty array. | Baseline is consistent with Rule 14, but period-specific notifications/extensions are not automatically discovered. SRB's circular list included a specific 2026 life-insurance July/August extension, not a general extension; verify the taxpayer/service/period's current notice before using a deadline. |
| Rule 12(2): current consolidated text requires Commissioner's approval if the return is not e-filed within **six months** after its prescribed due date (amended effective 1 July 2026; previously four). | The current code catalog records six months from 1 July 2026 and four months before that; late filing is only a warning/reminder. | Date rule appears aligned, but the system cannot obtain or validate approval; no late-return waiver should be implied. |
| Rule 17: revised return may be filed within the period in Act s.30(6) where additional tax is paid (and default surcharge, if any); other revisions need Board/authorized-officer permission. | The app can reopen a submitted month to DRAFT and prepare an amended SST-03A. | Reopening is an internal edit state, not SRB's permission or a filed revision. Preserve original filing evidence and make external revision approval/acceptance explicit. |
| Rules 22/22A and 16: input credits have substantive eligibility, apportionment, payment-channel, and evidence conditions; Rule 16 requires scanned attachments when its threshold applies. | Several outcomes/evidence items are reminders, source references and provisional computations; imported Annex-B tax does not establish credit eligibility. | This is an important legal boundary, not something a green `ready` status resolves. |

**Specific state-integrity issue:** `recordSrbPortalSubmissionAction` allows a user to mark a return `SUBMITTED` with either a return reference **or only a PSID**; CPRs/payment date are optional. Separately, the desktop status route sets `SUBMITTED` when the driver returns `submitted: true`. The driver sets that flag if it sees a broad reference-pattern match or generic text such as “acknowledged”/“return submitted.” Neither path validates an official acknowledgement/receipt, period, CPR, or payment status with SRB. The UI copy is better on manual recording (“Submission recorded in TaxRocket” and directs the user to check the official acknowledgement), but database `SUBMITTED` still conflates local assertion, estimated-payment workflow progress, and authoritative filed status. I recommend separate statuses/fields (e.g. `USER_REPORTED_SUBMITTED`, `PORTAL_RECEIPT_CAPTURED`) and require a period-matched official acknowledgement/reference; for payable returns, require CPR/payment details before allowing a “payment verified” state. Do not use PSID as a return-submission reference.

**Null/nil return limitation:** the local engine warns when no invoice activity exists and correctly directs the user to the portal's nil-return path. I could not verify the current live portal's nil-return screens or whether/how it handles the Rule 13 CPR gate when no payment is due. The app should keep this as a separately documented, manually verified path rather than treating a zero estimate as proof of a valid nil filing.

**Periodicity scope to confirm:** Rule 13 describes selecting a monthly or quarterly tax period, and SRB's official notification index lists a 16 July 2025 amendment concerning quarterly returns by certain persons/classes (notification SRB-3-4/40/2025). The current app's filing model and due-date calculation are month-keyed. The affected classes/conditions were not independently checked against the notification text, so confirm taxpayer eligibility and either support quarterly periods or explicitly scope them out.

**Live verification boundary:** no authorized e-SRB login, portal form, invoice upload, PIN verification, PSID payment, CPR entry, or actual return submission was used. The official “How to e-File” page could not be directly fetched, and its indexed text / 2020 PDF are secondary-to-current-rules evidence for UI details. There is no confirmed current e-SRB live page/banner observation, so the baseline 18th was cross-checked against Rule 14, not live portal behavior.

---

## Prioritized next steps

1. **Resolve the known TY2026 Section 4AB / IRIS row `923184` issue** and add a route-by-route acceptance criterion for surcharge, withholding, and IRIS readback. Keep unresolved combinations gated.
2. **Obtain authorized live SRB portal validation** for supported periods and exact SST-03/SST-03A maps; independently confirm provisional rows and Annex-B credit treatment against current official law and portal behavior.
3. **Define “done” per flow.** Expose states such as estimate prepared, packet approved, portal values manually entered, draft saved, payment recorded by user, and return submission confirmed by portal. Do not collapse these into one “complete” label.
4. **Tighten desktop-agent credential handling** so unavailable OS encryption cannot silently write the device token as plaintext; sign the installer and establish an authenticated update process.
5. **Run the suites from a reproducible environment** (install dependencies, provision PostgreSQL where needed, apply migrations, run tax/sales-tax/agent checks, then execute authorized browser/portal validation). Add results to release evidence, not just the repository’s historical status notes.
6. **Complete deployment hardening** for database migrations, backups/recovery, key management, rate and request-size limits, observability without sensitive data, and multi-instance upload/resource behavior.

## Verification performed for this review

- Read the repository README, SRB implementation-status notes, sales-tax offline guide, primary filing actions, FBR goods calculator/packet/map, SRB calculator/packet/map/actions, and desktop-agent driver code.
- Ran `node --check` on `tr-filing-agent/main.js`, `tr-filing-agent/iris-sales-tax-driver.js`, and `tr-filing-agent/srb-portal-driver.js`: **passed**.
- Did **not** run the application build, TypeScript checks, or Node verification suites: `node_modules` is absent in this checkout, and no database/deployment was configured for this review.
- No live FBR IRIS or e-SRB session was used. No filings, payments, or repository changes were made other than this report.
