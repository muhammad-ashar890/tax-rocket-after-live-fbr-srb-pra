import { otherSourcesPreviousReturnValidationError } from "./other-sources-previous-return";
import { prisma } from "@/lib/prisma";
import { buildDividendPacketEvidence } from "./dividend-packet-evidence";
import { isDividendSupportedSourceSet } from "./business-bank-categories";

function sources(value: unknown): string[] | null {
  try {
    const parsed = typeof value === "string" ? JSON.parse(value) : value;
    return Array.isArray(parsed) && parsed.every(item => typeof item === "string") ? parsed : null;
  } catch { return null; }
}

/** Re-read current evidence before serving any pinned Dividend packet. Never repairs it. */
export async function dividendPacketValidationError(snapshot: any, filingDraftId: string, userId: string): Promise<string | null> {
  const draft = await prisma.filingDraft.findFirst({
    where: { id: filingDraftId, userId },
    select: { taxYear: true, filerType: true, incomeSources: true, taxCalculationRevision: true, packetApprovalConfirmed: true },
  });
  if (!draft) return "Filing draft not found for this packet.";
  const liveSources = sources(draft.incomeSources);
  const packetSources = sources(snapshot?.filing?.incomeSources);
  const envelope = snapshot?.otherSources?.taxDeductions;
  const bonusEnvelope = snapshot?.otherSources?.bonusShares;
  if (!liveSources?.includes("dividend") && !packetSources?.includes("dividend") && !envelope && !bonusEnvelope) return null;
  const fail = "Dividend packet evidence or calculation changed. Recalculate and approve a fresh packet before continuing.";
  if (draft.taxYear !== 2026 || draft.filerType !== "myself" || !liveSources || !packetSources || JSON.stringify(liveSources) !== JSON.stringify(packetSources) || !isDividendSupportedSourceSet(liveSources)) return fail;
  if (snapshot?.filing?.taxYear !== draft.taxYear || snapshot?.filing?.filerType !== draft.filerType || !draft.packetApprovalConfirmed || !draft.taxCalculationRevision || snapshot?.filing?.taxCalculationRevision !== draft.taxCalculationRevision) return fail;
  if (!envelope && !bonusEnvelope) return fail;
  const [documents, selections, ledgerEntries, lines] = await Promise.all([
    prisma.document.findMany({ where: { filingDraftId, userId, documentType: "dividend_certificate" }, select: { id: true, extractedData: true, dividendSubcategory: true, extractionStatus: true } }),
    prisma.filingIncomeSelection.findMany({ where: { filingDraftId, userId, source: "dividend", status: "SELECTED" }, select: { subcategory: true } }),
    prisma.ledgerEntry.findMany({ where: { filingDraftId, userId }, select: { entryType: true, category: true, amount: true } }),
    prisma.filingTaxCalculationLine.findMany({ where: { filingDraftId, userId, calculationRevision: draft.taxCalculationRevision }, select: { source: true, taxBase: true, detailsJson: true } }),
  ]);
  const proof = buildDividendPacketEvidence({ documents, selectedSubcategories: selections.map(row => row.subcategory), ledgerEntries, incomeSources: liveSources });
  if (proof.ok === false) return proof.reason;
  if (proof.agentFields.length > 0) {
    if (!envelope || envelope.version !== "dividend-final-tax-v1" || envelope.evidenceFingerprint !== proof.evidenceFingerprint || JSON.stringify(envelope.agentFields) !== JSON.stringify(proof.agentFields) || JSON.stringify(envelope.wealth) !== JSON.stringify(proof.wealth)) return fail;
  } else if (envelope) {
    return fail;
  }
  if (proof.bonusSharesAgentFields.length > 0) {
    if (!bonusEnvelope || bonusEnvelope.version !== "bonus-shares-final-tax-v1" || bonusEnvelope.evidenceFingerprint !== proof.evidenceFingerprint || JSON.stringify(bonusEnvelope.agentFields) !== JSON.stringify(proof.bonusSharesAgentFields) || JSON.stringify(bonusEnvelope.wealth) !== JSON.stringify(proof.bonusSharesWealth)) return fail;
  } else if (bonusEnvelope) {
    return fail;
  }
  const dividendLines = lines.filter(line => line.source === "dividend");
  if (!dividendLines.length || dividendLines.some(line => !Number.isFinite(Number(line.taxBase))) || dividendLines.some(line => {
    try { return JSON.parse(line.detailsJson).dividendEvidenceFingerprint !== proof.evidenceFingerprint; } catch { return true; }
  }) || Math.abs(dividendLines.reduce((sum, line) => sum + Number(line.taxBase), 0) - proof.grossAmount) > 0.01) return fail;
  const map = snapshot?.portalFieldMapDetailed ?? snapshot?.portalFieldMap;
  const wealthFields = Array.isArray(map) ? map.filter((row: any) => row.sourceGroup === "wealthFields") : map?.wealthFields ?? [];
  const outflows150 = wealthFields.filter((row: any) => String(row.irisCode) === "7098" && row.rowDescriptionIncludes === "Income tax deducted u/s 150");
  const outflows236z = wealthFields.filter((row: any) => String(row.irisCode) === "7098" && row.rowDescriptionIncludes === "Income tax deducted u/s 236Z");
  const includesBankProfit = liveSources.includes("bank_profit");
  const otherOutflows = wealthFields.filter(
    (row: any) =>
      String(row.irisCode) === "7098" &&
      row.rowDescriptionIncludes !== "Income tax deducted u/s 150" &&
      row.rowDescriptionIncludes !== "Income tax deducted u/s 236Z" &&
      !(includesBankProfit && row.rowDescriptionIncludes === "Income tax deducted u/s 151"),
  );
  if (otherOutflows.length > 0) return fail;
  if (proof.cashTaxWithheld > 0 ? outflows150.length !== 1 || Number(outflows150[0].ourAmount ?? outflows150[0].value) !== proof.cashTaxWithheld : outflows150.length !== 0) return fail;
  if (proof.bonusTaxWithheld > 0 ? outflows236z.length !== 1 || Number(outflows236z[0].ourAmount ?? outflows236z[0].value) !== proof.bonusTaxWithheld : outflows236z.length !== 0) return fail;
  const investments7006 = wealthFields.filter((row: any) => String(row.irisCode) === "7006");
  if (investments7006.length !== proof.investmentTargets.length) return fail;
  for (const target of proof.investmentTargets) {
    const matched = investments7006.filter((row: any) => row.rowDescriptionIncludes === target.investmentTitle);
    if (matched.length !== 1 || Number(matched[0].ourAmount ?? matched[0].value) !== target.amount) return fail;
  }
  const inflows7034 = wealthFields.filter((row: any) => String(row.irisCode) === "7034");
  const bonusInflowDescription = proof.bonusSharesWealth?.inflowAdjustment?.description ?? "Bonus shares issued u/s 236Z";
  if (proof.bonusGrossAmount > 0) {
    const matchedInflows = inflows7034.filter((row: any) => row.rowDescriptionIncludes === bonusInflowDescription);
    if (inflows7034.length !== 1 || matchedInflows.length !== 1 || Number(matchedInflows[0].ourAmount ?? matchedInflows[0].value) !== proof.bonusGrossAmount) {
      return fail;
    }
  } else if (inflows7034.length > 0) {
    return fail;
  }
  if (proof.bonusTaxPaidInBank && wealthFields.some((row: any) => String(row.irisCode) === "7052")) return fail;
  return otherSourcesPreviousReturnValidationError(snapshot,filingDraftId,userId);
}
