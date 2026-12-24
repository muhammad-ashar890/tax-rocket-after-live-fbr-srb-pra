const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
const { randomBytes } = require("node:crypto");

const root = path.resolve(__dirname, "..");

function loadTypeScriptModule(relativePath) {
  const filename = path.join(root, relativePath);
  const source = fs.readFileSync(filename, "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  }).outputText;
  const loaded = new Module(filename, module);
  loaded.filename = filename;
  loaded.paths = Module._nodeModulePaths(path.dirname(filename));
  loaded._compile(compiled, filename);
  return loaded.exports;
}

const rollout = loadTypeScriptModule("lib/sales-tax/pra/rollout.ts");
assert.equal(rollout.PRA_PREPARATION_WORKSPACE_ENABLED, true);
assert.equal(Object.hasOwn(rollout, 'PRA_TAX_RULES_ENABLED'), false);
assert.equal(Object.hasOwn(rollout, 'PRA_RETURN_CALCULATION_ENABLED'), false);
assert.equal("PRA_PORTAL_SUBMISSION_ENABLED" in rollout, false);
assert.equal(rollout.PRA_PAYMENT_ENABLED, false);

const bankCsv = loadTypeScriptModule("lib/sales-tax/pra/local-bank-csv.ts");
const parsedCsv = bankCsv.parseLocalPraBankCsv(
  '\uFEFFStatement,generated\nTransaction Date,Narration,Debit,Deposit\n' +
    '2026-11-30,"Client, payment",,"Rs 12,500.00"\n' +
    '2026-11-29,"Supplier ""A""",4500,\n' +
    ',"Bank narration",100,\n',
);
assert.equal(parsedCsv.ok, true);
assert.equal(parsedCsv.rows.length, 3);
assert.equal(parsedCsv.rows[0].description, "Client, payment");
assert.equal(parsedCsv.rows[0].credit, "Rs 12,500.00");
assert.equal(parsedCsv.rows[1].description, 'Supplier "A"');
assert.equal(parsedCsv.rows[0].category, "UNREVIEWED");
assert.ok(parsedCsv.warnings.some((warning) => warning.includes("no date")));

const praExtract = loadTypeScriptModule("lib/sales-tax/pra/evidence-extract.ts");
const extracted = praExtract.parsePraEvidenceExtraction(JSON.stringify({
  documentType: "sales_invoice",
  fields: [
    { key: "invoice_number", value: "INV-2026-04", confidence: 0.96, reason: "Printed beside Invoice No." },
    { key: "amount_before_tax", value: "100000", confidence: 0.81, reason: "Printed subtotal" },
    { key: "invented_tax_rate", value: "16%", confidence: 1, reason: "Guess" },
    { key: "invoice_number", value: "different", confidence: 0.9, reason: "Duplicate key ignored" },
  ],
}));
assert.equal(extracted.documentType, "sales_invoice");
assert.deepEqual(extracted.fields.map((field) => field.key), ["invoice_number", "amount_before_tax"]);
assert.equal(extracted.fields[0].confidence, 0.96);
assert.match(extracted.notice, /No tax treatment/);
assert.equal(praExtract.parsePraEvidenceExtraction("not-json"), null);

const malformed = bankCsv.parseLocalPraBankCsv(
  'Date,Description,Debit,Credit\n2026-11-30,"unclosed,10,\n',
);
assert.equal(malformed.ok, false);
assert.match(malformed.error, /unclosed quotation mark/i);

const missingColumns = bankCsv.parseLocalPraBankCsv(
  "Date,Description,Amount\n2026-11-30,Payment,100\n",
);
assert.equal(missingColumns.ok, false);
assert.match(missingColumns.error, /Debit or Credit/i);

const crypto = loadTypeScriptModule("lib/sales-tax/pra/evidence-crypto.ts");
const binding = {
  id: "evidence-test",
  userId: "user-test",
  draftId: "draft-test",
  category: "OTHER",
  fileName: "receipt.pdf",
  mimeType: "application/pdf",
  sizeBytes: Buffer.byteLength("private evidence bytes"),
};
const key = randomBytes(32);
const plain = Buffer.from("private evidence bytes");
const encrypted = crypto.encryptPraEvidence(plain, binding, key, 1);
assert.notDeepEqual(encrypted, plain);
assert.equal(crypto.decryptPraEvidence(encrypted, binding, key, 1).toString(), plain.toString());
assert.throws(() => crypto.decryptPraEvidence(encrypted, { ...binding, draftId: "other-draft" }, key, 1));
const tampered = Buffer.from(encrypted);
tampered[tampered.length - 1] ^= 1;
assert.throws(() => crypto.decryptPraEvidence(tampered, binding, key, 1));

const profile = fs.readFileSync(path.join(root, "lib/sales-tax/profile.ts"), "utf8");
assert.match(
  profile,
  /code:\s*"PRA",\s*name:\s*"PRA \(Punjab\)",\s*scope:\s*"Sales tax on services",\s*enabled:\s*true/s,
  "PRA authority selection must stay open with no rollout flag behind it",
);
assert.ok(
  !profile.includes("PRA_MONTHLY_RETURN_ENABLED"),
  "profile must not read a removed PRA rollout flag",
);

assert.equal(rollout.PRA_MONTHLY_RETURN_ENABLED, undefined);
assert.equal(rollout.PRA_PREPARATION_WORKSPACE_ENABLED, true);

const page = fs.readFileSync(path.join(root, "app/tax/sales-tax/pra/page.tsx"), "utf8");
assert.match(page, /getServerSession/);
assert.match(page, /redirect\("\/login"\)/);
assert.match(page, /PRA_PREPARATION_WORKSPACE_ENABLED/);

const workspace = fs.readFileSync(
  path.join(root, "components/tax/sales-tax/pra/pra-preparation-workspace.tsx"),
  "utf8",
);
assert.match(workspace, /sales-tax-pra-preparation/);
assert.doesNotMatch(workspace, /sales-tax-srb|sales-tax-fbr|tax-calculation/);
assert.match(workspace, /linkPraEvidenceToBankRowAction/);
assert.match(workspace, /not a PRA return/i);
assert.match(workspace, /Extract visible fields/);
assert.match(workspace, /sent to Google Gemini/);
assert.match(workspace, /https:\/\/e\.pra\.punjab\.gov\.pk\/Home\.aspx/);
assert.match(workspace, /https:\/\/e\.pra\.punjab\.gov\.pk\/templates\/PRA_Iris_User_Manual_Version4\.pdf/);
assert.match(workspace, /https:\/\/e\.pra\.punjab\.gov\.pk\/templates\/POS_COMPONENT_and_eIMS_User_Manual\.pdf/);
assert.match(workspace, /opens the portal only; it does not connect an account, fill fields, submit a return or make a payment/i);
assert.match(workspace, /do not confirm current tax rates, eligibility thresholds or legal obligations/i);
assert.doesNotMatch(workspace, /fetch\s*\(/, "PRA workbench files are handled by authenticated server actions only");

const actions = fs.readFileSync(path.join(root, "app/actions/sales-tax-pra-preparation.ts"), "utf8");
assert.match(actions, /^"use server";/);
assert.match(actions, /getServerSession\(authOptions\)/);
assert.match(actions, /where:\s*\{\s*id:\s*draftId,\s*userId/s);
assert.match(actions, /PRA_PREPARATION_EVIDENCE_ADDED/);
assert.match(actions, /export async function extractPraEvidenceFieldsAction/);
assert.match(actions, /decryptPraEvidence\(row\.content/);
assert.match(actions, /parsePraEvidenceExtraction/);
// A nullable filing ID is now used to protect linked draft identity; the
// preparation actions must still not run a filing engine or tax calculation.
assert.doesNotMatch(actions, /(?:prisma|tx)\.salesTaxFiling\b|computeReturn|taxCalculation/);
assert.match(actions, /LINKED_IDENTITY/);

const evidenceRoute = fs.readFileSync(
  path.join(root, "app/api/pra-preparation/evidence/[id]/route.ts"),
  "utf8",
);
assert.match(evidenceRoute, /draft:\s*\{\s*userId:\s*user\.id\s*\}/);
assert.match(evidenceRoute, /private, no-store/);
assert.match(evidenceRoute, /application\/octet-stream/);

const schema = fs.readFileSync(path.join(root, "prisma/schema.prisma"), "utf8");
for (const model of [
  "PraPreparationDraft",
  "PraPreparationBankStatement",
  "PraPreparationBankTransaction",
  "PraPreparationEvidence",
  "PraPreparationEvidenceLink",
]) {
  assert.match(schema, new RegExp(`model ${model} \\{`));
}
const migration = fs.readFileSync(
  path.join(root, "prisma/migrations/20261204130000_pra_preparation_workbench/migration.sql"),
  "utf8",
);
assert.match(migration, /octet_length\("content"\) = "sizeBytes" \+ 29/);
assert.match(migration, /PRA_PREPARATION_BANK_ROW_REVIEWED|PraPreparationBankTransaction/);

console.log("PRA preparation checks passed (owner-scoped persistence; encrypted evidence; no tax rules or filing).");
