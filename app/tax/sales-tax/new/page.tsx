import { redirect } from "next/navigation";
import { getServerSession } from "next-auth/next";

import { getSalesTaxOverviewAction } from "@/app/actions/sales-tax";
import { SalesTaxWizard } from "@/components/tax/sales-tax/sales-tax-wizard";
import { todayInPakistan } from "@/lib/sales-tax/dates";
import { appendServerTrace } from "@/lib/sales-tax/trace-server";
import { authOptions } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function NewSalesTaxReturnPage({
  searchParams: query,
}: {
  searchParams?: Promise<{ business?: string | string[]; praDraft?: string | string[] }>;
}) {
  const searchParams = await query;
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) redirect("/login");

  const overview = await getSalesTaxOverviewAction();
  const now = new Date();
  // Step 1 starts from the business whose "New return" button was used
  // (?business=<id>); clicking the top "New sales tax return" button starts
  // blank so users are never dropped into another business's saved details.
  const asked =
    typeof searchParams?.business === "string" ? searchParams.business : null;
  const businesses = overview.businesses;
  const startBusiness = asked
    ? businesses.find((item) => item.id === asked) ?? null
    : null;
  const selectionOrigin = startBusiness
    ? "query_param_business"
    : asked
      ? "unknown_query_param_business"
      : "blank_top_new_return";

  const businessById = new Map(businesses.map((b) => [b.id, b]));
  const existingFilings = overview.filings.map((f) => {
    const owner = businessById.get(f.businessId);
    return {
      id: f.id,
      businessId: f.businessId,
      businessName: owner?.businessName ?? "",
      registrationNo: owner?.registrationNo ?? "",
      authority: f.authority,
      periodYear: f.periodYear,
      periodMonth: f.periodMonth,
      status: f.status,
      approval: f.approval,
    };
  });

  const existingFilingsForStartBusiness = startBusiness
    ? existingFilings.filter((f) => f.businessId === startBusiness.id)
    : [];

  appendServerTrace(session.user.email, {
    side: "server",
    scope: "page",
    event: "page_load_new_return",
    route: "/tax/sales-tax/new",
    mode: startBusiness ? "prefilled_chosen_business" : "blank_new_return",
    fields: {
      startBusinessId: {
        value: startBusiness?.id ?? null,
        origin: selectionOrigin,
      },
      businessName: {
        value: startBusiness?.businessName ?? "",
        origin: selectionOrigin,
      },
      registrationNo: {
        value: startBusiness?.registrationNo ?? "",
        origin: selectionOrigin,
      },
      authorities: {
        value: startBusiness?.authorities ?? [],
        origin: startBusiness?.authorities?.length
          ? "saved_business_authorities"
          : "empty_unselected",
      },
    },
    data: {
      queryBusinessParam: asked,
      totalBusinessesInDb: businesses.length,
      allSavedBusinessesInDb: businesses.map((b, i) => ({
        order: i,
        id: b.id,
        businessName: b.businessName,
        registrationNo: b.registrationNo,
        authorities: b.authorities,
      })),
      totalFilingsInDb: overview.filings.length,
      existingFilingsForStartBusiness,
    },
  });

  return (
    <div className="mx-auto max-w-7xl">
      {!overview.success && (
        <p
          role="alert"
          className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {overview.error}
        </p>
      )}
      <SalesTaxWizard
        initialPraDraftId={typeof searchParams?.praDraft === "string" && searchParams.praDraft.length <= 200 ? searchParams.praDraft : undefined}
        savedBusiness={startBusiness}
        existingFilings={existingFilings}
        currentYear={now.getFullYear()}
        currentMonth={now.getMonth() + 1}
        todayIso={todayInPakistan()}
        traceContext={{
          selectionOrigin,
          queryBusinessParam: asked,
          totalBusinessesInDb: businesses.length,
          existingFilingsForStartBusiness,
        }}
      />
    </div>
  );
}
