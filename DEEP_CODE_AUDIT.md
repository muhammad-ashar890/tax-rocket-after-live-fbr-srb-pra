# Deep Code Audit — TaxRocket filing, sales tax, desktop agent, and dashboard

**Review date:** 5 December 2026  
**Method:** Static review of the current working tree, selected server actions/API routes, tax/sales-tax engines, Electron worker, upload/storage path, Prisma models, and existing engineering/status notes.  
**Boundary:** No production DB, live FBR/e-SRB account, deployment or taxpayer records were accessed. No source code was changed for this audit. This is not legal advice, tax certification, or a penetration test.

## Executive verdict

This is a substantial human-in-the-loop filing product, not merely a UI mock. Its strongest ideas are persisted-evidence gates, explicit packet versions, owner-scoped actions, device-token auth, verified IRIS field maps, and “pause rather than guess” behavior. The project has unusually broad regression scripts and the existing docs disclose many limitations.

**I would not describe the current checkout as production-ready for all advertised automation.** There are concrete release blockers and data-integrity risks, including an FBR goods automation gate that appears impossible to satisfy with the current server/agent contract, an approval fingerprint that omits invoice-row identity/content, a spreadsheet parser that applies row limits only after workbook decompression, and desktop-job claim/state transitions that are not atomic. Some portal/statutory uncertainty is appropriately documented, but must remain a hard product boundary rather than being hidden by “ready” or “submitted” labels.

### Severity summary

| Priority | Finding | Effect |
|---|---|---|
| **P1 / feature blocker** | FBR goods live-entry gate uses two incompatible config/value contracts | Sales Tax IRIS auto-entry appears unable to turn on even under the documented live launcher and server opt-in. It fails closed, so the immediate effect is blocked automation, not unintended writes. |
| **P1 / approval-integrity** | FBR goods approval fingerprint does not bind to canonical invoice rows | A same-total row substitution or material invoice-field edit can potentially preserve the old approval. |
| **P1 / resource risk** | XLSX decompression/complexity limits run too late in FBR invoice parser | A small compressed upload can impose disproportionate parser memory/CPU work before the row cap. |
| **P1/P2 / concurrency** | Desktop job claim is a read-then-write, not an atomic claim | Two agent processes/devices may race to run one queued job. |
| **P2 / state integrity** | Agent status API accepts any nonterminal status transition and does not bind its final update predicate to device ownership/current status | Out-of-order or raced status reports can move the job state unexpectedly. |
| **P2 / stuck-job risk** | Liveness `GET` reports `cancelled` without persisting cancellation | Stale jobs can remain RUNNING and block later jobs although the agent has stopped. |
| **P2 / truthfulness** | FBR goods filing status and agent result can label user/agent-reported submission as `SUBMITTED` | A stored status/reference is not itself proof of portal acceptance. SRB's current action has improved this by storing `USER_REPORTED_SUBMITTED`; the generic agent completion path still merits review. |
| **P2 / dashboard correctness** | Dashboard active/approved mismatch, filed count, and pseudo-activity | Taxpayer can see inaccurate readiness and activity. See `FILING_ENGINE_DASHBOARD_ANALYSIS.md`. |
| **P2 / deployment** | Local disk files and in-memory rate limiting assume a single persistent app process | Multi-instance/serverless deployments can lose uploads or bypass rate limits unless storage/limiting are externalized. |
| **P2 / privacy** | Trace/job diagnostics can contain business/tax values | Retention, access, redaction, and log export need an explicit sensitive-data policy. |

## 1. Critical source findings

### 1.1 FBR goods live entry has two independent contract mismatches — **P1 feature blocker**

The current source has two separate reasons the FBR goods driver appears unable to enter STR-7 values:

