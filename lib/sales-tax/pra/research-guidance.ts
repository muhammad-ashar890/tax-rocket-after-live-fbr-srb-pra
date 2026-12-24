/**
 * Human-review reference only. This is NOT a versioned tax rules engine and
 * must never be used to calculate, validate, approve or file a return.
 * The 2026–27 compilation was supplied by the user; official provenance and
 * subsequent amendments have not been independently verified.
 */
export type PraResearchTopic = {
  id: string;
  title: string;
  reference: string;
  review: string;
  source: string;
  sourceUrl?: string;
};

export const PRA_RESEARCH_CHECKED_ON = "2026-12-21";
export const PRA_RESEARCH_TOPICS: readonly PraResearchTopic[] = [
  {
    id: "classification",
    title: "Service classification and Punjab connection",
    reference: "The 2026–27 compilation describes a general 16% rate, subject to service-specific entries and exceptions. It lists 0% for qualifying software or IT-based system development persons and 5% for other services in the listed IT entry, both without input adjustment.",
    review: "Check the exact service, provider, Punjab nexus, tax period and applicable entry. Foreign receipts or a bank credit alone do not establish taxability, export treatment or a 0% rate.",
    source: "User-supplied 2026–27 compilation, Second Schedule, PDF pp. 208 onward and 219–220. Official provenance and later changes unverified.",
  },
  {
    id: "hospitality",
    title: "Hotels and restaurants: payment method",
    reference: "The 2026–27 compilation lists 8% without input adjustment for qualifying card, wallet or QR payments in the relevant hotel and restaurant entries, and 16% for other payments, subject to entry conditions.",
    review: "Confirm the exact service, payment method and period. Mixed-payment treatment and any later notice require separate review; do not automatically apply a reduced rate.",
    source: "User-supplied 2026–27 compilation, Second Schedule Part III, serial numbers 1 and 4, PDF pp. 213–216. Official provenance and later changes unverified.",
  },
  {
    id: "input",
    title: "Input tax and supporting invoices",
    reference: "A user-supplied Punjab Finance Act 2026 text changes section 16C from 90% to 80%, and inserts section 16CC: 12 equal monthly instalments for capital goods, machinery and fixed assets, notwithstanding section 16C and subject to section 16B.",
    review: "Review valid invoice, taxable use, supplier status, time limits, mixed-use apportionment, exceptions and capital-input treatment. Do not automatically subtract all purchases or assume how the cap and instalments interact.",
    source: "User-supplied Punjab Finance Act 2026 text, section 5(d)–(e), PDF p. 3; compilation sections 16–16CC and Adjustment Rules. Official link supplied by user; later changes and cap interaction require verification.",
    sourceUrl: "https://punjablaws.punjab.gov.pk/uploads/articles/52-of-2026-the-punjab-finance-bill-2026-2-pdf.pdf",
  },
  {
    id: "credit-timing",
    title: "Missed claims and unused input",
    reference: "A missed claim and unused input have different timelines. The reproduced Adjustment Rules describe four succeeding tax periods with Commissioner intimation for a missed claim, and a separate four-month period for unused input followed by audit confirmation.",
    review: "Check the original invoice, claim period and audit evidence separately. Do not combine these windows into an automatic expiry date or assume a right to carry forward a capital instalment.",
    source: "2026-27 legal compilation, Adjustment Rules 2(3) and 7(2), PDF p. 294 and printed p. 299. Confirm current amendments.",
  },
  {
    id: "advertising-credit",
    title: "Advertising services and withholding",
    reference: "The reproduced Withholding Rule 13(2) restricts adjustment or credit for registered persons where tax on advertising services was withheld and paid.",
    review: "Check the service and payment evidence before including any credit. A certificate alone does not settle this question.",
    source: "2026-27 legal compilation, Withholding Rule 13(2), PDF p. 414. Check current applicability.",
  },
  {
    id: "withholding",
    title: "Withholding and deposit evidence",
    reference: "Gazette 109 of 2025 reproduces /846, inserting Rule 5A for specified non-advertising services received from an active-taxpayer provider company. Gazette 167 of 2026 /823 substitutes wording in 5A(a) to add specified Rule 2(1)(f)(i)–(iii) withholding agents alongside banking and insurance companies. Percentages are of tax, not service value.",
    review: "Rule 3 versus Rule 5A remains ambiguous. Verify the transaction period, transition, later amendments, recipient category, provider status and service; seek case-specific advice. Check deduction, deposit and credit separately. No rate or credit is determined here.",
    source: "User-supplied Punjab Gazette 109 of 2025, printed pp. 271–272 (/846); Gazette 167 of 2026, printed pp. 603–604 (/823). Official /823 URL supplied by user; dates, transition and later changes require review.",
    sourceUrl: "https://punjabcode.punjab.gov.pk/uploads/articles/167-of-2026-pdf.pdf",
  },
  {
    id: "collection",
    title: "Digital collecting agents",
    reference: "User-supplied Gazette 166 of 2026 reproduces substituted /816 dated 2 July 2026. For listed taxable services it directs designated agents to collect 100% of the tax; for listed clubs the agent collects 50% and the provider deposits the remaining 50%. It requires collected tax to be retained rather than credited to the provider bank account, and deposit and a collecting statement by the next month’s 10th; a monthly certificate is specified.",
    review: "These are portions of tax, not of the payment. The applicable service rate, scope and transition require review; do not use the older compilation table as a current rate list. Collector statements are not proof of a merchant credit or deposit. No current merchant return field or calculation order is established.",
    source: "User-supplied Punjab Gazette 166 of 2026, printed pp. 599–601, /816 clauses 2–5 and table. The scan bears substituted same number and date; commencement, subsequent notices and current portal mapping remain to be checked.",
  },
  {
    id: "dates",
    title: "Payment, return and Annex C dates",
    reference: "The compilation's Filing Rule 11(2) describes payment by the 15th and return by the 18th where a 15th due date is prescribed. A 2017 PRA notice specifies the 10th for Annex C.",
    review: "These are not calculated deadlines. Verify the actual period, taxpayer class, later amendments, extensions and portal notices; the 2017 notice's continued effect is not independently confirmed.",
    source: "User-supplied 2026–27 compilation, PDF pp. 279 and 469; official 5 July 2017 Annex C notice (historical).",
    sourceUrl: "https://e.pra.punjab.gov.pk/templates/notification_filing_of_annex_c_05_07_2017.pdf",
  },
  {
    id: "nil-revision",
    title: "Nil return, revision and filing proof",
    reference: "PRA's 2024 FAQ describes a nil-return workflow. Reproduced section 35(6) describes 120 days from filing and prior Commissioner permission. Check the apparent conflict with Filing Rule 13 before revising.",
    review: "Check current portal steps and case-specific revision rules. Local review or a PSID is not a submitted return; retain actual submission acknowledgement and payment evidence separately.",
    source: "Official PRA 2024 FAQ Q39–48; user-supplied 2026–27 compilation, Filing Rules 13–14, PDF p. 280. Current portal and later changes unverified.",
    sourceUrl: "https://e.pra.punjab.gov.pk/templates/PRA_Iris_Sales_Tax_Return_FAQs.pdf",
  },
  {
    id: "eims",
    title: "e-IMS is separate from the return",
    reference: "The compilation's e-IMS Rule 3 refers to restaurant turnover of Rs 6 million and other services Rs 10 million or above in FY 2017–18 or a subsequent financial year.",
    review: "Check the rule's scope, relevant turnover, later directions and actual applicability before acting. This workbench does not determine eligibility or connect to e-IMS.",
    source: "User-supplied 2026–27 compilation, e-IMS Rules 3–4, PDF pp. 440–441. Official provenance and later directions unverified.",
    sourceUrl: "https://e.pra.punjab.gov.pk/templates/POS_COMPONENT_and_eIMS_User_Manual.pdf",
  },
];

function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** Edition labels are not legal effective dates: always require period verification. */
export function praResearchPeriodNotice(start: string, end: string): string {
  if (!isIsoDate(start) || !isIsoDate(end) || start > end) {
    return "Select a valid working period and verify every reference against its applicable tax period.";
  }
  if (start < "2026-07-01" || end > "2027-06-30") {
    return "Your working period is partly or entirely outside the compilation's 2026–27 edition label. Do not assume these references apply; verify the law for each period.";
  }
  return "Your working period falls within the compilation's 2026–27 edition label; this does not establish legal effective dates or current validity. Verify the law and notices for the period.";
}
