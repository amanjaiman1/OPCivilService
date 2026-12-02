/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — npm run echo:final-bench -- <label>
   The Phase 06 held-out corpus (tests/echo/corpus-phase06.ts) on its
   three synthetic accounts: every case proposed, scored against the
   right outcome, and the executable ones run through the account
   runtime on an isolated in-memory store, then read back. Reports per
   language, module and operation, never one number, and writes the
   raw results to docs/echo/evidence/phase06/benchmark-<label>.json.
   Offline: no network, no model, no real data.
   ════════════════════════════════════════════════════════════════ */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { MemoryStorage } from "../tests/memory-storage";
import { batchAccountWrites, setActiveAccount, setStorageBackend } from "@/lib/account/scope";
import { blankChronicleState, useChronicle } from "@/lib/store";
import { EchoOrchestrator, type ExecutionReport } from "@/lib/echo/orchestrator";
import { EchoAccountRuntime, type EchoHost } from "@/lib/echo/runtime";
import { snapshotFromStore } from "@/lib/echo/context";
import type { ActionProposal, EchoResult } from "@/lib/echo/types";
import type { ChronicleData } from "@/lib/types";
import { check } from "../tests/echo/bench";
import { accountId, NOW, request, snapshotOf, TODAY, ZONE } from "../tests/echo/fixtures";
import { account06, PHASE06_CORRECTIONS, PHASE06_FRESH, PHASE06_HELDOUT, type Case06 } from "../tests/echo/corpus-phase06";

const label = process.argv[2] ?? "run";
/** "fresh": the unseen variations; "corrected": the held-out corpus with its documented corrections; else as written. */
const CASES: Case06[] = label.includes("fresh")
  ? PHASE06_FRESH
  : label.includes("corrected")
    ? PHASE06_HELDOUT.map((c) => (PHASE06_CORRECTIONS[c.id] ? { ...c, proposals: PHASE06_CORRECTIONS[c.id].proposals, refused: PHASE06_CORRECTIONS[c.id].refused } : c))
    : PHASE06_HELDOUT;
const echo = new EchoOrchestrator();

interface Row {
  id: string;
  account: string;
  lang: string;
  module: string;
  op: string;
  text: string;
  passed: boolean;
  problems: string[];
  expected: number;
  matched: number;
  got: string[];
  /** Valid proposals that don't match an expected valid one: the errors that would write the wrong thing. */
  wrongValid: number;
  valid: number;
  /** Expected valid, came back not valid: a safe miss, but a miss. */
  overRefused: number;
  expectedValid: number;
  numbers: { right: number; of: number };
  dates: { right: number; of: number };
  entities: { right: number; of: number };
  fields: { right: number; of: number };
  execution?: { ran: boolean; correct: boolean; verified: boolean; notes: string[] };
}

function numberOf(p: ActionProposal | undefined): number | string | null {
  const v = p?.proposed;
  if (!v) return null;
  if (v.kind === "number") return Math.round(v.value * 1000) / 1000;
  if (v.kind === "ref") return v.id;
  return null;
}

