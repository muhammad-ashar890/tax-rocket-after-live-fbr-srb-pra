# TaxRocket SRB Automation: Working Principles

Last updated: 4 December 2026

## Purpose

TaxRocket is an automation engine. Its purpose is to reduce taxpayers' repetitive manual work while following the applicable SRB law and portal process. The intended direction is to automate reliable steps end to end—for example, helping classify transactions, preparing return schedules, checking figures and passing reviewed values through TR Filing Agent—rather than making the user re-enter everything by hand.

Automation must be grounded in verified source data and current SRB requirements. When a value or legal treatment is uncertain, the system should identify the uncertainty, show its source, and ask for the smallest necessary confirmation; it must not silently guess.

## Current implementation snapshot — source audit, 4 December 2026

The principles above describe the target, not a claim that every step is already automated. A source-level inspection found these gaps:

- SRB sales/purchase entries support manual entry and structured-sheet imports. A new optional invoice prefill sends a selected PDF/JPG/PNG (up to 6 MiB) to Google Gemini for visible field extraction, validates the response and prefills only the unsaved form draft. It is limited to document type/number/date, counterparty name/registration number, value excluding tax, sales tax shown and withholding shown. It does not infer CPC, rate, tax eligibility or filing treatment; it does not persist the source file; the user must compare/edit the values and explicitly save. The UI discloses external Gemini processing and retains manual-entry fallback. Confidence/reasons are model-reported review aids, not calibrated probabilities. Synthetic parser/guard/wiring checks and production build pass; live Gemini behavior and provider-side retention have not been verified.
- SRB bank intelligence now stores a confidence value, source, and reason with each suggestion. Deterministic suggestions remain review-only; unclear `Other / needs review` rows may receive a bounded Gemini refinement when `GEMINI_API_KEY` is configured. Gemini output is direction/category-validated and remains unreviewed; low-confidence, malformed, unavailable, or rate-limited responses leave the row in the conservative review fallback. Confidence is a heuristic/model-reported estimate, not a calibrated probability or tax determination, and no bank suggestion directly changes return figures.
- SRB bank Gemini refinement is limited to at most 30 unclear rows in an import, 8 requests per user per 10 minutes through the app's current process-local rate limiter, and a 12-second request timeout. If Gemini is not configured or unavailable, import continues with the deterministic low-confidence suggestion and the row remains for user review. Older saved suggestions explicitly display that confidence was not recorded rather than inventing a historical score.
- The SRB-only rollout gate `SRB_STATUS_EVIDENCE_ENABLED` controls new user-reported submission/Annex-C metadata and supporting-evidence attach/remove. In production, set it to `true` only after rollout approval; unset or `false` disables these mutations while preserving existing-record read/download access. Development/test environments default on unless explicitly disabled. It does not enable live portal filing.
- `tr-filing-agent/srb-portal-driver.js` currently checks the official domain/session, reads a DOM census, compares the visible taxpayer/period, and pauses for user review/payment/final-submit steps. It does not fill fields or upload annexes. Current “guided filing” is therefore assisted/manual handoff, not automatic portal data entry.
- An empty invoice worksheet is not treated as proof of nil eligibility. `readiness.ready` can remain true for approved, error-free local checks, while the separate `guidedFilingAllowed` flag is false for an empty worksheet. SRB Connect keeps the read-only check available and disables invoice-based guided SST-03 filing. The server independently guards assisted-job queueing, pause/resume, agent context and running-job liveness; no automated nil-return route is implemented. This is a conservative product guard, not a claim about current live e-SRB nil-return eligibility.
- `SRB_STATUS_EVIDENCE_ENABLED` is an SRB-only, server-enforced rollout gate for user-reported status/Annex-C metadata and evidence mutations. It does not enable live filing, payment or submission.

