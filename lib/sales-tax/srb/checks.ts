/**
 * Checks across the stored Annex-C and Annex-A lines of one month.
 *
 * Every line is checked again with the same rules used when it was saved,
 * then the checks that need the whole list (duplicates, notes, rate
 * conditions) run.
 */

import { addMonthsIso, lastDayOfMonth } from "../dates";
import { formatRupees } from "../money";
import {
  cpcIsUnder,
  findAnyRateOption,
  findCpc,
  findSrbRuleNumber,
  findWithholdingExemptCategory,
  getSrbDueDates,
  isSrbDueDateProfileMonthlyConfirmed,
  requiredOptionFormForRate,
  srbLateReturnPenalty,
  type SrbDueDateProfile,
  type SrbOptionFormCode,
} from "../rules/srb-services";
import type { IsoDate, SalesTaxProblem, TaxPeriod } from "../types";
import { checkPurchase, checkSale, type RawPurchase, type RawSale } from "./entries";
import { makeSrbProblem } from "./problems";
import type { SrbPurchaseEntry, SrbSaleEntry } from "./types";

function rawFrom<T extends object>(entry: T, map: Record<string, unknown> = {}): Record<string, unknown> {
  const raw: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(entry)) raw[key] = value === null ? "" : value;
  return { ...raw, ...map };
}

