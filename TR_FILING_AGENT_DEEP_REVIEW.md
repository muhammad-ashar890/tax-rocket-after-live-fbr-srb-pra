# TR Filing Agent — Deep Static Review

**Review scope:** Electron desktop agent (`tr-filing-agent/`): main process, localhost bridge, IPC/preload, portal windows and automation lifecycle, local persistence, and operator-facing evidence. Related server job-context handling was checked only where it feeds the agent.

**Review date:** 2026-12-05  
**Method:** targeted source review plus Node syntax checks and one isolated safeStorage-fallback behavior probe. No source code was changed.

## Executive summary

The agent has several good safety controls: it isolates Node from portal renderers (`nodeIntegration: false`, `contextIsolation: true`), checks official portal URLs in multiple automation probes, restricts popups, requires an explicit native confirmation for local bridge launches, validates that an IRIS draft Save control is uniquely visible/interactable, and documents that Submit/payment actions are outside its intended automation boundary.

The main concerns are inconsistent enforcement at the boundaries around those controls:

1. **The localhost launch bridge treats caller-supplied allowlists as trust anchors and accepts an empty origin list.** The native confirmation reduces silent abuse, but the origin/backend policy is not independently anchored by the agent.
2. **The desktop main window lacks an evident main-frame navigation/redirect policy.** Popup filtering exists, but a top-level redirect/navigation could undermine assumptions about the trusted renderer or portal origin.
3. **Some IPC handlers do not verify their sender, and `open-external` passes an arbitrary string to the OS.** This is defense-in-depth today, but becomes more consequential if the main renderer can be navigated or compromised.
4. **Device auth state is written as plaintext when Electron `safeStorage` is unavailable.** This was reproduced using the store module with a mocked unavailable safeStorage.
5. **Job and diagnostic evidence can persist taxpayer values and portal HTML locally.** Some records are intentionally local and some temporary documents are cleaned up, but there is no evident unified retention/consent policy.
6. **The app contains two duplicated Cloudflare challenge-style scripts in the local renderer.** Their purpose/provenance is unclear; this is not proof of malicious behavior, but should be explained and removed if accidental.

These are **source-level findings**, not confirmed remote exploits. No live IRIS/e-SRB session, packaged installer, malicious web origin, or production bridge was tested.

## Severity-ranked findings

### P1 — Local bridge trust policy is caller-controlled / empty-origin fail-open

**Evidence:** `main.js:11369–11423`, especially `11371–11374` and `11409–11423`. The bridge listens on `127.0.0.1:37219`. Its CORS decision permits any request origin when `launchState.allowedOrigins` is empty; the `/connect` payload also treats an empty `allowedOrigins` array as allowed. The submitted `backendAllowlist` and origin list come from the page making the request. A native Accept/Cancel dialog is shown before launch (`11460–11484`), which is an important mitigation.

**Why it matters:** On a machine where the agent is listening, a local website may be able to reach the bridge and propose a backend/launch configuration that it itself declares allowed. The explicit prompt means user interaction is still required, and the bridge does not itself demonstrate arbitrary code execution. But the app is relying on an allowlist that is not independently trusted, so the allowlist is not a strong origin/authentication boundary.

**Recommended fix:** Compile fixed allowed web origins and backend hosts into the desktop app or verify a server-signed launch envelope. Reject empty allowlists; bind a one-time, short-lived nonce to an authenticated server-issued launch ticket; validate `Host`, `Origin`, method, content type and URL scheme; keep the confirmation, but show a normalized backend and an unmistakable publisher/app identity. Add tests for absent, empty, wildcard, deceptive subdomain, malformed, replayed, and non-HTTPS backend inputs.

### P1 — Portal top-level navigation policy is not evident

**Evidence:** `main.js:313–345` installs `setWindowOpenHandler` for popups, but a targeted search found no `will-navigate` or `will-redirect` handler. Portal URL checks do exist in `iris-navigation.js:357–365`, and automation probes check allowed URLs; those checks do not by themselves prevent a BrowserWindow's main frame from navigating.

**Why it matters:** If a portal link, redirect, or page behavior navigates the login/worker window to an unexpected origin, it could expose the taxpayer to phishing or put automation in an unexpected document. In the main app window, unexpected navigation could also challenge the assumption that the renderer loaded from the packaged local HTML. Runtime exploitability is unverified; supported authentication redirects may also need an explicit allowlist.

