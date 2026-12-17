#!/usr/bin/env node
/**
 * HOLD-3 (M1) unit tests for the server-issued bridge nonce:
 * lib/tax/connect-nonce.ts — signature tampering, expiry, one-time use,
 * malformed tokens, allowlist source-of-truth, and production refusal
 * without a configured secret. The two desktop routes are thin wrappers
 * around these helpers and are covered by tsc plus the connect e2e.
 */
"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

const root = path.join(__dirname, "..");
const source = fs.readFileSync(
  path.join(root, "lib", "tax", "connect-nonce.ts"),
  "utf8",
);
const mod = { exports: {} };
new Function(
  "exports",
  "module",
  "require",
  ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
    },
  }).outputText,
)(mod.exports, mod, require);

const {
  CONNECT_NONCE_TTL_SECONDS,
  getServerConnectAllowlists,
  issueConnectNonce,
  resolveConnectNonceSecret,
  verifyConnectNonce,
} = mod.exports;

function withEnv(overrides, fn) {
  const saved = {};
  for (const key of Object.keys(overrides)) {
    saved[key] = process.env[key];
    if (overrides[key] === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = overrides[key];
    }
  }
  try {
    return fn();
  } finally {
    for (const key of Object.keys(saved)) {
      if (saved[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = saved[key];
      }
    }
  }
}

test("nonce TTL is two minutes", () => {
  assert.equal(CONNECT_NONCE_TTL_SECONDS, 120);
});

test("issued nonce verifies once and carries the flow", () => {
  const { nonce, expiresAt } = issueConnectNonce("fbr");
  assert.equal(typeof nonce, "string");
  assert.ok(nonce.startsWith("v1."));
  assert.equal(nonce.split(".").length, 3);
  assert.ok(new Date(expiresAt).getTime() > Date.now());
  const result = verifyConnectNonce(nonce);
  assert.equal(result.valid, true);
  if (result.valid) {
    assert.equal(result.payload.flow, "fbr");
    assert.equal(typeof result.payload.jti, "string");
  }
});

test("srb flow round-trips", () => {
  const { nonce } = issueConnectNonce("srb");
  const result = verifyConnectNonce(nonce);
  assert.equal(result.valid, true);
  if (result.valid) {
    assert.equal(result.payload.flow, "srb");
  }
});

test("tampered signature is rejected", () => {
  const { nonce } = issueConnectNonce("fbr");
  const parts = nonce.split(".");
  const tail = parts[2].slice(-2);
  const flipped = tail === "aa" ? "bb" : "aa";
  const tampered = [
    parts[0],
    parts[1],
    parts[2].slice(0, -2) + flipped,
  ].join(".");
  const result = verifyConnectNonce(tampered);
  assert.equal(result.valid, false);
  if (!result.valid) {
    assert.match(result.error, /signature/i);
  }
});

test("tampered payload is rejected", () => {
  const { nonce } = issueConnectNonce("fbr");
  const parts = nonce.split(".");
  const payload = JSON.parse(
    Buffer.from(parts[1], "base64url").toString("utf8"),
  );
  payload.flow = "srb"; // attacker rewrites the signed body
  const forgedBody = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  const forged = [parts[0], forgedBody, parts[2]].join(".");
  const result = verifyConnectNonce(forged);
  assert.equal(result.valid, false);
});

test("expired nonce is rejected", () => {
  const { nonce } = issueConnectNonce("srb", { ttlSeconds: -5 });
  const result = verifyConnectNonce(nonce);
  assert.equal(result.valid, false);
  if (!result.valid) {
    assert.match(result.error, /expired/i);
  }
});

test("nonce is one-time only", () => {
  const { nonce } = issueConnectNonce("fbr");
  assert.equal(verifyConnectNonce(nonce).valid, true);
  const second = verifyConnectNonce(nonce);
  assert.equal(second.valid, false);
  if (!second.valid) {
    assert.match(second.error, /already used/i);
  }
});

test("malformed nonces are rejected", () => {
  for (const bad of [
    "",
    "abc",
    null,
    undefined,
    42,
    "v2.aa.bb",
    "v1..bb",
    "v1.aa",
    "v1.aa.bb.cc",
  ]) {
    const result = verifyConnectNonce(bad);
    assert.equal(result.valid, false, `should reject: ${String(bad)}`);
  }
});

test("allowlists come from server configuration only", () => {
  withEnv(
    {
      TAXROCKET_CONNECT_ALLOWED_ORIGINS: undefined,
      TAXROCKET_CONNECT_BACKEND_ALLOWLIST: undefined,
      NEXTAUTH_URL: "https://taxrocket.example",
    },
    () => {
      assert.deepEqual(getServerConnectAllowlists(), {
        allowedOrigins: ["https://taxrocket.example"],
        backendAllowlist: ["https://taxrocket.example"],
      });
    },
  );
  withEnv(
    {
      TAXROCKET_CONNECT_ALLOWED_ORIGINS: "http://a.test , http://b.test",
      TAXROCKET_CONNECT_BACKEND_ALLOWLIST: "https://taxrocket.example",
      NEXTAUTH_URL: "http://localhost:3000",
    },
    () => {
      const lists = getServerConnectAllowlists();
      assert.deepEqual(lists.allowedOrigins, [
        "http://a.test",
        "http://b.test",
      ]);
      assert.deepEqual(lists.backendAllowlist, ["https://taxrocket.example"]);
    },
  );
});

test("production refuses to issue or verify without a configured secret", () => {
  withEnv(
    {
      NODE_ENV: "production",
      TAXROCKET_BRIDGE_NONCE_SECRET: undefined,
      NEXTAUTH_SECRET: undefined,
    },
    () => {
      assert.equal(resolveConnectNonceSecret(), null);
      assert.throws(
        () => issueConnectNonce("fbr"),
        /secret is not configured/i,
      );
      const result = verifyConnectNonce("v1.aa.bb");
      assert.equal(result.valid, false);
    },
  );
});

test("explicit secret override wins over NEXTAUTH_SECRET", () => {
  withEnv(
    {
      NODE_ENV: "development",
      TAXROCKET_BRIDGE_NONCE_SECRET: "override-secret-value-123456",
      NEXTAUTH_SECRET: "nextauth-secret-value-123456",
    },
    () => {
      assert.equal(
        resolveConnectNonceSecret(),
        "override-secret-value-123456",
      );
      const { nonce } = issueConnectNonce("fbr");
      assert.equal(verifyConnectNonce(nonce).valid, true);
    },
  );
});