1. The documented `tr-filing-agent/start-live.ps1` sets `TAXROCKET_REAL_AUTOFILL="live"`. The main income-tax agent parser accepts `live` (`tr-filing-agent/main.js:95–108`), but the FBR goods driver only accepts `true`, `1`, `on`, or `yes` (`tr-filing-agent/iris-sales-tax-driver.js:54–62`). Thus the documented launcher value is rejected by the goods-driver gate.
2. The FBR goods context returns `automationConfig` from `getFbrPortalAutomationConfig()` (`app/api/local-agent/jobs/[jobId]/context/route.ts:273–298`). That shape exposes `livePilot.automaticFilingEnabled`, defined in `lib/tax/fbr-agent-config.ts:166–185, 372–384`; however, the goods driver reads `jobContext.automationConfig.liveFilingEnabled` (`iris-sales-tax-driver.js:59–61`). That property is absent, so `Boolean(undefined)` is false.

Both conditions are ANDed. Therefore, enabling both the documented operator switch and deployment switch still leaves the driver in read-only/manual mode. This is fail-closed from a safety perspective, but it is a functional defect and conflicts with any claim that goods live-entry is enabled.

**Fix/test:** share one schema and one normalizer for the gate across income tax, FBR goods, and SRB. Have the API return an explicitly typed boolean or a single `livePilot` object; use the same accepted value set (`live` included or launcher changed consistently). Add contract tests that feed the real context JSON and values from `start-live.ps1` into the actual driver gate, with a matrix covering both switches independently. Preserve “either switch off => no writes.”

### 1.2 FBR goods approval does not fingerprint full invoice data — **P1 approval-integrity**

`lib/sales-tax/estimate.ts:139–161` hashes period, registration number, figures, summarized file metadata (filename/count/total value/tax), computed return lines and problem codes. The current server loader rebuilds the portal map from live parsed invoice rows (`lib/sales-tax/fbr-server-loader.ts:105–160`), but the fingerprint does not contain a canonical hash of those rows. The existing `ENGINE_ANALYSIS.md` already flags this.

**Impact:** a materially changed invoice field—invoice number/date, buyer/seller identity or registration number, or a different set of rows with matching totals—can leave aggregate values and the fingerprint unchanged while the annex data being sent to the portal has changed. The approval then does not prove the user approved the exact row payload.

**Fix/test:** canonicalize validated sales, purchase, and manual rows; hash every material field and bind that digest into estimate, approval packet, export, and queued-job payload. Regression test: mutate a non-total-affecting invoice field and verify packet approval becomes stale and job context refuses it.

### 1.3 XLSX archive safety is not a preflight in the FBR goods parser — **P1 resource risk**

`lib/sales-tax/workbook.ts:14–20, 51–70` sets an 8 MiB compressed upload cap and 20,000-row/37-column projection. But it loads the workbook with ExcelJS at line 69 before checking the row count at lines 87–117. That projection is not a cap on ZIP expansion, XML part count, total cells, parser CPU, or parser memory. The existing engine report separately notes stronger preflight protections in one SRB bank XLSX path, not a shared invoice parser boundary.

**Fix/test:** inspect ZIP central-directory metadata and impose limits before ExcelJS: member count, aggregate expanded bytes, per-member bytes, compression ratio, XML relationships, worksheet/cell count and duplicate/traversal names. Apply the same reviewed preflight to every XLSX/XLSM path. Add malicious/sparse/zip-bomb tests and concurrency/resource tests; a compressed file-size check alone is insufficient.

### 1.4 Desktop job acquisition and status updates are not a strict state machine — **P1/P2**

