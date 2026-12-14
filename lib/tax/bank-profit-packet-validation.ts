import { otherSourcesPreviousReturnValidationError } from "./other-sources-previous-return";
import { prisma } from "@/lib/prisma";
import { buildBankProfitPacketPlan } from "./bank-profit-packet";
import { buildDividendPacketEvidence } from "./dividend-packet-evidence";
import { isBankProfitSupportedSourceSet } from "./business-bank-categories";

function sources(value:unknown): string[] {
  try { const parsed = typeof value === "string" ? JSON.parse(value) : value; return Array.isArray(parsed) ? parsed.map(String) : []; } catch { return []; }
}

/** Current owner-scoped evidence check before serving or dispatching a pinned packet. */
export async function bankProfitPacketValidationError(snapshot:any,filingDraftId:string,userId:string):Promise<string|null> {
  const draft = await prisma.filingDraft.findFirst({where:{id:filingDraftId,userId},select:{taxYear:true,filerType:true,incomeSources:true,taxCalculationRevision:true,taxWithheld:true,packetApprovalConfirmed:true}});
  if (!draft) return "Filing draft not found for this packet.";
  const liveSources = sources(draft.incomeSources), packetSources = sources(snapshot?.filing?.incomeSources);
  const envelope = snapshot?.otherSources?.bankProfit;
  if (!liveSources.includes("bank_profit") && !packetSources.includes("bank_profit") && !envelope) return null;
  const fail = "Bank Profit packet evidence or calculation changed. Recalculate and approve a fresh packet before desktop entry.";
  if (!draft.packetApprovalConfirmed || !draft.taxCalculationRevision || draft.taxCalculationRevision !== snapshot?.filing?.taxCalculationRevision || draft.taxYear !== snapshot?.filing?.taxYear || draft.filerType !== snapshot?.filing?.filerType || JSON.stringify(liveSources) !== JSON.stringify(packetSources) || !isBankProfitSupportedSourceSet(liveSources) || !envelope) return fail;
  const includesDividend = liveSources.includes("dividend");
  const [user,documents,selections,ledgerEntries,calculationLines,credits,dividendDocuments,dividendSelections] = await Promise.all([
    prisma.user.findUnique({where:{id:userId},select:{cnic:true}}),
    prisma.document.findMany({where:{filingDraftId,userId,documentType:"bank_certificate"},select:{id:true,extractionStatus:true,extractedData:true,bankProfitSubcategory:true}}),
    prisma.filingIncomeSelection.findMany({where:{filingDraftId,userId,source:"bank_profit",status:"SELECTED"},select:{subcategory:true}}),
    prisma.ledgerEntry.findMany({where:{filingDraftId,userId},select:{entryType:true,category:true,amount:true}}),
    prisma.filingTaxCalculationLine.findMany({where:{filingDraftId,userId,calculationRevision:draft.taxCalculationRevision},select:{source:true,subcategory:true,taxBase:true,calculatedTax:true,detailsJson:true}}),
    prisma.filingTaxCredit.findMany({where:{filingDraftId,userId},select:{amount:true}}),
    includesDividend
      ? prisma.document.findMany({where:{filingDraftId,userId,documentType:"dividend_certificate"},select:{id:true,extractedData:true,dividendSubcategory:true,extractionStatus:true}})
      : Promise.resolve([]),
    includesDividend
      ? prisma.filingIncomeSelection.findMany({where:{filingDraftId,userId,source:"dividend",status:"SELECTED"},select:{subcategory:true}})
      : Promise.resolve([]),
  ]);
  if (credits.some(credit=>Number(credit.amount)>0)) return fail;
  let allowedBonusSharesTaxPayment: number | undefined;
  let companionTaxWithheld: number | undefined;
  if (includesDividend) {
    const dividendProof = buildDividendPacketEvidence({
      documents: dividendDocuments,
      selectedSubcategories: dividendSelections.map(row => row.subcategory),
      ledgerEntries,
      incomeSources: liveSources,
    });
    if (dividendProof.ok === false) return dividendProof.reason;
    allowedBonusSharesTaxPayment = dividendProof.bonusTaxPaidInBank ? dividendProof.bonusTaxWithheld : undefined;
    companionTaxWithheld = dividendProof.taxWithheld;
  }
  const result = buildBankProfitPacketPlan({taxYear:draft.taxYear,filerType:draft.filerType,incomeSources:liveSources,taxpayerCnic:user?.cnic,documents,selectedSubcategories:selections.map(row=>row.subcategory),ledgerEntries,allowedBonusSharesTaxPayment,companionTaxWithheld,calculationRevision:draft.taxCalculationRevision,calculationLines,storedTaxWithheld:draft.taxWithheld});
  if (result.ok === false) return result.reason;
  if (JSON.stringify(envelope) !== JSON.stringify(result.plan)) return fail;
  const map = snapshot.portalFieldMapDetailed ?? snapshot.portalFieldMap;
  const outflows = (Array.isArray(map) ? map.filter(row=>row.sourceGroup === "wealthFields") : map?.wealthFields ?? []).filter((row:any)=>String(row.irisCode)==="7098");
  const bankProfitOutflows = outflows.filter((row:any)=>row.rowDescriptionIncludes === "Income tax deducted u/s 151");
  const otherOutflows = outflows.filter((row:any)=>row.rowDescriptionIncludes !== "Income tax deducted u/s 151");
  const allowedOtherOutflows = includesDividend
    ? new Set(["Income tax deducted u/s 150", "Income tax deducted u/s 236Z"])
    : new Set<string>();
  if (otherOutflows.some((row:any)=>!allowedOtherOutflows.has(String(row.rowDescriptionIncludes)))) return fail;
  if (result.proof.taxWithheld > 0 ? bankProfitOutflows.length !== 1 || Number(bankProfitOutflows[0].ourAmount ?? bankProfitOutflows[0].value) !== result.proof.taxWithheld : bankProfitOutflows.length !== 0) return fail;
  return otherSourcesPreviousReturnValidationError(snapshot,filingDraftId,userId);
}
