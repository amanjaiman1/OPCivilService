# Navigation and shell parity

This is the specification for the native shell, taken from the web at `d6489259`. Phones follow the web layout below 1024 px. Tablets follow the desktop layout and are covered in 05D. Material values per theme are in `DESIGN_SPECIFICATION.md`.

## 1. Shell composition on a phone (`src/components/layout/app-shell.tsx`)

From back to front:

1. **Backdrop.** `app-backdrop`, fixed, full screen. It paints each theme's layered canvas once (blooms and aura; see the design specification).
2. **Top bar.** Floating, `px-3 pt-3`.
3. **Stage.** Scrolls; content `px-4 pt-3`, max width 1480 px. Bottom padding is `dock height + 1.5rem`, so content clears the dock.
   - Order inside the stage: the demo bar (demo only), the team banner, then the page.
   - Each page is wrapped in `PageTransition`, a 120 ms fade, and `FeatureGate`.
4. **Quick actions dock.** Fixed, bottom centre.
5. **Overlays, opened on demand:**
   - drawer
   - command palette (search)
   - appearance
   - notification centre
   - account menu
   - Help & Feedback sheet
   - review invitation
   - feature tour
   - entry guide
   - Daily Capture

On native, the shell is one custom layout in Expo Router. There is no tab navigator; the five-tab bar of PR #77 is not reproduced. Pages sit in a stack under the shell; the top bar, dock and overlays are siblings of the stack.

## 2. Top bar (`src/components/layout/topbar.tsx`)

- **Surface.** `chrome-glass`, height 56 px (`h-14`), radius 20 px (`1.25rem`), horizontal padding 8 px, gap 6 px.
- **Items on a phone, left to right:**
  1. "Open menu" icon button (`Menu`, 20 px).
  2. Signed-out local mode only: the logo (24 px) and the `DoOrDie` wordmark. The wordmark is Comfortaa bold, 0.95rem, tracking −0.03em, and shows from 400 px wide.
  3. Flexible space.
  4. The entry guide button, on pages that have a guide (`entryGuideForPath`).
  5. "Search" icon button (`Search`, 20 px). It opens the command palette.
  6. The tour button, icon variant (a compass).
  7. The notification centre bell, with its unread badge.
  8. The account menu (avatar).
- **Hidden on phones.** The days-left chip shows from `md` (768 px) up, so it is part of the tablet layout.

## 3. Drawer (`src/components/layout/sidebar.tsx`, variant `drawer`)

- **Panel.** `drawer-surface`, width 280 px (`17.5rem`), full height, from the left edge.
  - Motion: spring `stiffness 320, damping 32`.
  - Scrim: `scrim / 0.5` with a 2 px backdrop blur. Tapping it closes the drawer.
  - On native, the Android back button also closes it.
- **Brand row.** Padding `20px 20px 12px`.
  - Logo tile: 40 px, radius 16 px, `border-line`, `bg-card`, `shadow-soft`, with the 24 px logo inside.
  - Wordmark `DoOrDie`: Comfortaa bold, 1.05rem, tracking −0.03em.
  - Tagline "Prep, documented": 0.7rem, `paper / 0.55`.
- **Search field.** Opens the command palette.
  - Layout: radius 12 px, `border-line`, `paper / 0.03` fill, padding `10px 14px`.
  - Content: a 16 px search icon and "Search pages…" in `text-sm`, `paper / 0.6`.
  - The keyboard hint is hidden below 640 px.
- **Groups.** 20 px apart.
  - Label: 0.72rem medium, `paper / 0.55`.
  - Items: 2 px apart. The scroll area fades at the bottom (`mask-fade-b`).
- **Item.** Radius 12 px, padding `0.55rem 12px`, text 0.84rem, 12 px gap, label truncates.
  - Inactive: medium weight, `paper / 0.7`. Icon 16.8 px at stroke 1.85, `paper / 0.55`.
  - Active: semibold, `--nav-active` fill, `--nav-active-fg` text. Shadow `inset 0 0 0 1px var(--nav-active-ring), 0 8px 18px -14px rgb(var(--shadow) / 0.55)`. Icon in `accent` at stroke 2.1.
  - Badge, on Revision only: the number of revisions due today or earlier.
    - Shape: a 20 px accent pill, 0.62rem semibold `accent-fg`, capped at "99+".
    - Screen-reader text: " due".
