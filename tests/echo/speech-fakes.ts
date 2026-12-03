import type { TokenizerJson } from "@/lib/echo/speech/whisper/tokenizer";
import type { OrtRuntime, OrtSession, OrtTensor, WhisperModelConfig } from "@/lib/echo/speech/whisper/recognizer";

/* PROJECT ECHO — a scripted stand-in for a Whisper model, for tests of the decoder, the worker and the session. */

/** GPT-2's byte-to-character table, as tokenizer files store tokens. */
function byteChars(): string[] {
  const bs: number[] = [];
  for (let b = 33; b <= 126; b++) bs.push(b);
  for (let b = 161; b <= 172; b++) bs.push(b);
  for (let b = 174; b <= 255; b++) bs.push(b);
  const map: string[] = [];
  let n = 0;
  for (let b = 0; b < 256; b++) map[b] = bs.includes(b) ? String.fromCodePoint(b) : String.fromCodePoint(256 + n++);
  return map;
}
export const BYTE = byteChars();
export const tok = (s: string) => [...new TextEncoder().encode(s)].map((b) => BYTE[b]).join("");

export const ID = { hello: 10, world: 11, dot: 12, arabic: 13, deva: 14, devaHalf: 15, polity: 16, eot: 50257, sot: 50258, en: 50259, fr: 50265, hi: 50276, translate: 50359, transcribe: 50360, prev: 50361, nocaptions: 50362, notimestamps: 50363 };
export const VOCAB = 50364;

const SPECIALS: [string, number][] = [
  ["<|endoftext|>", ID.eot],
  ["<|startoftranscript|>", ID.sot],
  ["<|en|>", ID.en],
  ["<|fr|>", ID.fr],
  ["<|hi|>", ID.hi],
  ["<|translate|>", ID.translate],
  ["<|transcribe|>", ID.transcribe],
  ["<|startofprev|>", ID.prev],
  ["<|nocaptions|>", ID.nocaptions],
  ["<|notimestamps|>", ID.notimestamps],
];

export const TOKENIZER: TokenizerJson = {
  model: {
    type: "BPE",
    vocab: {
      [tok(" Hello")]: ID.hello,
      [tok(" world")]: ID.world,
      [tok(".")]: ID.dot,
      [tok(" ب")]: ID.arabic,
      [tok(" क")]: ID.deva,
      [tok(" ")]: 220,
      [tok(" Polity")]: ID.polity,
      [tok("P")]: 30,
      [tok("o")]: 31,
      // The first two bytes of "क" (E0 A4): the start of a Devanagari letter.
      [[0xe0, 0xa4].map((b) => BYTE[b]).join("")]: ID.devaHalf,
    },
    // Enough merges to build " Polity" one pair at a time, as BPE does.
    merges: [
      [tok(" "), "P"],
      [tok(" P"), "o"],
      [tok(" Po"), "l"],
      [tok(" Pol"), "i"],
      [tok(" Poli"), "t"],
      [tok(" Polit"), "y"],
    ],
  },
  added_tokens: SPECIALS.map(([content, id]) => ({ id, content, special: true })),
};

export const MODEL: WhisperModelConfig = {
  config: { d_model: 4, decoder_layers: 1, decoder_attention_heads: 1, num_mel_bins: 80, max_target_positions: 448 },
  generation: {
    lang_to_id: { "<|en|>": ID.en, "<|fr|>": ID.fr, "<|hi|>": ID.hi },
    task_to_id: { translate: ID.translate, transcribe: ID.transcribe },
    suppress_tokens: [],
    begin_suppress_tokens: [220, ID.eot],
    no_timestamps_token_id: ID.notimestamps,
    eos_token_id: ID.eot,
    decoder_start_token_id: ID.sot,
    prev_sot_token_id: ID.prev,
  },
  tokenizer: TOKENIZER,
};

export const fakeRuntime: OrtRuntime = { makeTensor: (type, data, dims) => ({ type, data, dims, dispose() {} }) };
const tensor = (data: Float32Array, dims: number[]): OrtTensor => ({ type: "float32", data, dims, dispose() {} });

/**
 * A decoder that, at generated position k, prefers `steps[k]` in order (best first),
 * then end-of-text. The first call (start-of-transcript alone) returns `first`:
 * the language and no-speech logits. `repeatForever` makes it say one token forever.
 */
export function fakeModel(steps: number[][], first: Record<number, number> = { [ID.en]: 5 }, repeatForever?: number, opts: { slow?: boolean } = {}) {
  const prefixes: number[][] = [];
  let generated = 0;
  const encoder: OrtSession = { inputNames: ["input_features"], outputNames: ["last_hidden_state"], run: async () => ({ last_hidden_state: tensor(new Float32Array(4), [1, 1, 4]) }) };
  const kv = ["decoder.key", "decoder.value", "encoder.key", "encoder.value"];
  const decoder: OrtSession = {
    inputNames: ["input_ids", "encoder_hidden_states", ...kv.map((k) => `past_key_values.0.${k}`), "use_cache_branch"],
    outputNames: ["logits", ...kv.map((k) => `present.0.${k}`)],
    run: async (feeds) => {
      // A real step takes time: let other events (a cancel) in between steps.
      if (opts.slow) await new Promise((r) => setImmediate(r));
      const ids = [...(feeds.input_ids.data as BigInt64Array)].map(Number);
      const logits = new Float32Array(ids.length * VOCAB);
      const last = (ids.length - 1) * VOCAB;
      const usePast = Boolean((feeds.use_cache_branch?.data as boolean[] | undefined)?.[0]);
      if (!usePast && ids.length === 1 && ids[0] === ID.sot) {
        for (const [id, v] of Object.entries(first)) logits[last + Number(id)] = v;
      } else {
        if (!usePast) {
          prefixes.push(ids);
          generated = 0;
        } else generated++;
        const prefs = repeatForever !== undefined ? [repeatForever] : (steps[generated] ?? [ID.eot]);
        prefs.forEach((id, rank) => (logits[last + id] = 20 - rank));
      }
      const out: Record<string, OrtTensor> = { logits: tensor(logits, [1, ids.length, VOCAB]) };
      for (const k of kv) out[`present.0.${k}`] = tensor(new Float32Array(0), [1, 1, 0, 4]);
      return out;
    },
  };
  return { encoder, decoder, prefixes };
}
