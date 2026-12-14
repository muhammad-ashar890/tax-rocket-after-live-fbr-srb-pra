# Filing Engine + Dashboard Analysis

**Scope:** Static source review of the income-tax filing workflow and `/tax/dashboard` only. No source code was changed and no live FBR/IRIS behavior was tested. This is an engineering assessment, not tax/legal advice or a compliance certification.

## Executive summary

| Area | Assessment | Main concern |
|---|---|---|
| Income-tax filing engine | **Strong workflow controls; pilot-grade** | TY2026/supported-route limits and unresolved surcharge/live-portal behavior remain material; packet approval must not be described as a filed return. |
| Dashboard | **Useful high-level overview; status/telemetry gaps** | The dashboard can mislabel an active draft as approved, counts filed filings as “Ready to file,” and calls draft updates “recent activity.” |
| Performance / operations | **Fine for small pilot data; needs scale guardrails** | Dashboard loads every draft and does per-approved-draft integrity checks without pagination or aggregation. |

## 1. Filing engine

### Workflow and good controls

The income-tax flow is organized as setup → evidence upload/review → bank/ledger review → reconciliation → route-specific tax calculation → approved, versioned filing packet → local filing-agent handoff. Important safeguards found in the source include:

- Filing actions resolve the signed-in user and scope draft reads/writes by ownership (`app/actions/filing.ts`).
- Draft input is validated server-side; the filing action rejects unsupported tax years and resolves the allowed TY2026 income subcategories.
- `validateFilingCompleteness` checks persisted documents, bank accounts/statements/transactions and relevant evidence instead of trusting wizard-local “step complete” flags (`lib/tax/filing-completeness.ts`).
- Filing status and approval logic are centralized (`lib/tax/filing-status.ts`). Current approval checks the calculation, exact-zero Mizan reconciliation, reviewed documents and transactions, and latest approved packet.
- Filing packets are versioned and have an approval hash/snapshot model in Prisma (`FilingPacket` in `prisma/schema.prisma`).
- Middleware protects `/tax/*`, while server actions still perform their own session/ownership checks (`middleware.ts`, `app/actions/filing.ts`).

These are solid design choices for a human-reviewed tax workflow: unsupported or unreviewed inputs should block, and a UI progress indicator should not be treated as the source of truth.

### Main engine risks / limits

1. **Production readiness remains bounded by statutory and portal validation.** The repository’s existing `ENGINE_ANALYSIS.md` records the open TY2026 Section 4AB surcharge/readback issue and warns that offline contract tests are not proof of live IRIS behavior. Route validation should remain explicit and per-combination; an approved packet is not a successfully submitted return.
2. **Supported scope is intentionally narrow.** The action layer currently supports TY2026-specific selection logic. The UX should keep unsupported year/filer/source combinations clear and provide a safe manual fallback instead of letting users assume they are covered.
3. **Approval is a workflow state, not legal correctness.** Strong gates show that configured evidence and system checks passed; they do not certify the interpretation of tax law, the validity of evidence, or successful portal acceptance.
4. **Status meanings need care.** `getCurrentApprovalState` treats a `FILED` draft as currently approved immediately (`lib/tax/filing-status.ts:161–164`). That may be appropriate for preserving completed history, but consumers must distinguish “filed” from “ready to file.” The dashboard currently does not do so in its KPI count (see below).

For additional source-level risks across the desktop agent and sales-tax modules, see the repository’s existing `ENGINE_ANALYSIS.md`; this focused review did not re-audit every sales-tax route.

## 2. Dashboard review

### What works

- The dashboard is server-rendered behind a session check; it scopes drafts and notifications to the signed-in user (`app/tax/dashboard/page.tsx`).
- It derives approval state through centralized helpers and rechecks completeness/reconciliation for unfiled drafts that look approved, rather than blindly displaying raw `draft.status`.
- It separates active drafts and approved drafts and gives the user direct links to resume or reopen a filing.
- The dashboard has a clear navigation shell, progress indicator, profile/context panel, and basic notification summary.

### Findings

#### P1 — Mixed active + approved drafts can produce the wrong right-panel state

`app/tax/dashboard/page.tsx:144–179` picks the most recently updated **active** filing first, then passes the dashboard-wide boolean `approvedDrafts.length > 0` into `DashboardInfoPanel`. In `components/tax/dashboard-info-panel.tsx:127–170`, that global boolean controls both the status badge and button label/link behavior. Therefore, if a taxpayer has one active draft and a different approved draft, the panel can show **“Approved” / “Open Approved Filing”** while its link points at the active draft’s id. This conflicts with the hero area, which correctly prioritizes “Continue Filing” for an active draft.

