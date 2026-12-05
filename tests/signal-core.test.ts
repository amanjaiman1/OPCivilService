import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import type { ChronicleData, Goal, Habit, JournalEntry, Profile, RevisionItem, RoadmapPlan } from "@/lib/types";
import { RULES, evaluate, type NoticeView, type NotifySettings } from "@/lib/notifications";
import type { Snapshot } from "@/lib/push-dispatch";
import { toISODate } from "@/lib/utils";
import { fromNotice, isEventKey, lockScreenText, safeHref } from "@/lib/signal/model";
import { PERSONALITIES, windowAt } from "@/lib/signal/personality";
import { NEW_ACCOUNT_SIGNAL, choosePersonality, signalSettings } from "@/lib/signal/settings";
import { decideInterruption, ignoredFamilies, pickAcknowledgement, surfacedFor, type PolicyInput, type Surfaced } from "@/lib/signal/policy";
import { nextPlanAt, planAccount, type ContextEvent, type PlanContext } from "@/lib/signal/planner";
import {
  MAX_ATTEMPTS,
  classifyPushError,
  outcomeForError,
  pushPayloadFor,
  retryAfterMs,
  retryDelayMs,
  runSignalTick,
  type BedtimeIssue,
  type ClaimedDelivery,
  type DeliveryResult,
  type SignalPushPayload,
  type SignalTickDeps,
} from "@/lib/signal/relay";
import type { AccountPlan } from "@/lib/signal/planner";

/* Project SIGNAL's core: when to interrupt (the policy the server and the open
   app share), what the server plans for one account, and one tick of the
   worker against a fake database and a fake push service. Policy instants are
   built from local fields, so the suite reads the same in any time zone. */

const wall = (h: number, m = 0, d = 4) => new Date(2026, 11, d, h, m);
const DAY = "2026-12-04";

function nv(id: string, over: Partial<NoticeView> = {}): NoticeView {
  const ruleId = id.split(":")[0] as NoticeView["ruleId"];
  return { id, ruleId, category: "revision", priority: "high", title: `T ${id}`, body: `B ${id}`, href: "/dashboard", cta: "Open", dedupeKey: ruleId, read: false, ...over };
}
const smart = (over: Partial<NotifySettings> = {}) => signalSettings({ ...NEW_ACCOUNT_SIGNAL, deliver: true, ...over });
let groups = 0;
function seen(key: string, at: Date, over: Partial<Surfaced> = {}): Surfaced {
  return { key, dedupeKey: key.split(":")[0], group: `g${++groups}`, at: at.getTime(), day: toISODate(at), window: null, channel: "push", routine: true, ...over };
}
const decide = (candidates: NoticeView[], at: Date, over: Partial<PolicyInput> = {}) =>
  decideInterruption({ candidates, settings: smart(), local: at, instant: at, surfaced: [], ...over });
const none = (reason: string) => ({ kind: "none", reason });

/* ── personalities and settings ──────────────────────────────────── */

test("three personalities: a budget and the day's windows, never a quota", () => {
  assert.deepEqual(
    Object.values(PERSONALITIES).map((p) => [p.id, p.budget, p.windows.length]),
    [["essential", 2, 2], ["smart", 5, 5], ["accountability", 7, 7]],
  );
  const fresh = signalSettings(NEW_ACCOUNT_SIGNAL);
  assert.deepEqual(
    [fresh.personality, fresh.budget, fresh.summary, fresh.current, fresh.inApp, fresh.details, fresh.deliver],
    ["smart", 5, false, true, true, false, false],
    "a new account: Smart, the day's rhythm, banners on, lock screens discreet, device notifications off until asked",
  );
  // An account saved before SIGNAL keeps its one summary a day and never more than its old cap.
  const legacy = signalSettings({});
  assert.deepEqual([legacy.current, legacy.summary, legacy.budget, legacy.personality], [false, true, 4, "smart"]);
  assert.equal(signalSettings({ maxPerDay: 2 }).personality, "essential");
  assert.equal(signalSettings({ maxPerDay: 1 }).budget, 1);
  assert.equal(signalSettings({ personality: "smart", maxPerDay: 9, version: 1 }).budget, 5, "never above the personality's own budget");
  // Choosing one sets the old cap to match and replaces the single summary with the rhythm.
  const chosen = signalSettings({ ...choosePersonality("accountability") });
  assert.deepEqual([chosen.personality, chosen.budget, chosen.summary, chosen.current], ["accountability", 7, false, true]);
  // SIGNAL's choices are its own fields: the earlier dispatcher's digest and cap stay as they were.
  assert.deepEqual(Object.keys(NEW_ACCOUNT_SIGNAL).sort(), ["details", "inApp", "personality", "summary", "version"]);
  assert.equal("digest" in choosePersonality("smart"), false);
  const both = signalSettings({ digest: true, ...choosePersonality("smart") });
  assert.equal(both.summary, false, "a legacy digest doesn't decide SIGNAL's rhythm once SIGNAL is chosen");
  assert.equal(signalSettings({ digest: false, summary: true, version: 1 }).summary, true);
  assert.equal(windowAt(7 * 60 + 29, "smart"), null, "nothing before the day's first window");
  assert.equal(windowAt(7 * 60 + 30, "smart")?.id, "morning");
  assert.equal(windowAt(23 * 60, "smart")?.id, "night");
  assert.equal(windowAt(12 * 60, "essential")?.id, "morning");
});

/* ── the policy ─────────────────────────────────────────────────── */

test("nothing interrupts in quiet hours, during Focus, or with nothing due", () => {
  const due = [nv("revision-overdue:2026-12-04")];
  assert.deepEqual(decide(due, wall(22, 30)), none("Quiet hours."));
  assert.deepEqual(decide(due, wall(6, 45)), none("Quiet hours."));
  assert.deepEqual(decide(due, wall(10), { focusing: true }), none("In a Focus session."));
  assert.deepEqual(decide([], wall(10)), none("Nothing is due."));
  assert.deepEqual(decide([nv("ca-gap:2026-12-04", { priority: "low" })], wall(10)), none("Nothing is due."), "low priority never interrupts");
  assert.deepEqual(decide(due, wall(10), { settings: smart({ enabled: false }) }), none("Notifications are off."));
});

test("one interruption per part of the day, and only for what belongs in it", () => {
  const revision = nv("revision-overdue:2026-12-04");
  const journal = nv("journal-unlogged:2026-12-04", { category: "journal" });
  const goal = nv("goal-deadline:g1:2026-12-04", { dedupeKey: "goal-deadline:g1", category: "goals" });
  const morning = decide([revision, journal], wall(7, 45));
  assert.equal(morning.kind, "interrupt");
  if (morning.kind !== "interrupt") return;
  assert.deepEqual([morning.lane, morning.window, morning.group], ["routine", "morning", "rhythm:2026-12-04:morning:revision-overdue"]);
  assert.deepEqual(morning.notices.map((n) => n.id), [revision.id], "the journal belongs to the evening");
  assert.deepEqual([morning.title, morning.body], [revision.title, revision.body]);
  const history = surfacedFor(morning, "push", wall(7, 45).getTime(), DAY);
  assert.deepEqual(decide([revision, goal, journal], wall(8, 50), { surfaced: history }), none("This part of the day already had one."));
  // Late morning is a new window: the goal goes, and the revision isn't repeated.
  const late = decide([revision, goal, journal], wall(11, 5), { surfaced: history });
  assert.equal(late.kind === "interrupt" && late.window, "late-morning");
  assert.deepEqual(late.kind === "interrupt" && late.notices.map((n) => n.id), [goal.id]);
});

