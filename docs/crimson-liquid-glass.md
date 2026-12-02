# Crimson Liquid Glass

The default theme of DoOrDie from this release: **Porcelain purity. Crimson
intensity. Optical precision.** A pure white canvas, crystal glass for the
everyday controls, crimson glass for the main action and for what's selected,
obsidian glass for a few high-contrast controls, and real refraction where the
browser can draw it. Light, Dark and Lavender stay exactly as they were, and so
do the dock and its command wheel.

- Theme id `crimson-liquid-glass`, label **Crimson Liquid Glass**, surface
  `data-surface="crimson"` on `<html>`.
- Everything the theme draws is in one stylesheet,
  [`src/app/crimson-liquid-glass.css`](../src/app/crimson-liquid-glass.css),
  loaded after `globals.css`. Every rule in it starts at the crimson surface.
  `globals.css` only gained a line in its header comment.
- The reference video mentioned in the brief never reached this session. The
  theme follows the written specification.

## 1. The palette

| Name | Hex | Used for |
| --- | --- | --- |
| Pure Porcelain | `#FFFFFF` | the canvas, panes, the shell |
| Crystal White | `#FAFAFA` | fields at rest |
| Soft Frost | `#F3F3F4` | tiles inside panes, a pane's foot |
| Silver Mist | `#E5E5E7` | edges and hairlines |
| Signature Crimson | `#E63249` | the lit upper band of crimson glass, focus rings, the active mark, progress, chart series 1, icons |
| Crimson fill | `#D62740` | the ground under every white label (see section 6) |
| Deep Crimson | `#BD1732` | accent text, the selected label, pressed buttons, the glass's base |
| Crimson Highlight | `#FF667D` | reflections on the glass's top edge, the light end of progress |
| Crimson Wash | `#FFF0F2` | selected backgrounds: the current page, chosen chips |
| Obsidian | `#111111` | text, obsidian glass, the scrim |
| Graphite / Muted Graphite | `#454545` / `#737373` | secondary marks; quiet text is Obsidian at 62% |

Status colours stay apart from the crimson: positive `#13733A`, warning
`#A84B07`, info `#1D4FD8`, and danger in a brick red, `#B42318`, darker than the
crimson and 13° of hue away from it. Charts lead with Signature Crimson, then
Obsidian, Graphite `#5A5A62`, Wine `#8E1027`, Crimson Highlight and Steel
`#8A8A93`.

## 2. The materials

| Material | Where | How it's drawn |
| --- | --- | --- |
| **Crystal glass** | secondary buttons, icon buttons, chips, filters, search, menus, toolbars, segmented controls, date and time controls, fields | white at 86%, a sharp white rim at the top left, a silver rim at the bottom right, light pooled along the base, a soft Obsidian drop |
| **Crimson glass** | the main action, Save and Add, the selected segment, selected toggles, today in Daily Capture | the text-safe crimson fill; Crimson Highlight catching the top edge, Signature Crimson in the upper band, Deep Crimson pooled at the base; inner rims and a crimson glow beneath |
| **Obsidian glass** | the solid ink pill (`bg-paper` buttons on Mocks, Mistakes and the Coach), tooltips | Obsidian lit from above, white text at 18.9:1. Never used in the dock, which keeps its own black |

The canvas is plain white: the public site's hero auras, the accent pool in the
dashboard's welcome card and the blurred discs in the install and walkthrough
cards are not drawn. Panes get their crystal look from a Silver Mist edge, a lit
top edge, a faint frost at their foot and a neutral drop shadow.

On a white page there is nothing behind the shell or a button to blur, so the
rail, sidebar, top bar and buttons skip the backdrop filter that the other
themes use. Sticky headers, dialogs, menus and toasts keep their blur.

## 3. Optics

Where the browser runs SVG filters as backdrop filters (Chromium: Chrome, Edge,
Android), toasts, and menus and popovers from 640 px up, bend what's behind
them: the page is displaced towards the rim and magnified a little there, under
an 8 px blur, and the three colour channels part by under a pixel at the very
edge. The lens is an SVG filter
([`components/layout/optics.tsx`](../src/components/layout/optics.tsx)) whose
displacement map is two gradients scaled to the element's bounding box, so one
filter fits every size.

- The pre-paint script in `app/layout.tsx` sets `data-optics="refract"` only
  for a Chromium browser (`navigator.userAgentData` brands) that reports
  `CSS.supports('backdrop-filter', 'url(#…)')`, on a device with at least 4 GB
  of memory where the browser says.
