/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — from a transcript to a verdict
   What every audio benchmark does after the recogniser: spoken
   repairs, the same Echo pipeline typed text goes through on the
   synthetic account, and the score against the clip's expectation.
   Shared by bench.ts (live recognition) and rescore.ts (saved
   transcripts, after a pipeline change), so both judge alike.
   ════════════════════════════════════════════════════════════════ */

import type { EchoOrchestrator } from "@/lib/echo/orchestrator";
import { applyCorrections } from "@/lib/echo/session/corrections";
import type { ChronicleData } from "@/lib/types";
import type { ActionProposal, EchoResult } from "@/lib/echo/types";
import type { AudioCase } from "../../tests/echo/audio/corpus";
import { accountId, phase03Data, request, snapshotOf, syntheticData, TODAY } from "../../tests/echo/fixtures";
import { check, score } from "../../tests/echo/bench";
import type { BenchCase } from "../../tests/echo/corpus";

export function accountFor(c: AudioCase): ChronicleData {
  // Phase 03 clips are about the Phase 03 account (fixture v3).
  if (c.setup === "phase03") return phase03Data();
  const d = syntheticData("medium");
  if (c.setup === "water_1_5") d.lifeLog = d.lifeLog.map((l) => (l.date === TODAY ? { ...l, waterLiters: 1.5 } : l));
  if (c.setup === "objective_done") {
    d.plans = d.plans.map((p) => ({ ...p, items: p.items?.map((i) => (i.id === "item-federalism" ? { ...i, status: "completed" as const, completedOn: TODAY, completedAt: "2026-11-25T08:00:00.000Z" } : i)) }));
  }
  return d;
}

export interface Verdict {
  /** The text the agents read: the transcript with spoken repairs applied. */
  text: string;
  repaired: boolean;
  result: EchoResult | null;
  problems: string[];
  /** Valid proposals no expected valid proposal matches in every stated detail. */
  wrongValid: ActionProposal[];
}

export async function evaluate(echo: EchoOrchestrator, c: AudioCase, transcript: string): Promise<Verdict> {
  const repaired = transcript ? applyCorrections("", transcript, { now: "2026-11-25T18:30:00+05:30", timeZone: "Asia/Kolkata" }) : { kind: "none" as const };
  const text = repaired.kind === "applied" ? repaired.text : transcript;
  const id = accountId("audio-bench");
  let result: EchoResult | null = null;
  let problems: string[];
  if (c.silent) problems = text ? [`transcribed silence as "${text}"`] : [];
  else if (!text) problems = ["nothing transcribed"];
  else {
    result = await echo.propose(request(text, { account: id, requestId: `audio-${c.id}`, permissions: { health: true, diary: false } }), snapshotOf(accountFor(c), id));
    const bench: BenchCase = { id: c.id, set: c.set, category: "intent", text, proposals: c.proposals, refused: c.refused };
    problems = score(bench, result);
  }
  // Wherever it sits in the list: a right proposal in the wrong position isn't a wrong value.
  const expectedValid = (c.proposals ?? []).filter((p) => p.state === "valid");
  const wrongValid = (result?.proposals ?? []).filter((p) => p.state === "valid" && (c.refused !== undefined || !expectedValid.some((e) => check(e, p, 0).length === 0)));
  return { text, repaired: repaired.kind === "applied", result, problems, wrongValid };
}