- `/api/local-agent/jobs/next` finds an unassigned job (`trustedDeviceId: null`) and then updates it in a separate operation (`app/api/local-agent/jobs/next/route.ts:222–254`). There is no conditional `updateMany` that claims only if the row remains unassigned/CREATED, nor a transaction/lease. Two pollers can both read the same candidate before either write.
- `/api/local-agent/jobs/[jobId]/context` also allows an unassigned job for the same user's device and then marks it accepted (`context/route.ts:42–56, 377–386`). Concurrent context fetches can race as well.
- Status POST validates that a status string is one of the enum values, but does not enforce allowed transitions (for example, a CREATED job is not specifically barred from jumping to COMPLETED). Its final `updateMany` only filters by job ID and “not terminal” (`status/route.ts:269–371`); the update predicate does not repeat `userId`, `trustedDeviceId`, or the status observed earlier. It is therefore vulnerable to stale-read races, even though the preceding read checks ownership and device association.
- Status GET revalidates pinned data and may return `reportedStatus = CANCELLED`, but only changes a local variable (`status/route.ts:60–142`). It does not persist cancellation. The caller can stop while the database job remains RUNNING/ACCEPTED, and queue logic can continue treating it as active.

**Fix/test:** create one atomic claim operation: update only where `{id, status: CREATED, trustedDeviceId: null}`; require exactly one row changed; use a short lease/heartbeat expiry. Implement a transition table with compare-and-swap (`where: {id, userId, trustedDeviceId, status: expectedStatus}`) and reject invalid transitions. Persist cancellation with a reason/audit event in the same transaction. Add concurrent two-agent tests and tests for stale POST, reassign, and terminal resurrection.

### 1.5 Submission state is improved but inconsistent across paths — **P2 truthfulness**

The current SRB server action has a good distinction: `recordSrbPortalSubmissionAction` persists `USER_REPORTED_SUBMITTED`, clears `filedAt`/reference fields, and logs `portalVerified: false` (`app/actions/sales-tax-srb.ts:723–785`). This corrects an older risk described in `ENGINE_ANALYSIS.md`.

However, the FBR goods action `markSalesTaxReturnFiledAction` still writes `status: "SUBMITTED"` and `filedAt: new Date()` based on the approved/readiness gate and a user-supplied optional reference (`app/actions/sales-tax-fbr.ts:725–764`). Also, the generic desktop status route sets any assisted sales-tax job to `SUBMITTED` when agent-supplied `result.submitted === true` (`app/api/local-agent/jobs/[jobId]/status/route.ts:385–445`). That assertion is not a portal receipt verification by itself. The driver may inspect a success state, but the server does not independently validate a return-specific acknowledgement and tie it to the current taxpayer/period.

**Fix/test:** unify status vocabulary: `DRAFT`, `APPROVED`, `USER_REPORTED_SUBMITTED`, `PORTAL_SUBMISSION_DETECTED`, `PORTAL_RECEIPT_VERIFIED` (only where actual evidence supports it). Persist evidence source, date, and reference separately. Ensure annual rollups and dashboards distinguish the states. Keep an agent report from directly upgrading a filing to verified status.

## 2. Filing engine / rules / packet model

### Strengths

- The main filing actions use session-derived user identity and owner-scoped draft queries; route protection is separately verified.
- `validateFilingCompleteness` validates persisted requirements rather than only UI wizard state.
- Centralized approval and status functions reduce divergent interpretations across the wizard/dashboard/agent.
- Decimal/paisa-aware money helpers and explicit rate/rule IDs are preferable to ad hoc floating-point totals.
- Packets pin version/hash/snapshot, and context fetch verifies packet ownership, approval and non-superseded status, then applies specialized validators (business ownership, pension, four-income, bank profit, capital gains, dividend) before returning the map.
- The desktop agent's double opt-in for income-tax live fill (operator environment + server deployment gate), portal host restrictions, readback checks, identity guards, and human pauses are directionally strong.
- The route-protection script passed in this workspace: **96 assertions**, covering middleware plus 30 server-action modules.

### Important limitations

