import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";

import { authOptions } from "@/lib/auth";
import { SALES_TAX_ENABLED } from "@/lib/feature-flags";
import { prisma } from "@/lib/prisma";
import { sanitizeDownloadFileName } from "@/lib/safe-file-types";
import {
  decryptPraEvidence,
  getPraEvidenceKey,
  type PraEvidenceBinding,
} from "@/lib/sales-tax/pra/evidence-crypto";
import { PRA_PREPARATION_WORKSPACE_ENABLED } from "@/lib/sales-tax/pra/rollout";

const privateHeaders = { "Cache-Control": "private, no-store" };

export async function GET(
  _request: Request,
  { params: paramsPromise }: { params: Promise<{ id: string }> },
) {
  const params = await paramsPromise;
  try {
    if (!PRA_PREPARATION_WORKSPACE_ENABLED || !SALES_TAX_ENABLED) {
      return NextResponse.json({ error: "Not found" }, { status: 404, headers: privateHeaders });
    }
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: privateHeaders });
    }
    const user = await prisma.user.findUnique({
      where: { email: session.user.email },
      select: { id: true },
    });
    if (!user || !params.id || params.id.length > 200) {
      return NextResponse.json({ error: "Not found" }, { status: 404, headers: privateHeaders });
    }
    const evidence = await prisma.praPreparationEvidence.findFirst({
      where: { id: params.id, userId: user.id, draft: { userId: user.id } },
      select: {
        id: true,
        userId: true,
        draftId: true,
        category: true,
        fileName: true,
        mimeType: true,
        sizeBytes: true,
        sha256: true,
        storageVersion: true,
        content: true,
      },
    });
    if (!evidence) {
      return NextResponse.json({ error: "Not found" }, { status: 404, headers: privateHeaders });
    }
    if (evidence.storageVersion !== 1 && evidence.storageVersion !== 2) {
      return NextResponse.json({ error: "Unsupported evidence format." }, { status: 503, headers: privateHeaders });
    }
    const key = getPraEvidenceKey(evidence.storageVersion);
    if (!key) {
      return NextResponse.json({ error: "Evidence encryption is not configured." }, { status: 503, headers: privateHeaders });
    }
    const binding: PraEvidenceBinding = {
      id: evidence.id,
      userId: evidence.userId,
      draftId: evidence.draftId,
      category: evidence.category,
      fileName: evidence.fileName,
      mimeType: evidence.mimeType,
      sizeBytes: evidence.sizeBytes,
    };
    const plain = decryptPraEvidence(evidence.content, binding, key, evidence.storageVersion);
    const sha256 = createHash("sha256").update(plain).digest("hex");
    const expectedDigest = Buffer.from(evidence.sha256, "hex");
    const actualDigest = Buffer.from(sha256, "hex");
    if (expectedDigest.length !== actualDigest.length || !timingSafeEqual(expectedDigest, actualDigest)) {
      return NextResponse.json({ error: "Evidence integrity check failed." }, { status: 500, headers: privateHeaders });
    }

    return new NextResponse(new Uint8Array(plain), {
      headers: {
        ...privateHeaders,
        "Content-Type": "application/octet-stream",
        "Content-Length": String(plain.length),
        "Content-Disposition": `attachment; filename="${sanitizeDownloadFileName(evidence.fileName)}"`,
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
      },
    });
  } catch {
    return NextResponse.json({ error: "Could not retrieve evidence." }, { status: 500, headers: privateHeaders });
  }
}
