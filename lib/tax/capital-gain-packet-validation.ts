import { prisma } from "@/lib/prisma";
import { toMoneyAmount, type MoneyInput } from "../money";
import { resolveCapitalGainsCalculationEvidence } from "./capital-gains-calculation-evidence";
import {
  buildCapitalGainFinalTaxPlanFromEvidence,
  buildCapitalGainTaxDeductionAgentFields,
} from "./capital-gain-portal-map";
import { otherSourcesPreviousReturnValidationError } from "./other-sources-previous-return";
import { PORTAL_ROW_EVIDENCE } from "./portal-row-evidence";

type CalculationLine = {
  source: string;
  subcategory?: string;
  taxBase: unknown;
  calculatedTax?: unknown;
  detailsJson: string;
};

export function buildCapitalGainPacketEvidence(input: {
  userId: string;
  filingDraftId: string;
  taxYear: number;
  filerType: string | null;
  taxpayerCnic: string | null | undefined;
  taxpayerListStatus: string | null | undefined;
  incomeSources: readonly string[];
  selectedSubcategories: readonly string[];
  documents: { id: string; extractionStatus: string; extractedData: string | null }[];
  ledgerEntries: { entryType: string; category: string | null; amount: unknown }[];
  taxCredits: readonly { amount: unknown }[];
  calculationRevision: string | null | undefined;
  calculationLines: readonly CalculationLine[];
  storedTaxWithheld: unknown;
}) {
  const fail = (reason: string) => ({ ok: false as const, reason });
  if (
    input.taxYear !== 2026 ||
    input.filerType !== "myself" ||
    input.incomeSources.length !== 1 ||
    input.incomeSources[0] !== "capital_gains"
  ) {
    return fail(
      "Capital Gains packets support only TY2026 Myself Capital Gains-only filings. Untested combinations remain blocked.",
    );
  }
  if (
    input.taxCredits.some(
      (credit) => toMoneyAmount(credit.amount as MoneyInput) > 0,
    )
  ) {
    return fail(
      "Capital Gains statement withholding and stored tax-credit records require reviewed attribution; duplicate credit is blocked.",
    );
  }
  const proof = resolveCapitalGainsCalculationEvidence({
    userId: input.userId,
    filingDraftId: input.filingDraftId,
    taxYear: input.taxYear,
    filerType: input.filerType,
    taxpayerCnic: String(input.taxpayerCnic ?? ""),
    incomeSources: [...input.incomeSources],
    selectedSubcategories: [...input.selectedSubcategories],
    documents: input.documents,
    ledgerEntries: input.ledgerEntries.map((entry) => ({
      entryType: entry.entryType,
      category: String(entry.category ?? ""),
      amount: entry.amount,
    })),
  });
  if (proof.ok === false) return proof;
  if (
    !input.calculationRevision ||
    Math.abs(
      toMoneyAmount(input.storedTaxWithheld as MoneyInput) - proof.taxWithheld,
    ) > 0.01
  ) {
    return fail(
      "Capital Gains calculation revision or actual withholding is stale. Recalculate and approve a fresh packet.",
    );
  }
  const cgLines = input.calculationLines.filter(
    (line) => line.source === "capital_gains",
  );
  if (
    cgLines.length !== 1 ||
    (cgLines[0].subcategory !== undefined &&
      cgLines[0].subcategory !== "certain-debt-securities") ||
    Number(cgLines[0].taxBase) !== proof.grossGain ||
    (() => {
      try {
        const details = JSON.parse(cgLines[0].detailsJson);
        const hasDebtSecurityRule =
          Array.isArray(details.appliedRuleIds) &&
          details.appliedRuleIds.includes("TY2026-151A-DEBT-SECURITY-GAIN");
        return (
          details.capitalGainsEvidenceFingerprint !== proof.evidenceFingerprint ||
          (!hasDebtSecurityRule && details.isFinalTax !== true)
        );
      } catch {
        return true;
      }
    })()
  ) {
    return fail(
      "Capital Gains calculation no longer matches current reviewed statement evidence or final-tax treatment. Recalculate and approve a fresh packet.",
    );
  }
  const plan = buildCapitalGainFinalTaxPlanFromEvidence({
    grossGain: proof.grossGain,
    taxWithheld: proof.taxWithheld,
    filerStatus: input.taxpayerListStatus,
    sourceId: input.documents[0]?.id,
  });
  if (plan.kind !== "rows") {
    return fail(
      plan.kind === "gap"
        ? plan.reason
        : "Capital Gains portal row could not be mapped cleanly.",
    );
  }
  const agentFields = buildCapitalGainTaxDeductionAgentFields(
    plan,
    PORTAL_ROW_EVIDENCE,
  );
  if (agentFields.length !== plan.rows.length || agentFields.length !== 1) {
    return fail(
      "Capital Gains portal row evidence contract (64220158 EED) is missing or incomplete.",
    );
  }
  return {
    ok: true as const,
    proof,
    plan,
    agentFields,
    envelope: {
      version: "capital-gain-final-tax-v1" as const,
      evidenceFingerprint: proof.evidenceFingerprint,
      agentFields,
      wealth: {
        finalTaxIncome: {
          irisCode: "7033",
          expected: proof.grossGain,
          readOnly: true as const,
        },
        taxOutflow: {
          irisCode: "7098",
          section: "151A",
          amount: proof.taxWithheld,
        },
      },
    },
  };
}

