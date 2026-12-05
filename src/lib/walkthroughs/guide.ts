import type { GuideStep, WalkthroughId } from "./types";

/* ════════════════════════════════════════════════════════════════
   PROJECT LUMEN — Guide me, on the real page
   A few steps per page, each naming a real control by a selector that
   already exists in the page's own markup (a test id, or the
   `data-walkthrough-target` the page sets for its lessons). The coach
   (components/walkthrough/player/guide.tsx) only measures these: it
   never clicks, types, submits or changes anything, and the page stays
   fully usable around it. A step whose control isn't on screen says so
   and can be skipped.

   tests/lumen.test.ts checks every selector here still appears in the
   source of the page it belongs to, so a page that changes makes the
   guide's test fail rather than leaving it pointing at nothing.

   Used only where it helps: pages whose first steps are on the page
   itself. Lessons without a page of their own (Daily Capture, Focus,
   Echo, Help, Review) have no guide.
   ════════════════════════════════════════════════════════════════ */

export interface GuideSource {
  /** The selector's distinctive part, and the file whose markup carries it. */
  mark: string;
  file: string;
}

export interface Guide {
  steps: GuideStep[];
  /** Where each step's selector comes from, for the contract test. */
  sources: GuideSource[];
}

const tgt = (name: string) => `[data-walkthrough-target="${name}"]`;

