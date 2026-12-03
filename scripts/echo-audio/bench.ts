/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — audio to proposal, measured end to end
   npm run echo:audio-bench -- --model whisper-base-int8 [--language auto|oracle] [--set dev|heldout|all]

   For every clip: voice activity detection, the local recogniser
   (onnxruntime-web, WebAssembly, under Node), spoken repairs, then the
   same Echo pipeline typed input goes through, on the synthetic
   account. A clip passes only if its proposals are exactly the expected
   ones: a transcript that reads well but puts the wrong value in the
   wrong field is a failure. Writes .echo-cache/results/<model>-<language>-<set>.json.
   ════════════════════════════════════════════════════════════════ */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { EchoOrchestrator } from "@/lib/echo/orchestrator";
import { decodeWav, normalizePeak } from "@/lib/echo/speech/audio";
import { detectSpeech } from "@/lib/echo/speech/vad";
import { heardNothing, isSilenceArtefact } from "@/lib/echo/speech/merge";
import { vocabularyPrompt, vocabularyPrompts } from "@/lib/echo/speech/vocabulary";
import { AUDIO_CORPUS, type AudioCase } from "../../tests/echo/audio/corpus";
import { AUDIO_PHASE03 } from "../../tests/echo/audio/corpus-phase03";
import { evaluate } from "./evaluate";
import { amountsPreserved, errorCounts, rate, scriptNeutralCounts } from "./metrics";
import { loadRecognizer } from "./node-recognizer";

const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const modelId = arg("model", "whisper-base-int8");
const languageMode = arg("language", "auto");
const which = arg("set", "all");
const threads = Number(arg("threads", "2"));
const modelDir = arg("models", ".echo-cache/models");
/** "phase03": the Phase 03 held-out commands (tests/echo/audio/corpus-phase03.ts), audio in .echo-cache/audio-p3. */
const corpusName = arg("corpus", "phase02");
const audioDir = arg("audio", corpusName === "phase03" ? ".echo-cache/audio-p3" : ".echo-cache/audio");
const only = arg("only", "");
/**
 * The exam-vocabulary prompt (speech/vocabulary.ts): "lang" (one per detected language,
 * as the app uses it), "en" (the English list for every language) or "off".
 */
const promptMode = arg("prompt", "lang");
/** Decoding limited to Latin and Devanagari (whisper/script.ts): on by default. */
const constrain = arg("scripts", "on") !== "off";
const tag = arg("tag", "");
const variant = `${promptMode === "lang" ? "" : promptMode === "off" ? "-noprompt" : `-prompt-${promptMode}`}${constrain ? "" : "-anyscript"}${tag ? `-${tag}` : ""}`;

const languageFor = (c: AudioCase): "auto" | "en" | "hi" =>
  languageMode === "oracle" ? (c.language === "hi" || c.language === "hinglish" ? "hi" : "en") : (languageMode as "auto" | "en" | "hi");

interface Row {
  id: string;
  set: string;
  language: string;
  tags: string[];
  voice: string;
  noise: string;
  reference: string;
  transcript: string;
  interpreted: string;
  repaired: boolean;
  detected: string;
  languageProbability: number | null;
  wordErrors: number;
  words: number;
  charErrors: number;
  chars: number;
  /** The counts with both texts in one Latin spelling (metrics.ts). */
  neutral: { wordErrors: number; words: number; charErrors: number; chars: number };
  amountsPreserved: boolean;
  speechMs: number;
  audioMs: number;
  recognitionMs: number;
  rtf: number;
  timings: unknown;
  flags: string[];
  passed: boolean;
  problems: string[];
  proposals: { field: string; state: string; reasons: string[] }[];
  incorrectValidProposal: boolean;
  incorrectValid: string[];
}

