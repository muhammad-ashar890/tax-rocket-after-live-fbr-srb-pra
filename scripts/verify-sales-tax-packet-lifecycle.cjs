/* eslint-disable @typescript-eslint/no-require-imports */
"use strict";

/**
 * Verifies the full Sales Tax packet generation, backtracking invalidation
 * (stale detection), FBR Connect readiness blocking, and re-approval packet
 * regeneration lifecycle across FBR and SRB flows.
 */

const fs = require("fs");
const path = require("path");
require("./lib/sales-tax-test-kit.cjs");

const ROOT = path.resolve(__dirname, "..");

const { mergeManualGrid, validateManualInvoice } = require("../lib/sales-tax/manual-invoices.ts");
const { emptyFigures } = require("../lib/sales-tax/figures.ts");
const { analyzeUploads } = require("../lib/sales-tax/analyze-uploads.ts");
const {
  buildEstimate,
  buildApprovalPacket,
  fingerprintOf,
  isApprovalCurrent,
} = require("../lib/sales-tax/estimate.ts");
const {
  buildSalesTaxFbrPortalMap,
  buildSalesTaxReadiness,
} = require("../lib/sales-tax/fbr-portal-map.ts");
const { checkSale } = require("../lib/sales-tax/srb/entries.ts");
const {
  buildSrbEstimate,
  buildSrbApprovalPacket,
  srbFingerprintOf,
} = require("../lib/sales-tax/srb/estimate.ts");
const { emptySrbFigures } = require("../lib/sales-tax/srb/figures.ts");

let passed = 0;
let failed = 0;

function check(label, actual, expected = true) {
  const ok =
    typeof expected === "function"
      ? Boolean(expected(actual))
      : JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) {
    passed += 1;
    console.log(`  PASS  ${label}`);
  } else {
    failed += 1;
    console.error(`  FAIL  ${label}`);
    console.error("        actual:", actual);
    if (typeof expected !== "function") {
      console.error("      expected:", expected);
    }
  }
}

const PERIOD = { year: 2026, month: 10 };
const STRN = "3277876123456";
const BIZ = "Technexia Traders";

function makeSaleEntry(overrides = {}) {
  const checked = validateManualInvoice(
    "SALES",
    {
      partyType: "Registered",
      partyRegistrationNo: "3277876999999",
      partyName: "Buyer Alpha",
      originProvince: "SINDH",
      destinationProvince: "SINDH",
      documentType: "Sale Invoice",
      documentNo: "INV-2026-001",
      documentDate: "2026-10-12",
      tradeType: "Goods at standard rate (default)",
      rate: "0.18",
      value: "100000.00",
      salesTax: "18000.00",
      furtherTax: "0.00",
      fixedValue: "",
      withheld: "0.00",
      exemptionSroNo: "",
      exemptionItemSrNo: "",
      invoiceRefNo: "",
      reason: "",
      ...overrides,
    },
    PERIOD,
  );
  if (!checked.ok) throw new Error(`Invalid test sale: ${checked.error}`);
  return checked.value;
}

function makePurchaseEntry(overrides = {}) {
  const checked = validateManualInvoice(
    "PURCHASES",
    {
      partyType: "Registered",
      partyRegistrationNo: "3277876888888",
      partyName: "Supplier Beta",
      originProvince: "SINDH",
      destinationProvince: "SINDH",
      documentType: "Purchase Invoice",
      documentNo: "PUR-2026-001",
      documentDate: "2026-10-08",
      tradeType: "Goods at standard rate (default)",
      rate: "0.18",
      value: "50000.00",
      salesTax: "9000.00",
      furtherTax: "",
      fixedValue: "",
      withheld: "0.00",
      exemptionSroNo: "",
      exemptionItemSrNo: "",
      invoiceRefNo: "",
      reason: "",
      ...overrides,
    },
    PERIOD,
  );
  if (!checked.ok) throw new Error(`Invalid test purchase: ${checked.error}`);
  return checked.value;
}

function runFbrCycle({
  registrationNo = STRN,
  salesEntries = [makeSaleEntry()],
  purchaseEntries = [makePurchaseEntry()],
  figures = emptyFigures(),
  todayIso = "2026-11-10",
} = {}) {
  const salesGrid = mergeManualGrid({
    kind: "SALES",
    fileGrid: null,
    entries: salesEntries,
    registrationNo,
    period: PERIOD,
  });
  const purchaseGrid = mergeManualGrid({
    kind: "PURCHASES",
    fileGrid: null,
    entries: purchaseEntries,
    registrationNo,
    period: PERIOD,
  });
  const analysis = analyzeUploads({
    registrationNo,
    period: PERIOD,
    salesGrid,
    purchaseGrid,
  });
  const files = {
    sales: analysis.sales
      ? {
          fileName: "Entered by hand",
          invoiceCount: analysis.sales.invoiceCount,
          valuePaisa: analysis.sales.valuePaisa,
          taxPaisa: analysis.sales.taxPaisa,
        }
      : null,
    purchases: analysis.purchases
      ? {
          fileName: "Entered by hand",
          invoiceCount: analysis.purchases.invoiceCount,
          valuePaisa: analysis.purchases.valuePaisa,
          taxPaisa: analysis.purchases.taxPaisa,
        }
      : null,
  };
  const result = buildEstimate({
    registrationNo,
    period: PERIOD,
    salesGrid,
    purchaseGrid,
    figures,
  });
  const fingerprint = fingerprintOf({
    period: PERIOD,
    registrationNo,
    figures,
    files,
    result,
  });
  const portalMap = buildSalesTaxFbrPortalMap({
    authority: "FBR",
    period: PERIOD,
    businessName: BIZ,
    registrationNo,
    salesGrid,
    purchaseGrid,
    figures,
    result,
    packetFingerprint: fingerprint,
    bankVerification: null,
  });
  return { salesGrid, purchaseGrid, files, figures, result, fingerprint, portalMap, todayIso };
}

