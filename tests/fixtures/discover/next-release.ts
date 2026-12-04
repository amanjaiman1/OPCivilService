import type { DiscoverRelease, FeatureEntry, ReleaseNote } from "@/lib/discover/schema";
import { THE_NEXT_CHAPTER } from "@/lib/discover/releases/the-next-chapter";

/* ════════════════════════════════════════════════════════════════
   A SECOND RELEASE, FOR THE TESTS ONLY
   What preparing the release after The Next Chapter looks like: the
   facts of the pull requests merged since (#112 ASCEND, HORIZON and
   RHYTHM; #114 mobile Settings; #113 is Discover itself and open), and
   a manifest with its own chapters, arranged differently, using the
   same presentation presets. None of it is in the app's inventory or
   catalog: the owner adds facts like these to src/lib/discover/
   inventory.ts when preparing that release for real
   (docs/discover/FUTURE_RELEASE_GUIDE.md). Words are taken from the
   pull requests' own descriptions.
   ════════════════════════════════════════════════════════════════ */

export const NEXT_FEATURES: FeatureEntry[] = [
  {
    id: "ascend-goal-spaces",
    project: "ASCEND",
    name: "Short Term Goals, one view at a time",
    summary: "Goals open on one space: your focus right now, your goals, and what the Roadmap asks of this week.",
    detail: "The Goal Studio asks one question first, What would you like to achieve?, then shows how it will track it. Finish saves once and says whether the goal is saved on this device or synced. Each goal has its own workspace with what remains, steps and history.",
    problem: "Creating, editing and reading a goal happened in dialogs stacked over a long list.",
    benefit: "Each goal has its own space, and saving says exactly how far it went.",
    destination: "goals",
    sourcePrs: [112],
    sourceFiles: ["src/components/goals/ascend-app.tsx", "src/components/goals/ascend-studio.tsx", "src/components/goals/goal-studio-fields.tsx"],
    category: "redesign",
    status: "shipped",
    availability: { kind: "feature", feature: "goals" },
    reach: "any",
    limitations: ["Reads English."],
    walkthrough: "goals",
    visual: "spotlight",
    publicSafe: true,
    notesOnly: false,
  },
  {
    id: "rhythm-habit-views",
    project: "RHYTHM",
    name: "My Habits, with a rhythm you can see",
    summary: "Today's Rhythm counts what's done out of what's due, and every habit shows the one action that fits it.",
    detail: "The Habit Studio starts from one sentence, What would you like to do consistently?, and reads it back in three lines. Each habit has a journey with its streaks and calendar. A missed day is a plain ring, never red.",
    problem: "Habits were a list of controls that didn't say which ones were due or done.",
    benefit: "You see at a glance what's left today, without being scolded for yesterday.",
    destination: "habits",
    sourcePrs: [112],
    sourceFiles: ["src/components/habits/rhythm-app.tsx", "src/components/habits/rhythm-studio.tsx"],
    category: "redesign",
    status: "shipped",
    availability: { kind: "feature", feature: "habits" },
    reach: "any",
    limitations: [],
    walkthrough: "habits",
    visual: "spotlight",
    publicSafe: true,
    notesOnly: false,
  },
  {
    id: "horizon-roadmap-views",
    project: "HORIZON",
    name: "A Roadmap you plan in steps",
    summary: "The Roadmap opens on your journey, and planning goes Direction, Intention, Actions, Review.",
    detail: "Plans, the Execution Workspace and the Review each have their own view and address. Short Term Goals still reads the week's objectives from the Roadmap.",
    problem: "Planning the weeks ahead meant one long page of controls.",
    benefit: "A plan takes shape one decision at a time.",
    destination: "roadmap",
    sourcePrs: [112],
    sourceFiles: ["src/components/roadmap/horizon-studio.tsx", "src/components/roadmap/horizon-review.tsx"],
    category: "redesign",
    status: "shipped",
    availability: { kind: "feature", feature: "roadmap" },
    reach: "any",
    limitations: [],
    walkthrough: "roadmap",
    visual: "spotlight",
    publicSafe: true,
    notesOnly: false,
  },
  {
    id: "mobile-settings",
    project: "SETTINGS",
    name: "Settings that fit a phone",
    summary: "On a phone, Settings' sections wrap instead of scrolling sideways, and heavier sections load when you reach them.",
    detail: "Typing in a small field no longer zooms the page on iPhones, theme previews shrink to fit, and a link to a Settings section opens it even on a cold start.",
    problem: "Settings on a small phone scrolled sideways and could be slow to open.",
    benefit: "Every setting is reachable with a thumb.",
    destination: "settings",
    sourcePrs: [114],
    sourceFiles: ["src/app/(product)/(app)/settings/page.tsx"],
    category: "reliability",
    status: "shipped",
    availability: { kind: "feature", feature: "settings" },
    reach: "any",
    limitations: [],
    visual: "card",
    publicSafe: true,
    notesOnly: false,
  },
];

