# PRA Connect — synthetic fixture lab

This is offline development/test groundwork only. The protocol, taxpayer ID,
period, endpoint names and status events are invented; they are not PRA API or
portal documentation. The fixture does not connect to PRA, cannot authenticate
a taxpayer, does not approve or submit a return, and cannot generate a PSID or
pay. It is not wired into the web app, desktop bridge, job queue or installer.
The existing PRA launch guard and disabled Connect button remain unchanged.

Run from project root with Node.js installed:

```powershell
node .\scripts\verify-pra-connect-fixture.cjs
```

The test starts a fresh, ephemeral `127.0.0.1` server for each case and closes it
when done. The lab accepts only predefined synthetic scenarios, not URLs, hosts,
credentials, real data, or a user-provided port. The server enforces an
in-memory per-run random marker and fixed GET endpoints. The observer does not
follow redirects and fails closed on invalid identity/period, unrecognized or
repeated events, errors, malformed/oversized responses and timeouts. Submission,
acknowledgement, PSID and payment are separate statuses; missing means unknown,
not zero, success or failure. These are properties of this artificial lab, not
proof of behavior or read-only safety on the real portal.

Before any real integration: obtain the supported PRA interface and permission;
inspect the current portal safely; design and review actual authentication,
identity, period, field mappings, operation permissions, consent, replay/error
recovery and evidence handling. Read-only enforcement must be independently
established for the real interface; allowing GET alone is not sufficient. Real
submission/payment requires its own authorization, implementation, staging
verification and sign-off. Do not enter credentials, PINs or OTPs in chat or test
fixtures. The current app has no verified final return to authorize.
