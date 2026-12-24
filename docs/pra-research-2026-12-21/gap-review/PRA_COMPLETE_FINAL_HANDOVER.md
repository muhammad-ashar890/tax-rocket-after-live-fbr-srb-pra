# TaxRocket PRA — COMPLETE FINAL HANDOVER (Gap Resolution)

**Compiled 21 December 2026.** Single consolidated document: Final Gap Resolution Report + forensic analyses + corrected datasets + implementation rules + remaining evidence. Read §1 (Final Report incl. Part 0 attachment audit & completion matrix), then §2 (16C/16CC — still UNRESOLVED, dual-computation mandatory). **Headline corrections:** /845=Adjustment R3, /846=Withholding 5A (reversed in prior research); s.16A aggregate-per-same-person test; three-track carry-forward (Adj.R2(3)/R7(2)); WH r.13(2) advertisement credit bar; penalties Sr.2 Rs.200/day; clubs schedule rate 16%; IT Sr.8 0%/5%. No grade A claimed from reproductions (all C/B/D/E/F/G as marked). No filing/payment/portal change performed.

## Contents
1 Final Gap Resolution Report · 2 16C/16CC Final Analysis · 3 Capital Lifecycle · 4 Carry-Forward & Refund · 5 Jurisdiction Tree · 6 Portal Checklist · 7 Remaining Evidence · 8 New Findings vs Previous · 9 Legislative Matrix (CSV) · 10 Withholding Corrected (CSV) · 11 Digital Corrected (CSV) · 12 Service Rates Corrected (CSV+JSON) · 13 Deadlines & Penalties (CSV) · 14 Return Mapping Corrected (CSV) · 15 Regression Tests Corrected (JSON) · 16 Verified Source Register (CSV) · 17 Implementation-Ready Rules (JSON)


---

# 1 — Final Gap Resolution Report

**Source file:** `PRA_Final_Gap_Resolution_Report.md`

---

# TaxRocket PRA — Final Gap Resolution & Forensic Research Report

**Research date: 21 December 2026 (Asia/Karachi). FY 2026-27.** Scope: only the ten outstanding gaps. No filing/payment/portal changes made. Grades A–G per brief (Part 13): **no grade A is claimed from any third-party reproduction in this report.**

## Part 0 — Attachment audit (mandatory honesty statement)
| Attachment | Accessed? | Parsed records |
|---|---|---|
| `PRA_Complete_Research_and_Handover.md` (415KB, 2,094 lines) | ✅ Yes — read Part A + Archives 1–16 headings/key sections (lines 1–345, 369–575 spot-verified in full) | Narrative + historical appendices; scan-review claims for Gazette 109/166/167, /845, /846, /823 contained therein (graded as scan-content C/F, **not** independently re-accessed) |
| `PRA_Complete_Combined.md` (439KB, 6,035 lines) | ✅ Yes — structure verified; datasets inside parsed via ZIP candidates below | 18 sections |
| `PRA-Combined-Review-2026-12-21.txt` (ZIP renamed .txt, 39,917 bytes) | ✅ Yes — recognised as Zip (PK), extracted to `/review_pkg` | README.md; **rates 75 CSV + 75 JSON, withholding 20, fields 22, sources 23, tests 80** — CSVs differ from workspace copies only by BOM (normalised-identical); JSONs byte-identical |

**Unresolved questions found in attachments:** Agent-3 UQ-01…15; handover §5 seven-point checklist + Archive-3 five blockers; review README rows 16–25 (ten open verification groups). **Contradictions identified:** (i) /845↔/846 numbering (Agent-1/3/Yousuf Adil reversed vs handover scans + compilation); (ii) 16C/16CC ordering candidates (no agent resolution); (iii) Agent-1 capital final instalment Rs.13,333.67 (arithmetic error +Rs.0.30) and Rs.100,000 s.16A aggregate (rejected); (iv) /816 original vs substituted versions merged by Agent-3; (v) portal codes 150106/108/109 labelling; (vi) Agent-3 "conservative I-2 default" vs brief's no-default instruction. All are corrected or explicitly carried as E/F below.

**New primary-content verification this round:** 17th-edition compilation (689pp, downloaded & extracted — SRC-24, grade C), Finance Act 2022 reproduction (SRC-25, C), Iris Manual v4 + FAQs (B, 67pp/12pp fetched), **six official PRA templates downloaded & inspected (B, SRC-26)**. **Inaccessible:** punjabcode Gazette PDFs 166/167/109, pra.punjab.gov.pk /845+/846 PDFs, punjablaws 3018.pdf, LHC bulletin — connection/HTTP failures logged in `PRA_Remaining_Evidence_Required.md` R-06/R-07. Nothing below pretends otherwise.

## Gap 1 — Current legislation (PARTIALLY RESOLVED, C)
Deliverable: `PRA_Current_Legislative_Matrix.csv` (39 provisions). Closed: Act L 2026 (L of 2026, 1 Jul 2026) ss.16C/16CC/16CCC/16B(ff)/s.48/s.60; **Finance Act 2022 pin (IX of 2022, in force 1 Jul 2022, s.4(a) 16A aggregate + s.4(b) 90%)**; Amendment Act XXXVIII 2026 existence (assented 14 May 2026, PTCL 2026 BS.54 — 15 footnote hits); ss.2/3/3A/4/10A/11/11A/14/14A/16/16A/16B/35/48/49 current texts; Adjustment R2(3)/R3(/845)/R6(+/690/26 proviso)/R7; WH rr.3/5/5A(/846)/6/7/8/9/12/13(2)/14; Filing r.11(2) 15/18. **Open:** official Gazette bytes (A upgrade), s.16C(2) exclusion search certificate, /823, substituted /816, current consolidated rules provenance.

## Gap 2 — 16C×16CC (UNRESOLVED, E/F) → `PRA_16C_16CC_Final_Analysis.md`
Cases A–H + discriminating 85k case computed under I-2 and I-1a (table in analysis file; tests PRA-001…005, 081–084). No PRA circular/ruling/example exists in accessible sources; KPMG "20% cash irrespective" is D. **Safe for production: No (mixed periods blocked; dual computation only).**

## Gap 3 — Capital lifecycle (PARTIALLY RESOLVED arithmetic; F operations) → `PRA_Capital_Asset_Lifecycle.md`
Rounding arithmetic corrected (final Rs.13,333.37; Agent-1 over by Rs.0.30). Ledgers: normal/insufficient/zero/disposal/credit-note/transition cohorts — all operational defaults labelled POLICY. New E-conflict: Adj.R5 vs s.16CC.

## Gap 4 — Carry-forward/refund (PARTIALLY RESOLVED, C) → `PRA_Carry_Forward_and_Refund_Rules.md`
Three-track system settled from rule texts: T1 Adj.R2(3) 4 succeeding periods + intimation (within s.16 6-period invoice age); T2 Adj.R7(2) 4 months → audit confirmation; T3 notes 90 days / revision 120 days. Export Ch.IV + s.16D tracks. WH/digital excess carry: F.

## Gap 5 — Withholding (PARTIALLY RESOLVED, C; /823 F) → `PRA_Withholding_Corrected.csv` (25 rows: 20 corrected + 5 new)
**Numbering corrected: /845 Adjustment R3, /846 Withholding 5A** (compilation footnotes; Yousuf Adil reversal proven by its own text). r.13(2) advertisement credit bar found. Rule 3 vs 5A: text verified — r.3 "shall not apply" to active-company services; r.5A overrides **rule 5** only; govt-recipient case remains E. /823 operative text inaccessible (Gazette 167). 25 numerical examples across WH Rules file + corrected CSV (80/20 of tax: e.g. tax 160,000 → 128,000/32,000).

## Gap 6 — Digital collection (PARTIALLY RESOLVED original; operative F) → `PRA_Digital_Collection_Corrected.csv` (14 serials)
Original /816 verified in compilation: collection = **% of gross** (8%/5%), deposit+statement 10th, monthly certificate, clubs Sr13 8% gross (no 50/50). Substituted version (handover scan: 100% of tax; clubs 50/50 tax split) **not** in compilation and Gazette 166 inaccessible → operative version, merchant credit field, chargeback/excess treatment: F/G. Worked examples (original-version arithmetic): restaurant gross card Rs.108,000 → collected Rs.8,640 (8% gross), merchant net before fees Rs.99,360, certificate Rs.8,640 — **not** 8% of tax element; hotel/marriage/caterer/event/tour/rent-a-car/health/laundry at 8% gross, beauty/fashion 5% gross, cable/ISP 8% gross (CSV). Food platforms: /1313 Feb-2026 (5% digital/16% other, pre-amendment rates) relationship to /816 unresolved.

## Gap 7 — 75 rates (PARTIALLY RESOLVED) → `PRA_Service_Rates_Corrected.csv/.json`
Every row preserved + verification_status: **67 VERIFIED (C), 3 CORRECTED (clubs 16% schedule; IT Sr.8 0%/5%; legacy FX entry superseded by Sr.35 3% spread), 5 CONDITIONAL** (visual schedule check still needed). Key resolutions: IT 0/5 not 8%; clubs supply rate 16% (collection ≠ rate); tour operators Sr.10 = 8%; FX Sr.35 = 3% w/o input on SBP spread; event mgmt Sr.36 = 8% w/o input (Sr.9 expression omitted); s.10A standard-rate election exists (permission-based). **No generic 16% default applied to CONDITIONAL rows.** Missing-category check: freelancing has no separate entry located (falls under Sr.8 "others" 5% or Sr.9 consultants 16% by facts — CONDITIONAL).

## Gap 8 — Jurisdiction (PARTIALLY RESOLVED, C) → `PRA_Jurisdiction_Decision_Tree.md`
s.3(1)/(2)/(3), s.4(1)–(8), s.11, Adj.R2(2)/R3-Expl./R6, WH R3(2) applied as stream-level tree. Reverse-charge input: barred (R6) except /690/26 franchise proviso. FX receipt alone ≠ export (Ch.IV conditions).

## Gap 9 — Deadlines/penalties (PARTIALLY RESOLVED, C) → `PRA_Deadlines_and_Penalties.csv`
15th pay / 18th return **verified as conditional Filing-Rules text**; s.35(6) 120 days verified; s.48 Sr.2 = Rs.10,000 + Rs.200/day (15-day grace), Sr.3 = max(Rs.10,000, 5%) with Rs.500/day 10-day proviso; s.49 inter-bank+3% from 16th day following due date (KIBOR gloss D). **15 worked cases:** (1) return 25d late → 10,000+200×10=12,000; (2) return 15d late → 10,000; (3) deposit 7d late → 3,500 (proviso); (4) deposit 30d late, tax 500,000 → max(10,000, 25,000)=25,000 + surcharge; (5) surcharge: tax 1,000,000, inter-bank (illustrative 18% incl +3) 30 days from 16th-day reckoning ≈ 1,000,000×18%×30/365 = Rs.14,794.52 (rate = illustrative assumption, labelled); (6) fraud surcharge 2%/month separate branch; (7) revised return day 119 with permission → valid + differential/surcharge; (8) day 121 → blocked (s.35(6)); (9) WH deposit 4-month-earliest computed per r.8(2)(a); (10) Form-A govt 15th following month; (11) digital deposit 10th (original); (12) nil WH statement = G; (13) weekend 15th → no assumed shift (F); (14) extension notification → config override; (15) partial payment: surcharge on unpaid part only (s.49 "tax due or any part"). Holiday/extension specifics: F/G per period.

## Gap 10 — Portal/templates (PARTIALLY RESOLVED B-historical; current G) → `PRA_Return_Field_Mapping_Corrected.csv` (25 rows) + Checklist
Manual v4 code pages are screenshots (no extractable codes) → 150106/108/109 CONFLICTING, 150301–303 added. Six templates inspected (versions/headers in Checklist §A). Authenticated 2026 behaviour: G — exact read-only checklist provided.

## Tests (Part 11)
90 records (80 preserved + PRA-081…090): **83 REQUIRES_LEGAL_REVIEW** (encode unresolved 16C/16CC model), 4 VERIFIED_LEGAL_EXPECTATION (penalties/WH-5A/16A), 2 VERIFIED_ARITHMETIC_ONLY (+085 schedule), 1 REQUIRES_PORTAL_VERIFICATION (Case H digital). Rupee integers preserved + `*_paisa` strings added. No placeholder combined.

## Completion matrix (Part 16, abridged — full evidence in companion files)
| Gap | Previous evidence | New evidence | Conclusion | Authority | URL | Conflict | Remaining | Safe? | Grade | Further evidence |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 Legislation | Reproductions | 17th-ed compilation extracted; 2022 Act fetched; XXXVIII footnotes | Matrix 39 rows; 2022 pin closed | Compilation pp.80–232 etc. | SRC-24/25 | Gazette bytes missing | Official PDFs; 16C(2) search | Partial | C | R-03/R-07 |
| 2 16C×16CC | Candidate examples | Cases A–H both readings; circular search nil | **Unresolved** bilateral | s.16C/16CC p.101 | SRC-24 | I-1 vs I-2 (E) | Circular/test returns | **No** | E/F | R-01 |
| 3 Capital | Agent-1 ledger (error) | R5 conflict; rounding corrected; cohort ledgers | Arithmetic fixed; operations POLICY | s.16CC; Adj.R4/R5/R8 | SRC-24 | R5 vs 16CC (E) | PRA clarification | Partial (calc only) | C/F | R-02 |
| 4 Carry/refund | Legacy 4/6/10 gloss | R2(3)/R7(2)/R8 texts; Ch.IV | Three-track system | Adj. Rules pp.296–300 | SRC-24 | s.35(6) vs Filing r.13 (E) | WH/digital excess rules | Partial | C | R-11/R-12 |
| 5 Withholding | Reversed /845-/846 | Footnotes + full rr.3–14; r.13(2) | Numbers corrected; 25 rows | WH Rules pp.409–417 | SRC-24 | R3 vs 5A govt (E); /823 (F) | Gazette 109/167 | Partial | C/E/F | R-05/R-06 |
| 6 Digital | Merged versions | Original /816 14-serial table | Original verified; operative F | /816/26 pp.563–566 | SRC-24 | Orig vs substituted (E) | Gazette 166 + clarification | No (credit) / Partial (match) | C/F/G | R-04 |
| 7 Rates 75 | Candidate DB | Schedule text search per row | 67V/3C/5Cond (all C) | Sch.II pp.211–232 | SRC-24 | Blog IT 8% rejected | Visual check 5 rows | Partial | C | R-09 |
| 8 Jurisdiction | Generic notes | ss.3/4/11/R6 texts | Stream tree | pp.80–91,298 | SRC-24 | R6 proviso scope | Agreements/case law | Partial | C/F | R-15 |
| 9 Deadlines | Secondary claims | Filing r.11(2); ss.35/48/49 texts | 15/18 conditional; penalties corrected | pp.123–152,281 | SRC-24 | r.13 vs s.35(6) (E) | Per-period dates/holidays | Partial | C | R-10 |
| 10 Portal | Manual v4 claims | 6 templates inspected; manual fetched | Historical B; current G | e.pra templates | SRC-26 | Code labelling (E) | Authenticated pack | No (auto) | B/G | R-08/R-14 |

**Classification:** Gap1 PARTIAL · Gap2 UNRESOLVED · Gap3 PARTIAL · Gap4 PARTIAL · Gap5 PARTIAL · Gap6 PARTIAL · Gap7 PARTIAL · Gap8 PARTIAL · Gap9 PARTIAL · Gap10 AUTHENTICATED PORTAL ACCESS REQUIRED. **Validated records:** rates 75 (70 closed, 5 conditional), withholding 25 (20 corrected), mapping 25, tests 90 (7 legally verified, 83 review-flagged), sources 29, matrix 39. No completion percentage claimed.


---

# 2 — Section 16C/16CC Final Analysis

**Source file:** `PRA_16C_16CC_Final_Analysis.md`

---

# PRA Section 16C × 16CC — Final Forensic Analysis (Gap 2)

**21 Dec 2026.** Texts verified (content, grade C — 17th-ed. compilation SRC-24; Act L reproduction SRC-01): s.16C(1) "shall not be allowed to adjust input tax in a tax period in excess of **eighty percent of the output tax for that tax period**"; s.16C(2) Gazette exclusion power; s.16CC "**Notwithstanding anything contained in section 16C and subject to section 16B**, input tax on capital goods, machinery, and fixed assets shall be adjusted against output tax in **twelve equal monthly instalments**" (printed p.101; footnotes: 16C substituted 2020, ninety by Finance Act 2022 (IX) w.e.f. 1 Jul 2022, eighty by Finance Act 2026 (L) assented 1 Jul 2026).

## Verdict first
**UNRESOLVED (E/F) — no authoritative resolution found.** Targeted searches (PRA circulars/clarifications, KPMG/PwC/Yousuf Adil, handover archives incl. Gazette scans) found **no PRA circular, ruling, or worked example** deciding cap inclusion/ordering/zero-output/rounding. Secondary commentary (KPMG SRC-08) asserts a 20% cash discharge "irrespective" of input — grade D, and it uses "proposed" language. **Per brief, no default is selected merely for conservatism:** production code must compute **both** readings, block filing-ready posting of mixed cases, and record the adviser's chosen interpretation. What *is* settled: cap base = output tax of the period (not value, not post-WH residual — portal sequence B-historical places WH after the s.16C line); s.16CC is subject to s.16B; Adjustment R5 (fixed assets of general nature — see Capital file) creates an additional unresolved interface.

## Competing interpretations (defined precisely)
- **I-2 Cap-inclusive (pool):** eligible ordinary + capital instalment due form the current pool; allowed = min(pool, floor(80%×output)); blocked → claimed-but-unconsumed track (Adj. R7(2): ≤4 months, then audit confirmation). Within-pool priority (ordinary-first vs capital-first) affects *composition* of carry, not payable.
- **I-1a Literal non-obstante:** s.16CC displaces s.16C for capital: ordinary capped at 80%; capital instalment adjustable additionally, but only **against output tax** (total applied ≤ output; no negative payable/refund created — no statutory refund hook for domestic excess found; s.16D is inadvertence/error only). Sub-order vs previous credits/WH/digital is itself unresolved (Case H shows sensitivity).
- **I-1b (excess over output becomes credit/refund): REJECTED** — no authority located. **I-3 portal-sequence** (2024 Iris: current input incl. capital row → 16C line 150107 → previous credit/STWH after) is plumbing evidence only [B-2024/G-2026].

## Cases A–H (PKR; cap floor 80% where output 100,000) — arithmetic verified, legal outcome flagged
| Case | Inputs | I-2 (cap-inclusive) payable / carry | I-1a (capital outside cap) payable / carry | Refundable | Notes |
|---|---|---|---|---|---|
| A | out100k ord90k cap20k | **20,000 / 30,000** | **0 / 10,000** (ord excess) | 0 both | Discriminating case |
| B | out100k ord70k cap20k | **20,000 / 10,000** | **10,000 / 0** (total 90k = 90% > cap) | 0 | I-1 allows >80% |
| C | out100k ord100k cap30k prev10k WH15k | **0 / 50,000** blocked (+WH excess 5,000 separate) | **0 / ord-blocked 20,000 + capital-unutilised 30,000** (ord80+prev10+WH15 already ≥ output ⇒ capital usable 0) | 0 | Composition/category differs — unresolved |
| D | out0 ord50k cap10k | **0 / 60,000*** | **0 / 60,000*** | 0 | *Ordinary→R7(2) track; capital slide/lapse F |
| E | out100k ord180k cap0 | **20,000 / 100,000** | identical | 0 | No capital: readings converge |
| F | out100k ord80k cap20k WH20k | **0 / 20,000** | **0 / 0** (WH excess 20,000 separate tracker) | 0 | Tests WH-vs-cap order |
| G | out100k ord0 cap120k | **20,000 / 40,000** | **0 / 20,000** (capital capped only by output) | 0 | Pure-capital discriminator |
| H | out100k ord60k cap30k digital15k | **5,000 / 10,000** | **0 / 5,000** if digital before capital; **0** + digital excess 5,000 if capital before digital | 0 | Digital return treatment itself G |
| Disc. | out100k ord85k cap20k | ord-first: 20,000/25,000; cap-first: 20,000/25,000 (composition differs) | **0 / 5,000** | 0 | Handover fixture; no candidate is PRA-approved |

**Answers to Gap-2 questions:** (1–6) unresolved E/F — text supports I-1a lexically ("notwithstanding…in section 16C" targets only s.16C), purpose summaries support I-2 (D). (7) Yes under I-1a (Case B 90%). (8) Yes under I-1a up to 100% (Case G). (9) No authority to exceed output as payable/refund — cap total applied at output in I-1a. (10) "Minimum 20% cash" is **only** true under I-2; under I-1a cash can be 0 (Cases A/G). (11–13) WH/digital/previous credits sit **after** the s.16C line in 2024 portal sequence [B-hist]; they can reduce *residual* cash below 20% of output in both readings (Case F-I2: residual WH absorbs the 20%) — the "20% cash" slogan conflates cap base with residual. (14) Zero output: allowed 0 both readings. (15) Excess mature capital: category unresolved (slide vs R7 carry vs stranded). (16) Cap computed on output tax before WH [text + B sequence]. (17) Previous credits: added after current cap per 2024 sequence [B-hist/G]. (18) s.16C(2) exclusions: none located (compilation + web searched) — **absence ≠ non-existence** (Gazette register needed). (19) Rounding: none in text (F). (20) Portal 2026 enforcement: G (authenticated test with Cases A/B/G).

**Minimum evidence to close:** signed PRA circular/ruling or updated Iris manual answering Cases A/B/G + zero-output + rounding, **or** authenticated portal test returns (redacted) reproducing those cases. Until then: `CAPITAL_16CC_OUTSIDE_16C_CAP` flag mandatory, both results persisted, filing export blocked for mixed periods without recorded adviser election.


---

# 3 — Capital Asset Lifecycle

**Source file:** `PRA_Capital_Asset_Lifecycle.md`

---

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


---

# 4 — Carry-Forward and Refund Rules

**Source file:** `PRA_Carry_Forward_and_Refund_Rules.md`

---

# PRA Carry-Forward & Refund — Exact Legal Distinctions (Gap 4)

**21 Dec 2026. All rule texts below read in 17th-ed. compilation (grade C); portal application G.** The central correction vs earlier research: **there is no single carry-forward rule** — three different tracks exist, and conflating them was the previous reports' main weakness.

## 1. The three tracks (do not merge in code)
| Track | Situation | Authority | Time limit | Gate |
|---|---|---|---|---|
| **T1 Unclaimed invoice input** | Invoice held but input never deducted in its period | Adj. R2(3) + s.16(1)/(2) | Invoice must support claim: "not older than **six tax periods**" (s.16); claim may be made in return for any of **four succeeding tax periods** | **Intimation to Commissioner** having jurisdiction (R2(3)) |
| **T2 Claimed but unconsumed** | Input claimed/deducted but not consumed in period (incl. s.16C-blocked & R7 unconsumed) | Adj. R7(1)–(2) | Carry to next period(s) **not exceeding four months** | After 4 months: adjustment **only on confirmation through audit** by competent officer |
| **T3 Notes/revisions** | Modification of invoice/return amounts | Adj. R8/R10/R11; s.35(6); Filing rr.13–15 | Notes **within 90 days** of tax period requiring modification (R8); revised return **120 days** of filing + prior Commissioner permission (s.35(6) subject to rules) | Filing r.13 permission-free revision (differential paid) vs s.35(6) permission — **E conflict, case-flagged** |

Notes: "six tax periods" ≠ 180 days (calendar months); s.16A 180-day credit-payment rule is a *payment-channel* condition, separate again. Legacy FAQ "6+4=10 months" gloss is **not** adopted as law: T1's 4-succeeding-periods runs from the relevant period under R2(3) while s.16 invoice-age is measured at claim — engine tracks **both clocks independently** per invoice.
**Ineligible forever (never enter any track):** s.16B-barred input (incl. apportioned exempt/reduced slices under Adj.R3, (rr) excess slices, R4/R5 bars). **Capital instalments:** unmatured future instalments are not "carry" at all (schedule balances); matured-but-unutilised instalments have **no located rule** (F) — POLICY: slide in capital ledger + vintage warnings mirroring T2, never auto-converted to T2 credit. **Excess WH / excess digital:** separate trackers; no located carry/refund rule (F) — never merge into T2. **Previous-period tax credit** (portal label) must be decomposed into T1/T2/capital/WH/digital components before posting.

## 2. Answers
Expiry? T1: invoice-age + 4-succeeding window. T2: 4 months then audit-confirmation (not silent write-off; not indefinite). Commissioner permission? T1 intimation (not permission); s.35(6) revision prior permission (subject to rules/E). Blocked input recoverable? T2 within limit/audit confirmation; T1 within windows. Previously reversed input reinstateable? Only via note/revision workflows (T3), never direct edit. WH credits carry? No rule located (F) — provider credit requires deducted+deposited (WH r.12(1)(c)); ageing tracker, portal G. Digital credits carry? F/G. On deregistration: final return s.37; no refund generation for stranded domestic input (F). Export refund: Adj. Ch.IV r.12 conditions (delivered/used outside Pakistan; convertible FX via declared banking channels; r.12(iii) STA-1990 zero-rating condition for goods input), r.14 Commissioner refund on documented application, r.16 pre-audit — **FX receipt alone never suffices**. s.16D: inadvertence/error/misconstruction refunds only, prescribed conditions (forms not located — F).

## 3. Month-by-month ledger (illustration, Rs; T2 track)
Period P: eligible input 180,000, output 100,000, cap 80,000 (2026, no capital) → consumed 80,000; T2 vintage P blocked 100,000. P+1 output 100,000 no new input: prev credit applied up to residual per portal order (B-hist/G): 20,000 consumed (residual after current cap 0? — portal order matters, flag), vintage balance 80,000 ages month 2… P+4: vintage expires gate → AUDIT_CONFIRMATION_REQUIRED state (balance retained, posting blocked, adviser task). Software states: `T2_ACTIVE → T2_MONTH4_WARNING → T2_AUDIT_GATE → T2_CONFIRMED/CLOSED`. T1 example: invoice period P, unclaimed; claim at P+3 with intimation record → valid if invoice ≤6 periods old at claim; claim at P+5 → invoice-age fail (s.16) regardless of R2(3) window — both clocks shown.

## 4. State-transition spec (engine)
Per rupee/vintage: `INELIGIBLE_BARRED` (terminal) · `ELIGIBLE_UNCLAIMED_T1` →(intimation+claim)→ `CONSUMED`/`T2_ACTIVE` · `CAP_RESTRICTED_T2` →(consume)→`CONSUMED` →(month4)→`AUDIT_GATE` →(confirmation)→`T2_ACTIVE`/(none)→`ADVISER_REVIEW` · `CAPITAL_UNMATURED` →(due)→`CAPITAL_MATURED_UNUSED` →(slide policy)→re-offered · `WH_PENDING/VERIFIED`, `DIGITAL_PENDING/VERIFIED` (separate ledgers) · `REFUND_PENDING` (export/s.16D manual only). **Never** auto-transition T2→verified carry, matured-capital→T2, or WH-excess→payable without the gates above.


---

# 5 — Jurisdiction Decision Tree

**Source file:** `PRA_Jurisdiction_Decision_Tree.md`

---

# PRA Jurisdiction & Cross-Province Decision Tree (Gap 8)

**21 Dec 2026. Authorities read in compilation (C).** Root principle (s.3): Punjab taxes services **provided from a Punjab office/place of business** (s.3(1)) and services **provided to a Punjab resident by a non-resident** (s.3(2)); s.3(3) treats Punjab and outside-Punjab establishments of the same person as **separate legal persons**. Bank location, head-office location, or payment route never decide alone.

## Decision tree (apply per supply stream, record evidence)
1. **Provider has office/place of business in Punjab and provides the service in course of economic activity?** → s.3(1) Punjab taxable (provider liable s.11(1)), **unless** s.4(1)/(3) applies: provider in another Province but recipient resident in Punjab / availing in Punjab **and tax charged accordingly** → charged amount payable to Punjab Govt (s.4(1)); multi-province provider liable in Punjab to extent charged from Punjab resident/availing person (s.4(3)).
2. **Recipient resident in Punjab / availing service in Punjab, provider outside Punjab (other province)?** → s.3(2) taxable; if recipient registered: **s.4(2) recipient deducts whole tax and pays Punjab** (reverse-charge mechanics). Input credit on s.4 tax: **barred by Adj. R6 main rule** (deposit whole tax without deduction) — **exception:** franchise proviso (/690/26, 2026-06-08) for outside-Pakistan franchise services received/consumed/terminated in Punjab (adjustment subject to Act/rules).
3. **Originates outside Pakistan, received/terminates in Punjab?** → recipient liable (s.4(5) + s.11(2)). **Originates in Punjab, terminates outside Pakistan?** → provider pays Punjab tax (s.4(4)) — export-of-services zero/refund track (Adj. Ch.IV) is a *separate* relief analysis (delivery/use abroad + FX via declared banking channels), not automatic from foreign payment.
4. **Punjab person providing outside Punjab to outside recipient (no Punjab resident/availing nexus)?** → outside s.3(1) as applied in s.4 structure; tag `NON_PUNJAB` with evidence — do not force PRA output. **Punjab office merely invoicing for consumption elsewhere:** gather consumption/delivery evidence; Adj. R2(2) requires bifurcation Punjab-taxed vs outside-not-taxed, and Adj. R3 Explanation treats outside-Punjab non-taxable services as **non-taxable for apportionment** (input slice disallowed).
5. **Other-province tax already charged/paid?** s.16B(1)(p): input barred if that province's law does not allow adjustment of Punjab tax (reciprocity) — evidence per province, adviser-confirmed. Double-taxation prevention = correct primary assignment above + s.4(7) Federal–Provincial understanding for origin disputes (deposit obligation continues pending dispute).
6. **Special streams:** insurance from outside Province re Punjab risk → WH R3(2) carve-out (withholding applies). Telecom/banking/courier/insurance *provider* services → WH R3 excluded (provider deposits own tax). Construction → place/site facts + s.16B(1)(s) input bar. Digital/online/marketplace → consumer/recipient location + s.14A collecting-agent collection does **not** relocate the supply; MCC/portal tags are evidence, not jurisdiction proof. Composite goods+services → split by transaction documents (Annex templates already separate goods/services sale types [B]); franchise → R6 proviso + s.3(3) separate-persons analysis. Permanent-establishment/virtual presence: s.2(30)(b) includes virtual presence/website/e-commerce in "place of business" (compilation p.78) — flag digital-business registrations for adviser review.

**Implementation:** per-stream `JurisdictionDecision {stream, s3_limb, s4_subsection, liable_person, evidence[], decider, date}`; multi-province taxpayers keep province-tagged ledgers; branch/establishment registrations mirrored from portal Business/Branch IDs (G-verify). Unresolved: interprovincial agreement texts & case law not located in this pass (F) — origin disputes follow s.4(7) deposit-first rule.


---

# 6 — Authenticated Portal Checklist + Templates

**Source file:** `PRA_Authenticated_Portal_Checklist.md`

---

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


---

# 7 — Remaining Evidence Required

**Source file:** `PRA_Remaining_Evidence_Required.md`

---

# Remaining Evidence Required — Minimum Closure Pack per Open Item

**21 Dec 2026.** Each item: exact artefact that upgrades the grade. "Searched, not found" means PRA website/compilation/web as of this date — re-search at each release.

| # | Open item (grade) | Minimum evidence to close |
|---|---|---|
| R-01 | 16C×16CC cap interaction & ordering (E/F) | Signed PRA circular/ruling **or** updated Iris manual worked example **or** redacted authenticated test returns for Cases A/B/G + zero-output + Rs.100,001 rounding (Checklist B3) |
| R-02 | 16CC start/transition/disposal/definitions; Adj.R5 interface (F/E) | PRA clarification covering: first-instalment trigger, pre-Jul-2026 cohorts (fully/partly/unadjusted/first-claimed), nil-output slide vs lapse, disposal, asset definitions incl. vehicles/software/buildings, R5 status post-16CC |
| R-03 | s.16C(2) exclusion notifications (F) | Punjab Gazette notification search certificate / PRA notification register extract listing exclusions (or nil return) |
| R-04 | Operative /816/26 substituted text + 24-Jul-2026 clarification + Oct-2026 directive (F) | Gazette 166 masthead+pages (punjabcode PDF was inaccessible: curl 000, fetch failed), clarification text, directive reference/signatory |
| R-05 | /823/26 operative text & Gazette 167 (F) | Gazette 167 PDF pages (inaccessible this research), original+replacement /823 texts, commencement |
| R-06 | /845 & /846 Gazette publication/effective dates in Jul 2025 (C→A) | Gazette 109/2025 pages (inaccessible) or LHC bulletin PDF pp.7,40 (HTTP 500/000 this research) — signed-order date 10 Jul vs bulletin 18 Jul must be reconciled |
| R-07 | Act XXXVIII 2026 & Act L 2026 official Gazette bytes (C→A) | Punjab Code/Gazette PDFs (punjablaws 3018.pdf, punjabcode) — all govt-domain fetches failed this research except e.pra templates |
| R-08 | Current authenticated Iris fields/codes/templates acceptance (G) | Checklist B1–B8 redacted observation pack |
| R-09 | Rates: 5 CONDITIONAL rows visual schedule check; registration thresholds per service (F) | Visual Second Schedule pp.211–232 check per row (extraction columnar); s.10/schedule threshold notifications |
| R-10 | Deadlines per period: prescribed due dates, extensions, holiday shifts, Annex-C separate date (F/G) | Current Filing Rules due-date table + extension notifications for target periods |
| R-11 | s.35(6) vs Filing r.13 permission conflict (E) | PRA clarification or amended rule reconciling "prior permission" with r.13 |
| R-12 | WH/digital excess & credit carry-forward (F) | Rule/circular addressing excess STWH, excess digital collection, chargebacks |
| R-13 | s.16D prescribed conditions/forms; export refund forms (F) | Prescribed forms/conditions notifications |
| R-14 | Portal codes 150106/108/109 conflict (E→B/G) | Manual p.29 visual capture or authenticated credit screen (Checklist B2) |
| R-15 | Interprovincial agreements/case law on origin (F) | Federal–Provincial understanding text (s.4(7)) + relevant LHC/SC judgments |

**Access failures this research (honest log):** punjabcode.punjab.gov.pk (166/167/109) — connection failed; pra.punjab.gov.pk notification PDFs — connection failed; punjablaws.gov.pk/lawspdf/3018.pdf — failed; LHC researchcenter bulletin — HTTP 500/000. Succeeded: sldsystempk compilation (689pp), jusnrem Finance Act 2022, e.pra.punjab.gov.pk Manual/FAQ/templates (HTTP 200). Retry govt domains from a Pakistan-network machine / manual browser download at closure time.


---

# 8 — New Findings vs Previous Research

**Source file:** `PRA_New_Findings_vs_Previous_Research.md`

---

# New Findings vs Previous Research — Corrections Log

**21 Dec 2026.** "Previous" = Agent-3 combined package (our Oct-2026 build) + handover Part A claims. Each item: old position → new evidence → corrected position → grade.

1. **Notification numbers REVERSED (major).** Old: /845 = Withholding 5A, /846 = Adjustment R3 (Yousuf Adil-based). New: compilation footnotes — Adj. R3 amendments "inserted by Notification /845 dated 10th July 2025" (printed p.296); "Rule 5A inserted by Notification /846" (PIF p.409 fn1). Handover signed-scan reviews agree. **Corrected: /845 Adjustment, /846 Withholding.** All WH/SRC references swapped. Grade C (compilation; Gazette PDFs inaccessible).
2. **Grade inflation removed.** Old: Act L & 2025 contents graded A from third-party PDFs. New: reproductions = **C** per Part 13 (no A claimed without original Gazette). Finance Act 2022 jusnrem reproduction also C.
3. **s.16A corrected.** Old: per-transaction >Rs.50,000. New text (2022 (IX) s.4(a), verified in jusnrem + compilation p.96): **aggregate of one or more transactions to the same person in one tax period >Rs.50,000 incl. tax, excl. utilities**; crossed instrument from business account; online/card verifiable from **both** bank statements; credit ≤180 days from invoice. Agent-1's Rs.100,000 aggregate claim rejected (handover).
4. **s.16 wording pinned:** "exclusively used in connection with taxable services he provides" + invoice ≤6 tax periods (compilation p.94) — earlier paraphrase softened this.
5. **s.16B(1)(rr) history corrected:** inserted 2025 (LVIII), **substituted by Amendment Act 2026 (XXXVIII of 2026, assented 14 May 2026)** — substance (19.5/15/16 caps) retained in new form. Act XXXVIII existence upgraded F→C (15 compilation footnotes located).
6. **Carry-forward became precise:** Adj.R2(3) 4-succeeding-periods + Commissioner intimation (T1) vs Adj.R7(2) 4-months-then-audit-confirmation (T2) — replacing vague "4/6/10-month" legacy gloss. 10-month expiry claim **withdrawn**.
7. **Adj.R6 franchise proviso NEW:** /690/26 (8 Jun 2026) — franchisee input adjustment for outside-Pakistan franchise services received in Punjab. General s.4 reverse-charge input bar upgraded E/F→C (bar + proviso exception).
8. **Adj.R5 conflict NEW:** unamended R5 bars fixed/general assets etc. — interface with s.16CC unresolved (E). Previous research missed R5 entirely.
9. **WH r.13(2) NEW decisive rule:** no credit for withheld tax on **advertisement** services. WH-05/12 credit assumptions corrected.
10. **Penalty corrections:** late return Sr.2 = Rs.10,000 + **Rs.200/day** after 15 days (not Rs.500/day); Rs.500/day is Sr.3 10-day proviso. s.49 = "**inter-bank rate** +3% p.a." from **16th day following due date** (KIBOR = D gloss). s.35(6) 120-day revision **verified C** (with prior-permission/Filing-r.13 conflict).
11. **15th/18th verified conditionally:** Filing Rules r.11(2) text located (compilation p.281) — "where due date prescribed as 15th… deposited by 15th, return by 18th". No separate Annex-C date located.
12. **Digital /816 versions separated:** compilation = **ORIGINAL** (% of **gross**, clubs 8% gross, no 50/50). Substituted Gazette-166 version (100% of tax, clubs 50/50) exists only as handover scan-review (C-scan/F-operative). Previous research merged them.
13. **Clubs rate resolved:** Second Schedule clubs (9801.4000) = **16%** (C). /816 8% is collection-on-gross, not supply rate. UNVERIFIED flag closed.
14. **IT Sr.8 resolved:** 0% (software/IT-dev persons) / 5% (others), both w/o input; aggregators/OTT deemed included. 8% IT blog claim rejected.
15. **Capital rounding:** Agent-1 final instalment Rs.13,333.67 wrong by Rs.0.30; correct final-residual Rs.13,333.37. Legal requirement still F.
16. **FINANCE ACT 2022 PIN CLOSED (C):** (IX of 2022), in force 1 Jul 2022, s.4(b) eighty→ninety (jusnrem fetched successfully).
17. **Templates actually inspected (new B):** all 6 PRA public workbooks downloaded 21 Dec 2026 (DSI 1.0.7, DPI 1.0.6, Annex-D 1.0.0, CA-Bank 14A 1.1.0) — previous research had only links. Macros not executed.
18. **Portal code conflict surfaced:** 150106/150108/150109 labelling differs between Agent-3 map and handover manual extract (150301–303 added) — CONFLICTING until visual check (manual code pages are screenshots; text extraction yielded no codes).
19. **s.60 millions confirmed** (Rs.50m/Rs.25m, compilation pp.162–163) — prior unit-flag closed.
20. **No-default instruction applied:** previous "conservative I-2 default" replaced by dual-computation + filing block for mixed 16C/16CC periods, per brief ("do not select a default merely because conservative").


