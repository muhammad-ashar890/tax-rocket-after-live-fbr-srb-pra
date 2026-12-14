# SRB (FORM SST-03) Offline Sample Pack Guide

Business Profile: **Indus Cloud & Logistics (Pvt) Ltd** · STRN/SNTN: `4123456-7` · Authority: **SRB (Sindh)**

## Files in `sample-srb-pack/`

1. `01-srb-annex-c-sales-aug-2026.{csv,xlsx}` — August 2026 standard 15% IT consulting sale (Rs 100,000 value / Rs 15,000 tax).
2. `02-srb-annex-a-purchases-aug-2026.{csv,xlsx}` — August 2026 registered cloud purchase (Rs 400,000 value / Rs 60,000 tax).
3. `03-srb-annex-c-sales-sep-2026.{csv,xlsx}` — September 2026 mixed sales:
   - Standard 15% consulting with 20% buyer withholding (`SEP-S-101`)
   - Reduced 3% IT software under Option Form S (`SEP-S-102`)
   - First Schedule exempt education/IT workshop (`SEP-S-103`)
4. `04-srb-annex-a-purchases-sep-2026.{csv,xlsx}` — September 2026 purchases:
   - Registered Rs 230,000 gross cloud purchase with 20% corporate withholding (`SEP-P-201`)
   - Registered Rs 115,000 gross advertising purchase with 100% Rule 3(5) withholding (`SEP-P-202`)
   - Unregistered purchase with 100% Rule 3(4) withholding (`SEP-P-203`)
   - Registered goods purchase Rs 59,000 gross (`SEP-P-204`)
5. `05-meezan-bank-srb-sep-2026.{csv,xlsx}` — Meezan Bank statement matching all three `>= Rs 50,000` registered purchases in September 2026 within 180 days (net of withholding!).

## Automated End-to-End Verification

Run:
```bash
node scripts/verify-srb-e2e-pack.cjs
```
