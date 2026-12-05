# Project Lumen: coverage

Every lesson, how it can be taken, and where it's opened. Generated from
the registry and the lessons themselves (`src/lib/walkthroughs/`), and
held there by `tests/lumen.test.ts`. Architecture and conventions are in
the [guide](README.md); what was verified is in the [report](REPORT.md).

## Modes

All 22 lessons have **Show me** and **Let me try**. **Guide me** is on the
17 lessons whose page holds the first steps itself. Daily Capture, Focus
Mode and Echo are workspaces opened over any page, and Help & feedback and
Review DoOrDie have no page of their own, so they have no guide.

| Lesson | Show me | Let me try | Guide me |
| --- | :---: | :---: | :---: |
| Home | ✓ | ✓ | ✓ |
| Daily Capture | ✓ | ✓ | — |
| Focus Mode | ✓ | ✓ (Focus engine, practice clock) | — |
| Echo | ✓ | ✓ (Echo's own answers, precomputed) | — |
| Daily Journal | ✓ | ✓ | ✓ |
| Short Term Goals | ✓ | ✓ (real INTENT Engine) | ✓ |
| My Habits | ✓ | ✓ (real INTENT and Habit Engines) | ✓ |
| Roadmap | ✓ | ✓ | ✓ |
| Subject Progress | ✓ | ✓ | ✓ |
| Revision | ✓ | ✓ (real revision dates) | ✓ |
| My Health | ✓ | ✓ | ✓ |
| Sleep | ✓ | ✓ | ✓ |
| Mock Analytics | ✓ | ✓ (the mock form's scoring) | ✓ |
| Current Affairs | ✓ | ✓ | ✓ |
| Library | ✓ | ✓ | ✓ |
| Mistake Tracker | ✓ | ✓ | ✓ |
| Personal Diary | ✓ | ✓ | ✓ |
| Performance Review | ✓ | ✓ | ✓ |
| Study Coach | ✓ | ✓ | ✓ |
| Knowledge Graph | ✓ | ✓ | ✓ |
| Help & feedback | ✓ | ✓ | — |
| Review DoOrDie | ✓ | ✓ | — |

## Lessons

Duration is Show me at normal speed with a moment to read at each pause.
"Picture" steps explain an idea; "outcomes" is the step where one entry
becomes connected progress. Versions are unchanged from before Lumen.

| Lesson | Group | Version | Duration | Chapters | Show me steps | Deeper chapters | Let me try | Guide me | Final action | Page (first-use offer) | Form offer | Introduction |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Home (`home`) | Getting started | v1 | 38 s | Where you are · Your Today · Record | 7 (5 form, 0 picture, 1 outcomes) | — | 3 steps | 3 steps | Back to Home | /dashboard (no auto-offer) | — | Know where you stand, every day. |
| Daily Capture (`daily-capture`) | Getting started | v1 | 43 s | Your day · Study · Finish | 7 (3 form, 2 picture, 1 outcomes) | Revision, Weekly targets, Goals, Habits, Life | 4 steps | — | Start my entry | — | daily-capture | Let's record what you accomplished today. |
| Focus Mode (`focus`) | Intelligent preparation | v2 | 50 s | Why Focus · Choose · Focus · Accomplish | 7 (0 form, 5 picture, 1 outcomes) | — | Focus practice (engine on a practice clock) | — | Start focusing | — | — | Make time for what matters. |
| Echo (`echo`) | Intelligent preparation | v2 | 50 s | Why Echo · Tell · Review · Done | 7 (0 form, 5 picture, 1 outcomes) | — | Echo practice (tell, permission, question, review) | — | Try Echo myself | — | — | You already did the work. |
| Daily Journal (`journal`) | Getting started | v1 | 35 s | A day · Connected | 5 (2 form, 1 picture, 1 outcomes) | — | 3 steps | 2 steps | Record today | /journal | — | Every day you've studied, in one place. |
| Short Term Goals (`goals`) | Direction and discipline | v3 | 47 s | Decide · Begin · Achieve | 7 (4 form, 1 picture, 1 outcomes) | — | 3 steps | 4 steps | Create my goal | /goals | — | What would you like to achieve? |
| My Habits (`habits`) | Direction and discipline | v3 | 44 s | Begin · Repeat · Continue | 7 (3 form, 2 picture, 1 outcomes) | — | 3 steps | 3 steps | Create my habit | /habits | — | Small actions, repeated with purpose. |
| Roadmap (`roadmap`) | Direction and discipline | v2 | 48 s | Direction · Plan · Work | 9 (6 form, 1 picture, 1 outcomes) | — | 4 steps | 4 steps | Start planning | /roadmap | — | Let's turn your ambition into a plan. |
| Subject Progress (`subjects`) | Study and improve | v1 | 24 s | Build it · Connected | 4 (2 form, 0 picture, 1 outcomes) | — | 5 steps | 1 step | Open my syllabus | /subjects | — | See your syllabus take shape. |
| Revision (`revision`) | Study and improve | v1 | 25 s | Revise · Connected | 4 (1 form, 1 picture, 1 outcomes) | — | 2 steps | 1 step | Go to my queue | /revision | — | How much could you remember? |
| My Health (`life`) | Your personal space | v1 | 27 s | Log · Connected | 4 (1 form, 1 picture, 1 outcomes) | — | 4 steps | 1 step | Log today | /wellbeing | — | Notice how you're really doing. |
| Sleep (`sleep`) | Your personal space | v1 | 27 s | Your night · Connected | 4 (1 form, 1 picture, 1 outcomes) | — | 4 steps | 1 step | Record my night | /wellbeing/sleep | — | How did you sleep? |
| Mock Analytics (`mocks`) | Study and improve | v1 | 26 s | Record · Connected | 4 (1 form, 1 picture, 1 outcomes) | — | 3 steps | 1 step | Log my mock | /mocks | — | Let's understand what your last mock taught you. |
| Current Affairs (`current-affairs`) | Study and improve | v1 | 24 s | Note | 3 (1 form, 0 picture, 1 outcomes) | — | 5 steps | 1 step | Add my note | /current-affairs | — | Keep the news that matters. |
| Library (`library`) | Study and improve | v1 | 21 s | Add | 3 (1 form, 0 picture, 1 outcomes) | — | 4 steps | 1 step | Add my book | /books | — | Every book, and how far you've got. |
| Mistake Tracker (`mistakes`) | Study and improve | v1 | 28 s | Log · Connected | 4 (1 form, 1 picture, 1 outcomes) | — | 5 steps | 1 step | Log my mistake | /mistakes | — | Turn a mistake into a lesson. |
| Personal Diary (`diary`) | Your personal space | v2 | 27 s | Write | 5 (3 form, 0 picture, 1 outcomes) | — | 2 steps | 3 steps | Start writing | /diary | — | A quiet space, just for you. |
| Performance Review (`performance-review`) | Study and improve | v1 | 23 s | Review · Connected | 4 (2 form, 0 picture, 1 outcomes) | — | 3 steps | 1 step | Review my week | /performance-review | — | Look back, then move forward. |
| Study Coach (`coach`) | Intelligent preparation | v1 | 21 s | Decide | 4 (2 form, 0 picture, 1 outcomes) | — | 2 steps | 1 step | See my suggestions | /coach | — | Advice you can check. |
| Knowledge Graph (`knowledge-graph`) | Study and improve | v1 | 27 s | Link | 4 (1 form, 1 picture, 1 outcomes) | — | 3 steps | 2 steps | Explore my graph | /knowledge-graph | — | See how topics connect. |
| Help & feedback (`feedback`) | Help and community | v1 | 13 s | Send | 2 (1 form, 0 picture, 0 outcomes) | — | 3 steps | — | Write my message | — | — | Tell us what would help. |
| Review DoOrDie (`product-review`) | Help and community | v1 | 13 s | Review | 2 (1 form, 0 picture, 0 outcomes) | — | 4 steps | — | Write my review | — | — | Share your experience, on your terms. |

Every Show me ends on a completion step (counted above). The Learning
Centre lists a lesson only when this account can use its feature: Echo and
Focus Mode follow their own availability, Help & feedback needs Help, and
Review DoOrDie needs a signed-in account.

## The required lesson copy

| Lesson | Where | Words |
| --- | --- | --- |
| All | The control | **Show me how** (replaces "How to fill") |
| All | The introduction | **Show me**, **Let me try**, **Maybe later**; "Guide me on the real page" at the end of Show me and of a practice |
| All | Let me try header | **Practice mode — Nothing is saved to your account.** |
| Echo | Show me | "You already did the work." / "Recording it shouldn't feel like more work." … "Echo needs one more detail." … ends on **"Tell. Review. Done."** |
| Echo | Final action | **Try Echo myself** |
| Focus Mode | Show me | "Make time for what matters." … ends on **"Choose. Focus. Accomplish."** No claim of blocking distractions. |
| Focus Mode | Final action | **Start focusing** |
| Daily Capture | Introduction | "Let's record what you accomplished today." Core workflow first; Revision, Weekly targets, Goals, Habits and Life are optional deeper chapters. |
| Settings | Section | **Learning Centre**, "Discover DoOrDie at your own pace." |
| Outcomes | Connection kinds | "Happens automatically", "Happens when this condition is met", "You decide", "Calculated for you", "Something you can do next" |

## Guide me targets

Each step points at a selector that already exists in the page's markup.
`tests/lumen.test.ts` checks every selector is still in the file listed in
`src/lib/walkthroughs/guide.ts`.

| Lesson | Steps (selector) |
| --- | --- |
| Home | `[data-genesis-primary]` → `#genesis-today` → `dock-add-entry` |
| Daily Journal | `journal.capture` → `journal.search` |
| Short Term Goals | `goal-new` / `goal-first` → `goal-studio` input → `goal-understanding` → `goal-finish` |
| My Habits | `habit-new` / `habit-first` → `habit-studio` input → `habit-finish` |
| Roadmap | `horizon-create` / `horizon-first-plan` → `horizon-level-week` → `horizon-step-next` → `horizon-finish` |
| Personal Diary | `diary-write-new` / `diary-write-first` → `diary-body` → `diary-finish` |
| Subject Progress | `subjects.new` |
| Revision | `revision.add` |
| My Health | `life.log` |
| Sleep | `sleep.record` |
| Mock Analytics | `mocks.log` |
| Current Affairs | `current-affairs.add` |
| Library | `library.add` |
| Mistake Tracker | `mistakes.log` |
| Performance Review | `performance-review.open` |
| Study Coach | `coach.views` |
| Knowledge Graph | `graph.search` → `graph.canvas` |

Names like `revision.add` are `data-walkthrough-target` attributes added
for Lumen; the rest are existing `data-testid`s or ids. On most pages with
one step, that control opens a dialog for the rest of the flow, and the
guide steps aside while the dialog is open: a dialog's focus trap would
keep the student from the guide's note. The Study Coach's single step
points at its views on the page itself.
