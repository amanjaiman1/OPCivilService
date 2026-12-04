/* ════════════════════════════════════════════════════════════════
   THE HOME PAGE'S WORDS
   Every heading, line and list the public home page (/) shows, in the
   order the page tells it: DoOrDie 2.0 and its film, the two signature
   tools (Echo and Focus Mode), how it fits together, who made it, the
   product, the demo, what students say, how data is handled, what
   changed, guides and tools, questions and the way in.

   Facts only. Module names are the product's own (lib/features.ts) and
   their one-line summaries come from content/product-status.ts. Each
   connection the page describes is one the app makes, as
   docs/connected-ecosystem.md records it; nothing here is planned work
   described as released. Echo and Focus Mode are described as the code
   does them (lib/discover/inventory.ts), with the note that the team
   switches them on for accounts in stages, and the page shows them only
   in a build that offers them (components/marketing/home/signature.ts).
   tests/home.test.ts checks the names, the links and the screenshots
   against the registries they come from.

   The creator's introduction lives with the rest of his public facts, in
   content/creator.ts.
   ════════════════════════════════════════════════════════════════ */

import { FEATURES, type FeatureKey } from "@/lib/features";
import { PAGES } from "@/lib/seo/pages";
import type { ShotKey } from "@/components/marketing/shots";

/** Text with links in it, for answers that point somewhere: plain strings and links, in order. */
export type Rich = (string | { href: string; label: string })[];

/** The sections, top to bottom: the page renders them in this order and the tests hold it to it. */
export const HOME_SECTIONS = [
  "hero",
  "signature",
  "philosophy",
  "creator",
  "ecosystem",
  "explorer",
  "demo",
  "reviews",
  "trust",
  "evolution",
  "resources",
  "faq",
  "closing",
] as const;
export type HomeSection = (typeof HOME_SECTIONS)[number];

/* ── 1. Hero, and the film ─────────────────────────────────────── */

export const HERO = {
  /** The H1, in two parts: the product and its version, then the line it opens with. */
  version: { brand: "DoOrDie", number: "2.0" },
  title: { lead: "Your preparation.", accent: "Reimagined." },
  /** Under the H1, quieter, in the display face. Not a heading. */
  statement: "Less complexity. More clarity.",
  lede: "One connected preparation system built for Civil Services aspirants. DoOrDie is a free UPSC study tracker and preparation planner: plan the year, record every study day, keep revision on schedule and see your progress, in one place.",
  primary: { label: "Start for free", href: "/signup", track: "cta_hero" },
  secondary: { label: "Explore the demo", href: PAGES.demo.path, track: "cta_hero_demo" },
  /** Scrolls to the film, just below. It never starts it. */
  film: { label: "Watch how it works", href: "#film", track: "hero_watch_film" },
} as const;

/** What the film's frame and the line under it say (lib/film.ts holds YouTube's own facts about it). */
export const FILM_FRAME = {
  /** On the play button. Its accessible name goes on to say which film, how long, and that it plays from YouTube. */
  playLabel: "Watch the film",
  /** The film, as the play button's accessible name names it after the label. */
  name: "DoOrDie 2.0",
  /** In the frame's corner, before anything loads: where pressing play connects to. */
  source: "Plays from YouTube",
  /** The player's title, once it loads. */
  frameTitle: "The DoOrDie 2.0 film, on YouTube",
  /** Under the frame: what pressing play does, and the way round it. */
  note: "DoOrDie 2.0, the Focus & Echo edition. Nothing loads from YouTube until you press play.",
  watch: "Watch on YouTube",
  loading: "Loading the film from YouTube.",
  offline: "You're offline. The film plays from YouTube once you're back online.",
  retry: "Try again",
};

/**
 * Who it is for, what it costs, where it runs and who runs it: the four
 * questions a first visit asks, answered in one line under the film.
 * The FAQ and the trust section give the longer answers.
 */
export const AT_A_GLANCE: { term: string; detail: string }[] = [
  { term: "Who it's for", detail: "Built for UPSC aspirants" },
  { term: "What it costs", detail: "Free: no ads, no paid plan" },
  { term: "Where it works", detail: "Any device, offline too" },
  { term: "Who runs it", detail: "Independent, not affiliated with UPSC" },
];

