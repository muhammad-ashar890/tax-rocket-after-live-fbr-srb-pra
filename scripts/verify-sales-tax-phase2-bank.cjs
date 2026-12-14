/**
 * Phase 2 checks: Sales Tax Bank Statement parsing, Gemini normalization,
 * Sales-Tax classification, internal transfer pair detection, direction guards,
 * and server action security/isolation.
 */

const fs = require("fs");
const path = require("path");
const XLSX = require("@e965/xlsx");
const { load, projectRoot, createChecker } = require("./lib/sales-tax-test-kit.cjs");

const { check, finish } = createChecker("verify-sales-tax-phase2-bank");
const read = (rel) => fs.readFileSync(path.join(projectRoot, rel), "utf8");

const extract = load("lib/sales-tax/bank-extract.ts");
const classify = load("lib/sales-tax/bank-classify.ts");

const PERIOD = { year: 2026, month: 8 };

// 1. Spreadsheet parser: Debit/Credit + IBAN header + Opening/Closing + DD/MM/YYYY
{
  const rows = [
    ["SCBL Business Current Account", "IBAN: PK36 SCBL 0000 0011 2345 6702"],
    ["Date", "Description", "Debit", "Credit", "Balance"],
    ["01/08/2026", "Opening Balance", "", "", "500,000.00"],
    ["05/08/2026", "IBFT FROM ALPHA TRADERS INV-101", "", "118,000.00", "618,000.00"],
    ["12/08/2026", "CHQ NO 445512 TO BETA SUPPLIES", "59,000.00", "", "559,000.00"],
    ["15/08/2026", "FBR E-PAYMENT PSID 20260815001122", "84,083.00", "", "474,917.00"],
    ["02/09/2026", "RAAST RECEIPT INV-102 SETTLEMENT", "", "236,000.00", "710,917.00"],
    ["02/09/2026", "Closing Balance", "", "", "710,917.00"],
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), "Statement");
  const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });

  const parsed = extract.parseSalesTaxBankSpreadsheet(buf, PERIOD);
  check("spreadsheet extracts 4 transactions (excluding opening/closing)", parsed.transactions.length, 4);
  check("spreadsheet extracts valid Pakistani IBAN from sheet header", parsed.iban, "PK36SCBL0000001123456702");
  check("spreadsheet reads opening and closing balance", [parsed.openingBalance, parsed.closingBalance], [500_000, 710_917]);
  check("Pakistani DD/MM/YYYY parses accurately", [parsed.transactions[0].date, parsed.transactions[3].date], ["2026-08-05", "2026-09-02"]);
  check("extracts PSID reference number automatically", parsed.transactions[2].referenceNo, "20260815001122");
  check("nearby early-next-month credit settlement triggers 0 warnings", parsed.warnings.length, 0);
}

// 2. CSV Amount + Type column + derived opening balance + out-of-window warning
{
  const csv = [
    "Transaction Date,Narration,Amount,Type,Running Balance",
    "10/01/2026,IBFT RECEIPT TEST,-5000,DR,95000",
    "11/01/2026,CUSTOMER PAYMENT INV-9,25000,CR,120000",
  ].join("\n");
  const parsed = extract.parseSalesTaxBankSpreadsheet(Buffer.from(csv, "utf8"), PERIOD);
  check("Amount + Type splits DR vs CR cleanly", [parsed.transactions[0].debit, parsed.transactions[1].credit], [5000, 25000]);
  check("derives opening balance from first row when no Opening Balance line exists", parsed.openingBalance, 100000);
  check("far out-of-window statement warns the user", parsed.warnings.length > 0, true);
}

// 3. Invalid spreadsheet throws clear error
{
  const badCsv = Buffer.from("ColA,ColB\n1,2\n", "utf8");
  let threw = false;
  try {
    extract.parseSalesTaxBankSpreadsheet(badCsv, PERIOD);
  } catch (err) {
    threw = /Date and Description/.test(err.message);
  }
  check("missing Date/Description columns throws plain error", threw, true);
}

// 4. Gemini JSON normalizer
{
  const raw = "```json\n" + JSON.stringify({
    bankName: "Standard Chartered",
    accountLabel: "SCB Current",
    iban: "PK36 SCBL 0000 0011 2345 6702",
    openingBalance: 100000,
    closingBalance: 218000,
    transactions: [
      { date: "2026-08-09", description: "Opening Balance", debit: null, credit: null, balance: 100000 },
      { date: "2026-08-10", description: "RAAST FROM ACME BUYER", debit: 0, credit: 118000, balance: 218000, counterpartyName: "Acme Buyer" },
    ],
  }) + "\n```";
  const norm = extract.normalizeSalesTaxBankExtraction(raw, PERIOD);
  check("Gemini normalizer strips markdown & boundary lines", norm.transactions.length, 1);
  check("Gemini normalizer cleans zero debit to null on credit row", [norm.transactions[0].debit, norm.transactions[0].credit], [null, 118000]);
  check("Gemini normalizer validates IBAN", norm.iban, "PK36SCBL0000001123456702");
}

