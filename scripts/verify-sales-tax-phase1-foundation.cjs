/**
 * Phase 1 Foundation checks:
 *   - SalesTaxBankAccount / Statement / Transaction / InvoiceBankMatch schema
 *   - FbrConnection / LocalAgentJob / TaxAuditEvent optional Income-Tax linkage + Sales Tax linkage
 *   - Matching SQL migration exists and covers every new column/table
 *   - Sales Tax Bank & FBR Portal domain contracts + JOB_TYPES helpers
 */

const fs = require("fs");
const path = require("path");
const { load, projectRoot, createChecker } = require("./lib/sales-tax-test-kit.cjs");

const { check, finish } = createChecker("verify-sales-tax-phase1-foundation");
const read = (rel) => fs.readFileSync(path.join(projectRoot, rel), "utf8");

// 1. Pure domain contracts
const bankTypes = load("lib/sales-tax/bank-types.ts");
const fbrPortalTypes = load("lib/sales-tax/fbr-portal-types.ts");
const fbrDesktop = load("lib/tax/fbr-desktop.ts");

check(
  "Section 73 threshold is Rs 50,000 in paisa",
  [bankTypes.SECTION_73_THRESHOLD_RUPEES, bankTypes.SECTION_73_THRESHOLD_PAISA],
  [50_000, 5_000_000],
);
check(
  "Credit category CUSTOMER_SALES_RECEIPT is allowed only on CREDIT",
  [
    bankTypes.isCategoryAllowedForDirection("CUSTOMER_SALES_RECEIPT", "CREDIT"),
    bankTypes.isCategoryAllowedForDirection("CUSTOMER_SALES_RECEIPT", "DEBIT"),
  ],
  [true, false],
);
check(
  "Debit category FBR_SALES_TAX_PAYMENT is allowed only on DEBIT",
  [
    bankTypes.isCategoryAllowedForDirection("FBR_SALES_TAX_PAYMENT", "DEBIT"),
    bankTypes.isCategoryAllowedForDirection("FBR_SALES_TAX_PAYMENT", "CREDIT"),
  ],
  [true, false],
);
check(
  "INTERNAL_TRANSFER is allowed on both directions",
  [
    bankTypes.isCategoryAllowedForDirection("INTERNAL_TRANSFER", "CREDIT"),
    bankTypes.isCategoryAllowedForDirection("INTERNAL_TRANSFER", "DEBIT"),
  ],
  [true, true],
);

check(
  "JOB_TYPES includes Sales Tax dry-run & assisted-filing without dropping Income Tax",
  [
    fbrDesktop.JOB_TYPES.TAX_DRY_RUN,
    fbrDesktop.JOB_TYPES.TAX_ASSISTED_FILING,
    fbrDesktop.JOB_TYPES.SALES_TAX_DRY_RUN,
    fbrDesktop.JOB_TYPES.SALES_TAX_ASSISTED_FILING,
  ],
  [
    "tax_dry_run",
    "tax_assisted_filing",
    "sales_tax_dry_run",
    "sales_tax_assisted_filing",
  ],
);
check(
  "isSalesTaxJobType distinguishes Sales Tax vs Income Tax jobs",
  [
    fbrDesktop.isSalesTaxJobType("sales_tax_dry_run"),
    fbrDesktop.isSalesTaxJobType("sales_tax_assisted_filing"),
    fbrDesktop.isSalesTaxJobType("tax_dry_run"),
    fbrDesktop.isSalesTaxJobType("tax_assisted_filing"),
  ],
  [true, true, false, false],
);
check(
  "fbr-portal-types job types stay aligned with fbr-desktop",
  [
    fbrPortalTypes.SALES_TAX_JOB_TYPES.DRY_RUN,
    fbrPortalTypes.SALES_TAX_JOB_TYPES.ASSISTED_FILING,
  ],
  [
    fbrDesktop.JOB_TYPES.SALES_TAX_DRY_RUN,
    fbrDesktop.JOB_TYPES.SALES_TAX_ASSISTED_FILING,
  ],
);

// 2. Schema & migration checks
const schema = read("prisma/schema.prisma");
for (const model of [
  "SalesTaxBankAccount",
  "SalesTaxBankStatement",
  "SalesTaxBankTransaction",
  "SalesTaxInvoiceBankMatch",
]) {
  check(`schema declares model ${model}`, new RegExp(`model ${model} \\{`).test(schema), true);
}

const fbrConnBlock = /model FbrConnection \{[\s\S]*?\n\}/.exec(schema)?.[0] || "";
const localJobBlock = /model LocalAgentJob \{[\s\S]*?\n\}/.exec(schema)?.[0] || "";
const salesTaxFilingBlock = /model SalesTaxFiling \{[\s\S]*?\n\}/.exec(schema)?.[0] || "";

check(
  "FbrConnection allows optional filingDraftId and optional unique salesTaxFilingId",
  /filingDraftId\s+String\?\s+@unique/.test(fbrConnBlock) &&
    /salesTaxFilingId\s+String\?\s+@unique/.test(fbrConnBlock),
  true,
);
check(
  "LocalAgentJob allows optional filingDraftId and optional salesTaxFilingId + jobScope",
  /filingDraftId\s+String\?/.test(localJobBlock) &&
    /salesTaxFilingId\s+String\?/.test(localJobBlock) &&
    /jobScope\s+String\s+@default\("INCOME_TAX"\)/.test(localJobBlock),
  true,
);
check(
  "SalesTaxFiling records filedAt and fbrReferenceNo",
  /filedAt\s+DateTime\?/.test(salesTaxFilingBlock) &&
    /fbrReferenceNo\s+String\?/.test(salesTaxFilingBlock),
  true,
);

const migrationPath = "prisma/migrations/20261123000000_sales_tax_bank_and_fbr_connect/migration.sql";
check("Phase 1 SQL migration exists", fs.existsSync(path.join(projectRoot, migrationPath)), true);
const migrationSql = read(migrationPath);
for (const table of [
  "SalesTaxBankAccount",
  "SalesTaxBankStatement",
  "SalesTaxBankTransaction",
  "SalesTaxInvoiceBankMatch",
]) {
  check(`migration creates table ${table}`, migrationSql.includes(`CREATE TABLE "${table}"`), true);
}
check(
  "migration drops NOT NULL on FbrConnection.filingDraftId and LocalAgentJob.filingDraftId",
  migrationSql.includes('ALTER TABLE "FbrConnection" ALTER COLUMN "filingDraftId" DROP NOT NULL') &&
    migrationSql.includes('ALTER TABLE "LocalAgentJob" ALTER COLUMN "filingDraftId" DROP NOT NULL'),
  true,
);

// 3. Income Tax isolation preserved in Sales Tax core actions & wizard
const salesTaxActionsCode = read("app/actions/sales-tax.ts")
  .split("\n")
  .filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line))
  .join("\n");
check(
  "app/actions/sales-tax.ts remains isolated from Income Tax FilingDraft",
  /filingDraft|FilingDraft/.test(salesTaxActionsCode),
  false,
);

finish();
