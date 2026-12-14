import { notFound, redirect } from "next/navigation";
import { getServerSession } from "next-auth/next";

import { DashboardSidebar } from "@/components/tax/dashboard-sidebar";
import { PraPreparationWorkspace } from "@/components/tax/sales-tax/pra/pra-preparation-workspace";
import { authOptions } from "@/lib/auth";
import { todayInPakistan } from "@/lib/sales-tax/dates";
import { PRA_PREPARATION_WORKSPACE_ENABLED } from "@/lib/sales-tax/pra/rollout";

export const dynamic = "force-dynamic";

export default async function PraPreparationPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) redirect("/login");
  if (!PRA_PREPARATION_WORKSPACE_ENABLED) notFound();

  return (
    <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
      <DashboardSidebar />
      <div className="min-w-0">
        <PraPreparationWorkspace todayIso={todayInPakistan()} />
      </div>
    </div>
  );
}
