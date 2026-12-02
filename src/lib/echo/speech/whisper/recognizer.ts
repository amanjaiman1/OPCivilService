import { logMelSpectrogram, N_SAMPLES, WHISPER_SAMPLE_RATE } from "./features";
import { ScriptFilter } from "./script";
import { WhisperTokenizer, type TokenizerJson } from "./tokenizer";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — a Whisper recogniser over any ONNX runtime
   Runs a multilingual Whisper exported to ONNX (an encoder, and a
   merged decoder with a key-value cache) on whatever runtime it is
   given: onnxruntime-web on WebGPU or WebAssembly in a browser worker,
   or the same package under Node for benchmarks. Greedy decoding, with
   the task forced to "transcribe" and the language token forced (or
   detected among the languages allowed), so speech is written down as
   said and never translated.

   It reports only what the model computed: the detected language and
   its probability, the probability of "no speech", the mean token
   log-probability. Timestamps are not the model's: they come from where
   the audio was cut (segmentation.ts).

   Cancellation is checked between decoder steps. A step already running
   inside the runtime can't be interrupted; its output is discarded.
   ════════════════════════════════════════════════════════════════ */

/** The slice of an ONNX runtime the recogniser uses (onnxruntime-web's shape). */
export interface OrtTensor {
  readonly type: string;
  readonly data: unknown;
  readonly dims: readonly number[];
  dispose?(): void;
}

export interface OrtSession {
  readonly inputNames: readonly string[];
  readonly outputNames: readonly string[];
  run(feeds: Record<string, OrtTensor>): Promise<Record<string, OrtTensor>>;
  release?(): Promise<void>;
}

export interface OrtRuntime {
  makeTensor(type: "float32" | "int64" | "bool", data: Float32Array | BigInt64Array | Uint8Array | boolean[], dims: number[]): OrtTensor;
}

export interface WhisperModelConfig {
  config: { d_model: number; decoder_layers: number; decoder_attention_heads: number; num_mel_bins: number; max_target_positions: number };
  generation: {
    lang_to_id: Record<string, number>;
    task_to_id: Record<string, number>;
    suppress_tokens: number[];
    begin_suppress_tokens: number[];
    no_timestamps_token_id: number;
    eos_token_id: number;
    decoder_start_token_id: number;
    prev_sot_token_id?: number;
  };
  tokenizer: TokenizerJson;
}

export class RecognitionCancelled extends Error {
  constructor() {
    super("cancelled");
    this.name = "RecognitionCancelled";
  }
}

export interface TranscribeOptions {
  /** A language code ("en", "hi") to force, or "auto" to detect among `languages`. */
  language: string;
  /** Languages detection may choose from. */
  languages?: string[];
  /**
   * Words the speaker is likely to say, given to the model as previous text. Optional, bounded.
   * Per language, it is chosen after the language is known: an English prompt in front of
   * Hindi speech pulls the model towards translating it.
   */
  prompt?: string | Partial<Record<string, string>>;
  maxNewTokens?: number;
  /** Checked between decoder steps. */
  isCancelled?: () => boolean;
  /** Called with the text so far after each token, for partial results. */
  onToken?: (textSoFar: string) => void;
}

export interface WhisperOutput {
  text: string;
  tokens: number[];
  language: string;
  /** Softmax over the allowed languages at the first position; null when the language was forced. */
  languageProbability: number | null;
  /** Probability of Whisper's "no speech" token at the first position. */
  noSpeechProbability: number;
  /** Mean log-probability of the generated tokens. */
  avgLogProb: number;
  /** Generation stopped because the same words kept repeating. */
  repetition: boolean;
  /** Generation stopped because every likely next token was in a script Echo can't read. */
  scriptStopped: boolean;
  timings: { featuresMs: number; encoderMs: number; decoderMs: number; steps: number };
}

const now = () => (typeof performance !== "undefined" ? performance.now() : 0);

function logSoftmaxAt(logits: Float32Array, offset: number, size: number, id: number): number {
  let max = -Infinity;
  for (let k = 0; k < size; k++) if (logits[offset + k] > max) max = logits[offset + k];
  let sum = 0;
  for (let k = 0; k < size; k++) sum += Math.exp(logits[offset + k] - max);
  return logits[offset + id] - max - Math.log(sum);
}

/** Whether the tail of `seq` is the same run of 2–8 tokens repeated at least four times. */
export function repeatsAtEnd(seq: readonly number[]): boolean {
  for (let n = 1; n <= 8; n++) {
    const reps = n === 1 ? 8 : 4;
    if (seq.length < n * reps) continue;
    let same = true;
    for (let r = 1; r < reps && same; r++) {
      for (let k = 0; k < n; k++) {
        if (seq[seq.length - 1 - k] !== seq[seq.length - 1 - k - r * n]) {
          same = false;
          break;
        }
      }
    }
    if (same) return true;
  }
  return false;
}

