const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");

const sourcePath = "lib/sales-tax/srb/invoice-extract.ts";
const source = fs.readFileSync(sourcePath, "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const compiledModule = { exports: {} };
vm.runInNewContext(compiled, { module: compiledModule, exports: compiledModule.exports, require, Date, JSON, Number, String, RegExp });
const { buildSrbInvoiceExtractionPrompt, parseSrbInvoiceExtraction } = compiledModule.exports;

const fixture = {
  docType: { value: "SI", confidence: 0.98, reason: "Printed sales invoice heading" },
  docNo: { value: "SRB/INV-2026-07", confidence: 0.92, reason: "Invoice number field" },
  docDate: { value: "2026-11-03", confidence: 0.95, reason: "Printed date" },
  counterpartyName: { value: "Example Customer", confidence: 0.9, reason: "Buyer block" },
  counterpartyRegistrationNo: { value: "1234567-8", confidence: 0.8, reason: "Printed registration number" },
  valueExclTax: { value: "1000.00", confidence: 0.9, reason: "Taxable value" },
  salesTax: { value: "150.00", confidence: 0.9, reason: "Sales tax line" },
  taxWithheld: { value: null, confidence: null, reason: "Not shown" },
};
const parsed = parseSrbInvoiceExtraction(JSON.stringify(fixture), "SALES");
assert.equal(parsed.fields.docNo, "SRB/INV-2026-07");
assert.equal(parsed.fields.docDate, "2026-11-03");
assert.equal(parsed.fields.valueExclTax, "1000.00");
assert.equal(parsed.fields.taxWithheld, null);
assert.equal(parsed.confidence.docType, 0.98);
assert.equal(parsed.reasons.salesTax, "Sales tax line");

assert.equal(parseSrbInvoiceExtraction("not json", "SALES"), null);
assert.equal(parseSrbInvoiceExtraction("[]", "SALES"), null);
assert.equal(parseSrbInvoiceExtraction("x".repeat(12_001), "SALES"), null);
const invalid = parseSrbInvoiceExtraction(JSON.stringify({
  ...fixture,
  docType: { value: "PI", confidence: 2, reason: "wrong document kind" },
  docDate: { value: "2026-02-30", confidence: 0.99, reason: "invalid date" },
  salesTax: { value: "1,500.00", confidence: 0.99, reason: "comma formatting" },
  counterpartyRegistrationNo: { value: "123<inject>", confidence: 0.5, reason: "unsafe" },
}), "SALES");
assert.equal(invalid.fields.docType, null);
assert.equal(invalid.confidence.docType, null);
assert.equal(invalid.fields.docDate, null);
assert.equal(invalid.fields.salesTax, null);
assert.equal(invalid.fields.counterpartyRegistrationNo, null);

const purchasePrompt = buildSrbInvoiceExtractionPrompt("PURCHASES");
assert.match(purchasePrompt, /Allowed docType values.*PI, CN, DN/);
assert.match(purchasePrompt, /Do not infer a CPC code, service category, tax rate, tax treatment/);

const ui = fs.readFileSync("components/tax/sales-tax/srb/srb-invoice-extractor.tsx", "utf8");
const entries = fs.readFileSync("components/tax/sales-tax/srb/srb-entries.tsx", "utf8");
const action = fs.readFileSync("app/actions/sales-tax-srb.ts", "utf8");
assert.match(ui, /sent to Google Gemini, an external AI service/);
assert.match(ui, /nothing is saved until you review and save this form/);
assert.match(entries, /<SrbInvoiceExtractor filingId=\{filingId\} kind=\{kind\} onExtract=\{applyInvoiceExtraction\}/);
assert.match(entries, /setRaw\(\(current\) => \(\{ \.\.\.current, \.\.\.patch \}\)\)/);
assert.match(action, /consumeRateLimit\(`srb-invoice-extract:\$\{userId\}`, 8, 10 \* 60 \* 1000\)/);
assert.match(action, /file contents do not match a supported PDF, JPG or PNG invoice/i);
assert.match(action, /status: STATUS_DRAFT/);
assert.match(action, /maxOutputTokens: 1024/);
assert.match(action, /responseMimeType: "application\/json"/);

console.log("SRB invoice extraction parser, safety checks and review-only wiring passed.");
