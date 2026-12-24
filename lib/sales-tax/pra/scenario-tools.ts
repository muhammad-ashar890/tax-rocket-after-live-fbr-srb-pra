/**
 * Isolated arithmetic and date references, never a PRA return engine.
 * No legal applicability or portal status is inferred by this module.
 */
export const PRA_REFERENCE_VERSION = "user-compilation-2026-27-reviewed-2026-12-05";
export const PRA_REFERENCE_RATES = [
  { label: "General taxable services", rate: "16%", conditions: "Subject to specific entries, exemptions and notifications.", source: "User-supplied 2026–27 compilation, Second Schedule Part I, PDF p. 208 onward." },
  { label: "Listed IT services — development persons", rate: "0%", conditions: "Only qualifying software or IT-based system development persons; no input adjustment in this entry.", source: "User-supplied 2026–27 compilation, Second Schedule Part III S.No. 8, PDF pp. 219–220." },
  { label: "Other services in listed IT entry", rate: "5%", conditions: "Other services within that entry; no input adjustment in this entry. Secondary summaries conflict on the rate; verify the official law and notifications for the period.", source: "User-supplied 2026–27 compilation, Second Schedule Part III S.No. 8, PDF pp. 219–220." },
  { label: "Specified hotels / restaurants", rate: "8%", conditions: "Qualifying card, wallet or QR payments under the applicable entry; no input adjustment. Other payments listed at 16%. Conditions and later notices require review.", source: "User-supplied 2026–27 compilation, Second Schedule Part III S.Nos. 1, 4, PDF pp. 213–216." },
  { label: "Goods carriage by rail or road — listed services", rate: "15%", conditions: "Only the listed carriage-of-goods entry, subject to classification and conditions; review reciprocal input adjustment and current notices.", source: "Punjab Finance Act 2025, Second Schedule Part I S.No. 2; user-supplied 2026–27 compilation Part I. Period-specific law must be checked." },
  { label: "Telecommunication — listed services", rate: "19.5%", conditions: "Only qualifying services in the telecom entry; exceptions, classification and current notices require review.", source: "Punjab Finance Act 2025, Second Schedule Part I S.No. 3; user-supplied 2026–27 compilation Part I. Period-specific law must be checked." },
] as const;

