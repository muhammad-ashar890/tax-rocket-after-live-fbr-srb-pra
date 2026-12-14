# PRA manual portal observation — developer-only groundwork

## Status, not PRA Connect

This is a separate, opt-in **manual portal window**, not a TaxRocket connection, portal automation, review or filing feature. It has no web-app handoff, account/owner binding, job token, backend calls, DOM inspection, automatic click/fill, recorded status or data extraction. The existing PRA Connect button and release flags stay disabled. The prior desktop guard continues to reject `flow=pra`.

A public unauthenticated HTTPS GET of the official PRA login returned HTTP 200 in the development environment. That does not show that the Electron window loads, that a taxpayer can sign in, that any authenticated screen is safe to observe, or that the portal permits particular automation. In this environment Electron could not be launched: graphical display and required native libraries are missing. Contract tests use mocks, not real Electron. No logged-in account or real-portal read-only session has been tested.

## What the standalone developer experiment does

- Requires `TAXROCKET_PRA_DEV_MANUAL=1`, is refused by this code if `app.isPackaged`, and presents an explicit cancel-first warning. It is not included in the existing production installer file list.
- Opens only the fixed official login address with a new non-persistent Electron session per invocation; it does not load the FBR/SRB desktop application, its bridge, worker, job queue or preload. Normal app/OS/browser/network behavior is not under complete control of this code.
- Restricts network requests, navigations and redirects to the exact HTTPS `e.pra.punjab.gov.pk` origin; denies new windows, downloads, permission requests and DevTools. This can break login, CAPTCHA, resources or later portal screens; a blocked dependency must not be bypassed or added to the allowlist without verifying it.
- Does not deliberately log, inspect, or transmit portal credentials, page content, cookies, screenshots or financial data to TaxRocket. The real portal receives login information entered there; the system, network, Electron and portal may process data. Non-persistent partition and best-effort clearing are not a promise that every OS-level trace is erased.
- Its title explicitly says authentication not verified. Success opening a window or seeing a dashboard is not a TaxRocket connection, identity/period match, legal approval or verified portal credit.

**This is not enforced read-only.** A person using the real portal can still make changes or transmit a form. Do not create or save a return, upload, generate a PSID, submit or pay. Only observe pages independently known to be safe; a GET or a button labelled View is not enough proof.

## Developer test on Windows (not a release command)

From project root, after the preceding agent guard patch has been applied:

```powershell
cd .\tr-filing-agent
npm ci
$env:TAXROCKET_PRA_DEV_MANUAL = '1'
npm run pra:manual-observation
$env:TAXROCKET_PRA_DEV_MANUAL = ''
```

This is an optional supervised test, not a request to share passwords or private screenshots. Enter any credentials/OTP/CAPTCHA only into the official portal, never into chat, TaxRocket fields, jobs, logs or screenshots. Close the window if origin verification, permitted use, or screen safety is uncertain. Do not use `start-live.ps1` for this experiment: it opts other agent flows into live autofill.

## Required before a real connector

Verify portal access/automation authorization; design server-side opt-in, owner-scoped fresh launch authorization and complete authority isolation; prove behavior with a controlled local fixture; then separately test a supervised authorized real session. Identify authenticated screen and taxpayer/period match without false positives, prove candidate observation paths non-mutating, handle session expiry, unknown redirects and errors fail-closed, and security-review any explicitly consented data schema and retention. Test installed Windows behavior and FBR/SRB regression before enabling a product flow. These requirements are not satisfied by this experiment.
