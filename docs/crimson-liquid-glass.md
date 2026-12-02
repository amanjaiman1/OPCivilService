# Crimson Liquid Glass

A fourth theme for DoOrDie, beside Light, Dark and Lavender, which stays the
default: **Porcelain purity. Crimson intensity. Optical precision.** Lavender's
freshness in crimson: a clear
blush-white canvas lit by soft rose, peach and pink glows; liquid glass for the
navigation and for whatever floats over the page; clear white cards for what
you read; crimson glass for the main action and for what's selected; obsidian
glass for a few high-contrast controls; and real refraction where the browser
can draw it. Nothing in it is grey. Light, Dark and Lavender stay exactly as
they were, and so do the dock and its command wheel.

- Theme id `crimson-liquid-glass`, label **Crimson Liquid Glass**, surface
  `data-surface="crimson"` on `<html>`.
- Everything the theme draws is in one stylesheet,
  [`src/app/crimson-liquid-glass.css`](../src/app/crimson-liquid-glass.css),
  loaded after `globals.css`. Every rule in it starts at the crimson surface.
  `globals.css` only gained a line in its header comment.
- The reference video mentioned in the brief, and the liquid glass image
  mentioned in the review, never reached this session. The theme follows the
  written specification and the review below.

## 0. After the first review

The first version kept to the brief's pure white canvas with no gradients, and
used Soft Frost, Crystal White and Silver Mist for tiles, fields and edges. On
screen that read as off-white and dim: white panes over a white page, edged and
shaded in neutral greys. The review asked for Lavender's feel instead, clear
white mixed with the theme's colour, and for liquid glass. So this version:

- **Lights the canvas** like Lavender does, in crimson's family: a blush white
  (`#FFF7F8`) under soft rose, peach and pink glows. This replaces the brief's
  "pure white, no pink gradients"; the glows are what the glass shows through.
- **Removes every grey.** Cards are clear white with a white rim and a corner
  glint, without the grey frost at their foot. Tiles are a blush white
  (`#FFF5F7`), hairlines rose (`#F6DEE4`), fields white with a rose edge,
  shadows a deep crimson, and the faint ink washes the markup uses for wells,
  tracks, empty heatmap days and hover fills take the crimson.
- **Makes the navigation layer liquid glass.** The rail, sidebar, top bar and
  stage are translucent white, blurred and saturated, with bright rims.
  Menus, popovers, notifications and toasts are clear glass too, refracting in
  Chromium. Dialogs stay nearly solid so they never read as grey over the
  dimmed page.
- **Freshens the charts**: crimson, apricot, wine, teal, rose and indigo.

After the second review, Lavender stays the default. Crimson Liquid Glass is
offered in Appearance and on the Settings page, last of the four, and opens for
anyone who chooses it (section 8).

Side by side, with Lavender as the reference:
[dashboard at 1440 px](crimson-liquid-glass/evidence/compare/dashboard-1440.webp),
[at 390 px](crimson-liquid-glass/evidence/compare/dashboard-390.webp),
[notifications](crimson-liquid-glass/evidence/compare/notifications-1440.webp).

## 1. The palette

| Name | Hex | Used for |
| --- | --- | --- |
| Blush canvas | `#FFF7F8`, from `#FFFBFC` at the top to `#FFF1F4` at the foot | the page behind everything, the browser's `theme-color` |
| Glows | rose `#FF96AC`, peach `#FFBEA0`, pink `#FFA0CE`, blush `#FFAAB6`, coral `#FFB6A0` | soft light on the canvas, the most of it at the top centre |
| Pure Porcelain | `#FFFFFF` | cards (84%), fields, the shell and overlays as clear glass |
| Blush tile | `#FFF5F7` | tiles and blocks inside cards |
| Rose hairline | `#F6DEE4` | dividers and plain borders |
| Signature Crimson | `#E63249` | the lit upper band of crimson glass, focus rings, the active mark, progress, chart series 1, icons |
| Crimson fill | `#D62740` | the ground under every white label (see section 6) |
| Deep Crimson | `#BD1732` | accent text, the selected label, pressed buttons, the glass's base |
| Crimson Highlight | `#FF667D` | reflections on the glass's top edge, the light end of progress |
| Crimson Wash | `#FFF0F2` | selected backgrounds: the current page, chosen chips |
| Obsidian | `#111111` | text and obsidian glass; quiet text is Obsidian at 62% (66% straight on the canvas) |
| Shadow | `rgb(128 24 48)` at low strength | every drop shadow, so depth stays warm |