- TY2026 and enumerated route combinations are a narrow support boundary, not general tax-return support.
- Existing `ENGINE_ANALYSIS.md` documents the unresolved Section 4AB / IRIS row `923184` surcharge/readback issue and route-level live-validation gaps. Offline tests do not establish portal correctness.
- `tsconfig.json` sets `strict: false`. Given the amount of tax-sensitive nested JSON, agent payloads and portal-map shapes, this weakens compile-time protection against missing/optional contract fields. Move toward strict mode incrementally, starting with API/job schemas, money values, and portal maps.
- A green `ready` boolean should mean only “the configured hard blockers passed,” not legal compliance. Existing FBR goods and SRB readiness policies intentionally allow warnings for some matters; warning/blocker thresholds need prominent UX language and an auditable override where professionally required.

## 3. API/security and privacy

### Positive controls

- Authenticated pages use `/tax/:path*` middleware; file and packet routes do their own session and owner checks. The document serving route maps MIME types through an allow-list, sends `nosniff`, and only renders raster images inline (`app/api/documents/[id]/route.ts`).
- Normal document uploads enforce 10 MiB, extension/type/signature agreement, per-user rate limit, draft/account ownership and slot rules, and write random UUID filenames (`app/actions/documents.ts`).
- Device tokens are hashed at rest, short-lived launch tokens are created for sessions, and local-agent API routes require an active trusted device.
- The Electron main window uses context isolation, disabled Node integration and sandboxed portal child windows; portal popups are host-allowlisted.

### Risks and deployment assumptions

- `lib/rate-limit.ts` is explicitly process-local; the document and extraction limits are not a distributed abuse control. In a horizontally scaled deployment, an attacker can distribute requests across instances. Move to shared atomic rate limiting before scale.
- Normal documents and packet PDFs are stored under local `process.cwd()/uploads` (for example `app/actions/documents.ts`, `app/actions/packet.ts`) and read back from local disk. This is compatible with a single persistent VPS, not ephemeral serverless disks or unsynchronized replicas. Use durable private object storage or enforce a single-node/persistent-volume deployment and test restore/backup behavior.
- No malware scanning is evident in the normal upload flow. Signature checks are not malware scanning and do not make PDFs/XLSX safe for parser execution. Keep parser isolation and upload scanning on the release checklist.
- The trace endpoint is session-protected and per-user filtering is applied, but clients can submit arbitrary `fields` and `data` objects (`app/api/sales-tax/trace/route.ts:23–49, 80–106`); these are written to a shared log and may include taxpayer/business values. It caps event count, but there is no clear schema allow-list or per-request byte limit. `trace-server.ts:32–48, 65–91` logs field values and complete event data. Add redaction/allow-listed fields, body-size limits, retention expiry and access/rotation controls. Avoid using user-provided arbitrary data in production telemetry.
- Electron diagnostic reports and failure DOM evidence may contain account, return, employer, bank or income values even when password/hidden inputs are filtered. Define local retention, export, permissions, encryption and deletion policy. Do not upload screenshots/DOM logs without informed consent and minimization.
- Gemini extraction sends uploaded document/invoice content to the provider when configured. The feature returns review-only data, which is good; add clear consent/provider-retention disclosure and minimize what is sent. A prompt asking for JSON does not make model output authoritative; the typed parser and human approval remain essential.

## 4. Sales-tax workstreams

### FBR goods

The code has useful invoice parsing, STR-7 calculations, manual rows, bank/compliance hints, approval/readiness and portal-map layers. In addition to the fingerprint and live-entry defects above, the existing `ENGINE_ANALYSIS.md` flags the distinction between warning-tolerant readiness and compliance, plus the submission-state issue. Keep manual portal completion available and label unmapped rows clearly.

### SRB services

The SRB module is broad and has an explicit separation from Income Tax/FBR goods. The latest working tree includes valuable safeguards: evidence encryption/key versioning, profile-aware due-date gates, no inferred nil-return eligibility, and user-reported submission metadata. However, `SRB_REMEDIATION_PHASES.md` and `SRB-IMPLEMENTATION-STATUS.md` correctly say live e-SRB validation and several legal/eligibility questions remain outstanding. Do not treat stored rate/date/carry-forward/readiness as individually verified entitlement. Keep live guided filing disabled until authorized portal validation and legal signoff; make sure feature flags fail closed in the deployed environment.

