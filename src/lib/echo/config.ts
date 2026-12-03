/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — switches and limits
   No constant here lets Echo write to a real account. The Distribution
   Agent executes against two kinds of target only:

     synthetic  an id with `SYNTHETIC_ACCOUNT_PREFIX` (the interactive
                demo's sample, the tests): written in memory
     account    a signed-in account, through a working copy that only
                the server can turn into a change: the account host
                (components/echo/account-host.ts) saves it with
                `echo_commit`, which checks the account's runtime
                controls (Admin Center: who has Echo, typed, voice,
                saving) and the account's version itself, and writes
                the change and its receipts together or not at all

   A target of any other kind ("production") is refused, and so is an
   account target without that server behind it. The switches are
   literal types, so a code path that would need them otherwise can't
   be written by accident.

   The workspace is offered by the host: the demo's to its synthetic
   account (NEXT_PUBLIC_ECHO_MODE=demo or on), the account host to a
   signed-in account when the build offers Echo (NEXT_PUBLIC_ECHO_MODE=on)
   and the Admin Center has turned it on for that account. Every other
   host, and anything without a host, stays off (`enabled`).
   ════════════════════════════════════════════════════════════════ */

export const ECHO_PHASE = 5 as const;

export const ECHO_CONFIG = {
  /** Off for every account unless a host says otherwise. */
  enabled: false,
  /**
   * Off: nothing executes against a real account on the client's say-so. A
   * real account is written only through an account target, whose save the
   * server authorises (`echo_commit`), never by this flag.
   */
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
