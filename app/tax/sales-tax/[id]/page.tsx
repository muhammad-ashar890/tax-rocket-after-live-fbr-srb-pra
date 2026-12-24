import { getKpraMonth } from "@/app/actions/sales-tax-kpra";
import { KpraMonth } from "@/components/tax/sales-tax/kpra/kpra-month";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getServerSession } from "next-auth/next";

import { getSalesTaxFilingAction } from "@/app/actions/sales-tax";
import { getSrbFilingAction } from "@/app/actions/sales-tax-srb";
import { getPraReturnAction } from "@/app/actions/sales-tax-pra-return";
import { PraReturnFlow } from "@/components/tax/sales-tax/pra/pra-return-flow";
import { SalesTaxWizard } from "@/components/tax/sales-tax/sales-tax-wizard";
import { SrbFlow } from "@/components/tax/sales-tax/srb/srb-flow";
import { todayInPakistan } from "@/lib/sales-tax/dates";
import { formatPeriod } from "@/lib/sales-tax/profile";
import { appendServerTrace } from "@/lib/sales-tax/trace-server";
import { authOptions } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function SalesTaxMonthPage({
  params: paramsPromise,
}: {
  params: Promise<{ id: string }>;
}) {
  const params = await paramsPromise;
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) redirect("/login");

  const result = await getSalesTaxFilingAction(params.id);

  // A Sindh services month has its own steps.
  if (!result.success) {
    const kpra = await getKpraMonth(params.id);
    if (kpra) return <KpraMonth data={kpra} />;
    const srb = await getSrbFilingAction(params.id);
    if (srb.success) {
      appendServerTrace(session.user.email, {
        side: "server",
        scope: "page",
        event: "page_load_existing_return_srb",
        route: `/tax/sales-tax/${params.id}`,
        mode: "reopened_existing_draft",
        fields: {
          filingId: { value: srb.data.filing.id, origin: "existing_draft" },
          businessName: {
            value: srb.data.profile.businessName,
            origin: "existing_draft",
          },
          registrationNo: {
            value: srb.data.profile.registrationNo,
            origin: "existing_draft",
          },
          authority: { value: "SRB", origin: "existing_draft" },
          periodYear: {
            value: srb.data.filing.periodYear,
            origin: "existing_draft",
          },
          periodMonth: {
            value: srb.data.filing.periodMonth,
            origin: "existing_draft",
          },
        },
        data: {
          salesLines: srb.data.state.sales.length,
          purchaseLines: srb.data.state.purchases.length,
          hasApproval: Boolean(srb.data.state.review.approval),
          approvalCurrent: srb.data.state.review.approval?.current ?? false,
        },
      });
      return (
        <div className="mx-auto max-w-7xl">
          <SrbFlow
            data={srb.data}
            title={`Sales tax return · ${formatPeriod({ year: srb.data.filing.periodYear, month: srb.data.filing.periodMonth })}`}
          />
        </div>
      );
    }
  }

  if (!result.success) {
    const pra = await getPraReturnAction(params.id);
    if (pra.success) return <div className="mx-auto max-w-7xl"><PraReturnFlow data={pra.data} todayIso={todayInPakistan()} /></div>;
  }

  if (!result.success) {
    return (
      <div className="mx-auto max-w-6xl space-y-4">
        <Link
          href="/tax/sales-tax"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Sales Tax
        </Link>
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {result.error}
        </p>
      </div>
    );
  }

  const now = new Date();
  const todayIso = todayInPakistan();
  appendServerTrace(session.user.email, {
    side: "server",
    scope: "page",
    event: "page_load_existing_return_fbr",
    route: `/tax/sales-tax/${params.id}`,
    mode: "reopened_existing_draft",
    fields: {
      filingId: { value: result.filing.id, origin: "existing_draft" },
      businessName: {
        value: result.profile.businessName,
        origin: "existing_draft",
      },
      registrationNo: {
        value: result.profile.registrationNo,
        origin: "existing_draft",
      },
      authority: { value: result.filing.authority, origin: "existing_draft" },
      periodYear: {
        value: result.filing.periodYear,
        origin: "existing_draft",
      },
      periodMonth: {
        value: result.filing.periodMonth,
        origin: "existing_draft",
      },
    },
    data: {
      status: result.filing.status,
      hasSales: Boolean(result.invoices.sales),
      salesCount: result.invoices.sales?.invoiceCount ?? 0,
      hasPurchases: Boolean(result.invoices.purchases),
      purchasesCount: result.invoices.purchases?.invoiceCount ?? 0,
      hasApproval: Boolean(result.review.approval),
      approvalCurrent: result.review.approval?.current ?? false,
    },
  });
  return (
    <div className="mx-auto max-w-7xl">
      <SalesTaxWizard
        savedBusiness={{
          ...result.profile,
          authorities: [result.filing.authority] as typeof result.profile.authorities,
        }}
        currentYear={now.getFullYear()}
        currentMonth={now.getMonth() + 1}
        todayIso={todayIso}
        existing={{
          filingId: result.filing.id,
          businessId: result.profile.id,
          authority: result.filing.authority,
          year: result.filing.periodYear,
          month: result.filing.periodMonth,
          dueDates: result.filing.dueDates,
          invoices: result.invoices,
          review: result.review,
        }}
      />
    </div>
  );
}
