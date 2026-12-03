# Final model licences

Checked live against the Hugging Face API at the pinned revisions on the final candidate (December 2026).

| Model | Repository @ pinned revision | Declared licence at that revision | Upstream | Status |
|---|---|---|---|---|
| Whisper base, int8 | `onnx-community/whisper-base@27a07b4b52b3` | apache-2.0 (card and tag); base model `openai/whisper-base` | `openai/whisper-base`, Apache-2.0 | **Approved for the app**, English only |
| Whisper small, int8 | `onnx-community/whisper-small@36050c46d777` | none declared | Apache-2.0 | Not released (lab only) |
| Whisper tiny, int8 | `onnx-community/whisper-tiny@ff4177021cc4` | none declared | Apache-2.0 | Not released (lab only) |

- Artifacts: five files for base (79,381,170 bytes), each pinned by size and SHA-256 in `src/lib/echo/models/manifest.ts`; quantization int8 dynamic (MatMul weights); runtime ONNX Runtime Web 1.31.1 (MIT, notice in the runtime's `*.LEGAL.txt`).
- The converted small and tiny repositories derive from Apache-2.0 weights but declare no licence of their own at the pinned revisions, so their redistribution terms are unconfirmed. They stay out of the product. Releasing them needs the converter's licence declaration (or a conversion of our own, published with its provenance).
- Dependency audit: `npm audit` (production and all) reports 0 vulnerabilities on the final candidate.
