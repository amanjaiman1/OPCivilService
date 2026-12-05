# Design system

DoOrDie's look: **calm glass**. By default, Lavender: crisp white panels on a
near-white canvas with pastel glows and one violet. Crimson Liquid Glass puts
clear white cards and crimson glass on a blush-white canvas lit by rose and
peach, with liquid glass navigation. Translucent panes on a soft
sky-blue backdrop with one luminous blue in Light, pure black with white
buttons in Dark, crisp white on pastel glows in Lavender. Poppins throughout the
app, and depth from soft wide shadows and lit edges rather than hard borders.

Everything is driven by CSS custom properties in `src/app/globals.css` (and,
for Crimson Liquid Glass, `src/app/crimson-liquid-glass.css`) and surfaced to
Tailwind in `tailwind.config.ts`, so pages never hard-code a colour.

## Tokens

| Token | Role |
| --- | --- |
| `--ink` | the canvas behind everything (`bg-ink`) |
| `--card` / `--card-2` | a solid card colour and a quieter step, for the few surfaces drawn without glass |
| `--paper` | foreground / text (`text-paper`, and tints like `bg-paper/[0.04]`) |
| `--line` | hairline borders (`border-line`, and the default `border` colour) |
| `--scrim` | modal/drawer backdrop, always darkening (`bg-scrim/45`) |
| `--aura-1` / `--aura-2` | glow colours for `bg-aura` (sign-in, boot and check-in screens) |
| `--shadow` | shadow tint: blue-grey on Light, black on Dark |
| `--accent` / `--accent-fg` | fills for what's interactive (blue on Light, white on Dark), and the text that sits on them |
| `--accent-ink` | accent-coloured text and icons (`.text-accent` reads it) |
| `--accent-glow` | how strongly accent buttons glow beneath (`shadow-accent`, the avatar) |
| `--positive` `--warning` `--danger` `--info` | status colours, deep enough for small text |
| `--vivid-up` / `--vivid-down` | brighter trend strokes and dots, never text |
| `--bloom-1…6` | categorical data palette for charts |
| `--quiet` / `--quiet-canvas` | the floor for quiet text on a pane, and straight on the stage |