/* ── 2. New in DoOrDie 2.0: Echo and Focus Mode ────────────────── */

export const SIGNATURE = {
  eyebrow: "New in DoOrDie 2.0",
  title: ["Less managing.", "More preparing."] as string[],
  /** Shown when the build offers both (signature.ts). */
  intro:
    "Echo and Focus Mode are the signature tools of DoOrDie 2.0. One records a study day from a sentence, and nothing is saved until you check it. The other gives your study time a clock you can trust.",
  /** Under the tools: the honest state of things (lib/discover/inventory.ts: shipped, and switched on for accounts by the team, in stages). */
  availability: (names: string[]) =>
    `The team is switching ${names.join(" and ")} on for accounts in stages, so ${names.length > 1 ? "they" : "it"} may not be on for yours yet. ${names.length > 1 ? "Both are" : "It is"} ready to try in the interactive demo.`,
  demo: { label: (names: string[]) => `Try ${names.join(" and ")} in the demo`, href: PAGES.demo.path, track: "home_signature_demo" },
};

export interface SignatureStep {
  name: string;
  body: string;
}

export const ECHO_FEATURE = {
  feature: "echo" as FeatureKey,
  title: "Your voice. Your progress.",
  body: "Tell Echo how your study day went, in a sentence. It works out which of your records that would update, such as hours by subject, topics finished, revisions and pages read, and shows you every change before anything is saved.",
  steps: [
    { name: "Tell", body: "Type a sentence in English, Hindi or Hinglish, or say it in English where voice is on." },
    { name: "Review", body: "Every proposed change is listed. Edit any of them, or leave it out." },
    { name: "Done", body: "Confirm and save, and Echo tells you exactly what was recorded." },
  ] satisfies SignatureStep[],
  /** What the sample aspirant tells Echo in the screenshot beside it (scripts/seo-screenshots.ts, ECHO_WORDS). */
  example: "Studied Polity for 2 hours, completed Fundamental Rights and revised Parliament.",
  note: "Echo reads your words on your device, without an outside AI service.",
};

export const FOCUS_FEATURE = {
  feature: "focus" as FeatureKey,
  title: "Choose. Focus. Accomplish.",
  body: "Give a study session your full attention. Choose how you want to work and what you are studying, then focus with a clock that keeps correct time, even when your phone sleeps or you switch tabs.",
  /** Its four modes, as Focus Mode names them (components/focus/presentation.ts). */
  modes: [
    { name: "Quick focus", detail: "Pomodoro" },
    { name: "Deep concentration", detail: "Deep Work" },
    { name: "Set my own time", detail: "Countdown" },
    { name: "Study freely", detail: "Stopwatch" },
  ],
  points: [
    "When a session ends, add its time to your Daily Journal in one tap, counted once.",
    "Minimise a session beside the dock and keep using the app.",
  ],
};

/* ── 3. How it fits together ───────────────────────────────────── */

export interface StageModule {
  /** The module it is in; its label is the product's own. */
  feature: FeatureKey;
  /** Only where the page names a part of a module rather than the module. */
  label?: string;
}

export interface Stage {
  id: "plan" | "execute" | "strengthen" | "improve";
  name: string;
  summary: string;
  modules: StageModule[];
  /** What this stage hands to the next one, as the app does it. */
  handoff: string;
}

export const PHILOSOPHY = {
  eyebrow: "How DoOrDie works",
  /** Set as two lines where there is room. */
  title: ["One preparation.", "One connected system."] as string[],
  intro:
    "Your preparation should not be scattered across notebooks, spreadsheets and disconnected applications. In DoOrDie you set your direction, record your progress, then understand what to improve, with planning, study tracking, revision and performance insights in one place.",
  /** Under the diagram: how the parts share records (the Trust Center says the same). */
  note: "Each kind of record lives in one module and the others read it, so an edit shows everywhere. The Personal Diary feeds nothing else.",
  guide: { href: "/blog/how-to-track-upsc-preparation", label: "A step-by-step guide to tracking your preparation" },
};

