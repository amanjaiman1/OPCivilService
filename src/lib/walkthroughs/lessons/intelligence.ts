import type { Chapter, DemoPrefs, DemoValues, Practice } from "../types";
import type { DemoWorld } from "../fixtures";
import {
  EXAMPLE_BLOCKS,
  hoursGoalShift,
  lifeOutcomes,
  studyOutcomes,
  subjectName,
  syllabusTopics,
  weeklyTargetOutcomes,
} from "../outcomes";
import { keptRows, list, studyRows } from "../practice";
import { ECHO_EXAMPLES } from "./echo-data";
import { clock, type Definition } from "./shared";
import { FOCUS_LIMITS } from "../../focus/engine";
import { round } from "../../utils";

/**
 * Focus Mode's default lengths, as its setup offers them. They're written
 * here rather than read from lib/focus/records.ts, which handles the
 * account's saved Focus records and so stays out of the lesson layer (and
 * out of Discover, which reads this layer). tests/lumen.test.ts holds these
 * to DEFAULT_FOCUS_PREFS, so they can't drift.
 */
export const FOCUS_DEFAULTS = { pomodoroMin: 25, shortBreakMin: 5, deepMin: 60, countdownMin: 30 } as const;

/* ════════════════════════════════════════════════════════════════
   PROJECT LUMEN INTELLIGENCE — Daily Capture, Echo and Focus Mode
   The three lessons that set the standard. Each starts from the
   student's need, shows one meaningful example on a picture that
   explains it, and lets the student do it themselves on made-up
   records. Every figure comes from the real rules (outcomes.ts, Echo's
   engine through echo-data.ts, the Focus engine).
   ════════════════════════════════════════════════════════════════ */

const h1 = (n: number) => `${round(n, 1)}h`;

/** "45 min", "1 h 30 min", "2 h": Focus Mode's own way of saying a length (components/focus/presentation.ts). */
export function lengthText(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}

/* ── Daily Capture ────────────────────────────────────────────── */

const CATEGORIES = ["Daily Journal · Study, revision and reflection", "Life · Health, sleep and wellbeing", "Goals · Progress and milestones", "Habits · Daily consistency"];

