import type { Chapter, DemoValues } from "../types";
import type { DemoWorld } from "../fixtures";
import {
  MISTAKE_LADDER,
  mockLesson,
  mockScore,
  practiceMastery,
  revisionLadder,
  revisionOutcomes,
  simpleOutcomes,
  subjectsOutcomes,
  syllabusTopics,
} from "../outcomes";
import { chosen, filled, list, num, numberBetween, text } from "../practice";
import type { Definition } from "./shared";
import { recentPeriods } from "../../performance";
import { addDays } from "../../roadmap";
import { formatDate, round } from "../../utils";
import type { TopicStatus } from "../../types";

/* ════════════════════════════════════════════════════════════════
   PROJECT LUMEN KNOWLEDGE — study and analytics
   Subject Progress, Revision, Mock Analytics, the Mistake Tracker,
   Current Affairs, the Library, Performance Review, the Study Coach, the
   Knowledge Graph, and the two help surfaces. Shorter lessons, each with
   its own picture where one explains the idea (the revision ladder, what
   a mock's score hides), and a practice on the real rules.
   ════════════════════════════════════════════════════════════════ */

const PAPER_LABEL: Record<string, string> = { GS1: "General Studies I", GS2: "General Studies II", GS3: "General Studies III", GS4: "Ethics (GS IV)" };

/* ── Subject Progress ─────────────────────────────────────────── */

