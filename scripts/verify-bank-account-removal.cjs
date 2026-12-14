#!/usr/bin/env node
"use strict";
/**
 * Removing a bank account in the wizard must take its own draft uploads with it.
 *
 * Before this fix the user was stranded between two steps: the Bank accounts
 * step refused to drop an account while documents/statements still pointed at
 * it ("Remove linked documents or statements before removing: …"), but those
 * upload slots only exist for an account that is still in the list.
 *
 * Pinned here:
 *   1. A removable account drags its documents, statements, bank transactions
 *      and ledger entries with it, in dependency order, inside one transaction.
 *   2. Its uploaded files are unlinked only after the transaction commits.
 *   3. A completed filing (APPROVED_FOR_FILING / FILED) still refuses, and
 *      deletes nothing — client-approved filings are never rewritten.
 *   4. Saving without removing anything deletes nothing.
 */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const test = require("node:test");
const ts = require("typescript");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const originalResolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  if (request.startsWith("@/")) request = path.join(root, request.slice(2));
  return originalResolve.call(this, request, ...rest);
};
require.extensions[".ts"] = function (module, filename) {
  module._compile(
    ts.transpileModule(fs.readFileSync(filename, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    }).outputText,
    filename,
  );
};

/** Minimal in-memory table that understands the filters this action uses. */
function makeTable(rows, calls, related = {}) {
  const matchesEntry = (row, key, value) => {
    if (value && typeof value === "object" && Array.isArray(value.in)) {
      return value.in.includes(row[key]);
    }
    // Relation filter such as { documents: { some: {} } }.
    if (value && typeof value === "object" && value.some !== undefined) {
      const children = related[key] ? related[key](row) : [];
      return children.length > 0;
    }
    return row[key] === value;
  };
  // `OR` is one clause of the filter, never a replacement for the plain keys.
  const matches = (row, where) => {
    if (!where) return true;
    const { OR, ...rest } = where;
    const restMatches = Object.entries(rest).every(([key, value]) => matchesEntry(row, key, value));
    const orMatches = Array.isArray(OR) ? OR.some((clause) => matches(row, clause)) : true;
    return restMatches && orMatches;
  };
  return {
    rows,
    async findMany({ where } = {}) {
      calls.push(["findMany", where]);
      return rows.filter((row) => matches(row, where));
    },
    async deleteMany({ where } = {}) {
      calls.push(["deleteMany", where]);
      const keep = rows.filter((row) => !matches(row, where));
      const removed = rows.length - keep.length;
      rows.length = 0;
      rows.push(...keep);
      return { count: removed };
    },
    async update({ where, data }) {
      const row = rows.find((candidate) => candidate.id === where.id);
      Object.assign(row, data);
      return row;
    },
    async upsert({ where, update, create }) {
      const label = where.filingDraftId_accountLabel?.accountLabel;
      const existing = rows.find((row) => row.accountLabel === label);
      if (existing) return Object.assign(existing, update ?? {});
      const created = { id: `ba-${rows.length + 1}`, ...create };
      rows.push(created);
      return created;
    },
  };
}

function harness({ status = "IN_PROGRESS" } = {}) {
  const calls = [];
  const store = {
    bankAccount: [
      { id: "acc-1", filingDraftId: "d1", userId: "u1", bankName: "HBL", accountLabel: "Account 1", iban: "PK35HABB0018067900476803", currency: "PKR" },
      { id: "acc-2", filingDraftId: "d1", userId: "u1", bankName: "SCB", accountLabel: "Account 2", iban: "PK36SCBL0000001123456702", currency: "PKR" },
    ],
    document: [
      { id: "doc-1", bankAccountId: "acc-2", fileUrl: "stored-cert.pdf" },
      { id: "doc-2", bankAccountId: "acc-2", fileUrl: "stored-iban.png" },
      { id: "doc-3", bankAccountId: "acc-1", fileUrl: "keep-me.pdf" },
    ],
    bankStatement: [
      { id: "st-1", bankAccountId: "acc-2" },
      { id: "st-2", bankAccountId: "acc-1" },
    ],
    bankTransaction: [
      { id: "tx-1", bankAccountId: "acc-2", bankStatementId: "st-1" },
      { id: "tx-2", bankAccountId: null, bankStatementId: "st-1" },
      { id: "tx-3", bankAccountId: "acc-1", bankStatementId: "st-2" },
    ],
    ledgerEntry: [
      { id: "le-1", bankAccountId: "acc-2" },
      { id: "le-2", bankAccountId: "acc-1" },
    ],
  };
  const relationOf = (row, key) => {
    switch (key) {
      case "documents": return store.document.filter((child) => child.bankAccountId === row.id);
      case "statements": return store.bankStatement.filter((child) => child.bankAccountId === row.id);
      case "transactions": return store.bankTransaction.filter((child) => child.bankAccountId === row.id);
      case "ledgerEntries": return store.ledgerEntry.filter((child) => child.bankAccountId === row.id);
      default: return [];
    }
  };
  const tables = {};
  for (const [name, rows] of Object.entries(store)) {
    tables[name] = makeTable(rows, calls, name === "bankAccount"
      ? {
          documents: (row) => relationOf(row, "documents"),
          statements: (row) => relationOf(row, "statements"),
          transactions: (row) => relationOf(row, "transactions"),
          ledgerEntries: (row) => relationOf(row, "ledgerEntries"),
        }
      : {});
  }
  const prismaStub = {
    user: { findUnique: async () => ({ id: "u1" }) },
    filingDraft: { findFirst: async () => ({ id: "d1", userId: "u1", status }) },
    bankAccount: tables.bankAccount,
    document: tables.document,
    bankStatement: tables.bankStatement,
    bankTransaction: tables.bankTransaction,
    ledgerEntry: tables.ledgerEntry,
    $transaction: async (fn) => fn(prismaStub),
  };

  const unlinked = [];
  const cache = new Map();
  const load = (rel, mocks = {}, parent = root) => {
    if (Object.hasOwn(mocks, rel)) return mocks[rel];
    const abs = rel.startsWith("@/")
      ? path.join(root, rel.slice(2))
      : rel.startsWith(".")
        ? path.resolve(parent, rel)
        : null;
    if (!abs) return require(rel);
    const file = fs.existsSync(abs) && fs.statSync(abs).isFile() ? abs : `${abs}.ts`;
    if (cache.has(file)) return cache.get(file).exports;
    const mod = { exports: {} };
    cache.set(file, mod);
    vm.runInContext(
      ts.transpileModule(fs.readFileSync(file, "utf8"), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
      }).outputText,
      vm.createContext({
        console,
        process,
        Buffer,
        URL,
        exports: mod.exports,
        module: mod,
        require: (child) => load(child, mocks, path.dirname(file)),
      }),
      { filename: file },
    );
    return mod.exports;
  };

  const action = load("@/app/actions/bank-accounts.ts", {
    "next-auth/next": { getServerSession: async () => ({ user: { email: "t@example.com" } }) },
    "@/lib/auth": { authOptions: {} },
    "@/lib/prisma": { prisma: prismaStub },
    "fs/promises": { unlink: async (target) => unlinked.push(path.basename(target)) },
  });

  return { action, store, calls, unlinked, tables };
}

