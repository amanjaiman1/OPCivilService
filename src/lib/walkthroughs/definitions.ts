import type { Chapter, DemoPrefs, DemoValues } from "./types";
import type { WalkthroughId } from "./types";
import type { DemoWorld } from "./fixtures";
import {
  GOAL_INTENT,
  HABIT_INTENT,
  ascendExample,
  goalReading,
  goalsOutcomes,
  habitReading,
  homeExample,
  homeOutcomes,
  intentGoal,
  habitsOutcomes,
  rhythmExample,
  hoursGoalShift,
  lifeOutcomes,
  mockScoreExample,
  revisionOutcomes,
  studyOutcomes,
  simpleOutcomes,
  subjectsOutcomes,
  weeklyTargetOutcomes,
} from "./outcomes";
import { recentPeriods } from "../performance";
import { formatSpan, weekStartOf } from "../roadmap";
import { addDays } from "../roadmap";
import { formatClock } from "../sleep";
import { formatDate } from "../utils";
import { goalCapability, habitCapability, habitCompletesText } from "../intent/capabilities";
import { goalWindow } from "../goals";
import { recognizeIntent } from "../intent/recognize";
import { goalTemplates } from "../intent/templates";
import { habitTemplates } from "../intent/habit-adapter";

/* ════════════════════════════════════════════════════════════════
   INTERACTIVE WALKTHROUGHS — the scripts
   Each walkthrough's chapters and scenes: the pointer's path through
   the replica, the example values it types and picks, the simulated
   save, and the connected-ecosystem reveal (its numbers from
   outcomes.ts, so they match what a real save would do). Pure data
   built from the example world, so the player carries no content of
   its own and a walkthrough reads the same in tests as on screen.
   ════════════════════════════════════════════════════════════════ */

export interface Definition {
  chapters: Chapter[];
  /** The replica's starting values. */
  initial: DemoValues;
}

const clock = (prefs: DemoPrefs, hhmm: string) => formatClock(hhmm, prefs.timeFormat);

/* ── Daily Capture: the flagship, chapter by chapter ──────────── */

function dailyCapture(w: DemoWorld, prefs: DemoPrefs): Definition {
  const study = studyOutcomes(w);
  const weekly = weeklyTargetOutcomes(w);
  const life = lifeOutcomes(w);
  const goals = goalsOutcomes(w);
  const habits = habitsOutcomes(w);
  // The same before and after the reveal's Short Term Goals link shows.
  const hours = hoursGoalShift(w);

  const initial: DemoValues = {
    "capture.section": "overview",
    "echo.input": "",
    "echo.words": "",
    "echo.review": "Nothing yet: Echo reads your words only when you ask it to.",
    "quick.items": ["+30 min study", "+250 ml water", "Sleep", "Mood"],
    "capture.categories": ["Daily Journal · Nothing recorded yet", "Life · Nothing recorded yet", "Goals · No updates yet", "Habits · 0 of 2 checked in"],
    "study.rows": [],
    "topics.subject": "",
    "topics.search": "",
    "topics.chips": [],
    "topics.schedule": true,
    "weekly.items": ["Complete the Mauryan Empire", "Read the Mauryan administration chapter", "Unit 2 test"],
    "revision.due": ["Fundamental Rights · due today", "Preamble · overdue"],
    "feel.mood": 0,
    "feel.focus": 0,
    "life.bedtime": "",
    "life.wake": "",
    "life.quality": 0,
    "life.exercise": "",
    "life.water": "",
    "goals.reading": "1",
    "goals.link": false,
    "habit.study": "Done from your journal",
    "habit.news": false,
  };

  const chapters: Chapter[] = [
    {
      id: "understand",
      label: "Your day",
      scenes: [
        {
          kind: "form",
          title: "Add entry opens your day",
          text: "The Add entry button in the middle of your dock opens this page in one press: Your day, where study, wellbeing, goals and habits are recorded together and connected.",
          camera: "fit",
          set: { "capture.section": "overview" },
          actions: [
            { do: "point", at: "capture.section", say: "Your day, then Daily Journal, Life, Goals and Habits." },
            { do: "wait", ms: 500 },
          ],
          hold: 2,
        },
      ],
    },
    {
      id: "echo",
      label: "Echo",
      scenes: [
        {
          kind: "form",
          title: "Tell Echo about your day",
          text: "Speak or type it the way you'd say it. Echo works out what it would record and shows every change for you to check. Speaking asks for the microphone first, only when you choose it; this demonstration types.",
          tags: ["Your choice", "Simulated"],
          camera: "focus",
          set: { "capture.section": "overview", "echo.input": "", "echo.words": "" },
          actions: [
            { do: "tap", at: "echo.input", patch: { "echo.input": "typed" }, say: "Type, this time." },
            { do: "type", at: "echo.words", text: "I studied Polity for two hours and revised Parliament.", say: "In your own words." },
            {
              do: "tap",
              at: "echo.review",
              patch: { "echo.review": "Study time · Polity & Governance: 2h · Revision · Parliament. Nothing is saved until you confirm." },
              say: "Every change, before it's saved.",
            },
            { do: "wait", ms: 600 },
          ],
          hold: 2,
        },
        {
          kind: "form",
          title: "Or enter it yourself",
          text: "Quick log adds the things you record most in one tap, and the four categories hold everything else. None of them has to be filled.",
          tags: ["Your choice"],
          camera: "focus",
          set: { "capture.section": "overview" },
          actions: [
            { do: "point", at: "quick.items", say: "One tap: thirty minutes, a glass of water." },
            { do: "point", at: "capture.categories", say: "Daily Journal, Life, Goals and Habits." },
            { do: "wait", ms: 400 },
          ],
          hold: 2,
        },
      ],
    },
    {
      id: "study",
      label: "Study",
      scenes: [
        {
          kind: "form",
          title: "Record what you studied",
          text: "Add a subject and the hours, then the topics you finished. A new syllabus topic joins the revision queue when the box is ticked.",
          tags: ["Required", "Your choice"],
          camera: "focus",
          set: { "capture.section": "day", "study.rows": [], "topics.chips": [] },
          actions: [
            { do: "tap", at: "study.rows", patch: { "study.rows": [{ subjectId: "demo-ancient", hours: "4" }] }, say: "History — the Mauryas." },
            { do: "wait", ms: 500 },
            { do: "tap", at: "study.rows", patch: { "study.rows": [{ subjectId: "demo-ancient", hours: "4" }, { subjectId: "demo-polity", hours: "2" }] } },
            { do: "pick", at: "topics.subject", value: "demo-ancient", say: "Pick the subject…" },
            { do: "type", at: "topics.search", text: "The Mauryan Empire", say: "…then the topic." },
            { do: "tap", at: "topics.chips", patch: { "topics.chips": ["The Mauryan Empire"], "topics.search": "" } },
            { do: "point", at: "topics.schedule", say: "Leave this ticked to schedule its revision." },
            { do: "wait", ms: 600 },
          ],
          hold: 2,
        },
      ],
    },
    {
      id: "weekly",
      label: "Plan and revision",
      scenes: [
        {
          kind: "form",
          title: "Tick off this week's targets",
          text: "The open items from this week's Roadmap plan appear here. Tick the ones you finished today.",
          tags: ["Your choice"],
          camera: "focus",
          set: { "capture.section": "day", "weekly.items": ["Complete the Mauryan Empire", "Read the Mauryan administration chapter", "Unit 2 test"] },
          actions: [
            { do: "tap", at: "weekly.items", patch: { "weekly.items": ["Complete the Mauryan Empire ✓", "Read the Mauryan administration chapter", "Unit 2 test"] }, say: "Objective done." },
            { do: "wait", ms: 500 },
          ],
          hold: 2,
        },
        {
          kind: "form",
          title: "Mark what you revised",
          text: "Topics due on your revision queue are listed here. Mark the ones you revised today, and saving moves each one along its schedule.",
          tags: ["Your choice"],
          camera: "focus",
          set: { "capture.section": "day", "revision.due": ["Fundamental Rights · due today", "Preamble · overdue"] },
          actions: [
            { do: "tap", at: "revision.due", patch: { "revision.due": ["Fundamental Rights · revised ✓", "Preamble · overdue"] }, say: "Fundamental Rights, revised." },
            { do: "wait", ms: 500 },
          ],
          hold: 2,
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
          text: "Update a goal you track yourself, or link the day to one you worked on. Goals that update automatically move on their own, so there's nothing to type.",
          tags: ["Your choice", "Automatic"],
          camera: "focus",
          set: { "capture.section": "goals" },
          actions: [
            { do: "tap", at: "goals.reading", patch: { "goals.reading": "2" }, say: "A second chapter done." },
            { do: "tap", at: "goals.link", patch: { "goals.link": true }, say: "Link today to the goal." },
            { do: "wait", ms: 500 },
          ],
          hold: 2,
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
          text: "A habit that updates from your records ticks itself off from what you just recorded. One you check off yourself waits for your tap.",
          tags: ["Automatic", "Your choice"],
          camera: "focus",
          set: { "capture.section": "habit" },
          actions: [
            { do: "point", at: "habit.study", say: "Daily study — already done from your hours." },
            { do: "wait", ms: 500 },
            { do: "tap", at: "habit.news", patch: { "habit.news": true }, say: "Read the newspaper — you check it off." },
            { do: "wait", ms: 400 },
          ],
          hold: 2,
        },
      ],
    },
    {
      id: "life",
      label: "Life",
      scenes: [
        {
          kind: "form",
          title: "Record your wellbeing",
          text: "Sleep in two taps, then the readings you have. Leave a field blank when you have no reading — it's never counted as zero.",
          tags: ["Optional"],
          camera: "focus",
          set: { "capture.section": "life", "life.bedtime": "", "life.wake": "" },
          actions: [
            { do: "tap", at: "life.bedtime", patch: { "life.bedtime": "23:30" }, say: `Bed at ${clock(prefs, "23:30")}.` },
            { do: "tap", at: "life.wake", patch: { "life.wake": "06:45" }, say: `Up at ${clock(prefs, "06:45")}.` },
            { do: "type", at: "life.water", text: "2.5", say: "Water: two and a half litres." },
            { do: "wait", ms: 400 },
          ],
          hold: 2,
        },
      ],
    },
    {
      id: "save",
      label: "Finish",
      scenes: [
        {
          kind: "form",
          title: "Review, then finish",
          text: "Review & finish lists every change before it's saved, grouped where it goes, and Finish my entry saves them together. What Echo already saved isn't saved twice. This is a demonstration, so nothing is written.",
          tags: ["Simulated"],
          camera: "fit",
          set: { "capture.section": "overview" },
          actions: [
            { do: "save", at: "capture.save", result: {}, say: "Review & finish." },
            { do: "wait", ms: 700 },
          ],
          hold: 1.5,
        },
        {
          kind: "ecosystem",
          title: "One entry. Connected progress.",
          text: "Here's where today's entry flows. Each link is drawn from the real rules that run on save.",
          source: { title: "Today's entry", icon: "PenSquare", lines: ["History 4h · Polity 2h", "The Mauryan Empire finished", "Fundamental Rights revised"] },
          links: [...study, ...weekly, ...life],
        },
      ],
    },
    {
      id: "ready",
      label: "Ready",
      scenes: [
        {
          kind: "finale",
          title: "Ready to record your day",
          text: "That's Your day. Your own entry is waiting, untouched.",
          recap: [
            "Add entry opens your day: Echo, Quick log and four categories.",
            "Echo takes what you say or type, and shows every change before it's saved.",
            "Daily Journal, Life, Goals and Habits are connected: finished topics feed Subject Progress and Revision.",
            `Hours move your goals: Study 40 hours a week went from ${hours.before}% to ${hours.after}%.`,
          ],
        },
      ],
    },
  ];

  // goals/habits connections are shown within their chapters' ecosystem-free
  // scenes; keep them referenced so the outcome tests cover them here too.
  void goals;
  void habits;

  return { chapters, initial };
}

