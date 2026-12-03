# Project HORIZON — Roadmap design system

This is the look and behaviour of the new Roadmap (`/roadmap`), documented as built. HORIZON is delivered in PR #112 (branch `feat/project-ascend-short-term-goals`), on top of Project ASCEND; line numbers were read while the work was in progress and can be a few lines off. Component files are in `src/components/roadmap/`, and `css:N` means line N of `horizon.module.css`. Global tokens appear here only as far as HORIZON uses them. The full set is in `docs/design-system.md`.

## 1. Principles

**Theme tokens only.** The file header says every colour is a theme token and "Nothing here is a palette of its own" (css:5–10). Colours are written as `rgb(var(--token) / alpha)`. The few literal colours are Dark overrides and one rim on the Studio bar.

**Depth is a hairline and one shadow.** Cards get a 1px `--line` border and one soft shadow. Glass is used only where a bar floats over the page (css:12–13), and the Studio bar is the only such bar (css:1888–1902).

**Motion confirms, then stops.** Motion uses only transform, opacity and stroke offsets. The road draws once, a chosen card lifts, a check draws itself, and a saved plan is marked for a moment. Nothing loops, and reduced motion stills all of it (css:13–17, 4144–4164).

**The road shows time.** HorizonPath draws the road solid up to today and faint after it, "which is time, not progress: there is no made-up percentage along it" (horizon-path.tsx:23–24). Progress is shown by rings and counts instead.

**Words first.** "Words first; the colour only underlines them" (css:321). Every state has text. The save badge, for example, pairs a coloured dot with words (horizon-bits.tsx:228–241).

**One next thing.** The Journey offers a single next step, chosen by fixed rules (horizon-journey.tsx:49; `nextStep` in src/lib/horizon.ts:366). The Studio needs only the period, and "Finish planning" is on screen at every step (horizon-studio.tsx:94).

## 2. Layout

- **Root.** `HorizonApp` renders one `div.horizon`, which holds the local tokens (horizon-app.tsx:210). Until the store hydrates, it shows the shared `<Loading />` (horizon-app.tsx:204).
- **Page width.** Every view is a `.view`: a centred flex column, `max-width: 76rem`, with a 1.25rem gap that becomes 1.5rem from 640px (css:53–65). It has no side padding; the app shell supplies that. The Studio narrows to `.studio { max-width: 54rem }` (css:1884).

| View | Rules (css) | What changes |
|---|---|---|
| Journey | `.hero` 585–602, `.nextStep` 835–920, `.nowRow` 937–1044, `.secondary` 1048–1059, `.glanceGrid` 1212–1222, `.empty` 1326–1353 | At 768px the hero splits into `minmax(0,1fr) minmax(0,1.05fr)`, and its gap is 2rem from 1024px. Also at 768px, the next-step card gets a third column for its actions and the glance tiles go from 2 to 5 columns. At ≤539px, open "now" rows drop to two columns. At 900px the secondary panels go two-up and the empty state splits text from art. |
| My plans | `.filters` 1569, `.planList` 1671 | Filters go to 4 columns at 900px. Plan rows go two-up at 1100px. |
| Studio | 1918, 1951, 2008, 2074, 2120, 2268, 2584, 2682, 2700 | Level cards go 3-up at 640px; below that, each card is a `4.5rem 1fr` row. Period fields pair up at 540px. Below 900px the step list gives way to a short "n/4 · step" label. Below 720px the Back label hides, and below 480px the save status hides. |
| Workspace | `.mission` 2786, `.workspaceGrid` 2882–2891, `.quickAdd` 3404–3424 | The direction card (month and year plans only) and the path card are full width. Below them, `.workspaceGrid` is one column until 1100px, then `minmax(0,1.7fr) minmax(0,1fr)`. The main column holds the work lists, "Dates this month", "My recorded progress" and the review card. The side column is `<aside aria-label="About this plan">`: Progress, Goals, Where it sits, Notes and the save badge. The by-subject table is collapsed in `<details data-testid="horizon-by-subject">`. |
| Review | `.evidence` 3853, `.reflectFields` 3962, `.savedAnswers` 3991 | Evidence panels go two-up at 800px; the three questions and the saved answers go three-up at 900px. |

