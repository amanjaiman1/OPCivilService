# Project Echo — Agent Contracts

Nine agents, each a module with one job and a typed input and output. They
are internal code units, not services or models: no agent calls another
agent, the network or a model. The Echo Orchestrator (`orchestrator/index.ts`)
is the only caller, one agent at a time, in pipeline order. The same list is
exported at runtime as `AGENTS` (`agents/index.ts`).

Only the Distribution Agent writes, only through the action allowlist, and
only to a synthetic account in Phase 01.

## 1. Context Agent — `agents/context-agent.ts`, `context/index.ts`

| | |
|---|---|
| Does | Builds the `EchoContext` for one request: record names, indexes, fingerprints, the reference day |
| Input | `EchoRequest`, `EchoSnapshot`, the account's confirmed personal aliases, the language output (for the second pass) |
| Output | `EchoContext`, or `"scope_mismatch"` |
| Reads | The snapshot's listed collections (subjects, journal, revisions, plans, goals, habits, books); the Life Dashboard only when the request has `health` permission and a clause names a reading or a night |
| Never reads | The Personal Diary (the snapshot type has no place for it, and the copy takes listed collections only) |
| Refuses | A snapshot whose `accountId` differs from the request's scope |

Runs twice at most: without health readings (to give the Language Agent the
account's names), then with them if needed. Indexes and collection hashes
are cached by array identity: the store replaces an array when anything in
it changes, so the same array is the same records.

## 2. Language Agent — `agents/language-agent.ts`, `language/*`

| | |
|---|---|
| Does | Tokenises with offsets, reads amounts and dates, splits clauses, marks tense, negation, questions, markers and security flags |
| Input | Request text and reference time; the account's protected names and habit names |
| Output | `NormalizedInput`, or a refusal: `input_empty`, `input_too_long`, `too_many_clauses`, `interpretation_invalid` |
| Interpreter | Any `LanguageInterpreter`; Phase 01 ships `deterministicInterpreter` (`echo.rules/1`) |
| Trust | None: `validateInterpretation` checks every clause, span, amount and date against the text before use |

## 3. Intent Agent — `agents/intent-agent.ts`

| | |
|---|---|
| Does | Gives each clause an intent kind, a mode (add, set, unspecified, mark, correct, append) and a category |
| Input | A clause, the context |
| Output | `ClauseIntent` |
| Refuses | Destructive and bulk requests, other accounts, embedded instructions and markup (these refuse the whole request); questions and denials (clause only); mocks, mistakes, current affairs and links (not interpreted in Phase 01) |

| Said | Intent | Mode |
|---|---|---|
| "Add two hours of Polity." | `study.log` | add |
| "Set Polity study time to two hours." | `study.log` | set |
| "Change my History entry to Polity." | `study.correct` | correct |
| "I studied another two hours." | `study.log` | add |
| "I studied two hours in total." | `study.log` | set |
| "I studied Polity for two hours." | `study.log` | unspecified: reconciliation decides or asks |

## 4. Entity Agent — `agents/entity-agent.ts`, `entities/*`

| | |
|---|---|
| Does | Finds the subjects, topics, books, goals, milestones, habits, planned items and revision items a clause names, and gives each a role |
| Input | Clause, intent, context, the clause's date, entities named earlier in the request, a comparison budget |
| Output | `EntityResolution[]`: resolved, ambiguous, needs_confirmation or unknown, with ranked candidates |
| Never | Picks between candidates closer than 0.05 in the same tier; invents an id; matches a fuzzy spelling without a confirmation |

Evidence tiers, best first: exact name, personal alias, built-in alias,
context, words of the name, near spelling. Context means a subject named
earlier in the same request, the only subject the day already holds, or the
topic behind "it". A clause that names something unknown ("quantum physics")
gets `unknown_entity`, never a context fallback.

## 5. Field Mapping Agent — `agents/mapping-agent.ts`

| | |
|---|---|
| Does | Turns intent, amounts, dates and records into `MappedChange`s on registry fields; pairs durations with subjects; merges a bedtime and wake-up into one night; applies clarifications |
| Input | Clause, intent, entities, context, the request's clarifications |
| Output | `MappedChange[]`, `Notice[]` |
| Notices | `habit_updates_automatically`, `goal_measures_automatically`, `weekly_target_matches_topic`: where the app fills a value in itself, Echo writes nothing and says so |

## 6. Reconciliation Agent — `agents/reconciliation-agent.ts`

| | |
|---|---|
| Does | Measures each change against the record as it stands, with the request's earlier valid changes applied: existing, proposed and delta values, operation, execution parameters |
| Input | One `MappedChange`, the `VirtualState` |
| Output | `WorkItem` |
| Writes | Nothing; valid changes are added to the in-memory copy (`commitToVirtual`) |

| Existing | Said | Result |
|---|---|---|
| 180 min | "two more hours" | increment to 300 |
| 180 min | "make my total two hours" | replace with 120, flagged `reduces_existing_value` |
| none | "two hours" | create 120 |
| 120 min | "two hours" | noop, `already_recorded` |
| 180 min | "two hours" | ambiguous, with add and set options |
| two rows | "set to two hours" | invalid, `multiple_rows_for_subject` |

## 7. Validation Agent — `agents/validation-agent.ts`

| | |
|---|---|
| Does | Decides the proposal state: valid, invalid, ambiguous, needs_info, conflicting, duplicate, noop |
| Input | `WorkItem`, the virtual state, the request's permissions |
| Checks | Registry and allowlist; health and diary permissions; date in the future; the journal's 24-hour day and the Life Dashboard's ranges and whole numbers, run with the app's code on the record as it would be; sleep intervals; page counts; goal decimals; diary length |
| Refuses | Any value the store would silently round or clamp (`value_not_representable`, `exceeds_total_pages`) |

State precedence: invalid, conflicting, ambiguous, needs_info, duplicate,
noop, valid.

## 8. Distribution Agent — `agents/distribution-agent.ts`, `actions/*`

| | |
|---|---|
| Does | Applies approved proposals through the trusted store actions |
| Input | `EchoResult`, `EchoApproval`, `ExecutionTarget`, the idempotency ledger, an abort signal |
| Output | An outcome per approved proposal, and the writes made with the records as they were before |
| Refuses first | Non-synthetic targets (`production_execution_disabled`, `not_synthetic_account`), scope mismatches, duplicate ids, approvals that don't match the result's digest, an account switch (`account_changed`), cancellation |
| Then, per proposal | Not valid or not approved, not allowlisted (`unknown_action`), a dependency not approved or cyclic, already in the ledger (`already_applied`), a record changed since the proposal (`stale_precondition`) |

Writes are grouped per record (one per journal day, one per Life Dashboard
day) and run in Daily Capture's order: journal, life, roadmap, goals,
habits, books, diary. Writes are not atomic across records; each reports
its own outcome, and proposals built on a failed one fail with
`dependency_failed`.

## 9. Verification Agent — `agents/verification-agent.ts`

| | |
|---|---|
| Does | Reads every written record back; checks the approved value (study time to 0.01 minute) and that nothing else in the record changed beyond what the app derives; then flushes to the cloud and compares the cloud's copy |
| Input | The distribution result, the target |
| Output | Each outcome with `local` (verified, mismatch, superseded) and `remote` (verified, mismatch, not_confirmed, not_available) |
| States | `content_verified` only after the cloud copy was read back and matches; otherwise a correct local write stays `applied_locally`; a local mismatch is `verification_failed` |

## The Echo Orchestrator — `orchestrator/index.ts`

`propose(request, snapshot, { signal, session })` runs agents 1–7 and builds
proposals. `signal` cancels between stages. `session` is the signed-in
session as it is now: if the account or generation changed while the request
ran, the result is discarded (`stale_account`). `approve` is the confirmation
boundary. `execute(result, approval, target, { signal })` runs agents 8 and 9.
