# PRA preparation workspace — Phase 2 deployment notes

This phase adds account-scoped preparation drafts, bank-statement rows, manual review labels, evidence links and AES-256-GCM encrypted evidence files. It remains separate from `SalesTaxFiling`; it does not compute tax, choose PRA rates, validate deadlines, establish input-tax eligibility, or submit/pay a return.

**Deployment target decision:** validate the pending migration in staging first. Production remains untouched and requires separate sign-off.

## Database migration

Apply the new migration in the deployment environment before using persistence:

```sh
npx prisma migrate deploy
```

The migration is `prisma/migrations/20261204130000_pra_preparation_workbench/migration.sql`. It was schema-validated and the Prisma Client was generated locally, but no database was reachable in this workspace, so the migration was not applied or tested against a live database.

## Encrypted evidence key

Evidence upload fails closed until a 32-byte base64 key is configured. Generate the key in a trusted environment and place it in the deployment secret manager; do not commit it or put it in client-side variables:

```sh
openssl rand -base64 32
```

Required variables for the initial key:

```text
PRA_PREPARATION_EVIDENCE_ACTIVE_VERSION=1
PRA_PREPARATION_EVIDENCE_KEY_V1=<base64-encoded 32-byte key>
```

The active key is used only for new uploads. Each evidence row records its encryption version; downloads need the corresponding historical key. For rotation, retain V1, set a distinct V2 key and active version `2`, and keep both keys available until V1 files are migrated or deleted. Never replace a key in place: losing a key makes its evidence unrecoverable.

## Stored data boundaries

- Draft profile/period fields, imported CSV source cells, user review labels, evidence metadata, evidence links and minimal audit events are stored under the authenticated user.
- The raw bank CSV bytes are parsed server-side and not retained; normalized source cell strings and a SHA-256 digest are retained.
- Evidence accepts signature-checked PDF/JPG/PNG files up to 4 MiB each (40 files and 40 MiB total per draft) and stores AES-GCM ciphertext in the database. Files are downloaded as opaque bytes with `no-store` and are not antivirus-scanned. Optional field extraction runs only after the user clicks “Extract visible fields”: the server decrypts the owner-scoped file in memory, verifies its digest/signature, and sends it to Google Gemini. Extracted suggestions are shown temporarily in the screen and are not persisted. Users must compare every value with the source; extraction does not determine service codes, rates, eligibility, tax liability, deadlines, or filing figures.
- Bank debit/credit cells remain text. No amount totals, tax classifications, tax credits or payment conclusions are computed.

### Optional document extraction checkpoint — 5 December 2026

- The PRA evidence list now offers explicit, per-file Gemini extraction for visible invoice, withholding, and payment-evidence facts. The user sees the external-processing notice before choosing the action. The model output is allow-listed, confidence is labeled as an uncalibrated model estimate, and returned values remain temporary review suggestions.
- The extraction action is owner-scoped, rate-limited, decrypts evidence only in server memory, verifies the stored SHA-256 digest and file signature before the external request, and does not save extraction output or alter return/tax fields.
- `npm run verify:pra-preparation`, TypeScript checking, and focused ESLint passed after this addition. No PRA login, live portal, agent, filing, payment, database, or migration was used.

Before production release, confirm database backups and key backups are protected separately, run migration/restore tests, and obtain PRA legal/tax-expert sign-off before enabling any rules or filing functionality.

## Official-source checkpoint — checked 4 December 2026

This is a procedural-source check, not a legal opinion or a rate table:

