import { test } from "node:test";
import assert from "node:assert/strict";
import {
  WALKTHROUGHS,
  walkthroughForForm,
  walkthroughForPath,
  walkthroughMeta,
} from "@/lib/walkthroughs/registry";
import {
  autoLaunchDecision,
  isQuiet,
  nextRecord,
  quietUntil,
  resumeChapter,
  walkthroughStatus,
} from "@/lib/walkthroughs/progress";
import type {
  Connection,
  DemoPrefs,
  DemoValue,
  EcosystemScene,
  FinaleScene,
  Scene,
  WalkthroughId,
  WalkthroughRecord,
} from "@/lib/walkthroughs/types";
import { demoWorld, type DemoWorld } from "@/lib/walkthroughs/fixtures";
import { buildDefinition } from "@/lib/walkthroughs/definitions";
import { DEFAULT_SPEED, OUTCOMES_SHOWN, PLAYBACK_SPEEDS, REVEAL_ROW, atSpeed, revealArrivedMs, sceneMs, waitsForPerson } from "@/lib/walkthroughs/playback";
import {
  goalsOutcomes,
  lifeOutcomes,
  revisionOutcomes,
  studyOutcomes,
  weeklyTargetOutcomes,
  intentGoal,
} from "@/lib/walkthroughs/outcomes";
import { merge3 } from "@/lib/sync/merge";
import { computeGoalProgress, type GoalData } from "@/lib/goals";
import { normalizeMockSections } from "@/lib/mock-analytics";
import { applyRevision } from "@/lib/revision";
import { addDays } from "@/lib/roadmap";
import { fromISODate, toISODate } from "@/lib/utils";

const TODAY = "2026-12-01";
const NOW = `${TODAY}T09:00:00.000Z`;

/* ── the registry ────────────────────────────────────────────── */

test("every walkthrough has a stable id, a version and a non-empty title", () => {
  const ids = new Set<string>();
  for (const w of WALKTHROUGHS) {
    assert.ok(!ids.has(w.id), `duplicate id ${w.id}`);
    ids.add(w.id);
    assert.ok(w.version >= 1);
    assert.ok(w.title.length > 0 && w.purpose.length > 0);
    assert.equal(walkthroughMeta(w.id).id, w.id);
  }
});

test("the longest matching route wins, so Sleep beats My Health under /wellbeing", () => {
  assert.equal(walkthroughForPath("/wellbeing")?.meta.id, "life");
  assert.equal(walkthroughForPath("/wellbeing/sleep")?.meta.id, "sleep");
  assert.equal(walkthroughForPath("/goals")?.meta.id, "goals");
  assert.equal(walkthroughForPath("/journal/2026-11-01")?.meta.id, "journal");
  assert.equal(walkthroughForPath("/nowhere"), null);
});

test("the Daily Capture popup maps to its walkthrough; other forms are route-driven", () => {
  // Daily Capture is the one form that registers itself (it mounts under the
  // provider), so its popup opens the Daily Capture walkthrough on first use.
  assert.equal(walkthroughForForm("daily-capture")?.id, "daily-capture");
  assert.equal(walkthroughForForm("unknown"), null);
});

/* ── progress rules ──────────────────────────────────────────── */

test("completing one walkthrough does not touch another (separate records)", () => {
  const done = nextRecord(undefined, "complete", 1, NOW);
  assert.equal(done?.status, "completed");
  // A different walkthrough starts from nothing regardless.
  assert.equal(nextRecord(undefined, "start", 1, NOW)?.status, "started");
});

test("a completed walkthrough stays completed when replayed and closed early", () => {
  const done: WalkthroughRecord = { status: "completed", v: 1, at: NOW };
  assert.equal(nextRecord(done, "start", 1, NOW), done);
  assert.equal(nextRecord(done, "postpone", 1, NOW, 2), done);
});

test("postpone records the resume chapter; a later version starts over", () => {
  const put = nextRecord(undefined, "postpone", 1, NOW, 3);
  assert.equal(put?.status, "postponed");
  assert.equal(put?.chapter, 3);
  assert.equal(resumeChapter(put, 1), 3);
  // Version 2 of the same walkthrough ignores the old chapter.
  assert.equal(resumeChapter(put, 2), 0);
  assert.equal(walkthroughStatus(put, 2), "new");
});