export const STAGES: Stage[] = [
  {
    id: "plan",
    name: "Plan",
    summary: "Decide what the year, the month and the week are for.",
    modules: [{ feature: "roadmap" }, { feature: "goals" }, { feature: "dashboard", label: "Your next step" }],
    handoff: "This week's Roadmap targets can be ticked off when you record your day.",
  },
  {
    id: "execute",
    name: "Execute",
    summary: "Record each study day in a few minutes.",
    modules: [{ feature: "journal" }, { feature: "echo" }, { feature: "focus" }, { feature: "habits" }],
    handoff: "A finished topic moves the syllabus on, and can join the revision schedule.",
  },
  {
    id: "strengthen",
    name: "Strengthen",
    summary: "Keep what you have learned from fading.",
    modules: [{ feature: "revision" }, { feature: "mistakes" }, { feature: "currentAffairs" }],
    handoff: "Each revision you log counts toward your revision habits and your Performance Review.",
  },
  {
    id: "improve",
    name: "Improve",
    summary: "See what is working, and what to change.",
    modules: [{ feature: "mocks" }, { feature: "performanceReview" }, { feature: "coach" }],
    handoff: "The Study Coach suggests changes; a plan changes only when you confirm.",
  },
];

/** A module's name as the app shows it, or the part of it the page names. */
export const moduleLabel = (m: StageModule): string => m.label ?? FEATURES[m.feature].label;

/* ── 5. Everything in one place ────────────────────────────────── */

export interface Highlight {
  id: "goals" | "habits" | "diary" | "health";
  feature: FeatureKey;
  title: string;
  body: string;
  link: { href: string; label: string };
}

export const ECOSYSTEM = {
  eyebrow: "Everything in one place",
  title: "Everything you need to stay consistent.",
  intro: "From the first study session to your next performance review, each part of your preparation has a place.",
  all: { href: PAGES.features.path, label: "See every feature" },
};

/** The four large cards: the parts of DoOrDie 2.0 that changed the most, besides the screens below. */
export const HIGHLIGHTS: Highlight[] = [
  {
    id: "goals",
    feature: "goals",
    title: "Goals you write the way you say them.",
    body: "Type “Study 40 hours this week” and the form fills in what to measure and by when. The goal then keeps itself up to date from your journal, mocks, revision and books.",
    link: { href: `${PAGES.features.path}#goals`, label: "How Short Term Goals work" },
  },
  {
    id: "habits",
    feature: "habits",
    title: "Habits that keep their own count.",
    body: "Today's rhythm shows what is due. A habit your records can prove, such as study hours or sleep, fills in from what you log; the rest take one tap.",
    link: { href: `${PAGES.features.path}#habits`, label: "How My Habits work" },
  },
  {
    id: "diary",
    feature: "diary",
    title: "A little space for yourself.",
    body: "A calm page to write on, with a prompt if you want one. Entries save as you write, and nothing else in DoOrDie reads them: not your reviews, the coach, your habits or reminders.",
    link: { href: `${PAGES.features.path}#reflections`, label: "About the Personal Diary" },
  },
  {
    id: "health",
    feature: "life",
    title: "The life around the study.",
    body: "Sleep, exercise, water and screen time, or only what you choose to track, with reports that say how many days carry a reading.",
    link: { href: `${PAGES.features.path}#wellbeing`, label: "How My Health works" },
  },
];

/** The revision gaps, in days (lib/revision's ladder; the calculator and the revision page use the same). */
export const REVISION_GAPS = [1, 3, 7, 14, 30, 60] as const;

export interface ModuleGroup {
  title: string;
  intro: string;
  modules: { feature: FeatureKey; href: string }[];
}

