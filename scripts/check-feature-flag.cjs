// Sanity check for lib/feature-flags.ts decision logic (transpiled, env-driven).
const ts = require("typescript");
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const src = fs.readFileSync(path.join(root, "lib/feature-flags.ts"), "utf8");
const js = ts.transpileModule(src, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;

function run(processValue) {
  const m = { exports: {} };
  const fn = new Function("module", "exports", "process", js);
  fn(m, m.exports, processValue);
  return m.exports.SALES_TAX_ENABLED;
}

const cases = [
  ["production default (live deploy) -> hidden", { env: { NODE_ENV: "production" } }, false],
  ["production + NEXT_PUBLIC=true -> shown", { env: { NODE_ENV: "production", NEXT_PUBLIC_TAXROCKET_SALES_TAX_ENABLED: "true" } }, true],
  ["production + NEXT_PUBLIC=false -> hidden", { env: { NODE_ENV: "production", NEXT_PUBLIC_TAXROCKET_SALES_TAX_ENABLED: "false" } }, false],
  ["development default -> shown (dev workflow)", { env: { NODE_ENV: "development" } }, true],
  ["development + explicit false -> hidden (preview)", { env: { NODE_ENV: "development", NEXT_PUBLIC_TAXROCKET_SALES_TAX_ENABLED: "false" } }, false],
  ["no NODE_ENV (verification suites) -> shown", { env: {} }, true],
  ["no process at all -> hidden (fail closed)", undefined, false],
];

let ok = true;
for (const [name, proc, want] of cases) {
  let got;
  try {
    got = run(proc);
  } catch (e) {
    got = "THREW: " + e.message;
  }
  const pass = got === want;
  if (!pass) ok = false;
  console.log(`${pass ? "PASS" : "FAIL"}  ${name} -> ${got}`);
}
process.exit(ok ? 0 : 1);
