# PRA Capital Goods Lifecycle under s.16CC — Gap 3 Resolution Attempt

**21 Dec 2026. Grade: C for statutory texts read in compilation; F for every operational default below (labelled POLICY).** No PRA circular on s.16CC commencement/transition/disposal/rounding was located despite targeted search — each such item states the minimum evidence needed.

## 1. Qualifying assets — what the law actually says
- **s.16CC text [C]:** "capital goods, machinery, and fixed assets" — **no definition, no Customs Chapter 84/85 limit** (that limit belonged to repealed 2017 s.16C, compilation p.100 footnote — historical only).
- **s.16B screens first [C]:** (a) capital goods not exclusively usable/used in taxable services barred; (i) vehicles incl. 3/2-wheelers barred; (s) building/construction material, paints, fittings, furniture, office equipment permanently attached **barred unless directly used in economic activity of ≥16% payer**; (g)/(h) <16% outputs; (l)–(n) personal/non-business/unrelated; (nn) tax-free outputs; (ff) non-ATL supplier (2026-07+).
- **⚠ NEW interface conflict [E]: Adjustment Rule 5** (compilation printed p.298): "no input tax adjustment shall be admissible in respect of **permanent or fixed assets of general nature or character, furniture and fixtures, construction materials and multiple-use goods**". No 2026 amendment to R5 appears in the compilation. Whether s.16CC (later, specific, non-obstante vs s.16C only) overrides R5 for qualifying machinery is **unresolved**. Software: asset-class flag `ADJ_R5_RISK` for furniture/fixtures/construction/multiple-use; machinery/plant/computers = lower risk but still adviser-confirmed. **Evidence needed:** PRA clarification or amended Adjustment Rules.
- Asset classes (POLICY table, counsel to sign per taxpayer): machinery/plant, computers/servers, imported machinery (GD) → instalment-eligible if 16B-clean. Vehicles → barred upstream (16B(i); 4-wheeler scope = counsel pin, do not assume). Building/leasehold improvements, furniture → grey (16B(s) + R5). Software/intangibles → grey (good vs service input under s.16(1) "exclusively used"—compilation wording verified p.94). Mixed use → apportion first (Adj. R3 post-/845), instalment-split only eligible slice.

## 2. Lifecycle rules — settled vs POLICY (all operational items F)
| Issue | Position |
|---|---|
| Instalment count/amount | 12 equal monthly instalments [C]. Start period, base (invoice vs capitalisation date), pre-Jul-2026 assets, nil-output slide/lapse, disposal, credit notes: **no authority located (F)** |
| POLICY start | Instalment 1 in tax period of invoice/GD (configurable; warn if ≠ capitalisation) |
| POLICY pre-2026-07 | Already-adjusted input untouched. Unclaimed-but-valid (s.16 ≤6 periods) balances: manual opening schedule only with adviser election (grandfather-full-claim vs new 12×) — **both shown, never auto-created** |
| POLICY nil/insufficient output | Instalment slides (due-unutilised tracked, re-offered); ordinary blocked → Adj.R7(2) track |
| POLICY disposal/theft/destruction | Freeze schedule at disposal period; utilised stands; remainder STRANDED_REVIEW (no auto-reverse/claim) |
| Credit notes (Adj. R8) | Within 90 days of period requiring modification; reduce unadjusted balance first; utilised instalments reversed in note period only |
| Supplier becomes inactive later | s.16B(1)(ff) assessed at invoice/claim evidence snapshot; subsequent deposit/status change → PROVISIONAL review, never silent reinstatement (handover-consistent) |
| Deregistration | Final return (s.37); stranded balances remain flagged, no refund generated |

## 3. Rounding — arithmetic settled, legal requirement F
Rs.160,000 = 16,000,000 paisa. ÷12 = 1,333,333p remainder 4p. **Final-residual: months 1–11 Rs.13,333.33 (1,333,333p), month 12 Rs.13,333.37 (1,333,337p); sum = Rs.160,000.00 exactly.** Agent-1's Rs.13,333.67 final (cumulative Rs.160,000.30) is **arithmetically wrong by Rs.0.30** — corrected (test PRA-085). No statute/portal rounding rule located: final-residual is a SOFTWARE POLICY (alternative: distribute 1p to first 4 months). Portal may enforce rupee rounding — G test with Rs.100,001 input distinguishes invoice/instalment/balance rounding.

## 4. Ledgers (Rs; output 100,000/mo unless stated; I-2 default display, I-1 where divergent)
**Normal:** Jul-26…May-27 instalments 13,333.33 (11×), Jun-27 13,333.37; payable 86,666.67/mo (86,666.63 final); balance 160,000.00→0.00. (Full table in previous Capital Goods file, arithmetic re-verified.)
**Insufficient output (Aug-26 output 10,000, cap 8,000):** usable 8,000, slid 5,333.33 re-offered Sep (policy); schedule extends beyond 12 calendar months under slide — flag vs Iris.
**Zero-output (Sep–Nov-26 output 0):** usable 0 ×3, slid 40,000.00 cumulative; Dec catch-up NOT assumed (no authority for multi-instalment catch-up in one month) — adviser election required.
**Disposal after month 6 (Dec-26):** utilised 79,999.98; stranded 80,000.02 → STRANDED_REVIEW.
**Credit note month 4 (−20% value):** eligible input 128,000; unadjusted balance reduced prospectively; utilised 39,999.99 stands unless note-period reversal elected under Adj.R8.
**Pre-Jul-2026 transition cohorts:** (i) fully adjusted pre-Jul → preserve, block duplicate; (ii) partly adjusted → claim≠applied, manual opening only; (iii) unadjusted carried → reconcile Jun→Jul by invoice, no auto-reset to instalment 1; (iv) first claim Jul-26+ for pre-Jul purchase → commencement trigger unresolved (invoice/capitalisation/claim) — all four need PRA written treatment.
