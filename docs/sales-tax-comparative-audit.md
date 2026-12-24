# TaxRocket sales tax audit • 21 December 2026

## Decision

Describe PRA to customers as **monthly preparation and evidence review**. A user can prepare records, examine assumptions and open a separate sign-in window with compatible agent source. They cannot obtain an approved PRA payable or transfer a return through that window. FBR Goods has the strongest implemented portal integration of the three. SRB has a structured worksheet, approval and guided portal comparison. None of these observations certifies a live filing.

Scope covers the working tree including local edits and untracked files. Evidence comes from source, local test execution and inspection of the unpacked Electron archive. No authenticated portal, actual submission, payment, installed EXE, production configuration, tax-law validation or observed user session was tested. UX findings are a walkthrough of implemented controls and state transitions. Visual layout, keyboard interaction, screen-reader behavior and mobile usability remain unverified.

## Project and data flow

TaxRocket combines a Next.js web application, server actions, Prisma persistence and a separate Electron desktop app. Income-tax and wealth workflows also exist. Their IRIS coverage cannot establish sales-tax coverage. The relevant boundaries are the saved business, authority, period, supporting records, computed result, user approval, agent job and external acknowledgement. Each answers a different question about what the user has done.

1. The shared wizard handles business, authority, month and setup review. Selecting PRA replaces other selections. Selecting another authority removes PRA. Saved mixed selections are filtered on new setup. PRA has a dedicated start action and a choice for overlapping preparation drafts. See components/tax/sales-tax/sales-tax-wizard.tsx lines 253–254, 985–991, 1053–1091 and 1630–1659.
2. Prisma separates SalesTaxProfile and SalesTaxFiling from general uploads, bank transactions and invoice matches. SRB has SrbBankEvidence. PRA adds preparation drafts, statements, transactions, evidence links, workpapers and capital plans/entries. See prisma/schema.prisma lines 700–1121. This separation explains why a saved filing, a draft and its evidence can have different lifetimes.
3. FBR computation starts in lib/sales-tax/compute-return.ts:117. SRB has an independent engine in srb/compute.ts:119 and a Rule 22 summary at line 67. PRA has independent arithmetic and review machinery. Its rollout.ts explicitly disables tax rules, return calculation and payment. Enabling a constant alone would leave material functionality missing.
4. The desktop boundary matters. A local draft may be current while the portal account or month differs. A browser launch cannot establish authentication. An agent confirmation cannot prove payment. Keep these states separate in history, support tooling and screen labels.

## Comparable scope

The following eight milestones are an audit rubric for the monthly journey. A yes means the named behavior exists in source. It gives no assurance about legal accuracy, live portal acceptance or production flags. The first four milestones intentionally measure basic preparation, without assuming equivalent depth.

| Milestone | FBR Goods | SRB | PRA |
|---|---|---|---|
| Create and reopen a monthly case | Yes | Yes | Yes |
| Capture sales and purchases | Yes | Yes | Yes |
| Review invoice issues | Yes | Yes | Yes |
| Import and review bank activity | Yes | Yes | Yes |
| Produce an authority return through a dedicated enabled calculation engine | Yes | Yes | No |
| Approve a current calculated return before Connect | Yes | Yes | No |
| Build an authority-specific portal field map | Yes | Yes | No |
| Run a return-aware desktop portal review | Yes | Yes | No |

**PRA covers 4 of 8 shared milestones.** This count cannot measure engineering effort, quality or percent remaining. In particular, bank review is narrower, and the last four milestones depend on one another. The comparison excludes automatic submission and verified payment because those are unsuitable common baselines. It also excludes annual views, amendments and live writes. FBR and SRB have separate annual-view components. No equivalent PRA step appears in the monthly rail.

## FBR Goods

The application separates workbook parsing, manual invoices, invoice checks, bank classification and reconciliation, figures, return computation, review and Connect. Trace support and spreadsheet export offer alternative ways to inspect or carry data. See lib/sales-tax/{workbook,invoice-checks,bank-reconcile,compute-return,fbr-portal-map,fbr-xlsx-export}.ts.

The review screen distinguishes an existing approval from one invalidated by edited files or figures (review-step.tsx:243–285). The wizard checks approval before entering Connect (sales-tax-wizard.tsx:1896). This gives the user a clear recovery path after edits. Excel download is useful when the desktop path is unavailable.

