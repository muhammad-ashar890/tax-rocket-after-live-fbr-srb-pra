/** Regression tests for SRB invoice labels and Section 73 display; synthetic data only. */
const assert = require("node:assert/strict");
const fs = require("fs");
const ts = require("typescript");
const Module = require("module");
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
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === "@/app/actions/sales-tax-srb") return {};
  return originalLoad.call(this, request, parent, isMain);
};
const { checkPurchase } = load("lib/sales-tax/srb/entries.ts");
const { checkSrbInvoices } = load("lib/sales-tax/srb/checks.ts");
const { section73RowStatuses } = load("lib/sales-tax/srb/section73-row-status.ts");
const { SrbEntryField } = load("components/tax/sales-tax/srb/srb-entry-field.tsx");
const { SrbEntriesStep } = load("components/tax/sales-tax/srb/srb-entries.tsx");

const dom = new JSDOM("<!doctype html><div id='root'></div>", { url: "https://example.test/" });
global.window = dom.window;
global.document = dom.window.document;
global.navigator = dom.window.navigator;
global.HTMLElement = dom.window.HTMLElement;
global.IS_REACT_ACT_ENVIRONMENT = true;
global.requestAnimationFrame = (cb) => setTimeout(cb, 0);
global.cancelAnimationFrame = clearTimeout;
const root = createRoot(document.getElementById("root"));
const render = (element) => act(() => root.render(element));
const click = (element) => { assert.ok(element, "button exists"); act(() => element.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }))); };
const byText = (selector, value) => [...document.querySelectorAll(selector)].find((el) => el.textContent.trim() === value);
const period = { year: 2026, month: 9 };
function purchase(id, value, tax, extra = {}) {
  const raw = { supplierNtn: "7654321-0", supplierName: "Supplier Co", supplierType: "REGISTERED", docType: "PI", docNo: id, docDate: "2026-09-05", kind: "SERVICES", cpc: "83131", rateId: "standard", valueExclTax: value, salesTax: tax, ...extra };
  const result = checkPurchase(raw, period, { id });
  assert.equal(result.ok, true, result.first);
  return result.entry;
}
function statusFor(rows) {
  const problems = checkSrbInvoices({ period, sales: [], purchases: rows }).problems;
  return { problems, statuses: section73RowStatuses(rows, problems) };
}
const single = purchase("P1", "50000", "7500");
let r = statusFor([single]);
assert.equal(r.statuses.get("P1"), "needs_reference");
const a = purchase("A", "26000", "3900");
const b = purchase("B", "26000", "3900");
const other = purchase("C", "10000", "1500", { supplierNtn: "2222222-2", supplierName: "Other" });
r = statusFor([a, b, other]);
assert.ok(r.problems.some((p) => p.code === "srb_section73_threshold"));
assert.equal(r.statuses.get("A"), "needs_reference");
assert.equal(r.statuses.get("B"), "needs_reference");
assert.equal(r.statuses.get("C"), "needs_reference");
const onTime = purchase("D", "50000", "7500", { paymentMode: "IBFT", paymentRefNo: "R1", paymentDate: "2026-09-15" });
const late = purchase("E", "50000", "7500", { paymentMode: "IBFT", paymentRefNo: "R2", paymentDate: "2027-05-01" });
r = statusFor([onTime, late]);
assert.equal(r.statuses.get("D"), "reference_recorded");
assert.equal(r.statuses.get("E"), "late_payment");
assert.ok(r.problems.some((p) => p.code === "srb_section73_late_payment"));
// A cumulative problem can be attached to a referenced first row; the second
// unreferenced row must still show the warning.
const refSmall = purchase("F", "26000", "3900", { paymentMode: "IBFT", paymentRefNo: "R3", paymentDate: "2026-09-15" });
r = statusFor([refSmall, b]);
assert.equal(r.statuses.get("F"), "reference_recorded");
assert.equal(r.statuses.get("B"), "needs_reference");

render(React.createElement(SrbEntryField, { label: "Document number", hint: "Hint", error: "Invalid", required: true }, React.createElement("input", { "aria-describedby": "existing" })));
let label = byText("label", "Document number*");
let control = document.querySelector("input");
assert.equal(label.control, control);
assert.equal(control.getAttribute("aria-invalid"), "true");
assert.equal(control.getAttribute("aria-required"), "true");
assert.match(control.getAttribute("aria-describedby"), /existing/);
assert.equal(document.getElementById(control.getAttribute("aria-describedby").split(" ")[1]).textContent.trim(), "Invalid");
render(React.createElement(SrbEntryField, { label: "Rate", hint: "Pick the service" }, React.createElement("select", null, React.createElement("option", null, "Choose"))));
label = byText("label", "Rate"); control = document.querySelector("select");
assert.equal(label.control, control);
assert.equal(document.getElementById(control.getAttribute("aria-describedby")).textContent, "Pick the service");

const noop = () => {};
function renderStep(kind, purchases = [], problems = []) {
  render(React.createElement(SrbEntriesStep, { key: kind, stepNumber: 5, filingId: "synthetic", kind, period, state: { sales: [], purchases, review: { problems } }, onState: noop, onError: noop, onDirtyChange: noop, nilConfirmed: false, onNilConfirmedChange: noop }));
}
renderStep("SALES");
click(byText("button", "Add a sale"));
for (const name of ["Document number*", "Document date*", "Service (CPC code)*", "Rate*"]) {
  label = byText("label", name);
  assert.ok(label && label.control, `sales ${name} has an associated control`);
}
renderStep("PURCHASES");
click(byText("button", "Add a purchase"));
for (const name of ["Document number*", "Supplier name*", "Payment mode", "Payment date", "Tax you withheld as withholding agent (Rs)"]) {
  label = byText("label", name);
  assert.ok(label && label.control, `purchases ${name} has an associated control`);
}
assert.equal(document.querySelectorAll("label label").length, 0);
const rows = [a, b, late]; r = statusFor(rows); renderStep("PURCHASES", rows, r.problems);
const trs = [...document.querySelectorAll("tbody tr")];
assert.match(trs[0].textContent, /Review payment evidence/);
assert.match(trs[1].textContent, /Review payment evidence/);
assert.match(trs[2].textContent, /recorded date after 180 days/);
assert.doesNotMatch(trs[2].textContent, /Payment reference recorded/);
act(() => root.unmount());
console.log("verify-srb-entry-ui: labels, hints/errors, payment review, references and late payments passed");
