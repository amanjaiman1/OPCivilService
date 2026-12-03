# Multilingual accuracy report (Phase 03)

## Text (typed, or a transcript as heard)

Corpus v3, synthetic Phase 03 account (`tests/echo/corpus-phase03.ts`):

| Set | First run | After fixes |
|---|---|---|
| dev (49 cases, written while building) | — | 49/49 |
| held-out (61 cases, written before the pipeline ran on them) | **48/61 (78.7%)** | 61/61 |
| held-out proposals: recall / precision | 53/64 (82.8%) / 53/59 (89.8%) | 64/64 / 64/64 |
| held-out multi-intent: recall / precision | 9/13 (69.2%) / 9/10 | 13/13 / 13/13 |

The 13 first-run failures were all missing rules, fixed by general rules
rather than per-sentence patches (commit 5fa8b03). 3 were security gaps:
flags inside dictated words, and a command verb with a bulk word. None
produced a valid proposal. One expectation was wrong ("Internal Security"
already exists in the seed) and was corrected. The Phase 01/02 corpora are
unchanged: dev 86/86, held-out 118/118. Held-out Hinglish (3 cases) and
dates (3) pass.

## Speech (synthetic, Kokoro-82M voices)

26 held-out clips (`tests/echo/audio/corpus-phase03.ts`), frozen pipeline,
scored once. WER and CER are against the reference; "neutral" is
script-neutral CER (Latin and Devanagari spellings of the same word count
as equal).

| Model | Passed | en (12) | en-hi-voice (4) | Hinglish (6) | Hindi (2) | Silence (2) | WER | CER | Neutral CER | Wrong valid |
|---|---|---|---|---|---|---|---|---|---|---|
| tiny | 16 | 10 | 3 | 1 | 0 | 2 | 35.7% | 30.8% | 18.4% | 0 |
| base | 19 | 12 | 4 | 1 | 0 | 2 | 28.6% | 27.2% | 12.2% | 0 |
| small | 17 | 12 | 3 | 0 | 0 | 2 | 21.4% | 12.0% | 8.7% | 0 |

Rescoring the saved transcripts with the final pipeline changes no result.

What went wrong:

- tiny: "At a book titled…" for "Add a book titled…", "Read Spectrum" for
  "Rate Spectrum", and in the long demo "and four kilometres" for "ran four
  kilometres", which lost the run and the mock's paper.
- small: "RAID Spectrum 5 stars" for "Rate Spectrum five stars".
- Hinglish, every model: Devanagari English words come back as nonsense
  Latin ("Fader Lisma ko Larning Mark Kardo") or misspelt Devanagari
  ("इंपलेशन को रीवीजन क्यू में आड़ करो").
- Hindi, every model: numbers and subject names lost ("Aaj Manai Thin
  Ghante Palleti Parhi").

Every failure was safe: nothing proposed, or a question back. No model
made a wrong valid proposal.

The Phase 02 audio set, re-run on the Phase 03 pipeline with Whisper base,
gives the documented Phase 02 numbers: dev 17/26, held-out 24/34, no
wrong valid proposals.

## In the browser

The spoken demo (28.8 s, one clip) through Whisper base in Chromium
(WebAssembly, 4 threads) was recognised in 3.5 s (encoder 595 ms, decoder
2654 ms). Its 10 changes applied and verified. The run found one bug: the
transcript ended in a comma after the dictated words, and the request was
refused (`interpretation_invalid`). It was fixed (commit de3fcc6) with a
regression test.

## Verdict

- English, typed or spoken: ready for a gated trial, with base as the
  default model.
- Typed Hinglish and Hindi: covered by the text corpora.
- Spoken Hindi and Hinglish: **not ready**, on every model.
- The `en-hi-voice` clips are an accent proxy, not Indian English. There
  are no consented human recordings.