/** Everything else, in three groups. Each line is the module's own summary (content/product-status.ts). */
export const MODULE_GROUPS: ModuleGroup[] = [
  {
    title: "The daily essentials",
    intro: "Plan it, record it, revise it, test it.",
    modules: [
      { feature: "journal", href: PAGES.daily.path },
      { feature: "roadmap", href: PAGES.planner.path },
      { feature: "revision", href: PAGES.revision.path },
      { feature: "mocks", href: PAGES.mocks.path },
    ],
  },
  {
    title: "Syllabus and insight",
    intro: "Know what is covered, and how the days add up.",
    modules: [
      { feature: "subjects", href: PAGES.syllabus.path },
      { feature: "heatmap", href: `${PAGES.features.path}#heatmap` },
      { feature: "performanceReview", href: PAGES.progress.path },
      { feature: "coach", href: `${PAGES.features.path}#dashboard` },
    ],
  },
  {
    title: "Practice and recall",
    intro: "What the mocks and the news teach you, kept.",
    modules: [
      { feature: "mistakes", href: `${PAGES.mocks.path}#mistakes` },
      { feature: "currentAffairs", href: `${PAGES.features.path}#current-affairs` },
      { feature: "library", href: `${PAGES.features.path}#books` },
      { feature: "knowledgeGraph", href: `${PAGES.features.path}#knowledge-graph` },
    ],
  },
];

/* ── 6. A closer look ──────────────────────────────────────────── */

export interface ExplorerPanel {
  id: "dashboard" | "journal" | "roadmap" | "syllabus" | "revision" | "mocks";
  tab: string;
  title: string;
  summary: string;
  points: string[];
  link: { href: string; label: string };
  shot: ShotKey;
  /** The same screen on a phone, for small screens. */
  phoneShot: ShotKey;
}

export const EXPLORER = {
  eyebrow: "Inside the app",
  title: "A closer look at your preparation.",
  intro: "Six screens you would use most days, shown with a sample account.",
};

export const EXPLORER_PANELS: ExplorerPanel[] = [
  {
    id: "dashboard",
    tab: "Home",
    title: "Your preparation at a glance",
    summary: "Your World, Your Today and Your Growth, on one page.",
    points: [
      "A greeting, the days to your exam, and one next step with the reason for it.",
      "Today in plain sentences: activities planned and done, habits, and whether sleep is recorded, each a tap from its page.",
      "The last 14 days of study against your target, and moments of progress drawn only from your own records.",
    ],
    link: { href: PAGES.progress.path, label: "How progress tracking works" },
    shot: "dashboard",
    phoneShot: "dashboardMobile",
  },
  {
    id: "journal",
    tab: "Your day",
    title: "Record the day in one place",
    summary: "Study, life, goals and habits, then one review.",
    points: [
      "One press of the dock opens it: hours by subject against your daily target, topics finished, revisions and how the day went.",
      "Quick log adds a common entry, such as half an hour of a subject or a glass of water, in one tap.",
      "Review & finish shows every change against what is already saved before anything is recorded.",
    ],
    link: { href: PAGES.daily.path, label: "How the daily study tracker works" },
    shot: "journalEntry",
    phoneShot: "journalEntryMobile",
  },
  {
    id: "roadmap",
    tab: "Roadmap",
    title: "Plans you write for the year, the month and the week",
    summary: "Plan in four steps, then look back.",
    points: [
      "Plan the next 7 days, a month or a year in four steps: Direction, Intention, Actions and Review.",
      "Tick off activities as you go, and carry unfinished ones forward.",
      "A review shows what was planned, done, carried forward and left open.",
    ],
    link: { href: PAGES.planner.path, label: "How the study planner works" },
    shot: "roadmap",
    phoneShot: "roadmapMobile",
  },
  {
    id: "syllabus",
    tab: "Syllabus",
    title: "Watch the syllabus fill in",
    summary: "Every topic, from untouched to mastered.",
    points: [
      "Every topic is untouched, learning, revised or mastered, with a confidence score.",
      "See the weakest topics first, including ones you have got wrong in mocks.",
      "Topics left alone for 45 days or more are flagged before they go cold.",
    ],
    link: { href: PAGES.syllabus.path, label: "How the syllabus tracker works" },
    shot: "subjects",
    phoneShot: "subjectsMobile",
  },
  {
    id: "revision",
    tab: "Revision",
    title: "Revision that comes back on time",
    summary: "What is overdue, due today and due next.",
    points: [
      "Topics come back at growing gaps of 1, 3, 7, 14, 30 and 60 days; forget one and it starts again.",
      "Overdue, due today and the next seven days are counted at the top, with a two-week forecast.",
      "Confidence for every item shows what is sticking and what isn't.",
    ],
    link: { href: PAGES.revision.path, label: "How the revision tracker works" },
    shot: "revision",
    phoneShot: "revisionMobile",
  },
  {
    id: "mocks",
    tab: "Mock Analytics",
    title: "Know whether your mocks are improving",
    summary: "Score, accuracy and the cost of negative marking.",
    points: [
      "Score and accuracy trends for Prelims GS, CSAT, Mains and sectional tests.",
      "Marks lost to negative marking, per mock and on average.",
      "Section-wise accuracy and time, so you know which subject cost the marks.",
    ],
    link: { href: PAGES.mocks.path, label: "How the mock test tracker works" },
    shot: "mocks",
    phoneShot: "mocksMobile",
  },
];