/* ── Home (Project GENESIS): Arrive. Understand. Act. Grow. ────── */

function home(w: DemoWorld): Definition {
  const ex = homeExample(w);
  const links = homeOutcomes(w);
  const hours = (n: number) => `${Math.round(n * 10) / 10}h`;
  const step = ex.steps.primary;
  const today = (n: number) => (n > 0 ? `${hours(n)} of ${hours(ex.target)} recorded` : "Nothing recorded yet today");
  const plan = ex.plan.week ? `${ex.plan.week.counts.completed} of ${ex.plan.week.counts.total} planned activities completed` : "No plan for this week yet";

  const initial: DemoValues = {
    "home.zone": "world",
    "home.greeting": "Good afternoon, Asha.",
    "home.journey": "Day 24 of your preparation for UPSC CSE 2027, on 23 May 2027.",
    "home.next": step?.title ?? "You're up to date.",
    "home.why": step?.reason ?? "Nothing needs your attention right now.",
    "home.choice": [step?.action.label ?? "See your progress", "Not now", "Other suggestions"],
    "home.study": today(ex.study.todayHours),
    "home.revision": ex.revision.due > 0 ? `${ex.revision.due} topics due` : "Nothing due today",
    "home.plan": plan,
    "home.habit": false,
    "home.effort": `${hours(ex.study.total14)} recorded on ${ex.study.studied14} of 14 days`,
    "home.moments": ex.moments.slice(0, 2).map((m) => `${m.title} ✓`),
    "home.insights": "The year of study, the headline figures, subjects, mocks and goals: one press away, on this page.",
    "study.rows": [],
  };

  const chapters: Chapter[] = [
    {
      id: "world",
      label: "Your World",
      scenes: [
        {
          kind: "form",
          title: "Your World",
          text: "Home opens on your own preparation: a greeting for the time of day, the day you're on and the days to your exam. The landscape follows the hour, and its lights are the days you recorded study this week.",
          camera: "fit",
          set: { "home.zone": "world" },
          actions: [
            { do: "point", at: "home.greeting", say: "Morning, afternoon, evening or night." },
            { do: "point", at: "home.journey", say: "Where you are in your preparation." },
            { do: "wait", ms: 400 },
          ],
          hold: 2,
        },
      ],
    },
    {
      id: "next",
      label: "Your next step",
      scenes: [
        {
          kind: "form",
          title: "One next step, and why",
          text: "Below it is the one thing that matters now, worked out from your own records, with the reason beside it. Start it, or press Not now and the next one takes its place. Nothing is ever done for you.",
          tags: ["Automatic", "Your choice"],
          camera: "focus",
          set: { "home.zone": "world" },
          actions: [
            { do: "point", at: "home.next", say: step ? "Picked from what's due, planned and open today." : "Nothing pressing: Home says so." },
            { do: "point", at: "home.why" },
            { do: "point", at: "home.choice", say: "Start it, put it off, or choose another." },
            { do: "wait", ms: 400 },
          ],
          hold: 2,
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
          text: "Your Today says what's recorded, due and planned, in sentences rather than charts, and each line leads to the page that owns it. A habit you keep yourself is checked off right here.",
          tags: ["Automatic", "Your choice"],
          camera: "focus",
          set: { "home.zone": "today", "home.habit": false },
          actions: [
            { do: "point", at: "home.study", say: "Recorded, never assumed." },
            { do: "point", at: "home.revision" },
            { do: "tap", at: "home.habit", patch: { "home.habit": true }, say: "One press checks it off." },
            { do: "wait", ms: 400 },
          ],
          hold: 2,
        },
      ],
    },
    {
      id: "growth",
      label: "Your Growth",
      scenes: [
        {
          kind: "form",
          title: "Your growth, honestly",
          text: "The last fourteen days of recorded study, and Moments of Progress taken only from your records: no badges, no scores. More insights opens every analysis the old Home had, on this same page.",
          camera: "focus",
          set: { "home.zone": "growth" },
          actions: [
            { do: "point", at: "home.effort" },
            { do: "point", at: "home.moments", say: "Only what really happened." },
            { do: "point", at: "home.insights" },
            { do: "wait", ms: 400 },
          ],
          hold: 2,
        },
      ],
    },
    {
      id: "capture",
      label: "Daily Capture",
      scenes: [
        {
          kind: "form",
          title: "Record the day in Daily Capture",
          text: "Recording opens Your day over Home: the subjects and hours, then Review & finish and Finish my entry. This is a demonstration, so nothing is saved.",
          tags: ["Simulated"],
          camera: "focus",
          set: { "home.zone": "capture", "study.rows": [] },
          actions: [
            { do: "tap", at: "study.rows", patch: { "study.rows": [{ subjectId: "demo-ancient", hours: "4" }] }, say: "History, four hours." },
            { do: "tap", at: "study.rows", patch: { "study.rows": [{ subjectId: "demo-ancient", hours: "4" }, { subjectId: "demo-polity", hours: "2" }] } },
            { do: "save", at: "home.save", result: { "home.study": today(ex.after.todayHours) }, say: "Finish my entry." },
            { do: "wait", ms: 600 },
          ],
          hold: 1.5,
        },
        {
          kind: "ecosystem",
          title: "Recorded once, shown everywhere",
          text: "Home stores nothing of its own. It reads the entry you just saved, and so do your habits and goals.",
          source: { title: "Today's entry", icon: "PenSquare", lines: ["History 4h · Polity 2h"] },
          links,
        },
      ],
    },
    {
      id: "ready",
      label: "Ready",
      scenes: [
        {
          kind: "finale",
          title: "That's Home",
          text: "Arrive. Understand. Act. Grow.",
          recap: ["Your World: where you are, and one next step.", "Your Today: what's recorded, due and still open.", "Your Growth: real progress, nothing made up."],
        },
      ],
    },
  ];

  return { chapters, initial };
}

/* ── Daily Journal ────────────────────────────────────────────── */

