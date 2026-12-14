#!/usr/bin/env node
/**
 * Bank Profit category cascade (lib/tax/bank-profit-category-cascade.ts).
 *
 * Reported 23-Nov-2026: unticking a Bank Profit category left its certificate
 * in the database with no slot to show it. The calculation then refused every
 * run with "Every Bank Profit certificate must be bound to its selected
 * category", and no screen could remove the certificate.
 */
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const assert = require("node:assert/strict");
const test = require("node:test");
const ts = require("typescript");

const root = path.join(__dirname, "..");
const originalResolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  if (request.startsWith("@/")) request = path.join(root, request.slice(2));
  return originalResolve.call(this, request, ...rest);
};
require.extensions[".ts"] = function (module, filename) {
  module._compile(
    ts.transpileModule(fs.readFileSync(filename, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
        esModuleInterop: true,
      },
    }).outputText,
    filename,
  );
};

const { dropUnselectedBankProfitCertificates } = require(
  path.join(root, "lib/tax/bank-profit-category-cascade.ts"),
);

/** A transaction client that records every write and hands back the given certificates. */
function fakeTx(certificates) {
  const writes = [];
  const record = (model, method) => async (arg) => {
    writes.push({ model, method, arg });
    return { count: 1 };
  };
  return {
    writes,
    tx: {
      document: {
        findMany: async (arg) => {
          writes.push({ model: "document", method: "findMany", arg });
          return certificates;
        },
        deleteMany: record("document", "deleteMany"),
      },
      ledgerEntry: { deleteMany: record("ledgerEntry", "deleteMany") },
      filingTaxCredit: { deleteMany: record("filingTaxCredit", "deleteMany") },
      filingIncomeRecord: { deleteMany: record("filingIncomeRecord", "deleteMany") },
      filingDraft: { update: record("filingDraft", "update") },
      filingPacket: { updateMany: record("filingPacket", "updateMany") },
      fbrConnection: { updateMany: record("fbrConnection", "updateMany") },
      localAgentJob: { updateMany: record("localAgentJob", "updateMany") },
    },
  };
}

const selection = (subcategory) => ({ source: "bank_profit", subcategory });
const deletedIds = (harness) =>
  harness.writes
    .filter((write) => write.model === "document" && write.method === "deleteMany")
    .flatMap((write) => write.arg.where.id.in);

test("unticking a category drops its certificate and everything the certificate fed", async () => {
  const harness = fakeTx([
    { id: "doc-deposit", bankProfitSubcategory: "bank-or-financial-institution-deposit" },
    { id: "doc-other", bankProfitSubcategory: "other-profit-on-debt" },
    { id: "doc-company", bankProfitSubcategory: "sukuk-company" },
  ]);
  const dropped = await dropUnselectedBankProfitCertificates(harness.tx, {
    draftId: "draft-1",
    userId: "user-1",
    selections: [
      selection("bank-or-financial-institution-deposit"),
      selection("other-profit-on-debt"),
    ],
  });

  assert.deepEqual(dropped, ["doc-company"]);
  assert.deepEqual(deletedIds(harness), ["doc-company"]);
  // The certificate's money cannot outlive it, and the calculation is stale.
  for (const model of ["ledgerEntry", "filingTaxCredit", "filingIncomeRecord"]) {
    assert.ok(
      harness.writes.some((write) => write.model === model),
      `${model} rows must be cleared first`,
    );
  }
  assert.ok(harness.writes.some((write) => write.model === "filingDraft" && write.method === "update"));
  assert.equal(
    harness.writes.find((write) => write.model === "filingDraft" && write.method === "update")
      .arg.data.taxCalculationStatus,
    "NOT_CALCULATED",
  );
});

test("a fully ticked category is never touched", async () => {
  const harness = fakeTx([
    { id: "doc-deposit", bankProfitSubcategory: "bank-or-financial-institution-deposit" },
    { id: "doc-sukuk", bankProfitSubcategory: "sukuk-individual-aop-above-1m" },
  ]);
  const dropped = await dropUnselectedBankProfitCertificates(harness.tx, {
    draftId: "draft-1",
    userId: "user-1",
    selections: [
      selection("bank-or-financial-institution-deposit"),
      selection("sukuk-individual-aop-above-1m"),
    ],
  });
  assert.deepEqual(dropped, []);
  assert.equal(deletedIds(harness).length, 0);
  assert.equal(
    harness.writes.some((write) => write.model === "filingDraft"),
    false,
    "nothing changed, so the calculation must not be invalidated",
  );
});

test("a legacy certificate without a category survives while one category is selected", async () => {
  const legacy = [{ id: "doc-legacy", bankProfitSubcategory: null }];
  const kept = fakeTx(legacy);
  assert.deepEqual(
    await dropUnselectedBankProfitCertificates(kept.tx, {
      draftId: "draft-1",
      userId: "user-1",
      selections: [selection("bank-or-financial-institution-deposit")],
    }),
    [],
  );

  const dropped = fakeTx(legacy);
  assert.deepEqual(
    await dropUnselectedBankProfitCertificates(dropped.tx, {
      draftId: "draft-1",
      userId: "user-1",
      selections: [selection("bank-or-financial-institution-deposit"), selection("other-profit-on-debt")],
    }),
    ["doc-legacy"],
    "an unbound certificate cannot be assigned to one of several categories",
  );
});

test("unticking every Bank Profit category clears every certificate", async () => {
  const harness = fakeTx([
    { id: "doc-deposit", bankProfitSubcategory: "bank-or-financial-institution-deposit" },
  ]);
  assert.deepEqual(
    await dropUnselectedBankProfitCertificates(harness.tx, {
      draftId: "draft-1",
      userId: "user-1",
      selections: [],
    }),
    ["doc-deposit"],
  );
});

test("the draft save runs the cascade before it stops on an empty selection", () => {
  const action = fs.readFileSync(path.join(root, "app/actions/filing.ts"), "utf8");
  const cascadeAt = action.indexOf("dropUnselectedBankProfitCertificates(tx, input)");
  const earlyReturnAt = action.indexOf("if (input.selections.length === 0) return;");
  assert.ok(cascadeAt > 0, "the draft save must call the cascade");
  assert.ok(earlyReturnAt > 0, "the empty selection guard must still exist");
  assert.ok(
    cascadeAt < earlyReturnAt,
    "the cascade must run before the empty selection guard, or unticking every category would leak certificates",
  );
  assert.match(action, /import \{ dropUnselectedBankProfitCertificates \} from "@\/lib\/tax\/bank-profit-category-cascade"/);
});