test("related reminders due together arrive as one, three at most", () => {
  const d = decide(
    [
      nv("revision-overdue:2026-12-04"),
      nv("goal-deadline:g1:2026-12-04", { dedupeKey: "goal-deadline:g1", category: "goals" }),
      nv("mistakes-due:2026-12-04", { priority: "normal" }),
      nv("roadmap-due-today:2026-12-04", { priority: "normal", category: "roadmap" }),
      nv("goal-at-risk:g2:2026-11-30", { priority: "normal", dedupeKey: "goal-at-risk:g2", category: "goals" }),
    ],
    wall(11),
  );
  assert.equal(d.kind, "interrupt");
  if (d.kind !== "interrupt") return;
  assert.deepEqual(d.notices.map((n) => n.id), ["goal-deadline:g1:2026-12-04", "revision-overdue:2026-12-04", "goal-at-risk:g2:2026-11-30"]);
  assert.equal(d.title, "3 things for this morning");
  assert.equal(d.body, "T goal-deadline:g1:2026-12-04 · T revision-overdue:2026-12-04 · T goal-at-risk:g2:2026-11-30");
  assert.equal(d.group, "rhythm:2026-12-04:late-morning:goal-deadline:g1");
});

test("the day's budget is one budget, whichever way each interruption reached them", () => {
  const five = [
    seen("revision-overdue:2026-12-04", wall(7, 30), { window: "morning", channel: "push" }),
    seen("goal-deadline:g1:2026-12-04", wall(11), { window: "late-morning", channel: "banner", dedupeKey: "goal-deadline:g1" }),
    seen("habit-reminder:1300:2026-12-04", wall(13), { window: "late-morning", channel: "page", dedupeKey: "habit-reminder:1300" }),
    seen("mistakes-due:2026-12-04", wall(15), { window: "afternoon", channel: "push" }),
    seen("journal-unlogged:2026-12-04", wall(18, 30), { window: "evening", channel: "banner" }),
  ];
  const habits = nv("habits-pending:2026-12-04", { priority: "normal", category: "habits" });
  assert.deepEqual(decide([habits], wall(21), { surfaced: five }), none("Today's interruptions are used up."));
  // Four, plus a test that never counts: the night still has room.
  const four = [...five.slice(0, 4), seen("test:abc", wall(18, 40), { routine: false })];
  assert.equal(decide([habits], wall(21), { surfaced: four }).kind, "interrupt");
  // Yesterday's count for nothing today.
  const yesterday = five.map((r) => ({ ...r, day: "2026-12-03", at: r.at - 86_400_000 }));
  assert.equal(decide([habits], wall(21), { surfaced: yesterday }).kind, "interrupt");
});

test("a critical notice may use a window already used, and go one over the budget, never within fifteen minutes", () => {
  const five = [
    seen("revision-overdue:2026-12-04", wall(7, 30), { window: "morning" }),
    seen("goal-deadline:g1:2026-12-04", wall(11), { window: "late-morning", dedupeKey: "goal-deadline:g1" }),
    seen("mistakes-due:2026-12-04", wall(12), { window: "late-morning" }),
    seen("roadmap-overdue:2026-12-04", wall(15), { window: "afternoon" }),
    seen("journal-unlogged:2026-12-04", wall(18, 30), { window: "evening" }),
  ];
  const critical = nv("goal-deadline:g9:2026-12-04", { priority: "critical", dedupeKey: "goal-deadline:g9" });
  assert.deepEqual(decide([critical], wall(18, 40), { surfaced: five }), none("Too soon after the last one."));
  const d = decide([critical], wall(18, 50), { surfaced: five });
  assert.equal(d.kind === "interrupt" && d.group, "critical:2026-12-04:evening:goal-deadline:g9");
  const six = [...five, seen(critical.id, wall(18, 50), { window: "evening", dedupeKey: "goal-deadline:g9" })];
  const another = nv("goal-deadline:g8:2026-12-04", { priority: "critical", dedupeKey: "goal-deadline:g8" });
  assert.deepEqual(decide([another], wall(19, 40), { surfaced: six }), none("Today's interruptions are used up."), "one over, and no further");
});

test("a minimum gap between any two", () => {
  const goal = nv("goal-deadline:g1:2026-12-04", { dedupeKey: "goal-deadline:g1" });
  const history = [seen("revision-overdue:2026-12-04", wall(10, 50), { window: "morning" })];
  assert.deepEqual(decide([goal], wall(11, 10), { surfaced: history }), none("Too soon after the last one."));
  assert.equal(decide([goal], wall(11, 40), { surfaced: history }).kind, "interrupt");
});

test("a reminder at a time they set comes at that time, on every personality and in summary mode", () => {
  const habit = nv("habit-reminder:1300:2026-12-04", { priority: "normal", category: "habits", dedupeKey: "habit-reminder:1300", timed: true });
  const history = [seen("goal-deadline:g1:2026-12-04", wall(11), { window: "late-morning", dedupeKey: "goal-deadline:g1" })];
  const d = decide([habit], wall(13), { surfaced: history });
  assert.deepEqual(d.kind === "interrupt" && [d.lane, d.group], ["timed", "timed:2026-12-04:late-morning:habit-reminder:1300"]);
  const essential = decide([habit], wall(13), { settings: smart({ ...choosePersonality("essential") }) });
  assert.equal(essential.kind === "interrupt" && essential.lane, "timed");
  const summary = decide([habit], wall(13), { settings: smart({ summary: true }) });
  assert.deepEqual(summary.kind === "interrupt" && [summary.mode, summary.lane], ["summary", "timed"]);
});

test("Essential keeps to what is urgent or asked for", () => {
  const essential = smart({ ...choosePersonality("essential") });
  assert.deepEqual(decide([nv("mistakes-due:2026-12-04", { priority: "normal" })], wall(8, 10), { settings: essential }), none("Nothing for this part of the day."));
  assert.equal(decide([nv("revision-overdue:2026-12-04")], wall(8, 10), { settings: essential }).kind, "interrupt");
});

test("ignored three times running, a reminder waits three days: frequency only ever goes down", () => {
  const run = (over: Partial<Surfaced> = {}) =>
    [1, 2, 3].map((d) => seen(`revision-overdue:2026-12-0${d}`, wall(7, 30, d), { window: "morning", ...(d === 2 ? over : {}) }));
  const revision = nv("revision-overdue:2026-12-04");
  assert.deepEqual([...ignoredFamilies(run(), wall(7, 45).getTime())], ["revision-overdue"]);
  assert.deepEqual(decide([revision], wall(7, 45), { surfaced: run() }), none("Nothing for this part of the day."));
  // Opened once in the run, or put off with "Later": answered, not ignored.
  assert.equal(decide([revision], wall(7, 45), { surfaced: run({ handled: true }) }).kind, "interrupt");
  assert.equal(decide([revision], wall(7, 45), { surfaced: run({ snoozedUntil: wall(9, 0, 2).getTime() }) }).kind, "interrupt");
  // Something critical still gets through, and three days after the last it may try again.
  assert.equal(decide([{ ...revision, priority: "critical" }], wall(7, 45), { surfaced: run() }).kind, "interrupt");
  assert.equal(decide([nv("revision-overdue:2026-12-06")], wall(7, 45, 6), { surfaced: run() }).kind, "interrupt");
  // Seen less than twelve hours ago doesn't count yet: it may still be read.
  const recent = [1, 2].map((d) => seen(`revision-overdue:2026-12-0${d}`, wall(7, 30, d))).concat(seen("revision-overdue:2026-12-03", wall(22, 0, 3)));
  assert.deepEqual([...ignoredFamilies(recent, wall(7, 45).getTime())], []);
});

