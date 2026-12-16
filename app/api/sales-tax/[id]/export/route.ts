import { getServerSession } from "next-auth/next";
import { NextRequest, NextResponse } from "next/server";

import { authOptions } from "@/lib/auth";
import { SALES_TAX_ENABLED } from "@/lib/feature-flags";
import { prisma } from "@/lib/prisma";
import { loadSalesTaxFbrContext } from "@/lib/sales-tax/fbr-server-loader";
import {
  buildSalesTaxAnnexDpiWorkbook,
  buildSalesTaxAnnexDsiWorkbook,
  buildSalesTaxFbrSummaryPackWorkbook,
} from "@/lib/sales-tax/fbr-xlsx-export";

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
  const ctx = await loadSalesTaxFbrContext(user.id, filingId);
  if (!ctx) {
    return NextResponse.json(
      { error: "Sales tax filing not found" },
      { status: 404 },
    );
  }
  if (ctx.filing.authority !== "FBR") {
    return NextResponse.json(
      { error: "FBR export applies only to FBR Sales Tax returns." },
      { status: 400 },
    );
  }

  const kind = (req.nextUrl.searchParams.get("kind") ?? "pack").toLowerCase();
  const ym = `${ctx.period.year}-${String(ctx.period.month).padStart(2, "0")}`;

  let bytes: Uint8Array;
  let filename: string;

  if (kind === "dsi") {
    bytes = await buildSalesTaxAnnexDsiWorkbook({
      registrationNo: ctx.business.registrationNo,
      period: ctx.period,
      salesGrid: ctx.salesGrid,
      annexC: ctx.portalMap.annexC,
    });
    filename = `Sales_Invoices_DSI_${ym}.xlsx`;
  } else if (kind === "dpi") {
    bytes = await buildSalesTaxAnnexDpiWorkbook({
      registrationNo: ctx.business.registrationNo,
      period: ctx.period,
      purchaseGrid: ctx.purchaseGrid,
      annexA: ctx.portalMap.annexA,
    });
    filename = `Purchase_Invoices_DPI_${ym}.xlsx`;
  } else if (kind === "pack") {
    bytes = await buildSalesTaxFbrSummaryPackWorkbook(ctx.portalMap);
    filename = `FBR_STR7_Filing_Pack_${ym}.xlsx`;
  } else {
    return NextResponse.json(
      { error: "Unsupported export kind. Use dsi, dpi, or pack." },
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
