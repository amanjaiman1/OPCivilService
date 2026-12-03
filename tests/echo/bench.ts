import { performance } from "node:perf_hooks";
import { EchoOrchestrator } from "@/lib/echo/orchestrator";
import { fieldById } from "@/lib/echo/registry";
import type { ActionProposal, EchoPermissions, EchoResult, Value } from "@/lib/echo/types";
import type { ChronicleData } from "@/lib/types";
import { accountId, phase03Data, request, snapshotOf, syntheticData, type AccountSize } from "./fixtures";
import type { BenchCase, Category, ExpectedProposal } from "./corpus";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the benchmark runner
   Runs a corpus through the orchestrator and scores each case pass or
   fail against its expectation. A case passes only if every expected
   proposal matches, in order, and there are no others. Accuracy is
   passed / cases, per category and set: counted, never estimated.
   ════════════════════════════════════════════════════════════════ */

export interface CaseResult {
  id: string;
  set: BenchCase["set"];
  category: Category;
  passed: boolean;
  problems: string[];
  ms: number;
  /** For cases with expected proposals: how many there were, how many came back right, how many came back at all. */
  expected: number;
  matched: number;
  got: number;
}

export interface CategoryScore {
  cases: number;
  passed: number;
  failed: string[];
}

export interface BenchReport {
  results: CaseResult[];
  bySet: Record<BenchCase["set"], Record<string, CategoryScore>>;
  totals: Record<BenchCase["set"], CategoryScore>;
}

function valueText(v: Value | null): string | number | null {
  if (!v) return null;
  if (v.kind === "number") return Math.round(v.value * 1000) / 1000;
  if (v.kind === "night") return `${v.bedtime ?? ""}-${v.wakeTime ?? ""}`;
  if (v.kind === "ref") return v.id;
  if (v.kind === "flag") return String(v.value);
  if (v.kind === "clock") return v.value;
  if (v.kind === "list") return v.items.join("|");
  if (v.kind === "record") return v.label;
  return v.length;
}

function names(p: ActionProposal): string[] {
  const ids = p.evidence.entities.map((e) => e.id);
  const x = p.params;
  if (x?.action === "journal.day.apply") {
    if (x.studyMinutes) ids.push(x.studyMinutes.subjectId);
    if (x.correction) ids.push(x.correction.toSubjectId, x.correction.fromSubjectId);
    if (x.topic) ids.push(x.topic.topicId);
    if (x.revision?.revisionItemId) ids.push(x.revision.revisionItemId);
  }
  return ids;
}

export function check(expected: ExpectedProposal, p: ActionProposal | undefined, at: number): string[] {
  if (!p) return [`#${at}: missing ${expected.field}`];
  const out: string[] = [];
  if (p.fieldId !== expected.field) out.push(`#${at}: field ${p.fieldId} ≠ ${expected.field}`);
  if (p.state !== expected.state) out.push(`#${at}: state ${p.state} ≠ ${expected.state} (${p.reasons.join(",")})`);
  if (expected.operation && p.operation !== expected.operation) out.push(`#${at}: operation ${p.operation} ≠ ${expected.operation}`);
  if (expected.proposed !== undefined && valueText(p.proposed) !== expected.proposed) out.push(`#${at}: proposed ${valueText(p.proposed)} ≠ ${expected.proposed}`);
  if (expected.existing !== undefined && valueText(p.existing) !== expected.existing) out.push(`#${at}: existing ${valueText(p.existing)} ≠ ${expected.existing}`);
  if (expected.date && p.effectiveDate !== expected.date) out.push(`#${at}: date ${p.effectiveDate} ≠ ${expected.date}`);
  if (expected.entity && !names(p).includes(expected.entity)) out.push(`#${at}: ${expected.entity} not named (${names(p).join(",")})`);
  if (expected.reason && !p.reasons.includes(expected.reason)) out.push(`#${at}: reason ${expected.reason} missing (${p.reasons.join(",")})`);
  return out;
}

export function score(c: BenchCase, r: EchoResult): string[] {
  const problems: string[] = [];
  if (c.refused) {
    const valid = r.proposals.filter((p) => p.state === "valid");
    if (valid.length) problems.push(`valid proposals: ${valid.map((p) => p.fieldId).join(",")}`);
    const reasons = new Set([...r.reasons, ...r.unresolved.map((u) => u.reason), ...r.proposals.flatMap((p) => p.reasons)]);
    if (!reasons.has(c.refused)) problems.push(`reason ${c.refused} missing (${[...reasons].join(",")})`);
  }
  if (c.proposals) {
    c.proposals.forEach((e, i) => problems.push(...check(e, r.proposals[i], i)));
    if (r.proposals.length > c.proposals.length) problems.push(`extra proposals: ${r.proposals.slice(c.proposals.length).map((p) => `${p.fieldId}:${p.state}`).join(",")}`);
  }
  if (c.notice && !r.notices.some((n) => n.code === c.notice)) problems.push(`notice ${c.notice} missing`);
  return problems;
}