test("Accountability follows up once on something important left unanswered", () => {
  const acc = smart({ ...choosePersonality("accountability") });
  const revision = nv("revision-overdue:2026-12-04");
  const first = [seen(revision.id, wall(7, 35), { window: "morning" })];
  const again = decide([revision], wall(10, 35), { settings: acc, surfaced: first });
  assert.equal(again.kind === "interrupt" && again.group, "rhythm:2026-12-04:late-morning:revision-overdue:r2");
  const soon = [seen(revision.id, wall(9, 30), { window: "morning" })];
  assert.deepEqual(decide([revision], wall(10, 30), { settings: acc, surfaced: soon }), none("Nothing for this part of the day."), "not within ninety minutes");
  assert.deepEqual(decide([revision], wall(10, 35), { settings: acc, surfaced: [{ ...first[0], handled: true }] }), none("Nothing for this part of the day."), "not once it was opened");
  const twice = [...first, seen(revision.id, wall(10, 35), { window: "late-morning" })];
  assert.deepEqual(decide([revision], wall(13, 5), { settings: acc, surfaced: twice }), none("Nothing for this part of the day."), "never twice");
  assert.deepEqual(decide([revision], wall(11, 5), { surfaced: first }), none("Nothing for this part of the day."), "never on Smart");
});

test("after \"Later\", a reminder comes back once, at the time they asked for", () => {
  const goal = nv("goal-deadline:g1:2026-12-04", { dedupeKey: "goal-deadline:g1", category: "goals" });
  const until = wall(12).getTime();
  const shown = [seen(goal.id, wall(11), { window: "late-morning", dedupeKey: "goal-deadline:g1", snoozedUntil: until })];
  assert.deepEqual(decide([goal], wall(11, 50), { surfaced: shown, snoozedUntil: { [goal.id]: until } }), none("Nothing is due."));
  const back = decide([goal], wall(12), { surfaced: shown });
  assert.deepEqual(back.kind === "interrupt" && [back.lane, back.group], ["timed", "timed:2026-12-04:late-morning:goal-deadline:g1:r2"]);
  const twice = [...shown, seen(goal.id, wall(12), { window: "late-morning", dedupeKey: "goal-deadline:g1" })];
  assert.deepEqual(decide([goal], wall(15, 5), { surfaced: twice }), none("Nothing for this part of the day."));
});

test("one summary a day, when that is what they chose", () => {
  const legacy = signalSettings({ deliver: true, quietTo: 6 });
  const list = [nv("revision-overdue:2026-12-04"), nv("mistakes-due:2026-12-04", { priority: "normal" })];
  assert.deepEqual(decide(list, wall(6, 30), { settings: legacy }), none("Before the summary time."));
  const d = decide(list, wall(7, 5), { settings: legacy });
  assert.equal(d.kind, "interrupt");
  if (d.kind !== "interrupt") return;
  assert.deepEqual([d.mode, d.lane, d.group, d.title], ["summary", "summary", "summary:2026-12-04", "2 things need you today"]);
  assert.equal(d.body, "T revision-overdue:2026-12-04 · T mistakes-due:2026-12-04");
  const after = surfacedFor(d, "push", wall(7, 5).getTime(), DAY);
  assert.deepEqual(decide(list, wall(12), { settings: legacy, surfaced: after }), none("Today's summary already went out."));
});

test("the first-entry nudge is one interruption in the whole first week", () => {
  const first = nv("first-study-entry:2026-12-01", { priority: "normal", category: "journal" });
  assert.equal(decide([first], wall(18, 35)).kind, "interrupt");
  const once = [seen(first.id, wall(18, 35, 2), { window: "evening" })];
  assert.deepEqual(decide([first], wall(18, 35), { surfaced: once }), none("Nothing for this part of the day."));
});

test("read and put-off reminders never interrupt; acknowledgements are only for the open app", () => {
  const goal = nv("goal-deadline:g1:2026-12-04", { dedupeKey: "goal-deadline:g1" });
  assert.deepEqual(decide([{ ...goal, read: true }], wall(11)), none("Nothing is due."));
  assert.deepEqual(decide([goal], wall(11), { snoozedUntil: { "goal-deadline:g1": wall(12).getTime() } }), none("Nothing is due."));
  const ack = nv("goal-achieved:g1", { priority: "low", kind: "acknowledgement", category: "goals", dedupeKey: "goal-achieved:g1" });
  assert.deepEqual(decide([ack], wall(11)), none("Nothing is due."));
  const base = { settings: smart(), local: wall(11), instant: wall(11), surfaced: [] as Surfaced[] };
  assert.equal(pickAcknowledgement({ ...base, notices: [goal, ack] })?.id, ack.id);
  assert.equal(pickAcknowledgement({ ...base, notices: [ack], settings: smart({ inApp: false }) }), null, "banners off");
  assert.equal(pickAcknowledgement({ ...base, notices: [ack], focusing: true }), null, "not during Focus");
  assert.equal(pickAcknowledgement({ ...base, notices: [ack], local: wall(23), instant: wall(23) }), null, "not in quiet hours");
  const two = [seen("habit-streak:h1:7", wall(9), { group: "ack:1", routine: false }), seen("journal-streak:7", wall(10), { group: "ack:2", routine: false })];
  assert.equal(pickAcknowledgement({ ...base, notices: [ack], surfaced: two }), null, "two a day at most");
  assert.equal(pickAcknowledgement({ ...base, notices: [ack], surfaced: [seen(ack.id, wall(9), { group: "ack:x", routine: false })] }), null, "once each");
});

/* ── the event model ────────────────────────────────────────────── */

test("lock screens are discreet unless details are on, and health and the diary always are", () => {
  const goal = { ruleId: "goal-deadline", category: "goals", title: "\"Finish Laxmikanth\" is due in 2 days", body: "60% of the way there." } as const;
  assert.deepEqual(lockScreenText(goal, false), { title: "Short Term Goals", body: "A goal's deadline is close." });
  assert.deepEqual(lockScreenText(goal, true), { title: goal.title, body: goal.body });
  const sleep = { ruleId: "sleep-debt", category: "life", title: "Averaging 4.5h of sleep", body: "Across 5 nights.", count: 5 } as const;
  assert.deepEqual(lockScreenText(sleep, true), { title: "My Health", body: "A wellbeing check-in is waiting." });
  const diary = { ruleId: "reflection-gap", category: "review", title: "Your diary has been quiet for 9 days", body: "…" } as const;
  assert.ok(!lockScreenText(diary, true).title.includes("diary"), "the diary never reaches a lock screen");
  assert.deepEqual(lockScreenText({ ruleId: "revision-overdue", category: "revision", title: "x", body: "y", count: 3 }, false).body, "3 revisions are past their date.");
  assert.deepEqual(lockScreenText({ ruleId: "revision-overdue", category: "revision", title: "x", body: "y", count: 1 }, false).body, "A revision is past its date.");
  assert.deepEqual(lockScreenText({ ruleId: "habit-reminder", category: "habits", title: "Time for Meditation", body: "z" }, false), { title: "My Habits", body: "A habit reminder you set is due now." });
});

