const { randomUUID } = require("crypto");

function sanitizeBaseUrl(value) {
  return String(value || "").trim().replace(/\/+$/, "");
}

function normalizeOrigin(value) {
  return sanitizeBaseUrl(value).toLowerCase();
}

function isOriginAllowed(origin, allowedOrigins = []) {
  if (!origin) {
    return false;
  }

  const normalizedOrigin = normalizeOrigin(origin);
  return allowedOrigins.map(normalizeOrigin).includes(normalizedOrigin);
}

function isBackendAllowed(apiBaseUrl, backendAllowlist = []) {
  if (!apiBaseUrl) {
    return false;
  }

  const normalizedBaseUrl = normalizeOrigin(apiBaseUrl);
  return backendAllowlist.map(normalizeOrigin).includes(normalizedBaseUrl);
}

// H2-A — allowlist for the apiBaseUrl a taxrocket-connect:// deep link (or a
// bridge payload) may point the agent at. The deep-link protocol can be
// invoked by any local page, so the agent must never send nonce/device calls
// to an origin the operator did not bless.
// The local dev server is always allowed. When
// TAXROCKET_AGENT_ALLOWED_API_ORIGINS is set (comma-separated origins) the
// list becomes strict — only those origins pass. When it is unset the legacy
// open behaviour is kept so no existing deployment breaks, with a one-time
// warning telling the operator to configure it.
const DEV_API_ORIGINS = ["http://localhost:3000", "http://127.0.0.1:3000"];
let warnedOpenApiAllowlist = false;

function toApiOrigin(value) {
  try {
    return new URL(sanitizeBaseUrl(value)).origin.toLowerCase();
  } catch {
    return "";
  }
}

function isApiBaseUrlAllowed(apiBaseUrl) {
  const value = sanitizeBaseUrl(apiBaseUrl);
  if (!value) {
    // Empty = the agent falls back to its persisted state (written by an
    // earlier trusted launch) — there is no attacker-controlled destination.
    return true;
  }
  const requested = toApiOrigin(value);
  if (!requested) {
    // Unparseable = never contact it.
    return false;
  }
  const configured = String(
    process.env.TAXROCKET_AGENT_ALLOWED_API_ORIGINS || "",
  )
    .split(",")
    .map((entry) => toApiOrigin(entry))
    .filter(Boolean);
  if (!configured.length) {
    if (!warnedOpenApiAllowlist) {
      warnedOpenApiAllowlist = true;
      console.warn(
        "[agent] TAXROCKET_AGENT_ALLOWED_API_ORIGINS is not set — the apiBaseUrl allowlist is open (legacy mode). Set it to a comma-separated list of origins to block untrusted connection requests.",
      );
    }
    return true;
  }
  const allowed = new Set([
    ...DEV_API_ORIGINS.map((entry) => toApiOrigin(entry)),
    ...configured,
  ]);
  return allowed.has(requested);
}

function createStateStore({ app, fs, path, safeStorage }) {
  function getAgentStatePath() {
    return path.join(app.getPath("userData"), "agent-state.json");
  }

  // One-time warning when encryption is unavailable: operator should know the
  // state file is plaintext on disk (OS keychain missing/blocked).
  let warnedPlaintextState = false;
  function encryptJson(value) {
    if (!safeStorage?.isEncryptionAvailable?.()) {
      if (!warnedPlaintextState) {
        warnedPlaintextState = true;
        console.warn(
          "[agent] OS keychain unavailable — agent-state.json is stored WITHOUT encryption.",
        );
      }
      return JSON.stringify(value);
    }

    const encrypted = safeStorage.encryptString(JSON.stringify(value));
    return JSON.stringify({
      encrypted: true,
      payload: encrypted.toString("base64"),
    });
  }

  function decryptJson(rawValue) {
    if (!rawValue) {
      return null;
    }

    try {
      const parsed = JSON.parse(rawValue);

      if (!parsed?.encrypted || typeof parsed.payload !== "string" || !safeStorage?.isEncryptionAvailable?.()) {
        return parsed;
      }

      const decrypted = safeStorage.decryptString(Buffer.from(parsed.payload, "base64"));
      return JSON.parse(decrypted);
    } catch {
      return null;
    }
  }

  function saveAgentState(state) {
    fs.mkdirSync(path.dirname(getAgentStatePath()), { recursive: true });
    fs.writeFileSync(getAgentStatePath(), encryptJson(state), "utf8");
  }

  function loadAgentState() {
    try {
      const parsed = decryptJson(fs.readFileSync(getAgentStatePath(), "utf8"));
      if (parsed && typeof parsed === "object") {
        return parsed;
      }
    } catch {
      // fall through to default
    }

    const fallback = {
      installationId: randomUUID(),
      deviceAuthToken: "",
      trustedDevicePublicId: "",
      partitionKey: "",
      apiBaseUrl: "",
    };
    saveAgentState(fallback);
    return fallback;
  }

  return {
    getAgentStatePath,
    loadAgentState,
    saveAgentState,
  };
}

module.exports = {
  createStateStore,
  isApiBaseUrlAllowed,
  isBackendAllowed,
  isOriginAllowed,
  sanitizeBaseUrl,
};