function sources(value: unknown): string[] | null {
  try {
    const parsed = typeof value === "string" ? JSON.parse(value) : value;
    return Array.isArray(parsed) && parsed.every((item) => typeof item === "string")
      ? parsed
      : null;
  } catch {
    return null;
  }
}

/** Re-read current owner-scoped evidence before serving or dispatching any CG packet. */
export async function capitalGainPacketValidationError(
  snapshot: any,
  filingDraftId: string,
  userId: string,
): Promise<string | null> {
  const draft = await prisma.filingDraft.findFirst({
    where: { id: filingDraftId, userId },
    select: {
      taxYear: true,
      filerType: true,
      taxpayerListStatus: true,
      incomeSources: true,
      taxCalculationRevision: true,
      taxWithheld: true,
      packetApprovalConfirmed: true,
    },
  });
  if (!draft) return "Filing draft not found for this packet.";
  const liveSources = sources(draft.incomeSources);
  const packetSources = sources(snapshot?.filing?.incomeSources);
  const envelope = snapshot?.otherSources?.capitalGainFinalTax;
  if (
    !liveSources?.includes("capital_gains") &&
    !packetSources?.includes("capital_gains") &&
    !envelope
  ) {
    return null;
  }
  const fail =
    "Capital Gains packet evidence or calculation changed. Recalculate and approve a fresh packet before continuing.";
  if (
    draft.taxYear !== 2026 ||
    draft.filerType !== "myself" ||
    liveSources?.length !== 1 ||
    liveSources[0] !== "capital_gains" ||
    packetSources?.length !== 1 ||
    packetSources[0] !== "capital_gains"
  ) {
    return fail;
  }
  if (
    snapshot?.filing?.taxYear !== draft.taxYear ||
    snapshot?.filing?.filerType !== draft.filerType ||
    snapshot?.filing?.taxpayerListStatus !== draft.taxpayerListStatus ||
    !draft.packetApprovalConfirmed ||
    !draft.taxCalculationRevision ||
    snapshot?.filing?.taxCalculationRevision !== draft.taxCalculationRevision ||
    envelope?.version !== "capital-gain-final-tax-v1"
  ) {
    return fail;
  }
  const [user, documents, selections, ledgerEntries, calculationLines, taxCredits] =
    await Promise.all([
      prisma.user.findUnique({ where: { id: userId }, select: { cnic: true } }),
      prisma.document.findMany({
        where: { filingDraftId, userId, documentType: "cgt_statement" },
        select: { id: true, extractionStatus: true, extractedData: true },
      }),
      prisma.filingIncomeSelection.findMany({
        where: { filingDraftId, userId, source: "capital_gains", status: "SELECTED" },
        select: { subcategory: true },
      }),
      prisma.ledgerEntry.findMany({
        where: { filingDraftId, userId },
        select: { entryType: true, category: true, amount: true },
      }),
      prisma.filingTaxCalculationLine.findMany({
        where: {
          filingDraftId,
          userId,
          calculationRevision: draft.taxCalculationRevision,
        },
        select: { source: true, subcategory: true, taxBase: true, calculatedTax: true, detailsJson: true },
      }),
      prisma.filingTaxCredit.findMany({
        where: { filingDraftId, userId },
        select: { amount: true },
      }),
    ]);
  const current = buildCapitalGainPacketEvidence({
    userId,
    filingDraftId,
    taxYear: draft.taxYear,
    filerType: draft.filerType,
    taxpayerCnic: user?.cnic,
    taxpayerListStatus: draft.taxpayerListStatus,
    incomeSources: liveSources,
    selectedSubcategories: selections.map((row) => row.subcategory),
    documents,
    ledgerEntries,
    taxCredits,
    calculationRevision: draft.taxCalculationRevision,
    calculationLines,
    storedTaxWithheld: draft.taxWithheld,
  });
  if (current.ok === false) return current.reason;
  if (JSON.stringify(envelope) !== JSON.stringify(current.envelope)) return fail;
  const map = snapshot?.portalFieldMapDetailed ?? snapshot?.portalFieldMap;
  const outflows = (
    Array.isArray(map)
      ? map.filter((row) => row.sourceGroup === "wealthFields")
      : map?.wealthFields ?? []
  ).filter((row: any) => String(row.irisCode) === "7098");
  if (
    current.proof.taxWithheld > 0
      ? outflows.length !== 1 ||
        outflows[0].rowDescriptionIncludes !== "Income tax deducted u/s 151A" ||
        Number(outflows[0].ourAmount ?? outflows[0].value) !==
          current.proof.taxWithheld
      : outflows.length !== 0
  ) {
    return fail;
  }
  return otherSourcesPreviousReturnValidationError(snapshot, filingDraftId, userId);
}
