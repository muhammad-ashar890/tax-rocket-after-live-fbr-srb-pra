"use server";
import {getServerSession} from "next-auth/next";
import {authOptions} from "@/lib/auth";
import { SALES_TAX_ENABLED } from "@/lib/feature-flags";
import {prisma} from "@/lib/prisma";
import {PRA_PREPARATION_WORKSPACE_ENABLED} from "@/lib/sales-tax/pra/rollout";
import {lockReviewOwnerDrafts, praSnapshotToken, readPraReviewSnapshot} from "@/lib/sales-tax/pra/review-snapshot";
const EVENT="PRA_REVIEW_SNAPSHOT_V1_MARKED";
const validId=(s:unknown):s is string=>typeof s==="string"&&s.length>0&&s.length<=200;
async function owner() {if(!SALES_TAX_ENABLED)throw new Error("Not available");const s=await getServerSession(authOptions);return s?.user?.email?(await prisma.user.findUnique({where:{email:s.user.email},select:{id:true}}))?.id??null:null;}
function message(error:unknown) {const e=error instanceof Error?error.message:"";return e==="NOT_FOUND"?"Draft not found.":e==="LIMIT"?"There are too many saved records for a complete review. No partial review was opened; contact support.":e==="WORKPAPER"||e==="RELATION"?"Some records cannot be safely displayed together. No review was marked; contact support.":e==="REGISTRATION"?"A registration number is required for capital review.":"Could not load the complete review. Try again; nothing was marked reviewed.";}
export async function getPraReviewSnapshotAction(draftId:string) {
  try {
    const userId=await owner();if(!PRA_PREPARATION_WORKSPACE_ENABLED||!userId||!validId(draftId)) return {success:false as const,error:"Sign in and choose a valid draft."};
    const result=await prisma.$transaction(async tx=>{
      await lockReviewOwnerDrafts(tx,userId);
      const {snapshot,reviewedAt,version}=await readPraReviewSnapshot(tx,userId,draftId);
      const token=praSnapshotToken(snapshot,version);
      // Only the new versioned audit event counts; historical timestamps never do.
      const latest=reviewedAt?await tx.taxAuditEvent.findFirst({where:{userId,praPreparationDraftId:draftId,eventType:EVENT},orderBy:[{createdAt:"desc"},{id:"desc"}],select:{eventDataJson:true}}):null;
      let recorded="";try {recorded=JSON.parse(latest?.eventDataJson??"{}").token??"";} catch {}
      return {snapshot,token,reviewedAt:recorded===token?reviewedAt?.toISOString()??null:null};
    },{timeout:30000});
    return {success:true as const,...result};
  } catch(e) {return {success:false as const,error:message(e)};}
}
export async function markPraReviewSnapshotAction(draftId:string,expectedToken:string) {
  try {
    const userId=await owner();if(!PRA_PREPARATION_WORKSPACE_ENABLED||!userId||!validId(draftId)||typeof expectedToken!=="string"||!/^[a-f0-9]{64}$/.test(expectedToken)) return {success:false as const,error:"Open the review snapshot before marking."};
    const result=await prisma.$transaction(async tx=>{
      await lockReviewOwnerDrafts(tx,userId);
      const {snapshot,version}=await readPraReviewSnapshot(tx,userId,draftId);
      if(praSnapshotToken(snapshot,version)!==expectedToken) return "STALE" as const;
      const now=new Date();
      const updated=await tx.praPreparationDraft.update({where:{id:draftId},data:{reviewedAt:now},select:{updatedAt:true}});
      // Marker bookkeeping updates the draft timestamp. Bind the audit status to
      // that new version while leaving the displayed data itself unchanged.
      const event=await tx.taxAuditEvent.create({data:{userId,praPreparationDraftId:draftId,eventType:EVENT,eventDataJson:"{}"}});
      const auditCount=await tx.taxAuditEvent.count({where:{userId,praPreparationDraftId:{not:null}}});
      const postToken=praSnapshotToken(snapshot,`${updated.updatedAt.toISOString()}:${auditCount}`);
      await tx.taxAuditEvent.update({where:{id:event.id},data:{eventDataJson:JSON.stringify({version:1,token:postToken})}});
      return {reviewedAt:now.toISOString(),token:postToken};
    },{timeout:30000});
    if(result==="STALE") return {success:false as const,error:"Saved data changed after this review was opened. Reload the snapshot and review it again."};
    return {success:true as const,...result};
  } catch(e) {return {success:false as const,error:message(e)};}
}