### PRA preparation

The current tree includes a new PRA preparation workspace. Its existence/tests do not demonstrate a complete statutory return engine or validated PRA filing. Treat it as an evidence/preparation flow until rules, official sources, mutation gates, and any portal connection are independently reviewed.

## 5. Code quality, testability, and release process

- The workspace contains a large verification surface. A structural check found all **46** commands referenced by `verify:all` in `package.json`, and all script file references existed.
- In this sandbox `node_modules` is absent. `verify:route-protection.cjs` passed, but upload-safety and money suites could not start because their harnesses require the `typescript` package. No build, typecheck, Prisma DB tests, or portal tests were run in this audit.
- Existing status documents report previous targeted validations/builds; those are historical checkpoints and should not be treated as results from this current checkout without rerunning against its exact revision.
- At review start, the Git working tree showed **57 modified/untracked entries**. This audit is against the current working tree, not a clean `HEAD`; some recent SRB/PRA status changes are uncommitted. Create a commit or patch baseline before release testing so results are attributable and rollbackable.
- No dependency audit was run. Do not infer dependency security from the absence of an obvious code issue; run lockfile audit/SCA and update review in a controlled environment.

## 6. Remediation sequence

### Before enabling FBR goods autofill
1. Fix and contract-test both live-entry gate mismatches.
2. Bind packet approval to canonical invoice rows; reapprove on every material row change.
3. Add ZIP preflight and parser resource limits before ExcelJS.
4. Run dry-run, then separately authorized live route tests for each supported portal mapping; verify no unintended fields and prove readback.

### Before trusting desktop jobs at scale
5. Replace read-then-write claims with atomic leases/compare-and-swap.
6. Enforce a transition graph and device ownership in the final update predicate; persist stale-packet cancellation.
7. Bound status payloads (`result`, logs, screenshots, resume data), rate-limit device APIs, and define retention. Check response-size and database-row growth under stress.

### Before production launch
8. Resolve/explicitly gate Section 4AB and all route-specific live IRIS unknowns.
9. Normalize submission states and dashboard counts across FBR/SRB/agent paths.
10. Choose durable file storage, distributed rate limiting, backup/restore, malware scanning and retention policies for the intended deployment topology.
11. Redact diagnostics and model inputs; document provider data handling and taxpayer consent.
12. Run clean-install build, strict typecheck, focused suites, full suites, migrations on a fresh PostgreSQL DB, race tests, upload resource tests, then controlled portal evidence. Publish results for the exact commit.

## Evidence and files reviewed

Primary files reviewed include `app/actions/filing.ts`, `app/actions/documents.ts`, `app/actions/sales-tax-fbr.ts`, `app/actions/sales-tax-srb.ts`, `app/actions/fbr-jobs.ts`, `app/api/local-agent/jobs/{next,[jobId]/context,[jobId]/status}/route.ts`, `app/api/fbr-connect/desktop/{session,register,ready}/route.ts`, `app/api/documents/[id]/route.ts`, `lib/tax/filing-status.ts`, `lib/tax/filing-completeness.ts`, `lib/sales-tax/{workbook,estimate,fbr-server-loader}.ts`, `lib/rate-limit.ts`, `lib/sales-tax/trace-server.ts`, `tr-filing-agent/{main.js,iris-sales-tax-driver.js,srb-portal-driver.js,start-live.ps1}`, Prisma schema/migrations, and the existing engineering/SRB status documents.

No application files were edited for this report. `FILING_ENGINE_DASHBOARD_ANALYSIS.md` contains the focused dashboard analysis; `ENGINE_ANALYSIS.md` contains additional earlier cross-module findings and should be rechecked against the latest dirty worktree before relying on every older status statement.