console.log("\n=== Sales Tax Packet Generation & Backtracking Lifecycle Verification ===");

// 1. Initial packet generation on Approve Return
const base = runFbrCycle();
check("base FBR return canEstimate", base.result.canEstimate, true);
const approved1 = buildApprovalPacket({
  approvedAt: new Date("2026-11-10T10:00:00Z"),
  authority: "FBR",
  period: PERIOD,
  businessName: BIZ,
  registrationNo: STRN,
  figures: base.figures,
  files: base.files,
  result: base.result,
});
check("buildApprovalPacket succeeds", approved1.ok, true);
const packet1 = approved1.packet;
check(
  "initial packet fingerprint matches server fingerprint",
  isApprovalCurrent(packet1, { fingerprint: base.fingerprint }),
  true,
);
const ready1 = buildSalesTaxReadiness({
  authority: "FBR",
  canEstimate: base.result.canEstimate,
  approvalCurrent: true,
  approvedPacket: packet1,
  portalMap: base.portalMap,
  todayIso: base.todayIso,
});
check("initial FBR readiness is ready=true", ready1.ready, true);
check("portalMap carries Annex-C, Annex-A, and STR-7 lines", {
  c: base.portalMap.annexC.length,
  a: base.portalMap.annexA.length,
  lines: base.portalMap.str7Lines.length > 10,
}, { c: 1, a: 1, lines: true });

// 2. Backtracking: change Sales Invoice -> old packet goes STALE and FBR Connect blocks
const editedSale = runFbrCycle({
  salesEntries: [makeSaleEntry({ value: "150000.00", salesTax: "27000.00" })],
});
check(
  "backtracking Sales invoice changes fingerprint",
  editedSale.fingerprint !== packet1.fingerprint,
  true,
);
check(
  "old packet fails isApprovalCurrent after Sales invoice edit",
  isApprovalCurrent(packet1, { fingerprint: editedSale.fingerprint }),
  false,
);
const blockedAfterSale = buildSalesTaxReadiness({
  authority: "FBR",
  canEstimate: editedSale.result.canEstimate,
  approvalCurrent: false,
  approvedPacket: packet1,
  portalMap: editedSale.portalMap,
  todayIso: editedSale.todayIso,
});
check("readiness blocks FBR Connect after Sales edit until re-approved", blockedAfterSale.ready, false);

// 3. Backtracking: change Purchase Invoice -> old packet goes STALE
const editedPurchase = runFbrCycle({
  purchaseEntries: [makePurchaseEntry({ value: "60000.00", salesTax: "10800.00" })],
});
check(
  "old packet fails isApprovalCurrent after Purchase invoice edit",
  isApprovalCurrent(packet1, { fingerprint: editedPurchase.fingerprint }),
  false,
);

// 4. Backtracking: change Business STRN -> old packet goes STALE
const editedStrn = runFbrCycle({ registrationNo: "3277876123999" });
check(
  "old packet fails isApprovalCurrent after STRN edit",
  isApprovalCurrent(packet1, { fingerprint: editedStrn.fingerprint }),
  false,
);

// 5. Backtracking: change Step 9 Figures (creditBroughtForward + nonAdjustablePurchases) -> old packet goes STALE
const figEdited = emptyFigures();
figEdited.adjustments.creditBroughtForward = 500000;
figEdited.nonAdjustablePurchases = {
  autoApplyLine6a: true,
  items: [{ clause: "8(1)(a)", description: "Office pantry", taxPaisa: 100000 }],
};
const editedFigs = runFbrCycle({ figures: figEdited });
check(
  "old packet fails isApprovalCurrent after Figures edit",
  isApprovalCurrent(packet1, { fingerprint: editedFigs.fingerprint }),
  false,
);

