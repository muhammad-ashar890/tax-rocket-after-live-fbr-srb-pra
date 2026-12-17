import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Server-issued one-time nonces for the desktop bridge POST /connect
 * handshake (HOLD-3 / M1). The session route embeds the nonce in the
 * deep-link, and the bridge proves it against this server before trusting
 * a localhost connect attempt. Stateless by design: HMAC-signed tokens
 * plus an in-memory one-time set — no database migration.
 */

export const CONNECT_NONCE_TTL_SECONDS = 120;
const NONCE_VERSION = "v1";

export type ConnectFlow = "fbr" | "srb";

export type ConnectNoncePayload = {
  jti: string;
  exp: number;
  flow: ConnectFlow;
};

// `error?: undefined` on the success member keeps `.error` readable on the
// whole union without control-flow narrowing (this project compiles with
// strict: false, which does not narrow discriminated unions).
export type ConnectNonceVerifyResult =
  | { valid: true; payload: ConnectNoncePayload; error?: undefined }
  | { valid: false; error: string };

// One-time use: jti -> expiry epoch seconds. Pruned opportunistically so
// the set cannot grow past the nonce TTL horizon.
const usedJti = new Map<string, number>();

// Development fallback: one random secret per server process. Issuance and
// verification share the same Next.js process, so a handshake that spans a
// restart fails closed and the user simply reconnects.
let developmentSecret: string | null = null;

/**
 * Secret resolution order: explicit override, then NEXTAUTH_SECRET, then a
 * per-boot development secret (never in production — issuance and
 * verification refuse to run there without configuration).
 */
export function resolveConnectNonceSecret(): string | null {
  const explicit = process.env.TAXROCKET_BRIDGE_NONCE_SECRET;
  if (explicit && explicit.trim().length >= 16) {
    return explicit.trim();
  }
  const nextAuth = process.env.NEXTAUTH_SECRET;
  if (nextAuth && nextAuth.trim().length >= 16) {
    return nextAuth.trim();
  }
  if (process.env.NODE_ENV === "production") {
    return null;
  }
  if (!developmentSecret) {
    developmentSecret = randomBytes(32).toString("hex");
    console.warn(
      "[connect-nonce] No TAXROCKET_BRIDGE_NONCE_SECRET or NEXTAUTH_SECRET set; " +
        "using a per-boot development secret. Handshakes started before a " +
        "server restart will be rejected.",
    );
  }
  return developmentSecret;
}

function signPayload(payload: ConnectNoncePayload, secret: string): string {
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const mac = createHmac("sha256", secret).update(body).digest();
  return `${NONCE_VERSION}.${body}.${mac.toString("base64url")}`;
}

function pruneUsedJti(nowSeconds: number): void {
  for (const [jti, exp] of usedJti) {
    if (exp <= nowSeconds) {
      usedJti.delete(jti);
    }
  }
}

/**
 * Mints a signed nonce. `ttlSeconds` exists for tests (negative values
 * produce an already-expired token); production callers use the default.
 */
export function issueConnectNonce(
  flow: ConnectFlow,
  options: { ttlSeconds?: number } = {},
): { nonce: string; expiresAt: string } {
  const secret = resolveConnectNonceSecret();
  if (!secret) {
    throw new Error(
      "Connect nonce secret is not configured (set TAXROCKET_BRIDGE_NONCE_SECRET or NEXTAUTH_SECRET).",
    );
  }
  const ttl = options.ttlSeconds ?? CONNECT_NONCE_TTL_SECONDS;
  const exp = Math.floor(Date.now() / 1000) + ttl;
  const payload: ConnectNoncePayload = {
    jti: randomBytes(16).toString("hex"),
    exp,
    flow,
  };
  return {
    nonce: signPayload(payload, secret),
    expiresAt: new Date(exp * 1000).toISOString(),
  };
}

/**
 * Verifies format, signature, expiry, flow and one-time use. A nonce is
 * consumed as soon as its signature and expiry check out, so parallel
 * replays cannot race the set.
 */
export function verifyConnectNonce(nonce: unknown): ConnectNonceVerifyResult {
  if (typeof nonce !== "string" || nonce.length === 0) {
    return { valid: false, error: "Nonce is missing." };
  }
  const secret = resolveConnectNonceSecret();
  if (!secret) {
    return { valid: false, error: "Connect nonce secret is not configured." };
  }
  const parts = nonce.split(".");
  if (parts.length !== 3 || parts[0] !== NONCE_VERSION) {
    return { valid: false, error: "Nonce format is not recognized." };
  }
  const body = parts[1];
  const provided = Buffer.from(parts[2], "base64url");
  const expected = createHmac("sha256", secret).update(body).digest();
  if (
    expected.length !== provided.length ||
    !timingSafeEqual(expected, provided)
  ) {
    return { valid: false, error: "Nonce signature is invalid." };
  }
  let payload: ConnectNoncePayload;
  try {
    payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch {
    return { valid: false, error: "Nonce payload is not readable." };
  }
  if (
    !payload ||
    typeof payload.jti !== "string" ||
    payload.jti.length === 0 ||
    typeof payload.exp !== "number"
  ) {
    return { valid: false, error: "Nonce payload is incomplete." };
  }
  if (payload.flow !== "fbr" && payload.flow !== "srb") {
    return { valid: false, error: "Nonce flow is not supported." };
  }
  const now = Math.floor(Date.now() / 1000);
  if (payload.exp <= now) {
    return { valid: false, error: "Nonce has expired." };
  }
  pruneUsedJti(now);
  if (usedJti.has(payload.jti)) {
    return { valid: false, error: "Nonce was already used." };
  }
  usedJti.set(payload.jti, payload.exp);
  return { valid: true, payload };
}

function splitList(value: string): string[] {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function defaultServerOrigin(): string {
  const nextAuthUrl = (
    process.env.NEXTAUTH_URL || "http://localhost:3000"
  ).trim();
  try {
    return new URL(nextAuthUrl).origin;
  } catch {
    return "http://localhost:3000";
  }
}

/**
 * Allowlists the bridge must apply for a connect attempt. Derived from
 * server configuration only — never from the request payload (M1). Env
 * overrides: TAXROCKET_CONNECT_ALLOWED_ORIGINS and
 * TAXROCKET_CONNECT_BACKEND_ALLOWLIST (comma-separated).
 */
export function getServerConnectAllowlists(): {
  allowedOrigins: string[];
  backendAllowlist: string[];
} {
  const origin = defaultServerOrigin();
  const allowedOrigins = process.env.TAXROCKET_CONNECT_ALLOWED_ORIGINS
    ? splitList(process.env.TAXROCKET_CONNECT_ALLOWED_ORIGINS)
    : [origin];
  const backendAllowlist = process.env.TAXROCKET_CONNECT_BACKEND_ALLOWLIST
    ? splitList(process.env.TAXROCKET_CONNECT_BACKEND_ALLOWLIST)
    : [origin];
  return { allowedOrigins, backendAllowlist };
}
