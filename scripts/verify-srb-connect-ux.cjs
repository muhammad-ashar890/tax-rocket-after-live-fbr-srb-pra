/** Offline interaction checks for SRB Connect. No portal, database or network. */
const assert = require("node:assert/strict");
const fs = require("fs");
const Module = require("module");
const ts = require("typescript");
const { JSDOM } = require("jsdom");
const React = require("react");
const { act } = React;
const { createRoot } = require("react-dom/client");
const { load } = require("./lib/sales-tax-test-kit.cjs");

require.extensions[".tsx"] = function (module, filename) {
  const output = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText;
  module._compile(output, filename);
};
let currentState;
let getStateOverride = null;
const calls = [];
const actions = {
  getSrbConnectStateAction: async () => getStateOverride ? getStateOverride() : ({ success: true, state: currentState }),
  queueSrbDryRunJobAction: async (id) => { calls.push(["dry", id]); return { success: true }; },
  queueSrbAssistedFilingJobAction: async (id, monthlyProfileConfirmed) => { calls.push(["guided", id, monthlyProfileConfirmed]); return { success: true }; },
  recordSrbDueDateProfileAction: async (payload) => {
    calls.push(["profile", payload]);
    currentState = {
      ...currentState,
      dueDateProfile: {
        returnFrequency: payload.returnFrequency,
        registeredServiceCpcs: payload.registeredServiceCpcs,
        confirmedByUserFromESrbProfile: true,
      },
    };
    return { success: true };
  },
  recordSrbAnnexCProgressAction: async (...args) => { calls.push(["annexCProgress", ...args]); return { success: true }; },
  resumeSrbJobAfterPauseAction: async (...args) => { calls.push(["resume", ...args]); return { success: true }; },
  cancelSrbJobAction: async (...args) => { calls.push(["cancel", ...args]); return { success: true }; },
  recordSrbPortalSubmissionAction: async (...args) => { calls.push(["manual", ...args]); return { success: true }; },
};
const orig = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === "@/app/actions/sales-tax-srb") return actions;
  return orig.call(this, request, parent, isMain);
};
const { SrbConnectStep } = load("components/tax/sales-tax/srb/srb-connect-step.tsx");
const dom = new JSDOM("<!doctype html><div id='root'></div>", { url: "https://example.test/" });
global.window = dom.window; global.document = dom.window.document; global.navigator = dom.window.navigator;
global.IS_REACT_ACT_ENVIRONMENT = true;
const root = createRoot(document.getElementById("root"));
const base = {
  status: "DRAFT", periodLabel: "August 2026", devices: [], jobs: [], srbWindowOpen: false, statusEvidenceMutationsEnabled: true,
  dueDateProfile: null,
  submissionRecordedAt: null, paymentDetailsRecordedAt: null,
  annexCProgress: { status: null, recordedAt: null, portalReference: null },
  readiness: { ready: true, guidedFilingAllowed: true, reminders: ["Purchase needs banking reference"], blockers: [] },
  portalMap: { formType: "SST-03", sst03Rows: [{ sr: "9a", description: "Output", amountRupees: 15000, valueRupees: null }], challanSplit: { mainReturnPayablePaisa: 100000, withholdingRow14aPaisa: 200000, collectionAgentRow14bPaisa: 0, totalCashDepositPaisa: 300000 } },
};
const text = () => document.body.textContent.replace(/\s+/g, " ");
const button = (name) => [...document.querySelectorAll("button")].find((el) => el.textContent.includes(name));
async function click(el) { assert.ok(el, "expected control"); await act(async () => { el.click(); await Promise.resolve(); }); }
let serial = 0;
async function render(state) {
  currentState = state; serial++;
  await act(async () => { root.render(React.createElement(SrbConnectStep, { key: serial, filingId: "test-id", stepNumber: 10, onError: (e) => { if (e) throw Error(e); } })); await Promise.resolve(); });
}
async function main() {
  await render(base);
  assert.match(text(), /Get ready to file on e-SRB/);
  assert.match(text(), /Prepare in TaxRocket/);
  assert.match(text(), /Record acknowledgement/);
  assert.match(text(), /No submission report recorded in TaxRocket/);
  assert.match(text(), /Purchase needs banking reference/);
  assert.ok(button("Connect & Open e-SRB").disabled);
  assert.equal(button("View breakdown").getAttribute("aria-expanded"), "false");
  await click(button("View breakdown"));
  assert.equal(button("Hide breakdown").getAttribute("aria-expanded"), "true");
  assert.match(text(), /Withholding · Row 14a/);
  await click(button("Hide breakdown"));
  assert.equal(document.getElementById("srb-payment-breakdown"), null);
  await click(button("View filing values"));
  assert.ok(document.querySelector('a[href*="kind=workbook"]'));
  assert.ok(document.querySelector('[aria-label="Copy amount for row 9a"]'));
  assert.match(text(), /Not verified by e-SRB/);
  const annexStatus = document.getElementById("srb-annex-c-progress");
  annexStatus.value = "PARTIAL";
  await act(async () => { annexStatus.dispatchEvent(new window.Event("change", { bubbles: true })); await Promise.resolve(); });
  await click(button("Save my status"));
  assert.deepEqual(calls.at(-1), ["annexCProgress", { filingId: "test-id", status: "PARTIAL" }]);
  await click(button("Already filed on e-SRB?"));
  assert.match(text(), /Payment metadata · entered by you, separate from the return reference/);
  assert.ok(button("Record my acknowledgement details").disabled);
  assert.match(text(), /No receipt file is uploaded here/);
  assert.match(text(), /Never enter your e-SRB password, PIN, OTP, or CAPTCHA text in notes/);
  const acknowledgementReview = [...document.querySelectorAll('input[type="checkbox"]')].find((el) => el.parentElement.textContent.includes("I reviewed the official e-SRB acknowledgement"));
  await click(acknowledgementReview);
  assert.equal(button("Record my acknowledgement details").disabled, false);
  const returnReference = document.querySelector('input[placeholder^="e.g. SST03-"]');
  returnReference.value = "SRB-ACK-123456";
  await act(async () => { returnReference.dispatchEvent(new window.Event("input", { bubbles: true })); returnReference.dispatchEvent(new window.Event("change", { bubbles: true })); await Promise.resolve(); });
  await click(button("Record my acknowledgement details"));
  assert.equal(calls.at(-1)[0], "manual");
  assert.equal(calls.at(-1)[1].acknowledgementReviewed, true);
  assert.equal(calls.length, 2);
  calls.length = 0;

  await render({ ...base, statusEvidenceMutationsEnabled: false });
  assert.match(text(), /status and evidence updates are temporarily paused/i);
  assert.ok(document.getElementById("srb-annex-c-progress").disabled);
  assert.ok(button("Save my status").disabled);
  await click(button("Already filed on e-SRB?"));
  assert.match(text(), /Recording new acknowledgement or payment metadata is paused/);
  assert.ok(document.querySelector('input[placeholder^="e.g. SST03-"]').closest("fieldset").disabled);
  assert.equal(calls.length, 0, "flag-off UI cannot issue status/evidence writes");

  const device = { status: "ACTIVE", lastSeenAt: new Date().toISOString(), localFbrConnectedAt: null };
  await render({ ...base, devices: [device], srbWindowOpen: true });
  assert.match(text(), /Waiting for e-SRB sign-in/);
  assert.ok(button("Check login status"));
  assert.ok(button("Reopen / focus e-SRB Window"));
  assert.equal(calls.length, 0);

  await render({ ...base, devices: [{ ...device, localFbrConnectedAt: new Date().toISOString() }] });
  assert.match(text(), /cannot read your filing frequency/i);
  assert.equal(button("Start guided filing").disabled, true, "assisted monthly filing needs a saved profile attestation");
  assert.equal(button("Run a read-only check").disabled, false, "profile confirmation is not required for a read-only check");
  const frequency = document.getElementById("srb-profile-frequency");
  frequency.value = "monthly";
  await act(async () => { frequency.dispatchEvent(new window.Event("change", { bubbles: true })); await Promise.resolve(); });
  const cpcInput = document.getElementById("srb-registered-service-cpcs");
  Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set.call(cpcInput, "71311");
  await act(async () => { cpcInput.dispatchEvent(new window.Event("input", { bubbles: true })); cpcInput.dispatchEvent(new window.Event("change", { bubbles: true })); await Promise.resolve(); });
  assert.equal(cpcInput.value, "71311", "controlled CPC input preserves the entered profile code");
  const profileCheck = [...document.querySelectorAll('input[type="checkbox"]')].find((el) => el.parentElement.textContent.includes("complete registered service CPC list above"));
  await click(profileCheck);
  await click(button("Save profile details"));
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
  assert.deepEqual(calls.find((call) => call[0] === "profile"), ["profile", {
    filingId: "test-id", returnFrequency: "monthly", registeredServiceCpcs: ["71311"], profileReviewed: true,
  }]);
  assert.equal(button("Start guided filing").disabled, false, "saved monthly-profile confirmation enables guided filing when readiness permits");
  await click(button("Run a read-only check"));
  await click(button("Start guided filing"));
  assert.deepEqual(calls.at(-1), ["guided", "test-id", true], "guided queue receives the saved user-confirmed monthly-profile attestation");
  await render({
    ...base,
    devices: [{ ...device, localFbrConnectedAt: new Date().toISOString() }],
    readiness: {
      ready: true,
      guidedFilingAllowed: false,
      blockers: [],
      reminders: ["No invoice activity is recorded. This invoice-based worksheet does not prepare a nil return."],
    },
  });
  assert.equal(button("Start guided filing").disabled, true, "empty invoice worksheet cannot launch guided SST-03 filing");
  assert.equal(button("Run a read-only check").disabled, false, "safe read-only check remains available");
  assert.match(text(), /does not prepare a nil return/);
  calls.length = 0;
  await click(button("Run a read-only check"));
  assert.deepEqual(calls, [["dry", "test-id"]]);
  await render({ ...base, devices: [{ ...device, localFbrConnectedAt: new Date().toISOString() }] });
  calls.length = 0;
  await click(button("Run a read-only check"));
  assert.deepEqual(calls, [["dry", "test-id"]]);
  const activeJob = { id: "job-1", status: "awaiting_user_action", jobType: "srb_assisted_filing", pauseAction: "srb_review_pause", pauseMessage: "Review the return", resultSummary: null, logs: [] };
  await render({ ...base, devices: [device], jobs: [activeJob] });
  assert.ok(button("Continue in TR Filing Agent").disabled);
  const reviewCheckbox = [...document.querySelectorAll('input[type="checkbox"]')].find((el) => el.parentElement.textContent.includes("verified the SST-03"));
  await click(reviewCheckbox);
  assert.equal(button("Continue in TR Filing Agent").disabled, false);
  await click(button("Continue in TR Filing Agent"));
  assert.equal(calls.at(-1)[0], "resume");
  assert.equal(calls.at(-1)[2].acknowledged, true);

  await render({ ...base, devices: [device], jobs: [{ ...activeJob, pauseAction: "final_submit_confirmation" }] });
  assert.ok(button("Not now (keep draft)"));
  assert.ok(button("I clicked Submit — check acknowledgement"));
  await click(button("I clicked Submit — check acknowledgement"));
  assert.equal(calls.at(-1)[0], "resume");
  assert.equal(calls.at(-1)[2].finalSubmitConfirmed, true);

  await render({ ...base, readiness: { ready: false, reminders: [], blockers: ["Approval required"] } });
  assert.match(text(), /Approval required/);
  assert.ok(button("Connect & Open e-SRB").disabled);

  await render({ ...base, devices: [device], srbWindowOpen: true });
  const pending = [];
  getStateOverride = () => new Promise((resolve) => pending.push(resolve));
  await click(button("Check login status"));
  await click(button("Check login status"));
  assert.equal(pending.length, 2);
  await act(async () => { pending[1]({ success: true, state: { ...base, devices: [device], srbWindowOpen: true } }); await Promise.resolve(); });
  await act(async () => { pending[0]({ success: true, state: { ...base, devices: [{ ...device, localFbrConnectedAt: new Date().toISOString() }] } }); await Promise.resolve(); });
  assert.match(text(), /Waiting for e-SRB sign-in/, "older response must not override newer status");
  getStateOverride = null;

  await render({
    ...base,
    status: "USER_REPORTED_SUBMITTED",
    submissionRecordedAt: "2026-12-04T12:00:00.000Z",
    paymentDetailsRecordedAt: "2026-12-04T12:01:00.000Z",
    srbReferenceNo: "SST03-2026-1",
    psidNo: "20261204000123",
  });
  assert.match(text(), /You reported this return as submitted/);
  assert.match(text(), /TaxRocket has not verified the official e-SRB acknowledgement/);
  assert.match(text(), /Payment details were separately reported in TaxRocket/);
  assert.equal(button("Already filed on e-SRB?"), undefined);
  await render({ ...base, status: "SUBMITTED" });
  assert.match(text(), /previously marked submitted in TaxRocket/);
  assert.match(text(), /TaxRocket has not verified the official e-SRB acknowledgement/);
  assert.equal(button("Already filed on e-SRB?"), undefined);
  await act(async () => root.unmount());
  console.log("verify-srb-connect-ux: summary, disclosure, connection states, review gate and recorded submission passed");
}
main().catch((err) => { console.error(err); process.exit(1); });
