import { getServerSession } from "next-auth/next";
import { NextRequest, NextResponse } from "next/server";

import { authOptions } from "@/lib/auth";
import { SALES_TAX_ENABLED } from "@/lib/feature-flags";
import { prisma } from "@/lib/prisma";
import { loadSrbDueDateProfile } from "@/lib/sales-tax/srb/server-loader";
import { todayInPakistan } from "@/lib/sales-tax/dates";
import {
  buildSrbAnnexACsv,
  buildSrbAnnexCCsv,
  buildSrbBlankImportTemplate,
  buildSrbPortalChecklist,
  buildSrbPortalMap,
  buildSrbPortalReadiness,
  buildSrbReturnWorkbook,
  buildSrbWithholdingCertificates,
  buildSrbWithholdingWorkbook,
  computeSrbReturn,
  formatSstw06TextPack,
  isApprovalCurrent,
  parseStoredSrbEntries,
  parseStoredSrbFigures,
  SRB_UPLOAD_KIND,
  srbFingerprintOf,
  type SrbApprovalPacket,
  type SrbPurchaseEntry,
  type SrbSaleEntry,
} from "@/lib/sales-tax/srb";

type RouteContext = {
  params: Promise<{ id: string }> | { id: string };
};

export async function GET(req: NextRequest, context: RouteContext) {
  const session = await getServerSession(authOptions);
  const email = session?.user?.email;
  if (!email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  // Sales Tax module gate — see lib/feature-flags.ts.
  if (!SALES_TAX_ENABLED) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });
  if (!user) {
    return NextResponse.json({ error: "User profile not found" }, { status: 404 });
  }

  const resolvedParams = await Promise.resolve(context.params);
  const filingId = resolvedParams.id;
  const filing = await prisma.salesTaxFiling.findFirst({
    where: { id: String(filingId ?? ""), userId: user.id, authority: "SRB" },
    select: {
      id: true,
      periodYear: true,
      periodMonth: true,
      figures: true,
      approvedAt: true,
      approvedPacket: true,
      fbrReferenceNo: true,
      authority: true,
      business: { select: { businessName: true, registrationNo: true } },
      uploads: { select: { kind: true, grid: true } },
    },
  });
  if (!filing) {
    return NextResponse.json(
      { error: "SRB sales tax filing not found" },
      { status: 404 },
    );
  }
  const dueDateProfile = await loadSrbDueDateProfile(user.id, filing.id);

  const kind = (req.nextUrl.searchParams.get("kind") ?? "workbook").toLowerCase();
  const ym = `${filing.periodYear}-${String(filing.periodMonth).padStart(2, "0")}`;

  let bytes: Uint8Array;
  let filename: string;

  if (kind === "template-sales") {
    bytes = await buildSrbBlankImportTemplate("SRB_SALES");
    filename = `SRB_AnnexC_Sales_Template.xlsx`;
  } else if (kind === "template-purchases") {
    bytes = await buildSrbBlankImportTemplate("SRB_PURCHASES");
    filename = `SRB_AnnexA_Purchases_Template.xlsx`;
  } else if (kind === "annex-c-csv") {
    const gridOf = (k: keyof typeof SRB_UPLOAD_KIND) =>
      filing.uploads.find((row) => row.kind === SRB_UPLOAD_KIND[k])?.grid;
    const sales = parseStoredSrbEntries<SrbSaleEntry>(gridOf("SALES"));
    const csv = buildSrbAnnexCCsv({
      registrationNo: filing.business.registrationNo,
      period: { year: filing.periodYear, month: filing.periodMonth },
      sales,
    });
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="SRB_AnnexC_Sales_${ym}.csv"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } else if (kind === "annex-a-csv") {
    const gridOf = (k: keyof typeof SRB_UPLOAD_KIND) =>
      filing.uploads.find((row) => row.kind === SRB_UPLOAD_KIND[k])?.grid;
    const purchases = parseStoredSrbEntries<SrbPurchaseEntry>(gridOf("PURCHASES"));
    const csv = buildSrbAnnexACsv({
      registrationNo: filing.business.registrationNo,
      period: { year: filing.periodYear, month: filing.periodMonth },
      purchases,
    });
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="SRB_AnnexA_Purchases_${ym}.csv"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } else if (kind === "portal-checklist") {
    const period = { year: filing.periodYear, month: filing.periodMonth };
    const gridOf = (k: keyof typeof SRB_UPLOAD_KIND) =>
      filing.uploads.find((row) => row.kind === SRB_UPLOAD_KIND[k])?.grid;
    const sales = parseStoredSrbEntries<SrbSaleEntry>(gridOf("SALES"));
    const purchases = parseStoredSrbEntries<SrbPurchaseEntry>(gridOf("PURCHASES"));
    const figures = parseStoredSrbFigures(filing.figures);
    const result = computeSrbReturn({
      period,
      sales,
      purchases,
      figures,
      today: todayInPakistan(),
      dueDateProfile,
    });
    const txt = buildSrbPortalChecklist({
      businessName: filing.business.businessName,
      registrationNo: filing.business.registrationNo,
      period,
      result,
      figures,
      salesCount: sales.length,
      purchasesCount: purchases.length,
      dueDateProfile,
    });
    return new NextResponse(txt, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": `attachment; filename="SRB_Portal_Checklist_${ym}.txt"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } else if (kind === "sstw06-pack" || kind === "sstw06-xlsx") {
    const period = { year: filing.periodYear, month: filing.periodMonth };
    const gridOf = (k: keyof typeof SRB_UPLOAD_KIND) =>
      filing.uploads.find((row) => row.kind === SRB_UPLOAD_KIND[k])?.grid;
    const purchases = parseStoredSrbEntries<SrbPurchaseEntry>(gridOf("PURCHASES"));
    let cprWithholdingS1 = "";
    let paymentDate = "";
    let srbReferenceNo = filing.fbrReferenceNo ?? "";
    const [lastFiledEvent, lastPaymentEvent] = await Promise.all([
      prisma.taxAuditEvent.findFirst({
        where: {
          salesTaxFilingId: filing.id,
          userId: user.id,
          eventType: { in: ["SRB_RETURN_FILED", "SRB_RETURN_SUBMISSION_REPORTED"] },
        },
        orderBy: { createdAt: "desc" },
        select: { eventDataJson: true },
      }),
      prisma.taxAuditEvent.findFirst({
        where: {
          salesTaxFilingId: filing.id,
          userId: user.id,
          eventType: "SRB_PAYMENT_DETAILS_REPORTED",
        },
        orderBy: { createdAt: "desc" },
        select: { eventDataJson: true },
      }),
    ]);
    if (lastFiledEvent?.eventDataJson) {
      try {
        const parsed = JSON.parse(lastFiledEvent.eventDataJson) as Record<string, unknown>;
        if (typeof parsed.srbReferenceNo === "string" && parsed.srbReferenceNo) {
          srbReferenceNo = parsed.srbReferenceNo;
        }
      } catch {
        // ignore malformed acknowledgement metadata
      }
    }
    const paymentEventData = lastPaymentEvent?.eventDataJson ?? lastFiledEvent?.eventDataJson;
    if (paymentEventData) {
      try {
        const parsed = JSON.parse(paymentEventData) as Record<string, unknown>;
        if (typeof parsed.cprWithholdingS1 === "string") cprWithholdingS1 = parsed.cprWithholdingS1;
        if (typeof parsed.paymentDate === "string") paymentDate = parsed.paymentDate;
      } catch {
        // ignore malformed payment metadata
      }
    }
    const pack = buildSrbWithholdingCertificates({
      businessName: filing.business.businessName,
      registrationNo: filing.business.registrationNo,
      period,
      purchases,
      srbReferenceNo,
      cprWithholdingS1,
      paymentDate,
    });
    if (kind === "sstw06-pack") {
      return new NextResponse(formatSstw06TextPack(pack), {
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Content-Disposition": `attachment; filename="SRB_SSTW05_SSTW06_${ym}.txt"`,
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }
    bytes = await buildSrbWithholdingWorkbook(pack);
    filename = `SRB_SSTW06_Certificates_${ym}.xlsx`;
  } else if (kind === "portal-json") {
    const period = { year: filing.periodYear, month: filing.periodMonth };
    const gridOf = (k: keyof typeof SRB_UPLOAD_KIND) =>
      filing.uploads.find((row) => row.kind === SRB_UPLOAD_KIND[k])?.grid;
    const sales = parseStoredSrbEntries<SrbSaleEntry>(gridOf("SALES"));
    const purchases = parseStoredSrbEntries<SrbPurchaseEntry>(gridOf("PURCHASES"));
    const figures = parseStoredSrbFigures(filing.figures);
    const result = computeSrbReturn({
      period,
      sales,
      purchases,
      figures,
      today: todayInPakistan(),
      dueDateProfile,
    });
    const fingerprint = srbFingerprintOf({
      period,
      registrationNo: filing.business.registrationNo,
      figures,
      sales,
      purchases,
      result,
      dueDateProfile,
    });
    const portalMap = buildSrbPortalMap({
      period,
      businessName: filing.business.businessName,
      registrationNo: filing.business.registrationNo,
      sales,
      purchases,
      figures,
      result,
      packetFingerprint: fingerprint,
      dueDateProfile,
    });
    const approvalCurrent = Boolean(
      filing.approvedAt && isApprovalCurrent(filing.approvedPacket, { fingerprint }),
    );
    const approvedPacket =
      filing.approvedPacket &&
      typeof filing.approvedPacket === "object" &&
      !Array.isArray(filing.approvedPacket)
        ? (filing.approvedPacket as unknown as SrbApprovalPacket)
        : null;
    const readiness = buildSrbPortalReadiness({
      result,
      approvalCurrent,
      approvedPacket,
      portalMap,
    });
    return new NextResponse(
      JSON.stringify({ portalMap, readiness }, null, 2),
      {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="SRB_Portal_Map_${ym}.json"`,
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
        },
      },
    );
  } else if (kind === "workbook") {
    const period = { year: filing.periodYear, month: filing.periodMonth };
    const gridOf = (k: keyof typeof SRB_UPLOAD_KIND) =>
      filing.uploads.find((row) => row.kind === SRB_UPLOAD_KIND[k])?.grid;
    const sales = parseStoredSrbEntries<SrbSaleEntry>(gridOf("SALES"));
    const purchases = parseStoredSrbEntries<SrbPurchaseEntry>(gridOf("PURCHASES"));
    const figures = parseStoredSrbFigures(filing.figures);
    const result = computeSrbReturn({
      period,
      sales,
      purchases,
      figures,
      today: todayInPakistan(),
      dueDateProfile,
    });
    bytes = await buildSrbReturnWorkbook({
      businessName: filing.business.businessName,
      registrationNo: filing.business.registrationNo,
      period,
      result,
      sales,
      purchases,
      figures,
      dueDateProfile,
    });
    filename = `SRB_SST03_Working_Pack_${ym}.xlsx`;
  } else {
    return NextResponse.json(
      { error: "Unsupported export kind." },
      { status: 400 },
    );
  }

  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Length": String(bytes.byteLength),
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