Remaining gaps must be addressed incrementally with offline tests first. SRB bank Gemini refinement remains a review-only suggestion path covered by synthetic offline tests. Invoice prefill is implemented at source level but has not been exercised against a configured live Gemini endpoint or real provider retention settings; preserve the manual fallback. Automatic portal entry is not implemented. Live e-SRB selector mapping or upload automation remains on hold until authorized live validation; do not guess portal fields/selectors.

## User decisions and clarified workflow — 4 December 2026

- The taxpayer should select the tax period. Keep that explicit; do not infer it from documents or system time.
- Sales/purchase information should come from source documents, with extraction/classification reducing typing while retaining human review. The current prefill covers visible fields from PDFs/photos but deliberately does not retain or attach the source document to an SRB line. Source-document provenance and safely managed evidence retention remain a separate unresolved workflow; do not imply the extracted values prove a document's authenticity.
- TaxRocket should calculate return totals from entered/reviewed rows and figures. The user still reviews and approves the resulting return before any filing action; this is an intentional safety checkpoint.
- Keep TR Filing Agent form filling, annex upload, payment and submit automation on hold until the user has authorized e-SRB account access/credentials and live validation. Current focus is pre-filing document ingestion, classification, calculation, validation and review—not portal data passing. Annex-C/A CSVs are TaxRocket preparation exports, not verified portal-upload templates; the UI now says so and directs users to check current e-SRB import requirements.
- e-SRB return acknowledgement, PSID and CPR are different: acknowledgement/reference relates to return submission; PSID is a payment slip identifier; CPR is the payment receipt after settlement. Current TaxRocket recording is user-reported metadata only, not receipt attachment or portal verification. These are later post-filing recordkeeping, not the current automation focus.

## Rule 1 — No guessing

**Guessing is not allowed. Find the root cause, then verify.**

- For a suspected code problem, trace the data and decision path to its root cause; reproduce it with an offline test or a suitable source-level verification before changing code.
- For a legal or portal rule, use the current authoritative SRB/Provincial source, check the effective date and taxpayer/period scope, and record the citation. Do not convert an old guide, search snippet, sample, or assumption into a legal rule.
- After a code change, run the relevant regression checks and report what passed, what failed, and what could not be run.
- If a rule or portal behavior remains uncertain, keep it visibly unverified and pause only the affected action. Do not present a guess as a fact.

## Automation and review

- Prefer import, classification suggestions, validation, prefill, reconciliation and agent-assisted entry over repeated manual transcription.
- Automation should preserve source values and show how each result was produced. AI classification is a suggestion unless confirmed against the source document and applicable rules; confidence, exceptions and user edits must remain visible.
- Make human effort proportional to risk. Routine well-supported steps should be automatable; ask for review at genuine uncertainty, legal eligibility decisions, identity/period mismatches, payment or final-submit checkpoints.
- Do not collect or store SRB password, PIN, OTP or CAPTCHA. The user signs in directly in e-SRB.
- The app must distinguish **calculated**, **prepared**, **user-reported**, **portal-submitted**, and **portal-verified**. A local click or a user-entered reference is not proof that SRB accepted a return or payment.
- A read-only portal check is not a filing action. Final submission remains subject to explicit user authorization and a clear review checkpoint.

## SRB-only scope and isolation

- Changes in this workstream are SRB-only. Do not change FBR Goods, income-tax or other authority behavior as a side effect.
- If shared code must change, make the change backward-compatible and run the relevant cross-authority regression tests.
- Keep actual e-SRB submissions, payments, receipt validation and production rollout on hold unless the user separately authorizes the necessary live action and access is in place.

## SRB return schedules in plain language

The annexes are detail sheets that support the main SST-03 return. They are not four unrelated taxes. SRB's rules say the return and its applicable annexures are filed together, and the return totals are calculated from the relevant annex details.