/** The action runs in its own vm realm, so arrays need normalising before compare. */
const plain = (value) => JSON.parse(JSON.stringify(value ?? null));

const keepFirst = [
  { id: "acc-1", bankName: "HBL", accountLabel: "Account 1" },
];

test("removing an account deletes its documents, statements, transactions and ledger entries", async () => {
  const { action, store, calls, unlinked } = harness();
  const result = await action.saveBankAccountsAction("d1", keepFirst);
  assert.equal(result.success, true, result.error);

  assert.deepEqual(store.bankAccount.map((a) => a.id), ["acc-1"]);
  assert.deepEqual(store.document.map((d) => d.id), ["doc-3"]);
  assert.deepEqual(store.bankStatement.map((s) => s.id), ["st-2"]);
  assert.deepEqual(store.bankTransaction.map((t) => t.id), ["tx-3"]);
  assert.deepEqual(store.ledgerEntry.map((e) => e.id), ["le-2"]);

  const order = calls
    .filter(([kind]) => kind === "deleteMany")
    .map(([, where]) => (where.id ? "bankAccount" : where.OR ? "bankTransaction" : where.bankAccountId ? "byAccount" : "other"));
  assert.deepEqual(order, ["bankTransaction", "byAccount", "byAccount", "byAccount", "bankAccount"]);

  assert.deepEqual(plain(result.removed), [
    { bankName: "SCB", accountLabel: "Account 2", documents: 2, statements: 1, transactions: 2, ledgerEntries: 1 },
  ]);
  assert.deepEqual(unlinked.sort(), ["stored-cert.pdf", "stored-iban.png"]);
});

test("a completed filing still refuses and deletes nothing", async () => {
  for (const status of ["APPROVED_FOR_FILING", "FILED"]) {
    const { action, store, calls, unlinked } = harness({ status });
    const snapshot = () => ({
      accounts: store.bankAccount.map((row) => row.id),
      documents: store.document.map((row) => row.id),
      statements: store.bankStatement.map((row) => row.id),
      transactions: store.bankTransaction.map((row) => row.id),
      ledgerEntries: store.ledgerEntry.map((row) => row.id),
    });
    const before = snapshot();
    const result = await action.saveBankAccountsAction("d1", keepFirst);
    assert.equal(result.success, false);
    assert.match(result.error, /Remove linked documents or statements before removing: SCB — Account 2/);
    assert.equal(calls.some(([kind]) => kind === "deleteMany"), false);
    assert.equal(unlinked.length, 0);
    assert.deepEqual(snapshot(), before);
  }
});

test("saving the same account list removes nothing and unlinks nothing", async () => {
  const { action, store, calls, unlinked } = harness();
  const result = await action.saveBankAccountsAction("d1", [
    { id: "acc-1", bankName: "HBL", accountLabel: "Account 1" },
    { id: "acc-2", bankName: "SCB", accountLabel: "Account 2" },
  ]);
  assert.equal(result.success, true, result.error);
  assert.equal(store.bankAccount.length, 2);
  assert.equal(store.document.length, 3);
  assert.equal(calls.some(([kind]) => kind === "deleteMany"), false);
  assert.equal(unlinked.length, 0);
  assert.deepEqual(plain(result.removed), []);
});
