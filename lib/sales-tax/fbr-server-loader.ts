/**
 * Server-side loader that computes an authoritative FBR Sales Tax filing
 * context (merged invoice grids, STR-7 estimate, fingerprint/approval
 * currency, bank verification summary, and portalMap) directly from Prisma.
 *
 * Used by:
 *   - app/actions/sales-tax-fbr.ts
 *   - app/api/sales-tax/[id]/export/route.ts
 *   - app/api/local-agent/jobs/[jobId]/context/route.ts
 *   - app/api/local-agent/jobs/[jobId]/status/route.ts
 *
 * Strictly isolated to authority FBR and from Income Tax (`FilingDraft`).
 */

import { prisma } from "@/lib/prisma";
import { toMoneyNumberOrNull } from "@/lib/money";
import { analyzeUploads } from "./analyze-uploads";
import { todayInPakistan } from "./dates";
import {
  evaluateSalesTaxBankVerification,
  normalizeInvoiceCandidates,
  rupeesToPaisaSafe,
} from "./bank-reconcile";
import type { SalesTaxBankVerificationSummary } from "./bank-types";
import {
  buildEstimate,
  fingerprintOf,
  isApprovalCurrent,
  type ApprovalPacket,
  type FileSummary,
} from "./estimate";
import {
  buildSalesTaxFbrPortalMap,
  buildSalesTaxReadiness,
  type SalesTaxFbrReadiness,
} from "./fbr-portal-map";
import type { SalesTaxFbrPortalMap } from "./fbr-portal-types";
import { parseStoredFigures, type ReturnFigures } from "./figures";
import {
  MANUAL_KIND,
  mergeManualGrid,
  parseStoredManual,
} from "./manual-invoices";
import type { CellGrid } from "./template-reader";
import type { ReturnResult, TaxPeriod } from "./types";

export interface SalesTaxFbrContext {
  filing: {
    id: string;
    userId: string;
    businessId: string;
    authority: string;
    periodYear: number;
    periodMonth: number;
    status: string;
    approvedAt: Date | null;
    filedAt: Date | null;
    fbrReferenceNo: string | null;
  };
  business: {
    id: string;
    businessName: string;
    registrationNo: string;
  };
  period: TaxPeriod;
  salesGrid: CellGrid | null;
  purchaseGrid: CellGrid | null;
  figures: ReturnFigures;
  result: ReturnResult;
  fingerprint: string;
  approvedPacket: ApprovalPacket | null;
  approvalCurrent: boolean;
  bankVerification: SalesTaxBankVerificationSummary | null;
  portalMap: SalesTaxFbrPortalMap;
  readiness: SalesTaxFbrReadiness;
}