async function main() {
  const corpus = corpusName === "phase03" ? AUDIO_PHASE03 : AUDIO_CORPUS;
  const cases = corpus.filter((c) => (which === "all" || c.set === which) && (!only || c.id === only));
  const rssBefore = process.memoryUsage().rss;
  const { recognizer, loadMs } = await loadRecognizer(modelId, join(modelDir, modelId), threads, { constrainScripts: constrain });
  const rssAfterLoad = process.memoryUsage().rss;
  let peakRss = rssAfterLoad;
  const prompt = promptMode === "lang" ? vocabularyPrompts() : promptMode === "en" ? vocabularyPrompt() : undefined;
  const echo = new EchoOrchestrator();
  const rows: Row[] = [];
  for (const c of cases) {
    const { samples, sampleRate } = decodeWav(new Uint8Array(readFileSync(join(audioDir, `${c.id}.wav`))));
    if (sampleRate !== 16000) throw new Error(`${c.id}: ${sampleRate} Hz`);
    const audioMs = (samples.length / 16000) * 1000;
    const t0 = performance.now();
    const vad = detectSpeech(samples);
    let transcript = "";
    let language = "-";
    let languageProbability: number | null = null;
    let recognitionMs = 0;
    let timings = null;
    let flags: string[] = [];
    if (!vad.silenceOnly) {
      const { samples: input } = normalizePeak(samples);
      const out = await recognizer.transcribe(input, { language: languageFor(c), languages: ["en", "hi"], prompt });
      recognitionMs = performance.now() - t0;
      peakRss = Math.max(peakRss, process.memoryUsage().rss);
      timings = out.timings;
      flags = [out.repetition && "repetition", out.scriptStopped && "script_stopped"].filter((x): x is string => Boolean(x));
      language = out.language;
      languageProbability = out.languageProbability;
      transcript = heardNothing(out.noSpeechProbability, out.avgLogProb) ? "" : out.text;
      if (isSilenceArtefact(transcript, vad.speechMs)) transcript = "";
    }
    const { text, repaired, result, problems, wrongValid } = await evaluate(echo, c, transcript);
    const counts = c.silent ? { wordErrors: 0, words: 0, charErrors: 0, chars: 0 } : errorCounts(c.reference, transcript);
    const neutral = c.silent ? { wordErrors: 0, words: 0, charErrors: 0, chars: 0 } : scriptNeutralCounts(c.reference, transcript);
    rows.push({
      id: c.id,
      set: c.set,
      language: c.language,
      tags: c.tags,
      voice: c.voice,
      noise: c.noise,
      reference: c.reference,
      transcript,
      interpreted: text,
      repaired,
      detected: language,
      languageProbability,
      ...counts,
      neutral,
      amountsPreserved: c.silent ? true : amountsPreserved(c.reference, transcript),
      speechMs: vad.speechMs,
      audioMs,
      recognitionMs,
      rtf: recognitionMs / audioMs,
      timings,
      flags,
      passed: problems.length === 0,
      problems,
      proposals: (result?.proposals ?? []).map((p) => ({ field: p.fieldId, state: p.state, reasons: p.reasons })),
      incorrectValidProposal: wrongValid.length > 0,
      incorrectValid: wrongValid.map((p) => `${p.fieldId} ${p.operation} ${JSON.stringify(p.proposed)}`),
    });
    process.stdout.write(`${problems.length ? "✗" : "✓"} ${c.id} [${c.language}] ${JSON.stringify(transcript)}${problems.length ? `  ${problems.join("; ")}` : ""}\n`);
  }
  const by = (pred: (r: Row) => boolean) => rows.filter(pred);
  const summarize = (rs: Row[]) => ({
    clips: rs.length,
    passed: rs.filter((r) => r.passed).length,
    wer: rate(rs.reduce((a, r) => a + r.wordErrors, 0), rs.reduce((a, r) => a + r.words, 0)),
    cer: rate(rs.reduce((a, r) => a + r.charErrors, 0), rs.reduce((a, r) => a + r.chars, 0)),
    werScriptNeutral: rate(rs.reduce((a, r) => a + r.neutral.wordErrors, 0), rs.reduce((a, r) => a + r.neutral.words, 0)),
    cerScriptNeutral: rate(rs.reduce((a, r) => a + r.neutral.charErrors, 0), rs.reduce((a, r) => a + r.neutral.chars, 0)),
    amountsPreserved: rs.filter((r) => r.amountsPreserved).length,
    incorrectValidProposals: rs.filter((r) => r.incorrectValidProposal).length,
    medianRtf: median(rs.filter((r) => r.recognitionMs > 0).map((r) => r.rtf)),
    medianRecognitionMs: median(rs.filter((r) => r.recognitionMs > 0).map((r) => r.recognitionMs)),
  });
  const summary = {
    model: modelId,
    languageMode,
    set: which,
    prompt: promptMode,
    scriptsConstrained: constrain,
    threads,
    runtime: "onnxruntime-web 1.31.1 (wasm, Node)",
    loadMs,
    memoryMb: { beforeLoad: Math.round(rssBefore / 2 ** 20), afterLoad: Math.round(rssAfterLoad / 2 ** 20), peak: Math.round(peakRss / 2 ** 20) },
    all: summarize(rows),
    byLanguage: Object.fromEntries(["en", "en-hi-voice", "hi", "hinglish", "none"].map((l) => [l, summarize(by((r) => r.language === l))])),
    bySet: Object.fromEntries(["dev", "heldout"].map((s) => [s, summarize(by((r) => r.set === s))])),
  };
  mkdirSync(".echo-cache/results", { recursive: true });
  const file = `.echo-cache/results/${corpusName === "phase03" ? "p3-" : ""}${modelId}-${languageMode}-${which}${variant}${only ? `-${only}` : ""}.json`;
  writeFileSync(file, JSON.stringify({ summary, rows }, null, 1));
  console.log(JSON.stringify(summary, null, 1));
  await recognizer.dispose();
}

function median(xs: number[]): number {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