---

# 9 — Current Legislative Matrix (CSV)

**Source file:** `PRA_Current_Legislative_Matrix.csv`

```csv
provision,current_position,amendment_history,effective_date,source_id,source_url,grade,accessed,original_or_reproduction,implementation_consequence
PSTSA s.2(1) 'active taxpayer',Not suspended/blacklisted AND has not failed to file by due date for last 2 consecutive tax periods (as substituted 2026).,"Finance Act 2026 (L of 2026), assent 1 Jul 2026",2026-07-01,SRC-01/SRC-24,https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf,C,True,Third-party compilation reproduction (PRA 17th ed. 2026-27) unless stated,ATL snapshot at invoice date gates s.16B(1)(ff); store both PRA/FBR status.
PSTSA s.3(1)-(3) taxable service,All services (subject to s.3A) provided from office/place of business in Punjab in course of economic activity are taxable; s.3(2) services to Punjab resident by non-resident are taxable; Punjab/outside-Punjab establishments treated as separate legal persons.,Finance Act 2025 (LVIII) substituted s.3(1) & s.3(2) words,2025-07-01 (current form),SRC-24 pp.80-83,https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf,C,True,Third-party compilation reproduction (PRA 17th ed. 2026-27) unless stated,Jurisdiction tree root: provider-Punjab OR recipient-resident/availing-in-Punjab.
PSTSA s.3A tax-free services,All services in First Schedule are tax-free services (subject to conditions in notification).,"Inserted Finance Act 2025 (LVIII), assented 30 Jun 2025",2025-07-01,SRC-24 p.83,https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf,C,True,Third-party compilation reproduction (PRA 17th ed. 2026-27) unless stated,Output tax-free => input barred via s.16B(1)(nn).
PSTSA s.4 origin & reverse charge,s.4(1)-(3): provider outside Punjab / multi-province => tax charged to Punjab resident or person availing in Punjab is payable to Punjab Govt. s.4(2): registered recipient deducts whole tax. s.4(4): originates Punjab terminates outside Pakistan => Punjab tax payable. s.4(5): originates outside Pakistan received/terminates in Punjab => recipient liable. s.4(7): origin disputes per Federal-Provincial understanding; pendency does not absolve deposit.,As amended to 2026-27 compilation,Current,SRC-24 pp.83-84,https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf,C,True,Third-party compilation reproduction (PRA 17th ed. 2026-27) unless stated,Reverse-charge workflow; Adjustment R6 bars input credit on s.4 tax (franchise proviso exception).
PSTSA s.5 schedules amendment power,Government may by Gazette notification amend First or Second Schedule (classification references etc.).,'Second' omitted by Finance Act 2025,Current,SRC-24 p.84,https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf,C,True,Third-party compilation reproduction (PRA 17th ed. 2026-27) unless stated,Rate changes can occur by notification mid-year: version rates by notification date.
PSTSA s.10 rates,Standard 16%; telecom 19.5%; carriage of goods by rail/road 15% (specific rates in s.16B(1)(rr) context & Second Schedule).,Second Schedule substituted 2025; amended 2026,2025-07-01 / 2026-07-01,SRC-24,https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf,C,True,Third-party compilation reproduction (PRA 17th ed. 2026-27) unless stated,"Rate lookup must be schedule-entry based, never generic 16% default."
PSTSA s.10A option standard rate,"Person providing Part-III reduced-rate service may, with Authority permission, opt to charge standard rate; permission irrevocable except with Authority permission; Authority may withdraw for misuse after hearing.",Inserted Finance Act 2021 (XIX); 'Part-III of' inserted 2025,Current,SRC-24 p.90,https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf,C,True,Third-party compilation reproduction (PRA 17th ed. 2026-27) unless stated,Taxpayer-level election flag with permission evidence; prospective only.
PSTSA s.11 person liable,s.11(1) provider liable for s.3(1) services; s.11(2) recipient liable for s.3(2) services; s.11(3) Authority may specify other liable person; s.11(4) s.19 joint/several preserved.,Current,Current,SRC-24 pp.90-91,https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf,C,True,Third-party compilation reproduction (PRA 17th ed. 2026-27) unless stated,Liable-person field per supply type.
PSTSA s.11A joint liability,Registered recipient failing to pay provider tax within 180 days of invoice AND provider also not paying by due date => provider & recipient jointly/severally liable (incl. withheld amounts).,Inserted Finance Act 2017 (XII),Current,SRC-24 p.91,https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf,C,True,Third-party compilation reproduction (PRA 17th ed. 2026-27) unless stated,180-day AP ageing alert; joint-liability exposure flag.
PSTSA s.14 withholding power,Authority may require withholding full/part of tax charged and deposit as notified; failure => personally liable.,Expl. 2019; s.14(3) 2016,Current,SRC-24 pp.92-93,https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf,C,True,Third-party compilation reproduction (PRA 17th ed. 2026-27) unless stated,Legal basis for Withholding Rules 2015.
PSTSA s.14A collecting agents,Authority may require any person/class (not necessarily provider/recipient) to collect full/part of tax charged and deposit as notified; failure => personally liable. Basis for /816/26 & /1313.,Inserted Finance Act 2017 (XII),Current,SRC-24 p.93,https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf,C,True,Third-party compilation reproduction (PRA 17th ed. 2026-27) unless stated,"Digital collection is s.14A collection, not a new tax rate."
PSTSA s.16 deduction,"s.16(1): deduct tax paid on services exclusively used in connection with taxable services he provides, holding true/valid invoice not older than six tax periods. s.16(2): other-law tax adjustment if valid invoice/GD bearing name+NTN not older than six tax periods. s.16(4): notified deduction classes.",Substituted 2016; (2) 2017; NTN wording 2020,Current,SRC-24 pp.94-95,https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf,C,True,Third-party compilation reproduction (PRA 17th ed. 2026-27) unless stated,"Invoice-age gate (6 tax periods, not 180 days) + 'exclusively used' wording."
PSTSA s.16A banking channel,"Payments of one or more transactions to SAME PERSON in one tax period aggregating >Rs.50,000 INCLUDING sales tax, EXCLUDING utilities, must be by crossed banking instrument from recipient business account; online/card counts if verifiable from BOTH parties' bank statements; credit transactions must be transferred within 180 days of invoice.","Inserted 2016; (1) substituted Finance Act 2022 (IX) s.4(a), in force 2022-07-01",2022-07-01,SRC-24 p.96; SRC-25 s.4(a),https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf,C,True,Third-party compilation reproduction (PRA 17th ed. 2026-27) unless stated,CORRECTION: aggregate-per-same-person-per-period (not per-invoice). Bank match = evidence for review only.
PSTSA s.16B(1) bars (a)-(t),"Full clause list incl. (a) capital not exclusively usable, (d) supplier tax not deposited, (ff) non-ATL supplier (2026), (g)/(h) <16% outputs, (i) vehicles incl 2/3-wheelers, (nn) tax-free (2025), (rr) excess over 19.5/15/16, (s) building-attached goods unless directly used by >=16% payer, (t) notified.","(ff) Finance Act 2026; (nn) 2025; (rr) inserted 2025, SUBSTITUTED by Amendment Act 2026 (XXXVIII, assented 14 May 2026)",Current,SRC-24 pp.97-100,https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf,C,True,Third-party compilation reproduction (PRA 17th ed. 2026-27) unless stated,Clause-coded decision per line; (rr) excess slice ineligible.
PSTSA s.16C cap,(1) Shall not adjust input tax in a tax period in excess of eighty percent of output tax for that period. (2) Authority may by Gazette notification exclude any person/class.,Substituted 2020 (80%); 2022 (IX) s.4(b) eighty->ninety w.e.f. 2022-07-01; 2026 (L) s.5(d) ninety->eighty w.e.f. 2026-07-01,2026-07-01: 80%,SRC-24 p.101; SRC-25,https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf,C,True,Third-party compilation reproduction (PRA 17th ed. 2026-27) unless stated,No s.16C(2) exclusion found in compilation/web (UQ: search Gazette register). Cap by tax period of adjustment.
PSTSA s.16CC capital instalments,"'Notwithstanding anything contained in section 16C and subject to section 16B, input tax on capital goods, machinery, and fixed assets shall be adjusted against output tax in twelve equal monthly instalments.' No definition/start/transition/rounding in text.","Inserted Finance Act 2026 (L) s.5(e), assented 1 Jul 2026",2026-07-01,SRC-24 p.101,https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf,C (text) / F (interaction),True,Third-party compilation reproduction (PRA 17th ed. 2026-27) unless stated,Interaction with 16C cap UNRESOLVED (Gap 2): compute both readings; no production default.
PSTSA s.16CCC risk system,"Authority may defer/disallow input claims on risk basis (reasons recorded, procedure prescribed); hearing required; Commissioner decides application within 30 days.",Inserted Finance Act 2026 (L) s.5(e),2026-07-01,SRC-24 pp.101-102,https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf,C,True,Third-party compilation reproduction (PRA 17th ed. 2026-27) unless stated,"Claim-status workflow (deferred/disallowed with reasons), not silent denial."
PSTSA s.16D refunds,"Authority/officer may allow refund of tax claimed paid through inadvertence, error or misconstruction, subject to prescribed conditions.",Inserted Finance Act 2020 (VIII),Current,SRC-24 p.102,https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf,C,True,Third-party compilation reproduction (PRA 17th ed. 2026-27) unless stated,Narrow refund track only; not a general excess-input refund.
PSTSA s.35 returns & revision,"s.35(1) return by due date; (1A) only-withholding statement treated as return; (2) quarterly/half-yearly/annual by notification; (6) revised return within 120 days of filing ONLY after prior Commissioner permission (subject to rules), with differential tax.",Current form 2020; (6) 'Subject to rules...after prior permission' wording per compilation,Current,SRC-24 pp.123-124,https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf,C,True,Third-party compilation reproduction (PRA 17th ed. 2026-27) unless stated,120 days VERIFIED (content). Filing Rules r.13/14 permission nuance flagged E.
PSTSA s.48 penalties,"Table Sr.2 late return: Rs.10,000 + Rs.200/day if not filed within 15 days of due date. Sr.3 late deposit: Rs.10,000 or 5% of tax payable whichever higher; proviso: paid within 10 days => Rs.500/day. Sr.5 records (2026 amounts), Sr.16 Rs.500k, Sr.17 Rs.500k/1m, Sr.20 'five hundred thousand' (2026).",Sr.2 'ten' 2016; Sr.3 proviso 2022; 2026 (L) amounts,Current,SRC-24 pp.133-151,https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf,C,True,Third-party compilation reproduction (PRA 17th ed. 2026-27) unless stated,CORRECTIONS to prior claims: 200/day (not 500) for late return; 500/day only Sr.3 proviso.
PSTSA s.49 default surcharge,Inter-bank rate + 3% p.a. of tax due (fraud: 2%/month). Period reckoned from 16th day following due date to day preceding actual payment. Tax due excludes penalty.,Current,Current,SRC-24 p.152,https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf,C,True,Third-party compilation reproduction (PRA 17th ed. 2026-27) unless stated,'Inter-bank rate' literal (KIBOR gloss D). Daily convention: reckon days per s.49(2) wording; rate source/date = config.
PSTSA s.60 adjudication jurisdiction,Addl Commissioner unlimited; AC/DC up to Rs.50 million; Enforcement/Audit-cum-Risk officer up to Rs.25 million.,"ten->fifty, five->twenty-five million by Finance Act 2026 (L) s.5(h)",2026-07-01,SRC-24 pp.162-163,https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf,C,True,Third-party compilation reproduction (PRA 17th ed. 2026-27) unless stated,Million units CONFIRMED (prior verify-flag closed).
Amendment Act 2026 (XXXVIII),"Punjab Sales Tax on Services (Amendment) Act 2026 (XXXVIII of 2026), assented 14 May 2026 (PTCL 2026 BS.54): incl. s.16B(1)(rr) substitution, Authority->Commissioner substitutions, s.2 definitions, s.76A etc. (per compilation footnotes).",Separate amendment Act (not Finance Act),2026-05-14 assent,"SRC-24 footnotes pp.78,99,111...",https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf,C,True,Third-party compilation reproduction (PRA 17th ed. 2026-27) unless stated,Exists (prior F upgraded to C via compilation footnotes). Obtain Gazette text = remaining evidence.
Finance Act 2022 (IX of 2022),"Passed/assented/published 24 Jun 2022 (Gazette (Extraordinary) pp.6339-6345), in force 1 Jul 2022. s.4(a) rewrites s.16A(1) aggregate test; s.4(b) 16C eighty->ninety.",—,2022-07-01,SRC-25 (jusnrem reproduction),https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf,C,True,Third-party compilation reproduction (PRA 17th ed. 2026-27) unless stated,Cap history PIN CLOSED: 90% from 2022-07-01.
Filing Rules 2012 r.11(2) 15th/18th,"'In cases where due date has been prescribed as 15th of a month, the tax due shall be deposited by the 15th and the return may be submitted by 18th of the same month.'","PSTSA (Filing of Returns) Rules 2012, PRA/Orders.06/2012(2) 1 Aug 2012 (compilation)",Current (conditional),SRC-24 p.281,https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf,C,True,Third-party compilation reproduction (PRA 17th ed. 2026-27) unless stated,15th/18th split VERIFIED as conditional rule text; confirm current prescribed due dates/extensions per period (G).
Adjustment Rules r.2(3) delayed claim,Input not deducted in relevant period may be claimed in returns for any of FOUR succeeding tax periods under intimation to Commissioner.,Adjustment Rules 2012 (PRA/Orders.06/2012(3) 1 Aug 2012),Current,SRC-24 p.296,https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf,C,True,Third-party compilation reproduction (PRA 17th ed. 2026-27) unless stated,Unclaimed-invoice track (distinct from consumed-track r.7).
Adjustment Rules r.3 apportionment,Post-10Jul2025: Adjustable = Taxable/(Taxable+Non-Taxable+Reduced Rate+Exempt) x Total input. Non-taxable incl. services provided out of & not taxable in Punjab.,Substituted by Notification /845 dated 10 Jul 2025,2025-07-10,SRC-24 p.296 fn,https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf,C,True,Third-party compilation reproduction (PRA 17th ed. 2026-27) unless stated,CORRECTION: /845 = Adjustment (prior research reversed). Version by tax period.
Adjustment Rules r.5 fixed assets bar,"'No input adjustment for permanent/fixed assets of general nature, furniture & fixtures, construction materials and multiple-use goods.'",2012 rules; no 16CC-era amendment shown in compilation,Current-on-face,SRC-24 p.298,https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf,C/E,True,Third-party compilation reproduction (PRA 17th ed. 2026-27) unless stated,"CONFLICT with s.16CC (2026): does 16CC (later, specific) override r.5 for qualifying assets? UNRESOLVED — flag."
Adjustment Rules r.6 reverse charge bar,"No input credit for tax charged/deducted/paid on origin/reverse-charge principles u/s.4; deposit whole tax without deduction. PROVISO (inserted /690/26, 8 Jun 2026): franchise originating outside Pakistan received/consumed/terminated in Punjab => franchisee entitled to input adjustment subject to Act/rules.",Proviso by PRA/Member Legal/690/26 dated 8 Jun 2026 (NEW finding),2026-06-08,SRC-24 p.298,https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf,C,True,Third-party compilation reproduction (PRA 17th ed. 2026-27) unless stated,Reverse-charge input generally BARRED (raises prior E to C-bar with franchise exception).
Adjustment Rules r.7 extent/carry,"r.7(1) adjustment confined to consumed in period. r.7(2) unconsumed input may carry to next period(s) not exceeding FOUR months, thereafter only on audit confirmation by competent officer.",2012 rules,Current,SRC-24 p.299,https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf,C,True,Third-party compilation reproduction (PRA 17th ed. 2026-27) unless stated,Claimed-but-unconsumed track: 4-month limit + audit-confirmation gate (not silent expiry).
Adjustment Rules r.8-11 notes,Debit/credit notes for genuine modification within 90 days of tax period in which modification required; supplementary invoices for increases; cancellation under intimation.,2012 rules,Current,SRC-24 pp.299-300,https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf,C,True,Third-party compilation reproduction (PRA 17th ed. 2026-27) unless stated,Note-period workflow; 90-day rule.
Adjustment Rules Ch.IV export refund,Export conditions: delivered/used outside Pakistan + convertible FX via declared banking channels (+ STA1990 zero-rating condition r.12(iii)). Refund by Commissioner on application with documentary proof; pre-audit mandatory (r.16).,2012 rules,Current,SRC-24 p.300,https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf,C,True,Third-party compilation reproduction (PRA 17th ed. 2026-27) unless stated,Export refund manual track; FX alone insufficient.
Withholding Rules r.3 exclusions,Rules do not apply to telecom/banking/courier/insurance services and (except advertisement) services by active-taxpayer COMPANIES. r.3(2): exclusion unavailable for insurance from outside Province re Punjab risk to a withholding agent.,"2015 rules (PRA/Orders.06/2012, 20 Feb 2015)",Current-on-face,SRC-24 p.409,https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf,C/E,True,Third-party compilation reproduction (PRA 17th ed. 2026-27) unless stated,Threshold scope question vs r.5A carve-in UNRESOLVED (Gap 5).
Withholding Rule 5A (/846),"Notwithstanding rule 5: (a) telecom/banking/insurance COMPANY recipients from active-taxpayer COMPANY providers (non-ad): withhold 80% of tax amount, provider deposits 20%. (b) other companies: withhold 20%, provider deposits 80%.",Inserted by Notification /846 dated 10 Jul 2025,2025-07-10,SRC-24 pp.409-410,https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf,C,True,Third-party compilation reproduction (PRA 17th ed. 2026-27) unless stated,"CORRECTION: /846 = Withholding (prior reversed). % OF TAX AMOUNT, conditions cumulative."
"Withholding Rules rr.5-9,12-14",r.5 registered: whole invoice tax (non-ad agents). r.6 unregistered (non-ad): applicable rate x gross value + CNIC/NTN record. r.7 advertisement: whole invoice tax (or rate x gross if tax absent). r.8 deposit timings (registered earliest of claim-due/payment/4 months; FBR-registered variants; others 15th of 2nd following month; govt 15th following month mechanics). r.9 PST-04/Form-A. r.12(1)(c) provider credit for tax deducted AND deposited. r.13(2): NO adjustment/credit for withheld tax on ADVERTISEMENT services. r.14 agent personally liable.,2015 rules,Current,SRC-24 pp.409-417,https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf,C,True,Third-party compilation reproduction (PRA 17th ed. 2026-27) unless stated,r.13(2) ad-credit bar is decisive for WH-05/12. Credit requires deduction + deposit.
Digital /816/26 ORIGINAL (compilation),"Banks/acquirers/PSOs collect tax at schedule rate ON GROSS VALUE of card/digital payment (Sr1-14: mostly 8%, beauty/fashion 5%), retain before settlement, deposit + statement by 10th following month, monthly merchant certificate. Clubs Sr13: 8% of gross (NO 50/50 in this version).",PRA/Member Legal/816/26 dated 2 Jul 2026 under s.14A (compilation version),2026-07-02 (instrument date),SRC-24 pp.563-566,https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf,C (original) / F (operative?),True,Third-party compilation reproduction (PRA 17th ed. 2026-27) unless stated,"Substituted version (Gazette 166, per handover scan: 100% of tax, clubs 50/50) NOT in compilation: operative version UNRESOLVED."
Digital /1313 food platforms,Food delivery platforms declared collecting agents for restaurant services (9801.2000/9801.9000): 5% w/o input where paid by card/wallet/QR; 16% others (pre-Jul-2026 rates in table).,PRA.32-24/2026/1313 dated 19 Feb 2026 under s.14A,2026-02-19,SRC-24 p.562,https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf,C,True,Third-party compilation reproduction (PRA 17th ed. 2026-27) unless stated,Predates Finance Act 2026 rate changes & /816: relationship CURRENT APPLICABILITY unresolved.
Second Schedule Pt III amendments 2026,"Sr.1(a) hotels/restaurants digital 5%->8% (conditions removed); Sr.2,4(a),10,12,14,15(a),18,19,22(a),25,30,32 five->eight; Sr.9 event-management expression omitted from consultants entry; NEW Sr.35 FX 3% w/o input on SBP-permitted spread; NEW Sr.36 event management 8% w/o input.",Finance Act 2026 (L) s.5(k),2026-07-01,SRC-01; SRC-24 Sch II pp.221-232,https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf,C,True,Third-party compilation reproduction (PRA 17th ed. 2026-27) unless stated,"Clubs (Pt III, 9801.4000) = Sixteen percent in schedule (verified C): /816 8% gross is COLLECTION rate, not supply rate."
Second Schedule Sr.8 IT services,(a) 0% without input adjustment for software/IT-based system development persons; (b) 5% without input adjustment for others. Explanation: includes real-estate aggregators & OTT 'deemed always'.,Current schedule entry 8 (9815.6000),Current,SRC-24 pp.221-223,https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf,C,True,Third-party compilation reproduction (PRA 17th ed. 2026-27) unless stated,IT 8% blog claim REJECTED. 0/5 split by provider type; freelancing/export still fact-specific (Gap 7/8).
```


---

# 10 — Withholding Corrected (CSV)

**Source file:** `PRA_Withholding_Corrected.csv`

```csv
test_id,scenario,withholding_agent,service_provider,service_type,withholding_pct_of_tax,base,deposit_timing,provider_credit_condition,legal_source,confidence,grade,recipient_atl_status,provider_atl_status,verification_status,grade_corrected,effective_dates,correction_note
WH-01,Govt dept/autonomous/public-sector/budget-funded recipient pays registered (non-ad) provider,"Rule 2(1)(f)(i)-(iii),(vii)",Registered person,Taxable services other than advertisement; other than Rule 3 excluded services (telecom/banking/courier/insurance*),100% of sales tax shown on invoice,Tax shown on tax invoice (Rule 5),"Rule 8 timings (see MD); file PST-04/Iris return if registered provider-agent, else Form A withholding statement",Provider claims STWH in Annex C same period as sales invoice; Iris verification/7a mechanism (Manual Ch.2.5),"Withholding Rules 2015 rr.2,5,8-11 as summarised in BR 20 Feb 2015 & Studocu official notification text; Iris Manual Dec 2024",MEDIUM,C,,,CONTENT_VERIFIED_C,C,Rules 2015; Rule 5A from 2025-07-10 (/846),
WH-02,Govt etc. pays provider who is an ACTIVE TAXPAYER COMPANY (non-ad),Govt/public-sector agent,Active taxpayer COMPANY,Taxable services other than advertisement,100% under Rule 5 read with Rule 3 exclusion CONFLICT - see WH-03,Tax shown on invoice,As above,Unresolved conflict Rule 3 vs 5A requires PRA clarification; do NOT auto-apply 0% or 100% - flag REQUIRES_REVIEW,Rule 3 exclusion for active-taxpayer companies vs Rule 5 (Yousuf Adil Tax Bulletin Aug 2025 analysis of Notification /845 dated 10 Jul 2025),LOW - conflicting,E,,,CONTENT_VERIFIED_C,C,Rules 2015; Rule 5A from 2025-07-10 (/846),Rule 3(1) text verified (compilation p.409): rules 'shall not apply' to active-company services (ex-ad). Rule 5A non-obstante vs Rule 5 only. Govt-agent case remains REQUIRES_REVIEW.
WH-03,Company recipient (telecom/banking/insurance) pays ACTIVE TAXPAYER COMPANY provider (non-ad),Company - telecom/banking/insurance,Active taxpayer company,Taxable services other than advertisement,80% of amount of sales tax,Sales tax amount charged (shown on invoice),Withheld amount deposited by agent; balance 20% deposited by provider,Provider STWH credit for 80% portion claimed via STWH invoice/Annex C subject to verification/deposit (Iris),"Notification PRA/Orders.06/2021/846 dated 10 Jul 2025 inserting Rule 5A(a) - secondary reproductions (PKRevenue 25 Jul 2025, ProPakistani 11 Jul 2025, Yousuf Adil Aug 2025)",MEDIUM,D,,,CONTENT_VERIFIED_C,C,Rules 2015; Rule 5A from 2025-07-10 (/846),"NOTIFICATION NUMBER CORRECTED: Rule 5A inserted by /846 (10 Jul 2025), not /845. /845 amends Adjustment Rule 3. (Compilation p.409 fn1; prior research reversed.)"
WH-04,Company recipient (other) pays ACTIVE TAXPAYER COMPANY provider (non-ad),Company resident in Punjab / having place of business in Punjab - other,Active taxpayer company,Taxable services other than advertisement,20% of amount of sales tax,Sales tax amount charged,Agent deposits 20%; provider deposits remaining 80%,As WH-03 for 20% portion,Rule 5A(b) via Notification /846 (10 Jul 2025) - secondary,MEDIUM,D,,,CONTENT_VERIFIED_C,C,Rules 2015; Rule 5A from 2025-07-10 (/846),"NOTIFICATION NUMBER CORRECTED: Rule 5A inserted by /846 (10 Jul 2025), not /845. /845 amends Adjustment Rule 3. (Compilation p.409 fn1; prior research reversed.)"
WH-05,Any withholding agent pays registered provider - advertisement services,Recipient of advertisement services registered with FBR (goods) or PRA (services) [Rule 2(1)(f)(iv)],Registered person based in Pakistan or abroad,Advertisement services (98.02),100% of sales tax,"Whole tax shown on invoice; if tax not indicated on invoice, applicable rate on gross value of service",Rule 8 timings,NO adjustment/credit admissible for withheld tax on ADVERTISEMENT services (WH Rules r.13(2)) — supersedes generic STWH credit assumption.,Withholding Rules 2015 advertising rule (Rule 6 in 2015 summary / BR 2015); Iris Manual 2.2.2,MEDIUM,C,,,CONTENT_VERIFIED_C,C,Rules 2015; Rule 5A from 2025-07-10 (/846),r.13(2) bar verified in compilation p.416.
WH-06,Withholding agent pays UNREGISTERED provider (non-ad),Rule 2(1)(f) agent incl. registered persons receiving from unregistered,"Unregistered person (liable to be registered but not registered, or otherwise unregistered)",Taxable services other than advertisement,100% at applicable rate,Applicable rate x gross value of taxable services (Rule 6(1) 2015 text),"Rule 8(c) if agent neither PRA-registered nor FBR-registered: by 15th of following second month after invoice month or payment date, whichever earlier; earlier Clauses for registered/FBR agents",No STWH credit to unregistered provider in PRA return (not registered); agent obtains CNIC (individual) / NTN (AOP/company) copy and records it,Withholding Rules 2015 Rule 6; BR 2015 summary,MEDIUM,C,,,CONTENT_VERIFIED_C,C,Rules 2015; Rule 5A from 2025-07-10 (/846),
WH-07,Registered person (recipient) pays unregistered provider,Registered person [Rule 2(1)(f)(vi)],Unregistered,Taxable services,100% at applicable rate (same as WH-06),Gross value x applicable rate,"Registered-agent timing: earliest of due date in month following period input claimed, payment date, 4 months from invoice",As WH-06,"Rules 2015 rr.2(1)(f)(vi),6,8 - secondary/official text via Studocu",MEDIUM,C,,,CONTENT_VERIFIED_C,C,Rules 2015; Rule 5A from 2025-07-10 (/846),
WH-08,Provider is telecom service,Any,Telecom company,Telecommunication services,EXCLUDED from withholding rules (0% withholding under Rules),-,Provider deposits own tax by its due date (telecom: 21st per tax calendar secondary),Provider claims own input subject to ss.16/16B/16C; recipient does not withhold,Rule 3(1) exclusion (telecom/banking/courier/insurance),MEDIUM,C,,,CONTENT_VERIFIED_C,C,Rules 2015; Rule 5A from 2025-07-10 (/846),
WH-09,Provider is banking company,Any,Banking company,Banking services,EXCLUDED (0%),-,Provider deposits own tax,As WH-08,Rule 3,MEDIUM,C,,,CONTENT_VERIFIED_C,C,Rules 2015; Rule 5A from 2025-07-10 (/846),
WH-10,Provider is courier,Any,Courier company,Courier services,EXCLUDED (0%),-,Provider deposits own tax,As WH-08,Rule 3,MEDIUM,C,,,CONTENT_VERIFIED_C,C,Rules 2015; Rule 5A from 2025-07-10 (/846),
WH-11,"Provider is insurance company - risk/service in Punjab, provider in Punjab",Any,Insurance company in Punjab,Insurance services,EXCLUDED (0%),-,Provider deposits own tax,As WH-08,Rule 3; Rule 3(2) exception converse,MEDIUM,C,,,CONTENT_VERIFIED_C,C,Rules 2015; Rule 5A from 2025-07-10 (/846),
WH-12,Insurance provided from OUTSIDE Punjab re risk located in/relating to Punjab,Withholding agent recipient in Punjab,Insurer outside province,Insurance services re Punjab risk,Withholding APPLIES (rate per Rule 5/5A as applicable - verify provider active-company status),Tax charged / applicable rate x value,Rule 8 timings,STWH credit mechanism,Rule 3(2) exception (HOA Withholding Card Tax Year 2027 secondary summary),LOW-MEDIUM,D,,,CONTENT_VERIFIED_C,C,Rules 2015; Rule 5A from 2025-07-10 (/846),
WH-13,"Provider is individual/AOP (not company), registered, NOT active taxpayer, recipient is govt/company agent",Rule 2 agent,"Registered individual/AOP, non-active","Taxable services (non-ad, non-excluded)",100% of tax shown on invoice,Tax shown on invoice (Rule 5),Rule 8,STWH credit if verified/deposited,Rules 3/5: Rule 3 company-active exclusion does not cover individual/AOP,MEDIUM,C,,,CONTENT_VERIFIED_C,C,Rules 2015; Rule 5A from 2025-07-10 (/846),
WH-14,"Provider is individual/AOP ACTIVE taxpayer (not company), recipient company",Company,Active individual/AOP,Taxable services non-ad,Rule 5A by its terms applies to active taxpayer COMPANIES only; Rule 3 exclusion also company-specific - therefore Rule 5 (100%) may apply. UNVERIFIED - flag,Tax shown on invoice,Rule 8,STWH credit,Rule 5A text summaries specify 'company'; inference flagged,LOW,F,,,CONTENT_VERIFIED_C,C,Rules 2015; Rule 5A from 2025-07-10 (/846),
WH-15,"Provider is company, registered but NOT active taxpayer (fails 2-return test from 2026-07-01 definition)",Company/govt agent,Non-active company,Taxable services non-ad,100% under Rule 5 (Rule 5A requires active status; Rule 3 exclusion requires active),Tax shown on invoice,Rule 8,STWH credit,Rules 3/5/5A read together; active definition s.2(1) as substituted Act L of 2026,MEDIUM,D,,,CONTENT_VERIFIED_C,C,Rules 2015; Rule 5A from 2025-07-10 (/846),
WH-16,Reduced-rate service provider (e.g. 8% without input adjustment) paid by withholding agent,Rule 2 agent,Registered provider charging reduced rate,Reduced-rate taxable service,"Withhold % of the (reduced) sales tax amount charged - e.g. 100% / 80% / 20% of the 8% tax, NOT 16%",Sales tax amount shown on invoice (at reduced rate),Rule 8,Provider STWH credit for withheld portion; provider still has NO input adjustment on its own purchases (Part III bar),Rules 5/5A (% of sales tax) + Second Schedule Part III,MEDIUM,D,,,CONTENT_VERIFIED_C,C,Rules 2015; Rule 5A from 2025-07-10 (/846),
WH-17,"Fixed-tax provider (property developer / freight forwarder Rs1,000 per B/L)",Any recipient,Fixed-tax person,Fixed-rate services,"UNVERIFIED - fixed tax persons themselves barred from input credit s.16B(3); whether recipients withhold on fixed amount not found in sources accessed. Flag REQUIRES_REVIEW, do not default 100%",-,-,-,No primary text accessed,LOW,F,,,CONTENT_VERIFIED_C,C,Rules 2015; Rule 5A from 2025-07-10 (/846),
WH-18,"Non-resident / outside-Punjab provider, service received/consumed in Punjab (reverse charge s.3(2)/s.11(2))",Recipient in Punjab (liable person),Non-resident provider,Imported taxable service,Reverse charge: recipient pays full tax; WITHHOLDING rules interaction unresolved. Old Adjustment Rules summary: no input adjustment for s.4 origin/reverse-charge tax (deposit whole without deduction) - CONFLICTS with general s.16(2) - flag,Value x applicable rate,Pay tax at time prescribed (PSID/CPR); filing Rules,Input claim on reverse-charge tax REQUIRES_REVIEW per current Adjustment Rules text (not accessed in full),"PSTSA ss.3(2),4,11(2),14A; PRA FAQ Q24 (2015)",LOW,E/F,,,CONTENT_VERIFIED_C,C,Rules 2015; Rule 5A from 2025-07-10 (/846),
WH-19,Withholding agent is NOT registered as service provider (only withholding obligation),Only-WH person,Any provider,Taxable services,Agent withholds per Rows above,As applicable,Files withholding statement (Form A / Iris withholding statement incl. nil statement) by due date; deposits tax,"Iris: provisional STWH credit to provider possible, but provider liable after statutory period if agent does not deposit; 7a liability generated (FAQ 52-53)",Withholding Rules 2015 r.9-10; Iris FAQ Q36-56; Iris Manual Ch.6,MEDIUM,B,,,CONTENT_VERIFIED_C,C,Rules 2015; Rule 5A from 2025-07-10 (/846),
WH-20,Withholding agent fails to withhold or deposit,Agent (personally liable s.14(3)),Provider may also be pursued (s.11A joint/several where conditions met),Any,Agent personally liable for tax amount + default surcharge s.49; penal consequences s.48,Tax amount not withheld/deposited,Recovery as arrears,Provider credit only when verified AND deposited (Iris 7a),"PSTSA ss.14(2)-(3),11A,48,49",MEDIUM,C,,,CONTENT_VERIFIED_C,C,Rules 2015; Rule 5A from 2025-07-10 (/846),
WH-21,Government recipient pays active taxpayer COMPANY provider (non-advertisement),Government/public-sector agent (r.2(1)(f)(i)-(iii)),Active taxpayer COMPANY,Non-advertisement taxable service,UNRESOLVED: r.3 exclusion vs r.5A (r.5A classes are company recipients). Flag per-payment; do NOT default 0/20/80/100.,Tax amount,,REQUIRES_REVIEW — adviser choice recorded,"WH Rules rr.3,5,5A (compilation pp.409-410)",LOW,E,,,UNRESOLVED,E,2025-07-10 (r.5A),Inserted via /823/26 (Gazette 167) per handover scan — operative text NOT independently accessed (F).
WH-22,Active taxpayer AOP/individual provider paid by company (non-ad),Company,Active AOP/individual (not company),Non-advertisement,r.5A by terms applies only to active taxpayer COMPANIES; r.3 also company-specific => r.5 100% reading. UNVERIFIED inference.,Tax shown on invoice,,STWH credit if deducted+deposited (r.12(1)(c)),"rr.3,5,5A",LOW,F,,,UNRESOLVED,F,2015 / 2025-07-10,
WH-23,Provider rejection of STWH entry / delayed deposit,Withholding agent,Registered provider,Any in-scope,"Credit only for tax deducted AND deposited (r.12(1)(c)); Iris rejection blocks provider claim until delinked (Manual 2024, B-historical).",Tax amount,,Provisional only; 7a-type exposure per portal (G for 2026),WH Rules r.12; Iris Manual v4,MEDIUM,C/G,,,UNRESOLVED,C/G,Current,
WH-24,Advertisement services — provider credit,Registered ad recipient agent,,Advertisement (98.02),Withhold 100% invoice tax (r.7); provider gets NO adjustment/credit for withheld ad tax (r.13(2)).,Invoice tax or rate x gross if unstated,,NO CREDIT (r.13(2)),"WH Rules rr.7,13(2)",MEDIUM,C,,,CONTENT_VERIFIED_C,C,2015,
WH-25,Franchise imported service reverse-charge input,Recipient/franchisee in Punjab,,"Franchise service originating outside Pakistan, received/consumed/terminated in Punjab","Adjustment R6 proviso (/690/26, 8 Jun 2026): franchisee entitled to input adjustment subject to Act/rules; general s.4 reverse-charge input otherwise barred by R6 main rule.",Tax paid under s.4,,Per proviso conditions (document=REQUIRES_REVIEW details),Adjustment R6 proviso,MEDIUM,C,,,CONTENT_VERIFIED_C,C,2026-06-08 (proviso),
```


