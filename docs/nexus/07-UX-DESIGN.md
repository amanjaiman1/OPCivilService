# Project NEXUS · 07 · Experience design

The brief's addendum asks for a design a complete beginner can use without
being taught. The intelligence should be visible but never overclaimed. The
page should show one thing at a time, work at 320 px, and paint correctly in
every theme. This page covers the three concepts that were compared, the one
chosen, what it is made of, and how it was checked in a browser.

## The three concepts

All three are drawn on the same made-up records at `/nexus-concepts`
(`src/app/nexus-concepts`). They are static pictures: the switch only changes
which one is shown. The route is a 404 in production unless the build sets
`NEXT_PUBLIC_NEXUS_CONCEPTS=1`, and it is never indexed.

| A · Thread | B · Studio (chosen) | C · Command |
|---|---|---|
| ![Thread](evidence/concept-thread-1440.jpg) | ![Studio](evidence/concept-studio-1440.jpg) | ![Command](evidence/concept-command-1440.jpg) |
| A conversation. Echo speaks first, and answers and reviews arrive as messages. | One calm surface: a greeting, the orb, one composer, the most useful suggestions, four shortcuts, Discover. | A command bar that shows what it understood as you type, with results below. |

Phone pictures: [Thread](evidence/concept-thread-390.jpg),
[Studio](evidence/concept-studio-390.jpg),
[Command](evidence/concept-command-390.jpg).

### How they compare

These ratings are a design judgement against the addendum's criteria. **No
user research was done.** Testing with real beginners is listed in
[13-FINAL-IMPLEMENTATION-REPORT.md](13-FINAL-IMPLEMENTATION-REPORT.md) as a
next step for the owner.

| Criterion | A · Thread | B · Studio | C · Command |
|---|---|---|---|
| A beginner understands it | Fair. A chat is familiar, but an empty thread doesn't say what to type. | **Strong.** A greeting that says something true, one box, labelled shortcuts, and examples that fill the box. | Weak. A command bar assumes the student already knows what to type. |
| Looks capable without overclaiming | Weak. A chat invites the belief that Echo is a free-form AI, which the brief forbids claiming. | **Strong.** The record-based greeting and suggestions show what Echo knows, and nothing more. | Strong. Precise and quick. |
| Efficient for daily use | Fair. Every answer and review lengthens the thread, and a review of six changes is cramped in a bubble. | **Strong.** The composer is focused on opening; Enter reviews; each suggestion is one press. | Strong for someone who knows the commands. |
| Discoverable | Weak. What Echo can do is hidden until asked. | **Strong.** Four shortcuts and Discover, with nine categories of tested examples. | Weak. Results appear only after typing. |
| Phone | Fair. Long reviews in bubbles get very long. | **Strong.** Checked at 320 px (below). | Fair. Live results compete with the keyboard for space. |
| Accessibility | Fair. A live thread needs careful announcements and long scrollback. | **Strong.** Real buttons and labels, focus placed in the composer, reduced motion respected. | Fair. A live result list needs a full combobox pattern. |
| Themes | Strong | Strong | Strong |
| Fits Echo's tested stages (Tell → Review → Done) | No. The review and outcome would be rebuilt as messages. | **Yes.** The home is the Tell stage; review and outcome stay. | Partly. "Understood as you type" would run the pipeline on every keystroke. |

