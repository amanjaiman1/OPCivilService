# Final security review

## Execution boundary

Every executable proposal is account-bound (scope with generation), target- and date-bound (record key, preconditions as fingerprints), typed (allowlisted action with schema-validated parameters), explicitly approved (pointer or keyboard, within 15 minutes, digest over exactly what was shown), versioned (registry version), replay-protected (ledger and receipts) and revalidated before execution (preconditions re-read, parameters re-validated). Tested in `echo-execution`, `echo-phase03-execution`, `echo-phase03-safety` and `echo-security` (unknown actions, unknown fields, foreign entity ids, sensitive fields without permission, modified quantities and fingerprints, wrong dependencies, stale scope, expired approvals, recomputed digests over changed parameters, bulk and destructive requests).

**The digest is not authentication.** It detects a proposal changed after it was shown. Authority comes from the session, the host's switches, and for real accounts it would have to come from Supabase RLS and the server. No service-role key reaches the browser; no execution endpoint exists.

## Account isolation

- The scope comes from the session only; nothing said can choose an account (tested).
- A snapshot from another account is refused before anything is read; an account switch during proposing, approval or execution discards or stops it (tested).
- Personal words are per account (tested). The workspace's controller is created per account and disposed on switch or sign-out.
- In the browser: a signed-in account gets no Echo at all; the demo host re-checks its isolation before every step.

**Zero isolation failures in the tests run.** Not tested: switching accounts during a model download or a Focus save across two real cloud accounts at once (Echo can't run for cloud accounts).

## Findings this phase

Five interpretation defects that would have produced valid proposals for the wrong thing (P1, now fixed with tests: `ISSUE_REGISTER.md` #3–#7). One rollout control that failed open: a mistyped `NEXT_PUBLIC_FOCUS_MODE` turned Focus on for every account (P1, fixed with a test: #19). No P0 found. Open P1s block only real-account execution (#11 runtime kill switch, #12 server-authoritative receipts) and the independent recovery check (#13).

## Rollout controls

Each switch was resolved from `next.config.mjs` itself for 13 combinations (`node scripts/rollout-matrix.mjs`, `evidence/phase06/rollout-matrix.md`): every unknown value is off with a warning, Hindi and Hinglish voice values are off, voice off or Echo off serves `microphone=()` on every page, and nothing set on production serves Focus off, Echo off and `microphone=()`. Verified in the browser for the Echo-off and voice-off builds (`npm run test:e2e:echo -- --off`, `-- --voice-off`).