export function dailyCapture(w: DemoWorld, prefs: DemoPrefs): Definition {
  const hours = hoursGoalShift(w);
  const links = studyOutcomes(w, { revisionPass: false });
  const echo = Boolean(prefs.echo);
  const total = EXAMPLE_BLOCKS.reduce((n, b) => n + b.hours, 0);

  const initial: DemoValues = {
    "capture.section": "overview",
    "capture.echo": echo,
    "echo.words": "",
    "echo.review": "Echo reads your words only when you ask it to.",
    "capture.categories": CATEGORIES,
    "quick.items": ["+30 min study", "+250 ml water", "Sleep", "Mood"],
    "study.rows": [],
    "topics.subject": "",
    "topics.search": "",
    "topics.chips": [],
    "topics.schedule": true,
    "weekly.items": ["Complete the Mauryan Empire", "Read the Mauryan administration chapter", "Unit 2 test"],
    "revision.due": ["Fundamental Rights · due today", "Preamble · overdue"],
    "life.bedtime": "",
    "life.wake": "",
    "life.exercise": "",
    "life.water": "",
    "goals.reading": "1",
    "goals.auto": `${hours.before}% · updates by itself from your hours`,
    "habit.study": "Not yet · fills in from your hours",
    "habit.news": false,
    "capture.review": [],
  };

  const two = [
    { subjectId: "demo-ancient", hours: "4" },
    { subjectId: "demo-polity", hours: "2" },
  ];

  const chapters: Chapter[] = [
    {
      id: "why",
      label: "Your day",
      scenes: [
        {
          kind: "visual",
          title: "One place for your whole day",
          text: "Study, life, goals and habits sit together. Fill only what applies to today.",
          seconds: 4.5,
          visual: { type: "resolve", variant: "tasks", items: ["Daily Journal", "Life", "Goals", "Habits"], center: "Only what you did", caption: "None of them has to be filled." },
        },
        ...(echo
          ? [
              {
                kind: "visual" as const,
                title: "Two ways to record",
                text: "Tell Echo in a sentence, or enter it yourself. Both land in the same day.",
                seconds: 3.5,
                visual: {
                  type: "choose" as const,
                  chosen: 1,
                  cards: [
                    { title: "Tell Echo", line: "Say or type what you did. You check every change first.", icon: "AudioLines" },
                    { title: "Enter it yourself", line: "Open Daily Journal, Life, Goals or Habits.", icon: "PenSquare" },
                  ],
                },
              },
            ]
          : []),
      ],
    },
    {
      id: "study",
      label: "Study",
      scenes: [
        {
          kind: "form",
          title: "Start with what you studied",
          text: "Choose a subject and the hours. That's all a study entry needs.",
          tags: ["Required"],
          camera: "focus",
          set: { "capture.section": "day", "study.rows": [] },
          actions: [
            { do: "tap", at: "study.rows", patch: { "study.rows": [two[0]] }, say: "Ancient Indian History, 4 hours." },
            { do: "tap", at: "study.rows", patch: { "study.rows": two }, say: "Polity, 2 more." },
            { do: "wait", ms: 400 },
          ],
          hold: 1.4,
        },
        {
          kind: "form",
          title: "Finished a topic? Add it",
          text: "It moves forward in your syllabus, and can join your revision queue.",
          tags: ["Optional"],
          camera: "focus",
          set: { "capture.section": "day" },
          actions: [
            { do: "pick", at: "topics.subject", value: "demo-ancient", say: "Choose the subject…" },
            { do: "type", at: "topics.search", text: "The Mauryan Empire", say: "…then find the topic." },
            { do: "tap", at: "topics.chips", patch: { "topics.chips": ["The Mauryan Empire"], "topics.search": "" } },
            { do: "point", at: "topics.schedule", say: "Leave this ticked to revise it later." },
          ],
          hold: 1.2,
          pause: true,
        },
      ],
    },
    {
      id: "finish",
      label: "Finish",
      scenes: [
        {
          kind: "form",
          title: "Review, then finish",
          text: "You see every change first. Finish my entry saves them together.",
          tags: ["Simulated"],
          camera: "fit",
          set: { "capture.section": "review", "capture.review": [`Study · ${h1(total)}`, "Ancient Indian History 4h · Polity & Governance 2h", "Topic finished · The Mauryan Empire"] },
          actions: [
            { do: "point", at: "capture.review", say: "Everything that will be saved." },
            { do: "save", at: "capture.finish", say: "Finish my entry." },
          ],
          hold: 1,
        },
        {
          kind: "ecosystem",
          title: "One entry. Connected progress.",
          text: "That one entry updated these. Each follows the rules the app runs when you save.",
          source: { title: "Today's entry", icon: "PenSquare", lines: ["Ancient Indian History 4h · Polity 2h", "The Mauryan Empire finished"] },
          links,
        },
        {
          kind: "finale",
          title: "You're ready to record your day.",
          text: "Fill only what you did. One save updates the rest.",
          recap: [
            "Your day keeps study, life, goals and habits together.",
            "A study entry needs a subject and hours. The rest is optional.",
            `One save moved “Study 40 hours a week” from ${hours.before}% to ${hours.after}%.`,
          ],
        },
      ],
    },
  ];

  const extras: Chapter[] = [
    {
      id: "revision",
      label: "Revision",
      scenes: [
        {
          kind: "form",
          title: "Mark what you revised",
          text: "Topics due today are listed. Tick the ones you revised, and their next dates move.",
          tags: ["Your choice"],
          camera: "focus",
          set: { "capture.section": "day" },
          actions: [{ do: "tap", at: "revision.due", patch: { "revision.due": ["Fundamental Rights · due today ✓", "Preamble · overdue"] }, say: "Fundamental Rights, revised." }],
          hold: 1.4,
          pause: true,
        },
      ],
    },
    {
      id: "weekly",
      label: "Weekly targets",
      scenes: [
        {
          kind: "form",
          title: "Tick off this week's work",
          text: "Open work from this week's Roadmap plan appears here. Tick what you finished today.",
          tags: ["Your choice"],
          camera: "focus",
          set: { "capture.section": "day" },
          actions: [{ do: "tap", at: "weekly.items", patch: { "weekly.items": ["Complete the Mauryan Empire ✓", "Read the Mauryan administration chapter", "Unit 2 test"] }, say: "Done, and completed in the plan." }],
          hold: 1.4,
          pause: true,
        },
        {
          kind: "ecosystem",
          title: "Ticked once, done in the plan",
          text: "Ticking a weekly target completes it in your Roadmap, linked to the day.",
          source: { title: "Weekly target", icon: "Route", lines: ["Complete the Mauryan Empire ✓"] },
          links: weeklyTargetOutcomes(w),
        },
      ],
    },
    {
      id: "goals",
      label: "Goals",
      scenes: [
        {
          kind: "form",
          title: "Nudge a goal along",
          text: "Goals that count your hours move by themselves. Update the ones you track yourself.",
          tags: ["Automatic", "Your choice"],
          camera: "focus",
          set: { "capture.section": "goals" },
          actions: [
            { do: "point", at: "goals.auto", say: "This one moves by itself." },
            { do: "tap", at: "goals.reading", patch: { "goals.reading": "2" }, say: "A second chapter done." },
          ],
          hold: 1.4,
          pause: true,
        },
      ],
    },
    {
      id: "habits",
      label: "Habits",
      scenes: [
        {
          kind: "form",
          title: "Habits, mostly on their own",
          text: "Habits that read your records tick themselves. One you keep yourself waits for a tap.",
          tags: ["Automatic", "Your choice"],
          camera: "focus",
          set: { "capture.section": "habit" },
          actions: [
            { do: "point", at: "habit.study", say: "Fills in from your study hours." },
            { do: "tap", at: "habit.news", patch: { "habit.news": true }, say: "Read the newspaper: one tap." },
          ],
          hold: 1.4,
          pause: true,
        },
      ],
    },
    {
      id: "life",
      label: "Life",
      scenes: [
        {
          kind: "form",
          title: "Your wellbeing, if you track it",
          text: "Record only the readings you have. A blank box is never counted as zero.",
          tags: ["Optional"],
          camera: "focus",
          set: { "capture.section": "life" },
          actions: [
            { do: "tap", at: "life.bedtime", patch: { "life.bedtime": "23:30" }, say: `Bed at ${clock(prefs, "23:30")}.` },
            { do: "tap", at: "life.wake", patch: { "life.wake": "06:45" }, say: `Up at ${clock(prefs, "06:45")}.` },
            { do: "type", at: "life.water", text: "2.5", say: "Two and a half litres of water." },
          ],
          hold: 1.2,
          pause: true,
        },
        {
          kind: "ecosystem",
          title: "Into your health trends",
          text: "Your readings feed My Health and any habit that counts them.",
          source: { title: "Today's readings", icon: "HeartPulse", lines: [`Slept ${clock(prefs, "23:30")}–${clock(prefs, "06:45")}`, "Water 2.5 L"] },
          links: lifeOutcomes(w),
        },
      ],
    },
  ];

  const topics = syllabusTopics(w);
  const topicChoices = ["The Mauryan Empire", "Parliament", "Inflation", "Monsoon System"].filter((n) => topics.some((t) => t.name === n));

  const practice: Practice = {
    title: "Your turn: record a study session.",
    text: "Choose a subject and the hours, then finish. Nothing is saved to your account.",
    initial: { ...initial, "capture.section": "day" },
    steps: [
      {
        id: "study",
        at: "study.rows",
        input: "study",
        title: "What did you study?",
        text: "Choose a subject, then enter the hours.",
        example: { label: "Polity, 2 hours", value: [{ subjectId: "demo-polity", hours: "2" }] },
        check: (v) => {
          const rows = studyRows(v["study.rows"]);
          const kept = keptRows(v["study.rows"]);
          if (rows.some((r) => r.subjectId && r.hours.trim() !== "" && !(Number(r.hours) > 0))) return "Enter a number of hours greater than zero.";
          if (!kept.length) return rows.some((r) => r.subjectId) ? "Enter the hours, like 2 or 1.5." : "Choose a subject first, then the hours.";
          if (kept.reduce((n, r) => n + r.hours, 0) > 24) return "A day can't hold more than 24 hours.";
          return null;
        },
      },
      {
        id: "topic",
        at: "topics.chips",
        input: "chips",
        optional: true,
        choices: topicChoices,
        title: "Finished a topic?",
        text: "Tap one if you did. You can skip this.",
      },
      {
        id: "review",
        at: "capture.save",
        input: "press",
        title: "Review & finish",
        text: "Press it to see what will be saved.",
        effect: (v) => {
          const kept = keptRows(v["study.rows"]);
          const hours = kept.reduce((n, r) => n + r.hours, 0);
          const topic = list(v["topics.chips"])[0];
          return {
            "capture.section": "review",
            "capture.review": [`Study · ${h1(hours)}`, kept.map((r) => `${subjectName(w, r.subjectId)} ${h1(r.hours)}`).join(" · "), ...(topic ? [`Topic finished · ${topic}`] : [])],
          };
        },
      },
      {
        id: "finish",
        at: "capture.finish",
        input: "press",
        title: "Finish my entry",
        text: "Everything listed is saved together. Here it's practice, so nothing is.",
      },
    ],
    result: (v) => {
      const blocks = keptRows(v["study.rows"]);
      const hours = blocks.reduce((n, r) => n + r.hours, 0);
      const name = list(v["topics.chips"])[0];
      const topicId = name ? (topics.find((t) => t.name === name)?.id ?? null) : null;
      return {
        title: "You're ready to record your day.",
        text: `${h1(hours)} of study, recorded once and connected to your goals and habits.`,
        links: studyOutcomes(w, { revisionPass: false, blocks, topicId }),
      };
    },
  };

  return { chapters, extras, initial, practice };
}

