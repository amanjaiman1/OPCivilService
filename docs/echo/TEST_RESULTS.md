# Project Echo — Test Results (Phase 01)

Run in the development sandbox on 2 December 2026 (UTC), Node v22.23.4,
TypeScript 5.9.3, Next.js 15.5.29, on branch
`feat/echo-phase-01-intelligence-foundation`. Baseline figures are from
`main` at `1dc5e79`, before any Echo change.

## Summary

| Check | Baseline (`main`) | This branch |
|---|---|---|
| `npx tsc --noEmit` | 0 errors | 0 errors |
| `npm run lint` | clean | clean |
| `npm run check:classes` | 423 files, clean | 461 files, clean |
| `npm test` | 473 / 473 | **573 / 573** (100 new) |
| `npm run echo:bench` | – | dev 86/86, held-out 115/118 (3 recorded), security 35/35 |
| `npm run build` | 90 routes, 103 kB shared | 90 routes, 103 kB shared, **no route changed size** |
| `npm run test:e2e` (accounts) | – | 24 / 24 |
| `npm run test:e2e:dock -- --no-build` | – | 15 / 15 |
| `npm run test:e2e:admin -- --no-build` | – | 37 / 37 |
| `npm run test:db` | – | all checks passed, 22 migrations (none added) |

## New tests

| File | Tests | Covers |
|---|---|---|
| `tests/echo-registry.test.ts` | 9 | Registry ids, storage keys, audit both ways, allowlist both ways, limits from `LIFE_INPUTS` and `MAX_DAY_STUDY_HOURS`, privacy classes, derived fields, production off |
| `tests/echo-language.test.ts` | 17 | Durations in English, Hindi and Devanagari; distances, volumes, weights; increments; unsupported units; clock times; relative dates in two zones; kal/parso; dates never guessed; clauses; diary; questions and denials; interpreter validation; offsets |
| `tests/echo-entities.test.ts` | 12 | Exact names, abbreviations, Hindi names, similar topics, similar goals, unknown names, near spellings, context references, topic → subject, personal aliases per account, determinism, bounded distance |
| `tests/echo-pipeline.test.ts` | 20 | The five intent distinctions, 180 → 300 and 180 → 120, create, already recorded, add-or-set clarification, another litre, the demo, conflicts, corrections, the 24-hour day, duplicates, revisions, notices, goals, habits, books, planned items, readings and nights, health permission, ambiguous dates, dependencies, byte-for-byte determinism, clarifications that can't target automatic habits or measured goals |
| `tests/echo-security.test.ts` | 10 | 26 malicious inputs, fail-closed requests, a snapshot from another account, scope from the session only, an account switch while proposing, the diary, diagnostics, a lying interpreter, input limits, record ids |
| `tests/echo-execution.test.ts` | 16 | The demo through the real store and the real sync engine to `content_verified`; a new day; retry after a partial failure; resubmission; stale preconditions; duplicate ids; dependencies; unapproved proposals; tampered approvals and registry versions; unknown actions; production and real accounts; account switch; verification failure; an unconfirmed cloud; cancellation; the diary; ecosystem regression |
| `tests/echo-isolation.test.ts` | 5 | Nothing imports Echo; Echo imports store, sync and session as types only; no network, storage, environment, eval, randomness or clock; no AI dependency; Echo off |
| `tests/echo-benchmark.test.ts` | 4 | Dev 100%; held-out failures only the recorded ones; security zero failures; latency bounds |
| `tests/journal-draft.test.ts` | 7 | The journal rules moved to `lib/journal-draft.ts`: same functions, defaults, rows and rounding, 24 hours and no future, sleep from the check-in, blank text, drafts |

`tests/echo-isolation.test.ts` was checked against a deliberate violation (a
component importing Echo, an Echo file calling the store): it failed on
both, and the probes were removed.

## The brief's test categories

| Category | Where |
|---|---|
| Reconciliation: add 2 h, replace the total, create, another litre, correct the subject | `echo-pipeline`: "five ways…", "180 minutes of Polity…", "nothing there yet…", "another litre…"; `echo-execution`: the demo |
| Entities: exact, abbreviations, Hindi/Hinglish, similar topics, similar goals, unknown, context-dependent references | `echo-entities`, one test each |
| Multi-module input | `echo-pipeline` "the demo…"; `echo-execution` "the demo end to end…" and "ecosystem regression…" |
| Numbers: 3½ h, 1 h 45 m, dedh, dhaai, teen ghante bees minute, half litre, two additional km, yesterday/tomorrow/last Monday, overnight and midnight | `echo-language`: durations, Hindi, distances, increments, dates, clock times; `echo-pipeline`: nights |
| Contradictions and ambiguity | `echo-pipeline`: conflicts, add-or-set, ambiguous dates, corrections |
| Account isolation and security: two accounts with different aliases, malicious requests, embedded commands, account switch mid-run, stale context, diary exclusion | `echo-entities` "personal aliases…"; `echo-security` (all); `echo-execution` "a record that changed…", "an account switch…" |
| Execution safety: duplicate ids, retry after partial failure, stale preconditions, conflicts, unapproved execution, unknown action, production disabled, verification failure | `echo-execution`, one test each |
| Ecosystem regression | `echo-execution` "ecosystem regression…"; the full suite (573); the three e2e suites |

## End-to-end

The accounts suite builds the app against the local mock Supabase and runs
24 scenarios in Chromium (registration, isolation between accounts, two
devices, sync, files, sleep, themes, the roadmap, sign-out, recovery,
backups). The dock (15) and admin and Data Guardian (37) suites ran on the
same build. All passed. They exercise the journal editor, whose save path
now calls `prepareJournalDraft` in `lib/journal-draft.ts`.

## Bundle

`next build` lists the same 90 routes with the same page and first-load
sizes as `main`, and 103 kB of shared JS. No page or component imports Echo,
so none of its code is in any bundle.

## Phase 02

[PHASE_02_TEST_RESULTS.md](PHASE_02_TEST_RESULTS.md): 654/654 tests,
held-out 118/118, the lab's browser test 12/12.
