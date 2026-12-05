import type { Chapter, DemoPrefs, DemoValues, PathStep, Practice } from "../types";
import type { DemoWorld } from "../fixtures";
import {
  GOAL_INTENT,
  HABIT_INTENT,
  ascendExample,
  goalsOutcomes,
  habitsOutcomes,
  homeExample,
  homeOutcomes,
  lifeOutcomes,
  nightExample,
  readGoal,
  readHabit,
  rhythmExample,
  studyOutcomes,
  waterWeek,
  weekdayShort,
  weeklyTargetOutcomes,
} from "../outcomes";
import { chosen, filled, keptRows, list, num, numberBetween, studyRows, text } from "../practice";
import { clock, type Definition } from "./shared";
import { addDays, formatSpan, weekStartOf } from "../../roadmap";
import { goalWindow } from "../../goals";
import { formatDate, round } from "../../utils";
import type { PeriodChoice } from "../../intent/types";
import type { HabitPlan } from "../../intent/habit-adapter";
import { recognizeIntent } from "../../intent/recognize";

/* ════════════════════════════════════════════════════════════════
   PROJECT LUMEN JOURNEY — Home, the journal, goals, habits, the
   Roadmap, health, sleep and the diary
   Each lesson opens on why the feature matters, shows the simplest
   useful action first, and lets the student take it themselves. The
   Goal and Habit Studios' practices read whatever the student types with
   the real INTENT Engine, so the practice answers like the real form.
   ════════════════════════════════════════════════════════════════ */

const h1 = (n: number) => `${round(n, 1)}h`;

const studyCheck = (v: DemoValues): string | null => {
  const rows = studyRows(v["study.rows"]);
  const kept = keptRows(v["study.rows"]);
  if (rows.some((r) => r.subjectId && r.hours.trim() !== "" && !(Number(r.hours) > 0))) return "Enter a number of hours greater than zero.";
  if (!kept.length) return rows.some((r) => r.subjectId) ? "Enter the hours, like 2 or 1.5." : "Choose a subject first, then the hours.";
  if (kept.reduce((n, r) => n + r.hours, 0) > 24) return "A day can't hold more than 24 hours.";
  return null;
};

/* ── Home (Project GENESIS) ───────────────────────────────────── */

export function home(w: DemoWorld): Definition {
  const ex = homeExample(w);
  const links = homeOutcomes(w);
  const step = ex.steps.primary;
  const today = (n: number) => (n > 0 ? `${h1(n)} of ${h1(ex.target)} recorded` : "Nothing recorded yet today");
  const plan = ex.plan.week ? `${ex.plan.week.counts.completed} of ${ex.plan.week.counts.total} planned activities completed` : "No plan for this week yet";

  const initial: DemoValues = {
    "home.zone": "world",
    "home.capturing": false,
    "home.greeting": "Good afternoon, Asha.",
    "home.journey": "Day 24 of your preparation for UPSC CSE 2027, on 23 May 2027.",
    "home.next": step?.title ?? "You're up to date.",
    "home.why": step?.reason ?? "Nothing needs your attention right now.",
    "home.choice": [step?.action.label ?? "See your progress", "Not now", "Other suggestions"],
    "home.study": today(ex.study.todayHours),
    "home.revision": ex.revision.due > 0 ? `${ex.revision.due} topics due` : "Nothing due today",
    "home.plan": plan,
    "home.habit": false,
    "home.effort": `${h1(ex.study.total14)} recorded on ${ex.study.studied14} of 14 days`,
    "home.moments": ex.moments.slice(0, 2).map((m) => `${m.title} ✓`),
    "home.insights": "The year of study, subjects, mocks and goals: one press away, on this page.",
    "study.rows": [],
  };

  const chapters: Chapter[] = [
    {
      id: "world",
      label: "Where you are",
      scenes: [
        {
          kind: "form",
          title: "Where you stand today",
          text: "Home greets you, and counts the days of your preparation and to your exam.",
          camera: "fit",
          set: { "home.zone": "world" },
          actions: [
            { do: "point", at: "home.greeting", say: "Morning, afternoon or evening." },
            { do: "point", at: "home.journey", say: "Where you are in your preparation." },
          ],
          hold: 1.2,
        },
        {
          kind: "form",
          title: "One next step, and why",
          text: "DoOrDie picks one useful thing from your records and says why. Nothing is done for you.",
          tags: ["Automatic", "Your choice"],
          camera: "focus",
          set: { "home.zone": "world" },
          actions: [
            { do: "point", at: "home.next", say: step ? "Picked from what's due and planned." : "Nothing pressing, and Home says so." },
            { do: "point", at: "home.why" },
            { do: "point", at: "home.choice", say: "Start it, put it off, or pick another." },
          ],
          hold: 1.2,
          pause: true,
        },
      ],
    },
    {
      id: "today",
      label: "Your Today",
      scenes: [
        {
          kind: "form",
          title: "Today at a glance",
          text: "What's recorded, due and planned, in plain sentences. Tick a habit right here.",
          tags: ["Automatic", "Your choice"],
          camera: "focus",
          set: { "home.zone": "today", "home.habit": false },
          actions: [
            { do: "point", at: "home.study", say: "Recorded, never assumed." },
            { do: "tap", at: "home.habit", patch: { "home.habit": true }, say: "One tap checks it off." },
          ],
          hold: 1.2,
        },
        {
          kind: "form",
          title: "Your growth, honestly",
          text: "The last fourteen days of study, and moments taken only from your records.",
          camera: "focus",
          set: { "home.zone": "growth" },
          actions: [
            { do: "point", at: "home.effort" },
            { do: "point", at: "home.moments", say: "Only what really happened." },
          ],
          hold: 1.2,
          pause: true,
        },
      ],
    },
    {
      id: "record",
      label: "Record",
      scenes: [
        {
          kind: "form",
          title: "Record today in one place",
          text: "Add entry in the dock opens Daily Capture. Home reads what you save there.",
          tags: ["Simulated"],
          camera: "focus",
          set: { "home.zone": "capture", "home.capturing": true, "study.rows": [] },
          actions: [
            { do: "tap", at: "study.rows", patch: { "study.rows": [{ subjectId: "demo-ancient", hours: "4" }] }, say: "Ancient Indian History, 4 hours." },
            { do: "tap", at: "study.rows", patch: { "study.rows": [{ subjectId: "demo-ancient", hours: "4" }, { subjectId: "demo-polity", hours: "2" }] } },
            { do: "save", at: "home.save", result: { "home.study": today(ex.after.todayHours) }, say: "Finish my entry." },
          ],
          hold: 1,
        },
        {
          kind: "ecosystem",
          title: "Recorded once, shown everywhere",
          text: "Home keeps nothing of its own. It reads what you recorded, and so do your goals and habits.",
          source: { title: "Today's entry", icon: "PenSquare", lines: ["Ancient Indian History 4h · Polity 2h"] },
          links,
        },
        {
          kind: "finale",
          title: "You know your way around Home.",
          text: "Check where you stand, take the next step, and record your day.",
          recap: ["Your World: where you are, and one next step.", "Your Today: what's recorded, due and still open.", "Your Growth: real progress, nothing made up."],
        },
      ],
    },
  ];

  const practice: Practice = {
    title: "Your turn: tick a habit, then record your study.",
    text: "Two things you'll do on Home most days. Nothing is saved to your account.",
    initial: { ...initial, "home.zone": "today" },
    steps: [
      {
        id: "habit",
        at: "home.habit",
        input: "toggle",
        title: "Tick today's habit",
        text: "You read the newspaper today. Tap the switch to tick it off.",
        set: { "home.zone": "today" },
        check: (v) => (v["home.habit"] ? null : "Tap the switch beside “Read the newspaper”."),
      },
      {
        id: "study",
        at: "study.rows",
        input: "study",
        title: "Now record what you studied",
        text: "Daily Capture opens over Home. Choose a subject and the hours.",
        set: { "home.zone": "capture", "home.capturing": true },
        example: { label: "Polity, 2 hours", value: [{ subjectId: "demo-polity", hours: "2" }] },
        check: studyCheck,
      },
      { id: "finish", at: "home.save", input: "press", title: "Finish my entry", text: "Press it to finish. In practice, nothing is saved." },
    ],
    result: (v) => {
      const blocks = keptRows(v["study.rows"]);
      return {
        title: "You know your way around Home.",
        text: "Home read your practice entry straight away, without copying it anywhere.",
        links: homeOutcomes(w, blocks),
      };
    },
  };

  return { chapters, initial, practice };
}

