/**
 * Pure FBR Sales Tax (STR-7 & Annexes C/A/B/D) portal map builder.
 *
 * Combines merged uploaded + manual invoice grids, typed return figures,
 * computed STR-7 lines, bank verification summary, and the approved packet
 * fingerprint into the normalized JSON contract consumed by the Web FBR
 * Connect UI, Excel export, and the Electron Desktop Agent.
 */

import type { SalesTaxBankVerificationSummary } from "./bank-types";
import { assessReturnTimeliness, evaluateAtlStatuses } from "./compliance";
import type { ApprovalPacket } from "./estimate";
import {
  getSection8BCapMode,
  summarizeAnnexHRows,
  type ReturnFigures,
} from "./figures";
import { paisaToRupees } from "./money";
import { formatPeriod } from "./profile";
import {
  readPurchaseSheet,
  readSalesSheet,
  type CellGrid,
} from "./template-reader";
import type {
  SalesTaxAnnexARow,
  SalesTaxAnnexBRow,
  SalesTaxAnnexCRow,
  SalesTaxAnnexDRow,
  SalesTaxAnnexHRow,
  SalesTaxFbrPortalMap,
  SalesTaxHeadWisePayableRow,
  SalesTaxStr7PortalLine,
} from "./fbr-portal-types";
import type { IsoDate, ReturnResult, TaxPeriod } from "./types";

const roundRupees = (paisa: number | null | undefined): number => {
  if (paisa === null || paisa === undefined || !Number.isFinite(paisa)) return 0;
  return paisaToRupees(paisa);
};

const formatRate = (rate: number | string | null): string => {
  if (rate === null || rate === undefined) return "";
  if (typeof rate === "number") {
    return rate > 0 && rate <= 1 ? `${Number((rate * 100).toFixed(4))}%` : String(rate);
  }
  return String(rate).trim();
};

export interface SalesTaxFbrReadiness {
  ready: boolean;
  blockers: string[];
  warnings: string[];
  annexCCount: number;
  annexACount: number;
  annexBCount: number;
  annexDCount: number;
  isNilReturn: boolean;
  balancePayableRupees: number;
  carryForwardRupees: number;
  refundClaimedRupees: number;
  bankVerified: boolean;
  section73RiskCount: number;
  section73CreditPending180dCount?: number;
  unmatchedCustomerReceiptCount: number;
  rule14ThreeRequired?: boolean;
  rule14ThreeCutoffIso?: string | null;
  daysLateReturn?: number;
}

