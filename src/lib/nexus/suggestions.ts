import type { ISODate } from "../types";
import { formatDate, round } from "../utils";
import { learningMemory, recommendations, type AwarenessData, type AwarenessPermissions, type EchoAction, type LearningMemory } from "./awareness";

/* ════════════════════════════════════════════════════════════════
   PROJECT NEXUS — what Echo says when it opens
   A greeting that mentions the records only when they say something
   (yesterday's topic and today's revision of it, yesterday's subject),
   up to three suggestions each with the reason it comes from, the four
   things Echo does most, and the catalogue behind "Discover Echo".
   Every example in the catalogue is run by a test
   (tests/nexus-discover.test.ts): nothing is advertised that doesn't
   work. A new account gets the same examples, written with the
   syllabus every account starts with.
   ════════════════════════════════════════════════════════════════ */

export interface Greeting {
  title: string;
  /** One line from the records, or null when they have nothing to say yet. */
  line: string | null;
  /** Whether the line came from the account's own records. */
  personal: boolean;
}

const list = (names: string[]) => (names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);
const hours = (h: number) => `${round(h, 1)} ${round(h, 1) === 1 ? "hour" : "hours"}`;

export function greetingOf(m: LearningMemory): Greeting {
  if (m.revisitToday.length) {
    const many = m.revisitToday.length > 1;
    return { title: "Pick up where you left off.", line: `Yesterday you completed ${list(m.revisitToday.slice(0, 2))}. ${many ? "Their" : "Its"} first revision is due today.`, personal: true };
  }
  if (m.yesterday && m.yesterday.subjects.length) {
    return { title: "Ready to continue your preparation?", line: `Yesterday you studied ${list(m.yesterday.subjects.slice(0, 2).map((s) => s.name))} for ${hours(m.yesterday.hours)}.`, personal: true };
  }
  if (m.overdue + m.dueToday > 0) {
    const n = m.overdue + m.dueToday;
    return { title: "What would you like to accomplish today?", line: `${n} ${n === 1 ? "topic is" : "topics are"} due for revision.`, personal: true };
  }
  if (m.lastStudied) {
    return { title: "Welcome back.", line: `Your last recorded study day was ${formatDate(m.lastStudied.date)}.`, personal: true };
  }
  return { title: "What would you like to accomplish today?", line: null, personal: false };
}

export interface SuggestionCard {
  id: string;
  title: string;
  reason: string;
  action: EchoAction;
}

/**
 * Up to three suggestions, the most useful first, each from the records with
 * its reason. A new account, with nothing recorded, gets ways to begin.
 */
export function suggestionCards(data: AwarenessData, today: ISODate, permissions: AwarenessPermissions, max = 3): SuggestionCard[] {
  const m = learningMemory(data, today, permissions);
  const out: SuggestionCard[] = [];
  const add = (c: SuggestionCard) => {
    if (out.length < max && !out.some((x) => x.id === c.id)) out.push(c);
  };
  for (const topic of m.revisitToday.slice(0, 1)) {
    add({ id: `revisit:${topic}`, title: `Revise ${topic}`, reason: "You completed it yesterday, and its first revision is due today.", action: { id: "revisit", label: "Tell Echo when it's done", kind: "compose", text: `I revised ${topic} today` } });
  }
  const top = m.yesterday?.subjects[0];
  if (top && top.name) {
    add({
      id: `continue:${top.id}`,
      title: `Continue yesterday's ${top.name} preparation`,
      reason: `Yesterday's journal has ${hours(top.hours)} of ${top.name}.`,
      action: { id: "continue", label: `Focus on ${top.name}`, kind: "focus", focus: { subjectId: top.id, topicId: null, minutes: 45, objective: `Continue ${top.name}` } },
    });
  }
  for (const r of recommendations(data, today, permissions)) {
    if (r.id === "revise" && m.revisitToday.length && m.overdue + m.dueToday <= m.revisitToday.length) continue;
    add({ id: `rec:${r.id}`, title: r.title, reason: r.reason, action: r.action });
  }
  const recordedToday = data.journal.some((e) => e.date === today && (e.totalHours > 0 || (e.completedTopics ?? []).length > 0));
  if (!recordedToday && m.hasAnyRecord) {
    add({ id: "record-today", title: "Record today's activities", reason: "Nothing is recorded for today yet.", action: { id: "record", label: "Start with what you studied", kind: "compose", text: "Today I studied " } });
  }
  if (!m.hasAnyRecord) {
    add({ id: "begin-record", title: "Tell Echo what you studied today", reason: "It goes into your journal and your subject progress.", action: { id: "begin-record", label: "Try it", kind: "compose", text: "Today I studied Polity for two hours" } });
    add({ id: "begin-goal", title: "Set your first goal", reason: "Echo sets it up to track itself from what you record.", action: { id: "begin-goal", label: "Try it", kind: "compose", text: "I want to study 30 hours this week" } });
    add({ id: "begin-ask", title: "See what Echo can do", reason: "Records, goals, habits, health, revision and questions about your progress.", action: { id: "discover", label: "Discover Echo", kind: "link", href: "#discover" } });
  }
  return out;
}