test("deep links stay inside the app", () => {
  const kept = ["/journal?new=1", "/settings#notifications", "/performance-review?open=Weekly%3A2026-11-23", "/roadmap/plan/abc", "/announcements#x"];
  for (const href of kept) assert.equal(safeHref(href), href);
  const refused = ["//evil.example/x", "https://evil.example", "/admin/users", "/journal\\evil", "/revision x", "javascript:alert(1)", "/dashboardx", "/roadmap/../admin", "/revision/%2e%2e/admin", "", " /journal"];
  for (const href of refused) assert.equal(safeHref(href), href === " /journal" ? "/journal" : "/dashboard", href);
  assert.equal(safeHref(42), "/dashboard");
  assert.equal(safeHref("nope", "/settings"), "/settings");
});

test("a notice becomes an event with its identity; acknowledgements never count against the day", () => {
  const reminder = fromNotice(nv("goal-deadline:g1:2026-12-04", { href: "https://evil.example" }));
  assert.deepEqual([reminder.key, reminder.kind, reminder.routine, reminder.href], ["goal-deadline:g1:2026-12-04", "reminder", true, "/dashboard"]);
  const ack = fromNotice(nv("goal-achieved:g1", { kind: "acknowledgement", priority: "low" }));
  assert.deepEqual([ack.kind, ack.routine], ["acknowledgement", false]);
  assert.ok(isEventKey("revision-overdue:2026-12-04") && isEventKey("campaign:0b5c"));
  assert.ok(!isEventKey("bad key") && !isEventKey("") && !isEventKey("x".repeat(201)) && !isEventKey(null));
});

/* ── the planner ────────────────────────────────────────────────── */

const profile: Profile = {
  name: "Tester",
  targetExam: "UPSC CSE 2028",
  examDate: "2028-05-28",
  attemptNumber: 1,
  optionalSubject: "",
  startDate: "2026-11-01",
  dailyHourTarget: 8,
  timezone: "Asia/Kolkata",
};
const revisionItem = (id: string, nextDue: string): RevisionItem => ({ id, subjectId: "polity", topic: `Topic ${id}`, addedOn: "2026-10-01", nextDue, intervalDays: 3, repetitions: 1, confidence: 3 });
const studyDay = (date: string, hours = 2): JournalEntry => ({ id: `j-${date}`, date, blocks: [{ subjectId: "polity", hours }], totalHours: hours, mood: 3, energy: 3, motivation: 3, focus: 3 });
const DEVICE = { id: "d1", platform: "android", timezone: "Asia/Kolkata" };
/** A due revision, and a study record, so nothing else (no first-entry nudge) is in the way. */
const snap = (over: Snapshot = {}): Snapshot => ({
  profile,
  revisions: [revisionItem("a", "2026-12-02")],
  journal: [studyDay("2026-11-20")],
  reviews: [],
  notify: { ...NEW_ACCOUNT_SIGNAL, deliver: true, mutedRules: ["review-unwritten"] },
  ...over,
});
const ist = (clock: string, day = DAY) => new Date(`${day}T${clock}:00+05:30`);
const row = (key: string, over: Partial<ContextEvent> = {}): ContextEvent => ({
  key,
  round: 1,
  dedupe_key: key.split(":")[0],
  group_key: `g:${key}`,
  window_id: null,
  local_day: DAY,
  routine: true,
  channel: "push",
  delivery_state: "accepted",
  created_at: ist("07:30").toISOString(),
  surfaced_at: ist("07:30").toISOString(),
  opened_at: null,
  read_at: null,
  dismissed_at: null,
  snoozed_until: null,
  cancelled_at: null,
  ...over,
});

test("the planner rests an account with no devices, no records, or device notifications off", () => {
  const at = ist("07:45");
  const later = (p: AccountPlan) => Date.parse(p.next) - at.getTime();
  const noDevices = planAccount("u", snap(), [], { events: [] }, at);
  assert.deepEqual([noDevices.result, noDevices.events.length, later(noDevices)], ["No devices.", 0, 12 * 3600_000]);
  assert.equal(planAccount("u", null, [DEVICE], { events: [] }, at).result, "No synced records.");
  assert.equal(planAccount("u", snap({ notify: { ...NEW_ACCOUNT_SIGNAL, deliver: false } }), [DEVICE], { events: [] }, at).result, "Device notifications are off.");
});

test("the planner pushes in the account's own time zone, and the lock screen stays discreet", () => {
  // 02:15 UTC is 07:45 in India: the morning window, whatever the server's clock says.
  const at = new Date("2026-12-04T02:15:00Z");
  const p = planAccount("u", snap(), [DEVICE], { events: [] }, at);
  assert.equal(p.events.length, 1);
  const [e] = p.events;
  assert.deepEqual(
    [e.key, e.round, e.group_key, e.push, e.local_day, e.window_id, e.title, e.push_title, e.push_body, e.href],
    ["revision-overdue:2026-12-04", 1, "rhythm:2026-12-04:morning:revision-overdue", true, DAY, "morning", "1 revision overdue", "Revision", "A revision is past its date.", "/revision"],
  );
  // Three hours at most, and gone before the next part of the day begins (11:00 there).
  assert.equal(e.expires_at, "2026-12-04T05:15:00.000Z");
  const detailed = planAccount("u", snap({ notify: { ...NEW_ACCOUNT_SIGNAL, deliver: true, details: true, mutedRules: ["review-unwritten"] } }), [DEVICE], { events: [] }, at);
  assert.equal(detailed.events[0].push_title, "1 revision overdue");
});

test("grouped: the lead carries the push, the others ride along, and the lock screen counts rather than names", () => {
  const plans: RoadmapPlan[] = [{ id: "p", level: "week", start: "2026-11-30", end: "2026-12-06", items: [{ id: "a1", kind: "activity", title: "Read Laxmikanth ch. 4", status: "notStarted", targetDate: DAY }] } as RoadmapPlan];
  const p = planAccount("u", snap({ plans }), [DEVICE], { events: [] }, ist("11:05"));
  assert.deepEqual(p.events.map((e) => [e.key, e.push]), [["revision-overdue:2026-12-04", true], ["roadmap-due-today:2026-12-04", false]]);
  const [lead, member] = p.events;
  assert.equal(lead.group_key, member.group_key);
  assert.deepEqual([lead.push_title, lead.push_body, lead.href], ["2 reminders from DoOrDie", "Revision and Roadmap.", "/dashboard"]);
  assert.deepEqual(lead.payload.members, ["revision-overdue:2026-12-04", "roadmap-due-today:2026-12-04"]);
  assert.equal(member.href, "/roadmap");
  assert.ok(p.events.every((e) => !`${e.push_title ?? ""} ${e.push_body ?? ""}`.includes("Laxmikanth")), "no activity title on the lock screen");
  assert.deepEqual([member.push_title, member.push_body], [null, null], "only the lead is pushed");
});

