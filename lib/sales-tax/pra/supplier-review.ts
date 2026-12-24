import { numericPraRegistration } from "./capital-ledger";

type Purchase = {
  id: string; month: string; date: string; number: string; name: string;
  registration: string; total: bigint | null;
  utilityReview?: string; supplierAtl?: string; supplierDeposit?: string; bankReview?: string;
  payments: { date: string; month: string; amount: bigint }[];
};

function day(raw: string) {
  if (!/^\d{4}-\d\d-\d\d$/.test(raw)) return null;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === raw
    ? ms / 86400000 : null;
}

// Review indicators only. No determination of utilities, credit terms or eligibility.
export function supplierReview(purchases: Purchase[], asOf: string) {
  const end = day(asOf);
  if (end === null) throw Error("Invalid review date");
  const selected = asOf.slice(0, 7);
  const groups = new Map<string, { registration: string; name: string; linked: bigint; utility: bigint; unclassified: bigint; open: bigint; unknown: number }>();
  const lines = purchases.map(p => {
    const registration = numericPraRegistration(p.registration) ?? "";
    const key = registration && !/^0+$/.test(registration)
      ? "supplier:" + registration : "invoice:" + p.id;
    const group = groups.get(key) ?? {
      registration: key.startsWith("supplier:") ? registration : "",
      name: p.name, linked: 0n, utility: 0n, unclassified: 0n, open: 0n, unknown: 0,
    };
    groups.set(key, group);
    const issued = day(p.date);
    const age = issued !== null && issued <= end && p.date.startsWith(p.month + "-") ? end - issued : null;
    let linked = 0n, paid = 0n, uncertain = false, late = false;
    for (const payment of p.payments) {
      if (payment.month > selected) continue;
      const date = day(payment.date);
      if (date === null || !payment.date.startsWith(payment.month + "-") ||
          (issued !== null && date < issued) || payment.amount <= 0n) {
        uncertain = true;
        continue;
      }
      if (date > end) continue;
      paid += payment.amount;
      if (payment.month === selected) linked += payment.amount;
      if (age !== null && issued !== null && date - issued > 180) late = true;
    }
    const open = uncertain || p.total === null || p.total < paid ? null : p.total - paid;
    group.linked += linked;
    const utility = p.utilityReview === "SUPPORTED" || p.utilityReview === "MISSING";
    if (utility) group.utility += linked;
    else if (p.utilityReview !== "OTHER") group.unclassified += linked;
    const checks: string[] = [];
    if (p.supplierAtl !== "REPORTED_ACTIVE") checks.push(p.supplierAtl === "REPORTED_INACTIVE" ? "Supplier reported inactive" : "Check supplier ATL");
    if (p.supplierDeposit !== "REVIEWED") checks.push(p.supplierDeposit === "UNPAID" ? "Supplier deposit reported unpaid" : "Check deposit evidence");
    if (p.utilityReview === "MISSING") checks.push("Check registered premises or consumption evidence");
    if (!utility && linked > 0n && p.bankReview !== "REVIEWED") checks.push(p.bankReview === "MISSING" ? "Cash or missing bank evidence" : "Check bank trail");
    if (open === null) group.unknown++;
    else group.open += open;
    const timing = age === null || open === null ? "Check source" :
      open > 0n && age > 180 ? "Over 180 days" : late ? "Payment after 180 days" :
      open === 0n ? "Fully linked" : age === 180 ? "Day 180" :
      age >= 150 ? "Within 30 days of day 180" : "Open";
    return { id: p.id, key, date: p.date, number: p.number, name: p.name, registration: group.registration,
      linked: String(linked), open: open === null ? null : String(open), timing, age, late, checks, utility };
  });
  return {
    asOf, lines,
    suppliers: Array.from(groups, ([key, g]) => ({
      key, registration: g.registration, name: g.name, unknown: g.unknown,
      linked: String(g.linked), open: String(g.open),
      utility: String(g.utility), unclassified: String(g.unclassified), thresholdBase: String(g.linked - g.utility),
      reviewLimit: Boolean(g.registration) && g.linked - g.utility > 5000000n,
    })),
  };
}
