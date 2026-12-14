const assert = require("node:assert/strict");
const Module = require("node:module");
const { load } = require("./lib/sales-tax-test-kit.cjs");
const rollout = load("lib/sales-tax/srb/rollout.ts");

assert.equal(rollout.isSrbStatusEvidenceMutationEnabled({ NODE_ENV: "production" }), false, "production is fail-closed by default");
assert.equal(rollout.isSrbStatusEvidenceMutationEnabled({ NODE_ENV: "production", SRB_STATUS_EVIDENCE_ENABLED: "true" }), true, "explicit production opt-in enables the reviewed feature");
assert.equal(rollout.isSrbStatusEvidenceMutationEnabled({ NODE_ENV: "production", SRB_STATUS_EVIDENCE_ENABLED: "TRUE" }), true, "flag value is case-insensitive");
assert.equal(rollout.isSrbStatusEvidenceMutationEnabled({ NODE_ENV: "production", SRB_STATUS_EVIDENCE_ENABLED: "false" }), false, "explicit off always fails closed");
assert.equal(rollout.isSrbStatusEvidenceMutationEnabled({ NODE_ENV: "development" }), true, "local development preserves the existing test workflow");
assert.equal(rollout.isSrbStatusEvidenceMutationEnabled({ NODE_ENV: "test", SRB_STATUS_EVIDENCE_ENABLED: "false" }), false, "explicit off applies in every environment");

const prisma = {
  user: { findUnique: async () => ({ id: "synthetic-user" }), upsert: async () => ({ id: "synthetic-user" }) },
  salesTaxFiling: { findFirst: async () => ({ id: "synthetic-filing" }) },
  srbBankEvidence: { findMany: async () => [] },
};
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === "next-auth/next") return { getServerSession: async () => ({ user: { email: "synthetic@example.test" } }) };
  if (request === "@/lib/auth") return { authOptions: {} };
  if (request === "@/lib/prisma") return { prisma };
  return originalLoad.call(this, request, parent, isMain);
};
process.env.SRB_STATUS_EVIDENCE_ENABLED = "false";
const srbActions = load("app/actions/sales-tax-srb.ts");
const bankActions = load("app/actions/sales-tax-srb-bank.ts");
(async () => {
  const submission = await srbActions.recordSrbPortalSubmissionAction({ filingId: "synthetic-filing", acknowledgementReviewed: true });
  assert.equal(submission.success, false); assert.match(submission.error, /temporarily paused/);
  const annexNote = await srbActions.recordSrbAnnexCProgressAction({ filingId: "synthetic-filing", status: "PARTIAL" });
  assert.equal(annexNote.success, false); assert.match(annexNote.error, /temporarily paused/);
  const evidenceList = await bankActions.getSrbBankEvidenceAction("synthetic-filing");
  assert.equal(evidenceList.success, true); assert.equal(evidenceList.mutationsEnabled, false, "read-only evidence remains accessible");
  const evidenceUpload = await bankActions.uploadSrbBankEvidenceAction(new FormData());
  assert.equal(evidenceUpload.success, false); assert.match(evidenceUpload.error, /temporarily paused/);
  const evidenceDelete = await bankActions.deleteSrbBankEvidenceAction("synthetic-filing", "synthetic-evidence");
  assert.equal(evidenceDelete.success, false); assert.match(evidenceDelete.error, /temporarily paused/);
  console.log("SRB rollout flag checks passed: safe production default, explicit opt-in, and fail-closed status/evidence actions with read-only access.");
})().catch((error) => { console.error(error); process.exitCode = 1; });