Every layer of the layout has its own tokens too, back to front: `--backdrop`
(the environment), `--shell-*` (rail, sidebar, top bar), `--stage-*` (the
panel the page sits in), `--drawer-*` (the phone's navigation drawer),
`--glass-*` (panes, tiles, overlays, fields) and `--nav-*` (hover and active
navigation states). `--stage-image` adds a sheen to the stage's top edge on
Dark.

Note the naming: **`ink` is the background and `paper` is the foreground**, and
they swap with the theme. A tint like `bg-paper/[0.04]` is therefore a subtle
recessed fill in every theme, not a light or dark one.

## Themes: Light, Dark, Lavender and Crimson Liquid Glass

Four themes. The choice (`themeMode` on the store: `light`, `dark`,
`lavender` or `crimson-liquid-glass`) syncs with the account, so it follows the
person to every device. **Lavender is the default**: a new account, the
sign-in screens, the public site, the demo and the offline page start in it,
and so does anything that was never chosen or that this version doesn't
recognise. An account that saved another theme keeps it (Crimson Liquid
Glass: [crimson-liquid-glass.md](crimson-liquid-glass.md)).
The CSS sees it as `data-surface` on `<html>`: `crimson` for Crimson Liquid
Glass, `white` for Light, `black` for Dark, `lavender` for Lavender. Each theme
sets every token itself, so a preview of one drawn inside another (the cards in
Appearance) shows its own colours. Crimson Liquid Glass keeps its values and
what only it draws (the liquid glass navigation, crystal, crimson and obsidian
glass, refraction in Chromium, the form elevation, the active mark, and crimson
in place of the faint grey washes) in its own stylesheet, where every rule
starts at the crimson surface. Under it, the dock and its wheel read
Lavender's values, so they look and compute exactly as they always have.

| Theme | Canvas | Panes | Text | Accent |
| --- | --- | --- | --- | --- |
| **Crimson Liquid Glass** | blush white `rgb(255 247 248)` under rose, peach and pink glows | clear white at 84% with a white rim, a top sheen and a corner glint; blush `#FFF5F7` tiles; the shell and overlays translucent liquid glass | Obsidian `#111111` | crimson glass on `#D62740` with white text, lit in Signature Crimson `#E63249`; Deep Crimson `#BD1732` for accent text |
| **Light** | pale sky `rgb(214 238 251)` under a layered sky | white at 60%, a top sheen and a bright rim | navy `#163147` | `#0E6BC4` fills with white text; `#0A58A6` for accent text |
| **Dark** | pure black `#000`, with no glow | charcoal glass `rgb(28 28 31)` at 72% (a `#141416` card on black), a fine lit top edge | soft white `#EDEDED` | white fills with black text; white for accent text |
| **Lavender** (default) | near-white `rgb(247 246 252)` under pastel glows | crisp white at 90%, a lavender-grey edge, soft violet-tinted shadows | ink `#181828` | violet `#6C5CE7` fills with white text; `#5848D6` for accent text |

**Light** is a soft sky of layered cyan and pale-blue light, brightest at the
top left, with frosted white panes, soft blue-grey shadows and one luminous
blue. **Dark** is pure black with no blue in its surfaces: the background,
the page's stage and the navigation are `#000`, set apart by fine hairlines;
cards are charcoal glass with a lit top edge, tiles a step lighter, and white
is for what's interactive. Primary buttons are white
with black text, selected items a lighter grey, and single-series charts,
progress and heatmaps are drawn in white and greys. Colour is kept for
meaning: status colours, and the categorical chart colours (white, lime,
orange, aqua, pink, green). Info notices are a neutral grey, and the loading
ring is white with a fading tail. **Lavender** is bright and airy rather than
glassy: crisp white panels with a fine lavender-grey edge on a near-white
backdrop, lit by soft lavender, peach, pink and mint glows. Panels have no
sheen or glint, tiles inside them are a light grey, and one violet marks
what's interactive: violet buttons with white text, and a light grey pill
for the selected item. Its charts lead with the violet, then peach, teal,
pink, amber and blue.

**Readable on glass.** Contrast was worked out by compositing each layer
(backdrop, stage, pane, tile) at the backdrop's darkest and brightest points:

| | Crimson Liquid Glass | Light | Dark | Lavender |
| --- | --- | --- | --- | --- |
| text on a pane | 17.8–17.9:1 (13.8:1 on the canvas's deepest glow) | 11–13:1 | 13.2–15.7:1 (18:1 on the background) | 16.8–17.5:1 |
| accent text on a pane | 5.7–6.0:1 (4.6:1 on the deepest glow) | 5.8–6.8:1 | 15.5–18.4:1 (white) | 5.3–6.3:1 |
| text on an accent fill | 4.9–5.0:1 (white; 6.1:1 pressed) | 5.4:1 (white) | 18:1 (black on white) | 4.9:1 (white) |
| status colours on a pane or tile | 5.4–6.4:1 (4.6:1 or more on their own tint) | 4.6–6.3:1 | 5.6–12:1 (4.6:1 on a tile with Reduce transparency) | 4.6–5.7:1 |

Quiet text is written as low-opacity ink (`text-paper/40`), which suits an
opaque card but is hard to read on glass. Every step below the theme's floor
is raised to it: `--quiet` is 0.62 on Crimson Liquid Glass (0.66 straight on
the stage), 0.7 on Light panes (0.74 on the stage), 0.56 on Dark and 0.65 on
Lavender (0.66 on the stage), the lowest strengths that still clear 4.5:1
there.
Placeholders, chart labels and gridlines are covered the same way. On Dark the
faint wells and hover fills (`bg-paper/[0.02]` to `[0.06]`) also take one more
step. These rules keep the weight of a single utility, so hover and focus
colours still win.

**No flash on load.** The inline script in `app/layout.tsx` runs before first
paint. It reads the account's `upsc-chronicle-theme:<id>` and
`upsc-chronicle-transparency:<id>` keys and sets `data-surface`,
`data-theme-mode` and `data-transparency` before any CSS is applied. The e2e
run checks the surface and the transparency at the moment `<body>` appears.
A switch made in Appearance eases colours across for under half a second
(`data-appearance-switching`, set by `lib/theme.ts`). `ThemeModeSync`
(`components/pwa/theme-mode-sync.tsx`) keeps the page in the saved theme
however it changed, and `ThemeColorSync` keeps the browser's `theme-color` on
the canvas colour.

**Older choices.** Earlier versions offered more, and each still opens as
something sensible (`legacyThemeMode` and `themeModeFromSurface` in
`lib/theme.ts`, used by the store migrations, `normalizeSnapshot` and the
pre-paint script):

| Saved by an older version | Opens as |
| --- | --- |
| Blue Glass (`blue`) | Light, which is the same look |
| Lavender, on a device still running a version from before it | Light on that device until it reloads the new version. If it syncs before then, it saves Light, and Lavender has to be picked again |
| Auto (`system`) | whichever theme the device shows when it's read |
| the five surfaces (Ivory, Pure Black, Indigo, Velvet, Abyss) | Ivory is Light, the rest Dark |
| a colour palette, Liquid Glass, a wallpaper | dropped; nothing else changes |
| Aurora Jade, Royal Porcelain, Dreamscape, Emerald Liquid Glass (retired 1 December 2026) | Lavender |
| Crimson Liquid Glass, read by a device still running a version from before it | that device can't save over the account: the store version went to 20, and the server refuses a save from schema 19 once 20 has written it, so it asks to reload |
| anything unknown | Lavender |

The store migrates once (v15 drops wallpapers, v16 settles the theme and drops
palettes and Liquid Glass), and `normalizeSnapshot` does the same for anything
an older device still sends through the cloud. Their old pre-paint keys are no
longer read; sign-out still removes them (`ACCOUNT_KEY_PREFIXES` in
`lib/account/scope.ts`).

## Materials

One layout and one set of materials for every theme; each theme only sets the
values, so Lavender's crisp panels are the same rules with no sheen, a firm
tint (`--glass-panel-a` 0.9) and a coloured edge (`--glass-edge`). They map from what the markup already says, rather than a new class
on every component:

| Layer | Matched by | Treatment |
| --- | --- | --- |
| backdrop | `.app-backdrop` | the theme's layered gradients, static |
| shell | `.chrome-glass` (rail, sidebar, top bar) | frosted, `blur(24px)` (18px on phones) |
| stage | `.app-stage`, from `lg` | the large translucent panel each page sits in |
| panel | `bg-card` (and `/60` `/80` `/85` `/95`) | translucent tint, top sheen, corner glint, lit edge; no blur |
| inner | a panel inside a panel or overlay, `.inset-panel`, `bg-card-2` | a lighter, flatter pane, so layers read as layers |
| overlay | `bg-card` + `shadow-lift`, or `.glass-overlay` | dialogs, menus, the palette: the firmest tint, `blur(28px)` |
| sticky | `.glass-sticky` (+ `.glass-strip` for a full-width header) | frosted like the shell |
| field | `.field` (every `Input`, `Select`, `Textarea`, time button) | a light recess with a visible edge, brighter on focus |
| ghost | `.glass-ghost` (outline buttons, filter toggles at rest) | a faint frosted fill |
| accent | `bg-accent` | a soft gloss and a lit top edge |

Each rule has the weight of a single utility class: it beats the utility it
replaces (it comes later in the file) and still loses to `hover:` and
`focus:` states. The edge colour only replaces the plain `border-line`, so
accent, warning and selected borders keep their colour. The sticky rule
doubles its class on purpose: Tailwind appends responsive variants
(`sm:bg-card/80`) after this file, and the material, not the utility, has to
decide.

**Where blur goes.** Only on the shell and on overlays, where content moves or
opens underneath. Cards sit on the stage, over soft light with nothing sharp
behind it; blurring that would cost frames on every scroll and change nothing
visible, so their glass comes from translucency, the sheen, the glint and the
edge, painted as backgrounds and shadows on the element itself. A dialog over
a blurred scrim skips its own blur (`.glass-on-scrim`): one backdrop filter
per layer, never two. Phones use smaller blur radii.

### Buttons: liquid glass

Every button is liquid glass, in two kinds. Each theme sets the values
(`--lg-*` in the "Liquid glass buttons" block near the top of
`globals.css`) and one set of rules draws them (in the Materials section):

| Kind | What gets it | Look |
| --- | --- | --- |
| clear | `Button` ghost, outline, subtle and danger; `IconButton`; `Chip`; anything with `.lg-clear`; any button or link that is a hairline pill (`border-line rounded-full`) or a centred hairline button (`rounded-lg`/`rounded-xl` with `justify-center` or `place-items-center`); any quiet round or rounded icon button with no fill of its own | a translucent fill, a bright rim lit from the top left, a softer rim at the bottom right, light pooled along the bottom edge, a soft drop; on the shell and in dialogs and menus it also blurs what's behind it (`--lg-blur`, 14px, 8px on phones) |
| tinted | any button or link filled with the accent: the main action, the selected segment, selected toggles | the accent with the same rims and a sheen that stays clear of the label, so text keeps its contrast; danger, success and warning fills get the same in their own colour |

Buttons on the page itself don't blur: `.app-stage` sets `--lg-blur: none`.
They sit on cards, over soft light with nothing sharp behind them, so the blur
changed nothing you could see; it did make every one of them a separate layer
to redraw, over a hundred on a long journal, which cost time on every page
change and every scroll (pages appeared 60 to 100 ms sooner without it on a
phone-speed profile).

A selected chip keeps its accent wash under clear glass. A segmented
control's track is a shallow groove (`.lg-track`) the tinted segment sits
in. Switches stay switches, and cards, list rows and form fields are not
buttons, so they keep their own materials. Navigation links (the sidebar,
the rail's page shortcuts) stay navigation items, so actions
stand out from them; the rail's utilities (search, notifications,
appearance, settings) are glass buttons. A button opts out of the automatic
glass by having a resting `bg-` utility. With Reduce transparency the glass
turns solid: no blur, and an opaque fill in the theme's colours.

**Reduce transparency** (in Appearance, synced as `reduceTransparency`, or
asked for by the device through `prefers-reduced-transparency`) makes every
pane, tile, bar and dialog 94–98% solid and turns blur off, in the same theme.
The page behind a dialog dims instead of blurring. On Light, tiles take a pale
blue and the selected navigation item an accent tint, since near-solid white
leaves nothing for white to stand out against. A browser without
`backdrop-filter` gets nearly solid bars and dialogs instead of see-through
ones. With reduced motion, switching is instant.

## Type

**Two faces, and only two**, both geometric.

| Face | Variable / class | Used for |
| --- | --- | --- |
| **Poppins** | `--font-sans` | everything in the app: body, labels, controls, headings and figures |
| **Comfortaa** | `--font-brand` · `font-brand` | the wordmark, and the public site's headings |

- `--font-display` points at Poppins in the app (set on `<body>`, so dialogs
  portalled there get it too) and at Comfortaa inside the public site's
  `.site-root`. `h1`–`h4` and `font-display` read it.
- Headings are semibold to bold and tight. Body text is tracked in slightly
  (`-0.015em`) because Poppins runs wide and open.
- `.eyebrow` is the small label above a heading or a figure, **in sentence
  case**: 0.78rem, medium, at 75% ink. Quiet comes from size, weight and
  colour rather than capitals, so a page of labels never reads as shouting.
  The public site keeps its small tracked capitals. Avoid `uppercase` for UI
  labels; the few left are abbreviations drawn in charts.
- `.tabular` locks figures to one width for anything that has to line up in a
  column. `kbd`, `code`, `pre` and `samp` are Poppins with tabular figures;
  there is no monospace face.
- No italics in headings: Comfortaa has none, and a synthesised oblique looks
  broken.

### Symbols must be drawn, not typed

Poppins (latin subset) has **no arrows and no `⌘`**: `→ ↗ ↔ ⌘ ✓` are all
missing, so typing them either falls back to a system font (a third typeface) or
renders a tofu box. Use a `lucide-react` icon instead (`ArrowRight`,
`ChevronRight`, `Command`, `Check`). Characters that *are* safe and in use:
`− — · › » ± % ₹ • “ ” ’`. When in doubt, measure rather than guess: render the
character in `--font-sans` on a canvas and compare its width against a
private-use codepoint.

## Shape and depth

- Radii: cards `rounded-2xl` (1.25rem), the stage 1.75rem, sheets and hero
  panels `rounded-3xl`; buttons, chips, pills and nav items `rounded-full` or
  `rounded-xl`.
- Shadows: `shadow-soft` for resting cards, `shadow-lift` for hover and
  dialogs, `shadow-accent` for accent buttons. On glass both read the theme's
  `--glass-drop` values.
- Hover on a card: `-translate-y-0.5`, `shadow-lift` and an accent-tinted
  border (`<Card hover>` does this for you).

## The shell

Three zones on a desktop, all frosted, floating over the backdrop:

| Zone | Where | What |
| --- | --- | --- |
| **Rail** | `lg` and up, 76px | the logo, your avatar (account menu), shortcuts to the main pages, then search, notifications, appearance and settings |
| **Sidebar** | docked from `xl` (1280px), 256px | every page in its groups, with the revision count. Collapsible; the choice is kept per browser (`upsc-chronicle-sidebar`). Between `lg` and `xl` it opens as a flyout over the page |
| **Main stage** | `lg` and up | the top bar (the wide search field that opens the command palette, `⌘K` / `Ctrl K`; the days-to-exam chip; Log today) above the page, which sits in `.app-stage` |

Because the docked sidebar takes 256px from `xl` up, a page between 1280 and
1440px has less room than a tablet. Layouts that need it, such as the
dashboard's rows of three cards, wait for the `wide` breakpoint (1440px,
defined in `tailwind.config.ts`) and use two columns until then.

Below `lg` the layout changes rather than shrinks: a slim top bar (menu,
search, notifications, account), the page edge to edge on the backdrop, the
floating dock, and the full navigation in a drawer. Notifications and the account menu open from the rail on a
desktop and from the top bar on a phone, where they become bottom sheets; only
one instance of each is mounted (`useMatchMedia`).

### The dock

On every screen size a black capsule floats at the bottom centre: Home, and
**Log today**, the button that opens the radial command wheel, with Daily
Capture at its centre and Help & feedback in its bottom sector. Log today is
its words beside a small copy of the wheel, whose ring invites for a few
seconds on each page while nothing is logged today, then rests, and closes
with a check once today is logged. It's the same deep black in every theme,
with a hairline rim on Dark, and no glass. The page, the
floating cards and the corner dialogs keep clear of it through
`--bottom-nav-h`. The wheel's look, motion and accessibility are in
[radial-command-dock.md](radial-command-dock.md).

## Wallpapers (retired)

Earlier versions offered wallpapers behind the app, including a photo of your
own kept in the browser. Each theme now paints its own backdrop. A saved
choice is dropped (store v15 and `normalizeSnapshot`), and any photo still
stored on a device is deleted when an account loads
(`deleteRetiredWallpaperPhotos` in `lib/account/session.ts`).

## Loading states

DoOrDie has two loaders and no others (Project FLUID, `docs/fluid/`). Both are
plain CSS in `components/ui/loaders/loaders.css`, loaded by the root layout, so
they are in the server-rendered HTML and the first paint, moving before any
JavaScript has run. Both are adapted from Uiverse.io under the MIT License
(attribution at the top of `loaders.css`, full texts in `THIRD_PARTY_NOTICES.md`).

| Wait | Loader | Where it lives |
| --- | --- | --- |
| No workspace yet: cold start, account check, account loading, this device's records, the sleep gate, the Admin Center's first check, the demo opening, signing out | **Liquid Ripple**: five glass layers around the DoOrDie mark, the wordmark, MAKE EVERY DAY COUNT, and what's happening | `BootScreen` (`components/account/boot-screen.tsx`) |
| Page to page, before the next page commits | **Three-Body**, small (24px), in the top bar's free space | `RoutePending`, driven by `RouteTransition` (`components/layout/route-transition.tsx`) |
| A page standing in: its code or data on the way, or this device's records | Three-Body, 35px, in the content area, on phones too | `PageLoading` / `Loading` (`components/ui/loading.tsx`) |
| Part of a page: a list, a panel | Three-Body in the space the content will take | `LoadingState scope="section"`, `LoadingRows` (admin) |
| An action: saving, signing in, sending, refreshing | Three-Body, 16px, in the button, in the button's colours | `Button busy`, `ThreeBody size="inline"` |

**One wait, one loader.** A stand-in page renders `RouteProgressHold`, and the
top bar's loader gives way to the stand-in's own in the same frame. A save shows
its loader on the button that started it, not again in a status line. An admin
refresh shows it on the Refresh button, and the Admin Center's "Loading admin
data…" chip gives way to a section showing its own (`:has()` in `loaders.css`).

**Only when it's longer than a glance.** Page and section loaders appear after
120ms, the page-change loader after 120ms of a change, the sign-in page's session
check after 200ms; a quicker wait shows nothing. The delays are CSS animation
delays, so there is no timer to manage. A stand-in that follows the top bar's
loader shows at once (`html[data-route-pending]`). Nothing waits for an animation
to finish: every loader is gone the moment its work is.

**A measurable task keeps its measure.** Goal and syllabus bars, upload
percentages and Data Guardian's stages are real progress and stay as they are.
Three-Body is only for waits with no measure.

**The page-change loader is driven from the tap, not from the router.**
`app/loading.tsx` alone is not enough: Next only falls back to that boundary when
a segment suspends, and because the router prefetches the pages people open,
navigation normally resolves *inside* the transition, with the old page sitting
there. `RouteTransition` therefore starts on a capture-phase click, on `popstate`,
and on `beginRouteTransition()` for `router.push` callers (the command palette,
the journal's entry cards, walkthroughs). It ends when the address has changed
and nothing stands in for the page. It never gives up while the next page's data
or code is downloading or a new document is loading; it stops after five seconds
with nothing loading and the address unchanged (the tap led nowhere). It never
covers the page or takes a tap. Until FLUID its look was a 3px bar along the top;
the lifecycle is unchanged.

**A signed-in device opens without waiting for the auth server.** Confirming a
session means asking for a fresh access token whenever the last one has expired.
`RequireAccount` opens the account straight away from the session saved on this
device and the data already here, and the answer arrives in the background; sync
waits for it on its own. If the server says the session ended, the app leaves for
the sign-in screen with "your session ended". The start-up screen therefore only
covers loading the page and the account's data.

**One continuous start-up.** A cold start crosses several screens that each show
the ripple (the account check, the account, this device's records). Each new one
takes up the first one's timing (`useContinuousTimeline`) and its last message, so
the ripple never restarts and the words never blank.

**Themes, transparency, motion.** The ripple's glass, rims, shadows and lit mark
come from each theme's tokens; Three-Body is the theme's accent (white on Dark).
Reduce transparency and devices reporting under 4 GB of memory
(`data-graphics="lite"`, set before first paint) draw the ripple without blur.
Reduce motion stills both: the same five layers and mark, the same three
particles, with the words saying what's happening.

## Opening animations

A new page fades in over 0.12s, all of it at once: `.page-enter` in
`globals.css`, applied by `components/layout/page-transition.tsx`, which is keyed
on the pathname so each navigation replays it. Opacity only, on one layer, so it
costs the compositor a few frames and nothing else.

It used to rise into place and let the page's sections follow in a cascade, and
the last of them was fully on screen about 0.8s after the page itself was ready.
Measured on a phone-speed profile, the cascade alone took longer than building
the page, and every page change waited for it. Now a page change is done in about
0.2 to 0.4s on that profile, where it took 0.6 to 0.8s.

- **No exit animation, on purpose.** Waiting for the old page to leave before the
  new one arrives reads as latency.
- **No transform**, so `position: sticky` inside a page works from the first
  frame.
- `prefers-reduced-motion` turns it off, via the global block at the end of
  `globals.css`.

## Marking a day accomplished

`accomplished: ISODate[]` on the store, toggled by `toggleAccomplished(date)`,
which **returns true only on the transition into accomplished**. The celebration
listens to that return value rather than to state, so unmarking, re-rendering or
returning tomorrow never replays it.

The celebration itself (`components/celebrate/`) is a medal whose ring sweeps in
and then ticks, a confetti burst, the day's motivational line, and three facts
(streak, hours logged, days to exam). The confetti is a **single canvas**, not
DOM elements: one composited layer, colours read from the live theme, and it
stops itself once the pieces fall. Under `prefers-reduced-motion` it doesn't run
and the static medal carries the moment.

Lines live in `lib/motivation.ts`, chosen by day index rather than at random so
the same day always shows the same line, with streak milestones (3, 7, 14, 21,
30, 50, 75, 100, 150, 200, 365) taking over when they land.

## The exam countdown

The dashboard's greeting carries the days to the exam on a split-flap board
(`components/dashboard/exam-countdown.tsx`, styled by `.flap` in
`globals.css`): a tile per digit, lit from above and shaded below, with a hinge
across the middle and a pin at each end. There are always at least three tiles,
and leading zeros are dimmed, so the board keeps its shape as the number falls.
Inside each tile is a reel of 0 to 9 that rolls down to its digit when the
dashboard opens, hundreds first and units last, and rolls again when the day
changes; under `prefers-reduced-motion` it simply shows the number. The tiles
are the accent on Lavender and Light and charcoal on Dark, always with white
figures. It counts days only: hours and minutes would be noise months out.
Screen readers hear one sentence ("186 days to UPSC CSE 2027, on 24 May 2027"),
and the tooltip adds how much of the preparation time has passed.

## Show me how (Project Lumen)

Every feature with a lesson offers it from **Show me how**, beside the page's
title or in its workspace's header. A lesson can be watched (Show me),
practised on example records (Let me try) or followed on the real page
(Guide me). The architecture and the writing rules are in
[`lumen/README.md`](lumen/README.md). For the look:

- **One frame for every view.** On a larger screen a large panel with the page
  softly visible around it, behind a blurred scrim; on a phone a full-height
  sheet. The panel is nearly solid, so the page never shows through the text,
  and changing view (the introduction to Show me, Show me to Let me try) keeps
  the scrim in place, so the page never flashes through.
- **A stage and a rail.** The stage holds the replica form or the picture; the
  rail holds one headline, one sentence and the action that matters now. The
  rail sits beside the stage on a wide screen and below it on a phone.
- **The replica is drawn with the app's own form primitives** (`ui/form`) and
  tokens, so each theme dresses it as it dresses the real pages. The control in
  focus comes forward, lit by the accent (`.lumen-spot`); everything else steps
  back with opacity and saturation, never darkness.
- **Natural speed, and nothing closes by itself.** Small steps hold for a
  moment to read, and Continue fills while they do; pictures, the connected
  outcomes and the end wait for Continue. 0.75× and 1.5× are in the options
  menu. With Reduce motion every step waits and values are placed at once.
- **Practice says so the whole time**: "Practice mode — Nothing is saved to
  your account." sits in the header, on its own line on a phone.
- **No confetti.** Each lesson ends on its own picture arriving (a motif per
  feature, `player/motifs.tsx`): the path reaching its milestone, the target
  struck, the ring closing. Echo and Focus Mode add their line under it ("Tell.
  Review. Done.", "Choose. Focus. Accomplish.").
- **The Show me how mark** (`LumenGlyph`) is a lens whose three points of light
  come on one after another and resolve into a tick. It plays once when the
  button appears and once more on hover or focus, never on a loop; with Reduce
  motion it rests on the tick. Where it names learning rather than opening it
  (Settings, search) it sits still (`LumenMark`).
- **Guide me** is a soft ring around a real control and a note beside it. The
  ring lets every press through, and the note never covers the control.

## Text over media

A region sitting on a photo or another busy image gets the `.on-media` class.
It pins that subtree to a fixed light-on-dark palette (`--paper` white,
`--card` near-black, `--line` a soft grey), so every token-based utility
inside it resolves correctly in every theme without a single conditional. On
top of the image, stack cheap scrims rather than one flat overlay, and give
small text a `drop-shadow`. Measure the result rather than eyeballing it:
WCAG AA is 4.5:1, or 3:1 for text 24px and up.

## Data colour

- **Single series** (hours per month, weekday rhythm, sleep) → the accent.
  `BarChart` does this by default; pass `multicolor` only for genuinely
  categorical bars.
- **Categorical** (subject split) → `--bloom-1…6`, e.g. the donut.
- **Directional** (mock candles, correlations, accuracy) → `positive` /
  `danger` / `warning`; trend strokes use `--vivid-up` / `--vivid-down`.
- **Intensity** (heatmaps, the subject × error matrix, topic mastery) → the
  accent at rising strength, with the count's text colour chosen per step so
  it stays readable.
- **Fixed scales** (a 1–5 rating) → pass `domain` and `ticks` to `LineChart`,
  so the axis never shows a value the scale can't have.

## Performance rules that still apply

- **No `backdrop-filter` on anything that scrolls with the page.** Only the
  shell, sticky headers and overlays blur; cards and the buttons on them never
  do.
- **Nothing makes a ready page wait.** No entrance cascade, no minimum time for
  a loader, no player to download before a loader can show.
- **Make a date formatter once.** `toLocaleDateString(locale, options)` builds a
  new formatter on every call, which shows up in lists; use `dateFormat()` in
  `lib/utils.ts`, which keeps one per combination.
- **Don't transform-animate blurred layers on phones.** Animating a blur is
  continuous GPU work.
- `content-visibility: auto` on the cards below the fold was tried and removed:
  it bought nothing here and added a scroll-height quirk. Measure before keeping
  a trick like that.

## A Tailwind trap worth knowing

`bg-accent/12` compiles silently and emits **no CSS at all**: 12 isn't on
Tailwind's opacity scale, which moves in steps of 5. The element just loses its
background with no error anywhere.

This has bitten the codebase twice: once it stripped the scrims off the old hero
video, and once it left every `Badge` tone, the topic-mastery ramp, the form
focus ring and the celebration medal with no fill for several releases. So there
is now a guard:

```bash
npm run check:classes
```

It scans for off-scale opacity modifiers and exits non-zero. Use a multiple of 5,
or an arbitrary value (`bg-black/[0.12]`) when you really need something between.

A second trap: with no `@tailwind variants` directive, Tailwind appends every
variant utility (`hover:`, `focus:`, `sm:`, `lg:`, `placeholder:`) **after**
`globals.css`. That is why hover and focus colours beat the theme and glass
overrides, as intended, but it also means a rule meant to win over a variant
needs one step more weight: the sticky glass rule doubles its class, and the
placeholder rule adds `:is(input, textarea)`.

## Adding UI

Reach for the primitives in `src/components/ui` (`Card`, `Panel`,
`MetricCard`, `Button`, `IconButton`, `Badge`, `Segmented`, `Chip`,
`Progress`, `Modal`, `PageHeader`, `Stat`, `EmptyState`, `Avatar`) before
writing new class strings. When you do write them, compose from the tokens
(`bg-card`, `border-line`, `text-paper/55`, `bg-accent`) so every theme and
Reduce transparency keep working. The materials find surfaces by those
classes, plus a few hooks: `field` on any hand-styled input or select,
`glass-ghost` on an outline control with no fill, `.glass-overlay` on a custom
floating panel, and `glass-on-scrim` on a dialog that sits over a blurred
scrim. Check new screens in every theme, with Reduce transparency on, and at
phone, tablet and desktop widths.


## Application shell and entry controls

The desktop rail contains the Home shortcut, account, navigation toggle,
Add entry and utilities. The sidebar groups destinations. At smaller
widths the menu opens the sidebar and a single safe-area-aware Add entry
button stays available at the bottom of the screen.

Forms share the existing surface and status tokens. Text inputs, selects
and primary sheet controls have room for touch, and keyboard focus uses
the theme’s accent ring. Inline field errors use the same accessible
description as hints. Daily Capture uses a solid tab surface and compact
semantic groups. A selected tab and a written save status communicate
state independently of color. Shared dialogs contain focus and restore
it to the opener. The entry guide uses a short opacity and position
transition, with position and duration removed for reduced motion.

### Life Dashboard reporting

The Today group uses a single tinted container and neutral measured values.
Historical sleep uses a shared-range overnight timeline with clock markers,
recorded elapsed duration, and a separate target band. Time in bed and reported
sleep have distinct labels. The logging calendar is paired with the accessible
daily detail table. Colours reinforce labels and do not supply missing values.