/** How many of the likeliest tokens are tried, in order, against the script filter. */
const CANDIDATES = 24;

export interface RecognizerOptions {
  /** Write only scripts the interpreter reads (Latin, Devanagari). On unless turned off for a comparison. */
  constrainScripts?: boolean;
}

export class WhisperRecognizer {
  readonly tokenizer: WhisperTokenizer;
  private readonly heads: number;
  private readonly headDim: number;
  private readonly layers: number;
  private readonly suppressed: Set<number>;
  private readonly specialFrom: number;
  private readonly script: ScriptFilter | null;

  constructor(
    private readonly ort: OrtRuntime,
    private readonly encoder: OrtSession,
    private readonly decoder: OrtSession,
    private readonly model: WhisperModelConfig,
    options: RecognizerOptions = {},
  ) {
    this.tokenizer = new WhisperTokenizer(model.tokenizer);
    this.heads = model.config.decoder_attention_heads;
    this.headDim = model.config.d_model / this.heads;
    this.layers = model.config.decoder_layers;
    this.suppressed = new Set(model.generation.suppress_tokens);
    // Every id after end-of-text is a control token (languages, tasks, timestamps).
    this.specialFrom = model.generation.eos_token_id + 1;
    this.script = options.constrainScripts === false ? null : new ScriptFilter((id) => this.tokenizer.bytes(id), model.generation.eos_token_id);
  }

  async dispose(): Promise<void> {
    await Promise.all([this.encoder.release?.(), this.decoder.release?.()]);
  }

  private emptyPast(): Record<string, OrtTensor> {
    const feeds: Record<string, OrtTensor> = {};
    for (let l = 0; l < this.layers; l++) {
      for (const part of ["decoder", "encoder"]) {
        for (const kv of ["key", "value"]) feeds[`past_key_values.${l}.${part}.${kv}`] = this.ort.makeTensor("float32", new Float32Array(0), [1, this.heads, 0, this.headDim]);
      }
    }
    return feeds;
  }

  private async step(ids: number[], encoderOut: OrtTensor, past: Record<string, OrtTensor> | null) {
    const feeds: Record<string, OrtTensor> = {
      input_ids: this.ort.makeTensor("int64", BigInt64Array.from(ids.map((x) => BigInt(x))), [1, ids.length]),
      encoder_hidden_states: encoderOut,
      ...(past ?? this.emptyPast()),
    };
    if (this.decoder.inputNames.includes("use_cache_branch")) feeds.use_cache_branch = this.ort.makeTensor("bool", [past !== null], [1]);
    const out = await this.decoder.run(feeds);
    const logits = out.logits;
    const next: Record<string, OrtTensor> = {};
    for (const name of this.decoder.outputNames) {
      if (!name.startsWith("present.")) continue;
      const pastName = name.replace("present.", "past_key_values.");
      // The cross-attention cache is computed once, at the first step, and reused.
      next[pastName] = past && name.includes(".encoder.") ? past[pastName] : out[name];
    }
    // Free what this step replaced, keeping what is carried forward.
    for (const name of this.decoder.outputNames) if (name.startsWith("present.") && next[name.replace("present.", "past_key_values.")] !== out[name]) out[name].dispose?.();
    if (past) for (const [name, t] of Object.entries(past)) if (next[name] !== t) t.dispose?.();
    return { logits, next };
  }

