/**
 * One call from two template grids to an estimated return.
 *
 * Reads the sales and purchase templates, checks their headers against the
 * client and month, then runs the return engine. Problems from every stage
 * are merged into one list so the caller shows a single set of messages.
 */

import { computeSalesTaxReturn } from "./compute-return";
import { checkSheetHeader } from "./invoice-checks";
import {
  readPurchaseSheet,
  readSalesSheet,
  type CellGrid,
} from "./template-reader";
import { isValidPeriod } from "./dates";
import type {
  AnnexHRow,
  AtlCheckConfig,
  DigitalInvoicingSro709Config,
  ExportRow,
  ExtraTaxFedConfig,
  FurtherTaxExemptionConfig,
  ImportRow,
  NonAdjustablePurchasesConfig,
  ReturnAdjustments,
  ReturnResult,
  SalesTaxProblem,
  SectionEightB,
  Sro2271LinesInput,
  StwhAdjustmentInput,
  TaxPeriod,
  Tier1NonPosInput,
} from "./types";

export interface PrepareMonthInput {
  /** The client's registration number as typed in the app. */
  registrationNo: string;
  period: TaxPeriod;
  /** Cells of the SALES_INVOICES sheet, or null when no sales file was given. */
  salesGrid: CellGrid | null;
  purchaseGrid: CellGrid | null;
  imports?: ImportRow[];
  exports?: ExportRow[];
  adjustments?: Partial<ReturnAdjustments>;
  section8B?: Partial<SectionEightB>;
  tier1NonPos?: Tier1NonPosInput;
  sro2271?: Sro2271LinesInput;
  annexH?: AnnexHRow[];
  stwh?: StwhAdjustmentInput;
  furtherTaxExemption?: FurtherTaxExemptionConfig;
  digitalInvoicing?: DigitalInvoicingSro709Config;
  atlRegistry?: AtlCheckConfig;
  extraTaxFed?: ExtraTaxFedConfig;
  nonAdjustablePurchases?: NonAdjustablePurchasesConfig;
  /** Purchase rows (by sheet row number) the user marked as fixed assets. */
  capitalGoodsRows?: number[];
}

export function prepareMonth(input: PrepareMonthInput): ReturnResult {
  if (!isValidPeriod(input.period)) {
    return computeSalesTaxReturn({
      period: input.period,
      sales: [],
      purchases: [],
      imports: [],
      exports: [],
    });
  }
  const readProblems: SalesTaxProblem[] = [];
  const owner = { registrationNo: input.registrationNo, period: input.period };

  let sales: ReturnType<typeof readSalesSheet>["rows"] = [];
  let purchases: ReturnType<typeof readPurchaseSheet>["rows"] = [];
  let unreadable = false;

  if (input.salesGrid) {
    const sheet = readSalesSheet(input.salesGrid);
    readProblems.push(...sheet.problems);
    if (sheet.readable) {
      readProblems.push(...checkSheetHeader(sheet.header, "sales", owner));
      sales = sheet.rows;
    } else {
      unreadable = true;
    }
  }
  if (input.purchaseGrid) {
    const sheet = readPurchaseSheet(input.purchaseGrid);
    readProblems.push(...sheet.problems);
    if (sheet.readable) {
      readProblems.push(...checkSheetHeader(sheet.header, "purchases", owner));
      const capital = new Set(input.capitalGoodsRows || []);
      purchases = sheet.rows.map((row) =>
        capital.has(row.sourceRow) ? { ...row, isCapitalGoods: true } : row,
      );
    } else {
      unreadable = true;
    }
  }

  const result = computeSalesTaxReturn({
    period: input.period,
    sales,
    purchases,
    imports: input.imports || [],
    exports: input.exports || [],
    adjustments: input.adjustments,
    section8B: input.section8B,
    tier1NonPos: input.tier1NonPos,
    sro2271: input.sro2271,
    annexH: input.annexH,
    stwh: input.stwh,
    furtherTaxExemption: input.furtherTaxExemption,
    digitalInvoicing: input.digitalInvoicing,
    atlRegistry: input.atlRegistry,
    extraTaxFed: input.extraTaxFed,
    nonAdjustablePurchases: input.nonAdjustablePurchases,
  });

  const merged = [...readProblems, ...result.problems];
  const stopped = merged.some(
    (p) => p.severity === "refuse" || p.severity === "error",
  );
  if (unreadable || stopped) {
    return {
      ...result,
      canEstimate: false,
      lines: [],
      bySr: {},
      balancePayable: null,
      problems: merged,
    };
  }
  return { ...result, problems: merged };
}