- **Footer.** Top border, 12 px padding.
  - Countdown panel (`inset-panel`): a calendar icon and "N days to <exam>". Under it, a 4 px progress bar labelled "How much of your preparation time has passed".
  - Profile row: avatar, name and "Profile and exam", linking to `/settings#profile`.
  - "Appearance" icon button (`Palette`, 16 px).
- **Routes.** The drawer keeps Home in "Home and planning". The desktop sidebars drop it, because Home is on the rail.

## 4. Navigation hierarchy (`src/lib/nav.ts`)

| Section | Pages, in order (route, Lucide icon) |
| --- | --- |
| Essentials | Roadmap (`/roadmap`, Route) · Short Term Goals (`/goals`, Target) · My Habits (`/habits`, ListChecks) · My Health (`/wellbeing`, HeartPulse) · Daily Journal (`/journal`, NotebookPen) |
| Practice and current affairs | Mock Analytics (`/mocks`, BarChart3) · Mistake Tracker (`/mistakes`, TriangleAlert) · Current Affairs (`/current-affairs`, Newspaper) |
| Home and planning | Home (`/dashboard`, LayoutDashboard) · Study Coach (`/coach`, Sparkles) |
| Study tools | Revision (`/revision`, Repeat) · Subject Progress (`/subjects`, Layers) · Library (`/books`, BookOpen) · Knowledge Graph (`/knowledge-graph`, Network) |
| Habits and personal | Personal Diary (`/diary`, BookLock) |
| Analytics and reviews | Study Heatmap (`/heatmap`, Flame) · Performance Review (`/performance-review`, CalendarCheck) |
| Account | Settings (`/settings`, Settings) |

Rules the native app must keep:

- **Active page.** A link is active when the path equals its route or starts with `route + "/"` (`isActivePath`, `nav.ts:148`).
- **Visibility.** Each group shows only what the account may open; empty groups are removed (`useVisibleNavGroups`, `components/features/feature-access.tsx:45`). Pages outside the account's features show a plain note instead of the page (`FeatureGate`). Today every account has every feature, but the check has to stay.
- **Labels.** Page titles and the search list come from the same table (`appPageTitle`, `searchableNavItems`).
- **Native sharing.** The table will become portable metadata, with icons named by string and mapped to `lucide-react` on the web and `lucide-react-native` on native. A contract test keeps both maps complete. This is a 05B task, and the web's rendered output must not change.

## 5. Quick actions dock (`src/components/layout/bottom-nav.tsx`, `bottom-nav.module.css`, `capture/capture-trigger.module.css`)

Three actions: **Home**, **Log entry (+)** and **Help & Feedback**.

### Geometry on a phone (below 1024 px)

- **Wrap.** Fixed, horizontally centred.
  - Height: `--quick-actions-height` = 80 px.
  - Bottom offset: `max(8px, safe-area-inset-bottom)`.
- **Dock pill.** A pill-shaped grid with columns `1fr auto 1fr` and a 56 px row. Width `min(252px, 100% - 32px)`.
  - Without Daily Capture, a two-column compact pill: width `min(176px, 100% - 32px)`, no lens.
- **Home and Help.** 22 px icons at stroke 2.25; at least 44 px tall.
  - Home uses Lucide `House`, filled with `currentColor`; its first path is stroked with `--dock-edge`.
  - Help uses `MessageCircleQuestion`.
  - Help badge: the unseen count, capped at "9+".
    - Shape: 16 px pill, 10 px bold.
    - Position: top −6.4 px, left 14.4 px.
- **Log entry.** 96 px wide (`--dock-center-width`, at most 45vw) and 80 px tall, so it extends 12 px above and below the 56 px pill.
  - Content: a 26 px plus icon over the label "Log entry" (12 px, weight 600), with a 4.8 px gap.
  - The plus carries a 5 px glow in `--dock-lens-glint`.
- **Lens.** An 80 px circle centred on Log entry, sitting under the buttons (z-index 1).
  - Material: 1 px `--dock-lens-rim` border, `--dock-lens-base` fill, backdrop `blur(12px) saturate(1.3)`.
  - Shadow: `inset 0 0 13px var(--dock-lens-glint), 0 7px 18px var(--dock-shadow)`.
  - Highlights (`::before`): two radial glints, top and bottom, and a vertical core gradient.
  - With reduced transparency: `--dock-lens-solid` fill and no blur.
