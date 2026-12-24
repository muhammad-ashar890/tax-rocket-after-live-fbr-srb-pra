# Diagnostics controls

These switches control optional diagnostics, not filing permission, automatic entry, functional audit events, status, recovery state or support export.

## Desktop agent and server job diagnostics

`TAXROCKET_AGENT_DEBUG_ARTIFACTS=1` opts in to local diagnostic files and captures on the desktop agent. Unset or any value other than `1` leaves them off. This must be set in the **environment of the Windows agent process**; close the running agent completely before launching a new one with a changed setting. Windows protocol activation may reuse an existing instance with its old environment.

The Hostinger server separately reads the **same variable name**. Set it to `1` there if the server should accept execution logs, screenshot fields and diagnostic capture/evidence in job results. With the server flag off, these fields are not stored by the status endpoint even when the agent sends them. Setting only one side does not enable both. Restart the relevant process after changing its environment.

Developer example, PowerShell (this shell and its child processes only):

```powershell
$env:TAXROCKET_AGENT_DEBUG_ARTIFACTS = '1'
# Start the agent from this same shell after fully closing existing instances.
```

To disable for that shell:

```powershell
Remove-Item Env:TAXROCKET_AGENT_DEBUG_ARTIFACTS -ErrorAction SilentlyContinue
```

The agent's explicit Support export remains available with debug off. User-facing status and necessary filing state remain independent. Historical files and previously stored database records are not erased by toggling this switch. HTML, census, screenshots, job results and logs may contain taxpayer data. Retention and access are operator responsibilities.

## Sales-tax web trace

`NEXT_PUBLIC_TAXROCKET_WEB_DIAGNOSTICS=1` opts in to the sales-tax wizard/SRB trace and corresponding authenticated server trace endpoint. Default is off. This is a public browser-visible build-time setting, **not a secret or a substitute for authorization**. Set it before `next build`, rebuild and restart the server when changing it; the server environment must have the matching value. The sales-tax module's independent enable flag is still required. When enabled, signed-in users can access their trace through the existing endpoint; enable only in a controlled environment.

The existing income withholding developer control remains separate: it requires a development build and `NEXT_PUBLIC_TAXROCKET_DIAG_LOG_UI=1`. None of these switches removes earlier trace files or browser storage.

## Limits

This switch does not imply all operational errors, hosting platform logs, Electron profile data or database audit events are deleted or disabled. Portal safety probes may execute in memory to ensure correct navigation and recovery. Local files may persist after a crash. Actual behavior depends on the deployed web build and the installed agent version.
