import type { PraWorkpaper } from "./workpapers";

/** User-indicated preparation groups, not a mapped or completed PRA annexure. */
export type PraPreparationGroups = {
  domesticSales: number;
  exportSales: number;
  domesticPurchases: number;
  importedGoods: number;
  unassignedSales: number;
  unassignedPurchases: number;
  invalidDirection: number;
};

export type PraPreparationGroupKey = keyof PraPreparationGroups;

/** Each invoice belongs to exactly one user-selected preparation bucket. */
export function praPreparationGroup(item: PraWorkpaper): PraPreparationGroupKey | null {
  if (item.kind !== "INVOICE") return null;
  if (item.data.direction === "SALES") {
    if (item.data.returnGroup === "DOMESTIC") return "domesticSales";
    if (item.data.returnGroup === "EXPORT_SERVICE") return "exportSales";
    return "unassignedSales";
  }
  if (item.data.direction === "PURCHASE") {
    if (item.data.returnGroup === "DOMESTIC") return "domesticPurchases";
    if (item.data.returnGroup === "IMPORTED_GOODS") return "importedGoods";
    return "unassignedPurchases";
  }
  return "invalidDirection";
}

export function groupPraPreparationRecords(items: readonly PraWorkpaper[]): PraPreparationGroups {
  const result: PraPreparationGroups = { domesticSales: 0, exportSales: 0, domesticPurchases: 0, importedGoods: 0, unassignedSales: 0, unassignedPurchases: 0, invalidDirection: 0 };
  for (const item of items) {
    const group = praPreparationGroup(item);
    if (group) result[group]++;
  }
  return result;
}
