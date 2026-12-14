# SRB evidence storage: deployment gate

This is review-only functionality, not proof of payment, tax compliance or document authenticity. Do not use real sensitive documents until the intended deployment has completed security, retention, access, backup, logging, malware and legal reviews. No live deployment or real-file migration has been performed.

## Keys and recovery

- Evidence content is AES-256-GCM encrypted in the app before database insertion, with a fresh 96-bit nonce and authenticated file/link metadata. Filenames and other metadata remain **unencrypted**. Files are returned only to the authenticated owner as non-cacheable opaque downloads.
- `SRB_EVIDENCE_KEY_V1` and `SRB_EVIDENCE_KEY_V2` each contain canonical base64 for exactly 32 independently generated random bytes (for example, create each with `openssl rand -base64 32`). Store them in the deployment's secret manager, not source control, client variables, logs, chat or test fixtures. Never use synthetic test keys in a deployment.
- `SRB_EVIDENCE_ACTIVE_VERSION` is `1` or `2`; absent means `1`. An invalid value or missing/invalid active key prevents uploads. Downloads require the key for each file's stored version; wrong keys, modified metadata or ciphertext fail closed. All instances need the correct keys. V1 and V2 keys must be different.
- Securely back up keys separately and test disaster recovery. Losing a needed key makes corresponding files unrecoverable. **Do not change a key in place.** The local maintenance tool below supports one specific V0/V1 → V2 transition only; it is not general-purpose ongoing rotation or a substitute for reviewed key management.
- Encryption reduces exposure of new file content in database records, backups and database errors; it does not protect a compromised server, authorized users with access to the key, plaintext filenames, client devices, network transport, malware, or other logs. Configure TLS and restrict database, application and log access.

## Migrations and legacy files

Migrations `20261202000000_srb_bank_evidence`, `20261202010000_srb_evidence_encryption` and `20261202020000_srb_evidence_key_rotation` are required. Test the upgrade and a backup restore on a representative staging copy before any deployment.

Earlier V0 rows are **plaintext**. Schema migrations preserve them; the application does not serve them. Older app versions can still write V0, so stop them before any transition. Old backups and logs may retain plaintext even after conversion. The conversion below was tested only with synthetic local PostgreSQL data and is not independently security-audited or validated against the target infrastructure.

## Offline V0/V1 → V2 maintenance procedure

1. Obtain authorization, stop **all application writers** (including old versions), and take a protected database backup. Test restoring the backup and all required old keys on an isolated system. Confirm retention, logging, disk-space and incident procedures. The flags below are acknowledgements, not automatic proof these steps were done.
2. On a trusted administrative host with this project and its TypeScript dev dependency installed, configure the intended database connection securely and configure the independently generated V2 key. Configure V1 as well if any V1 records exist. Never put secrets directly in command arguments or print them. The tool rejects non-local databases unless the operator explicitly adds `--allow-remote`.
3. Run `node scripts/srb-evidence-maintenance.cjs --dry-run`. This prints version counts only; it does **not** decrypt or validate files and makes no changes.
4. After a reviewed backup and confirmed writer shutdown, run `node scripts/srb-evidence-maintenance.cjs --apply --acknowledge-backup --writers-stopped` (add `--allow-remote` only when the approved target is remote). The tool first validates ownership, lengths and authentication of existing encrypted rows. It then locks and converts one row per transaction, verifies the new ciphertext and writes a minimal audit event atomically. It does not print filenames, record identifiers, file data, keys or database URLs.
5. The operation is **not atomic across all files**: interruption or failure can leave some rows converted. With writers still stopped, investigate and rerun; already-V2 rows are checked and skipped. A nonzero remaining count is a failure, including rows locked by another process. Do not retire old keys or restart writers yet.
6. Repeat the dry run and confirm V0 and V1 counts are zero, test sample authenticated V2 downloads and backup restoration in staging, then set `SRB_EVIDENCE_ACTIVE_VERSION=2` on all application instances before resuming writers. Keep old keys for any backups that still need them, under the approved retention policy. If V2 had no existing records, there is no automatic way to prove the configured V2 secret is the one intended; independently verify its provisioning and recovery before conversion.

Removing an attachment deletes its current database row, not backup copies. A link or statement with attachments cannot be removed until attachments are deleted. Deleting the filing removes attachment rows and filing audit events; backups can still retain them. Signature checks do not scan for malware or validate authenticity.

## Local tests

`node scripts/verify-srb-evidence-crypto.cjs` tests both formats with synthetic keys. `scripts/verify-srb-evidence-postgres.cjs` and `scripts/verify-srb-evidence-maintenance.cjs` refuse non-local/non-test databases and use only synthetic data. The maintenance tests cover dry-run, wrong keys, authenticated preflight, audit rollback, locked rows, resume and idempotence. Local browser tests require a test server with matching synthetic-only key(s). These tests do not prove deployed security or legal readiness.
