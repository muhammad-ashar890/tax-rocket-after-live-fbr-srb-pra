import { praPreparationGroup } from "./annexure-preparation";
import { praCsvCell } from "./workpaper-export";
import type { PraWorkpaper } from "./workpapers";

/** Local, explicitly user-grouped invoice review only: NOT a PRA upload template,
 * annexure, calculation, classification, verified credit or evidence of filing. */
export function buildPraGroupedReviewCsv(items: readonly PraWorkpaper[]): string {
  if (!Array.isArray(items) || items.length > 500) throw new Error("Incomplete or oversized review snapshot.");
  const table: string[][] = [["preparation_group", "direction", "invoice_number", "invoice_date", "other_party", "other_party_registration", "service_code", "recorded_treatment", "value_before_tax_pkr", "invoice_tax_pkr", "invoice_total_pkr", "supporting_file_linked"]];
  for (const item of items) {
    if (item.kind !== "INVOICE") continue;
    const group = praPreparationGroup(item);
    if (!group || group === "invalidDirection") throw new Error("Invoice direction requires review.");
    const d = item.data;
    table.push([group, d.direction, d.number ?? "", d.date ?? "", d.counterparty ?? "", d.counterpartyRegistration ?? "", d.serviceCode ?? "", d.treatment ?? "", d.value ?? "", d.tax ?? "", d.total ?? "", item.evidenceId ? "yes" : "no"]);
  }
  return table.map(row => row.map(praCsvCell).join(",")).join("\r\n") + "\r\n";
}