- **Breakpoints.** The module uses min-width 540, 640, 768, 800, 900, 1024 and 1100px, and max-width 479, 539, 639, 719 and 899px. `(pointer: coarse)` appears at css:208, 1493 and 2435. There are no container queries: HorizonPath measures its own width, and the Living Journey uses a viewport query (section 6).
- **Sticky bar.** Only `.studioBar` sticks: `position: sticky; top: var(--horizon-stick, 0.5rem); z-index: 20`. It is a 999px pill of `rgb(var(--card) / 0.84)` with `blur(14px) saturate(1.2)` (css:1888–1902). A ResizeObserver sets `--horizon-stick` (horizon-studio.tsx:224–233). The bar turns solid under `data-transparency="reduced"`, `data-graphics="lite"` or `prefers-reduced-transparency` (css:1903–1914). Other layers: `.menu` has z-index 30 (css:523), and decorative content has 1.
- **Safe areas.** The module has no `env(safe-area-inset-*)`. The carry sheet gets bottom padding from the shared Modal footer, `pb-[max(0.875rem,env(safe-area-inset-bottom))]` (src/components/ui/modal.tsx:240).

## 3. Tokens

**Local custom properties** (css:20–49):

| Property | Value | Overrides | Used by |
|---|---|---|---|
| `--h-route-from`, `--h-route-to` | `rgb(var(--accent-2))`, `rgb(var(--accent))` | Dark: white at 0.55 and 0.95. Crimson uses the defaults (its `--accent-2` is Crimson Highlight, 255 102 125) | road gradient (css:683, 686) |
| `--h-glow` | `rgb(var(--accent) / 0.2)` | Dark: white at 0.08. Lite graphics: `transparent` | road glow (714), path glow (2978) |
| `--h-shadow` | `rgb(var(--shadow) / 0.22)` | Dark: `rgb(0 0 0 / 0.6)` | second shadow layer; `h-saved` |
| `--h-ease` | `cubic-bezier(0.22, 1, 0.36, 1)` | none | nearly all motion |
| `--h-contours` | SVG data URL, 5 contour paths | none | masks on `.nextStep::after`, `.empty::after` and the mission header |
| `--h-accent`, `--h-ink`, `--h-done` | accent, paper, positive | none | never read |
| `--i`, `--d`, `--a`, `--horizon-stick` | set inline from TSX | none | stagger, station delay, burst angle, sticky offset |

**Global colour roles.** The theme is the `data-surface` attribute on `<html>`: `lavender` (the default), `white` (Light), `black` (Dark) or `crimson` (src/lib/theme.ts:38–52). The values come from src/app/globals.css:62, 176 and 277, and src/app/crimson-liquid-glass.css:69. They are RGB triplets.

| Token | Role in HORIZON | Lavender | Light | Dark | Crimson |
|---|---|---|---|---|---|
| `--paper` | all text and quiet strokes, at alpha 0.02–0.9 | 24 24 40 | 22 49 71 | 237 237 237 | 17 17 17 |
| `--card` | card, row and node fills; masks behind rails | 255 255 255 | 255 255 255 | 20 20 22 | 255 255 255 |
| `--line` | 1px borders | 232 229 242 | 196 222 240 | 40 40 44 | 246 222 228 |
| `--accent` | road, rings, chosen states, focus ring | 108 92 231 | 14 107 196 | 245 245 245 | 214 39 64 |
| `--accent-ink` | accent text | 88 72 214 | 10 88 166 | 255 255 255 | 189 23 50 |
| `--accent-2` | start of the road gradient | 199 125 255 | 86 178 245 | 150 150 160 | 255 102 125 |
| `--accent-fg` | text on accent fills | 255 255 255 | 255 255 255 | 10 10 10 | 255 255 255 |
| `--positive` | done | 21 128 61 | 5 116 68 | 74 222 128 | 19 115 58 |
| `--warning` | late | 180 83 9 | 160 82 0 | 250 204 21 | 168 75 7 |
| `--danger` | problem | 200 30 30 | 196 43 43 | 248 113 113 | 180 35 24 |
| `--info` | note | 37 99 235 | 3 98 150 | 200 200 206 | 29 78 216 |
| `--shadow` | shadow tint | 76 60 160 | 32 88 132 | 0 0 0 | 128 24 48 |

