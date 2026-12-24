# PRA Iris — Authenticated Portal Observation Checklist + Template Inspection (Gap 10)

**21 Dec 2026. No credentials requested or used. No filing/payment performed.** Grade key: B = official public docs/templates inspected this research; G = requires taxpayer-controlled authenticated observation.

## A. Templates actually downloaded & inspected (B) — 21 Dec 2026, macros NOT executed
All six public links from https://e.pra.punjab.gov.pk/public/txplogin.xhtml returned HTTP 200:
| Workbook | Sheet(s) | Embedded version / sample period | Visible header row (observed labels) |
|---|---|---|---|
| Sales_Invoice_Template_latest_pra_CA.xlsm (155KB) | SALES_INVOICES + hidden REFERENCES | `…_DSI_~_1.0.7`, sample Tax Period 2024-08 | Sr., Particulars of Buyers, Sale Type, Destination of Supply, Document, Sale Type, Rate, Tax Reverse Charged u/s 4, Value of Sales Excl. Tax, Sales Tax/FED, ST Withheld, Business ID, Branch ID, Invoice Ref No., Reason, Remarks, Validation Details (+ merged sub-columns) |
| Purchase_Invoice_Template_latest_pra.xlsm (214KB) | PURCHASE_INVOICES + hidden REFERENCES | `…_DPI_~_1.0.6`, sample 2025-08 | Sr., Particulars of Sellers, Sale Origination Province of Supplier, Destination of Supply, Document, Purchase Type, Rate, Tax Reverse Charge u/s, Value of Purchase, Sales Tax/FED, input Credit, ST Withheld, Exemption/Zero/Reduced Reference, Invoice Ref No., Reason, Remarks, Validation Details |
| Annex_D(Template).xlsm (151KB) | Annex_D + hidden REFERENCES | `Annex_D-_~_EGDs_~_1.0.0` | Sr, Buyer Name (Foreign), Buyer Country, Description, Doc Tariff Code (8-digit), SBP Code (4-digit), Doc Invoice Date/Number, Foreign Exchange, Currency, Exchange Rate, Notification Ref, Actual/Estimated Date, Value in PKR, Exempt Sales Tax Involved |
| collecting_agent_template.xlsm (144KB) | Collecting_Agent + hidden REFERENCES | Not Validated sample | Sr, Name of Service Provider, CNIC/PNTN of Service Recipient, Name of Recipient, Transaction No./Code, Transaction Date, Value of Services, Rate, Sales Tax Invoiced, Sales Tax Collected |
| collecting_agent_bank_14a_template.xlsm (144KB) | Collecting_Agent + hidden REFERENCES | `Collecting_Agent-_~_14A_~_1.1.0` | Sr, CNIC/NTN of Service Provider, Name, MCC Code, Name of Collecting Agent, Date of Transaction, No. of Invoices, Merchant ID, POS Machine ID, **Sales Tax Rate**, Total Value of Service, Service Value (Tax Inclusive) Y/N, **Sales Tax Collected by Collecting Agent**, Discount |
| ePayment_STWH_Import_Template.xls (36KB, legacy .xls) | Withholdee | Sample rows only | Registration_No, Service Provider Name, No_Of_Invoices, Business_Name, SalesTax_Withheld/Collected… |

Caveats: merged header rows flatten in extraction (exact column order/count needs visual workbook check — checklist item G-1); sample periods/rows are historical; hidden REFERENCES sheets contain dropdown lists (provinces, rates incl. 0/0.01… values, reasons). Template acceptance in current authenticated portal = G.

## B. Read-only authenticated observation checklist (taxpayer operates; researcher receives REDACTED screenshots/exports only — mask NTN/CNIC/passwords/PIN/OTP, keep codes/labels/amounts)
1. **Identity/header:** represented taxpayer display, registration no. type, Business/Branch IDs, user role, Task 35 period selector (month/year) — screenshot.
2. **Return screens (same period):** Data entry, Annex A/B/C/C1/D/I/G tabs, Sales Tax Credit/Debit rows **with visible amount codes** — resolve 150106 vs 150108/150109 conflict and 150301–303; note whether capital instalment has a distinct field/row in 2026.
3. **Discriminating tests (use draft/test period if portal allows, else existing filed period):** enter Cases A, B, G (16C/16CC file) — record portal's payable/m "allowed under 16C" outputs; zero-output month; Rs.100,001 capital input rounding.
4. **STWH:** Annex-A loading, verify/reject states, delayed-deposit effect, 7a liability rows.
5. **Digital:** merchant-side credit path for one bank-collected transaction (certificate → return line?); collecting-agent statement upload using bank template; serial-13 club split if available.
6. **Draft vs filed vs paid:** Save/Draft list, Submit confirmation + Completed Tasks, Print/acknowledgement, PSID generation vs CPR payment entry (Payment tab lookup vs manual entry; heads B-02382/B-02385 as applicable).
7. **Templates fresh download** from inside portal (compare versions 1.0.7/1.0.6/1.1.0 above), one valid + one invalid import result per annex.
8. **Withholding-only taxpayer:** statement filing incl. nil statement availability; quarterly/annual classes if any shown.

**Stop rules:** no passwords/OTP/PIN sharing; no live submission/payment for research; stop if portal asks for payment credentials. Evidence returned should include date/time, period, role, and screenshots with secrets blanked.
