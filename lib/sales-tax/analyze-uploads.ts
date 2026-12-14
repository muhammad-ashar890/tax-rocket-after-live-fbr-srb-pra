/**
 * What the user sees after uploading invoice files: how many invoices were
 * read, their totals, and the list of problems to fix. Pure: it works on the
 * stored cell grids, so it can run again whenever the checks change.
 */

import { prepareMonth } from "./prepare-month";
import {
  readPurchaseSheet,
  readSalesSheet,
  type CellGrid,
} from "./template-reader";
import { sumPaisa } from "./money";
import type { Paisa } from "./money";
import type { SalesTaxProblem, TaxPeriod } from "./types";

export type UploadKind = "SALES" | "PURCHASES";

export function isUploadKind(value: unknown): value is UploadKind {
  return value === "SALES" || value === "PURCHASES";
}

export interface SheetStats {
  readable: boolean;
  invoiceCount: number;
  /** Total value excluding sales tax, in paisa. */
  valuePaisa: Paisa;
  /** Total sales tax, in paisa. */
  taxPaisa: Paisa;
}

export interface UploadAnalysis {
  sales: SheetStats | null;
  purchases: SheetStats | null;
  /** Only problems with the files themselves; return-level notes come later. */
  problems: SalesTaxProblem[];
}

export interface SheetPreviewRow {
  sourceRow: number;
  documentNo: string;
  documentDate: string;
  partyLabel: string;
  partyRegNo: string;
  valuePaisa: Paisa;
  taxPaisa: Paisa;
}

export function summarizeSheetPreviewRows(
  kind: UploadKind,
  grid: CellGrid | null,
): SheetPreviewRow[] {
  if (!grid) return [];
  if (kind === "SALES") {
    const sheet = readSalesSheet(grid);
    return sheet.rows.slice(0, 200).map((row) => ({
      sourceRow: row.sourceRow,
      documentNo: row.documentNo || "—",
      documentDate: row.documentDate ?? "—",
      partyLabel: row.buyerName || row.buyerRegistrationNo || row.buyerType || "—",
      partyRegNo: row.buyerRegistrationNo || row.buyerType || "",
      valuePaisa: row.valueExclTax ?? 0,
      taxPaisa: row.salesTax ?? 0,
    }));
  }
  const sheet = readPurchaseSheet(grid);
  return sheet.rows.slice(0, 200).map((row) => ({
    sourceRow: row.sourceRow,
    documentNo: row.documentNo || "—",
    documentDate: row.documentDate ?? "—",
    partyLabel: row.sellerName || row.sellerRegistrationNo || row.sellerType || "—",
    partyRegNo: row.sellerRegistrationNo || row.sellerType || "",
    valuePaisa: row.valueExclTax ?? 0,
    taxPaisa: row.salesTax ?? 0,
  }));
}

const FILE_LEVEL_SHEETS = new Set(["sales", "purchases", "template"]);

export function analyzeUploads(input: {
  registrationNo: string;
  period: TaxPeriod;
  salesGrid: CellGrid | null;
  purchaseGrid: CellGrid | null;
}): UploadAnalysis {
  const prepared = prepareMonth({
    registrationNo: input.registrationNo,
    period: input.period,
    salesGrid: input.salesGrid,
    purchaseGrid: input.purchaseGrid,
  });

  let sales: SheetStats | null = null;
  if (input.salesGrid) {
    const sheet = readSalesSheet(input.salesGrid);
    sales = {
      readable: sheet.readable,
      invoiceCount: sheet.rows.length,
      valuePaisa: sumPaisa(sheet.rows.map((row) => row.valueExclTax ?? 0)),
      taxPaisa: sumPaisa(sheet.rows.map((row) => row.salesTax ?? 0)),
    };
  }
  let purchases: SheetStats | null = null;
  if (input.purchaseGrid) {
    const sheet = readPurchaseSheet(input.purchaseGrid);
    purchases = {
      readable: sheet.readable,
      invoiceCount: sheet.rows.length,
      valuePaisa: sumPaisa(sheet.rows.map((row) => row.valueExclTax ?? 0)),
      taxPaisa: sumPaisa(sheet.rows.map((row) => row.salesTax ?? 0)),
    };
  }

  return {
    sales,
    purchases,
    problems: prepared.problems.filter((problem) =>
      FILE_LEVEL_SHEETS.has(problem.sheet),
    ),
  };
}