**Suggested fix:** derive a status for the *specific* `primaryFiling` (or pass separate active/approved selections) and base the panel badge, button text, and delete action on that selected record. Add a regression test with one active and one approved draft.

#### P1 — Filed drafts inflate “Ready to file”

The dashboard puts all drafts for which `isCurrentlyApproved` is true into `approvedDrafts` (`app/tax/dashboard/page.tsx:115–121`). The centralized helper returns true immediately for `status === FILED` (`lib/tax/filing-status.ts:161–164`). The KPI then displays `approvedDraftCount` under **“Ready to file”** (`components/tax/taxpayer-dashboard.tsx:183–191`). A filed return is not ready to file again, so this number can overstate pending work and mislead the taxpayer.

**Suggested fix:** split the concepts into `readyToFile` and `filed` counts; keep filed drafts visible in history/continuity but exclude them from the ready KPI and “Open Approved Filing” choices unless explicitly presented as filed records.

#### P2 — “Recent activity” is a list of draft `updatedAt` dates, not activity events

`app/tax/dashboard/page.tsx:168–173` constructs one item per draft using `updatedAt` and a generic “Filing draft updated” label. It does not query an event/audit stream or filter timestamps to the recent period. The card calls the items “Events in the last few days” (`components/tax/taxpayer-dashboard.tsx:193–200`), but old drafts may be included and a meaningful action (upload, approval, packet generation, filing) is not identified.

**Suggested fix:** use `TaxAuditEvent`/notification events with event type and timestamp, filter/order by a defined recent window, and show a real empty state. If that is not ready, rename the module to “Recent filings” and describe the `updatedAt` semantics honestly.

#### P2 — Hard-coded deadline dates may become stale or imply a guaranteed statutory deadline

`components/tax/dashboard-info-panel.tsx:190–202` always shows September 30 for an individual return and December 31 for company/AOP, while only the displayed tax year changes. There is no deadline/rule source or extension handling in this component. Tax deadlines can be amended, so a hard-coded date should not be presented as authoritative without a maintained, dated source.

**Suggested fix:** store deadline data in a versioned/date-aware rules source, label estimates/official notices, and support extensions or an “official deadline not confirmed” state.

#### P2 — Dashboard query/check work grows with every draft

`app/tax/dashboard/page.tsx` fetches all drafts and their document/transaction status rows with no visible page limit. It then runs completeness and authoritative-reconciliation validation in parallel for every currently approved, unfiled draft (`:88–113`). Since completeness itself reads multiple related tables, dashboard latency and database load will grow as users accumulate drafts.

**Suggested fix:** cap/paginate dashboard cards; aggregate lightweight status in the primary query; cache/reuse a current validation result only if it is revision/fingerprint-bound; preserve authoritative revalidation at packet approval and agent start.

#### P3 — “Mizan Resolved” is a simplified display

The info panel displays “Resolved” when the stored `reconciliationStatus` equals `RESOLVED` (`components/tax/dashboard-info-panel.tsx:148–155`). The centralized approval predicate also requires the gap to be exactly zero, and the dashboard separately runs authoritative reconciliation for approved drafts. Thus the panel label can be more optimistic than the full current approval result if stored status and computed integrity diverge.

**Suggested fix:** pass a verified reconciliation result (including gap/currentness) to the panel, or label it as the stored status and link to the detailed reconciliation step.

## 3. Recommended order

1. Fix the mixed-draft right-panel selection bug and add a regression test.
2. Split `FILED` from `READY_TO_FILE` in dashboard counts and buttons.
3. Replace draft-update pseudo-activity with real audit events (or rename it).
4. Put deadlines behind an explicitly maintained, year-aware rules source.
5. Paginate/limit dashboard data and measure query counts with multiple drafts.
6. Keep income-tax live portal/surcharge limitations and supported-route boundaries visible in product copy; do not imply successful submission based on packet approval.

## Verification note

This was a static read of the filing actions, completeness/status helpers, dashboard route/components, and Prisma filing models. I did not change code, install dependencies, run the Next.js app, run the full verification suite, or test against IRIS/FBR. Findings above are code-path observations, not production telemetry.
