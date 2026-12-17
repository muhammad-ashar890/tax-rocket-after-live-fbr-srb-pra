import { readFile } from "fs/promises";
import path from "path";
import { getServerSession } from "next-auth/next";
import { NextResponse } from "next/server";

import { authOptions } from "@/lib/auth";
import { SALES_TAX_ENABLED } from "@/lib/feature-flags";
import { prisma } from "@/lib/prisma";
import {
  isInlineRenderableMimeType,
  resolveServableMimeType,
  sanitizeDownloadFileName,
} from "@/lib/safe-file-types";

type RouteContext = {
  params: Promise<{
    filename: string;
  }>;
};

export async function GET(
  _request: Request,
  { params: paramsPromise }: RouteContext,
) {
  const params = await paramsPromise;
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

  const rawName = params.filename ?? "";
  const relativePath = path.normalize(rawName);
  if (
    !rawName ||
    path.isAbsolute(relativePath) ||
    relativePath.startsWith("..") ||
    rawName.includes("/") ||
    rawName.includes("\\")
  ) {
    return NextResponse.json({ error: "Invalid file path" }, { status: 400 });
  }

  const expectedFileUrl = `/api/sales-tax-bank-files/${rawName}`;
  const statement = await prisma.salesTaxBankStatement.findFirst({
    where: {
      userId: user.id,
      fileUrl: expectedFileUrl,
    },
    select: {
      id: true,
      fileName: true,
      mimeType: true,
    },
  });

  if (!statement) {
    return NextResponse.json(
      { error: "Bank statement file not found" },
      { status: 404 },
    );
  }

  try {
    const uploadsRoot = path.resolve(process.cwd(), "uploads");
    const filePath = path.resolve(uploadsRoot, relativePath);
    if (!filePath.startsWith(uploadsRoot + path.sep)) {
      return NextResponse.json({ error: "Invalid file path" }, { status: 400 });
    }

    const file = await readFile(filePath);
    const safeDownloadName = sanitizeDownloadFileName(statement.fileName);
    const contentType = resolveServableMimeType(statement.mimeType);
    const disposition = isInlineRenderableMimeType(contentType)
      ? "inline"
      : "attachment";

    return new NextResponse(new Uint8Array(file), {
      headers: {
        "Content-Type": contentType,
        "Content-Length": String(file.byteLength),
        "Content-Disposition": `${disposition}; filename="${safeDownloadName}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy":
          "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Stored file not found" },
      { status: 404 },
    );
  }
}