/* ── 7. The demo ───────────────────────────────────────────────── */

export const DEMO = {
  eyebrow: "Interactive demo",
  title: ["Experience it", "before you begin."],
  intro:
    "Explore DoOrDie using a sample account and discover how the preparation tools work together. Nothing is saved, and there's no form to fill in.",
  launch: "Launch interactive demo",
  signup: { label: "Create a free account", href: "/signup", track: "cta_demo" },
  details: { label: "What's in the demo", href: PAGES.demo.path, track: "home_demo_details" },
};

/* ── 8. Student experiences ────────────────────────────────────── */

export const REVIEWS = {
  eyebrow: "Student experiences",
  title: "What aspirants say about DoOrDie",
  intro: "Written by students after real use, and published as they wrote them. Low ratings are shown like any other.",
};

/* ── 9. Privacy and reliability ────────────────────────────────── */

export interface TrustPoint {
  id: "private" | "export" | "delete" | "offline" | "devices" | "independent";
  title: string;
  body: string;
}

export const TRUST = {
  eyebrow: "Privacy and reliability",
  title: ["Your preparation.", "Your data.", "Your journey."],
  intro:
    "Built for a preparation that lasts a year or more: your records stay private to your account, keep working offline, and remain yours to download or delete. There are no ads, and your data isn't sold.",
  points: [
    {
      id: "private",
      title: "Private to your account",
      body: "The database itself keeps each account's records apart, and tests check that one account can't read another's.",
    },
    { id: "export", title: "Yours to download", body: "Export everything in your account as a file from Settings, whenever you like." },
    { id: "delete", title: "Yours to delete", body: "Delete the account and all of its data from Settings, at any time." },
    { id: "offline", title: "Works offline", body: "Keep logging without a connection; your account syncs when you are back online." },
    {
      id: "devices",
      title: "One account, every device",
      body: "Use it in the browser on a phone, tablet or computer, or install it as an app. Edits from two devices are merged, and a conflicting version is kept in Settings rather than lost.",
    },
    {
      id: "independent",
      title: "Independent",
      body: "A preparation tool, not affiliated with or endorsed by UPSC or the Government of India.",
    },
  ] satisfies TrustPoint[],
  links: [
    { href: PAGES.trust.path, label: "Visit the Trust Center", primary: true },
    { href: PAGES.privacy.path, label: "Privacy policy" },
    { href: PAGES.terms.path, label: "Terms of service" },
    { href: PAGES.disclaimer.path, label: "Disclaimer" },
    { href: PAGES.contact.path, label: "Contact" },
  ],
};

/* ── 10. What changed ──────────────────────────────────────────── */

export const EVOLUTION = {
  eyebrow: "Product updates",
  title: "Built to keep getting better.",
  intro: "Every update goes in the changelog, newest first, with what changed and why it matters.",
  /** The database answered and nothing is published yet. */
  none: "Nothing is published in the changelog yet. The first entry appears with the next update to DoOrDie.",
  /** The database couldn't be asked when this page was built. */
  unavailable: "Recent updates can't be shown right now. The changelog lists every one.",
  /** Under either: what the changelog records, as its page says. */
  kinds: "It records every kind of update, including the work on speed, accessibility and security you don't see, and says when a change came from students' suggestions.",
};