export const GUIDES: Partial<Record<WalkthroughId, Guide>> = {
  home: {
    steps: [
      { target: "[data-genesis-primary]", title: "Start here", text: "This is the most useful thing to do now, picked from your own records." },
      { target: "#genesis-today", title: "Your Today", text: "What's recorded, due and planned today. Each line opens the page that owns it." },
      { target: '[data-testid="dock-add-entry"]', title: "Record your day", text: "Add entry opens Daily Capture. Press it whenever you're ready.", advanceOnPress: true },
    ],
    sources: [
      { mark: "data-genesis-primary", file: "src/components/dashboard/genesis/step-action.tsx" },
      { mark: 'id="genesis-today"', file: "src/components/dashboard/genesis/genesis-today.tsx" },
      { mark: 'data-testid="dock-add-entry"', file: "src/components/layout/bottom-nav.tsx" },
    ],
  },
  journal: {
    steps: [
      { target: tgt("journal.capture"), title: "Record today", text: "This opens Daily Capture for today. Everything you record lands here.", advanceOnPress: true },
      { target: tgt("journal.search"), title: "Find any day", text: "Search by subject, topic or a word you wrote." },
    ],
    sources: [
      { mark: 'data-walkthrough-target="journal.capture"', file: "src/components/journal/journal-list.tsx" },
      { mark: 'data-walkthrough-target="journal.search"', file: "src/components/journal/journal-list.tsx" },
    ],
  },
  goals: {
    steps: [
      { target: '[data-testid="goal-new"], [data-testid="goal-first"]', title: "Start a goal", text: "Press this to open the Goal Studio. Nothing is saved until you finish.", advanceOnPress: true },
      { target: '[data-testid="goal-studio"] input', title: "Say it in one sentence", text: "Write your goal the way you'd say it, like “Study 40 hours this week”." },
      { target: '[data-testid="goal-understanding"]', title: "Check how it's tracked", text: "DoOrDie shows what it understood. Change anything that isn't right." },
      { target: '[data-testid="goal-finish"]', title: "Finish when you're happy", text: "Finish & create goal saves it. You can change it later." },
    ],
    sources: [
      { mark: 'data-testid="goal-new"', file: "src/components/goals/ascend-overview.tsx" },
      { mark: 'data-testid="goal-studio"', file: "src/components/goals/ascend-studio.tsx" },
      { mark: 'data-testid="goal-understanding"', file: "src/components/goals/goal-studio-fields.tsx" },
      { mark: 'data-testid="goal-finish"', file: "src/components/goals/ascend-studio.tsx" },
    ],
  },
  habits: {
    steps: [
      { target: '[data-testid="habit-new"], [data-testid="habit-first"]', title: "Start a habit", text: "Press this to open the Habit Studio. Nothing is saved until you finish.", advanceOnPress: true },
      { target: '[data-testid="habit-studio"] input', title: "Say what you'd like to do", text: "Like “Read the newspaper every day”. DoOrDie works out how often and how it's checked." },
      { target: '[data-testid="habit-finish"]', title: "Finish when you're happy", text: "Finish & build habit saves it, and it joins Today's Rhythm." },
    ],
    sources: [
      { mark: 'data-testid="habit-new"', file: "src/components/habits/rhythm-today.tsx" },
      { mark: 'data-testid="habit-studio"', file: "src/components/habits/rhythm-studio.tsx" },
      { mark: 'data-testid="habit-finish"', file: "src/components/habits/rhythm-studio.tsx" },
    ],
  },
  roadmap: {
    steps: [
      { target: '[data-testid="horizon-create"], [data-testid="horizon-first-plan"]', title: "Start a plan", text: "Press this to open the Planning Studio. Nothing is saved until you finish.", advanceOnPress: true },
      { target: '[data-testid="horizon-level-week"]', title: "Start with a week", text: "The next 7 days is a good first plan. A month or a year can come later." },
      { target: '[data-testid="horizon-step-next"]', title: "One step at a time", text: "Next takes you to your aim, then to the work you'll do." },
      { target: '[data-testid="horizon-finish"]', title: "Finish planning", text: "This saves the plan, and shows you where it's kept." },
    ],
    sources: [
      { mark: 'data-testid="horizon-create"', file: "src/components/roadmap/horizon-journey.tsx" },
      { mark: "horizon-level-", file: "src/components/roadmap/horizon-studio.tsx" },
      { mark: 'data-testid="horizon-step-next"', file: "src/components/roadmap/horizon-studio.tsx" },
      { mark: 'data-testid="horizon-finish"', file: "src/components/roadmap/horizon-studio.tsx" },
    ],
  },
  diary: {
    steps: [
      { target: '[data-testid="diary-write-new"], [data-testid="diary-write-first"]', title: "Open a new page", text: "Press this to start writing. No title or tags needed.", advanceOnPress: true },
      { target: '[data-testid="diary-body"]', title: "Just write", text: "Whatever is on your mind. It saves itself a moment after you pause." },
      { target: '[data-testid="diary-finish"]', title: "Finish when you're done", text: "Finish takes you back to your entries. You can open this one again any time." },
    ],
    sources: [
      { mark: 'data-testid="diary-write-new"', file: "src/components/diary/diary-library.tsx" },
      { mark: 'data-testid="diary-body"', file: "src/components/diary/diary-editor.tsx" },
      { mark: 'data-testid="diary-finish"', file: "src/components/diary/diary-editor.tsx" },
    ],
  },
  subjects: {
    steps: [{ target: tgt("subjects.new"), title: "Add your first subject", text: "Name it and choose its paper. Topics come next, from the subject's card.", advanceOnPress: true }],
    sources: [{ mark: 'data-walkthrough-target="subjects.new"', file: "src/app/(product)/(app)/subjects/page.tsx" }],
  },
  revision: {
    steps: [{ target: tgt("revision.add"), title: "Add something to revise", text: "Topics you finish in the journal join the queue by themselves. Add anything else here.", advanceOnPress: true }],
    sources: [{ mark: 'data-walkthrough-target="revision.add"', file: "src/app/(product)/(app)/revision/page.tsx" }],
  },
  life: {
    steps: [{ target: tgt("life.log"), title: "Log today", text: "Fill in only the readings you have. Blank boxes stay blank, never zero.", advanceOnPress: true }],
    sources: [{ mark: 'data-walkthrough-target="life.log"', file: "src/app/(product)/(app)/wellbeing/page.tsx" }],
  },
  sleep: {
    steps: [{ target: tgt("sleep.record"), title: "Record a night", text: "Bedtime and wake-up are enough. The time in bed is worked out for you.", advanceOnPress: true }],
    sources: [{ mark: 'data-walkthrough-target="sleep.record"', file: "src/components/sleep/sleep-history.tsx" }],
  },
  mocks: {
    steps: [{ target: tgt("mocks.log"), title: "Log a mock", text: "Name the test, then how many you attempted and got right. The score is worked out for you.", advanceOnPress: true }],
    sources: [{ mark: 'data-walkthrough-target="mocks.log"', file: "src/app/(product)/(app)/mocks/page.tsx" }],
  },
  "current-affairs": {
    steps: [{ target: tgt("current-affairs.add"), title: "Add a note", text: "A headline and why it matters is enough. Tags help you find it later.", advanceOnPress: true }],
    sources: [{ mark: 'data-walkthrough-target="current-affairs.add"', file: "src/app/(product)/(app)/current-affairs/page.tsx" }],
  },
  library: {
    steps: [{ target: tgt("library.add"), title: "Add a book", text: "Its title and the page you're on. Move the page as you read.", advanceOnPress: true }],
    sources: [{ mark: 'data-walkthrough-target="library.add"', file: "src/app/(product)/(app)/books/page.tsx" }],
  },
  mistakes: {
    steps: [{ target: tgt("mistakes.log"), title: "Log a mistake", text: "The topic, the right answer, and one line on how you'll remember it.", advanceOnPress: true }],
    sources: [{ mark: 'data-walkthrough-target="mistakes.log"', file: "src/app/(product)/(app)/mistakes/page.tsx" }],
  },
  "performance-review": {
    steps: [{ target: tgt("performance-review.open"), title: "Review a week", text: "The figures are gathered for you. Answer only what's useful.", advanceOnPress: true }],
    sources: [{ mark: 'data-walkthrough-target="performance-review.open"', file: "src/app/(product)/(app)/performance-review/page.tsx" }],
  },
  coach: {
    steps: [{ target: tgt("coach.views"), title: "Your coach's views", text: "Suggestions lists what to work on, each with its evidence. Nothing changes until you confirm." }],
    sources: [{ mark: 'data-walkthrough-target="coach.views"', file: "src/app/(product)/(app)/coach/page.tsx" }],
  },
  "knowledge-graph": {
    steps: [
      { target: tgt("graph.search"), title: "Find a topic", text: "Search for any topic in your syllabus." },
      { target: tgt("graph.canvas"), title: "Explore the web", text: "Select a topic to see what it links to, and link it to another." },
    ],
    sources: [
      { mark: 'data-walkthrough-target="graph.search"', file: "src/app/(product)/(app)/knowledge-graph/page.tsx" },
      { mark: 'data-walkthrough-target="graph.canvas"', file: "src/app/(product)/(app)/knowledge-graph/page.tsx" },
    ],
  },
};

export function guideFor(id: WalkthroughId): Guide | null {
  return GUIDES[id] ?? null;
}