export function buildSalesTaxFbrPortalMap(input: {
  authority: string;
  period: TaxPeriod;
  businessName: string;
  registrationNo: string;
  salesGrid: CellGrid | null;
  purchaseGrid: CellGrid | null;
  figures: ReturnFigures;
  result: ReturnResult;
  packetFingerprint: string;
  bankVerification?: SalesTaxBankVerificationSummary | null;
}): SalesTaxFbrPortalMap {
  const salesSheet = input.salesGrid ? readSalesSheet(input.salesGrid) : null;
  const purchaseSheet = input.purchaseGrid
    ? readPurchaseSheet(input.purchaseGrid)
    : null;
  const capitalSet = new Set(input.figures.capitalGoodsRows ?? []);

  const irnMap = input.figures.digitalInvoicing?.irnByDocNo ?? {};
  const annexC: SalesTaxAnnexCRow[] =
    salesSheet && salesSheet.readable
      ? salesSheet.rows.map((r) => {
          const irn = r.irn || irnMap[r.documentNo] || "";
          return {
            sourceRow: r.sourceRow,
            buyerRegistrationNo: r.buyerRegistrationNo,
            buyerName: r.buyerName,
            buyerType: r.buyerType,
            originProvince: r.originProvince,
            destinationProvince: r.destinationProvince,
            documentType: r.documentType,
            documentNo: r.documentNo,
            documentDate: r.documentDate,
            saleType: r.saleType,
            rate: formatRate(r.rate),
            valueExclTaxRupees: roundRupees(r.valueExclTax),
            salesTaxRupees: roundRupees(r.salesTax),
            fixedOrRetailValueRupees: roundRupees(r.fixedOrRetailValue),
            furtherTaxRupees: roundRupees(r.furtherTax),
            ...(r.extraTax > 0 ? { extraTaxRupees: roundRupees(r.extraTax) } : {}),
            stWithheldAtSourceRupees: roundRupees(r.stWithheldAtSource),
            exemptionSroNo: r.exemptionSroNo,
            exemptionItemSrNo: r.exemptionItemSrNo,
            invoiceRefNo: r.invoiceRefNo,
            reason: r.reason,
            ...(irn ? { irn } : {}),
          };
        })
      : [];

  const annexA: SalesTaxAnnexARow[] =
    purchaseSheet && purchaseSheet.readable
      ? purchaseSheet.rows.map((r) => ({
          sourceRow: r.sourceRow,
          sellerRegistrationNo: r.sellerRegistrationNo,
          sellerName: r.sellerName,
          sellerType: r.sellerType,
          originProvince: r.originProvince,
          destinationProvince: r.destinationProvince,
          documentType: r.documentType,
          documentNo: r.documentNo,
          documentDate: r.documentDate,
          purchaseType: r.purchaseType,
          rate: formatRate(r.rate),
          valueExclTaxRupees: roundRupees(r.valueExclTax),
          salesTaxRupees: roundRupees(r.salesTax),
          fixedRetailValueRupees: roundRupees(r.fixedRetailValue),
          ...(r.fedCharged > 0 ? { fedChargedRupees: roundRupees(r.fedCharged) } : {}),
          stWithheldAsWhAgentRupees: roundRupees(r.stWithheldAsWhAgent),
          exemptionSroNo: r.exemptionSroNo,
          exemptionItemSrNo: r.exemptionItemSrNo,
          invoiceRefNo: r.invoiceRefNo,
          reason: r.reason,
          isCapitalGoods: capitalSet.has(r.sourceRow),
        }))
      : [];

  const annexB: SalesTaxAnnexBRow[] = (input.figures.imports ?? []).map((imp) => ({
    gdNo: imp.gdNo,
    gdDate: imp.gdDate,
    taxableValueRupees: roundRupees(imp.taxableValue),
    salesTaxPaidRupees: roundRupees(imp.salesTaxPaid),
    ...(imp.valueAdditionTaxPaid > 0
      ? { valueAdditionTaxPaidRupees: roundRupees(imp.valueAdditionTaxPaid) }
      : {}),
    ...(imp.importerType ? { importerType: imp.importerType } : {}),
    isCapitalGoods: Boolean(imp.isCapitalGoods),
  }));

  const annexD: SalesTaxAnnexDRow[] = (input.figures.exports ?? []).map((exp) => ({
    documentNo: exp.documentNo,
    documentDate: exp.documentDate,
    valueExclTaxRupees: roundRupees(exp.valueExclTax),
  }));

  const str7Lines: SalesTaxStr7PortalLine[] = (input.result.lines ?? []).map(
    (line) => ({
      sr: line.sr,
      irisCode: line.code,
      description: line.description,
      grossValueRupees:
        line.grossValue === null ? null : roundRupees(line.grossValue),
      taxableValueRupees:
        line.taxableValue === null ? null : roundRupees(line.taxableValue),
      salesTaxRupees:
        line.salesTax === null ? null : roundRupees(line.salesTax),
      status: line.status,
    }),
  );

  const bySr = input.result.bySr ?? {};
  const outputTaxPaisa = bySr["15"]?.salesTax ?? 0;
  const inputTaxPaisa = bySr["8"]?.salesTax ?? 0;
  const furtherTaxPaisa = bySr["23a"]?.salesTax ?? 0;
  const balancePayablePaisa = input.result.balancePayable ?? 0;
  const carryForwardPaisa = bySr["30"]?.salesTax ?? 0;
  const refundClaimedPaisa = bySr["29"]?.salesTax ?? 0;

  const line32Paisa = bySr["32"]?.salesTax ?? 0;
  const line14bPaisa = bySr["14b"]?.salesTax ?? 0;
  const line18Paisa = bySr["18"]?.salesTax ?? 0;
  const line33Paisa = bySr["33"]?.salesTax ?? 0;
  const line34aPaisa = bySr["34a"]?.salesTax ?? 0;
  const line34bPaisa = bySr["34b"]?.salesTax ?? 0;
  const line35aPaisa = bySr["35a"]?.salesTax ?? 0;
  const line36Paisa = bySr["36"]?.salesTax ?? 0;
  const goodsPayableNetPaisa = Math.max(0, line32Paisa - line36Paisa);

  const headWisePayable: SalesTaxHeadWisePayableRow[] = [
    {
      irisCode: "100501",
      headCode: "802341",
      description: "Sales Tax on Goods",
      payableRupees: roundRupees(goodsPayableNetPaisa),
    },
    {
      irisCode: "100502",
      headCode: "802366",
      description: "Sales Tax on Services",
      payableRupees: 0,
    },
    ...(line14bPaisa + line18Paisa > 0
      ? [
          {
            irisCode: "100503",
            headCode: "802367",
            description: "FED Payable (VAT Mode)",
            payableRupees: roundRupees(line14bPaisa + line18Paisa),
          },
        ]
      : []),
    ...(line33Paisa > 0
      ? [
          {
            irisCode: "100504",
            headCode: "802485",
            description: "Federal Excise Duty (Excl. Gas)",
            payableRupees: roundRupees(line33Paisa),
          },
        ]
      : []),
    {
      irisCode: "100508",
      headCode: "C03924",
      description: "Climate Support Levy",
      payableRupees: roundRupees(line34aPaisa),
    },
    {
      irisCode: "100509",
      headCode: "C0350D",
      description: "NEV Adoption Levy",
      payableRupees: roundRupees(line34bPaisa),
    },
    ...(line35aPaisa > 0
      ? [
          {
            irisCode: "100402",
            headCode: "POS-FEE",
            description: "POS Service Fee (IRS Common Pool Fund)",
            payableRupees: roundRupees(line35aPaisa),
          },
        ]
      : []),
  ];

  const annexHSummary =
    input.figures.annexH && input.figures.annexH.length > 0
      ? summarizeAnnexHRows(input.figures.annexH)
      : null;
  const annexH: SalesTaxAnnexHRow[] | undefined = annexHSummary
    ? annexHSummary.rows.map((row) => ({
        hsCode: row.hsCode,
        description: row.description,
        uom: row.uom,
        openingQty: row.openingQty,
        openingValueRupees: roundRupees(row.openingValuePaisa),
        openingTaxRupees: roundRupees(row.openingTaxPaisa),
        purchasedQty: row.purchasedQty,
        purchasedValueRupees: roundRupees(row.purchasedValuePaisa),
        purchasedTaxRupees: roundRupees(row.purchasedTaxPaisa),
        consumedLocalQty: row.consumedLocalQty,
        consumedLocalValueRupees: roundRupees(row.consumedLocalValuePaisa),
        consumedLocalTaxRupees: roundRupees(row.consumedLocalTaxPaisa),
        consumedExportQty: row.consumedExportQty,
        consumedExportValueRupees: roundRupees(row.consumedExportValuePaisa),
        consumedExportTaxRupees: roundRupees(row.consumedExportTaxPaisa),
        closingQty: row.closingQty,
        closingValueRupees: roundRupees(row.closingValuePaisa),
        closingTaxRupees: roundRupees(row.closingTaxPaisa),
      }))
    : undefined;

  const capMode = getSection8BCapMode(input.figures);
  const capPercent =
    capMode === "excluded_100" ? 100 : capMode === "table2_95" ? 95 : 90;

  const hasPhase4Compliance = Boolean(
    input.figures.stwh ||
      input.figures.furtherTaxExemption ||
      input.figures.digitalInvoicing ||
      input.figures.atlRegistry,
  );
  const atlEval =
    input.figures.atlRegistry?.entries?.length
      ? evaluateAtlStatuses({
          sales: salesSheet && salesSheet.readable ? salesSheet.rows : [],
          purchases: purchaseSheet && purchaseSheet.readable ? purchaseSheet.rows : [],
          atlEntries: input.figures.atlRegistry.entries,
        })
      : null;

  const nonAdjItems = input.figures.nonAdjustablePurchases?.items ?? [];
  const nonAdjSumPaisa = nonAdjItems.reduce((s, item) => s + item.taxPaisa, 0);
  const hasPhase5Compliance = Boolean(
    input.figures.extraTaxFed ||
      (input.figures.nonAdjustablePurchases &&
        (nonAdjItems.length > 0 || input.figures.nonAdjustablePurchases.autoApplyLine6a)) ||
      (bySr["21"]?.salesTax ?? 0) > 0 ||
      line14bPaisa + line18Paisa + line33Paisa > 0,
  );

  return {
    version: 1,
    authority: "FBR",
    formType: "STR-7",
    period: input.period,
    periodLabel: formatPeriod(input.period),
    businessName: input.businessName,
    registrationNo: input.registrationNo,
    excludedFrom8B: capMode === "excluded_100",
    section8BCapMode: capMode,
    section8BCapPercent: capPercent,
    annexC,
    annexA,
    annexB,
    annexD,
    ...(annexH ? { annexH } : {}),
    str7Lines,
    headWisePayable,
    ...(hasPhase4Compliance
      ? {
          phase4Compliance: {
            stwhBuyers16Rupees: roundRupees(input.figures.stwh?.withheldByBuyers16 ?? 0),
            stwhAgent22Rupees: roundRupees(input.figures.stwh?.withheldAsAgent22 ?? 0),
            furtherTaxExemptionActive: Boolean(input.figures.furtherTaxExemption),
            digitalInvoicingEnabled: Boolean(input.figures.digitalInvoicing?.enabled),
            irnMatchedCount: annexC.filter((c) => Boolean(c.irn)).length,
            atlEntriesCount: input.figures.atlRegistry?.entries.length ?? 0,
            atlInactivePurchaseCount: atlEval?.inactivePurchaseRows.length ?? 0,
            atlDisallowed7aRupees: roundRupees(atlEval?.disallowedInputPaisa ?? 0),
          },
        }
      : {}),
    ...(hasPhase5Compliance
      ? {
          phase5Compliance: {
            extraTaxEnabled: Boolean(input.figures.extraTaxFed?.allowExtraTax),
            extraTax21Rupees: roundRupees(bySr["21"]?.salesTax ?? 0),
            fedInStModeEnabled: Boolean(input.figures.extraTaxFed?.allowFedInStMode),
            fedVatMode14bRupees: roundRupees(line14bPaisa),
            fedPayable18Rupees: roundRupees(line18Paisa),
            fedInput19Rupees: roundRupees(bySr["19"]?.salesTax ?? 0),
            fedBalance20Rupees: roundRupees(bySr["20"]?.salesTax ?? 0),
            fedPayable33Rupees: roundRupees(line33Paisa),
            nonAdjustableItemCount: nonAdjItems.length,
            nonAdjustableAuto6aRupees: input.figures.nonAdjustablePurchases?.autoApplyLine6a
              ? roundRupees(nonAdjSumPaisa)
              : 0,
          },
        }
      : {}),
    totals: {
      outputTaxPaisa,
      inputTaxPaisa,
      furtherTaxPaisa,
      balancePayablePaisa,
      carryForwardPaisa,
      refundClaimedPaisa,
    },
    bankVerification: input.bankVerification ?? null,
    packetFingerprint: input.packetFingerprint,
  };
}