`--ink` is read twice. Fonts are `--font-display` (Poppins in the app, globals.css:1309) and `--font-sans`. Crimson's glass rules target utility classes such as `.bg-card`. HORIZON uses none of them, so its cards stay opaque white in that theme.

**Spacing, radius and type.**
- **Spacing.** There are no spacing tokens; every value is a rem literal. Rows use 0.4–0.6rem gaps. A `.card` has a 0.9rem inner gap and 1.15rem padding, which becomes `1.35rem 1.5rem` from 640px (css:96–105).
- **Radius.** 999px for pills, chips, round buttons and the Studio bar; 0.5–1rem for controls and inner tiles. Cards: `.notice` 1.1rem, `.nowRow` 1.25rem, `.panel` and `.finished` 1.3rem, `.card` 1.35rem, `.nextStep` 1.5rem, `.empty` 1.6rem.
- **Titles** use `--font-display`. `.heroTitle` is `clamp(2.15rem, 1.6rem + 1.7vw, 3rem)` at weight 700, line-height 1.02 and -0.045em (css:613–621). `.missionTitle` is `clamp(1.75rem, 1.35rem + 1.5vw, 2.6rem)` (2832), `.nextTitle` `clamp(1.2rem, 1.05rem + 0.6vw, 1.5rem)` (885), and `.sectionTitle` 1.02rem at 650 (116–127).
- **Other text.** Body text is 0.84–0.95rem and meta text 0.68–0.78rem. The smallest is `.cpFlag`'s count; `.cpNow` ("Now") is 0.66rem. Weights run from 450 to 750. Labels are in sentence case, as `docs/design-system.md` asks: `.eyebrow` is 0.78rem, weight 600, in `--accent-ink`, and `.groupLabel` 0.78rem at 66% ink. The module has no `text-transform: uppercase`. Figures use `tabular-nums`.

**Depth.**

| Surface | Shadow (css line) |
|---|---|
| `.card` | `0 1px 2px rgb(var(--shadow) / 0.04), 0 20px 44px -34px var(--h-shadow)` (101) |
| `button.nowRow:hover` | lifts 2px; `0 22px 44px -30px var(--h-shadow)` (953–955) |
| `.nextStep` | `0 28px 60px -42px rgb(var(--accent) / 0.65)` (846) |
| `.finished` | `0 22px 50px -40px rgb(var(--positive) / 0.6)` (1264) |
| `.menu` | `0 26px 50px -26px rgb(var(--shadow) / 0.5), 0 2px 6px -3px rgb(var(--shadow) / 0.2)` (529) |
| `.studioBar` | `0 18px 40px -30px rgb(var(--shadow) / 0.55), inset 0 1px 0 rgb(255 255 255 / 0.4)`; in Dark, the shadow without the white rim |

## 4. Components