- Safari (macOS and iOS), Firefox and low-memory phones get the same crystal
  glass with blur alone. Nothing depends on the optics; they only add to it.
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
| Hover | lifts 1 px (the Button's own lift), glow deepens; it never brightens, because a brighter crimson would take white text under 4.5:1 | lifts 1 px, fill to full white |
| Focus (keyboard) | white gap and a Signature Crimson ring at 85% (3.6:1 against white) | the same ring |
| Active / pressed | Deep Crimson, compressed to 97%, a quick 90 ms | compressed to 97% |
| Selected | the selected segment and toggles are crimson glass | Crimson Wash with a crimson edge and a Deep Crimson label |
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

1. **Rest**: Crystal White in a Silver Mist edge, with a faint inner shadow.
2. **Hover**: the field rises 1 px with a soft drop and a firmer edge.
3. **Entering data**: it comes up to white, its edge turns Signature Crimson,
   and a crimson ring draws out once (5 px at 16%) and settles to 3 px at 14%
   in 0.6 s. While it holds text the edge deepens to the crimson fill, and the
   field's label turns Deep Crimson.
4. **Settle**: on blur it eases back to rest.

An invalid field (`aria-invalid`) takes danger's brick red, never the accent,
and draws no animated ring. Evidence:
[`field-optical-elevation.webp`](crimson-liquid-glass/evidence/states/field-optical-elevation.webp).

## 6. Accessibility, measured

WCAG AA asks 4.5:1 for small text. Measured from the theme's tokens
(`tests/crimson-theme.test.ts` checks the same numbers on every run):

| Foreground | on white | on Soft Frost | on Crimson Wash |
| --- | --- | --- | --- |
| Text, Obsidian `#111111` | 18.88:1 | 17.03:1 | 17.08:1 |
| Quiet text, Obsidian at 62% | 5.33:1 | 5.10:1 | 5.10:1 |
| Quiet text straight on the stage, 65% | 5.92:1 | | |
| Accent text, Deep Crimson `#BD1732` | 6.30:1 | 5.68:1 | 5.70:1 |
| Danger `#B42318` | 6.57:1 | 5.93:1 | |
| Positive `#13733A` | 5.93:1 | 5.35:1 | |
| Warning `#A84B07` | 5.72:1 | 5.15:1 | |
| Info `#1D4FD8` | 6.70:1 | 6.04:1 | |

- **White on crimson.** White on Signature Crimson `#E63249` is **4.27:1**,
  under AA, and Obsidian on it is 4.42:1. So the fill under labels is `#D62740`
  (white 4.97:1), and Signature Crimson is the glass's upper band, rings, marks
  and charts, where nothing is written on it. Measured on the rendered button,
  the lightest pixel behind the label (30–70% of its height) gives white
  **4.83:1**. Pressed, on Deep Crimson, 6.30:1.
- Status colours on a 15% tint of their own colour: positive 4.77:1, warning
  4.60:1, danger 5.11:1, info 5.28:1. Deep Crimson on a 15% crimson tint 5.01:1.
- Tooltips: white on obsidian glass 16.5:1.
- Non-text: Signature Crimson marks and icons 4.27:1 against white; the focus
  ring 3.58:1. The countdown's white figures on crimson tiles are large text
  (3:1 needed), 4.27:1 at the lightest point.
- Known limits, shared with the other light themes: a field's resting edge is
  1.31:1 against its fill (fields are labelled, and focus draws a 3:1 ring);
  chart series 5 and 6 are 2.82:1 and 3.42:1 against white, and charts with
  more than three series carry a legend with labels and percentages.

## 7. Motion and reduced motion

Transitions are short springs (`cubic-bezier(0.34, 1.36, 0.64, 1)`, 0.26 s on
controls) on `translate`, `scale`, colour and shadow. Nothing loops by itself:
the focus ring draws out once, and the busy band only runs while something is
saving. With reduced motion every state keeps its colour and edge and drops its
movement (no lift, no press, no ring drawing out, no band), on top of the app's
global reduced-motion rule.

## 8. The default, and existing choices

| Situation | Opens in |
| --- | --- |
| A first visit, the public site, the sign-in screens | Crimson Liquid Glass, from the first paint |
| A new account | Crimson Liquid Glass, and the account saves it |
| Signing out, switching account | Crimson Liquid Glass |
| Accounts off (local mode) with nothing saved; a fresh browser before sign-in | Crimson Liquid Glass |
| The demo | Crimson Liquid Glass |
| An account with **Lavender** saved | **Lavender, kept** |
| An account with Light or Dark saved | kept |
| An account whose data has no theme at all | Crimson Liquid Glass |
| A retired theme (Aurora Jade, Royal Porcelain, Dreamscape, Emerald Liquid Glass) | Lavender, as since 1 December |
| Blue Glass, Auto | Light, or whichever theme the device shows |
| Anything unknown: the cloud, this device's store, the pre-paint key | Crimson Liquid Glass |

**Why accounts on Lavender keep it.** `themeMode` is part of the synced
snapshot, and older versions saved the default along with everything else. A
Lavender picked on purpose and a Lavender that was only the default are the same
value in the database, with no date or flag to tell them apart. Moving every
Lavender account to Crimson would overwrite the people who chose it, so none is
moved. Crimson Liquid Glass is first in Appearance for anyone who wants it. No
database migration is needed.

**Older app versions.** The store version (and the sync schema) goes from 19 to
20. The server already refuses a save from a lower schema once a higher one has
written the account, so a tab still running the previous release can't save
over an account this one wrote. Without that, it would read
`crimson-liquid-glass` as unknown and save Lavender in its place. Such a tab
shows the existing "Update needed" screen or banner and keeps its unsaved work
for after the reload.

**No flash.** The inline script in `app/layout.tsx` sets the surface, the
mode and Reduce transparency before first paint, and `<html>` is served with
`data-surface="crimson"`. The browser's `theme-color`, the web manifest's
colours, the offline page and the root error page are white with crimson. The
service worker cache moves to v18 so installed apps pick up the new offline
page.

## 9. The dock and its wheel

They are not part of any theme, and no file of theirs changed
(`git diff main` over `bottom-nav.*`, `radial-action-wheel.*`, `radial-actions.ts`,
`radial-wheel.ts` and `use-radial-actions.ts` is empty). Under the crimson surface
they read Lavender's values for every token they use directly or through the
base rules (`--scrim`, `--paper`, `--line`, `--accent`, `--selection`) and
Lavender's inherited text colour, so they compute exactly as they did under the
previous default.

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
the four themes two by two, Crimson Liquid Glass first.

## 11. Performance, before and after

**Public site** (Lighthouse 12, simulated mobile, median of 3, production build
with a placeholder domain):

| Page | Perf | A11y | Best practices | SEO | FCP | LCP | TBT | Bytes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/` main | 96 | 100 | 100 | 100 | 1208 ms | 2714 ms | 34 ms | 338 KB |
| `/` branch | 95 | 100 | 100 | 100 | 1359 ms | 2865 ms | 36 ms | 343 KB |
| `/features` main | 95 | 100 | 100 | 100 | 1207 ms | 2819 ms | 58 ms | 303 KB |
| `/features` branch | 95 | 100 | 100 | 100 | 1358 ms | 2826 ms | 65 ms | 308 KB |
| `/upsc-mock-test-tracker` main | 95 | 100 | 100 | 100 | 1208 ms | 2828 ms | 62 ms | 335 KB |
| `/upsc-mock-test-tracker` branch | 95 | 100 | 100 | 100 | 1359 ms | 2898 ms | 29 ms | 340 KB |
| `/blog/upsc-mistake-notebook` main | 96 | 100 | 100 | 100 | 1209 ms | 2819 ms | 56 ms | 321 KB |
| `/blog/upsc-mistake-notebook` branch | 95 | 100 | 100 | 100 | 1360 ms | 2822 ms | 57 ms | 326 KB |

The simulated FCP rises by one modelled round trip (150 ms) on every page. The
cause is the theme's 2.9 KB of gzipped CSS: the simulation counts it as a
render-blocking stylesheet and adds a round trip, whether it is a separate file
or folded into an existing one (both were measured). With the network and CPU
actually throttled to the same profile (`--throttling-method=devtools`, median
of 3), the change is +45 ms on `/` (2271 → 2316 ms) and +29 ms on `/features`
(2192 → 2221 ms). In total the theme adds 11.8 KB of CSS (2.9 KB gzipped) and
0.7 KB of gzipped HTML (the pre-paint script and the features copy). The SVG
lens is only in the app's pages.

**The app** (production build, phone profile, 4× CPU slowdown, the "typical"
dataset, medians of 5):

| | LCP, dashboard | Long-frame blocking | Scroll p95 | Frames over 20 ms | Paint + style, dashboard scroll | Paint + style, journal scroll | Slowest interaction |
| --- | --- | --- | --- | --- | --- | --- | --- |
| main, Lavender | 584 ms | 136 ms | 16.7 ms | 0 | 931 ms | 346 ms | 56 ms |
| branch, Crimson Liquid Glass | 596 ms | 153 ms | 16.7 ms | 0 | 882 ms | 363 ms | 48 ms |
| branch, Lavender | 628 ms | 167 ms | 16.7 ms | 0 | 939 ms | 360 ms | 64 ms |

Across themes on `main` alone, the same measurements spread by ±30 ms (Dark:
640 ms LCP), so these are within the noise. Scrolling holds 60 fps in every
theme. Raw results: [`perf/`](crimson-liquid-glass/perf/).

## 12. SEO and marketing

- `npm run seo:audit:local`: 29 sitemap URLs, **0 failures, 0 warnings**, as on
  `main`.
- Lighthouse SEO and accessibility stay at 100 on every page measured.
- No metadata, structured data, sitemap or content structure changed. The
  features page now names the default theme. Product screenshots and the social
  cards are still drawn in Lavender; redrawing them is in the SEO follow-ups.

## 13. Browsers, devices and widths

| | Chrome, Edge, Android | Safari (macOS, iOS) | Firefox |
| --- | --- | --- | --- |
| Tokens, the three glasses, states, fields, navigation | yes | yes | yes |
| Backdrop blur | yes | yes (`-webkit-` prefix) | yes (103+) |
| Refraction | yes (4 GB+ devices) | blur instead | blur instead |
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

## 14. Tests

| Suite | Result |
| --- | --- |
| `npx tsc --noEmit`, `npm run lint`, `npm run check:classes` | pass |
| `npm test` | 458 of 458 (13 new: the default, a new account, the demo, unknown values, kept Lavender, the store version, the tokens, contrast, chart lightness, scoping, the dock's values, the offline page and manifest) |
| `npm run test:db` | 12 of 12 |
| `npm run test:e2e:theme` (new) | 15 of 15: first visit, new account, persistence, switching both ways, isolation, forms, buttons, navigation, overlays, Reduce transparency, the dock's computed styles on a computer and a phone, old values, the pre-paint key, reduced motion, a phone, sign-out |
| `npm run test:e2e:dock` | 15 of 15 |
| `npm run test:e2e` | 24 of 24; route smoke, Phase 01 and Phase 03 pass |
| `npm run test:e2e:admin` | 29 of 29, including Refresh Data in every theme |
| `npm run seo:audit:local` | 0 failures, 0 warnings |

Notes from the runs:

- The dock suite's "rapid presses" scenario pressed Escape the moment search
  appeared, before search moves focus into its field (40 ms later). It failed
  the same way on `main`, and now waits for the focus. No dock code changed.
- Phase 02 fails at "Going to bed now" between midnight and the sleep day's
  start (UTC): the test sets the clock to 22:25, and the sleep question for the
  night before then covers the page. It fails identically on `main` at the same
  hour and is unrelated to the theme.
- One run of the accounts suite stopped once in scenario 8 (attachments, on the
  phone page, with that account in Dark); the next run passed all 24, as did
  the run before it.

## 15. The native app

`main` has no native token pipeline. The draft native app (PR #90, not touched
here) generates its tokens from the web's CSS. When it is next updated against
`main` it needs to: add `src/app/crimson-liquid-glass.css` to the extractor's
sources (the theme's tokens are `[data-surface="crimson"]` rules on `<html>`
there, in the same form as the other themes'), add
`"crimson-liquid-glass": "crimson"` to its themes, regenerate
`tokens.generated.ts` (its hash test will ask for this), resolve
`src/lib/theme.ts` and `tests/theme.test.ts`, and write snapshots with schema 20
or later.

## 16. Not changed

- The app icon and the social cards stay violet (brand assets; the cards are in
  the SEO follow-ups).
- A native date field keeps the system's highlight on the part being typed;
  Chromium doesn't let pages restyle it.
- On a 390 px screen the search palette clips its Esc hint at the right edge.
  It does the same on `main`.

## 17. Evidence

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

The toast in the toast sheet and in `optics-toast.webp` is the toast
component's own markup and classes placed over the page, so it shows at every
width without a save to trigger it.
