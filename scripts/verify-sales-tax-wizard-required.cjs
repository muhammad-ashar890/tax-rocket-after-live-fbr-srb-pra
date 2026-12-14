/* eslint-disable @typescript-eslint/no-require-imports */
"use strict";

/**
 * Verifies required-field markers, client-side validation helpers, and
 * Continue-blocking behavior across FBR and SRB Sales Tax wizard flows.
 */

const fs = require("fs");
const path = require("path");
require("./lib/sales-tax-test-kit.cjs");

const ROOT = path.resolve(__dirname, "..");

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

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), "utf8");
}

const { emptyFiguresForm, validateFiguresForm, validateFiguresStepUi } = require(
  "../lib/sales-tax/figures.ts",
);
const { validateSrbFiguresForm, emptySrbFiguresForm } = require(
  "../lib/sales-tax/srb/figures.ts",
);

console.log("\n=== Sales Tax Wizard Required Fields & Continue-Blocking Verification ===");

// 1. validateFiguresStepUi tests
check("empty FiguresForm passes validateFiguresStepUi", validateFiguresStepUi(emptyFiguresForm()), null);

const blankImport = emptyFiguresForm();
blankImport.imports.push({
  gdNo: "",
  gdDate: "",
  taxableValue: "",
  salesTaxPaid: "",
  importerType: "manufacturer",
  valueAdditionTaxPaid: "",
  isCapitalGoods: false,
});
check(
  "blank added Import row blocks Continue with * guidance",
  validateFiguresStepUi(blankImport),
  (v) => typeof v === "string" && v.includes("Import 1") && v.includes("*"),
);

const commercialMissingVat = emptyFiguresForm();
commercialMissingVat.imports.push({
  gdNo: "GD-1001",
  gdDate: "",
  taxableValue: "100000",
  salesTaxPaid: "18000",
  importerType: "commercial",
  valueAdditionTaxPaid: "",
  isCapitalGoods: false,
});
check(
  "commercial Import missing 3% VAT blocks Continue",
  validateFiguresStepUi(commercialMissingVat),
  (v) => typeof v === "string" && v.includes("3% value addition tax"),
);

const commercialWithVat = {
  ...commercialMissingVat,
  imports: [{ ...commercialMissingVat.imports[0], valueAdditionTaxPaid: "3000" }],
};
check(
  "commercial Import with 3% VAT passes",
  validateFiguresStepUi(commercialWithVat),
  null,
);

const blankExport = emptyFiguresForm();
blankExport.exports.push({ documentNo: "", documentDate: "", valueExclTax: "" });
check(
  "blank added Export row blocks Continue",
  validateFiguresStepUi(blankExport),
  (v) => typeof v === "string" && v.includes("Export 1"),
);

const blankAnnexH = emptyFiguresForm();
blankAnnexH.annexH = [
  {
    hsCode: "",
    description: "",
    uom: "Kg",
    openingQty: "",
    openingValue: "",
    openingTax: "",
    purchasedQty: "",
    purchasedValue: "",
    purchasedTax: "",
    consumedLocalQty: "",
    consumedLocalValue: "",
    consumedLocalTax: "",
    consumedExportQty: "",
    consumedExportValue: "",
    consumedExportTax: "",
  },
];
check(
  "blank added Annex-H row blocks Continue",
  validateFiguresStepUi(blankAnnexH),
  (v) => typeof v === "string" && v.includes("Annex-H item 1"),
);

const blankNonAdj = emptyFiguresForm();
blankNonAdj.nonAdjustablePurchases = {
  autoApplyLine6a: false,
  items: [
    {
      clause: "8(1)(a)",
      description: "",
      sourceRow: "",
      tax: "",
    },
  ],
};
check(
  "blank added Non-Adjustable row blocks Continue",
  validateFiguresStepUi(blankNonAdj),
  (v) => typeof v === "string" && v.includes("Non-adjustable item 1"),
);

const refundMissingIban = emptyFiguresForm();
refundMissingIban.adjustments.refundClaimed29 = "50000";
check(
  "Line 29 refund > 0 without Line 38 IBAN blocks UI Continue",
  validateFiguresStepUi(refundMissingIban),
  (v) => typeof v === "string" && v.includes("Line 38"),
);
check(
  "legacy validateFiguresForm remains backward-compatible for unit suite",
  validateFiguresForm(refundMissingIban).ok,
  true,
);

