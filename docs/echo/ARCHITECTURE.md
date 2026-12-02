# Project Echo — Architecture (Phase 01)

Project Echo turns what a student says about their day ("Yesterday I studied
Polity for three hours, revised Fundamental Rights, drank another litre of
water and completed my weekly History objective") into field-level
proposals against their own DoOrDie records, and applies the ones they
approve through the app's existing store actions.

Phase 01 builds the foundation only. It is internal and inert:

- No page, component, route or other library module imports Echo.
  `tests/echo-isolation.test.ts` reads every import in `src/` to hold this.
- `ECHO_CONFIG.enabled` and `ECHO_CONFIG.productionExecution` are the literal
  `false` (`src/lib/echo/config.ts`).
- Execution is accepted only for synthetic accounts, whose ids start with
  `echo-synthetic:`. Real account ids are Supabase UUIDs and can't match.
- Echo uses no network, no model, no API key and no external service. It
  interprets with deterministic rules and reads no clock or randomness of
  its own.
- There is no new database, table, migration or dependency.

## The pipeline

```
input ─► language ─► context ─► intent ─► entity ─► mapping ─► reconciliation ─► validation ─► proposal
                                                                                                  │
                    ══════════ confirmation boundary: the person approves specific proposals ══════
                                                                                                  │
                                                         verification ◄─ distribution ◄─ approval ┘
```

`EchoOrchestrator.propose(request, snapshot)` runs everything above the
boundary. It reads and never writes. `approve(result, ids)` records the
person's yes to specific proposals. `execute(result, approval, target)`
runs distribution and verification for those proposals only.

| Stage | Agent | Module |
|---|---|---|
| context | Context Agent | `agents/context-agent.ts`, `context/index.ts` |
| language | Language Agent | `agents/language-agent.ts`, `language/*` |
| intent | Intent Agent | `agents/intent-agent.ts` |
| entity | Entity Agent | `agents/entity-agent.ts`, `entities/*` |
| mapping | Field Mapping Agent | `agents/mapping-agent.ts` |
| reconciliation | Reconciliation Agent | `agents/reconciliation-agent.ts`, `agents/work.ts` |
| validation | Validation Agent | `agents/validation-agent.ts` |
| distribution | Distribution Agent | `agents/distribution-agent.ts`, `actions/*` |
| verification | Verification Agent | `agents/verification-agent.ts`, `verification/lifecycle.ts` |
| all | Echo Orchestrator | `orchestrator/index.ts` |

Each agent's input, output and access are in [AGENT_CONTRACTS.md](AGENT_CONTRACTS.md).

## How a request flows

1. **Input.** The host passes an `EchoRequest`: text, a request id, the
   session's `{ accountId, generation }`, the reference time and zone, and
   permissions (`health`, `diary`). It also passes an `EchoSnapshot` of the
   signed-in account's records, read from the store the pages use.
2. **Context, first pass.** The snapshot must be for the request's account,
   or the request is refused (`scope_mismatch`). The account's record names
   become the language agent's vocabulary.
3. **Language.** Text is tokenised with offsets, numbers and units are read
   into canonical units (minutes, km, litres, kg, pages), relative dates are
   resolved in the request's zone, and the text is split into clauses at the
   words that name a kind of record. The output is validated against the
   text before anything reads it.
4. **Context, second pass.** If a clause names a Life Dashboard reading and
   the request may read health data, the Life Dashboard is loaded.
5. **Intent.** Each clause gets a kind (`study.log`, `life.measure`,
   `roadmap.complete`…) and a mode: add, set, or unspecified. Destructive,
   bulk, cross-account and instruction-like clauses refuse the whole request.
6. **Entities.** Names are matched to this account's records in evidence
   tiers. Close candidates come back ambiguous. Ids are never invented.
7. **Mapping.** Intents, amounts and records become field-level changes
   against the Universal Field Registry ([FIELD_REGISTRY.md](FIELD_REGISTRY.md)).
8. **Reconciliation.** Each change is measured against the record as it
   stands, with the request's earlier valid changes applied to a copy:
   create, increment, replace, already recorded, or ask.
9. **Validation.** The app's own rules run on the record as it would be
   (`prepareJournalDraft`, `entryFromDraft`, `checkSleep`, page counts),
   plus the allowlist and permissions. The result is a proposal state.
10. **Proposal.** Each change becomes an `echo.action/1` proposal with ids,
    preconditions, dependencies and, when valid, execution parameters
    ([ACTION_PROTOCOL.md](ACTION_PROTOCOL.md)).
11. **Approval.** The person approves specific valid proposals. The approval
    binds a digest of exactly what was shown.
12. **Distribution.** Approved proposals are applied through the same store
    actions the app's forms call, one write per journal day and per Life
    Dashboard day, in Daily Capture's order.
13. **Verification.** Every written record is read back and compared field
    by field. With a cloud available, the cloud copy is read back too.

## Determinism

The same request over the same records gives the same result, byte for
byte (`tests/echo-pipeline.test.ts`). Ids are hashes of their inputs
(`hash.ts`, cyrb53 over canonical JSON). Limits are operation counts, not
time: at most 1,200 characters, 300 tokens, 12 clauses, 24 proposals, 5
candidates per mention and 4,000 fuzzy comparisons per request
(`ECHO_LIMITS`). Longer input is refused, never truncated.

## Writing through the app's own paths

Echo has no write path of its own. The adapters (`actions/adapters.ts`) do
what each form does when it saves:

| Action | Trusted path |
|---|---|
| `journal.day.apply` | `prepareJournalDraft` → `saveJournalEntry`, then `markAccomplished` for a new day |
| `life.day.apply` | `draftFromEntry` → `entryFromDraft` → `upsertLifeEntry` |
| `roadmap.target.complete` | `saveJournalEntry({ weeklyTargets })` with the day's journal write, else `completeWeeklyTargets` |
| `goal.reading.log`, `goal.milestone.complete` | `applyGoalDraft` (Daily Capture's idempotent applier) |
| `habit.checkin.set` | `applyHabitDrafts` (Daily Capture's idempotent applier) |
| `book.progress.set` | `updateBookProgress`, after refusing a page the store would clamp |
| `diary.entry.create` | `saveDiaryEntry` with a deterministic id |

The preview the person sees and the write use the same pure functions
(`actions/apply.ts`), so what was shown is what is written.

The only change to existing code is that the journal day's rules moved from
the editor component to `src/lib/journal-draft.ts` (`emptyEntry`, `toDraft`,
`recordedSleepFor`, `prepareJournalDraft`, `MAX_DAY_STUDY_HOURS`). The
editor and `src/components/journal/constants.ts` re-export the old names, and
behaviour is unchanged (`tests/journal-draft.test.ts`). The move lets Echo
reuse the rules without importing a component or restating them.

## Size

`src/lib/echo` is 37 files and 8,128 lines of TypeScript. Tests, fixtures,
corpus and scripts add 2,386 lines. The app bundle is unchanged: all 90
routes build to the same sizes as `main`, with 103 kB of shared JS
([TEST_RESULTS.md](TEST_RESULTS.md)).

## Related documents

- [AGENT_CONTRACTS.md](AGENT_CONTRACTS.md): the nine agents
- [FIELD_REGISTRY.md](FIELD_REGISTRY.md) and [FIELD_COVERAGE_MATRIX.md](FIELD_COVERAGE_MATRIX.md)
- [ACCOUNT_CONTEXT_MODEL.md](ACCOUNT_CONTEXT_MODEL.md)
- [ACTION_PROTOCOL.md](ACTION_PROTOCOL.md)
- [DATA_OWNERSHIP_AND_RELATIONSHIPS.md](DATA_OWNERSHIP_AND_RELATIONSHIPS.md)
- [PRIVACY_AND_SECURITY.md](PRIVACY_AND_SECURITY.md)
- [INTELLIGENCE_BENCHMARKS.md](INTELLIGENCE_BENCHMARKS.md) and [TEST_RESULTS.md](TEST_RESULTS.md)
- [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md)
- [PHASE_02_INTEGRATION_GUIDE.md](PHASE_02_INTEGRATION_GUIDE.md)

## Phase 02

Local speech in front of this engine: capture, a Whisper recogniser in a
worker, the voice session and the developer lab. See
[PHASE_02_ARCHITECTURE.md](PHASE_02_ARCHITECTURE.md). The engine gained
general rules (Hindi tense, particles, coordinated objects, decimals, date
pieces, goal precedence); its contracts are unchanged.
