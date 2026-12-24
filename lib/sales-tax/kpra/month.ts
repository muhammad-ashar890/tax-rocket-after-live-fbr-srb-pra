import rates from "./rates.json";
import type { SrbBankCategory } from "../srb/bank-intelligence";

export const steps = ["Business details", "Authorities", "Return month", "Review setup", "Sales invoices", "Purchase invoices", "Check problems", "Bank Intelligence", "Your figures", "Review return", "Authority Connect"];
export const withholdingCases = {
  none: ["No withholding obligation", 0],
  excluded: ["Excluded service under paragraph 4", 0],
  advertisement: ["Advertisement", 100],
  inactive: ["Unregistered or inactive provider", 100],
  public: ["Government or public sector recipient", 100],
  outside: ["Outside KP and unregistered with KPRA", 100],
  reduced: ["Reduced-rate service subject to full withholding", 100],
  ordinary: ["Other taxable service received as withholding agent", 50],
} as const;
export type WithholdingCase = keyof typeof withholdingCases;
export function withholdingFor(tax: number, treatment: WithholdingCase) {
  return Number((BigInt(tax) * BigInt(withholdingCases[treatment][1]) + 50n) / 100n);
}
export type InputTreatment = "excluded" | "ordinary" | "manual";
export type Invoice = { id: string; direction: "SALES" | "PURCHASE"; number: string; party: string; date: string; value: number; tax: number; rateId: string; eligible: number; basis: string; withheld: number; withholdingCase?: WithholdingCase; inputTreatment?: InputTreatment; supplierId?: string; utilityBill?: boolean; capital?: CapitalPlan };
export type BankRow = { id: string; date: string; description: string; debit: string; credit: string; suggestion: SrbBankCategory; category: SrbBankCategory | null; links: { invoiceId: string; amount: number }[] };
export type Month = { invoices: Invoice[]; statements: { name: string; digest: string; rows: BankRow[] }[]; nilSales: boolean; nilPurchases: boolean; reviewed: boolean };
export function emptyMonth(): Month { return { invoices: [], statements: [], nilSales: false, nilPurchases: false, reviewed: false }; }
export function paisa(text: string) {
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(text.trim())) throw Error("Enter an amount with up to two decimal places.");
  const [whole, fraction = ""] = text.trim().split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}
export const money = (value: number) => (value / 100).toLocaleString("en-PK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export function activeRates(date: string) {
  return rates.filter(r => (!r.Effective_From || r.Effective_From <= date) && (!r.Effective_To || r.Effective_To >= date));
}
// Value is the invoice's tax-exclusive consideration, in paisa.
export function invoiceTax(rule: (typeof rates)[number] | undefined, value: number, date: string): number | null {
  if (!rule || !rule.Effective_From || (rule.Effective_From === "2026-05-13" && date < "2026-05-18")) return null;
  if (rule.Rate_Type === "Exemption") return 0;
  const simpleBase = /^(Value|Value of taxable service|Value of banking service charges|Value\/charges|Fee\/commission\/spread\/markup\/charge)$/i.test(rule.Tax_Base);
  const percent = /^(\d+)(?:\.(\d{1,2}))?%$/.exec(rule.Rate);
  if (!simpleBase || !percent || !/ad valorem/i.test(rule.Rate_Type)) return null;
  const bp = Number(percent[1]) * 100 + Number((percent[2] ?? "").padEnd(2, "0"));
  return Number((BigInt(value) * BigInt(bp) + 5000n) / 10000n);
}
// Only linked debits are evidence here. Unlinked balances may be settled outside the imported statements.
export function latePaymentChecks(month: Month) {
  const purchases = new Map(month.invoices.filter(i=>i.direction==="PURCHASE").map(i=>[i.id,i]));
  const grouped = new Map<string,{onTime:number;late:number}>();
  for (const statement of month.statements) for (const row of statement.rows) {
    if (!(Number(row.debit)>0)) continue;
    for (const link of row.links) {
      const invoice=purchases.get(link.invoiceId);
      if(!invoice)continue;
      const days=(Date.parse(row.date)-Date.parse(invoice.date))/86400000;
      if(!Number.isFinite(days)) continue;
      const amounts=grouped.get(invoice.id)??{onTime:0,late:0};
      if(days>180) amounts.late+=link.amount;
      else if(days>=0) amounts.onTime+=link.amount;
      grouped.set(invoice.id,amounts);
    }
  }
  return Array.from(grouped).filter(([,amounts])=>amounts.late>0).map(([id,amounts])=>({invoice:purchases.get(id)!,...amounts}));
}
export function totals(month: Month) {
  const sales = month.invoices.filter(i => i.direction === "SALES");
  const purchases = month.invoices.filter(i => i.direction === "PURCHASE");
  const output = sales.reduce((sum,i) => sum+i.tax,0);
  const input = purchases.reduce((sum,i) => sum+i.eligible,0);
  const withholding = sales.reduce((sum,i) => sum+i.withheld,0);
  const agentTax = purchases.reduce((sum,i) => sum+i.withheld,0);
  return { output, input, withholding, agentTax, payable: Math.max(0,output-input-withholding), excess: Math.max(0,input+withholding-output) };
}

export type CapitalPlan = { chapter: "84" | "85"; principal: number; firstMonth: string; residualMonth: number };
export type CapitalAsset = { id: string; number: string; party: string; capital: CapitalPlan };
export function capitalSchedule(plan: CapitalPlan) {
  const [year, month] = plan.firstMonth.split("-").map(Number);
  const base = Math.floor(plan.principal / 10);
  const remainder = plan.principal % 10;
  let balance = plan.principal;
  return Array.from({length:10}, (_, index) => {
    const period = new Date(Date.UTC(year, month - 1 + index, 1)).toISOString().slice(0,7);
    const scheduled = base + (index + 1 === plan.residualMonth ? remainder : 0);
    balance -= scheduled;
    return {period, scheduled, balance};
  });
}

export function supplierPayments(month: Month, period: string) {
  const invoices = new Map(month.invoices.filter(i=>i.direction==="PURCHASE").map(i=>[i.id,i]));
  const totals = new Map<string,{party:string; supplierId:string; paid:number; utility:number}>();
  for (const statement of month.statements) for (const row of statement.rows) {
    if (!row.date.startsWith(period+"-") || !(Number(row.debit)>0)) continue;
    for (const link of row.links) {
      const invoice=invoices.get(link.invoiceId);
      if (!invoice) continue;
      const supplierId=invoice.supplierId || "";
      const key=supplierId ? "id:"+supplierId : "name:"+invoice.party.trim().toLowerCase().replace(/\s+/g," ");
      const entry=totals.get(key) ?? {party:invoice.party,supplierId,paid:0,utility:0};
      if(invoice.utilityBill)entry.utility+=link.amount; else entry.paid+=link.amount;
      totals.set(key,entry);
    }
  }
  return Array.from(totals.values()).map(entry=>({...entry,overThreshold:entry.paid>5000000})).sort((a,b)=>b.paid-a.paid);
}
