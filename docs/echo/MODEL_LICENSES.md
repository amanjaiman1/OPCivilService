# Project Echo — Model and Dependency Licences

Checked on 2 December 2026 against each project's own metadata at the
pinned revision. This is an engineering record, not legal advice: the
open questions at the end need a legal review before anything ships to
students.

## Models Echo can install

| Model (pinned repository) | Declared licence | Upstream | Upstream licence |
|---|---|---|---|
| `onnx-community/whisper-base` @ `27a07b4b…` | Apache-2.0 (model card) | `openai/whisper-base` | Apache-2.0 on Hugging Face; OpenAI's GitHub README: "Whisper's code and model weights are released under the MIT License" |
| `onnx-community/whisper-small` @ `36050c46…` | **none declared** (card lists only `base_model: openai/whisper-small`) | `openai/whisper-small` | as above |
| `onnx-community/whisper-tiny` @ `ff417702…` | **none declared** | `openai/whisper-tiny` | as above |

The ONNX files are conversions of OpenAI's weights (with int8 dynamic
quantisation of the MatMul weights) published by the onnx-community
organisation for Transformers.js. Echo downloads them unchanged and checks
each file's SHA-256 against `src/lib/echo/models/manifest.ts`.

Both licences OpenAI uses (Apache-2.0 and MIT) allow commercial use,
modification and redistribution, with notice. Apache-2.0 adds a patent
grant and asks that modified files say so.

## Runtime and build dependencies

| Package | Version | Licence | Role |
|---|---|---|---|
| `onnxruntime-web` | 1.31.1 (exact, devDependency) | MIT | runs the models in the lab's worker and in the benchmarks |
| `esbuild` | 0.28.2 (exact, devDependency) | MIT | bundles the developer lab |

Neither is a production dependency; `tests/echo-isolation.test.ts` fails if
`onnxruntime-web` moves to `dependencies` or changes version, or if any
hosted-AI SDK appears at all.

## Used for development only, not shipped, not dependencies

| What | Licence | Use |
|---|---|---|
| Kokoro-82M (`hexgrad/Kokoro-82M`) through `kokoro-onnx` 0.6.1 | Apache-2.0 (model); MIT (`kokoro-onnx`) | generated the synthetic test speech, on this machine, in a scratch virtualenv |
| Google FLEURS test split (`google/fleurs`, `hi_in`, `en_us`) | CC BY 4.0 | real-speech word and character error rates; downloaded to a scratch folder, never committed |
| Transformers.js 4.3.2 | Apache-2.0 | a one-off independent reference for the log-mel features, in a scratch folder |
| Noto Sans Devanagari | SIL OFL 1.1 | rendered Hindi in the lab screenshots; installed in a scratch folder, not committed |

The four committed test clips (`tests/e2e/fixtures/echo-audio/*.wav`) are
Kokoro output: synthetic voices, no recording of a person. FLEURS is
attributed in [AUDIO_BENCHMARKS.md](AUDIO_BENCHMARKS.md): "FLEURS: Few-shot
Learning Evaluation of Universal Representations of Speech", Conneau et
al., 2022, CC BY 4.0.

## Open questions for review

1. **Licence of the small and tiny ONNX repositories.** They declare
   none. The weights derive from OpenAI's, which are Apache-2.0 on Hugging
   Face and MIT on GitHub. Either confirm that the derivative inherits a
   licence that permits our use, or convert `openai/whisper-small`
   ourselves (Optimum, int8) and host the files on our own static host
   under the upstream licence. Whisper base's export declares Apache-2.0.
2. **Notices.** If Echo ships, the app's open-source notices page needs
   the Whisper licence text and onnxruntime-web's MIT notice.
3. **Hosting.** Phase 02 downloads from huggingface.co. Before students
   use it, decide whether to mirror the pinned files on our own host
   (`artifactUrl` takes a base URL) so availability and terms don't depend
   on a third party.

## Phase 05: what the app offers

`src/lib/echo/models/manifest.ts` now marks each model `product: { approved }`. Only `whisper-base-int8` (declared Apache-2.0, English) is offered in the app. `whisper-small-int8` and `whisper-tiny-int8` stay in the developer lab only: their pinned ONNX exports declare no licence. The download worker refuses any unapproved id (`not_approved`). ONNX Runtime Web 1.31.1 (MIT) is bundled into the self-hosted speech runtime with its notice in `*.LEGAL.txt` (`docs/echo/SPEECH_RUNTIME_HOSTING.md`).