/** Stored paisa back to the rupee text the entry checks read. */
function rupees(paisa: number): string {
  const sign = paisa < 0 ? "-" : "";
  const abs = Math.abs(paisa);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

export function saleToRaw(entry: SrbSaleEntry): RawSale {
  return rawFrom(entry, {
    valueExclTax: rupees(entry.valueExclTax),
    salesTax: rupees(entry.salesTax),
    stWithheld: rupees(entry.stWithheld),
  }) as RawSale;
}

export function purchaseToRaw(entry: SrbPurchaseEntry): RawPurchase {
  return rawFrom(entry, {
    valueExclTax: rupees(entry.valueExclTax),
    salesTax: rupees(entry.salesTax),
    nonCreditable: rupees(entry.nonCreditable),
    stWithheldAsAgent: rupees(entry.stWithheldAsAgent),
    goodsRatePercent: entry.goodsRate === null ? "" : String(Math.round(entry.goodsRate * 10000) / 100),
    paymentMode: entry.paymentRef?.mode ?? "",
    paymentBank: entry.paymentRef?.bankName ?? "",
    paymentRefNo: entry.paymentRef?.refNo ?? "",
    paymentDate: entry.paymentRef?.paidDate ?? "",
  }) as RawPurchase;
}

export interface SrbInvoiceChecks {
  problems: SalesTaxProblem[];
  /** Line ids that failed the entry checks. */
  invalidSales: string[];
  invalidPurchases: string[];
}

export function checkSrbInvoices(input: {
  period: TaxPeriod;
  sales: SrbSaleEntry[];
  purchases: SrbPurchaseEntry[];
  optionElections?: readonly SrbOptionFormCode[];
}): SrbInvoiceChecks {
  const { period } = input;
  const asOf = lastDayOfMonth(period);
  const problems: SalesTaxProblem[] = [];
  const invalidSales: string[] = [];
  const invalidPurchases: string[] = [];
  const optionsSeen = new Set<string>();
  const missingFormsSeen = new Set<string>();
  const electedForms = new Set<SrbOptionFormCode>(input.optionElections ?? []);

  const noteOption = (rateId: string, cpc: string) => {
    if (!rateId || optionsSeen.has(rateId)) return;
    optionsSeen.add(rateId);
    const option = findAnyRateOption(rateId, asOf);
    if (!option) return;
    if (option.part === "II" || option.part === "notification") {
      problems.push(
        makeSrbProblem("srb_option_condition", "return", null, {
          label: option.label,
          reference: option.reference,
          condition: option.condition ? `It applies only to: ${option.condition}` : "It applies only to the services named in the entry.",
          optionRequired: option.optionRequired ? 1 : 0,
        }),
      );
      if (option.optionRequired) {
        const formMeta = requiredOptionFormForRate(option.id, cpc, asOf);
        if (formMeta && !electedForms.has(formMeta.formCode) && !missingFormsSeen.has(formMeta.formCode)) {
          missingFormsSeen.add(formMeta.formCode);
          problems.push(
            makeSrbProblem("srb_option_form_missing", "return", null, {
              label: option.label,
              formLabel: formMeta.label,
              ruleRef: formMeta.ruleRef,
              deadlineRule: formMeta.deadlineRule,
            }),
          );
        }
      }
    } else if (option.part === "exempt") {
      problems.push(
        makeSrbProblem("srb_exempt_condition", "return", null, {
          label: option.label,
          reference: option.reference,
          condition: option.condition ? `Applies only if: ${option.condition}` : "Exemption applies as specified in the First Schedule.",
        }),
      );
    }
  };

  const seenSales = new Map<string, number>();
  input.sales.forEach((entry, index) => {
    const row = index + 1;
    const checked = checkSale(saleToRaw(entry), period, { id: entry.id, origin: entry.origin });
    if (checked.ok === false) {
      invalidSales.push(entry.id);
      problems.push(makeSrbProblem("srb_line_invalid", "sales", row, { detail: checked.first }));
      return;
    }
    const key = `${entry.docType}|${entry.docNo.toLowerCase()}`;
    const first = seenSales.get(key);
    if (first) {
      problems.push(makeSrbProblem("srb_duplicate_invoice", "sales", row, { first, docNo: entry.docNo }));
    } else {
      seenSales.set(key, row);
    }
    if ((entry.docType === "CN" || entry.docType === "DN") && entry.originalDocNo) {
      const found = input.sales.some(
        (other) => other.docType === "SI" && other.docNo.toLowerCase() === entry.originalDocNo.toLowerCase(),
      );
      if (!found) {
        problems.push(
          makeSrbProblem("srb_note_original_missing", "sales", row, {
            noteType: entry.docType === "CN" ? "credit note" : "debit note",
            original: entry.originalDocNo,
          }),
        );
      }
    }
    if (entry.cpc.length < 5 && findCpc(entry.cpc)) {
      problems.push(makeSrbProblem("srb_cpc_not_full", "sales", row, { cpc: entry.cpc }));
    }
    noteOption(entry.rateId, entry.cpc);
  });

  const seenPurchases = new Map<string, number>();
  input.purchases.forEach((entry, index) => {
    const row = index + 1;
    const checked = checkPurchase(purchaseToRaw(entry), period, { id: entry.id, origin: entry.origin });
    if (checked.ok === false) {
      invalidPurchases.push(entry.id);
      problems.push(makeSrbProblem("srb_line_invalid", "purchases", row, { detail: checked.first }));
      return;
    }
    const key = `${entry.supplierNtn}|${entry.docType}|${entry.docNo.toLowerCase()}`;
    const first = seenPurchases.get(key);
    if (first) {
      problems.push(makeSrbProblem("srb_duplicate_invoice", "purchases", row, { first, docNo: entry.docNo }));
    } else {
      seenPurchases.set(key, row);
    }
    if (entry.supplierType === "UNREGISTERED" && entry.salesTax > 0) {
      problems.push(makeSrbProblem("srb_unregistered_supplier_tax", "purchases", row));
      if (entry.stWithheldAsAgent === 0) {
        problems.push(makeSrbProblem("srb_wh_unregistered_missing", "purchases", row));
      }
    }
    if (entry.kind === "SERVICES" && entry.cpc.length < 5 && findCpc(entry.cpc)) {
      problems.push(makeSrbProblem("srb_cpc_not_full", "purchases", row, { cpc: entry.cpc }));
    }
    if (entry.kind === "SERVICES") {
      // Withholding Rules 2014 checks: Rule 3(1) proviso exempts active SRB providers of specific services;
      // Rule 1(2)(f) & (h)-(j) require 100% withholding when tax is withheld.
      if (entry.supplierType === "REGISTERED" && entry.stWithheldAsAgent > 0) {
        const exemptCat = findWithholdingExemptCategory(entry.cpc, asOf);
        if (exemptCat) {
          problems.push(
            makeSrbProblem("srb_wh_exempt_service", "purchases", row, {
              category: exemptCat.label,
              ruleRef: exemptCat.reference,
            }),
          );
        }
      }
      if (entry.stWithheldAsAgent > 0 && entry.stWithheldAsAgent < entry.salesTax) {
        const is100AdRent =
          (cpcIsUnder(entry.cpc, "8363") &&
            !cpcIsUnder(entry.cpc, "83631") &&
            !cpcIsUnder(entry.cpc, "83633")) ||
          cpcIsUnder(entry.cpc, "83620") ||
          cpcIsUnder(entry.cpc, "7211");
        const is100Special =
          cpcIsUnder(entry.cpc, "71610") ||
          cpcIsUnder(entry.cpc, "64115") ||
          entry.rateId === "p2-2";
        if (is100AdRent) {
          problems.push(
            makeSrbProblem("srb_wh_advert_rent_rate", "purchases", row, {
              cpc: entry.cpc,
              ruleRef: "Withholding Rules 2014, Rule 1(2)(f) & Rule 3(5)",
            }),
          );
        } else if (is100Special) {
          problems.push(
            makeSrbProblem("srb_wh_advert_rent_rate", "purchases", row, {
              cpc: entry.cpc,
              ruleRef: "Withholding Rules 2014, Rule 1(2)(h)–(j) & Rule 3(5A)",
            }),
          );
        }
      }
    }
    if (entry.kind === "SERVICES" && entry.rateId && entry.nonCreditable < entry.salesTax && entry.attribution !== "INADMISSIBLE") {
      const opt = findAnyRateOption(entry.rateId, asOf);
      const isReduced = opt && (opt.basis !== "percent" || (opt.rate !== null && opt.rate > 0 && opt.rate < 0.15));
      if (isReduced) {
        problems.push(makeSrbProblem("srb_reduced_input_disallowed", "purchases", row, { rateLabel: opt.label }));
      }
    }
  });

  // SRB Rule 22A(i) has no Rs 50,000 threshold. This is a review prompt,
  // not a determination of admissibility: exceptions and payment evidence
  // cannot be established from the invoice alone.
  const addDays180 = (iso: IsoDate): IsoDate => {
    const ms = Date.parse(`${iso}T00:00:00Z`) + 180 * 86_400_000;
    return new Date(ms).toISOString().slice(0, 10) as IsoDate;
  };
  input.purchases.forEach((entry, index) => {
    if (invalidPurchases.includes(entry.id) || entry.docType === "CN" || entry.supplierType !== "REGISTERED") return;
    if (entry.salesTax <= entry.nonCreditable) return;
    const row = index + 1;
    if (!entry.paymentRef) {
      // Keep the legacy problem code for existing consumers; it is NOT a threshold rule.
      problems.push(makeSrbProblem("srb_section73_threshold", "purchases", row, {
        supplierName: entry.supplierName,
        amount: formatRupees(entry.valueExclTax + entry.salesTax),
      }));
    } else if (entry.paymentRef.paidDate > addDays180(entry.docDate)) {
      problems.push(makeSrbProblem("srb_section73_late_payment", "purchases", row, {
        supplierName: entry.supplierName,
        paidDate: entry.paymentRef.paidDate,
        docDate: entry.docDate,
      }));
    }
  });

  return { problems, invalidSales, invalidPurchases };
}

/** Profile/date-scope warnings; no taxpayer deadline is inferred from invoice CPCs. */
export function dueDateProfileProblems(
  period: TaxPeriod,
  dueDateProfile?: SrbDueDateProfile | null,
): SalesTaxProblem[] {
  if (
    dueDateProfile?.confirmedByUserFromESrbProfile === true &&
    dueDateProfile.returnFrequency === "quarterly"
  ) {
    return [makeSrbProblem("srb_quarterly_profile_unsupported", "return", null)];
  }
  if (isSrbDueDateProfileMonthlyConfirmed(dueDateProfile)) return [];

  const pendingProfileOverride = getSrbDueDates(period, undefined, dueDateProfile ?? undefined)
    ?.overridesPendingProfileReview[0];
  if (pendingProfileOverride) {
    const note = pendingProfileOverride.note ?? "Check the official SRB circular.";
    return [
      makeSrbProblem("srb_due_date_profile_review", "return", null, {
        reference: pendingProfileOverride.reference,
        scope: pendingProfileOverride.scope.label,
        extendedDate: pendingProfileOverride.date,
        note,
      }),
    ];
  }

  return [makeSrbProblem("srb_due_date_profile_unconfirmed", "return", null)];
}

/** Late-return estimates are calculated only after the user confirms a monthly e-SRB profile. */
export function lateReturnProblems(
  period: TaxPeriod,
  today: IsoDate | undefined,
  dueDateProfile?: SrbDueDateProfile,
): SalesTaxProblem[] {
  if (!today || !isSrbDueDateProfileMonthlyConfirmed(dueDateProfile)) return [];
  const due = getSrbDueDates(period, undefined, dueDateProfile);
  if (!due) return [];

  // A normalized, user-confirmed monthly profile will resolve any CPC-scoped
  // notice before a late/Rule 12 date is calculated.
  const pendingProfileOverride = due.overridesPendingProfileReview[0];
  if (pendingProfileOverride) {
    const note = pendingProfileOverride.note ?? "Check the official SRB circular.";
    return [
      makeSrbProblem("srb_due_date_profile_review", "return", null, {
        reference: pendingProfileOverride.reference,
        scope: pendingProfileOverride.scope.label,
        extendedDate: pendingProfileOverride.date,
        note,
      }),
    ];
  }

  const penalty = srbLateReturnPenalty(due.returnFiling, today);
  if (penalty.status !== "late") return [];
  const problems = [
    makeSrbProblem("srb_late_return", "return", null, {
      due: due.returnFiling,
      days: penalty.daysLate,
      penalty: formatRupees(penalty.penalty),
    }),
  ];
  const months = findSrbRuleNumber("srb.filing.late_months_without_approval", due.returnFiling);
  if (months !== null && today > addMonthsIso(due.returnFiling, months)) {
    problems.push(makeSrbProblem("srb_late_needs_approval", "return", null, { months }));
  }
  return problems;
}
