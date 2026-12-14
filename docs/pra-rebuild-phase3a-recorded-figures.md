# PRA rebuild Phase 3A — recorded invoice figures

## Scope and prerequisites

Apply rebuild Phase 1, Phase 2 and the Phase 2 checkmarks correction before this incremental patch. This is the first Phase 3 increment, not a completed verified PRA calculator or annexure generator. No schema, migration, FBR/SRB source, Bank Intelligence or portal changes.

## Implemented

On **Your figures**, the existing owner-scoped calculation snapshot supplies saved workpapers. The UI automatically adds the recorded sales value/tax and purchase value/tax with the existing integer-paisa summarizer; reported withholding appears if present. Zero is different from missing; partial fields are labelled. Empty means no recorded amounts, not a nil return. The snapshot action rejects over 500 records and unsupported versions; errors or period mismatch suppress totals. Reload reads another point-in-time snapshot. Changing drafts or period cannot display a previous response after a newer one.

These are literal sums, including possible duplicates and out-of-period entries; the alerts on **Check problems** must be reviewed. No rates, eligibility, cap, withholding entitlement, final liability, carry-forward, portal annexure, approval, submission or payment is inferred. Data may change in another session after loading; reload is needed. Existing optional scenario tools remain separate. The existing checklist race and multi-entry navigation-guard limitation remain unresolved.

## Verification status and open legal/portal gates

- Punjab government's indexed [Finance Act 2025](http://punjablaws.gov.pk/laws/2956.html) documents historical service-rate schedules and conditions. Do not treat historical text as current for every period or taxpayer.
- The indexed [Sales Tax on Services Act](http://punjablaws.gov.pk/laws/2506.html) still displays an earlier cap. Secondary 2026 Act discussions report a later change, and the [2026 Finance Bill](https://sldsystempk.com/view/uploads/documents/finance_act/Punjab%20Finance%20Bill,%202026.pdf) is a proposal, not proof of enactment. Official signed enacted text and later applicable notifications/sector exceptions remain to be authenticated. The cap and capital interaction are not resolved.
- The official [2024 PRA return manual](https://e.pra.punjab.gov.pk/templates/PRA_Iris_User_Manual_Version4.pdf) describes Annex C domestic sales and Annex A purchases, but these records do not establish domestic/export classification, current portal field mapping or claim eligibility. Nothing is automatically assigned to an annexure.
- Official original notifications 845/846, current effective rules, taxpayer-specific rates/classification, relevant input eligibility/withholding conditions, rounding and authenticated portal/annexure mapping remain necessary before presenting an automated verified return. See existing source-register docs; a law, bill or old guidance should not be silently substituted for current applicable law.

## Local check

Use a synthetic PRA test draft. Enter one sales invoice value 1000 and recorded tax 160, then a purchase invoice value 200 with recorded tax 32. Open **Your figures**: recorded sales and purchase cards should show those separate amounts, not 128 tax payable. Make an additional invoice with a missing tax amount and confirm the sales-tax card is marked partial; an empty draft must show no amounts rather than a nil return. Edit saved data and use Reload figures; visit Check problems for recorded warnings. The existing scenario tools stay in the expandable panel.

Checks performed: TypeScript; mocked/jsdom figures UI including race/error/empty/missing/period cases; owner/limit/version snapshot tests with mocked transaction; exact-paisa source summary; other PRA shell and calculation tests; selected shared/FBR/SRB regressions. Database-dependent review checks skipped without a DB. No real browser visual, live PRA portal, production build or end-to-end DB test was performed for this increment.