/* ── the catalogue ─────────────────────────────────────────── */

export type CapabilityId = "daily" | "goals" | "habits" | "health" | "topics" | "planning" | "progress" | "focus" | "library";

export interface DiscoverExample {
  text: string;
  /** What it does, in a few words. */
  does: string;
  /** "record" and "create" go to review before anything is saved; "ask" only reads. */
  kind: "record" | "create" | "ask";
}

export interface DiscoverCategory {
  id: CapabilityId;
  title: string;
  summary: string;
  examples: DiscoverExample[];
}

/** The names an account's examples are written with: its own when it has them, the starting syllabus's otherwise. */
export interface ExampleNames {
  subject: string;
  subject2: string;
  topic: string;
  topicSubject: string;
  revisionTopic: string;
  book: string | null;
}

export function exampleNames(data: Pick<AwarenessData, "journal" | "subjects" | "revisions" | "books">, today: ISODate): ExampleNames {
  const recent = [...data.journal].filter((e) => e.date <= today).sort((a, b) => b.date.localeCompare(a.date));
  const studied: string[] = [];
  for (const e of recent) for (const b of e.blocks ?? []) if (b?.subjectId && !studied.includes(b.subjectId)) studied.push(b.subjectId);
  const subjects = data.subjects.filter((s) => s.name.length <= 26);
  const byId = (id: string) => subjects.find((s) => s.id === id);
  const s1 = byId(studied[0] ?? "") ?? subjects.find((s) => /polity/i.test(s.name)) ?? subjects[0];
  const s2 = byId(studied[1] ?? "") ?? subjects.find((s) => s !== s1 && /history/i.test(s.name)) ?? subjects.find((s) => s !== s1);
  const topicOf = (s: (typeof subjects)[number] | undefined) => s?.topics.find((t) => t.status === "learning" && t.name.length <= 30) ?? s?.topics.find((t) => t.status === "untouched" && t.name.length <= 30) ?? s?.topics[0];
  const topic = topicOf(s1);
  const queued = [...data.revisions].sort((a, b) => a.nextDue.localeCompare(b.nextDue)).find((r) => r.topic.length <= 30);
  const book = data.books.find((b) => b.status === "Reading" && b.title.length <= 30) ?? null;
  return {
    subject: s1?.name ?? "Polity",
    subject2: s2?.name ?? "Modern History",
    topic: topic?.name ?? "Fundamental Rights",
    topicSubject: s1?.name ?? "Polity",
    // Another topic than the one the completion example finishes, so the two examples never meet.
    revisionTopic: queued?.topic ?? s2?.topics.find((t) => t.name.length <= 30 && t.name !== topic?.name)?.name ?? "Parliament",
    book: book?.title ?? null,
  };
}

