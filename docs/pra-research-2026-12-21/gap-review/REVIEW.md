# TaxRocket PRA follow-up review

The 19 supplied deliverables in this folder supersede the earlier candidate datasets for research review. They have not been imported as production law. [Inventory and hashes](inventory.json) cover all 67 outer files. The separate nested archive contains 19 matching documents. Run node scripts/audit-pra-research.cjs with the supplied archive path to repeat the extraction and structural checks. No supplied generator or workbook macro was executed.

## Before and after

| Artifact | Prior | Follow-up |
|---|---:|---:|
| Rates | 75 | 75 |
| Withholding decisions | 20 | 25 |
| Portal mapping rows | 22 | 25 |
| Source entries | 23 | 29 |
| Test records | 80 | 90 |

The package also has 39 legislative entries, 14 deadline entries, 14 digital collection entries and 12 proposed rules. Six workbooks were readable. Sheet inventory is separate from current portal acceptance. Original rate and test IDs survived. Rate CSV and JSON values agree. The compared rupee and paisa totals reconcile, including the 12-part Rs 160,000 example. These checks do not independently validate every legal conclusion or every calculation.

All 75 rate candidates are grade C, including the 67 labelled VERIFIED. The author marks four tests as legal expectations. Retain them for legal review until their governing sources are authenticated. Two cases cover arithmetic, one requires portal verification and 83 explicitly need legal review. Avoid using inherited default-model amounts as filing expectations.

## Prior checklist reassessment

No new item satisfies all acceptance criteria of the ten open groups in the [original checklist](../README.md). The score remains 15 of 25, or 60% available and 40% outstanding. This conservative binary score hides partial progress and is not an estimate of work hours.

| Group | Status | Evidence still needed |
|---|---|---|
| 16. Current law | Partial | Official amendments, exclusions and dates |
| 17. Capital ordering | Open | Explicit 16C and 16CC sequence, also reconcile Adjustment Rule 5 |
| 18. Capital lifecycle | Partial | Commencement, transition, rounding and disposal |
| 19. Credit and refunds | Partial | Separate missed claims from unused input. Verify audit and refund procedures |
| 20. Withholding | Partial | /845 and /846 identities corrected. Verify effective dates and /823 changes |
| 21. Digital collection | Partial | Substituted /816 and merchant credit |
| 22. Rates | Partial | Primary schedules and five conditional rows |
| 23. Jurisdiction | Partial | Interprovincial cases and reverse charge |
| 24. Deadlines | Partial | Applicable notices, extensions and revision permission |
| 25. Portal | Authenticated evidence required | Current codes, accepted uploads and workflow |

## Decisions for development

Keep the calculations unchanged. The reproduced [legislation and rules](https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf) support separate guidance for missed claims (Adjustment Rule 2(3)), unused input (Rule 7(2)), advertising withholding (Withholding Rule 13(2)) and revision permission (section 35(6)). A four-period delayed claim window and four-month unused credit condition cannot establish a single automatic expiry. The portal codes 150106, 150108 and 150109 remain disputed. Do not assign a carry-forward code from the legacy report alone.

Start with [remaining evidence requests](PRA_Remaining_Evidence_Required.md), [portal checklist](PRA_Authenticated_Portal_Checklist.md) and [capital alternatives](PRA_16C_16CC_Final_Analysis.md). Use redacted records only.