- **Outline.** A 2 px ring drawn with a conic gradient and a mask, sweeping 360° every 5s.
  - Track and peak colours: `--dock-outline-track`, `--dock-outline-glow`, `--dock-outline-peak`.
  - Without mask support it is a plain 1 px border.
  - It does not move under reduced motion.

### Desktop (1024 px and wider; native tablets in 05D)

- Height 90 px; bottom offset `max(16px, safe-area-inset-bottom)`.
- Pill 295.2 px wide with a 63 px row; centre column 111.6 px.
- Icons 23.4 px, plus 28.8 px, label 13 px.
- The lens glides in 340 ms.

### Colours

- **Light and Lavender.** Dock variables are derived with `color-mix()` from `--card`, `--accent` and `--paper` (`bottom-nav.module.css:15-39`). The design specification lists them precomputed for each theme.
- **Dark.** Dark sets no dock variables, so it uses the fallbacks written in the rules:
  - pill `#0b0b0c`, shadow `rgb(0 0 0 / 0.28)`, edge `rgb(255 255 255 / 0.11)`
  - icons `#a7a7ad`, active `#fff`
  - outline track `rgb(255 255 255 / 0.2)`, glow `rgb(208 222 236 / 0.65)`, peak `#fff`
  - lens rim `rgb(235 247 255 / 0.62)`, lens base `rgb(24 25 28 / 0.3)`, lens core `rgb(0 0 0 / 0.72)`, lens solid `#161619`
  - lens text `#fff`

### Behaviour

- The lens rests at the centre, behind Log entry.
- **Phone tap.** Tapping Home or Help sets `data-lens-side` to that side.
  - The lens glides 200 ms with `cubic-bezier(0.2, 0.76, 0.24, 1)` to `±(100% + 96px) / 4`.
  - After 260 ms it returns to the centre. Help's sheet opens at that moment; Home navigates straight away.
  - With reduced motion there is no preview, and the action happens at once.
- **Desktop mouse.** Hovering previews the side; leaving resets it.
- **Press.** Pressing Log entry scales the lens and the button to 0.94 (180 ms `ease-out`, phones only, motion allowed).
- **Colour states.** The side holding the lens uses `--dock-lens-text`. Home is `--dock-active` when on `/dashboard`.
- **Visibility.**
  - The dock shows if any of Home, Daily Capture or Help is available.
  - Each button follows its own feature check: `dashboard` for Home, Capture availability for Log entry, the Help & Feedback provider for Help.
- **Native extras.** The dock stays usable while pages scroll. It hides behind the keyboard and under modal sheets, as on the web.

## 6. Native plan

| Part | Native approach |
| --- | --- |
| Shell layout | One Expo Router layout: backdrop, top bar, a `Stack` for pages, the dock, then overlay hosts |
| Top bar | Glass material primitive (blur view + resolved tint, rim and shadow), Lucide icons |
| Drawer | Custom animated panel (Reanimated spring 320/32), glass scrim, Android back closes. No swipe to close, because the web has none |
| Dock | Pressables in a pill. Shadows and gradients use `boxShadow` and `backgroundImage` strings |
| Lens | Blur view in a clipped circle, plus gradient layers; glide driven by a shared value with the web curve. On iOS 26+, `expo-glass-effect` will be compared against the web look, and used only if it matches |
| Outline sweep | Skia sweep gradient on a rounded-rectangle stroke, rotated by a shared value |
| Active state and visibility | Shared `isActivePath` and the feature checks; no native rules of its own |

## 7. Status

| Item | Specified | Native implemented | Visually verified (iOS / Android) |
| --- | --- | --- | --- |
| Shell composition | Yes | Phone layout, in `src/shell/AppShell.tsx` and `app/(app)/_layout.tsx`, on the shared store; the bell counts with the web's rules. The overlays its buttons open are not built | No / No |
| Top bar | Yes | Phone layout. The days-left chip (768 px and wider) is not built | No / No |
| Drawer | Yes | Yes: spring, scrim, highlight, Revision's count, countdown, profile, Android back | No / No |
| Navigation hierarchy | Yes | Yes, from the shared `nav-spec` | No / No |
| Dock and lens | Yes | Yes: glide, 260 ms tap preview, press scale, outline sweep, plus glow. Hiding behind the keyboard and under sheets is not built | No / No |
| Tablet rail and sidebar | Partly | No | No / No |

"Implemented" means built and covered by component tests. Nothing here has been seen on an iOS or Android device yet; browser previews don't count.