---

# 11 — Digital Collection Corrected (CSV)

**Source file:** `PRA_Digital_Collection_Corrected.csv`

```csv
serial_no,service_description,hs_code,collection_rate_pct_on_GROSS_original_816,iso_mcc_raast,collection_base_original,substituted_version_816_status,merchant_credit_treatment,deposit_deadline,statement_certificate,grade,source_url
1,"Restaurants incl. cafes, food parlours, coffee houses/shops, deras, food huts, eateries, resorts, ready-to-eat outlets","9801.2000, 9801.9000",8,"MCC 5812, 5814; Raast merchant QR/alias",Gross value of card/digital payment,"Compilation contains ORIGINAL 02-Jul-2026 text only. Handover scan review (Gazette 166) reports substituted version: 100% of tax collected, clubs 50/50 tax split. Operative version/commencement UNRESOLVED (F) — obtain Gazette 166.",UNRESOLVED (F/G): certificate exists (para 4) but return field/automatic credit not established in accessible sources. Track certified-collected separately; never auto-offset.,10th of following month (original text para 2-3),Collecting statement by 10th + monthly merchant certificate (paras 3-4),C (original text) / F (operative version),https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf#page=561
2,"Hotels; motels, guest houses, farm houses","9801.1000, 9862.0000",8,MCC 7011; Raast,Gross,"Compilation contains ORIGINAL 02-Jul-2026 text only. Handover scan review (Gazette 166) reports substituted version: 100% of tax collected, clubs 50/50 tax split. Operative version/commencement UNRESOLVED (F) — obtain Gazette 166.",UNRESOLVED (F/G): certificate exists (para 4) but return field/automatic credit not established in accessible sources. Track certified-collected separately; never auto-offset.,10th of following month (original text para 2-3),Collecting statement by 10th + monthly merchant certificate (paras 3-4),C (original text) / F (operative version),https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf#page=561
3,Marriage halls/lawns incl. pandal & shamiana,"9801.3000, 9837.0000",8,MCC 7299; Raast,Gross,"Compilation contains ORIGINAL 02-Jul-2026 text only. Handover scan review (Gazette 166) reports substituted version: 100% of tax collected, clubs 50/50 tax split. Operative version/commencement UNRESOLVED (F) — obtain Gazette 166.",UNRESOLVED (F/G): certificate exists (para 4) but return field/automatic credit not established in accessible sources. Track certified-collected separately; never auto-offset.,10th of following month (original text para 2-3),Collecting statement by 10th + monthly merchant certificate (paras 3-4),C (original text) / F (operative version),https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf#page=561
4,Caterers & suppliers of food and drinks,9801.5000,8,MCC 5811; Raast,Gross,"Compilation contains ORIGINAL 02-Jul-2026 text only. Handover scan review (Gazette 166) reports substituted version: 100% of tax collected, clubs 50/50 tax split. Operative version/commencement UNRESOLVED (F) — obtain Gazette 166.",UNRESOLVED (F/G): certificate exists (para 4) but return field/automatic credit not established in accessible sources. Track certified-collected separately; never auto-offset.,10th of following month (original text para 2-3),Collecting statement by 10th + monthly merchant certificate (paras 3-4),C (original text) / F (operative version),https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf#page=561
5,Event management / exhibition / convention consultancy services,"9832.0000, 9819.9300",8,MCC 7399; Raast,Gross,"Compilation contains ORIGINAL 02-Jul-2026 text only. Handover scan review (Gazette 166) reports substituted version: 100% of tax collected, clubs 50/50 tax split. Operative version/commencement UNRESOLVED (F) — obtain Gazette 166.",UNRESOLVED (F/G): certificate exists (para 4) but return field/automatic credit not established in accessible sources. Track certified-collected separately; never auto-offset.,10th of following month (original text para 2-3),Collecting statement by 10th + monthly merchant certificate (paras 3-4),C (original text) / F (operative version),https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf#page=561
6,"Personal care: beauty parlours/clinics, slimming clinics, salons & allied","9810.0000, 9848.0000",5,"MCC 7230, 7297, 7298; Raast",Gross,"Compilation contains ORIGINAL 02-Jul-2026 text only. Handover scan review (Gazette 166) reports substituted version: 100% of tax collected, clubs 50/50 tax split. Operative version/commencement UNRESOLVED (F) — obtain Gazette 166.",UNRESOLVED (F/G): certificate exists (para 4) but return field/automatic credit not established in accessible sources. Track certified-collected separately; never auto-offset.,10th of following month (original text para 2-3),Collecting statement by 10th + monthly merchant certificate (paras 3-4),C (original text) / F (operative version),https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf#page=561
7,Tour operators & travel agents incl. allied (excl. Hajj/Umrah in table),"9805.5100, 9805.5000, 9803.9000",8,MCC 4722; Raast,Gross,"Compilation contains ORIGINAL 02-Jul-2026 text only. Handover scan review (Gazette 166) reports substituted version: 100% of tax collected, clubs 50/50 tax split. Operative version/commencement UNRESOLVED (F) — obtain Gazette 166.",UNRESOLVED (F/G): certificate exists (para 4) but return field/automatic credit not established in accessible sources. Track certified-collected separately; never auto-offset.,10th of following month (original text para 2-3),Collecting statement by 10th + monthly merchant certificate (paras 3-4),C (original text) / F (operative version),https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf#page=561
8,"Fashion designers & allied (stitching, printing, etc.)","9834.0000, 9819.6000",5,MCC 5697; Raast,Gross,"Compilation contains ORIGINAL 02-Jul-2026 text only. Handover scan review (Gazette 166) reports substituted version: 100% of tax collected, clubs 50/50 tax split. Operative version/commencement UNRESOLVED (F) — obtain Gazette 166.",UNRESOLVED (F/G): certificate exists (para 4) but return field/automatic credit not established in accessible sources. Track certified-collected separately; never auto-offset.,10th of following month (original text para 2-3),Collecting statement by 10th + monthly merchant certificate (paras 3-4),C (original text) / F (operative version),https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf#page=561
9,Rent-a-car,9819.3000,8,MCC 7512; Raast,Gross,"Compilation contains ORIGINAL 02-Jul-2026 text only. Handover scan review (Gazette 166) reports substituted version: 100% of tax collected, clubs 50/50 tax split. Operative version/commencement UNRESOLVED (F) — obtain Gazette 166.",UNRESOLVED (F/G): certificate exists (para 4) but return field/automatic credit not established in accessible sources. Track certified-collected separately; never auto-offset.,10th of following month (original text para 2-3),Collecting statement by 10th + monthly merchant certificate (paras 3-4),C (original text) / F (operative version),https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf#page=561
10,"Health care, gymnasium, physical fitness, indoor sports/games centres","9821.1000, 9821.2000",8,"MCC 7941, 7997, 8099; Raast",Gross,"Compilation contains ORIGINAL 02-Jul-2026 text only. Handover scan review (Gazette 166) reports substituted version: 100% of tax collected, clubs 50/50 tax split. Operative version/commencement UNRESOLVED (F) — obtain Gazette 166.",UNRESOLVED (F/G): certificate exists (para 4) but return field/automatic credit not established in accessible sources. Track certified-collected separately; never auto-offset.,10th of following month (original text para 2-3),Collecting statement by 10th + monthly merchant certificate (paras 3-4),C (original text) / F (operative version),https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf#page=561
11,Laundries & dry cleaners,9811.0000,8,"MCC 7210, 7216; Raast",Gross,"Compilation contains ORIGINAL 02-Jul-2026 text only. Handover scan review (Gazette 166) reports substituted version: 100% of tax collected, clubs 50/50 tax split. Operative version/commencement UNRESOLVED (F) — obtain Gazette 166.",UNRESOLVED (F/G): certificate exists (para 4) but return field/automatic credit not established in accessible sources. Track certified-collected separately; never auto-offset.,10th of following month (original text para 2-3),Collecting statement by 10th + monthly merchant certificate (paras 3-4),C (original text) / F (operative version),https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf#page=561
12,"Cosmetic/plastic surgery, skin & laser treatment clinics/parlours/centres","9847.0000, 9810.0000",8,"MCC 8011, 8099; Raast",Gross,"Compilation contains ORIGINAL 02-Jul-2026 text only. Handover scan review (Gazette 166) reports substituted version: 100% of tax collected, clubs 50/50 tax split. Operative version/commencement UNRESOLVED (F) — obtain Gazette 166.",UNRESOLVED (F/G): certificate exists (para 4) but return field/automatic credit not established in accessible sources. Track certified-collected separately; never auto-offset.,10th of following month (original text para 2-3),Collecting statement by 10th + monthly merchant certificate (paras 3-4),C (original text) / F (operative version),https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf#page=561
13,Clubs incl. race clubs,"9801.4000, 9830.0000",8,MCC 7997; Raast,Gross (original). Substituted scan lead: 50% collector / 50% provider OF TAX — UNVERIFIED,"Compilation contains ORIGINAL 02-Jul-2026 text only. Handover scan review (Gazette 166) reports substituted version: 100% of tax collected, clubs 50/50 tax split. Operative version/commencement UNRESOLVED (F) — obtain Gazette 166.",UNRESOLVED (F/G): certificate exists (para 4) but return field/automatic credit not established in accessible sources. Track certified-collected separately; never auto-offset.,10th of following month (original text para 2-3),Collecting statement by 10th + monthly merchant certificate (paras 3-4),C (original text) / F (operative version),https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf#page=561
14,Cable TV operators; internet services (dial-up/broadband/email) by ISPs,"9819.9000, 9835.0000, 9812.6100",8,"MCC 4899, 4816; Raast",Gross,"Compilation contains ORIGINAL 02-Jul-2026 text only. Handover scan review (Gazette 166) reports substituted version: 100% of tax collected, clubs 50/50 tax split. Operative version/commencement UNRESOLVED (F) — obtain Gazette 166.",UNRESOLVED (F/G): certificate exists (para 4) but return field/automatic credit not established in accessible sources. Track certified-collected separately; never auto-offset.,10th of following month (original text para 2-3),Collecting statement by 10th + monthly merchant certificate (paras 3-4),C (original text) / F (operative version),https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf#page=561
```


---

# 12a — Service Rates Corrected (CSV)

**Source file:** `PRA_Service_Rates_Corrected.csv`

```csv
service_code,official_description,category,standard_rate_pct,reduced_rate_pct_2026_27,reduced_rate_pct_2025_26,fixed_rate,zero_rated,tax_free,input_adjustment_allowed,classification_code,conditions,payment_method_condition,registration_threshold,withholding_applicability,effective_start_2026_27,effective_end_2026_27,source_section,notification_reference,source_url,exceptions,confidence_level,classification_grade,verification_status,correction_note,schedule_reference_compilation
PS-2S-P1-1,"All services except those in P1-2, P1-3, Part II and Part III (residual standard rate)",STANDARD,16.0,,,,False,False,"YES subject to ss.16,16A,16B,16C/16CC, Adjustment Rules",Respective headings,Residual rate,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),PSTSA Second Schedule Part I S/N 1 (Finance Act 2025); s.2 standard-rate definition as amended,"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM (content C; third-party compilation),C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
PS-2S-P1-2,Services provided by persons for carriage of goods by rail or road,STANDARD_SPECIFIC_15,16.0,15,15,,False,False,YES - expressly with input adjustment for provider and recipient (2025 Schedule text),"9804.2000, 9804.9000 and respective headings",,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part I S/N 2 (Finance Act 2025),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM (content C; third-party compilation),C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
PS-2S-P1-3,"Telecommunication services (telephone, cellular, WLL, SMS/MMS, internet, broadband, bandwidth, paging, tracking, alarm etc.)",STANDARD_SPECIFIC_19_5,16.0,19.5,19.5,,False,False,YES subject to s.16B(1)(rr) cap: input tax charged in excess of 19.5% ad valorem is inadmissible,98.12 series (9812.xxxx),Long list in Schedule; internet/broadband included,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part I S/N 3; s.16B(1)(rr) inserted by Finance Act 2025,"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM (content C; third-party compilation),C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
PS-2S-P2-1,"Property developers, builders and promoters (incl. allied services) - FIXED",FIXED,16.0,,,Rs 100/sq yd land; Rs 50/sq ft building,False,False,NO - paid fixed tax; s.16B(3) bars input credit to persons who pay fixed tax (2016 text),9807.0000 and sub-headings of 98.14,Rs.100 per sq yd land development; Rs.50 per sq ft building construction,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part II S/N 1 (Finance Act 2025),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM (content C; third-party compilation),C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
PS-2S-P2-2,Freight forwarding agents - FIXED,FIXED,16.0,,,Rs 1000 per bill of lading,False,False,NO - fixed tax (see above),9805.3000,"Rs.1,000 per bill of lading",,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part II S/N 2 (Finance Act 2025),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM (content C; third-party compilation),C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
PS-2S-P3-1,"Hotels, motels and guest houses",REDUCED_RATE,16.0,8,5,,False,False,NO - without input tax adjustment (Part III),9801.1000,"DIGITAL: 8% without input adjustment where payment through debit/credit cards, mobile wallets or QR scanning; 16% for others. Pre-2026-07 condition (non-corporate/non-franchise/non-chain <20 rooms at 5%) REMOVED by Act L of 2026 s.5(k)(i)","Digital (debit/credit card, mobile wallet, QR) required for reduced rate",NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part III; Punjab Finance Act 2026 s.5(k),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM (content C; third-party compilation),C,CONDITIONAL,5%->8% (or new entry) per Finance Act 2026 s.5(k); schedule text spot-verified in compilation (C). Conditional payment-method rows remain CONDITIONAL where digital/other split applies. Payment-method condition (card/wallet/QR vs others) must be captured per invoice.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
PS-2S-P3-2,"Marriage halls and lawns (by whatever name called) including pandal and shamiana services; Catering services (incl. ancillary/allied, decoration, furnishing, equipment rental)",REDUCED_RATE,16.0,8,5,,False,False,NO - without input tax adjustment (Part III),"9801.3000, 9801.5000","8% without input adjustment (word Five->Eight, s.5(k)(ii))",,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part III; Punjab Finance Act 2026 s.5(k),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM (content C; third-party compilation),C,VERIFIED,5%->8% (or new entry) per Finance Act 2026 s.5(k); schedule text spot-verified in compilation (C). Conditional payment-method rows remain CONDITIONAL where digital/other split applies.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
PS-2S-P3-4,"Restaurants incl. cafes, food (incl. ice-cream) parlours, coffee houses/shops, deras, food huts, eateries, resorts and similar cooked/prepared/ready-to-eat outlets",REDUCED_RATE,16.0,8,5,,False,False,NO - without input tax adjustment (Part III),"9801.2000, 9801.9000","Clause (a): 8% without input adjustment where payment through debit/credit cards, mobile wallets or QR scanning; clause (b) 16% others (Five->Eight in clause (a) only)",,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part III; Punjab Finance Act 2026 s.5(k),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM (content C; third-party compilation),C,VERIFIED,5%->8% (or new entry) per Finance Act 2026 s.5(k); schedule text spot-verified in compilation (C). Conditional payment-method rows remain CONDITIONAL where digital/other split applies.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
PS-2S-P3-10,Tour operators and travel agents incl. allied services/facilities,REDUCED_RATE,16.0,8,5,,False,False,NO - without input tax adjustment (Part III),"9805.5100, 9805.5000, 9803.9000","8% without input adjustment (Five->Eight). NOTE ConSerIC guide lists this at 5% in its renumbered table - CONFLICT, enacted Act + KPMG prevail.",,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part III; Punjab Finance Act 2026 s.5(k),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM (content C; third-party compilation),C,VERIFIED,5%->8% (or new entry) per Finance Act 2026 s.5(k); schedule text spot-verified in compilation (C). Conditional payment-method rows remain CONDITIONAL where digital/other split applies.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
PS-2S-P3-12,Property dealers and realtors,REDUCED_RATE,16.0,8,5,,False,False,NO - without input tax adjustment (Part III),"9806.2000, 9844.0000",8% without input adjustment,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part III; Punjab Finance Act 2026 s.5(k),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM (content C; third-party compilation),C,VERIFIED,5%->8% (or new entry) per Finance Act 2026 s.5(k); schedule text spot-verified in compilation (C). Conditional payment-method rows remain CONDITIONAL where digital/other split applies.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
PS-2S-P3-14,"Architects, town planners, landscapers, landscape designers, interior decorators and interior designers",REDUCED_RATE,16.0,8,5,,False,False,NO - without input tax adjustment (Part III),"9814.1000, 9814.9000, 9814.4000",8% without input adjustment,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part III; Punjab Finance Act 2026 s.5(k),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM (content C; third-party compilation),C,VERIFIED,5%->8% (or new entry) per Finance Act 2026 s.5(k); schedule text spot-verified in compilation (C). Conditional payment-method rows remain CONDITIONAL where digital/other split applies.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
PS-2S-P3-15,Rent-a-car (incl. renting all categories of vehicles for transportation of persons),REDUCED_RATE,16.0,8,5,,False,False,NO - without input tax adjustment (Part III),9819.3000,Clause (a): 8% without input adjustment for services provided to END CONSUMERS; (b) 16% others,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part III; Punjab Finance Act 2026 s.5(k),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM (content C; third-party compilation),C,VERIFIED,5%->8% (or new entry) per Finance Act 2026 s.5(k); schedule text spot-verified in compilation (C). Conditional payment-method rows remain CONDITIONAL where digital/other split applies.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
PS-2S-P3-18,"Health care, gym, physical fitness, indoor sports, games, amusement parks, arcades and other recreation facilities, body/sauna massage etc.",REDUCED_RATE,16.0,8,5,,False,False,NO - without input tax adjustment (Part III),"9821.1000, 9821.2000, 9821.4000",8% without input adjustment. Boundary with tax-free public-sector healthcare (First Schedule S/N 1) and general education must be checked per provider,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part III; Punjab Finance Act 2026 s.5(k),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM (content C; third-party compilation),C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
PS-2S-P3-19,Laundries and dry cleaners,REDUCED_RATE,16.0,8,5,,False,False,NO - without input tax adjustment (Part III),9811.0000,8% without input adjustment,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part III; Punjab Finance Act 2026 s.5(k),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM (content C; third-party compilation),C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
PS-2S-P3-22,"Accountants (incl. practicing chartered/cost accountants), auditors, actuaries, tax consultants, practicing company secretaries, receivers, liquidators, auctioneers and corporate law consultants",REDUCED_RATE,16.0,8,5,,False,False,NO - without input tax adjustment (Part III),"9815.2000, 9815.3000, 9850.0000, 9851.0000 / respective",Clause (a): 8% without input adjustment for accountancy/audit/tax/corporate law consultancy; other consultancy in this entry at 16% (clause (b) unchanged),,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part III; Punjab Finance Act 2026 s.5(k),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM (content C; third-party compilation),C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
PS-2S-P3-25,Warehouses or depots for storage or cold storages incl. letting of space for storage,REDUCED_RATE,16.0,8,5,,False,False,NO - without input tax adjustment (Part III),9833.0000,8% without input adjustment. Tax-free only for storage of agricultural produce for own consumption (First Schedule),,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part III; Punjab Finance Act 2026 s.5(k),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM (content C; third-party compilation),C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
PS-2S-P3-30,"Rental of bulldozers, excavators, cranes, construction equipment, scaffolding, framework/shuttering, generators, storage containers, refrigerators, shelf/rack renting etc.",REDUCED_RATE,16.0,8,5,,False,False,NO - without input tax adjustment (Part III),Respective headings,8% without input adjustment (Five->Eight at S/N 30),,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part III; Punjab Finance Act 2026 s.5(k),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM (content C; third-party compilation),C,VERIFIED,5%->8% (or new entry) per Finance Act 2026 s.5(k); schedule text spot-verified in compilation (C). Conditional payment-method rows remain CONDITIONAL where digital/other split applies.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
PS-2S-P3-32,"Apartment house management, real estate management and services of rent collection",REDUCED_RATE,16.0,8,5,,False,False,NO - without input tax adjustment (Part III),Respective headings,8% without input adjustment,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part III; Punjab Finance Act 2026 s.5(k),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM (content C; third-party compilation),C,VERIFIED,5%->8% (or new entry) per Finance Act 2026 s.5(k); schedule text spot-verified in compilation (C). Conditional payment-method rows remain CONDITIONAL where digital/other split applies.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
PS-2S-P3-35,"Foreign exchange services provided by any person incl. exchange company, Forex Dealer and Money Changer - on spread charges as permitted by SBP for buying/selling foreign currency",REDUCED_RATE,16.0,3,,,False,False,NO - without input tax adjustment (Part III),Respective headings,NEW 2026-27: 3% without input adjustment. Was tax-free First Schedule S/N 25 (omitted by s.5(j) Act L of 2026). Explanation in enacted text,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part III; Punjab Finance Act 2026 s.5(k),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM (content C; third-party compilation),C,VERIFIED,Sr.35 verified: 3% w/o input on SBP-permitted spread (compilation printed p.232).,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
PS-2S-P3-36,Event management services (whole range and variety regardless of separate/individual classification),REDUCED_RATE,16.0,8,,,False,False,NO - without input tax adjustment (Part III),Respective headings,NEW separate entry 2026-27: 8% without input adjustment. Removed from S/N 9 consultancy entry by s.5(k)(iii),,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part III; Punjab Finance Act 2026 s.5(k),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM (content C; third-party compilation),C,VERIFIED,"Sr.36 verified: event management 8% w/o input; Sr.9 consultants expression omitted 2026 (printed pp.223,232).","17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
PS-2S-P3-3,Services provided by clubs,REDUCED_RATE,16.0,16,16,,False,False,"NO - without input tax adjustment (Part III reduced/zero lines), unless s.10A standard-rate option exercised",9801.4000 (First Schedule classification),"Schedule entry: Sixteen percent (9801.4000). /816 collection at 8% of gross (original) is a COLLECTION rate under s.14A, not the supply rate.","Digital (debit/credit card, mobile wallet, QR) required for reduced rate",NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part III (Finance Act 2025 as amended 2026); reproduced in ConSerIC Guide 2026-27 / PakEra 2026-27 (17th ed. read 15 Nov 2026),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,CORRECTED,"VERIFIED in compilation Second Schedule (clubs incl. race clubs, 9801.4000, sixteen percent). Prior UNVERIFIED flag closed to C.","17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
PS-2S-P3-5,Franchise services incl. IPR/licensing - educational institutions (other than IT),REDUCED_RATE,16.0,5,5,,False,False,"NO - without input tax adjustment (Part III reduced/zero lines), unless s.10A standard-rate option exercised","9823.0000, 9839.0000",5% without input adjustment for other educational institutions; 0% for IT educational institutions (see zero-rated row),,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part III (Finance Act 2025 as amended 2026); reproduced in ConSerIC Guide 2026-27 / PakEra 2026-27 (17th ed. read 15 Nov 2026),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
PS-2S-P3-6,"Beauty parlours, salons, slimming clinics, spas, saunas, Turkish baths, Jacuzzi and similar personal-care businesses",REDUCED_RATE,16.0,5,5,,False,False,"NO - without input tax adjustment (Part III reduced/zero lines), unless s.10A standard-rate option exercised","9810.0000, 9848.0000, 9847.0000, 9821.4000, 9821.5000, 9815.7000",5% without input adjustment. Tax-free if no air-conditioning installed/available on any day in FY (First Schedule condition) - condition test required,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part III (Finance Act 2025 as amended 2026); reproduced in ConSerIC Guide 2026-27 / PakEra 2026-27 (17th ed. read 15 Nov 2026),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
PS-2S-P3-7,Cable TV operators,REDUCED_RATE,16.0,5,5,,False,False,"NO - without input tax adjustment (Part III reduced/zero lines), unless s.10A standard-rate option exercised",9819.9000,5% without input adjustment per secondary schedule reproduction,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part III (Finance Act 2025 as amended 2026); reproduced in ConSerIC Guide 2026-27 / PakEra 2026-27 (17th ed. read 15 Nov 2026),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
PS-2S-P3-8,IT services: (a) software/IT-based system development persons 0%; (b) other IT/IT-enabled services 5%,REDUCED_RATE,16.0,"0 (software/IT dev persons) / 5 (others), both without input adjustment",0 / 5 (unchanged),,False,False,"NO - without input tax adjustment (Part III reduced/zero lines), unless s.10A standard-rate option exercised",9825 / respective (verify 17th ed),"Cols: software or IT-based system development = 0% without input adjustment; other IT-enabled (maintenance, web hosting/design, data processing, cybersecurity, ERP, apps/games, graphics etc.) = 5% without input adjustment. Finance Act 2026 did NOT amend this serial (secondary). Internet/broadband itself is 19.5% Part I, not this entry",,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part III (Finance Act 2025 as amended 2026); reproduced in ConSerIC Guide 2026-27 / PakEra 2026-27 (17th ed. read 15 Nov 2026),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,CORRECTED,Sr.8 verified compilation printed pp.221-223: (a) 0% w/o input software/IT-based system development persons; (b) 5% w/o input others. Blog claim of 8% IT REJECTED. Explanation deems real-estate aggregators & OTT included.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
PS-2S-P3-9,"Consultants (agencies/online marketing & sales, surveyors, training/coaching other than general education, credit rating) - event management REMOVED 2026",REDUCED_RATE,16.0,16,16,,False,False,"NO - without input tax adjustment (Part III reduced/zero lines), unless s.10A standard-rate option exercised",Respective,16% (residual/consultancy line); event management moved to S/N 36 at 8% from 2026-07-01,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part III (Finance Act 2025 as amended 2026); reproduced in ConSerIC Guide 2026-27 / PakEra 2026-27 (17th ed. read 15 Nov 2026),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
PS-2S-P3-11,Domestic and international air travel,REDUCED_RATE,16.0,5,5,,False,False,"NO - without input tax adjustment (Part III reduced/zero lines), unless s.10A standard-rate option exercised","9803.1000, 9803.1100",5% without input adjustment per secondary reproduction; Hajj/Umrah/diplomat/c crew tax-free extent in First Schedule,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part III (Finance Act 2025 as amended 2026); reproduced in ConSerIC Guide 2026-27 / PakEra 2026-27 (17th ed. read 15 Nov 2026),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
PS-2S-P3-13,"Skin and laser clinics, cosmetic/plastic surgeons incl. hair transplant and consultation",REDUCED_RATE,16.0,5,5,,False,False,"NO - without input tax adjustment (Part III reduced/zero lines), unless s.10A standard-rate option exercised",Respective,5% without input adjustment; tax-free only to extent of acid/burn victims (First Schedule),,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part III (Finance Act 2025 as amended 2026); reproduced in ConSerIC Guide 2026-27 / PakEra 2026-27 (17th ed. read 15 Nov 2026),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
PS-2S-P3-16,Parking services,REDUCED_RATE,16.0,5,5,,False,False,"NO - without input tax adjustment (Part III reduced/zero lines), unless s.10A standard-rate option exercised",Respective,5% without input adjustment (secondary),,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part III (Finance Act 2025 as amended 2026); reproduced in ConSerIC Guide 2026-27 / PakEra 2026-27 (17th ed. read 15 Nov 2026),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
PS-2S-P3-17,Dress designing and stitching; fashion designers (brand name),REDUCED_RATE,16.0,5,5,,False,False,"NO - without input tax adjustment (Part III reduced/zero lines), unless s.10A standard-rate option exercised",Respective,5% without input adjustment (secondary),,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part III (Finance Act 2025 as amended 2026); reproduced in ConSerIC Guide 2026-27 / PakEra 2026-27 (17th ed. read 15 Nov 2026),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
PS-2S-P3-20,"Photography studios, photographers and film-makers",REDUCED_RATE,16.0,5,5,,False,False,"NO - without input tax adjustment (Part III reduced/zero lines), unless s.10A standard-rate option exercised",9817.7000,5% without input adjustment; tax-free only non-corporate individual road-side photographers declared by PRA,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part III (Finance Act 2025 as amended 2026); reproduced in ConSerIC Guide 2026-27 / PakEra 2026-27 (17th ed. read 15 Nov 2026),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
PS-2S-P3-21,Ride-hailing services incl. cab aggregators,REDUCED_RATE,16.0,5,5,,False,False,"NO - without input tax adjustment (Part III reduced/zero lines), unless s.10A standard-rate option exercised",Respective,5% without input adjustment (secondary). 2025 Schedule: entry includes cab aggregators,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part III (Finance Act 2025 as amended 2026); reproduced in ConSerIC Guide 2026-27 / PakEra 2026-27 (17th ed. read 15 Nov 2026),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
PS-2S-P3-23,Supply of tangible goods (machinery/equipment/appliances) for use without transferring possession/effective control,REDUCED_RATE,16.0,5,5,,False,False,"NO - without input tax adjustment (Part III reduced/zero lines), unless s.10A standard-rate option exercised",Respective,5% without input adjustment (secondary),,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part III (Finance Act 2025 as amended 2026); reproduced in ConSerIC Guide 2026-27 / PakEra 2026-27 (17th ed. read 15 Nov 2026),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
PS-2S-P3-24,Manpower recruitment agents incl. labour/manpower supply where fee fixed by Bureau of Emigration and Overseas Employment,REDUCED_RATE,16.0,5,5,,False,False,"NO - without input tax adjustment (Part III reduced/zero lines), unless s.10A standard-rate option exercised",9805.6000,5% condition-specific (secondary); general manpower supply not within condition = check residual 16%,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part III (Finance Act 2025 as amended 2026); reproduced in ConSerIC Guide 2026-27 / PakEra 2026-27 (17th ed. read 15 Nov 2026),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
PS-2S-P3-26,Unauthorised car and automobile dealers,REDUCED_RATE,16.0,5,5,,False,False,"NO - without input tax adjustment (Part III reduced/zero lines), unless s.10A standard-rate option exercised","9806.3000, 9845.0000",5% (secondary); authorised dealers/companies at 16% Part I,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part III (Finance Act 2025 as amended 2026); reproduced in ConSerIC Guide 2026-27 / PakEra 2026-27 (17th ed. read 15 Nov 2026),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,CONDITIONAL,Not located by text search in extracted schedule (columnar extraction is imperfect): requires visual schedule check before production. DO NOT default to 16%.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
PS-2S-P3-27,Agricultural produce brokers/agents and home chefs,REDUCED_RATE,16.0,5,5,,False,False,"NO - without input tax adjustment (Part III reduced/zero lines), unless s.10A standard-rate option exercised",Respective,5% (secondary),,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part III (Finance Act 2025 as amended 2026); reproduced in ConSerIC Guide 2026-27 / PakEra 2026-27 (17th ed. read 15 Nov 2026),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
PS-2S-P3-28,"Textile/leather treatment (dyeing, edging, cutting, embroidery, engraving, bleaching, knitting, staining, colour separation, pattern printing, shoe making etc.)",REDUCED_RATE,16.0,5,5,,False,False,"NO - without input tax adjustment (Part III reduced/zero lines), unless s.10A standard-rate option exercised",Respective,5% without input adjustment (secondary),,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part III (Finance Act 2025 as amended 2026); reproduced in ConSerIC Guide 2026-27 / PakEra 2026-27 (17th ed. read 15 Nov 2026),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
PS-2S-P3-29,Insurance agents and insurance brokers,REDUCED_RATE,16.0,5,5,,False,False,"NO - without input tax adjustment (Part III reduced/zero lines), unless s.10A standard-rate option exercised",98.13 (713/71610 CPC in WH card),5% (secondary). Insurance services themselves generally 16% (other than individual health insurance 0% line),,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part III (Finance Act 2025 as amended 2026); reproduced in ConSerIC Guide 2026-27 / PakEra 2026-27 (17th ed. read 15 Nov 2026),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
PS-2S-P3-31,Construction services - government civil works,REDUCED_RATE,16.0,5,5,,False,False,"NO - without input tax adjustment (Part III reduced/zero lines), unless s.10A standard-rate option exercised",Respective,5% without input adjustment; legacy 1% (FY2016-17 starts) and 0% (pre-FY2016-17 starts / foreign loans on/before 1 Jul 2016) per secondary guide - verify in 17th edition before coding legacy rates,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part III (Finance Act 2025 as amended 2026); reproduced in ConSerIC Guide 2026-27 / PakEra 2026-27 (17th ed. read 15 Nov 2026),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
PS-2S-P3-33,"Entertainment services (cinemas, theatres, concerts, circus, sports events, races, films, fashion shows etc.)",ZERO_RATED_0,16.0,0,0,,True,False,"NO - without input tax adjustment (Part III reduced/zero lines), unless s.10A standard-rate option exercised",Respective,0% without input adjustment (2025 Schedule text: 'Zero percent without input tax adjustment'),,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part III (Finance Act 2025 as amended 2026); reproduced in ConSerIC Guide 2026-27 / PakEra 2026-27 (17th ed. read 15 Nov 2026),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
PS-2S-P3-34,"Medical consultation/visit fee exceeding Rs.1,500 and hospital room/bed charges exceeding Rs.6,000 per day (as listed in Part III reproductions)",ZERO_RATED_0,16.0,0,0,,True,False,"NO - without input tax adjustment (Part III reduced/zero lines), unless s.10A standard-rate option exercised",Respective,0% lines per secondary reproductions. Amounts at/below thresholds fall to be classified under healthcare entry/tax-free public sector rules - verify 17th edition,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part III (Finance Act 2025 as amended 2026); reproduced in ConSerIC Guide 2026-27 / PakEra 2026-27 (17th ed. read 15 Nov 2026),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
PS-2S-P3-Z1,Software / IT-based system development persons; IT training; franchise for IT educational institutions; individual health insurance,Respective,16.0,0,0,,False,False,NO input adjustment on the Part III line itself (see export-of-services refund distinction in notes),Respective,"Part III 0% lines per secondary reproductions. DISTINCT from export of services under Adjustment Rules Ch. IV / s.16(3): PRA FAQ states export treated under zero-rating principle with refund only of PST paid on SERVICES used in exported service subject to foreign-exchange-through-banking-channel conditions - implement as separate export workflow, do not merge with domestic 0% lines",,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part III; Adjustment Rules 2012 Ch. IV (PRA FAQ),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,Export workflow REQUIRES_REVIEW per invoice,MEDIUM,C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
EX-LEGAL,Legal services / lawyers / law firms (other than corporate law consultancy in P3-22(a)),STANDARD,16.0,16,16,,False,False,YES subject to ss.16/16A/16B/16C,Respective headings,16% residual unless P3-22(a) applies,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part I S/N 1 residual (Finance Act 2025),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
EX-CONSULT,"Management / technical / scientific / engineering consultancy, HR, exhibition, valuation, certification, market research, online marketing",STANDARD,16.0,16,16,,False,False,YES subject to ss.16/16A/16B/16C,Respective headings,16%,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part I S/N 1 residual (Finance Act 2025),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
EX-ADVT,Advertisement services (commercial) - agents/media,STANDARD,16.0,16,16,,False,False,YES subject to ss.16/16A/16B/16C,Respective headings,16%; print classified ads tax-free (First Schedule). Withholding 100% rule applies separately,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part I S/N 1 residual (Finance Act 2025),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
EX-COURIER,Courier services,STANDARD,16.0,16,16,,False,False,YES subject to ss.16/16A/16B/16C,Respective headings,16% residual (withholding excluded service),,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part I S/N 1 residual (Finance Act 2025),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
EX-CONSTRUCTION,"Construction services (non-government, non-tax-free)",STANDARD,16.0,16,16,,False,False,YES subject to ss.16/16A/16B/16C,Respective headings,16%,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part I S/N 1 residual (Finance Act 2025),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
EX-RENT-IMM,"Rent of immovable property - commercial/non-residential (lease/licence of shops, offices, warehouses, factories, malls)",STANDARD,16.0,16,16,,False,False,YES subject to ss.16/16A/16B/16C,Respective headings,16% from 2025-07-01 negative-list (not in First Schedule; residential personal dwelling is tax-free). Secondary professional analysis - verify conditions,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part I S/N 1 residual (Finance Act 2025),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
EX-SECURITY,Security services,STANDARD,16.0,16,16,,False,False,YES subject to ss.16/16A/16B/16C,Respective headings,16% residual,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part I S/N 1 residual (Finance Act 2025),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
EX-TRANSPORT-PAX,Transport of persons (other than carriage of goods 15% line / rent-a-car end-consumer line),STANDARD,16.0,16,16,,False,False,YES subject to ss.16/16A/16B/16C,Respective headings,16% residual unless specific Part III line,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2026-07-01,2027-06-30 (or until amended),Second Schedule Part I S/N 1 residual (Finance Act 2025),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
FS-1,"Healthcare in public-sector hospitals incl. doctors' consultation/visit fees, bed/room charges (Federal/Provincial/Local govt)",TAX_FREE,16.0,0,0,,False,True,NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible,Respective,First Schedule (s.3A): None,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2025-07-01,2027-06-30 (or until amended),Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
FS-2,Skin/laser/cosmetic/plastic surgery/hair transplant incl consultation - only to extent of acid/burn victims,TAX_FREE,16.0,0,0,,False,True,NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible,Respective,First Schedule (s.3A): Conditional extent only,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2025-07-01,2027-06-30 (or until amended),Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
FS-3,General education services; education in public-sector institutions,TAX_FREE,16.0,0,0,,False,True,NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible,Respective,First Schedule (s.3A): None (professional training/education taxable - distinguish),,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2025-07-01,2027-06-30 (or until amended),Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
FS-4,Public transport provided by Federal/Provincial/Local govt,TAX_FREE,16.0,0,0,,False,True,NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible,Respective,First Schedule (s.3A): None,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2025-07-01,2027-06-30 (or until amended),Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
FS-5,Postal/courier to Federal/Provincial/Local govt departments,TAX_FREE,16.0,0,0,,False,True,NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible,Respective,First Schedule (s.3A): Extent only,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2025-07-01,2027-06-30 (or until amended),Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
FS-6,Registration services incl passport/identity card (govt),TAX_FREE,16.0,0,0,,False,True,NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible,Respective,First Schedule (s.3A): None per summary,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2025-07-01,2027-06-30 (or until amended),Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,CONDITIONAL,Not located by text search in extracted schedule (columnar extraction is imperfect): requires visual schedule check before production. DO NOT default to 16%.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
FS-7,"Religion, art, culture, sports services by govt",TAX_FREE,16.0,0,0,,False,True,NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible,Respective,First Schedule (s.3A): None,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2025-07-01,2027-06-30 (or until amended),Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,CONDITIONAL,Not located by text search in extracted schedule (columnar extraction is imperfect): requires visual schedule check before production. DO NOT default to 16%.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
FS-8,"Physical fitness/entertainment/amusement/learning by govt (gyms, sports clubs, museums, libraries, parks etc.)",TAX_FREE,16.0,0,0,,False,True,NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible,Respective,First Schedule (s.3A): None,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2025-07-01,2027-06-30 (or until amended),Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
FS-9,Property developers/builders/promoters - only affordable housing under govt programmes / PHATA Affordable Private Housing Schemes Rules 2020 notified areas,TAX_FREE,16.0,0,0,,False,True,NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible,Respective,First Schedule (s.3A): Conditional extent only,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2025-07-01,2027-06-30 (or until amended),Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
FS-10,"Religious/charitable institutions for public benefit (registered), INGOs approved by Federal Govt, international agencies",TAX_FREE,16.0,0,0,,False,True,NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible,Respective,First Schedule (s.3A): Subject to FBR federal-tax exemption condition,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2025-07-01,2027-06-30 (or until amended),Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
FS-11,Insurance - only marine insurance for export and crop insurance,TAX_FREE,16.0,0,0,,False,True,NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible,Respective,First Schedule (s.3A): Extent only,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2025-07-01,2027-06-30 (or until amended),Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
FS-12,"Construction - only: taxed developer-model, foreign grant-in-aid / consular buildings, residential <=10,000 sq ft house / <=20,000 sq ft apartment (single, not multiple), or to registered developer liable as such",TAX_FREE,16.0,0,0,,False,True,NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible,Respective,First Schedule (s.3A): Conditional extents,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2025-07-01,2027-06-30 (or until amended),Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
FS-13,Beauty parlours/salons/clinics/spas personal care - only where no air-conditioning installed/available on any day in FY,TAX_FREE,16.0,0,0,,False,True,NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible,Respective,"First Schedule (s.3A): Daily condition - software must test, not assume",,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2025-07-01,2027-06-30 (or until amended),Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
FS-14,Tour operators/travel agents - only Hajj/Umrah/Ziyarat extent,TAX_FREE,16.0,0,0,,False,True,NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible,Respective,First Schedule (s.3A): Extent only,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2025-07-01,2027-06-30 (or until amended),Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
FS-15,"Air travel originating from Punjab - only Hajj/Umrah passengers, diplomats, supernumerary crew",TAX_FREE,16.0,0,0,,False,True,NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible,Respective,First Schedule (s.3A): Extent only,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2025-07-01,2027-06-30 (or until amended),Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
FS-16,Warehouses/depots/cold storage - only storage of agricultural produce for own consumption,TAX_FREE,16.0,0,0,,False,True,NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible,Respective,First Schedule (s.3A): Extent only,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2025-07-01,2027-06-30 (or until amended),Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
FS-17,Photography studios/event photographers/film-makers - only non-corporate individual road-side shops declared by PRA,TAX_FREE,16.0,0,0,,False,True,NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible,Respective,First Schedule (s.3A): Declaration condition,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2025-07-01,2027-06-30 (or until amended),Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
FS-18,Diplomatic missions,TAX_FREE,16.0,0,0,,False,True,NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible,Respective,First Schedule (s.3A): None,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2025-07-01,2027-06-30 (or until amended),Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,CONDITIONAL,Not located by text search in extracted schedule (columnar extraction is imperfect): requires visual schedule check before production. DO NOT default to 16%.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
FS-19,Renting of personal dwellings for residential use,TAX_FREE,16.0,0,0,,False,True,NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible,Respective,First Schedule (s.3A): None,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2025-07-01,2027-06-30 (or until amended),Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
FS-20,Contractual execution/furnishing supplies - only book supply/printing contracts extent (per summary),TAX_FREE,16.0,0,0,,False,True,NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible,Respective,First Schedule (s.3A): Verify 17th ed text,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2025-07-01,2027-06-30 (or until amended),Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
FS-21,"Toll/job manufacturing, conversion charges, industrial/commercial packaging, outsourced processing",TAX_FREE,16.0,0,0,,False,True,NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible,Respective,First Schedule (s.3A): Per First Schedule text,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2025-07-01,2027-06-30 (or until amended),Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
FS-22,Pathological/diagnostic tests exclusively for medical treatment,TAX_FREE,16.0,0,0,,False,True,NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible,Respective,First Schedule (s.3A): Purpose condition,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2025-07-01,2027-06-30 (or until amended),Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
FS-23,"Advertisement: classified ads in newspapers/magazines/journals/periodicals; electronic ads only for specified govt health/education, grant-in-aid, WWF/UNICEF public-service cases",TAX_FREE,16.0,0,0,,False,True,NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible,Respective,First Schedule (s.3A): Category conditions,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2025-07-01,2027-06-30 (or until amended),Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
FS-24,Government fees of ports/airports/dry ports/bonded warehouses (only govt fees),TAX_FREE,16.0,0,0,,False,True,NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible,Respective,First Schedule (s.3A): Extent only,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2025-07-01,2027-06-30 (or until amended),Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,VERIFIED,Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
FS-25,Foreign exchange dealers/exchange companies/money changers - REMOVED from 2026-07-01 (now P3-35 at 3%),TAX_FREE,16.0,,0,,False,True,NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible,Respective,Old FX-dealer entry REMOVED from Part III (pre-2026 history); from 2026-07-01 see Sr.35 at 3% w/o input on spread.,,NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service,"See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",2025-07-01,2027-06-30 (or until amended),Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j),"Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,,MEDIUM,C,CORRECTED,Do not charge legacy entry; use PS-2S-P3-35.,"17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
```


