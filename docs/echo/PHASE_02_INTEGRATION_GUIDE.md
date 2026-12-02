# Project Echo — Phase 02 Integration Guide

Phase 01 is a closed engine with tests. This guide lists what Phase 02 has
to build, decide and keep, to put it in front of students safely. Nothing
here is done yet.

## What must not change

- Every proposal waits for an explicit approval of that proposal. No path
  applies anything without one.
- Writes go only through the action allowlist and the app's trusted store
  actions (`actions/adapters.ts`). No new write path, no direct `setState`.
- The scope comes from the session, never from what was said. Keep the
  generation check before every write.
- The diary is never read. Diary writing needs its own permission and an
  explicit request.
- Diagnostics stay codes and counts.
- Same input, same records, same result: keep interpreters behind
  `validateInterpretation`.

## 1. Wiring a request

```ts
import { EchoOrchestrator } from "@/lib/echo";

const echo = new EchoOrchestrator({ ledger, personal });   // one per signed-in session
const s = useChronicle.getState();
const snapshot = {
  accountId,                                              // from the account session
  profile: { timezone: s.profile.timezone, weekStart: s.profile.weekStart, timeFormat: s.profile.timeFormat },
  subjects: s.subjects, journal: s.journal, revisions: s.revisions, plans: s.plans,
  goals: s.goals, habits: s.habits, books: s.books,
  ...(permissions.health ? { lifeLog: s.lifeLog } : {}),  // never s.reflections
};
const result = await echo.propose(
  { requestId, scope: { accountId, generation }, text, source, reference: { now, timeZone, weekStart, timeFormat }, permissions },
  snapshot,
  { signal, session: { accountId: () => currentAccountId(), generation: () => currentGeneration() } },
);
```

- Pass the store's own arrays (not copies): the context caches by array
  identity.
- `generation` must change whenever the session's account changes. The
  account session (`src/components/account/account-session.tsx`) is the place to
  keep it.
- `reference.timeZone` should be the zone the person's days are counted in.
  Today the app counts days by the device clock and keeps
  `profile.timezone` for push only; decide which Echo follows and make the
  store actions it calls agree (see the device-clock limitation).

## 2. The confirmation UI

For each proposal, show the record, the value before and after, the delta,
the date and its evidence, the warnings (especially
`reduces_existing_value`), the downstream effects, and the source words
(`source.span`). For `ambiguous` and `needs_info`, show the `options`; send
the answer back as `clarifications` on the same request id. Approve with
`echo.approve(result, ids, now)`, and only ids the person chose. Respect
`dependsOn`: approving a proposal selects what it builds on.

Show `notices` (a connected habit or measured goal fills in by itself) and
`unresolved` (what wasn't recorded, and why). A `refused` result needs a
clear reason; for security refusals, don't echo the refused text back as if
it were a request.

## 3. Production execution

Before `ECHO_CONFIG.productionExecution` can become `true`:

1. **A durable ledger**, per account, synced with the account (so another
   device knows a key was applied), replacing `MemoryLedger`.
2. **A production target**: `ExecutionTarget` gains a real implementation
   with the live store port, the session generation, and `flush` /
   `readRemote` from the sync engine (`SyncEngine.flush` and a fresh
   `fetch`), so writes can reach `content_verified`.
3. **Review the allowlist** action by action with the owners of each
   module. Start with the journal and the Life Dashboard.
4. **Change the literal** in `config.ts` and the isolation test together, in
   a change reviewed on its own. Keep a remote kill switch, for example a
   feature flag in `src/lib/features.ts`, that turns execution off
   without a release.
5. **Device clock alignment** for `completeWeeklyTargets`, the revision
   queue and book completion, or document the behaviour to students.

## 4. Speech

A recogniser plugs in behind `LanguageInterpreter`
(`language/interpreter.ts`): `interpret({ text, reference, protectedNames,
anchorNames, maxClauses }) → NormalizedInput`. The text should be the
transcript; `InputSource` records the provider and per-segment confidence.
Confidence is recorded, never used to authorise. Keep the on-device
requirement: no audio or text leaves the device. Every interpreter's output
goes through `validateInterpretation`; a model that returns spans or values
not in the text is refused (`interpretation_invalid`).

## 5. Personal aliases

Decide where confirmed aliases live (the account's synced profile is the
natural place) and keep the rules: per account, confirmed only, exportable,
deletable, capped. Suggest an alias after a clarification picks a record
("You said 'Laxmi'. Use it for Indian Polity from now on?").

## 6. Extending coverage

Add a field the way [FIELD_REGISTRY.md](FIELD_REGISTRY.md) describes:
registry, audit, allowlist, adapter, version bump, tests and corpus cases.
Good next candidates: journal wins and lessons (append-only text), mistakes
(a structured record from a few fields), and current-affairs items.

## 7. Tests to keep green

- `tests/echo-isolation.test.ts` will fail the moment a page imports Echo.
  Phase 02 changes it deliberately: allow the one integration module, keep
  every other rule.
- `npm run echo:bench`: dev 100%, security zero failures, held-out failures
  only those recorded.
- Add an end-to-end scenario in `tests/e2e/` once there is UI: propose,
  approve, see the record in the journal, sign out and back in on another
  device and see it there.

## 8. Rollout

1. Staff accounts with synthetic data, behind a flag.
2. Opt-in students, typed input only, journal and Life Dashboard fields.
3. Then speech, then more fields, each step with its own review of
   [PRIVACY_AND_SECURITY.md](PRIVACY_AND_SECURITY.md).

## Status (Phase 02 done)

Section 4 (speech) is built: [PHASE_02_ARCHITECTURE.md](PHASE_02_ARCHITECTURE.md).
The rest of this guide (confirmation UI, production execution, aliases,
rollout) carries on in [PHASE_03_INTEGRATION_GUIDE.md](PHASE_03_INTEGRATION_GUIDE.md).
