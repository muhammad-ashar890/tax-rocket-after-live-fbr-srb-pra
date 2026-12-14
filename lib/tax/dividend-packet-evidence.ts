import { sumMoney } from "../money";
import {
  WEALTH_BONUS_SHARES_INFLOW_DESCRIPTION,
  WEALTH_INFLOW_ADJUSTMENT_CODE,
} from "./wealth-rows";
import {
  buildDividendFinalTaxPlan,
  buildDividendTaxDeductionAgentFields,
  dividendAmountsFromExtraction,
  dividendInvestmentFromExtraction,
  dividendProportionsFromExtraction,
  splitDividendAgentFields,
  validateDividendCertificateAmounts,
  type DividendCertificateInput,
} from "./dividend-portal-map";

export type DividendEvidenceDocument = {
  id: string;
  dividendSubcategory: string | null;
  extractionStatus: string;
  extractedData: string | null;
};

export type DividendInvestmentTarget = {
  irisCode: "7006";
  companyName: string;
  investmentTitle: string;
  investmentContents: string;
  amount: number;
  grossAmount: number;
  taxWithheld: number;
  documentIds: string[];
};

/** Canonical evidence identity, not a guessed attribution or a security hash. */
export function dividendEvidenceFingerprint(
  documents: readonly DividendEvidenceDocument[],
  selectedSubcategories: readonly string[],
) {
  return JSON.stringify({
    categories: [...new Set(selectedSubcategories)].sort(),
    documents: documents.map((doc) => ({
      id: doc.id,
      subcategory: doc.dividendSubcategory,
      status: doc.extractionStatus,
      extraction: doc.extractedData,
    })).sort((a, b) => a.id.localeCompare(b.id)),
  });
}

/**
 * Packet safety proof for cash (§150) and bonus-shares (§236Z) dividend-only
 * filings. No evidence is silently discarded, missing WHT is never zero, net
 * cash bank credits must tie to cash gross less actual §150 withholding, and
 * §236Z bonus shares must tie to proven 7006 shares-asset targets plus 7098
 * u/s 236Z outflow (settled either in kind with 0 bank tax debit or via an
 * exact matching TAX_PAYMENT bank debit).
 */