/* ── Daily Journal ────────────────────────────────────────────── */

export function journal(w: DemoWorld): Definition {
  // The same example day as Daily Capture, so its outcomes are worked out for the entry it shows.
  const links = studyOutcomes(w, { revisionPass: false });
  const initial: DemoValues = {
    "journal.date": w.today,
    "study.rows": [],
    "topics.subject": "",
    "topics.search": "",
    "topics.chips": [],
    "topics.schedule": true,
    "journal.highlight": "",
    "journal.reflection": "",
  };
  return {
    initial,
    chapters: [
      {
        id: "entry",
        label: "A day",
        scenes: [
          {
            kind: "visual",
            title: "Every day becomes an entry",
            text: "Each day you record is kept as one entry: what you studied, and how it went.",
            seconds: 3.5,
            visual: {
              type: "rhythm",
              habit: "Days recorded",
              streak: `${w.journal.filter((j) => j.date > addDays(w.today, -7)).length} of the last 7 days recorded`,
              days: Array.from({ length: 7 }, (_, i) => {
                const d = addDays(w.today, i - 6);
                const has = w.journal.some((j) => j.date === d);
                return { label: weekdayShort(d), mark: d === w.today ? "today" : has ? "kept" : "future" };
              }),
            },
          },
          {
            kind: "form",
            title: "Hours, topics and a line",
            text: "Study by subject, the topics you finished, and one line about the day.",
            tags: ["Required", "Optional"],
            camera: "focus",
            actions: [
              { do: "point", at: "journal.date", say: "The day." },
              { do: "tap", at: "study.rows", patch: { "study.rows": [{ subjectId: "demo-ancient", hours: "4" }] }, say: "Ancient Indian History, 4 hours." },
              { do: "tap", at: "study.rows", patch: { "study.rows": [{ subjectId: "demo-ancient", hours: "4" }, { subjectId: "demo-polity", hours: "2" }] }, say: "Polity, 2." },
              { do: "pick", at: "topics.subject", value: "demo-ancient" },
              { do: "type", at: "topics.search", text: "The Mauryan Empire" },
              { do: "tap", at: "topics.chips", patch: { "topics.chips": ["The Mauryan Empire"], "topics.search": "" } },
              { do: "type", at: "journal.highlight", text: "Finished the Mauryas, Ashoka's edicts included" },
            ],
            hold: 1.2,
          },
          {
            kind: "form",
            title: "Save the day",
            text: "Saving updates everything that reads your study. Here, nothing is written.",
            tags: ["Simulated"],
            actions: [{ do: "save", at: "journal.save", say: "Save entry." }],
            hold: 1,
            pause: true,
          },
        ],
      },
      {
        id: "connected",
        label: "Connected",
        scenes: [
          {
            kind: "ecosystem",
            title: "Where the day goes",
            text: "A day's hours and a finished topic reach these the moment you save.",
            source: { title: "Journal day", icon: "NotebookPen", lines: ["Ancient Indian History 4h · Polity 2h", "The Mauryan Empire finished"] },
            links,
          },
          {
            kind: "finale",
            title: "You know how the journal works.",
            text: "Record today in Daily Capture, and open any past day here to fix it.",
            recap: ["Each day is one entry.", "Hours and finished topics update your syllabus and goals.", "Any day can be opened and edited."],
          },
        ],
      },
    ],
    practice: {
      title: "Your turn: record a day.",
      text: "Enter what you studied, add a line if you like, then save. Nothing is saved to your account.",
      initial,
      steps: [
        { id: "study", at: "study.rows", input: "study", title: "What did you study?", text: "Choose a subject, then the hours.", example: { label: "Economy, 3 hours", value: [{ subjectId: "demo-economy", hours: "3" }] }, check: studyCheck },
        { id: "line", at: "journal.highlight", input: "text", optional: true, title: "One line about the day", text: "Optional. A few words you'll be glad to read later.", example: { label: "Use an example", value: "Inflation finally makes sense" } },
        { id: "save", at: "journal.save", input: "press", title: "Save entry", text: "Press it to save. In practice, nothing is." },
      ],
      result: (v) => {
        const blocks = keptRows(v["study.rows"]);
        return {
          title: "Your day is in the journal.",
          text: `${h1(blocks.reduce((n, b) => n + b.hours, 0))} recorded once. Your goals and habits read it from here.`,
          links: studyOutcomes(w, { revisionPass: false, blocks, topicId: null }),
        };
      },
    },
  };
}

