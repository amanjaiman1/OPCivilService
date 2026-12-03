# Echo lab test audio

Five clips the end-to-end test plays through Chromium's fake
microphone (`tests/e2e/echo-lab.e2e.mjs`). They are synthetic speech, not
recordings of anyone: generated on this machine with Kokoro-82M
(Apache-2.0, `hexgrad/Kokoro-82M`, run through `kokoro-onnx` 0.6.1) by
`scripts/echo-audio/generate.py`, as clips `dev-001` to `dev-004` of the
development set in `tests/echo/audio/corpus.ts`, and clip `p3-012` of the
Phase 03 held-out set in `tests/echo/audio/corpus-phase03.ts` (the Phase 03
mandatory demo, 28.8 s). 16 kHz, mono, 16-bit PCM.

| File | Voice | Says |
|---|---|---|
| dev-001.wav | af_heart | Yesterday I studied two more hours of Polity. |
| dev-002.wav | am_michael | Change my total Polity study time to two hours yesterday. |
| dev-003.wav | hf_alpha | मैंने एक लीटर और पानी पिया। |
| dev-004.wav | bf_emma | Mark my weekly Polity objective completed. |
| p3-demo.wav | am_michael | The Phase 03 mandatory demo (Polity, History, Fundamental Rights, Parliament, water, running, meditation, the Prelims GS mock, the weekly objective, Spectrum and the day's biggest achievement). |

SHA-256:

```
8530c1e99cbac7f607d9d2ab55eb93d7897897945454b44ef77d803c048a309d  dev-001.wav
369680a6c4c50e8fbc8715b279fe549d8d9694bd5300adf6b1bca4dc85148b0b  dev-002.wav
acd674624d3bfb41aaa864d580c4977dd5555f34719a583d0b30c111cf4d1537  dev-003.wav
9716f5f26275121206db276e09c649a4032476254fd33d5f98dc76921642f4a9  dev-004.wav
a12abd2035a5094271cb631c1ac56254951eb5cb60b514498b453aa0d4e12ce0  p3-demo.wav
```

No other audio is committed. Benchmarks generate theirs into the
gitignored `.echo-cache/audio` and `.echo-cache/audio-p3`.
