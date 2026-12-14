# PRA rule verification and filing blockers — 5 December 2026

Status: the current research pass is complete and documented, with unresolved source and interpretation gaps listed below. This is not a completed legal verification or final return calculation. No legal sign-off, live portal integration, payment, or deployment. This is not tax advice.

## Input cap: period-sensitive evidence

- The government Punjab Laws search index for the [Punjab Finance Act 2020](http://punjablaws.gov.pk/laws/2762.html) records the then-80% section 16C limit and the Authority's power to exclude persons or classes by notification. This is historical and does not itself establish the 2026 rule. Direct retrieval of other Punjab Laws pages was unsuccessful during this review; search-index material is not a substitute for obtaining the gazette and current law.
- The user-provided 2026–27 compilation, PDF pp. 98–99, states 80% and footnotes a 2022 substitution of 90% for 80%, followed by the 2026 replacement of 90% by 80%. Its official provenance is unverified, and the edition name does not establish continuing applicability or completeness.
- A [third-party reproduction of the Punjab Finance Act 2026](https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf) and the independent [2026 Riaz Ahmad & Company Finance Act commentary](https://www.racopk.com/FINANCE-ACT-2026.pdf) support the 90-to-80 change; the latter says the Finance Acts generally commenced 1 July 2026, subject to exceptions. A [2026 Finance Bill](https://sldsystempk.com/view/uploads/documents/finance_act/Punjab%20Finance%20Bill,%202026.pdf) is a proposal and is not proof of enactment.
- The scenario UI now conditionally illustrates 90% for the contained 2025-07-01 to 2026-06-30 research window, and 80% for 2026-07-01 to 2027-06-30; outside or across those windows the cap illustration is unavailable. These are deliberately limited research windows, not claims the rules were in force throughout or predictions about future amendments. The input must be separately assumed eligible. A user-selected rate still only produces arithmetic: the cap example applies that one scenario's output rather than aggregating a return period. It does not implement eligibility, notification exclusions, statutory rounding, other adjustments, or liability.
- Section 16CC in the compilation says 12 equal monthly instalments for capital goods, machinery and fixed assets, notwithstanding section 16C and subject to section 16B. How to implement interactions, commencement, residual paisa and eligible classifications requires legal and portal verification; existing 12-way display is explicitly not a filing schedule.

## Other unresolved gates

1. Obtain the gazetted current Act, all applicable subsequent amendments, PRA notifications/exclusions, and confirm service classification, effective dates, input eligibility, reduced-rate restrictions and rounding. Consult qualified PRA counsel/tax adviser for documented sign-off.
2. Original signed withholding notifications `/845` and `/846` and clarification of Rules 3 and 5A remain unavailable; secondary sources conflict about numbering. Do not implement automatic withholding based on these assumptions.
3. Confirm current return deadlines, extensions, Annex C applicability and nil/revision rules for each taxpayer. The [official 2017 Annex C notice](https://e.pra.punjab.gov.pk/templates/notification_filing_of_annex_c_05_07_2017.pdf) and [2024 Iris FAQ](https://e.pra.punjab.gov.pk/templates/PRA_Iris_Sales_Tax_Return_FAQs.pdf) are historical, not proof of current portal rules.
4. There is no PRA submission action/driver or confirmed return-filing API in this application. The [official POS/e-IMS manual](https://e.pra.punjab.gov.pk/templates/POS_COMPONENT_and_eIMS_User_Manual.pdf) concerns invoice monitoring, not proof of a return-submission API. Determine an authorized interface and test access with PRA; obtain redacted current Form 35, Annex C, verification and submission screenshots or official filing API specifications. Never request passwords, PINs, or OTPs.
5. Map portal field formats, annexure reconciliation, rounding, nil/amended return, human authorization, submission result and acknowledgement; distinguish verification, submission, PSID, payment and CPR. Define error recovery, idempotency, audit, secrets protection and duplicate-submission safeguards, then test with authorization in a genuine staging environment.
6. Apply migrations and validate backup/restore on the actual staging infrastructure; perform regression and security testing, obtain release approval, then deploy. Synthetic local tests do not establish production readiness.

## Local changes and checks

- Modified only the optional PRA client-side illustration and its focused tests. Existing rollout switches for authoritative tax rules, return calculation, portal submission and payment remain disabled; no existing return is populated.
- `node scripts/verify-pra-scenario-tools.cjs`: passed, including valid/invalid dates, cross-boundary refusal, 80%/90% arithmetic and unsupported cap.
- `node scripts/verify-pra-scenario-ui.cjs`: passed, including 90% to 80% period switching, clearing stale result and refusing cross-boundary cap.
- `node scripts/verify-pra-research-guidance.cjs`: passed. Focused ESLint passed. These are offline synthetic checks only, not real staging, full app type-check, legal verification, or portal testing.

## Further search: original-source blockers

- Rechecked the government [PRA downloads index](http://pra.punjab.gov.pk/Download/Index); the search index lists an older 2022–23 Act edition, but direct fetching failed. The indexed official [Punjab Laws consolidated Act](http://punjablaws.gov.pk/laws/2506.html) shows 90% and 2025 amendment footnotes; it cannot be assumed to include the 2026 Finance Act because its available text does not reflect the 2026 change.
- Exact originals still needed: **PRA/Orders.06/2021/845** and **PRA/Orders.06/2021/846**, both dated **10 July 2025**. The [Yousuf Adil August 2025 bulletin](https://yousufadil.com/wp-content/uploads/2025/09/Tax-Bulletin-August-2025.pdf), p. 17, assigns 845 to withholding Rule 5A and 846 to adjustment Rule 3, and explicitly flags the withholding Rules 3/5A interaction. Other secondary material and the user compilation have used the numbers differently; no original signed notification obtained, so no final attribution or automated withholding determination is safe.
- A separately hosted [scanned copy described as the Punjab Finance Act 2026](https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf) remains a non-government-hosted reproduction; we have not established its provenance against the official gazette or checked all later amendments/exemptions. The official PRA index failed to load in our fetching tool. Source and legal-signoff blockers remain open.

## Filing flag removal

At the user’s request, removed the unused `PRA_PORTAL_SUBMISSION_ENABLED` constant from `rollout.ts` and updated the focused test. It did not guard an implemented submission path; its removal does not enable or create filing. Historical phase records above reflect the configuration at the time they were written.
