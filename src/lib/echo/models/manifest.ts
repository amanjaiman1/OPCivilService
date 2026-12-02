/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the model catalogue
   The only models Echo can install, each pinned to one revision of its
   Hugging Face repository, with every file's size and SHA-256. A file is
   accepted only if its hash matches; nothing else is ever fetched or
   loaded. Model files are downloaded on an explicit request, from a
   static file host: the host receives a plain GET for a public file,
   with no audio, text, account or device information
   (docs/echo/MODEL_INSTALLATION_AND_CACHE.md).

   Licences: OpenAI Whisper weights, Apache-2.0 (openai/whisper-*); the
   ONNX exports by onnx-community, of the same weights. See
   docs/echo/MODEL_LICENSES.md.
   ════════════════════════════════════════════════════════════════ */

export type ArtifactRole = "config" | "generation" | "tokenizer" | "encoder" | "decoder";

export interface ModelArtifact {
  role: ArtifactRole;
  /** Path inside the repository at the pinned revision. */
  path: string;
  size: number;
  sha256: string;
}

export interface ModelEntry {
  id: string;
  label: string;
  family: "whisper";
  repository: string;
  revision: string;
  upstream: { repository: string; revision: string; license: "Apache-2.0" };
  quantization: "int8 (dynamic, MatMul weights)";
  languages: "multilingual (99)";
  files: ModelArtifact[];
  /** Measured in Phase 02 (docs/echo/MODEL_SELECTION_REPORT.md): what it's for, and what it isn't. */
  status: "selected" | "evaluated";
  note: string;
  /**
   * Whether the app may offer it to students (Phase 05). Technically installable
   * isn't enough: the files it downloads must carry a licence that lets us use and
   * redistribute them. Everything else stays in the developer lab only.
   */
  product: { approved: true; languages: readonly "en"[] } | { approved: false; reason: string };
}

const TOKENIZER = { size: 2480466, sha256: "27fc476bfe7f17299480be2273fc0608e4d5a99aba2ab5dec5374b4482d1a566" };

