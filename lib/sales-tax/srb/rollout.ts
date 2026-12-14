/** Server-only rollout gate for newly introduced user-reported status and evidence mutations. */
export function isSrbStatusEvidenceMutationEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const configured = env.SRB_STATUS_EVIDENCE_ENABLED?.trim().toLowerCase();
  if (configured === "true") return true;
  if (configured === "false") return false;
  // Fail closed in production. Local development and synthetic tests retain the
  // established behavior unless explicitly disabled.
  return env.NODE_ENV !== "production";
}

export const SRB_STATUS_EVIDENCE_DISABLED_MESSAGE =
  "SRB status and evidence updates are temporarily paused. Existing records remain available for review.";
