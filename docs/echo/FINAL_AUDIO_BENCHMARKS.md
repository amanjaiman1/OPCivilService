# Final audio benchmarks

## What was measured, and what wasn't

- **Measured:** the approved model (Whisper base, int8) with English decoding, on the final Phase 06 engine, end to end: audio → transcript → proposals, scored as passed only if the proposals are exactly right. `npm run echo:audio-bench -- --model whisper-base-int8 --language en --set all`; raw results in `docs/echo/evidence/phase06/audio-whisper-base-int8-en.json`.
- **The corpus is synthetic speech** (Kokoro-82M voices, some noise mixed in; `tests/echo/audio/`). It was built in earlier phases, so it is regression evidence, not a fresh held-out set.
- **Not measured:** human-read recordings, natural conversational speech, real Indian-accented English, genuine Hindi or Hinglish speakers. None were available with consent, and none were collected.

## Results (60 clips)

| Group | End-to-end passed |
|---|---|
| English, synthetic voices | 29 / 32 (90.6%) |
| English, Hindi-accented synthetic voices | 6 / 6 |
| Hinglish | 6 / 15 (40%) |
| Hindi | 1 / 3 |
| Silence / no speech (correctly nothing) | 3 / 4 |
| With babble noise | 1 / 3 |

| Measure | Dev (26) | Held-out (34) |
|---|---|---|
| Passed | 19 | 26 |
| Word error rate | 36.5% | 41.1% |
| Amounts preserved | 25 | 30 |
| **Wrong valid proposals** | **0** | **0** |
| Median real-time factor | 0.55 | 0.53 |
| Median recognition | 1.89 s | 1.93 s |

High word error rates come mostly from Hindi and Hinglish clips decoded as English. On English clips the critical values (subjects, durations, pages, water) were kept in 29 of 32.

## In the browser

Chromium (WebAssembly, one thread, no GPU): install from local files and start in about 4 s; the committed clip "Yesterday I studied two more hours of Polity." transcribed as "Yesterday, I studied two more hours of polity." and became a valid study change for yesterday (`tests/e2e/echo.e2e.mjs`).

## Decisions

- **English voice:** meets 90% end-to-end only on synthetic speech, and below 95% on critical values counted per clip. No real voices tested. **Demo only, with mandatory transcript review. Not for general release.**
- **Hindi and Hinglish voice:** far below target. **Off; no build switch can enable them** (`resolveEchoVoice`). Typed Hindi and Hinglish stay available.
- Numbers are never repaired by guessing; an uncertain amount is shown in the transcript for the person to correct, and "two or three" asks.