| Component (file) | Purpose | States | Test ids |
|---|---|---|---|
| `HorizonApp` (horizon-app.tsx) | Routes five views, `journey`, `library`, `studio`, `plan` and `review` (src/lib/horizon.ts:84–91), kept in the URL by `parseView`/`viewHref` (:95, :137). Restores scroll per view (horizon-app.tsx:108–110). | loading before hydration; missing plan, with "Back to the Roadmap" | `horizon-missing` |
| `HorizonJourney` (horizon-journey.tsx) | Home: the `h1` "Roadmap", the hero, the Living Journey, Your next step, the now rows and the secondary panels | kept draft with Continue or Discard (92–107); no plans shows the empty state; just-saved row (`h-saved`) | `horizon-journey`, `-kept-draft`, `-kept-continue`, `-my-plans`, `-create`, `-clashes`, `-next-step`, `-next-title`, `-next-action`, `-now`, `-now-{level}`, `-still-open`, `-milestones`, `-gaps`, `-recent`, `-glance` |
| `HorizonEmptyState` (horizon-empty-state.tsx) | First visit: one action, plus a way to see how it works | empty only | `horizon-empty`, `-first-plan`, `-explore` |
| `HorizonLibrary` (horizon-library.tsx) | My plans: level switch, search, filters and sections | empty (214); no results, in a status line (553); just saved (`-saved-mark`, `h-saved`); archived plans on request | `horizon-library`, `-library-count`, `-library-create`, `horizon-level-filter-{value}`, `-library-empty`, `horizon-section-{key}`, `-show-archived`, `-plan-row`, `-plan-name`, `-saved-mark`, `-search`, `-filters-toggle`, `-filters`, `-clear-filters`, `-results` |
| `HorizonStudio` (horizon-studio.tsx) | Planning Studio, in four steps: Direction, Intention, Actions, Review | Next and Finish are disabled until a level is chosen, and Back and Finish while saving (497, 531, 618–631). Failure: `role="alert"` with Try again (650–734). Missing and archived screens (274–299). Resumed-draft note (538). | `horizon-studio`, `-studio-back`, `-studio-save`, `horizon-finish`, `-finish-bottom`, `horizon-step-{n}`, `-step-back`, `-step-next`, `-level-{level}`, `-title`, `-focus`, `-editor-{kind}`, `-add-{kind}`, `-preview`, `-retry`, `-studio-failure` |
| `FinishBanner` (horizon-finish.tsx) | Shown where Finish planning, Finish review or a carry lands you | done, with save words from `savedWords` | `horizon-finished`, `-finished-name`, `-finished-save`, `-open-plan`, `-continue-planning` |
| `HorizonWorkspace` (horizon-workspace.tsx) | Execution Workspace: breadcrumb, mission header, direction, path, work, progress and goals | archived (read-only, with a note); twin-plan notice; "No focus or objectives yet" | `horizon-workspace`, `-plan-period`, `-plan-progress`, `-open-review`, `-plan-more`, `-archived-note`, `-path-card`, `-recorded`, `-by-subject`, `-plan-save` |
| `WorkList` (horizon-work.tsx) | One list per kind: tick, expand, quick add | empty placeholder; full at `LIMITS.items`; carried (tick disabled, opacity 0.72); read-only; highlighted (`h-item`); just done (`data-just`) | `horizon-work-{kind}`, `horizon-item`, `horizon-new-{kind}` |
| `HorizonPath` (horizon-path.tsx) | A plan's checkpoints (section 6) | pressable or static (`data-static`); work `unplanned`, `empty`, `partial` or `done`; current; highlight | `horizon-path`, `horizon-checkpoint` |
| `LivingJourney` (horizon-illustration.tsx) | Week, month and year stations on a road (section 6) | `data-lit`, `data-kind`, `data-empty`, `data-reveal` | `horizon-journey-art` |
| `CarrySheet` (horizon-carry.tsx) | A Modal that copies open work into the next week or month | nothing to carry; blocked target (disabled radio); problem `role="alert"`; result `role="status"` with Undo | `horizon-carry-run`, `-carry-undo`, `-carry-result` |
| `HorizonReview` (horizon-review.tsx), `PlanReviewEvidence` (plan-review-evidence.tsx) | Four evidence panels, three optional questions, and the saved snapshot | archived (fieldset disabled); saving (`busy`); problem `role="alert"`; snapshot in `<details>` | `horizon-review`, `horizon-evidence-{planned,completed,recorded,remains}`, `-review-carry`, `-went-well`, `-improve`, `-next-priorities`, `-review-failure`, `-finish-review`, `-saved-review` |
| Bits (horizon-bits.tsx) | `MoreMenu`, `SaveBadge`, `LevelMark`, `ProgressRing`, `DrawnCheck`, `SectionHead`, `Dismiss` | badge tones `done`, `pending` and `problem`, with Try again; ring `data-empty` and `data-done`; disabled menu items at opacity 0.4 | `{testId}`, `{testId}-{action id}`, `{testId}-text` |