function journal(w: DemoWorld): Definition {
  // The Journal fills in the same example day as Daily Capture, so its reveal
  // is worked out for the entry it shows. Its form demonstration has no
  // revision pass, so that link is left out.
  const links = studyOutcomes(w, { revisionPass: false });
  return {
    initial: {
      "journal.date": w.today,
      "study.rows": [],
      "topics.subject": "",
      "topics.search": "",
      "topics.chips": [],
      "topics.schedule": true,
      "journal.highlight": "",
      "journal.reflection": "",
    },
    chapters: [
      {
        id: "fill",
        label: "Fill it in",
        scenes: [
          {
            kind: "form",
            title: "The full journal form",
            text: "Pick the day, log hours by subject, and the topics you finished. A line to sum it up, then as much as you like.",
            tags: ["Required", "Optional"],
            camera: "focus",
            actions: [
              { do: "point", at: "journal.date", say: "The day." },
              { do: "tap", at: "study.rows", patch: { "study.rows": [{ subjectId: "demo-ancient", hours: "4" }] }, say: "History, four hours." },
              { do: "tap", at: "study.rows", patch: { "study.rows": [{ subjectId: "demo-ancient", hours: "4" }, { subjectId: "demo-polity", hours: "2" }] }, say: "Polity, two." },
              { do: "pick", at: "topics.subject", value: "demo-ancient" },
              { do: "type", at: "topics.search", text: "The Mauryan Empire" },
              { do: "tap", at: "topics.chips", patch: { "topics.chips": ["The Mauryan Empire"], "topics.search": "" } },
              { do: "type", at: "journal.highlight", text: "Finished the Mauryas, Ashoka's edicts included" },
              { do: "wait", ms: 400 },
            ],
            hold: 2,
          },
          {
            kind: "form",
            title: "Save the entry",
            text: "Saving a new day is also marked accomplished. This example writes nothing.",
            tags: ["Simulated"],
            actions: [{ do: "save", at: "journal.save", say: "Save entry." }, { do: "wait", ms: 600 }],
            hold: 1.5,
          },
        ],
      },
      {
        id: "connected",
        label: "Connected",
        scenes: [
          {
            kind: "ecosystem",
            title: "Where the entry flows",
            text: "A finished topic and a day's hours reach these modules the moment you save.",
            source: { title: "Journal day", icon: "NotebookPen", lines: ["History 4h · Polity 2h", "The Mauryan Empire finished"] },
            links,
          },
          { kind: "finale", title: "That's the journal", text: "Record today in Daily Capture, or edit any past day from here.", recap: ["Hours and topics in one entry.", "Finished topics raise Subject Progress.", "Revision schedules itself."] },
        ],
      },
    ],
  };
}

/* ── Goals ────────────────────────────────────────────────────── */

/**
 * Short Term Goals, as Project ASCEND shapes it: Decide (one sentence, and
 * how it will be tracked), Begin (Finish, and the goal in focus), Progress
 * (by itself from records, or two presses for a goal you update), Achieve
 * (Mark complete, and the achievements), and the targets shared with the
 * weekly Roadmap. Every figure is the Goals Engine's on the example world.
 */
function goals(w: DemoWorld): Definition {
  const { result, goal } = intentGoal(w);
  const understood = result.understood.map((u) => `${u.label} ✓`);
  const templates = goalTemplates().slice(0, 6).map((t) => t.label);
  const tracking = goalCapability("studyHours").updates;
  const ex = ascendExample(w);
  const end = formatDate(goalWindowEnd(goal, w.today));
  return {
    initial: {
      "goal.start": "",
      "goal.intent": "",
      "goal.understood": [],
      "goal.templates": templates,
      "goal.target": "",
      "goal.period": "thisWeek",
      "goal.tracking": "Choose what you want to achieve, and this says how it's tracked.",
      "goal.preview": "",
      "goal.focus": "Nothing in focus yet",
      "goal.progress": 0,
      "goal.own": ex.own.start,
      "goal.reached": `${ex.own.start} of ${ex.own.target} ${ex.own.unit}`,
      "goal.complete": "",
      "goal.achievements": [],
      "goal.shared": "",
    },
    chapters: [
      {
        id: "decide",
        label: "Decide",
        scenes: [
          {
            kind: "form",
            title: "One sentence is enough",
            text: "On Short Term Goals, New goal opens the Goal Studio with one question. Type it the way you'd say it; DoOrDie works out what to count, how much and for how long.",
            tags: ["Required", "Automatic"],
            camera: "focus",
            actions: [
              { do: "pick", at: "goal.start", value: "new", say: "New goal." },
              { do: "point", at: "goal.templates", say: "Start from a suggestion…" },
              { do: "type", at: "goal.intent", text: GOAL_INTENT, say: "…or type it in your own words." },
              { do: "set", patch: { "goal.understood": understood, "goal.target": "40", "goal.period": "thisWeek" } },
              { do: "point", at: "goal.understood", say: "Study hours, 40 hours, this week." },
              { do: "wait", ms: 400 },
            ],
            hold: 1.5,
          },
          {
            kind: "form",
            title: "Here's how we'll track it",
            text: "One card says what it counts, how much, over what time, and how progress moves. Each part can be changed right there; the rest waits under More options.",
            tags: ["Automatic", "Your choice"],
            actions: [
              { do: "set", patch: { "goal.tracking": tracking } },
              { do: "point", at: "goal.tracking", say: "It reads the hours you already record." },
              { do: "set", patch: { "goal.preview": goalReading(w) } },
              { do: "point", at: "goal.preview", say: "Already counting this week's hours." },
              { do: "wait", ms: 500 },
            ],
            hold: 2,
          },
        ],
      },
      {
        id: "begin",
        label: "Begin",
        scenes: [
          {
            kind: "form",
            title: "Finish, and there it is",
            text: "Finish & create goal checks the goal, saves it once and takes you back to your goals with it marked. Nothing is saved in this example.",
            tags: ["Simulated"],
            camera: "focus",
            actions: [
              { do: "save", at: "goals.save", result: { "goal.focus": ex.focus, "goal.progress": ex.autoPct }, say: "Finish & create goal." },
              { do: "point", at: "goal.focus", say: "Your focus right now." },
              { do: "wait", ms: 500 },
            ],
            hold: 1.6,
          },
        ],
      },
      {
        id: "progress",
        label: "Progress",
        scenes: [
          {
            kind: "form",
            title: "It moves by itself, or in two presses",
            text: `Record study hours in Daily Journal and this goal moves on its own, until ${end}. A goal you track yourself takes a new total: Update progress, then Save progress.`,
            tags: ["Automatic", "Your choice"],
            camera: "focus",
            actions: [
              { do: "point", at: "goal.progress", say: "Hours you record move it." },
              { do: "tap", at: "goal.own", patch: { "goal.own": String(Number(ex.own.start) + 1) }, say: "Plus adds to your total…" },
              { do: "tap", at: "goal.own", patch: { "goal.own": String(ex.own.target), "goal.reached": ex.own.reached }, say: "…and the target is reached." },
              { do: "point", at: "goal.reached", say: "Reached, but still yours to close." },
              { do: "wait", ms: 400 },
            ],
            hold: 1.8,
          },
        ],
      },
      {
        id: "achieve",
        label: "Achieve",
        scenes: [
          {
            kind: "form",
            title: "Mark it complete when it's done",
            text: "Reaching a target never closes a goal for you. Mark complete, and it joins your achievements, with everything that went into it.",
            tags: ["Your choice"],
            camera: "focus",
            actions: [
              { do: "pick", at: "goal.complete", value: "done", say: "Mark complete." },
              { do: "set", patch: { "goal.achievements": [`${ex.own.title} ✓`] } },
              { do: "point", at: "goal.achievements", say: "You did it." },
              { do: "wait", ms: 400 },
            ],
            hold: 1.6,
          },
          {
            kind: "form",
            title: "Shared with your weekly Roadmap",
            text: "Objectives and milestones from your weekly plans appear here too, read from the Roadmap and ticked off there, so each is counted once.",
            tags: ["Automatic"],
            camera: "focus",
            actions: [
              { do: "set", patch: { "goal.shared": ex.shared } },
              { do: "point", at: "goal.shared", say: "One record, in two places." },
              { do: "wait", ms: 400 },
            ],
            hold: 1.6,
          },
          {
            kind: "ecosystem",
            title: "One record, every goal it serves",
            text: "Hours you record once in Daily Journal move this goal and any study habit. Nothing is copied, and creating a goal never creates a habit.",
            source: { title: GOAL_INTENT, icon: "Target", lines: ["Updates from Daily Journal", `40 hours by ${end}`] },
            links: goalsOutcomes(w),
          },
          {
            kind: "finale",
            title: "That's Short Term Goals",
            text: "Decide. Begin. Progress. Achieve.",
            recap: ["Say it in one sentence, then Finish.", "Records move it, or you update it in two presses.", "Mark it complete: it joins your achievements."],
          },
        ],
      },
    ],
  };
}

/** The last day the example goal counts, as the Goals Engine works it out. */
function goalWindowEnd(goal: Parameters<typeof goalWindow>[0], today: string): string {
  return goalWindow(goal, today).end;
}

/* ── Habits ───────────────────────────────────────────────────── */

