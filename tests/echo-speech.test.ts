import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { decodeWav, encodeWav, HighPass, levels, normalizePeak, resample, Resampler, toMono } from "@/lib/echo/speech/audio";
import { detectSpeech, StreamingVad } from "@/lib/echo/speech/vad";
import { planWindows } from "@/lib/echo/speech/segmentation";
import { dropOverlap, heardNothing, isSilenceArtefact, joinWindows } from "@/lib/echo/speech/merge";
import { logMelSpectrogram } from "@/lib/echo/speech/whisper/features";
import { WhisperTokenizer } from "@/lib/echo/speech/whisper/tokenizer";
import { allowedCodePoint, ScriptFilter } from "@/lib/echo/speech/whisper/script";
import { RecognitionCancelled, repeatsAtEnd, WhisperRecognizer } from "@/lib/echo/speech/whisper/recognizer";
import { fakeModel, fakeRuntime, ID, MODEL, TOKENIZER } from "./echo/speech-fakes";
import { DOMAIN_TERMS, MAX_PROMPT_WORDS, vocabularyPrompt, vocabularyPrompts } from "@/lib/echo/speech/vocabulary";
import { isFromWorker, isToWorker, SPEECH_PROTOCOL } from "@/lib/echo/speech/protocol";
import { isSpeechPrompt, speechInputSource } from "@/lib/echo/speech/contracts";
import { buildSyllabus } from "@/lib/seed";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the speech layer, without a model
   Audio handling, voice activity, cutting and joining windows, the
   log-mel features (against an independent reference), the tokenizer,
   the script constraint, and the decoder's rules (task, language,
   prompt, repetition, cancellation) on a scripted fake runtime. The
   real models are measured by the audio benchmarks instead
   (docs/echo/AUDIO_BENCHMARKS.md).
   ════════════════════════════════════════════════════════════════ */