export function subjects(w: DemoWorld): Definition {
  const initial: DemoValues = { "subject.name": "", "subject.paper": "GS1", "subject.topic": "", "subject.status": "untouched", "subject.confidence": 0 };
  const learning = practiceMastery("Ancient Indian History", "The Mauryan Empire", "learning");
  const chapters: Chapter[] = [
    {
      id: "build",
      label: "Build it",
      scenes: [
        {
          kind: "form",
          title: "Add a subject",
          text: "Give it a name and choose its paper. That's all a subject needs.",
          tags: ["Required"],
          camera: "focus",
          actions: [
            { do: "type", at: "subject.name", text: "Ancient Indian History", say: "A subject." },
            { do: "pick", at: "subject.paper", value: "GS1", say: "Its paper." },
          ],
          hold: 1,
        },
        {
          kind: "form",
          title: "Add topics as you go",
          text: "Mark each topic as you study it. Its confidence rises with it.",
          tags: ["Your choice"],
          camera: "focus",
          actions: [
            { do: "type", at: "subject.topic", text: "The Mauryan Empire", say: "A topic." },
            { do: "pick", at: "subject.status", value: "learning", say: "Learning." },
            { do: "set", patch: { "subject.confidence": learning.confidence } },
            { do: "point", at: "subject.confidence", say: `At least ${learning.confidence}% once you're learning it.` },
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
          title: "Studied, then mastered",
          text: "Finishing a topic in the journal moves it forward here. Revising it raises its confidence.",
          source: { title: "Ancient Indian History", icon: "Layers", lines: ["The Mauryan Empire · Learning"] },
          links: subjectsOutcomes(w),
        },
        {
          kind: "finale",
          title: "Your syllabus has its first topic.",
          text: "Add subjects and topics, and watch them move from untouched to mastered.",
          recap: ["A subject needs a name and a paper.", "Topics move from untouched to mastered.", "The journal and revision move them for you."],
        },
      ],
    },
  ];
  return {
    initial,
    chapters,
    practice: {
      title: "Your turn: start a subject.",
      text: "A subject, its first topic, and where it stands. Nothing is saved to your account.",
      initial,
      steps: [
        { id: "name", at: "subject.name", input: "text", title: "Name the subject", text: "Any subject you're preparing.", example: { label: "Internal Security", value: "Internal Security" }, check: filled("subject.name", "Give the subject a name, like “Internal Security”.") },
        { id: "paper", at: "subject.paper", input: "select", optional: true, title: "Which paper?", text: "Choose the paper it belongs to." },
        { id: "topic", at: "subject.topic", input: "text", title: "Add its first topic", text: "One topic is enough to start.", example: { label: "Cyber security", value: "Cyber security" }, check: filled("subject.topic", "Add one topic, like “Cyber security”.") },
        {
          id: "status",
          at: "subject.status",
          input: "segmented",
          title: "Where does it stand?",
          text: "Pick the status that's true today.",
          check: chosen("subject.status", "Choose a status."),
          effect: (v) => ({ "subject.confidence": practiceMastery(text(v["subject.name"]), text(v["subject.topic"]), (text(v["subject.status"]) || "untouched") as TopicStatus).confidence }),
        },
        { id: "save", at: "subject.save", input: "press", title: "Add subject", text: "Press it to add. In practice, nothing is saved." },
      ],
      result: (v) => {
        const name = text(v["subject.name"]).trim();
        const m = practiceMastery(name, text(v["subject.topic"]), (text(v["subject.status"]) || "untouched") as TopicStatus);
        return {
          title: "Your syllabus has its first topic.",
          text: `${name} · ${PAPER_LABEL[text(v["subject.paper"])] ?? "General Studies I"} · ${m.mastery}% mastery.`,
          links: [
            { module: "Subject Progress", icon: "Layers", kind: "automatic", after: `${name} · ${m.mastery}% mastery`, detail: "Mastery is the average confidence across a subject's topics." },
            ...subjectsOutcomes(w).slice(1),
          ],
        };
      },
    },
  };
}

/* ── Revision ─────────────────────────────────────────────────── */

export function revision(w: DemoWorld): Definition {
  const ladder = revisionLadder(w);
  const recalled = revisionOutcomes(w, true);
  const initial: DemoValues = { "revision.topic": `${ladder.topic} · Polity & Governance`, "revision.result": "", "revision.done": false, "revision.next": "Revise it, and the next date is set for you." };
  return {
    initial,
    chapters: [
      {
        id: "revise",
        label: "Revise",
        scenes: [
          {
            kind: "form",
            title: "Open what's due",
            text: "Topics due today wait at the top. Revise one, then say how it went.",
            tags: ["Required"],
            camera: "focus",
            actions: [
              { do: "point", at: "revision.topic", say: "Due today." },
              { do: "pick", at: "revision.result", value: "recalled", say: "You remembered it." },
              { do: "set", patch: { "revision.next": ladder.recalled.label } },
              { do: "point", at: "revision.next", say: "The next date moves out." },
            ],
            hold: 1.2,
          },
          {
            kind: "visual",
            title: "Recall pushes it further",
            text: "Recalled moves the next revision further out. Forgot brings it back tomorrow.",
            seconds: 5,
            visual: { type: "memory", topic: ladder.topic, ladder: ladder.ladder, at: ladder.at, recalled: ladder.recalled, forgot: ladder.forgot, note: "1, 3, 7, 14, 30, then 60 days" },
          },
        ],
      },
      {
        id: "connected",
        label: "Connected",
        scenes: [
          {
            kind: "ecosystem",
            title: "One revision, three updates",
            text: "Your answer reschedules the topic, credits the subject and counts for your habit.",
            source: { title: ladder.topic, icon: "Repeat", lines: ["Due today", "Recalled"] },
            links: recalled,
          },
          {
            kind: "finale",
            title: "Now you know how revision works.",
            text: "Revise what's due, say how it went, and the schedule moves itself.",
            recap: ["Due and overdue topics come first.", "Recalled or Forgot sets the next date.", "A recall raises the topic's confidence."],
          },
        ],
      },
    ],
    practice: {
      title: "Your turn: revise a topic.",
      text: `${ladder.topic} is due today. Say how it went. Nothing is saved to your account.`,
      initial,
      steps: [
        {
          id: "result",
          at: "revision.result",
          input: "segmented",
          title: "How much could you remember?",
          text: "Be honest. Either answer is useful.",
          check: chosen("revision.result", "Choose Recalled or Forgot."),
          effect: (v) => ({ "revision.next": text(v["revision.result"]) === "recalled" ? ladder.recalled.label : ladder.forgot.label }),
        },
        { id: "record", at: "revision.record", input: "press", title: "Record it", text: "Press it to record. In practice, nothing is saved." },
      ],
      result: (v) => {
        const ok = text(v["revision.result"]) === "recalled";
        return {
          title: ok ? "Recalled. See you in a while." : "Forgot. That's what revision is for.",
          text: ok ? `${ladder.recalled.label}. Each recall moves it further out.` : `${ladder.forgot.label}. It starts again at one day, so it sticks.`,
          links: revisionOutcomes(w, ok),
          visual: { type: "memory", topic: ladder.topic, ladder: ladder.ladder, at: ladder.at, recalled: ladder.recalled, forgot: ladder.forgot, note: ok ? "You recalled it" : "You'll see it tomorrow" },
        };
      },
    },
  };
}

/* ── Mock Analytics ───────────────────────────────────────────── */

export function mocks(): Definition {
  const m = mockScore(82, 54);
  const score = (x: ReturnType<typeof mockScore>) => `${round(x.score, 2)}/${x.max} · −${round(x.negative, 2)} for wrong answers`;
  const initial: DemoValues = { "mock.name": "", "mock.type": m.type, "mock.attempted": "", "mock.correct": "", "mock.score": "—" };
  const insight = (x: ReturnType<typeof mockScore>) => ({ type: "insight" as const, attempted: x.attempted, correct: x.correct, wrong: x.wrong, plus: x.plus, minus: x.negative, score: x.score, max: x.max, accuracy: x.accuracy, lesson: mockLesson(x) });
  return {
    initial,
    chapters: [
      {
        id: "log",
        label: "Record",
        scenes: [
          {
            kind: "form",
            title: "Record the test",
            text: "Name it, then how many questions you attempted and got right.",
            tags: ["Required", "Automatic"],
            camera: "focus",
            actions: [
              { do: "type", at: "mock.name", text: "Prelims GS · Mock 12" },
              { do: "type", at: "mock.attempted", text: String(m.attempted), say: "Attempted." },
              { do: "type", at: "mock.correct", text: String(m.correct), say: "Correct." },
              { do: "set", patch: { "mock.score": score(m) } },
              { do: "point", at: "mock.score", say: "The score, worked out for you." },
            ],
            hold: 1.2,
          },
          {
            kind: "visual",
            title: "See what the score hides",
            text: "Wrong answers cost marks. DoOrDie shows exactly how many, so you know where to improve.",
            seconds: 5,
            visual: insight(m),
          },
        ],
      },
      {
        id: "connected",
        label: "Connected",
        scenes: [
          {
            kind: "ecosystem",
            title: "Into your analytics",
            text: "Your score and accuracy trends update, along with what negative marking cost.",
            source: { title: "Mock 12", icon: "BarChart3", lines: [`${round(m.score, 2)} of ${m.max}`, `${m.attempted} attempted · ${m.correct} correct`] },
            links: simpleOutcomes([
              { module: "Mock Analytics", icon: "BarChart3", kind: "automatic", after: "Score and accuracy trends include it", detail: "The trends and the marks lost to negative marking update." },
              { module: "Short Term Goals", icon: "Target", kind: "derived", after: "Goals that count mocks move", detail: "A goal counting mocks taken, or your average score, recounts." },
              { module: "Study Coach", icon: "Sparkles", kind: "derived", after: "Recent mocks inform suggestions", detail: "The coach reads your recent mocks when it suggests what to work on." },
            ]),
          },
          {
            kind: "finale",
            title: "Now you can read a mock clearly.",
            text: "Record a test, and let the numbers tell you what to work on.",
            recap: ["Attempted and correct are enough.", "Negative marking is worked out for you.", "Your trends show if you're improving."],
          },
        ],
      },
    ],
    practice: {
      title: "Your turn: record a mock.",
      text: "A Prelims GS paper of 100 questions. Use your last test's numbers, or any. Nothing is saved.",
      initial: { ...initial, "mock.name": "My last mock" },
      steps: [
        { id: "attempted", at: "mock.attempted", input: "number", min: 1, max: 100, title: "How many did you attempt?", text: "Out of 100 questions.", example: { label: "75", value: "75" }, check: numberBetween("mock.attempted", 1, 100, "Enter how many questions you attempted, up to 100.") },
        {
          id: "correct",
          at: "mock.correct",
          input: "number",
          min: 0,
          max: 100,
          title: "How many were right?",
          text: "The rest of your attempts count as wrong.",
          example: { label: "48", value: "48" },
          check: (v) => {
            const a = num(v["mock.attempted"]) ?? 0;
            const c = num(v["mock.correct"]);
            if (c === null) return "Enter how many you got right.";
            if (c < 0) return "Enter zero or more.";
            if (c > a) return "Correct can't be more than attempted.";
            return null;
          },
          effect: (v) => ({ "mock.score": score(mockScore(num(v["mock.attempted"]) ?? 0, num(v["mock.correct"]) ?? 0)) }),
        },
        { id: "save", at: "mock.save", input: "press", title: "Save mock", text: "Press it to save. In practice, nothing is." },
      ],
      result: (v) => {
        const x = mockScore(num(v["mock.attempted"]) ?? 0, num(v["mock.correct"]) ?? 0);
        return {
          title: "Here's what your mock taught you.",
          text: `${round(x.score, 2)} out of ${x.max}, with ${x.accuracy}% of your attempts right.`,
          visual: insight(x),
          links: simpleOutcomes([{ module: "Mock Analytics", icon: "BarChart3", kind: "automatic", after: "Score and accuracy trends include it", detail: "The trends and the marks lost to negative marking update." }]),
        };
      },
    },
  };
}

/* ── Current Affairs ──────────────────────────────────────────── */

export function currentAffairs(): Definition {
  const initial: DemoValues = { "ca.title": "", "ca.summary": "", "ca.category": "Economy", "ca.tags": [], "ca.prelims": false };
  return {
    initial,
    chapters: [
      {
        id: "note",
        label: "Note",
        scenes: [
          {
            kind: "form",
            title: "Keep a news note",
            text: "A headline and why it matters. A category and tags help you find it again.",
            tags: ["Required", "Optional"],
            camera: "focus",
            actions: [
              { do: "type", at: "ca.title", text: "RBI holds the repo rate at 6.5%" },
              { do: "type", at: "ca.summary", text: "Inflation is easing; growth still needs support." },
              { do: "pick", at: "ca.category", value: "Economy" },
              { do: "tap", at: "ca.tags", patch: { "ca.tags": ["monetary policy", "inflation"] } },
              { do: "tap", at: "ca.prelims", patch: { "ca.prelims": true }, say: "Useful for Prelims." },
              { do: "save", at: "ca.save", say: "Save." },
            ],
            hold: 1.2,
            pause: true,
          },
          {
            kind: "ecosystem",
            title: "Filed, and easy to find",
            text: "Search and the filters find it by headline, tag or category.",
            source: { title: "RBI holds the repo rate", icon: "Newspaper", lines: ["Economy", "monetary policy · inflation"] },
            links: simpleOutcomes([
              { module: "Current Affairs", icon: "Newspaper", kind: "automatic", after: "Search and filters find it", detail: "Find it later by headline, tag or category." },
              { module: "Short Term Goals", icon: "Target", kind: "derived", after: "A goal counting notes moves", detail: "A goal that counts current affairs notes counts it." },
            ]),
          },
          {
            kind: "finale",
            title: "Your first note is filed.",
            text: "Save what matters, and find it in seconds when you revise.",
            recap: ["A headline is all it needs.", "Tags and a category make it findable.", "Mark it for Prelims or Mains."],
          },
        ],
      },
    ],
    practice: {
      title: "Your turn: save a news note.",
      text: "Something you read today, or the example. Nothing is saved to your account.",
      initial,
      steps: [
        { id: "title", at: "ca.title", input: "text", title: "What happened?", text: "The headline, in your own words.", example: { label: "Use an example", value: "Parliament passes the Digital Data Protection Bill" }, check: filled("ca.title", "Write the headline, in a few words.") },
        { id: "summary", at: "ca.summary", input: "textarea", optional: true, title: "Why does it matter?", text: "Optional. One line for your exam." },
        { id: "category", at: "ca.category", input: "select", optional: true, title: "Choose a category", text: "Optional." },
        { id: "tags", at: "ca.tags", input: "chips", optional: true, choices: ["GS2", "GS3", "Prelims", "Mains"], title: "Add a tag or two", text: "Optional. Tap a suggestion, or type your own." },
        { id: "save", at: "ca.save", input: "press", title: "Save", text: "Press it to save. In practice, nothing is." },
      ],
      result: (v) => ({
        title: "Your first note is filed.",
        text: `“${text(v["ca.title"]).trim()}”${list(v["ca.tags"]).length ? `, tagged ${list(v["ca.tags"]).join(", ")}` : ""}.`,
        links: simpleOutcomes([{ module: "Current Affairs", icon: "Newspaper", kind: "automatic", after: "Search and filters find it", detail: "Find it later by headline, tag or category." }]),
      }),
    },
  };
}

/* ── Library ──────────────────────────────────────────────────── */

export function library(): Definition {
  const pct = (cur: number, total: number) => (total > 0 ? Math.min(100, Math.round((cur / total) * 100)) : 0);
  const initial: DemoValues = { "book.title": "", "book.author": "", "book.total": "820", "book.current": "0", "book.progress": 0 };
  return {
    initial,
    chapters: [
      {
        id: "add",
        label: "Add",
        scenes: [
          {
            kind: "form",
            title: "Add a book",
            text: "Its title, and the page you're on. Reaching the last page marks it finished.",
            tags: ["Required", "Automatic"],
            camera: "focus",
            actions: [
              { do: "type", at: "book.title", text: "Indian Polity" },
              { do: "type", at: "book.author", text: "M. Laxmikanth" },
              { do: "type", at: "book.current", text: "310", say: "The page you're on." },
              { do: "set", patch: { "book.progress": pct(310, 820) } },
              { do: "point", at: "book.progress", say: `${pct(310, 820)}% read.` },
              { do: "save", at: "book.save", say: "Save." },
            ],
            hold: 1.2,
            pause: true,
          },
          {
            kind: "ecosystem",
            title: "Progress follows the page",
            text: "Move the page as you read. Finishing it marks the book complete.",
            source: { title: "Indian Polity", icon: "BookOpen", lines: ["Page 310 of 820", `${pct(310, 820)}% read`] },
            links: simpleOutcomes([
              { module: "Library", icon: "BookOpen", kind: "automatic", after: "Progress follows your page", detail: "Reaching the last page marks the book finished." },
              { module: "Short Term Goals", icon: "Target", kind: "conditional", condition: "when you finish it", after: "A books-finished goal counts it", detail: "A goal counting books finished counts it once you finish." },
            ]),
          },
          {
            kind: "finale",
            title: "Your shelf has its first book.",
            text: "Add the books you read, and move the page as you go.",
            recap: ["A title and the page you're on.", "Progress follows the page.", "Finishing a book can count towards a goal."],
          },
        ],
      },
    ],
    practice: {
      title: "Your turn: add a book.",
      text: "A book you're reading, or the example. Nothing is saved to your account.",
      initial: { ...initial, "book.total": "" },
      steps: [
        { id: "title", at: "book.title", input: "text", title: "Which book?", text: "Its title.", example: { label: "Certificate Physical Geography", value: "Certificate Physical Geography" }, check: filled("book.title", "Write the book's title.") },
        { id: "total", at: "book.total", input: "number", min: 1, max: 5000, title: "How many pages?", text: "The last page number.", example: { label: "300", value: "300" }, check: numberBetween("book.total", 1, 5000, "Enter the number of pages, like 300.") },
        {
          id: "current",
          at: "book.current",
          input: "number",
          min: 0,
          max: 5000,
          title: "Which page are you on?",
          text: "Use 0 if you haven't started.",
          check: (v) => {
            const c = num(v["book.current"]);
            if (c === null) return "Enter the page you're on, or 0.";
            if (c < 0) return "Enter zero or more.";
            if (c > (num(v["book.total"]) ?? 0)) return "The page you're on can't be past the last page.";
            return null;
          },
          effect: (v) => ({ "book.progress": pct(num(v["book.current"]) ?? 0, num(v["book.total"]) ?? 0) }),
        },
        { id: "save", at: "book.save", input: "press", title: "Save", text: "Press it to save. In practice, nothing is." },
      ],
      result: (v) => {
        const p = pct(num(v["book.current"]) ?? 0, num(v["book.total"]) ?? 0);
        return {
          title: "Your shelf has its first book.",
          text: `${text(v["book.title"]).trim()} · ${p}% read${p >= 100 ? ", and finished" : ""}.`,
          links: simpleOutcomes([{ module: "Library", icon: "BookOpen", kind: "automatic", after: `${p}% read`, detail: "Move the page as you read. The last page marks it finished." }]),
        };
      },
    },
  };
}

/* ── Mistake Tracker ──────────────────────────────────────────── */

export function mistakes(): Definition {
  const initial: DemoValues = { "mistake.subject": "demo-polity", "mistake.category": "Conceptual", "mistake.topic": "", "mistake.correct": "", "mistake.explanation": "" };
  const ladder = { type: "memory" as const, topic: "Writ jurisdiction", ladder: MISTAKE_LADDER, at: MISTAKE_LADDER[0], recalled: { days: MISTAKE_LADDER[1], label: `Right: next review in ${MISTAKE_LADDER[1]} days` }, forgot: { days: MISTAKE_LADDER[0], label: "Wrong: back tomorrow" }, note: "Three right in a row, and it's mastered" };
  return {
    initial,
    chapters: [
      {
        id: "log",
        label: "Log",
        scenes: [
          {
            kind: "form",
            title: "Write down what went wrong",
            text: "The topic, the right answer, and one line on how you'll remember it.",
            tags: ["Required", "Optional"],
            camera: "focus",
            actions: [
              { do: "pick", at: "mistake.category", value: "Conceptual", say: "Why it happened." },
              { do: "type", at: "mistake.topic", text: "Writ jurisdiction" },
              { do: "type", at: "mistake.correct", text: "High Courts, under Article 226" },
              { do: "type", at: "mistake.explanation", text: "226 is wider than 32: it covers any legal right." },
              { do: "save", at: "mistake.save", say: "Save mistake." },
            ],
            hold: 1.2,
          },
          {
            kind: "visual",
            title: "It comes back until it sticks",
            text: "Each right review pushes the next one further out. A miss brings it back tomorrow.",
            seconds: 4.5,
            visual: ladder,
          },
        ],
      },
      {
        id: "connected",
        label: "Connected",
        scenes: [
          {
            kind: "ecosystem",
            title: "From mistake to lesson",
            text: "Your mistakes come back on a schedule, and count towards a goal if you set one.",
            source: { title: "Writ jurisdiction", icon: "TriangleAlert", lines: ["Conceptual", "High Courts, Article 226"] },
            links: simpleOutcomes([
              { module: "Mistake Tracker", icon: "TriangleAlert", kind: "automatic", after: `Reviews after ${MISTAKE_LADDER.join(", ")} days`, detail: "A right review pushes the next one out; a wrong one brings it back sooner." },
              { module: "Short Term Goals", icon: "Target", kind: "conditional", condition: "when it's mastered", after: "A mistakes-mastered goal counts it", detail: "Three right in a row marks it mastered, and a goal counts it then." },
            ]),
          },
          {
            kind: "finale",
            title: "Every mistake now teaches you something.",
            text: "Write it down once. DoOrDie brings it back until you've got it.",
            recap: ["The topic and the right answer.", "One line on how you'll remember it.", "It returns until it's mastered."],
          },
        ],
      },
    ],
    practice: {
      title: "Your turn: log a mistake.",
      text: "One you made recently, or the example. Nothing is saved to your account.",
      initial,
      steps: [
        { id: "topic", at: "mistake.topic", input: "text", title: "What was it about?", text: "The topic, or the question.", example: { label: "Anti-Defection Law", value: "Anti-Defection Law" }, check: filled("mistake.topic", "Write the topic or the question.") },
        { id: "category", at: "mistake.category", input: "select", optional: true, title: "Why did it happen?", text: "Didn't know it, misremembered it, or a slip." },
        { id: "correct", at: "mistake.correct", input: "text", optional: true, title: "What's the right answer?", text: "Optional, if you know it now.", example: { label: "Tenth Schedule", value: "Tenth Schedule" } },
        { id: "takeaway", at: "mistake.explanation", input: "textarea", optional: true, title: "How will you remember it?", text: "Optional. One line in your own words." },
        { id: "save", at: "mistake.save", input: "press", title: "Save mistake", text: "Press it to save. In practice, nothing is." },
      ],
      result: (v) => ({
        title: "Every mistake now teaches you something.",
        text: `“${text(v["mistake.topic"]).trim()}” will come back for review tomorrow, then further out each time you get it right.`,
        visual: { ...ladder, topic: text(v["mistake.topic"]).trim() || ladder.topic },
        links: simpleOutcomes([{ module: "Mistake Tracker", icon: "TriangleAlert", kind: "automatic", after: `Reviews after ${MISTAKE_LADDER.join(", ")} days`, detail: "A right review pushes the next one out; a wrong one brings it back sooner." }]),
      }),
    },
  };
}

/* ── Performance Review ───────────────────────────────────────── */

export function performanceReview(w: DemoWorld): Definition {
  // Last week, as the review page lists it, so the example never goes stale.
  const lastWeek = recentPeriods("Weekly", w.today, 2)[1];
  const figures = ["31h studied", "6 topics finished", "4 revisions", "Plan: 2 of 4 done"];
  const initial: DemoValues = { "review.figures": figures, "review.well": "", "review.change": "" };
  return {
    initial,
    chapters: [
      {
        id: "write",
        label: "Review",
        scenes: [
          {
            kind: "form",
            title: "The figures are gathered for you",
            text: "Your hours, topics, revisions and plan, from your own records. Nothing to add up.",
            tags: ["Automatic"],
            camera: "focus",
            actions: [{ do: "point", at: "review.figures", say: "From your records." }],
            hold: 1.2,
          },
          {
            kind: "form",
            title: "Reflect, then choose one change",
            text: "Answer what's useful. One thing to do better next week is enough.",
            tags: ["Optional"],
            camera: "focus",
            actions: [
              { do: "type", at: "review.well", text: "Kept to the morning revision every day" },
              { do: "type", at: "review.change", text: "Phone in another room after 9 PM" },
              { do: "save", at: "review.save", say: "Complete review." },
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
            title: "Kept as a record",
            text: "Completing it keeps the week's figures as they were, beside your answers. It never reads your diary.",
            source: { title: `Week of ${lastWeek.label}`, icon: "CalendarCheck", lines: ["Figures gathered", "Your reflection"] },
            links: simpleOutcomes([
              { module: "Performance Review", icon: "CalendarCheck", kind: "automatic", after: "Figures kept beside your answers", detail: "A later change to your records won't change a completed review." },
              { module: "Roadmap", icon: "Route", kind: "derived", after: "Completed plan work is counted", detail: "The review gathers the period's completed plan work." },
            ]),
          },
          {
            kind: "finale",
            title: "Now you know how to look back.",
            text: "Read the figures, reflect, and choose one thing to improve.",
            recap: ["The figures come from your own records.", "Every question is optional.", "One improvement is enough."],
          },
        ],
      },
    ],
    practice: {
      title: "Your turn: review last week.",
      text: "The figures are made up for practice. Your answers aren't saved.",
      initial,
      steps: [
        { id: "well", at: "review.well", input: "textarea", optional: true, title: "What went well?", text: "Optional. One thing is enough." },
        { id: "change", at: "review.change", input: "textarea", title: "What will you change?", text: "One small thing you'll do differently next week.", example: { label: "Use an example", value: "Start revision before breakfast" }, check: filled("review.change", "Write one thing you'll do differently.") },
        { id: "save", at: "review.save", input: "press", title: "Complete review", text: "Press it to finish. In practice, nothing is saved." },
      ],
      result: (v) => ({
        title: "One clear thing to do better.",
        text: `Next week: “${text(v["review.change"]).trim()}”.`,
        links: simpleOutcomes([{ module: "Performance Review", icon: "CalendarCheck", kind: "automatic", after: "Figures kept beside your answers", detail: "A completed review keeps the week as it was." }]),
      }),
    },
  };
}

/* ── Study Coach ──────────────────────────────────────────────── */

export function coach(w: DemoWorld): Definition {
  const initial: DemoValues = {
    // Dated like the coach's own evidence ("Last studied on …"), relative to today.
    "coach.evidence": `Last studied on ${formatDate(addDays(w.today, -12))} · 12 of 18 topics not started`,
    "coach.change": "Add “Economy: inflation” to this week's plan, high priority",
    "coach.confirming": false,
    "coach.confirm": "",
  };
  const links = simpleOutcomes([
    { module: "Roadmap", icon: "Route", kind: "explicit", after: "Only the change shown, when you confirm", detail: "Applying makes exactly the one change the suggestion describes." },
    { module: "Study Coach", icon: "Sparkles", kind: "automatic", after: "Your decision is remembered", detail: "A suggestion you put off or dismiss doesn't keep coming back." },
  ]);
  return {
    initial,
    chapters: [
      {
        id: "act",
        label: "Decide",
        scenes: [
          {
            kind: "form",
            title: "Read the evidence first",
            text: "Every suggestion shows the records behind it, and exactly what it would change.",
            tags: ["Automatic"],
            camera: "focus",
            actions: [
              { do: "point", at: "coach.evidence", say: "The records behind it." },
              { do: "point", at: "coach.change", say: "Exactly what it would do." },
            ],
            hold: 1.2,
          },
          {
            kind: "form",
            title: "Nothing changes until you confirm",
            text: "Apply asks once more. Or put it off, or dismiss it.",
            tags: ["Your choice"],
            camera: "focus",
            actions: [
              { do: "tap", at: "coach.apply", patch: { "coach.confirming": true }, say: "Apply changes…" },
              { do: "pick", at: "coach.confirm", value: "apply", say: "…then confirm." },
            ],
            hold: 1.2,
            pause: true,
          },
          {
            kind: "ecosystem",
            title: "Only what you confirm",
            text: "Applying makes the one change shown. Nothing else moves.",
            source: { title: "Economy, neglected", icon: "Sparkles", lines: ["Evidence shown", "One proposed change"] },
            links,
          },
          {
            kind: "finale",
            title: "Now you know how the coach works.",
            text: "Read the evidence, then decide. It never changes anything unasked.",
            recap: ["Fixed rules, with the figures.", "It never changes your plan unasked.", "Apply, put off or dismiss."],
          },
        ],
      },
    ],
    practice: {
      title: "Your turn: act on a suggestion.",
      text: "A made-up suggestion. Applying it here changes nothing.",
      initial,
      steps: [
        { id: "apply", at: "coach.apply", input: "press", title: "Apply changes", text: "Read the evidence, then press Apply changes.", effect: () => ({ "coach.confirming": true }) },
        {
          id: "confirm",
          at: "coach.confirm",
          input: "segmented",
          title: "Apply these changes?",
          text: "The coach asks once more before anything changes.",
          check: (v) => (text(v["coach.confirm"]) === "apply" ? null : text(v["coach.confirm"]) === "cancel" ? "That's always fine. For this practice, choose Apply changes to see what happens." : "Choose Apply changes, or Not now."),
        },
      ],
      result: () => ({ title: "Applied, in practice.", text: "Only the one change shown would be made. Nothing else moves.", links }),
    },
  };
}

/* ── Knowledge Graph ──────────────────────────────────────────── */

export function knowledgeGraph(w: DemoWorld): Definition {
  const center = "Fundamental Rights";
  const topics = syllabusTopics(w).filter((t) => t.name !== center);
  const search = (q: string) => {
    const s = q.trim().toLowerCase();
    return s ? topics.filter((t) => t.name.toLowerCase().includes(s)).slice(0, 4).map((t) => t.name) : [];
  };
  const initial: DemoValues = { "graph.topic": center, "graph.search": "", "graph.results": [], "graph.target": "" };
  return {
    initial,
    chapters: [
      {
        id: "link",
        label: "Link",
        scenes: [
          {
            kind: "visual",
            title: "Topics are connected",
            text: "Link topics that belong together, even across subjects, and explore the web.",
            seconds: 4.5,
            visual: {
              type: "web",
              center,
              links: [
                { label: "Preamble", subject: "Polity & Governance" },
                { label: "Parliament", subject: "Polity & Governance" },
                { label: "The Mauryan Empire", subject: "Ancient Indian History", fresh: true },
              ],
            },
          },
          {
            kind: "form",
            title: "Connect two topics",
            text: "Open a topic, search for another, and link them.",
            tags: ["Your choice"],
            camera: "focus",
            actions: [
              { do: "point", at: "graph.topic", say: "A topic." },
              { do: "type", at: "graph.search", text: "Preamble" },
              { do: "set", patch: { "graph.results": search("Preamble") } },
              { do: "pick", at: "graph.target", value: "Preamble", say: "The topic to link." },
              { do: "save", at: "graph.link", say: "Create link." },
            ],
            hold: 1.2,
            pause: true,
          },
          {
            kind: "ecosystem",
            title: "A web of topics",
            text: "Both topics show the link. It doesn't change either topic's progress.",
            source: { title: center, icon: "Network", lines: ["Linked to Preamble"] },
            links: simpleOutcomes([
              { module: "Knowledge Graph", icon: "Network", kind: "automatic", after: "Both topics show the link", detail: "The link appears in the graph and in each topic's details." },
              { module: "Subject Progress", icon: "Layers", kind: "manual", after: "No change to progress", detail: "A link changes neither topic's confidence nor its status." },
            ]),
          },
          {
            kind: "finale",
            title: "Now you know how to connect topics.",
            text: "Link what belongs together, and see your syllabus as a web.",
            recap: ["Select a topic.", "Search for another and link it.", "Links never change progress."],
          },
        ],
      },
    ],
    practice: {
      title: "Your turn: link two topics.",
      text: `Link ${center} to another topic from the example syllabus. Nothing is saved.`,
      initial,
      steps: [
        {
          id: "search",
          at: "graph.search",
          input: "text",
          title: "Search for a topic",
          text: "Try a few letters, like “Par” or “Inf”.",
          example: { label: "Parliament", value: "Parliament" },
          check: (v) => (search(text(v["graph.search"])).length ? null : text(v["graph.search"]).trim() ? "No topic matches that here. Try “Parliament” or “Inflation”." : "Type a few letters of a topic."),
          effect: (v) => ({ "graph.results": search(text(v["graph.search"])), "graph.target": "" }),
        },
        { id: "target", at: "graph.target", input: "segmented", title: "Choose the topic to link", text: "Tap the one you meant.", check: chosen("graph.target", "Tap one of the matching topics.") },
        { id: "link", at: "graph.link", input: "press", title: "Create link", text: "Press it to link them. In practice, nothing is saved." },
      ],
      result: (v) => {
        const target = text(v["graph.target"]);
        const t = topics.find((x) => x.name === target);
        return {
          title: "Two topics, now connected.",
          text: `${center} and ${target} are linked${t && t.subject !== "Polity & Governance" ? `, across two subjects` : ""}.`,
          visual: { type: "web", center, links: [{ label: "Preamble", subject: "Polity & Governance" }, { label: target, subject: t?.subject ?? "", fresh: true }].filter((l, i, a) => a.findIndex((x) => x.label === l.label) === i) },
          links: simpleOutcomes([{ module: "Knowledge Graph", icon: "Network", kind: "automatic", after: "Both topics show the link", detail: "The link appears in the graph and in each topic's details." }]),
        };
      },
    },
  };
}

/* ── Help & feedback ──────────────────────────────────────────── */

export function feedback(): Definition {
  const initial: DemoValues = { "feedback.topic": "suggestion", "feedback.message": "", "feedback.details": true };
  return {
    initial,
    chapters: [
      {
        id: "send",
        label: "Send",
        scenes: [
          {
            kind: "form",
            title: "Tell the team, in a few words",
            text: "Choose what it's about and write your message. A screenshot helps, if you have one.",
            tags: ["Required", "Optional"],
            camera: "focus",
            actions: [
              { do: "pick", at: "feedback.topic", value: "feature", say: "An idea." },
              { do: "type", at: "feedback.message", text: "It would help if the Roadmap could repeat a week." },
              { do: "point", at: "feedback.details", say: "Technical details help with bugs. Your choice." },
            ],
            hold: 1.2,
            pause: true,
          },
          {
            kind: "finale",
            title: "Now you know how to reach us.",
            text: "Write whenever something's on your mind. A person reads every message.",
            recap: ["A problem, an idea or a question.", "A screenshot if it helps.", "You choose whether to include technical details."],
          },
        ],
      },
    ],
    practice: {
      title: "Your turn: write a message.",
      text: "This is practice: nothing is sent to anyone.",
      initial,
      steps: [
        { id: "topic", at: "feedback.topic", input: "segmented", optional: true, title: "What's it about?", text: "A bug, an idea or a suggestion." },
        { id: "message", at: "feedback.message", input: "textarea", title: "Your message", text: "In your own words. Short is fine.", check: filled("feedback.message", "Write a few words about it.") },
        { id: "send", at: "feedback.send", input: "press", title: "Send to the team", text: "Press it. In practice, nothing is sent." },
      ],
      result: () => ({ title: "That's all it takes.", text: "Nothing was sent: this was practice. A real message goes straight to the team.", links: [] }),
    },
  };
}

/* ── Review DoOrDie ───────────────────────────────────────────── */

export function productReview(): Definition {
  const initial: DemoValues = { "product.rating": 0, "product.headline": "", "product.public": false };
  return {
    initial,
    chapters: [
      {
        id: "review",
        label: "Review",
        scenes: [
          {
            kind: "form",
            title: "Only if you'd like to",
            text: "Rate DoOrDie and add a headline. Sharing is off unless you turn it on.",
            tags: ["Your choice"],
            camera: "focus",
            actions: [
              { do: "tap", at: "product.rating", patch: { "product.rating": 4 }, say: "Your rating." },
              { do: "type", at: "product.headline", text: "One place for my whole preparation" },
              { do: "point", at: "product.public", say: "Public only if you choose." },
            ],
            hold: 1.2,
            pause: true,
          },
          {
            kind: "finale",
            title: "Your review, on your terms.",
            text: "Say what helped, and choose exactly what may be shared.",
            recap: ["Rate it, and say what helped.", "Nothing is public unless you choose.", "You can change either permission later."],
          },
        ],
      },
    ],
    practice: {
      title: "Your turn: try the review form.",
      text: "This is practice: nothing is sent or published.",
      initial,
      steps: [
        { id: "rating", at: "product.rating", input: "rating", title: "Your rating", text: "Any rating is welcome, honest is best.", check: (v) => ((num(v["product.rating"]) ?? 0) > 0 ? null : "Tap a number from 1 to 5.") },
        { id: "headline", at: "product.headline", input: "text", optional: true, title: "A headline", text: "Optional. A few words." },
        { id: "public", at: "product.public", input: "toggle", optional: true, title: "Share it publicly?", text: "Off unless you choose. You can change it later." },
        { id: "send", at: "product.send", input: "press", title: "Send review", text: "Press it. In practice, nothing is sent or published." },
      ],
      result: (v) => ({ title: "That's how a review works.", text: v["product.public"] ? "You chose to share it. In practice, nothing was published." : "You kept it private. In practice, nothing was sent.", links: [] }),
    },
  };
}