function habits(w: DemoWorld): Definition {
  const r = recognizeIntent(HABIT_INTENT, { entity: "habit", today: w.today, subjects: w.subjects.map((s) => ({ id: s.id, name: s.name })), dailyHourTarget: 6 });
  const understood = r.understood.map((u) => `${u.label} ✓`);
  const templates = habitTemplates({ dailyHourTarget: 6 }).slice(0, 6).map((t) => t.label);
  const ex = rhythmExample(w);
  return {
    initial: {
      "habit.start": "",
      "habit.intent": "",
      "habit.understood": [],
      "habit.templates": templates,
      "habit.what": "",
      "habit.when": "",
      "habit.progress": "",
      "habit.target": "",
      "habit.schedule": "daily",
      "habit.tracking": "Say what you'd like to do, and this says how it's checked.",
      "habit.manual": false,
      "habit.preview": "",
      "habit.today": "Nothing built yet",
      "habit.check": false,
      "habit.auto": "",
      "habit.calendar": "",
      "habit.rest": "",
    },
    chapters: [
      {
        id: "begin",
        label: "Begin",
        scenes: [
          {
            kind: "form",
            title: "Say it in a simple sentence",
            text: "On My Habits, New habit opens the Habit Studio with one question. Type it the way you'd say it, or tap a suggestion; DoOrDie works out what it is, when it's due and where its progress comes from.",
            tags: ["Required", "Automatic"],
            camera: "focus",
            actions: [
              { do: "pick", at: "habit.start", value: "new", say: "New habit." },
              { do: "point", at: "habit.templates", say: "Start from a suggestion…" },
              { do: "type", at: "habit.intent", text: HABIT_INTENT, say: "…or say it in your own words." },
              { do: "set", patch: { "habit.understood": understood, "habit.what": "Study at least 6 hours.", "habit.when": "Every day.", "habit.progress": "Updates from Daily Journal.", "habit.target": "6", "habit.schedule": "daily" } },
              { do: "point", at: "habit.what", say: "Your habit, in plain words." },
              { do: "wait", ms: 400 },
            ],
            hold: 1.5,
          },
          {
            kind: "form",
            title: "Here's how it's tracked",
            text: "The hours you record in Daily Journal complete it, so there's nothing to tick. If you study without recording it, you can choose to mark it done yourself; a check-off never adds hours.",
            tags: ["Automatic", "Optional"],
            actions: [
              { do: "set", patch: { "habit.tracking": habitCompletesText(habitCapability("studyHours"), "6 hours") } },
              { do: "point", at: "habit.tracking", say: "One sentence says how a day completes." },
              { do: "tap", at: "habit.manual", patch: { "habit.manual": true }, say: "Optional: mark it done yourself." },
              { do: "set", patch: { "habit.preview": habitReading(w) } },
              { do: "point", at: "habit.preview", say: "Run on your real records, before anything is saved." },
              { do: "wait", ms: 500 },
            ],
            hold: 2,
          },
          {
            kind: "form",
            title: "Finish & build habit",
            text: "Finish checks the habit, saves it once and takes you back to Today's Rhythm with it marked. Building a habit never checks it off for today. Nothing is saved in this example.",
            tags: ["Simulated"],
            camera: "focus",
            actions: [{ do: "save", at: "habit.save", result: { "habit.today": ex.before, "habit.auto": ex.built }, say: "Finish & build habit." }, { do: "point", at: "habit.today", say: "There it is, in Today's Rhythm." }, { do: "wait", ms: 500 }],
            hold: 1.6,
          },
        ],
      },
      {
        id: "repeat",
        label: "Repeat",
        scenes: [
          {
            kind: "form",
            title: "Check off a habit you keep yourself",
            text: `${ex.news} has no record to read, so it has a check. Press it once it's done: a check draws itself, and the habit joins Done today, where you can untick it.`,
            tags: ["Your choice"],
            camera: "focus",
            actions: [
              { do: "tap", at: "habit.check", patch: { "habit.check": true, "habit.today": ex.after }, say: `${ex.news}: done.` },
              { do: "point", at: "habit.today", say: "The Rhythm Ring counts it." },
              { do: "wait", ms: 400 },
            ],
            hold: 1.6,
          },
          {
            kind: "form",
            title: "An automatic habit fills itself in",
            text: "There's no check for a habit that reads your records: it points to where they're kept instead. Record the hours in Daily Journal once, and the habit updates by itself. Nothing is entered twice.",
            tags: ["Automatic"],
            camera: "focus",
            actions: [
              { do: "point", at: "habit.auto", say: "From Daily Journal." },
              { do: "set", patch: { "habit.auto": ex.builtDone } },
              { do: "point", at: "habit.auto", say: "Recorded once, counted here." },
              { do: "wait", ms: 400 },
            ],
            hold: 1.8,
          },
        ],
      },
      {
        id: "recover",
        label: "Recover",
        scenes: [
          {
            kind: "form",
            title: "Your consistency, as it really was",
            text: "Each habit's Rhythm Calendar marks every day the Habit Engine's way: kept, partly, not kept, a rest day or a pause, each with its own mark as well as its colour. Open a habit for its month, its streaks and the records behind any day.",
            tags: ["Automatic"],
            camera: "focus",
            actions: [
              { do: "set", patch: { "habit.calendar": `${ex.calendar} ${ex.streak}.` } },
              { do: "point", at: "habit.calendar", say: "The last five weeks." },
              { do: "wait", ms: 400 },
            ],
            hold: 1.8,
          },
          {
            kind: "form",
            title: "Rest days and pauses never count against you",
            text: "A day a habit isn't due is a rest day, and a pause (for an illness or a mock week) holds it: neither keeps nor breaks a streak. A missed day is said plainly, and the next day is another chance.",
            tags: ["Automatic"],
            camera: "focus",
            actions: [
              { do: "set", patch: { "habit.rest": "Rest day ( – ) and Paused ( ‖ ): neither kept nor missed. A new day is another opportunity." } },
              { do: "point", at: "habit.rest", say: "Continue at your own pace." },
              { do: "wait", ms: 400 },
            ],
            hold: 1.8,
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
            text: "Hours you record in Daily Journal complete this habit and move your study goals. A check-off you make yourself never adds hours.",
            source: { title: HABIT_INTENT, icon: "ListChecks", lines: ["Updates from Daily Journal", "At least 6 hours · every day"] },
            links: habitsOutcomes(w),
          },
          {
            kind: "finale",
            title: "That's My Habits",
            text: "Begin. Repeat. Recover. Continue.",
            recap: ["Say it in a sentence, then Finish.", "Check off what you keep yourself; the rest fills in.", "Rest days and pauses never break a streak."],
          },
        ],
      },
    ],
  };
}

/* ── Roadmap ──────────────────────────────────────────────────── */

function roadmap(w: DemoWorld, prefs: DemoPrefs): Definition {
  // A made-up week, in the walkthrough's own sandbox: nothing here reaches the real Roadmap.
  const start = weekStartOf(w.today, prefs.weekStart);
  const span = formatSpan(start, addDays(start, 6));
  const name = "Finish five chapters of Modern History";
  return {
    initial: {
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
    },
    chapters: [
      {
        id: "plan",
        label: "Plan",
        scenes: [
          {
            kind: "form",
            title: "Start with one small plan",
            text: "The Roadmap opens on your journey: this week, this month, this year. With nothing planned yet, it offers one thing to do.",
            tags: ["Your choice"],
            camera: "focus",
            actions: [
              { do: "point", at: "roadmap.journey", say: "Where you are now." },
              { do: "pick", at: "roadmap.start", value: "first", say: "Create my first plan." },
              { do: "wait", ms: 400 },
            ],
            hold: 1.5,
          },
          {
            kind: "form",
            title: "Choose how far ahead",
            text: "The next 7 days, a month or a year. A week is a good place to start; the exact dates are always shown.",
            tags: ["Required"],
            camera: "focus",
            actions: [
              { do: "pick", at: "plan.level", value: "week", say: "The next 7 days." },
              { do: "set", patch: { "plan.window": `This week · ${span}` } },
              { do: "point", at: "plan.window", say: "Exactly which week." },
              { do: "wait", ms: 400 },
            ],
            hold: 1.5,
          },
          {
            kind: "form",
            title: "Say what you'd like to achieve",
            text: "In your own words. A name is optional: without one the plan is called by its dates.",
            tags: ["Optional"],
            camera: "focus",
            actions: [
              { do: "type", at: "plan.title", text: name },
              { do: "wait", ms: 300 },
            ],
            hold: 1.2,
          },
          {
            kind: "form",
            title: "Add the work",
            text: "An activity is the work you'll actually do. Type one and press Enter for the next. Dates and priorities can wait.",
            tags: ["Optional"],
            camera: "focus",
            actions: [
              { do: "tap", at: "plan.activities", patch: { "plan.activities": ["Read chapter 1"] }, say: "Read chapter 1." },
              { do: "tap", at: "plan.activities", patch: { "plan.activities": ["Read chapter 1", "Make revision notes"] }, say: "Make revision notes." },
              { do: "point", at: "plan.status", say: "Nothing is saved yet." },
              { do: "wait", ms: 400 },
            ],
            hold: 1.5,
          },
          {
            kind: "form",
            title: "Finish planning",
            text: "Finish saves the plan, checks it was kept, and takes you back with it marked. You'll see whether it's on this device or synced.",
            tags: ["Simulated"],
            camera: "focus",
            actions: [
              { do: "save", at: "roadmap.finish", result: { "plan.status": "Saved on this device, then Synced", "plan.saved": `This week · ${name}` }, say: "Finish planning." },
              { do: "point", at: "plan.saved", say: "There it is, in My plans." },
              { do: "wait", ms: 500 },
            ],
            hold: 1.8,
          },
        ],
      },
      {
        id: "work",
        label: "Work and review",
        scenes: [
          {
            kind: "form",
            title: "Tick it off as you go",
            text: "Open the plan and mark an activity complete. Progress counts only what you've ticked off: planned work done, never a guess.",
            tags: ["Your choice"],
            camera: "focus",
            actions: [
              { do: "tap", at: "plan.activities", patch: { "plan.activities": ["Read chapter 1 ✓", "Make revision notes"] }, say: "Mark complete." },
              { do: "set", patch: { "plan.progress": 50 } },
              { do: "point", at: "plan.progress", say: "1 of 2 done." },
              { do: "wait", ms: 400 },
            ],
            hold: 1.6,
          },
          {
            kind: "form",
            title: "Review the week",
            text: "At the end, see what you planned, what you completed and what your journal recorded, kept apart. Three short questions, all optional, then Finish review.",
            tags: ["Optional"],
            camera: "focus",
            actions: [
              { do: "pick", at: "plan.review", value: "planned", say: "What you planned." },
              { do: "pick", at: "plan.review", value: "completed", say: "What you completed." },
              { do: "pick", at: "plan.review", value: "finish", say: "Finish review." },
              { do: "wait", ms: 400 },
            ],
            hold: 1.6,
          },
        ],
      },
      {
        id: "connected",
        label: "Connected",
        scenes: [
          {
            kind: "ecosystem",
            title: "From plan to daily targets",
            text: "This week's open items appear in Daily Capture as targets; ticking one completes it here. A week's objectives and milestones are shared with Short Term Goals, as one record.",
            source: { title: "This week's plan", icon: "Route", lines: [name, "Read chapter 1 · Make revision notes"] },
            links: weeklyTargetOutcomes(w),
          },
          { kind: "finale", title: "That's the Roadmap", text: "Choose how far ahead, add the work, Finish. Then tick it off and look back.", recap: ["Only the period is needed.", "Finish planning saves it, and says where.", "Progress counts only what you tick off.", "Plans can change as you do."] },
        ],
      },
    ],
  };
}