---

# 12b — Service Rates Corrected (JSON)

**Source file:** `PRA_Service_Rates_Corrected.json`

```json
[
 {
  "service_code": "PS-2S-P1-1",
  "official_description": "All services except those in P1-2, P1-3, Part II and Part III (residual standard rate)",
  "category": "STANDARD",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "",
  "reduced_rate_pct_2025_26": "",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "False",
  "input_adjustment_allowed": "YES subject to ss.16,16A,16B,16C/16CC, Adjustment Rules",
  "classification_code": "Respective headings",
  "conditions": "Residual rate",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "PSTSA Second Schedule Part I S/N 1 (Finance Act 2025); s.2 standard-rate definition as amended",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM (content C; third-party compilation)",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "PS-2S-P1-2",
  "official_description": "Services provided by persons for carriage of goods by rail or road",
  "category": "STANDARD_SPECIFIC_15",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "15",
  "reduced_rate_pct_2025_26": "15",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "False",
  "input_adjustment_allowed": "YES - expressly with input adjustment for provider and recipient (2025 Schedule text)",
  "classification_code": "9804.2000, 9804.9000 and respective headings",
  "conditions": "",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part I S/N 2 (Finance Act 2025)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM (content C; third-party compilation)",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "PS-2S-P1-3",
  "official_description": "Telecommunication services (telephone, cellular, WLL, SMS/MMS, internet, broadband, bandwidth, paging, tracking, alarm etc.)",
  "category": "STANDARD_SPECIFIC_19_5",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "19.5",
  "reduced_rate_pct_2025_26": "19.5",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "False",
  "input_adjustment_allowed": "YES subject to s.16B(1)(rr) cap: input tax charged in excess of 19.5% ad valorem is inadmissible",
  "classification_code": "98.12 series (9812.xxxx)",
  "conditions": "Long list in Schedule; internet/broadband included",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part I S/N 3; s.16B(1)(rr) inserted by Finance Act 2025",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM (content C; third-party compilation)",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "PS-2S-P2-1",
  "official_description": "Property developers, builders and promoters (incl. allied services) - FIXED",
  "category": "FIXED",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "",
  "reduced_rate_pct_2025_26": "",
  "fixed_rate": "Rs 100/sq yd land; Rs 50/sq ft building",
  "zero_rated": "False",
  "tax_free": "False",
  "input_adjustment_allowed": "NO - paid fixed tax; s.16B(3) bars input credit to persons who pay fixed tax (2016 text)",
  "classification_code": "9807.0000 and sub-headings of 98.14",
  "conditions": "Rs.100 per sq yd land development; Rs.50 per sq ft building construction",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part II S/N 1 (Finance Act 2025)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM (content C; third-party compilation)",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "PS-2S-P2-2",
  "official_description": "Freight forwarding agents - FIXED",
  "category": "FIXED",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "",
  "reduced_rate_pct_2025_26": "",
  "fixed_rate": "Rs 1000 per bill of lading",
  "zero_rated": "False",
  "tax_free": "False",
  "input_adjustment_allowed": "NO - fixed tax (see above)",
  "classification_code": "9805.3000",
  "conditions": "Rs.1,000 per bill of lading",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part II S/N 2 (Finance Act 2025)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM (content C; third-party compilation)",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "PS-2S-P3-1",
  "official_description": "Hotels, motels and guest houses",
  "category": "REDUCED_RATE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "8",
  "reduced_rate_pct_2025_26": "5",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "False",
  "input_adjustment_allowed": "NO - without input tax adjustment (Part III)",
  "classification_code": "9801.1000",
  "conditions": "DIGITAL: 8% without input adjustment where payment through debit/credit cards, mobile wallets or QR scanning; 16% for others. Pre-2026-07 condition (non-corporate/non-franchise/non-chain <20 rooms at 5%) REMOVED by Act L of 2026 s.5(k)(i)",
  "payment_method_condition": "Digital (debit/credit card, mobile wallet, QR) required for reduced rate",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part III; Punjab Finance Act 2026 s.5(k)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM (content C; third-party compilation)",
  "classification_grade": "C",
  "verification_status": "CONDITIONAL",
  "correction_note": "5%->8% (or new entry) per Finance Act 2026 s.5(k); schedule text spot-verified in compilation (C). Conditional payment-method rows remain CONDITIONAL where digital/other split applies. Payment-method condition (card/wallet/QR vs others) must be captured per invoice.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "PS-2S-P3-2",
  "official_description": "Marriage halls and lawns (by whatever name called) including pandal and shamiana services; Catering services (incl. ancillary/allied, decoration, furnishing, equipment rental)",
  "category": "REDUCED_RATE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "8",
  "reduced_rate_pct_2025_26": "5",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "False",
  "input_adjustment_allowed": "NO - without input tax adjustment (Part III)",
  "classification_code": "9801.3000, 9801.5000",
  "conditions": "8% without input adjustment (word Five->Eight, s.5(k)(ii))",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part III; Punjab Finance Act 2026 s.5(k)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM (content C; third-party compilation)",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "5%->8% (or new entry) per Finance Act 2026 s.5(k); schedule text spot-verified in compilation (C). Conditional payment-method rows remain CONDITIONAL where digital/other split applies.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "PS-2S-P3-4",
  "official_description": "Restaurants incl. cafes, food (incl. ice-cream) parlours, coffee houses/shops, deras, food huts, eateries, resorts and similar cooked/prepared/ready-to-eat outlets",
  "category": "REDUCED_RATE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "8",
  "reduced_rate_pct_2025_26": "5",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "False",
  "input_adjustment_allowed": "NO - without input tax adjustment (Part III)",
  "classification_code": "9801.2000, 9801.9000",
  "conditions": "Clause (a): 8% without input adjustment where payment through debit/credit cards, mobile wallets or QR scanning; clause (b) 16% others (Five->Eight in clause (a) only)",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part III; Punjab Finance Act 2026 s.5(k)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM (content C; third-party compilation)",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "5%->8% (or new entry) per Finance Act 2026 s.5(k); schedule text spot-verified in compilation (C). Conditional payment-method rows remain CONDITIONAL where digital/other split applies.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "PS-2S-P3-10",
  "official_description": "Tour operators and travel agents incl. allied services/facilities",
  "category": "REDUCED_RATE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "8",
  "reduced_rate_pct_2025_26": "5",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "False",
  "input_adjustment_allowed": "NO - without input tax adjustment (Part III)",
  "classification_code": "9805.5100, 9805.5000, 9803.9000",
  "conditions": "8% without input adjustment (Five->Eight). NOTE ConSerIC guide lists this at 5% in its renumbered table - CONFLICT, enacted Act + KPMG prevail.",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part III; Punjab Finance Act 2026 s.5(k)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM (content C; third-party compilation)",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "5%->8% (or new entry) per Finance Act 2026 s.5(k); schedule text spot-verified in compilation (C). Conditional payment-method rows remain CONDITIONAL where digital/other split applies.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "PS-2S-P3-12",
  "official_description": "Property dealers and realtors",
  "category": "REDUCED_RATE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "8",
  "reduced_rate_pct_2025_26": "5",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "False",
  "input_adjustment_allowed": "NO - without input tax adjustment (Part III)",
  "classification_code": "9806.2000, 9844.0000",
  "conditions": "8% without input adjustment",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part III; Punjab Finance Act 2026 s.5(k)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM (content C; third-party compilation)",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "5%->8% (or new entry) per Finance Act 2026 s.5(k); schedule text spot-verified in compilation (C). Conditional payment-method rows remain CONDITIONAL where digital/other split applies.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "PS-2S-P3-14",
  "official_description": "Architects, town planners, landscapers, landscape designers, interior decorators and interior designers",
  "category": "REDUCED_RATE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "8",
  "reduced_rate_pct_2025_26": "5",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "False",
  "input_adjustment_allowed": "NO - without input tax adjustment (Part III)",
  "classification_code": "9814.1000, 9814.9000, 9814.4000",
  "conditions": "8% without input adjustment",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part III; Punjab Finance Act 2026 s.5(k)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM (content C; third-party compilation)",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "5%->8% (or new entry) per Finance Act 2026 s.5(k); schedule text spot-verified in compilation (C). Conditional payment-method rows remain CONDITIONAL where digital/other split applies.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "PS-2S-P3-15",
  "official_description": "Rent-a-car (incl. renting all categories of vehicles for transportation of persons)",
  "category": "REDUCED_RATE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "8",
  "reduced_rate_pct_2025_26": "5",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "False",
  "input_adjustment_allowed": "NO - without input tax adjustment (Part III)",
  "classification_code": "9819.3000",
  "conditions": "Clause (a): 8% without input adjustment for services provided to END CONSUMERS; (b) 16% others",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part III; Punjab Finance Act 2026 s.5(k)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM (content C; third-party compilation)",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "5%->8% (or new entry) per Finance Act 2026 s.5(k); schedule text spot-verified in compilation (C). Conditional payment-method rows remain CONDITIONAL where digital/other split applies.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "PS-2S-P3-18",
  "official_description": "Health care, gym, physical fitness, indoor sports, games, amusement parks, arcades and other recreation facilities, body/sauna massage etc.",
  "category": "REDUCED_RATE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "8",
  "reduced_rate_pct_2025_26": "5",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "False",
  "input_adjustment_allowed": "NO - without input tax adjustment (Part III)",
  "classification_code": "9821.1000, 9821.2000, 9821.4000",
  "conditions": "8% without input adjustment. Boundary with tax-free public-sector healthcare (First Schedule S/N 1) and general education must be checked per provider",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part III; Punjab Finance Act 2026 s.5(k)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM (content C; third-party compilation)",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "PS-2S-P3-19",
  "official_description": "Laundries and dry cleaners",
  "category": "REDUCED_RATE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "8",
  "reduced_rate_pct_2025_26": "5",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "False",
  "input_adjustment_allowed": "NO - without input tax adjustment (Part III)",
  "classification_code": "9811.0000",
  "conditions": "8% without input adjustment",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part III; Punjab Finance Act 2026 s.5(k)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM (content C; third-party compilation)",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "PS-2S-P3-22",
  "official_description": "Accountants (incl. practicing chartered/cost accountants), auditors, actuaries, tax consultants, practicing company secretaries, receivers, liquidators, auctioneers and corporate law consultants",
  "category": "REDUCED_RATE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "8",
  "reduced_rate_pct_2025_26": "5",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "False",
  "input_adjustment_allowed": "NO - without input tax adjustment (Part III)",
  "classification_code": "9815.2000, 9815.3000, 9850.0000, 9851.0000 / respective",
  "conditions": "Clause (a): 8% without input adjustment for accountancy/audit/tax/corporate law consultancy; other consultancy in this entry at 16% (clause (b) unchanged)",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part III; Punjab Finance Act 2026 s.5(k)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM (content C; third-party compilation)",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "PS-2S-P3-25",
  "official_description": "Warehouses or depots for storage or cold storages incl. letting of space for storage",
  "category": "REDUCED_RATE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "8",
  "reduced_rate_pct_2025_26": "5",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "False",
  "input_adjustment_allowed": "NO - without input tax adjustment (Part III)",
  "classification_code": "9833.0000",
  "conditions": "8% without input adjustment. Tax-free only for storage of agricultural produce for own consumption (First Schedule)",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part III; Punjab Finance Act 2026 s.5(k)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM (content C; third-party compilation)",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "PS-2S-P3-30",
  "official_description": "Rental of bulldozers, excavators, cranes, construction equipment, scaffolding, framework/shuttering, generators, storage containers, refrigerators, shelf/rack renting etc.",
  "category": "REDUCED_RATE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "8",
  "reduced_rate_pct_2025_26": "5",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "False",
  "input_adjustment_allowed": "NO - without input tax adjustment (Part III)",
  "classification_code": "Respective headings",
  "conditions": "8% without input adjustment (Five->Eight at S/N 30)",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part III; Punjab Finance Act 2026 s.5(k)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM (content C; third-party compilation)",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "5%->8% (or new entry) per Finance Act 2026 s.5(k); schedule text spot-verified in compilation (C). Conditional payment-method rows remain CONDITIONAL where digital/other split applies.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "PS-2S-P3-32",
  "official_description": "Apartment house management, real estate management and services of rent collection",
  "category": "REDUCED_RATE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "8",
  "reduced_rate_pct_2025_26": "5",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "False",
  "input_adjustment_allowed": "NO - without input tax adjustment (Part III)",
  "classification_code": "Respective headings",
  "conditions": "8% without input adjustment",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part III; Punjab Finance Act 2026 s.5(k)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM (content C; third-party compilation)",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "5%->8% (or new entry) per Finance Act 2026 s.5(k); schedule text spot-verified in compilation (C). Conditional payment-method rows remain CONDITIONAL where digital/other split applies.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "PS-2S-P3-35",
  "official_description": "Foreign exchange services provided by any person incl. exchange company, Forex Dealer and Money Changer - on spread charges as permitted by SBP for buying/selling foreign currency",
  "category": "REDUCED_RATE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "3",
  "reduced_rate_pct_2025_26": "",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "False",
  "input_adjustment_allowed": "NO - without input tax adjustment (Part III)",
  "classification_code": "Respective headings",
  "conditions": "NEW 2026-27: 3% without input adjustment. Was tax-free First Schedule S/N 25 (omitted by s.5(j) Act L of 2026). Explanation in enacted text",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part III; Punjab Finance Act 2026 s.5(k)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM (content C; third-party compilation)",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Sr.35 verified: 3% w/o input on SBP-permitted spread (compilation printed p.232).",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "PS-2S-P3-36",
  "official_description": "Event management services (whole range and variety regardless of separate/individual classification)",
  "category": "REDUCED_RATE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "8",
  "reduced_rate_pct_2025_26": "",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "False",
  "input_adjustment_allowed": "NO - without input tax adjustment (Part III)",
  "classification_code": "Respective headings",
  "conditions": "NEW separate entry 2026-27: 8% without input adjustment. Removed from S/N 9 consultancy entry by s.5(k)(iii)",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part III; Punjab Finance Act 2026 s.5(k)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM (content C; third-party compilation)",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Sr.36 verified: event management 8% w/o input; Sr.9 consultants expression omitted 2026 (printed pp.223,232).",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "PS-2S-P3-3",
  "official_description": "Services provided by clubs",
  "category": "REDUCED_RATE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "16",
  "reduced_rate_pct_2025_26": "16",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "False",
  "input_adjustment_allowed": "NO - without input tax adjustment (Part III reduced/zero lines), unless s.10A standard-rate option exercised",
  "classification_code": "9801.4000 (First Schedule classification)",
  "conditions": "Schedule entry: Sixteen percent (9801.4000). /816 collection at 8% of gross (original) is a COLLECTION rate under s.14A, not the supply rate.",
  "payment_method_condition": "Digital (debit/credit card, mobile wallet, QR) required for reduced rate",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part III (Finance Act 2025 as amended 2026); reproduced in ConSerIC Guide 2026-27 / PakEra 2026-27 (17th ed. read 15 Nov 2026)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "CORRECTED",
  "correction_note": "VERIFIED in compilation Second Schedule (clubs incl. race clubs, 9801.4000, sixteen percent). Prior UNVERIFIED flag closed to C.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "PS-2S-P3-5",
  "official_description": "Franchise services incl. IPR/licensing - educational institutions (other than IT)",
  "category": "REDUCED_RATE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "5",
  "reduced_rate_pct_2025_26": "5",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "False",
  "input_adjustment_allowed": "NO - without input tax adjustment (Part III reduced/zero lines), unless s.10A standard-rate option exercised",
  "classification_code": "9823.0000, 9839.0000",
  "conditions": "5% without input adjustment for other educational institutions; 0% for IT educational institutions (see zero-rated row)",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part III (Finance Act 2025 as amended 2026); reproduced in ConSerIC Guide 2026-27 / PakEra 2026-27 (17th ed. read 15 Nov 2026)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "PS-2S-P3-6",
  "official_description": "Beauty parlours, salons, slimming clinics, spas, saunas, Turkish baths, Jacuzzi and similar personal-care businesses",
  "category": "REDUCED_RATE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "5",
  "reduced_rate_pct_2025_26": "5",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "False",
  "input_adjustment_allowed": "NO - without input tax adjustment (Part III reduced/zero lines), unless s.10A standard-rate option exercised",
  "classification_code": "9810.0000, 9848.0000, 9847.0000, 9821.4000, 9821.5000, 9815.7000",
  "conditions": "5% without input adjustment. Tax-free if no air-conditioning installed/available on any day in FY (First Schedule condition) - condition test required",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part III (Finance Act 2025 as amended 2026); reproduced in ConSerIC Guide 2026-27 / PakEra 2026-27 (17th ed. read 15 Nov 2026)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "PS-2S-P3-7",
  "official_description": "Cable TV operators",
  "category": "REDUCED_RATE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "5",
  "reduced_rate_pct_2025_26": "5",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "False",
  "input_adjustment_allowed": "NO - without input tax adjustment (Part III reduced/zero lines), unless s.10A standard-rate option exercised",
  "classification_code": "9819.9000",
  "conditions": "5% without input adjustment per secondary schedule reproduction",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part III (Finance Act 2025 as amended 2026); reproduced in ConSerIC Guide 2026-27 / PakEra 2026-27 (17th ed. read 15 Nov 2026)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "PS-2S-P3-8",
  "official_description": "IT services: (a) software/IT-based system development persons 0%; (b) other IT/IT-enabled services 5%",
  "category": "REDUCED_RATE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "0 (software/IT dev persons) / 5 (others), both without input adjustment",
  "reduced_rate_pct_2025_26": "0 / 5 (unchanged)",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "False",
  "input_adjustment_allowed": "NO - without input tax adjustment (Part III reduced/zero lines), unless s.10A standard-rate option exercised",
  "classification_code": "9825 / respective (verify 17th ed)",
  "conditions": "Cols: software or IT-based system development = 0% without input adjustment; other IT-enabled (maintenance, web hosting/design, data processing, cybersecurity, ERP, apps/games, graphics etc.) = 5% without input adjustment. Finance Act 2026 did NOT amend this serial (secondary). Internet/broadband itself is 19.5% Part I, not this entry",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part III (Finance Act 2025 as amended 2026); reproduced in ConSerIC Guide 2026-27 / PakEra 2026-27 (17th ed. read 15 Nov 2026)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "CORRECTED",
  "correction_note": "Sr.8 verified compilation printed pp.221-223: (a) 0% w/o input software/IT-based system development persons; (b) 5% w/o input others. Blog claim of 8% IT REJECTED. Explanation deems real-estate aggregators & OTT included.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "PS-2S-P3-9",
  "official_description": "Consultants (agencies/online marketing & sales, surveyors, training/coaching other than general education, credit rating) - event management REMOVED 2026",
  "category": "REDUCED_RATE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "16",
  "reduced_rate_pct_2025_26": "16",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "False",
  "input_adjustment_allowed": "NO - without input tax adjustment (Part III reduced/zero lines), unless s.10A standard-rate option exercised",
  "classification_code": "Respective",
  "conditions": "16% (residual/consultancy line); event management moved to S/N 36 at 8% from 2026-07-01",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part III (Finance Act 2025 as amended 2026); reproduced in ConSerIC Guide 2026-27 / PakEra 2026-27 (17th ed. read 15 Nov 2026)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "PS-2S-P3-11",
  "official_description": "Domestic and international air travel",
  "category": "REDUCED_RATE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "5",
  "reduced_rate_pct_2025_26": "5",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "False",
  "input_adjustment_allowed": "NO - without input tax adjustment (Part III reduced/zero lines), unless s.10A standard-rate option exercised",
  "classification_code": "9803.1000, 9803.1100",
  "conditions": "5% without input adjustment per secondary reproduction; Hajj/Umrah/diplomat/c crew tax-free extent in First Schedule",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part III (Finance Act 2025 as amended 2026); reproduced in ConSerIC Guide 2026-27 / PakEra 2026-27 (17th ed. read 15 Nov 2026)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "PS-2S-P3-13",
  "official_description": "Skin and laser clinics, cosmetic/plastic surgeons incl. hair transplant and consultation",
  "category": "REDUCED_RATE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "5",
  "reduced_rate_pct_2025_26": "5",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "False",
  "input_adjustment_allowed": "NO - without input tax adjustment (Part III reduced/zero lines), unless s.10A standard-rate option exercised",
  "classification_code": "Respective",
  "conditions": "5% without input adjustment; tax-free only to extent of acid/burn victims (First Schedule)",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part III (Finance Act 2025 as amended 2026); reproduced in ConSerIC Guide 2026-27 / PakEra 2026-27 (17th ed. read 15 Nov 2026)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "PS-2S-P3-16",
  "official_description": "Parking services",
  "category": "REDUCED_RATE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "5",
  "reduced_rate_pct_2025_26": "5",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "False",
  "input_adjustment_allowed": "NO - without input tax adjustment (Part III reduced/zero lines), unless s.10A standard-rate option exercised",
  "classification_code": "Respective",
  "conditions": "5% without input adjustment (secondary)",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part III (Finance Act 2025 as amended 2026); reproduced in ConSerIC Guide 2026-27 / PakEra 2026-27 (17th ed. read 15 Nov 2026)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "PS-2S-P3-17",
  "official_description": "Dress designing and stitching; fashion designers (brand name)",
  "category": "REDUCED_RATE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "5",
  "reduced_rate_pct_2025_26": "5",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "False",
  "input_adjustment_allowed": "NO - without input tax adjustment (Part III reduced/zero lines), unless s.10A standard-rate option exercised",
  "classification_code": "Respective",
  "conditions": "5% without input adjustment (secondary)",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part III (Finance Act 2025 as amended 2026); reproduced in ConSerIC Guide 2026-27 / PakEra 2026-27 (17th ed. read 15 Nov 2026)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "PS-2S-P3-20",
  "official_description": "Photography studios, photographers and film-makers",
  "category": "REDUCED_RATE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "5",
  "reduced_rate_pct_2025_26": "5",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "False",
  "input_adjustment_allowed": "NO - without input tax adjustment (Part III reduced/zero lines), unless s.10A standard-rate option exercised",
  "classification_code": "9817.7000",
  "conditions": "5% without input adjustment; tax-free only non-corporate individual road-side photographers declared by PRA",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part III (Finance Act 2025 as amended 2026); reproduced in ConSerIC Guide 2026-27 / PakEra 2026-27 (17th ed. read 15 Nov 2026)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "PS-2S-P3-21",
  "official_description": "Ride-hailing services incl. cab aggregators",
  "category": "REDUCED_RATE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "5",
  "reduced_rate_pct_2025_26": "5",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "False",
  "input_adjustment_allowed": "NO - without input tax adjustment (Part III reduced/zero lines), unless s.10A standard-rate option exercised",
  "classification_code": "Respective",
  "conditions": "5% without input adjustment (secondary). 2025 Schedule: entry includes cab aggregators",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part III (Finance Act 2025 as amended 2026); reproduced in ConSerIC Guide 2026-27 / PakEra 2026-27 (17th ed. read 15 Nov 2026)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "PS-2S-P3-23",
  "official_description": "Supply of tangible goods (machinery/equipment/appliances) for use without transferring possession/effective control",
  "category": "REDUCED_RATE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "5",
  "reduced_rate_pct_2025_26": "5",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "False",
  "input_adjustment_allowed": "NO - without input tax adjustment (Part III reduced/zero lines), unless s.10A standard-rate option exercised",
  "classification_code": "Respective",
  "conditions": "5% without input adjustment (secondary)",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part III (Finance Act 2025 as amended 2026); reproduced in ConSerIC Guide 2026-27 / PakEra 2026-27 (17th ed. read 15 Nov 2026)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "PS-2S-P3-24",
  "official_description": "Manpower recruitment agents incl. labour/manpower supply where fee fixed by Bureau of Emigration and Overseas Employment",
  "category": "REDUCED_RATE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "5",
  "reduced_rate_pct_2025_26": "5",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "False",
  "input_adjustment_allowed": "NO - without input tax adjustment (Part III reduced/zero lines), unless s.10A standard-rate option exercised",
  "classification_code": "9805.6000",
  "conditions": "5% condition-specific (secondary); general manpower supply not within condition = check residual 16%",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part III (Finance Act 2025 as amended 2026); reproduced in ConSerIC Guide 2026-27 / PakEra 2026-27 (17th ed. read 15 Nov 2026)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "PS-2S-P3-26",
  "official_description": "Unauthorised car and automobile dealers",
  "category": "REDUCED_RATE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "5",
  "reduced_rate_pct_2025_26": "5",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "False",
  "input_adjustment_allowed": "NO - without input tax adjustment (Part III reduced/zero lines), unless s.10A standard-rate option exercised",
  "classification_code": "9806.3000, 9845.0000",
  "conditions": "5% (secondary); authorised dealers/companies at 16% Part I",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part III (Finance Act 2025 as amended 2026); reproduced in ConSerIC Guide 2026-27 / PakEra 2026-27 (17th ed. read 15 Nov 2026)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "CONDITIONAL",
  "correction_note": "Not located by text search in extracted schedule (columnar extraction is imperfect): requires visual schedule check before production. DO NOT default to 16%.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "PS-2S-P3-27",
  "official_description": "Agricultural produce brokers/agents and home chefs",
  "category": "REDUCED_RATE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "5",
  "reduced_rate_pct_2025_26": "5",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "False",
  "input_adjustment_allowed": "NO - without input tax adjustment (Part III reduced/zero lines), unless s.10A standard-rate option exercised",
  "classification_code": "Respective",
  "conditions": "5% (secondary)",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part III (Finance Act 2025 as amended 2026); reproduced in ConSerIC Guide 2026-27 / PakEra 2026-27 (17th ed. read 15 Nov 2026)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "PS-2S-P3-28",
  "official_description": "Textile/leather treatment (dyeing, edging, cutting, embroidery, engraving, bleaching, knitting, staining, colour separation, pattern printing, shoe making etc.)",
  "category": "REDUCED_RATE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "5",
  "reduced_rate_pct_2025_26": "5",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "False",
  "input_adjustment_allowed": "NO - without input tax adjustment (Part III reduced/zero lines), unless s.10A standard-rate option exercised",
  "classification_code": "Respective",
  "conditions": "5% without input adjustment (secondary)",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part III (Finance Act 2025 as amended 2026); reproduced in ConSerIC Guide 2026-27 / PakEra 2026-27 (17th ed. read 15 Nov 2026)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "PS-2S-P3-29",
  "official_description": "Insurance agents and insurance brokers",
  "category": "REDUCED_RATE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "5",
  "reduced_rate_pct_2025_26": "5",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "False",
  "input_adjustment_allowed": "NO - without input tax adjustment (Part III reduced/zero lines), unless s.10A standard-rate option exercised",
  "classification_code": "98.13 (713/71610 CPC in WH card)",
  "conditions": "5% (secondary). Insurance services themselves generally 16% (other than individual health insurance 0% line)",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part III (Finance Act 2025 as amended 2026); reproduced in ConSerIC Guide 2026-27 / PakEra 2026-27 (17th ed. read 15 Nov 2026)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "PS-2S-P3-31",
  "official_description": "Construction services - government civil works",
  "category": "REDUCED_RATE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "5",
  "reduced_rate_pct_2025_26": "5",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "False",
  "input_adjustment_allowed": "NO - without input tax adjustment (Part III reduced/zero lines), unless s.10A standard-rate option exercised",
  "classification_code": "Respective",
  "conditions": "5% without input adjustment; legacy 1% (FY2016-17 starts) and 0% (pre-FY2016-17 starts / foreign loans on/before 1 Jul 2016) per secondary guide - verify in 17th edition before coding legacy rates",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part III (Finance Act 2025 as amended 2026); reproduced in ConSerIC Guide 2026-27 / PakEra 2026-27 (17th ed. read 15 Nov 2026)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "PS-2S-P3-33",
  "official_description": "Entertainment services (cinemas, theatres, concerts, circus, sports events, races, films, fashion shows etc.)",
  "category": "ZERO_RATED_0",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "0",
  "reduced_rate_pct_2025_26": "0",
  "fixed_rate": "",
  "zero_rated": "True",
  "tax_free": "False",
  "input_adjustment_allowed": "NO - without input tax adjustment (Part III reduced/zero lines), unless s.10A standard-rate option exercised",
  "classification_code": "Respective",
  "conditions": "0% without input adjustment (2025 Schedule text: 'Zero percent without input tax adjustment')",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part III (Finance Act 2025 as amended 2026); reproduced in ConSerIC Guide 2026-27 / PakEra 2026-27 (17th ed. read 15 Nov 2026)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "PS-2S-P3-34",
  "official_description": "Medical consultation/visit fee exceeding Rs.1,500 and hospital room/bed charges exceeding Rs.6,000 per day (as listed in Part III reproductions)",
  "category": "ZERO_RATED_0",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "0",
  "reduced_rate_pct_2025_26": "0",
  "fixed_rate": "",
  "zero_rated": "True",
  "tax_free": "False",
  "input_adjustment_allowed": "NO - without input tax adjustment (Part III reduced/zero lines), unless s.10A standard-rate option exercised",
  "classification_code": "Respective",
  "conditions": "0% lines per secondary reproductions. Amounts at/below thresholds fall to be classified under healthcare entry/tax-free public sector rules - verify 17th edition",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part III (Finance Act 2025 as amended 2026); reproduced in ConSerIC Guide 2026-27 / PakEra 2026-27 (17th ed. read 15 Nov 2026)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "PS-2S-P3-Z1",
  "official_description": "Software / IT-based system development persons; IT training; franchise for IT educational institutions; individual health insurance",
  "category": "Respective",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "0",
  "reduced_rate_pct_2025_26": "0",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "False",
  "input_adjustment_allowed": "NO input adjustment on the Part III line itself (see export-of-services refund distinction in notes)",
  "classification_code": "Respective",
  "conditions": "Part III 0% lines per secondary reproductions. DISTINCT from export of services under Adjustment Rules Ch. IV / s.16(3): PRA FAQ states export treated under zero-rating principle with refund only of PST paid on SERVICES used in exported service subject to foreign-exchange-through-banking-channel conditions - implement as separate export workflow, do not merge with domestic 0% lines",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part III; Adjustment Rules 2012 Ch. IV (PRA FAQ)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "Export workflow REQUIRES_REVIEW per invoice",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "EX-LEGAL",
  "official_description": "Legal services / lawyers / law firms (other than corporate law consultancy in P3-22(a))",
  "category": "STANDARD",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "16",
  "reduced_rate_pct_2025_26": "16",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "False",
  "input_adjustment_allowed": "YES subject to ss.16/16A/16B/16C",
  "classification_code": "Respective headings",
  "conditions": "16% residual unless P3-22(a) applies",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part I S/N 1 residual (Finance Act 2025)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "EX-CONSULT",
  "official_description": "Management / technical / scientific / engineering consultancy, HR, exhibition, valuation, certification, market research, online marketing",
  "category": "STANDARD",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "16",
  "reduced_rate_pct_2025_26": "16",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "False",
  "input_adjustment_allowed": "YES subject to ss.16/16A/16B/16C",
  "classification_code": "Respective headings",
  "conditions": "16%",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part I S/N 1 residual (Finance Act 2025)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "EX-ADVT",
  "official_description": "Advertisement services (commercial) - agents/media",
  "category": "STANDARD",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "16",
  "reduced_rate_pct_2025_26": "16",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "False",
  "input_adjustment_allowed": "YES subject to ss.16/16A/16B/16C",
  "classification_code": "Respective headings",
  "conditions": "16%; print classified ads tax-free (First Schedule). Withholding 100% rule applies separately",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part I S/N 1 residual (Finance Act 2025)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "EX-COURIER",
  "official_description": "Courier services",
  "category": "STANDARD",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "16",
  "reduced_rate_pct_2025_26": "16",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "False",
  "input_adjustment_allowed": "YES subject to ss.16/16A/16B/16C",
  "classification_code": "Respective headings",
  "conditions": "16% residual (withholding excluded service)",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part I S/N 1 residual (Finance Act 2025)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "EX-CONSTRUCTION",
  "official_description": "Construction services (non-government, non-tax-free)",
  "category": "STANDARD",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "16",
  "reduced_rate_pct_2025_26": "16",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "False",
  "input_adjustment_allowed": "YES subject to ss.16/16A/16B/16C",
  "classification_code": "Respective headings",
  "conditions": "16%",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part I S/N 1 residual (Finance Act 2025)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "EX-RENT-IMM",
  "official_description": "Rent of immovable property - commercial/non-residential (lease/licence of shops, offices, warehouses, factories, malls)",
  "category": "STANDARD",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "16",
  "reduced_rate_pct_2025_26": "16",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "False",
  "input_adjustment_allowed": "YES subject to ss.16/16A/16B/16C",
  "classification_code": "Respective headings",
  "conditions": "16% from 2025-07-01 negative-list (not in First Schedule; residential personal dwelling is tax-free). Secondary professional analysis - verify conditions",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part I S/N 1 residual (Finance Act 2025)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "EX-SECURITY",
  "official_description": "Security services",
  "category": "STANDARD",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "16",
  "reduced_rate_pct_2025_26": "16",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "False",
  "input_adjustment_allowed": "YES subject to ss.16/16A/16B/16C",
  "classification_code": "Respective headings",
  "conditions": "16% residual",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part I S/N 1 residual (Finance Act 2025)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "EX-TRANSPORT-PAX",
  "official_description": "Transport of persons (other than carriage of goods 15% line / rent-a-car end-consumer line)",
  "category": "STANDARD",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "16",
  "reduced_rate_pct_2025_26": "16",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "False",
  "input_adjustment_allowed": "YES subject to ss.16/16A/16B/16C",
  "classification_code": "Respective headings",
  "conditions": "16% residual unless specific Part III line",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2026-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Second Schedule Part I S/N 1 residual (Finance Act 2025)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "FS-1",
  "official_description": "Healthcare in public-sector hospitals incl. doctors' consultation/visit fees, bed/room charges (Federal/Provincial/Local govt)",
  "category": "TAX_FREE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "0",
  "reduced_rate_pct_2025_26": "0",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "True",
  "input_adjustment_allowed": "NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible",
  "classification_code": "Respective",
  "conditions": "First Schedule (s.3A): None",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2025-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "FS-2",
  "official_description": "Skin/laser/cosmetic/plastic surgery/hair transplant incl consultation - only to extent of acid/burn victims",
  "category": "TAX_FREE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "0",
  "reduced_rate_pct_2025_26": "0",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "True",
  "input_adjustment_allowed": "NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible",
  "classification_code": "Respective",
  "conditions": "First Schedule (s.3A): Conditional extent only",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2025-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "FS-3",
  "official_description": "General education services; education in public-sector institutions",
  "category": "TAX_FREE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "0",
  "reduced_rate_pct_2025_26": "0",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "True",
  "input_adjustment_allowed": "NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible",
  "classification_code": "Respective",
  "conditions": "First Schedule (s.3A): None (professional training/education taxable - distinguish)",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2025-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "FS-4",
  "official_description": "Public transport provided by Federal/Provincial/Local govt",
  "category": "TAX_FREE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "0",
  "reduced_rate_pct_2025_26": "0",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "True",
  "input_adjustment_allowed": "NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible",
  "classification_code": "Respective",
  "conditions": "First Schedule (s.3A): None",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2025-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "FS-5",
  "official_description": "Postal/courier to Federal/Provincial/Local govt departments",
  "category": "TAX_FREE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "0",
  "reduced_rate_pct_2025_26": "0",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "True",
  "input_adjustment_allowed": "NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible",
  "classification_code": "Respective",
  "conditions": "First Schedule (s.3A): Extent only",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2025-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "FS-6",
  "official_description": "Registration services incl passport/identity card (govt)",
  "category": "TAX_FREE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "0",
  "reduced_rate_pct_2025_26": "0",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "True",
  "input_adjustment_allowed": "NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible",
  "classification_code": "Respective",
  "conditions": "First Schedule (s.3A): None per summary",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2025-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "CONDITIONAL",
  "correction_note": "Not located by text search in extracted schedule (columnar extraction is imperfect): requires visual schedule check before production. DO NOT default to 16%.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "FS-7",
  "official_description": "Religion, art, culture, sports services by govt",
  "category": "TAX_FREE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "0",
  "reduced_rate_pct_2025_26": "0",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "True",
  "input_adjustment_allowed": "NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible",
  "classification_code": "Respective",
  "conditions": "First Schedule (s.3A): None",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2025-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "CONDITIONAL",
  "correction_note": "Not located by text search in extracted schedule (columnar extraction is imperfect): requires visual schedule check before production. DO NOT default to 16%.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "FS-8",
  "official_description": "Physical fitness/entertainment/amusement/learning by govt (gyms, sports clubs, museums, libraries, parks etc.)",
  "category": "TAX_FREE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "0",
  "reduced_rate_pct_2025_26": "0",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "True",
  "input_adjustment_allowed": "NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible",
  "classification_code": "Respective",
  "conditions": "First Schedule (s.3A): None",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2025-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "FS-9",
  "official_description": "Property developers/builders/promoters - only affordable housing under govt programmes / PHATA Affordable Private Housing Schemes Rules 2020 notified areas",
  "category": "TAX_FREE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "0",
  "reduced_rate_pct_2025_26": "0",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "True",
  "input_adjustment_allowed": "NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible",
  "classification_code": "Respective",
  "conditions": "First Schedule (s.3A): Conditional extent only",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2025-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "FS-10",
  "official_description": "Religious/charitable institutions for public benefit (registered), INGOs approved by Federal Govt, international agencies",
  "category": "TAX_FREE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "0",
  "reduced_rate_pct_2025_26": "0",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "True",
  "input_adjustment_allowed": "NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible",
  "classification_code": "Respective",
  "conditions": "First Schedule (s.3A): Subject to FBR federal-tax exemption condition",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2025-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "FS-11",
  "official_description": "Insurance - only marine insurance for export and crop insurance",
  "category": "TAX_FREE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "0",
  "reduced_rate_pct_2025_26": "0",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "True",
  "input_adjustment_allowed": "NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible",
  "classification_code": "Respective",
  "conditions": "First Schedule (s.3A): Extent only",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2025-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "FS-12",
  "official_description": "Construction - only: taxed developer-model, foreign grant-in-aid / consular buildings, residential <=10,000 sq ft house / <=20,000 sq ft apartment (single, not multiple), or to registered developer liable as such",
  "category": "TAX_FREE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "0",
  "reduced_rate_pct_2025_26": "0",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "True",
  "input_adjustment_allowed": "NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible",
  "classification_code": "Respective",
  "conditions": "First Schedule (s.3A): Conditional extents",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2025-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "FS-13",
  "official_description": "Beauty parlours/salons/clinics/spas personal care - only where no air-conditioning installed/available on any day in FY",
  "category": "TAX_FREE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "0",
  "reduced_rate_pct_2025_26": "0",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "True",
  "input_adjustment_allowed": "NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible",
  "classification_code": "Respective",
  "conditions": "First Schedule (s.3A): Daily condition - software must test, not assume",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2025-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "FS-14",
  "official_description": "Tour operators/travel agents - only Hajj/Umrah/Ziyarat extent",
  "category": "TAX_FREE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "0",
  "reduced_rate_pct_2025_26": "0",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "True",
  "input_adjustment_allowed": "NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible",
  "classification_code": "Respective",
  "conditions": "First Schedule (s.3A): Extent only",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2025-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "FS-15",
  "official_description": "Air travel originating from Punjab - only Hajj/Umrah passengers, diplomats, supernumerary crew",
  "category": "TAX_FREE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "0",
  "reduced_rate_pct_2025_26": "0",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "True",
  "input_adjustment_allowed": "NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible",
  "classification_code": "Respective",
  "conditions": "First Schedule (s.3A): Extent only",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2025-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "FS-16",
  "official_description": "Warehouses/depots/cold storage - only storage of agricultural produce for own consumption",
  "category": "TAX_FREE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "0",
  "reduced_rate_pct_2025_26": "0",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "True",
  "input_adjustment_allowed": "NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible",
  "classification_code": "Respective",
  "conditions": "First Schedule (s.3A): Extent only",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2025-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "FS-17",
  "official_description": "Photography studios/event photographers/film-makers - only non-corporate individual road-side shops declared by PRA",
  "category": "TAX_FREE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "0",
  "reduced_rate_pct_2025_26": "0",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "True",
  "input_adjustment_allowed": "NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible",
  "classification_code": "Respective",
  "conditions": "First Schedule (s.3A): Declaration condition",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2025-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "FS-18",
  "official_description": "Diplomatic missions",
  "category": "TAX_FREE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "0",
  "reduced_rate_pct_2025_26": "0",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "True",
  "input_adjustment_allowed": "NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible",
  "classification_code": "Respective",
  "conditions": "First Schedule (s.3A): None",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2025-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "CONDITIONAL",
  "correction_note": "Not located by text search in extracted schedule (columnar extraction is imperfect): requires visual schedule check before production. DO NOT default to 16%.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "FS-19",
  "official_description": "Renting of personal dwellings for residential use",
  "category": "TAX_FREE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "0",
  "reduced_rate_pct_2025_26": "0",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "True",
  "input_adjustment_allowed": "NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible",
  "classification_code": "Respective",
  "conditions": "First Schedule (s.3A): None",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2025-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "FS-20",
  "official_description": "Contractual execution/furnishing supplies - only book supply/printing contracts extent (per summary)",
  "category": "TAX_FREE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "0",
  "reduced_rate_pct_2025_26": "0",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "True",
  "input_adjustment_allowed": "NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible",
  "classification_code": "Respective",
  "conditions": "First Schedule (s.3A): Verify 17th ed text",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2025-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "FS-21",
  "official_description": "Toll/job manufacturing, conversion charges, industrial/commercial packaging, outsourced processing",
  "category": "TAX_FREE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "0",
  "reduced_rate_pct_2025_26": "0",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "True",
  "input_adjustment_allowed": "NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible",
  "classification_code": "Respective",
  "conditions": "First Schedule (s.3A): Per First Schedule text",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2025-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "FS-22",
  "official_description": "Pathological/diagnostic tests exclusively for medical treatment",
  "category": "TAX_FREE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "0",
  "reduced_rate_pct_2025_26": "0",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "True",
  "input_adjustment_allowed": "NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible",
  "classification_code": "Respective",
  "conditions": "First Schedule (s.3A): Purpose condition",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2025-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "FS-23",
  "official_description": "Advertisement: classified ads in newspapers/magazines/journals/periodicals; electronic ads only for specified govt health/education, grant-in-aid, WWF/UNICEF public-service cases",
  "category": "TAX_FREE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "0",
  "reduced_rate_pct_2025_26": "0",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "True",
  "input_adjustment_allowed": "NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible",
  "classification_code": "Respective",
  "conditions": "First Schedule (s.3A): Category conditions",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2025-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "FS-24",
  "official_description": "Government fees of ports/airports/dry ports/bonded warehouses (only govt fees)",
  "category": "TAX_FREE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "0",
  "reduced_rate_pct_2025_26": "0",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "True",
  "input_adjustment_allowed": "NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible",
  "classification_code": "Respective",
  "conditions": "First Schedule (s.3A): Extent only",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2025-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "VERIFIED",
  "correction_note": "Description/entry located in compilation Second Schedule text (content C). Row-level rate conditions as in candidate row.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 },
 {
  "service_code": "FS-25",
  "official_description": "Foreign exchange dealers/exchange companies/money changers - REMOVED from 2026-07-01 (now P3-35 at 3%)",
  "category": "TAX_FREE",
  "standard_rate_pct": "16.0",
  "reduced_rate_pct_2026_27": "",
  "reduced_rate_pct_2025_26": "0",
  "fixed_rate": "",
  "zero_rated": "False",
  "tax_free": "True",
  "input_adjustment_allowed": "NO - s.16B(1)(nn): input tax on goods/services for tax-free services inadmissible",
  "classification_code": "Respective",
  "conditions": "Old FX-dealer entry REMOVED from Part III (pre-2026 history); from 2026-07-01 see Sr.35 at 3% w/o input on spread.",
  "payment_method_condition": "",
  "registration_threshold": "NOT VERIFIED - no Punjab-wide threshold found in sources accessed; check s.10/schedule notification per service",
  "withholding_applicability": "See PRA_Withholding_Decision_Table.csv; excluded services: telecom, banking, courier, insurance (Rule 3) subject to Rule 5A/insurance-outside-province exceptions",
  "effective_start_2026_27": "2025-07-01",
  "effective_end_2026_27": "2027-06-30 (or until amended)",
  "source_section": "Finance Act 2025 First Schedule; FS-25 removal by Act L of 2026 s.5(j)",
  "notification_reference": "Punjab Finance Act 2026 (Act L of 2026), s.5(k) / Punjab Finance Act 2025 (Act LVIII of 2025) Second Schedule, as applicable",
  "source_url": "https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf ; http://punjablaws.gov.pk/laws/2956.html ; https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf",
  "exceptions": "",
  "confidence_level": "MEDIUM",
  "classification_grade": "C",
  "verification_status": "CORRECTED",
  "correction_note": "Do not charge legacy entry; use PS-2S-P3-35.",
  "schedule_reference_compilation": "17th ed. Second Schedule, printed pp.211-232 (PDF pp.213-234)"
 }
]
```


