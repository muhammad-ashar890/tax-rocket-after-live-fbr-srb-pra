"use strict";

// Legacy launches without a flow are FBR. An explicit unsupported authority
// must never fall through to another authority's agent or job worker.
function resolveLaunchFlow(value) {
  if (value == null || value === "") return "fbr";
  if (typeof value !== "string") return null;
  const flow = value.toLowerCase();
  return flow === "fbr" || flow === "srb" || flow === "dld" ? flow : null;
}

module.exports = { resolveLaunchFlow };
