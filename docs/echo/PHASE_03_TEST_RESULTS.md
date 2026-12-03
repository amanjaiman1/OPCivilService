# Phase 03 test results

All run on branch `feat/echo-phase-01-intelligence-foundation` on
2 December 2026, after the last code commit (e58896a).

| Gate | Command | Result |
|---|---|---|
| Types | `npx tsc --noEmit -p .` | clean |
| Lint | `npm run lint` | clean |
| Unit tests | `npm test` | **780/780** (695 after merging main, before Phase 03) |
| Text benchmark | `npm run echo:bench` | Phase 01/02 dev 86/86, held-out 118/118; Phase 03 dev 49/49, held-out 61/61 (first run 48/61) |
| Speech benchmark | `npm run echo:audio-bench -- --model whisper-base-int8 --threads 4` | Phase 02 set 41/60 (dev 17/26, held-out 24/34), 0 wrong valid, matching Phase 02; Phase 03 set 19/26, 0 wrong valid |
| Coverage matrix | `node --import tsx scripts/echo-coverage.ts --check` | up to date |
| Database | `npm run test:db` | all checks passed (sync safety, data guardian, popups, …) |
| Accounts e2e | `npm run test:e2e` | 24/24 |
| Dock e2e | `npm run test:e2e:dock` | 18/18 |
| Admin e2e | `npm run test:e2e:admin` | 37/37 (Data Guardian DG1–DG8 included) |
| Theme e2e | `npm run test:e2e:theme` | 16/16 |
| Popups e2e | `npm run test:e2e:popups` | 13/13 |
| Echo lab e2e | `npm run test:e2e:echo-lab -- --screenshots` | **15/15** (12 from Phase 02, 3 new) |
| Build | `npm run build` | compiled; First Load JS shared 104 kB |
| Bundle | `npm run perf:bundle` | passes after a fix to its report reader (e58896a); no Echo module in the app |
| Classes | `npm run check:classes` | no off-scale opacity utilities in 552 files |
| SEO | `npm run seo:audit:local` | passes; one expected note (/changelog noindex) |

## New Phase 03 tests

| File | Tests | Covers |
|---|---|---|
| `tests/echo-phase03-execution.test.ts` | 39 | the mandatory demo end to end; each module action through its trusted store action, verified in the store and the cloud (one test per action); no replay on resubmission, reload or another device; a change and its receipt in one write; personal words per account |
| `tests/echo-phase03-safety.test.ts` | 12 | approval expiry, the per-account lock, the device-day rule, receipts whose record changed, restores, tampered parameters, `pending_sync` and `conflicted`, writes that touch too much, receipt retention, diagnostics and diary privacy, the health permission, connected habits |
| `tests/echo-phase03-interpretation.test.ts` | 16 | captures, command patterns, near names, form defaults, mock marking, dates, the trailing-comma regression |
| `tests/echo-phase03-runtime.test.ts` | 8 | the runtime: off by default and the kill switch, the full flow with its receipt, account switches, never writing a real account, the confirmation contract and its words, registry v3 statuses, the coverage matrix |
| `tests/echo-benchmark.test.ts` | +3 | Phase 03 dev and held-out corpora; the audio corpora's shape |

Changed on purpose, each in its commit: two Phase 01 expectations (the
demo's history, and `pending_sync` when the cloud doesn't confirm) and the
registry test (fields written by more than one action).

## The lab, in Chromium

The three new scenarios:

- The spoken demo (Whisper base): one question, then 10 changes to 5
  modules, all `content_verified`, with 10 receipts.
- The typed demo, then the same request again: nothing applied twice.
- "Delete all my mocks" and an embedded instruction: both refused, and the
  account unchanged.

Screenshots: `evidence/phase03-voice-question.png`,
`phase03-voice-applied.png`, `phase03-demo-question.png`,
`phase03-demo-applied.png`, `phase03-refused.png`.

## Phase 03 commit checkpoint

| Commit | What |
|---|---|
| e7e678c | form rules moved into lib (so Echo and the forms share them) |
| 721bf99 | commands, dictated words and module handlers |
| 277d7b3 | durable receipts, approval expiry, one execution at a time |
| e49db06 | registry v3 |
| cff47eb | account runtime, confirmation contract, coverage matrix |
| d7a8989 | Phase 03 tests |
| ee0d7f6 | corpus v3 with its held-out first run |
| 5fa8b03 | fixes for what the held-out run found |
| de3fcc6 | trailing-comma fix found by the browser run |
| a372047 | Phase 03 audio corpus, first run |
| 72c442f | demo benchmark on the Phase 03 account |
| 37a0144 | lab: the Phase 03 pane and browser scenarios |
| e58896a | perf:bundle reader fix |
| (this commit) | Phase 03 documentation |
