'use server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { praLocalContextStatus } from '@/lib/sales-tax/pra/connect-local-context';
import { getPraReviewSnapshotAction } from '@/app/actions/sales-tax-pra-review-snapshot';
import { preparePraConnectSourceAction } from '@/app/actions/sales-tax-pra-connect-packet';

/** Local-only, owner-scoped readiness information. This is not approval or a
 * portal request and must never be used to authorize PRA operations. */
export async function getPraConnectReadinessAction(draftId:string) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) return {success:false as const,error:'Sign in to check the local review.'};
    const owner=await prisma.user.findUnique({where:{email:session.user.email},select:{id:true}});
    if(!owner) return {success:false as const,error:'Sign in to check the local review.'};
    const local=await getPraReviewSnapshotAction(draftId);
    if(!local.success) return {success:false as const,error:local.error};
    // This read is only a hint: it is not atomic with the review read and is
    // never a grant to launch a PRA job. Re-check under lock at any future launch.
    const filing=await prisma.salesTaxFiling.findFirst({where:{userId:owner.id,praPreparationDraft:{id:draftId,userId:owner.id}},select:{authority:true,status:true,periodYear:true,periodMonth:true,business:{select:{userId:true,registrationNo:true}}}});
    const localContext=praLocalContextStatus(owner.id,local.snapshot.draft,filing);
    // Automatic local preflight only; never return invoice data or the token to
    // the readiness UI. The preparation action performs its own fresh read.
    let source: { status: 'checked'; invoiceCount: number; incompleteAmounts: number; duplicateNumbers: number } | { status: 'not-checked' | 'unavailable' } = { status: 'not-checked' };
    if (localContext === 'matched') {
      const prepared = await preparePraConnectSourceAction(draftId, local.token);
      source = prepared.success
        ? { status: 'checked', invoiceCount: prepared.packet.invoices.length, ...prepared.packet.review }
        : { status: 'unavailable' };
    }
    return {success:true as const,localSnapshotMarkedAt:local.reviewedAt,localContext,source};
  } catch {
    return {success:false as const,error:'Could not check the local review. Try again.'};
  }
}