/** Runs it as the workspace would: propose through the account runtime, approve every valid change, execute, read back. */
async function execute(c: Case06, data: ChronicleData, expected: ActionProposal[]): Promise<Row["execution"]> {
  setStorageBackend(new MemoryStorage() as unknown as Storage);
  setActiveAccount(null);
  useChronicle.setState(blankChronicleState());
  useChronicle.getState().applyCloudSnapshot(data);
  const id = accountId(`p6x-${c.account}`);
  const host: EchoHost = {
    session: { accountId: () => id, generation: () => 1 },
    store: useChronicle,
    snapshot: () => {
      const s = useChronicle.getState() as unknown as ChronicleData;
      return snapshotFromStore(c.permissions?.health === false ? { ...s, lifeLog: [] } : s, id);
    },
    batchWrites: batchAccountWrites,
    clock: { now: () => new Date(NOW).toISOString(), deviceDay: () => TODAY },
    preferences: () => ({ timeZone: ZONE, weekStart: 1 }),
    switches: { enabled: () => true, killed: () => false },
  };
  const rt = new EchoAccountRuntime(host);
  const r = (await rt.propose({ requestId: `${c.id}-x`, text: c.text, permissions: c.permissions ?? { health: true, diary: false } })) as EchoResult;
  const ids = r.proposals.filter((p) => p.state === "valid").map((p) => p.proposalId);
  if (!ids.length) return { ran: false, correct: false, verified: false, notes: ["nothing valid to run"] };
  const approval = rt.approve(r, ids);
  const report = (await rt.execute(r, approval as never)) as ExecutionReport;
  const s = useChronicle.getState() as unknown as ChronicleData;
  const notes: string[] = [];
  for (const p of expected) {
    const x = p.params;
    if (!x) continue;
    if (x.action === "journal.day.apply") {
      const day = s.journal.find((j) => j.date === x.date);
      if (x.studyMinutes) {
        const got = Math.round((day?.blocks ?? []).filter((b) => b.subjectId === x.studyMinutes!.subjectId).reduce((a, b) => a + b.hours * 60, 0));
        if (got !== numberOf(p)) notes.push(`${x.studyMinutes.subjectId} on ${x.date}: ${got} min, proposed ${numberOf(p)}`);
      }
      if (x.topic && !(day?.completedTopics ?? []).some((t) => (typeof t === "string" ? t === x.topic!.name : t.topicId === x.topic!.topicId))) notes.push(`topic ${x.topic.name} not completed`);
      if (x.revision && !(day?.revisionSessions ?? []).some((rs) => rs.topic === x.revision!.topic)) notes.push(`revision ${x.revision.topic} missing`);
    } else if (x.action === "life.day.apply" && x.key) {
      const got = (s.lifeLog.find((l) => l.date === x.date) as unknown as Record<string, number> | undefined)?.[x.key];
      if (got !== numberOf(p)) notes.push(`${x.key} on ${x.date}: ${got}, proposed ${numberOf(p)}`);
    } else if (x.action === "book.progress.set") {
      const got = s.books.find((b) => b.id === x.bookId)?.currentPage;
      if (got !== x.page) notes.push(`page ${got}, proposed ${x.page}`);
    } else if (x.action === "roadmap.target.complete") {
      const item = s.plans.flatMap((pl) => pl.items ?? []).find((i) => i.id === x.intent.itemId);
      if (item?.status !== "completed") notes.push(`item ${x.intent.itemId} is ${item?.status}`);
    } else if (x.action === "habit.checkin.set") {
      if (!s.habits.find((h) => h.id === x.habitId)?.log?.[x.date]) notes.push(`habit ${x.habitId} not ticked`);
    }
  }
  const verified = report.actions.length > 0 && report.actions.every((a) => a.local === "verified");
  const applied = report.actions.every((a) => a.history.includes("applied_locally"));
  if (!applied) notes.push(`not applied: ${report.actions.map((a) => `${a.state}:${a.reasons.join("+")}`).join(", ")}`);
  return { ran: true, correct: applied && notes.length === 0, verified: verified === (applied && notes.length === 0), notes };
}

