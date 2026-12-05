import type { ISODate } from "../types";
import { formatDate, round } from "../utils";
import type { Recommendation } from "../continuity/types";
import { prioritize } from "../continuity/priority";
import { contextFor, type AnswerScope, type AwarenessData, type AwarenessPermissions, type EchoAction, type LearningMemory } from "./awareness";

/* ════════════════════════════════════════════════════════════════
   PROJECT NEXUS — what Echo says when it opens
   A greeting that mentions the records only when they say something
   (yesterday's topic and today's revision of it, yesterday's subject),
   up to three suggestions each with the reason it comes from (from ECHO
   CONTINUITY's priority engine since Continuity Phase 01), the four
   things Echo does most, and the catalogue behind "Discover Echo"
   (since ONE ECHO, by what the student wants to do: record, understand,
   continue, plan, recover, look ahead, correct).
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
  /** The recommendation behind it, with its evidence and the rest of its actions. */
  recommendation: Recommendation;
}

/**
 * Up to three suggestions, the most pressing first: ECHO CONTINUITY's
 * priority engine (lib/continuity/priority.ts), the same list Echo's
 * briefing and its answers use. With nothing pressing in the records, ways
 * to begin.
 */
export function suggestionCards(data: AwarenessData, today: ISODate, permissions: AwarenessPermissions, max = 3, scope?: AnswerScope): SuggestionCard[] {
  const p = prioritize(contextFor(data, today, permissions, { scope }));
  const list = p.ranked.length ? p.ranked : p.firstSteps;
  return list
    .filter((r) => r.actions.length > 0)
    .slice(0, max)
    .map((r) => ({ id: r.id, title: r.title, reason: r.reason, action: r.actions[0], recommendation: r }));
}

/* ── the catalogue ─────────────────────────────────────────── */

/**
 * ECHO CONTINUITY · ONE ECHO and LUCID: Discover by what the student wants to do, in everyday words,
 * never by the page a record is kept on or by an engine's name.
 */
export type CapabilityId = "record" | "plan" | "revise" | "progress" | "goal" | "recover" | "correct" | "more";

export interface DiscoverExample {
  text: string;
  /** What it does, in a few words. */
  does: string;
  /**
   * What sending it does. record, create, change (a goal's target) and correct (a save Echo made)
   * go to review before anything is saved; ask only reads; plan shows a plan or a welcome back,
   * which saves nothing by itself.
   */
  kind: "record" | "create" | "change" | "correct" | "ask" | "plan";
}

