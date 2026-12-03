/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — switches and limits
   Nothing Echo proposes can be executed against a real account: the
   Distribution Agent accepts only synthetic accounts
   (`SYNTHETIC_ACCOUNT_PREFIX`) while `productionExecution` is false.
   Both switches are literal types, so a code path that would need them
   on can't be written by accident.

   Phase 05 puts the workspace in the app for the interactive demo only
   (components/echo, NEXT_PUBLIC_ECHO_MODE=demo): its host turns Echo on
   for the demo's synthetic account and nothing else. Every other host,
   and anything without a host, stays off (`enabled`).
   ════════════════════════════════════════════════════════════════ */

export const ECHO_PHASE = 5 as const;

export const ECHO_CONFIG = {
  /** Off for every account unless a host says otherwise; in Phase 05 only the demo's host does, for its synthetic account. */
  enabled: false,
  /** Proposals can be executed only against synthetic accounts. */
  productionExecution: false,
} as const;

/**
 * Account ids that execution accepts in Phase 01. Real account ids are
 * Supabase UUIDs (or "local"), so they can never start with this.
 */
export const SYNTHETIC_ACCOUNT_PREFIX = "echo-synthetic:";

export function isSyntheticAccount(accountId: string): boolean {
  return typeof accountId === "string" && accountId.startsWith(SYNTHETIC_ACCOUNT_PREFIX) && accountId.length > SYNTHETIC_ACCOUNT_PREFIX.length;
}

/**
 * Bounds on one request. They are counts, not clock time, so the same input
 * and records always give the same result on any device.
 */
export const ECHO_LIMITS = {
  /** Longer input is refused, not truncated. */
  maxInputChars: 1200,
  maxTokens: 300,
  maxClauses: 12,
  maxProposals: 24,
  /** Ranked candidates kept for one mention. */
  maxCandidates: 5,
  /** Fuzzy string comparisons one request may make. */
  maxFuzzyComparisons: 4000,
  /** Longest phrase, in tokens, matched against a record's name. */
  maxMentionTokens: 7,
  /** Clarifications applied to one request. */
  maxClarifications: 12,
  /**
   * An approval is good for this long after the proposal it approves
   * (`approval_expired`): records change, and a yes given a while ago
   * shouldn't apply to them. Measured on the host's clock, which the
   * caller passes in; Echo reads none of its own.
   */
  approvalTtlMs: 15 * 60_000,
  /** How far the approving device's clock may run behind the proposing one's. */
  approvalSkewMs: 2 * 60_000,
} as const;

/** Edit distance allowed for a fuzzy match, by the length of the word. */
export function fuzzyBudget(length: number): number {
  if (length < 5) return 0;
  if (length < 9) return 1;
  return 2;
}
