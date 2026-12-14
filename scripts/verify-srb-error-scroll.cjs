/* JSDOM UI regression: focus and scroll first invalid invoice field. No real browser. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const ts = require("typescript");
const { JSDOM } = require("jsdom");
const React = require("react");
const { act } = React;
const { createRoot } = require("react-dom/client");
const { load } = require("./lib/sales-tax-test-kit.cjs");
require.extensions[".tsx"] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText, filename);
const oldLoad = Module._load;
Module._load = function(request, parent, isMain) {
  if (request === "@/app/actions/sales-tax-srb") return {};
  if (request === "@/app/actions/sales-tax-srb-bank") return { getSrbBankIntelligenceAction: async () => ({success: true, statements: []}) };
  return oldLoad.call(this, request, parent, isMain);
};
const { SrbEntriesStep } = load("components/tax/sales-tax/srb/srb-entries.tsx");
const dom = new JSDOM("<!doctype html><div id='root'></div>", { url: "https://example.test" });
global.window = dom.window; global.document = dom.window.document; global.navigator = dom.window.navigator; global.HTMLElement = dom.window.HTMLElement; global.IS_REACT_ACT_ENVIRONMENT = true;
global.requestAnimationFrame = (fn) => setTimeout(fn, 0); global.cancelAnimationFrame = clearTimeout;
dom.window.HTMLElement.prototype.attachEvent = function() {}; dom.window.HTMLElement.prototype.detachEvent = function() {};
const scrolled = []; dom.window.HTMLElement.prototype.scrollIntoView = function() { scrolled.push(this); };
const root = createRoot(document.getElementById("root"));
const noop = () => {};
const props = { stepNumber: 5, filingId: "synthetic", kind: "SALES", period: {year: 2026, month: 9}, state: { sales: [], purchases: [], review: { problems: [] } }, onState: noop, onError: noop, onDirtyChange: noop, nilConfirmed: false, onNilConfirmedChange: noop };
const button = text => [...document.querySelectorAll("button")].find(b => b.textContent.trim() === text);
async function click(el) { assert.ok(el); await act(async () => { el.dispatchEvent(new dom.window.MouseEvent("click", {bubbles:true})); }); await act(async () => { await new Promise(r => setTimeout(r, 20)); }); }
(async () => {
  await act(async () => root.render(React.createElement(SrbEntriesStep, props)));
  await click(button("Add a sale"));
  await click(button("Save sale"));
  const first = document.querySelector('[data-srb-entry-form] [aria-invalid="true"]');
  assert.ok(first, "required validation marks invalid control");
  assert.equal(document.activeElement, first, "first invalid control receives focus");
  assert.equal(scrolled.at(-1), first, "first invalid control is scrolled into view");
  await click(button("Save sale"));
  assert.equal(scrolled.at(-1), first, "repeat errors scroll again");
  await act(async () => root.unmount());
  console.log("SRB error focus/scroll JSDOM checks passed.");
})().catch(e => { console.error(e); process.exitCode = 1; });
