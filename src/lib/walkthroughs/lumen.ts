import type { WalkthroughId } from "./types";

/* ════════════════════════════════════════════════════════════════
   PROJECT LUMEN — each lesson's introduction
   The first thing a lesson says: why the feature exists, in the words a
   student would use, and the picture that goes with it. Purpose before
   instructions: none of these names a field. Loaded with the lesson
   player and the Learning Centre, never by every page.
   ════════════════════════════════════════════════════════════════ */

/** The picture each lesson opens with (components/walkthrough/player/motifs.tsx). */
export type Motif =
  | "horizon"
  | "connected"
  | "attention"
  | "words"
  | "days"
  | "target"
  | "rhythm"
  | "path"
  | "layers"
  | "memory"
  | "pulse"
  | "night"
  | "insight"
  | "news"
  | "books"
  | "lesson"
  | "page"
  | "reflect"
  | "evidence"
  | "web"
  | "message"
  | "stars";

export interface LessonIntro {
  /** A recognisable student need, as a question or a promise. */
  headline: string;
  /** One sentence on what the feature does for them. */
  line: string;
  motif: Motif;
}

export const INTROS: Record<WalkthroughId, LessonIntro> = {
  home: {
    headline: "Know where you stand, every day.",
    line: "Home shows what matters today and the one thing worth doing next.",
    motif: "horizon",
  },
  "daily-capture": {
    headline: "Let's record what you accomplished today.",
    line: "Write it once, in one place. You don't need to fill every section.",
    motif: "connected",
  },
  focus: {
    headline: "Make time for what matters.",
    line: "Choose one thing, give it your full attention, and keep the minutes you earn.",
    motif: "attention",
  },
  echo: {
    headline: "You already did the work.",
    line: "Recording it shouldn't feel like more work. Tell Echo, check it, done.",
    motif: "words",
  },
  journal: {
    headline: "Every day you've studied, in one place.",
    line: "Find any day, see what you recorded, and fix it if you need to.",
    motif: "days",
  },
  goals: {
    headline: "What would you like to achieve?",
    line: "Say it in one sentence. DoOrDie works out how to track it, one step at a time.",
    motif: "target",
  },
  habits: {
    headline: "Small actions, repeated with purpose.",
    line: "Build a habit in one sentence, and see your rhythm as it really is.",
    motif: "rhythm",
  },
  roadmap: {
    headline: "Let's turn your ambition into a plan.",
    line: "Create a clear direction for your preparation, one achievable step at a time.",
    motif: "path",
  },
  subjects: {
    headline: "See your syllabus take shape.",
    line: "Add subjects and topics, and watch each one move from untouched to mastered.",
    motif: "layers",
  },
  revision: {
    headline: "How much could you remember?",
    line: "Say how a revision went, and DoOrDie decides when you'll see the topic next.",
    motif: "memory",
  },
  life: {
    headline: "Notice how you're really doing.",
    line: "Record the readings you have, leave the rest blank, and read honest trends.",
    motif: "pulse",
  },
  sleep: {
    headline: "How did you sleep?",
    line: "Two times are enough. DoOrDie works out the rest, even across midnight.",
    motif: "night",
  },
  mocks: {
    headline: "Let's understand what your last mock taught you.",
    line: "Record a test, and see what your score and negative marking really say.",
    motif: "insight",
  },
  "current-affairs": {
    headline: "Keep the news that matters.",
    line: "Save a headline and why it matters for your exam, then find it again in seconds.",
    motif: "news",
  },
  library: {
    headline: "Every book, and how far you've got.",
    line: "Add the books you read and move the page as you go.",
    motif: "books",
  },
  mistakes: {
    headline: "Turn a mistake into a lesson.",
    line: "Write down what went wrong and the right answer. It comes back until it sticks.",
    motif: "lesson",
  },
  diary: {
    headline: "A quiet space, just for you.",
    line: "Open a page and write. It saves itself, and nothing else in DoOrDie reads it.",
    motif: "page",
  },
  "performance-review": {
    headline: "Look back, then move forward.",
    line: "Read the figures gathered for you, and choose one thing to do better.",
    motif: "reflect",
  },
  coach: {
    headline: "Advice you can check.",
    line: "Every suggestion shows its evidence, and nothing changes until you confirm.",
    motif: "evidence",
  },
  "knowledge-graph": {
    headline: "See how topics connect.",
    line: "Link related topics across subjects, and explore the web you build.",
    motif: "web",
  },
  feedback: {
    headline: "Tell us what would help.",
    line: "Report a problem or share an idea in a few words. A person reads every one.",
    motif: "message",
  },
  "product-review": {
    headline: "Share your experience, on your terms.",
    line: "Rate DoOrDie if you'd like to, and choose exactly what may be shared.",
    motif: "stars",
  },
};
