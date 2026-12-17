#!/usr/bin/env node
"use strict";
/**
 * H2-B — the taxpayer reference (CNIC/NTN) must never ride in the
 * deep-link URL; the agent reads it from the device-authenticated job
 * context response instead.
 *
 * Pins:
 *  - both desktop session builders keep the parameter but drop it from the
 *    deep-link query;
 *  - the job context route computes + returns accountReference per flow
 *    (SRB/sales-tax registration first, income-tax via the shared chooser);
 *  - the agent copies context.accountReference into launchState (with the
 *    URL value kept only as a fallback for older servers);
 *  - no CNIC/NTN query keys sneak into the deep link.
 */
const path = require("path");
const fs = require("fs");
const assert = require("assert");

const root = path.join(__dirname, "..");
let pass = 0;
function ok(cond, msg) {
  assert.ok(cond, msg);
  pass += 1;
}
function read(rel) {
  return fs.readFileSync(path.join(root, rel), "utf8");
}

// --- server: builders must not put accountReference in the query ---
const desktop = read("lib/tax/fbr-desktop.ts");
const builderQueryBlocks = desktop.match(
  /const query = new URLSearchParams\(\{[\s\S]*?\}\);/g,
) || [];
ok(
  builderQueryBlocks.length >= 2,
  "expected both desktop session builders to build a query",
);
for (const block of builderQueryBlocks) {
  ok(
    !block.includes("accountReference"),
    "deep-link query must not carry accountReference",
  );
}
ok(
  desktop.includes("chooseDesktopAccountReference"),
  "shared account-reference chooser must stay exported for the context route",
);

// --- server: context route returns accountReference ---
const contextRoute = read("app/api/local-agent/jobs/[jobId]/context/route.ts");
ok(
  contextRoute.includes("accountReference,"),
  "context response must include accountReference",
);
ok(
  contextRoute.includes("chooseDesktopAccountReference({"),
  "income-tax flow must use the shared chooser",
);
ok(
  contextRoute.includes('contextRegistrationNo = srbCtx.business?.registrationNo || "";'),
  "SRB flow must capture the registration number",
);
ok(
  contextRoute.includes('contextRegistrationNo = stCtx.business?.registrationNo || "";'),
  "sales-tax flow must capture the registration number",
);
ok(
  contextRoute.includes("prisma.user.findUnique"),
  "context route must load the user's cnic/ntn for the reference",
);

// --- agent: consumes context value, keeps URL value as fallback only ---
const agent = read("tr-filing-agent/main.js");
ok(
  agent.includes("typeof context.accountReference === \"string\""),
  "agent must read accountReference from the job context",
);
ok(
  agent.includes("launchState.accountReference = context.accountReference.trim();"),
  "agent must store the context reference on launchState before processing",
);
const contextConsumeIndex = agent.indexOf("loadLocalJobContext(job.id)");
const referenceStoreIndex = agent.indexOf(
  "launchState.accountReference = context.accountReference.trim();",
);
ok(
  contextConsumeIndex > -1 && referenceStoreIndex > contextConsumeIndex,
  "reference must be stored right after the context load (before navigation)",
);
ok(
  /incomingAccountReference \|\|/.test(agent),
  "URL-carried reference must remain only as a backward-compat fallback",
);

// --- no CNIC-shaped query keys in either builder's query text ---
ok(
  !/searchParams\.get\("cnic"\)|searchParams\.get\("ntn"\)/.test(desktop),
  "builders must not read cnic/ntn query params",
);

console.log(`# pass ${pass} # fail 0 — H2-B accountReference (no CNIC in URL) verified`);