export function buildDividendPacketEvidence(params: {
  documents: readonly DividendEvidenceDocument[];
  selectedSubcategories: readonly string[];
  ledgerEntries: readonly { entryType: string; category: string | null; amount: unknown }[];
  incomeSources?: readonly string[];
}) {
  const fail = (reason: string) => ({ ok: false as const, reason });
  let isBankProfitDividend = false;
  if (params.incomeSources !== undefined) {
    const src = params.incomeSources.map((s) => String(s));
    const sorted = new Set(src).size === src.length ? [...src].sort() : [];
    const dividendOnly = sorted.length === 1 && sorted[0] === "dividend";
    isBankProfitDividend =
      sorted.length === 2 && sorted[0] === "bank_profit" && sorted[1] === "dividend";
    if (!dividendOnly && !isBankProfitDividend) {
      return fail("Dividend evidence currently supports only TY2026 Myself Dividend-only or Bank Profit + Dividend filings. Untested combinations remain blocked.");
    }
  }
  const selected = [...new Set(params.selectedSubcategories)];
  if (!selected.length) return fail("Select the dividend category before generating a packet.");
  const documents = params.documents.filter((doc) =>
    doc.dividendSubcategory ? selected.includes(doc.dividendSubcategory) : true,
  );
  if (!documents.length) return fail("Upload and approve the dividend certificate for every selected category.");
  const certificates: DividendCertificateInput[] = [];
  const parsedDocs: Array<{
    doc: DividendEvidenceDocument;
    subcategory: string;
    fields: { label: string; value: unknown }[];
    grossAmount: number;
    taxWithheld: number;
  }> = [];
  for (const doc of documents) {
    if (doc.extractionStatus !== "MAPPED") return fail("A dividend certificate changed or is not approved. Review, approve and recalculate first.");
    let fields: { label: string; value: unknown }[];
    try {
      const parsed = JSON.parse(doc.extractedData ?? "{}");
      if (!Array.isArray(parsed.fields) || parsed.fields.some((field: unknown) =>
        !field || typeof field !== "object" || typeof (field as {label?: unknown}).label !== "string")) {
        return fail("Dividend extraction fields are malformed. Review the certificate again.");
      }
      fields = parsed.fields;
    } catch {
      return fail("Dividend extraction is unreadable. Review the certificate again.");
    }
    const amounts = dividendAmountsFromExtraction(fields);
    const problem = validateDividendCertificateAmounts(amounts);
    if (problem) return fail(problem);
    const resolvedSubcategory = doc.dividendSubcategory ?? (selected.length === 1 ? selected[0] : "");
    if (resolvedSubcategory === "mutual-fund-proportional") {
      const portions = dividendProportionsFromExtraction(fields);
      if (portions.debtPortion === null || portions.equityPortion === null ||
          !Number.isFinite(portions.debtPortion) || !Number.isFinite(portions.equityPortion) ||
          portions.debtPortion < 0 || portions.equityPortion < 0 ||
          Math.round(portions.debtPortion * 100) + Math.round(portions.equityPortion * 100) !== Math.round((amounts.grossAmount as number) * 100)) {
        return fail("Each mutual-fund certificate must print non-negative debt and equity portions equal to certified gross before packet generation.");
      }
    }
    const certEntry: DividendCertificateInput = {
      documentId: doc.id,
      subcategory: doc.dividendSubcategory,
      grossAmount: amounts.grossAmount as number,
      taxWithheld: amounts.taxWithheld as number,
    };
    certificates.push(certEntry);
    parsedDocs.push({
      doc,
      subcategory: resolvedSubcategory,
      fields,
      grossAmount: amounts.grossAmount as number,
      taxWithheld: amounts.taxWithheld as number,
    });
  }
  const plan = buildDividendFinalTaxPlan({certificates, selectedSubcategories: selected});
  if (plan.kind !== "rows") return fail(plan.kind === "gap" ? plan.reason : "No proven dividend row exists.");
  if (plan.manualNotes?.length) return fail(plan.manualNotes.map((note) => note.reason).join(" "));
  // Executable IRIS cells are whole rupees. Until a reviewed fractional-rupee
  // policy exists, refuse instead of rounding each row differently from totals.
  if (plan.rows.some(row => !Number.isSafeInteger(row.grossAmount) || !Number.isSafeInteger(row.taxWithheld))) {
    return fail("Dividend portal rows require whole-rupee amounts within the safe integer range. Fractional certificate totals need a reviewed rounding policy before automatic entry.");
  }
  const allAgentFields = buildDividendTaxDeductionAgentFields(plan);
  if (allAgentFields.length !== plan.rows.length) return fail("A dividend row has no captured editable-cell contract. Automatic entry is blocked.");
  const { cashFields: agentFields, bonusSharesFields: bonusSharesAgentFields } =
    splitDividendAgentFields(allAgentFields);
  const category = (value: string | null) => String(value ?? "").trim().toUpperCase().replace(/[\s-]+/g, "_");
  const money = (value: unknown) => Number(String(value ?? "").replace(/,/g, ""));
  if (params.ledgerEntries.some((entry) => !Number.isFinite(money(entry.amount)))) return fail("A ledger amount is invalid.");
  const allowedIncomeCategories = isBankProfitDividend
    ? new Set(["DIVIDEND", "DIVIDENDS", "BANK_PROFIT"])
    : new Set(["DIVIDEND", "DIVIDENDS"]);
  if (params.ledgerEntries.some((entry) => entry.entryType === "INCOME" && !allowedIncomeCategories.has(category(entry.category)) && money(entry.amount) > 0)) {
    return fail(isBankProfitDividend ? "A Bank Profit + Dividend packet contains other income. Untested income combinations remain blocked." : "A dividend-only packet contains other income. Untested income combinations remain blocked.");
  }

  const cashDocs = parsedDocs.filter((item) => item.subcategory !== "bonus-shares");
  const bonusDocs = parsedDocs.filter((item) => item.subcategory === "bonus-shares");
  const cashGross = sumMoney(cashDocs.map((item) => item.grossAmount));
  const cashTaxWithheld = sumMoney(cashDocs.map((item) => item.taxWithheld));
  const bonusGross = sumMoney(bonusDocs.map((item) => item.grossAmount));
  const bonusTaxWithheld = sumMoney(bonusDocs.map((item) => item.taxWithheld));
  const grossAmount = sumMoney([cashGross, bonusGross]);
  const taxWithheld = sumMoney([cashTaxWithheld, bonusTaxWithheld]);
  if (!Number.isSafeInteger(grossAmount) || !Number.isSafeInteger(taxWithheld) ||
      !Number.isSafeInteger(cashGross) || !Number.isSafeInteger(cashTaxWithheld) ||
      !Number.isSafeInteger(bonusGross) || !Number.isSafeInteger(bonusTaxWithheld)) {
    return fail("Dividend aggregate amounts exceed the safe whole-rupee range.");
  }

  const netBankCredits = sumMoney(
    params.ledgerEntries
      .filter((entry) => entry.entryType === "INCOME" && ["DIVIDEND", "DIVIDENDS"].includes(category(entry.category)))
      .map((entry) => money(entry.amount)),
  );
  if (Math.abs(sumMoney([cashGross, -cashTaxWithheld, -netBankCredits])) > 0.01) {
    return fail(
      bonusDocs.length > 0 && cashDocs.length === 0
        ? "Bonus shares (§236Z) are non-cash and must not have classified cash dividend bank credits. Resolve the evidence mismatch; no balancing figure will be invented."
        : "Dividend gross minus actual certificate withholding does not equal classified net bank credits. Resolve the evidence mismatch; no balancing figure will be invented.",
    );
  }

  const taxPaymentLedgerTotal = sumMoney(
    params.ledgerEntries
      .filter((entry) => entry.entryType === "EXPENSE" && category(entry.category) === "TAX_PAYMENT" && money(entry.amount) > 0)
      .map((entry) => money(entry.amount)),
  );
  let bonusTaxPaidInBank = false;
  if (taxPaymentLedgerTotal > 0) {
    if (bonusDocs.length === 0) {
      return fail("Separate tax-payment debits need reviewed attribution; the certificate withholding must not be credited or expensed twice.");
    }
    if (bonusTaxWithheld <= 0 || Math.abs(taxPaymentLedgerTotal - bonusTaxWithheld) > 0.01) {
      return fail("Separate tax-payment debits must equal 0 (bonus-shares tax withheld in shares) or exactly match the §236Z certificate withholding before packet generation.");
    }
    bonusTaxPaidInBank = true;
  }

  const investmentTargets: DividendInvestmentTarget[] = [];
  if (bonusDocs.length > 0) {
    const mergedInvestments = new Map<string, DividendInvestmentTarget>();
    for (let idx = 0; idx < bonusDocs.length; idx += 1) {
      const item = bonusDocs[idx];
      if (!Number.isSafeInteger(item.grossAmount) || !Number.isSafeInteger(item.taxWithheld)) {
        return fail("Bonus shares certificate amounts must be whole rupees for automatic entry.");
      }
      const investmentAmount = bonusTaxPaidInBank
        ? item.grossAmount
        : item.grossAmount - item.taxWithheld;
      if (!Number.isSafeInteger(investmentAmount) || investmentAmount <= 0) {
        return fail("Bonus shares (§236Z) require positive net share value for Wealth Statement 7006 investment proof.");
      }
      const info = dividendInvestmentFromExtraction(item.fields, idx + 1);
      const mergeKey = info.investmentTitle.toLowerCase();
      const existing = mergedInvestments.get(mergeKey);
      if (existing) {
        existing.amount += investmentAmount;
        existing.grossAmount += item.grossAmount;
        existing.taxWithheld += item.taxWithheld;
        existing.documentIds.push(item.doc.id);
        if (!existing.investmentContents.includes(info.investmentContents)) {
          existing.investmentContents = `${existing.investmentContents} | ${info.investmentContents}`;
        }
      } else {
        mergedInvestments.set(mergeKey, {
          irisCode: "7006",
          companyName: info.companyName,
          investmentTitle: info.investmentTitle,
          investmentContents: info.investmentContents,
          amount: investmentAmount,
          grossAmount: item.grossAmount,
          taxWithheld: item.taxWithheld,
          documentIds: [item.doc.id],
        });
      }
    }
    investmentTargets.push(...mergedInvestments.values());
  }

  const bonusSharesWealth =
    bonusSharesAgentFields.length > 0
      ? {
          finalTaxIncome: { irisCode: "7033", expected: Math.round(cashGross), readOnly: true as const },
          inflowAdjustment: {
            irisCode: WEALTH_INFLOW_ADJUSTMENT_CODE,
            description: WEALTH_BONUS_SHARES_INFLOW_DESCRIPTION,
            amount: Math.round(bonusGross),
          },
          taxOutflow: { irisCode: "7098", section: "236Z", amount: Math.round(bonusTaxWithheld) },
          taxPaidInBank: bonusTaxPaidInBank,
          investments: investmentTargets.map((target) => ({
            irisCode: "7006" as const,
            investmentTitle: target.investmentTitle,
            investmentContents: target.investmentContents,
            amount: target.amount,
          })),
          totalInvestmentAmount: sumMoney(investmentTargets.map((target) => target.amount)),
        }
      : null;

  return {
    ok: true as const,
    certificates,
    plan,
    agentFields,
    bonusSharesAgentFields,
    investmentTargets,
    bonusTaxPaidInBank,
    grossAmount,
    taxWithheld,
    cashGrossAmount: cashGross,
    cashTaxWithheld,
    bonusGrossAmount: bonusGross,
    bonusTaxWithheld,
    netBankCredits,
    evidenceFingerprint: dividendEvidenceFingerprint(params.documents, selected),
    wealth: {
      finalTaxIncome: { irisCode: "7033", expected: Math.round(cashGross), readOnly: true as const },
      taxOutflow: { irisCode: "7098", section: "150", amount: Math.round(cashTaxWithheld) },
      netBankCredits,
    },
    bonusSharesWealth,
  };
}
