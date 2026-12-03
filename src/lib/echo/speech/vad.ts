/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — voice activity detection
   Finds where someone is speaking in 16 kHz audio, from frame energy
   against an adaptive estimate of the room's noise floor: a frame is
   speech when it is 9 dB above the floor and above -50 dBFS. A short
   hangover keeps word endings, and a speech run shorter than 150 ms (a
   click, a cough) is dropped. It measures loudness only: nothing about
   who is speaking is computed or kept.

   Used to skip silence-only recordings (Whisper invents words for
   silence), to cut long recordings at pauses, and to drive the level
   meter. Deterministic: the same samples give the same regions.
   ════════════════════════════════════════════════════════════════ */

export const VAD_FRAME_MS = 30;

export interface VadOptions {
  sampleRate?: number;
  /** dB above the noise floor a frame must be. */
  marginDb?: number;
  /** Frames quieter than this are never speech. */
  absoluteFloorDb?: number;
  hangoverMs?: number;
  minSpeechMs?: number;
}

export interface SpeechRegion {
  /** Sample offsets [start, end). */
  start: number;
  end: number;
}

export interface VadResult {
  regions: SpeechRegion[];
  speechMs: number;
  totalMs: number;
  /** No region of speech at all. */
  silenceOnly: boolean;
  /** The noise floor estimate at the end, in dBFS. */
  noiseFloorDb: number;
  /** The loudest frame, in dBFS. */
  peakFrameDb: number;
}

const frameDb = (samples: Float32Array, from: number, to: number) => {
  let sum = 0;
  for (let i = from; i < to; i++) sum += samples[i] * samples[i];
  const rms = Math.sqrt(sum / Math.max(1, to - from));
  return rms > 0 ? 20 * Math.log10(rms) : -120;
};

/** A frame-by-frame detector that can follow a live recording. */
export class StreamingVad {
  private readonly frame: number;
  private readonly margin: number;
  private readonly absFloor: number;
  private readonly hangover: number;
  private readonly minSpeech: number;
  private floor = -60;
  private pending = new Float32Array(0);
  private framesSeen = 0;
  private hang = 0;
  private runStart: number | null = null;
  private lastSpeechEnd = 0;
  private peak = -120;
  readonly regions: SpeechRegion[] = [];
  /** Whether the most recent frame was speech (for the level meter). */
  speaking = false;

  constructor(readonly opts: VadOptions = {}) {
    const sr = opts.sampleRate ?? 16000;
    this.frame = Math.round((sr * VAD_FRAME_MS) / 1000);
    this.margin = opts.marginDb ?? 9;
    this.absFloor = opts.absoluteFloorDb ?? -50;
    this.hangover = Math.ceil((opts.hangoverMs ?? 300) / VAD_FRAME_MS);
    this.minSpeech = Math.ceil((opts.minSpeechMs ?? 150) / VAD_FRAME_MS);
  }

  push(samples: Float32Array): void {
    const merged = new Float32Array(this.pending.length + samples.length);
    merged.set(this.pending);
    merged.set(samples, this.pending.length);
    let at = 0;
    while (at + this.frame <= merged.length) {
      this.step(frameDb(merged, at, at + this.frame));
      at += this.frame;
    }
    this.pending = merged.slice(at);
  }

  private step(db: number): void {
    const index = this.framesSeen++;
    if (db > this.peak) this.peak = db;
    // The floor follows quiet frames quickly and loud ones very slowly.
    this.floor = db < this.floor ? 0.7 * this.floor + 0.3 * db : 0.995 * this.floor + 0.005 * db;
    const voiced = db > this.floor + this.margin && db > this.absFloor;
    if (voiced) {
      this.hang = this.hangover;
      if (this.runStart === null) this.runStart = index;
    } else if (this.hang > 0) {
      this.hang--;
    } else if (this.runStart !== null) {
      this.close(index);
    }
    this.speaking = voiced || this.hang > 0;
    if (voiced) this.lastSpeechEnd = index + 1;
  }

  private close(endFrame: number): void {
    if (this.runStart === null) return;
    const end = Math.min(endFrame, this.lastSpeechEnd + this.hangover);
    // The run must be long enough by its loud frames alone: the hangover doesn't make a click speech.
    if (this.lastSpeechEnd - this.runStart >= this.minSpeech) this.regions.push({ start: this.runStart * this.frame, end: end * this.frame });
    this.runStart = null;
  }

  finish(): VadResult {
    if (this.runStart !== null) this.close(this.framesSeen);
    const total = this.framesSeen * this.frame + this.pending.length;
    const speech = this.regions.reduce((a, r) => a + (r.end - r.start), 0);
    const sr = this.opts.sampleRate ?? 16000;
    return {
      regions: [...this.regions],
      speechMs: (speech / sr) * 1000,
      totalMs: (total / sr) * 1000,
      silenceOnly: this.regions.length === 0,
      noiseFloorDb: this.floor,
      peakFrameDb: this.peak,
    };
  }
}

export function detectSpeech(samples: Float32Array, opts: VadOptions = {}): VadResult {
  const vad = new StreamingVad(opts);
  vad.push(samples);
  return vad.finish();
}