/* ── Subject Progress ─────────────────────────────────────────── */

function subjects(w: DemoWorld): Definition {
  return {
    initial: {
      "subject.name": "",
      "subject.paper": "GS1",
      "subject.topic": "",
      "subject.status": "untouched",
      "subject.confidence": 0,
    },
    chapters: [
      {
        id: "build",
        label: "Build it",
        scenes: [
          {
            kind: "form",
            title: "Build your syllabus",
            text: "Add a subject, then its topics. Move each topic from untouched to mastered, or set its confidence directly.",
            tags: ["Required", "Your choice"],
            camera: "focus",
            actions: [
              { do: "type", at: "subject.name", text: "Ancient Indian History", say: "A subject." },
              { do: "pick", at: "subject.paper", value: "GS1" },
              { do: "type", at: "subject.topic", text: "The Mauryan Empire", say: "A topic." },
              { do: "pick", at: "subject.status", value: "learning", say: "Mark it Learning." },
              { do: "set", patch: { "subject.confidence": 40 } },
              { do: "point", at: "subject.confidence", say: "Confidence rises with it." },
              { do: "wait", ms: 500 },
            ],
            hold: 2,
          },
        ],
      },
      {
        id: "connected",
        label: "Connected",
        scenes: [
          {
            kind: "ecosystem",
            title: "Studied, then mastered",
            text: "Finishing a topic in the journal raises it here; revising it from the queue raises its confidence.",
            source: { title: "Ancient Indian History", icon: "Layers", lines: ["The Mauryan Empire · Learning"] },
            links: subjectsOutcomes(w),
          },
          { kind: "finale", title: "That's the syllabus", text: "Open your syllabus and add the first topic.", recap: ["Topics move untouched → mastered.", "The journal and revision raise them.", "Send a shaky topic to revision."] },
        ],
      },
    ],
  };
}

/* ── Revision ─────────────────────────────────────────────────── */

function revision(w: DemoWorld): Definition {
  const fr = revisionOutcomes(w).find((c) => c.module === "Revision")!;
  return {
    initial: {
      "revision.topic": "Fundamental Rights · Polity",
      "revision.result": "",
      "revision.next": "Revise it, and the next date is set.",
    },
    chapters: [
      {
        id: "revise",
        label: "Revise",
        scenes: [
          {
            kind: "form",
            title: "Revise what's due",
            text: "Open a due topic. Choose Recalled or Forgot by what you could remember; the next date is set for you.",
            tags: ["Required"],
            camera: "focus",
            actions: [
              { do: "point", at: "revision.topic", say: "Due today." },
              { do: "pick", at: "revision.result", value: "recalled", say: "Recalled it." },
              { do: "set", patch: { "revision.next": fr.after } },
              { do: "point", at: "revision.next", say: "The schedule steps up." },
              { do: "wait", ms: 500 },
            ],
            hold: 2,
          },
        ],
      },
      {
        id: "connected",
        label: "Connected",
        scenes: [
          {
            kind: "ecosystem",
            title: "Recall, rescheduled",
            text: "Recalled moves the next date up the 1, 3, 7, 14, 30, 60-day ladder and credits the subject. Forgot starts again at one day.",
            source: { title: "Fundamental Rights", icon: "Repeat", lines: ["Due today", "Recalled"] },
            links: revisionOutcomes(w),
          },
          { kind: "finale", title: "That's revision", text: "Clear what's due, and the ladder does the rest.", recap: ["Due and overdue, first.", "Recalled or Forgot sets the next date.", "A recall credits the subject."] },
        ],
      },
    ],
  };
}

/* ── My Health ────────────────────────────────────────────────── */

function life(w: DemoWorld, prefs: DemoPrefs): Definition {
  return {
    initial: {
      "life.bedtime": "",
      "life.wake": "",
      "life.asleep": "",
      "life.quality": 0,
      "life.exercise": "",
      "life.water": "",
    },
    chapters: [
      {
        id: "log",
        label: "Log it",
        scenes: [
          {
            kind: "form",
            title: "Log the readings you have",
            text: "Sleep in two taps, then exercise, water and the rest. A blank box is saved as not recorded, never as zero.",
            tags: ["Optional"],
            camera: "focus",
            actions: [
              { do: "tap", at: "life.bedtime", patch: { "life.bedtime": "23:30" }, say: `Bed at ${clock(prefs, "23:30")}.` },
              { do: "tap", at: "life.wake", patch: { "life.wake": "06:45" }, say: `Up at ${clock(prefs, "06:45")}.` },
              { do: "type", at: "life.water", text: "2.5" },
              { do: "tap", at: "life.quality", patch: { "life.quality": 4 }, say: "A good night." },
              { do: "wait", ms: 500 },
            ],
            hold: 2,
          },
        ],
      },
      {
        id: "connected",
        label: "Connected",
        scenes: [
          {
            kind: "ecosystem",
            title: "Into the trends",
            text: "Your readings feed the reports and any habit that counts them. Missing days stay missing, not zero.",
            source: { title: "Today's readings", icon: "HeartPulse", lines: [`Slept ${clock(prefs, "23:30")}–${clock(prefs, "06:45")}`, "Water 2.5 L"] },
            links: lifeOutcomes(w),
          },
          { kind: "finale", title: "That's My Health", text: "Log today, and the dashboard charts build themselves.", recap: ["Record only what you track.", "Blank is never zero.", "Sleep and habits read these readings."] },
        ],
      },
    ],
  };
}

/* ── Sleep ────────────────────────────────────────────────────── */

function sleep(w: DemoWorld, prefs: DemoPrefs): Definition {
  return {
    initial: {
      "sleep.bedtime": "",
      "sleep.wake": "",
      "sleep.duration": "Set both times to calculate time in bed.",
      "sleep.asleep": "",
    },
    chapters: [
      {
        id: "record",
        label: "Record",
        scenes: [
          {
            kind: "form",
            title: "Two taps for the night",
            text: "Bedtime last night, wake-up this morning. The time in bed is worked out; correct the time asleep if you were awake.",
            tags: ["Required", "Optional"],
            camera: "focus",
            actions: [
              { do: "tap", at: "sleep.bedtime", patch: { "sleep.bedtime": "23:30" }, say: `Went to bed ${clock(prefs, "23:30")}.` },
              { do: "tap", at: "sleep.wake", patch: { "sleep.wake": "06:45" }, say: `Woke up ${clock(prefs, "06:45")}.` },
              { do: "set", patch: { "sleep.duration": "7h 15m in bed" } },
              { do: "type", at: "sleep.asleep", text: "6.75", say: "Awake for a while — correct it." },
              { do: "wait", ms: 500 },
            ],
            hold: 2,
          },
        ],
      },
      {
        id: "connected",
        label: "Connected",
        scenes: [
          {
            kind: "ecosystem",
            title: "Onto the timeline",
            text: "The night joins the sleep timeline, and the morning's times appear on that day's journal entry.",
            source: { title: "Last night", icon: "Moon", lines: [`${clock(prefs, "23:30")} → ${clock(prefs, "06:45")}`, "6h 45m asleep"] },
            links: lifeOutcomes(w),
          },
          { kind: "finale", title: "That's sleep", text: "Record your night, overnight maths handled.", recap: ["Bedtime and wake-up in two taps.", "Correct the time asleep.", "It feeds the dashboard and sleep habits."] },
        ],
      },
    ],
  };
}

/* ── the lighter forms: one concise chapter each ──────────────── */

function mocks(): Definition {
  // Scored by the mock form's own rules, shown as its section total reads.
  const m = mockScoreExample();
  const score = `${m.score}/${m.max} · −${m.negative} neg`;
  return {
    initial: { "mock.name": "", "mock.type": m.type, "mock.attempted": "", "mock.correct": "", "mock.score": "—" },
    chapters: [
      {
        id: "log",
        label: "Log",
        scenes: [
          {
            kind: "form",
            title: "Log a mock, section by section",
            text: "Name the test, then the section detail. The score is worked out with negative marking.",
            tags: ["Required", "Automatic"],
            camera: "focus",
            actions: [
              { do: "type", at: "mock.name", text: "Prelims GS · Mock 12" },
              { do: "type", at: "mock.attempted", text: String(m.attempted) },
              { do: "type", at: "mock.correct", text: String(m.correct) },
              { do: "set", patch: { "mock.score": score } },
              { do: "point", at: "mock.score", say: "Score and negatives, computed." },
              { do: "save", at: "mock.save", say: "Save mock." },
              { do: "wait", ms: 500 },
            ],
            hold: 2.5,
          },
          {
            kind: "ecosystem",
            title: "Into your analytics",
            text: "Score and accuracy trends, and what negative marking cost, all update.",
            source: { title: "Mock 12", icon: "BarChart3", lines: [`${m.score} of ${m.max}`, `${m.attempted} attempted · ${m.correct} correct`] },
            links: simpleOutcomes([
              { module: "Mock Analytics", icon: "BarChart3", kind: "automatic", after: "Score and accuracy trends include it", detail: "The dashboard's series and the marks lost to negative marking update." },
              { module: "Short Term Goals", icon: "Target", kind: "derived", after: "Goals measuring mocks move", detail: "A goal counting mocks attempted or the average score recounts." },
              { module: "Study Coach", icon: "Sparkles", kind: "derived", after: "Recent mocks inform suggestions", detail: "The coach reads your recent mocks when it suggests what to work on." },
            ]),
          },
          { kind: "finale", title: "That's Mock Analytics", text: "Log one you've taken, and the trends build.", recap: ["Section detail unlocks the analytics.", "Scoring handles negative marking.", "Goals and the coach read your mocks."] },
        ],
      },
    ],
  };
}