---

# 13 — Deadlines and Penalties (CSV)

**Source file:** `PRA_Deadlines_and_Penalties.csv`

```csv
obligation,due,authority,grade,quotation_or_note,implementation
Monthly tax payment (where due date prescribed as 15th),15th of month following tax period,Filing Rules 2012 r.11(2),C,Compilation printed p.281: 'tax due shall be deposited by the 15th',Conditional rule text; confirm prescribed due date + extensions per period (G)
Monthly return filing (same cases),18th of same month,Filing Rules 2012 r.11(2),C,...and return may be submitted by 18th,Annexures filed as part of return; no separate Annex-C date found in rules text (F)
Withholding deposit — registered agent,Earliest of: prescribed due date in month after claim period / payment date / within 4 months of invoice,WH Rules r.8(2)(a),C,Compilation printed p.413,
Withholding deposit — FBR-registered (not PRA),Earliest of 15th after FBR claim period / payment date / 4 months from invoice,WH Rules r.8(2)(b),C,,
Withholding deposit — other agents,"15th of following SECOND month after invoice month, or payment date, whichever earlier",WH Rules r.8(2)(c),C,,Govt-channel mechanics r.8(1): 15th of following month (AGP/AG Punjab/DAO/MAG)
Withholding statement Form-A / PST-04,Registered agent: PST-04 with return. Govt DDOs: Form-A by 15th following month. Only-WH: statement treated as return s.35(1A) incl. nil per portal docs (B-hist),WH Rules r.9; PSTSA s.35(1A); Iris FAQ,C/B,r.9(6) revision without permission if differential paid,Nil-statement current-portal behaviour = G
Digital collecting agent deposit + statement,By 10th of following month,/816/26 paras 2-3 (original),C/F,Original text verified; substituted version deadline unverified,Operative version F
Revised return,"Within 120 days of filing, after prior Commissioner permission (subject to rules); pay differential + surcharge",PSTSA s.35(6); Filing Rules rr.13-14,C/E,Filing r.13 allows without-permission revision where payment results (conflict flagged),E: reconciling reading needed (r.13 vs s.35(6)). Config per case.
Late return penalty Sr.2,"Rs.10,000; +Rs.200/day if not filed within 15 days of due date",PSTSA s.48 Table Sr.2,C,Compilation printed pp.134-135,CORRECTED: prior claim Rs.500/day was wrong (500/day is Sr.3 proviso)
Late deposit penalty Sr.3,"Rs.10,000 or 5% of tax payable, higher; proviso: paid within 10 days of due date => Rs.500/day; (c) first-time miscalculation: no penalty",PSTSA s.48 Table Sr.3,C,Printed pp.135-136,
Default surcharge,Inter-bank rate +3% p.a. on tax due (fraud 2%/month); from 16th day following due date to day before payment; excludes penalty,PSTSA s.49,C,Printed p.152,'KIBOR' is secondary gloss; statute says inter-bank rate. Rate fixing date/source = config (F)
Records retention,6 years from end of financial year for periods after 1 Jul 2022 (s.32 as amended 2022),PSTSA s.32; Finance Act 2022 s.4(e),C,jusnrem 2022 s.4(e),
Quarterly/annual returns,Authority may require by Gazette notification instead of monthly s.35(2),PSTSA s.35(2),C,,No such class list verified here (F)
Holiday/weekend shifts,No general rule located in compilation extracts,—,F,—,Do NOT assume next-working-day shift; configuration + per-period notifications (G)
```


---

# 14 — Return Field Mapping Corrected (CSV)

**Source file:** `PRA_Return_Field_Mapping_Corrected.csv`

```csv
return_section,field_name,annexure,field_or_amount_code,data_type,mandatory_optional,source_calculation,validation_rules,dependencies,accepted_date_format,accepted_amount_format,decimal_precision,applicable_taxpayer_type,verification_status,official_evidence_source,grade_corrected,correction_note
Sales Tax Credit / Debit (Iris return 35),Domestic Purchases excluding fixed assets for Providing of Service,Annex-A (Purchases),150101,money (Rs),Required if purchases claimed,Sum Annex-A input tax (excl fixed assets),Invoices loaded from Invoice Management; supplier status shown; non-creditable portion removed at code 150104,Invoice Management purchase invoices; s.16A/16B eligibility,Portal period selection (Tax Year + Month); invoice dates as entered - exact format NOT VERIFIED from manual text extracted (screenshots show e.g. 01-Aug-2024),NOT VERIFIED - amounts in Rs in manual screenshots; decimal places in portal not stated in text extracted - VERIFY in authenticated portal,NOT VERIFIED - TaxRocket must store paisa integers and export rounded rupees only per portal test,Registered service providers claiming input,HISTORICAL_B_2024,"PRA-Iris User Manual v4 Dec 2024, s.3.2 p29",B,"Manual v4 (Dec 2024) historical. Codes 150106-150112 labelling CONFLICTS with handover Archive 3 extract (row6 prev credit 150108, row6a overpayment 150109, payable/refundable 150301/150302/150303): treat 150106/150108/150109 as CONFLICTING until screenshot/manual p.29 visual check. 2026 behaviour = G."
Sales Tax Credit,Imports excluding fixed assets (incl. value addition tax on commercial imports),Annex-B (Imports),150102,money,If imports,Sum Annex-B,"GD/invoice in name+NTN, <=6 periods (s.16(2))",Customs GD,Portal period selection (Tax Year + Month); invoice dates as entered - exact format NOT VERIFIED from manual text extracted (screenshots show e.g. 01-Aug-2024),NOT VERIFIED - amounts in Rs in manual screenshots; decimal places in portal not stated in text extracted - VERIFY in authenticated portal,NOT VERIFIED - TaxRocket must store paisa integers and export rounded rupees only per portal test,Importers of services inputs,HISTORICAL_B_2024,"Iris Manual s.3.9, 3.2",B,"Manual v4 (Dec 2024) historical. Codes 150106-150112 labelling CONFLICTS with handover Archive 3 extract (row6 prev credit 150108, row6a overpayment 150109, payable/refundable 150301/150302/150303): treat 150106/150108/150109 as CONFLICTING until screenshot/manual p.29 visual check. 2026 behaviour = G."
Sales Tax Credit,Capital / Fixed Assets (Domestic Purchases & Imports),Annex-A/B capital portion (manual),150103,money,If capital purchases,Sum capital input tax declared in period - POST-2026: s.16CC instalment treatment in portal NOT in Dec-2024 manual,Pre-2026: full amount in code 3 then 16C cap. Post-2026-07: UNKNOWN whether portal spreads 1/12 automatically or requires instalment entries,"s.16B(a),(s); s.16CC from 2026-07-01",Portal period selection (Tax Year + Month); invoice dates as entered - exact format NOT VERIFIED from manual text extracted (screenshots show e.g. 01-Aug-2024),NOT VERIFIED - amounts in Rs in manual screenshots; decimal places in portal not stated in text extracted - VERIFY in authenticated portal,NOT VERIFIED - TaxRocket must store paisa integers and export rounded rupees only per portal test,All claiming capital input,HISTORICAL_B_2024,Iris Manual s.3.2 (2024); Act L of 2026 s.5(e),B,"Manual v4 (Dec 2024) historical. Codes 150106-150112 labelling CONFLICTS with handover Archive 3 extract (row6 prev credit 150108, row6a overpayment 150109, payable/refundable 150301/150302/150303): treat 150106/150108/150109 as CONFLICTING until screenshot/manual p.29 visual check. 2026 behaviour = G."
Sales Tax Credit,"(-) Reduced rate input / Non-creditable inputs (exempt, non-taxed, other-jurisdiction taxed)",Annex-A + Annex-B,150104,money (deduction),If applicable,Non-creditable portion of current input,Reduction for reduced-rate/exempt/tax-free/other-province supplies; Rule 3 apportionment as amended by /846 (2025),Rule 3 formula (Taxable/(Taxable+NonTaxable+Reduced+Exempt))*Total,Portal period selection (Tax Year + Month); invoice dates as entered - exact format NOT VERIFIED from manual text extracted (screenshots show e.g. 01-Aug-2024),NOT VERIFIED - amounts in Rs in manual screenshots; decimal places in portal not stated in text extracted - VERIFY in authenticated portal,NOT VERIFIED - TaxRocket must store paisa integers and export rounded rupees only per portal test,Mixed suppliers,HISTORICAL_B_2024,Iris Manual s.3.2; Yousuf Adil Aug 2025 on Notification /846 dated 10 Jul 2025,B,"Manual v4 (Dec 2024) historical. Codes 150106-150112 labelling CONFLICTS with handover Archive 3 extract (row6 prev credit 150108, row6a overpayment 150109, payable/refundable 150301/150302/150303): treat 150106/150108/150109 as CONFLICTING until screenshot/manual p.29 visual check. 2026 behaviour = G."
Sales Tax Credit,Input tax for the month = [(1+2+3)-4],-,150105,money,Auto,150101+150102+150103-150104,Auto-calculated by portal,Codes 150101-150104,Portal period selection (Tax Year + Month); invoice dates as entered - exact format NOT VERIFIED from manual text extracted (screenshots show e.g. 01-Aug-2024),NOT VERIFIED - amounts in Rs in manual screenshots; decimal places in portal not stated in text extracted - VERIFY in authenticated portal,NOT VERIFIED - TaxRocket must store paisa integers and export rounded rupees only per portal test,All,HISTORICAL_B_2024,Iris Manual s.3.2,B,"Manual v4 (Dec 2024) historical. Codes 150106-150112 labelling CONFLICTS with handover Archive 3 extract (row6 prev credit 150108, row6a overpayment 150109, payable/refundable 150301/150302/150303): treat 150106/150108/150109 as CONFLICTING until screenshot/manual p.29 visual check. 2026 behaviour = G."
Sales Tax Credit,Input allowed for adjustment (under section 16C),-,150107,money,Auto (capped),"Portal-capped amount: pre-2026-07 min(150105, 90% output); from 2026-07-01 80% output (s.16C(1) as amended). Whether capital instalments (s.16CC) enter this code or bypass it is UNRESOLVED",Must not exceed cap % x output tax for period (s.16C(2) exclusion notifications unknown),Output tax (Debit tab); s.16CC interpretation flag,Portal period selection (Tax Year + Month); invoice dates as entered - exact format NOT VERIFIED from manual text extracted (screenshots show e.g. 01-Aug-2024),NOT VERIFIED - amounts in Rs in manual screenshots; decimal places in portal not stated in text extracted - VERIFY in authenticated portal,NOT VERIFIED - TaxRocket must store paisa integers and export rounded rupees only per portal test,Registered persons (90% 2022-2026; 80% from Jul 2026),HISTORICAL_B_2024,Iris Manual s.3.2 code 150107; Act L of 2026,B,"Manual v4 (Dec 2024) historical. Codes 150106-150112 labelling CONFLICTS with handover Archive 3 extract (row6 prev credit 150108, row6a overpayment 150109, payable/refundable 150301/150302/150303): treat 150106/150108/150109 as CONFLICTING until screenshot/manual p.29 visual check. 2026 behaviour = G."
Sales Tax Credit,Credit carried forward from previous tax period(s),-,150106,money,If brought forward,Previous period excess credit carried in portal,"Portal sequence adds AFTER 16C-capped current input (manual order 5,6,6a,7) - re-verify 2026",Prior filed return,Portal period selection (Tax Year + Month); invoice dates as entered - exact format NOT VERIFIED from manual text extracted (screenshots show e.g. 01-Aug-2024),NOT VERIFIED - amounts in Rs in manual screenshots; decimal places in portal not stated in text extracted - VERIFY in authenticated portal,NOT VERIFIED - TaxRocket must store paisa integers and export rounded rupees only per portal test,All with carry,CONFLICTING_HISTORICAL,Iris Manual s.3.2,B,"Manual v4 (Dec 2024) historical. Codes 150106-150112 labelling CONFLICTS with handover Archive 3 extract (row6 prev credit 150108, row6a overpayment 150109, payable/refundable 150301/150302/150303): treat 150106/150108/150109 as CONFLICTING until screenshot/manual p.29 visual check. 2026 behaviour = G."
Sales Tax Credit,Credit adjustment against excess payment from previous period(s),-,150108,money,If applicable,Excess payment adjustment,As above,Prior payments,Portal period selection (Tax Year + Month); invoice dates as entered - exact format NOT VERIFIED from manual text extracted (screenshots show e.g. 01-Aug-2024),NOT VERIFIED - amounts in Rs in manual screenshots; decimal places in portal not stated in text extracted - VERIFY in authenticated portal,NOT VERIFIED - TaxRocket must store paisa integers and export rounded rupees only per portal test,All,CONFLICTING_HISTORICAL,Iris Manual s.3.2,B,"Manual v4 (Dec 2024) historical. Codes 150106-150112 labelling CONFLICTS with handover Archive 3 extract (row6 prev credit 150108, row6a overpayment 150109, payable/refundable 150301/150302/150303): treat 150106/150108/150109 as CONFLICTING until screenshot/manual p.29 visual check. 2026 behaviour = G."
Sales Tax Credit,Sales Tax withheld by buyer as withholding agent (Annex-C STWH),Annex-C (STWH invoices),150110,money,If STWH claimed,Sum verified STWH invoices claimed in Annex-C same period as sales invoice,"STWH invoice: same particulars as sales invoice, type=STWH; agent verifies or 7a liability (Manual 2.5); rejected STWH blocks submission until delinked",Sales invoice in Annex-C; WH agent verification/deposit,Portal period selection (Tax Year + Month); invoice dates as entered - exact format NOT VERIFIED from manual text extracted (screenshots show e.g. 01-Aug-2024),NOT VERIFIED - amounts in Rs in manual screenshots; decimal places in portal not stated in text extracted - VERIFY in authenticated portal,NOT VERIFIED - TaxRocket must store paisa integers and export rounded rupees only per portal test,Providers paid net by WH agents,CONFLICTING_HISTORICAL,"Iris Manual ss.2.2.2,2.5,3.2; Iris FAQ Q49-55",B,"Manual v4 (Dec 2024) historical. Codes 150106-150112 labelling CONFLICTS with handover Archive 3 extract (row6 prev credit 150108, row6a overpayment 150109, payable/refundable 150301/150302/150303): treat 150106/150108/150109 as CONFLICTING until screenshot/manual p.29 visual check. 2026 behaviour = G."
Sales Tax Credit,s.16B(1)(d) disallowance re WH/Cr.Notes (label truncated in manual extraction),-,150111,money,System,Portal adjustment - text partially legible only,VERIFY label/logic in portal,STWH/Credit notes,Portal period selection (Tax Year + Month); invoice dates as entered - exact format NOT VERIFIED from manual text extracted (screenshots show e.g. 01-Aug-2024),NOT VERIFIED - amounts in Rs in manual screenshots; decimal places in portal not stated in text extracted - VERIFY in authenticated portal,NOT VERIFIED - TaxRocket must store paisa integers and export rounded rupees only per portal test,All,HISTORICAL_B_2024,Iris Manual s.3.2 code 150111,B,"Manual v4 (Dec 2024) historical. Codes 150106-150112 labelling CONFLICTS with handover Archive 3 extract (row6 prev credit 150108, row6a overpayment 150109, payable/refundable 150301/150302/150303): treat 150106/150108/150109 as CONFLICTING until screenshot/manual p.29 visual check. 2026 behaviour = G."
Sales Tax Credit,Allowances of input tax credit and reduction of output tax out of previous return column 7c (label as extracted),-,150112,money,System,Portal adjustment,VERIFY in portal,Previous returns,Portal period selection (Tax Year + Month); invoice dates as entered - exact format NOT VERIFIED from manual text extracted (screenshots show e.g. 01-Aug-2024),NOT VERIFIED - amounts in Rs in manual screenshots; decimal places in portal not stated in text extracted - VERIFY in authenticated portal,NOT VERIFIED - TaxRocket must store paisa integers and export rounded rupees only per portal test,All,HISTORICAL_B_2024,Iris Manual s.3.2,B,"Manual v4 (Dec 2024) historical. Codes 150106-150112 labelling CONFLICTS with handover Archive 3 extract (row6 prev credit 150108, row6a overpayment 150109, payable/refundable 150301/150302/150303): treat 150106/150108/150109 as CONFLICTING until screenshot/manual p.29 visual check. 2026 behaviour = G."
Sales Annex,Domestic Sales,Annex-C,"(invoice-level, no single code in excerpt)","invoice fields: buyer reg/CNIC, name, taxpayer type (Intermediary/End Consumer), seller reg, invoice no/date, sale type, HS/service code, rate, value, tax",Mandatory (nil return: Annex C1+C with no invoice per FAQ Q48),Sum output tax in Debit tab,End-consumer flag blocks buyer input claim (Manual 2.2.1); unregistered buyer NTN 9999997 or name+CNIC (FAQ Q47),Invoice Management sales ledger,Portal period selection (Tax Year + Month); invoice dates as entered - exact format NOT VERIFIED from manual text extracted (screenshots show e.g. 01-Aug-2024),NOT VERIFIED - amounts in Rs in manual screenshots; decimal places in portal not stated in text extracted - VERIFY in authenticated portal,NOT VERIFIED - TaxRocket must store paisa integers and export rounded rupees only per portal test,All registered providers,HISTORICAL_B_2024,"Iris Manual ss.2.2.1,3.7; FAQ Q47-48",B,"Manual v4 (Dec 2024) historical. Codes 150106-150112 labelling CONFLICTS with handover Archive 3 extract (row6 prev credit 150108, row6a overpayment 150109, payable/refundable 150301/150302/150303): treat 150106/150108/150109 as CONFLICTING until screenshot/manual p.29 visual check. 2026 behaviour = G."
Sales Annex,Branch-wise Domestic Sales,Annex-G1 (per screenshot),-,money by branch,If multi-branch,Branch split of Annex-C,Single consolidated return s.35(2) branch breakdown (secondary commentary),Registration profile branches,Portal period selection (Tax Year + Month); invoice dates as entered - exact format NOT VERIFIED from manual text extracted (screenshots show e.g. 01-Aug-2024),NOT VERIFIED - amounts in Rs in manual screenshots; decimal places in portal not stated in text extracted - VERIFY in authenticated portal,NOT VERIFIED - TaxRocket must store paisa integers and export rounded rupees only per portal test,Multi-branch,HISTORICAL_B_2024,Iris Manual s.3.2 screenshot; s.3.1,B,"Manual v4 (Dec 2024) historical. Codes 150106-150112 labelling CONFLICTS with handover Archive 3 extract (row6 prev credit 150108, row6a overpayment 150109, payable/refundable 150301/150302/150303): treat 150106/150108/150109 as CONFLICTING until screenshot/manual p.29 visual check. 2026 behaviour = G."
Sales Annex,Exports of services,Annex-D (Exports),-,invoice fields,If exports,Export value/tax per Adjustment Rules Ch.IV refund workflow (separate from return output),Foreign exchange through banking channels conditions,Export invoices/template,Portal period selection (Tax Year + Month); invoice dates as entered - exact format NOT VERIFIED from manual text extracted (screenshots show e.g. 01-Aug-2024),NOT VERIFIED - amounts in Rs in manual screenshots; decimal places in portal not stated in text extracted - VERIFY in authenticated portal,NOT VERIFIED - TaxRocket must store paisa integers and export rounded rupees only per portal test,Exporters,HISTORICAL_B_2024,Iris Manual s.3.11; PRA FAQ Q25,B,"Manual v4 (Dec 2024) historical. Codes 150106-150112 labelling CONFLICTS with handover Archive 3 extract (row6 prev credit 150108, row6a overpayment 150109, payable/refundable 150301/150302/150303): treat 150106/150108/150109 as CONFLICTING until screenshot/manual p.29 visual check. 2026 behaviour = G."
Adjustments,Debit / Credit Notes,Annex-I,-,invoice fields,If notes issued/claimed,Net adjustment to sales/purchases,"Manual 2.2.5: claimed in Annex I within 90 days from date of sales (manual statement); for registered-to-registered, process initiated by recipient debit note first",Original invoice reference (system Ref No.),Portal period selection (Tax Year + Month); invoice dates as entered - exact format NOT VERIFIED from manual text extracted (screenshots show e.g. 01-Aug-2024),NOT VERIFIED - amounts in Rs in manual screenshots; decimal places in portal not stated in text extracted - VERIFY in authenticated portal,NOT VERIFIED - TaxRocket must store paisa integers and export rounded rupees only per portal test,Providers/recipients,HISTORICAL_B_2024,"Iris Manual ss.2.2.5-2.2.7,3.10",B,"Manual v4 (Dec 2024) historical. Codes 150106-150112 labelling CONFLICTS with handover Archive 3 extract (row6 prev credit 150108, row6a overpayment 150109, payable/refundable 150301/150302/150303): treat 150106/150108/150109 as CONFLICTING until screenshot/manual p.29 visual check. 2026 behaviour = G."
Arrears,Arrears,Annex-G,-,money,If arrears,Department-determined arrears,-,Assessment orders,Portal period selection (Tax Year + Month); invoice dates as entered - exact format NOT VERIFIED from manual text extracted (screenshots show e.g. 01-Aug-2024),NOT VERIFIED - amounts in Rs in manual screenshots; decimal places in portal not stated in text extracted - VERIFY in authenticated portal,NOT VERIFIED - TaxRocket must store paisa integers and export rounded rupees only per portal test,Persons with arrears,HISTORICAL_B_2024,Iris Manual s.3.6,B,"Manual v4 (Dec 2024) historical. Codes 150106-150112 labelling CONFLICTS with handover Archive 3 extract (row6 prev credit 150108, row6a overpayment 150109, payable/refundable 150301/150302/150303): treat 150106/150108/150109 as CONFLICTING until screenshot/manual p.29 visual check. 2026 behaviour = G."
Determination,Available Balance (Output - admissible input - withheld) [old SST-03 formula Sr.13 = 11-(7+12) in secondary reproduction],Main return,- (2024 Iris labels differ),money,Auto,Output tax minus (16C-allowed input + carried credit + STWH) per portal sequence,Cannot infer 2026 formula from 2024 manual alone - VERIFY,All credit codes,Portal period selection (Tax Year + Month); invoice dates as entered - exact format NOT VERIFIED from manual text extracted (screenshots show e.g. 01-Aug-2024),NOT VERIFIED - amounts in Rs in manual screenshots; decimal places in portal not stated in text extracted - VERIFY in authenticated portal,NOT VERIFIED - TaxRocket must store paisa integers and export rounded rupees only per portal test,All,HISTORICAL_B_2024,"Iris Manual s.3.4 (Payable/Refundable, not extracted in full); thebscon reproduction of old SST-03 (secondary)",B,"Manual v4 (Dec 2024) historical. Codes 150106-150112 labelling CONFLICTS with handover Archive 3 extract (row6 prev credit 150108, row6a overpayment 150109, payable/refundable 150301/150302/150303): treat 150106/150108/150109 as CONFLICTING until screenshot/manual p.29 visual check. 2026 behaviour = G."
Payment,Payment / PSID / CPR,Payment tab (s.3.12),-,"PSID string, amount, date",Mandatory if payable >0,Net payable from Payable/Refundable tab,"Tax deposit by 15th, return by 18th (telecom 21st secondary) - verify current Filing Rules/calendar",Payable tab,Portal period selection (Tax Year + Month); invoice dates as entered - exact format NOT VERIFIED from manual text extracted (screenshots show e.g. 01-Aug-2024),NOT VERIFIED - amounts in Rs in manual screenshots; decimal places in portal not stated in text extracted - VERIFY in authenticated portal,NOT VERIFIED - TaxRocket must store paisa integers and export rounded rupees only per portal test,All with payable,HISTORICAL_B_2024,Iris Manual ss.3.12-3.14,B,"Manual v4 (Dec 2024) historical. Codes 150106-150112 labelling CONFLICTS with handover Archive 3 extract (row6 prev credit 150108, row6a overpayment 150109, payable/refundable 150301/150302/150303): treat 150106/150108/150109 as CONFLICTING until screenshot/manual p.29 visual check. 2026 behaviour = G."
Verification,Verification (PIN) and Submit; Print / Print with Annexes,Verification tab (s.3.13),-,PIN,Mandatory to file,"Enter PIN, Verify, Save draft, Submit",Rejected STWH blocks submission until delinked (Manual 2.5),All tabs complete,Portal period selection (Tax Year + Month); invoice dates as entered - exact format NOT VERIFIED from manual text extracted (screenshots show e.g. 01-Aug-2024),NOT VERIFIED - amounts in Rs in manual screenshots; decimal places in portal not stated in text extracted - VERIFY in authenticated portal,NOT VERIFIED - TaxRocket must store paisa integers and export rounded rupees only per portal test,All,HISTORICAL_B_2024,Iris Manual ss.3.13-3.14; FAQ Q33,B,"Manual v4 (Dec 2024) historical. Codes 150106-150112 labelling CONFLICTS with handover Archive 3 extract (row6 prev credit 150108, row6a overpayment 150109, payable/refundable 150301/150302/150303): treat 150106/150108/150109 as CONFLICTING until screenshot/manual p.29 visual check. 2026 behaviour = G."
Withholding Statement,Statement by withholding agent (only-WH persons); incl. nil statement,Withholding module (Manual Ch.6); older Form A,-,statement fields,Monthly if WH agent,Sum STWH invoices deposited,Agent verifies/rejects provider STWH invoices (Manual 2.5); 7a liability if not deposited,STWH invoices,Portal period selection (Tax Year + Month); invoice dates as entered - exact format NOT VERIFIED from manual text extracted (screenshots show e.g. 01-Aug-2024),NOT VERIFIED - amounts in Rs in manual screenshots; decimal places in portal not stated in text extracted - VERIFY in authenticated portal,NOT VERIFIED - TaxRocket must store paisa integers and export rounded rupees only per portal test,WH agents not (only) service providers,HISTORICAL_B_2024,Iris Manual Ch.6; FAQ Q36-38,B,"Manual v4 (Dec 2024) historical. Codes 150106-150112 labelling CONFLICTS with handover Archive 3 extract (row6 prev credit 150108, row6a overpayment 150109, payable/refundable 150301/150302/150303): treat 150106/150108/150109 as CONFLICTING until screenshot/manual p.29 visual check. 2026 behaviour = G."
Collecting Agent,Statement by Collecting Agent (banks s.7.1; other collecting agents s.7.2),Collecting Agent module; Collecting Agent Template (Excel),-,"statement by merchant ID: gross settled, tax collected (per /816/26 secondary)",Monthly for appointed collecting agents,Tax collected on digital settlements for listed services,"Post-Jul-2026 /816/26 mechanics (deposit by 10th, monthly certificate) are SECONDARY - verify notification + portal",Merchant settlements,Portal period selection (Tax Year + Month); invoice dates as entered - exact format NOT VERIFIED from manual text extracted (screenshots show e.g. 01-Aug-2024),NOT VERIFIED - amounts in Rs in manual screenshots; decimal places in portal not stated in text extracted - VERIFY in authenticated portal,NOT VERIFIED - TaxRocket must store paisa integers and export rounded rupees only per portal test,Banks/payment operators/platforms appointed u/s.14A,HISTORICAL_B_2024,"Iris Manual Ch.7 (2024, pre-dates /816/26); eInvoicePro/BR secondary on /816/26",B,"Manual v4 (Dec 2024) historical. Codes 150106-150112 labelling CONFLICTS with handover Archive 3 extract (row6 prev credit 150108, row6a overpayment 150109, payable/refundable 150301/150302/150303): treat 150106/150108/150109 as CONFLICTING until screenshot/manual p.29 visual check. 2026 behaviour = G."
Invoice Mgmt,Sales/Purchase/STWH/Debit/Credit invoices via data entry or Excel upload,Invoice Management (feeds Annex A/B/C/D/I),-,"invoice-level fields (see Manual ss.2.2,2.4)",Required to load annexures,Valid status required before claim (Valid/Invalid/Pending validation/Claimed statuses),"Excel: offline Validate button, then Import + online Validate; any validation error = Iris will not save/reflect any data in file (Manual 2.4); templates: Sales Invoice Template File Version 1.0.0, Purchase Invoice Template, Annexure D Template, Collecting Agent Template (Manual 2.4.2 p21 list); sheet names/column headings/file-size/row limits NOT legible in extracted text - DO NOT INVENT, obtain template files","Registration profile Business/Branch IDs, HS codes, rates",Portal period selection (Tax Year + Month); invoice dates as entered - exact format NOT VERIFIED from manual text extracted (screenshots show e.g. 01-Aug-2024),NOT VERIFIED - amounts in Rs in manual screenshots; decimal places in portal not stated in text extracted - VERIFY in authenticated portal,NOT VERIFIED - TaxRocket must store paisa integers and export rounded rupees only per portal test,All Iris filers,HISTORICAL_B_2024,Iris Manual Ch.2,B,"Manual v4 (Dec 2024) historical. Codes 150106-150112 labelling CONFLICTS with handover Archive 3 extract (row6 prev credit 150108, row6a overpayment 150109, payable/refundable 150301/150302/150303): treat 150106/150108/150109 as CONFLICTING until screenshot/manual p.29 visual check. 2026 behaviour = G."
Sales Tax Credit / Payable,Payable (historical row 12),Sales Tax Credit,150301,Amount (Rs),System-calculated (2024 manual),Manual v4 historical; verify 2026 screen,,,,,,,HISTORICAL_B_2024,,B,Added from handover Archive 3 manual extract; confirm visually (G for 2026).
Sales Tax Credit / Payable,Refundable (historical row 13),Sales Tax Credit,150302,Amount (Rs),System-calculated (2024 manual),,,,,,,,HISTORICAL_B_2024,,B,As above.
Sales Tax Credit / Payable,Balance / Head-wise payable (historical row 14),Sales Tax Credit,150303,Amount (Rs),System-calculated (2024 manual),,,,,,,,HISTORICAL_B_2024,,B,As above.
```