**Recommended fix:** Attach a centralized `will-navigate` and `will-redirect` policy to every portal and app `webContents`; allow only exact HTTPS hosts (plus narrowly enumerated identity-provider hosts when required), deny everything else, and send external links through a confirmed `shell.openExternal` policy. Test redirects, subdomains, URL userinfo tricks, alternate ports, non-HTTPS, and same-origin navigation.

### P1 — IPC sender validation is inconsistent; arbitrary external URL handoff

**Evidence:** `main.js:12155–12157` validates the sender for `export-iris-inspection`. In contrast, `open-portal-login`, `open-dld-login`, `capture-and-upload`, `set-account-reference`, and `open-external` at `12193–12241` do not visibly perform equivalent sender/frame checks. `open-external` forwards any non-empty string to `shell.openExternal` (`12233–12241`). The preload exposes these methods to the main renderer (`preload.js:3–24`).

**Why it matters:** The current main renderer is loaded from a local file and uses context isolation, so this is not evidence of an immediately reachable exploit. However, if a future navigation/injection bug lets an untrusted frame invoke the preload API, the handlers can open login windows, alter account target state, mark a device ready, or launch external protocols/apps.

**Recommended fix:** Apply a shared `assertTrustedMainFrame(event)` to every privileged IPC method; validate both `event.sender` and `event.senderFrame.url` against the exact packaged renderer URL. Validate argument schemas and lengths. For external links, parse with `URL`, require `https:` (or a very small explicit scheme allowlist), and reject credentials, unexpected hosts, and custom protocol schemes.

### P1 — Device token plaintext fallback when OS-backed encryption is unavailable

**Evidence:** `portal-agent.js:29–43`, `65–68`. When `safeStorage.isEncryptionAvailable()` is false, `encryptJson()` returns plain JSON. `agent-state.json` stores the resulting bytes. The store module was probed in an isolated temp directory with safeStorage unavailable; the sentinel `deviceAuthToken` was present verbatim in the file.

**Why it matters:** Anyone who can read the user profile, a backup, or a copied app-data directory may recover a reusable device credential. Risk depends on token scope/expiry/revocation and OS account protections, which were not assessed here.

**Recommended fix:** Fail closed for credential persistence when secure storage is unavailable; or persist only non-secret preferences and require re-pairing. Add restrictive file permissions, token rotation/revocation on unlink/logout, and a user-visible warning if encryption is unavailable. Consider separate storage for secrets vs ordinary state and avoid silently importing legacy plaintext secrets.

### P2 — Local evidence and job artifacts contain taxpayer/portal data; retention is incomplete

**Evidence:**
- HTML snapshots copy visible input/textarea/select values into cloned portal HTML; password and hidden inputs are excluded (`main.js:10807–10839`). The newest 30 HTML files are retained (`10842–10873`).
- Job logs persist report, execution log, current result, and up to eight previous run summaries under `~/TaxRocketAgentLogs` (`10912–10985`).
- Assisted-pilot pauses save raw `document.documentElement.outerHTML` under the per-job userData directory (`main.js:10009–10049`).
- Failure inspection output is persisted (`10789–10797`); Census output is also written to disk in agent paths referenced around `10900` and the SRB flow (`11092–11097`).
- Screenshot captures are returned as data URLs (`1838–1844`), including portal screens during real automation (`8018–8020`); screenshots can contain visible taxpayer data.
- Downloaded job documents are written under `userData/jobs/<jobId>` and cleaned in the `finally` path (`2602–2630`, `11300`). This cleanup is useful, but abrupt process termination can bypass it.

**Why it matters:** “Local only” avoids automatic upload but does not prevent other local users, backups, malware, or support bundles from exposing tax values, identifiers, or portal page content. A 30-file cap limits count, not age or total size; pause HTML has no matching cleanup in the inspected flow.

**Recommended fix:** Make diagnostic capture opt-in, minimize/redact values by default, set age and byte quotas across all artifact folders, offer a clear delete/export control, create files/directories with restrictive permissions, and clean stale job folders at startup. Explicitly enumerate which fields are sent to server telemetry and ensure screenshot/HTML bytes are never accidentally included in upload payloads. Test cleanup after crashes and Windows restart.

### P2 — Cloudflare challenge-style code is duplicated in packaged renderer

**Evidence:** `renderer.html:81–146` contains two near-identical inline blocks. Each creates a hidden iframe and inserts a script referencing `/cdn-cgi/challenge-platform/scripts/jsd/main.js`; each has a distinct challenge identifier/timestamp.