export const NEXT_NOTES: ReleaseNote[] = [
  {
    id: "password-change-busy",
    title: "Changing your password can't get stuck",
    detail: "If the request to change your password is refused, the button is ready again, and the current-password check is kept.",
    category: "reliability",
    audience: "students",
    sourcePrs: [114],
    sourceFiles: ["src/app/(product)/(app)/settings/page.tsx"],
    studentVisible: true,
  },
];

/** The release after The Next Chapter: #112 to #114, with #113 (Discover, open) left out. */
export function nextRelease(): DiscoverRelease {
  const first = THE_NEXT_CHAPTER;
  return {
    id: "a-steadier-rhythm",
    schemaVersion: first.schemaVersion,
    revision: 1,
    slug: "a-steadier-rhythm",
    kind: "minor",
    name: "January 2027 release",
    category: "feature-update",
    title: "A Steadier Rhythm",
    subtitle: "Goals, habits and plans, each in a space of its own.",
    summary: "Short Term Goals, My Habits and the Roadmap now open one view at a time, and Settings fits a phone.",
    status: "draft",
    previousReleaseId: first.id,
    source: {
      repository: first.source.repository,
      firstPr: 112,
      lastPr: 114,
      baseCommit: first.source.targetCommit,
      targetCommit: "24813ef276f884f1c321ec7aebb2eba2615b2ae7",
      auditedAt: "2026-12-03T23:00:00Z",
      includedPrs: [112, 114],
      excludedPrs: [113],
    },
    availability: { students: true, demo: true, public: true },
    announcement: { enabled: false, announceRevision: 1 },
    // A different arrangement: habits lead, goals and the Roadmap after, Settings last.
    chapters: [
      {
        id: "your-rhythm",
        eyebrow: "Chapter 01",
        title: "Your Rhythm",
        headline: "See what's left today.",
        introduced: "My Habits counts what's done out of what's due, and each habit has a journey of its own.",
        matters: "A missed day is a plain ring, so starting again is easy.",
        features: [{ feature: "rhythm-habit-views", role: "lead" }],
        presentation: { layout: "editorial", art: "horizon", motion: "calm" },
        actions: [{ kind: "open", label: "Open My Habits", destination: "habits" }],
      },
      {
        id: "one-goal-at-a-time",
        eyebrow: "Chapter 02",
        title: "One Goal at a Time",
        headline: "Decide. Begin. Progress.",
        introduced: "Short Term Goals and the Roadmap each open one view at a time, with a studio to create in.",
        matters: "Each goal and plan has room for its details.",
        features: [
          { feature: "ascend-goal-spaces", role: "lead" },
          { feature: "horizon-roadmap-views", role: "supporting" },
        ],
        presentation: { layout: "gallery", art: "notebook", motion: "still" },
        actions: [{ kind: "open", label: "Open Short Term Goals", destination: "goals" }],
      },
      {
        id: "settings-on-phones",
        eyebrow: "Chapter 03",
        title: "Settings on Phones",
        headline: "Every setting within reach.",
        introduced: "Settings wraps its sections on a phone and opens the heavier ones when you reach them.",
        matters: "Nothing scrolls sideways.",
        features: [{ feature: "mobile-settings", role: "lead" }],
        presentation: { layout: "quiet", art: "shield", motion: "still" },
        actions: [{ kind: "open", label: "Open Settings", destination: "settings" }],
      },
    ],
    releaseNotes: ["password-change-busy"],
  } as DiscoverRelease;
}