test("status reads 'updated' only for a completed older version", () => {
  const doneV1: WalkthroughRecord = { status: "completed", v: 1, at: NOW };
  assert.equal(walkthroughStatus(doneV1, 1), "completed");
  assert.equal(walkthroughStatus(doneV1, 2), "updated");
  const startedV1: WalkthroughRecord = { status: "started", v: 1, at: NOW };
  assert.equal(walkthroughStatus(startedV1, 2), "new");
});

test("auto-launch: a new account launches; an existing one is offered; finished is none", () => {
  const base = { version: 1, demo: false, quiet: false, seenThisVisit: false };
  // Signed up after walkthroughs shipped, never seen → launch.
  assert.equal(autoLaunchDecision({ ...base, record: undefined, onboardedAt: "2026-12-15" }), "launch");
  // Signed up before walkthroughs shipped → offered, not forced.
  assert.equal(autoLaunchDecision({ ...base, record: undefined, onboardedAt: "2026-10-01" }), "offer");
  // Already completed → none.
  assert.equal(autoLaunchDecision({ ...base, record: { status: "completed", v: 1, at: NOW }, onboardedAt: "2026-12-15" }), "none");
  // Postponed with Learn later → never auto again.
  assert.equal(autoLaunchDecision({ ...base, record: { status: "postponed", v: 1, at: NOW }, onboardedAt: "2026-12-15" }), "none");
  // Updated version of a finished one → offered.
  assert.equal(autoLaunchDecision({ ...base, version: 2, record: { status: "completed", v: 1, at: NOW }, onboardedAt: "2026-12-15" }), "offer");
});

test("auto-launch never fires in the demo, during setup, when quiet, or twice a visit", () => {
  const base = { version: 1, record: undefined, onboardedAt: "2026-12-15" };
  assert.equal(autoLaunchDecision({ ...base, demo: true, quiet: false, seenThisVisit: false }), "none");
  assert.equal(autoLaunchDecision({ ...base, demo: false, quiet: true, seenThisVisit: false }), "none");
  assert.equal(autoLaunchDecision({ ...base, demo: false, quiet: false, seenThisVisit: true }), "none");
  assert.equal(autoLaunchDecision({ version: 1, record: undefined, onboardedAt: undefined, demo: false, quiet: false, seenThisVisit: false }), "none");
});

test("the quiet window holds for twelve hours", () => {
  const now = new Date(NOW);
  const until = quietUntil(now);
  assert.ok(isQuiet(until, now));
  assert.ok(isQuiet(until, new Date(now.getTime() + 11 * 3_600_000)));
  assert.ok(!isQuiet(until, new Date(now.getTime() + 13 * 3_600_000)));
  assert.ok(!isQuiet(null, now));
});

/* ── sync merge keeps the further-along record, never a conflict ─ */

const rec = (r: WalkthroughRecord) => r;

test("two devices' walkthrough records merge to the furthest along, no conflict", () => {
  const base = { profile: { walkthroughs: {} as Record<string, WalkthroughRecord> } };
  const local = { profile: { walkthroughs: { goals: rec({ status: "started", v: 1, at: "2026-12-01T08:00:00Z" }) } } };
  const remote = { profile: { walkthroughs: { goals: rec({ status: "completed", v: 1, at: "2026-12-01T07:00:00Z" }) } } };
  const { value, conflicts } = merge3(base, local, remote);
  assert.equal(value.profile.walkthroughs.goals.status, "completed");
  assert.equal(conflicts.length, 0);
});

test("a newer walkthrough version wins the merge over a completed older one", () => {
  const base = { profile: { walkthroughs: {} as Record<string, WalkthroughRecord> } };
  const local = { profile: { walkthroughs: { goals: rec({ status: "completed", v: 1, at: "2026-12-01T08:00:00Z" }) } } };
  const remote = { profile: { walkthroughs: { goals: rec({ status: "started", v: 2, at: "2026-12-01T07:00:00Z" }) } } };
  const { value, conflicts } = merge3(base, local, remote);
  assert.equal(value.profile.walkthroughs.goals.v, 2);
  assert.equal(value.profile.walkthroughs.goals.status, "started");
  assert.equal(conflicts.length, 0);
});

/* ── outcomes match the real domain functions ────────────────── */

