# Sindh Revenue Board (SRB · FORM SST-03) Offline Testing & Compliance Guide

This guide covers end-to-end verification and statutory coverage for the Sindh Revenue Board (`SRB`) module across Phases 1–7 (`lib/sales-tax/rules/srb-services/*`, `lib/sales-tax/srb/*`, `components/tax/sales-tax/srb/*`, `app/actions/sales-tax-srb.ts`, `app/api/sales-tax/srb/[id]/export/route.ts`, and `tr-filing-agent/srb-portal-driver.js`).

---

## 1. Statutory Scope Implemented

- **Rates & Notifications**: Sindh Sales Tax on Services Act, 2011 (updated through **Sindh Finance Act, 2026** and Notifications `SRB-3-4/40/2025`, `SRB-3-4/41/2025`, `SRB-3-4/24/2026`, `SRB-3-4/25/2026`, `SRB-3-4/26/2026`). Standard 15%, 19.5% telecom, Second Schedule Part II reduced & specific rates, and **First Schedule (`Section 10(1)`)** exemptions (`exemptions.ts`).
- **CPC v2.1 Service Codes**: Complete CPC hierarchy validation and rate catalog (`cpc.ts`, `cpc-data.json`, `rates.ts`).
- **FORM SST-03 & SST-03A Computation (`compute.ts`, `amendment.ts`)**:
  - Output rows `9a` (standard), `9b` (reduced/specific — non-adjustable against input tax under Part II General Condition 1), First Schedule exempt tracking, and `Annex-D` (`Row 10`) exports.
  - Input rows `1` (`Annex-A` purchases), `2` (`Annex-B` customs GDs incl. 3% VAT), `3` (`Annex-E` **Section 15B `1/12th`** Chapter 84/85 monthly installments & Section 15A(1)(f) exclusive taxable use), `4` (**Rule 22(3)** automatic common input apportionment across 9a / 9b / exempt / export / out-of-Sindh turnover), `6` (prior Row 19 credit brought forward), `7` (buyer-withheld credit), `14` (capital goods carry-forward vs `Row 16` refund election), `14a` (agent withholding payable), `14b` (collection agent liability), `18` (June end-of-year refund), `19` (credit carried forward), `25` (`SST-03A` previous tax paid), and `26` (net payable/refundable).
- **Withholding Rules, 2014 (`withholding.ts`, `withholding-docs.ts`)**:
  - `20%` (Rule 3(3) companies/budget entities), `80%` (Rule 3(4A) Govt/non-company SOEs), `100%` (Rule 3(4)/(5)/(5A) unregistered, non-ATL, non-resident, ads, renting, insurance/commission agents, 2%/5% contractors), and `0%` exempt (Rule 3(1) proviso telecom, power transmission, banking, FI, non-reinsurance insurance, port/airport).
  - Head `B-02384` / `S1` series CPR deposit guidance + printable/Excel **Form SSTW-05 & Form SSTW-06** certificate pack.
- **Place of Provision 2023, Option Forms B–S, Collection Agents & OIB POS (`options.ts`, `collection-agents.ts`)**:
  - Option Forms (`B, C, F, G, I, L, R, S`) validation, missing-form warnings, and same-FY continuity.
  - Inter-provincial `50% / 50%` split calculator (Rules 8–10) feeding out-of-Sindh turnover into Rule 22.
  - `Annex-C1` Table-I (`Row 14b`) & Table-II (`provider credit`), plus `Re 1 / invoice` OIB POS service fee tracking.
- **Multi-Month Continuity, Section 73 & Annual FY Rollup (`continuity.ts`, `bank-verify.ts`, `annual.ts`)**:
  - One-click Row 19 -> Row 6, active `1/12th` Annex-E capital goods, and same-FY Option Form continuity.
  - Section 73 (`>= Rs 50,000` single & cumulative registered purchases) flagging, manual banking proof entry, 180-day payment window validation, and `.csv`/`.xlsx` bank statement debit auto-matching.
  - July–June 12-month consolidated SST-03 schedule & continuity audit at `/tax/sales-tax/srb/annual` (including dual FBR+SRB cross-reference).
- **e-SRB Portal Connect & Desktop Handoff (`srb-connect-step.tsx`, `server-loader.ts`, `tr-filing-agent/srb-portal-driver.js`)**:
  - Step 10 `"SRB Connect"` wizard screen mirroring FBR Connect: Head `B-02384` challan split summary, one-click copy-ready `SST-03 / SST-03A` row values, all Excel/CSV/JSON/TXT downloads, manual PSID/CPR submission recording, and **TR Filing Agent** handoff (`flow=srb`, `https://e.srb.gos.pk/` isolated `srb-portal-*` partition) with read-only e-SRB DOM census capture (`latest-srb-census.json`) and guided human checkpoints (`session_reconnect`, `srb_review_pause`, `payment_psid`, `final_submit_confirmation`).

---

## 2. Offline Sample Pack (`sample-srb-pack/`)

Regenerate the synthetic August & September 2026 fixtures anytime:

```bash
node scripts/generate-sample-srb-pack.cjs
```

See `sample-srb-pack/00-START-HERE-SRB-TEST-GUIDE.md` for exact invoice values, expected Row 19 -> Row 6 carry-forward (`Rs 45,000`), Rule 22 apportionment (`Rs 14,625`), Row 14a withholding (`Rs 27,000`), and Meezan Bank Section 73 auto-verification (`3/3` matched).

---

## 3. Automated Verification Commands

```bash
# 1. Core SRB statutory & CPC/rate rules (480 checks)
node scripts/verify-srb-rules.cjs

# 2. SST-03 calculation, Phases 2-6 features, exports & bank matcher (260 checks)
node scripts/verify-srb-return.cjs

# 3. End-to-end sample-srb-pack file-to-export pipeline (no DB required)
node scripts/verify-srb-e2e-pack.cjs

# 4. e-SRB Portal Connect, desktop handoff & TR Filing Agent driver (26 checks)
node scripts/verify-srb-phase7-connect.cjs

# 5. English-only UI verification
node scripts/verify-ui-english-only.cjs

# 6. Live PostgreSQL server-action & isolation suite (requires reachable DB)
node scripts/verify-srb-module.cjs
```