// 5. Sales-Tax transaction classification + internal transfer pair matching
{
  const accounts = [
    { id: "acc1", bankName: "HBL", accountLabel: "HBL Ops", iban: "PK36HABB0000001123456702" },
    { id: "acc2", bankName: "Meezan", accountLabel: "Meezan Tax", iban: "PK36MEZN0000009988776655" },
  ];
  const rows = [
    { id: "t1", bankAccountId: "acc1", transactionDate: "2026-08-05", description: "IBFT FROM ALPHA TRADERS INV-101", debit: null, credit: 118000 },
    { id: "t2", bankAccountId: "acc1", transactionDate: "2026-08-07", description: "CHQ NO 445512 TO BETA SUPPLIES PVT LTD", debit: 59000, credit: null },
    { id: "t3", bankAccountId: "acc1", transactionDate: "2026-08-10", description: "FBR SALES TAX PAYMENT PSID 202608101122", debit: 84083, credit: null },
    { id: "t4", bankAccountId: "acc1", transactionDate: "2026-08-11", description: "PSW CUSTOMS DUTY GD-9988", debit: 45000, credit: null },
    { id: "t5", bankAccountId: "acc1", transactionDate: "2026-08-12", description: "K-ELECTRIC BILL PAYMENT", debit: 22000, credit: null },
    { id: "t6", bankAccountId: "acc1", transactionDate: "2026-08-13", description: "SMS ALERT CHARGES", debit: 500, credit: null },
    { id: "t7", bankAccountId: "acc1", transactionDate: "2026-08-14", description: "EXPORT PROCEEDS PRC 9921", debit: null, credit: 400000 },
    { id: "t8", bankAccountId: "acc1", transactionDate: "2026-08-15", description: "FUND TRANSFER TO MEEZAN", debit: 150000, credit: null },
    { id: "t9", bankAccountId: "acc2", transactionDate: "2026-08-16", description: "FUND TRANSFER RECEIVED", debit: null, credit: 150000 },
  ];
  const map = classify.classifySalesTaxBankBatch(rows, accounts);
  check("t1 classified as CUSTOMER_SALES_RECEIPT", map.get("t1").category, "CUSTOMER_SALES_RECEIPT");
  check("t2 classified as SUPPLIER_PURCHASE_PAYMENT", map.get("t2").category, "SUPPLIER_PURCHASE_PAYMENT");
  check("t3 classified as FBR_SALES_TAX_PAYMENT", map.get("t3").category, "FBR_SALES_TAX_PAYMENT");
  check("t4 classified as IMPORT_CUSTOMS_DUTY", map.get("t4").category, "IMPORT_CUSTOMS_DUTY");
  check("t5 classified as OPERATING_OR_UTILITY_EXPENSE", map.get("t5").category, "OPERATING_OR_UTILITY_EXPENSE");
  check("t6 classified as BANK_CHARGES", map.get("t6").category, "BANK_CHARGES");
  check("t7 classified as EXPORT_PROCEEDS", map.get("t7").category, "EXPORT_PROCEEDS");
  check("t8 & t9 paired automatically as INTERNAL_TRANSFER", [map.get("t8").category, map.get("t9").category], ["INTERNAL_TRANSFER", "INTERNAL_TRANSFER"]);
}

// 6. Gemini classification direction guard
{
  const dirMap = new Map([
    ["credit_row", "CREDIT"],
    ["debit_row", "DEBIT"],
  ]);
  const aiRes = classify.parseGeminiSalesTaxClassifications(
    JSON.stringify([
      { transactionId: "credit_row", category: "FBR_SALES_TAX_PAYMENT", confidence: 0.99, reason: "bad direction" },
      { transactionId: "debit_row", category: "SUPPLIER_PURCHASE_PAYMENT", confidence: 0.85, reason: "supplier paid" },
    ]),
    dirMap,
  );
  check("Gemini parser rejects wrong-direction category on credit row", aiRes.has("credit_row"), false);
  check("Gemini parser accepts valid-direction category on debit row", aiRes.get("debit_row")?.category, "SUPPLIER_PURCHASE_PAYMENT");
}

// 7. Server action safety & Income Tax isolation
{
  const bankActionSrc = read("app/actions/sales-tax-bank.ts")
    .split("\n")
    .filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l))
    .join("\n");
  check("sales-tax-bank action checks session via @/lib/auth", bankActionSrc.includes("getServerSession") && bankActionSrc.includes("@/lib/auth"), true);
  check("sales-tax-bank action verifies file signatures", bankActionSrc.includes("hasValidStatementSignature"), true);
  check("sales-tax-bank action never references FilingDraft", /filingDraft|FilingDraft/.test(bankActionSrc), false);
}

finish();
