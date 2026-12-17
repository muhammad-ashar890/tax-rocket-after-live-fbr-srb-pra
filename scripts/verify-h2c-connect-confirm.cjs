#!/usr/bin/env node
"use strict";
/**
 * H2-C — in-app confirmation before any taxrocket-connect:// deep link is
 * fired at the desktop agent.
 *
 * Pins:
 *  - the shared ConnectConfirmDialog exists with the agreed copy and
 *    explicit Cancel / Open Agent actions;
 *  - all three launch hosts import it, open it instead of firing the
 *    protocol directly, and only fire from the confirm handler;
 *  - the old unconditional fire lines are gone.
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

// --- shared dialog ---
const dialog = read("components/tax/connect-confirm-dialog.tsx");
ok(dialog.includes('"use client"'), "dialog must be a client component");
ok(
  dialog.includes("Open Desktop Agent?"),
  "dialog title must match the agreed copy",
);
ok(dialog.includes("Cancel"), "dialog needs an explicit Cancel action");
ok(dialog.includes("Open Agent"), "dialog needs an explicit Open Agent action");
ok(
  dialog.includes('role="dialog"') && dialog.includes('aria-modal="true"'),
  "dialog must be announced as a modal",
);
ok(
  dialog.includes("You stay in control of every"),
  "dialog must keep the supervision promise copy",
);

// --- three launch hosts ---
const hosts = [
  {
    file: "components/tax/fbr-connect-client.tsx",
    oldFire: "window.location.href = data.session.deepLink;",
    label: "FBR",
  },
  {
    file: "components/tax/sales-tax/fbr-connect-step.tsx",
    oldFire:
      "window.location.href = (json.session as DesktopSession).deepLink;",
    label: "FBR",
  },
  {
    file: "components/tax/sales-tax/srb/srb-connect-step.tsx",
    oldFire:
      "window.location.href = (json.session as DesktopSession).deepLink;",
    label: "e-SRB",
  },
];

for (const host of hosts) {
  const src = read(host.file);
  ok(
    src.includes(
      'import { ConnectConfirmDialog } from "@/components/tax/connect-confirm-dialog";',
    ),
    `${host.file} must import the shared dialog`,
  );
  ok(
    src.includes("const [connectConfirmOpen, setConnectConfirmOpen]"),
    `${host.file} must hold the dialog open state`,
  );
  ok(
    src.includes("const [pendingDeepLink, setPendingDeepLink]"),
    `${host.file} must hold the pending deep link`,
  );
  ok(
    src.includes("setConnectConfirmOpen(true);"),
    `${host.file} must open the dialog instead of firing`,
  );
  ok(
    !src.includes(host.oldFire),
    `${host.file} must not fire the protocol unconditionally anymore`,
  );
  ok(
    src.includes("window.location.href = pendingDeepLink;"),
    `${host.file} must fire only from the confirm handler`,
  );
  ok(
    src.includes(`portalLabel="${host.label}"`),
    `${host.file} must name its portal in the dialog`,
  );
}

console.log(
  `# pass ${pass} # fail 0 — H2-C in-app connect confirmation verified`,
);