/* ── Short Term Goals (Project ASCEND) ────────────────────────── */

export function goals(w: DemoWorld): Definition {
  const read = readGoal(w, GOAL_INTENT);
  const understood = read.result.understood.map((u) => `${u.label} ✓`);
  const ex = ascendExample(w);
  const end = formatDate(goalWindow(read.goal, w.today).end);
  const from = (label: string) => (GOAL_INTENT.toLowerCase().includes(label.toLowerCase()) ? label : undefined);

  const initial: DemoValues = {
    "goal.studio": false,
    "goal.saved": false,
    "goal.start": "",
    "goal.intent": "",
    "goal.understood": [],
    "goal.understood.any": false,
    "goal.target": "",
    "goal.targetLabel": read.targetLabel,
    "goal.unit": read.unit,
    "goal.period": "",
    "goal.tracking": "",
    "goal.preview": "",
    "goal.focus": "Nothing in focus yet",
    "goal.progress": 0,
    "goal.own": ex.own.start,
    "goal.reached": `${ex.own.start} of ${ex.own.target} ${ex.own.unit}`,
    "goal.complete": "",
    "goal.achievements": [],
    "goal.shared": "",
  };

  const chapters: Chapter[] = [
    {
      id: "decide",
      label: "Decide",
      scenes: [
        {
          kind: "visual",
          title: "One sentence is enough",
          text: "Write your goal the way you'd say it. DoOrDie reads what, how much and by when.",
          seconds: 5,
          visual: {
            type: "structure",
            icon: "Target",
            sentence: GOAL_INTENT,
            slots: [
              ...read.result.understood.map((u) => ({ key: u.key === "activity" ? "What" : u.key === "amount" ? "How much" : u.key === "period" ? "When" : u.key === "subject" ? "Subject" : "Deadline", value: u.label, from: from(u.label) })),
              { key: "Progress", value: read.automatic ? "Updates automatically" : "You update it" },
            ],
            result: read.reading,
          },
        },
        {
          kind: "form",
          title: "Here's how we'll track it",
          text: "Check the target and the time period. Change anything that isn't right.",
          tags: ["Required", "Automatic"],
          camera: "focus",
          actions: [
            { do: "pick", at: "goal.start", value: "new", say: "New goal." },
            { do: "set", patch: { "goal.studio": true } },
            { do: "type", at: "goal.intent", text: GOAL_INTENT, say: "In your own words." },
            { do: "set", patch: { "goal.understood": understood, "goal.understood.any": true, "goal.target": String(read.plan.target), "goal.period": read.plan.period ?? "", "goal.tracking": read.tracking, "goal.preview": read.reading } },
            { do: "point", at: "goal.target", say: `${read.plan.target} ${read.unit}, ${read.period.toLowerCase()}.` },
            { do: "point", at: "goal.preview", say: "Already counting this week's hours." },
          ],
          hold: 1.4,
          pause: true,
        },
      ],
    },
    {
      id: "begin",
      label: "Begin",
      scenes: [
        {
          kind: "form",
          title: "Finish, and it's yours",
          text: "Finish & create goal saves it, and puts it in focus at the top of your goals.",
          tags: ["Simulated"],
          camera: "focus",
          actions: [
            { do: "save", at: "goals.save", result: { "goal.saved": true, "goal.focus": ex.focus, "goal.progress": ex.autoPct }, say: "Finish & create goal." },
            { do: "point", at: "goal.focus", say: "Your focus right now." },
          ],
          hold: 1.2,
        },
        {
          kind: "form",
          title: "It moves by itself, or in two taps",
          text: `Study hours you record move it until ${end}. A goal you track yourself takes a new total.`,
          tags: ["Automatic", "Your choice"],
          camera: "focus",
          actions: [
            { do: "point", at: "goal.progress", say: "Hours you record move this one." },
            { do: "tap", at: "goal.own", patch: { "goal.own": String(Number(ex.own.start) + 1) }, say: "Plus adds to a goal you track yourself…" },
            { do: "tap", at: "goal.own", patch: { "goal.own": String(ex.own.target), "goal.reached": ex.own.reached }, say: "…and the target is reached." },
          ],
          hold: 1.2,
          pause: true,
        },
      ],
    },
    {
      id: "achieve",
      label: "Achieve",
      scenes: [
        {
          kind: "form",
          title: "You decide when it's done",
          text: "Reaching a target never closes a goal for you. Mark it complete when it's done.",
          tags: ["Your choice"],
          camera: "focus",
          actions: [
            { do: "pick", at: "goal.complete", value: "done", say: "Mark complete." },
            { do: "set", patch: { "goal.achievements": [`${ex.own.title} ✓`] } },
            { do: "point", at: "goal.achievements", say: "It joins your achievements." },
          ],
          hold: 1.2,
          pause: true,
        },
        {
          kind: "ecosystem",
          title: "One record, every goal it serves",
          text: "Hours you record once move this goal. Nothing is copied, and a goal never creates a habit.",
          source: { title: GOAL_INTENT, icon: "Target", lines: ["Updates from Daily Journal", `${read.plan.target} ${read.unit} by ${end}`] },
          links: goalsOutcomes(w, read),
        },
        {
          kind: "finale",
          title: "You've seen how a goal works.",
          text: "Say it in one sentence, check it, finish. Your records do the rest.",
          recap: ["Say what you want to achieve, with a number and a time.", "Records move it, or you update it in two taps.", "You mark it complete. It's never closed for you."],
        },
      ],
    },
  ];

  const practice: Practice = {
    title: "Your turn: set a practice goal.",
    text: "Type any goal you like. DoOrDie reads it exactly as the real Goal Studio does. Nothing is saved.",
    initial: { ...initial, "goal.studio": true },
    steps: [
      {
        id: "intent",
        at: "goal.intent",
        input: "text",
        title: "What would you like to achieve?",
        text: "Write it the way you'd say it, with a number and a time.",
        example: { label: GOAL_INTENT, value: GOAL_INTENT },
        check: (v) => {
          const t = text(v["goal.intent"]).trim();
          if (!t) return "Write your goal in a few words, like “Study 40 hours this week”.";
          return readGoal(w, t).problem;
        },
        effect: (v) => {
          const r = readGoal(w, text(v["goal.intent"]).trim());
          return {
            "goal.understood": r.result.understood.map((u) => `${u.label} ✓`),
            "goal.understood.any": true,
            "goal.target": r.plan.target,
            "goal.targetLabel": r.targetLabel,
            "goal.unit": r.unit,
            "goal.period": r.plan.period && r.plan.period !== "keep" ? r.plan.period : "none",
            "goal.tracking": r.tracking,
            "goal.preview": r.reading,
          };
        },
      },
      {
        id: "period",
        at: "goal.period",
        input: "select",
        optional: true,
        title: "Check the time period",
        text: "DoOrDie picked this from your words. Change it if you like.",
        effect: (v) => {
          const r = readGoal(w, text(v["goal.intent"]).trim(), (text(v["goal.period"]) || undefined) as PeriodChoice | undefined);
          return { "goal.preview": r.reading, "goal.tracking": r.tracking };
        },
      },
      { id: "finish", at: "goals.save", input: "press", title: "Finish & create goal", text: "Press it when you're happy. In practice, nothing is saved." },
    ],
    result: (v) => {
      const sentence = text(v["goal.intent"]).trim();
      const r = readGoal(w, sentence, (text(v["goal.period"]) || undefined) as PeriodChoice | undefined);
      return {
        title: "You've created your first practice goal.",
        text: r.reading,
        links: goalsOutcomes(w, r),
        visual: {
          type: "structure",
          icon: "Target",
          sentence,
          slots: [
            ...r.result.understood.map((u) => ({ key: u.key === "activity" ? "What" : u.key === "amount" ? "How much" : u.key === "period" ? "When" : u.key === "subject" ? "Subject" : "Deadline", value: u.label, from: sentence.toLowerCase().includes(u.label.toLowerCase()) ? u.label : undefined })),
            { key: "Progress", value: r.automatic ? "Updates automatically" : "You update it" },
          ],
          result: r.reading,
        },
      };
    },
  };

  return { chapters, initial, practice };
}

