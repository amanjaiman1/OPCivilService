/* PROJECT ECHO — writes the audio corpus as JSON for the generator (scripts/echo-audio/generate.py). */
import { writeFileSync, mkdirSync } from "node:fs";
import { AUDIO_CORPUS } from "../../tests/echo/audio/corpus";
import { AUDIO_PHASE03 } from "../../tests/echo/audio/corpus-phase03";

// `-- --corpus phase03` writes the Phase 03 corpus (to .echo-cache/audio-p3 by default).
const phase03 = process.argv.includes("--corpus") && process.argv[process.argv.indexOf("--corpus") + 1] === "phase03";
const positional = process.argv.slice(2).filter((a, i, all) => a !== "--corpus" && all[i - 1] !== "--corpus");
const out = positional[0] ?? (phase03 ? ".echo-cache/audio-p3/corpus.json" : ".echo-cache/audio/corpus.json");
const corpus = phase03 ? AUDIO_PHASE03 : AUDIO_CORPUS;
mkdirSync(out.replace(/\/[^/]+$/, ""), { recursive: true });
writeFileSync(out, JSON.stringify(corpus.map(({ id, set, script, voice, ttsLang, speed, noise, pauseSeconds, silent }) => ({ id, set, script, voice, ttsLang, speed, noise, pauseSeconds: pauseSeconds ?? 0, silent: Boolean(silent) })), null, 1));
console.log(`${corpus.length} clips → ${out}`);
