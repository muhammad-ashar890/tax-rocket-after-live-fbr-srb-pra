/**
 * Stable identifiers for the existing monthly PRA wizard.
 *
 * Labels and ordering still describe the current preparation-only UI. Keeping
 * the identifiers separate allows subsequent PRA-only phases to restructure
 * screens without changing FBR/SRB wizard constants or relying on numeric
 * offsets spread through PraReturnFlow. This module does not decide whether a
 * step is legally complete, calculate tax, or authorise filing.
 */
export const PRA_WIZARD_STEPS = [
  { id: "business", label: "Business details" },
  { id: "authorities", label: "Authorities" },
  { id: "month", label: "Return month" },
  { id: "setupReview", label: "Review" },
  { id: "sales", label: "Sales invoices" },
  { id: "purchases", label: "Purchase invoices" },
  { id: "checks", label: "Check problems" },
  { id: "bankEvidence", label: "Bank verification & evidence" },
  { id: "figures", label: "Your figures" },
  { id: "returnReview", label: "Review return" },
  { id: "handoff", label: "PRA Connect" },
] as const;

export type PraWizardStepId = (typeof PRA_WIZARD_STEPS)[number]["id"];

/** Throws on a missing step rather than navigating to a wrong numeric slot. */
export function praWizardStepIndex(id: PraWizardStepId): number {
  const index = PRA_WIZARD_STEPS.findIndex((step) => step.id === id);
  if (index < 0) throw new Error(`Unknown PRA wizard step: ${id}`);
  return index;
}
