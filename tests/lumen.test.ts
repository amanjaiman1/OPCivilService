import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { LEARNING_GROUPS, WALKTHROUGHS, durationLabel, durationShort, walkthroughForPath, walkthroughMeta } from "@/lib/walkthroughs/registry";
import { INTROS } from "@/lib/walkthroughs/lumen";
import { GUIDES } from "@/lib/walkthroughs/guide";
import { buildDefinition } from "@/lib/walkthroughs/definitions";
import { demoWorld } from "@/lib/walkthroughs/fixtures";
import { lessonSeconds } from "@/lib/walkthroughs/playback";
import { runPractice, stepProblem } from "@/lib/walkthroughs/practice";
import { nextRecord, statusWord, walkthroughStatus } from "@/lib/walkthroughs/progress";
import { mockScore, readGoal, readHabit, revisionLadder, studyOutcomes } from "@/lib/walkthroughs/outcomes";
import { FOCUS_DEFAULTS, FOCUS_MODE_CARDS } from "@/lib/walkthroughs/lessons/intelligence";
import { DEFAULT_FOCUS_PREFS } from "@/lib/focus/records";
import { applyRevision } from "@/lib/revision";
import { normalizeMockSections } from "@/lib/mock-analytics";
import { advance, finish, measure, pause, resume, startSession } from "@/lib/focus/engine";
import { fromISODate } from "@/lib/utils";
import type { DemoPrefs, DemoValue, Practice, Scene, WalkthroughRecord } from "@/lib/walkthroughs/types";

/* ════════════════════════════════════════════════════════════════
   PROJECT LUMEN — the lessons, held to what they promise
   Every lesson opens on its purpose, plays in an honest time, ends on
   its completion, and has a practice that can be finished with its own
   examples and answers gently when something is off. Its practices read
   the student's words with the real engines. Its guides point only at
   controls the pages really have. Progress stays compatible with every
   record written before.
   ════════════════════════════════════════════════════════════════ */

const TODAY = "2026-12-05";
const NOW = `${TODAY}T09:00:00.000Z`;
const prefs = (extra: Partial<DemoPrefs> = {}): DemoPrefs => ({ today: TODAY, timeFormat: "24h", weekStart: 1, echo: true, voice: true, ...extra });
const world = () => demoWorld(TODAY);
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel: string) => readFileSync(resolve(root, rel), "utf8");

/** The answers a student who uses every example would give. */
function exampleAnswers(p: Practice): Record<string, DemoValue> {
  const out: Record<string, DemoValue> = {};
  for (const s of p.steps) if (s.example) out[s.id] = s.example.value;
  return out;
}

/* ── every lesson is complete ────────────────────────────────── */

test("all 22 lessons are registered, each in a Learning Centre group, with an introduction", () => {
  assert.equal(WALKTHROUGHS.length, 22);
  const groups = new Set(LEARNING_GROUPS.map((g) => g.id));
  for (const w of WALKTHROUGHS) {
    assert.ok(groups.has(w.group), `${w.id} is in no group`);
    const intro = INTROS[w.id];
    assert.ok(intro && intro.headline && intro.line && intro.motif, `${w.id} has no introduction`);
    // Purpose before instructions: an introduction names no field.
    assert.doesNotMatch(intro.headline, /\b(field|configure|input|parameter|enter the)\b/i, `${w.id}: "${intro.headline}"`);
  }
  for (const g of LEARNING_GROUPS) assert.ok(WALKTHROUGHS.some((w) => w.group === g.id), `group ${g.id} is empty`);
});

test("every lesson speaks in one headline and one short sentence per step", () => {
  const w = world();
  for (const meta of WALKTHROUGHS) {
    const def = buildDefinition(meta.id, w, prefs());
    const scenes: Scene[] = [...def.chapters, ...(def.extras ?? [])].flatMap((c) => c.scenes);
    for (const s of scenes) {
      assert.ok(s.title.length <= 64, `${meta.id}: the headline "${s.title}" is long`);
      assert.ok(s.text.length <= 150, `${meta.id}: "${s.title}" explains in ${s.text.length} characters`);
      assert.ok((s.text.match(/[.!?](\s|$)/g) ?? []).length <= 2, `${meta.id}: "${s.title}" says more than two sentences`);
    }
  }
});

