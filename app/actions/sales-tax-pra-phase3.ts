'use server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/lib/auth';
import { getPraCalculationSnapshotAction } from '@/app/actions/sales-tax-pra-calculation';
import { buildPraOrdinaryWorking, type PraOrdinaryDecision } from '@/lib/sales-tax/pra/phase3-working';

/** Re-read the owner-scoped server snapshot; client figures can never be used. */
export async function calculatePraOrdinaryWorkingAction(input:{draftId:string;fingerprint:string;periodStart:string;periodEnd:string;cap:'ordinary-80-assumed'|'ordinary-90-assumed'|'no-cap-assumed';decisions:Record<string,PraOrdinaryDecision>;otherCases:'none-reported'|'present'|'unsure';recordCompleteness:'complete-declared'|'unsure'}) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) return {success:false as const,error:'Sign in to prepare the working paper.'};
    if(!input || typeof input.draftId!=='string' || !/^[a-f0-9]{64}$/.test(input.fingerprint || '')) return {success:false as const,error:'Invalid working-paper request.'};
    const snapshot=await getPraCalculationSnapshotAction(input.draftId);
    if(snapshot.success === false) return {success:false as const,error:snapshot.error};
    if(snapshot.fingerprint!==input.fingerprint || snapshot.periodStart!==input.periodStart || snapshot.periodEnd!==input.periodEnd) return {success:false as const,error:'Saved records changed. Reload and review the working paper again.'};
    const result=buildPraOrdinaryWorking({rows:snapshot.rows,capital:snapshot.capital,hasActiveCapitalPlan:snapshot.activeCapitalPlanCount > 0,periodStart:snapshot.periodStart,periodEnd:snapshot.periodEnd,decisions:input.decisions,cap:input.cap,otherCases:input.otherCases,recordCompleteness:input.recordCompleteness});
    if(result.ok === false) return {success:false as const,error:result.error};
    return {success:true as const,result};
  } catch { return {success:false as const,error:'Could not prepare a complete working paper. No calculation was saved.'}; }
}
