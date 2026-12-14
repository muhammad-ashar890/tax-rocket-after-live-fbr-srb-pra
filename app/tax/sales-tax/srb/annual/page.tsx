import { redirect } from "next/navigation";
import { CalendarRange } from "lucide-react";
import { getServerSession } from "next-auth/next";

import { getSrbAnnualRollupAction } from "@/app/actions/sales-tax-srb";
import { DashboardSidebar } from "@/components/tax/dashboard-sidebar";
import { SrbAnnualView } from "@/components/tax/sales-tax/srb/srb-annual-view";
import { authOptions } from "@/lib/auth";
import { todayInPakistan } from "@/lib/sales-tax/dates";

export const dynamic = "force-dynamic";

export default async function SrbAnnualPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) redirect("/login");

  const today = todayInPakistan();
  const [y, m] = today.split("-").map(Number);
  const defaultFyStartYear = m >= 7 ? y : y - 1;

  const initial = await getSrbAnnualRollupAction({
    startYear: defaultFyStartYear,
  });

  return (
    <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
      <DashboardSidebar />

      <div className="min-w-0 space-y-6">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amanah/10 text-amanah">
            <CalendarRange className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-2xl font-bold text-foreground">
              Annual SRB Summary (FORM SST-03)
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              July–June Sindh Sales Tax reconciliation, monthly Row 19 to Row 6
              carry-forward continuity audit, and Excel workbook export.
            </p>
          </div>
        </div>

        {initial.success === false ? (
          <p
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
          >
            {initial.error}
          </p>
        ) : (
          <SrbAnnualView
            initialBusinesses={initial.businesses}
            initialBusinessId={initial.selectedBusinessId}
            initialStartYear={defaultFyStartYear}
            initialRollup={initial.rollup}
            initialFbrSummary={initial.fbrFySummary ?? null}
          />
        )}
      </div>
    </div>
  );
}
