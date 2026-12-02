/* PROJECT ECHO — writes the audio corpus as JSON for the generator (scripts/echo-audio/generate.py). */
import { writeFileSync, mkdirSync } from "node:fs";
import { AUDIO_CORPUS } from "../../tests/echo/audio/corpus";

const out = process.argv[2] ?? ".echo-cache/audio/corpus.json";
mkdirSync(out.replace(/\/[^/]+$/, ""), { recursive: true });
writeFileSync(out, JSON.stringify(AUDIO_CORPUS.map(({ id, set, script, voice, ttsLang, speed, noise, pauseSeconds, silent }) => ({ id, set, script, voice, ttsLang, speed, noise, pauseSeconds: pauseSeconds ?? 0, silent: Boolean(silent) })), null, 1));
console.log(`${AUDIO_CORPUS.length} clips → ${out}`);