/* ── My Habits (Project RHYTHM) ───────────────────────────────── */

export function habits(w: DemoWorld): Definition {
  const read = readHabit(w, HABIT_INTENT);
  const r = read.plan;
  const understood = recognizedChips(w, HABIT_INTENT);
  const ex = rhythmExample(w);

  const initial: DemoValues = {
    "habit.studio": false,
    "habit.saved": false,
    "habit.start": "",
    "habit.intent": "",
    "habit.understood": [],
    "habit.what": "",
    "habit.when": "",
    "habit.schedule": "daily",
    "habit.tracking": "",
    "habit.manual": false,
    "habit.preview": "",
    "habit.today": "",
    "habit.check": false,
    "habit.auto": "",
  };

  const chapters: Chapter[] = [
    {
      id: "begin",
      label: "Begin",
      scenes: [
        {
          kind: "visual",
          title: "Say what you'd like to do",
          text: "One sentence. DoOrDie works out what it is, how often, and how it's checked.",
          seconds: 5,
          visual: {
            type: "structure",
            icon: "ListChecks",
            sentence: HABIT_INTENT,
            slots: [
              { key: "Your habit", value: read.what.replace(/\.$/, ""), from: "Study for 6 hours" },
              { key: "When", value: read.when.replace(/\.$/, ""), from: "every day" },
              { key: "Progress", value: read.progress.replace(/\.$/, "") },
            ],
            result: read.preview,
          },
        },
        {
          kind: "form",
          title: "Checked for you, where it can be",
          text: "This habit reads the hours you record, so there's nothing to tick.",
          tags: ["Automatic", "Optional"],
          camera: "focus",
          actions: [
            { do: "pick", at: "habit.start", value: "new", say: "New habit." },
            { do: "set", patch: { "habit.studio": true } },
            { do: "type", at: "habit.intent", text: HABIT_INTENT, say: "In your own words." },
            { do: "set", patch: { "habit.understood": understood, "habit.what": read.what, "habit.when": read.when, "habit.schedule": r.scheduleKind ?? "daily", "habit.tracking": read.tracking, "habit.preview": read.preview } },
            { do: "point", at: "habit.tracking", say: "How a day completes." },
            { do: "tap", at: "habit.manual", patch: { "habit.manual": true }, say: "Optional: mark it done yourself too." },
          ],
          hold: 1.3,
        },
        {
          kind: "form",
          title: "Finish, and it joins your rhythm",
          text: "Finish & build habit saves it. Building a habit never ticks it off for today.",
          tags: ["Simulated"],
          camera: "focus",
          actions: [
            { do: "save", at: "habit.save", result: { "habit.saved": true, "habit.today": ex.before, "habit.auto": ex.built }, say: "Finish & build habit." },
            { do: "point", at: "habit.today", say: "There it is, in Today's Rhythm." },
          ],
          hold: 1.2,
          pause: true,
        },
      ],
    },
    {
      id: "repeat",
      label: "Repeat",
      scenes: [
        {
          kind: "form",
          title: "One tap for the habits you keep yourself",
          text: `${ex.news} has no record to read, so it has a check. Tap it once it's done.`,
          tags: ["Your choice"],
          camera: "focus",
          actions: [
            { do: "tap", at: "habit.check", patch: { "habit.check": true, "habit.today": ex.after }, say: `${ex.news}: done.` },
            { do: "set", patch: { "habit.auto": ex.builtDone } },
            { do: "point", at: "habit.auto", say: "The automatic one fills in from your hours." },
          ],
          hold: 1.3,
        },
        {
          kind: "visual",
          title: "Your rhythm, as it really is",
          text: "Rest days and pauses never count against you. A missed day is just one day.",
          seconds: 4.5,
          visual: { type: "rhythm", habit: ex.news, days: ex.days, streak: ex.streak },
        },
      ],
    },
    {
      id: "continue",
      label: "Continue",
      scenes: [
        {
          kind: "ecosystem",
          title: "Recorded once, checked for you",
          text: "Hours you record complete this habit and move your study goals. A tick never adds hours.",
          source: { title: HABIT_INTENT, icon: "ListChecks", lines: ["Updates from Daily Journal", "At least 6 hours · every day"] },
          links: habitsOutcomes(w, read),
        },
        {
          kind: "finale",
          title: "Now you know how habits work.",
          text: "Say it in a sentence. Let your records tick it, or tick it yourself.",
          recap: ["Say what you'd like to do, and how often.", "Records tick the automatic ones; you tick the rest.", "Rest days and pauses never break your rhythm."],
        },
      ],
    },
  ];

  const practice: Practice = {
    title: "Your turn: build a practice habit.",
    text: "Type any habit you like. DoOrDie reads it as the real Habit Studio does. Nothing is saved.",
    initial: { ...initial, "habit.studio": true },
    steps: [
      {
        id: "intent",
        at: "habit.intent",
        input: "text",
        title: "What would you like to do consistently?",
        text: "Say it simply, like you'd tell a friend.",
        example: { label: "Read the newspaper every day", value: "Read the newspaper every day" },
        check: (v) => {
          const t = text(v["habit.intent"]).trim();
          if (!t) return "Write a habit in a few words, like “Read the newspaper every day”.";
          return readHabit(w, t).problem;
        },
        effect: (v) => {
          const t = text(v["habit.intent"]).trim();
          const h = readHabit(w, t);
          return { "habit.understood": recognizedChips(w, t), "habit.what": h.what, "habit.when": h.when, "habit.schedule": h.plan.scheduleKind ?? "daily", "habit.tracking": h.tracking, "habit.preview": h.preview };
        },
      },
      {
        id: "often",
        at: "habit.schedule",
        input: "segmented",
        optional: true,
        title: "How often?",
        text: "DoOrDie picked this from your words. Change it if you like.",
        effect: (v) => {
          const h = readHabit(w, text(v["habit.intent"]).trim(), (text(v["habit.schedule"]) || "daily") as HabitPlan["scheduleKind"]);
          return { "habit.when": h.when, "habit.preview": h.preview };
        },
      },
      { id: "finish", at: "habit.save", input: "press", title: "Finish & build habit", text: "Press it when you're happy. In practice, nothing is saved." },
    ],
    result: (v) => {
      const h = readHabit(w, text(v["habit.intent"]).trim(), (text(v["habit.schedule"]) || "daily") as HabitPlan["scheduleKind"]);
      return {
        title: "You've built your first practice habit.",
        text: `${h.what} ${h.when} ${h.automatic ? "It ticks itself from your records." : "You tick it on the days you do it."}`,
        links: habitsOutcomes(w, h),
        visual: { type: "rhythm", habit: h.plan.name || "Your habit", days: ex.days.map((d, i) => (i === ex.days.length - 1 ? { ...d, mark: "today" as const } : { ...d, mark: "future" as const })), streak: "Day one starts today" },
      };
    },
  };

  return { chapters, initial, practice };
}

