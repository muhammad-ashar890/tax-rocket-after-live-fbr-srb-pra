/** Offline integration tests: no real network, portal, account or database. */
const assert = require("node:assert/strict");
const fs = require("fs");
const vm = require("vm");
const ts = require("typescript");
const Module = require("module");
const path = require("path");
const driver = require("../tr-filing-agent/srb-portal-driver.js");
const main = fs.readFileSync("tr-filing-agent/main.js", "utf8");
const ast = ts.createSourceFile("main.js", main, ts.ScriptTarget.Latest, true);
function functionText(names) {
  return names.map((name) => {
    const n = ast.statements.find((x) => ts.isFunctionDeclaration(x) && x.name?.text === name);
    assert.ok(n, `missing ${name}`);
    return n.getText(ast);
  }).join("\n");
}
const db = { device: null, events: [], connections: [] };
const prisma = {
  trustedDevice: {
    findUnique: async () => ({ ...db.device }),
    findMany: async () => [{ ...db.device }],
    update: async ({ data }) => (Object.assign(db.device, data), { ...db.device }),
  },
  fbrConnection: { findUnique: async () => null, findMany: async () => [], updateMany: async () => ({}), upsert: async () => ({}) },
  taxAuditEvent: {
    findFirst: async () => db.events.at(-1) || null,
    create: async ({ data }) => (db.events.push({ ...data, createdAt: new Date() }), data),
  },
  localAgentJob: { findFirst: async () => null, findMany: async () => [] },
};
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === "@/lib/feature-flags") return { SALES_TAX_ENABLED: true };
  if (request === "@/lib/prisma") return { prisma };
  if (request === "@/lib/tax/fbr-desktop") return { hashToken: (x) => x, JOB_STATUSES: { CREATED: "created", OFFERED_TO_DEVICE: "offered" }, JOB_TYPES: { SRB_DRY_RUN: "srb_dry_run", SRB_ASSISTED_FILING: "srb_assisted_filing" } };
  if (request === "next/server") return { NextResponse: { json: (data, opts = {}) => ({ data, status: opts.status || 200 }) } };
  return originalLoad.call(this, request, parent, isMain);
};
require.extensions[".ts"] = (mod, filename) => mod._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, filename);
const next = require(path.resolve("app/api/local-agent/jobs/next/route.ts")).POST;
const ready = require(path.resolve("app/api/fbr-connect/desktop/ready/route.ts")).POST;
function request(body) { return { json: async () => body, headers: { get: () => "Bearer token" } }; }
const actionText = fs.readFileSync("app/actions/sales-tax-srb.ts", "utf8");
const actionAst = ts.createSourceFile("action.ts", actionText, ts.ScriptTarget.Latest, true);
const extracted = ["safeParseObj", "getSrbConnectStateAction"].map((name) => actionAst.statements.find((x) => ts.isFunctionDeclaration(x) && x.name?.text === name).getText(actionAst).replace(/^export /, "")).join("\n");
const jsAction = ts.transpileModule(extracted, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
const actionContext = vm.createContext({
  prisma, Date, console, getCurrentUserId: async () => "u", generateSrbPartitionKey: () => "srb-portal-test", formatPeriod: () => "August 2026", isLiveFilingEnabledByDeployment: () => false, isSrbStatusEvidenceMutationEnabled: () => true,
  loadSalesTaxSrbContext: async () => ({ filing: { id: "filing", status: "DRAFT", filedAt: null }, business: { businessName: "Example", registrationNo: "123" }, state: {}, period: {}, readiness: { ready: true, reminders: [], blockers: [] }, portalMap: {}, fingerprint: "test" }),
});
vm.runInContext(jsAction, actionContext);
const state = async () => (await actionContext.getSrbConnectStateAction("filing")).state;
function resetDevice(partitionKey = "srb-portal-test") { db.device = { id: "d", userId: "u", partitionKey, status: "ACTIVE", lastSeenAt: new Date(), localFbrConnectedAt: null, createdAt: new Date() }; db.events = []; }
async function heartbeat(body) { const r = await next(request(body)); assert.equal(r.status, 200); }
async function mainTest() {
  resetDevice();
  db.device.localFbrConnectedAt = new Date();
  db.events.push({ eventType: "DEVICE_READY", eventDataJson: "{}", createdAt: new Date() });
  assert.equal((await state()).devices[0].localFbrConnectedAt, null, "legacy cached ready must fail closed");
  await heartbeat({ fbrConnected: true, fbrWindowOpen: true });
  assert.equal(db.device.localFbrConnectedAt, null, "legacy false-positive heartbeat must be ignored");
  assert.equal((await state()).srbWindowOpen, true);
  assert.equal((await ready(request({ currentUrl: "https://e.srb.gos.pk/" }))).status, 409);
  let probe = { url: "https://e.srb.gos.pk/", loginVisible: true, authenticated: false };
  const windowMock = { isDestroyed: () => false, webContents: { getURL: () => "https://e.srb.gos.pk/" } };
  const sent = [];
  const agent = vm.createContext({
    workerWindow: null, loginWindow: windowMock, localWorkerRunning: true, autoCaptureState: { completed: false }, launchState: { flow: "srb", deviceAuthToken: "token" },
    loadAgentState: () => ({}), getApiBaseUrl: () => "https://example.test", setTimeout, clearTimeout,
    isCurrentPortalReadyUrl: () => true,
    srbPortalDriver: { probeSrbScreen: async () => probe, isSrbAuthenticated: driver.isSrbAuthenticated },
    fetchJson: async (_url, options) => { const body = JSON.parse(options.body); sent.push(body); return (await next(request(body))).data; },
  });
  vm.runInContext(functionText(["hasLivePortalWindow", "isFbrPortalLive", "isSrbPortalAuthenticatedNow", "claimNextLocalJob"]), agent);
  await agent.claimNextLocalJob();
  assert.equal(sent.at(-1).fbrConnected, false, "poll lock must not imply authentication");
  assert.equal(sent.at(-1).srbAuthCheckVersion, 1);
  assert.equal((await state()).devices[0].localFbrConnectedAt, null);
  assert.equal((await state()).srbWindowOpen, true);
  agent.autoCaptureState.completed = true;
  await agent.claimNextLocalJob();
  assert.equal(sent.at(-1).fbrConnected, false, "stale completed flag must not override visible login");
  probe = { url: "https://e.srb.gos.pk/", loginVisible: false, authenticated: true };
  await agent.claimNextLocalJob();
  assert.equal(sent.at(-1).fbrConnected, true);
  assert.ok((await state()).devices[0].localFbrConnectedAt);
  probe = { url: "https://e.srb.gos.pk/", loginVisible: true, authenticated: false };
  await agent.claimNextLocalJob();
  assert.equal((await state()).devices[0].localFbrConnectedAt, null, "logout must clear status");
  agent.srbPortalDriver.probeSrbScreen = async () => { throw Error("transition"); };
  await agent.claimNextLocalJob();
  assert.equal(sent.at(-1).fbrConnected, false, "probe errors fail closed");
  resetDevice("fbr-test");
  await heartbeat({ fbrConnected: true, fbrWindowOpen: true });
  assert.ok(db.device.localFbrConnectedAt, "FBR legacy heartbeat remains supported");
  resetDevice();
  const marked = await ready(request({ srbAuthCheckVersion: 1 }));
  assert.equal(marked.status, 200);
  assert.equal(JSON.parse(db.events.at(-1).eventDataJson).srbAuthCheckVersion, 1);
  assert.ok((await state()).devices[0].localFbrConnectedAt);
  db.events.push({ eventType: "DEVICE_FBR_WINDOW_OPEN", eventDataJson: "{}", createdAt: new Date() });
  assert.equal((await state()).devices[0].localFbrConnectedAt, null, "latest unauthenticated event takes precedence even within 500ms");

  let loads = 0, stops = 0, dialogues = 0, statuses = [];
  const loadWindow = { isDestroyed: () => false, webContents: { stop: () => stops++ }, loadURL: async () => { loads++; if (loads === 1) throw Object.assign(Error("offline"), { code: "ERR_INTERNET_DISCONNECTED" }); } };
  const loader = vm.createContext({ setTimeout, clearTimeout, checkForBlankSrbPage: async () => {}, pushStatus: (_, msg) => statuses.push(msg), dialog: { showMessageBox: async () => { dialogues++; return { response: 0 }; } } });
  vm.runInContext(functionText(["loadSrbLoginPage"]), loader);
  await loader.loadSrbLoginPage(loadWindow, "https://e.srb.gos.pk/");
  assert.equal(loads, 2); assert.equal(dialogues, 1); assert.match(statuses[0], /ERR_INTERNET_DISCONNECTED/);
  const timeoutContext = vm.createContext({ setTimeout: (f) => { queueMicrotask(f); return 1; }, clearTimeout: () => {}, pushStatus: (_, msg) => statuses.push(msg), dialog: { showMessageBox: async () => ({ response: 1 }) } });
  vm.runInContext(functionText(["loadSrbLoginPage"]), timeoutContext);
  await timeoutContext.loadSrbLoginPage({ ...loadWindow, loadURL: () => new Promise(() => {}) }, "https://e.srb.gos.pk/");
  assert.equal(stops, 1); assert.match(statuses.at(-1), /20 seconds/);
  let blankDialogs = 0;
  const blankContext = vm.createContext({
    setTimeout: (f) => { queueMicrotask(f); return 1; },
    launchState: { flow: "srb" }, srbPortalDriver: { isOfficialSrbUrl: driver.isOfficialSrbUrl },
    pushStatus: (_, msg) => statuses.push(msg),
    dialog: { showMessageBox: async () => { blankDialogs++; return { response: 1 }; } },
    loadSrbLoginPage: async () => { throw Error("unexpected retry"); },
  });
  vm.runInContext(functionText(["checkForBlankSrbPage"]), blankContext);
  const blankWindow = { isDestroyed: () => false, webContents: { getURL: () => "https://e.srb.gos.pk/", executeJavaScript: async () => true } };
  await blankContext.checkForBlankSrbPage(blankWindow, "https://e.srb.gos.pk/");
  assert.equal(blankDialogs, 1); assert.equal(blankWindow.taxRocketSrbLoadFailed, true);
  blankWindow.webContents.executeJavaScript = async () => false;
  await blankContext.checkForBlankSrbPage(blankWindow, "https://e.srb.gos.pk/");
  assert.equal(blankDialogs, 1, "a nonblank page must not show an error");
  console.log("verify-srb-status-loading: agent heartbeat -> server -> connect state; legacy, logout, probe failure, retry, timeout & empty page passed");
}
mainTest().catch((e) => { console.error(e); process.exitCode = 1; });