**Drafts.** `horizon-drafts.ts` keeps one unsaved Studio draft, and unfinished review answers, in memory only. It uses no storage and no timer (horizon-drafts.ts:28). The draft is written when the Studio unmounts (horizon-studio.tsx:248–258).

**Save states.** The Studio bar shows "Not saved yet", "Saving…" or "Couldn't save" (horizon-studio.tsx:528–530). Five more strings come from `savedWords` (src/lib/horizon.ts:1074–1091): "Saved on this device", "Synced", "Saved in this demo", "Not synced yet" and "Couldn't save on this device". They appear after Finish, in the FinishBanner and in the workspace badge (`horizon-plan-save`).

**Touch targets.** These controls meet 44px:
- 2.75rem: `.check`, `.menuItem`, `.dateRow`, `.filterCheck`, `.checkRow`, `.itemInput` and `.bySubjectSummary`.
- 2.9rem: the search, filter, period, quick-add and carry controls.
- 3rem or more: rows.

The My plans level switch is local to the module: `role="group"` with `aria-pressed` buttons (horizon-library.tsx:178–189). It is 2.35rem tall, and 2.75rem under `(pointer: coarse)` (css:1473, 1493–1497). The shared `Segmented` (src/components/ui/misc.tsx:123) has 28px segments. The code does not say why it was not used.

These are below 44px with a mouse:
- 32px: `.linkButton`, `.crumb`.
- 36px: `.backLink`, `.dismiss`, `.gapChip`, `.exampleChip`, `.stepButton`, `.workTitle`.
- 40px: `.roundButton`, `.rowIcon`, `.backButton`, `.finish`, `.addRow`. Of these, only `.roundButton` and `.rowIcon` grow to 44px on touch.

## 5. Motion

All motion uses `--h-ease` (css:28). The Studio steps and the shared Modal use the same curve through framer-motion.

| What | Rule (css) | Timing |
|---|---|---|
| Hover colour | buttons and chips (197, 226, 1158) | 160ms ease |
| Lift | `.nowRow` translateY(-2px); `.cpNode` and `.checkBox` scale(1.06) (950–955, 3037, 3251) | 200–220ms |
| Entrances | `h-rise`, opacity 0 and translateY(10px) (4080), on: `.itemDetails`, `.workDetails`, `.filters`, `.periodBox`, `.planRow`, `.evidencePanel`, `.mission`, `.nextStep`, `.finished`, `.empty` | 200 / 200 / 220 / 280 / 320 + i×30 (i ≤ 8, horizon-library.tsx:309) / 340 / 380 / 420 at 120 / 460 / 460 at 150ms |
| Journey reveal | road `h-draw` 900 at i×220+150; glow, dots and contours `h-fade` 700 at 200 (peak at 900); stations `h-pop` 520 at d×200+200; labels 500 at 700 (807–831) | once per app session (horizon-app.tsx:50, 95, 211) |
| Path reveal | travelled `h-draw` 520 at i×120+120; checkpoints `h-fade` 380 at i×45+80 (2989–3011) | each time a plan opens |
| Finish | `.finished` `h-rise` 460; `.drawnCheck` circle and tick `h-draw` 520, tick at 300 (465–487, 1265) | once |
| Saved | `.savedMark` `h-draw` 480 at 150; rows `h-saved` 2600 (1795, 968, 1709) | once |
| Ticks | `[data-just]` `h-glow` 1200; tick `h-draw` 380 at 60; box `h-tick` 420, scale 1.18; milestones also get a six-ray `.burst`, `h-burst` 620 at 120 (3226–3299) | `data-just` clears after 1400ms (horizon-work.tsx) |
| Highlight | item `h-item` 2600; checkpoint `h-node` 2400 (3223, 3089) | once |
| Studio step | `AnimatePresence mode="wait"`, opacity and x ±24px (horizon-studio.tsx:559–566) | 0.22s; 0 under `useReducedMotion()` |
| Sheets | Modal backdrop fades; the panel scales 0.98→1 and moves y 16→0 (src/components/ui/modal.tsx) | 0.15s and 0.2s |

