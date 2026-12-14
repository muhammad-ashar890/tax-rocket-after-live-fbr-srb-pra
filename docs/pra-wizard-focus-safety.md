# PRA wizard — focused refresh safety

This is a PRA-only incremental safety fix, not completion of the wizard redesign, a verified calculation, a portal filing feature or a change to withholding storage.

## Problem

The parent wizard used to reload the entire draft when the browser window regained focus, when the page was shown, or when the tab became visible. Reloading temporarily unmounted the active step. Some child state is not represented by the parent dirty flag: for example a selected invoice file, an embedded bank/evidence selection, and temporary figures/scenario input. A synthetic jsdom shell test reproduced an unwanted reload on invoice-step focus before this change.

## Change

- Focus, pageshow and visible-tab automatic refresh are deferred on the sales, purchase, checks, bank/evidence and figures steps. A short note explains that changes saved in a different tab may not appear until the step is left and reopened. Reopening a step still loads the saved draft; component-specific reload controls remain as before. Do not leave an unsaved form without saving or expressly discarding it.
- Parent auto-refresh also refuses to run while a child reports an operation in flight.
- Read-only setup and review screens retain their focus refresh when safe. The server-side snapshot-token comparison is unchanged and remains the authority when marking a stale review. Delaying UI refresh is not a guarantee that displayed saved data is current.
- No database migration, changes to workpaper records, bank imports, withholding data, FBR/SRB, PRA rules or Connect are included.

## Checks and limitations

The updated shell test asserts no auto-reload on each editable step, retained simulated temporary component state on invoice, bank and figures, in-flight child protection and safe refresh on review. It uses jsdom and mocked server actions, not a real browser. TypeScript, focused lint, related PRA mocked/UI checks and selected FBR/SRB pure regressions passed in the isolated project copy. Real browser, PostgreSQL integration, end-to-end or production build were not run specifically for this patch. The separate multi-entry browser-history `go(-2)` limitation is not fixed by this change.

Suggested local QA with synthetic data: open a sales invoice form or the optional calculation tools under Your figures, enter a temporary value, switch to another tab and return; the form/value must remain. On another tab, changes to saved data may remain unseen while editing; save/discard as appropriate, leave and reopen the step to reload, then recheck. This does not verify actual PRA tax or portal filing.
