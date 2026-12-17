import { NextRequest, NextResponse } from "next/server";
import {
  getServerConnectAllowlists,
  verifyConnectNonce,
} from "@/lib/tax/connect-nonce";

/**
 * POST /api/fbr-connect/desktop/nonce/verify
 * Called by the desktop bridge before accepting POST /connect (HOLD-3 /
 * M1). The signed nonce itself is the credential — the bridge has no
 * browser session. A valid response also returns the server-side
 * allowlists the bridge must apply instead of any payload-supplied list.
 * Body: { nonce, flow? }
 * Returns: { valid: true, allowedOrigins, backendAllowlist }
 *          | { valid: false, error }
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}) as any);
    const result = verifyConnectNonce(body?.nonce);
    if (!result.valid) {
      return NextResponse.json(
        { valid: false, error: result.error },
        { status: 403 },
      );
    }
    const allowlists = getServerConnectAllowlists();
    return NextResponse.json({ valid: true, ...allowlists });
  } catch {
    return NextResponse.json(
      { valid: false, error: "Request failed." },
      { status: 500 },
    );
  }
}