export function buildSalesTaxReadiness(input: {
  authority: string;
  canEstimate: boolean;
  approvalCurrent: boolean;
  approvedPacket: ApprovalPacket | null;
  portalMap: SalesTaxFbrPortalMap | null;
  todayIso?: IsoDate;
}): SalesTaxFbrReadiness {
  const blockers: string[] = [];
  const warnings: string[] = [];

  if (input.authority !== "FBR") {
    blockers.push("FBR Connect applies only to Federal (FBR) Sales Tax returns.");
  }
  if (!input.canEstimate) {
    blockers.push("Fix blocking invoice or figures issues before preparing FBR Connect.");
  }
  if (!input.approvalCurrent || !input.approvedPacket) {
    blockers.push("Approve your current return estimate on the Review return step first.");
  }

  const map = input.portalMap;
  const bank = map?.bankVerification ?? null;

  if (bank?.hasStatements) {
    if ((bank.pendingSuggestedMatchCount ?? 0) > 0) {
      warnings.push(
        `${bank.pendingSuggestedMatchCount} auto-matched invoice link${bank.pendingSuggestedMatchCount === 1 ? "" : "s"} still unconfirmed.`,
      );
    }
    if (bank.unreviewedTransactionCount > 0) {
      warnings.push(
        `${bank.unreviewedTransactionCount} bank transaction${bank.unreviewedTransactionCount === 1 ? "" : "s"} still unreviewed.`,
      );
    }
    if (bank.section73RiskCount > 0) {
      warnings.push(
        `${bank.section73RiskCount} registered purchase${bank.section73RiskCount === 1 ? "" : "s"} above Rs 50,000 ${bank.section73RiskCount === 1 ? "lacks" : "lack"} confirmed banking payment (Section 73 alert).`,
      );
    }
    if ((bank.section73CreditPending180dCount ?? 0) > 0) {
      const pending180d = bank.section73CreditPending180dCount ?? 0;
      warnings.push(
        `${pending180d} registered purchase${pending180d === 1 ? "" : "s"} above Rs 50,000 ${pending180d === 1 ? "is" : "are"} within the 180-day credit window — ensure bank settlement within 180 days under Section 73(2).`,
      );
    }
    if (bank.unmatchedCustomerReceiptCount > 0) {
      warnings.push(
        `${bank.unmatchedCustomerReceiptCount} customer receipt${bank.unmatchedCustomerReceiptCount === 1 ? "" : "s"} in the bank ${bank.unmatchedCustomerReceiptCount === 1 ? "is" : "are"} not linked to sales invoices.`,
      );
    }
  } else {
    warnings.push("No bank statement uploaded — return relies purely on invoice accrual records.");
  }

  const timeliness = map
    ? assessReturnTimeliness({
        period: map.period,
        balancePayablePaisa: map.totals.balancePayablePaisa,
        todayIso: input.todayIso,
      })
    : null;

  if (timeliness?.requiresRule14ThreeApproval) {
    warnings.push(
      `Rule 14(3): return is more than 6 months past its due date (${timeliness.returnDue}) — prior Commissioner IR permission is required to file in IRIS.`,
    );
  }

  const annexCCount = map?.annexC.length ?? 0;
  const annexACount = map?.annexA.length ?? 0;
  const annexBCount = map?.annexB.length ?? 0;
  const annexDCount = map?.annexD.length ?? 0;

  return {
    ready: blockers.length === 0,
    blockers,
    warnings,
    annexCCount,
    annexACount,
    annexBCount,
    annexDCount,
    isNilReturn:
      annexCCount === 0 &&
      annexACount === 0 &&
      annexBCount === 0 &&
      annexDCount === 0,
    balancePayableRupees: roundRupees(map?.totals.balancePayablePaisa ?? 0),
    carryForwardRupees: roundRupees(map?.totals.carryForwardPaisa ?? 0),
    refundClaimedRupees: roundRupees(map?.totals.refundClaimedPaisa ?? 0),
    bankVerified: Boolean(bank?.hasStatements),
    section73RiskCount: bank?.section73RiskCount ?? 0,
    section73CreditPending180dCount: bank?.section73CreditPending180dCount ?? 0,
    unmatchedCustomerReceiptCount: bank?.unmatchedCustomerReceiptCount ?? 0,
    rule14ThreeRequired: timeliness?.requiresRule14ThreeApproval ?? false,
    rule14ThreeCutoffIso: timeliness?.rule14ThreeCutoffIso ?? null,
    daysLateReturn: timeliness?.daysLateReturn ?? 0,
  };
}
