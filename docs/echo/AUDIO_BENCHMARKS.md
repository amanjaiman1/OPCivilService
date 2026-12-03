# Project Echo — Audio Benchmarks

Measured on 2 December 2026 in the development sandbox: 8 CPU cores,
30 GB RAM, no GPU, Node 22, onnxruntime-web 1.31.1 on WebAssembly (SIMD,
threads). Results files: `.echo-cache/results/` (gitignored); the
held-out first run is kept apart in `.echo-cache/results/first-run/`.

## What is measured

- **End to end** (`npm run echo:audio-bench`): 60 synthetic clips
  (`tests/echo/audio/corpus.ts`), 26 development and 34 held-out, spoken by
  Kokoro-82M voices: English (US/UK voices), English read by Hindi voices
  (labelled `en-hi-voice`, an accent proxy only), Hindi/Hinglish written in
  Devanagari, and silence/noise. Each clip runs voice activity detection,
  the recogniser, spoken repairs and the full Echo pipeline on a synthetic
  account. **A clip passes only if its proposals are exactly the expected
  ones.** A *wrong valid proposal* is a valid proposal that no expected
  proposal matches in field, value, record, date and operation.
- **Real speech** (`npm run echo:fleurs`): Google FLEURS test split, the
  first 40 sentences of `hi_in` and of `en_us` (one recording each, chosen
  by file name), language detected as the app does. WER and CER after
  lower-casing and removing punctuation; for Hindi also *script-neutral*
  rates (both sides transliterated to one Latin spelling), since a
  recogniser that writes "dhai ghante" for "ढाई घंटे" said the right words.

Configuration for every number below: language detected among English and
Hindi, output limited to Latin and Devanagari, the exam-vocabulary prompt
for English speech only, greedy decoding.

## Development set: choosing the configuration (26 clips)

| Model | No prompt | English prompt for all | Prompt per language (final) |
|---|---|---|---|
| tiny | — | — | 14/26 |
| base | 17/26 | 17/26 | 16/26 → 17/26 after the fixes below |
| small | 16/26 | 21/26 | 20/26 → 19/26 after the fixes below |

The English prompt fixed vocabulary ("Laxmikanth", "CSAT") but made base
**translate** Hindi speech into English ("Today, I completed the Fundamental
Rights, which I studied for 3 hours"), and a Hinglish prompt made both
models put commas between words. The final configuration prompts English
speech only. Limiting output to Latin and Devanagari stopped base writing
Hindi in Urdu script (before: "دے رہ گھنٹا پولیٹی"; after: "Dheera Ghanta
Paleti").

## Held-out set: first run, frozen pipeline (34 clips)

Run once, after the configuration was frozen, before any change prompted by it.

| Model | Passed | English (18) | en-hi-voice (4) | Hinglish (7) | Hindi (3) | Silence (2) | WER | CER | Wrong valid proposals |
|---|---|---|---|---|---|---|---|---|---|
| tiny | 22 | 17 | 3 | 1 | 1 | 0 | 42.3% | 37.0% | **2** |
| base | 24 | 17 | 4 | 1 | 1 | 1 | 38.2% | 35.3% | **1** |
| small | 22 | 17 | 3 | 1 | 0 | 1 | 27.4% | 16.2% | 0 |

The three wrong valid proposals:

| Model | Clip | Heard | Proposed | Cause |
|---|---|---|---|---|
| tiny | heldout-034 "Slept at eleven thirty… woke up at six" | "Sliped out 11, 30 last night and woke up at 6." | wake time 06:00 | partial but true: the wake time is right, the bedtime was lost |
| tiny | heldout-055 "…और चार किलोमीटर रनिंग की" | "…8kms running ki" | run 8 km | **recognition error**: "chaar" (4) heard as 8 |
| base | heldout-055 | "Kaldair Ghanta, Economy Revived ki 8-4 Kilometre Raninki." | goal "Economy lectures" = 8 | **pipeline error**: a bare number next to "Economy" was read as the goal's progress |

## After the fixes (same clips, second run)

General rules added after the first run (none matches a clip's words):
a bare number is a goal's progress only when the goal is what the words
name best; a date-only piece cut off by a comma belongs to the next
clause; voice activity counts a run's loud frames only (a click isn't
speech); "also" after a repair cue is an addition.

| Model | Dev | Held-out | Wrong valid (held-out) | Median recognition | Real-time factor | Load | Peak memory (process) |
|---|---|---|---|---|---|---|---|
| tiny | 14/26 | 22/34 | 2 (the two above) | 0.6 s | 0.18 | 0.8 s | 763 MB |
| base | 17/26 | 24/34 | **0** | 1.2 s | 0.34 | 1.0 s | 830 MB |
| small | 19/26 | 22/34 | **0** | 3.4 s | 0.96 | 1.7 s | 1,348 MB |

Four threads, one process at a time. Clips are 2–6 s. Peak memory is the
whole Node process (pipeline included).

## Real speech: FLEURS (40 sentences per language)

| Model | en_us WER | en_us CER | hi_in WER | hi_in CER | hi_in script-neutral CER | Language detected right |
|---|---|---|---|---|---|---|
| tiny | 37.9% | 24.0% | 113% | 108% | 74.3% | en 40/40, hi 39/40 |
| base | 8.8% | 3.4% | 102% | 109% | 48.1% | en 40/40, hi 39/40 |
| small | 6.3% | 2.8% | 61.9% | 35.3% | 28.9% | en 40/40, hi 40/40 |

Hindi rates above 100% mean insertions as well as substitutions. Base
writes Hindi in Latin letters under the script limit, which the plain
rates count as wrong and the script-neutral rate doesn't.

## In the browser (the lab, Chromium, headless)

From `npm run test:e2e:echo-lab`, WebAssembly with 4 threads (the sandbox
has no GPU): Whisper small recognised a 3.0 s Hindi clip in 3.46 s
(encoder 1.79 s, decoder 1.55 s); loading base took 1.7 s and small 2.9 s
from Cache Storage. All four mandatory demos passed by voice (below).

## The mandatory demos, by voice

| Demo | Model | Result |
|---|---|---|
| Polity at 180 min + "Yesterday I studied two more hours of Polity" | base | 300, applied, `content_verified` locally and in the cloud copy |
| "Change my total Polity study time to two hours yesterday" | base | 120, warning `reduces_existing_value` |
| Water at 1.5 L + "मैंने एक लीटर और पानी पिया" | small | 2.5 L |
| Objective completed + "Mark my weekly Polity objective completed" | base | no valid proposal (nothing completed twice) |

## Reading these numbers

- The synthetic Hindi voices are hard even for people; real Hindi
  (FLEURS) is better for small and still poor for base. Hinglish passes
  1/7 held-out clips for every model: **voice is not ready for Hindi or
  Hinglish speakers**. Typed Hinglish is (Phase 01 and 02 text corpora).
- Failures are overwhelmingly safe: nothing proposed, or a question back.
  The one remaining kind of wrong value is a misheard number (tiny), which
  the person sees in the transcript before running the agents.
- There is no real Indian-English corpus here: Svarah and IndicVoices are
  gated. The `en-hi-voice` clips are a proxy, not evidence.
