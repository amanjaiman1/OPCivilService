/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — audio preprocessing, as pure functions
   What happens to microphone audio before the recogniser hears it:
   mixed to mono, resampled to the 16 kHz Whisper was trained on,
   rumble below 70 Hz removed, and gain set so the loudest speech sits
   near -1 dBFS (never more than ×8, so silence isn't pumped into
   noise). No compression, no noise gate, no spectral filtering: nothing
   that could remove a quiet "fifteen" or turn it into "fifty".

   Independent of any account: these functions see samples only. They
   keep no state between calls except the streaming resampler and
   high-pass filter, whose state is a few samples.
   ════════════════════════════════════════════════════════════════ */

export const TARGET_SAMPLE_RATE = 16000;

/** Average of the channels. */
export function toMono(channels: readonly Float32Array[]): Float32Array {
  if (!channels.length) return new Float32Array(0);
  if (channels.length === 1) return channels[0];
  const n = Math.min(...channels.map((c) => c.length));
  const out = new Float32Array(n);
  for (const c of channels) for (let i = 0; i < n; i++) out[i] += c[i];
  for (let i = 0; i < n; i++) out[i] /= channels.length;
  return out;
}

/**
 * A streaming windowed-sinc resampler: any input rate to `outRate`, with
 * a low-pass at 90% of the lower Nyquist frequency so higher frequencies
 * don't fold back into the speech band. Feed it blocks as they arrive;
 * call `flush` at the end. Memory: one window of input.
 */
export class Resampler {
  private readonly ratio: number;
  private readonly cutoff: number;
  private readonly half: number;
  private buffer = new Float32Array(0);
  /** Position of the next output sample, in input samples, relative to `buffer[0]`. */
  private position = 0;

  constructor(readonly inRate: number, readonly outRate = TARGET_SAMPLE_RATE, readonly taps = 16) {
    if (!(inRate > 0) || !(outRate > 0)) throw new Error("Sample rates must be positive.");
    this.ratio = inRate / outRate;
    this.cutoff = 0.9 * Math.min(1, outRate / inRate);
    this.half = Math.ceil(taps / this.cutoff);
    this.position = 0;
  }

  private sample(at: number): number {
    const center = Math.floor(at);
    let sum = 0;
    let norm = 0;
    for (let k = center - this.half + 1; k <= center + this.half; k++) {
      const x = at - k;
      const w = 0.42 + 0.5 * Math.cos((Math.PI * x) / this.half) + 0.08 * Math.cos((2 * Math.PI * x) / this.half); // Blackman
      if (Math.abs(x) >= this.half) continue;
      const s = x === 0 ? 1 : Math.sin(Math.PI * this.cutoff * x) / (Math.PI * this.cutoff * x);
      const h = this.cutoff * s * w;
      norm += h;
      if (k >= 0 && k < this.buffer.length) sum += this.buffer[k] * h;
    }
    return norm ? sum / norm : 0;
  }

  /** Resampled output for this block. */
  push(input: Float32Array): Float32Array {
    if (this.inRate === this.outRate) return input.slice();
    const merged = new Float32Array(this.buffer.length + input.length);
    merged.set(this.buffer);
    merged.set(input, this.buffer.length);
    this.buffer = merged;
    const out: number[] = [];
    // An output sample needs `half` input samples after it.
    while (this.position + this.half < this.buffer.length) {
      out.push(this.sample(this.position));
      this.position += this.ratio;
    }
    // Keep only what later output samples still need.
    const keepFrom = Math.max(0, Math.floor(this.position) - this.half);
    if (keepFrom > 0) {
      this.buffer = this.buffer.slice(keepFrom);
      this.position -= keepFrom;
    }
    return Float32Array.from(out);
  }

  /** The remaining output, treating what comes after as silence. */
  flush(): Float32Array {
    if (this.inRate === this.outRate) return new Float32Array(0);
    const out: number[] = [];
    while (this.position < this.buffer.length) {
      out.push(this.sample(this.position));
      this.position += this.ratio;
    }
    this.buffer = new Float32Array(0);
    this.position = 0;
    return Float32Array.from(out);
  }
}

/** Resampled in one go. */
export function resample(input: Float32Array, inRate: number, outRate = TARGET_SAMPLE_RATE): Float32Array {
  if (inRate === outRate) return input.slice();
  const r = new Resampler(inRate, outRate);
  const a = r.push(input);
  const b = r.flush();
  const out = new Float32Array(a.length + b.length);
  out.set(a);
  out.set(b, a.length);
  const expected = Math.round((input.length * outRate) / inRate);
  return out.subarray(0, Math.min(out.length, expected)).slice();
}

/**
 * Second-order Butterworth high-pass, streaming: removes DC offset,
 * handling noise and hum below `cutoffHz`. Speech starts around 85 Hz.
 */