/* ── Echo ─────────────────────────────────────────────────────── */

export function echo(w: DemoWorld, prefs: DemoPrefs): Definition {
  const voice = Boolean(prefs.voice);
  const ex = ECHO_EXAMPLES[0];
  const [study, revision] = ex.changes;
  const add = ex.question.options[0];
  const after = add.values.find((v) => v.label === "After")!.value;
  const before = add.values.find((v) => v.label === "Before")!.value;
  // The weekly hours goal, before and after Echo adds two hours to this morning's 1 h 30 min.
  const morning = w.journal.filter((j) => j.date === w.today).reduce((n, j) => n + j.totalHours, 0);
  const goal = hoursGoalShift(w, [{ subjectId: "demo-polity", hours: morning + 2 }]);
  const goalBefore = hoursGoalShift(w, [{ subjectId: "demo-polity", hours: morning }]).after;

  const chapters: Chapter[] = [
    {
      id: "why",
      label: "Why Echo",
      scenes: [
        {
          kind: "visual",
          title: "You already did the work.",
          text: "Recording it shouldn't feel like more work.",
          seconds: 5,
          visual: { type: "resolve", variant: "tasks", items: ["Open Daily Journal", "Choose Polity", "Type the hours", "Find Parliament", "Mark it revised"], center: ex.text, caption: "Five steps, or one sentence." },
        },
      ],
    },
    {
      id: "tell",
      label: "Tell",
      scenes: [
        {
          kind: "visual",
          title: "Tell Echo, in your own words",
          text: voice ? "Type it, or speak it in English. Echo reads it on this device." : "Type it the way you'd say it, in English, Hindi or Hinglish.",
          seconds: 4.5,
          visual: { type: "echo-tell", sentence: ex.text, voice },
        },
        {
          kind: "visual",
          title: "Echo turns words into changes",
          text: "Each part of your sentence becomes one change you can check.",
          seconds: 5,
          visual: {
            type: "structure",
            icon: "AudioLines",
            sentence: ex.text,
            slots: [
              { key: study.field, value: `${study.record} · 2 h`, from: "studied Polity for two hours" },
              { key: "Revision", value: revision.record ?? "", from: "revised Parliament" },
            ],
            result: "Two changes, ready for you to check",
          },
        },
      ],
    },
    {
      id: "review",
      label: "Review",
      scenes: [
        {
          kind: "visual",
          title: "Echo needs one more detail.",
          text: `You'd already recorded ${before} of Polity today, so Echo asks instead of guessing.`,
          seconds: 4.5,
          visual: { type: "echo-ask", question: ex.question.text, said: study.said, options: ex.question.options.map((o) => o.label), chosen: 0 },
        },
        {
          kind: "visual",
          title: "Check every change",
          text: "Untick anything that's wrong. Nothing is saved before you confirm.",
          seconds: 4,
          visual: {
            type: "echo-review",
            changes: [
              { field: study.field, record: `${study.record} · Today`, before, after, badge: add.badge },
              { field: revision.field, record: "Today", after: revision.record ?? "", badge: revision.badge },
            ],
            footer: "Confirm and save 2 changes",
          },
        },
      ],
    },
    {
      id: "done",
      label: "Done",
      scenes: [
        {
          kind: "ecosystem",
          title: "Confirm once. Done.",
          text: "Each change lands where it belongs, and whatever reads it follows.",
          source: { title: "Two changes", icon: "AudioLines", lines: ["Polity: 2 more hours today", "Parliament revised"] },
          links: [
            { module: "Daily Journal", icon: "NotebookPen", kind: "automatic", before: `Polity ${before}`, after: `Polity ${after}`, detail: "The study time goes to today's journal, exactly as the journal form would save it." },
            { module: "Daily Journal", icon: "Repeat", kind: "automatic", after: "Parliament · revised today", detail: "The revision is kept on today's entry, as a revision session." },
            { module: "Short Term Goals", icon: "Target", kind: "derived", before: `Study 40 hours a week · ${goalBefore}%`, after: `Study 40 hours a week · ${goal.after}%`, detail: "Goals counted in study hours recount themselves from the journal." },
            { module: "My Habits", icon: "ListChecks", kind: "derived", after: "Connected habits read the day", detail: "A habit that fills in from the journal reads the new figures by itself." },
          ],
        },
        {
          kind: "finale",
          title: "Now you know how Echo works.",
          text: "Say what you did, check it, and confirm once.",
          signature: "Tell. Review. Done.",
          recap: ["Say what you did, in your own words.", "Answer if Echo asks, and check every change.", "Nothing is saved until you confirm."],
        },
      ],
    },
  ];

  const practice: Practice = {
    custom: "echo",
    title: "Your turn: tell Echo about your day.",
    text: "Use one of two example sentences. This practice runs here only: Echo isn't opened and nothing is saved.",
    initial: {},
    steps: [],
    result: () => ({
      title: "Tell. Review. Done.",
      text: "That's how Echo records your day: your words, your check, one confirmation.",
      links: [],
    }),
  };

  return { chapters, initial: { "echo.text": "" }, practice };
}