const refundWithIban = {
  ...refundMissingIban,
  sro2271: { ...(refundMissingIban.sro2271 || {}), refundBankIban: "PK36SCBL0000001123456702" },
};
check(
  "Line 29 refund > 0 with valid Line 38 IBAN passes",
  validateFiguresStepUi(refundWithIban),
  null,
);

const atlAutoEmpty = emptyFiguresForm();
atlAutoEmpty.atlRegistry = { rawText: "", autoApplyLine7a: true };
check(
  "ATL auto-apply Line 7a with empty ATL list blocks Continue",
  validateFiguresStepUi(atlAutoEmpty),
  (v) => typeof v === "string" && v.includes("ATL"),
);

const nonAdjAutoEmpty = emptyFiguresForm();
nonAdjAutoEmpty.nonAdjustablePurchases = { autoApplyLine6a: true, items: [] };
check(
  "Section 8(1) auto-apply Line 6a with 0 items blocks Continue",
  validateFiguresStepUi(nonAdjAutoEmpty),
  (v) => typeof v === "string" && v.includes("Section 8(1)"),
);

// 2. SRB Figures validation parity
const srbBadAmount = emptySrbFiguresForm();
srbBadAmount.amounts.creditBroughtForward6 = "-50";
check(
  "SRB figures rejects negative amount",
  validateSrbFiguresForm(srbBadAmount, { year: 2026, month: 10 }).ok,
  false,
);

// 3. UI source checks across every Sales Tax wizard step
const wizard = read("components/tax/sales-tax/sales-tax-wizard.tsx");
const figuresStep = read("components/tax/sales-tax/figures-step.tsx");
const bankStep = read("components/tax/sales-tax/sales-tax-bank-step.tsx");
const invoiceSteps = read("components/tax/sales-tax/invoice-steps.tsx");
const srbFlow = read("components/tax/sales-tax/srb/srb-flow.tsx");
const srbFigures = read("components/tax/sales-tax/srb/srb-figures-step.tsx");

check(
  "Step 1 Business Name & STRN mark * and set required + aria-invalid",
  /aria-required="true"/.test(wizard) &&
    /aria-invalid=\{touched && !businessName\.trim\(\)\}/.test(wizard) &&
    /aria-invalid=\{touched && business\.ok === false\}/.test(wizard),
  true,
);

check(
  "Step 8 Bank verification includes section73CreditPending180dCount in bankStepBlock",
  /bankSummary\?\.section73CreditPending180dCount \?\? 0/.test(wizard) &&
    /highlightAckError=\{Boolean\(actionError && !bankAcknowledged\)\}/.test(wizard),
  true,
);

check(
  "Step 8 Bank step validates Add Account and Manual Txn required * boxes client-side",
  /Fill in both Bank name \* and Account label \* before saving\./.test(bankStep) &&
    /Fill in Date \*, Narration \*, and a valid positive Amount \* before adding\./.test(bankStep) &&
    /highlightAckError/.test(bankStep),
  true,
);

check(
  "Step 9 Figures step runs validateFiguresStepUi before saving & passes showRequiredErrors",
  /const uiError = validateFiguresStepUi\(figuresForm\);/.test(wizard) &&
    /showRequiredErrors=\{figuresTouched\}/.test(wizard) &&
    /GD number \*/.test(figuresStep) &&
    /Value of goods \(Rs\) \*/.test(figuresStep) &&
    /Sales tax paid \(Rs\) \*/.test(figuresStep) &&
    /Document number \*/.test(figuresStep) &&
    /Input item description \*/.test(figuresStep) &&
    /Tax \(Rs\) \*/.test(figuresStep),
  true,
);

