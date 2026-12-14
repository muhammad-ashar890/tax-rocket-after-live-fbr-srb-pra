# PRA review marker safety stopgap

**Historical note:** the later snapshot increment adds a separate, bounded local snapshot review in the monthly wizard. The legacy marker/token actions described here remain disabled. See `pra-review-snapshot.md`.

This increment deliberately pauses the old **local checklist marker**. It does not implement exact-data review, tax approval, filing, or payment. It does not change Bank Intelligence or PRA Connect.

The earlier token could be refreshed independently of the data displayed. In particular, an unseen write in another tab could be absorbed into a new token, and separately loaded workpaper/capital views were not one consistent snapshot. An aggregate fingerprint was not proof that the person was shown a particular version. Continuing to accept the marker would overstate what it established.

The old mark and token-only refresh server actions now always reject, including calls from stale clients, and perform no write. Normal draft loading no longer issues that token. In both the unified review and the legacy preparation summary the button is disabled and the reason is displayed. Old stored draft review timestamps are retained in the database but returned as null in PRA preparation draft/list responses and must not be treated as current review. A normal data mutation may still clear its draft timestamp as before. Bank-row review labels are separate and unchanged. No schema migration or bulk data change is included.

Do not re-enable using a token-only read, and do not reuse historical timestamps as approvals. A later increment needs a complete owner-scoped, consistent snapshot of the material shown to the reviewer, explicit handling for separate summaries and cross-period capital dependencies, strong change detection, rejection of stale data under concurrent writes, accessible inspection, and tests of simultaneous tabs and mutation paths. Even such a local review will not imply PRA approval or submission.

Checks in this increment use synthetic data and mocked browser components, plus an isolated local PostgreSQL database. They do not establish full browser, legal, PRA portal, production deployment, or filing readiness. Old app/server versions still contain the unsafe action; rolling back or running them alongside this version restores that risk. This stopgap cannot make any claim about a server not updated with this patch.
