import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { capitalKey, capitalMonth, capitalSourceStatus } from "./capital-ledger";
import { validatePraWorkpaper } from "./workpapers";

/** A bounded owner-scoped snapshot. Must be called under lockReviewOwnerDrafts. */
export async function readPraReviewSnapshot(tx: Prisma.TransactionClient, userId: string, draftId: string) {
  const draft = await tx.praPreparationDraft.findFirst({ where: { id: draftId, userId }, select: { id: true, businessName: true, registrationNo: true, branchBusinessId: true, serviceDescription: true, periodStart: true, periodEnd: true, reviewedAt: true, updatedAt: true } });
  if (!draft) throw new Error("NOT_FOUND");
  const key = capitalKey(draft.registrationNo);
  if (!key) throw new Error("REGISTRATION");
  const [workpapers, evidence, statements, rows, links, plans] = await Promise.all([
    tx.praPreparationWorkpaper.findMany({where:{draftId},orderBy:{id:"asc"},take:501}),
    tx.praPreparationEvidence.findMany({where:{draftId,userId},select:{id:true,category:true,fileName:true,mimeType:true,sizeBytes:true,sha256:true},orderBy:{id:"asc"},take:41}),
    tx.praPreparationBankStatement.findMany({where:{draftId,userId},select:{id:true,fileName:true,sha256:true,rowCount:true,warningsJson:true},orderBy:{id:"asc"},take:11}),
    tx.praPreparationBankTransaction.findMany({where:{draftId,userId},select:{id:true,statementId:true,sourceRow:true,dateText:true,description:true,debitText:true,creditText:true,category:true,reviewNote:true},orderBy:[{statementId:"asc"},{sourceRow:"asc"},{id:"asc"}],take:5001}),
    tx.praPreparationEvidenceLink.findMany({where:{draftId,userId},select:{id:true,transactionId:true,evidenceId:true,note:true},orderBy:{id:"asc"},take:40001}),
    tx.praCapitalPlan.findMany({where:{userId,businessKey:key,status:"ACTIVE"},select:{id:true,sourceWorkpaperId:true,sourceRevision:true,sourceInvoice:true,sourceSupplier:true,totalPaisa:true,startMonth:true,remainderPolicy:true,capTreatment:true,entries:{select:{id:true,month:true,draftId:true,amountPaisa:true,status:true,voidReason:true},orderBy:{id:"asc"},take:13}},orderBy:{id:"asc"},take:501}),
  ]);
  // Never silently omit corrupt cross-owner child rows under this draft.
  const [allEvidence,allStatements,allRows,allLinks]=await Promise.all([
    tx.praPreparationEvidence.count({where:{draftId}}),tx.praPreparationBankStatement.count({where:{draftId}}),
    tx.praPreparationBankTransaction.count({where:{draftId}}),tx.praPreparationEvidenceLink.count({where:{draftId}}),
  ]);
  if(allEvidence!==evidence.length||allStatements!==statements.length||allRows!==rows.length||allLinks!==links.length) throw new Error("RELATION");
  if (workpapers.length>500 || evidence.length>40 || statements.length>10 || rows.length>5000 || links.length>40000 || plans.length>500 || plans.some(p=>p.entries.length>12)) throw new Error("LIMIT");
  if(plans.some(p=>!capitalMonth(p.startMonth) || !["first","last"].includes(p.remainderPolicy) || !["before","after"].includes(p.capTreatment) || p.totalPaisa<0n || p.entries.some(e=>!capitalMonth(e.month)||e.amountPaisa<0n))) throw new Error("RELATION");
  const statementIds=new Set(statements.map(x=>x.id)), rowIds=new Set(rows.map(x=>x.id)), evidenceIds=new Set(evidence.map(x=>x.id));
  if (rows.some(x=>!statementIds.has(x.statementId)) || links.some(x=>!rowIds.has(x.transactionId)||!evidenceIds.has(x.evidenceId))) throw new Error("RELATION");
  const parsedWorkpapers=workpapers.map((w)=>{
    const parsed=validatePraWorkpaper(w.kind,w.data);
    if (![1,2,3].includes(w.schemaVersion) || !parsed.ok || (w.evidenceId && !evidenceIds.has(w.evidenceId))) throw new Error("WORKPAPER");
    return {id:w.id,kind:parsed.kind,revision:w.revision,data:parsed.data,evidenceId:w.evidenceId,updatedAt:w.updatedAt.toISOString()};
  });
  const sourceRows=await tx.praPreparationWorkpaper.findMany({where:{id:{in:plans.map(p=>p.sourceWorkpaperId)},draft:{userId}},select:{id:true,revision:true,kind:true,schemaVersion:true}});
  const sources=new Map(sourceRows.map(s=>[s.id,s]));
  const snapshot={
    draft:{id:draft.id,businessName:draft.businessName,registrationNo:draft.registrationNo,branchBusinessId:draft.branchBusinessId,serviceDescription:draft.serviceDescription,periodStart:draft.periodStart.toISOString().slice(0,10),periodEnd:draft.periodEnd.toISOString().slice(0,10)},
    workpapers:parsedWorkpapers,evidence,statements,rows,links,
    capital:plans.map(p=>({id:p.id,invoice:p.sourceInvoice,supplier:p.sourceSupplier,totalPaisa:p.totalPaisa.toString(),start:p.startMonth,rounding:p.remainderPolicy,cap:p.capTreatment,sourceStatus:capitalSourceStatus(p.sourceRevision,sources.get(p.sourceWorkpaperId)),entries:p.entries.map(e=>({...e,amountPaisa:e.amountPaisa.toString()}))})),
  };
  // Normal PRA mutations append an audit event. Count supplements timestamps
  // so change-then-revert within one clock millisecond cannot reuse a token.
  // Owner-wide is deliberately conservative: an unrelated PRA edit can ask
  // for review again. Audit deletes/out-of-band writes are outside this contract.
  const auditCount=await tx.taxAuditEvent.count({where:{userId,praPreparationDraftId:{not:null}}});
  return { snapshot, reviewedAt:draft.reviewedAt, version:`${draft.updatedAt.toISOString()}:${auditCount}` };
}

/** All normal PRA draft mutations lock their draft; capital writes also lock the
 * owner before touching other drafts. Lock in the same order. Locking every
 * owned draft covers sources of capital plans from other months. */
export async function lockReviewOwnerDrafts(tx:Prisma.TransactionClient,userId:string) {
  // NO KEY UPDATE serializes with capital's FOR UPDATE but remains compatible
  // with the FK key-share lock taken by a draft writer inserting audit events.
  // FOR UPDATE here can deadlock: reviewer holds user/waits for draft while a
  // writer holds draft/waits for the audit event's user foreign-key check.
  await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR NO KEY UPDATE`;
  const locked=await tx.$queryRaw<{id:string}[]>`SELECT "id" FROM "PraPreparationDraft" WHERE "userId" = ${userId} ORDER BY "id" LIMIT 101 FOR UPDATE`;
  if (locked.length>100) throw new Error("LIMIT");
}

// Hash the exact serialized snapshot returned to the browser, not aggregate maxima.
export function praSnapshotToken(snapshot:Awaited<ReturnType<typeof readPraReviewSnapshot>>["snapshot"], draftVersion:string):string {
  return createHash("sha256").update(JSON.stringify({version:1,draftVersion,snapshot})).digest("hex");
}
export type PraReviewSnapshot=Awaited<ReturnType<typeof readPraReviewSnapshot>>["snapshot"];
