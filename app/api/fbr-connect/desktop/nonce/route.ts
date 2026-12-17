import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { issueConnectNonce, type ConnectFlow } from "@/lib/tax/connect-nonce";

/**
 * POST /api/fbr-connect/desktop/nonce
 * Issues a short-lived, one-time bridge handshake nonce for the signed-in
 * user (HOLD-3 / M1). The caller embeds it in the deep-link query and the
 * localhost /connect body; the bridge later proves it back here.
 * Body: { flow: "fbr" | "srb" }
 * Returns: { success, nonce, expiresAt }
 */
export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 },
      );
    }

    const body = await req.json().catch(() => ({}) as any);
    const flow = body?.flow;
    if (flow !== "fbr" && flow !== "srb") {
      return NextResponse.json(
        { success: false, error: "flow must be fbr or srb" },
        { status: 400 },
      );
    }

    try {
      const { nonce, expiresAt } = issueConnectNonce(flow as ConnectFlow);
      return NextResponse.json({ success: true, nonce, expiresAt });
    } catch (error) {
      return NextResponse.json(
        {
          success: false,
          error:
            error instanceof Error
              ? error.message
              : "Nonce issuance failed.",
        },
        { status: 500 },
      );
    }
  } catch {
    return NextResponse.json(
      { success: false, error: "Request failed." },
      { status: 500 },
    );
  }
}