/* ── 11. Guides and free tools ─────────────────────────────────── */

export const RESOURCES = {
  eyebrow: "Guides and free tools",
  title: "Practical tools for a better preparation.",
  intro: "Short guides to running your preparation, and calculators and templates that work without an account.",
};

/* ── 12. Questions ─────────────────────────────────────────────── */

export interface FaqGroup {
  title: string;
  items: { q: string; a: Rich }[];
}

export const FAQ = {
  eyebrow: "Questions",
  title: "Frequently asked questions",
  intro: "Short answers about what DoOrDie does, what it costs and how it treats your data.",
  contact: { before: "Something else? ", link: { href: PAGES.contact.path, label: "Ask the team" }, after: "." },
};

export const FAQ_GROUPS: FaqGroup[] = [
  {
    title: "About DoOrDie",
    items: [
      {
        q: "What is a UPSC preparation tracker?",
        a: [
          "A place to record your preparation and see what it adds up to: what you studied each day and for how long, how much of the syllabus you have covered, what is due for revision, and how your mock tests are going. In DoOrDie these live in one account and feed each other: a day's entry counts toward your streak, goals and weekly review, and a revision you log moves both its schedule and the topic's confidence.",
        ],
      },
      {
        q: "How is DoOrDie different from a general study planner or to-do app?",
        a: [
          "It is built around the Civil Services Examination rather than tasks in general. The syllabus is already split by paper (GS I to IV, Essay, CSAT, your optional and current affairs), Prelims mocks are scored with UPSC's negative marking, revision follows a spaced schedule, and mistakes from mocks come back for review. Those parts are connected: one journal entry moves your hours, streak, goals, habits and weekly review at once, which a to-do list or a general planner leaves you to work out by hand.",
        ],
      },
      {
        q: "Is DoOrDie free?",
        a: [
          "Yes. DoOrDie is a free UPSC tracker, and all of it is free: the syllabus tracker, daily study journal, spaced revision, mock analytics, mistake notebook, goals, habits, Roadmap, reviews, Personal Diary and Study Coach. There is no paid plan, no trial and there are no ads.",
        ],
      },
      {
        q: "Do I need to register?",
        a: [
          "To keep a tracker, yes. An account keeps your data private to you and lets it sync between devices. You need an email address and a password. The ",
          { href: PAGES.resources.path, label: "free tools" },
          " on this site work without an account, and so does the ",
          { href: PAGES.demo.path, label: "interactive demo" },
          ".",
        ],
      },
      {
        q: "How long does it take to set up?",
        a: [
          "A few minutes. Sign up with your name, email and a password, then confirm your email. Choose your exam year and date, your optional, a daily hours target and the habits you want to keep; the syllabus and a standard book list are filled in for you. After that, the daily habit is one entry for the day, and each week's numbers are measured for you.",
        ],
      },
    ],
  },
  {
    title: "Tracking your preparation",
    items: [
      {
        q: "How do I track UPSC syllabus completion?",
        a: [
          "Each subject is split into topics. You mark every topic as untouched, learning, revised or mastered and can set your confidence in it. The ",
          { href: PAGES.syllabus.path, label: "syllabus tracker" },
          " then shows how much of the syllabus is at each stage, paper by paper, and points out topics you have not touched for 45 days or more.",
        ],
      },
      {
        q: "Can I track Prelims and Mains preparation separately?",
        a: [
          "Partly. Subjects are organised by paper (GS I to IV, Essay, CSAT, your optional and current affairs), so you can see coverage for each one. Mocks are logged by type (Prelims GS, CSAT, Mains GS, Essay, Optional or sectional) and analysed separately. There is no separate Prelims mode for the syllabus, because Prelims GS draws on the same subjects.",
        ],
      },
      {
        q: "Can I keep a daily study log?",
        a: [
          "Yes. The ",
          { href: PAGES.daily.path, label: "daily journal" },
          " has one entry per day: hours per subject, topics completed, revisions, books, mocks, current affairs, your mood, energy and focus, and the day's wins, failures and lessons. Every past day stays searchable.",
        ],
      },
      {
        q: "Can I track revisions?",
        a: [
          "Yes. Anything you add to the revision queue comes back at growing gaps of 1, 3, 7, 14, 30 and 60 days. Mark it remembered and the next gap is longer; forget it and it starts again. You can tick revisions off in the ",
          { href: PAGES.revision.path, label: "revision tracker" },
          " or in the day's journal entry. Mistakes from mocks get their own review schedule too.",
        ],
      },
      {
        q: "How does mock test analysis work?",
        a: [
          "Log each mock section by section: Prelims GS, CSAT, Mains GS, Essay, Optional or a sectional test. Mock Analytics then shows score and accuracy trends, the marks negative marking cost you and time per section. Record the questions you got wrong in the Mistake Tracker, and each comes back for review until you get it right three times in a row. See the ",
          { href: PAGES.mocks.path, label: "mock test tracker" },
          ".",
        ],
      },
      {
        q: "Can I see how my preparation is progressing?",
        a: [
          "Yes. Home and the study heatmap show hours, streaks and consistency. Mock analytics show score and accuracy trends. Goals and habits track themselves from your data, and weekly, monthly and custom reviews are measured for you, so you only add what the numbers meant. See the ",
          { href: PAGES.progress.path, label: "progress tracker" },
          ".",
        ],
      },
    ],
  },
  {
    title: "Devices, privacy and data",
    items: [
      {
        q: "Can I use it on more than one device?",
        a: [
          "Yes. Sign in on any phone, tablet or computer with a modern browser and your data follows your account. You can also install it as an app from the browser.",
        ],
      },
      {
        q: "Does it work offline?",
        a: [
          "Yes. DoOrDie keeps working without a connection and syncs your account when you are back online. Installed from the browser, it opens full screen like any other app.",
        ],
      },
      {
        q: "Who can see my data?",
        a: [
          "Your records are private to your account: the database itself lets each account read only its own. The team's admin area shows account details such as your email address, never your preparation data. There are no ads, and your data isn't sold. The ",
          { href: PAGES.trust.path, label: "Trust Center" },
          " and the ",
          { href: PAGES.privacy.path, label: "privacy policy" },
          " explain exactly what is stored and who can reach it.",
        ],
      },
    ],
  },
];

