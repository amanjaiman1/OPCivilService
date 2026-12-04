# DoOrDie 2.0: credits and licences

Production credit line:

> Made with the real DoOrDie app and a made-up demonstration account. Created by
> Aman Jaiman, Software Engineer & Creator of DoOrDie.

## Original to this production

- **The score and every sound effect**: composed and synthesised in
  `scripts/audio/revelation_score.py`, on the launch film's instruments
  (`scripts/audio/score.py`). The only recorded sounds in the music are the
  Salamander piano samples below.
- **The Blender scene and its textures**: `scripts/blender/revelation_desk.py`
  (built from the first film's `desk.py`) and
  `scripts/blender/revelation_textures.py`, which draws every texture in code.
- **All typography and motion**: `src/revelation/`. The mark is drawn from the
  app's own geometry (`src/components/layout/logo.tsx`).
- **The narration script**: 35 lines, of which the film uses 33. Three of them
  (R11F, R11E, R22W) were written for version 2.
- **The made-up account and the words typed on camera**:
  `scripts/capture/revelation/data.ts`.
- No stock footage, paid service or AI image generation was used. The narration
  is synthetic speech, generated on this machine with the open Kokoro-82M model
  (below); version 2's three lines use the same voice and settings as the
  others. Whisper was used only to cut and check the narration.

## Picture

| Item | Author or source | Licence | Use in the film |
| --- | --- | --- | --- |
| DoOrDie, the app (`main` at eccea9f; every take filmed again for version 2) | Aman Jaiman | The app's own code is MIT (`LICENSE`, as `THIRD_PARTY_NOTICES.md` states) | Every frame of the app: 58 takes, 51 of them used |
| Liquid Ripple loader ("tricky-turtle-16") | Smit-Prajapati, on Uiverse.io (https://uiverse.io/Smit-Prajapati/tricky-turtle-16) | MIT, as credited in `src/components/ui/loaders/liquid-ripple.tsx` and `THIRD_PARTY_NOTICES.md` | Part of the app's start-up screen: Act II and the vertical teaser |
| Poppins | The Poppins Project Authors (github.com/itfoundry/Poppins) | SIL Open Font License 1.1 | Campaign lines, act labels, tags, "2.0", the end card; the clock face and printed sheets on the desk |
| Comfortaa | The Comfortaa Project Authors (github.com/alexeiva/comfortaa) | SIL Open Font License 1.1 | The DoOrDie wordmark, as the app sets it |
| Kalam | Indian Type Foundry | SIL Open Font License 1.1 | The handwriting in the desk's notebook and sticky notes |
| Playfair Display | The Playfair Display Project Authors (github.com/clauseggers/Playfair-Display) | SIL Open Font License 1.1 | The book spines on the desk |

The font files are in `promo-film/public/fonts/`. Only Poppins has its licence
text there (`OFL-Poppins.txt`); the other three name their copyright and the
OFL in their own metadata. The OFL asks for the copyright notice and the licence
to go with every copy, so adding the three missing licence texts is worth
doing.

## Sound

| Item | Author or source | Licence | Use in the film |
| --- | --- | --- | --- |
| Kokoro-82M v1.0 | hexgrad | Apache-2.0 | The narration, voice `af_heart`, all 35 lines |
| kokoro-onnx 0.6.1 | thewh1teagle | MIT | Runs Kokoro |
| ONNX Runtime 1.32.0 | Microsoft | MIT | Used by kokoro-onnx |
| Salamander Grand Piano | Alexander Holm | CC BY 3.0 | The piano notes in the score (19 sampled notes, re-pitched) |
| faster-whisper 1.2.1, with CTranslate2 4.9.1 | SYSTRAN; OpenNMT | MIT; MIT | Whisper small.en, to cut the narration at word boundaries and to check it (word error rate). Its transcripts are not used as captions |
| Whisper small.en | OpenAI | MIT | As above |

**Required attribution.** CC BY 3.0 asks for credit wherever the film is
published. Use this line, for example in the YouTube description:

> Piano samples: Salamander Grand Piano by Alexander Holm, licensed under CC BY
> 3.0 (https://creativecommons.org/licenses/by/3.0/). MP3 copies from
> https://tonejs.github.io/audio/salamander/, re-pitched, filtered and mixed
> into the score.

The licence and author are as stated in the sample set's notes in the Tone.js
audio repository ([Tonejs/audio, `salamander`](https://github.com/Tonejs/audio/tree/master/salamander)).
The samples are not committed (`public/audio/samples/` is ignored).

## Tools

The tools are the same as for the first version. Their licences cover the
software, not what was made with it.

| Tool | Author | Licence | Use |
| --- | --- | --- | --- |
| Remotion 4.0.544 (with `@remotion/bundler` and `@remotion/renderer`) | Remotion | The Remotion License: free for individuals, for-profit organisations with up to three employees, non-profits and evaluation; any other company needs a Company License (`node_modules/remotion/LICENSE.md`, remotion.dev/docs/license) | The edit, and rendering its frames |
| React 18.3.1 | Meta | MIT | The compositions |
| TypeScript 5.6.3 | Microsoft | Apache-2.0 | The edit and the capture scripts |
| Playwright 1.65.1 | Microsoft | Apache-2.0 | Drives the browser for the capture |
| Chromium headless shell (Playwright's build 1255) | The Chromium Authors | BSD-3-Clause, with the licences of its components | Films the app, and renders the compositions |
| Next.js 15.5.29 | Vercel | MIT | The app's framework, built against the mock |
| PGlite 0.5.16 | ElectricSQL | Apache-2.0 | The mock Supabase's in-memory database |
| tsx 4.23.15 | — | MIT | Runs the TypeScript capture scripts |
| Blender 4.2.23 LTS | Blender Foundation | GNU GPL (version 3 or later) | Models and renders the desk (Cycles) |
| FFmpeg 7.0.2, static build | FFmpeg; build from johnvansickle.com/ffmpeg | This build is GPL v3, used as a tool | Decodes the piano samples, encodes the films |
| NumPy 2.4.6 | — | BSD-3-Clause | Synthesis and mixing |
| SciPy 1.17.1 | — | BSD-3-Clause | Filters, resampling, reverb |
| soundfile 0.14.0 | — | BSD-3-Clause | Reads and writes WAV and FLAC |
| pyloudnorm 0.2.0 | — | MIT | Loudness (LUFS) |
| Pillow 13.0.0 | — | MIT-CMU | The desk's textures, the desk's upscale, the proxies, the key-frame grids |

**Remotion.** If the company behind DoOrDie grows past three employees, it
needs a Remotion Company License before it renders with Remotion again.
