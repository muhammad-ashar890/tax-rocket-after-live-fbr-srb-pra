import type { ReactNode } from "react";
import { notFound } from "next/navigation";

import { SALES_TAX_ENABLED } from "@/lib/feature-flags";

/**
 * Sales Tax module gate.
 *
 * Every route under /tax/sales-tax is wrapped by this layout, so switching
 * NEXT_PUBLIC_TAXROCKET_SALES_TAX_ENABLED off answers 404 for the whole
 * subtree — the module disappears from the app without a single file being
 * removed. A 404 (not a redirect) is deliberate: it does not leak that the
 * module exists. Enable it again from .env (then rebuild) when the module
 * goes live.
 */
export default function SalesTaxLayout({ children }: { children: ReactNode }) {
  if (!SALES_TAX_ENABLED) notFound();
  return <>{children}</>;
}