export class HighPass {
  private x1 = 0;
  private x2 = 0;
  private y1 = 0;
  private y2 = 0;
  private readonly b0: number;
  private readonly b1: number;
  private readonly b2: number;
  private readonly a1: number;
  private readonly a2: number;

  constructor(sampleRate = TARGET_SAMPLE_RATE, cutoffHz = 70) {
    const w = Math.tan((Math.PI * cutoffHz) / sampleRate);
    const q = Math.SQRT1_2;
    const n = 1 / (1 + w / q + w * w);
    this.b0 = n;
    this.b1 = -2 * n;
    this.b2 = n;
    this.a1 = 2 * (w * w - 1) * n;
    this.a2 = (1 - w / q + w * w) * n;
  }

  process(input: Float32Array): Float32Array {
    const out = new Float32Array(input.length);
    for (let i = 0; i < input.length; i++) {
      const x = input[i];
      const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
      this.x2 = this.x1;
      this.x1 = x;
      this.y2 = this.y1;
      this.y1 = y;
      out[i] = y;
    }
    return out;
  }
}

export interface Levels {
  /** Root mean square, 0–1. */
  rms: number;
  peak: number;
  rmsDb: number;
  peakDb: number;
  /** Share of samples at or above 0.999: the microphone was overdriven. */
  clipped: number;
}

const toDb = (v: number) => (v > 0 ? 20 * Math.log10(v) : -Infinity);

export function levels(samples: Float32Array): Levels {
  let sum = 0;
  let peak = 0;
  let clipped = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = Math.abs(samples[i]);
    sum += samples[i] * samples[i];
    if (a > peak) peak = a;
    if (a >= 0.999) clipped++;
  }
  const rms = samples.length ? Math.sqrt(sum / samples.length) : 0;
  return { rms, peak, rmsDb: toDb(rms), peakDb: toDb(peak), clipped: samples.length ? clipped / samples.length : 0 };
}

/**
 * Gain so the peak reaches `targetPeak`, at most `maxGain`. Linear: the
 * waveform's shape, and every word in it, is unchanged.
 */
export function normalizePeak(samples: Float32Array, targetPeak = 0.89, maxGain = 8): { samples: Float32Array; gain: number } {
  const { peak } = levels(samples);
  if (peak <= 0) return { samples: samples.slice(), gain: 1 };
  const gain = Math.min(maxGain, targetPeak / peak);
  const out = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i++) out[i] = samples[i] * gain;
  return { samples: out, gain };
}

/** 16-bit PCM WAV, for fixtures and tests. Echo never writes recordings anywhere. */
export function encodeWav(samples: Float32Array, sampleRate = TARGET_SAMPLE_RATE): Uint8Array {
  const data = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const str = (o: number, s: string) => [...s].forEach((c, i) => data.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF");
  data.setUint32(4, 36 + samples.length * 2, true);
  str(8, "WAVE");
  str(12, "fmt ");
  data.setUint32(16, 16, true);
  data.setUint16(20, 1, true);
  data.setUint16(22, 1, true);
  data.setUint32(24, sampleRate, true);
  data.setUint32(28, sampleRate * 2, true);
  data.setUint16(32, 2, true);
  data.setUint16(34, 16, true);
  str(36, "data");
  data.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) data.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 0x7fff, true);
  return new Uint8Array(data.buffer);
}

/** A PCM WAV file's samples, mixed to mono. 16-bit and 32-bit float. */
export function decodeWav(bytes: Uint8Array): { samples: Float32Array; sampleRate: number } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (o: number) => String.fromCharCode(...bytes.subarray(o, o + 4));
  if (tag(0) !== "RIFF" || tag(8) !== "WAVE") throw new Error("Not a WAV file.");
  let offset = 12;
  let format = 0;
  let channels = 1;
  let sampleRate = 0;
  let bits = 16;
  while (offset + 8 <= bytes.length) {
    const id = tag(offset);
    const size = view.getUint32(offset + 4, true);
    const body = offset + 8;
    if (id === "fmt ") {
      format = view.getUint16(body, true);
      channels = view.getUint16(body + 2, true);
      sampleRate = view.getUint32(body + 4, true);
      bits = view.getUint16(body + 14, true);
    } else if (id === "data") {
      const frames = Math.floor(Math.min(size, bytes.length - body) / ((bits / 8) * channels));
      const out = new Float32Array(frames);
      for (let f = 0; f < frames; f++) {
        let s = 0;
        for (let c = 0; c < channels; c++) {
          const at = body + (f * channels + c) * (bits / 8);
          s += format === 3 && bits === 32 ? view.getFloat32(at, true) : bits === 16 ? view.getInt16(at, true) / 32768 : 0;
        }
        out[f] = s / channels;
      }
      return { samples: out, sampleRate };
    }
    offset = body + size + (size % 2);
  }
  throw new Error("WAV file has no audio data.");
}