/* ── 13. The way in ────────────────────────────────────────────── */

export const CLOSING = {
  title: "Make every study day count.",
  body: "Bring your plans, progress and preparation together with DoOrDie.",
  primary: { label: "Start your preparation journey", href: "/signup", track: "cta_footer" },
  secondary: { label: "Explore the demo", href: PAGES.demo.path, track: "cta_closing_demo" },
  note: "Free for every aspirant. No ads, no trial, no paid plan.",
};

/** What the product is, as the WebApplication's featureList states it. */
export const FEATURE_LIST = [
  "Topic-wise UPSC syllabus tracker",
  "Daily study journal with hours per subject",
  "One daily entry for study, health, goals and habits",
  "Spaced repetition revision tracker",
  "Mock test analytics with negative marking",
  "Mistake notebook with scheduled reviews",
  "Short-term goals written in your own words and measured from your records",
  "Habits that count themselves from your study log",
  "Yearly, monthly and weekly Roadmap plans",
  "Weekly, monthly and custom performance reviews",
  "Current affairs notes linked to the syllabus",
  "Sleep and wellbeing tracking",
  "A private Personal Diary",
  "A Study Coach that works from your own records",
  "Works offline and syncs across devices",
];

/** The signature tools' lines in the feature list, added where the build offers them (signature.ts). */
export const SIGNATURE_FEATURE_LIST = {
  echo: "Echo: a study day recorded from a sentence, saved only after you confirm",
  focus: "Focus Mode study timer: Pomodoro, deep work, countdown and stopwatch",
} as const;