test("the registry's durations are honest: within a few seconds of each lesson's own timeline", () => {
  const w = world();
  for (const meta of WALKTHROUGHS) {
    const computed = lessonSeconds(buildDefinition(meta.id, w, prefs()).chapters);
    const slack = Math.max(5, computed * 0.15);
    assert.ok(Math.abs(meta.seconds - computed) <= slack, `${meta.id}: the registry says ${meta.seconds}s, the lesson plays in ${computed}s`);
    // A core lesson is short: under a minute at natural speed.
    assert.ok(computed <= 60, `${meta.id} plays for ${computed}s`);
  }
  assert.equal(durationLabel(38), "About 40 seconds");
  assert.equal(durationLabel(70), "About 1 minute");
  assert.equal(durationShort(24), "25 sec");
});

test("every lesson's practice can be finished, and its result says what changed", () => {
  const w = world();
  for (const meta of WALKTHROUGHS) {
    const p = buildDefinition(meta.id, w, prefs()).practice;
    assert.ok(p.title && p.text, `${meta.id}: a practice without a title`);
    if (p.custom) continue;
    assert.ok(p.steps.length >= 1, `${meta.id}: a practice without steps`);
    const answers = exampleAnswers(p);
    // Steps without an example need an answer the student would give.
    const extra: Record<string, Record<string, DemoValue>> = {
      "daily-capture": {},
      home: { habit: true },
      roadmap: { level: "week", work: ["Read chapter 1"] },
      subjects: { status: "learning" },
      revision: { result: "recalled" },
      mocks: {},
      library: { current: "120" },
      diary: { body: "A good day." },
      coach: { confirm: "apply" },
      "knowledge-graph": { target: "Parliament" },
      feedback: { message: "It would help if…" },
      "product-review": { rating: 4 },
    };
    const run = runPractice(p, { ...answers, ...(extra[meta.id] ?? {}) });
    assert.deepEqual(run.problems, [], `${meta.id}: ${run.problems.join("; ")}`);
    const r = p.result(run.values);
    assert.ok(r.title && r.text, `${meta.id}: the result says nothing`);
    for (const c of r.links) assert.ok(c.module && c.after && c.detail && (c.kind !== "conditional" || c.condition), `${meta.id}: an incomplete outcome`);
  }
});

test("a practice answers gently, in plain words, when something needs changing", () => {
  const w = world();
  const step = (id: Parameters<typeof buildDefinition>[0], stepId: string) => buildDefinition(id, w, prefs()).practice.steps.find((s) => s.id === stepId)!;
  assert.equal(stepProblem(step("mocks", "correct"), { "mock.attempted": "40", "mock.correct": "50" }), "Correct can't be more than attempted.");
  assert.equal(stepProblem(step("mocks", "attempted"), { "mock.attempted": "120" }), "Enter a number up to 100.");
  assert.equal(stepProblem(step("daily-capture", "study"), { "study.rows": [] }), "Choose a subject first, then the hours.");
  assert.equal(stepProblem(step("daily-capture", "study"), { "study.rows": [{ subjectId: "demo-polity", hours: "0" }] }), "Enter a number of hours greater than zero.");
  assert.equal(stepProblem(step("daily-capture", "study"), { "study.rows": [{ subjectId: "demo-polity", hours: "30" }] }), "A day can't hold more than 24 hours.");
  assert.equal(stepProblem(step("library", "current"), { "book.total": "300", "book.current": "400" }), "The page you're on can't be past the last page.");
  assert.equal(stepProblem(step("sleep", "asleep"), { "sleep.asleep": "" }), null, "an optional step left blank is fine");
  // No message is an error code.
  for (const meta of WALKTHROUGHS) {
    for (const s of buildDefinition(meta.id, w, prefs()).practice.steps) {
      const msg = stepProblem(s, {});
      if (msg) assert.doesNotMatch(msg, /invalid|error|required field|null|undefined/i, `${meta.id}/${s.id}: "${msg}"`);
    }
  }
});

/* ── the practices use the real engines ──────────────────────── */

test("the Goal Studio practice reads any sentence with the real INTENT Engine", () => {
  const w = world();
  const p = buildDefinition("goals", w, prefs()).practice;
  const run = runPractice(p, { intent: "Read 3 chapters this week" });
  assert.deepEqual(run.problems, []);
  assert.equal(run.values["goal.target"], "3");
  assert.equal(run.values["goal.period"], "thisWeek");
  assert.equal(String(run.values["goal.preview"]), readGoal(w, "Read 3 chapters this week").reading);
  // A sentence the studio can't track asks for more, gently.
  const vague = runPractice(p, { intent: "" });
  assert.match(vague.problems[0] ?? "", /Write your goal in a few words/);
});

