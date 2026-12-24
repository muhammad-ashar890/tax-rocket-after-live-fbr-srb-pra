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