test("on screen with banners on, the app shows it; in Focus, routine reminders wait for the end", () => {
  const at = ist("07:45");
  const present = planAccount("u", snap(), [DEVICE], { events: [], present: true }, at);
  assert.deepEqual([present.result, present.events.length], ["On screen: the app shows it.", 0]);
  assert.equal(Date.parse(present.next) - at.getTime(), 5 * 60_000);
  const offScreenBannersOff = planAccount("u", snap({ notify: { ...NEW_ACCOUNT_SIGNAL, deliver: true, inApp: false, mutedRules: ["review-unwritten"] } }), [DEVICE], { events: [], present: true }, at);
  assert.equal(offScreenBannersOff.events.length, 1, "with banners off, the device is told");
  const focusEnds = new Date(at.getTime() + 25 * 60_000).toISOString();
  const focusing = planAccount("u", snap(), [DEVICE], { events: [], focusUntil: focusEnds }, at);
  assert.deepEqual([focusing.result, focusing.events.length, focusing.next], ["In a Focus session.", 0, focusEnds]);
});

test("nothing is sent twice: today's sends, the earlier dispatcher's included, and reads on any device count", () => {
  const at = ist("11:05");
  const legacy: PlanContext = {
    events: [],
    legacyLog: { sentOnDate: DAY, lastSentOn: { "revision-overdue": DAY }, lastSentAt: { "revision-overdue": ist("07:10").toISOString() } },
  };
  assert.deepEqual(planAccount("u", snap(), [DEVICE], legacy, at).events, [], "the earlier dispatcher already sent it this morning");
  const opened = planAccount("u", snap(), [DEVICE], { events: [row("revision-overdue:2026-12-04", { surfaced_at: null, delivery_state: "none", opened_at: ist("08:00").toISOString() })] }, at);
  assert.deepEqual(opened.events, [], "opened from a notification on the phone: read");
  const onItsWay = planAccount("u", snap(), [DEVICE], { events: [row("revision-overdue:2026-12-04", { surfaced_at: null, delivery_state: "pending" })] }, at);
  assert.deepEqual([onItsWay.events, onItsWay.cancel], [[], []], "a push still on its way isn't planned again, nor stopped");
});

test("waiting pushes for what is no longer true are stopped; a stopped group's others may go again as a new round", () => {
  const at = ist("11:05");
  const context: PlanContext = {
    events: [
      // Yesterday's, still retrying: no longer true today.
      row("revision-overdue:2026-12-03", { surfaced_at: null, delivery_state: "pending", local_day: "2026-12-03" }),
      // Planned this morning with a lead that was stopped, never shown.
      row("revision-overdue:2026-12-04", { surfaced_at: null, delivery_state: "none", window_id: "morning", group_key: "rhythm:2026-12-04:morning:goal-deadline:g1" }),
    ],
  };
  const p = planAccount("u", snap(), [DEVICE], context, at);
  assert.deepEqual(p.cancel, ["revision-overdue:2026-12-03"]);
  assert.deepEqual(p.events.map((e) => [e.key, e.round]), [["revision-overdue:2026-12-04", 2]]);
  // Three rounds at most in a day.
  const exhausted = planAccount("u", snap(), [DEVICE], { events: [1, 2, 3].map((r) => row("revision-overdue:2026-12-04", { round: r, surfaced_at: null, delivery_state: "none" })) }, at);
  assert.deepEqual(exhausted.events, []);
});

test("bedtime travels alone, with its night, and nothing outlives the start of quiet hours", () => {
  const at = ist("21:10");
  const p = planAccount("u", snap(), [DEVICE], { events: [] }, at);
  assert.equal(p.events.length, 1);
  const [e] = p.events;
  assert.deepEqual([e.rule_id, e.push, e.group_key], ["bedtime-reminder", true, "timed:2026-12-04:night:bedtime-reminder"]);
  assert.deepEqual(e.payload.bedtime, { night: "2026-12-05", timezone: "Asia/Kolkata" });
  assert.equal(e.expires_at, ist("22:00").toISOString(), "quiet hours begin at ten");
});

test("the next look is the next moment anything can change, in the account's zone, across clock changes", () => {
  const s = smart();
  // 06:50 in India: the summary hour and the end of quiet hours (07:00) come first.
  assert.equal(nextPlanAt(ist("06:50"), "Asia/Kolkata", s, []).toISOString(), ist("07:00").toISOString());
  // A habit's own reminder time is a moment too.
  assert.equal(nextPlanAt(ist("06:50"), "Asia/Kolkata", s, [{ remindAt: "06:55" }]).toISOString(), ist("06:55").toISOString());
  assert.equal(nextPlanAt(ist("06:50"), "Asia/Kolkata", s, [{ remindAt: "06:55", archived: true }]).toISOString(), ist("07:00").toISOString());
  // Never more than three hours, never less than two minutes.
  assert.equal(nextPlanAt(ist("21:30"), "Asia/Kolkata", s, []).getTime() - ist("21:30").getTime(), 3 * 3600_000);
  assert.equal(nextPlanAt(ist("06:59"), "Asia/Kolkata", s, []).getTime() - ist("06:59").getTime(), 2 * 60_000);
  // New York springs forward at 02:00 on 8 March 2026: a 02:00 moment that day is 03:00 EDT.
  const ny = signalSettings({ ...NEW_ACCOUNT_SIGNAL, quietTo: 2 });
  assert.equal(nextPlanAt(new Date("2026-03-08T06:30:00Z"), "America/New_York", ny, []).toISOString(), "2026-03-08T07:00:00.000Z");
});

/* ── the rules SIGNAL added ─────────────────────────────────────── */

const TODAY = "2026-11-15";
const at = (h: number, m = 0, day = 15) => new Date(2026, 10, day, h, m);
function data(over: Partial<ChronicleData> = {}): ChronicleData {
  return {
    profile: { ...profile, startDate: "2026-10-01", timezone: undefined },
    accomplished: [], subjects: [], journal: [], mocks: [], revisions: [], currentAffairs: [], mistakes: [], habits: [], sleep: [], exercise: [],
    lifeLog: [], goals: [], books: [], milestones: [], reflections: [], reviews: [], topicLinks: [], selection: [], files: [], plans: [],
    coach: { decisions: [], briefings: [] },
    ...over,
  };
}
const habit = (id: string, over: Partial<Habit> = {}): Habit => ({ id, name: `Habit ${id}`, cadence: "daily", createdOn: "2026-11-01", log: {}, ...over });
const quiet = { mutedRules: ["review-unwritten", "reflection-gap", "subject-stale-topics", "ca-gap", "journal-unlogged", "first-study-entry"] } as Partial<NotifySettings>;
const ids = (d: ChronicleData, now: Date) => evaluate(d, { now, settings: quiet, signal: true }).map((n) => n.id);