Status colours stay apart from the crimson: positive `#13733A`, warning
`#A84B07`, info `#1D4FD8`, and danger in a brick red, `#B42318`, darker than the
crimson and 13° of hue away from it. Charts lead with Signature Crimson, then
Apricot `#FFA06B`, Wine `#8E1027`, Teal `#14B8A6`, Rose `#FB7185` and Indigo
`#6366F1`.

## 2. The materials

| Material | Where | How it's drawn |
| --- | --- | --- |
| **Liquid glass, the navigation layer** | the rail, the sidebar, the top bar, the page's stage, sticky headers | translucent white (50% for the shell, 36% for the stage), blurred 24 px and saturated 1.8×, so the glows show through; a bright white rim lit along the top, a softer one at the foot, a warm drop |
| **Crystal glass** | secondary buttons, icon buttons, chips, filters, search, toolbars, segmented controls, date and time controls | white at 55% with a white sheen, a bright rim at the top left, a softer one at the bottom right, light pooled along the base, a rose edge and a warm drop |
| **Clear glass overlays** | menus, popovers, notifications, toasts | white at 80% (76% where refraction is on), blurred and saturated, with a white rim; dialogs, search and Help & feedback sit over a dimmed page and stay at 95% |
| **Crimson glass** | the main action, Save and Add, the selected segment, selected toggles, today in Daily Capture | a gel on the text-safe crimson fill: white light along the top edge, Crimson Highlight and Signature Crimson in the upper band, Deep Crimson pooled low and light caught again at the very bottom; inner rims and a crimson glow beneath |
| **Obsidian glass** | the solid ink pill (`bg-paper` buttons on Mocks, Mistakes and the Coach), tooltips | Obsidian lit from above, white text at 18.9:1. Never used in the dock, which keeps its own black |

Cards are clear white at 84% with a white rim, a top sheen and a corner glint;
what's written on them reads as on paper. The public site's hero glows, the
accent pool in the dashboard's welcome card and the soft discs in the install
and walkthrough cards are drawn in rose and peach, as Lavender draws them in
violet and peach.

Cards themselves aren't blurred, in this theme or any other: they sit over soft
light with nothing sharp behind them, so a blur would cost frames on every
scroll and change nothing you can see.

## 3. Optics

Where the browser runs SVG filters as backdrop filters (Chromium: Chrome, Edge,
Android), toasts, and menus and popovers from 640 px up, bend what's behind
them: the page is displaced towards the rim and magnified a little there, under
a 10 px blur, and the three colour channels part by under a pixel at the very
edge. The lens is an SVG filter
([`components/layout/optics.tsx`](../src/components/layout/optics.tsx)) whose
displacement map is two gradients scaled to the element's bounding box, so one
filter fits every size.

- The pre-paint script in `app/layout.tsx` sets `data-optics="refract"` only
  for a Chromium browser (`navigator.userAgentData` brands) that reports
  `CSS.supports('backdrop-filter', 'url(#…)')`, on a device with at least 4 GB
  of memory where the browser says.
- Safari (macOS and iOS), Firefox and low-memory phones get the same clear
  glass with a stronger blur (28 px) instead. Nothing depends on the optics; they only add to it.
- Reduce transparency, in Appearance or from the device, turns them off along
  with every other translucency.
- No WebGL, no animation: the filter only runs while a toast or menu is open.
- Phones get the plain blur on large sheets, where the filter would cost the
  most.

Evidence: [`optics-toast.webp`](crimson-liquid-glass/evidence/states/optics-toast.webp),
[`optics-account-menu-1440.webp`](crimson-liquid-glass/evidence/states/optics-account-menu-1440.webp).

## 4. States