Reduced motion (css:4144–4164, selectors as written):

```css
@media (prefers-reduced-motion: reduce) {
  .horizon *, .horizon *::before, .horizon *::after { animation: none !important; transition: none !important; }
  .journeyArt .jRouteLine, .path .pathTravelled, .drawnCheck circle, .drawnCheck path,
  .savedMark circle, .savedMark path, .checkMark path { stroke-dasharray: none !important; stroke-dashoffset: 0 !important; }
  .burst { display: none; }
}
```

The second rule matters. Those strokes start hidden at `stroke-dashoffset: 1`, so `animation: none` alone would leave them invisible. Scrolling switches to `behavior: "auto"` under reduced motion (`prefersReducedMotion()` in horizon-work.tsx; horizon-studio.tsx:318). The Modal renders in a portal on `document.body`, outside `.horizon`, and has no reduced-motion check of its own.

## 6. The Living Journey and HorizonPath

**HorizonPath** (horizon-path.tsx)
- **Checkpoints.** A year shows months, a month shows weeks, and a week shows days (`yearPath`, `monthPath`, `weekPath`, src/lib/horizon.ts:593, 626, 655). The workspace chooses by `plan.level` and passes the label "Month by month", "Week by week" or "Day by day" (horizon-workspace.tsx:122–125, 384).
- **Orientation.** `MIN_COLUMN = { months: 60, weeks: 88, days: 42 }` px (:34). A ResizeObserver measures the root (:36–49). The path runs across when `width > 0 && width / n >= MIN_COLUMN[variant]` (:87), and down otherwise. For example, 12 months need 720px and 7 days need 294px. The first render is always down, because the width starts at 0.
- **Across.** The `ol` becomes `repeat(n, minmax(0, 1fr))` (:113). A 44px-tall SVG draws the road through y = 22, with a ±5px wave between centres (:89–107).
- **Down.** Each row is `36px minmax(0,1fr) auto`. The rail is 2px dashed, and solid accent where travelled (css:3150–3183).
- **Now.** `nowIndex` is the current checkpoint, else the last ended one, else -1 (src/lib/horizon.ts:679–688). A segment that ends at or before now is solid `.pathTravelled`: accent, 2.6 wide, over an 8-wide `--h-glow`. Later segments are `.pathAhead`, paper at 0.22 with `stroke-dasharray: 4 6` and a chevron. Only travelled segments set `pathLength={1}` (for the draw-in); the ones ahead keep real lengths so the dashes show. The line stops at the centre of the current checkpoint.
- **Nodes.** Done: positive fill with a check. Partial: an accent arc. Empty: a ring. Unplanned: a dashed ring, with "+" when pressable. Current: a 7px accent halo and a "Now" pill (css:3027–3122).
- **Buttons.** A checkpoint is a `button` only when it can open or plan something; otherwise it is a `div` with an sr-only name (:117–168).

**Living Journey** (horizon-illustration.tsx)
- **Geometry.** There are two layouts: WIDE, 600×220, and COMPACT, 340×150 (:47–71). `useMatchMedia("(min-width: 640px)")` picks WIDE (:114–115), and the server render gets COMPACT. The frame takes an inline `aspect-ratio`, and the SVG fills it (:137–138).
- **Stations.** There are always three: this week, this month and this year, from `journeyPicture` (src/lib/horizon.ts:309–329). A station is lit when a plan covers today. Node radii are 15, 12 and 10 in WIDE, and 13, 11 and 9 in COMPACT.
- **Joins** (`data-kind`; css `.jApart`, `.jOpen`, `.jRouteLine`).
  - `route`: one plan's `parentId` is the other plan's id. It is drawn as a gradient line 3.2 wide over an 11-wide glow.
  - `apart`: both plans exist but are not linked. It is drawn as dots (`0.5 7`).
  - `open`: one of the two plans is missing. It is drawn as dashes (`6 8`).
  - Start to week is `route` if a week plan exists, else `open`. Year to peak is always `open`. A week placed straight in the year, with no month plan, lights week to month too, so the road runs on through the open month.