test("a habit with its own reminder time is reminded at that time; the rest wait for the evening, together", () => {
  const habits = [habit("a", { remindAt: "07:00" }), habit("b", { remindAt: "21:00" }), habit("c")];
  assert.deepEqual(ids(data({ habits }), at(7, 30)), [`habit-reminder:0700:${TODAY}`]);
  assert.deepEqual(ids(data({ habits }), at(18)).sort(), [`habit-reminder:0700:${TODAY}`, `habits-pending:${TODAY}`]);
  const night = evaluate(data({ habits }), { now: at(21, 30), settings: quiet, signal: true });
  assert.deepEqual(night.map((n) => n.id).sort(), [`habit-reminder:0700:${TODAY}`, `habit-reminder:2100:${TODAY}`, `habits-pending:${TODAY}`]);
  const nine = night.find((n) => n.id === `habit-reminder:2100:${TODAY}`);
  assert.deepEqual([nine?.timed, nine?.title, nine?.dedupeKey], [true, "Time for Habit b", "habit-reminder:2100"]);
  assert.equal(night.find((n) => n.ruleId === "habits-pending")?.count, 1, "only the habit without a time of its own");
  // Kept: nothing more about it.
  const kept = [habit("a", { remindAt: "07:00", log: { [TODAY]: true } })];
  assert.deepEqual(ids(data({ habits: kept }), at(7, 30)).filter((id) => id.startsWith("habit-reminder")), []);
});

test("without SIGNAL, the rules are exactly the earlier ones", () => {
  const habits = [habit("a", { remindAt: "07:00" }), habit("c")];
  const legacy = (d: ChronicleData, now: Date) => evaluate(d, { now, settings: quiet }).map((n) => n.id);
  // A habit's own time joins the rest once it has come; no reminder of its own.
  assert.deepEqual(legacy(data({ habits }), at(7, 30)).filter((id) => id.startsWith("habit")), [`habits-pending:${TODAY}`]);
  assert.equal(evaluate(data({ habits }), { now: at(7, 30), settings: quiet }).find((n) => n.ruleId === "habits-pending")?.count, 1);
  // Mocks counted from the start date, as before.
  assert.ok(legacy(data(), at(10)).some((id) => id.startsWith("mock-drought")));
  assert.equal(evaluate(data(), { now: at(10), settings: quiet }).find((n) => n.ruleId === "mock-drought")?.title, "No mock attempted yet");
  // No Roadmap reminders, no acknowledgements.
  const plans = [{ id: "p", level: "week", start: "2026-11-09", end: "2026-11-22", items: [{ id: "a1", kind: "activity", title: "x", status: "notStarted", targetDate: TODAY }] }] as unknown as RoadmapPlan[];
  const goals: Goal[] = [{ id: "g1", title: "Finish Polity", horizon: "short", status: "Completed", createdOn: "2026-11-01", completedOn: TODAY } as unknown as Goal];
  const list = evaluate(data({ plans, goals }), { now: at(10), settings: quiet });
  assert.ok(!list.some((n) => n.category === "roadmap" || n.kind === "acknowledgement"));
  // And the settings without SIGNAL don't offer what can't happen without it.
  assert.deepEqual(RULES.filter((r) => r.signalOnly).map((r) => r.id).sort(), ["goal-achieved", "habit-reminder", "habit-streak", "journal-streak", "roadmap-due-today", "roadmap-milestone", "roadmap-overdue"]);
});

test("a goal counting finished Roadmap work is judged from the Roadmap, and only when the Roadmap is known", () => {
  const goals = [{ id: "rg", title: "Two planned activities", horizon: "Monthly", status: "Active", createdOn: "2026-11-01", deadline: "2026-11-30", metric: "roadmapActivities", target: 2 }] as unknown as Goal[];
  const done = (id: string, on: string) => ({ id, kind: "activity", title: id, status: "completed", targetDate: on, completedOn: on, completedAt: `${on}T10:00:00` });
  const plans = [{ id: "p", level: "month", start: "2026-11-01", end: "2026-11-30", items: [done("a1", "2026-11-10"), done("a2", "2026-11-14")] }] as unknown as RoadmapPlan[];
  const ready = (roadmapKnown: boolean) => evaluate(data({ goals, plans }), { now: at(10), settings: quiet, roadmapKnown }).some((n) => n.id === `goal-ready:rg:${TODAY}`);
  assert.equal(ready(true), true, "two finished activities meet the target of two");
  assert.equal(ready(false), false, "an older server reader without the plans says nothing rather than guess");
});

test("mock reminders only for someone who logs mocks", () => {
  assert.deepEqual(ids(data(), at(10)).filter((id) => id.startsWith("mock-drought")), []);
  const mocks = [{ id: "m", date: "2026-10-30", type: "Prelims", name: "Test 1", score: 90, maxScore: 200 }] as unknown as ChronicleData["mocks"];
  assert.equal(ids(data({ mocks }), at(10)).filter((id) => id.startsWith("mock-drought")).length, 1);
});

test("acknowledgements: a goal completed today, a study streak and a habit streak reaching a round number", () => {
  const goals: Goal[] = [{ id: "g1", title: "Finish Polity", horizon: "short", status: "Completed", createdOn: "2026-11-01", completedOn: TODAY } as unknown as Goal];
  const journal = Array.from({ length: 7 }, (_, i) => studyDay(`2026-11-${String(9 + i).padStart(2, "0")}`));
  const log = Object.fromEntries(journal.map((j) => [j.date, true]));
  const list = evaluate(data({ goals, journal, habits: [habit("h", { createdOn: "2026-11-09", log })] }), { now: at(19), settings: quiet, signal: true });
  const acks = list.filter((n) => n.kind === "acknowledgement");
  assert.deepEqual(acks.map((n) => n.id).sort(), ["goal-achieved:g1", "habit-streak:h:7", "journal-streak:7"]);
  assert.ok(acks.every((n) => n.priority === "low"), "acknowledgements never interrupt");
  assert.equal(acks.find((n) => n.ruleId === "journal-streak")?.title, "7 days of study in a row");
});

test("Roadmap: planned for today, past its date, and a milestone near; archived, finished and carried work say nothing", () => {
  const plans = [
    {
      id: "p", level: "week", start: "2026-11-09", end: "2026-11-22",
      items: [
        { id: "a1", kind: "activity", title: "Read Laxmikanth ch. 4", status: "notStarted", targetDate: TODAY },
        { id: "a2", kind: "activity", title: "Answer writing", status: "inProgress", targetDate: "2026-11-12" },
        { id: "a3", kind: "activity", title: "Too old", status: "notStarted", targetDate: "2026-10-20" },
        { id: "a4", kind: "activity", title: "Done", status: "completed", targetDate: TODAY },
        { id: "a5", kind: "activity", title: "Moved", status: "deferred", targetDate: TODAY },
        { id: "a6", kind: "activity", title: "Carried", status: "notStarted", targetDate: TODAY, carriedTo: { planId: "q", itemId: "x" } },
        { id: "m1", kind: "milestone", title: "Prelims mock 3", status: "notStarted", targetDate: "2026-11-17" },
      ],
    },
    { id: "old", level: "week", start: "2026-11-09", end: "2026-11-15", archivedAt: "2026-11-14T00:00:00Z", items: [{ id: "z", kind: "activity", title: "Archived", status: "notStarted", targetDate: TODAY }] },
  ] as unknown as RoadmapPlan[];
  const list = evaluate(data({ plans }), { now: at(10), settings: quiet, signal: true }).filter((n) => n.category === "roadmap");
  assert.deepEqual(list.map((n) => [n.id, n.count ?? null, n.priority]).sort(), [
    [`roadmap-due-today:${TODAY}`, 1, "normal"],
    [`roadmap-milestone:m1:${TODAY}`, null, "normal"],
    [`roadmap-overdue:${TODAY}`, 1, "normal"],
  ]);
  assert.equal(list.find((n) => n.ruleId === "roadmap-due-today")?.body, "Read Laxmikanth ch. 4");
});