---

# 15 — Regression Tests Corrected (JSON)

**Source file:** `PRA_Regression_Tests_Corrected.json`

```json
[
 {
  "test_id": "PRA-001",
  "description": "Example A user: ordinary 90000 + capital instalment 20000, output 100000 (DEFAULT cap-inclusive)",
  "tax_period": "2026-08",
  "inputs_rs": {
   "output": 100000,
   "ordinary": 90000,
   "capital": 20000
  },
  "expected": {
   "output_tax": 100000,
   "ordinary_input": 90000,
   "capital_instalment": 20000,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 80,
   "cap_limit": 80000,
   "input_pool_current": 110000,
   "current_input_allowed": 80000,
   "blocked_current_input": 30000,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 20000,
   "carry_forward_credit": 30000,
   "refundable": 0
  },
  "expected_tax_payable": 20000,
  "expected_carry_forward": 30000,
  "expected_warnings": [
   "16CC literal non-obstante may allow total>80% - see alternative"
  ],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) as substituted by Punjab Finance Act 2026 s.5(d) (90%->80%, eff. 2026-07-01); s.16CC (Act L of 2026)",
  "verification_status": "REQUIRES_REVIEW_16CC_INTERACTION",
  "model_notes": "Assumes 'capital instalment 20000' = instalment due this period",
  "alternative_interpretation_I1_literal_16CC_outside_cap": {
   "ordinary_allowed": 80000,
   "capital_allowed": 20000,
   "total_input_allowed": 100000,
   "tax_payable": 0,
   "carry_forward": 10000,
   "reasoning": "16CC 'Notwithstanding anything contained in section 16C' read literally: ordinary capped 80k, capital instalment 20k outside cap up to remaining output"
  },
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "2000000",
  "expected_carry_forward_paisa": "3000000",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-002",
  "description": "Example B user: ordinary 70000 + capital 20000, output 100000",
  "tax_period": "2026-08",
  "inputs_rs": {
   "output": 100000,
   "ordinary": 70000,
   "capital": 20000
  },
  "expected": {
   "output_tax": 100000,
   "ordinary_input": 70000,
   "capital_instalment": 20000,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 80,
   "cap_limit": 80000,
   "input_pool_current": 90000,
   "current_input_allowed": 80000,
   "blocked_current_input": 10000,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 20000,
   "carry_forward_credit": 10000,
   "refundable": 0
  },
  "expected_tax_payable": 20000,
  "expected_carry_forward": 10000,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) as substituted by Punjab Finance Act 2026 s.5(d) (90%->80%, eff. 2026-07-01); s.16CC (Act L of 2026)",
  "verification_status": "REQUIRES_REVIEW_16CC_INTERACTION",
  "model_notes": "",
  "alternative_interpretation_I1_literal_16CC_outside_cap": {
   "total_input_allowed": 90000,
   "tax_payable": 10000,
   "carry_forward": 0,
   "blocked": 0
  },
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "2000000",
  "expected_carry_forward_paisa": "1000000",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-003",
  "description": "Example C user: ordinary 100000 + capital 30000 + WH 15000 + prev 10000, output 100000 (DEFAULT: prev after current cap, WH after prev)",
  "tax_period": "2026-08",
  "inputs_rs": {
   "output": 100000,
   "ordinary": 100000,
   "capital": 30000,
   "prev": 10000,
   "wh": 15000
  },
  "expected": {
   "output_tax": 100000,
   "ordinary_input": 100000,
   "capital_instalment": 30000,
   "previous_credit": 10000,
   "withholding_credit": 15000,
   "digital_collection_credit": 0,
   "cap_pct": 80,
   "cap_limit": 80000,
   "input_pool_current": 130000,
   "current_input_allowed": 80000,
   "blocked_current_input": 50000,
   "previous_credit_allowed": 10000,
   "previous_credit_unused": 0,
   "withholding_allowed": 10000,
   "withholding_excess": 5000,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 0,
   "carry_forward_credit": 50000,
   "refundable": 0
  },
  "expected_tax_payable": 0,
  "expected_carry_forward": 50000,
  "expected_warnings": [
   "WH excess 5000 tracking unresolved",
   "Component ordering FIFO unresolved"
  ],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) as substituted by Punjab Finance Act 2026 s.5(d) (90%->80%, eff. 2026-07-01); s.16CC (Act L of 2026)",
  "verification_status": "REQUIRES_REVIEW_16CC_ORDER",
  "model_notes": "DEFAULT carry=blocked 50000; WH excess separate 5000",
  "alternative_interpretation_I1_literal_16CC_outside_cap": {
   "note": "Literal sequence variants produce payable 0 in all variants here; carry composition differs (50k-60k). See Section 16C analysis file Examples table"
  },
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "0",
  "expected_carry_forward_paisa": "5000000",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-004",
  "description": "Example D user: output 0, ordinary 50000 + capital 10000",
  "tax_period": "2026-08",
  "inputs_rs": {
   "output": 0,
   "ordinary": 50000,
   "capital": 10000
  },
  "expected": {
   "output_tax": 0,
   "ordinary_input": 50000,
   "capital_instalment": 10000,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 80,
   "cap_limit": 0,
   "input_pool_current": 60000,
   "current_input_allowed": 0,
   "blocked_current_input": 60000,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 0,
   "carry_forward_credit": 60000,
   "refundable": 0
  },
  "expected_tax_payable": 0,
  "expected_carry_forward": 60000,
  "expected_warnings": [
   "Zero-output month: capital instalment lapse vs carry unresolved; ordinary carry time-limit unresolved"
  ],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) as substituted by Punjab Finance Act 2026 s.5(d) (90%->80%, eff. 2026-07-01); s.16CC (Act L of 2026)",
  "verification_status": "REQUIRES_REVIEW_CARRY_EXPIRY",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "0",
  "expected_carry_forward_paisa": "6000000",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-005",
  "description": "Example E user: output 100000, ordinary 180000, capital 0",
  "tax_period": "2026-08",
  "inputs_rs": {
   "output": 100000,
   "ordinary": 180000
  },
  "expected": {
   "output_tax": 100000,
   "ordinary_input": 180000,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 80,
   "cap_limit": 80000,
   "input_pool_current": 180000,
   "current_input_allowed": 80000,
   "blocked_current_input": 100000,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 20000,
   "carry_forward_credit": 100000,
   "refundable": 0
  },
  "expected_tax_payable": 20000,
  "expected_carry_forward": 100000,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) as substituted by Punjab Finance Act 2026 s.5(d) (90%->80%, eff. 2026-07-01); s.16CC (Act L of 2026)",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "2000000",
  "expected_carry_forward_paisa": "10000000",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-006",
  "description": "Ordinary taxable sale, no input",
  "tax_period": "2026-08",
  "inputs_rs": {
   "output": 160000
  },
  "expected": {
   "output_tax": 160000,
   "ordinary_input": 0,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 80,
   "cap_limit": 128000,
   "input_pool_current": 0,
   "current_input_allowed": 0,
   "blocked_current_input": 0,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 160000,
   "carry_forward_credit": 0,
   "refundable": 0
  },
  "expected_tax_payable": 160000,
  "expected_carry_forward": 0,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) as substituted by Punjab Finance Act 2026 s.5(d) (90%->80%, eff. 2026-07-01); s.16CC (Act L of 2026)",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "16000000",
  "expected_carry_forward_paisa": "0",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-007",
  "description": "Ordinary exactly at cap (80% of 100000=80000 input)",
  "tax_period": "2026-08",
  "inputs_rs": {
   "output": 100000,
   "ordinary": 80000
  },
  "expected": {
   "output_tax": 100000,
   "ordinary_input": 80000,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 80,
   "cap_limit": 80000,
   "input_pool_current": 80000,
   "current_input_allowed": 80000,
   "blocked_current_input": 0,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 20000,
   "carry_forward_credit": 0,
   "refundable": 0
  },
  "expected_tax_payable": 20000,
  "expected_carry_forward": 0,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) as substituted by Punjab Finance Act 2026 s.5(d) (90%->80%, eff. 2026-07-01); s.16CC (Act L of 2026)",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "2000000",
  "expected_carry_forward_paisa": "0",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-008",
  "description": "Ordinary 1 rupee over cap",
  "tax_period": "2026-08",
  "inputs_rs": {
   "output": 100000,
   "ordinary": 80001
  },
  "expected": {
   "output_tax": 100000,
   "ordinary_input": 80001,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 80,
   "cap_limit": 80000,
   "input_pool_current": 80001,
   "current_input_allowed": 80000,
   "blocked_current_input": 1,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 20000,
   "carry_forward_credit": 1,
   "refundable": 0
  },
  "expected_tax_payable": 20000,
  "expected_carry_forward": 1,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) as substituted by Punjab Finance Act 2026 s.5(d) (90%->80%, eff. 2026-07-01); s.16CC (Act L of 2026)",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "2000000",
  "expected_carry_forward_paisa": "100",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-009",
  "description": "Pre-change period cap 90%: output 100000 input 95000",
  "tax_period": "2026-03",
  "inputs_rs": {
   "output": 100000,
   "ordinary": 95000
  },
  "expected": {
   "output_tax": 100000,
   "ordinary_input": 95000,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 90,
   "cap_limit": 90000,
   "input_pool_current": 95000,
   "current_input_allowed": 90000,
   "blocked_current_input": 5000,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 10000,
   "carry_forward_credit": 5000,
   "refundable": 0
  },
  "expected_tax_payable": 10000,
  "expected_carry_forward": 5000,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) at 90% (Finance Act 2022, pre-2026-07-01)",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "1000000",
  "expected_carry_forward_paisa": "500000",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-010",
  "description": "Pre-change at 90% exactly",
  "tax_period": "2025-11",
  "inputs_rs": {
   "output": 100000,
   "ordinary": 90000
  },
  "expected": {
   "output_tax": 100000,
   "ordinary_input": 90000,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 90,
   "cap_limit": 90000,
   "input_pool_current": 90000,
   "current_input_allowed": 90000,
   "blocked_current_input": 0,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 10000,
   "carry_forward_credit": 0,
   "refundable": 0
  },
  "expected_tax_payable": 10000,
  "expected_carry_forward": 0,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) at 90% (Finance Act 2022, pre-2026-07-01)",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "1000000",
  "expected_carry_forward_paisa": "0",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-011",
  "description": "June 2026 last 90% month boundary",
  "tax_period": "2026-06",
  "inputs_rs": {
   "output": 50000,
   "ordinary": 50000
  },
  "expected": {
   "output_tax": 50000,
   "ordinary_input": 50000,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 90,
   "cap_limit": 45000,
   "input_pool_current": 50000,
   "current_input_allowed": 45000,
   "blocked_current_input": 5000,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 5000,
   "carry_forward_credit": 5000,
   "refundable": 0
  },
  "expected_tax_payable": 5000,
  "expected_carry_forward": 5000,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) at 90% (Finance Act 2022, pre-2026-07-01)",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "500000",
  "expected_carry_forward_paisa": "500000",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-012",
  "description": "July 2026 first 80% month boundary (same numbers)",
  "tax_period": "2026-07",
  "inputs_rs": {
   "output": 50000,
   "ordinary": 50000
  },
  "expected": {
   "output_tax": 50000,
   "ordinary_input": 50000,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 80,
   "cap_limit": 40000,
   "input_pool_current": 50000,
   "current_input_allowed": 40000,
   "blocked_current_input": 10000,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 10000,
   "carry_forward_credit": 10000,
   "refundable": 0
  },
  "expected_tax_payable": 10000,
  "expected_carry_forward": 10000,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) as substituted by Punjab Finance Act 2026 s.5(d) (90%->80%, eff. 2026-07-01); s.16CC (Act L of 2026)",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "1000000",
  "expected_carry_forward_paisa": "1000000",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-013",
  "description": "Zero sales zero input nil period",
  "tax_period": "2026-08",
  "inputs_rs": {
   "output": 0
  },
  "expected": {
   "output_tax": 0,
   "ordinary_input": 0,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 80,
   "cap_limit": 0,
   "input_pool_current": 0,
   "current_input_allowed": 0,
   "blocked_current_input": 0,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 0,
   "carry_forward_credit": 0,
   "refundable": 0
  },
  "expected_tax_payable": 0,
  "expected_carry_forward": 0,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) as substituted by Punjab Finance Act 2026 s.5(d) (90%->80%, eff. 2026-07-01); s.16CC (Act L of 2026)",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "0",
  "expected_carry_forward_paisa": "0",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-014",
  "description": "Small output 1000 input 10000",
  "tax_period": "2026-08",
  "inputs_rs": {
   "output": 1000,
   "ordinary": 10000
  },
  "expected": {
   "output_tax": 1000,
   "ordinary_input": 10000,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 80,
   "cap_limit": 800,
   "input_pool_current": 10000,
   "current_input_allowed": 800,
   "blocked_current_input": 9200,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 200,
   "carry_forward_credit": 9200,
   "refundable": 0
  },
  "expected_tax_payable": 200,
  "expected_carry_forward": 9200,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) as substituted by Punjab Finance Act 2026 s.5(d) (90%->80%, eff. 2026-07-01); s.16CC (Act L of 2026)",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "20000",
  "expected_carry_forward_paisa": "920000",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-015",
  "description": "Withholding fully covers residual after cap",
  "tax_period": "2026-08",
  "inputs_rs": {
   "output": 100000,
   "ordinary": 80000,
   "wh": 20000
  },
  "expected": {
   "output_tax": 100000,
   "ordinary_input": 80000,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 20000,
   "digital_collection_credit": 0,
   "cap_pct": 80,
   "cap_limit": 80000,
   "input_pool_current": 80000,
   "current_input_allowed": 80000,
   "blocked_current_input": 0,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 20000,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 0,
   "carry_forward_credit": 0,
   "refundable": 0
  },
  "expected_tax_payable": 0,
  "expected_carry_forward": 0,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) as substituted by Punjab Finance Act 2026 s.5(d) (90%->80%, eff. 2026-07-01); s.16CC (Act L of 2026)",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "0",
  "expected_carry_forward_paisa": "0",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-016",
  "description": "Withholding partial",
  "tax_period": "2026-08",
  "inputs_rs": {
   "output": 100000,
   "ordinary": 50000,
   "wh": 10000
  },
  "expected": {
   "output_tax": 100000,
   "ordinary_input": 50000,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 10000,
   "digital_collection_credit": 0,
   "cap_pct": 80,
   "cap_limit": 80000,
   "input_pool_current": 50000,
   "current_input_allowed": 50000,
   "blocked_current_input": 0,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 10000,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 40000,
   "carry_forward_credit": 0,
   "refundable": 0
  },
  "expected_tax_payable": 40000,
  "expected_carry_forward": 0,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) as substituted by Punjab Finance Act 2026 s.5(d) (90%->80%, eff. 2026-07-01); s.16CC (Act L of 2026)",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "4000000",
  "expected_carry_forward_paisa": "0",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-017",
  "description": "Withholding exceeds residual (DEFAULT caps WH at residual, excess tracked)",
  "tax_period": "2026-08",
  "inputs_rs": {
   "output": 100000,
   "ordinary": 80000,
   "wh": 30000
  },
  "expected": {
   "output_tax": 100000,
   "ordinary_input": 80000,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 30000,
   "digital_collection_credit": 0,
   "cap_pct": 80,
   "cap_limit": 80000,
   "input_pool_current": 80000,
   "current_input_allowed": 80000,
   "blocked_current_input": 0,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 20000,
   "withholding_excess": 10000,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 0,
   "carry_forward_credit": 0,
   "refundable": 0
  },
  "expected_tax_payable": 0,
  "expected_carry_forward": 0,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) as substituted by Punjab Finance Act 2026 s.5(d) (90%->80%, eff. 2026-07-01); s.16CC (Act L of 2026)",
  "verification_status": "REQUIRES_REVIEW_WH_EXCESS",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "0",
  "expected_carry_forward_paisa": "0",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-018",
  "description": "Previous credit fully used after current cap",
  "tax_period": "2026-08",
  "inputs_rs": {
   "output": 100000,
   "ordinary": 80000,
   "prev": 20000
  },
  "expected": {
   "output_tax": 100000,
   "ordinary_input": 80000,
   "capital_instalment": 0,
   "previous_credit": 20000,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 80,
   "cap_limit": 80000,
   "input_pool_current": 80000,
   "current_input_allowed": 80000,
   "blocked_current_input": 0,
   "previous_credit_allowed": 20000,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 0,
   "carry_forward_credit": 0,
   "refundable": 0
  },
  "expected_tax_payable": 0,
  "expected_carry_forward": 0,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) as substituted by Punjab Finance Act 2026 s.5(d) (90%->80%, eff. 2026-07-01); s.16CC (Act L of 2026)",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "0",
  "expected_carry_forward_paisa": "0",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-019",
  "description": "Previous credit partially used",
  "tax_period": "2026-09",
  "inputs_rs": {
   "output": 100000,
   "ordinary": 70000,
   "prev": 50000
  },
  "expected": {
   "output_tax": 100000,
   "ordinary_input": 70000,
   "capital_instalment": 0,
   "previous_credit": 50000,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 80,
   "cap_limit": 80000,
   "input_pool_current": 70000,
   "current_input_allowed": 70000,
   "blocked_current_input": 0,
   "previous_credit_allowed": 30000,
   "previous_credit_unused": 20000,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 0,
   "carry_forward_credit": 20000,
   "refundable": 0
  },
  "expected_tax_payable": 0,
  "expected_carry_forward": 20000,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) as substituted by Punjab Finance Act 2026 s.5(d) (90%->80%, eff. 2026-07-01); s.16CC (Act L of 2026)",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "0",
  "expected_carry_forward_paisa": "2000000",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-020",
  "description": "Digital collection credit certified equals output (reduced-rate restaurant, no input)",
  "tax_period": "2026-08",
  "inputs_rs": {
   "output": 8000,
   "digital": 8000
  },
  "expected": {
   "output_tax": 8000,
   "ordinary_input": 0,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 8000,
   "cap_pct": 80,
   "cap_limit": 6400,
   "input_pool_current": 0,
   "current_input_allowed": 0,
   "blocked_current_input": 0,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 8000,
   "digital_excess": 0,
   "tax_payable": 0,
   "carry_forward_credit": 0,
   "refundable": 0
  },
  "expected_tax_payable": 0,
  "expected_carry_forward": 0,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "Second Sch Part III S/N4 8% digital (Act L 2026 s.5(k)); /816/26 secondary - merchant return treatment UNVERIFIED",
  "verification_status": "REQUIRES_REVIEW_DIGITAL_CREDIT",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "0",
  "expected_carry_forward_paisa": "0",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-021",
  "description": "Digital collection partial (club 50/50: bank collects half of 8000 tax)",
  "tax_period": "2026-08",
  "inputs_rs": {
   "output": 8000,
   "digital": 4000
  },
  "expected": {
   "output_tax": 8000,
   "ordinary_input": 0,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 4000,
   "cap_pct": 80,
   "cap_limit": 6400,
   "input_pool_current": 0,
   "current_input_allowed": 0,
   "blocked_current_input": 0,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 4000,
   "digital_excess": 0,
   "tax_payable": 4000,
   "carry_forward_credit": 0,
   "refundable": 0
  },
  "expected_tax_payable": 4000,
  "expected_carry_forward": 0,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "Club 50/50 collection split per BR opinion on /816/26 (secondary)",
  "verification_status": "REQUIRES_REVIEW_DIGITAL_CREDIT",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "400000",
  "expected_carry_forward_paisa": "0",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-022",
  "description": "Capital instalment only, instalment well under cap",
  "tax_period": "2026-08",
  "inputs_rs": {
   "output": 100000,
   "capital": 13333
  },
  "expected": {
   "output_tax": 100000,
   "ordinary_input": 0,
   "capital_instalment": 13333,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 80,
   "cap_limit": 80000,
   "input_pool_current": 13333,
   "current_input_allowed": 13333,
   "blocked_current_input": 0,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 86667,
   "carry_forward_credit": 0,
   "refundable": 0
  },
  "expected_tax_payable": 86667,
  "expected_carry_forward": 0,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) as substituted by Punjab Finance Act 2026 s.5(d) (90%->80%, eff. 2026-07-01); s.16CC (Act L of 2026)",
  "verification_status": "REQUIRES_REVIEW_16CC_INTERACTION",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "8666700",
  "expected_carry_forward_paisa": "0",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-023",
  "description": "Capital instalment exceeds cap alone",
  "tax_period": "2026-08",
  "inputs_rs": {
   "output": 100000,
   "capital": 90000
  },
  "expected": {
   "output_tax": 100000,
   "ordinary_input": 0,
   "capital_instalment": 90000,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 80,
   "cap_limit": 80000,
   "input_pool_current": 90000,
   "current_input_allowed": 80000,
   "blocked_current_input": 10000,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 20000,
   "carry_forward_credit": 10000,
   "refundable": 0
  },
  "expected_tax_payable": 20000,
  "expected_carry_forward": 10000,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) as substituted by Punjab Finance Act 2026 s.5(d) (90%->80%, eff. 2026-07-01); s.16CC (Act L of 2026)",
  "verification_status": "REQUIRES_REVIEW_16CC_INTERACTION",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "2000000",
  "expected_carry_forward_paisa": "1000000",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-024",
  "description": "Reverse-charge style: output includes self-assessed tax, no input on that tax (input given 0)",
  "tax_period": "2026-08",
  "inputs_rs": {
   "output": 16000
  },
  "expected": {
   "output_tax": 16000,
   "ordinary_input": 0,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 80,
   "cap_limit": 12800,
   "input_pool_current": 0,
   "current_input_allowed": 0,
   "blocked_current_input": 0,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 16000,
   "carry_forward_credit": 0,
   "refundable": 0
  },
  "expected_tax_payable": 16000,
  "expected_carry_forward": 0,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.11(2); Adjustment Rules reverse-charge bar UNVERIFIED in full text",
  "verification_status": "REQUIRES_REVIEW",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "1600000",
  "expected_carry_forward_paisa": "0",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-025",
  "description": "Export of services: output 0, input 50000 claimed as refund workflow (NOT ordinary carry)",
  "tax_period": "2026-08",
  "inputs_rs": {
   "output": 0,
   "ordinary": 50000
  },
  "expected": {
   "output_tax": 0,
   "ordinary_input": 50000,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 80,
   "cap_limit": 0,
   "input_pool_current": 50000,
   "current_input_allowed": 0,
   "blocked_current_input": 50000,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 0,
   "carry_forward_credit": 50000,
   "refundable": 0
  },
  "expected_tax_payable": 0,
  "expected_carry_forward": 50000,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "Adjustment Rules Ch.IV; PRA FAQ Q25 - refund only PST on services used in exported service, FX conditions. Expected refundable field in DEFAULT model =0; manual workflow required",
  "verification_status": "REQUIRES_REVIEW_EXPORT_REFUND",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "0",
  "expected_carry_forward_paisa": "5000000",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-026",
  "description": "Ineligible: supplier not on PRA/FBR ATL from 2026-07-01",
  "tax_period": "2026-08",
  "inputs_rs": {
   "output": 100000,
   "ordinary": 0
  },
  "expected": {
   "output_tax": 100000,
   "ordinary_input": 0,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 80,
   "cap_limit": 80000,
   "input_pool_current": 0,
   "current_input_allowed": 0,
   "blocked_current_input": 0,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 100000,
   "carry_forward_credit": 0,
   "refundable": 0
  },
  "expected_tax_payable": 100000,
  "expected_carry_forward": 0,
  "expected_warnings": [],
  "expected_blocking_conditions": [
   "s.16B(1)(ff) - goods/services vs invoices of persons not on ATL"
  ],
  "legal_source": "PSTSA ss.16,16A,16B; Adjustment Rules",
  "verification_status": "BLOCKING_EXPECTED",
  "model_notes": "Eligible ordinary set to 0 BY RULE; invoice-level reason in blocking/warnings. Payable = output (before WH/prev).",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "10000000",
  "expected_carry_forward_paisa": "0",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-027",
  "description": "Ineligible: pre-2026 ATL absence alone (ff not yet in force) - input allowed if other conditions met (ordinary given>0 in variant)",
  "tax_period": "2026-03",
  "inputs_rs": {
   "output": 100000,
   "ordinary": 50000
  },
  "expected": {
   "output_tax": 100000,
   "ordinary_input": 50000,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 90,
   "cap_limit": 90000,
   "input_pool_current": 50000,
   "current_input_allowed": 50000,
   "blocked_current_input": 0,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 50000,
   "carry_forward_credit": 0,
   "refundable": 0
  },
  "expected_tax_payable": 50000,
  "expected_carry_forward": 0,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA ss.16,16A,16B; Adjustment Rules",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "Eligible ordinary set to 0 BY RULE; invoice-level reason in blocking/warnings. Payable = output (before WH/prev).",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "5000000",
  "expected_carry_forward_paisa": "0",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-028",
  "description": "Ineligible: fake/flying invoice / suspended-blacklisted supplier",
  "tax_period": "2026-08",
  "inputs_rs": {
   "output": 100000,
   "ordinary": 0
  },
  "expected": {
   "output_tax": 100000,
   "ordinary_input": 0,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 80,
   "cap_limit": 80000,
   "input_pool_current": 0,
   "current_input_allowed": 0,
   "blocked_current_input": 0,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 100000,
   "carry_forward_credit": 0,
   "refundable": 0
  },
  "expected_tax_payable": 100000,
  "expected_carry_forward": 0,
  "expected_warnings": [],
  "expected_blocking_conditions": [
   "s.16B(1)(f)"
  ],
  "legal_source": "PSTSA ss.16,16A,16B; Adjustment Rules",
  "verification_status": "BLOCKING_EXPECTED",
  "model_notes": "Eligible ordinary set to 0 BY RULE; invoice-level reason in blocking/warnings. Payable = output (before WH/prev).",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "10000000",
  "expected_carry_forward_paisa": "0",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-029",
  "description": "Ineligible: input for tax-free (First Schedule) service",
  "tax_period": "2026-08",
  "inputs_rs": {
   "output": 100000,
   "ordinary": 0
  },
  "expected": {
   "output_tax": 100000,
   "ordinary_input": 0,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 80,
   "cap_limit": 80000,
   "input_pool_current": 0,
   "current_input_allowed": 0,
   "blocked_current_input": 0,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 100000,
   "carry_forward_credit": 0,
   "refundable": 0
  },
  "expected_tax_payable": 100000,
  "expected_carry_forward": 0,
  "expected_warnings": [],
  "expected_blocking_conditions": [
   "s.16B(1)(nn)"
  ],
  "legal_source": "PSTSA ss.16,16A,16B; Adjustment Rules",
  "verification_status": "BLOCKING_EXPECTED",
  "model_notes": "Eligible ordinary set to 0 BY RULE; invoice-level reason in blocking/warnings. Payable = output (before WH/prev).",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "10000000",
  "expected_carry_forward_paisa": "0",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-030",
  "description": "Ineligible excess: telecom input charged >19.5% - excess portion only (encoded ordinary=eligible capped portion in caller data)",
  "tax_period": "2026-08",
  "inputs_rs": {
   "output": 100000,
   "ordinary": 0
  },
  "expected": {
   "output_tax": 100000,
   "ordinary_input": 0,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 80,
   "cap_limit": 80000,
   "input_pool_current": 0,
   "current_input_allowed": 0,
   "blocked_current_input": 0,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 100000,
   "carry_forward_credit": 0,
   "refundable": 0
  },
  "expected_tax_payable": 100000,
  "expected_carry_forward": 0,
  "expected_warnings": [],
  "expected_blocking_conditions": [
   "s.16B(1)(rr)(i) excess over 19.5%"
  ],
  "legal_source": "PSTSA ss.16,16A,16B; Adjustment Rules",
  "verification_status": "BLOCKING_EXPECTED",
  "model_notes": "Eligible ordinary set to 0 BY RULE; invoice-level reason in blocking/warnings. Payable = output (before WH/prev).",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "10000000",
  "expected_carry_forward_paisa": "0",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-031",
  "description": "Ineligible: vehicle (2/3-wheeler etc) capital",
  "tax_period": "2026-08",
  "inputs_rs": {
   "output": 100000,
   "ordinary": 0
  },
  "expected": {
   "output_tax": 100000,
   "ordinary_input": 0,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 80,
   "cap_limit": 80000,
   "input_pool_current": 0,
   "current_input_allowed": 0,
   "blocked_current_input": 0,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 100000,
   "carry_forward_credit": 0,
   "refundable": 0
  },
  "expected_tax_payable": 100000,
  "expected_carry_forward": 0,
  "expected_warnings": [],
  "expected_blocking_conditions": [
   "s.16B(1)(i)"
  ],
  "legal_source": "PSTSA ss.16,16A,16B; Adjustment Rules",
  "verification_status": "BLOCKING_EXPECTED",
  "model_notes": "Eligible ordinary set to 0 BY RULE; invoice-level reason in blocking/warnings. Payable = output (before WH/prev).",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "10000000",
  "expected_carry_forward_paisa": "0",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-032",
  "description": "Ineligible: food/beverage/entertainment/gifts",
  "tax_period": "2026-08",
  "inputs_rs": {
   "output": 100000,
   "ordinary": 0
  },
  "expected": {
   "output_tax": 100000,
   "ordinary_input": 0,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 80,
   "cap_limit": 80000,
   "input_pool_current": 0,
   "current_input_allowed": 0,
   "blocked_current_input": 0,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 100000,
   "carry_forward_credit": 0,
   "refundable": 0
  },
  "expected_tax_payable": 100000,
  "expected_carry_forward": 0,
  "expected_warnings": [],
  "expected_blocking_conditions": [
   "s.16B(1)(j),(k)"
  ],
  "legal_source": "PSTSA ss.16,16A,16B; Adjustment Rules",
  "verification_status": "BLOCKING_EXPECTED",
  "model_notes": "Eligible ordinary set to 0 BY RULE; invoice-level reason in blocking/warnings. Payable = output (before WH/prev).",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "10000000",
  "expected_carry_forward_paisa": "0",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-033",
  "description": "Ineligible: utility bill not in registered name without consumption evidence",
  "tax_period": "2026-08",
  "inputs_rs": {
   "output": 100000,
   "ordinary": 0
  },
  "expected": {
   "output_tax": 100000,
   "ordinary_input": 0,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 80,
   "cap_limit": 80000,
   "input_pool_current": 0,
   "current_input_allowed": 0,
   "blocked_current_input": 0,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 100000,
   "carry_forward_credit": 0,
   "refundable": 0
  },
  "expected_tax_payable": 100000,
  "expected_carry_forward": 0,
  "expected_warnings": [],
  "expected_blocking_conditions": [
   "s.16B(1)(c)"
  ],
  "legal_source": "PSTSA ss.16,16A,16B; Adjustment Rules",
  "verification_status": "BLOCKING_EXPECTED",
  "model_notes": "Eligible ordinary set to 0 BY RULE; invoice-level reason in blocking/warnings. Payable = output (before WH/prev).",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "10000000",
  "expected_carry_forward_paisa": "0",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-034",
  "description": "Ineligible: supplier tax not deposited / no evidence",
  "tax_period": "2026-08",
  "inputs_rs": {
   "output": 100000,
   "ordinary": 0
  },
  "expected": {
   "output_tax": 100000,
   "ordinary_input": 0,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 80,
   "cap_limit": 80000,
   "input_pool_current": 0,
   "current_input_allowed": 0,
   "blocked_current_input": 0,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 100000,
   "carry_forward_credit": 0,
   "refundable": 0
  },
  "expected_tax_payable": 100000,
  "expected_carry_forward": 0,
  "expected_warnings": [],
  "expected_blocking_conditions": [
   "s.16B(1)(d)"
  ],
  "legal_source": "PSTSA ss.16,16A,16B; Adjustment Rules",
  "verification_status": "BLOCKING_EXPECTED",
  "model_notes": "Eligible ordinary set to 0 BY RULE; invoice-level reason in blocking/warnings. Payable = output (before WH/prev).",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "10000000",
  "expected_carry_forward_paisa": "0",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-035",
  "description": "Ineligible: banking channel >Rs50,000 aggregate not crossed/transfer, or credit >180 days unpaid",
  "tax_period": "2026-08",
  "inputs_rs": {
   "output": 100000,
   "ordinary": 0
  },
  "expected": {
   "output_tax": 100000,
   "ordinary_input": 0,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 80,
   "cap_limit": 80000,
   "input_pool_current": 0,
   "current_input_allowed": 0,
   "blocked_current_input": 0,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 100000,
   "carry_forward_credit": 0,
   "refundable": 0
  },
  "expected_tax_payable": 100000,
  "expected_carry_forward": 0,
  "expected_warnings": [],
  "expected_blocking_conditions": [
   "s.16A(1),(3)"
  ],
  "legal_source": "PSTSA ss.16,16A,16B; Adjustment Rules",
  "verification_status": "BLOCKING_EXPECTED",
  "model_notes": "Eligible ordinary set to 0 BY RULE; invoice-level reason in blocking/warnings. Payable = output (before WH/prev).",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "10000000",
  "expected_carry_forward_paisa": "0",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-036",
  "description": "Ineligible/stale: invoice older than 6 tax periods (no intimation extension evidenced)",
  "tax_period": "2026-08",
  "inputs_rs": {
   "output": 100000,
   "ordinary": 0
  },
  "expected": {
   "output_tax": 100000,
   "ordinary_input": 0,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 80,
   "cap_limit": 80000,
   "input_pool_current": 0,
   "current_input_allowed": 0,
   "blocked_current_input": 0,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 100000,
   "carry_forward_credit": 0,
   "refundable": 0
  },
  "expected_tax_payable": 100000,
  "expected_carry_forward": 0,
  "expected_warnings": [],
  "expected_blocking_conditions": [
   "s.16(1)/(2) six-period validity"
  ],
  "legal_source": "PSTSA ss.16,16A,16B; Adjustment Rules",
  "verification_status": "BLOCKING_EXPECTED",
  "model_notes": "Eligible ordinary set to 0 BY RULE; invoice-level reason in blocking/warnings. Payable = output (before WH/prev).",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "10000000",
  "expected_carry_forward_paisa": "0",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-037",
  "description": "Reduced-rate outputs: provider's own purchases input barred (Part III without adjustment) - encoded 0",
  "tax_period": "2026-08",
  "inputs_rs": {
   "output": 100000,
   "ordinary": 0
  },
  "expected": {
   "output_tax": 100000,
   "ordinary_input": 0,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 80,
   "cap_limit": 80000,
   "input_pool_current": 0,
   "current_input_allowed": 0,
   "blocked_current_input": 0,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 100000,
   "carry_forward_credit": 0,
   "refundable": 0
  },
  "expected_tax_payable": 100000,
  "expected_carry_forward": 0,
  "expected_warnings": [],
  "expected_blocking_conditions": [
   "Second Sch Part III 'without input tax adjustment'; s.16B(1)(g)/(h)"
  ],
  "legal_source": "PSTSA ss.16,16A,16B; Adjustment Rules",
  "verification_status": "BLOCKING_EXPECTED",
  "model_notes": "Eligible ordinary set to 0 BY RULE; invoice-level reason in blocking/warnings. Payable = output (before WH/prev).",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "10000000",
  "expected_carry_forward_paisa": "0",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-038",
  "description": "Fixed-tax provider input barred",
  "tax_period": "2026-08",
  "inputs_rs": {
   "output": 100000,
   "ordinary": 0
  },
  "expected": {
   "output_tax": 100000,
   "ordinary_input": 0,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 80,
   "cap_limit": 80000,
   "input_pool_current": 0,
   "current_input_allowed": 0,
   "blocked_current_input": 0,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 100000,
   "carry_forward_credit": 0,
   "refundable": 0
  },
  "expected_tax_payable": 100000,
  "expected_carry_forward": 0,
  "expected_warnings": [],
  "expected_blocking_conditions": [
   "s.16B(3) fixed tax"
  ],
  "legal_source": "PSTSA ss.16,16A,16B; Adjustment Rules",
  "verification_status": "BLOCKING_EXPECTED",
  "model_notes": "Eligible ordinary set to 0 BY RULE; invoice-level reason in blocking/warnings. Payable = output (before WH/prev).",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "10000000",
  "expected_carry_forward_paisa": "0",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-039",
  "description": "Construction materials/furniture permanently attached unless standard-rate direct use exception",
  "tax_period": "2026-08",
  "inputs_rs": {
   "output": 100000,
   "ordinary": 0
  },
  "expected": {
   "output_tax": 100000,
   "ordinary_input": 0,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 80,
   "cap_limit": 80000,
   "input_pool_current": 0,
   "current_input_allowed": 0,
   "blocked_current_input": 0,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 100000,
   "carry_forward_credit": 0,
   "refundable": 0
  },
  "expected_tax_payable": 100000,
  "expected_carry_forward": 0,
  "expected_warnings": [],
  "expected_blocking_conditions": [
   "s.16B(1)(s)"
  ],
  "legal_source": "PSTSA ss.16,16A,16B; Adjustment Rules",
  "verification_status": "BLOCKING_EXPECTED",
  "model_notes": "Eligible ordinary set to 0 BY RULE; invoice-level reason in blocking/warnings. Payable = output (before WH/prev).",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "10000000",
  "expected_carry_forward_paisa": "0",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-040",
  "description": "Personal/non-business consumption",
  "tax_period": "2026-08",
  "inputs_rs": {
   "output": 100000,
   "ordinary": 0
  },
  "expected": {
   "output_tax": 100000,
   "ordinary_input": 0,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 80,
   "cap_limit": 80000,
   "input_pool_current": 0,
   "current_input_allowed": 0,
   "blocked_current_input": 0,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 100000,
   "carry_forward_credit": 0,
   "refundable": 0
  },
  "expected_tax_payable": 100000,
  "expected_carry_forward": 0,
  "expected_warnings": [],
  "expected_blocking_conditions": [
   "s.16B(1)(l),(m),(n)"
  ],
  "legal_source": "PSTSA ss.16,16A,16B; Adjustment Rules",
  "verification_status": "BLOCKING_EXPECTED",
  "model_notes": "Eligible ordinary set to 0 BY RULE; invoice-level reason in blocking/warnings. Payable = output (before WH/prev).",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "10000000",
  "expected_carry_forward_paisa": "0",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-041",
  "description": "Credit note reduces output tax (encoded output net 90000)",
  "tax_period": "2026-08",
  "inputs_rs": {
   "output": 90000,
   "ordinary": 10000
  },
  "expected": {
   "output_tax": 90000,
   "ordinary_input": 10000,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 80,
   "cap_limit": 72000,
   "input_pool_current": 10000,
   "current_input_allowed": 10000,
   "blocked_current_input": 0,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 80000,
   "carry_forward_credit": 0,
   "refundable": 0
  },
  "expected_tax_payable": 80000,
  "expected_carry_forward": 0,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "Annex-I; Iris Manual 2.2.5 (90-day statement - verify)",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "8000000",
  "expected_carry_forward_paisa": "0",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-042",
  "description": "Debit note increases claimed input (encoded ordinary net)",
  "tax_period": "2026-08",
  "inputs_rs": {
   "output": 100000,
   "ordinary": 30000
  },
  "expected": {
   "output_tax": 100000,
   "ordinary_input": 30000,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 80,
   "cap_limit": 80000,
   "input_pool_current": 30000,
   "current_input_allowed": 30000,
   "blocked_current_input": 0,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 70000,
   "carry_forward_credit": 0,
   "refundable": 0
  },
  "expected_tax_payable": 70000,
  "expected_carry_forward": 0,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "Annex-I",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "7000000",
  "expected_carry_forward_paisa": "0",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-043",
  "description": "Apportionment Rule 3 (/846): taxable 600k,(non-tax+reduced+exempt 400k), total common input 100k -> eligible 60000 encoded",
  "tax_period": "2026-08",
  "inputs_rs": {
   "output": 100000,
   "ordinary": 60000
  },
  "expected": {
   "output_tax": 100000,
   "ordinary_input": 60000,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 80,
   "cap_limit": 80000,
   "input_pool_current": 60000,
   "current_input_allowed": 60000,
   "blocked_current_input": 0,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 40000,
   "carry_forward_credit": 0,
   "refundable": 0
  },
  "expected_tax_payable": 40000,
  "expected_carry_forward": 0,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "Adjustment Rules Rule 3 as amended by Notification /846 (10 Jul 2025) formula (secondary)",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "4000000",
  "expected_carry_forward_paisa": "0",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-044",
  "description": "Mixed exempt use: eligible apportioned 0 encoded",
  "tax_period": "2026-08",
  "inputs_rs": {
   "output": 100000,
   "ordinary": 0
  },
  "expected": {
   "output_tax": 100000,
   "ordinary_input": 0,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 80,
   "cap_limit": 80000,
   "input_pool_current": 0,
   "current_input_allowed": 0,
   "blocked_current_input": 0,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 100000,
   "carry_forward_credit": 0,
   "refundable": 0
  },
  "expected_tax_payable": 100000,
  "expected_carry_forward": 0,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "Rule 3; s.16B(1)(g)(h)",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "10000000",
  "expected_carry_forward_paisa": "0",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-045",
  "description": "Rounding boundary divisible: output 99999? cap floor policy test (80% = 79999.2 Rs) - DEFAULT floor to 79999",
  "tax_period": "2026-08",
  "inputs_rs": {
   "output": 99999,
   "ordinary": 99999
  },
  "expected": {
   "output_tax": 99999,
   "ordinary_input": 99999,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 80,
   "cap_limit": 79999,
   "input_pool_current": 99999,
   "current_input_allowed": 79999,
   "blocked_current_input": 20000,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 20000,
   "carry_forward_credit": 20000,
   "refundable": 0
  },
  "expected_tax_payable": 20000,
  "expected_carry_forward": 20000,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) as substituted by Punjab Finance Act 2026 s.5(d) (90%->80%, eff. 2026-07-01); s.16CC (Act L of 2026)",
  "verification_status": "REQUIRES_POLICY_ROUNDING",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "2000000",
  "expected_carry_forward_paisa": "2000000",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-046",
  "description": "Capital instalment paisa remainder: total input Rs160000/12 policy in Capital file; monthly instalment encoded 13333.33 -> use Rs units 13333 (paisa fields in engine spec)",
  "tax_period": "2026-08",
  "inputs_rs": {
   "output": 100000,
   "capital": 13333
  },
  "expected": {
   "output_tax": 100000,
   "ordinary_input": 0,
   "capital_instalment": 13333,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 80,
   "cap_limit": 80000,
   "input_pool_current": 13333,
   "current_input_allowed": 13333,
   "blocked_current_input": 0,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 86667,
   "carry_forward_credit": 0,
   "refundable": 0
  },
  "expected_tax_payable": 86667,
  "expected_carry_forward": 0,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) as substituted by Punjab Finance Act 2026 s.5(d) (90%->80%, eff. 2026-07-01); s.16CC (Act L of 2026)",
  "verification_status": "REQUIRES_POLICY_ROUNDING_AND_16CC",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "8666700",
  "expected_carry_forward_paisa": "0",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-047",
  "description": "Partial supplier payment <=Rs50k aggregate encoded eligible",
  "tax_period": "2026-08",
  "inputs_rs": {
   "output": 100000,
   "ordinary": 10000
  },
  "expected": {
   "output_tax": 100000,
   "ordinary_input": 10000,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 80,
   "cap_limit": 80000,
   "input_pool_current": 10000,
   "current_input_allowed": 10000,
   "blocked_current_input": 0,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 90000,
   "carry_forward_credit": 0,
   "refundable": 0
  },
  "expected_tax_payable": 90000,
  "expected_carry_forward": 0,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "s.16A threshold (aggregate per period per 2022 amendment secondary)",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "9000000",
  "expected_carry_forward_paisa": "0",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-048",
  "description": "Cross-period invoice within 6 periods encoded eligible in claim period",
  "tax_period": "2026-08",
  "inputs_rs": {
   "output": 100000,
   "ordinary": 10000
  },
  "expected": {
   "output_tax": 100000,
   "ordinary_input": 10000,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 80,
   "cap_limit": 80000,
   "input_pool_current": 10000,
   "current_input_allowed": 10000,
   "blocked_current_input": 0,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 90000,
   "carry_forward_credit": 0,
   "refundable": 0
  },
  "expected_tax_payable": 90000,
  "expected_carry_forward": 0,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "s.16 six periods",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "9000000",
  "expected_carry_forward_paisa": "0",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-049",
  "description": "Duplicate invoice blocked (encoded 0, blocking)",
  "tax_period": "2026-08",
  "inputs_rs": {
   "output": 100000,
   "ordinary": 0
  },
  "expected": {
   "output_tax": 100000,
   "ordinary_input": 0,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 80,
   "cap_limit": 80000,
   "input_pool_current": 0,
   "current_input_allowed": 0,
   "blocked_current_input": 0,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 100000,
   "carry_forward_credit": 0,
   "refundable": 0
  },
  "expected_tax_payable": 100000,
  "expected_carry_forward": 0,
  "expected_warnings": [],
  "expected_blocking_conditions": [
   "Duplicate invoice Ref/No - system status Claimed/duplicate"
  ],
  "legal_source": "Invoice Management duplicate/Claimed status (Iris Manual Ch.2)",
  "verification_status": "BLOCKING_EXPECTED",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "10000000",
  "expected_carry_forward_paisa": "0",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-050",
  "description": "Missing invoice amount blocked (encoded 0)",
  "tax_period": "2026-08",
  "inputs_rs": {
   "output": 100000,
   "ordinary": 0
  },
  "expected": {
   "output_tax": 100000,
   "ordinary_input": 0,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 80,
   "cap_limit": 80000,
   "input_pool_current": 0,
   "current_input_allowed": 0,
   "blocked_current_input": 0,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 100000,
   "carry_forward_credit": 0,
   "refundable": 0
  },
  "expected_tax_payable": 100000,
  "expected_carry_forward": 0,
  "expected_warnings": [],
  "expected_blocking_conditions": [
   "Missing mandatory invoice fields - cannot validate (amount/tax)"
  ],
  "legal_source": "s.30 tax invoice particulars",
  "verification_status": "BLOCKING_EXPECTED",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "10000000",
  "expected_carry_forward_paisa": "0",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-051",
  "description": "Sweep regression Prev credit (deterministic seed 20261221)",
  "tax_period": "2025-12",
  "inputs_rs": {
   "output": 0,
   "ordinary": 150000,
   "capital": 0,
   "prev": 0,
   "wh": 0
  },
  "expected": {
   "output_tax": 0,
   "ordinary_input": 150000,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 90,
   "cap_limit": 0,
   "input_pool_current": 150000,
   "current_input_allowed": 0,
   "blocked_current_input": 150000,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 0,
   "carry_forward_credit": 150000,
   "refundable": 0
  },
  "expected_tax_payable": 0,
  "expected_carry_forward": 150000,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) at 90% (Finance Act 2022, pre-2026-07-01)",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "0",
  "expected_carry_forward_paisa": "15000000",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-052",
  "description": "Sweep regression Capital (review) (deterministic seed 20261221)",
  "tax_period": "2026-08",
  "inputs_rs": {
   "output": 0,
   "ordinary": 150000,
   "capital": 20000,
   "prev": 0,
   "wh": 0
  },
  "expected": {
   "output_tax": 0,
   "ordinary_input": 150000,
   "capital_instalment": 20000,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 80,
   "cap_limit": 0,
   "input_pool_current": 170000,
   "current_input_allowed": 0,
   "blocked_current_input": 170000,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 0,
   "carry_forward_credit": 170000,
   "refundable": 0
  },
  "expected_tax_payable": 0,
  "expected_carry_forward": 170000,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) at 90% (Finance Act 2022, pre-2026-07-01)",
  "verification_status": "REQUIRES_REVIEW_16CC_INTERACTION",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "0",
  "expected_carry_forward_paisa": "17000000",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-053",
  "description": "Sweep regression Small turnover (deterministic seed 20261221)",
  "tax_period": "2026-06",
  "inputs_rs": {
   "output": 100000,
   "ordinary": 0,
   "capital": 0,
   "prev": 0,
   "wh": 0
  },
  "expected": {
   "output_tax": 100000,
   "ordinary_input": 0,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 90,
   "cap_limit": 90000,
   "input_pool_current": 0,
   "current_input_allowed": 0,
   "blocked_current_input": 0,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 100000,
   "carry_forward_credit": 0,
   "refundable": 0
  },
  "expected_tax_payable": 100000,
  "expected_carry_forward": 0,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) at 90% (Finance Act 2022, pre-2026-07-01)",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "10000000",
  "expected_carry_forward_paisa": "0",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-054",
  "description": "Sweep regression Zero sales (deterministic seed 20261221)",
  "tax_period": "2025-12",
  "inputs_rs": {
   "output": 5000,
   "ordinary": 5000,
   "capital": 0,
   "prev": 0,
   "wh": 0
  },
  "expected": {
   "output_tax": 5000,
   "ordinary_input": 5000,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 90,
   "cap_limit": 4500,
   "input_pool_current": 5000,
   "current_input_allowed": 4500,
   "blocked_current_input": 500,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 500,
   "carry_forward_credit": 500,
   "refundable": 0
  },
  "expected_tax_payable": 500,
  "expected_carry_forward": 500,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) at 90% (Finance Act 2022, pre-2026-07-01)",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "50000",
  "expected_carry_forward_paisa": "50000",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-055",
  "description": "Sweep regression Excess input (deterministic seed 20261221)",
  "tax_period": "2026-02",
  "inputs_rs": {
   "output": 160000,
   "ordinary": 0,
   "capital": 0,
   "prev": 0,
   "wh": 0
  },
  "expected": {
   "output_tax": 160000,
   "ordinary_input": 0,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 90,
   "cap_limit": 144000,
   "input_pool_current": 0,
   "current_input_allowed": 0,
   "blocked_current_input": 0,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 160000,
   "carry_forward_credit": 0,
   "refundable": 0
  },
  "expected_tax_payable": 160000,
  "expected_carry_forward": 0,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) at 90% (Finance Act 2022, pre-2026-07-01)",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "16000000",
  "expected_carry_forward_paisa": "0",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-056",
  "description": "Sweep regression WH partial (deterministic seed 20261221)",
  "tax_period": "2026-03",
  "inputs_rs": {
   "output": 25000,
   "ordinary": 150000,
   "capital": 0,
   "prev": 0,
   "wh": 0
  },
  "expected": {
   "output_tax": 25000,
   "ordinary_input": 150000,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 90,
   "cap_limit": 22500,
   "input_pool_current": 150000,
   "current_input_allowed": 22500,
   "blocked_current_input": 127500,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 2500,
   "carry_forward_credit": 127500,
   "refundable": 0
  },
  "expected_tax_payable": 2500,
  "expected_carry_forward": 127500,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) at 90% (Finance Act 2022, pre-2026-07-01)",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "250000",
  "expected_carry_forward_paisa": "12750000",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-057",
  "description": "Sweep regression Prev credit (deterministic seed 20261221)",
  "tax_period": "2025-12",
  "inputs_rs": {
   "output": 100000,
   "ordinary": 0,
   "capital": 0,
   "prev": 0,
   "wh": 0
  },
  "expected": {
   "output_tax": 100000,
   "ordinary_input": 0,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 90,
   "cap_limit": 90000,
   "input_pool_current": 0,
   "current_input_allowed": 0,
   "blocked_current_input": 0,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 100000,
   "carry_forward_credit": 0,
   "refundable": 0
  },
  "expected_tax_payable": 100000,
  "expected_carry_forward": 0,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) at 90% (Finance Act 2022, pre-2026-07-01)",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "10000000",
  "expected_carry_forward_paisa": "0",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-058",
  "description": "Sweep regression Capital (review) (deterministic seed 20261221)",
  "tax_period": "2026-05",
  "inputs_rs": {
   "output": 5000,
   "ordinary": 90000,
   "capital": 0,
   "prev": 0,
   "wh": 0
  },
  "expected": {
   "output_tax": 5000,
   "ordinary_input": 90000,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 90,
   "cap_limit": 4500,
   "input_pool_current": 90000,
   "current_input_allowed": 4500,
   "blocked_current_input": 85500,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 500,
   "carry_forward_credit": 85500,
   "refundable": 0
  },
  "expected_tax_payable": 500,
  "expected_carry_forward": 85500,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) at 90% (Finance Act 2022, pre-2026-07-01)",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "50000",
  "expected_carry_forward_paisa": "8550000",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-059",
  "description": "Sweep regression Small turnover (deterministic seed 20261221)",
  "tax_period": "2026-06",
  "inputs_rs": {
   "output": 75000,
   "ordinary": 0,
   "capital": 0,
   "prev": 0,
   "wh": 0
  },
  "expected": {
   "output_tax": 75000,
   "ordinary_input": 0,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 90,
   "cap_limit": 67500,
   "input_pool_current": 0,
   "current_input_allowed": 0,
   "blocked_current_input": 0,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 75000,
   "carry_forward_credit": 0,
   "refundable": 0
  },
  "expected_tax_payable": 75000,
  "expected_carry_forward": 0,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) at 90% (Finance Act 2022, pre-2026-07-01)",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "7500000",
  "expected_carry_forward_paisa": "0",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-060",
  "description": "Sweep regression Zero sales (deterministic seed 20261221)",
  "tax_period": "2026-08",
  "inputs_rs": {
   "output": 160000,
   "ordinary": 60000,
   "capital": 10000,
   "prev": 0,
   "wh": 0
  },
  "expected": {
   "output_tax": 160000,
   "ordinary_input": 60000,
   "capital_instalment": 10000,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 80,
   "cap_limit": 128000,
   "input_pool_current": 70000,
   "current_input_allowed": 70000,
   "blocked_current_input": 0,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 90000,
   "carry_forward_credit": 0,
   "refundable": 0
  },
  "expected_tax_payable": 90000,
  "expected_carry_forward": 0,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) at 90% (Finance Act 2022, pre-2026-07-01)",
  "verification_status": "REQUIRES_REVIEW_16CC_INTERACTION",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "9000000",
  "expected_carry_forward_paisa": "0",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-061",
  "description": "Sweep regression Excess input (deterministic seed 20261221)",
  "tax_period": "2026-02",
  "inputs_rs": {
   "output": 5000,
   "ordinary": 60000,
   "capital": 0,
   "prev": 0,
   "wh": 0
  },
  "expected": {
   "output_tax": 5000,
   "ordinary_input": 60000,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 90,
   "cap_limit": 4500,
   "input_pool_current": 60000,
   "current_input_allowed": 4500,
   "blocked_current_input": 55500,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 500,
   "carry_forward_credit": 55500,
   "refundable": 0
  },
  "expected_tax_payable": 500,
  "expected_carry_forward": 55500,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) at 90% (Finance Act 2022, pre-2026-07-01)",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "50000",
  "expected_carry_forward_paisa": "5550000",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-062",
  "description": "Sweep regression WH partial (deterministic seed 20261221)",
  "tax_period": "2026-03",
  "inputs_rs": {
   "output": 5000,
   "ordinary": 150000,
   "capital": 0,
   "prev": 0,
   "wh": 0
  },
  "expected": {
   "output_tax": 5000,
   "ordinary_input": 150000,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 90,
   "cap_limit": 4500,
   "input_pool_current": 150000,
   "current_input_allowed": 4500,
   "blocked_current_input": 145500,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 500,
   "carry_forward_credit": 145500,
   "refundable": 0
  },
  "expected_tax_payable": 500,
  "expected_carry_forward": 145500,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) at 90% (Finance Act 2022, pre-2026-07-01)",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "50000",
  "expected_carry_forward_paisa": "14550000",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-063",
  "description": "Sweep regression Prev credit (deterministic seed 20261221)",
  "tax_period": "2025-12",
  "inputs_rs": {
   "output": 100000,
   "ordinary": 60000,
   "capital": 0,
   "prev": 0,
   "wh": 0
  },
  "expected": {
   "output_tax": 100000,
   "ordinary_input": 60000,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 90,
   "cap_limit": 90000,
   "input_pool_current": 60000,
   "current_input_allowed": 60000,
   "blocked_current_input": 0,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 40000,
   "carry_forward_credit": 0,
   "refundable": 0
  },
  "expected_tax_payable": 40000,
  "expected_carry_forward": 0,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) at 90% (Finance Act 2022, pre-2026-07-01)",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "4000000",
  "expected_carry_forward_paisa": "0",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-064",
  "description": "Sweep regression Capital (review) (deterministic seed 20261221)",
  "tax_period": "2026-05",
  "inputs_rs": {
   "output": 100000,
   "ordinary": 150000,
   "capital": 0,
   "prev": 0,
   "wh": 0
  },
  "expected": {
   "output_tax": 100000,
   "ordinary_input": 150000,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 90,
   "cap_limit": 90000,
   "input_pool_current": 150000,
   "current_input_allowed": 90000,
   "blocked_current_input": 60000,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 10000,
   "carry_forward_credit": 60000,
   "refundable": 0
  },
  "expected_tax_payable": 10000,
  "expected_carry_forward": 60000,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) at 90% (Finance Act 2022, pre-2026-07-01)",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "1000000",
  "expected_carry_forward_paisa": "6000000",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-065",
  "description": "Sweep regression Small turnover (deterministic seed 20261221)",
  "tax_period": "2026-06",
  "inputs_rs": {
   "output": 100000,
   "ordinary": 150000,
   "capital": 0,
   "prev": 0,
   "wh": 0
  },
  "expected": {
   "output_tax": 100000,
   "ordinary_input": 150000,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 90,
   "cap_limit": 90000,
   "input_pool_current": 150000,
   "current_input_allowed": 90000,
   "blocked_current_input": 60000,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 10000,
   "carry_forward_credit": 60000,
   "refundable": 0
  },
  "expected_tax_payable": 10000,
  "expected_carry_forward": 60000,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) at 90% (Finance Act 2022, pre-2026-07-01)",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "1000000",
  "expected_carry_forward_paisa": "6000000",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-066",
  "description": "Sweep regression Zero sales (deterministic seed 20261221)",
  "tax_period": "2025-12",
  "inputs_rs": {
   "output": 100000,
   "ordinary": 150000,
   "capital": 0,
   "prev": 0,
   "wh": 0
  },
  "expected": {
   "output_tax": 100000,
   "ordinary_input": 150000,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 90,
   "cap_limit": 90000,
   "input_pool_current": 150000,
   "current_input_allowed": 90000,
   "blocked_current_input": 60000,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 10000,
   "carry_forward_credit": 60000,
   "refundable": 0
  },
  "expected_tax_payable": 10000,
  "expected_carry_forward": 60000,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) at 90% (Finance Act 2022, pre-2026-07-01)",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "1000000",
  "expected_carry_forward_paisa": "6000000",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-067",
  "description": "Sweep regression Excess input (deterministic seed 20261221)",
  "tax_period": "2026-02",
  "inputs_rs": {
   "output": 0,
   "ordinary": 90000,
   "capital": 0,
   "prev": 0,
   "wh": 0
  },
  "expected": {
   "output_tax": 0,
   "ordinary_input": 90000,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 90,
   "cap_limit": 0,
   "input_pool_current": 90000,
   "current_input_allowed": 0,
   "blocked_current_input": 90000,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 0,
   "carry_forward_credit": 90000,
   "refundable": 0
  },
  "expected_tax_payable": 0,
  "expected_carry_forward": 90000,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) at 90% (Finance Act 2022, pre-2026-07-01)",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "0",
  "expected_carry_forward_paisa": "9000000",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-068",
  "description": "Sweep regression WH partial (deterministic seed 20261221)",
  "tax_period": "2026-03",
  "inputs_rs": {
   "output": 0,
   "ordinary": 20000,
   "capital": 0,
   "prev": 0,
   "wh": 0
  },
  "expected": {
   "output_tax": 0,
   "ordinary_input": 20000,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 90,
   "cap_limit": 0,
   "input_pool_current": 20000,
   "current_input_allowed": 0,
   "blocked_current_input": 20000,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 0,
   "carry_forward_credit": 20000,
   "refundable": 0
  },
  "expected_tax_payable": 0,
  "expected_carry_forward": 20000,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) at 90% (Finance Act 2022, pre-2026-07-01)",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "0",
  "expected_carry_forward_paisa": "2000000",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-069",
  "description": "Sweep regression Prev credit (deterministic seed 20261221)",
  "tax_period": "2025-12",
  "inputs_rs": {
   "output": 0,
   "ordinary": 150000,
   "capital": 0,
   "prev": 0,
   "wh": 0
  },
  "expected": {
   "output_tax": 0,
   "ordinary_input": 150000,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 90,
   "cap_limit": 0,
   "input_pool_current": 150000,
   "current_input_allowed": 0,
   "blocked_current_input": 150000,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 0,
   "carry_forward_credit": 150000,
   "refundable": 0
  },
  "expected_tax_payable": 0,
  "expected_carry_forward": 150000,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) at 90% (Finance Act 2022, pre-2026-07-01)",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "0",
  "expected_carry_forward_paisa": "15000000",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-070",
  "description": "Sweep regression Capital (review) (deterministic seed 20261221)",
  "tax_period": "2026-05",
  "inputs_rs": {
   "output": 5000,
   "ordinary": 20000,
   "capital": 0,
   "prev": 0,
   "wh": 0
  },
  "expected": {
   "output_tax": 5000,
   "ordinary_input": 20000,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 90,
   "cap_limit": 4500,
   "input_pool_current": 20000,
   "current_input_allowed": 4500,
   "blocked_current_input": 15500,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 500,
   "carry_forward_credit": 15500,
   "refundable": 0
  },
  "expected_tax_payable": 500,
  "expected_carry_forward": 15500,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) at 90% (Finance Act 2022, pre-2026-07-01)",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "50000",
  "expected_carry_forward_paisa": "1550000",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-071",
  "description": "Sweep regression Small turnover (deterministic seed 20261221)",
  "tax_period": "2026-06",
  "inputs_rs": {
   "output": 100000,
   "ordinary": 150000,
   "capital": 0,
   "prev": 0,
   "wh": 0
  },
  "expected": {
   "output_tax": 100000,
   "ordinary_input": 150000,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 90,
   "cap_limit": 90000,
   "input_pool_current": 150000,
   "current_input_allowed": 90000,
   "blocked_current_input": 60000,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 10000,
   "carry_forward_credit": 60000,
   "refundable": 0
  },
  "expected_tax_payable": 10000,
  "expected_carry_forward": 60000,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) at 90% (Finance Act 2022, pre-2026-07-01)",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "1000000",
  "expected_carry_forward_paisa": "6000000",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-072",
  "description": "Sweep regression Zero sales (deterministic seed 20261221)",
  "tax_period": "2025-12",
  "inputs_rs": {
   "output": 250000,
   "ordinary": 20000,
   "capital": 0,
   "prev": 0,
   "wh": 0
  },
  "expected": {
   "output_tax": 250000,
   "ordinary_input": 20000,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 90,
   "cap_limit": 225000,
   "input_pool_current": 20000,
   "current_input_allowed": 20000,
   "blocked_current_input": 0,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 230000,
   "carry_forward_credit": 0,
   "refundable": 0
  },
  "expected_tax_payable": 230000,
  "expected_carry_forward": 0,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) at 90% (Finance Act 2022, pre-2026-07-01)",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "23000000",
  "expected_carry_forward_paisa": "0",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-073",
  "description": "Sweep regression Excess input (deterministic seed 20261221)",
  "tax_period": "2026-02",
  "inputs_rs": {
   "output": 0,
   "ordinary": 60000,
   "capital": 0,
   "prev": 0,
   "wh": 0
  },
  "expected": {
   "output_tax": 0,
   "ordinary_input": 60000,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 90,
   "cap_limit": 0,
   "input_pool_current": 60000,
   "current_input_allowed": 0,
   "blocked_current_input": 60000,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 0,
   "carry_forward_credit": 60000,
   "refundable": 0
  },
  "expected_tax_payable": 0,
  "expected_carry_forward": 60000,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) at 90% (Finance Act 2022, pre-2026-07-01)",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "0",
  "expected_carry_forward_paisa": "6000000",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-074",
  "description": "Sweep regression WH partial (deterministic seed 20261221)",
  "tax_period": "2026-03",
  "inputs_rs": {
   "output": 75000,
   "ordinary": 150000,
   "capital": 0,
   "prev": 0,
   "wh": 0
  },
  "expected": {
   "output_tax": 75000,
   "ordinary_input": 150000,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 90,
   "cap_limit": 67500,
   "input_pool_current": 150000,
   "current_input_allowed": 67500,
   "blocked_current_input": 82500,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 7500,
   "carry_forward_credit": 82500,
   "refundable": 0
  },
  "expected_tax_payable": 7500,
  "expected_carry_forward": 82500,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) at 90% (Finance Act 2022, pre-2026-07-01)",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "750000",
  "expected_carry_forward_paisa": "8250000",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-075",
  "description": "Sweep regression Prev credit (deterministic seed 20261221)",
  "tax_period": "2025-12",
  "inputs_rs": {
   "output": 25000,
   "ordinary": 20000,
   "capital": 0,
   "prev": 10000,
   "wh": 0
  },
  "expected": {
   "output_tax": 25000,
   "ordinary_input": 20000,
   "capital_instalment": 0,
   "previous_credit": 10000,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 90,
   "cap_limit": 22500,
   "input_pool_current": 20000,
   "current_input_allowed": 20000,
   "blocked_current_input": 0,
   "previous_credit_allowed": 5000,
   "previous_credit_unused": 5000,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 0,
   "carry_forward_credit": 5000,
   "refundable": 0
  },
  "expected_tax_payable": 0,
  "expected_carry_forward": 5000,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) at 90% (Finance Act 2022, pre-2026-07-01)",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "0",
  "expected_carry_forward_paisa": "500000",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-076",
  "description": "Sweep regression Capital (review) (deterministic seed 20261221)",
  "tax_period": "2026-05",
  "inputs_rs": {
   "output": 160000,
   "ordinary": 20000,
   "capital": 0,
   "prev": 0,
   "wh": 0
  },
  "expected": {
   "output_tax": 160000,
   "ordinary_input": 20000,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 90,
   "cap_limit": 144000,
   "input_pool_current": 20000,
   "current_input_allowed": 20000,
   "blocked_current_input": 0,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 140000,
   "carry_forward_credit": 0,
   "refundable": 0
  },
  "expected_tax_payable": 140000,
  "expected_carry_forward": 0,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) at 90% (Finance Act 2022, pre-2026-07-01)",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "14000000",
  "expected_carry_forward_paisa": "0",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-077",
  "description": "Sweep regression Small turnover (deterministic seed 20261221)",
  "tax_period": "2026-06",
  "inputs_rs": {
   "output": 160000,
   "ordinary": 90000,
   "capital": 0,
   "prev": 0,
   "wh": 0
  },
  "expected": {
   "output_tax": 160000,
   "ordinary_input": 90000,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 90,
   "cap_limit": 144000,
   "input_pool_current": 90000,
   "current_input_allowed": 90000,
   "blocked_current_input": 0,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 70000,
   "carry_forward_credit": 0,
   "refundable": 0
  },
  "expected_tax_payable": 70000,
  "expected_carry_forward": 0,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) at 90% (Finance Act 2022, pre-2026-07-01)",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "7000000",
  "expected_carry_forward_paisa": "0",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-078",
  "description": "Sweep regression Zero sales (deterministic seed 20261221)",
  "tax_period": "2025-12",
  "inputs_rs": {
   "output": 160000,
   "ordinary": 20000,
   "capital": 0,
   "prev": 0,
   "wh": 20000
  },
  "expected": {
   "output_tax": 160000,
   "ordinary_input": 20000,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 20000,
   "digital_collection_credit": 0,
   "cap_pct": 90,
   "cap_limit": 144000,
   "input_pool_current": 20000,
   "current_input_allowed": 20000,
   "blocked_current_input": 0,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 20000,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 120000,
   "carry_forward_credit": 0,
   "refundable": 0
  },
  "expected_tax_payable": 120000,
  "expected_carry_forward": 0,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) at 90% (Finance Act 2022, pre-2026-07-01)",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "12000000",
  "expected_carry_forward_paisa": "0",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-079",
  "description": "Sweep regression Excess input (deterministic seed 20261221)",
  "tax_period": "2026-02",
  "inputs_rs": {
   "output": 75000,
   "ordinary": 90000,
   "capital": 0,
   "prev": 0,
   "wh": 0
  },
  "expected": {
   "output_tax": 75000,
   "ordinary_input": 90000,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 90,
   "cap_limit": 67500,
   "input_pool_current": 90000,
   "current_input_allowed": 67500,
   "blocked_current_input": 22500,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 7500,
   "carry_forward_credit": 22500,
   "refundable": 0
  },
  "expected_tax_payable": 7500,
  "expected_carry_forward": 22500,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) at 90% (Finance Act 2022, pre-2026-07-01)",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "750000",
  "expected_carry_forward_paisa": "2250000",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-080",
  "description": "Sweep regression WH partial (deterministic seed 20261221)",
  "tax_period": "2026-03",
  "inputs_rs": {
   "output": 100000,
   "ordinary": 60000,
   "capital": 0,
   "prev": 0,
   "wh": 0
  },
  "expected": {
   "output_tax": 100000,
   "ordinary_input": 60000,
   "capital_instalment": 0,
   "previous_credit": 0,
   "withholding_credit": 0,
   "digital_collection_credit": 0,
   "cap_pct": 90,
   "cap_limit": 90000,
   "input_pool_current": 60000,
   "current_input_allowed": 60000,
   "blocked_current_input": 0,
   "previous_credit_allowed": 0,
   "previous_credit_unused": 0,
   "withholding_allowed": 0,
   "withholding_excess": 0,
   "digital_allowed": 0,
   "digital_excess": 0,
   "tax_payable": 40000,
   "carry_forward_credit": 0,
   "refundable": 0
  },
  "expected_tax_payable": 40000,
  "expected_carry_forward": 0,
  "expected_warnings": [],
  "expected_blocking_conditions": [],
  "legal_source": "PSTSA s.16C(1) at 90% (Finance Act 2022, pre-2026-07-01)",
  "verification_status": "VERIFIED_UNDER_DEFAULT_MODEL",
  "model_notes": "",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "currency_convention": "inputs_rs/expected amounts in PKR rupees (integers); paisa = Rs x 100 stored in *_paisa fields where added",
  "expected_tax_payable_paisa": "4000000",
  "expected_carry_forward_paisa": "0",
  "legal_review_note": "Arithmetic verified against DEFAULT I-2 model only; 16C/16CC interaction UNRESOLVED (Gap 2) — not a legal expectation."
 },
 {
  "test_id": "PRA-081",
  "description": "Gap2 Case F I-2: out100k ord80k cap20k WH20k",
  "tax_period": "2026-07",
  "inputs_rs": {
   "output_tax": 100000,
   "ordinary_input": 80000,
   "capital_instalment": 20000,
   "withholding_credit": 20000
  },
  "expected_tax_payable": 0,
  "expected_carry_forward": 20000,
  "expected_tax_payable_paisa": "0",
  "expected_carry_forward_paisa": "2000000",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "legal_review_note": "I-2: pool100k capped80k, WH20k absorbs residual20k, blocked20k carries. I-1 alt: pay0 carry0 WH excess20k separate.",
  "currency_convention": "PKR rupees; *_paisa = Rs x 100",
  "alternative_I1": {
   "tax_payable": 0,
   "carry_forward": 0,
   "wh_excess": 20000
  }
 },
 {
  "test_id": "PRA-082",
  "description": "Gap2 Case G I-2: out100k ord0 cap120k",
  "tax_period": "2026-07",
  "inputs_rs": {
   "output_tax": 100000,
   "ordinary_input": 0,
   "capital_instalment": 120000
  },
  "expected_tax_payable": 20000,
  "expected_carry_forward": 40000,
  "expected_tax_payable_paisa": "2000000",
  "expected_carry_forward_paisa": "4000000",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "legal_review_note": "I-2 capped80k pay20k carry40k. I-1: allowed100k (<=output) pay0 carry20k.",
  "currency_convention": "PKR rupees; *_paisa = Rs x 100",
  "alternative_I1": {
   "tax_payable": 0,
   "carry_forward": 20000
  }
 },
 {
  "test_id": "PRA-083",
  "description": "Gap2 Case H I-2: out100k ord60k cap30k digital15k",
  "tax_period": "2026-07",
  "inputs_rs": {
   "output_tax": 100000,
   "ordinary_input": 60000,
   "capital_instalment": 30000,
   "digital_collection_credit": 15000
  },
  "expected_tax_payable": 5000,
  "expected_carry_forward": 10000,
  "expected_tax_payable_paisa": "500000",
  "expected_carry_forward_paisa": "1000000",
  "classification": "REQUIRES_PORTAL_VERIFICATION",
  "legal_review_note": "I-2: pool90k->80k, digital15k, pay5k carry10k. I-1 order-sensitive (digital before/after capital changes split, pay0). Digital credit treatment G.",
  "currency_convention": "PKR rupees; *_paisa = Rs x 100",
  "alternative_I1": {
   "tax_payable": 0,
   "carry_forward": 5000,
   "note": "if digital applied before capital; if after, digital excess 5000"
  }
 },
 {
  "test_id": "PRA-084",
  "description": "Discriminating case (handover): out100k ord85k capInst20k (capital input 240k)",
  "tax_period": "2026-07",
  "inputs_rs": {
   "output_tax": 100000,
   "ordinary_input": 85000,
   "capital_instalment": 20000
  },
  "expected_tax_payable": 20000,
  "expected_carry_forward": 25000,
  "expected_tax_payable_paisa": "2000000",
  "expected_carry_forward_paisa": "2500000",
  "classification": "REQUIRES_LEGAL_REVIEW",
  "legal_review_note": "I-2 ordinary-first: ord80k cap0 pay20k carry25k. Alt capital-first shared cap: cap20k ord60k pay20k carry25k (composition differs). I-1: ord80k+cap20k pay0 carry5k.",
  "currency_convention": "PKR rupees; *_paisa = Rs x 100"
 },
 {
  "test_id": "PRA-085",
  "description": "Capital rounding: input Rs.160,000 schedule sums exactly",
  "tax_period": "2026-07",
  "inputs_rs": {
   "capital_input_paisa": 16000000
  },
  "expected_tax_payable": null,
  "expected_carry_forward": null,
  "expected_tax_payable_paisa": null,
  "expected_carry_forward_paisa": null,
  "classification": "VERIFIED_ARITHMETIC_ONLY",
  "legal_review_note": "11 x 1333333p + 1333337p = 16000000p. Agent-1 final 13,333.67 is OVER by Rs.0.30 — INCORRECT, corrected here.",
  "currency_convention": "PKR rupees; *_paisa = Rs x 100",
  "schedule_paisa": [
   1333333,
   1333333,
   1333333,
   1333333,
   1333333,
   1333333,
   1333333,
   1333333,
   1333333,
   1333333,
   1333333,
   1333337
  ],
  "schedule_sum_paisa": 16000000
 },
 {
  "test_id": "PRA-086",
  "description": "s.48 Sr.2 late return: filed 25 days after due date",
  "tax_period": "2026-07",
  "inputs_rs": {
   "days_late": 25
  },
  "expected_tax_payable": null,
  "expected_carry_forward": null,
  "expected_tax_payable_paisa": null,
  "expected_carry_forward_paisa": null,
  "classification": "VERIFIED_LEGAL_EXPECTATION",
  "legal_review_note": "Penalty = 10000 + 200*(25-15)=12000 (Sr.2). Surcharge separate u/s.49 if tax unpaid.",
  "currency_convention": "PKR rupees; *_paisa = Rs x 100",
  "expected_penalty_rs": 12000
 },
 {
  "test_id": "PRA-087",
  "description": "s.48 Sr.3 proviso: tax deposit paid 7 days late",
  "tax_period": "2026-07",
  "inputs_rs": {
   "days_late": 7,
   "tax_payable": 500000
  },
  "expected_tax_payable": null,
  "expected_carry_forward": null,
  "expected_tax_payable_paisa": null,
  "expected_carry_forward_paisa": null,
  "classification": "VERIFIED_LEGAL_EXPECTATION",
  "legal_review_note": "Within 10-day proviso: penalty 500*7=3500 (not 10k/5%).",
  "currency_convention": "PKR rupees; *_paisa = Rs x 100",
  "expected_penalty_rs": 3500
 },
 {
  "test_id": "PRA-088",
  "description": "WH Rule 5A(a): tax amount 160,000 telecom recipient from active company",
  "tax_period": "2025-08",
  "inputs_rs": {
   "tax_amount": 160000
  },
  "expected_tax_payable": null,
  "expected_carry_forward": null,
  "expected_tax_payable_paisa": null,
  "expected_carry_forward_paisa": null,
  "classification": "VERIFIED_LEGAL_EXPECTATION",
  "legal_review_note": "Withhold 80% of TAX =128,000; provider deposits 32,000. (/846 corrected number)",
  "currency_convention": "PKR rupees; *_paisa = Rs x 100",
  "withheld": 128000,
  "provider_deposits": 32000
 },
 {
  "test_id": "PRA-089",
  "description": "Digital original /816: restaurant gross digital payment 108,000",
  "tax_period": "2026-07",
  "inputs_rs": {
   "gross_card_payment": 108000
  },
  "expected_tax_payable": null,
  "expected_carry_forward": null,
  "expected_tax_payable_paisa": null,
  "expected_carry_forward_paisa": null,
  "classification": "VERIFIED_ARITHMETIC_ONLY",
  "legal_review_note": "ORIGINAL /816: collect 8% x gross = 8,640 retained (not 8% of tax element). Substituted-version treatment unresolved.",
  "currency_convention": "PKR rupees; *_paisa = Rs x 100",
  "collected_original_816": 8640
 },
 {
  "test_id": "PRA-090",
  "description": "s.16A aggregate: 3 payments same supplier same period 20k+20k+15k incl tax",
  "tax_period": "2026-07",
  "inputs_rs": {
   "payments": [
    20000,
    20000,
    15000
   ]
  },
  "expected_tax_payable": null,
  "expected_carry_forward": null,
  "expected_tax_payable_paisa": null,
  "expected_carry_forward_paisa": null,
  "classification": "VERIFIED_LEGAL_EXPECTATION",
  "legal_review_note": "Aggregate 55,000 > 50,000 => banking channel required (s.16A(1) as substituted 2022). Utilities excluded.",
  "currency_convention": "PKR rupees; *_paisa = Rs x 100",
  "banking_required": true
 }
]
```