/** The "✓ Polity" strip under the Habit Studio's input: the INTENT Engine's own understood parts. */
function recognizedChips(w: DemoWorld, sentence: string): string[] {
  const r = recognizeIntent(sentence, { entity: "habit", today: w.today, subjects: w.subjects.map((s) => ({ id: s.id, name: s.name })), dailyHourTarget: 6 });
  return r.understood.map((u) => `${u.label} ✓`);
}

/* ── Roadmap (Project HORIZON) ────────────────────────────────── */

const LEVEL_LABEL: Record<string, string> = { week: "The next 7 days", month: "A month", year: "A year" };

export function roadmap(w: DemoWorld, prefs: DemoPrefs): Definition {
  // A made-up week, in the lesson's own sandbox: nothing here reaches the real Roadmap.
  const start = weekStartOf(w.today, prefs.weekStart);
  const span = formatSpan(start, addDays(start, 6));
  const name = "Finish five chapters of Modern History";
  const steps: PathStep[] = [
    { label: "Read chapter 1", kind: "activity", done: true },
    { label: "Make revision notes", kind: "activity" },
    { label: "Read chapter 2", kind: "activity" },
    { label: "Chapter test", kind: "milestone" },
    { label: name, kind: "objective" },
  ];

  const initial: DemoValues = {
    "plan.studio": false,
    "plan.done": false,
    "roadmap.journey": "Nothing planned yet: this week, this month and this year are open.",
    "roadmap.start": "",
    "plan.level": "",
    "plan.window": "",
    "plan.title": "",
    "plan.activities": [],
    "plan.status": "Not saved yet",
    "plan.saved": "No plans yet",
    "plan.progress": 0,
    "plan.review": "",
  };

  const chapters: Chapter[] = [
    {
      id: "why",
      label: "Direction",
      scenes: [
        {
          kind: "visual",
          title: "Big ambitions become small steps",
          text: "A plan is a period, an aim, and the work you'll actually do, one step at a time.",
          seconds: 5.5,
          visual: { type: "direction", ambition: name, horizon: `This week · ${span}`, steps },
        },
      ],
    },
    {
      id: "plan",
      label: "Plan",
      scenes: [
        {
          kind: "form",
          title: "Choose how far ahead",
          text: "Start with the next 7 days. A month or a year can come later.",
          tags: ["Required"],
          camera: "focus",
          actions: [
            { do: "pick", at: "roadmap.start", value: "first", say: "Create my first plan." },
            { do: "set", patch: { "plan.studio": true } },
            { do: "pick", at: "plan.level", value: "week", say: "The next 7 days." },
            { do: "set", patch: { "plan.window": `This week · ${span}` } },
            { do: "point", at: "plan.window", say: "Exactly which week." },
          ],
          hold: 1.1,
        },
        {
          kind: "form",
          title: "Say what you'd like to achieve",
          text: "In your own words. A name is optional; without one, the plan is called by its dates.",
          tags: ["Optional"],
          camera: "focus",
          actions: [{ do: "type", at: "plan.title", text: name }],
          hold: 1,
        },
        {
          kind: "form",
          title: "Add the work you'll do",
          text: "Type an activity, then the next. Dates and priorities can wait.",
          tags: ["Optional"],
          camera: "focus",
          actions: [
            { do: "tap", at: "plan.activities", patch: { "plan.activities": ["Read chapter 1"] }, say: "Read chapter 1." },
            { do: "tap", at: "plan.activities", patch: { "plan.activities": ["Read chapter 1", "Make revision notes"] }, say: "Make revision notes." },
            { do: "point", at: "plan.status", say: "Nothing is saved yet." },
          ],
          hold: 1.1,
        },
        {
          kind: "form",
          title: "Finish planning",
          text: "Finish saves the plan and tells you where it's kept.",
          tags: ["Simulated"],
          camera: "focus",
          actions: [
            { do: "save", at: "roadmap.finish", result: { "plan.done": true, "plan.status": "Saved on this device, then Synced", "plan.saved": `This week · ${name}` }, say: "Finish planning." },
            { do: "point", at: "plan.saved", say: "There it is, in My plans." },
          ],
          hold: 1.2,
          pause: true,
        },
      ],
    },
    {
      id: "work",
      label: "Work",
      scenes: [
        {
          kind: "form",
          title: "Tick it off as you go",
          text: "Progress counts only the work you've ticked off. Never a guess.",
          tags: ["Your choice"],
          camera: "focus",
          actions: [
            { do: "tap", at: "plan.activities", patch: { "plan.activities": ["Read chapter 1 ✓", "Make revision notes"] }, say: "Done." },
            { do: "set", patch: { "plan.progress": 50 } },
            { do: "point", at: "plan.progress", say: "1 of 2 done." },
          ],
          hold: 1.1,
        },
        {
          kind: "form",
          title: "Look back at the week",
          text: "See what you planned and what you completed, side by side. Three short questions, all optional.",
          tags: ["Optional"],
          camera: "focus",
          actions: [
            { do: "pick", at: "plan.review", value: "planned", say: "What you planned." },
            { do: "pick", at: "plan.review", value: "completed", say: "What you completed." },
            { do: "pick", at: "plan.review", value: "finish", say: "Finish review." },
          ],
          hold: 1.1,
          pause: true,
        },
        {
          kind: "ecosystem",
          title: "From plan to daily targets",
          text: "This week's open work appears in Daily Capture as targets. Ticking one there completes it here.",
          source: { title: "This week's plan", icon: "Route", lines: [name, "Read chapter 1 · Make revision notes"] },
          links: weeklyTargetOutcomes(w),
        },
        {
          kind: "finale",
          title: "Your first plan is mapped.",
          text: "Choose a period, add the work, finish. Then tick it off and look back.",
          recap: ["Only the period is required.", "Progress counts only what you tick off.", "Plans can change as you do."],
        },
      ],
    },
  ];

  const practice: Practice = {
    title: "Your turn: plan your week.",
    text: "Choose a period, name it if you like, and add the work. Nothing is saved to your account.",
    initial: { ...initial, "plan.studio": true },
    steps: [
      {
        id: "level",
        at: "plan.level",
        input: "segmented",
        title: "How far ahead would you like to plan?",
        text: "The next 7 days is a good first plan.",
        check: chosen("plan.level", "Choose how far ahead you'd like to plan."),
        effect: (v) => ({ "plan.window": text(v["plan.level"]) === "week" ? `This week · ${span}` : `${LEVEL_LABEL[text(v["plan.level"])] ?? ""}, from this ${text(v["plan.level"]) === "year" ? "month" : "week"}` }),
      },
      { id: "title", at: "plan.title", input: "text", optional: true, title: "What would you like to achieve?", text: "Optional. In your own words.", example: { label: "Use an example", value: "Revise all of Polity" } },
      {
        id: "work",
        at: "plan.activities",
        input: "chips",
        title: "Add the work you'll do",
        text: "Type an activity and press Add, or tap a suggestion. One is enough.",
        choices: ["Read chapter 1", "Make revision notes", "Take a chapter test"],
        check: (v) => (list(v["plan.activities"]).length ? null : "Add one piece of work, like “Read chapter 1”."),
      },
      { id: "finish", at: "roadmap.finish", input: "press", title: "Finish planning", text: "Press it to finish. In practice, nothing is saved." },
    ],
    result: (v) => {
      const title = text(v["plan.title"]).trim();
      const acts = list(v["plan.activities"]).map((a) => a.replace(/\s*✓$/, ""));
      const level = text(v["plan.level"]) || "week";
      return {
        title: "Your first plan is mapped.",
        text: `${acts.length} ${acts.length === 1 ? "activity" : "activities"} for ${(LEVEL_LABEL[level] ?? "this week").toLowerCase()}. Progress starts at 0%, and counts only what you tick off.`,
        visual: { type: "direction", ambition: title || (level === "week" ? `This week · ${span}` : LEVEL_LABEL[level]), horizon: level === "week" ? `This week · ${span}` : LEVEL_LABEL[level], steps: [...acts.map((a) => ({ label: a, kind: "activity" as const })), ...(title ? [{ label: title, kind: "objective" as const }] : [])] },
        links: [
          { module: "Roadmap", icon: "Route", kind: "automatic", after: `${title || "Your plan"} · 0 of ${acts.length} done`, detail: "Progress counts only the work you tick off." },
          ...(level === "week"
            ? [{ module: "Daily Capture", icon: "PenSquare", kind: "automatic" as const, after: "Its open work appears as this week's targets", detail: "Tick one while you record your day, and it's completed in the plan." }]
            : []),
          { module: "Performance Review", icon: "CalendarCheck", kind: "derived", after: "The period's completed work is counted", detail: "A review gathers the plan's completed work among its figures." },
        ],
      };
    },
  };

  return { chapters, initial, practice };
}