test("every demonstrated connection has a module, a kind and an after-state", () => {
  const w = demoWorld(TODAY);
  for (const set of [studyOutcomes, weeklyTargetOutcomes, lifeOutcomes, revisionOutcomes, goalsOutcomes]) {
    for (const c of set(w)) {
      assert.ok(c.module && c.after && c.detail, `${set.name}: incomplete connection`);
      assert.ok(["automatic", "conditional", "explicit", "derived", "manual"].includes(c.kind));
      if (c.kind === "conditional") assert.ok(c.condition, `${set.name}: conditional needs a condition`);
    }
  }
});

test("the study goal 'after' equals computeGoalProgress on the example world plus today", () => {
  const w = demoWorld(TODAY);
  const goal = w.goals.find((g) => g.id === "demo-g-hours")!;
  const data = {
    journal: [...w.journal, { id: "demo-j-today", date: TODAY, blocks: [{ subjectId: "demo-ancient", hours: 4 }, { subjectId: "demo-polity", hours: 2 }], totalHours: 6, mood: 4, energy: 3, motivation: 4, focus: 4 }],
    subjects: w.subjects, mocks: w.mocks, revisions: w.revisions, books: w.books, currentAffairs: [], reflections: [], mistakes: w.mistakes, lifeLog: w.lifeLog,
  };
  const expected = computeGoalProgress(goal, data, TODAY).pct ?? 0;
  const connection = studyOutcomes(w).find((c) => c.module === "Short Term Goals")!;
  assert.ok(connection.after.includes(`${expected}%`), `expected ${expected}% in "${connection.after}"`);
});

test("the revision 'after' equals applyRevision's next interval", () => {
  const w = demoWorld(TODAY);
  const item = w.revisions.find((r) => r.id === "rev_topic_demo-t-fr")!;
  const expected = applyRevision(item, true, fromISODate(TODAY));
  const connection = revisionOutcomes(w).find((c) => c.module === "Revision")!;
  assert.ok(connection.after.includes(`${expected.intervalDays} days`), `expected ${expected.intervalDays} in "${connection.after}"`);
});

test("the example world is dated around today and uses only demo ids", () => {
  const w = demoWorld(TODAY);
  const ids = [
    ...w.subjects.map((s) => s.id),
    ...w.journal.map((j) => j.id),
    ...w.goals.map((g) => g.id),
    ...w.habits.map((h) => h.id),
    ...w.plans.map((p) => p.id),
  ];
  for (const id of ids) assert.ok(id.startsWith("demo-"), `non-demo id ${id}`);
  // Revision items keep the real rev_topic_ prefix but a demo topic id.
  for (const r of w.revisions) assert.ok(r.id.includes("demo-"), `revision ${r.id} not demo-scoped`);
  // The window is anchored to today.
  assert.ok(w.journal.every((j) => j.date <= TODAY));
  assert.equal(w.today, TODAY);
  assert.ok(toISODate(fromISODate(w.today)) === TODAY);
});

/* ── what a walkthrough reveals agrees with what it demonstrates ─ */

const prefsFor = (today: string): DemoPrefs => ({ today, timeFormat: "24h", weekStart: 1 });

const goalDataOf = (w: DemoWorld): GoalData => ({
  journal: w.journal,
  subjects: w.subjects,
  mocks: w.mocks,
  revisions: w.revisions,
  books: w.books,
  currentAffairs: [],
  reflections: [],
  mistakes: w.mistakes,
  lifeLog: w.lifeLog,
});

const scenesOf = (id: WalkthroughId, w: DemoWorld): Scene[] =>
  buildDefinition(id, w, prefsFor(w.today)).chapters.flatMap((c) => c.scenes);
const ecosystemOf = (id: WalkthroughId, w: DemoWorld) =>
  scenesOf(id, w).find((s): s is EcosystemScene => s.kind === "ecosystem")!;
const finaleOf = (id: WalkthroughId, w: DemoWorld) =>
  scenesOf(id, w).find((s): s is FinaleScene => s.kind === "finale")!;