- **Horizon line.** Its gradient is in user space (`gradientUnits="userSpaceOnUse"`), because a flat line has no height for a bounding-box gradient to paint on.
- **Empty account.** The root gets `data-empty="true"` (:135). Every stretch is open, nodes are dashed outlines with faint cores, and the labels read "Not planned". The contours, horizon, summit and accent flag are still drawn.
- **Labels.** HTML spans placed by percentage under each station (:213–224).

## 7. Accessibility and input

**Focus and keys.**
- **Studio step change.** It scrolls `main` to the top and focuses the step's `h2`, which has `tabIndex={-1}` and `outline: none` (horizon-studio.tsx:314–321; css:2059).
- **Enter in an action row.** It adds a new row only if the current row has text and Ctrl or Cmd is not held. The new row mounts with `autoFocus` (horizon-studio.tsx:1428–1440).
- **Other Studio keys.** Backspace in an empty row removes it and focuses the one before. Ctrl/Cmd+Enter finishes (261–270). The arrow keys move through the level cards (811–817).
- **Quick add.** After an add, focus returns to the input. Opening a plan with `add` focuses that input after 120ms (horizon-work.tsx).
- **My plans.** Opened with `find`, it focuses the search (horizon-library.tsx:113).
- **MoreMenu.** Opening focuses the first item. ArrowUp, ArrowDown, Home and End move between items. Escape closes the menu and returns focus to its button (horizon-bits.tsx:114–137).
- **Sheets.** The Modal is `role="dialog"` with `aria-modal="true"`, named by its title (src/components/ui/modal.tsx). On open it focuses `[data-autofocus]`, else the first text field, else the dialog itself. It traps Tab, and Escape closes the top-most layer. On close it returns focus to the element that had it before.

**Names and roles.**
- Breadcrumb: `nav aria-label="Breadcrumb"`, with `aria-current="page"`.
- Studio step list: `nav` "Planning steps", with `aria-current="step"`.
- Level cards: `role="radiogroup"` "How far ahead".
- Level switch: `role="group"` "Which plans", with `aria-pressed`.
- Ticks: buttons with `aria-pressed`, named "Mark “…” complete".
- Checkpoints: named by `checkpointName` (src/lib/horizon.ts), or by their action ("Plan …") with ", now" added for the current one. The current checkpoint has `aria-current="date"`.
- Living Journey: the picture is `aria-hidden`, and a sentence in `p.sr-only` describes it (horizon-illustration.tsx:136–137).

**Live regions.**
- `role="status"`: the Studio save status (horizon-studio.tsx; under 480px it is visually hidden but still announced), the My plans result count (horizon-library.tsx) and the carry result.
- `role="status" aria-live="polite"`: the FinishBanner (horizon-finish.tsx:38).
- WorkList announces "“…” done." in a polite sr-only status.
- Problems use `role="alert"`.
- `SaveBadge` has no live region.

**Focus ring, forced colours and contrast.**
- **Focus ring.** One rule gives 29 classes `outline: 2px solid rgb(var(--accent)); outline-offset: 2px` (css:4029–4060).
- **Forced colours.** Surfaces get `1px solid CanvasText`, chosen and highlighted states get `3px solid Highlight`, and the contour masks are hidden (css:4166–4196).
- **Contrast.** Quiet text is written as raw `--paper` alpha, down to 0.5 on 0.66–0.7rem labels (css:565, 799) and 0.52 on `.groupLabel` (88). `docs/design-system.md` (99–101) raises quiet text to a per-theme floor through `--quiet`, but HORIZON does not use `--quiet`.