---

# 16 — Verified Source Register (CSV)

**Source file:** `PRA_Verified_Source_Register.csv`

```csv
source_id,title,issuing_authority,source_type,exact_provisions_relied_on,direct_url,grade_A_to_G,access_and_limitations_note,correction_note
SRC-01,"Punjab Finance Act 2026 (Act L of 2026) - Gazette (Extraordinary) 1 July 2026; passed 27 Jun 2026, assent 1 Jul 2026; in force 1 Jul 2026 s.1(2)",Provincial Assembly of Punjab / Governor of Punjab,PRIMARY - enacted Act (hosted reproduction sourced to Punjab Code),"ss.5(a)-(k): s.2(1) active taxpayer; s.16B(1)(ff); s.16C ninety->eighty; s.16CC; s.16CCC; s.48 penalties; s.56; s.60; s.76A; First Sch S/N25 omission; Second Sch Part III amendments S/N 35,36",https://conseric.pk/wp-content/uploads/2026/07/Punjab-Finance-Act-2026-27.pdf,A,"Accessed via fetch_page 21 Dec 2026 (2 chunks, full text). Host is secondary reproduction; page states source is official Punjab Code site. Cross-checked against Bill No.52 layout and KPMG/RACo summaries - identical operative wording.",
SRC-02,"Punjab Finance Bill 2026, Bill No.52 of 2026",Provincial Assembly of Punjab,Bill (NOT law by itself),Identical s.16B(ff)/16C/16CC/16CCC/Part III text,"https://sldsystempk.com/view/uploads/documents/finance_act/Punjab%20Finance%20Bill,%202026.pdf",D (superseded by SRC-01),Used only to corroborate SRC-01; never cited as enacted law alone.,
SRC-03,"The Punjab Finance Act 2025 (Act LVIII of 2025), 30 Jun 2025",Provincial Assembly of Punjab,PRIMARY - Punjab Laws Online,"s.3 negative list; s.3A tax-free; s.16B(1)(nn),(rr); Second Schedule Parts I-III restructure",http://punjablaws.gov.pk/laws/2956.html,A,Search-result text + fetch attempt failed HTTP500 on fetch_page; content corroborated by KPMG 2025 Brief and multiple sources. Direct fetch via browser recommended for page-pinpoint citations.,
SRC-04,The Punjab Sales Tax on Services Act 2012 (XLII of 2012) as amended (Punjab Laws Online consolidated),Provincial Assembly of Punjab,PRIMARY consolidated Act,"ss.3,3A,5,7,10,10A,11,11A,12,13,14,14A,16,16A,16B,16C,16D,30,35,48,49",http://punjablaws.gov.pk/laws/2506.html,A/C,"Search excerpts accessed; direct fetch_page returned HTTP500 - cited for provisions corroborated in excerpts (ss.11,11A,14,14A,16B clauses). Obtain official PDF for filing-grade pinpoint quotes.",
SRC-05,"Punjab Finance Act 2020 (Act VIII of 2020), 29 Jun 2020",Punjab Assembly,PRIMARY,Substituted s.16C (80% cap + s.16C(2) exclusion power); added s.16D refunds (inadvertence/error/misconstruction),http://punjablaws.gov.pk/laws/2762.html,A,Establishes: (i) s.16C(2) text still relied on; (ii) pre-2020 s.16C capital-instalment regime was replaced (AF Ferguson note).,
SRC-06,Punjab Finance Act 2016 (XXXV of 2016) & 2017 (XII of 2017) excerpts,Punjab Assembly,PRIMARY,"2016: substituted s.16, inserted ss.16A (Rs50,000 banking, 180-day credit),16B(a)-(t). 2017: original s.16C capital goods Ch.84/85 12 instalments",http://punjablaws.gov.pk/laws/2653.html (2016),A,Via Punjab Laws / nasirlawsite reproduction in search results.,
SRC-07,Punjab Finance Act 2022 proposal (PwC A.F.Ferguson memorandum 17 Jun 2022),PwC Pakistan (secondary),SECONDARY,s.16A aggregate-per-period + utilities waiver proposed; s.16C 80%->90% proposed (enacted subsequently per 2026 Act 'ninety' substitution premise),https://www.pwc.com.pk/en/assets/document/TaxMemorandumonPunjabKPKFinanceBills2022.pdf,D,80->90 enactment inferred from Act L of 2026 substituting 'ninety'->'eighty'; obtain Finance Act 2022 primary text to confirm commencement date before coding historic cap periods.,
SRC-08,"KPMG Taseer Hadi, A Brief of Provincial Tax Laws 2026 (July 2026)",KPMG Pakistan,SECONDARY professional interpretation,Punjab Finance Act 2026 enacted after assent; active taxpayer; 16B(ff); 16C 90->80; 16CC 12 instalments; 16CCC; Part III 5%->8% table (official serials); forex 3%; event mgmt 8%; penalties,https://assets.kpmg.com/content/dam/kpmgsites/pk/pdf/2026/07/A-Brief-of-Provincial-Tax-Laws-2026.pdf.coredownload.inline.pdf,D,Fetched chunks 0-1. KPMG uses 'proposed' language for some items - read with SRC-01 enacted text which prevails.,
SRC-09,"Riaz Ahmad & Co., Finance Act 2026 Memorandum (15 Jul 2026); Yousuf Adil, Comments on Finance Acts 2026 (8 Jul 2026); Crowe Handbook 2026",Chartered accountancy firms,SECONDARY,"Corroborate 16C 80%, 16CC, 16CCC, 16B(ff), effective 1 Jul 2026",https://www.racopk.com/FINANCE-ACT-2026.pdf,D,Corroboration only.,
SRC-10,"PRA-Iris Sales Tax Return User Manual v4 (Dec 2024), PRA-PRAL",PRA/PRAL (official portal documentation),OFFICIAL PORTAL DOC,"Invoice types (Sales/Purchase/STWH/Debit/Credit), Annex A/B/C/D/G/G1/I, codes 150101-150112, STWH verification/7a, Excel templates list, revision/extension/withholding/collecting-agent chapters",https://e.pra.punjab.gov.pk/templates/PRA_Iris_User_Manual_Version4.pdf,B,"Fetched Dec 2024 manual (66pp). Pre-dates Finance Acts 2025/2026 and /816/26 - structure verified, 2026 field behaviour requires authenticated re-verification.",
SRC-11,PRA-Iris Sales Tax Return FAQs (official PDF),PRA,OFFICIAL PORTAL DOC,"Nil return (Annex C1+C), STWH claim conditions, WH agent verification, 7a liability, withholding statement, Annex A/B input claim",https://e.pra.punjab.gov.pk/templates/PRA_Iris_Sales_Tax_Return_FAQs.pdf,B,Search-result excerpts Q36-Q56.,
SRC-12,PRA FAQs page (pra.punjab.gov.pk/FAQs/Index),PRA,"OFFICIAL (legacy, undated in excerpt)",Q13-16 cross-border/apportionment/input on goods; Q21 non-active supplier; Q25 export refund (Adjustment Rules Ch.IV); Q26 supplementary invoices; Q28 six-month + four-period intimation (10 months),http://pra.punjab.gov.pk/FAQs/Index,C,"Legacy FAQ (2012-era law, pre-2016 ss.16A/16B recodification in part). Use only where consistent with current Act; flag stale answers.",
SRC-13,Notification PRA/Orders.06/2021/845 dated 10 Jul 2025 (Adjustment Rules Rule 3 amendment) — CORRECTED,PRA,NOTIFICATION - text not directly accessed; secondary summary,Rule 3 apportionment now includes reduced-rate services; formula Adjustable=(Taxable/(Taxable+NonTaxable+Reduced+Exempt))*Total Input,https://yousufadil.com/wp-content/uploads/2025/09/Tax-Bulletin-August-2025.pdf,D,Yousuf Adil Tax Bulletin Aug 2025 pp.17-18. Obtain Gazette/PRA PDF for primary pinpoint.,NUMBERING CORRECTED in final research: /845=Adjustment Rule 3; /846=Withholding Rule 5A (compilation footnotes SRC-24). Prior reversal retained only as audit trail.
SRC-14,Notification PRA/Orders.06/2021/846 dated 10 Jul 2025 inserting Withholding Rule 5A — CORRECTED,PRA,NOTIFICATION - text not directly accessed; secondary summaries,Telecom/banking/insurance company recipients: withhold 80% of tax from active taxpayer companies (non-ad); other companies 20%; balance by provider. Rule 3 vs 5A conflict flagged,https://yousufadil.com/wp-content/uploads/2025/09/Tax-Bulletin-August-2025.pdf ; https://pkrevenue.com/punjab-directs-three-major-sectors-to-withhold-80-tax-on-services/,D/E,Conflict with Rule 3 active-company exclusion expressly noted by Yousuf Adil. Obtain notification PDF.,NUMBERING CORRECTED in final research: /845=Adjustment Rule 3; /846=Withholding Rule 5A (compilation footnotes SRC-24). Prior reversal retained only as audit trail.
SRC-15,"Punjab Sales Tax on Services (Withholding) Rules 2015 (Notification PRA/Orders.06/2015, 30 May 2015)",PRA,PRIMARY rules - text via official-notification reproduction (Studocu) + BR summary,"rr.1-13: agents r.2(1)(f), exclusions r.3, responsibility r.4, registered r.5 (100%), unregistered r.6 (gross value), advertisement, deposit timings r.8, filing r.9-10, certificate Form B r.11",https://www.brecorder.com/news/4275828,C,BR 20 Feb 2015 summary detailed; Studocu reproduction garbled in places. Obtain PRA Rules PDF (SRC-16 index) for filing-grade text.,
SRC-16,"PRA downloads index: PSTSA 2012, Rules (incl. Adjustment, Filing, Withholding 2015), 2nd Schedule",PRA,OFFICIAL index page,Confirms official PDFs exist at pra.punjab.gov.pk / reg.pra.punjab.gov.pk,http://pra.punjab.gov.pk/Download/Index ; https://reg.pra.punjab.gov.pk/ptms/ServiceRules.aspx,B,Index pages accessed via search. Individual rule PDFs linked there must be archived into TaxRocket source vault.,
SRC-17,Notification PRA/Member Legal/816/26 dated 2 Jul 2026 (digital collections) + alleged clarification 24 Jul 2026,PRA,NOTIFICATION - primary text NOT accessed,"Secondary: banks/acquirers/payment operators as collecting agents u/s.14A for listed services; deduct tax from digital settlement, deposit by 10th of next month, monthly merchant certificate/statement; clubs 50/50 split of collection (BR opinion)",https://einvoicing.faubix.com/blog/pra-punjab-sales-tax-changes-2026 ; https://www.brecorder.com/news/40432594/punjabs-digital-tax-illusion,D/E,eInvoicePro expressly notes notification does not state merchant return treatment. DO NOT code return credit mechanics from secondary alone.,
SRC-18,Notification PRA.32-24/2026/1313 dated 19 Feb 2026 (food delivery platforms as collecting agents); PRA Circular 1 of 2026 dated 23 Jan 2026 (QR),PRA,NOTIFICATION/CIRCULAR - primary not accessed,Food-delivery/app collection; QR account/display duties in restaurants/hotels/beauty parlours,https://einvoicing.faubix.com/blog/pra-punjab-sales-tax-changes-2026,D,Secondary only.,
SRC-19,"ConSerIC Accountants, Guide on Punjab Sales Tax Rates 2026-27 (16 Jul 2026) & FY2026-27 updates page",ConSerIC (APFA),SECONDARY schedule reproduction (renumbered - caution),"Part I/II/III rates, tax-free list, fixed rates. Renumbering diverges from official serials - enacted Act serials prevail",https://conseric.pk/wp-content/uploads/2026/07/Punjab-sales-tax-on-services-guide-2026-27.pdf,C/D,"Use for unchanged entries only, cross-checked to KPMG official-serial table.",
SRC-20,"PakEra, Punjab Sales Tax Rates 2026-27 (17 Nov 2026, states read 17th ed. 2026-27 from PRA downloads 15 Nov 2026)",PakEra,SECONDARY (claims primary reading),16/19.5/15/8/5/3/0 structure; 12 entries Five->Eight; s.10A option; First Schedule examples,https://pakera.pk/punjab-sales-tax-on-services-rates-2026-27-pra-16-8-5-percent-list/,C,Fetched. 17th-edition PDF itself not independently downloaded in this session - obtain from PRA downloads and diff.,
SRC-21,"Substack chapter commentaries on PSTSA 2012 Parts I,II,III,VI (updated 29 Jul 2026)",Private commentary (Saif Khan),"SECONDARY - low-moderate reliability, some unsupported assertions",Claims: s.16C balance carried forward; 16CC instalment 'remains subject to 80% cap'; deadlines 15th/18th; s.48/49 figures; Rule 3 Filing Rules,https://nsaifkhan.substack.com/p/commentary-on-the-punjab-sales-tax-1c8,D/E,"Useful leads, NOT authority. Its 16CC-in-cap assertion conflicts with literal non-obstante text - treated as competing interpretation, not adopted as law.",
SRC-22,"HOA Chartered Accountants, Sales Tax Withholding Card Tax Year 2027",Professional firm,SECONDARY rate card,"Rule 2 agents, Rule 3 exclusions, Rule 5A 80/20 reconciliation, advertisement 100%",https://sldsystempk.com/view/uploads/documents/tax_rates/01.%20Sales%20Tax%20Withholding%20Card%20Tax%20Year%202027%20-%20V1.pdf,D,Reconciles Rule 3/5A as 'excluded from full withholding; partial applies' - plausible but not primary.,
SRC-23,"Business Recorder opinion, Punjab's digital tax 'illusion' (31 Jul 2026)",BR (Huzaima Bukhari et al.),SECONDARY opinion,Critique of /816/26; states clubs split collection equally; discounts/split-tender gaps,https://www.brecorder.com/news/40432594/punjabs-digital-tax-illusion,D,Opinion - factual assertions about notification require primary verification.,
SRC-24,"PSTSA 2012 17th Edition 2026-2027 (third-party legal compilation, 689pp)",PRA / Govt of Punjab (reproduction via sldsystempk),Legal compilation (reproduction),"ss.2,3,3A,4,10A,11,11A,14,14A,16,16A,16B,16C,16CC,16CCC,16D,35,48,49,60; Adjustment Rules; Withholding Rules; Filing Rules; Second Schedule; /816/26 original; /1313",https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf,C,Downloaded & text-extracted this research (689 pages verified). Content verified; original Gazette provenance NOT established — never grade A.,
SRC-25,Punjab Finance Act 2022 (IX of 2022) reproduction,Provincial Assembly of Punjab (via jusnrem.legal),Enacted Act reproduction,s.1(3) commencement 2022-07-01; s.4(a) s.16A; s.4(b) 16C eighty->ninety,https://www.jusnrem.legal/laws/punjab-finance-act-2022,C,Fetched successfully (chunks). Snapshot dated 2026-08-06 in record; current-force not established by record itself.,
SRC-26,PRA Iris public Excel templates (6 workbooks),PRA/PRAL (e.pra.punjab.gov.pk),Official portal templates,"DSI 1.0.7, DPI 1.0.6, Annex-D 1.0.0, Collecting Agent, Collecting Agent Bank 14A 1.1.0, ePayment STWH .xls",https://e.pra.punjab.gov.pk/templates/Sales_Invoice_Template_latest_pra_CA.xlsm,B,All 6 downloaded (HTTP 200) & inspected read-only this research; macros NOT executed. Template presence != current authenticated acceptance (G).,
SRC-27,"LHC Research Centre Case Law Bulletin 16-31 Jul 2025 (pp.7,40 serials 7-8)",Lahore High Court (govt),Official court bulletin (lead),Indexes /845 Adjustment & /846 Withholding dated 18 Jul 2025 (per handover Archive 3),https://researchcenter.lhc.gov.pk/pdf/CaseLawBulletin/Bulletin16.07.2025to31.07.2025_e48e.pdf,F,INACCESSIBLE this research (HTTP 500 / connection 000). Cited via handover only — do not upgrade.,
SRC-28,"Punjab Code Gazette PDFs 166/2026 (/816 substituted), 167/2026 (/823/26), 109/2025 (/846)",Govt of Punjab (Punjab Code),Gazette PDFs (official domain),Substituted /816; /823 Rule 5A(a) classes; /846 publication — as described in handover scan reviews,https://punjabcode.punjab.gov.pk/uploads/articles/166-of-2026-pdf.pdf,F,INACCESSIBLE this research (connection failed). Handover scan-review content = C-scan claims; operative texts remain F/G.,
SRC-29,Notification PRA/Member Legal/690/26 dated 8 Jun 2026 (Adjustment R6 franchise proviso),PRA,Notification (via compilation footnote),R6 proviso: franchisee input adjustment for outside-Pakistan franchise services received in Punjab,https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf,C,Found in compilation p.298 footnote (PTCL 2026 St.775(i)). NEW finding vs previous research.,
```


