'use server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/lib/auth';
import { getPraReviewSnapshotAction } from '@/app/actions/sales-tax-pra-review-snapshot';

/** Local-only, owner-scoped readiness information. This is not approval or a
 * portal request and must never be used to authorize PRA operations. */
export async function getPraConnectReadinessAction(draftId:string) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) return {success:false as const,error:'Sign in to check the local review.'};
    const local=await getPraReviewSnapshotAction(draftId);
    if(!local.success) return {success:false as const,error:local.error};
    return {success:true as const,localSnapshotMarkedAt:local.reviewedAt};
  } catch {
    return {success:false as const,error:'Could not check the local review. Try again.'};
  }
}