function currentAffairs(): Definition {
  return {
    initial: { "ca.title": "", "ca.summary": "", "ca.category": "Economy", "ca.tags": [], "ca.prelims": false },
    chapters: [
      {
        id: "note",
        label: "Note",
        scenes: [
          {
            kind: "form",
            title: "Keep a news note",
            text: "A headline, the key point, a category and tags — so you can find it again.",
            tags: ["Required", "Optional"],
            camera: "focus",
            actions: [
              { do: "type", at: "ca.title", text: "RBI holds the repo rate at 6.5%" },
              { do: "pick", at: "ca.category", value: "Economy" },
              { do: "tap", at: "ca.tags", patch: { "ca.tags": ["monetary policy", "inflation"] } },
              { do: "tap", at: "ca.prelims", patch: { "ca.prelims": true } },
              { do: "save", at: "ca.save", say: "Save." },
              { do: "wait", ms: 400 },
            ],
            hold: 2.5,
          },
          {
            kind: "ecosystem",
            title: "Filed and findable",
            text: "Search and the filters find it by headline, tag or category.",
            source: { title: "RBI holds the repo rate", icon: "Newspaper", lines: ["Economy · The Hindu", "monetary policy, inflation"] },
            links: simpleOutcomes([
              { module: "Current Affairs", icon: "Newspaper", kind: "automatic", after: "Search and filters find it", detail: "Find it later by headline, tag or category." },
              { module: "Short Term Goals", icon: "Target", kind: "derived", after: "A goal counting notes moves", detail: "A goal that counts current affairs logged counts it." },
            ]),
          },
          { kind: "finale", title: "That's Current Affairs", text: "Add a note, and your vault grows.", recap: ["Headline, source and tags.", "Marked for Prelims or Mains.", "Found again in a search."] },
        ],
      },
    ],
  };
}

function library(): Definition {
  return {
    initial: { "book.title": "", "book.author": "", "book.total": "820", "book.current": "0" },
    chapters: [
      {
        id: "add",
        label: "Add",
        scenes: [
          {
            kind: "form",
            title: "Add a book",
            text: "Title, author and the page you're on. Reaching the last page marks it finished.",
            tags: ["Required", "Automatic"],
            camera: "focus",
            actions: [
              { do: "type", at: "book.title", text: "Indian Polity" },
              { do: "type", at: "book.author", text: "M. Laxmikanth" },
              { do: "type", at: "book.current", text: "310" },
              { do: "save", at: "book.save", say: "Save." },
              { do: "wait", ms: 400 },
            ],
            hold: 2.5,
          },
          {
            kind: "ecosystem",
            title: "Progress follows the page",
            text: "Progress tracks the page you reach; finishing it marks the book complete.",
            source: { title: "Indian Polity", icon: "BookOpen", lines: ["Page 310 of 820", "38% read"] },
            links: simpleOutcomes([
              { module: "Library", icon: "BookOpen", kind: "automatic", after: "Progress tracks your page", detail: "Reaching the last page marks the book finished." },
              { module: "Short Term Goals", icon: "Target", kind: "conditional", condition: "when you finish it", after: "A books-finished goal counts it", detail: "A goal counting books finished counts it once you finish." },
            ]),
          },
          { kind: "finale", title: "That's the Library", text: "Add a book and move its page as you read.", recap: ["Standard books are already on the shelf.", "Progress follows the page.", "Finishing feeds a books goal."] },
        ],
      },
    ],
  };
}

function mistakes(): Definition {
  return {
    initial: { "mistake.subject": "demo-polity", "mistake.category": "Conceptual", "mistake.topic": "", "mistake.correct": "", "mistake.explanation": "" },
    chapters: [
      {
        id: "log",
        label: "Log",
        scenes: [
          {
            kind: "form",
            title: "Turn a wrong answer into a review",
            text: "The topic, what went wrong, and the correction. It comes back on a schedule until it sticks.",
            tags: ["Required", "Optional"],
            camera: "focus",
            actions: [
              { do: "pick", at: "mistake.category", value: "Conceptual" },
              { do: "type", at: "mistake.topic", text: "Writ jurisdiction" },
              { do: "type", at: "mistake.correct", text: "High Courts, under Article 226" },
              { do: "save", at: "mistake.save", say: "Save mistake." },
              { do: "wait", ms: 400 },
            ],
            hold: 2.5,
          },
          {
            kind: "ecosystem",
            title: "Reviewed until it sticks",
            text: "Each review you get right pushes the next out: 3, 7, 16, then 35 days. Three right in a row masters it.",
            source: { title: "Writ jurisdiction", icon: "TriangleAlert", lines: ["Conceptual", "High Courts, Article 226"] },
            links: simpleOutcomes([
              { module: "Mistake Tracker", icon: "TriangleAlert", kind: "automatic", after: "Next review in 3, 7, 16, 35 days", detail: "A right review pushes the next out; a miss brings it back tomorrow." },
              { module: "Short Term Goals", icon: "Target", kind: "conditional", condition: "when it's mastered", after: "A mistakes-mastered goal counts it", detail: "Three right in a row marks it mastered, and a goal counts it then." },
            ]),
          },
          { kind: "finale", title: "That's the Mistake Tracker", text: "Log a mistake, and it won't be repeated.", recap: ["Question, answer and correction.", "It returns on a schedule.", "Mastered after three in a row."] },
        ],
      },
    ],
  };
}

function diary(): Definition {
  return {
    // A made-up entry, in the walkthrough's own sandbox: nothing here reaches the real diary.
    initial: {
      "diary.start": "",
      "diary.title": "",
      "diary.body": "",
      "diary.status": "Saves automatically",
      "diary.optional": ["Attach a file", "Add tags", "Need inspiration?", "Entry details"],
      "diary.entries": "No entries yet",
      "diary.reopen": "",
    },
    chapters: [
      {
        id: "write",
        label: "Write",
        scenes: [
          {
            kind: "form",
            title: "Open it and start writing",
            text: "Write a new entry opens a page dated today. Start typing straight away: a title, tags, a prompt and files are all optional.",
            tags: ["Optional"],
            camera: "focus",
            actions: [
              { do: "pick", at: "diary.start", value: "new", say: "Write a new entry." },
              { do: "type", at: "diary.body", text: "Mock went better than I feared. Writing it down helps." },
              { do: "point", at: "diary.optional", say: "All optional." },
              { do: "wait", ms: 400 },
            ],
            hold: 1.5,
          },
          {
            kind: "form",
            title: "It saves by itself",
            text: "A moment after you pause, it's saved: on this device first, then to your account. The bar says which.",
            tags: ["Automatic"],
            camera: "focus",
            actions: [
              { do: "set", patch: { "diary.status": "Saving…" } },
              { do: "wait", ms: 500 },
              { do: "set", patch: { "diary.status": "Synced" } },
              { do: "point", at: "diary.status", say: "Saved as you go." },
              { do: "wait", ms: 400 },
            ],
            hold: 1.5,
          },
          {
            kind: "form",
            title: "Finish, and find it again",
            text: "Finish saves anything left and takes you back to your entries, with this one marked. Open it to read; Edit entry to carry on.",
            tags: ["Simulated"],
            camera: "focus",
            actions: [
              { do: "save", at: "diary.finish", result: { "diary.entries": "Today · Mock went better than I feared." }, say: "Finish." },
              { do: "point", at: "diary.entries", say: "There it is." },
              { do: "pick", at: "diary.reopen", value: "edit", say: "Edit entry, any time." },
              { do: "wait", ms: 500 },
            ],
            hold: 2,
          },
          {
            kind: "ecosystem",
            title: "Yours alone",
            text: "Nothing else reads your diary: not your reviews, the coach, your habits or reminders.",
            source: { title: "A diary entry", icon: "BookLock", lines: ["Saved as you type"] },
            links: simpleOutcomes([
              { module: "Nothing else", icon: "BookLock", kind: "manual", after: "Read by no other module", detail: "The reviews, the coach, your habits and reminders never read it." },
              { module: "Short Term Goals", icon: "Target", kind: "conditional", condition: "only if you set a goal to count entries", after: "Just the count, never the words", detail: "A diary-entries goal counts the number of entries, as a number." },
            ]),
          },
          { kind: "finale", title: "That's the diary", text: "Open a page and write. It saves itself, and Finish takes you back to your entries.", recap: ["Nothing to set up before writing.", "It saves as you write.", "Finish, then open it again any time.", "Nothing else can read it."] },
        ],
      },
    ],
  };
}

