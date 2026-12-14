# PRA rebuild Phase 2: presentation increment

Prerequisite: the PRA rebuild Phase 1 foundation patch on the uploaded Tier 0 project. This is an incremental patch, not a replacement for Phase 1.

## What changes

- Restyles the existing linked PRA return setup, sales and purchase invoice headers, review and figures pages. Adds a saved invoice count and check-to-invoice navigation.
- Restores checkmarks on visited rail steps. These checkmarks indicate navigation progress only, not validated tax data, return approval or portal readiness. The shared rail's optional `canNavigate` retains the previous behavior for other callers that do not set it.
- Labels the final step PRA Connect, clearly disabled. Preserves the previous manual guide and portal link inside an expandable section.
- Existing draft/scenario calculation, research and capital tools remain available in the figures panel; they are not verified return calculations. Persisted capital entries remain persisted; transient inputs do not.
- Warns that a local checklist marker is not approval and can miss an unseen change in another tab. No stale-review fix is included.

## Boundaries

This is a UI/navigation increment, not a complete conditional-special-case wizard. Conditional special steps and applicable-rule decisions require later verified implementation. Bank Intelligence stays as it was, pending user direction. No verified PRA liability, real connector, automatic submission, payment, approval guarantee, legal verification, migration, or backend rule changes are provided. The existing multi-entry browser-history navigation guard limitation also remains.

## Checks (isolated copy)

TypeScript; focused PRA jsdom tests with mocked actions; shared rail jsdom test including legacy behavior; shared/FBR and SRB rule/return scripts. Database-backed review checks were skipped where no DB was available. No real browser visual/E2E, production build, live portal, or end-to-end DB filing was verified.

Local check: after applying Phase 1 and this patch, run `npx tsc --noEmit --incremental false`, `node scripts/verify-pra-phase2-rail-ui.cjs`, `node scripts/verify-pra-return-shell-ui.cjs`, and `node scripts/verify-pra-scoped-invoice-ui.cjs`; then use the existing local app and an appropriate test draft to check the screens and navigation. Do not use this increment to file a return.