/* ── the relay ──────────────────────────────────────────────────── */

const NOW = Date.parse("2026-12-04T02:15:00Z");
const sha = (v: string) => createHash("sha256").update(v).digest("hex");

function delivery(id: string, over: Partial<ClaimedDelivery> = {}): ClaimedDelivery {
  return {
    delivery_id: id,
    event_id: "ev-1",
    user_id: "u-1",
    subscription_id: `s-${id}`,
    endpoint: `https://fcm.googleapis.com/fcm/send/${id}`,
    key_p256dh: "p",
    key_auth: "a",
    platform: "android",
    attempts: 1,
    expires_at: new Date(NOW + 3600_000).toISOString(),
    ack_token: "t".repeat(64),
    event: {
      key: "revision-overdue:2026-12-04",
      kind: "reminder",
      category: "revision",
      priority: "high",
      title: "Revision",
      body: "A revision is past its date.",
      href: "/revision",
      tag: "rhythm:2026-12-04:morning:revision-overdue",
      ruleId: "revision-overdue",
      payload: { badge: 2 },
    },
    ...over,
  };
}

const pushError = (statusCode?: number, headers: Record<string, string> = {}) => Object.assign(new Error(`Received unexpected response code ${statusCode}`), { statusCode, headers });

function fake(over: Partial<SignalTickDeps> & { batches?: ClaimedDelivery[][]; accounts?: string[][]; failFor?: Record<string, unknown>; clock?: number[] } = {}) {
  const calls = {
    sent: [] as { d: ClaimedDelivery; payload: SignalPushPayload; options: { TTL: number; urgency: string; topic: string } }[],
    finished: [] as DeliveryResult[],
    committed: [] as AccountPlan[][],
    released: [] as string[][],
    issued: [] as BedtimeIssue[],
    revoked: [] as string[],
  };
  const batches = [...(over.batches ?? [])];
  const accounts = [...(over.accounts ?? [])];
  const { batches: _b, accounts: _a, failFor: _f, clock: _c, ...rest } = over;
  const elapsed = [...(over.clock ?? [])];
  const deps: SignalTickDeps = {
    now: () => new Date(NOW),
    elapsed: () => (elapsed.length ? (elapsed.shift() as number) : over.clock ? 60_000 : 0),
    owner: "test-worker",
    random: () => 1,
    publishDueCampaigns: async () => 0,
    claimAccounts: async () => accounts.shift() ?? [],
    loadAccounts: async () => ({ snapshots: new Map(), devices: new Map(), context: new Map() }),
    commitPlans: async (plans) => {
      calls.committed.push(plans);
      return { committed: plans.length, events: plans.reduce((n, p) => n + p.events.length, 0), deliveries: 0 };
    },
    releaseAccounts: async (ids) => {
      calls.released.push(ids);
    },
    claimDeliveries: async () => batches.shift() ?? [],
    finishDeliveries: async (results) => {
      calls.finished.push(...results);
    },
    send: async (d, payload, options) => {
      calls.sent.push({ d, payload, options });
      const failure = over.failFor?.[d.delivery_id];
      if (failure) throw failure;
    },
    issueAction: async (a) => {
      calls.issued.push(a);
      return true;
    },
    revokeAction: async (h) => {
      calls.revoked.push(h);
    },
    token: () => "bedtime-token",
    sha256: sha,
    ...rest,
  };
  return { deps, calls };
}

test("each device's push is sent and answered on its own", async () => {
  const { deps, calls } = fake({
    batches: [[delivery("ok"), delivery("gone"), delivery("busy"), delivery("refused")]],
    failFor: { gone: pushError(410), busy: pushError(429, { "Retry-After": "120" }), refused: pushError(403) },
  });
  const r = await runSignalTick(deps);
  assert.deepEqual([r.ok, r.sent, r.accepted, r.gone, r.retrying, r.failed], [true, 4, 1, 1, 1, 1]);
  const by = new Map(calls.finished.map((x) => [x.id, x]));
  assert.deepEqual([by.get("ok")?.outcome, by.get("ok")?.status], ["accepted", 201]);
  assert.deepEqual([by.get("gone")?.outcome, by.get("gone")?.class], ["gone", "gone"]);
  assert.deepEqual([by.get("busy")?.outcome, by.get("busy")?.retryAt], ["retry", new Date(NOW + 120_000).toISOString()], "as long as the push service asks");
  assert.deepEqual([by.get("refused")?.outcome, by.get("refused")?.class], ["failed", "auth"], "our signature refused: never a reason to delete anyone's device");
});

test("push failures are classified by what they mean", () => {
  const cls = (e: unknown) => classifyPushError(e, NOW).cls;
  assert.deepEqual([pushError(404), pushError(410)].map(cls), ["gone", "gone"]);
  assert.deepEqual([pushError(429), pushError(500), pushError(503)].map(cls), ["rate_limited", "server", "server"]);
  assert.deepEqual([pushError(401), pushError(403)].map(cls), ["auth", "auth"]);
  assert.deepEqual([pushError(400), pushError(413)].map(cls), ["payload", "payload"]);
  assert.equal(cls(Object.assign(new Error("socket hang up"), { code: "ECONNRESET" })), "network");
  assert.equal(cls(pushError(418)), "unknown");
  assert.equal(classifyPushError(pushError(503, { "retry-after": new Date(NOW + 90_000).toUTCString() }), NOW).retryAfter, 90_000);
  assert.equal(retryAfterMs("30", NOW), 30_000);
  assert.equal(retryAfterMs("soon", NOW), null);
});

test("retries back off, spread out, give up after six attempts, and never outlive the notice", () => {
  assert.deepEqual([1, 2, 3, 6, 7, 9].map((n) => retryDelayMs(n, () => 1)), [30_000, 60_000, 120_000, 960_000, 1_800_000, 1_800_000]);
  assert.equal(retryDelayMs(1, () => 0), 15_000, "somewhere in the upper half");
  const d = { delivery_id: "x", attempts: 1, expires_at: new Date(NOW + 3600_000).toISOString() };
  assert.equal(outcomeForError(d, pushError(500), NOW, () => 1).outcome, "retry");
  assert.equal(outcomeForError({ ...d, attempts: MAX_ATTEMPTS }, pushError(500), NOW).outcome, "failed");
  assert.deepEqual(
    [outcomeForError({ ...d, expires_at: new Date(NOW + 10_000).toISOString() }, pushError(500), NOW, () => 1)].map((o) => [o.outcome, o.class]),
    [["expired", "expired"]],
  );
  const capped = outcomeForError(d, pushError(429, { "retry-after": "999999" }), NOW);
  assert.equal(capped.outcome, "expired", "a wait longer than the notice lasts ends it");
});