export const MODEL_CATALOGUE: readonly ModelEntry[] = [
  {
    id: "whisper-base-int8",
    label: "Whisper base, int8",
    family: "whisper",
    repository: "onnx-community/whisper-base",
    revision: "27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c",
    upstream: { repository: "openai/whisper-base", revision: "e37978b90ca9030d5170a5c07aadb050351a65bb", license: "Apache-2.0" },
    quantization: "int8 (dynamic, MatMul weights)",
    languages: "multilingual (99)",
    files: [
      { role: "config", path: "config.json", size: 2243, sha256: "f4d0608f7d918166da7edb3e188de5ef1bfe70d9802e785d271fd88111e9cf4b" },
      { role: "generation", path: "generation_config.json", size: 3832, sha256: "61070cf8de25b1e9256e8e102ded49d8d24a8369ed36ef84fdf21549e68125a0" },
      { role: "tokenizer", path: "tokenizer.json", ...TOKENIZER },
      { role: "encoder", path: "onnx/encoder_model_quantized.onnx", size: 23201314, sha256: "5862993336bf33acd23736071aae2b32261d3b1b2f37780194460d4ef974dd46" },
      { role: "decoder", path: "onnx/decoder_model_merged_quantized.onnx", size: 53693315, sha256: "fa3ef9902734ce5ae6f9ef2bdb2ba9a6c4b5785b09f4f420ce036573dc9d090b" },
    ],
    status: "selected",
    note: "For English, and wherever small can't run. 79 MB. Measured: FLEURS en_us WER 8.8%; Hindi poor (FLEURS hi_in CER 47% script-neutral).",
    // The pinned export's model card declares Apache-2.0, as does the upstream; English only (MULTILINGUAL_ACCURACY_REPORT.md).
    product: { approved: true, languages: ["en"] },
  },
  {
    id: "whisper-small-int8",
    label: "Whisper small, int8",
    family: "whisper",
    repository: "onnx-community/whisper-small",
    revision: "36050c46d777d46dc4b5f43f6d90574fc38f8732",
    upstream: { repository: "openai/whisper-small", revision: "973afd24965f72e36ca33b3055d56a652f456b4d", license: "Apache-2.0" },
    quantization: "int8 (dynamic, MatMul weights)",
    languages: "multilingual (99)",
    files: [
      { role: "config", path: "config.json", size: 2227, sha256: "457854d452f17661e197d74aee12b8e74fb75ba30ebfaa7426d0d61ea1e08a18" },
      { role: "generation", path: "generation_config.json", size: 3893, sha256: "f538b28220c6a6d6f1af1458d4141cacb4ef4963df3de98a19490440c412ddf0" },
      { role: "tokenizer", path: "tokenizer.json", ...TOKENIZER },
      { role: "encoder", path: "onnx/encoder_model_quantized.onnx", size: 92326160, sha256: "a43a83f3c5361cd591cfa7c36f14b43cf7cb22f47a415cc14a8d557be800fa92" },
      { role: "decoder", path: "onnx/decoder_model_merged_quantized.onnx", size: 156750845, sha256: "ec07c3cbb64172c39791e26ee870a65ac22b458c36722bfe2776b3dbf741e0c9" },
    ],
    status: "selected",
    note: "For Hindi and Hinglish, where the device can hold it (4 GB+). 252 MB, about 2.5x slower than base. Measured: FLEURS hi_in WER 62%, CER 35%; en_us WER 6.3%.",
    product: { approved: false, reason: "The pinned ONNX export declares no licence (docs/echo/MODEL_LICENSES.md), and spoken Hindi isn't accurate enough yet." },
  },
  {
    id: "whisper-tiny-int8",
    label: "Whisper tiny, int8",
    family: "whisper",
    repository: "onnx-community/whisper-tiny",
    revision: "ff4177021cc41f7db950912b73ea4fdf7d01d8e7",
    upstream: { repository: "openai/whisper-tiny", revision: "169d4a4341b33bc18d8881c4b69c2e104e1cc0af", license: "Apache-2.0" },
    quantization: "int8 (dynamic, MatMul weights)",
    languages: "multilingual (99)",
    files: [
      { role: "config", path: "config.json", size: 2243, sha256: "46aeea0a406afbeb563fc8e59ca10609203df4299af6a83f73752fef369efd2d" },
      { role: "generation", path: "generation_config.json", size: 3772, sha256: "f5c67e5a4f7102f8cb4d058bc95da276bbc19eeec997267c3bb0f25ef68facd1" },
      { role: "tokenizer", path: "tokenizer.json", ...TOKENIZER },
      { role: "encoder", path: "onnx/encoder_model_quantized.onnx", size: 10124990, sha256: "2af4a414ca47aa30f61246017e5fe82b0a8d229281d1255ba666a2a7f6b84d19" },
      { role: "decoder", path: "onnx/decoder_model_merged_quantized.onnx", size: 30719241, sha256: "25e807a962b6349356d0ea5d0dfe530b7e5bf0e2a484aeca0359d03143faddd3" },
    ],
    status: "evaluated",
    note: "Not offered. Measured: FLEURS en_us WER 38%, and it misheard numbers in held-out clips (8 km for 4).",
    product: { approved: false, reason: "The pinned ONNX export declares no licence, and it misheard numbers in the held-out clips." },
  },
];

export function manifestEntry(id: string): ModelEntry | null {
  return MODEL_CATALOGUE.find((m) => m.id === id) ?? null;
}

/** Whether the app may offer the model to students. */
export function productApproved(entry: ModelEntry): boolean {
  return entry.product.approved === true;
}

/** The models the app may offer, in catalogue order. */
export function productModels(): ModelEntry[] {
  return MODEL_CATALOGUE.filter(productApproved);
}

export function downloadSize(entry: ModelEntry): number {
  return entry.files.reduce((a, f) => a + f.size, 0);
}

/** The static URL of one artifact at the pinned revision. `base` overrides the host (a local mirror in tests). */
export function artifactUrl(entry: ModelEntry, file: ModelArtifact, base?: string): string {
  if (base) return `${base.replace(/\/$/, "")}/${entry.repository}/${entry.revision}/${file.path}`;
  return `https://huggingface.co/${entry.repository}/resolve/${entry.revision}/${file.path}`;
}

/**
 * The hosts a default install contacts, and nothing else: huggingface.co, which
 * answers the pinned path with a redirect, and its storage, under hf.co (checked
 * on 3 December 2026: us.aws.cdn.hf.co for the ONNX files, a same-host redirect
 * for small ones). The app's download worker may connect to these only
 * (next.config.mjs, /echo-runtime/*).
 */
export const ARTIFACT_HOSTS = ["huggingface.co", "*.hf.co"] as const;
