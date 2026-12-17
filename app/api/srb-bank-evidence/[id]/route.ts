import { getServerSession } from "next-auth/next";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { SALES_TAX_ENABLED } from "@/lib/feature-flags";
import { prisma } from "@/lib/prisma";
import { decryptSrbEvidence, getSrbEvidenceKey } from "@/lib/sales-tax/srb/evidence-crypto";
import { sanitizeDownloadFileName } from "@/lib/safe-file-types";

/** Always download as opaque bytes; never render user-supplied evidence inline. */
export async function GET(
  _request: Request,
  { params: paramsPromise }: { params: Promise<{ id: string }> },
) {
  const params = await paramsPromise;
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: { "Cache-Control": "private, no-store" } });
    // Sales Tax module gate — see lib/feature-flags.ts.
    if (!SALES_TAX_ENABLED) return NextResponse.json({ error: "Not found" }, { status: 404, headers: { "Cache-Control": "private, no-store" } });
    const user = await prisma.user.findUnique({ where: { email: session.user.email }, select: { id: true } });
    if (!user) return NextResponse.json({ error: "Not found" }, { status: 404, headers: { "Cache-Control": "private, no-store" } });
    const evidence = await prisma.srbBankEvidence.findFirst({ where: { id: params.id, userId: user.id, filing: { userId: user.id, authority: "SRB" } }, select: { id: true, userId: true, filingId: true, statementId: true, rowId: true, allocationId: true, fileName: true, mimeType: true, sizeBytes: true, storageVersion: true, content: true } });
    if (!evidence) return NextResponse.json({ error: "Not found" }, { status: 404, headers: { "Cache-Control": "private, no-store" } });
    if (evidence.storageVersion === 0) return NextResponse.json({ error: "This legacy file requires administrator migration before download." }, { status: 409, headers: { "Cache-Control": "private, no-store" } });
    if (evidence.storageVersion !== 1 && evidence.storageVersion !== 2) return NextResponse.json({ error: "Unsupported evidence format." }, { status: 503, headers: { "Cache-Control": "private, no-store" } });
    const key = getSrbEvidenceKey(evidence.storageVersion);
    if (!key) return NextResponse.json({ error: "Evidence encryption is not configured. Contact your administrator." }, { status: 503, headers: { "Cache-Control": "private, no-store" } });
    const plain = decryptSrbEvidence(evidence.content, evidence, key, evidence.storageVersion);
    return new NextResponse(new Uint8Array(plain), { headers: {
      "Content-Type": "application/octet-stream",
      "Content-Length": String(plain.length),
      "Content-Disposition": `attachment; filename="${sanitizeDownloadFileName(evidence.fileName)}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    } });
  } catch { return NextResponse.json({ error: "Could not retrieve evidence" }, { status: 500, headers: { "Cache-Control": "private, no-store" } }); }
}