export async function loadSalesTaxFbrContext(
  userId: string,
  filingId: string,
): Promise<SalesTaxFbrContext | null> {
  const filing = await prisma.salesTaxFiling.findFirst({
    where: { id: String(filingId ?? ""), userId, authority: "FBR" },
    include: {
      business: true,
      uploads: {
        select: {
          kind: true,
          fileName: true,
          fileSize: true,
          updatedAt: true,
          grid: true,
        },
      },
    },
  });
  if (!filing || filing.authority !== "FBR" || !filing.business) return null;

  const period: TaxPeriod = {
    year: filing.periodYear,
    month: filing.periodMonth,
  };
  const registrationNo = filing.business.registrationNo ?? "";

  const mergeSide = (kind: "SALES" | "PURCHASES") => {
    const file = filing.uploads.find((u) => u.kind === kind);
    const manual = filing.uploads.find((u) => u.kind === MANUAL_KIND[kind]);
    const entries = manual ? parseStoredManual(manual.grid) : [];
    const fileGrid = file ? (file.grid as CellGrid) : null;
    const grid = mergeManualGrid({
      kind,
      fileGrid,
      entries,
      registrationNo,
      period,
    });
    return { file, manual, entries, grid };
  };

  const salesSide = mergeSide("SALES");
  const purchaseSide = mergeSide("PURCHASES");

  const analysis = analyzeUploads({
    registrationNo,
    period,
    salesGrid: salesSide.grid,
    purchaseGrid: purchaseSide.grid,
  });

  const summarizeSide = (
    part: ReturnType<typeof mergeSide>,
    stats: typeof analysis.sales,
  ): FileSummary | null => {
    if (!stats || (!part.file && part.entries.length === 0)) return null;
    return {
      fileName: part.file ? part.file.fileName : "Entered by hand",
      invoiceCount: stats.invoiceCount,
      valuePaisa: stats.valuePaisa,
      taxPaisa: stats.taxPaisa,
    };
  };

  const files = {
    sales: summarizeSide(salesSide, analysis.sales),
    purchases: summarizeSide(purchaseSide, analysis.purchases),
  };

  const figures = parseStoredFigures(filing.figures);
  const result = buildEstimate({
    registrationNo,
    period,
    salesGrid: salesSide.grid,
    purchaseGrid: purchaseSide.grid,
    figures,
  });

  const fingerprint = fingerprintOf({
    period,
    registrationNo,
    figures,
    files,
    result,
  });

  const approvedPacket =
    filing.approvedPacket &&
    typeof filing.approvedPacket === "object" &&
    !Array.isArray(filing.approvedPacket)
      ? (filing.approvedPacket as unknown as ApprovalPacket)
      : null;

  const approvalCurrent = Boolean(
    filing.approvedAt &&
      isApprovalCurrent(approvedPacket, { fingerprint }),
  );

  const [statementCount, txns, matches] = await Promise.all([
    prisma.salesTaxBankStatement.count({
      where: { userId, filingId: filing.id },
    }),
    prisma.salesTaxBankTransaction.findMany({
      where: { userId, filingId: filing.id },
      include: { bankAccount: { select: { accountLabel: true } } },
    }),
    prisma.salesTaxInvoiceBankMatch.findMany({
      where: { userId, filingId: filing.id },
    }),
  ]);

  let bankVerification: SalesTaxBankVerificationSummary | null = null;
  if (statementCount > 0 || txns.length > 0 || matches.length > 0) {
    const candidates = normalizeInvoiceCandidates(
      salesSide.grid,
      purchaseSide.grid,
    );
    const evalResult = evaluateSalesTaxBankVerification({
      statementCount,
      candidates,
      transactions: txns.map((t) => ({
        id: t.id,
        bankAccountId: t.bankAccountId,
        bankAccountLabel: t.bankAccount.accountLabel,
        transactionDate: t.transactionDate
          ? t.transactionDate.toISOString().slice(0, 10)
          : null,
        description: t.description,
        debitPaisa: rupeesToPaisaSafe(toMoneyNumberOrNull(t.debit)),
        creditPaisa: rupeesToPaisaSafe(toMoneyNumberOrNull(t.credit)),
        classificationStatus: t.classificationStatus,
        effectiveCategory: t.confirmedCategory || t.suggestedCategory || null,
        counterpartyName: t.counterpartyName,
        counterpartyRegNo: t.counterpartyRegNo,
        referenceNo: t.referenceNo,
      })),
      matches: matches.map((m) => ({
        id: m.id,
        transactionId: m.transactionId,
        invoiceSide: m.invoiceSide === "PURCHASES" ? "PURCHASES" : "SALES",
        invoiceRowKey: m.invoiceRowKey,
        matchedAmountPaisa: rupeesToPaisaSafe(toMoneyNumberOrNull(m.matchedAmount)),
        withholdingAmountPaisa: rupeesToPaisaSafe(
          toMoneyNumberOrNull(m.withholdingAmount),
        ),
        matchStatus:
          m.matchStatus === "CONFIRMED" || m.matchStatus === "REJECTED"
            ? m.matchStatus
            : "SUGGESTED",
        matchScore: m.matchScore,
        matchReason: m.matchReason,
      })),
      taxPaidPreviousReturn36Paisa: figures.adjustments.taxPaidPreviousReturn36,
      referenceDateIso: todayInPakistan(),
    });
    bankVerification = evalResult.summary;
  }

  const portalMap = buildSalesTaxFbrPortalMap({
    authority: filing.authority,
    period,
    businessName: filing.business.businessName,
    registrationNo,
    salesGrid: salesSide.grid,
    purchaseGrid: purchaseSide.grid,
    figures,
    result,
    packetFingerprint: fingerprint,
    bankVerification,
  });

  const readiness = buildSalesTaxReadiness({
    authority: filing.authority,
    canEstimate: result.canEstimate,
    approvalCurrent,
    approvedPacket,
    portalMap,
    todayIso: todayInPakistan(),
  });

  return {
    filing: {
      id: filing.id,
      userId: filing.userId,
      businessId: filing.businessId,
      authority: filing.authority,
      periodYear: filing.periodYear,
      periodMonth: filing.periodMonth,
      status: filing.status,
      approvedAt: filing.approvedAt,
      filedAt: filing.filedAt,
      fbrReferenceNo: filing.fbrReferenceNo,
    },
    business: {
      id: filing.business.id,
      businessName: filing.business.businessName,
      registrationNo,
    },
    period,
    salesGrid: salesSide.grid,
    purchaseGrid: purchaseSide.grid,
    figures,
    result,
    fingerprint,
    approvedPacket,
    approvalCurrent,
    bankVerification,
    portalMap,
    readiness,
  };
}