export interface DiscoverCategory {
  id: CapabilityId;
  title: string;
  summary: string;
  /**
   * LUCID: what Echo does for this without any words: a guided panel, a plan, a question answered, a
   * view. Each opens a view or prepares words for the review; none of them saves anything.
   */
  guided: EchoAction[];
  /** Words to try, editable in the composer: for students who want to say it themselves. */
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

/** What sending an example does, said beside it: a question only answers, a plan only shows, anything else is reviewed first. */
export const EXAMPLE_EFFECT: Record<DiscoverExample["kind"], string> = {
  ask: "· answers only",
  plan: "· shows a plan, saves nothing",
  record: "· you review it first",
  create: "· you review it first",
  change: "· you review it first",
  correct: "· you review it first",
};

export function discoverCatalogue(names: ExampleNames): DiscoverCategory[] {
  const n = names;
  // LUCID: eight intentions, the everyday needs first. Each example is sent the way the composer sends it
  // (tests/nexus-discover.test.ts runs every one, on a new account and on a lived-in one, and checks that
  // together they reach every kind of record Echo can save: tests/lucid.test.ts).
  return [
    {
      id: "record",
      title: "Record something",
      summary: "Study time, a finished topic, a revision, a mock or your health.",
      guided: [
        { id: "guided-record-study", label: "Record study time", kind: "panel", panel: { kind: "record", what: "study" } },
        { id: "guided-record-topic", label: "Record a finished topic", kind: "panel", panel: { kind: "record", what: "topic" } },
        { id: "guided-record-revision", label: "Record a revision", kind: "panel", panel: { kind: "record", what: "revision" } },
      ],
      examples: [
        { text: `Today I studied ${n.subject} for two hours`, does: "Study time in Daily Journal", kind: "record" },
        { text: `I studied ${n.subject2} for 90 minutes and revised ${n.revisionTopic}`, does: "Two records from one sentence", kind: "record" },
        { text: `Yesterday I studied ${n.subject2} for two more hours`, does: "Adds to a day already recorded", kind: "record" },
        { text: `I completed ${n.topic} in ${n.topicSubject} today`, does: "Credits the syllabus and schedules its first revision", kind: "record" },
        { text: "I took a Prelims GS mock today called Test 15 and scored 92 out of 200", does: "A mock in Mock Tests", kind: "record" },
        { text: "I ran 4 km today", does: "A run in My Health, with every running goal and habit", kind: "record" },
      ],
    },
    {
      id: "plan",
      title: "Plan my preparation",
      summary: "What fits in your time, today or this week.",
      guided: [
        { id: "guided-plan-today", label: "Plan today", kind: "plan", plan: { purpose: "today" } },
        { id: "guided-plan-week", label: "Plan this week", kind: "plan", plan: { purpose: "week" } },
      ],
      examples: [
        { text: "Plan my day. I have four hours", does: "What fits in four hours, from your records", kind: "plan" },
        { text: "What can I realistically accomplish this week?", does: "What fits in the days left", kind: "plan" },
        { text: "Create a weekly plan for this week", does: "This week's plan on the Roadmap", kind: "create" },
        { text: `Add ${n.subject2} revision to this week's Roadmap`, does: "An activity in this week's plan, once it exists", kind: "create" },
      ],
    },
    {
      id: "revise",
      title: "Know what to revise",
      summary: "What's due, and the topic to start with.",
      guided: [{ id: "guided-revise", label: "What should I revise?", kind: "ask", text: "What should I revise today?" }],
      examples: [
        { text: "Which topics are due for revision?", does: "Your revision queue, overdue first", kind: "ask" },
        { text: "What should I focus on next?", does: "The most pressing work in your records, and why", kind: "ask" },
        { text: "What should I study next? I have 45 minutes", does: "A 45-minute Focus session, ready to start", kind: "ask" },
        { text: `Where did I leave off in ${n.subject}?`, does: "Your last topic in it, and when", kind: "ask" },
        { text: `I revised ${n.revisionTopic} today`, does: "A revision pass, on the queue when it's due", kind: "record" },
      ],
    },
    {
      id: "progress",
      title: "Understand my progress",
      summary: "What you've covered, what's due, and this week so far.",
      guided: [
        { id: "guided-progress", label: "See my progress", kind: "panel", panel: { kind: "progress" } },
        { id: "guided-map", label: "See every subject", kind: "map" },
      ],
      examples: [
        { text: "How much have I studied this week?", does: "Hours by subject, from your journal", kind: "ask" },
        { text: "Which goals are falling behind?", does: "Goals behind their pace, and what would reach them", kind: "ask" },
        { text: `How many ${n.subject} topics have I revised this week?`, does: "Topics and passes, from the pass history", kind: "ask" },
        { text: "Why did my goal progress decrease?", does: "What changed in the goal's records, or that Echo can't tell", kind: "ask" },
        { text: "Why hasn't my habit completed?", does: "What the habit counts, and what today has", kind: "ask" },
      ],
    },
    {
      id: "goal",
      title: "Reach a goal",
      summary: "Set a goal, or see whether one fits your time.",
      guided: [
        { id: "guided-goal-fits", label: "Can I reach my goal?", kind: "foresight", scenario: {} },
        { id: "guided-goal-new", label: "Create a goal", kind: "compose", text: "Set a goal to " },
      ],
      examples: [
        { text: "I want to study 30 hours this week", does: "A study goal, measured from your journal", kind: "create" },
        { text: "How is my weekly study goal going?", does: "Where the goal stands, and the pace it needs", kind: "ask" },
        { text: "Can I still reach my weekly goal?", does: "Whether the goal fits the days left", kind: "ask" },
        { text: "What if I increase my weekly study target to 40 hours?", does: "What a higher target would need, as a what-if", kind: "ask" },
        { text: "What if I study four hours daily?", does: "Where your goals would land at that pace", kind: "ask" },
        { text: "Change my weekly study goal to 40 hours", does: "A new target for that goal, nothing else", kind: "change" },
        { text: "Can I finish 20 topics in 10 days?", does: "Whether that amount fits your pace", kind: "ask" },
      ],
    },
    {
      id: "recover",
      title: "Get back on track",
      summary: "Pick up after a break, starting with today.",
      guided: [{ id: "guided-recover", label: "Help me get back on track", kind: "comeback" }],
      examples: [
        { text: "Help me get back on track", does: "A calm restart from where you stopped", kind: "plan" },
        { text: "I studied yesterday but didn't record it", does: "Record it now, for the day it happened", kind: "plan" },
        { text: "Adjust my plan for the rest of the week", does: "This week's plan, refitted to the days left", kind: "plan" },
        { text: "What if I miss tomorrow?", does: "What one day off would change", kind: "ask" },
      ],
    },
    {
      id: "correct",
      title: "Correct something",
      summary: "Fix or undo what Echo saved in the last 7 days.",
      guided: [{ id: "guided-history", label: "See what Echo saved", kind: "history" }],
      examples: [
        { text: `My last entry was ${n.subject2}, not ${n.subject}`, does: "Moves the study time Echo saved to the right subject", kind: "correct" },
        { text: "My last entry should have been 40 minutes", does: "Sets the time Echo saved to what you did", kind: "correct" },
        { text: "I recorded the wrong date in my last entry", does: "Asks which day, then moves it there", kind: "correct" },
        { text: "My last entry was already logged in Focus", does: "Takes out the time Focus already counted", kind: "correct" },
        { text: "Undo my last save", does: "Sets back what Echo changed, after a preview", kind: "correct" },
      ],
    },
    {
      id: "more",
      title: "Explore other things",
      summary: "Books, current affairs, habits, mistakes, health and your syllabus.",
      guided: [{ id: "guided-record-health", label: "Record health", kind: "panel", panel: { kind: "record", what: "health" } }],
      examples: [
        n.book ? { text: `I read 30 pages of ${n.book}`, does: "Moves the book's page on", kind: "record" } : { text: "Add a book titled Geography of India by Majid Husain with 650 pages", does: "A book in your Library", kind: "create" },
        { text: "Add a current affairs note titled Semiconductor Mission. File it under science and technology.", does: "An item in Current Affairs", kind: "create" },
        { text: "Create a habit to revise every day", does: "A daily revision habit you tick off", kind: "create" },
        { text: `Add a topic called Basic Structure Doctrine to ${n.subject}`, does: "A new topic in Subject Progress", kind: "create" },
        { text: `Record a conceptual mistake in ${n.subject} about ${n.topic}. I mixed up two ideas. The correct answer is in my notes.`, does: "A mistake in the Mistake Tracker, to learn from", kind: "record" },
        { text: `Link ${n.topic} and ${n.revisionTopic} as related.`, does: "Two topics connected in your Knowledge Graph", kind: "create" },
        { text: "I drank 2 litres of water today", does: "Water for today, in My Health", kind: "record" },
      ],
    },
  ];
}

/** LUCID: the four starting actions on Echo's home. */
export type ShortcutId = "record" | "plan" | "revise" | "progress";

/**
 * The four things a student does most, one press each, each into its own flow: recording without a
 * command, planning (what to plan first), the revision answer, and a summary of progress. None saves
 * anything by itself.
 */
export const SHORTCUTS: { id: ShortcutId; label: string; hint: string; action: EchoAction }[] = [
  { id: "record", label: "Record my day", hint: "Study, topics, revision", action: { id: "shortcut-record", label: "Record my day", kind: "panel", panel: { kind: "record" } } },
  { id: "plan", label: "Plan my study", hint: "What fits in your time", action: { id: "shortcut-plan", label: "Plan my study", kind: "plan", plan: { purpose: "today" }, choose: true } },
  { id: "revise", label: "What should I revise?", hint: "Due topics, first one first", action: { id: "shortcut-revise", label: "What should I revise?", kind: "ask", text: "What should I revise today?" } },
  { id: "progress", label: "See my progress", hint: "Covered, due and this week", action: { id: "shortcut-progress", label: "See my progress", kind: "panel", panel: { kind: "progress" } } },
];
