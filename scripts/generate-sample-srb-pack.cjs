#!/usr/bin/env node
/**
 * Generates deterministic synthetic SRB (FORM SST-03) sample testing files in
 * `sample-srb-pack/` covering August 2026 & September 2026 across all 5 SRB phases:
 *   - 00-START-HERE-SRB-TEST-GUIDE.md
 *   - 01-srb-annex-c-sales-aug-2026.{csv,xlsx}
 *   - 02-srb-annex-a-purchases-aug-2026.{csv,xlsx}
 *   - 03-srb-annex-c-sales-sep-2026.{csv,xlsx}
 *   - 04-srb-annex-a-purchases-sep-2026.{csv,xlsx}
 *   - 05-meezan-bank-srb-sep-2026.{csv,xlsx}
 */

const fs = require("fs");
const path = require("path");
const ExcelJS = require("exceljs");

const outDir = path.join(__dirname, "..", "sample-srb-pack");
fs.mkdirSync(outDir, { recursive: true });

function csvEscape(val) {
  const s = String(val ?? "");
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

async function writeTablePair(baseName, sheetName, headers, rows) {
  const csvLines = [
    headers.map(csvEscape).join(","),
    ...rows.map((r) => r.map(csvEscape).join(",")),
  ];
  fs.writeFileSync(path.join(outDir, `${baseName}.csv`), `\uFEFF${csvLines.join("\r\n")}\r\n`, "utf8");

  const wb = new ExcelJS.Workbook();
  wb.creator = "SRB Sample Test Generator";
  const ws = wb.addWorksheet(sheetName);
  ws.addRow(headers);
  const hdr = ws.getRow(1);
  hdr.font = { bold: true };
  hdr.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEFF6F2" } };
  for (const r of rows) ws.addRow(r);
  ws.columns.forEach((c) => {
    let len = 14;
    c.eachCell({ includeEmpty: false }, (cell) => {
      len = Math.max(len, Math.min(42, String(cell.value ?? "").length + 2));
    });
    c.width = len;
  });
  await wb.xlsx.writeFile(path.join(outDir, `${baseName}.xlsx`));
}

async function main() {
  const salesHeaders = [
    "docType",
    "docNo",
    "docDate",
    "buyerNtn",
    "buyerName",
    "buyerType",
    "cpc",
    "rateId",
    "valueExclTax",
    "salesTax",
    "stWithheld",
    "originalDocNo",
    "reason",
  ];
  const purchHeaders = [
    "docType",
    "docNo",
    "docDate",
    "supplierNtn",
    "supplierName",
    "supplierType",
    "kind",
    "cpc",
    "hsCode",
    "rateId",
    "goodsRatePercent",
    "valueExclTax",
    "salesTax",
    "nonCreditable",
    "nonCreditableReason",
    "stWithheldAsAgent",
    "attribution",
    "originalDocNo",
    "reason",
  ];
  const bankHeaders = ["Date", "Description", "Debit", "Credit", "Ref", "Bank"];

  // August 2026 Sales (15% consulting = 15,000 tax)
  await writeTablePair("01-srb-annex-c-sales-aug-2026", "Annex-C Sales", salesHeaders, [
    ["SI", "AUG-S-001", "2026-08-10", "1122334-5", "Karachi Fintech Co", "INTERMEDIARY", "83131", "standard", 100000, 15000, 0, "", ""],
  ]);

  // August 2026 Purchases (400,000 + 60,000 tax -> creates Row 19 carry-forward)
  await writeTablePair("02-srb-annex-a-purchases-aug-2026", "Annex-A Purchases", purchHeaders, [
    ["PI", "AUG-P-001", "2026-08-12", "2233445-6", "Sindh Cloud Infrastructure", "REGISTERED", "SERVICES", "83151", "", "standard", "", 400000, 60000, 0, "", 0, "TAXABLE", "", ""],
  ]);

  // September 2026 Sales: 15% standard consulting, 3% IT software (Form S, p2-20), First Schedule exempt education (fs-30), buyer-withheld 20%
  await writeTablePair("03-srb-annex-c-sales-sep-2026", "Annex-C Sales", salesHeaders, [
    ["SI", "SEP-S-101", "2026-09-04", "1122334-5", "Karachi Fintech Co", "INTERMEDIARY", "83131", "standard", 1000000, 150000, 30000, "", ""],
    ["SI", "SEP-S-102", "2026-09-12", "3344556-7", "Habib Retail Holdings", "INTERMEDIARY", "83141", "p2-20", 500000, 15000, 3000, "", ""],
    ["SI", "SEP-S-103", "2026-09-18", "99999981", "End Consumer Workshop", "END_CONSUMER", "92919", "fs-30", 100000, 0, 0, "", ""],
  ]);

  // September 2026 Purchases: Section 73 >= 50k services, 100% media ads (Rule 3(5)), unregistered 100% (Rule 3(4)), and common office supplies goods
  await writeTablePair("04-srb-annex-a-purchases-sep-2026", "Annex-A Purchases", purchHeaders, [
    ["PI", "SEP-P-201", "2026-09-06", "2233445-6", "Sindh Cloud Infrastructure", "REGISTERED", "SERVICES", "83151", "", "standard", "", 200000, 30000, 0, "", 6000, "COMMON", "", ""],
    ["PI", "SEP-P-202", "2026-09-10", "4455667-8", "Clifton Outdoor Media", "REGISTERED", "SERVICES", "83632", "", "standard", "", 100000, 15000, 0, "", 15000, "TAXABLE", "", ""],
    ["PI", "SEP-P-203", "2026-09-14", "", "Unregistered Freelancer", "UNREGISTERED", "SERVICES", "83131", "", "standard", "", 40000, 6000, 6000, "3", 6000, "COMMON", "", ""],
    ["PI", "SEP-P-204", "2026-09-16", "5566778-9", "Karachi Office Mart", "REGISTERED", "GOODS", "", "4820.1000", "", 18, 50000, 9000, 0, "", 0, "COMMON", "", ""],
  ]);

  // Meezan Bank Statement matching Sep 2026 >= Rs 50,000 registered purchases (net of withholding!)
  await writeTablePair("05-meezan-bank-srb-sep-2026", "Bank Statement", bankHeaders, [
    ["2026-09-09", "IBFT TO SINDH CLOUD INFRASTRUCTURE SEP-P-201", 224000.00, 0, "IBFT-44019", "Meezan Bank"],
    ["2026-09-15", "CHQ CLIFTON OUTDOOR MEDIA SEP-P-202", 100000.00, 0, "CHQ-88712", "Meezan Bank"],
    ["2026-09-20", "ONLINE KARACHI OFFICE MART SEP-P-204", 59000.00, 0, "RAAST-9910", "Meezan Bank"],
    ["2026-09-21", "INWARD CREDIT KARACHI FINTECH SEP-S-101", 0, 1120000.00, "IBFT-1122", "Meezan Bank"],
  ]);

  const guide = `# SRB (FORM SST-03) Offline Sample Pack Guide

Business Profile: **Indus Cloud & Logistics (Pvt) Ltd** · STRN/SNTN: \`4123456-7\` · Authority: **SRB (Sindh)**

## Files in \`sample-srb-pack/\`

1. \`01-srb-annex-c-sales-aug-2026.{csv,xlsx}\` — August 2026 standard 15% IT consulting sale (Rs 100,000 value / Rs 15,000 tax).
2. \`02-srb-annex-a-purchases-aug-2026.{csv,xlsx}\` — August 2026 registered cloud purchase (Rs 400,000 value / Rs 60,000 tax).
3. \`03-srb-annex-c-sales-sep-2026.{csv,xlsx}\` — September 2026 mixed sales:
   - Standard 15% consulting with 20% buyer withholding (\`SEP-S-101\`)
   - Reduced 3% IT software under Option Form S (\`SEP-S-102\`)
   - First Schedule exempt education/IT workshop (\`SEP-S-103\`)
4. \`04-srb-annex-a-purchases-sep-2026.{csv,xlsx}\` — September 2026 purchases:
   - Registered Rs 230,000 gross cloud purchase with 20% corporate withholding (\`SEP-P-201\`)
   - Registered Rs 115,000 gross advertising purchase with 100% Rule 3(5) withholding (\`SEP-P-202\`)
   - Unregistered purchase with 100% Rule 3(4) withholding (\`SEP-P-203\`)
   - Registered goods purchase Rs 59,000 gross (\`SEP-P-204\`)
5. \`05-meezan-bank-srb-sep-2026.{csv,xlsx}\` — Meezan Bank statement matching all three \`>= Rs 50,000\` registered purchases in September 2026 within 180 days (net of withholding!).

## Automated End-to-End Verification

Run:
\`\`\`bash
node scripts/verify-srb-e2e-pack.cjs
\`\`\`
`;
  fs.writeFileSync(path.join(outDir, "00-START-HERE-SRB-TEST-GUIDE.md"), guide, "utf8");
  console.log("Generated sample-srb-pack files successfully.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