- **Annex-C — sales/output:** services the business sold and its sales invoices, including relevant debit/credit notes. Example: a Sindh consultancy invoice to a customer goes in the sales detail. The resulting output tax feeds the return.
- **Annex-A — domestic purchases/input:** eligible domestic purchases used for taxable services. Example: an eligible local software subscription may be recorded here. Entering it does **not** automatically prove that its tax is legally creditable; the rules and evidence still have to be checked.
- **Annex-B — imports:** relevant imported-goods/customs declaration (GD) detail. This is distinct from a domestic purchase. The current TaxRocket checklist treats fixed assets separately; verify the current prescribed form and facts before claiming any input credit.
- Other schedules can apply (for example, Annex-E for specified capital-goods treatment and Annex-C1 for applicable collection-agent reporting). Applicability depends on the current prescribed return and the taxpayer's circumstances.

## Nil return / no invoices

Do not infer “nil return” solely because TaxRocket currently has zero invoice rows: the data may be incomplete or not imported yet. First establish whether there was activity and whether the taxpayer's return is genuinely a nil/no-tax-due case under the current SRB process.

SRB’s official e-SRB guide page says to choose **“File Null Return”** when nothing is due to pay; its filing steps place this after Declaration → Sales Tax on Services Return → tax-period selection. An SRB-hosted guide PDF also shows a “Null Return” control. A YouTube follow-up found the 15 May 2020 video “How to file SRB monthly Nil Sales Tax Return | Sindh Revenue Board” from Taxationist Corporate Consultants (not SRB); its auto-generated transcript appears to show a COVID-era no-business-period flow, but it is third-party, old and not current portal verification. No official SRB channel nil-return video surfaced. The official written guide does not settle all eligibility conditions, and the current 2026 production UI was not independently verified: direct fetches of e-SRB guide/helpdesk pages returned HTTP 500, while their indexed official content remains available. Treat all videos as historical context, not authority or confirmation that the option is live now or applies to a particular taxpayer. Until SRB or an authorized taxpayer confirms the current process, TaxRocket should:

1. clearly say that no invoices are recorded and that this alone is not proof of nil eligibility;
2. avoid presenting the regular invoice-based draft as a completed/ready nil return; the current local safeguard keeps safe read-only checks available but blocks guided invoice-based SST-03 filing for an empty worksheet;
3. offer the user a distinct nil-return route after confirmation, while allowing read-only checks; that route has not been implemented or live-verified;
4. automate the confirmed portal steps where reliable, pause if the portal differs, and require the appropriate review before final submission.

## Sources and scope cautions

- SRB's consolidated Act and Rules amended through 1 July 2026 are the governing starting point for this work; also check later applicable notifications and their effective dates.
- Official e-SRB filing guide page: <https://e.srb.gos.pk/HowtoeFile.aspx> (indexed text says “File Null Return” if nothing is due to pay; direct fetch currently returns HTTP 500).
- Official SRB-hosted e-filing guide PDF: <https://www.srb.gos.pk/srb/wp-content/uploads/2020/07/how-to-efile.pdf> (shows a Null Return control; the guide itself does not establish today's live UI or full eligibility).
- Third-party 2020 YouTube walkthrough: <https://www.youtube.com/watch?v=pUyPWuWIlq0> (Taxationist Corporate Consultants, not SRB; historical, auto-generated transcript, not authority/current portal confirmation).
- Official SRB Call Center: <https://www.srb.gos.pk/srb/call-center-3/> (says it handles individual taxpayer/e-filing queries; phone +92-21-99217800-09 and e.support@srb.gos.pk listed).
- Official SRB consolidated Act: <https://www.srb.gos.pk/srb/wp-content/uploads/2026/08/SSTOS_Act2011.pdf>.
- Official SRB consolidated Rules: <https://www.srb.gos.pk/srb/wp-content/uploads/2026/08/SSTOS_rules2011.pdf>.

## User's product direction

Minimize manual work while respecting SRB rules. Do not turn this safety principle into unnecessary manual work: research first, automate what is supported, retain clear provenance, and reserve user input for the facts, permissions and checkpoints that genuinely require it.