export function discoverCatalogue(names: ExampleNames): DiscoverCategory[] {
  const n = names;
  return [
    {
      id: "daily",
      title: "Daily activities",
      summary: "Say what you did; Echo files it in your journal.",
      examples: [
        { text: `Today I studied ${n.subject} for two hours`, does: "Study time in Daily Journal", kind: "record" },
        { text: `I studied ${n.subject2} for 90 minutes and revised ${n.revisionTopic}`, does: "Two records from one sentence", kind: "record" },
        { text: `Yesterday I studied ${n.subject2} for two more hours`, does: "Adds to a day already recorded", kind: "record" },
      ],
    },
    {
      id: "goals",
      title: "Goals",
      summary: "Set a target; Echo connects it to the records that measure it.",
      examples: [
        { text: "I want to study 30 hours this week", does: "A study goal, measured from your journal", kind: "create" },
        { text: "Set a goal to finish 10 topics this month", does: "A syllabus goal that counts finished topics", kind: "create" },
        { text: "I want to run 30 km this week", does: "A Health goal kept by My Health", kind: "create" },
      ],
    },
    {
      id: "habits",
      title: "Habits",
      // A habit Echo sets up is ticked off by hand (habits.habit.source isn't Echo's to set): said so, never promised otherwise.
      summary: "Start a routine you tick off each day. Connecting a habit to your records is done on My Habits.",
      examples: [
        { text: "Create a habit to revise every day", does: "A daily revision habit you tick off", kind: "create" },
        { text: "Create a habit to meditate for 10 minutes every day", does: "A daily meditation habit you tick off", kind: "create" },
      ],
    },
    {
      id: "health",
      title: "Health",
      summary: "Runs, walks, sleep, water, meditation and screen time, in My Health.",
      examples: [
        { text: "I ran 4 km today", does: "A run, and every running goal and habit with it", kind: "record" },
        { text: "I drank 2 litres of water today", does: "Water for today", kind: "record" },
        { text: "I meditated for 15 minutes today", does: "Meditation time", kind: "record" },
      ],
    },
    {
      id: "topics",
      title: "Topics and revision",
      summary: "Finish topics, revise them and keep the revision queue honest.",
      examples: [
        { text: `I completed ${n.topic} in ${n.topicSubject} today`, does: "Credits the syllabus and schedules its first revision", kind: "record" },
        { text: `I revised ${n.revisionTopic} today`, does: "A revision pass, on the queue when it's due", kind: "record" },
        { text: `Add a topic called Basic Structure Doctrine to ${n.subject}`, does: "A new topic in Subject Progress", kind: "create" },
      ],
    },
    {
      id: "planning",
      title: "Planning",
      summary: "Plans and activities on your Roadmap.",
      examples: [
        { text: "Create a weekly plan for this week", does: "This week's plan on the Roadmap", kind: "create" },
        { text: `Add ${n.subject2} revision to this week's Roadmap`, does: "An activity in this week's plan, once it exists", kind: "create" },
      ],
    },
    {
      id: "progress",
      title: "Progress",
      summary: "Ask about your own records. Questions never change anything.",
      examples: [
        { text: "How much have I studied this week?", does: "Hours by subject, from your journal", kind: "ask" },
        { text: "Which topics are due for revision?", does: "Your revision queue, overdue first", kind: "ask" },
        { text: "Which goals are falling behind?", does: "Goals behind their pace, and what would reach them", kind: "ask" },
        { text: `How many ${n.subject} topics have I revised this week?`, does: "Topics and passes, from the pass history", kind: "ask" },
      ],
    },
    {
      id: "focus",
      title: "Focus",
      summary: "Ask what to work on; Echo prepares a Focus session you start.",
      examples: [
        { text: "What should I focus on next?", does: "The most pressing work in your records, and why", kind: "ask" },
        { text: "What should I study next? I have 45 minutes", does: "A 45-minute Focus session, ready to start", kind: "ask" },
      ],
    },
    {
      id: "library",
      title: "Library and other records",
      summary: "Books, mocks, mistakes and current affairs.",
      examples: [
        ...(n.book ? [{ text: `I read 30 pages of ${n.book}`, does: "Moves the book's page on", kind: "record" as const }] : []),
        { text: "I took a Prelims GS mock today called Test 15 and scored 92 out of 200", does: "A mock in Mock Tests", kind: "record" },
        { text: "Add a book titled Geography of India by Majid Husain with 650 pages", does: "A book in your Library", kind: "create" },
        { text: "Add a current affairs note titled Semiconductor Mission. File it under science and technology.", does: "An item in Current Affairs", kind: "create" },
      ],
    },
  ];
}

/** The four things Echo does most, for the welcome screen. */
export const SHORTCUTS: { id: CapabilityId; label: string; hint: string }[] = [
  { id: "daily", label: "Record my day", hint: "Study, topics, revision" },
  { id: "goals", label: "Set a goal", hint: "Study, runs, revision" },
  { id: "progress", label: "Ask about progress", hint: "Answers from your records" },
  { id: "health", label: "Log health", hint: "Runs, sleep, water" },
];