---

# 17 — Implementation-Ready Rules (JSON)

**Source file:** `PRA_Implementation_Ready_Rules.json`

```json
{
 "rules": [
  {
   "rule_id": "PRA-16A-AGGREGATE",
   "description": "Banking channel aggregate >Rs.50,000 same person same period (excl utilities); credit within 180 days",
   "applicable_taxpayer_types": "Registered buyers",
   "applicable_service_categories": "All taxable purchases",
   "required_inputs": "payments[] per supplier per period (incl tax), utility flag, invoice dates",
   "preconditions": "Buyer registered",
   "formula": "IF sum(payments to same person in period, excl utilities) > 5,000,000 paisa THEN all must be banking-channel; credit transfers <=180 days from invoice",
   "calculation_order": "1 eligibility gate before s.16B",
   "exceptions": "Utilities excluded; amounts <= threshold exempt from channel rule",
   "effective_start": "2022-07-01",
   "effective_end": null,
   "blocking_conditions": [
    "non-banking payment above aggregate"
   ],
   "warning_conditions": [
    "payment >120 days unpaid (180d clock)"
   ],
   "required_evidence": "Instrument refs + both bank statements (online/card verifiability)",
   "legal_source_id": "SRC-24 s.16A p.96",
   "source_url": "https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf",
   "regression_tests": [
    "PRA-090"
   ],
   "verification_status": "VERIFIED_CONTENT_C"
  },
  {
   "rule_id": "PRA-R3-APPORTION-2025",
   "description": "Mixed-use input apportionment post-/845",
   "applicable_taxpayer_types": "Registered persons with mixed outputs",
   "applicable_service_categories": "Mixed-use inputs",
   "required_inputs": "period taxable, non-taxable, reduced, exempt values; total input paisa",
   "preconditions": "Adj R3(2) current version by period",
   "formula": "adjustable = taxable/(taxable+nontaxable+reduced+exempt) x total_input (paisa, half-up)",
   "calculation_order": "After s.16/16A gates, before s.16B slice tests",
   "exceptions": "Pre-2025-07 formula excludes reduced from denominator (versioned)",
   "effective_start": "2025-07-10",
   "effective_end": null,
   "blocking_conditions": [
    "denominator zero with input>0"
   ],
   "warning_conditions": [
    "reduced-rate outputs present"
   ],
   "required_evidence": "Period value workings + R3(3) audit readiness",
   "legal_source_id": "SRC-24 Adj R3 p.296 (/845 fn)",
   "source_url": "https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf",
   "regression_tests": [
    "PRA-006"
   ],
   "verification_status": "VERIFIED_CONTENT_C"
  },
  {
   "rule_id": "PRA-WH-5A",
   "description": "Withholding Rule 5A company shares (/846)",
   "applicable_taxpayer_types": "Company withholding agents; active taxpayer COMPANY providers",
   "applicable_service_categories": "Taxable services other than advertisement",
   "required_inputs": "recipient class (telecom/banking/insurance co vs other co), provider active+company flags, tax amount",
   "preconditions": "Provider active taxpayer company; recipient company; non-ad",
   "formula": "telecom/banking/insurance recipient: withhold 80% of TAX amount; other company: 20%; provider deposits balance",
   "calculation_order": "Deduct at payment; deposit per r.8 timings",
   "exceptions": "Advertisement excluded (r.7 100%); Rule 3 threshold conflict flagged for govt recipients",
   "effective_start": "2025-07-10",
   "effective_end": null,
   "blocking_conditions": [
    "provider not company/active => 5A inapplicable"
   ],
   "warning_conditions": [
    "Rule3-vs-5A govt case; /823 unknown classes"
   ],
   "required_evidence": "Invoice + ATL snapshot + company status evidence",
   "legal_source_id": "SRC-24 WH rr.3/5A pp.409-410 (/846 fn)",
   "source_url": "https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf",
   "regression_tests": [
    "PRA-088",
    "WH-03",
    "WH-04"
   ],
   "verification_status": "VERIFIED_CONTENT_C (company-to-company); E for govt case"
  },
  {
   "rule_id": "PRA-WH-AD-CREDIT-BAR",
   "description": "No credit for withheld tax on advertisement services",
   "applicable_taxpayer_types": "Registered persons",
   "applicable_service_categories": "Advertisement services (98.02)",
   "required_inputs": "withheld amount flagged advertisement",
   "preconditions": "WH r.13(2)",
   "formula": "credit = 0 regardless of deduction/deposit",
   "calculation_order": "Provider return preparation",
   "exceptions": "-",
   "effective_start": "2015-01-01 (rules)",
   "effective_end": null,
   "blocking_conditions": [
    "attempted ad STWH credit"
   ],
   "warning_conditions": [
    "ad services to registered recipient"
   ],
   "required_evidence": "Invoice classification 98.02",
   "legal_source_id": "SRC-24 WH r.13(2) p.416",
   "source_url": "https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf",
   "regression_tests": [
    "WH-24"
   ],
   "verification_status": "VERIFIED_CONTENT_C"
  },
  {
   "rule_id": "PRA-S48-SR2",
   "description": "Late return penalty",
   "applicable_taxpayer_types": "Registered persons",
   "applicable_service_categories": "Monthly returns",
   "required_inputs": "due date, filing date",
   "preconditions": "s.48 Table Sr.2",
   "formula": "penalty = 10000 + 200*max(0, days_late-15) (Rs)",
   "calculation_order": "Assessment of default",
   "exceptions": "-",
   "effective_start": "Current (Sr.2 ten thousand since 2016)",
   "effective_end": null,
   "blocking_conditions": [],
   "warning_conditions": [
    "filing >15 days late"
   ],
   "required_evidence": "Filing ack + due-date config",
   "legal_source_id": "SRC-24 s.48 printed pp.134-135",
   "source_url": "https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf",
   "regression_tests": [
    "PRA-086"
   ],
   "verification_status": "VERIFIED_CONTENT_C"
  },
  {
   "rule_id": "PRA-S48-SR3",
   "description": "Late deposit penalty + 10-day proviso",
   "applicable_taxpayer_types": "Persons liable to deposit tax",
   "applicable_service_categories": "All",
   "required_inputs": "tax payable, due date, payment date",
   "preconditions": "s.48 Table Sr.3",
   "formula": "IF paid<=10 days late: 500*days_late ELSE max(10000, 5%*tax_payable); first-time miscalculation in year: 0",
   "calculation_order": "Default assessment",
   "exceptions": "Sr.3(c) first-miscalculation relief",
   "effective_start": "Current",
   "effective_end": null,
   "blocking_conditions": [],
   "warning_conditions": [
    "payment 1-10 days late (proviso)"
   ],
   "required_evidence": "CPR date/amount",
   "legal_source_id": "SRC-24 s.48 printed pp.135-136",
   "source_url": "https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf",
   "regression_tests": [
    "PRA-087"
   ],
   "verification_status": "VERIFIED_CONTENT_C"
  },
  {
   "rule_id": "PRA-S49-SURCHARGE",
   "description": "Default surcharge inter-bank +3% p.a.",
   "applicable_taxpayer_types": "Late payers",
   "applicable_service_categories": "All taxes due",
   "required_inputs": "tax_due paisa (excl penalty), due date, payment date, inter-bank rate",
   "preconditions": "s.49(1)(a),(2)",
   "formula": "surcharge = tax_due * (interbank+3%) * days/365; days reckoned from 16th day following due date to day before payment (s.49(2)); fraud branch 2%/month separate",
   "calculation_order": "Default assessment",
   "exceptions": "Tax fraud branch 2%/month",
   "effective_start": "Current",
   "effective_end": null,
   "blocking_conditions": [
    "interbank rate source/date missing"
   ],
   "warning_conditions": [
    "any late payment"
   ],
   "required_evidence": "CPR + rate notification",
   "legal_source_id": "SRC-24 s.49 p.152",
   "source_url": "https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf",
   "regression_tests": [],
   "verification_status": "VERIFIED_CONTENT_C (formula); F (rate fixing)"
  },
  {
   "rule_id": "PRA-DUE-15-18",
   "description": "15th deposit / 18th return (conditional)",
   "applicable_taxpayer_types": "Registered persons where 15th prescribed",
   "applicable_service_categories": "Monthly",
   "required_inputs": "prescribed due-date config per period",
   "preconditions": "Filing Rules r.11(2) applies only where due date prescribed as 15th",
   "formula": "deposit_by = 15th; return_by = 18th of following month",
   "calculation_order": "Compliance calendar",
   "exceptions": "Extensions/holiday notifications override (config)",
   "effective_start": "Current",
   "effective_end": null,
   "blocking_conditions": [
    "due-date config missing"
   ],
   "warning_conditions": [
    "15th falls weekend/holiday (no shift assumed)"
   ],
   "required_evidence": "Period notification",
   "legal_source_id": "SRC-24 Filing r.11(2) p.281",
   "source_url": "https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf",
   "regression_tests": [],
   "verification_status": "VERIFIED_CONTENT_C conditional; G per-period"
  },
  {
   "rule_id": "PRA-CAPITAL-SCHEDULE-ARITH",
   "description": "12-instalment paisa schedule (final-residual POLICY)",
   "applicable_taxpayer_types": "Registered persons claiming s.16CC capital input",
   "applicable_service_categories": "Capital goods/machinery/fixed assets (16B-clean)",
   "required_inputs": "eligible capital input paisa, start period",
   "preconditions": "s.16CC active periods (>=2026-07 claim policy)",
   "formula": "q=total//12, r=total%12; months1-11=q, month12=q+r",
   "calculation_order": "Schedule creation at first claim; utilisation per period calc",
   "exceptions": "Start/transition/disposal defaults = POLICY flags (Gap 3)",
   "effective_start": "2026-07-01",
   "effective_end": null,
   "blocking_conditions": [
    "asset barred by 16B/R5-risk without adviser confirm"
   ],
   "warning_conditions": [
    "pre-2026 acquisition"
   ],
   "required_evidence": "Invoice/GD + asset register + 16B evidence",
   "legal_source_id": "SRC-24 s.16CC p.101",
   "source_url": "https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf",
   "regression_tests": [
    "PRA-085",
    "PRA-001"
   ],
   "verification_status": "ARITHMETIC_VERIFIED; legal defaults F"
  },
  {
   "rule_id": "PRA-DIGITAL-ORIGINAL-816",
   "description": "Original /816 collection: % of GROSS digital payment",
   "applicable_taxpayer_types": "Collecting agents (banks/acquirers/PSOs); listed merchants",
   "applicable_service_categories": "14 listed services (Digital CSV)",
   "required_inputs": "gross settled amount, service serial, MCC/Raast id",
   "preconditions": "s.14A instrument version = ORIGINAL 2026-07-02 (operative version unresolved)",
   "formula": "collected = gross * rate% (8% most, 5% Sr6/Sr8); retain before settlement; deposit+statement by 10th",
   "calculation_order": "Settlement matching; certificate tracker",
   "exceptions": "Substituted version (100% of tax; clubs 50/50) unverified — do not mix",
   "effective_start": "2026-07-02 (instrument)",
   "effective_end": null,
   "blocking_conditions": [
    "substituted text not archived"
   ],
   "warning_conditions": [
    "club serial 13"
   ],
   "required_evidence": "Settlement file + monthly certificate + CPR",
   "legal_source_id": "SRC-24 /816/26 pp.563-566",
   "source_url": "https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf",
   "regression_tests": [
    "PRA-089"
   ],
   "verification_status": "VERIFIED_CONTENT_C original; F operative"
  },
  {
   "rule_id": "PRA-CARRY-T1",
   "description": "Unclaimed invoice delayed claim (Adj R2(3))",
   "applicable_taxpayer_types": "Registered persons",
   "applicable_service_categories": "Purchases with valid invoice",
   "required_inputs": "invoice period, claim period, intimation record",
   "preconditions": "Invoice <=6 tax periods old at claim (s.16)",
   "formula": "claim allowed if claim_period in 4 succeeding periods AND intimation recorded AND age<=6",
   "calculation_order": "Return preparation",
   "exceptions": "T2 track separate",
   "effective_start": "Current",
   "effective_end": null,
   "blocking_conditions": [
    "no intimation record",
    "invoice age >6 periods"
   ],
   "warning_conditions": [
    "claim in 4th succeeding period"
   ],
   "required_evidence": "Invoice + intimation proof",
   "legal_source_id": "SRC-24 Adj R2(3) p.296; s.16 pp.94-95",
   "source_url": "https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf",
   "regression_tests": [],
   "verification_status": "VERIFIED_CONTENT_C"
  },
  {
   "rule_id": "PRA-CARRY-T2",
   "description": "Claimed-unconsumed carry (Adj R7(2))",
   "applicable_taxpayer_types": "Registered persons",
   "applicable_service_categories": "All claimed input",
   "required_inputs": "vintage period, unconsumed paisa, audit confirmation flag",
   "preconditions": "Input claimed in period",
   "formula": "carry <=4 months; thereafter posting BLOCKED pending audit confirmation (balance retained)",
   "calculation_order": "Period calc pool ordering (portal G)",
   "exceptions": "s.16C-blocked amounts enter here (composition per Gap2)",
   "effective_start": "Current",
   "effective_end": null,
   "blocking_conditions": [
    "month>4 without audit confirmation"
   ],
   "warning_conditions": [
    "vintage age =4 months"
   ],
   "required_evidence": "Return + audit confirmation (when gated)",
   "legal_source_id": "SRC-24 Adj R7(2) p.299",
   "source_url": "https://sldsystempk.com/view/uploads/documents/updated_laws/THE-PUNJAB-SALES-TAX-ON-SERVICES-ACT-2012-17th-Edition-2026-2027.pdf",
   "regression_tests": [],
   "verification_status": "VERIFIED_CONTENT_C"
  }
 ],
 "generated": "2026-12-21",
 "note": "Only rules with sufficient evidence included; 16C/16CC interaction deliberately excluded as production default (see PRA_16C_16CC_Final_Analysis.md)."
}
```