function performanceReview(w: DemoWorld): Definition {
  // Last week, as the review page lists it, so the example never goes stale.
  const lastWeek = recentPeriods("Weekly", w.today, 2)[1];
  return {
    initial: {
      "review.figures": "31h studied · 6 topics · 4 revisions · plan 2/4",
      "review.well": "",
      "review.change": "",
    },
    chapters: [
      {
        id: "write",
        label: "Review",
        scenes: [
          {
            kind: "form",
            title: "Review a period",
            text: "The figures are gathered from your records. Answer what's useful; a suggestion can start you off.",
            tags: ["Automatic", "Optional"],
            camera: "focus",
            actions: [
              { do: "point", at: "review.figures", say: "Gathered for you." },
              { do: "type", at: "review.well", text: "Kept to the morning revision every day" },
              { do: "type", at: "review.change", text: "Phone in another room after 9 PM" },
              { do: "save", at: "review.save", say: "Complete review." },
              { do: "wait", ms: 400 },
            ],
            hold: 2.5,
          },
          {
            kind: "ecosystem",
            title: "Kept as a record",
            text: "Completing it keeps the period's figures as they were, beside your answers. It never reads your diary.",
            source: { title: `Week of ${lastWeek.label}`, icon: "CalendarCheck", lines: ["Figures gathered", "Six questions answered"] },
            links: simpleOutcomes([
              { module: "Performance Review", icon: "CalendarCheck", kind: "automatic", after: "Figures frozen beside your answers", detail: "A later edit to your records won't change a completed review." },
              { module: "Roadmap", icon: "Route", kind: "derived", after: "Completed plan work is counted", detail: "The review gathers the period's completed plan items." },
            ]),
          },
          { kind: "finale", title: "That's the review", text: "Pick a period, read the figures, reflect.", recap: ["Figures from your own records.", "Six questions, all optional.", "Your diary is never read."] },
        ],
      },
    ],
  };
}

function coach(w: DemoWorld): Definition {
  return {
    initial: {
      // Dated like the coach's own evidence ("Last studied on …"), relative to today.
      "coach.evidence": `Last studied on ${formatDate(addDays(w.today, -12))} · 12 of 18 topics not started`,
      "coach.change": "Add “Economy: inflation” to this week's plan, high priority",
    },
    chapters: [
      {
        id: "act",
        label: "Act on it",
        scenes: [
          {
            kind: "form",
            title: "Act on a suggestion",
            text: "Every suggestion shows its evidence and exactly what it would change. Nothing changes until you confirm.",
            tags: ["Your choice"],
            camera: "focus",
            actions: [
              { do: "point", at: "coach.evidence", say: "The records behind it." },
              { do: "point", at: "coach.change", say: "Exactly what it would do." },
              { do: "save", at: "coach.apply", say: "Apply, with a confirmation." },
              { do: "wait", ms: 500 },
            ],
            hold: 2.5,
          },
          {
            kind: "ecosystem",
            title: "Only what you confirm",
            text: "Applying makes only the change shown. A suggestion you defer or dismiss stays away until its evidence changes.",
            source: { title: "Economy neglected", icon: "Sparkles", lines: ["Evidence shown", "One proposed change"] },
            links: simpleOutcomes([
              { module: "Roadmap or Revision", icon: "Route", kind: "manual", after: "Only the change shown, on confirm", detail: "Applying makes exactly the one change the suggestion describes." },
              { module: "Study Coach", icon: "Sparkles", kind: "automatic", after: "Your decision is remembered", detail: "A deferred or dismissed suggestion doesn't keep coming back." },
            ]),
          },
          { kind: "finale", title: "That's the coach", text: "Read the evidence, then decide.", recap: ["Fixed rules, with the figures.", "It never changes your plan unasked.", "Apply, defer or dismiss."] },
        ],
      },
    ],
  };
}

function knowledgeGraph(): Definition {
  return {
    initial: {
      "graph.topic": "Fundamental Rights",
      "graph.search": "",
      "graph.target": "—",
    },
    chapters: [
      {
        id: "link",
        label: "Link",
        scenes: [
          {
            kind: "form",
            title: "Connect two topics",
            text: "Open a topic, find another, and link them — across subjects.",
            tags: ["Required"],
            camera: "focus",
            actions: [
              { do: "point", at: "graph.topic", say: "A topic." },
              { do: "type", at: "graph.search", text: "Directive Principles" },
              { do: "set", patch: { "graph.target": "Directive Principles of State Policy" } },
              { do: "save", at: "graph.link", say: "Create link." },
              { do: "wait", ms: 500 },
            ],
            hold: 2.5,
          },
          {
            kind: "ecosystem",
            title: "A web of topics",
            text: "Both topics show the link, in the graph and in each topic's details. It changes neither topic's progress.",
            source: { title: "Fundamental Rights", icon: "Network", lines: ["↔ Directive Principles"] },
            links: simpleOutcomes([
              { module: "Knowledge Graph", icon: "Network", kind: "automatic", after: "Both topics show the link", detail: "The link appears in the graph and in each topic's details." },
              { module: "Subject Progress", icon: "Layers", kind: "manual", after: "No change to progress", detail: "A link changes neither topic's confidence or status." },
            ]),
          },
          { kind: "finale", title: "That's the graph", text: "Explore your topics and draw your own links.", recap: ["Select a topic node.", "Find another to connect.", "Links don't change progress."] },
        ],
      },
    ],
  };
}

function feedback(): Definition {
  return {
    initial: { "feedback.topic": "suggestion", "feedback.message": "", "feedback.details": true },
    chapters: [
      {
        id: "send",
        label: "Send",
        scenes: [
          {
            kind: "form",
            title: "Tell the team",
            text: "Pick what it's about, write your message, and add a screenshot if it helps.",
            tags: ["Required", "Optional"],
            camera: "focus",
            actions: [
              { do: "pick", at: "feedback.topic", value: "feature", say: "A feature request." },
              { do: "type", at: "feedback.message", text: "It would help if the Roadmap could repeat a week." },
              { do: "save", at: "feedback.send", say: "Send to the team." },
              { do: "wait", ms: 400 },
            ],
            hold: 2.5,
          },
          { kind: "finale", title: "That's Help & feedback", text: "Write a message whenever something's on your mind.", recap: ["Bug, idea, question or more.", "A screenshot if it helps.", "The team reads every one."] },
        ],
      },
    ],
  };
}

function productReview(): Definition {
  return {
    initial: { "product.rating": 0, "product.headline": "", "product.public": false },
    chapters: [
      {
        id: "review",
        label: "Review",
        scenes: [
          {
            kind: "form",
            title: "Review DoOrDie",
            text: "Rate it, add a headline, and choose exactly what may be shared. Two separate permissions, both yours.",
            tags: ["Required", "Your choice"],
            camera: "focus",
            actions: [
              { do: "tap", at: "product.rating", patch: { "product.rating": 5 }, say: "Your rating." },
              { do: "type", at: "product.headline", text: "Finally, one place for my whole preparation" },
              { do: "point", at: "product.public", say: "Public only if you choose." },
              { do: "save", at: "product.send", say: "Send review." },
              { do: "wait", ms: 400 },
            ],
            hold: 2.5,
          },
          { kind: "finale", title: "That's a review", text: "Share what helped — on your terms.", recap: ["Rate and describe your experience.", "Choose what's shared.", "Change either permission later."] },
        ],
      },
    ],
  };
}

/* ── Focus Mode ───────────────────────────────────────────────── */

/**
 * A simulated session (Project FLOW: Choose → Focus → Accomplish): nothing
 * here starts a real timer, writes a record or touches the journal. The
 * figures are the example's own (Polity at 3 h, then a 45-minute session),
 * and the connections are what crediting really does: the journal changes,
 * and everything else reads it.
 */
