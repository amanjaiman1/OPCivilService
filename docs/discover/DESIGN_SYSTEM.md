# Project DISCOVER: design system

The visual language of the Discover workspace (`/discover`). Everything here is in one CSS module, `src/components/discover/discover.module.css`, scoped to the workspace. It adds no theme and changes no token: every colour is one of the app's own tokens, so Lavender, Light, Dark and Crimson Liquid Glass each look like themselves.

Screenshots of everything described here are in `docs/discover/evidence/phase02/` (desktop, phone, the four themes, every width, the welcome's motion).

## 1. Principles

- **Editorial, not promotional.** Large, tight headlines; quiet body text; generous space. The release's words say what changed in plain terms, with no claims beyond the inventory.
- **The real thing, drawn.** Each exhibit's picture uses the feature's own visual language and, where one exists, the real component: the dock's own faces and capsule, FLUID's own loaders, Crimson Liquid Glass's own tokens on one element. No image, video or downloaded asset is used for art.
- **Glass sparingly.** Only the exhibit captions, the Crimson exhibit and the theme preview's glass card blur. Reduce transparency and lite graphics draw them solid.
- **Motion that ends.** Transform and opacity only, played once. The longest unrequested sequence (the welcome) ends in under three seconds. Reduced motion stops all of it.
- **One system for every release.** Layouts, art and motion are fixed vocabularies (`schema.ts`), and a release can only pick from them.

## 2. Tokens

Scoped custom properties on `.root`, all derived from the theme's tokens:

| Property | Value | Use |
| --- | --- | --- |
| `--d-ink` | `rgb(var(--paper))` | headlines and body ink |
| `--d-quiet` | `rgb(var(--paper) / 0.66)` | ledes and body |
| `--d-faint` | `rgb(var(--paper) / 0.46)` | eyebrows, captions, metadata |
| `--d-line` | `rgb(var(--line))` | every border |
| `--d-card`, `--d-glass` | `rgb(var(--card))`, `/ 0.68` | surfaces |
| `--d-accent`, `--d-accent-ink` | the theme's accent | focus rings, numbers, links |
| `--d-radius-xl … sm` | 36, 26, 18, 12 px | the welcome and chapter heads, cards, panels, chips |
| `--d-ease`, `--d-ease-soft` | `cubic-bezier(0.22, 1, 0.36, 1)`, `(0.33, 1, 0.68, 1)` | every transition |
| `--d-fast`, `--d-base`, `--d-slow` | 180, 420, 760 ms | hover, enter, the welcome's light |

Status colours come from the theme: `--positive` (explored, "available"), `--warning` (checking, rolling out), `--info` (INTENT's structure).

## 3. Type

Poppins, the app's face, throughout.

| Class | Size | Use |
| --- | --- | --- |
| `.display` | `clamp(2.4rem, 5.6vw, 5.2rem)`, line-height 0.98, tracking −0.045em | the welcome's reveal, the closing |
| `.headline` | `clamp(1.8rem, 3.6vw, 3.3rem)` | a chapter's message, section titles |
| `.stepTitle` | `clamp(1.3rem, 2.2vw, 1.8rem)` | the four steps |
| `.exhibitHeadline` | `clamp(1.25rem, 2vw, 1.75rem)`, the hero exhibit larger | gallery headlines |
| `.lede` | `clamp(1.02rem, 1.35vw, 1.2rem)`, max 40rem | the line under a title |
| `.body`, `.small` | 0.98rem, 0.85rem | text, metadata |
| `.eyebrow`, `.exhibitLabel` | 0.72rem / 0.68rem, uppercase, tracking 0.2em | "CHAPTER 01", "ECHO" |

Headlines use `text-wrap: balance`, ledes `text-wrap: pretty`.

## 4. Layout

- **Top bar** (`.topbar`): "Discover", the release's name, Overview / All changes / History, and "Preview · not published" while nothing is published. It sits in the page; the app's own sticky bars (the demo's, the team's) stay the only sticky ones. On phones it is two rows, and the badge reads "Preview" (the full words stay for screen readers).
- **The welcome** (`.welcome`): a large rounded stage, the theme's two auras behind it. On wide screens the six symbols float to the right; below 1200 px they gather in a row above the words; on short screens and phones the stage takes only the room its words need, so the way in is on the first screen above the dock from 320 × 640 up.
- **The gallery** (`.gallery`): an asymmetric 12-column grid with `grid-auto-flow: dense`. Sizes are importance, not shape: `hero` 7 × 4, `large` 5 × 4, `wide` 7 × 3, `standard` 5 × 3. Six columns below 1024 px, one column below 768 px.
- **A chapter**: the rail (every chapter, its number, its title on wider screens, a green dot once explored), the chapter head, then the four numbered steps, then the foot (previous, and "Mark explored and continue" or "Finish exploring").
- **Samples** (`.demoShelf`): closed cards side by side (`auto-fit, minmax(26rem, 1fr)`), the open one across the whole row.

## 5. Components

| Component | Where | Notes |
| --- | --- | --- |
| Exhibit | `overview.tsx` | art above a caption: label, headline (the link, stretched over the card), statement, availability, chapter |
| Chapter card | `overview.tsx` | eyebrow, title, headline, "Explored" or "Up next" |
| Rail | `chapter.tsx` | `aria-current="step"`; titles hidden visually on phones except the current one |
| Feature card | `chapter.tsx` | name, summary, detail, availability with its sentence, "Good to know" |
| Supporting feature | `chapter.tsx` | a `<details>`; opened and lit when an address points at it |
| Before / Now | `chapter.tsx` | each lead feature's problem and benefit |
| Before and after | `before-after.tsx` | a range-input slider for frames of one size, side by side otherwise |
| Sample card | `demo-stage.tsx` | "Sample · nothing is kept", title, purpose, Try it / End sample |
| Availability tag | `ui.tsx` | a dot and `describeAvailability`'s words, never more |
| Link button | `ui.tsx` | the app's primary and clear-glass button styles for links |
| Closing | `release-views.tsx` | the closing words, what was explored, where to go next; no badge, score or streak |

## 6. Art direction, per exhibit

| Exhibit | Art | Drawn with |
| --- | --- | --- |
| ECHO, "Your words become progress." | `echo-orb` | an accent orb with a still waveform, three proposal chips (Polity +2 h, Parliament revised, Water +1 L) |
| FOCUS, "Make time for what matters." | `focus-ring` | Focus's ring at 62 %, "25:00" |
| INTENT, "Think it. Create it. Achieve it." | `intent-structure` | "Study 40 hours this week" → Goal · 40 hours · This week · Daily Journal keeps it |
| SOLACE, "A little space for yourself." | `solace-paper` | a ruled page from the sample diary |
| FLOW, "Everything feels simpler." | `flow-stages` | Tell → Review → Done |
| DOCK, "Everything within reach." | `dock` | the real dock capsule and faces (`bottom-nav.module.css`, `dock-glyphs.tsx`, `dock-today.tsx`) |
| CRIMSON LIQUID GLASS, "A new expression of preparation." | `crimson-glass` | an element wearing `data-surface="crimson"`: the theme's own tokens, on that element only |
| FLUID, "Even the smallest moments matter." | `fluid-loaders` | the real Liquid Ripple and Three-Body, held still |
| HOW TO FILL, "Never wonder where to begin." | `guidance` | the How to fill pill and three connected modules |
| FOUNDATION, "Built with care, beyond what you see." | `trust` | a drawn shield; the words promise nothing absolute |

## 7. Motion

| What | Duration | Reduced motion |
| --- | --- | --- |
| The welcome's scenes | identity at 0.05 s, symbols 0.5–2.1 s, reveal 1.35–2.5 s, invitation by 2.75 s; a light passes once (0.2–2.6 s) | drawn settled from the first frame |
| A chapter head | 0.6 s rise | still |
| Exhibit and card hover | 420 ms lift | none |
| Connected links on record | 0.5 s rise, 60 ms apart | still |
| The dock sample | the dock's own arrival and Logged animations | the dock's own still states |
| FLUID's sample | the loaders' own loop, started by the student | "Still" stops it; reduced motion stops it |

Nothing that moves unasked lasts beyond five seconds (WCAG 2.2.2). The welcome can be stopped with Skip intro, Escape, a click, or by focusing any of its controls; it is settled for a returning student and on a second visit in the same sitting.

## 8. Comfort settings and forced colours

- `prefers-reduced-motion`: every animation and transition in the workspace is removed.
- `data-transparency="reduced"` and `data-graphics="lite"` (the app's own flags): the exhibit captions, the welcome and the glass cards become solid.
- `forced-colors: active`: surfaces use `Canvas` and `CanvasText`, rings use `Highlight`.
- Focus: every control has a visible ring. Headings and cards that take focus only so a screen reader starts there have none; a card an address lands on is lit by `.featureTarget`.

## 9. Sizes checked

320, 360, 390, 430, 768, 1024, 1440 and 1920 px wide, plus 740 × 360 (a phone on its side) and 1280 × 600 (a short laptop): nothing scrolls sideways on the overview, a chapter, a chapter with a sample open, or All changes (`checks.json`: 40 of 40). The way in is on the first screen at every size at least 700 px tall, and a short scroll away, uncovered, on the two short ones.
