import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus, Receipt } from "lucide-react";
import { getServerSession } from "next-auth/next";

import { getPraPreparationDraftsAction } from "@/app/actions/sales-tax-pra-preparation";
import { getSalesTaxOverviewAction } from "@/app/actions/sales-tax";
import { DashboardSidebar } from "@/components/tax/dashboard-sidebar";
import { SalesTaxFilingList } from "@/components/tax/sales-tax/filing-list";
import { Button } from "@/components/ui/button";
import { authOptions } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function SalesTaxPage({ searchParams: query }: { searchParams?: Promise<{ praOffset?: string | string[] }> }) {
  const searchParams = await query;
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) redirect("/login");

  const rawOffset = typeof searchParams?.praOffset === "string" ? searchParams.praOffset : "0";
  const praOffset = /^(0|[1-9]\d{0,6})$/.test(rawOffset) ? Number(rawOffset) : -1;
  const [overview, praResult] = await Promise.all([getSalesTaxOverviewAction(), getPraPreparationDraftsAction(praOffset)]);

  return (
    <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
      <DashboardSidebar />

      <div className="min-w-0 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amanah/10 text-amanah">
              <Receipt className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-2xl font-bold text-foreground">Sales Tax</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Monthly sales tax returns, prepared from your invoices. This is
                separate from your income tax filing.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {overview.success && (
              <>
                <Button asChild variant="outline" className="gap-2">
                  <Link href="/tax/sales-tax/annual">
                    Annual STR-10 Rollup
                  </Link>
                </Button>
                <Button asChild variant="outline" className="gap-2">
                  <Link href="/tax/sales-tax/srb/annual">
                    Annual SRB SST-03
                  </Link>
                </Button>
                <Button asChild className="gap-2">
                  <Link href="/tax/sales-tax/new" prefetch={false}>
                    <Plus className="h-4 w-4" />
                    New sales tax return
                  </Link>
                </Button>
              </>
            )}
          </div>
        </div>

        {!overview.success && (
          <p
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
          >
            {overview.error}
          </p>
        )}

        {overview.success && (
          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">
              Your returns
            </h2>
            <SalesTaxFilingList
              businesses={overview.businesses}
              filings={overview.filings}
              hasPraDrafts={praResult.success && (praResult.drafts.length > 0 || praOffset > 0)}
            />
            {praResult.success ? praResult.drafts.filter((draft) => !draft.salesTaxFilingId || !overview.filings.some((filing) => filing.id === draft.salesTaxFilingId && filing.authority === "PRA")).map((draft) => (
              <article key={draft.id} className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
                <div><h3 className="font-semibold">{draft.businessName} · PRA (Punjab)</h3><p className="text-sm text-muted-foreground">{draft.periodStart} to {draft.periodEnd} · Preparation draft, not filed</p></div>
                <Button asChild variant="outline" size="sm"><Link href={`/tax/sales-tax/new?praDraft=${encodeURIComponent(draft.id)}`}>Open</Link></Button>
              </article>
            )) : <p className="text-sm text-amber-800" role="status">PRA drafts could not be loaded. Other returns remain available.</p>}
            {praResult.success && (praOffset > 0 || praResult.nextOffset !== null) && <nav aria-label="PRA preparation draft pages" className="flex flex-wrap items-center gap-3 text-sm">
              {praOffset > 0 && <Link className="underline" href={`/tax/sales-tax?praOffset=${Math.max(0, praOffset - 25)}`}>Newer preparation drafts</Link>}
              {praResult.nextOffset !== null && <Link className="underline" href={`/tax/sales-tax?praOffset=${praResult.nextOffset}`}>Older preparation drafts</Link>}
              <span className="text-xs text-muted-foreground">Drafts may move between pages when edited; return to the first page to refresh.</span>
            </nav>}
          </section>
        )}
      </div>
    </div>
  );
}
