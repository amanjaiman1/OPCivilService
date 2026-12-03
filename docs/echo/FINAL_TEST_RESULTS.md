# Final test results

Commits: `ae62625` is the Phase 06 code before main's home page merge; `ca04193` is that merge; **final** is the commit this document is in (the merge plus the Focus switch fix, the rollout matrix script and the documents). Chromium on Linux, headless, against the local mock database. Nothing ran against production.

## Passed

| Check | Result | Run on |
|---|---|---|
| Type check (`tsc --noEmit`) | 0 errors | final |
| Lint | 0 problems | final |
| `check:classes` | clean, 626 files | final |
| Unit tests (`tests/*.test.ts`) | 940 / 940, 85 files | final |
| `test:db` (schema, migrations applied twice, isolation, sync safety, Data Guardian, on PGlite) | all passed | final |
| Browser: Focus | 15 / 15 | final |
| Browser: dock | 18 / 18 | final |
| Browser: accounts | 24 / 24 | final |
| Browser: themes | 16 / 16 | final |
| Browser: Echo | 25 / 25 (all but the two screenshot-only scenarios) | `ca04193` |
| Browser: Echo with `--screenshots` | 27 / 27, 65 images in `evidence/phase05/` | `ae62625` |
| Browser: Echo off (`--off`) | 1 / 1 | `ca04193` |
| Browser: voice off (`--voice-off`) | 1 / 1 | `ca04193` |
| Browser: home page (main's new suite) | 15 / 15 | `ca04193` |
| Browser: creator page | 10 / 10 | `ca04193` |
| Browser: popups | 13 / 13 | `ae62625` |
| Browser: admin and Data Guardian (DG1–DG8) | 37 / 37 | `ae62625` |
| Browser: Echo lab (in-memory cloud, real sync engine) | 15 / 15 | `ae62625` |
| `seo:audit:local` | 0 failures, 0 warnings | `ae62625` |
| Regression corpora (`echo:bench`) | Phase 01–02 dev 86/86, held-out 118/118; Phase 03 dev 49/49, held-out 61/61; recall and precision 64/64 | `ca04193` |
| Phase 06 held-out, corrected, and fresh sets rerun | identical to the recorded runs apart from timings | `ca04193` |
| Switch matrix (`scripts/rollout-matrix.mjs`) | 13 combinations as designed | final |
| `npm audit` | 0 vulnerabilities | `ae62625` |

Main's merge changed only the home page, its tests and SEO helpers; the suites not rerun after it don't cover those files.

## Failed (measured results below target, not test failures)

| Measure | Result | Target |
|---|---|---|
| Typed held-out, first run | 65 / 85 exact (76.5%), 6 wrong valid proposals | 95% exact |
| Typed held-out, corrected, after fixes | 77 / 85 (90.6%), 0 wrong valid proposals | 95% exact |
| Fresh variations | 14 / 16, 0 wrong valid | — |
| Audio end to end (60 synthetic clips, Whisper base, English decoding) | 45 / 60; English 29/32; Hinglish 6/15; Hindi 1/3; 0 wrong valid | 90% for a released configuration |

Details: `FINAL_INTELLIGENCE_BENCHMARKS.md`, `FINAL_AUDIO_BENCHMARKS.md`.

## Skipped

| What | Why |
|---|---|
| Firefox and WebKit, in every suite that tries them | Not installed in the sandbox; each suite says "Not run" |

## Blocked (could not be run here)

| What | Why | Owner procedure |
|---|---|---|
| Real devices: Mac, Windows, phones | None available | `FINAL_DEVICE_COMPATIBILITY.md` |
| A real microphone | Chromium's fake audio device only | same |
| WebGPU | No GPU | same |
| Human, accented or noisy-room speech | No consented recordings | `RELEASE_BLOCKERS.md` |
| Real Supabase (Focus credits, sync between real devices) | Mock database only, by design | `../focus/FINAL_FOCUS_RELEASE.md` |
| Production backups and Data Guardian disaster recovery | Out of reach, and out of scope | `FINAL_DATA_GUARDIAN_COMPATIBILITY.md` |