| State | Crimson glass | Crystal glass |
| --- | --- | --- |
| Default | as above | as above |
| Hover | lifts 1 px (the Button's own lift), glow deepens; it never brightens, because a brighter crimson would take white text under 4.5:1 | lifts 1 px, fill to nearly white |
| Focus (keyboard) | white gap and a Signature Crimson ring at 85% (3.6:1 against white) | the same ring |
| Active / pressed | Deep Crimson, compressed to 97%, a quick 90 ms | compressed to 97% |
| Selected | the selected segment and toggles are crimson glass | Crimson Wash with a crimson edge and a Deep Crimson label |
| Hover on a well, a list row or a bordered card | — | a crimson wash, and a hairline that turns rose |
| Disabled | 40% opacity, no glow, no lift | 40% opacity |
| Loading (`aria-busy`) | stays lit, and a band of light crosses it while the wait lasts | — |
| Success / error | the success and error toasts, the positive and brick-red danger fills, and an invalid field's brick-red edge | — |

There is no cursor tilt and no magnetic movement. Hover and press use the
`translate` and `scale` properties, which compose with any transform the markup
already has, and a control that lifts itself (`hover:-translate-y-px`) isn't
lifted twice.

Evidence: [`crimson-glass-button.webp`](crimson-liquid-glass/evidence/states/crimson-glass-button.webp),
[`crystal-glass.webp`](crimson-liquid-glass/evidence/states/crystal-glass.webp).

## 5. Crimson Optical Elevation (forms)

1. **Rest**: clear white in a rose edge, with a faint warm inner shadow.
2. **Hover**: the field rises 1 px with a soft drop and a crimson edge.
3. **Entering data**: it comes up to white, its edge turns Signature Crimson,
   and a crimson ring draws out once (5 px at 16%) and settles to 3 px at 14%
   in 0.6 s. While it holds text the edge deepens to the crimson fill, and the
   field's label turns Deep Crimson.
4. **Settle**: on blur it eases back to rest.

An invalid field (`aria-invalid`) takes danger's brick red, never the accent,
and draws no animated ring. Evidence:
[`field-optical-elevation.webp`](crimson-liquid-glass/evidence/states/field-optical-elevation.webp).

## 6. Accessibility, measured

WCAG AA asks 4.5:1 for small text. The canvas is measured at its deepest point,
the rose glow at the top centre, found by compositing the backdrop the way the
browser does over a phone and a desktop viewport
(`tests/crimson-theme.test.ts` does the same on every run):

| Ground | colour | text, Obsidian | quiet text | accent text, Deep Crimson |
| --- | --- | --- | --- | --- |
| the canvas at its deepest glow (a phone, where the page sits on it) | `rgb(255 208 218)` | 13.75:1 | 5.35:1 (66%) | 4.59:1 |
| the stage at its deepest (desktop) | `rgb(255 225 231)` | 15.44:1 | 5.61:1 (66%) | 5.15:1 |
| a card over the deepest glow | `rgb(255 247 249)` | 17.92:1 | 5.23:1 (62%) | 5.98:1 |
| a tile inside it | `rgb(255 246 248)` | 17.79:1 | 5.20:1 (62%) | 5.94:1 |
| Crimson Wash | `rgb(255 240 242)` | 17.08:1 | 5.10:1 (62%) | 5.70:1 |

Lavender, measured the same way, gives its accent text 4.25:1 at its own
deepest glow; here the glow is kept a little lighter so accent text clears AA
everywhere.

- **White on crimson.** White on Signature Crimson `#E63249` is **4.27:1**,
  under AA, and Obsidian on it is 4.42:1. So the fill under labels is `#D62740`
  (white 4.97:1), and Signature Crimson is the glass's upper band, rings, marks
  and charts, where nothing is written on it. Measured on the rendered button,
  the lightest pixel behind the label (30–70% of its height) gives white
  **4.92:1**, 4.65:1 with the focus ring drawn, 6.12:1 pressed.
- Status colours on a card, on a tile and on a 15% tint of their own colour:
  positive 5.63, 5.59 and 4.77:1; warning 5.42, 5.39 and 4.60:1; danger 6.24,
  6.20 and 5.11:1; info 6.36, 6.32 and 5.28:1. Deep Crimson on a 15% crimson
  tint 5.01:1.
- Tooltips: white on obsidian glass 16.5:1.
- Non-text: Signature Crimson marks and icons 4.27:1 against white; the focus
  ring 3.58:1. The countdown's white figures on crimson tiles are large text
  (3:1 needed), 4.27:1 at the lightest point.
- Known limits, shared with the other light themes: a field's resting edge is a
  light rose (fields are labelled, and focus draws a 3:1 ring); chart series 5
  and 6 are lighter than 4.5:1 against white, and charts with more than three
  series carry a legend with labels and percentages.

## 7. Motion and reduced motion

Transitions are short springs (`cubic-bezier(0.34, 1.36, 0.64, 1)`, 0.26 s on
controls) on `translate`, `scale`, colour and shadow. Nothing loops by itself:
the focus ring draws out once, and the busy band only runs while something is
saving. With reduced motion every state keeps its colour and edge and drops its
movement (no lift, no press, no ring drawing out, no band), on top of the app's
global reduced-motion rule.

## 8. Lavender stays the default

| Situation | Opens in |
| --- | --- |
| A first visit, the public site, the sign-in screens | Lavender, from the first paint, as before |
| A new account, signing out, switching account, the demo, local mode, a fresh browser | Lavender |
| An account that chooses Crimson Liquid Glass in Appearance or Settings | Crimson Liquid Glass at once, saved with the account, painted before load on every device after |
| An account with Light, Dark or Lavender saved | kept |
| A retired theme (Aurora Jade, Royal Porcelain, Dreamscape, Emerald Liquid Glass), or anything unknown | Lavender |
| Blue Glass, Auto | Light, or whichever theme the device shows |

Nobody's theme changes: no migration of saved choices, and no database
migration.

**Older app versions.** The store version (and the sync schema) goes from 19 to
20, and Data Guardian's copy of it with it. The server already refuses a save
from a lower schema once a higher one has written the account, so a tab still
running the previous release can't save over an account this one wrote.
Without that, it would read `crimson-liquid-glass` as unknown and save Lavender
in its place, undoing the choice. Such a tab shows the existing "Update needed"
screen or banner and keeps its unsaved work for after the reload.

**No flash.** The inline script in `app/layout.tsx` sets the surface, the
mode and Reduce transparency before first paint, so a reload in Crimson Liquid
Glass is crimson from the first frame, and one in Lavender stays Lavender.
`<html>`, the browser's `theme-color`, the web manifest and the root error page
are Lavender's, as before. The offline page opens in the account's theme,
Crimson Liquid Glass included, and the service worker cache moves to v18 so
installed apps pick it up.

## 9. The dock and its wheel

They are not part of any theme, and no file of theirs changed
(`git diff main` over `bottom-nav.*`, `radial-action-wheel.*`, `radial-actions.ts`,
`radial-wheel.ts` and `use-radial-actions.ts` is empty). Under the crimson surface
they read Lavender's values for every token they use directly or through the
base rules (`--scrim`, `--paper`, `--line`, `--accent`, `--selection`) and
Lavender's inherited text colour, so they compute exactly as they do under the
default, Lavender.

Measured on production builds of `main` and this branch, signed in, at 390 px
and 1440 px, closed and with the wheel open
([`compare.txt`](crimson-liquid-glass/evidence/dock/compare.txt)):

| Comparison | Computed styles (89 elements and pseudo-elements, 43,725 values) | Pixels inside the capsule and the wheel |
| --- | --- | --- |
| Lavender, Light, Dark: main vs branch | 0 differences | 0 of 218,730 (phone) and 295,270 (desktop) differ |
| Crimson Liquid Glass (branch) vs Lavender (main) | 0 differences | 0 differ |

The only pixels that differ in the crops are the page behind the capsule's
rounded ends. Side by side:
[closed, phone](crimson-liquid-glass/evidence/dock/dock-closed-mobile.webp) ·
[open, phone](crimson-liquid-glass/evidence/dock/dock-open-mobile.webp) ·
[closed, desktop](crimson-liquid-glass/evidence/dock/dock-closed-desktop.webp) ·
[open, desktop](crimson-liquid-glass/evidence/dock/dock-open-desktop.webp).
`tests/e2e/theme.e2e.mjs` repeats the computed-style comparison on every run.

## 10. Light, Dark and Lavender

Unchanged. Their tokens, materials and fallbacks are where they were in
`globals.css`, which only gained a line in its header comment, and every rule in
the new stylesheet starts at the crimson surface (a unit test fails on any rule
that doesn't). The end-to-end suite checks that the crimson field ring and the
theme's own values appear under Crimson only. The Appearance picker now shows
the four themes two by two: Light, Dark, Lavender and Crimson Liquid Glass.

## 11. Performance, before and after

**Page weight.** The theme adds 15.5 KB of CSS (3.4 KB gzipped) to every page,
since anyone can switch to it, and 0.7 KB of gzipped HTML (the pre-paint
script). Measured on a phone profile with the network and CPU throttled
(median of 3), a page's first paint comes 34–54 ms later than on `main`. The
SVG lens is only in the app's pages.

**The app** (production build, phone profile, 4× CPU slowdown, the "typical"
dataset, medians of 5):

| | LCP, dashboard | Long-frame blocking | Scroll p95 | Frames over 20 ms | Paint + style, dashboard scroll | Paint + style, journal scroll | Slowest interaction |
| --- | --- | --- | --- | --- | --- | --- | --- |
| main, Lavender | 584 ms | 136 ms | 16.7 ms | 0 | 931 ms | 346 ms | 56 ms |
| branch, Crimson Liquid Glass | 580 ms | 141 ms | 16.7 ms | 0 | 901 ms | 374 ms | 48 ms |
| branch, Lavender | 608 ms | 152 ms | 16.7 ms | 0 | 867 ms | 336 ms | 48 ms |

The liquid glass costs what Lavender's and Light's blur already does: the shell
and overlays are blurred, cards aren't. Across themes on `main` alone, the same
measurements spread by ±30 ms (Dark: 640 ms LCP), so these are within the
noise. Scrolling holds 60 fps in every theme. Raw results:
[`perf/`](crimson-liquid-glass/perf/).

## 12. Browsers, devices and widths

| | Chrome, Edge, Android | Safari (macOS, iOS) | Firefox |
| --- | --- | --- | --- |
| Tokens, the glows, the glasses, states, fields, navigation | yes | yes | yes |
| Backdrop blur | yes | yes (`-webkit-` prefix) | yes (103+) |
| Refraction | yes (4 GB+ devices) | a stronger blur instead | a stronger blur instead |
| Hover lift, press (`translate`, `scale`) | 104+ | 14.1+ | 72+ |
| The label turning Deep Crimson (`:has()`) | 105+ | 15.4+ | 121+ (older: the label stays as it is) |
| The device's Reduce transparency | 118+ | the Appearance switch | the Appearance switch |

Verified in Chromium 159 at 320, 375, 390, 430, 768, 1024, 1440 and 1920 px:
seven app pages, six public pages, ten overlays and states and Reduce transparency, 192 screenshots
with no horizontal overflow at any width
([`evidence/widths/`](crimson-liquid-glass/evidence/widths/)). The fallback
glass was checked in Chromium with the optics off, which is what Safari and
Firefox draw. Firefox and WebKit couldn't run in this sandbox: their binaries
need system libraries that its read-only filesystem can't take, so a manual
look in Safari (or iOS) on the preview deployment is the one check left.

## 13. Tests

| Suite | Result |
| --- | --- |
| `npx tsc --noEmit`, `npm run lint`, `npm run check:classes` | pass |
| `npm test` | 487 of 487 after merging main (14 new: Lavender stays the default for a new account, sign-out, the demo and unknown values; Crimson Liquid Glass chosen, synced and kept; every saved theme kept; the store version; the tokens; no greys; contrast at the deepest glow; chart lightness and neighbours; scoping; the dock's values; the offline page and manifest) |
| `npm run test:db` | 13 of 13, Data Guardian's included |
| `npm run test:e2e:theme` (new) | 16 of 16: a first visit and a new account in Lavender, choosing Crimson Liquid Glass, the liquid glass and no grey surfaces, persistence, switching both ways, isolation, forms, buttons, navigation, overlays, Reduce transparency, the dock's computed styles on a computer and a phone, saved and old values, the pre-paint key, reduced motion, a phone, sign-out back to Lavender |
| `npm run test:e2e:dock` | 15 of 15 |
| `npm run test:e2e` | 24 of 24; route smoke, Phase 01 and Phase 03 pass |
| `npm run test:e2e:admin` | 37 of 37 after merging main, including Refresh Data in every theme |

Notes from the runs:

- The dock suite's "rapid presses" scenario pressed Escape the moment search
  appeared, before search moves focus into its field (40 ms later). It failed
  the same way on `main`, and now waits for the focus. No dock code changed.
- Phase 02 fails at "Going to bed now" between midnight and the sleep day's
  start (UTC): the test sets the clock to 22:25, and the sleep question for the
  night before then covers the page. It fails identically on `main` (re-checked
  on 1dc5e79, with #93) at the same hour and is unrelated to the theme.
- One run of the accounts suite stopped once in scenario 8 (attachments, on the
  phone page, with that account in Dark); every run before and since has passed
  all 24.

## 14. The native app

`main` has no native token pipeline. The draft native app (PR #90, not touched
here) generates its tokens from the web's CSS. When it is next updated against
`main` it needs to: add `src/app/crimson-liquid-glass.css` to the extractor's
sources (the theme's tokens are `[data-surface="crimson"]` rules on `<html>`
there, in the same form as the other themes'), add
`"crimson-liquid-glass": "crimson"` to its themes, regenerate
`tokens.generated.ts` (its hash test will ask for this), resolve
`src/lib/theme.ts` and `tests/theme.test.ts`, and write snapshots with schema 20
or later.

## 15. Not changed

- The app icon and the social cards stay violet: Lavender's, the default.
- A native date field keeps the system's highlight on the part being typed;
  Chromium doesn't let pages restyle it.
- On a 390 px screen the search palette clips its Esc hint at the right edge.
  It does the same on `main`.

## 16. Evidence

Each sheet in [`evidence/widths/`](crimson-liquid-glass/evidence/widths/) shows
one page or state at 320, 375, 390, 430, 768, 1024, 1440 and 1920 px:

- The app: [dashboard](crimson-liquid-glass/evidence/widths/dashboard.webp),
  [journal history](crimson-liquid-glass/evidence/widths/journal_history.webp),
  [Mock Analytics](crimson-liquid-glass/evidence/widths/mocks.webp),
  [goals](crimson-liquid-glass/evidence/widths/goals.webp),
  [revision](crimson-liquid-glass/evidence/widths/revision.webp),
  [heatmap](crimson-liquid-glass/evidence/widths/heatmap.webp),
  [Settings, Appearance](crimson-liquid-glass/evidence/widths/settings.webp),
  [Reduce transparency](crimson-liquid-glass/evidence/widths/reduced-dashboard.webp) (390 and 1440 px).
- Overlays and states: [search](crimson-liquid-glass/evidence/widths/state-search.webp),
  [notifications](crimson-liquid-glass/evidence/widths/state-notifications.webp),
  [the account menu](crimson-liquid-glass/evidence/widths/state-account-menu.webp),
  [Appearance](crimson-liquid-glass/evidence/widths/state-appearance.webp),
  [Daily Capture with a field in focus](crimson-liquid-glass/evidence/widths/state-capture.webp),
  [Help & feedback](crimson-liquid-glass/evidence/widths/state-help.webp),
  [a toast](crimson-liquid-glass/evidence/widths/state-toast.webp),
  [the wheel open](crimson-liquid-glass/evidence/widths/state-wheel.webp),
  [the phone's menu](crimson-liquid-glass/evidence/widths/state-drawer.webp) (below 1024 px),
  [a tooltip](crimson-liquid-glass/evidence/widths/state-tooltip.webp) (from 1024 px).
- The public site: [home](crimson-liquid-glass/evidence/widths/public-home.webp),
  [features](crimson-liquid-glass/evidence/widths/public-features.webp),
  [mock test tracker](crimson-liquid-glass/evidence/widths/public-upsc-mock-test-tracker.webp),
  [a guide](crimson-liquid-glass/evidence/widths/public-blog_upsc-mistake-notebook.webp),
  [sign in](crimson-liquid-glass/evidence/widths/public-login.webp),
  [sign up](crimson-liquid-glass/evidence/widths/public-signup.webp).
- Close-ups in [`evidence/states/`](crimson-liquid-glass/evidence/states/): the
  crimson glass button's states, the field's elevation, crystal glass, the
  active mark in the phone's menu, an obsidian tooltip, and the optics.
- The dock, before and after, in [`evidence/dock/`](crimson-liquid-glass/evidence/dock/).
- The first version next to this one, with Lavender for reference, in
  [`evidence/compare/`](crimson-liquid-glass/evidence/compare/).

The toast in the toast sheet and in `optics-toast.webp` is the toast
component's own markup and classes placed over the page, so it shows at every
width without a save to trigger it.