/** The replica's values once the whole script has run, applied as reduced motion applies them. */
function finalValues(id: WalkthroughId, w: DemoWorld): Record<string, DemoValue> {
  const def = buildDefinition(id, w, prefsFor(w.today));
  const v: Record<string, DemoValue> = { ...def.initial };
  for (const scene of def.chapters.flatMap((c) => c.scenes)) {
    if (scene.kind !== "form") continue;
    Object.assign(v, scene.set);
    for (const a of scene.actions) {
      if (a.do === "type") v[a.field ?? a.at] = a.text;
      else if (a.do === "pick") v[a.field ?? a.at] = a.value;
      else if (a.do === "tap" || a.do === "set") Object.assign(v, a.patch);
      else if (a.do === "save") Object.assign(v, a.result);
    }
  }
  return v;
}

for (const id of ["daily-capture", "journal"] as const) {
  test(`${id}: the reveal is worked out for the hours and topic the form fills in`, () => {
    const w = demoWorld(TODAY);
    const v = finalValues(id, w);
    const links = ecosystemOf(id, w).links;

    // The goal figure counts exactly the hours typed into the form.
    const blocks = (v["study.rows"] as { subjectId: string; hours: string }[]).map((r) => ({ subjectId: r.subjectId, hours: Number(r.hours) }));
    const day = { id: "demo-j-today", date: TODAY, blocks, totalHours: blocks.reduce((n, b) => n + b.hours, 0), mood: 4, energy: 3, motivation: 4, focus: 4 };
    const goal = w.goals.find((g) => g.id === "demo-g-hours")!;
    const expected = computeGoalProgress(goal, { ...goalDataOf(w), journal: [...w.journal, day] }, TODAY).pct ?? 0;
    const hours = links.find((c) => c.module === "Short Term Goals")!;
    assert.ok(hours.after.includes(`${expected}%`), `expected ${expected}% in "${hours.after}"`);

    // The topic the form finishes is the one whose progress the reveal reports.
    const [chip] = v["topics.chips"] as string[];
    const topic = w.subjects.flatMap((s) => s.topics).find((t) => t.name === chip);
    assert.ok(topic, `"${chip}" is in the example syllabus`);
    const progress = links.find((c) => c.module === "Subject Progress")!;
    assert.ok(
      progress.before?.toLowerCase().startsWith(topic.status) && progress.before.includes(`confidence ${topic.confidence}`),
      `"${progress.before}" is not the state of "${chip}"`,
    );
  });
}

test("the outcomes show a revision pass only where the form demonstrates one", () => {
  const w = demoWorld(TODAY);
  const isPass = (c: Connection) => c.module === "Revision" && c.kind === "automatic";
  for (const id of ["daily-capture", "journal"] as const) {
    const due = finalValues(id, w)["revision.due"];
    const ticked = Array.isArray(due) && (due as string[]).some((t) => t.startsWith("Fundamental Rights") && t.endsWith("✓"));
    assert.equal(ecosystemOf(id, w).links.some(isPass), ticked, `${id}: a revision pass is shown ${ticked ? "without" : "but"} the form ticking one`);
  }
  // Daily Capture's deeper Revision chapter is where a due topic is ticked, on its own.
  const extra = buildDefinition("daily-capture", w, prefsFor(TODAY)).extras?.find((c) => c.id === "revision");
  assert.ok(extra, "Daily Capture has a Revision chapter to go deeper");
});

test("Daily Capture's closing recap quotes the goal figures its reveal shows", () => {
  const w = demoWorld(TODAY);
  const link = ecosystemOf("daily-capture", w).links.find((c) => c.module === "Short Term Goals")!;
  const [before, after] = [link.before ?? "", link.after].map((s) => s.match(/(\d+)%/)?.[1]);
  assert.ok(before && after && before !== after, `the reveal moves the goal: "${link.before}" → "${link.after}"`);
  const recap = finaleOf("daily-capture", w).recap.join(" ");
  assert.ok(recap.includes(`from ${before}% to ${after}%`), recap);
});

test("the goal form's live reading is the measured progress of the goal it would save", () => {
  const w = demoWorld(TODAY);
  // The walkthrough types "Study 40 hours this week"; the form would save a
  // one-time weekly study-hours goal of 40, measured over this week.
  const { goal } = intentGoal(w);
  assert.deepEqual([goal.metric, goal.target, goal.horizon], ["studyHours", 40, "Weekly"]);
  const p = computeGoalProgress(goal, goalDataOf(w), TODAY);
  const reading = String(finalValues("goals", w)["goal.preview"]);
  assert.ok(reading.startsWith(`${p.current} of ${p.target} hours so far this week (${p.pct}%)`), reading);
  // And the reveal that follows says the same.
  assert.ok(goalsOutcomes(w)[0].after.includes(`${p.pct}%`));
});

