import type { WalkthroughId } from "./types";

/* ════════════════════════════════════════════════════════════════
   PROJECT LUMEN — the field contracts
   For each lesson, the labels, options and sentences its replica, its
   pictures and its practice show from the real app, which must still
   exist, word for word, in the real form or workspace they teach. A contract test (tests/walkthroughs-contract) reads each
   source file and fails if a label has gone, so a form that is renamed
   or restructured makes the walkthrough's test fail rather than letting
   the demonstration drift quietly out of date.

   These are deliberately a representative sample, not every string: enough
   that a meaningful change to the form breaks the test and prompts an
   update to the walkthrough.
   ════════════════════════════════════════════════════════════════ */

export interface FieldContract {
  /** A visible string the real form renders. */
  label: string;
  /** The file that renders it. */
  source: string;
}

export const FIELD_CONTRACTS: Record<WalkthroughId, FieldContract[]> = {
  home: [
    { label: "Your World", source: "src/components/dashboard/genesis/genesis-world.tsx" },
    { label: "Your next step", source: "src/components/dashboard/genesis/genesis-next-step.tsx" },
    { label: "Not now", source: "src/components/dashboard/genesis/genesis-next-step.tsx" },
    { label: "Other suggestions", source: "src/components/dashboard/genesis/genesis-next-step.tsx" },
    { label: "Your Today", source: "src/components/dashboard/genesis/genesis-today.tsx" },
    { label: "This week's plan", source: "src/components/dashboard/genesis/genesis-today.tsx" },
    { label: "Your Growth", source: "src/components/dashboard/genesis/genesis-growth.tsx" },
    { label: "Moments of progress", source: "src/components/dashboard/genesis/genesis-growth.tsx" },
    { label: "More insights", source: "src/components/dashboard/genesis/genesis-growth.tsx" },
    { label: "Last 14 days", source: "src/components/dashboard/genesis/genesis-growth.tsx" },
    { label: "Finish my entry", source: "src/components/capture/capture-workspace.tsx" },
  ],
  echo: [
    { label: "How was your study day?", source: "src/components/echo/echo-tell.tsx" },
    { label: "What did you accomplish?", source: "src/components/echo/echo-tell.tsx" },
    { label: "Review changes", source: "src/components/echo/echo-tell.tsx" },
    { label: "I'd rather type", source: "src/components/echo/echo-tell.tsx" },
    { label: "Here's what I'll update", source: "src/components/echo/echo-review.tsx" },
    { label: "Allow health readings", source: "src/components/echo/echo-review.tsx" },
    { label: "Confirm and save", source: "src/components/echo/echo-review.tsx" },
    { label: "Your progress is recorded.", source: "src/components/echo/presentation.ts" },
    { label: "Recorded in demo", source: "src/components/echo/labels.ts" },
    // Project LUMEN: the home composer, the permission, the question and the review, as the practice shows them.
    { label: "Tell Echo, or ask it", source: "src/components/echo/echo-home.tsx" },
    { label: "English, Hindi or Hinglish · Enter to review", source: "src/components/echo/echo-home.tsx" },
    { label: "Allow Echo to prepare this health entry?", source: "src/components/echo/echo-review.tsx" },
    { label: "For this sitting only. It turns off when you close Echo.", source: "src/components/echo/echo-review.tsx" },
    { label: "to check before saving", source: "src/components/echo/echo-review.tsx" },
    { label: "Add to what's there, or make it the total?", source: "src/components/echo/presentation.ts" },
    { label: "Leave this change out", source: "src/components/echo/echo-review.tsx" },
    { label: "Adds to what's there", source: "src/components/echo/presentation.ts" },
    { label: "Replaces what's there", source: "src/components/echo/presentation.ts" },
    { label: "Adds to the record", source: "src/components/echo/presentation.ts" },
    { label: "New record", source: "src/components/echo/presentation.ts" },
    { label: "Select a change to save", source: "src/components/echo/echo-review.tsx" },
    { label: "These stay out of this save. Nothing about them is changed.", source: "src/components/echo/echo-review.tsx" },
  ],
  focus: [
    { label: "Make this moment count.", source: "src/components/focus/focus-setup.tsx" },
    { label: "How would you like to study?", source: "src/components/focus/focus-setup.tsx" },
    { label: "Deep concentration", source: "src/components/focus/presentation.ts" },
    { label: "Start focusing", source: "src/components/focus/focus-setup.tsx" },
    { label: "Pause", source: "src/components/focus/presentation.ts" },
    { label: "Minimize Focus Mode", source: "src/components/focus/focus-workspace.tsx" },
    { label: "Another step forward.", source: "src/components/focus/focus-summary.tsx" },
    { label: "Add this study time to your Daily Journal?", source: "src/components/focus/focus-summary.tsx" },
    { label: "to Journal", source: "src/components/focus/focus-summary.tsx" },
    // Project LUMEN: the four ways to study, the live controls and the journal choice.
    { label: "Quick focus", source: "src/components/focus/presentation.ts" },
    { label: "Study in focused intervals with short breaks.", source: "src/components/focus/presentation.ts" },
    { label: "A longer, uninterrupted study block.", source: "src/components/focus/presentation.ts" },
    { label: "Set my own time", source: "src/components/focus/presentation.ts" },
    { label: "Choose how long you want to study.", source: "src/components/focus/presentation.ts" },
    { label: "Study freely", source: "src/components/focus/presentation.ts" },
    { label: "Start now and track your study time.", source: "src/components/focus/presentation.ts" },
    { label: "Paused time never counts.", source: "src/components/focus/presentation.ts" },
    { label: "Break time is never added as study.", source: "src/components/focus/presentation.ts" },
    { label: "Start next round", source: "src/components/focus/presentation.ts" },
    { label: "Skip the break", source: "src/components/focus/presentation.ts" },
    { label: "Keep in Focus history only", source: "src/components/focus/focus-summary.tsx" },
    { label: "Which subject did you study?", source: "src/components/focus/focus-summary.tsx" },
    { label: "What are you studying?", source: "src/components/focus/focus-setup.tsx" },
    { label: "No subject yet", source: "src/components/focus/focus-setup.tsx" },
  ],
  "daily-capture": [
    { label: "Review & finish", source: "src/components/capture/capture-workspace.tsx" },
    { label: "Finish my entry", source: "src/components/capture/capture-workspace.tsx" },
    { label: "Your day", source: "src/components/capture/capture-workspace.tsx" },
    { label: "Tell Echo, or ask it.", source: "src/components/capture/echo-hero.tsx" },
    { label: "Record your study, topics, revision and health, set a goal, or ask how your preparation is going. You review every change first.", source: "src/components/capture/echo-hero.tsx" },
    { label: "Prefer to enter it yourself?", source: "src/components/capture/day-overview.tsx" },
    { label: "Quick log", source: "src/components/capture/quick-log.tsx" },
    { label: "Add entry", source: "src/lib/dock-today.ts" },
    { label: "Topics completed", source: "src/components/journal/journal-editor.tsx" },
    { label: "Put ", source: "src/components/journal/journal-editor.tsx" }, // "Put this topic on the revision queue."
    { label: "Your weekly targets", source: "src/components/journal/weekly-targets.tsx" },
    { label: "Choose a subject", source: "src/components/journal/journal-editor.tsx" },
    // Project LUMEN: the review before finishing, as the lesson and practice show it.
    { label: "Review your day", source: "src/components/capture/day-review.tsx" },
    { label: "Here's what finishing will save. Change anything first if you like.", source: "src/components/capture/day-review.tsx" },
    { label: "Daily consistency", source: "src/lib/project-one/summary.ts" },
  ],
  journal: [
    { label: "Save entry", source: "src/components/journal/composer.tsx" },
    { label: "One line that captures the day", source: "src/components/journal/journal-editor.tsx" },
    { label: "How did today really go?", source: "src/components/journal/journal-editor.tsx" },
  ],
  goals: [
    { label: "Small victories. Extraordinary destinations.", source: "src/components/goals/ascend-overview.tsx" },
    { label: "New goal", source: "src/components/goals/ascend-overview.tsx" },
    { label: "What would you like to achieve?", source: "src/components/goals/goal-studio-fields.tsx" },
    { label: "e.g. Study 40 hours this week", source: "src/components/goals/goal-studio-fields.tsx" },
    { label: "Here's how we'll track it", source: "src/components/goals/goal-studio-fields.tsx" },
    { label: "Time period", source: "src/components/goals/goal-studio-fields.tsx" },
    { label: "Updates automatically", source: "src/components/goals/goal-studio-fields.tsx" },
    { label: "Your current progress", source: "src/components/goals/goal-studio-fields.tsx" },
    { label: "Finish & create goal", source: "src/components/goals/ascend-studio.tsx" },
    { label: "Number of hours", source: "src/lib/intent/capabilities.ts" },
    { label: "Your focus right now", source: "src/components/goals/ascend-focus.tsx" },
    { label: "Your new total", source: "src/components/goals/ascend-parts.tsx" },
    { label: "Mark complete", source: "src/components/goals/ascend-goal-card.tsx" },
    { label: "Look how far you've come.", source: "src/components/goals/ascend-achievements.tsx" },
    { label: "From your weekly Roadmap", source: "src/components/goals/ascend-weekly.tsx" },
  ],
  habits: [
    { label: "What would you like to do consistently?", source: "src/components/habits/rhythm-studio.tsx" },
    { label: "e.g. Study for 6 hours every day", source: "src/components/habits/rhythm-studio.tsx" },
    { label: "Here's your habit", source: "src/components/habits/rhythm-studio.tsx" },
    { label: "How often?", source: "src/components/habits/rhythm-studio.tsx" },
    { label: "We'll check this automatically", source: "src/components/habits/rhythm-studio.tsx" },
    { label: "Let me also mark it done myself", source: "src/components/habits/rhythm-studio.tsx" },
    { label: "Finish & build habit", source: "src/components/habits/rhythm-studio.tsx" },
    { label: "Find your rhythm.", source: "src/components/habits/rhythm-today.tsx" },
    { label: "New habit", source: "src/components/habits/rhythm-today.tsx" },
    { label: "Done today", source: "src/components/habits/rhythm-today.tsx" },
    { label: "Rest day", source: "src/components/habits/rhythm-today.tsx" },
    { label: "The last eight weeks", source: "src/components/habits/rhythm-journey.tsx" },
    { label: "Corrected by you", source: "src/components/habits/rhythm-calendar.tsx" },
  ],
  roadmap: [
    { label: "Your next step", source: "src/components/roadmap/horizon-journey.tsx" },
    { label: "Create my first plan", source: "src/components/roadmap/horizon-empty-state.tsx" },
    { label: "Explore how it works", source: "src/components/roadmap/horizon-empty-state.tsx" },
    { label: "How far ahead would you like to plan?", source: "src/components/roadmap/horizon-studio.tsx" },
    { label: "The next 7 days", source: "src/lib/horizon.ts" },
    { label: "Which week?", source: "src/components/roadmap/horizon-studio.tsx" },
    { label: "What would you like to achieve?", source: "src/components/roadmap/horizon-studio.tsx" },
    { label: "The work you will actually do.", source: "src/lib/horizon.ts" },
    { label: "Not saved yet", source: "src/components/roadmap/horizon-studio.tsx" },
    { label: "Finish planning", source: "src/components/roadmap/horizon-studio.tsx" },
    { label: "Saved on this device", source: "src/lib/horizon.ts" },
    { label: "Find a plan…", source: "src/components/roadmap/horizon-library.tsx" },
    { label: "Planned work done", source: "src/components/roadmap/shared.tsx" },
    { label: "What you planned", source: "src/components/roadmap/horizon-review.tsx" },
    { label: "What you completed", source: "src/components/roadmap/horizon-review.tsx" },
    { label: "Finish review", source: "src/components/roadmap/horizon-review.tsx" },
  ],
  subjects: [
    { label: "Add a topic", source: "src/app/(product)/(app)/subjects/page.tsx" },
    { label: "Add subject", source: "src/app/(product)/(app)/subjects/page.tsx" },
    { label: "General Studies I", source: "src/lib/subjects.ts" },
  ],
  revision: [
    { label: "Recalled", source: "src/app/(product)/(app)/revision/page.tsx" },
    { label: "Forgot", source: "src/app/(product)/(app)/revision/page.tsx" },
    { label: "Add item", source: "src/app/(product)/(app)/revision/page.tsx" },
  ],
  life: [
    { label: "Went to bed", source: "src/components/sleep/sleep-editor.tsx" },
    { label: "Woke up", source: "src/components/sleep/sleep-editor.tsx" },
    { label: "How well you slept", source: "src/components/sleep/sleep-editor.tsx" },
    { label: "Log the day", source: "src/components/life/life-form.tsx" },
  ],
  sleep: [
    { label: "Last night · Went to bed", source: "src/components/sleep/sleep-editor.tsx" },
    { label: "Save and start my day", source: "src/components/sleep/sleep-editor.tsx" },
    { label: "Actual time asleep", source: "src/components/sleep/sleep-editor.tsx" },
  ],
  mocks: [
    { label: "Test name", source: "src/components/mocks/composer.tsx" },
    { label: "Attempted", source: "src/components/mocks/composer.tsx" },
    { label: "Save mock", source: "src/components/mocks/composer.tsx" },
  ],
  "current-affairs": [
    { label: "Headline", source: "src/app/(product)/(app)/current-affairs/page.tsx" },
    { label: "What happened?", source: "src/app/(product)/(app)/current-affairs/page.tsx" },
    { label: "Prelims", source: "src/app/(product)/(app)/current-affairs/page.tsx" },
  ],
  library: [
    { label: "Title", source: "src/app/(product)/(app)/books/page.tsx" },
    { label: "Current page", source: "src/app/(product)/(app)/books/page.tsx" },
    { label: "e.g. Indian Polity", source: "src/app/(product)/(app)/books/page.tsx" },
  ],
  mistakes: [
    { label: "Error category", source: "src/app/(product)/(app)/mistakes/page.tsx" },
    { label: "Correct answer", source: "src/app/(product)/(app)/mistakes/page.tsx" },
    { label: "Save mistake", source: "src/app/(product)/(app)/mistakes/page.tsx" },
  ],
  diary: [
    { label: "Write a new entry", source: "src/components/diary/diary-library.tsx" },
    { label: "Write with this prompt", source: "src/components/diary/diary-library.tsx" },
    { label: "Give this moment a title...", source: "src/components/diary/diary-editor.tsx" },
    { label: "Whatever is on your mind, this space is yours.", source: "src/components/diary/diary-editor.tsx" },
    { label: "Finish", source: "src/components/diary/diary-editor.tsx" },
    { label: "Saves automatically", source: "src/lib/diary-session.ts" },
    { label: "Need inspiration?", source: "src/components/diary/diary-editor.tsx" },
    { label: "Edit entry", source: "src/components/diary/diary-reader.tsx" },
  ],
  "performance-review": [
    { label: "What went well?", source: "src/lib/performance.ts" },
    { label: "Complete review", source: "src/components/reviews/review-editor.tsx" },
  ],
  coach: [
    { label: "The evidence", source: "src/components/coach/coach-views.tsx" },
    { label: "Apply changes", source: "src/components/coach/coach-views.tsx" },
  ],
  "knowledge-graph": [
    { label: "Create link", source: "src/components/graph/node-detail.tsx" },
    { label: "Search topics to link", source: "src/components/graph/node-detail.tsx" },
  ],
  feedback: [
    { label: "Bug report", source: "src/lib/report.ts" },
    { label: "Send to the team", source: "src/components/help/feedback-form.tsx" },
    { label: "Include technical details", source: "src/components/help/feedback-form.tsx" },
  ],
  "product-review": [
    { label: "A headline", source: "src/components/settings/review-wizard.tsx" },
    { label: "Public student testimonial", source: "src/components/settings/review-wizard.tsx" },
  ],
};