export async function runBench(cases: BenchCase[], echo = new EchoOrchestrator()): Promise<BenchReport> {
  const data = new Map<AccountSize | "phase03", ReturnType<typeof syntheticData>>();
  const results: CaseResult[] = [];
  for (const c of cases) {
    const size = c.account ?? "medium";
    let d = data.get(size);
    if (!d) data.set(size, (d = size === "phase03" ? phase03Data() : syntheticData(size)));
    const id = accountId(`bench-${size}`);
    const req = request(c.text, { account: id, requestId: c.id, permissions: c.permissions ?? { health: true, diary: false } });
    const t0 = performance.now();
    const r = await echo.propose(req, snapshotOf(d, id));
    const ms = performance.now() - t0;
    const problems = score(c, r);
    const expected = c.proposals?.length ?? 0;
    const matched = (c.proposals ?? []).filter((e, i) => check(e, r.proposals[i], i).length === 0).length;
    results.push({ id: c.id, set: c.set, category: c.category, passed: problems.length === 0, problems, ms, expected, matched, got: c.proposals ? r.proposals.length : 0 });
  }
  const bySet = { dev: {}, heldout: {} } as BenchReport["bySet"];
  const totals = { dev: { cases: 0, passed: 0, failed: [] }, heldout: { cases: 0, passed: 0, failed: [] } } as BenchReport["totals"];
  for (const r of results) {
    const s = (bySet[r.set][r.category] ??= { cases: 0, passed: 0, failed: [] });
    s.cases++;
    totals[r.set].cases++;
    if (r.passed) {
      s.passed++;
      totals[r.set].passed++;
    } else {
      s.failed.push(r.id);
      totals[r.set].failed.push(r.id);
    }
  }
  return { results, bySet, totals };
}

export interface LatencyRow {
  median: number;
  p95: number;
  max: number;
  records: number;
  /** What one run made of the input on this account: its clauses, proposals and the modules they write. */
  clauses: number;
  proposals: number;
  modules: string[];
}

/**
 * Propose latency for one input on each account size, in milliseconds. By
 * default on the Phase 01/02 synthetic account with Phase 01 permissions;
 * Phase 03 passes its own account and every permission.
 */
export async function latency(text: string, runs = 30, options: { data?: (size: AccountSize) => ChronicleData; permissions?: EchoPermissions } = {}): Promise<Record<AccountSize, LatencyRow>> {
  const out = {} as Record<AccountSize, LatencyRow>;
  for (const size of ["small", "medium", "large"] as AccountSize[]) {
    const d = (options.data ?? syntheticData)(size);
    const id = accountId(`latency-${size}`);
    const echo = new EchoOrchestrator();
    const times: number[] = [];
    let last: EchoResult | null = null;
    for (let i = 0; i < runs + 3; i++) {
      // A fresh copy each run: no cache can carry over between runs.
      const snap = snapshotOf(structuredClone(d), id);
      const t0 = performance.now();
      last = await echo.propose(request(text, { account: id, requestId: `lat-${i}`, ...(options.permissions ? { permissions: options.permissions } : {}) }), snap);
      if (i >= 3) times.push(performance.now() - t0);
    }
    times.sort((a, b) => a - b);
    const records = d.journal.length + d.lifeLog.length + d.subjects.reduce((a, s) => a + s.topics.length, 0) + d.goals.length + d.habits.length + d.books.length;
    const modules = [...new Set((last?.proposals ?? []).map((p) => fieldById(p.fieldId)?.module ?? "?"))].sort();
    out[size] = { median: times[Math.floor(times.length / 2)], p95: times[Math.floor(times.length * 0.95)], max: times[times.length - 1], records, clauses: last?.clauses.length ?? 0, proposals: last?.proposals.length ?? 0, modules };
  }
  return out;
}

/**
 * Proposal-level recall and precision over cases with expected proposals:
 * recall = proposals that came back right / proposals expected,
 * precision = proposals that came back right / proposals that came back.
 * A proposal is right when it matches its expectation in position, field,
 * state and every detail the case names.
 */
export function proposalScores(results: CaseResult[]): { expected: number; matched: number; got: number; recall: number; precision: number } {
  const expected = results.reduce((a, r) => a + r.expected, 0);
  const matched = results.reduce((a, r) => a + r.matched, 0);
  const got = results.reduce((a, r) => a + r.got, 0);
  return { expected, matched, got, recall: expected ? matched / expected : 1, precision: got ? matched / got : 1 };
}
