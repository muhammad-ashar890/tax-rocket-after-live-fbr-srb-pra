# PRA rebuild phase 1 — foundation only

Baseline: the project extracted from the supplied `TaxRocket-phase5-pra-tier0 (2).txt` ZIP, not a live PC checkout. No schema migration, deployment, data deletion or change to FBR/SRB components. This phase does not replace the preparation-only screens, enable filing, calculate tax or repair the known stale-review defect.

## Boundary and data map

- The shared sales-tax wizard creates a monthly PRA return using `startPraReturnAction`, then loads it with `getPraReturnAction` and renders the PRA return shell in the same wizard. Existing business/profile, filing lists and FBR/SRB routes remain shared; do not delete their wiring.
- `SalesTaxFiling` connects to `PraPreparationDraft`; owner-scoped drafts, workpapers, encrypted evidence, bank rows/evidence links and capital-plan records have related storage. No existing draft is to be silently merged, overwritten or deleted. Any future model replacement needs a specific data-preserving transition and tests.
- `pra-return-flow.tsx` currently composes the PRA preparation components. The step IDs now live in `pra-wizard-steps.ts` so future PRA screen changes can refer to names rather than scattered numeric indices. The existing labels, order and behavior deliberately stay unchanged in this phase.
- Bank intelligence requirements have not been specified by the user; no bank feature or screen redesign is included.

## Safety and limitations

- A previously reproduced multi-tab race lets a token refresh absorb an unseen concurrent change; the local review marker is not a reliable approval. This patch does not claim to fix it. A later review phase must bind approval to the exact data actually displayed and test the concurrent scenario.
- Current PRA calculations are conditional arithmetic, not verified filing figures. Actual PRA invoice/annexure mapping, portal integration, submission and payment remain unimplemented or unverified.
- Official source provenance alone does not establish applicability to a different period or supersession. Verify rules for the relevant tax period; do not transplant SRB tax logic into PRA.
- The current historical-navigation fallback has a previously observed simulated multi-entry history limitation; this phase does not claim a fix.
- Phase 1 refactoring is intentionally not a visible screen redesign. It is a foundation for subsequent phases; passing focused tests cannot establish a real browser, database, AI provider or portal journey.

## Focused checks

`node scripts/verify-pra-wizard-foundation.cjs` checks IDs, labels, order and invalid lookup. `node scripts/verify-pra-return-shell-ui.cjs` uses mocked server actions and jsdom to exercise the existing shell and navigation. Shared wizard/FBR/SRB checks and TypeScript are reported separately when run. None establishes end-to-end production readiness.
