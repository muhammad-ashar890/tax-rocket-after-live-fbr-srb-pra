#!/usr/bin/env node
"use strict";
/**
 * H2-A — apiBaseUrl allowlist for deep-link / bridge launches.
 *
 * Functional coverage (portal-agent.js is plain Node, no Electron):
 *  - legacy mode (env unset) keeps every http(s) origin working — no
 *    deployment breaks;
 *  - strict mode (TAXROCKET_AGENT_ALLOWED_API_ORIGINS set) accepts only the
 *    configured origins + the local dev server;
 *  - empty apiBaseUrl stays allowed (persisted-state fallback, not an
 *    attacker-controlled destination);
 *  - unparseable origins are always rejected;
 *  - both agent entry points (deep link + bridge payload) call the guard.
 */
const path = require("path");
const assert = require("assert");
const fs = require("fs");

const root = path.join(__dirname, "..");
const portal = require(path.join(root, "tr-filing-agent", "portal-agent"));
const ENV = "TAXROCKET_AGENT_ALLOWED_API_ORIGINS";

assert.strictEqual(
  typeof portal.isApiBaseUrlAllowed,
  "function",
  "portal-agent must export isApiBaseUrlAllowed",
);

const originalEnv = process.env[ENV];
let pass = 0;
function ok(cond, msg) {
  assert.ok(cond, msg);
  pass += 1;
}

try {
  // --- legacy mode: env unset → everything allowed (zero breakage) ---
  delete process.env[ENV];
  ok(
    portal.isApiBaseUrlAllowed("https://any-prod.example.com") === true,
    "legacy mode must keep unknown https origins working",
  );
  ok(
    portal.isApiBaseUrlAllowed("http://evil.example:8080") === true,
    "legacy mode preserves current behaviour for every origin",
  );
  ok(
    portal.isApiBaseUrlAllowed("") === true,
    "empty apiBaseUrl must stay allowed (persisted-state fallback)",
  );

  // --- strict mode: env set → only configured origins + dev defaults ---
  process.env[ENV] = "https://app.example.com, http://127.0.0.1:3000/";
  ok(
    portal.isApiBaseUrlAllowed("https://app.example.com") === true,
    "configured origin must be allowed",
  );
  ok(
    portal.isApiBaseUrlAllowed("https://app.example.com/") === true,
    "trailing slash on the request must not matter",
  );
  ok(
    portal.isApiBaseUrlAllowed("http://localhost:3000") === true,
    "local dev server must always be allowed",
  );
  ok(
    portal.isApiBaseUrlAllowed("http://127.0.0.1:3000") === true,
    "loopback dev server must always be allowed",
  );
  ok(
    portal.isApiBaseUrlAllowed("https://evil.example.com") === false,
    "unlisted origin must be blocked in strict mode",
  );
  ok(
    portal.isApiBaseUrlAllowed("https://app.example.com.evil.com") === false,
    "suffix-confusion origin must be blocked",
  );
  ok(
    portal.isApiBaseUrlAllowed("not a url") === false,
    "unparseable origin must be rejected",
  );
  ok(
    portal.isApiBaseUrlAllowed("javascript:alert(1)") === false,
    "non-http scheme must be rejected",
  );
  ok(
    portal.isApiBaseUrlAllowed("") === true,
    "empty apiBaseUrl stays allowed even in strict mode",
  );

  // --- static: both agent entry points call the guard ---
  const mainJs = fs.readFileSync(
    path.join(root, "tr-filing-agent", "main.js"),
    "utf8",
  );
  ok(
    /isApiBaseUrlAllowed\(/.test(mainJs),
    "main.js must call isApiBaseUrlAllowed",
  );
  const callSites = mainJs.match(/isApiBaseUrlAllowed\(/g) || [];
  ok(
    callSites.length >= 2,
    `expected two call sites (deep link, bridge payload), found ${callSites.length}`,
  );
  ok(
    mainJs.includes("isApiBaseUrlAllowed,"),
    "main.js must import isApiBaseUrlAllowed from portal-agent",
  );
  ok(
    mainJs.includes("untrusted server and was blocked"),
    "both blocked launches must push the user-facing error",
  );
  const portalSrc = fs.readFileSync(
    path.join(root, "tr-filing-agent", "portal-agent.js"),
    "utf8",
  );
  ok(
    portalSrc.includes(ENV),
    "portal-agent must read the allowlist env var",
  );
} finally {
  if (originalEnv === undefined) {
    delete process.env[ENV];
  } else {
    process.env[ENV] = originalEnv;
  }
}

console.log(`# pass ${pass} # fail 0 — H2-A apiBaseUrl allowlist verified`);