/* ── My Health ────────────────────────────────────────────────── */

export function life(w: DemoWorld, prefs: DemoPrefs): Definition {
  const week = waterWeek(w);
  const initial: DemoValues = { "life.bedtime": "", "life.wake": "", "life.quality": 0, "life.exercise": "", "life.water": "" };
  return {
    initial,
    chapters: [
      {
        id: "log",
        label: "Log",
        scenes: [
          {
            kind: "form",
            title: "Log only what you know",
            text: "Sleep in two taps, then any readings you have. Leave the rest blank.",
            tags: ["Optional"],
            camera: "focus",
            actions: [
              { do: "tap", at: "life.bedtime", patch: { "life.bedtime": "23:30" }, say: `Bed at ${clock(prefs, "23:30")}.` },
              { do: "tap", at: "life.wake", patch: { "life.wake": "06:45" }, say: `Up at ${clock(prefs, "06:45")}.` },
              { do: "type", at: "life.water", text: "2.5", say: "Two and a half litres." },
              { do: "point", at: "life.exercise", say: "No exercise today? Leave it blank." },
            ],
            hold: 1.2,
            pause: true,
          },
          {
            kind: "visual",
            title: "Blank stays blank",
            text: "A day you didn't record stays empty, never zero, so your averages stay honest.",
            seconds: 4,
            visual: { type: "trend", label: "Water", unit: "L", values: week.values, days: week.days, average: week.average },
          },
        ],
      },
      {
        id: "connected",
        label: "Connected",
        scenes: [
          {
            kind: "ecosystem",
            title: "Into your trends",
            text: "Your readings feed My Health and any habit that counts them.",
            source: { title: "Today's readings", icon: "HeartPulse", lines: [`Slept ${clock(prefs, "23:30")}–${clock(prefs, "06:45")}`, "Water 2.5 L"] },
            links: lifeOutcomes(w),
          },
          {
            kind: "finale",
            title: "Now you know how My Health works.",
            text: "Record what you have. Blank is never zero.",
            recap: ["Record only what you track.", "A blank box is never counted as zero.", "Habits that count sleep or water read these readings."],
          },
        ],
      },
    ],
    practice: {
      title: "Your turn: log today.",
      text: "Fill in only what you know. Leave anything blank. Nothing is saved to your account.",
      initial,
      steps: [
        { id: "bed", at: "life.bedtime", input: "time", optional: true, title: "When did you go to bed?", text: "Optional. Skip it if you don't track sleep." },
        { id: "wake", at: "life.wake", input: "time", optional: true, title: "When did you wake up?", text: "Optional too." },
        { id: "water", at: "life.water", input: "number", optional: true, min: 0, max: 10, title: "Water, if you counted it", text: "In litres, like 2.5. Leave it blank if you didn't count.", check: numberBetween("life.water", 0, 10, "Enter litres, like 2.5, or leave it blank.") },
        { id: "save", at: "life.save", input: "press", title: "Save", text: "Press it to save. In practice, nothing is." },
      ],
      result: (v) => {
        const filledIn = ["life.bedtime", "life.wake", "life.water"].filter((k) => text(v[k]).trim()).length;
        return {
          title: "Now you know how My Health works.",
          text: filledIn ? `${filledIn} ${filledIn === 1 ? "reading" : "readings"} recorded. Everything you left blank stays unrecorded, not zero.` : "Nothing recorded, and that's fine: blank days stay blank, never zero.",
          links: lifeOutcomes(w),
        };
      },
    },
  };
}

