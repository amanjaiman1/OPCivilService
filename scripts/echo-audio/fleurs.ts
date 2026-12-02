/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — real speech: Google FLEURS (CC BY 4.0)
   npx tsx scripts/echo-audio/fleurs.ts --model whisper-base-int8 --lang hi_in --count 40

   The synthetic clips (generate.py) test the whole pipeline on what
   students say; FLEURS tests the recogniser alone on real people
   reading Wikipedia sentences, in Hindi (hi_in) and English (en_us).
   A fixed subset: one recording per sentence, the first `count`
   sentences by FLEURS sentence id, recordings chosen by file name, so
   every run and every model hears the same audio.

   Language is detected (en or hi) as the app does it; when detection
   is wrong the clip is also transcribed with the language set, and
   both rates are reported. Reads the test split downloaded to
   --fleurs (default /projects/sandbox/.p2/fleurs); development only.
   ════════════════════════════════════════════════════════════════ */

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { decodeWav, normalizePeak } from "@/lib/echo/speech/audio";
import { vocabularyPrompts } from "@/lib/echo/speech/vocabulary";
import { errorCounts, rate, scriptNeutralCounts, type ErrorCounts } from "./metrics";
import { loadRecognizer } from "./node-recognizer";

const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const modelId = arg("model", "whisper-base-int8");
const lang = arg("lang", "hi_in");
const count = Number(arg("count", "40"));
const threads = Number(arg("threads", "2"));
const fleurs = arg("fleurs", "/projects/sandbox/.p2/fleurs");
const modelDir = arg("models", ".echo-cache/models");
const target = lang.startsWith("hi") ? "hi" : "en";

interface Clip {
  sentence: number;
  file: string;
  reference: string;
  samples: number;
  gender: string;
}

function subset(): Clip[] {
  const rows = readFileSync(join(fleurs, `${lang}-test.tsv`), "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => line.split("\t"))
    .map((c) => ({ sentence: Number(c[0]), file: c[1], reference: c[3], samples: Number(c[5]), gender: c[6] }));
  const bySentence = new Map<number, Clip>();
  for (const r of [...rows].sort((a, b) => a.file.localeCompare(b.file))) if (!bySentence.has(r.sentence)) bySentence.set(r.sentence, r);
  return [...bySentence.values()].sort((a, b) => a.sentence - b.sentence).slice(0, count);
}

function extract(clips: Clip[]): string {
  const dir = join(".echo-cache", "fleurs", lang);
  mkdirSync(dir, { recursive: true });
  const missing = clips.filter((c) => !existsSync(join(dir, "test", c.file)));
  if (missing.length) execFileSync("tar", ["-xzf", join(fleurs, `${lang}-test.tar.gz`), "-C", dir, ...missing.map((c) => `test/${c.file}`)]);
  return join(dir, "test");
}

const add = (a: ErrorCounts, b: ErrorCounts): ErrorCounts => ({ wordErrors: a.wordErrors + b.wordErrors, words: a.words + b.words, charErrors: a.charErrors + b.charErrors, chars: a.chars + b.chars });
const zero = (): ErrorCounts => ({ wordErrors: 0, words: 0, charErrors: 0, chars: 0 });

async function main() {
  const clips = subset();
  const dir = extract(clips);
  const rssBefore = process.memoryUsage().rss;
  const { recognizer, loadMs } = await loadRecognizer(modelId, join(modelDir, modelId), threads);
  const rssAfterLoad = process.memoryUsage().rss;
  let peakRss = rssAfterLoad;
  const prompt = vocabularyPrompts();
  const rows: unknown[] = [];
  let auto = zero();
  let autoNeutral = zero();
  let forced = zero();
  let forcedNeutral = zero();
  let detectedRight = 0;
  let audioMs = 0;
  let recognitionMs = 0;
  const rtfs: number[] = [];
  for (const c of clips) {
    const { samples, sampleRate } = decodeWav(new Uint8Array(readFileSync(join(dir, c.file))));
    if (sampleRate !== 16000) throw new Error(`${c.file}: ${sampleRate} Hz`);
    const clipMs = (samples.length / 16000) * 1000;
    const input = normalizePeak(samples.subarray(0, Math.min(samples.length, 480000)).slice()).samples;
    const t0 = performance.now();
    const out = await recognizer.transcribe(input, { language: "auto", languages: ["en", "hi"], prompt });
    const ms = performance.now() - t0;
    peakRss = Math.max(peakRss, process.memoryUsage().rss);
    const right = out.language === target;
    if (right) detectedRight++;
    let forcedText = out.text;
    if (!right) forcedText = (await recognizer.transcribe(input, { language: target, prompt })).text;
    const a = errorCounts(c.reference, out.text);
    const an = scriptNeutralCounts(c.reference, out.text);
    const f = errorCounts(c.reference, forcedText);
    const fn = scriptNeutralCounts(c.reference, forcedText);
    auto = add(auto, a);
    autoNeutral = add(autoNeutral, an);
    forced = add(forced, f);
    forcedNeutral = add(forcedNeutral, fn);
    audioMs += clipMs;
    recognitionMs += ms;
    rtfs.push(ms / clipMs);
    rows.push({ file: c.file, sentence: c.sentence, gender: c.gender, reference: c.reference, transcript: out.text, detected: out.language, languageProbability: out.languageProbability, forced: right ? null : forcedText, wer: rate(a.wordErrors, a.words), cer: rate(a.charErrors, a.chars), ms: Math.round(ms), clipMs: Math.round(clipMs), flags: [out.repetition && "repetition", out.scriptStopped && "script_stopped"].filter(Boolean) });
    process.stdout.write(`${right ? "·" : "!"} ${c.file} ${out.language} wer=${rate(a.wordErrors, a.words).toFixed(2)} ${JSON.stringify(out.text.slice(0, 80))}\n`);
  }
  rtfs.sort((x, y) => x - y);
  const summary = {
    model: modelId,
    set: `fleurs-${lang}-test`,
    clips: clips.length,
    threads,
    runtime: "onnxruntime-web 1.31.1 (wasm, Node)",
    prompt: "vocabulary for English, none for Hindi",
    languageDetection: { correct: detectedRight, of: clips.length },
    auto: { wer: rate(auto.wordErrors, auto.words), cer: rate(auto.charErrors, auto.chars), werScriptNeutral: rate(autoNeutral.wordErrors, autoNeutral.words), cerScriptNeutral: rate(autoNeutral.charErrors, autoNeutral.chars) },
    forced: { wer: rate(forced.wordErrors, forced.words), cer: rate(forced.charErrors, forced.chars), werScriptNeutral: rate(forcedNeutral.wordErrors, forcedNeutral.words), cerScriptNeutral: rate(forcedNeutral.charErrors, forcedNeutral.chars) },
    audioSeconds: Math.round(audioMs / 100) / 10,
    rtf: recognitionMs / audioMs,
    medianRtf: rtfs[Math.floor(rtfs.length / 2)],
    p90Rtf: rtfs[Math.floor(rtfs.length * 0.9)],
    loadMs: Math.round(loadMs),
    memoryMb: { beforeLoad: Math.round(rssBefore / 2 ** 20), afterLoad: Math.round(rssAfterLoad / 2 ** 20), peak: Math.round(peakRss / 2 ** 20) },
  };
  mkdirSync(".echo-cache/results", { recursive: true });
  writeFileSync(`.echo-cache/results/fleurs-${lang}-${modelId}.json`, JSON.stringify({ summary, rows }, null, 1));
  console.log(JSON.stringify(summary, null, 1));
  await recognizer.dispose();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