test("the Habit Studio practice reads any sentence with the real INTENT Engine and Habit Engine", () => {
  const w = world();
  const r = readHabit(w, "Read the newspaper every day");
  assert.equal(r.automatic, false);
  assert.equal(r.when, "Every day.");
  const auto = readHabit(w, "Study for 6 hours every day");
  assert.equal(auto.automatic, true);
  assert.match(auto.tracking, /6 hours/);
});

test("the revision practice's dates are applyRevision's, both ways", () => {
  const w = world();
  const item = w.revisions.find((r) => r.id === "rev_topic_demo-t-fr")!;
  const ladder = revisionLadder(w);
  assert.equal(ladder.recalled.days, applyRevision(item, true, fromISODate(TODAY)).intervalDays);
  assert.equal(ladder.forgot.days, applyRevision(item, false, fromISODate(TODAY)).intervalDays);
  const p = buildDefinition("revision", w, prefs()).practice;
  const run = runPractice(p, { result: "forgot" });
  assert.equal(run.values["revision.next"], ladder.forgot.label);
});

test("the mock practice scores the student's own numbers with the mock form's rules", () => {
  const p = buildDefinition("mocks", world(), prefs()).practice;
  const run = runPractice(p, { attempted: "75", correct: "48" });
  const [s] = normalizeMockSections([{ name: "General Studies", questions: 100, attempted: 75, correct: 48, wrong: 0, score: 0, max: 0 }], "Prelims GS");
  assert.equal(mockScore(75, 48).score, s.score);
  assert.ok(String(run.values["mock.score"]).startsWith(`${s.score}/${s.max}`), String(run.values["mock.score"]));
});

test("the Daily Capture practice works out its outcomes for the hours and topic the student entered", () => {
  const w = world();
  const p = buildDefinition("daily-capture", w, prefs()).practice;
  const run = runPractice(p, { study: [{ subjectId: "demo-economy", hours: "3" }], topic: ["Inflation"] });
  const r = p.result(run.values);
  const expected = studyOutcomes(w, { revisionPass: false, blocks: [{ subjectId: "demo-economy", hours: 3 }], topicId: "demo-t-inflation" });
  assert.deepEqual(r.links, expected);
  assert.ok(r.links.some((c) => c.module === "Subject Progress" && c.before?.startsWith("Untouched")), "the topic they finished moves");
});

test("the Focus practice runs on Focus Mode's own engine: paused time never counts", () => {
  const t0 = Date.UTC(2026, 0, 5, 9);
  const plan = { focusMin: 25, shortBreakMin: 5, longBreakMin: 15, longEvery: 4, cycles: 2, autoBreak: true };
  let s = startSession({ id: "p", accountId: "lumen-practice", mode: "pomodoro", plan, subjectId: null, topicId: null, roadmap: null, objective: "", zone: "UTC" }, t0);
  s = pause(s, t0 + 10 * 60_000);
  s = resume(s, t0 + 20 * 60_000);
  s = advance(s, t0 + 26 * 60_000);
  s = finish(s, t0 + 26 * 60_000);
  assert.equal(Math.round(measure(s, t0 + 26 * 60_000).focusMs / 60_000), 16, "16 minutes focused, the 10 paused never counted");
  // The four ways to study are named as Focus Mode names them.
  assert.deepEqual(FOCUS_MODE_CARDS.map((c) => c.mode), ["pomodoro", "deep", "countdown", "stopwatch"]);
  // The lengths the lesson shows are Focus Mode's own defaults.
  const { pomodoroMin, shortBreakMin, deepMin, countdownMin } = DEFAULT_FOCUS_PREFS;
  assert.deepEqual({ ...FOCUS_DEFAULTS }, { pomodoroMin, shortBreakMin, deepMin, countdownMin });
});

test("Echo's lesson mentions voice only where this account has it", () => {
  const w = world();
  const withVoice = buildDefinition("echo", w, prefs({ voice: true })).chapters.flatMap((c) => c.scenes);
  const typed = buildDefinition("echo", w, prefs({ voice: false })).chapters.flatMap((c) => c.scenes);
  const tell = (scenes: Scene[]) => scenes.find((s) => s.kind === "visual" && s.visual.type === "echo-tell");
  assert.match(tell(withVoice)!.text, /speak/i);
  assert.doesNotMatch(tell(typed)!.text, /speak/i);
  // Daily Capture shows Echo as a way to record only where Echo is offered.
  const capture = (echo: boolean) => buildDefinition("daily-capture", w, prefs({ echo })).chapters[0].scenes.some((s) => s.kind === "visual" && s.visual.type === "choose");
  assert.equal(capture(true), true);
  assert.equal(capture(false), false);
});