/* ── Sleep ────────────────────────────────────────────────────── */

export function sleep(w: DemoWorld, prefs: DemoPrefs): Definition {
  const night = nightExample(w, "23:30", "06:45", 6.75);
  const initial: DemoValues = { "sleep.bedtime": "", "sleep.wake": "", "sleep.duration": "Set both times to see your time in bed.", "sleep.asleep": "" };
  return {
    initial,
    chapters: [
      {
        id: "night",
        label: "Your night",
        scenes: [
          {
            kind: "visual",
            title: "From night to morning",
            text: "Bedtime and wake-up give your time in bed, even across midnight.",
            seconds: 4.5,
            visual: { type: "night", bedtime: clock(prefs, "23:30"), wake: clock(prefs, "06:45"), inBed: night.inBed, asleep: night.asleep },
          },
          {
            kind: "form",
            title: "Two taps for the night",
            text: "Bedtime last night, wake-up this morning. Correct the time asleep if you were awake for a while.",
            tags: ["Required", "Optional"],
            camera: "focus",
            actions: [
              { do: "tap", at: "sleep.bedtime", patch: { "sleep.bedtime": "23:30" }, say: `Went to bed ${clock(prefs, "23:30")}.` },
              { do: "tap", at: "sleep.wake", patch: { "sleep.wake": "06:45" }, say: `Woke up ${clock(prefs, "06:45")}.` },
              { do: "set", patch: { "sleep.duration": night.inBed } },
              { do: "type", at: "sleep.asleep", text: "6.75", say: "Awake for a while? Correct it." },
            ],
            hold: 1.2,
            pause: true,
          },
        ],
      },
      {
        id: "connected",
        label: "Connected",
        scenes: [
          {
            kind: "ecosystem",
            title: "Onto your sleep timeline",
            text: "The night joins your sleep history, and its times show on that day's journal entry.",
            source: { title: "Last night", icon: "Moon", lines: [`${clock(prefs, "23:30")} → ${clock(prefs, "06:45")}`, night.asleep ?? night.inBed] },
            links: lifeOutcomes(w),
          },
          {
            kind: "finale",
            title: "Now you know how to record sleep.",
            text: "Two times, and the rest is worked out.",
            recap: ["Bedtime and wake-up, in two taps.", "Correct the time asleep if you need to.", "Sleep habits and My Health read it."],
          },
        ],
      },
    ],
    practice: {
      title: "Your turn: record last night.",
      text: "Two times are enough. Nothing is saved to your account.",
      initial,
      steps: [
        { id: "bed", at: "sleep.bedtime", input: "time", title: "When did you go to bed?", text: "Last night's bedtime.", example: { label: clock(prefs, "23:00"), value: "23:00" }, check: filled("sleep.bedtime", "Choose when you went to bed.") },
        {
          id: "wake",
          at: "sleep.wake",
          input: "time",
          title: "When did you wake up?",
          text: "This morning's wake-up.",
          example: { label: clock(prefs, "06:30"), value: "06:30" },
          check: filled("sleep.wake", "Choose when you woke up."),
          effect: (v) => ({ "sleep.duration": nightExample(w, text(v["sleep.bedtime"]), text(v["sleep.wake"])).inBed }),
        },
        { id: "asleep", at: "sleep.asleep", input: "number", optional: true, min: 0.5, max: 16, title: "Asleep for less time?", text: "Optional. Enter the hours you actually slept, like 6.5.", check: numberBetween("sleep.asleep", 0.5, 16, "Enter hours, like 6.5, or leave it blank.") },
        { id: "save", at: "sleep.save", input: "press", title: "Save and start my day", text: "Press it to save. In practice, nothing is." },
      ],
      result: (v) => {
        const n = nightExample(w, text(v["sleep.bedtime"]), text(v["sleep.wake"]), num(v["sleep.asleep"]) ?? undefined);
        return {
          title: "Your night is recorded, in practice.",
          text: n.asleep ? `${n.inBed}, ${n.asleep}.` : `${n.inBed}.`,
          links: lifeOutcomes(w),
          visual: { type: "night", bedtime: clock(prefs, text(v["sleep.bedtime"])), wake: clock(prefs, text(v["sleep.wake"])), inBed: n.inBed, asleep: n.asleep },
        };
      },
    },
  };
}