**Chosen: B · Studio.** It borrows from the other two: from C, a line that
says what Echo understood (the composer's hint turns into "A question:
answered from your records, nothing changes", and the button into "Ask"); from
A, a warm opening line from the records.

## The home, one thing at a time

| Desktop, opened from Goals | Phone, 320 px |
|---|---|
| ![The home](evidence/echo-home-from-goals-1440.jpg) | ![The home at 320 px](evidence/echo-home-phone-320.jpg) |

From top to bottom (`src/components/echo/echo-home.tsx`):

1. **One greeting.** The time of day, a title, and at most one line about the
   student's preparation, only when the records support it ("Yesterday you
   studied Modern History and Ethics (GS4) for 8.5 hours."). A new account is
   asked "What would you like to accomplish today?"
2. **The signature orb.** Its state comes from what Echo is really doing (see
   [05-ECHO-INTELLIGENCE.md](05-ECHO-INTELLIGENCE.md#the-signature-orb)).
3. **One composer** for everything: a day to record, a goal, a question, a
   follow-up. It has a microphone button when voice is offered, and Review
   (or Ask, for a question). Opened from a page, it suggests an example that
   fits the page ("For example: I want to run 30 km this week" on Goals).
4. **Up to three suggestions**, each with its reason. The first is the primary
   recommendation: across the full width and tinted. Pressing one only fills
   the composer, opens a page, or prepares a Focus session.
5. **Four shortcuts**: Record my day, Set a goal, Ask about progress, Log
   health. Each opens Discover on its category. Opened from a page, that
   page's category comes first.
6. **Discover Echo**, closed unless opened from a page or asked for. It has
   nine categories of examples; [screenshot](evidence/echo-discover-1440.jpg).
   Choosing an example puts it in the composer to change. Nothing is sent or
   saved until Review and Confirm.

> **Since Echo Continuity Phase 03 (ONE ECHO)**, items 2, 3, 5 and 6 changed:
> the orb is the workspace header's mark in every step, the composer's
> placeholder is the same on every page, the four shortcuts are actions
> (Record my day, Create a goal, Plan today, What should I revise?), and
> Discover is by intention, in seven. See
> [docs/continuity/03-ux.md](../continuity/03-ux.md#phase-03-project-one-echo).

## Answers, reviews and outcomes

| An answer | The review, with what saving would move | The verified outcome |
|---|---|---|
| ![Answer](evidence/echo-answer-1440.jpg) | ![Review](evidence/echo-run-review-1440.jpg) | ![Outcome](evidence/echo-run-outcome-1440.jpg) |

- **An answer** shows the question as Echo understood it, the figure, the
  headline, what it's made of, its period, its sources (links to the pages)
  and up to three actions. It writes nothing, and the stage stays on Tell.
- **The review** adds "Saving this would also move", with each goal and habit
  and its bar. It shows the follow-up notice when words were read with what
  was said before ([screenshot](evidence/echo-followup-review-1440.jpg)). A
  new goal's card is titled "New goal", its target carries its unit
  ("30 km") and its deadline reads as a date ("Sun 06 Dec 2026")
  ([screenshot](evidence/echo-goal-review-1440.jpg)).
- **A question first.** When a run is already recorded, Echo asks "Add to
  what's there, or make it the total?" and shows both results
  ([desktop](evidence/echo-run-question-1440.jpg),
  [phone](evidence/echo-run-question-390.jpg)).
- **The outcome** adds "Connected progress", measured after the save. A
  correction is said plainly ([screenshot](evidence/echo-correction-outcome-1440.jpg)).

## Entry points

"Ask Echo" sits in each page's own header. It shows only while Echo can open
and loads none of Echo's code.

| Page | Button | Echo leads with |
|---|---|---|
| Short Term Goals | Set a goal with Echo | Goals in Discover; "I want to run 30 km this week" |
| My Health | Tell Echo | Health; "I ran 4 km today" |
| Subject Progress | Tell Echo what you finished | Topics and revision; "I completed Fundamental Rights in Polity today" |
| Revision | Ask Echo what's due | Topics and revision; "Which topics are due for revision?" |
| Roadmap | Plan with Echo | Planning; "Add Modern History revision to this week's Roadmap" |

Focus Mode has no button: Echo can't open over the Focus overlay. Instead,
Echo's answers and suggestions prepare a Focus session that Focus Setup opens
with (`src/lib/focus/preset.ts`).

## Short Term Goals by category

| Before (`main`) | After |
|---|---|
| ![Before](evidence/before-after/before-goals-library-desktop.jpg) | ![After](evidence/before-after/after-goals-library-desktop.jpg) |

Goals are grouped in the product's order: Study, Syllabus, Revision, Mock
tests, Current affairs, Health, Personal. Empty groups are hidden. A row of
quick choices shows one category with its count; the Filters control is
unchanged. Phone: [before](evidence/before-after/before-goals-library-phone.jpg),
[after](evidence/before-after/after-goals-library-phone.jpg).

## Echo's first screen, before and after

| Before (`main`) | After |
|---|---|
| ![Before](evidence/before-after/before-echo-first-open-desktop.jpg) | ![After](evidence/before-after/after-echo-first-open-desktop.jpg) |
| ![Before, phone](evidence/before-after/before-echo-first-open-phone.jpg) | ![After, phone](evidence/before-after/after-echo-first-open-phone.jpg) |

Both pairs were taken the same way on 5 December 2026, on the demo's sample
account: production builds of `main` (7948cef) and of this branch, with Echo
opened from the dock's wheel (which opens it inside Your day).

## Accessibility

- The composer has a label ("Tell Echo, or ask it") and a description (its
  hint). It takes focus when the home opens.
- Every control is a real button. Shortcuts and Discover chips say whether
  they're pressed (`aria-pressed`), and the Discover toggle says whether it's
  open (`aria-expanded`). The orb is an image with a label for its state.
- Answers, follow-up readings and saves are announced through the workspace's
  live region.
- Touch targets: the microphone and Review buttons are 44 px, shortcuts
  70 px, Discover examples 46 px, answer actions 40 px, and the Discover chips
  36 px.
- Reduced motion: nothing in the home animates (checked in the browser).
  Under reduced transparency, the primary suggestion and the orb's glow use a
  solid background. In forced-colours mode, panels get visible borders and
  pressed choices an outline.

## Themes and widths, as checked in a browser

All by `tests/e2e/nexus.e2e.mjs`, unless noted:

- **The home at nine widths**, 320, 360, 375, 390, 430, 768, 1024, 1440 and
  1920 px (Lavender). At each: nothing scrolls sideways, nothing inside Echo
  is cut off at the side, and the Review button is at least 40 px high.
  Pictures: `evidence/echo-home-<width>.jpg`.
- **The home in all four themes**, Lavender, Light, Dark and Crimson Liquid
  Glass, at 1440 and 390 px, with nothing scrolling sideways at 390.
  Pictures: `evidence/echo-home-<theme>-<width>.jpg`.
- **A phone at 320 × 640** (touch, 2× pixels): the composer is at least
  220 px wide and the Review button is on screen.
- **The review in all four themes at eight widths** (320 to 1920 px, no
  360): the existing Echo suite's "every theme at every width" scenario,
  which passed on this branch.
- **Your day in all four themes at every width**: Project ONE's scenario O
  passed on this branch. Your day is where the dock's wheel opens Echo.

Not checked: a real phone's on-screen keyboard (it can't be emulated here),
and Firefox and WebKit (not installed in this environment).
