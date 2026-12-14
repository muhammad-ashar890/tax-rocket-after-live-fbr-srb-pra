# PRA Tier 0 defect fixes — review-state digest and the saved-evidence link (9 December 2026)

Two confirmed defects in the PRA preparation flow were fixed. No PRA tax rule was added, no feature
flag was introduced, no schema migration was written, and no portal, production system or AI provider
was contacted. Everything below was verified against synthetic data only.

## Defect 1 — a document chosen from the reuse picker never reached the invoice

**Symptom.** In *Invoices & evidence*, choosing a document already saved in the draft displayed it in
the panel, but the invoice was still saved with `evidenceId: null`. The link never reached the
database, so reopening the invoice showed no document and the evidence stayed unlinked.

**Cause.** `PraInvoiceDocument` owned the choice locally (`savedDocument` state) while the persisted
link lives in the parent form (`evidenceId` in `pra-manual-workpapers.tsx`). The upload path reported
upward through `onEvidenceUploaded`; the reuse path did not report at all.

**Fix.** The panel is now controlled for this one value:

- new props `linkedEvidenceId?: string` (parent-owned link) and `onLinkedChange?: (evidenceId) => void`;
- an effect mirrors the parent's link into the panel, so clearing the picker clears the panel and
  reopening an invoice that already has a link shows that document;
- `selectSavedFile()` reports the chosen id upward (and `""` when the picker is cleared);
- the parent stores it in the form state that `savePraWorkpaperAction` already receives.

Server behaviour is unchanged: the action still rejects an evidence id that does not belong to the
same draft (`BAD_EVIDENCE` → "Evidence is not available…"). The panel copy now says the link is stored
when the form is saved, instead of implying the click alone saved anything.

## Defect 2 — the local review marker could be set on data the reviewer never saw

**Symptom.** With a draft open in one tab, a change saved elsewhere — another tab, an import, another
month of the same business — left the first tab able to click *Mark local checklist reviewed* and
record a marker for data it had never displayed.

**Cause.** Every mutation path clears `reviewedAt`, and row locking serialises writes, but nothing
checked *which version of the data the reviewer's screen was showing*. The marker was a statement
about a state the screen might no longer hold.

**Fix — a review-state digest.**

- `lib/sales-tax/pra/review-token.ts`: `computePraReviewStateToken(client, draftId)` hashes the
  draft's `updatedAt` plus the row counts and newest `updatedAt`/`createdAt`/`revision` of its
  workpapers, evidence, evidence links, bank statements and bank rows — sha256, first 32 hex
  characters. It takes a Prisma transaction client, so it works inside a locked transaction. It
  returns `null` when the draft row is missing, so no token is ever minted for a draft that does not
  exist. No amounts, no document contents, no secrets.
- `getPraPreparationDraftAction` returns `stateToken` alongside the draft (computed before the rows
  are read). New `refreshPraReviewStateTokenAction(draftId)` re-issues it, owner-scoped.
- `markPraPreparationReviewedAction(draftId, expectedStateToken)` requires a 32-hex digest and
  compares it **inside** the `SELECT … FOR UPDATE` transaction, before any write. A mismatch is
  refused with "This draft changed after you loaded it. Reload the current data, review it again,
  then mark the checklist reviewed."; an absent or malformed digest is refused with "Reload this
  draft before marking the checklist reviewed…". Nothing is written on refusal. On success the digest
  is stored in the `PRA_PREPARATION_LOCAL_CHECKLIST_REVIEWED` audit metadata, so the marker records
  which version was reviewed.
- Both UI callers send the digest they hold and, on refusal, re-read the draft *before* surfacing the
  reason, because the re-read clears the message slot.

Nothing is persisted for the digest itself: it is computed on demand and only appears in audit
metadata, which is why no migration was needed.

### Keeping the digest honest without blocking the owner's own work

A digest taken only at first load would refuse legitimate work, because the owner's own saves change
the data. The rules implemented:

- The legacy workspace refreshes the digest after the draft-list refresh that follows nearly every
  mutation, and **awaits** it, so the screen never accepts another action while it still holds the
  pre-save digest.
- *Mark local checklist reviewed* is disabled while a refresh is in flight (`reviewSyncInFlight`), so
  a click can never race a refresh and carry an out-of-date digest.
- Child components that write report upward: `PraManualWorkpapers.onChanged` (invoice saves, deletes,
  sheet imports) and, added here, `PraCapitalLedger.onChanged` (create plan, record month, void
  month, void plan — all of which clear `reviewedAt` server-side). Without the ledger callback the
  digest went stale after capital planning and the marker was refused; the legacy browser suite
  caught this, and it is the reason the callback exists.
- The mark action never refreshes the digest itself. Refreshing immediately before marking would
  hand out a current digest for data the screen had not rendered and defeat the protection.
- The wizard shell (`pra-return-flow.tsx`) re-reads the draft on every step change and when the tab
  regains focus, so its digest is refreshed by the same read that renders the review step.

Residual, stated plainly: a change made by another session in the milliseconds between one of this
screen's own writes and the digest refresh that follows it would be absorbed into the new digest.
Closing that fully would need every mutating action to return the post-write digest; that was not
done here because it changes eleven action signatures for a millisecond window.

## Tests

**New** `scripts/verify-pra-review-state-token-postgres.cjs` (isolated PostgreSQL): missing and
malformed digests refused with nothing written; a fresh digest marks the checklist and is recorded in
the audit metadata; a digest is single-use (replay refused); the reported reverse order — save
elsewhere, then review on a stale screen — is refused; six mutation kinds each invalidate a prior
digest (save invoice, delete invoice, import sheet, upload evidence, delete evidence, save business
notes); the linked evidence is stored on the invoice and a foreign `evidenceId` is refused; another
owner can neither read nor use a digest.

**Updated**: `verify-pra-return-shell-ui.cjs` (the shell must send the digest it was given),
`verify-pra-review-freshness-postgres.cjs` (marks now use a freshly issued digest),
`verify-pra-invoice-upload-ui.cjs` (the reuse picker reports the link, clearing reports `""`, an
empty evidence list hides the picker, a stored link re-shows the document), and
`verify-pra-workpapers-postgres.cjs` (loads the real digest module instead of an empty stub).

**Results, 9 December 2026** — local production build of this source, embedded PostgreSQL 19 on
`127.0.0.1:55432/pra_regression`, headless Chromium, synthetic users and documents only:

- `tsc --noEmit`, `eslint` on every changed file, `next build`: exit 0.
- PRA non-browser suites: **33 of 33 pass**.
- PRA PostgreSQL suites: return foundation, workpapers, invoice import, capital ledger, review
  freshness, review-state digest: **all pass**.
- PRA browser suites: legacy workspace (1280px), monthly flow (1280px and 390px), history guard,
  flag-free smoke: **all pass**.

**Not run, and why**: real Firefox and Safari (not installed here), physical mobile devices, the
`scripts/ui/*` matrix and the FBR/SRB/income sweeps (unrelated to these two defects; per the standing
instruction these are reserved for a shared change or a release), any real PRA portal, and any real
Gemini key (extraction stays consent-gated and untested against the live provider).

## Unchanged and still out of scope

No PRA rule catalog, no tax calculation, no submission and no payment. `PRA_TAX_RULES_ENABLED`,
`PRA_RETURN_CALCULATION_ENABLED` and `PRA_PAYMENT_ENABLED` remain declared but unread, and no portal
submission flag exists. The 13 pre-existing `reviewedAt: null` mutation paths remain the first line of
defence; the digest is a second, screen-aware check on top of them, not a replacement.