// 6. Re-Approve after backtracking -> generates fresh packet with new fingerprint & unlocks FBR Connect
const approved2 = buildApprovalPacket({
  approvedAt: new Date("2026-11-10T10:15:00Z"),
  authority: "FBR",
  period: PERIOD,
  businessName: BIZ,
  registrationNo: STRN,
  figures: editedFigs.figures,
  files: editedFigs.files,
  result: editedFigs.result,
});
check("re-approval builds fresh packet2", approved2.ok, true);
const packet2 = approved2.packet;
check(
  "packet2 has new fingerprint and passes isApprovalCurrent",
  packet2.fingerprint !== packet1.fingerprint &&
    isApprovalCurrent(packet2, { fingerprint: editedFigs.fingerprint }),
  true,
);
const ready2 = buildSalesTaxReadiness({
  authority: "FBR",
  canEstimate: editedFigs.result.canEstimate,
  approvalCurrent: true,
  approvedPacket: packet2,
  portalMap: editedFigs.portalMap,
  todayIso: editedFigs.todayIso,
});
check("readiness unlocks after re-approval and portalMap reflects edited figures", {
  ready: ready2.ready,
  creditBf: editedFigs.portalMap.totals.balancePayablePaisa !== base.portalMap.totals.balancePayablePaisa,
  nonAdjAuto6a: editedFigs.portalMap.phase5Compliance?.nonAdjustableAuto6aRupees,
}, { ready: true, creditBf: true, nonAdjAuto6a: 1000 });

// 7. SRB packet generation + backtracking invalidation + re-approval
const srbChecked = checkSale(
  {
    buyerNtn: "1234567-8",
    buyerName: "Client X",
    buyerType: "INTERMEDIARY",
    docType: "SI",
    docNo: "SRB-1",
    docDate: "2026-10-05",
    cpc: "83211",
    rateId: "standard",
    valueExclTax: "100000.00",
    salesTax: "15000.00",
    stWithheld: "",
  },
  PERIOD,
);
if (!srbChecked.ok) throw new Error(`Invalid SRB sale: ${srbChecked.first}`);
const srbSale1 = [srbChecked.entry];
const srbFig1 = emptySrbFigures();
const srbRes1 = buildSrbEstimate({
  period: PERIOD,
  registrationNo: STRN,
  sales: srbSale1,
  purchases: [],
  figures: srbFig1,
});
const srbBuilt1 = buildSrbApprovalPacket({
  approvedAt: new Date("2026-11-10T10:00:00Z"),
  period: PERIOD,
  businessName: BIZ,
  registrationNo: STRN,
  figures: srbFig1,
  sales: srbSale1,
  purchases: [],
  result: srbRes1,
});
check("SRB initial buildSrbApprovalPacket succeeds", srbBuilt1.ok, true);
const srbPkt1 = srbBuilt1.packet;
const srbFig2 = emptySrbFigures();
srbFig2.creditBroughtForward6 = 100000;
const srbRes2 = buildSrbEstimate({
  period: PERIOD,
  registrationNo: STRN,
  sales: srbSale1,
  purchases: [],
  figures: srbFig2,
});
const srbFp2 = srbFingerprintOf({
  period: PERIOD,
  registrationNo: STRN,
  figures: srbFig2,
  sales: srbSale1,
  purchases: [],
  result: srbRes2,
});
check(
  "SRB old packet becomes stale after backtracking figure edit",
  isApprovalCurrent(srbPkt1, { fingerprint: srbFp2 }),
  false,
);
const srbBuilt2 = buildSrbApprovalPacket({
  approvedAt: new Date("2026-11-10T10:20:00Z"),
  period: PERIOD,
  businessName: BIZ,
  registrationNo: STRN,
  figures: srbFig2,
  sales: srbSale1,
  purchases: [],
  result: srbRes2,
});
check("SRB re-approval builds fresh packet", srbBuilt2.ok, true);
const srbPkt2 = srbBuilt2.packet;
check(
  "SRB re-approval issues fresh packet passing isApprovalCurrent",
  srbPkt2.fingerprint !== srbPkt1.fingerprint &&
    isApprovalCurrent(srbPkt2, { fingerprint: srbFp2 }),
  true,
);

// 8. Client wizard state invalidation & context API 409 gate checks
const wizard = fs.readFileSync(
  path.join(ROOT, "components/tax/sales-tax/sales-tax-wizard.tsx"),
  "utf8",
);
const contextRoute = fs.readFileSync(
  path.join(ROOT, "app/api/local-agent/jobs/[jobId]/context/route.ts"),
  "utf8",
);
check(
  "FBR wizard invalidates cached approval on invoice or unsaved figure edits",
  /function invalidateClientApproval\(\)/.test(wizard) &&
    /function handleInvoicesChange\(next: SalesTaxInvoiceState\)/.test(wizard) &&
    /if \(figuresDirty && index === APPROVE_STEP\)/.test(wizard) &&
    /if \(figuresDirty && index === FBR_CONNECT_STEP\)/.test(wizard),
  true,
);
check(
  "Electron context route blocks stale packetFingerprint with HTTP 409",
  /payload\.packetFingerprint !== stCtx\.fingerprint/.test(contextRoute) &&
    /status: 409/.test(contextRoute),
  true,
);

console.log(`\nSummary: ${passed} passed, ${failed} failed\n`);
if (failed > 0) process.exit(1);