**Why it matters:** This is unexpected in a local packaged Electron UI. It could be copied challenge markup or a build artifact, and this review did not establish its origin or whether it executes in the packaged `file://` context. It should not be labeled malware absent provenance/runtime evidence. Still, unexplained active script code in the trusted renderer increases uncertainty and weakens the value of a strict content security policy.

**Recommended fix:** Check source history and build provenance. Remove both blocks if not deliberately required, then add a restrictive CSP for the local renderer and a build check that rejects unapproved inline scripts/remote script URLs.

### P2 — Bridge request body is accumulated without an evident size/time bound

**Evidence:** `main.js:11401–11408` concatenates request chunks into a string and parses it, without an apparent maximum body size, request timeout, or early abort.

**Why it matters:** A local caller can consume agent memory or keep a connection open. This is primarily a local denial-of-service risk, not arbitrary execution.

**Recommended fix:** Enforce a small JSON body byte cap (e.g. 64 KiB), socket/request timeout, content-type validation, and immediate connection close on over-limit input. Add malformed and slow-body tests.

### P2 — Job document download lacks visible bounds and filename containment checks

**Evidence:** `main.js:2602–2623` fetches each context-provided `downloadUrl`, buffers the entire response (`arrayBuffer()`), and writes to `path.join(targetDir, document.fileName)` without a visible filename normalization/containment check. The actual server response shape and trust guarantees for `context.documents` were not confirmed in this pass, so this is a defense-in-depth finding, not a proven path traversal or SSRF.

**Why it matters:** If an API response is corrupted or a backend/context compromise can control those fields, an unbounded response can exhaust memory/disk; a path-like filename could escape the intended job directory depending on platform/path semantics; and arbitrary URLs could cause unexpected outbound requests from the desktop.

**Recommended fix:** Require download URLs to be HTTPS and on the configured API/storage host allowlist; derive filenames locally from safe IDs or enforce `basename` plus containment; stream with a strict size cap, timeout and MIME/extension policy; clean partial files on error. Add malicious URL, `../`, absolute path, huge body, and redirect tests.

## Safety controls observed (positive)

- The main app BrowserWindow sets `contextIsolation: true` and `nodeIntegration: false` (`main.js:11519–11537`).
- Portal popups are host-filtered (`main.js:313–345`); IRIS portal probes require HTTPS and exact hostname membership (`iris-navigation.js:357–365`).
- Launch requests show a native Accept/Cancel confirmation (`main.js:11460–11484`).
- The IRIS Save helper is intentionally scoped to a unique visible/interactable Save button and labels Submit/Calculate/PSID/payment controls as outside the automation boundary (`iris-save-draft.js:3–18`, helper implementation thereafter). The code comments explicitly flag that the first live post-Save message capture is still pending.
- Real job cleanup removes downloaded job documents in `finally` (`main.js:11298–11301`).
- Agent version consistency is checked across multiple driver modules at startup (`main.js:220–245`).

These controls are encouraging but do not replace independent allowlists, all-frame navigation policy, IPC sender checks, secret-storage fail-closed behavior, or lifecycle tests.

## Validation performed

- `node --check` passed for `main.js`, `portal-agent.js`, `preload.js`, `iris-navigation.js`, `iris-row-filler.js`, `iris-sales-tax-driver.js`, and `srb-portal-driver.js`.
- `node scripts/verify-agent-branding.cjs` passed **10/10** tests.
- Isolated state-store probe confirmed plaintext token persistence when safeStorage reports unavailable.
- No source files were modified.

## Not performed / confidence limits

- No packaged Electron build, code-signing/notarization verification, dependency audit, or Electron runtime test.
- No hostile-origin bridge test, navigation redirect test, IPC spoof/frame test, or installed-app filesystem-permission test.
- No live IRIS/e-SRB portal session, real filing, or government portal submission.
- No complete review of every 503 KB line in `main.js`; findings are from targeted paths and searches. Therefore treat this as a deep static review, not a penetration-test certification.

## Suggested remediation order

1. Harden bridge policy and all-frame navigation guards.
2. Add shared sender/frame validation and constrain external URL schemes.
3. Fail closed on secret encryption and add credential revoke/rotate flow.
4. Establish one diagnostic-data policy: opt-in, redaction, retention, cleanup, and explicit upload boundaries.
5. Remove/explain the duplicate challenge snippets; enforce renderer CSP.
6. Bound and validate downloaded documents and bridge request bodies.
7. Add automated hostile-input regression tests and Electron integration tests before the next live-filing rollout.