/* ── Focus Mode ───────────────────────────────────────────────── */

/** Focus Mode's four ways to study, as its setup names them (components/focus/presentation.ts MODE_CARDS). */
export const FOCUS_MODE_CARDS = [
  { mode: "pomodoro", title: "Quick focus", tech: "Pomodoro", line: "Study in focused intervals with short breaks.", icon: "Timer" },
  { mode: "deep", title: "Deep concentration", tech: "Deep Work", line: "A longer, uninterrupted study block.", icon: "Target" },
  { mode: "countdown", title: "Set my own time", tech: "Countdown", line: "Choose how long you want to study.", icon: "Clock" },
  { mode: "stopwatch", title: "Study freely", tech: "Stopwatch", line: "Start now and track your study time.", icon: "Play" },
] as const;

/** Each mode's card line, from the default settings, as the setup prints it (modeSetting). */
export function focusModeSetting(mode: (typeof FOCUS_MODE_CARDS)[number]["mode"]): string {
  const p = FOCUS_DEFAULTS;
  if (mode === "pomodoro") return `${lengthText(p.pomodoroMin)} focus · ${lengthText(p.shortBreakMin)} breaks`;
  if (mode === "deep") return lengthText(p.deepMin);
  if (mode === "countdown") return lengthText(p.countdownMin);
  return `Up to ${lengthText(FOCUS_LIMITS.stopwatchMax)}`;
}