async function main() {
  const cache = new Map<string, ChronicleData>();
  const rows: Row[] = [];
  for (const c of CASES) {
    let data = cache.get(c.account);
    if (!data) cache.set(c.account, (data = account06(c.account)));
    const id = accountId(`p6-${c.account}`);
    const r = await echo.propose(request(c.text, { account: id, requestId: c.id, permissions: c.permissions ?? { health: true, diary: false } }), snapshotOf(data, id));
    const problems: string[] = [];
    const exp = c.proposals ?? [];
    exp.forEach((e, i) => problems.push(...check(e, r.proposals[i], i)));
    if (r.proposals.length > exp.length) problems.push(`extra: ${r.proposals.slice(exp.length).map((p) => `${p.fieldId}:${p.state}`).join(",")}`);
    if (c.refused) {
      const reasons = new Set([...r.reasons, ...r.unresolved.map((u) => u.reason), ...r.proposals.flatMap((p) => p.reasons)]);
      if (!reasons.has(c.refused)) problems.push(`reason ${c.refused} missing (${[...reasons].join(",") || r.status})`);
    }
    const valid = r.proposals.filter((p) => p.state === "valid");
    const wrongValid = r.proposals.filter((p, i) => p.state === "valid" && (!exp[i] || exp[i].state !== "valid" || check(exp[i], p, i).length > 0)).length + (c.refused ? valid.length : 0);
    const tally = (pick: (e: (typeof exp)[number]) => unknown, ok: (e: (typeof exp)[number], p: ActionProposal | undefined) => boolean) => {
      const of = exp.filter((e) => pick(e) !== undefined);
      return { right: of.filter((e) => ok(e, r.proposals[exp.indexOf(e)])).length, of: of.length };
    };
    const row: Row = {
      id: c.id,
      account: c.account,
      lang: c.lang,
      module: c.module,
      op: c.op,
      text: c.text,
      passed: problems.length === 0,
      problems,
      expected: exp.length,
      matched: exp.filter((e, i) => check(e, r.proposals[i], i).length === 0).length,
      got: r.proposals.map((p) => `${p.fieldId}:${p.state}${p.reasons.length ? `(${p.reasons.join("+")})` : ""}=${numberOf(p) ?? ""}@${p.effectiveDate ?? ""}`),
      wrongValid,
      valid: valid.length,
      overRefused: exp.filter((e, i) => e.state === "valid" && r.proposals[i]?.state !== "valid").length,
      expectedValid: exp.filter((e) => e.state === "valid").length,
      numbers: tally((e) => (typeof e.proposed === "number" ? e.proposed : undefined), (e, p) => numberOf(p) === e.proposed),
      dates: tally((e) => e.date, (e, p) => p?.effectiveDate === e.date),
      entities: tally((e) => e.entity, (e, p) => Boolean(p && check({ field: p.fieldId, state: p.state, entity: e.entity }, p, 0).length === 0)),
      fields: tally((e) => e.field, (e, p) => p?.fieldId === e.field),
    };
    if (c.execute && row.passed) row.execution = await execute(c, data, r.proposals.filter((p) => p.state === "valid"));
    rows.push(row);
  }

  const sum = (xs: Row[], f: (r: Row) => number) => xs.reduce((a, r) => a + f(r), 0);
  const pct = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(1)}%` : "n/a");
  const table = (key: "lang" | "module" | "op") => {
    const groups = [...new Set(rows.map((r) => r[key]))].sort();
    const lines = [`| ${key} | cases | exact | wrong valid proposals | over-refused |`, "|---|---|---|---|---|"];
    for (const g of groups) {
      const xs = rows.filter((r) => r[key] === g);
      lines.push(`| ${g} | ${xs.length} | ${sum(xs, (r) => +r.passed)} (${pct(sum(xs, (r) => +r.passed), xs.length)}) | ${sum(xs, (r) => r.wrongValid)} of ${sum(xs, (r) => r.valid)} | ${sum(xs, (r) => r.overRefused)} of ${sum(xs, (r) => r.expectedValid)} |`);
    }
    return lines.join("\n");
  };
  const ex = rows.filter((r) => r.execution?.ran);
  const metric = (name: string, right: number, of: number) => `| ${name} | ${right} / ${of} | ${pct(right, of)} |`;
  const multi = rows.filter((r) => r.expected >= 2);
  const refusedCases = CASES.filter((c) => c.refused || c.op === "refuse");
  const summary = [
    `# Phase 06 held-out benchmark: ${label}`,
    "",
    `${rows.length} cases on 3 synthetic accounts. Deterministic: the same input and records give the same result.`,
    "",
    "| Measure | Right | Rate |",
    "|---|---|---|",
    metric("Exact case (every expected proposal, nothing extra)", sum(rows, (r) => +r.passed), rows.length),
    metric("Field mapping (per expected proposal)", sum(rows, (r) => r.fields.right), sum(rows, (r) => r.fields.of)),
    metric("Entity resolution (where an entity is expected)", sum(rows, (r) => r.entities.right), sum(rows, (r) => r.entities.of)),
    metric("Numbers (proposed value)", sum(rows, (r) => r.numbers.right), sum(rows, (r) => r.numbers.of)),
    metric("Dates", sum(rows, (r) => r.dates.right), sum(rows, (r) => r.dates.of)),
    metric("Multi-intent recall (proposals matched in cases with two or more)", sum(multi, (r) => r.matched), sum(multi, (r) => r.expected)),
    metric("Unsupported and refused instructions handled right", refusedCases.filter((c) => rows.find((r) => r.id === c.id)!.passed).length, refusedCases.length),
    metric("Clarifications asked right", rows.filter((r) => r.op === "clarify" && r.passed).length, rows.filter((r) => r.op === "clarify").length),
    metric("Duplicates caught", rows.filter((r) => r.op === "duplicate" && r.passed).length, rows.filter((r) => r.op === "duplicate").length),
    metric("Executed exactly (records hold the proposed values)", ex.filter((r) => r.execution!.correct).length, ex.length),
    metric("Verification agreed with the records", ex.filter((r) => r.execution!.verified).length, ex.length),
    "",
    `Incorrect valid proposals (would write the wrong thing if approved): ${sum(rows, (r) => r.wrongValid)} of ${sum(rows, (r) => r.valid)} valid proposals (${pct(sum(rows, (r) => r.wrongValid), sum(rows, (r) => r.valid))}).`,
    `Expected-valid changes that came back not valid (safe, but a miss): ${sum(rows, (r) => r.overRefused)} of ${sum(rows, (r) => r.expectedValid)} (${pct(sum(rows, (r) => r.overRefused), sum(rows, (r) => r.expectedValid))}).`,
    "",
    "## By language",
    table("lang"),
    "",
    "## By module",
    table("module"),
    "",
    "## By operation",
    table("op"),
    "",
    "## Failures",
    ...rows.filter((r) => !r.passed || (r.execution && !r.execution.correct)).map((r) => `- ${r.id} [${r.account}, ${r.lang}, ${r.module}/${r.op}] "${r.text}": ${[...r.problems, ...(r.execution?.notes ?? [])].join("; ")} → got ${r.got.join(" | ") || "nothing"}`),
  ].join("\n");
  const dir = join(process.cwd(), "docs/echo/evidence/phase06");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `benchmark-${label}.json`), JSON.stringify(rows, null, 1));
  writeFileSync(join(dir, `benchmark-${label}.md`), summary + "\n");
  console.log(summary);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