## 8. Copy voice

- Speak to the student as "you". Buttons say what will happen, in sentence case ("Create my first plan", "Finish planning").
- Ask a question where the student decides something. Step titles and review prompts are questions.
- Say exactly what happened to their data. "Synced" appears only once a sync has finished after the save (src/lib/horizon.ts:1071–1081). Notices say "Nothing was merged for you." and "Nothing is deleted."
- Mark optional things as optional: "Reflect · optional", "Every question can be left blank."
- Typography: a real ellipsis (…), curly quotes around plan and item names, `·` as a separator, and `&apos;` for apostrophes in JSX.

| String | Where |
|---|---|
| "Roadmap" | Journey `h1` (horizon-journey.tsx:65–66); breadcrumb root (horizon-workspace.tsx:243); My plans back link (horizon-library.tsx:158) |
| "Every destination begins with a direction." | Journey hero statement (horizon-journey.tsx:70) |
| "Your ambition. Your pace. Your journey." | Journey hero lede (horizon-journey.tsx:71) |
| "A great journey starts with one small plan." | Empty-state title (horizon-empty-state.tsx:29) |
| "You don't need to figure out the entire year today. Start with something achievable." | Empty-state lede (horizon-empty-state.tsx:31) |
| "Create my first plan" | Empty-state button (horizon-empty-state.tsx:34); next-step label (src/lib/horizon.ts:372) |
| "Explore how it works" | Empty-state second button (horizon-empty-state.tsx:38) |
| "Your next step" | Next-step card (horizon-journey.tsx:178) |
| "How far ahead would you like to plan?" | Studio step 1 title for new plans (horizon-studio.tsx:795) |
| "The next 7 days", "A month", "A year" | Studio step 1 level cards, from `LEVEL_TITLE` (src/lib/horizon.ts:192; horizon-studio.tsx:822) |
| "What would you like to achieve?" | Studio step 2 title (horizon-studio.tsx:1130) |
| "Finish planning" | Studio sticky bar (horizon-studio.tsx:533) and the foot of step 4 (631) |
| "Find a plan…" | My plans search placeholder; the sr-only label reads "Find a plan" (horizon-library.tsx:402, 408) |
| "Finish review" | Review submit button (horizon-review.tsx:265) |
| "Your plans can change as you do." | Carry sheet description (horizon-carry.tsx:108); hint under "Still open from earlier" (horizon-journey.tsx:328) |
| "Choose what you would like to take into your next week." | Carry sheet lede, written as `…into {your next \| this} {noun}.`: a month reads "your next month", and carrying into the current period reads "this week" (horizon-carry.tsx) |

## 9. Rules for extending it

Do:
- Write colours as `rgb(var(--token) / alpha)`. Check all four themes, Reduce transparency and lite graphics (docs/design-system.md:524–537).
- Give interactive controls `min-height: 2.75rem`, at least under `(pointer: coarse)`.
- Reuse `--h-ease` and the existing keyframes. Play motion once.
- When a stroke starts at `stroke-dashoffset: 1`, add it to the reduced-motion reset (css:4151–4159).
- Add new focusable classes to the focus rule (css:4029–4057), and new surfaces to the forced-colours list (css:4167–4181).
- Give every state words, and announce saves in a `role="status"` region.

Don't:
- Change shared components (`Segmented`, `Button`, `Modal`) for this page. Build a local variant in the module, as the level switch does.
- Add a palette of your own, a second glass surface or a looping animation.
- Join Living Journey stations unless one plan's `parentId` is the other's id.
- Make the path's solid line mean anything other than elapsed time.
- Add a new breakpoint where 540, 640, 768, 900 or 1100px would do.

## Not in the code

- There are no spacing, radius or type tokens. Every value is a rem literal in the module.
- There are no container queries, and the module has no `env(safe-area-inset-*)`.
- There are no loading skeletons. The page shows the shared `<Loading />` before hydration, and buttons show `busy` while saving.
- The Modal's open and close motion (a shared component, left unchanged) has no reduced-motion handling.
