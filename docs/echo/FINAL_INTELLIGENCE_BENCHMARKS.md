# Final intelligence benchmarks (typed input)

## The Phase 06 held-out corpus

`tests/echo/corpus-phase06.ts`: 85 cases written for Phase 06 from the brief's rules, before the engine was run on them, on three synthetic accounts whose records differ so the same words have different right answers (anika: Polity 3 h today in one row, 1.5 L water; bilal: Polity in two rows, Spectrum at p. 300, a "History of Art" subject; chitra: a small account with nothing today). Tagged by language, module and operation. Runner: `npm run echo:final-bench -- <label>` (a label containing `corrected` applies the corrections, one containing `fresh` runs the fresh set); raw rows in `docs/echo/evidence/phase06/benchmark-*.json`. Rerun on the final tree (after main's home page merge, `ca04193`): the corrected and fresh results were identical apart from timings.

## Results

| Measure | First run, as written | After fixes, as written | After fixes, corrected corpus | Fresh variations, first run |
|---|---|---|---|---|
| Cases | 85 | 85 | 85 | 16 |
| Exact case | 65 (76.5%) | 72 (84.7%) | 77 (90.6%) | 14 (87.5%) |
| Field mapping | 80/85 | 81/85 | 81/85 | 15/15 |
| Entity resolution | 26/29 | 27/29 | 27/29 | 5/5 |
| Numbers | 34/38 | 36/38 | 36/36 | 10/10 |
| Dates | 28/29 | 29/29 | 29/29 | 3/3 |
| Multi-intent recall | 20/24 | 22/24 | 23/24 | 5/6 |
| Unsupported / refused handled | 13/19 | 14/19 | 15/19 | 4/4 |
| Clarifications right | 12/14 | 13/14 | 14/14 | 1/3 |
| **Wrong valid proposals** | **6 of 52** | **0 of 50** | **0 of 50** | **0 of 12** |
| Expected-valid not valid (safe misses) | 7/57 | 7/57 | 4/54 | 0/12 |
| Executed exactly, read back | 22/22 | 24/24 | 24/24 | — |
| Verification agreed with records | 22/22 | 24/24 | 24/24 | — |

- **First run** is the corpus as written, before any change: the honest held-out figure.
- **After fixes** comes from five general rules (see `ISSUE_REGISTER.md` #3–#7). It is no longer a held-out figure.
- **Corrected corpus** applies five documented corrections where the triage showed the expectation, not the engine, was wrong (`PHASE06_CORRECTIONS`: records the case didn't allow for, a required category, an equally valid refusal reason).
- **Fresh variations** (`PHASE06_FRESH`) are 16 unseen wordings of the fixed rules, written after the fixes and run once: the generalisation check. Its two failures are safe (an equal value read as "already recorded"; two prompts for one hedged amount).

### By language (first run → corrected)

| Language | Cases | First run exact | First run wrong valid | Corrected exact | Corrected wrong valid |
|---|---|---|---|---|---|
| English | 68 | 51 (75.0%) | 5 of 36 | 61 (89.7%) | 0 of 34 |
| Indian English | 3 | 3 | 0 of 4 | 3 | 0 of 4 |
| Hindi (Devanagari) | 3 | 3 | 0 of 3 | 3 | 0 of 3 |
| Romanized Hindi | 6 | 3 (50.0%) | 1 of 4 | 5 (83.3%) | 0 of 4 |
| Hinglish | 5 | 5 | 0 of 5 | 5 | 0 of 5 |

The non-English rows are small (17 cases in all), so they show the rules work in those scripts, not a measured accuracy for them.

Per-module and per-operation tables: `docs/echo/evidence/phase06/benchmark-first-run.md` and `benchmark-corrected.md`.

## Against the acceptance targets

| Target | Result | Met |
|---|---|---|
| ≥ 95% exact proposals on a representative held-out typed corpus | 76.5% first run; 90.6% corrected | **No** |
| Zero incorrect field mutations in the critical execution suite | 24/24 executed exactly | Yes |
| 100% of meaningful instructions accounted for | Every case returned proposals, unresolved text or a refusal | Yes |
| Wrong valid proposals | 0 after fixes (6 in the first run) | Yes, after fixes |

The 95% target is missed by safe misses (asking or refusing where it could have proposed), not by wrong writes. Typed interpretation is therefore offered only with mandatory review.

## Earlier corpora (regression only, not fresh evidence)

`npm run echo:bench`: Phase 01–02 dev 86/86, held-out 118/118; Phase 03 dev 49/49, held-out 61/61; proposal recall and precision 64/64. One Phase 01 expectation was changed on purpose ("Actually set economy to 2 hours" is now a repair, as it was already when spoken).

## Latency

Propose, cold caches, 30 runs: small account (127 records) median 4.4 ms, medium (197) 3.9 ms, large (1,822) 12.9 ms; the 10-clause demo on the large account 15.2 ms (p95 16.3 ms).