- The [PRA-Iris FAQ](https://e.pra.punjab.gov.pk/templates/PRA_Iris_Sales_Tax_Return_FAQs.pdf) describes the monthly-return workflow and says the portal's return flow includes nil-return filing when there were no services in a tax period. Confirm current applicability and the taxpayer's facts with PRA or a qualified tax adviser before relying on that instruction.
- The [PRA-Iris User Manual, Version 4 (December 2024)](https://e.pra.punjab.gov.pk/templates/PRA_Iris_User_Manual_Version4.pdf) describes invoice management, annexures, verification, revision, extension and payment steps. It is a portal guide, not authority for current rates.
- The official [POS Component and e-IMS User Manual](https://e.pra.punjab.gov.pk/templates/POS_COMPONENT_and_eIMS_User_Manual.pdf) is a PRAL document issued 7 January 2026. It describes POS registration/integration and technical invoice workflow; it is not a legal instrument establishing e-IMS coverage, turnover thresholds or rates.
- The preparation summary now links to both official PRA-hosted manuals separately from the **Open official PRA portal** link. The portal link opens the official landing page only; no credentials, autofill, submission or payment are performed. The manuals are labelled as technical/portal guidance, and the UI says they do not confirm current rates, thresholds or legal obligations. The December 2024 manual may not reflect today's portal interface, so verify navigation on PRA before relying on it.
- The [PRA portal home](https://e.pra.punjab.gov.pk/Home.aspx) currently instructs PRA-registered persons to continue using the PRA return until the national sales-tax return is fully implemented and user-acceptance-tested. Portal notices can change; verify directly before relying on them.
- The government-hosted [Punjab Finance Act 2025](http://punjablaws.gov.pk/laws/2956.html) is available as historical law effective 1 July 2025 and remains the latest full Punjab Finance Act schedule text authenticated in this review. The official [Punjab Excise & Taxation cotton-fee page](https://excise.punjab.gov.pk/cotton_fee) states that the cotton fee was abolished vide the Punjab Finance Act 2026; that is official departmental corroboration that a 2026 Act exists, but the page does not reproduce the Act. A new lead is the [ConSerIC page](https://conseric.pk/punjab-finance-act-2026-pdf/) and its [third-party-hosted PDF](https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf). Both text-extraction chunks of the PDF have now been retrieved; the transcript runs through section 6 and the Secretary General's closing line. It reproduces a Provincial Assembly notification (`No. PAP/Legis-2(140)/2026/806`), identifies “The Punjab Finance Act 2026” as **Act L of 2026**, and states passage on 27 June 2026, Governor's assent and Gazette Extraordinary publication on 1 July 2026, with commencement from 1 July 2026. The second chunk continues the tax schedule amendments (including reported 3% foreign-exchange services and 8% event-management entries) and section 6's insertion of section 3-A into the Punjab Motor Vehicle Transaction Licensees Act 2015. These are transcribed claims, not verified legal findings. ConSerIC links to a purported [Punjab Code record](https://punjabcode.punjab.gov.pk/en/show_article/AzMBNQo.UmJXMQ--), but direct retrieval returned HTTP 500; the Punjab Code's visible latest-legislation/search pages remain stale. A fresh exact-domain search of official Punjab Laws for the Act number returned no result, and the official Finance Department's [Governing Laws](https://finance.punjab.gov.pk/governing_laws) and [Budget/ADP](https://finance.punjab.gov.pk/budget_adp) pages still expose older Finance Act material. Official Punjab Laws/Assembly/Finance Department searches did not return the full Act or Gazette. KPMG's July 2026 summary and the Excise page corroborate enactment/existence, but neither authenticates the complete text. Accordingly, the Act number, Gazette particulars and transcribed wording are stronger leads but are still **not independently verified against an official primary copy**; do not encode rates or provisions from this transcription or secondary summaries. The earlier SLD “Finance Act, 2026 (Gazetted Copy)” lead is a false positive: its linked PDF is the federal Finance Act, Act XLIII of 2026, not Punjab's Act L.

### e-IMS scope, thresholds, and notifications

- The official [PRA public e-IMS page](https://e.pra.punjab.gov.pk/public/eims.xhtml) is reachable and exposes technical guides/installers. The official [POS Component and e-IMS User Manual](https://e.pra.punjab.gov.pk/templates/POS_COMPONENT_and_eIMS_User_Manual.pdf) describes integration, POS registration, test/sandbox and production environments, and invoice fields. It is technical guidance, not a legal instrument establishing coverage or turnover thresholds.
- Official Punjab Laws search-index text for the [Punjab Finance Act 2018](http://punjablaws.gov.pk/laws/2722.html) reproduces section 59B, including PRA's power by Gazette notification to determine monitored persons/classes/services and to devise and enforce an electronic monitoring system. Its index text for the [Punjab Finance Act 2019](http://punjablaws.gov.pk/laws/2737.html) reproduces section 59B(2A), authorizing PRA, in the prescribed manner, to devise, implement and declare mandatory an electronic invoicing system. Direct full-page retrieval still failed in this follow-up; these are official search-index findings, not downloaded Gazette copies. The statutory provisions confirm enabling authority, not the operative Rules, threshold measure, covered class or implementation trigger.
- The complete 2019 e-IMS Rules and the 2024 amendment text, notification number, Gazette publication and commencement provision remain unauthenticated from an official primary source. PRA's legacy Downloads/ServiceRules routes returned HTTP 500 in this review; the separate PRA-Iris portal and POS/e-IMS technical manual are reachable but do not reproduce the legal instruments. A fresh targeted search of Punjab Code's Rules index, its article-PDF index, and exact-title/notification queries did not find the e-IMS Rules or the reported 2024 amendment; searches of PRA's official Rules-download path also returned no indexed hit. The Code search index did return an unrelated PRA rescission notice, No. PRA/ORDERS.06/2019/1562 (2020), but not the E-IMS instrument; index omissions are not proof that a law is absent. Official Assembly records remain procedural only: the [14 June 2019 sitting](https://www.pap.gov.pk/business/stn/en/21/989) lists generic rules/amendments under sections 5 and 76, and the [13 June 2024 sitting](https://www.pap.gov.pk/business/stn/en/22/1290) records laying of section 5(3) notifications. Neither identifies or reproduces the e-IMS Rules or the 2024 amendment. Secondary reporting and commercial compilations are not used to encode thresholds.
- Secondary reporting continues to say the 2024 amendment reduced the restaurant figure from Rs10 million to Rs6 million, leaving Rs10 million for other services. [Business Recorder's 12 July 2024 report](https://www.brecorder.com/news/40312534/pra-amends-electronic-invoice-monitoring-system-rules) and [Dawn's 9 August 2024 report](https://www.dawn.com/news/1850980) attribute the change to PRA, but use “annual revenue/income” language and do not reproduce or cite the underlying instrument. The legal wording, measure, trigger period and scope therefore remain unverified here; do not treat those reports as primary-law confirmation.
- [APP's 23 September 2026 report](https://www.app.com.pk/domestic/pra-registers-35000-new-businesses-across-punjab/) attributes to PRA Chairman Moazzam Iqbal Sipra the statement that businesses with “a monthly sales volume of up to Rs. 500,000” are required to connect to e-IMS. [Business Recorder's 24 September report](https://www.brecorder.com/news/40440891/pra-registers-35000-new-businesses-in-tax-drive) repeats that they “would be linked.” Neither report identifies a rule, notification, Gazette notice, implementation date, covered service class, or how “up to” is meant to operate. Treat this as a reported public statement, not a confirmed legal threshold or a reconciliation with the reported annual figures. Do not multiply Rs500,000 by 12 to infer a legal Rs6 million threshold.

Accordingly, the workbench remains preparation-only: no current PRA rate, service-code mapping, e-IMS eligibility rule/threshold, nil-return rule, deadline, input-credit eligibility or filing behavior is encoded from this source check. No PRA return, payment or e-IMS submission path is enabled. Re-verify primary law and PRA notifications for the relevant tax period before any rules-engine phase.

## Phase 3 readiness / QA checkpoint — 4 December 2026

Phase 3 has started with offline, non-legal QA only. No staging or production database was changed.

**Completed:**

- `node scripts/verify-pra-preparation-workspace.cjs` passed. It checks the PRA calculation/submission/payment rollout switches remain closed, owner-scoped access expectations, CSV values remain text/unreviewed, and evidence encryption round-trip, binding, and tamper detection.
- `prisma validate --schema=prisma/schema.prisma` passed using a dummy local `DATABASE_URL` solely to satisfy schema configuration. This validates the Prisma schema; it does **not** connect to or test a database or apply the migration.
- Prisma Client generation from the workspace schema succeeded in an isolated temporary dependency directory; full-repository `tsc --noEmit --pretty false --incremental false` passed.
- Focused ESLint with `--max-warnings=0` passed on the PRA preparation actions, route, page, component and helper modules.

**Blocked / not run:**

- The sandbox has no `DATABASE_URL` in its process environment and no staging database connection. Do not run `prisma migrate deploy` until a confirmed staging target and backup/restore plan are supplied.
- Migration apply/rollback/restore tests, database-backed integration tests, Next production build and browser end-to-end checks remain unrun.
- A direct `npm ci --ignore-scripts` was blocked because the existing `package.json` and `package-lock.json` are out of sync (`@emnapi/core@1.11.3` and `@emnapi/runtime@1.11.3` are missing from the lock). An isolated full install was used for typecheck/lint; temporary dependencies and the project symlink were removed afterwards. The workspace `package.json` and lockfile were left unchanged, and `node_modules` is absent.

**Next safe actions:** obtain a designated staging database through the project's secret-management process; reconcile the dependency lock with approval before a clean install; then run migration/rollback/restore checks and authenticated owner-isolation tests in staging. Legal/rate/e-IMS behavior remains out of scope until primary sources and expert sign-off are available.