/* ── Guide me points only at what the pages have ─────────────── */

test("every guide's controls exist in the source of the page it guides", () => {
  for (const [id, guide] of Object.entries(GUIDES)) {
    const meta = walkthroughMeta(id as Parameters<typeof walkthroughMeta>[0]);
    assert.ok(meta.guide, `${id} has a guide but the registry doesn't say so`);
    assert.ok(meta.routes.length > 0, `${id}: a guide needs a page`);
    for (const src of guide!.sources) assert.ok(read(src.file).includes(src.mark), `${id}: "${src.mark}" is no longer in ${src.file}`);
    assert.ok(guide!.steps.length >= 1 && guide!.steps.length <= 4, `${id}: a guide is a few steps`);
  }
  for (const w of WALKTHROUGHS) if (w.guide) assert.ok(GUIDES[w.id], `${w.id} says it has a guide but has none`);
});

test("every control a lesson's last step puts focus on is really on its page", () => {
  const files: string[] = [];
  const walk = (d: string) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.tsx$/.test(f)) files.push(p);
    }
  };
  walk(resolve(root, "src"));
  const all = files.map((f) => readFileSync(f, "utf8")).join("\n");
  for (const w of WALKTHROUGHS) {
    if (w.cta.kind !== "focus") continue;
    assert.ok(all.includes(`data-walkthrough-target="${w.cta.target}"`), `${w.id}: no control carries data-walkthrough-target="${w.cta.target}"`);
  }
});

/* ── offering and progress ───────────────────────────────────── */

test("a lesson is offered by itself only on its page, never on a page under it", () => {
  assert.equal(walkthroughForPath("/journal")?.auto, true);
  assert.equal(walkthroughForPath("/journal/2026-11-30")?.auto, false, "a journal day is somewhere the person is already working");
  assert.equal(walkthroughForPath("/journal/2026-11-30")?.meta.id, "journal", "but its Show me how still opens the journal's lesson");
  assert.equal(walkthroughForPath("/wellbeing/running")?.auto, false);
  assert.equal(walkthroughForPath("/wellbeing/sleep")?.auto, true);
  assert.equal(walkthroughForPath("/dashboard")?.auto, false, "Home never offers its lesson by itself");
});

test("progress carries over: Lumen changed no lesson's version, and old records read the same", () => {
  const versions = Object.fromEntries(WALKTHROUGHS.map((w) => [w.id, w.version]));
  assert.deepEqual(versions, {
    home: 1, "daily-capture": 1, focus: 2, echo: 2, journal: 1, goals: 3, habits: 3, roadmap: 2, subjects: 1, revision: 1, life: 1, sleep: 1,
    mocks: 1, "current-affairs": 1, library: 1, mistakes: 1, diary: 2, "performance-review": 1, coach: 1, "knowledge-graph": 1, feedback: 1, "product-review": 1,
  });
  // A record written by the interactive walkthroughs, with no `via`, still reads completed.
  const old: WalkthroughRecord = { status: "completed", v: 3, at: NOW };
  assert.equal(walkthroughStatus(old, walkthroughMeta("goals").version), "completed");
  assert.equal(statusWord("completed", old), "Done");
});

test("practising after watching records that it was practised, once; nothing else rewrites a finished lesson", () => {
  const watched = nextRecord(undefined, "complete", 1, NOW, undefined, "show")!;
  assert.equal(watched.via, "show");
  const practised = nextRecord(watched, "complete", 1, "2026-12-05T10:00:00.000Z", undefined, "try")!;
  assert.equal(practised.via, "try");
  assert.equal(statusWord("completed", practised), "Practised");
  assert.equal(nextRecord(practised, "complete", 1, NOW, undefined, "show"), practised, "watching again changes nothing");
  assert.equal(nextRecord(practised, "postpone", 1, NOW, 2), practised, "closing a replay early changes nothing");
  assert.equal(nextRecord(practised, "start", 1, NOW), practised);
  // An unfinished lesson says Continue.
  assert.equal(statusWord("postponed", { status: "postponed", v: 1, at: NOW, chapter: 2 }), "Continue");
});
