/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — re-judging saved transcripts
   npx tsx scripts/echo-audio/rescore.ts .echo-cache/results/first-run/whisper-base-int8-auto-all.json

   A recogniser's output doesn't depend on the agents, so after a
   pipeline change the saved transcripts are run through the agents
   again rather than through the recogniser. Writes <file>-rescored.json
   beside the original, which is left as it was: the first run stays
   the first run.
   ════════════════════════════════════════════════════════════════ */

import { readFileSync, writeFileSync } from "node:fs";
import { EchoOrchestrator } from "@/lib/echo/orchestrator";
import { AUDIO_CORPUS } from "../../tests/echo/audio/corpus";
import { AUDIO_PHASE03 } from "../../tests/echo/audio/corpus-phase03";
import { evaluate } from "./evaluate";

interface SavedRow {
  id: string;
  set: string;
  language: string;
  transcript: string;
  passed: boolean;
  problems: string[];
  incorrectValidProposal: boolean;
  [k: string]: unknown;
}

async function main() {
  const file = process.argv[2];
  if (!file) throw new Error("Give a results file.");
  const saved = JSON.parse(readFileSync(file, "utf8")) as { summary: Record<string, unknown>; rows: SavedRow[] };
  const echo = new EchoOrchestrator();
  const rows: SavedRow[] = [];
  const changed: string[] = [];
  for (const r of saved.rows) {
    // Phase 02 and Phase 03 clip ids never overlap (dev-/heldout- and p3-).
    const c = [...AUDIO_CORPUS, ...AUDIO_PHASE03].find((x) => x.id === r.id);
    if (!c) throw new Error(`${r.id} is no longer in the corpus`);
    const v = await evaluate(echo, c, r.transcript);
    const next = { ...r, interpreted: v.text, repaired: v.repaired, passed: v.problems.length === 0, problems: v.problems, proposals: (v.result?.proposals ?? []).map((p) => ({ field: p.fieldId, state: p.state, reasons: p.reasons })), incorrectValidProposal: v.wrongValid.length > 0, incorrectValid: v.wrongValid.map((p) => `${p.fieldId} ${p.operation} ${JSON.stringify(p.proposed)}`) };
    if (next.passed !== r.passed || next.incorrectValidProposal !== r.incorrectValidProposal) changed.push(`${r.id}: passed ${r.passed}→${next.passed}, wrong valid ${r.incorrectValidProposal}→${next.incorrectValidProposal}`);
    rows.push(next);
  }
  const count = (set: string) => {
    const rs = rows.filter((r) => set === "all" || r.set === set);
    return { clips: rs.length, passed: rs.filter((r) => r.passed).length, incorrectValidProposals: rs.filter((r) => r.incorrectValidProposal).length };
  };
  const summary = { ...saved.summary, rescored: true, rescoredCounts: { all: count("all"), dev: count("dev"), heldout: count("heldout") }, changed };
  const out = file.replace(/\.json$/, "-rescored.json");
  writeFileSync(out, JSON.stringify({ summary, rows }, null, 1));
  console.log(JSON.stringify({ file: out, ...summary.rescoredCounts, changed }, null, 1));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