  /** Up to 30 s of 16 kHz mono audio, transcribed. */
  async transcribe(audio: Float32Array, opts: TranscribeOptions): Promise<WhisperOutput> {
    if (audio.length > N_SAMPLES) throw new Error(`At most ${N_SAMPLES / WHISPER_SAMPLE_RATE} s per call; split longer audio first.`);
    const g = this.model.generation;
    const cancelled = () => {
      if (opts.isCancelled?.()) throw new RecognitionCancelled();
    };
    const t0 = now();
    const features = logMelSpectrogram(audio, this.model.config.num_mel_bins);
    const featuresMs = now() - t0;
    cancelled();
    const t1 = now();
    const enc = await this.encoder.run({ input_features: this.ort.makeTensor("float32", features, [1, this.model.config.num_mel_bins, features.length / this.model.config.num_mel_bins]) });
    const encoderOut = enc.last_hidden_state ?? enc[this.encoder.outputNames[0]];
    const encoderMs = now() - t1;
    cancelled();

    const t2 = now();
    let steps = 0;
    const sot = g.decoder_start_token_id;
    // The first position after start-of-transcript: language and "no speech" probabilities.
    const first = await this.step([sot], encoderOut, null);
    steps++;
    const vocab = first.logits.dims[2];
    const firstLogits = first.logits.data as Float32Array;
    const noSpeechId = this.tokenizerId("<|nocaptions|>") ?? this.tokenizerId("<|nospeech|>");
    const noSpeechProbability = noSpeechId === null ? 0 : Math.exp(logSoftmaxAt(firstLogits, 0, vocab, noSpeechId));
    let language = opts.language;
    let languageProbability: number | null = null;
    if (language === "auto") {
      const allowed = (opts.languages?.length ? opts.languages : Object.keys(g.lang_to_id).map((k) => k.slice(2, -2))).filter((l) => g.lang_to_id[`<|${l}|>`] !== undefined);
      const scores = allowed.map((l) => firstLogits[g.lang_to_id[`<|${l}|>`]]);
      const max = Math.max(...scores);
      const exps = scores.map((s) => Math.exp(s - max));
      const total = exps.reduce((a, b) => a + b, 0);
      const best = exps.indexOf(Math.max(...exps));
      language = allowed[best];
      languageProbability = exps[best] / total;
    }
    first.logits.dispose?.();
    for (const t of Object.values(first.next)) t.dispose?.();
    const langId = g.lang_to_id[`<|${language}|>`];
    if (langId === undefined) throw new Error(`Unsupported language ${language}`);
    cancelled();

    const prefix: number[] = [];
    const promptText = typeof opts.prompt === "string" ? opts.prompt : opts.prompt?.[language];
    if (promptText?.trim() && g.prev_sot_token_id !== undefined) {
      // At most a quarter of the context, as the reference decoder allows half.
      const promptIds = this.tokenizer.encode(` ${promptText.trim()}`).slice(-Math.floor(this.model.config.max_target_positions / 4));
      prefix.push(g.prev_sot_token_id, ...promptIds);
    }
    prefix.push(sot, langId, g.task_to_id.transcribe, g.no_timestamps_token_id);
    const maxNew = Math.min(opts.maxNewTokens ?? 200, this.model.config.max_target_positions - prefix.length - 1);

    const generated: number[] = [];
    let logprobSum = 0;
    let repetition = false;
    let scriptStopped = false;
    /** The bytes of a character the tokens so far have only started. */
    let pending: number[] = [];
    let input = prefix;
    let past: Record<string, OrtTensor> | null = null;
    try {
      for (let k = 0; k < maxNew; k++) {
        cancelled();
        const { logits, next } = await this.step(input, encoderOut, past);
        steps++;
        past = next;
        const data = logits.data as Float32Array;
        const offset = (logits.dims[1] - 1) * vocab;
        const candidates = this.topCandidates(data, offset, vocab, k === 0);
        let best = g.eos_token_id;
        let scriptStop = true;
        for (const id of candidates) {
          if (id === g.eos_token_id || !this.script) {
            best = id;
            scriptStop = false;
            break;
          }
          const tail = this.script.extend(pending, id);
          if (tail) {
            best = id;
            pending = tail;
            scriptStop = false;
            break;
          }
        }
        if (scriptStop) scriptStopped = true;
        logprobSum += logSoftmaxAt(data, offset, vocab, best);
        logits.dispose?.();
        if (best === g.eos_token_id) break;
        generated.push(best);
        opts.onToken?.(this.tokenizer.decode(generated).trim());
        if (repeatsAtEnd(generated)) {
          repetition = true;
          break;
        }
        input = [best];
      }
    } finally {
      if (past) for (const t of Object.values(past)) t.dispose?.();
      encoderOut.dispose?.();
    }
    const decoderMs = now() - t2;
    return {
      text: this.tokenizer.decode(generated).trim(),
      tokens: generated,
      language,
      languageProbability,
      noSpeechProbability,
      avgLogProb: generated.length ? logprobSum / (generated.length + 1) : 0,
      repetition,
      scriptStopped,
      timings: { featuresMs, encoderMs, decoderMs, steps },
    };
  }

  /** The likeliest ids that may be generated here, best first. */
  private topCandidates(data: Float32Array, offset: number, vocab: number, firstStep: boolean): number[] {
    const g = this.model.generation;
    const ids: number[] = [];
    const values: number[] = [];
    for (let id = 0; id < vocab; id++) {
      if (id >= this.specialFrom && id !== g.eos_token_id) continue;
      if (this.suppressed.has(id)) continue;
      if (firstStep && (g.begin_suppress_tokens.includes(id) || id === g.eos_token_id)) continue;
      if (this.script?.banned[id]) continue;
      const v = data[offset + id];
      if (ids.length < CANDIDATES) {
        ids.push(id);
        values.push(v);
      } else if (v > values[CANDIDATES - 1]) {
        ids[CANDIDATES - 1] = id;
        values[CANDIDATES - 1] = v;
      } else continue;
      // Keep the list sorted, best first, by moving the new entry up.
      for (let at = ids.length - 1; at > 0 && values[at - 1] < values[at]; at--) {
        [ids[at - 1], ids[at]] = [ids[at], ids[at - 1]];
        [values[at - 1], values[at]] = [values[at], values[at - 1]];
      }
    }
    return ids;
  }

  private tokenizerId(content: string): number | null {
    try {
      return this.tokenizer.id(content);
    } catch {
      return null;
    }
  }
}