test("the mock walkthrough shows the score the mock form would save", () => {
  const w = demoWorld(TODAY);
  const v = finalValues("mocks", w);
  const [s] = normalizeMockSections(
    [{ name: "General Studies", questions: 100, attempted: Number(v["mock.attempted"]), correct: Number(v["mock.correct"]), wrong: 0, score: 0, max: 0 }],
    "Prelims GS",
  );
  assert.equal(v["mock.type"], "Prelims GS");
  assert.ok(String(v["mock.score"]).startsWith(`${s.score}/${s.max} · −`), `"${v["mock.score"]}" is not ${s.score}/${s.max}`);
});

test("dated examples move with today instead of naming a fixed date", () => {
  const later = addDays(TODAY, 7);
  const review = (today: string) => ecosystemOf("performance-review", demoWorld(today)).source.title;
  const coach = (today: string) => String(finalValues("coach", demoWorld(today))["coach.evidence"]);
  assert.notEqual(review(TODAY), review(later));
  assert.notEqual(coach(TODAY), coach(later));
  // The journal form shows the entry's own date, which is today in the example.
  assert.equal(finalValues("journal", demoWorld(TODAY))["journal.date"], TODAY);
});

/* ── playback: natural speed, pauses at what matters, never closes by itself ── */

test("playback starts at natural speed, with slower and faster in the lesson's menu", () => {
  assert.equal(DEFAULT_SPEED, 1);
  assert.deepEqual([...PLAYBACK_SPEEDS], [0.75, 1, 1.5]);
  assert.equal(atSpeed(6000, 0.75), 8000);
  assert.equal(atSpeed(6000, 1.5), 4000);
});

test("the outcomes wait until the last one shown has arrived", () => {
  for (const n of [1, 3, OUTCOMES_SHOWN]) {
    const arrived = (REVEAL_ROW.first + (n - 1) * REVEAL_ROW.gap + REVEAL_ROW.pulseDelay + REVEAL_ROW.pulse) * 1000;
    assert.ok(Math.abs(revealArrivedMs(n) - arrived) < 1, `${n} outcomes: ${revealArrivedMs(n)}ms`);
  }
  // Beyond the ones shown first, the rest wait behind "Show more", so they add no waiting.
  assert.equal(revealArrivedMs(OUTCOMES_SHOWN + 5), revealArrivedMs(OUTCOMES_SHOWN));
  const w = demoWorld(TODAY);
  for (const meta of WALKTHROUGHS) {
    for (const s of scenesOf(meta.id, w)) {
      if (s.kind === "ecosystem") assert.ok(sceneMs(s) > revealArrivedMs(s.links.length), meta.id);
    }
  }
});

test("every lesson ends on its completion, which waits for the person: nothing closes by itself", () => {
  const w = demoWorld(TODAY);
  for (const meta of WALKTHROUGHS) {
    const scenes = scenesOf(meta.id, w);
    const last = scenes[scenes.length - 1];
    assert.equal(last.kind, "finale", `${meta.id} doesn't end on its completion`);
    assert.ok(waitsForPerson(last), `${meta.id}: the completion moves on by itself`);
    // Only the end is a completion: a lesson never finishes part way.
    assert.equal(scenes.filter((s) => s.kind === "finale").length, 1, `${meta.id} has more than one completion`);
  }
});

test("each chapter ends at a moment that waits for Continue, and reduced motion waits at every step", () => {
  const w = demoWorld(TODAY);
  for (const meta of WALKTHROUGHS) {
    const def = buildDefinition(meta.id, w, prefsFor(TODAY));
    for (const c of [...def.chapters, ...(def.extras ?? [])]) {
      const end = c.scenes[c.scenes.length - 1];
      assert.ok(waitsForPerson(end), `${meta.id}: chapter "${c.label}" runs straight on into the next`);
      for (const s of c.scenes) assert.ok(waitsForPerson(s, true), `${meta.id}: "${s.title}" moves on by itself with reduced motion`);
    }
  }
});