check(
  "Steps 5-6 Invoice nil confirmation highlights on blocked Continue",
  /highlightNilError/.test(invoiceSteps) && /highlightNilError=\{Boolean\(/.test(wizard),
  true,
);

check(
  "Step 10 Approve & FBR Connect rail preserve !reviewed guard and show error if unapproved",
  /!reviewed \|\|\s*!review\?\.estimate\.canEstimate/.test(wizard) &&
    /Approve this return before opening FBR Connect\./.test(wizard),
  true,
);

check(
  "SRB flow validates figures client-side & marks Annex-D export required fields with *",
  /checkSrbFiguresUi/.test(srbFlow) &&
    /validateSrbFiguresForm\(figuresForm, period\)/.test(srbFlow) &&
    (srbFigures.match(/className="ml-0\.5 text-destructive">\*/g) ?? []).length === 6,
  true,
);

check(
  "FBR wizard allows clicking setup steps 2-4 cleanly in read-only mode after creation",
  !/if \(index < SETUP_STEPS\.length\) return/.test(wizard) &&
    /Authority is locked once a return is created/.test(wizard) &&
    /Return month is locked once a return is created/.test(wizard) &&
    /Return setup summary/.test(wizard),
  true,
);

check(
  "SRB flow allows clicking setup steps 1-4 cleanly in read-only mode",
  !/if \(index < SALES_STEP\) return/.test(srbFlow) &&
    /if \(step < SALES_STEP\)/.test(srbFlow),
  true,
);

check(
  "FBR wizard Create return lands on Step 5 (Sales invoices) instead of jumping to Review return",
  !/function resumeStep[\s\S]{0,180}return APPROVE_STEP/.test(wizard) &&
    /const next = SETUP_STEPS\.length;[\s\S]{0,120}furthestReachedStep/.test(wizard) &&
    /\{alreadyStarted && created &&/.test(wizard),
  true,
);

check(
  "SRB flow never jumps straight to Review return on reopen or Create return",
  !/function resumeStep[\s\S]{0,180}return APPROVE_STEP/.test(srbFlow) &&
    /if \(alreadyStarted\) return SALES_STEP/.test(srbFlow) &&
    /furthestReachedStep\(data\.state\)/.test(srbFlow),
  true,
);

const traceRoute = read("app/api/sales-tax/trace/route.ts");
check(
  "Sales tax trace API route enforces NextAuth session and 401 guard",
  /getServerSession\(authOptions\)/.test(traceRoute) &&
    /status:\s*401/.test(traceRoute),
  true,
);

const newPageSrc = read("app/tax/sales-tax/new/page.tsx");
check(
  "Top New sales tax return route leaves savedBusiness null unless ?business= is passed",
  /const startBusiness = asked\s*\?\s*businesses\.find/.test(newPageSrc) &&
    /existingFilings=\{existingFilings\}/.test(newPageSrc),
  true,
);

check(
  "Wizard leaves Step 2 authorities and Step 3 month unselected when starting blank & warns when matchingDraft exists",
  /startBusiness\?\.authorities\?\.length\s*\?\s*startBusiness\.authorities\s*:\s*\[\]/.test(wizard) &&
    /startBusiness !== null && !previousAlreadyHasDraft\s*\?\s*previousMonth\s*:\s*0/.test(wizard) &&
    /Draft exists/.test(wizard) &&
    /Open existing draft/.test(wizard),
  true,
);

const manualInvoicesSrc = read("components/tax/sales-tax/manual-invoices.tsx");
const srbEntriesSrc = read("components/tax/sales-tax/srb/srb-entries.tsx");
const filingListSrc = read("components/tax/sales-tax/filing-list.tsx");
const str10Src = read("components/tax/sales-tax/str10-annual-view.tsx");

check(
  "Business sales tax flows scroll smoothly to errors across FBR, SRB, Bank, Manual invoices, Dashboard & STR-10",
  /actionErrorRef\.current\?\.scrollIntoView/.test(wizard) &&
    /errorScrollTick/.test(wizard) &&
    /setupErrorTick/.test(wizard) &&
    /actionErrorRef\.current\?\.scrollIntoView/.test(srbFlow) &&
    /errorScrollTick/.test(srbFlow) &&
    /localErrorRef\.current\?\.scrollIntoView/.test(bankStep) &&
    /Tick this box above before clicking Continue\./.test(bankStep) &&
    /formErrorRef\.current\?\.scrollIntoView/.test(manualInvoicesSrc) &&
    // srb-entries reads the ref, then scrolls the invalid field (falling back
    // to the alert), so the scroll target is a local rather than the ref.
    /const alert = formErrorRef\.current/.test(srbEntriesSrc) &&
    /target\?\.scrollIntoView\?\.\(\{ behavior: "smooth", block: "center" \}\)/.test(srbEntriesSrc) &&
    /errorRef\.current\?\.scrollIntoView/.test(filingListSrc) &&
    /errorRef\.current\?\.scrollIntoView/.test(str10Src),
  true,
);

check(
  "Step 8 Bank verification blocks unconfirmed suggested matches and unreviewed transactions without checkbox bypass or duplicate bottom buttons",
  /pendingSuggestedMatchCount \?\? 0/.test(wizard) &&
    /Confirm or reject all \$\{pendingMatches\} suggested invoice match/.test(wizard) &&
    /Confirm or exclude all \$\{bankSummary\.unreviewedTransactionCount\} bank transaction/.test(wizard) &&
    /setBankAcknowledged\(false\)/.test(wizard) &&
    /blockedAtOrAfterBank/.test(wizard) &&
    /Before continuing, confirm or resolve/.test(bankStep) &&
    /Go to actions/.test(bankStep) &&
    /needsMatchOrTxnReview/.test(bankStep),
  true,
);

check(
  "Step 5 & 6 invoice steps reset nilConfirmed on changes, keep SRO 709 JSON alerts visible, distinguish errors vs reminders in Action Items, and provide Excel row preview",
  /setNilConfirmed\(\(current\) =>/.test(wizard) &&
    /jsonImportNotice/.test(manualInvoicesSrc) &&
    /JSON contained \$\{parsed\.rows\.length\} items/.test(manualInvoicesSrc) &&
    /No problems found in your \{text\.fileWord\} invoices\./.test(invoiceSteps) &&
    /otherProblemsCount/.test(invoiceSteps) &&
    /ownMustFix/.test(invoiceSteps) &&
    /reminder.*to read \(no fix required\)/.test(invoiceSteps) &&
    /previewRows\.length > 0/.test(invoiceSteps),
  true,
);

check(
  "Step 7 Check problems links to Bank verification next and offers direct jump back to fix invoice errors",
  /verify your invoices against your bank statement/.test(invoiceSteps) &&
    /onGoToInvoiceStep/.test(invoiceSteps) &&
    /Fix in \{group\.title\}/.test(invoiceSteps) &&
    /onGoToInvoiceStep=\{/.test(wizard),
  true,
);

check(
  "Step 9 Your figures compacts rare adjustments & optional schedules, matches rail heading, aligns paired inputs cleanly, highlights invalid numeric/date inputs, and keeps Action Items accurate",
  /title="Your figures"/.test(figuresStep) &&
    /showMoreAdjustments/.test(figuresStep) &&
    /showAdvanced/.test(figuresStep) &&
    /sm:grid-rows-subgrid/.test(figuresStep) &&
    /Tax paid on earlier return/.test(figuresStep) &&
    /flex flex-col justify-between/.test(figuresStep) &&
    /isInvalidAmount/.test(figuresStep) &&
    /isValidIso/.test(figuresStep) &&
    /hasInvalidCapitalRows/.test(figuresStep) &&
    /setShowAdvanced\(true\)/.test(figuresStep) &&
    /const uiErr = validateFiguresStepUi\(figuresForm\);/.test(wizard),
  true,
);

const reviewStepSrc = read("components/tax/sales-tax/review-step.tsx");
const bankReconcileSrc = read("lib/sales-tax/bank-reconcile.ts");
const fbrPortalMapSrc = read("lib/sales-tax/fbr-portal-map.ts");

check(
  "Step 10 Review return keeps Head-wise currency totals single-line, validates KIBOR 0-60%, fixes singular/plural bank counts & warnings, and warns on pending bank review",
  /shrink-0 whitespace-nowrap tabular-nums text-foreground/.test(reviewStepSrc) &&
    /headCount > 1 && "sm:grid-cols-2"/.test(reviewStepSrc) &&
    /kiborValid/.test(reviewStepSrc) &&
    /Enter KIBOR between 0% and 60%/.test(reviewStepSrc) &&
    /Pending bank review:/.test(reviewStepSrc) &&
    /section73CreditPending180dCount === 1 \? "is" : "are"/.test(bankReconcileSrc) &&
    /pending180d === 1 \? "is" : "are"/.test(fbrPortalMapSrc),
  true,
);

console.log(`\nSummary: ${passed} passed, ${failed} failed\n`);
if (failed > 0) process.exit(1);
