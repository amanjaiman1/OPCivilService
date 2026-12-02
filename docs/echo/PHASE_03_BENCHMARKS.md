# Phase 03 benchmarks

Reproduce with `npm run echo:bench` (text, offline) and
`npm run echo:audio-bench -- --corpus phase03 --model whisper-base-int8 --threads 4`
(speech; generate the audio first, see the audio README). Measured on this
sandbox (8 CPU threads, no GPU), Node 22.

## Text accuracy

| Corpus | Dev | Held-out |
|---|---|---|
| Phase 01/02 (unchanged by Phase 03) | 86/86 | 118/118 |
| Phase 03, corpus v3 | 49/49 | 61/61 after fixes; **48/61 on its first run** |

Phase 03 held-out by category: commands 25/25, captures 6/6, folding 4/4,
multi-intent 5/5, form defaults 6/6, entities 5/5, security 4/4, dates
3/3, Hinglish 3/3. Proposal recall and precision 64/64. First-run figures
are in MULTILINGUAL_ACCURACY_REPORT.md.

## Propose latency (cold caches, a fresh copy of the account each run, 30 runs)

The Phase 03 demo on the Phase 03 account, with every permission
(10 clauses, 10 proposals, 5 modules):

| Account | Records | Median ms | p95 ms | Max ms |
|---|---|---|---|---|
| small | 132 | 5.18 | 7.98 | 10.72 |
| medium | 202 | 5.14 | 8.16 | 10.66 |
| large | 1827 | 14.65 | 15.70 | 16.56 |

The Phase 01 demo sentence on the Phase 01/02 account: 3.81 / 3.73 /
12.82 ms median (small / medium / large).

## Speech (Phase 03 held-out clips, Node, onnxruntime-web 1.31.1, 4 threads)

| Model | Passed /26 | Median recognition | RTF | Load | Peak memory | Demo clip (28.8 s) |
|---|---|---|---|---|---|---|
| tiny | 16 | 693 ms | 0.17 | 932 ms | 842 MB | 2.3 s |
| base | 19 | 1301 ms | 0.32 | 1207 ms | 896 MB | 3.9 s |
| small | 17 | 3810 ms | 1.06 | 1825 ms | 1291 MB | 8.1 s |

The Phase 02 audio set on the Phase 03 pipeline (base): 41/60 (dev 17/26,
held-out 24/34), WER 37.0%, no wrong valid proposals. These match Phase
02's documented results.

In Chromium (the lab, WebAssembly, 4 threads), base recognised the spoken
demo in 3.5 s.

## Model choice (unchanged)

- base: the default.
- small: selected for Hindi on devices with 4 GB or more.
- tiny: evaluated, not offered. It is fastest, but misheard words more
  often ("At a book", "Read Spectrum").

Base passed the most clips here, small had the lowest error rates, and
none of the three made a wrong valid proposal.

## The app's bundle

`npm run perf:bundle`: no `lib/echo` module in any app chunk. First Load
JS shared by all routes is 104 kB.