/* ── Personal Diary (Project SOLACE) ──────────────────────────── */

export function diary(): Definition {
  // A made-up entry, in the lesson's own sandbox: no diary of the account is read or shown.
  const initial: DemoValues = {
    "diary.writing": false,
    "diary.done": false,
    "diary.start": "",
    "diary.title": "",
    "diary.body": "",
    "diary.status": "Saves automatically",
    "diary.optional": ["Attach a file", "Add tags", "Need inspiration?"],
    "diary.entries": "No entries yet",
    "diary.reopen": "",
  };
  return {
    initial,
    chapters: [
      {
        id: "write",
        label: "Write",
        scenes: [
          {
            kind: "form",
            title: "Just start writing",
            text: "No title or tags needed. Write whatever is on your mind.",
            tags: ["Optional"],
            camera: "focus",
            actions: [
              { do: "pick", at: "diary.start", value: "new", say: "Write a new entry." },
              { do: "set", patch: { "diary.writing": true } },
              { do: "type", at: "diary.body", text: "The mock went better than I feared. Writing it down helps." },
              { do: "point", at: "diary.optional", say: "All optional." },
            ],
            hold: 1.2,
          },
          {
            kind: "form",
            title: "It saves as you write",
            text: "A moment after you pause, your words are kept. Nothing to remember.",
            tags: ["Automatic"],
            camera: "focus",
            actions: [
              { do: "set", patch: { "diary.status": "Saving…" } },
              { do: "wait", ms: 500 },
              { do: "set", patch: { "diary.status": "Synced" } },
              { do: "point", at: "diary.status", say: "Saved as you go." },
            ],
            hold: 1,
          },
          {
            kind: "form",
            title: "Finish, and find it again",
            text: "Finish takes you back to your entries. Open any of them again, any time.",
            tags: ["Simulated"],
            camera: "focus",
            actions: [
              { do: "save", at: "diary.finish", result: { "diary.done": true, "diary.entries": "Today · The mock went better than I feared." }, say: "Finish." },
              { do: "point", at: "diary.entries", say: "There it is." },
            ],
            hold: 1.2,
            pause: true,
          },
          {
            kind: "ecosystem",
            title: "Yours alone",
            text: "Nothing else in DoOrDie reads your diary: not reviews, the coach, habits or reminders.",
            source: { title: "A diary entry", icon: "BookLock", lines: ["Saved as you write"] },
            links: [
              { module: "Nothing else", icon: "BookLock", kind: "manual", after: "Read by no other part of DoOrDie", detail: "Reviews, the coach, your habits and reminders never read it." },
              { module: "Short Term Goals", icon: "Target", kind: "conditional", condition: "only if you set a goal to count entries", after: "Just the count, never the words", detail: "A diary-entries goal counts how many entries there are, as a number." },
            ],
          },
          {
            kind: "finale",
            title: "Your diary is ready when you are.",
            text: "Open a page, write, finish. It keeps itself, and it's only yours.",
            recap: ["Nothing to set up before writing.", "It saves as you write.", "Nothing else can read it."],
          },
        ],
      },
    ],
    practice: {
      title: "Your turn: write a few words.",
      text: "This practice page is kept only on this screen, and it's gone when you close. Nothing reaches your diary.",
      initial: { ...initial, "diary.writing": true },
      steps: [
        {
          id: "body",
          at: "diary.body",
          input: "textarea",
          title: "Whatever is on your mind",
          text: "A sentence is enough. It saves itself a moment after you pause.",
          check: filled("diary.body", "Write a few words. Anything at all."),
          effect: () => ({ "diary.status": "Saved, in practice" }),
        },
        { id: "finish", at: "diary.finish", input: "press", title: "Finish", text: "Press it when you're done. In practice, the page is set aside, not saved." },
      ],
      result: (v) => ({
        title: "That's all it takes.",
        text: `${text(v["diary.body"]).trim().split(/\s+/).filter(Boolean).length} words, written and set aside. In your real diary, they'd be saved as you wrote them.`,
        links: [
          { module: "Personal Diary", icon: "BookLock", kind: "automatic", after: "Saved as you write, in your real diary", detail: "Your words are kept a moment after you pause, on this device and then your account." },
          { module: "Nothing else", icon: "BookLock", kind: "manual", after: "No other part of DoOrDie reads it", detail: "Reviews, the coach, habits and reminders never read your diary." },
        ],
      }),
    },
  };
}