test("a push carries its identity, a replacing tag and topic, and urgency only when it matters", async () => {
  const p = pushPayloadFor(delivery("a"));
  assert.deepEqual(p.signal, { key: "revision-overdue:2026-12-04", delivery: "a", ack: "t".repeat(64), kind: "reminder" });
  assert.deepEqual([p.account, p.tag, p.badgeCount, p.href], ["u-1", "rhythm:2026-12-04:morning:revision-overdue", 2, "/revision"]);
  assert.deepEqual(p.actions?.map((a) => a.action), ["open", "later"], "Android's buttons");
  const critical = delivery("b", { event: { ...delivery("b").event, priority: "critical" } });
  const test = delivery("c", { event: { ...delivery("c").event, kind: "test", priority: "high" } });
  const { deps, calls } = fake({ batches: [[delivery("a"), critical, test]] });
  await runSignalTick(deps);
  const opts = new Map(calls.sent.map((s) => [s.d.delivery_id, s.options]));
  assert.deepEqual([opts.get("a")?.urgency, opts.get("b")?.urgency, opts.get("c")?.urgency], ["normal", "high", "high"]);
  assert.match(opts.get("a")?.topic ?? "", /^[a-f0-9]{32}$/, "a Web Push topic: 32 URL-safe characters");
  assert.equal(opts.get("a")?.topic, sha("signal:rhythm:2026-12-04:morning:revision-overdue").slice(0, 32));
  assert.equal(opts.get("a")?.TTL, 3600);
});

test("bedtime: one \"Sleeping now\" per device and night, withdrawn if the push fails", async () => {
  const bedtimeEvent = { ...delivery("n").event, ruleId: "bedtime-reminder", payload: { bedtime: { night: "2026-12-05", timezone: "Asia/Kolkata" } } };
  const first = fake({ batches: [[delivery("n", { event: bedtimeEvent })]] });
  await runSignalTick(first.deps);
  const sent = first.calls.sent[0];
  assert.deepEqual([sent.payload.bedtimeToken, sent.payload.bedtimeEndpointHash, sent.options.urgency], ["bedtime-token", sha("https://fcm.googleapis.com/fcm/send/n"), "high"]);
  assert.deepEqual(sent.payload.actions?.map((a) => a.action), ["sleep-now", "later"]);
  assert.equal(first.calls.issued[0].tokenHash, sha("bedtime-token"));
  const again = fake({ batches: [[delivery("n", { event: bedtimeEvent })]], issueAction: async () => false });
  const r = await runSignalTick(again.deps);
  assert.deepEqual([again.calls.sent.length, r.cancelled, again.calls.finished[0].class], [0, 1, "duplicate"], "this device already has tonight's");
  const failing = fake({ batches: [[delivery("n", { event: bedtimeEvent })]], failFor: { n: pushError(500) } });
  await runSignalTick(failing.deps);
  assert.deepEqual(failing.calls.revoked, [sha("bedtime-token")]);
});

test("a push past its time is never sent", async () => {
  const { deps, calls } = fake({ batches: [[delivery("late", { expires_at: new Date(NOW - 1000).toISOString() })]] });
  const r = await runSignalTick(deps);
  assert.deepEqual([calls.sent.length, r.expired, calls.finished[0].outcome], [0, 1, "expired"]);
});

test("planning: one account's bad data never stops the others, and unreadable data is given back", async () => {
  const snapshots = new Map<string, Snapshot>([
    ["broken", Object.defineProperty({}, "profile", { get: () => { throw new Error("boom"); } }) as Snapshot],
    ["fine", snap()],
  ]);
  const { deps, calls } = fake({
    accounts: [["broken", "fine"]],
    loadAccounts: async () => ({ snapshots, devices: new Map([["broken", [DEVICE]], ["fine", []]]), context: new Map() }),
  });
  const r = await runSignalTick(deps);
  assert.equal(r.planned, 2);
  assert.deepEqual(calls.committed[0].map((p) => [p.user, p.result]), [["broken", "Couldn't be planned."], ["fine", "No devices."]]);
  const unreadable = fake({ accounts: [["a", "b"]], loadAccounts: async () => null });
  const bad = await runSignalTick(unreadable.deps);
  assert.deepEqual([bad.ok, unreadable.calls.released, unreadable.calls.committed.length], [false, [["a", "b"]], 0]);
});

test("a tick starts nothing new once its time is up, and says there is more", async () => {
  // Planning is skipped (past its budget), one batch is sent, then time runs out.
  const { deps, calls } = fake({ batches: [[delivery("1")], [delivery("2")]], clock: [25_000, 0, 50_000] });
  const r = await runSignalTick(deps, { deliveriesPerClaim: 1 });
  assert.deepEqual([calls.committed.length, calls.sent.map((s) => s.d.delivery_id), r.more], [0, ["1"], true]);
});

test("a claim the database refuses is reported, never mistaken for an empty queue", async () => {
  const { deps } = fake({ claimDeliveries: async () => null, publishDueCampaigns: async () => { throw new Error("down"); } });
  const r = await runSignalTick(deps);
  assert.deepEqual([r.ok, r.error, r.campaigns], [false, "Deliveries couldn't be claimed.", 0]);
});

test("while a batch goes out, what isn't sent yet is checked again at most once a second, and what may no longer go is stopped", async () => {
  let t = 0;
  const sent: string[] = [];
  const asked: string[][] = [];
  const { deps, calls } = fake({
    batches: [[delivery("a"), delivery("b"), delivery("c"), delivery("d")]],
    elapsed: () => t,
    send: async (d) => {
      sent.push(d.delivery_id);
      t += 600;
    },
    recheckDeliveries: async (ids) => {
      asked.push(ids);
      return new Map([["c", "withdrawn"]]);
    },
  });
  const r = await runSignalTick(deps, { concurrency: 1 });
  assert.deepEqual(asked, [["c", "d"]], "one question, after a second, about only what hadn't gone");
  assert.deepEqual(sent, ["a", "b", "d"]);
  assert.deepEqual(calls.finished.map((x) => x.id), ["a", "b", "d"], "the stopped one is already recorded by the database");
  assert.deepEqual([r.ok, r.accepted, r.cancelled], [true, 3, 1]);
});

test("if the check can't be made, nothing more of the batch is sent: its leases run out and the next claim checks it", async () => {
  let t = 0;
  const sent: string[] = [];
  const { deps, calls } = fake({
    batches: [[delivery("a"), delivery("b"), delivery("c")], [delivery("never")]],
    elapsed: () => t,
    send: async (d) => {
      sent.push(d.delivery_id);
      t += 1500;
    },
    recheckDeliveries: async () => null,
  });
  const r = await runSignalTick(deps, { concurrency: 1 });
  assert.deepEqual(sent, ["a"]);
  assert.deepEqual(calls.finished.map((x) => x.id), ["a"]);
  assert.deepEqual([r.ok, r.error], [false, "Deliveries couldn't be checked again before sending."]);
});

test("the worker claims until a claim comes back empty, not just while claims come back full", async () => {
  const { deps, calls } = fake({ batches: [[delivery("1")], [delivery("2")], []] });
  const r = await runSignalTick(deps);
  assert.deepEqual(calls.sent.map((s) => s.d.delivery_id), ["1", "2"]);
  assert.equal(r.accepted, 2);
});
