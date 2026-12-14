/**
 * PRA rollout boundary.
 *
 * The preparation workspace is enabled as a local, non-filing workbench. The
 * legal rule engine and every tax outcome remain deliberately disabled until
 * current authority-specific sources and expert sign-off are available.
 */
export const PRA_PREPARATION_WORKSPACE_ENABLED = true;
export const PRA_TAX_RULES_ENABLED = false;
export const PRA_RETURN_CALCULATION_ENABLED = false;
export const PRA_PAYMENT_ENABLED = false;

export const PRA_PREPARATION_NOTICE =
  "Preparation only — no return calculation, tax eligibility decision, deadline validation, return filing or payment is performed. Optional scenarios are illustrative only.";