The desktop driver samples the current screen, checks login and identity indicators, compares STR-7 rows and supports a dry run. Live entry requires a separate switch. The planner looks for editable inputs, then reads values back with an absolute tolerance of one unit. The driver records verification counts and pauses for review, payment and final confirmation. Its final submitted flag uses a banner. See tr-filing-agent/iris-sales-tax-driver.js:95–179, 262, 334–418, 436–476 and 487–551. A banner alone does not establish a receipt bound to the correct taxpayer and period.

**UX judgment:** strongest path for a user with prepared records. The introduction promises to send approved figures, while later text depends on live mode (fbr-connect-step.tsx:481–482, 713–745). Put the current mode at the top. Show which lines were compared, written, skipped and failed readback, with a direct route to the affected input. Explain the tolerance in the unit displayed to users.

## SRB

SRB resumes from saved state, checks whether users can leave a step and requires current approval for Connect (srb/srb-flow.tsx:72–104, 268–307, 497–505, 695 and 793–826). The monthly flow includes entries, figures, worksheet and review. Dedicated modules cover continuity, amendments, bank intelligence, verification, withholding documents, portal packs and exports. Status/evidence mutation availability depends on SRB_STATUS_EVIDENCE_ENABLED and environment (lib/sales-tax/srb/rollout.ts). Check actual deployment settings before promising these controls.

The driver probes e-SRB, handles mismatches and requests manual comparison of SST-03 and annexes, payment and final confirmation. It returns submitted=false and submissionReviewRequired=true even if it finds submission text or a candidate reference (srb-portal-driver.js:491–645). This is a meaningful safeguard. The dry-run log calls the portal map row count “verified” at lines 558–562. Counting planned rows does not prove every portal value matched. Replace that message with “rows in worksheet” and report actual comparison outcomes separately.

**UX judgment:** well structured for a repeat filer. Resume behavior and explicit separation of reported payment from official confirmation are useful (srb-connect-step.tsx:638–647). First-time users must interpret form names and manually compare two applications. Present a short checklist with worksheet values next to the matching portal labels. Keep the final reference and payment evidence as separate tasks.

**Reproduced discrepancy:** the synthetic credit dated 2026-09-04, description “unidentified”, amount 1,000, received CUSTOMER_RECEIPT where the regression expects OTHER (scripts/verify-srb-bank-intelligence.cjs:56,102). This proves a suggestion mismatch. It does not prove automatic posting or a changed tax result. Decide the intended fallback, show the reason and confidence, and verify that an unconfirmed ambiguous credit cannot change computed turnover. Rerun the complete script since the assertion stops later checks.

## PRA deep dive

### What users can retain and review

- Monthly setup can link a compatible preparation draft. The local consistency check requires the owner, PRA authority, draft status, registration and matching period (lib/sales-tax/pra/connect-local-context.ts). The check cannot identify the person signed into the portal.
- Sales and purchases have direction-specific workpapers. The sales step also supports conditional withholding. Evidence changes propagate across editors. There are separate invoice arithmetic, sheet import, grouped export and annexure preparation modules. Review totals and evidence can support manual work without constituting an approved return.
- The bank workflow supports CSV and XLSX. README lines 383–385 document the 2 MiB cap, first worksheet, rejection of formulas, formatted text, optional labels, discarded statement bytes and up to 100 recent activity entries. Cross-period purchase allocation falls short of SRB. The separate optional supporting-document extraction sends the selected file to Gemini. Show these boundaries before upload and retain the original independently when needed.
- Draft calculation handles selected source amounts, exclusions, credits, caps and remaining/excess/balanced outcomes. It rejects missing amounts and requires a withholding basis. Its rounding is explicitly an assumption (lib/sales-tax/pra/draft-calculation.ts:39–99). A correct arithmetic example does not establish tax eligibility. README lines 391–395 identify outstanding ordering, capital transitions and collection-credit questions. These are project-recorded open questions, without independent legal conclusions here.

### Where PRA breaks down

