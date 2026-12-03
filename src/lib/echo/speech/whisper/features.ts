/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — Whisper's input: the log-mel spectrogram
   The same features Whisper was trained on, computed exactly as the
   reference extractor does (OpenAI's whisper/audio.py and Hugging
   Face's WhisperFeatureExtractor): 16 kHz audio padded to 30 s, a
   400-point periodic Hann window every 160 samples with reflected
   edges, the power spectrum, 80 Slaney-normalised mel filters from 0 to
   8 kHz, log10, an 80 dB range below the loudest bin, then scaled.
   tests/echo-speech-whisper.test.ts holds it to features dumped from
   the reference implementation.

   Pure: no runtime, no I/O. Frames that are entirely silence (the
   padding of a short clip) are not transformed: their spectrum is zero.
   ════════════════════════════════════════════════════════════════ */

export const WHISPER_SAMPLE_RATE = 16000;
export const N_FFT = 400;
export const HOP_LENGTH = 160;
export const CHUNK_SECONDS = 30;
export const N_SAMPLES = WHISPER_SAMPLE_RATE * CHUNK_SECONDS; // 480000
export const N_FRAMES = N_SAMPLES / HOP_LENGTH; // 3000
const N_BINS = N_FFT / 2 + 1; // 201

function hzToMel(f: number): number {
  const fSp = 200 / 3;
  const minLogHz = 1000;
  const minLogMel = minLogHz / fSp;
  const logStep = Math.log(6.4) / 27;
  return f >= minLogHz ? minLogMel + Math.log(f / minLogHz) / logStep : f / fSp;
}

function melToHz(m: number): number {
  const fSp = 200 / 3;
  const minLogHz = 1000;
  const minLogMel = minLogHz / fSp;
  const logStep = Math.log(6.4) / 27;
  return m >= minLogMel ? minLogHz * Math.exp(logStep * (m - minLogMel)) : fSp * m;
}

/** Slaney-scale, Slaney-normalised triangular filters: [nMels][201], as librosa.filters.mel. */
export function melFilters(nMels = 80, sampleRate = WHISPER_SAMPLE_RATE, nFft = N_FFT): Float32Array[] {
  const bins = nFft / 2 + 1;
  const fft = Array.from({ length: bins }, (_, k) => (k * sampleRate) / nFft);
  const lo = hzToMel(0);
  const hi = hzToMel(sampleRate / 2);
  const mel = Array.from({ length: nMels + 2 }, (_, i) => melToHz(lo + ((hi - lo) * i) / (nMels + 1)));
  const out: Float32Array[] = [];
  for (let m = 0; m < nMels; m++) {
    const row = new Float32Array(bins);
    const enorm = 2 / (mel[m + 2] - mel[m]);
    for (let k = 0; k < bins; k++) {
      const lower = (fft[k] - mel[m]) / (mel[m + 1] - mel[m]);
      const upper = (mel[m + 2] - fft[k]) / (mel[m + 2] - mel[m + 1]);
      row[k] = Math.max(0, Math.min(lower, upper)) * enorm;
    }
    out.push(row);
  }
  return out;
}

interface Plan {
  window: Float64Array;
  cos: Float64Array;
  sin: Float64Array;
  filters: Float32Array[];
  /** Per mel filter, the bins where it is non-zero. */
  ranges: [number, number][];
}

const PLANS = new Map<number, Plan>();

function plan(nMels: number): Plan {
  let p = PLANS.get(nMels);
  if (p) return p;
  const window = new Float64Array(N_FFT);
  for (let n = 0; n < N_FFT; n++) window[n] = 0.5 - 0.5 * Math.cos((2 * Math.PI * n) / N_FFT);
  const cos = new Float64Array(N_BINS * N_FFT);
  const sin = new Float64Array(N_BINS * N_FFT);
  for (let k = 0; k < N_BINS; k++) {
    for (let n = 0; n < N_FFT; n++) {
      const a = (2 * Math.PI * ((k * n) % N_FFT)) / N_FFT;
      cos[k * N_FFT + n] = Math.cos(a);
      sin[k * N_FFT + n] = Math.sin(a);
    }
  }
  const filters = melFilters(nMels);
  const ranges = filters.map((row): [number, number] => {
    let a = 0;
    while (a < row.length && row[a] === 0) a++;
    let b = row.length;
    while (b > a && row[b - 1] === 0) b--;
    return [a, b];
  });
  p = { window, cos, sin, filters, ranges };
  PLANS.set(nMels, p);
  return p;
}

/**
 * The [nMels × 3000] log-mel features of up to 30 s of 16 kHz mono audio,
 * row-major, as the encoder takes them. Longer audio is cut at 30 s:
 * split it first (segmentation.ts).
 */
export function logMelSpectrogram(audio: Float32Array, nMels = 80): Float32Array {
  const p = plan(nMels);
  const padded = new Float32Array(N_SAMPLES);
  padded.set(audio.subarray(0, N_SAMPLES));
  const pad = N_FFT / 2;
  const n = N_SAMPLES;
  // Reflect-pad by half a window on each side (numpy's "reflect": the edge sample isn't repeated).
  const at = (i: number) => (i < 0 ? padded[-i] : i >= n ? padded[2 * n - 2 - i] : padded[i]);
  const mel = new Float32Array(nMels * N_FRAMES);
  const frame = new Float64Array(N_FFT);
  const power = new Float64Array(N_BINS);
  let maxLog = -Infinity;
  const SILENT = Math.log10(1e-10);
  for (let t = 0; t < N_FRAMES; t++) {
    const start = t * HOP_LENGTH - pad;
    let any = false;
    for (let k = 0; k < N_FFT; k++) {
      const v = at(start + k) * p.window[k];
      frame[k] = v;
      if (v !== 0) any = true;
    }
    if (!any) {
      for (let m = 0; m < nMels; m++) mel[m * N_FRAMES + t] = SILENT;
      if (SILENT > maxLog) maxLog = SILENT;
      continue;
    }
    for (let k = 0; k < N_BINS; k++) {
      let re = 0;
      let im = 0;
      const row = k * N_FFT;
      for (let j = 0; j < N_FFT; j++) {
        re += frame[j] * p.cos[row + j];
        im -= frame[j] * p.sin[row + j];
      }
      power[k] = re * re + im * im;
    }
    for (let m = 0; m < nMels; m++) {
      const f = p.filters[m];
      const [a, b] = p.ranges[m];
      let s = 0;
      for (let k = a; k < b; k++) s += f[k] * power[k];
      const v = Math.log10(Math.max(s, 1e-10));
      mel[m * N_FRAMES + t] = v;
      if (v > maxLog) maxLog = v;
    }
  }
  const floor = maxLog - 8;
  for (let i = 0; i < mel.length; i++) mel[i] = (Math.max(mel[i], floor) + 4) / 4;
  return mel;
}