function focus(): Definition {
  return {
    initial: {
      "focus.subject": "",
      "focus.mode": "pomodoro",
      "focus.length": "25",
      "focus.timer": "Not started",
      "focus.control": "start",
      "focus.minimized": false,
      "focus.measured": "—",
      "focus.journal": "3 h 0 min",
    },
    chapters: [
      {
        id: "choose",
        label: "Choose",
        scenes: [
          {
            kind: "form",
            title: "Choose how you'd like to study",
            text: "Four ways, named for what they're for: quick intervals with breaks, one long block, your own length, or simply counting up. A subject is optional now; the journal needs one at the end.",
            tags: ["Your choice"],
            camera: "focus",
            actions: [
              { do: "pick", at: "focus.mode", value: "deep", say: "Deep concentration: one long block." },
              { do: "pick", at: "focus.length", value: "45", say: "45 minutes." },
              { do: "pick", at: "focus.subject", value: "demo-polity", say: "What you're studying." },
              { do: "wait", ms: 400 },
            ],
            hold: 1.5,
          },
        ],
      },
      {
        id: "focus",
        label: "Focus",
        scenes: [
          {
            kind: "form",
            title: "Start, pause, resume",
            text: "The timer counts from the clock, so a sleeping screen or another page can't change it. Paused time never counts, and the one action that matters is always the big one.",
            tags: ["Simulated"],
            camera: "focus",
            actions: [
              { do: "tap", at: "focus.control", patch: { "focus.control": "pause", "focus.timer": "45:00 · Focusing" }, say: "Start focusing." },
              { do: "set", patch: { "focus.timer": "31:12 · Focusing" } },
              { do: "wait", ms: 500 },
              { do: "tap", at: "focus.control", patch: { "focus.control": "resume", "focus.timer": "31:12 · Paused" }, say: "Pause: the clock stops counting focus." },
              { do: "wait", ms: 500 },
              { do: "tap", at: "focus.control", patch: { "focus.control": "pause", "focus.timer": "31:10 · Focusing" }, say: "Resume where you left off." },
              { do: "wait", ms: 400 },
            ],
            hold: 1.5,
          },
          {
            kind: "form",
            title: "Minimize it, finish it",
            text: "Close the workspace and the session keeps running in a capsule beside the dock; it opens as the same session. When the time is up, finish it.",
            tags: ["Simulated"],
            camera: "focus",
            actions: [
              { do: "tap", at: "focus.minimized", patch: { "focus.minimized": true }, say: "Minimized: still running." },
              { do: "wait", ms: 600 },
              { do: "tap", at: "focus.minimized", patch: { "focus.minimized": false }, say: "Back to the same session." },
              { do: "set", patch: { "focus.timer": "0:00 · Time's up", "focus.control": "finish" } },
              { do: "tap", at: "focus.control", patch: { "focus.measured": "45 minutes focused · 0 min paused" }, say: "Finish." },
              { do: "wait", ms: 400 },
            ],
            hold: 1.5,
          },
        ],
      },
      {
        id: "accomplish",
        label: "Accomplish",
        scenes: [
          {
            kind: "form",
            title: "Decide about the journal",
            text: "You see the subject's time before and after. Only what the timer measured is added, only when you confirm, and only once. Or keep it in Focus history only.",
            tags: ["Simulated"],
            camera: "focus",
            actions: [
              { do: "point", at: "focus.measured", say: "What the timer measured." },
              { do: "set", patch: { "focus.journal": "3 h 0 min → 3 h 45 min" } },
              { do: "point", at: "focus.journal", say: "Your journal, before and after." },
              { do: "save", at: "focus.save", say: "Add 45 minutes to Journal." },
              { do: "wait", ms: 500 },
            ],
            hold: 1.5,
          },
          {
            kind: "ecosystem",
            title: "One record, read everywhere",
            text: "The journal keeps the minutes; the rest of DoOrDie reads the journal, so nothing is counted twice.",
            source: { title: "Polity · 45 min", icon: "NotebookPen", lines: ["Deep concentration session", "Added to today's journal"] },
            links: [
              { module: "Daily Journal", icon: "NotebookPen", kind: "automatic", before: "Polity 3 h 0 min", after: "Polity 3 h 45 min", detail: "The session's minutes are added to the subject's study for the day, with a marker so it's never added twice." },
              { module: "Short Term Goals", icon: "Target", kind: "derived", after: "Study goals count the new minutes", detail: "Goals measured from the journal recalculate from it." },
              { module: "My Habits", icon: "ListChecks", kind: "derived", after: "A study habit reads the day's total", detail: "Connected habits check the journal; nothing is ticked twice." },
              { module: "Roadmap", icon: "Route", kind: "explicit", after: "Linked only if you tick it", detail: "A chosen activity is linked or marked complete only when you say so." },
            ],
          },
          { kind: "finale", title: "That's Focus Mode", text: "Choose. Focus. Accomplish.", recap: ["Choose how to study; a subject can wait.", "Pause, minimize, come back: it keeps measuring.", "Confirm, and the journal gets the minutes once."] },
        ],
      },
    ],
  };
}

/* ── Project Echo ─────────────────────────────────────────────── */

/**
 * A simulated entry (Project FLOW: Tell → Review → Done): nothing here
 * listens, transcribes, reads the account's records or writes one. The
 * figures are the example's own (Polity at 1 h 30 min today, 2.0 L of
 * water), and the outcome is the demo's honest one: recorded in the demo,
 * never "synced" or "verified in your account".
 */
function echo(): Definition {
  return {
    initial: {
      "echo.mode": "voice",
      "echo.text": "",
      "echo.read": "idle",
      "echo.answer": "",
      "echo.study": "—",
      "echo.revision": "—",
      "echo.water": "—",
      "echo.health": false,
      "echo.outcome": "Nothing saved yet",
    },
    chapters: [
      {
        id: "tell",
        label: "Tell",
        scenes: [
          {
            kind: "form",
            title: "How was your study day?",
            text: "Speak or type. Voice is recognised on this device, in English, after a one-time download you agree to first. Typing works straight away, in English, Hindi or Hinglish.",
            tags: ["Your choice"],
            camera: "focus",
            actions: [
              { do: "pick", at: "echo.mode", value: "typed", say: "I'd rather type: nothing to install." },
              { do: "type", at: "echo.text", text: "Studied two more hours of Polity, revised Fedralism and drank a litre of water", say: "What you accomplished, in your own words." },
              { do: "wait", ms: 400 },
            ],
            hold: 1.5,
          },
          {
            kind: "form",
            title: "Check the words, then review",
            text: "The words stay yours: change one and anything prepared from the old words is set aside. Review changes reads them against your records; nothing is saved yet.",
            tags: ["Simulated"],
            camera: "focus",
            actions: [
              { do: "point", at: "echo.text", say: "Check the words." },
              { do: "tap", at: "echo.read", patch: { "echo.read": "read", "echo.study": "1 h 30 min → 3 h 30 min · Adding 2 h", "echo.water": "Needs your permission" }, say: "Review changes." },
              { do: "wait", ms: 400 },
            ],
            hold: 1.5,
          },
        ],
      },
      {
        id: "review",
        label: "Review",
        scenes: [
          {
            kind: "form",
            title: "One question at a time",
            text: "When a name could be more than one of your records, Echo asks, offering only what your records hold. It never guesses a record for you, and you can leave a change out.",
            tags: ["Your choice"],
            camera: "focus",
            actions: [
              { do: "pick", at: "echo.answer", value: "federalism", say: "Federalism, the topic you meant." },
              { do: "set", patch: { "echo.revision": "Adding: Federalism" } },
              { do: "wait", ms: 400 },
            ],
            hold: 1.5,
          },
          {
            kind: "form",
            title: "Private readings, asked when needed",
            text: "Health readings and the diary are private. Echo asks only when a change needs them, says why and for how long, and the permission ends when Echo closes.",
            tags: ["Your choice"],
            camera: "focus",
            actions: [
              { do: "tap", at: "echo.health", patch: { "echo.health": true, "echo.water": "2.0 L → 3.0 L · Adding 1 L" }, say: "Allow health readings." },
              { do: "point", at: "echo.study", say: "What's there now, and what it would be." },
              { do: "wait", ms: 400 },
            ],
            hold: 1.5,
          },
          {
            kind: "form",
            title: "Confirm once",
            text: "Every change starts selected; untick anything that's wrong. Nothing is saved until you press Confirm, and nothing you say can press it.",
            tags: ["Simulated"],
            camera: "focus",
            actions: [
              { do: "save", at: "echo.save", result: { "echo.study": "Recorded in demo", "echo.revision": "Recorded in demo", "echo.water": "Recorded in demo", "echo.outcome": "Your progress is recorded. 3 changes recorded in the demo." }, say: "Confirm and save 3 changes." },
              { do: "wait", ms: 500 },
            ],
            hold: 1.5,
          },
        ],
      },
      {
        id: "done",
        label: "Done",
        scenes: [
          {
            kind: "form",
            title: "Understand the outcome",
            text: "Echo says exactly how far each change went: recorded in the demo here; on a real account, saved on this device, synced, or verified. A partial save lists what's left, and nothing applies twice.",
            tags: ["Simulated"],
            camera: "focus",
            actions: [
              { do: "point", at: "echo.outcome", say: "Recorded in the demo, and only the sample records." },
              { do: "wait", ms: 500 },
            ],
            hold: 1.5,
          },
          {
            kind: "ecosystem",
            title: "Each change lands where it belongs",
            text: "Echo writes through the same rules as the pages themselves, so whatever reads those records follows.",
            source: { title: "Three changes", icon: "Sparkles", lines: ["Polity: 2 h more today", "Federalism revised", "Water: 1 L more today"] },
            links: [
              { module: "Daily Journal", icon: "NotebookPen", kind: "automatic", before: "Polity 1 h 30 min", after: "Polity 3 h 30 min", detail: "The study time goes to today's journal, as the journal form would save it." },
              { module: "My Health", icon: "HeartPulse", kind: "automatic", before: "Water 2.0 L", after: "Water 3.0 L", detail: "Today's reading changes, because you allowed health readings." },
              { module: "Short Term Goals", icon: "Target", kind: "derived", after: "Study goals count the new hours", detail: "Goals measured from the journal recalculate from it." },
              { module: "My Habits", icon: "ListChecks", kind: "derived", after: "Connected habits read the day", detail: "A habit that fills in from the journal or My Health reads the new figures by itself." },
            ],
          },
          { kind: "finale", title: "That's Echo", text: "Tell. Review. Done.", recap: ["Speak on this device, or type.", "Answer what it asks, and check every change.", "One Confirm, and only what you selected."] },
        ],
      },
    ],
  };
}

/* ── the builder ──────────────────────────────────────────────── */

export function buildDefinition(id: WalkthroughId, world: DemoWorld, prefs: DemoPrefs): Definition {
  switch (id) {
    case "home": return home(world);
    case "daily-capture": return dailyCapture(world, prefs);
    case "focus": return focus();
    case "echo": return echo();
    case "journal": return journal(world);
    case "goals": return goals(world);
    case "habits": return habits(world);
    case "roadmap": return roadmap(world, prefs);
    case "subjects": return subjects(world);
    case "revision": return revision(world);
    case "life": return life(world, prefs);
    case "sleep": return sleep(world, prefs);
    case "mocks": return mocks();
    case "current-affairs": return currentAffairs();
    case "library": return library();
    case "mistakes": return mistakes();
    case "diary": return diary();
    case "performance-review": return performanceReview(world);
    case "coach": return coach(world);
    case "knowledge-graph": return knowledgeGraph();
    case "feedback": return feedback();
    case "product-review": return productReview();
  }
}