| Priority | Evidence and user impact | Recommended acceptance criterion |
|---|---|---|
| Release blocker for desktop sign-in | Source main.js:70–71,1571 requires pra-portal-window.js. The inspected dist/win-unpacked/resources/app.asar lacks that module and its main.js lacks pra-portal. The FBR and SRB drivers matched source byte for byte. | Build from tracked source, install on a clean Windows profile, open the exact link from the web UI and verify the visible sign-in window. Reject incompatible builds in release checks. |
| Release blocker for calculated returns | pra/rollout.ts and pra-return-flow.tsx:255–261 explicitly withhold verified calculation and approval. | Authorize a defined set of supported cases only after rule review, dated examples, boundary testing and a reproducible worksheet. Explain unsupported cases individually. |
| Release blocker for connected filing | connect-packet.ts:63–96 caps workpapers and capital arrays at 500 each. It carries invoices, withholding and a capital plan count. No verified portal map or return-aware PRA job is produced. | Test 500 and 501 records, show a useful error, require current approval and recheck the linked business, filing, snapshot, authenticated taxpayer and period together before any transfer. |
| High UX | The rail uses visit history for checkmarks. Continue checks busy/loading state, allowing navigation to sign-in without resolved checks or approval (pra-return-flow.tsx:186–210,263). No transfer occurs. | Separate Visited, Needs review and Ready. Keep standalone sign-in available from incomplete drafts under its own label. |
| High UX | Leaving Figures triggers a loss warning based on the step itself, including after a read-only visit (lines 120,165,180,188). | Track edited temporary values. Test clean visits, edits, save, discard, browser Back and reload. |
| High UX | Figures presents saved amounts, draft assumptions, manual calculation, scenarios, capital ledger and guidance under one step. Review repeats unavailability. | Put saved totals and outstanding exceptions first. Label temporary tools clearly, separate saved ledger changes, and provide a preparation summary as the final deliverable. |
| Medium UX | Reopening initializes at SALES (line 67). The delete prompt describes detaching and retaining records in the legacy draft list (filing-list.tsx:50–51). | Offer resume at the last meaningful task. Label removal as unlinking when records remain, with a direct link to retained records. Verify persistence against the database. |

### Agent and release implications

The web link is taxrocket-connect://pra-portal (pra-connect-step.tsx:29). The component explicitly says no sign-in verification, transfer, autofill, submission or payment occurs. The readiness panel is under Local preparation details. The source preparation action and local review token do not authorize a job. The README describes a restricted nonpersistent window, so external redirects require compatibility testing. Never infer authenticated support from the synthetic fixture.

The project includes TR-Filing-Agent-Setup-1.0.6.exe. The adjacent unpacked archive was inspected directly. The installer payload and deployed download were not inspected. lib/tax/desktop-installer.ts prefers a configured file and otherwise selects the newest local EXE by modification time. The Windows download route returns 501 under configured GCS mode and 404 without an installer. This affects all three authorities. Publish a versioned capability manifest and test the downloaded artifact. The PRA launcher was untracked at inspection, so confirm it is included in the release source.

## Verification ledger

Node 22.19.0 ran the matching verify-pra-, verify-sales-tax- and verify-srb- CJS scripts excluding names containing postgres or connect-fixture, with test concurrency 3. TAP reported **119 tests, 114 passed, 5 failed**. TAP counts include nested tests. They are not feature completion counts.

1. verify-pra-staging-disabled required PRA_TEST_DATABASE_URL for its isolated regression database.
2. verify-srb-browser-local refused to run without an isolated local database.
3. verify-srb-evidence-maintenance also stopped at its isolated database guard.
4. verify-sales-tax-uploads failed one of 107 checks. Lines 496–500 match serverComponentsExternalPackages literally. next.config.mjs uses serverExternalPackages with pdfkit and exceljs. Update the assertion and inspect the built client bundle separately. The failure alone proves no browser leak.
5. verify-srb-bank-intelligence produced the unidentified-credit discrepancy above.

Separately, verify-pra-connect-fixture passed local synthetic cases for identity, period, status separation, errors, duplicates, redirects and session isolation. It contacted no PRA service. Fifteen PRA PostgreSQL-named scripts were excluded. Database-backed persistence, concurrency, browser journeys and production packaging therefore remain open verification work.

## Recommended sequence

1. Fix the agent distribution mismatch and make the PRA endpoint read “Open PRA sign-in”. Keep “Preparation only” visible from authority selection through history. Correct the SRB verification count and resolve the unidentified-credit regression.
2. Make PRA review useful today. Display outstanding records, missing evidence and duplicate candidates with row-level fixes, export options and a clear saved-versus-temporary distinction. Remove unconditional loss warnings.
3. Run isolated database and browser suites. Observe first-time and returning filers on desktop and narrow screens using the same cases across authorities. Measure wrong turns, abandoned steps, recovery after edits and whether users can correctly describe what was saved, submitted and paid.
4. Implement and validate supported PRA calculations, then bind approval to the exact input and rule versions. Invalidate it after relevant changes. Only then add authenticated read-only matching, duplicate handling and supervised field entry. Keep payment and acknowledgement independently evidenced.
