# Phase 4 — manual PRA portal handoff

## Implemented

In the existing PRA preparation summary, the manual handoff section provides review and privacy guidance, points the user back to saved workpapers/evidence, and explains that the existing CSV is a sensitive review file, not an official PRA upload. The existing link opens the official PRA portal; the user signs in independently. This app does not request portal credentials or interact with PRA.

The section reads user-entered `PORTAL_EVENT` workpapers using the existing owner-scoped server action and displays the event label, date, reference, notes and optional linked-evidence filename. It never infers verification, submission, acknowledgement, PSID or payment/CPR from one another, from linked files, or from the local reviewed marker. It displays explicit no-record, loading and error states and supports reload. Entries remain editable and evidence downloadable in the existing invoices/evidence step, which the new button opens. No new database fields, new migrations or external calls were added. The list has the existing 500-record combined cap. Uploaded evidence is encrypted as already implemented; manually entered data in workpapers and downloaded CSV are sensitive ordinary text.

## Checks

- Full TypeScript, focused ESLint, dummy-config Next.js production build passed.
- `verify-pra-manual-handoff-ui.cjs`: event-only filtering, React text escaping, linked filename, navigation, empty state, refresh and failed fetch (mock action).
- `verify-pra-browser-postgres.cjs`: synthetic logged-in owner flow, manual PSID and CPR notes, no inference, portal link, local review reset, evidence, summary and CSV; passed in 1280x800 and 390x844 Chromium. No real portal login or filing was tested. `verify-pra-workpapers-postgres.cjs` passed owner isolation, concurrency and review reset. Synthetic cluster and app removed after tests.
- PRA unified, summary, workpaper, export, scenario and guidance checks passed. Sales-tax intake/return/rules, SRB return/rules, FBR/SRB local PostgreSQL module tests, sales tax review and flat income-route checks passed. Expected unauthorized/duplicate and rollback errors occur in negative tests. These are focused checks, not exhaustive full-app regression or real deployment verification.

## Boundaries

This completes the manual handoff UI for preparation; it is not a complete PRA filing implementation. Phase 3 final PRA tax computation remains incomplete and official annexure mapping remains unverified. Live PRA login, status synchronization, authorized submission, payment, and official upload are not implemented or tested. The user or adviser must verify current portal requirements and legal treatment before filing. Phase 5, real installation/migration/deployment and local PC handover remain to be done.