const SR = 16000;
const tone = (hz: number, seconds: number, amp = 0.3, rate = SR) => Float32Array.from({ length: Math.round(seconds * rate) }, (_, i) => amp * Math.sin((2 * Math.PI * hz * i) / rate));
const silence = (seconds: number, rate = SR) => new Float32Array(Math.round(seconds * rate));
const concat = (...parts: Float32Array[]) => {
  const out = new Float32Array(parts.reduce((a, p) => a + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};
/** The strongest frequency in `x`, by a plain DFT over a range. */
function peakHz(x: Float32Array, rate: number, from: number, to: number, step = 10): number {
  let best = 0;
  let bestPower = -1;
  for (let hz = from; hz <= to; hz += step) {
    let re = 0;
    let im = 0;
    for (let i = 0; i < x.length; i++) {
      re += x[i] * Math.cos((2 * Math.PI * hz * i) / rate);
      im -= x[i] * Math.sin((2 * Math.PI * hz * i) / rate);
    }
    const p = re * re + im * im;
    if (p > bestPower) {
      bestPower = p;
      best = hz;
    }
  }
  return best;
}

/* ── audio ─────────────────────────────────────────────────── */

test("audio: mono mixdown, resampling to 16 kHz keeps the pitch and the level, streaming matches one-shot", () => {
  assert.deepEqual([...toMono([Float32Array.from([1, 0]), Float32Array.from([0, 1])])], [0.5, 0.5]);
  const at48 = tone(1000, 0.5, 0.5, 48000);
  const at16 = resample(at48, 48000);
  assert.equal(at16.length, 8000);
  assert.equal(peakHz(at16.subarray(1000, 7000), SR, 900, 1100), 1000);
  assert.ok(Math.abs(levels(at16.subarray(1000, 7000)).rms - 0.5 / Math.SQRT2) < 0.01);
  // A tone above 8 kHz can't exist at 16 kHz: it must be filtered out, not folded down.
  const alias = resample(tone(11000, 0.5, 0.5, 48000), 48000);
  assert.ok(levels(alias.subarray(1000, 7000)).rms < 0.02, `aliasing: ${levels(alias).rms}`);
  // Streamed in uneven blocks, the same output as in one go.
  const r = new Resampler(44100);
  const src = tone(440, 0.4, 0.4, 44100);
  const pieces = [r.push(src.subarray(0, 1000)), r.push(src.subarray(1000, 7777)), r.push(src.subarray(7777)), r.flush()];
  const streamed = concat(...pieces);
  const oneShot = resample(src, 44100);
  for (let i = 100; i < oneShot.length - 100; i++) assert.ok(Math.abs(streamed[i] - oneShot[i]) < 1e-6, `sample ${i}`);
});

test("audio: the high-pass removes a DC offset; WAV round-trips; peak normalisation is capped", () => {
  const hp = new HighPass();
  const out = hp.process(Float32Array.from({ length: SR }, () => 0.4));
  assert.ok(Math.abs(out[out.length - 1]) < 1e-3);
  const x = tone(300, 0.25, 0.5);
  const back = decodeWav(encodeWav(x));
  assert.equal(back.sampleRate, SR);
  assert.equal(back.samples.length, x.length);
  for (let i = 0; i < x.length; i++) assert.ok(Math.abs(back.samples[i] - x[i]) < 1 / 16000);
  const quiet = normalizePeak(tone(300, 0.1, 0.01));
  assert.equal(quiet.gain, 8, "gain is capped so near-silence isn't blown up into noise");
  const loud = normalizePeak(tone(300, 0.1, 0.89));
  assert.ok(Math.abs(loud.gain - 1) < 0.01);
});

/* ── voice activity ────────────────────────────────────────── */

test("voice activity: silence is silence, speech-like bursts are found where they are, clicks are ignored", () => {
  const quiet = detectSpeech(silence(2));
  assert.equal(quiet.silenceOnly, true);
  const noise = Float32Array.from({ length: 2 * SR }, (_, i) => 0.002 * Math.sin(i * 12.9898) * Math.sin(i * 0.3));
  assert.equal(detectSpeech(noise).silenceOnly, true, "a faint steady hiss isn't speech");
  const x = concat(silence(1), tone(220, 1.2), silence(1), tone(330, 0.8), silence(1));
  const r = detectSpeech(x);
  assert.equal(r.regions.length, 2);
  assert.ok(Math.abs(r.regions[0].start / SR - 1) < 0.1 && Math.abs(r.regions[0].end / SR - 2.2) < 0.4);
  assert.ok(Math.abs(r.speechMs - 2000) < 700);
  const click = concat(silence(1), tone(1000, 0.06, 0.8), silence(1));
  assert.equal(detectSpeech(click).silenceOnly, true, "a 60 ms click isn't speech");
  // Streaming in blocks gives the same regions.
  const v = new StreamingVad();
  for (let i = 0; i < x.length; i += 1234) v.push(x.subarray(i, i + 1234));
  assert.deepEqual(v.finish().regions, r.regions);
});

/* ── windows ───────────────────────────────────────────────── */

test("windows: a short recording is one window; a long one is cut at the longest pause near 30 s, or overlapped when there is none", () => {
  assert.deepEqual(planWindows(10 * SR, [{ start: SR, end: 9 * SR }]), [{ index: 0, start: SR - 4000, end: 9 * SR + 4000, overlap: 0 }]);
  const regions = [
    { start: 0, end: 20 * SR },
    { start: 21 * SR, end: 27 * SR },
    { start: 29 * SR, end: 50 * SR },
  ];
  const cut = planWindows(50 * SR, regions, { trim: false });
  assert.equal(cut.length, 2);
  assert.equal(cut[0].end, 28 * SR, "cut in the middle of the longest pause before 30 s");
  assert.equal(cut[1].overlap, 0);
  const flat = planWindows(70 * SR, [{ start: 0, end: 70 * SR }], { trim: false });
  assert.equal(flat.length, 3);
  assert.equal(flat[1].start, 29 * SR);
  assert.equal(flat[1].overlap, SR);
  assert.ok(flat.every((w) => w.end - w.start <= 30 * SR));
});

test("joining windows: words heard twice at an overlap are dropped once; nothing else changes", () => {
  assert.equal(dropOverlap("I studied polity for two", "for two hours today"), "hours today");
  assert.equal(dropOverlap("aur maine paani", "paani piya"), "piya");
  assert.equal(dropOverlap("something else", "entirely new words"), "entirely new words");
  assert.equal(joinWindows([{ windowIndex: 1, text: "two hours today", overlapsPrevious: true }, { windowIndex: 0, text: "I studied polity for two", overlapsPrevious: false }]), "I studied polity for two hours today");
  assert.equal(joinWindows([{ windowIndex: 0, text: "old", overlapsPrevious: false }, { windowIndex: 0, text: "new", overlapsPrevious: false }]), "new", "a later result for a window replaces the earlier one");
  assert.equal(isSilenceArtefact("Thank you.", 800), true);
  assert.equal(isSilenceArtefact("Thank you.", 4000), false, "said on purpose in a longer recording, it stays");
  assert.equal(isSilenceArtefact("Polity two hours", 800), false);
  assert.equal(heardNothing(0.9, -1.4), true);
  assert.equal(heardNothing(0.9, -0.2), false);
});

/* ── features ──────────────────────────────────────────────── */

test("log-mel features match an independent Whisper feature extractor", () => {
  const ref = JSON.parse(readFileSync("tests/echo/fixtures/whisper-mel-reference.json", "utf8")) as { points: [number, number, number][]; mean: number; max: number; min: number };
  const x = Float32Array.from({ length: SR }, (_, i) => 0.3 * Math.sin((2 * Math.PI * 440 * i) / SR) + 0.2 * Math.sin((2 * Math.PI * 1500 * i) / SR));
  const f = logMelSpectrogram(x, 80);
  assert.equal(f.length, 80 * 3000);
  for (const [m, frame, value] of ref.points) assert.ok(Math.abs(f[m * 3000 + frame] - value) < 1e-4, `mel ${m} frame ${frame}: ${f[m * 3000 + frame]} vs ${value}`);
  let sum = 0;
  let max = -Infinity;
  let min = Infinity;
  for (const v of f) {
    sum += v;
    max = Math.max(max, v);
    min = Math.min(min, v);
  }
  assert.ok(Math.abs(sum / f.length - ref.mean) < 1e-4 && Math.abs(max - ref.max) < 1e-4 && Math.abs(min - ref.min) < 1e-4);
});

/* ── tokenizer, script filter and decoder, on a scripted runtime ── */

const runtime = fakeRuntime;

const audio = tone(300, 1);

test("tokenizer: byte-level decoding, special tokens left out, encoding for prompts", () => {
  const t = new WhisperTokenizer(TOKENIZER);
  assert.equal(t.decode([ID.sot, ID.hello, ID.world, ID.dot, ID.eot]), " Hello world.");
  assert.equal(t.id("<|hi|>"), ID.hi);
  assert.deepEqual(t.bytes(ID.sot), []);
  assert.deepEqual(t.encode(" Polity"), [ID.polity]);
  assert.deepEqual(t.encode("."), [ID.dot]);
  assert.throws(() => t.id("<|nope|>"));
});

test("script filter: Latin and Devanagari only, checked per token and across split characters", () => {
  const t = new WhisperTokenizer(TOKENIZER);
  const f = new ScriptFilter((id) => t.bytes(id), ID.eot);
  assert.equal(f.banned[ID.arabic], 1, "an Urdu letter can never be written");
  assert.equal(f.banned[ID.hello], 0);
  assert.equal(f.banned[ID.deva], 0);
  assert.equal(f.banned[ID.devaHalf], 0, "half a Devanagari letter may start one");
  assert.deepEqual(f.extend([], ID.hello), []);
  assert.deepEqual(f.extend([], ID.devaHalf), [0xe0, 0xa4], "the unfinished character is carried");
  assert.equal(f.extend([0xd8], ID.hello), null, "an unfinished Arabic letter followed by ASCII is invalid");
  for (const cp of [0x41, 0x915, 0x964, 0x20b9, 0xbd]) assert.ok(allowedCodePoint(cp), cp.toString(16));
  for (const cp of [0x628, 0x30b9, 0x4e00, 0x430, 0x995]) assert.ok(!allowedCodePoint(cp), cp.toString(16));
});

test("decoding: the task is always transcribe, never translate, with no timestamps", async () => {
  const m = fakeModel([[ID.hello], [ID.world], [ID.dot]]);
  const r = new WhisperRecognizer(runtime, m.encoder, m.decoder, MODEL);
  const out = await r.transcribe(audio, { language: "en" });
  assert.equal(out.text, "Hello world.");
  assert.equal(out.language, "en");
  assert.equal(out.languageProbability, null);
  assert.deepEqual(m.prefixes[0], [ID.sot, ID.en, ID.transcribe, ID.notimestamps]);
  assert.ok(!m.prefixes.flat().includes(ID.translate));
  assert.ok(out.avgLogProb <= 0 && out.avgLogProb > -1);
});

test("decoding: detection chooses only among the allowed languages, and reports its probability", async () => {
  const m = fakeModel([[ID.deva]], { [ID.fr]: 9, [ID.hi]: 6, [ID.en]: 4, [ID.nocaptions]: 1 });
  const r = new WhisperRecognizer(runtime, m.encoder, m.decoder, MODEL);
  const out = await r.transcribe(audio, { language: "auto", languages: ["en", "hi"] });
  assert.equal(out.language, "hi", "French scored highest but isn't allowed");
  assert.ok(Math.abs((out.languageProbability ?? 0) - Math.exp(6) / (Math.exp(6) + Math.exp(4))) < 1e-6);
  assert.ok(out.noSpeechProbability > 0 && out.noSpeechProbability < 0.01);
  assert.equal(out.text, "क");
});

test("decoding: a token in another script is passed over for the next likeliest one", async () => {
  const constrained = fakeModel([[ID.arabic, ID.hello]]);
  const out = await new WhisperRecognizer(runtime, constrained.encoder, constrained.decoder, MODEL).transcribe(audio, { language: "hi" });
  assert.equal(out.text, "Hello");
  const free = fakeModel([[ID.arabic, ID.hello]]);
  const raw = await new WhisperRecognizer(runtime, free.encoder, free.decoder, MODEL, { constrainScripts: false }).transcribe(audio, { language: "hi" });
  assert.equal(raw.text, "ب", "without the filter the model's first choice stands");
});

test("decoding: end-of-text and a bare space can't be the first token", async () => {
  const m = fakeModel([[ID.eot, 220, ID.hello]]);
  const out = await new WhisperRecognizer(runtime, m.encoder, m.decoder, MODEL).transcribe(audio, { language: "en" });
  assert.equal(out.text, "Hello");
});

test("decoding: a loop of repeated words is stopped and reported", async () => {
  assert.equal(repeatsAtEnd([1, 2, 3, 1, 2, 3, 1, 2, 3, 1, 2, 3]), true);
  assert.equal(repeatsAtEnd([1, 2, 3, 4, 5, 6, 7, 8]), false);
  const m = fakeModel([], { [ID.en]: 5 }, ID.world);
  const out = await new WhisperRecognizer(runtime, m.encoder, m.decoder, MODEL).transcribe(audio, { language: "en" });
  assert.equal(out.repetition, true);
  assert.ok(out.tokens.length <= 8);
});

test("decoding: cancellation is checked between steps", async () => {
  const m = fakeModel([[ID.hello], [ID.world], [ID.dot]]);
  let calls = 0;
  await assert.rejects(new WhisperRecognizer(runtime, m.encoder, m.decoder, MODEL).transcribe(audio, { language: "en", isCancelled: () => ++calls > 3 }), RecognitionCancelled);
});

test("decoding: the vocabulary prompt goes before start-of-transcript, chosen for the detected language", async () => {
  const en = fakeModel([[ID.hello]], { [ID.en]: 9, [ID.hi]: 1 });
  await new WhisperRecognizer(runtime, en.encoder, en.decoder, MODEL).transcribe(audio, { language: "auto", languages: ["en", "hi"], prompt: { en: "Polity" } });
  assert.deepEqual(en.prefixes[0], [ID.prev, ID.polity, ID.sot, ID.en, ID.transcribe, ID.notimestamps]);
  const hi = fakeModel([[ID.deva]], { [ID.en]: 1, [ID.hi]: 9 });
  await new WhisperRecognizer(runtime, hi.encoder, hi.decoder, MODEL).transcribe(audio, { language: "auto", languages: ["en", "hi"], prompt: { en: "Polity" } });
  assert.deepEqual(hi.prefixes[0], [ID.sot, ID.hi, ID.transcribe, ID.notimestamps], "no English prompt in front of Hindi speech");
  await assert.rejects(new WhisperRecognizer(runtime, en.encoder, en.decoder, MODEL).transcribe(new Float32Array(31 * SR), { language: "en" }), /At most 30 s/);
});

/* ── vocabulary and protocol ───────────────────────────────── */

test("vocabulary: exam terms only, no numbers, capped; account names only when given; none for Hindi", () => {
  const p = vocabularyPrompt();
  assert.ok(p.includes("Laxmikanth") && p.includes("CSAT") && p.includes("Polity"));
  assert.doesNotMatch(p, /\d/);
  assert.ok(p.split(/[\s,]+/).filter(Boolean).length <= MAX_PROMPT_WORDS);
  // Every standard syllabus subject is spoken of by a term in the list.
  for (const s of buildSyllabus("")) {
    const word = s.name.replace(/\(.*?\)/g, "").split(/[\s&]+/).find((w) => w.length > 3) ?? s.name;
    assert.ok(DOMAIN_TERMS.some((t) => t.toLowerCase().includes(word.toLowerCase())), `${s.name} has no term`);
  }
  const mine = vocabularyPrompt({ withAccountTerms: ["My Optional Sociology", "a sentence that is far too long to be anybody's subject name at all", "x".repeat(50)] });
  assert.ok(mine.includes("My Optional Sociology"));
  assert.doesNotMatch(mine, /far too long|xxxxx/);
  const prompts = vocabularyPrompts();
  assert.deepEqual(Object.keys(prompts), ["en"]);
  assert.ok(isSpeechPrompt(prompts) && isSpeechPrompt("x") && !isSpeechPrompt({ fr: "x" }) && !isSpeechPrompt("y".repeat(601)));
});

test("protocol: only well-formed messages cross, and a speech source carries the recogniser's own scores", () => {
  const ok = { protocol: SPEECH_PROTOCOL, type: "transcribe", requestId: "r1", generation: 1, recordingId: "rec", windowIndex: 0, final: true, audio: new Float32Array(16), startMs: 0, endMs: 1, language: "auto" };
  assert.ok(isToWorker(ok));
  assert.ok(!isToWorker({ ...ok, language: "fr" }));
  assert.ok(!isToWorker({ ...ok, audio: [0, 1] }));
  assert.ok(!isToWorker({ ...ok, prompt: "z".repeat(601) }));
  assert.ok(!isToWorker({ ...ok, protocol: "echo.speech/0" }));
  assert.ok(isToWorker({ protocol: SPEECH_PROTOCOL, type: "load", requestId: "l", generation: 1, modelId: "whisper-base-int8", device: "wasm", threads: 2 }));
  assert.ok(!isToWorker({ protocol: SPEECH_PROTOCOL, type: "load", requestId: "l", generation: 1, modelId: "m", device: "cuda", threads: 2 }));
  assert.ok(!isFromWorker({ protocol: SPEECH_PROTOCOL, type: "result", requestId: "x", generation: 1, recordingId: "r", segment: { text: 3 } }));
  assert.ok(!isFromWorker({ protocol: SPEECH_PROTOCOL, type: "hello", requestId: "x" }));
  const source = speechInputSource("echo-whisper", [
    { windowIndex: 0, text: "two hours", startMs: 0, endMs: 900, final: true, language: "en", languageProbability: 0.99, noSpeechProbability: 0.01, score: 0.8765, repetition: false },
    { windowIndex: 1, text: "partial", startMs: 900, endMs: 1200, final: false, language: "en", languageProbability: null, noSpeechProbability: 0, score: 0.5, repetition: false },
  ]);
  assert.deepEqual(source, { kind: "local-speech", providerId: "echo-whisper", segments: [{ text: "two hours", startMs: 0, endMs: 900, language: "en", confidence: 0.877 }] });
});