export function focus(w: DemoWorld): Definition {
  const minutes = FOCUS_DEFAULTS.pomodoroMin;
  const breakMin = FOCUS_DEFAULTS.shortBreakMin;
  const polityToday = w.journal.filter((j) => j.date === w.today).flatMap((j) => j.blocks).filter((b) => b.subjectId === "demo-polity").reduce((n, b) => n + b.hours, 0);
  const beforeText = polityToday ? `Polity ${lengthText(polityToday * 60)}` : "No study recorded yet today";
  const goal = hoursGoalShift(w, [{ subjectId: "demo-polity", hours: polityToday + minutes / 60 }]);
  const goalBefore = hoursGoalShift(w, polityToday ? [{ subjectId: "demo-polity", hours: polityToday }] : []).after;

  const chapters: Chapter[] = [
    {
      id: "why",
      label: "Why Focus",
      scenes: [
        {
          kind: "visual",
          title: "Make time for what matters.",
          text: "Choose one thing, and give it your full attention for a while.",
          seconds: 5,
          visual: { type: "resolve", variant: "attention", items: ["Your phone", "Messages", "What's next?", "Noise", "Another tab"], center: "Polity · Parliament", caption: "One thing, for a while." },
        },
      ],
    },
    {
      id: "choose",
      label: "Choose",
      scenes: [
        {
          kind: "visual",
          title: "Choose how you'd like to study",
          text: "Four ways, each named for what it's for. Quick focus is a good place to start.",
          seconds: 4,
          visual: { type: "choose", chosen: 0, cards: FOCUS_MODE_CARDS.map((c) => ({ title: c.title, line: c.line, tech: c.tech, meta: focusModeSetting(c.mode), icon: c.icon })) },
        },
      ],
    },
    {
      id: "focus",
      label: "Focus",
      scenes: [
        {
          kind: "visual",
          title: "One clock, one task",
          text: "Pause when you need to. Paused time never counts as study.",
          seconds: 6,
          visual: { type: "orbit", minutes, subject: subjectName(w, "demo-polity"), phase: "focus" },
        },
        {
          kind: "visual",
          title: "Breaks are part of the plan",
          text: "Quick focus starts a short break by itself. You start the next round.",
          seconds: 4,
          visual: { type: "orbit", minutes, subject: subjectName(w, "demo-polity"), phase: "break", breakMinutes: breakMin },
        },
      ],
    },
    {
      id: "accomplish",
      label: "Accomplish",
      scenes: [
        {
          kind: "visual",
          title: "You decide where the time goes",
          text: "Add the minutes to your Daily Journal once, or keep them in Focus history.",
          seconds: 4,
          visual: { type: "orbit", minutes, subject: subjectName(w, "demo-polity"), phase: "focus", credit: { before: beforeText, after: `Polity ${lengthText(polityToday * 60 + minutes)}`, added: `Add ${minutes} minutes to Journal` } },
        },
        {
          kind: "ecosystem",
          title: "Focused once, counted everywhere",
          text: "The journal keeps the minutes. Everything else reads the journal, so nothing counts twice.",
          source: { title: `Polity · ${minutes} min`, icon: "Timer", lines: ["Quick focus session", "Added to today's journal"] },
          links: [
            { module: "Daily Journal", icon: "NotebookPen", kind: "explicit", before: beforeText, after: `Polity ${lengthText(polityToday * 60 + minutes)}`, detail: "Only when you choose Add to Journal, and only once: the session carries a marker." },
            { module: "Short Term Goals", icon: "Target", kind: "derived", before: `Study 40 hours a week · ${goalBefore}%`, after: `Study 40 hours a week · ${goal.after}%`, detail: "Goals counted in study hours recount themselves from the journal." },
            { module: "My Habits", icon: "ListChecks", kind: "derived", after: "A study habit reads the day's total", detail: "Connected habits read the journal. Nothing is ticked twice." },
            { module: "Roadmap", icon: "Route", kind: "explicit", after: "Linked only if you tick it", detail: "An activity you chose for the session is marked complete only when you say so." },
          ],
        },
        {
          kind: "finale",
          title: "Now you know how a focused session works.",
          text: "Pick a way to study, give it your attention, and keep what you earn.",
          signature: "Choose. Focus. Accomplish.",
          recap: ["Choose a way to study. A subject can wait until the end.", "Pause any time. Paused time never counts.", "Add the minutes to your journal once, or keep them in history."],
        },
      ],
    },
  ];

  const practice: Practice = {
    custom: "focus",
    title: "Your turn: a short practice session.",
    text: "On a quick practice clock. Your real Focus Mode isn't started, and nothing is saved.",
    initial: {},
    steps: [],
    result: () => ({ title: "Choose. Focus. Accomplish.", text: "Now you know how a focused session works.", links: [] }),
  };

  return { chapters, initial: { "focus.mode": "pomodoro", "focus.subject": "" }, practice };
}