// Money: up to 15 integer digits, 2 decimal places. Rate: percentage, 2 decimal places.
function parseMoney(value: string): bigint | null {
  const match = /^(\d{1,15})(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!match) return null;
  return BigInt(match[1]) * 100n + BigInt((match[2] || "").padEnd(2, "0"));
}
function parseRate(value: string): bigint | null {
  const match = /^(\d{1,3})(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!match) return null;
  const rate = BigInt(match[1]) * 100n + BigInt((match[2] || "").padEnd(2, "0"));
  return rate <= 10000n ? rate : null;
}
function formatPaisa(value: bigint): string {
  const rupees = (value / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${rupees}.${(value % 100n).toString().padStart(2, "0")}`;
}
function roundHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (numerator + denominator / 2n) / denominator;
}

export type PraInputCap = 80 | 90;
export type PraCapReference = { ok: true; percent: PraInputCap; label: string; source: string } | { ok: false; error: string };
/** Restricted research windows, not legal applicability or a complete version history. */
export function praConditionalCapReference(start: string, end: string): PraCapReference {
  if (!validIsoDate(start) || !validIsoDate(end) || start > end) return { ok: false, error: "Enter a valid working period before using the cap illustration." };
  if (start >= "2025-07-01" && end <= "2026-06-30") return {
    ok: true, percent: 90, label: "2025–26 research reference",
    source: "Punjab Laws government search index, section 16C (90%); 2026–27 user compilation PDF p. 99 footnote and reproduced Punjab Finance Act 2026 describe a change from 90% to 80%. Direct official page access and later notices require verification.",
  };
  if (start >= "2026-07-01" && end <= "2027-06-30") return {
    ok: true, percent: 80, label: "2026–27 research reference",
    source: "User-supplied 2026–27 compilation, section 16C, PDF pp. 98–99; Punjab Finance Act 2026 reproduced by a third party. Official provenance and later notices require verification.",
  };
  return { ok: false, error: "The period is outside the research windows or crosses the July 2026 boundary. Cap illustration is unavailable; verify the law for each period." };
}

export type PraScenarioResult = { ok: true; value: string; rate: string; tax: string; valuePlusTax: string; cap80?: string; cap90?: string; lesserInput?: string } | { ok: false; error: string };
// Default preserves existing internal 80% illustration calls; UI supplies an explicit period-specific reference.
export function calculatePraScenario(value: string, rate: string, eligibleInput: string, includeCap: boolean, capPercent: PraInputCap = 80): PraScenarioResult {
  const base = parseMoney(value);
  const rateBasisPoints = parseRate(rate);
  if (base === null) return { ok: false, error: "Enter a non-negative value with up to 15 integer digits and 2 decimals, without commas." };
  if (rateBasisPoints === null) return { ok: false, error: "Enter a rate from 0 to 100 percent, with up to 2 decimals." };
  const tax = roundHalfUp(base * rateBasisPoints, 10000n);
  const result: PraScenarioResult = { ok: true, value: formatPaisa(base), rate: rate.trim(), tax: formatPaisa(tax), valuePlusTax: formatPaisa(base + tax) };
  if (includeCap) {
    const input = parseMoney(eligibleInput);
    if (input === null) return { ok: false, error: "Enter the assumed eligible input with up to 15 integer digits and 2 decimals, without commas." };
    // This is a scenario approximation, not an authoritative statutory rounding rule.
    if (capPercent !== 80 && capPercent !== 90) return { ok: false, error: "Unsupported cap reference." };
    const cap = roundHalfUp(tax * BigInt(capPercent), 100n);
    if (capPercent === 80) result.cap80 = formatPaisa(cap);
    else result.cap90 = formatPaisa(cap);
    result.lesserInput = formatPaisa(input < cap ? input : cap);
  }
  return result;
}

export type PraApportionmentResult = { ok: true; totalValue: string; proportionalInput: string } | { ok: false; error: string };
/** Rule 3(2) arithmetic example only, never an eligibility determination. */
export function calculatePraApportionment(taxable: string, nonTaxable: string, reduced: string, exempt: string, input: string): PraApportionmentResult {
  const values = [taxable, nonTaxable, reduced, exempt, input].map(parseMoney);
  if (values.some((value) => value === null)) return { ok: false, error: "Enter all five amounts, including zero, with up to 15 integer digits and 2 decimals, without commas." };
  const [t, n, r, e, i] = values as bigint[];
  const total = t + n + r + e;
  if (total === 0n) return { ok: false, error: "The sum of service values must be greater than zero." };
  return { ok: true, totalValue: formatPaisa(total), proportionalInput: formatPaisa(roundHalfUp(i * t, total)) };
}
export type PraCapitalResult = { ok: true; floorPerMonth: string; remainderPaisa: string } | { ok: false; error: string };

// Gazette 166, pp. 600-601. Serial numbers identify collection categories, not tax rates.
export const PRA_COLLECTION_SERVICES = [
  "Restaurants and food outlets", "Hotels, motels and guest houses", "Marriage halls and lawns",
  "Catering", "Event management", "Beauty and personal care", "Tour operators and travel agents",
  "Fashion designers", "Rent-a-car and passenger vehicles", "Health clubs, gyms and recreation",
  "Laundry and dry cleaning", "Skin, laser and cosmetic clinics", "Clubs and membership services",
  "Cable TV operators",
] as const;

export function praTaxSplit(tax: string, branch: string, month: string, actual = "", paymentDate = "") {
  const amount = parseMoney(tax);
  if (amount === null) return { error: "Check the recorded invoice tax." } as const;
  const digital = /^digital:([1-9]|1[0-4])$/.exec(branch);
  const percent = digital ? (digital[1] === "13" ? 50 : 100)
    : branch === "specified" || branch === "extended" ? 80 : branch === "other" ? 20 : null;
  if (!percent) return { error: "Review applicability separately. No split calculated." } as const;
  const earliest = digital || branch === "extended" ? "2026-07" : "2025-07";
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || month < earliest)
    return { error: "Check the period. This notification may not apply." } as const;
  if (month === earliest) {
    const boundary = digital ? "2026-07-28" : branch === "extended" ? "2026-07-03" : "2025-07-10";
    if (!validIsoDate(paymentDate) || !paymentDate.startsWith(month) || paymentDate < boundary)
      return {error: "Check the payment or settlement date against " + boundary + " before applying this rule."} as const;
  }
  const [year, m] = month.split("-").map(Number);
  const due = digital ? new Date(Date.UTC(year, m, 10)).toISOString().slice(0, 10) : null;
  const share = roundHalfUp(amount * BigInt(percent), 100n);
  const recorded = parseMoney(actual);
  const comparison = !actual.trim() ? "" : recorded === null ? "Enter a valid non-negative amount in PKR."
    : recorded === share ? "Amounts match. Verify deposit separately."
    : recorded > share ? "Above preview by PKR " + formatPaisa(recorded - share)
    : "Below preview by PKR " + formatPaisa(share - recorded);
  return { percent, agent: formatPaisa(share), provider: formatPaisa(amount - share), due,
    comparison, rounded: amount * BigInt(percent) % 100n !== 0n } as const;
}
/** 12-way arithmetic only; no legal rounding or installment timing is inferred. */
export function calculatePraCapitalSplit(input: string): PraCapitalResult {
  const amount = parseMoney(input);
  if (amount === null) return { ok: false, error: "Enter a non-negative input amount with up to 15 integer digits and 2 decimals, without commas." };
  return { ok: true, floorPerMonth: formatPaisa(amount / 12n), remainderPaisa: (amount % 12n).toString() };
}

function validIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
export type PraDateReference = { ok: true; annexC: string; payment: string; returnDate: string } | { ok: false; error: string };
/** Show conditional next-month dates only for one complete calendar month. */
export function praConditionalDateReferences(start: string, end: string): PraDateReference {
  if (!validIsoDate(start) || !validIsoDate(end) || start > end) return { ok: false, error: "Enter a valid working period." };
  if (start < "2026-07-01" || end > "2027-06-30") return { ok: false, error: "This reference is limited to the compilation’s 2026–27 edition label; it does not establish legal effective dates. Check the relevant period’s law and notices." };
  const year = Number(start.slice(0, 4)); const month = Number(start.slice(5, 7));
  if (year < 1900 || year > 9998 || start.slice(8, 10) !== "01") return { ok: false, error: "Date references require one complete calendar-month working period." };
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (end !== `${start.slice(0, 7)}-${String(lastDay).padStart(2, "0")}`) return { ok: false, error: "Date references require one complete calendar-month working period." };
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  const prefix = `${nextYear}-${String(nextMonth).padStart(2, "0")}`;
  return { ok: true, annexC: `${prefix}-10`, payment: `${prefix}-15`, returnDate: `${prefix}-18` };
}

// Local scenarios only. Dates are civil dates, independent of the browser time zone.
function praDateDay(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const ms = Date.parse(value + "T00:00:00Z");
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === value ? ms / 86400000 : null;
}

export function praDelayEstimate(kind: "return" | "payment", due: string, actual: string,
  tax = "", annualRate = "", relief = false) {
  const start = praDateDay(due), finish = praDateDay(actual);
  if (start === null || finish === null) return { error: "Enter valid due and actual dates." } as const;
  const days = Math.max(0, finish - start);
  if (kind === "return") {
    const base = days ? 1000000n : 0n;
    return { days, penalty: formatPaisa(base + BigInt(Math.max(0, days - 15)) * 20000n),
      alternative: days > 15 ? formatPaisa(base + BigInt(days) * 20000n) : null } as const;
  }
  const principal = parseMoney(tax);
  if (principal === null || principal === 0n) return { error: "Enter tax due above zero without penalties or commas." } as const;
  const percent = roundHalfUp(principal * 5n, 100n);
  const penalty = relief ? 0n : days <= 10 ? BigInt(days) * 50000n : percent > 1000000n ? percent : 1000000n;
  const surchargeDays = Math.max(0, days - 16);
  const rate = parseRate(annualRate);
  const surcharge = !surchargeDays ? "0.00" : rate === null ? null :
    formatPaisa(roundHalfUp(principal * (rate + 300n) * BigInt(surchargeDays), 3650000n));
  return { days, penalty: formatPaisa(penalty), surchargeDays, surcharge } as const;
}

export function praLocationReview(origin: string, use: string, resident: string) {
  const places = ["punjab", "province", "foreign"];
  if (!places.includes(origin) || !places.includes(use) || !["yes","no"].includes(resident))
    return "Confirm the supplying establishment, recipient residence and place of use. Collect the contract and delivery evidence before deciding.";
  if (origin === "punjab") {
    if (use === "foreign") return "Export review (section 4). Verify overseas delivery, use and foreign receipts through declared banking channels. Do not assume zero rating.";
    if (use === "province") return "Cross-province supply. Check the supplying branch, destination rules, invoice tax and any other provincial return. Separate turnover for input review.";
    return "Punjab provider review (sections 3 and 11). Check service classification, exemptions, registration and output tax on the invoice.";
  }
  if (use === "punjab" || resident === "yes") {
    if (origin === "foreign") return "Imported service. Review recipient liability and reverse charge under sections 3, 4 and 11. Check consumption, franchise terms and deposit evidence.";
    return "Interprovincial review. Check Punjab residence or use, tax already charged, supplier registration and recipient liability before recording any reverse charge.";
  }
  return "No Punjab connection identified from these answers. Verify branch activity, digital presence and destination evidence before excluding this supply.";
}
