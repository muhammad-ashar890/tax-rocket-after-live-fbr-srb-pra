# PRA source safety increment — progress and limits

## Changes

- Reference-only guidance incorporates the user-supplied Finance Act 2026, Gazette 109 (/846), Gazette 167 (/823), and substituted Gazette 166 (/816). `/816` percentages describe portions of tax, not the underlying service rate. Currentness, transition, portal credit mapping and unresolved legal interactions remain explicit.
- The existing assumption-based calculator returns case-dependent review blockers next to its illustrative amount. These labels do not implement an authoritative tax rule, block every scenario result, save an approval, or make a result a return payable. The server derives them from validated selections. The existing exact-snapshot review remains a separate local workpaper review, not legal or portal verification.
- The desktop agent refuses explicit unsupported authority flows, including PRA, before duplicate launch handling. Existing recognized FBR, SRB and DLD launches and old launches with no flow retain their previous flow selection. This is an isolation guard, NOT a PRA connector. It does not protect any other entrypoint or independently prove full authority isolation. Rebuild and install the desktop agent for this change to take effect; deploying only the web app does not update an installed agent.

## Safety and finish line

PRA tax rule, return calculation and payment release flags remain false. No automated login, submission, draft save, PSID or payment was added. Real PRA read-only testing is not done: it requires a separate designed, authorized and isolated PRA launch/session path and a supervised real account session. An agent window, mock or screenshot is not proof of live authentication or non-mutating portal behavior. Never provide secrets through chat, job payloads or logs.

Phase 3 cannot be treated as final until a qualified period-specific review resolves §16C/16CC ordering, Rule 3/5A and transition, substituted /816 merchant credit treatment, and current PRA return mapping, with subsequent notices and supporting evidence. Phase 4 local snapshot review is not final tax approval. Phase 5 real PRA Connect and Phase 6 full browser/desktop/live regression remain open.

## Local QA

1. In the existing PRA wizard, inspect the research panel and run a selected-record scenario with a capital entry, withholding and manual credits. Confirm the case-specific warnings, the illustrative label and exclusion of irrelevant warnings. No new wizard step is added.
2. For desktop agent testing, package the changed agent and exercise known FBR/SRB/DLD and missing-flow legacy launch paths in a controlled environment. Explicit `flow=pra` and unknown or duplicate flow parameters must not open another authority. Check in the installed version, not just the source tree.
3. This increment's unit/jsdom checks are not proof of actual portal behavior, a complete browser journey, or production database compatibility. Verify live and installed flows separately before release.
