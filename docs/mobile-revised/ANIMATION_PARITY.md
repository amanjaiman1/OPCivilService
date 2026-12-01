# Animation parity

This is the motion inventory of the approved web app at `d6489259`, with the native equivalent for each animation. Values are copied from source.

## How the web handles motion

- **Engines.** CSS keyframes and transitions, plus Framer Motion. Framer Motion appears in 26 files. There is no shared motion module; each component sets its own values.
- **Standard easing.** `cubic-bezier(0.22, 1, 0.36, 1)` (exported as `EASE_OUT` in `src/components/tour/kit.tsx:24`). Buttons, modals, tooltips, collapses, Capture section changes and theme switching all use it.
- **Reduced motion.**
  - `MotionConfig reducedMotion="user"` wraps the app (`src/components/layout/app-shell.tsx:174`), so Framer Motion drops transform animations and keeps opacity.
  - CSS sets every animation and transition to `0.01ms` under `prefers-reduced-motion: reduce` (`src/app/globals.css:2197-2205`).
  - The dock's lens preview and press scale run only with `prefers-reduced-motion: no-preference`.
- **Theme switching.** While `[data-appearance-switching]` is set, colours, borders, shadows, fills, strokes and backdrop filters transition over 0.4s with the standard easing (`globals.css:2188-2195`).

## Native mapping rules

| Web | Native (Reanimated 4) |
| --- | --- |
| Tween `{ duration: d, ease: [x1, y1, x2, y2] }` | `withTiming(v, { duration: d * 1000, easing: Easing.bezier(x1, y1, x2, y2) })` |
| CSS `ease-out` / `ease-in-out` / `linear` | `Easing.bezier(0, 0, 0.58, 1)` / `Easing.bezier(0.42, 0, 0.58, 1)` / `Easing.linear` |
| Spring `{ stiffness, damping, mass }` | `withSpring(v, { stiffness, damping, mass })`. Same physical model; mass defaults to 1 in both |
| Framer `AnimatePresence` enter/exit | Reanimated `entering` / `exiting` layout animations built from the same values |
| `@property` angle animated by keyframes (conic outlines) | Skia `SweepGradient` rotated by a shared value with `withRepeat(withTiming(360, { duration, easing: linear }), -1)` |
| `prefers-reduced-motion` | `AccessibilityInfo.isReduceMotionEnabled()` plus Reanimated `ReduceMotion.System`; transforms are skipped and opacity kept, as on the web |

The shared motion spec (`src/lib/design/motion.ts`, milestone 05B) will hold these values under component names, so web and native read the same numbers.

## Inventory

### Shell and navigation

| Motion | Web source | Values | Native plan |
| --- | --- | --- | --- |
| Phone drawer slide | `app-shell.tsx:236-250` | `x: -100% → 0`, spring `damping 32, stiffness 320`. Scrim `bg-scrim/50` with 2px backdrop blur, opacity 0 → 1 (Framer default tween) | Reanimated translateX spring with the same values; scrim fade with a blur view |
| Desktop sidebar dock/undock | `app-shell.tsx:198-214` | width `0 ↔ 16rem`, margin `0 ↔ 0.75rem`, opacity, 0.3s standard easing | Tablet only (05D) |
| Desktop flyout | `app-shell.tsx:219-235` | `opacity 0 → 1`, `x -12 → 0`, 0.22s; exit `x -8`; scrim 0.15s | Tablet only (05D) |
| Page enter | `globals.css:701-712` | opacity 0 → 1, 0.12s `ease-out` | Screen fade-in, 120 ms |
| Route progress bar | `globals.css:722-765` | 3px accent bar with `0 0 10px accent/0.55` glow. `scaleX 0.06 → 0.9` over 8s `cubic-bezier(0.08, 0.7, 0.2, 1)`, then `0.9 → 0.97` over 40s; on finish `scaleX(1)` in 0.16s and fade in 0.22s after 0.12s | Same bar driven by navigation state |
| Dock lens glide | `bottom-nav.module.css:268-275` | Phone: `translateX` in 200 ms, `cubic-bezier(0.2, 0.76, 0.24, 1)`. Desktop: 340 ms | `withTiming` with the same curve |
| Dock tap preview | `bottom-nav.tsx:16, 55-68` | On a phone, tapping Home or Help moves the lens there. After 260 ms it returns to the centre and Help opens. Skipped under reduced motion | Same state machine and timer |
| Dock press | `bottom-nav.module.css:281-284`, `capture-trigger.module.css:44-47` | Lens and the Log entry button scale to 0.94 while pressed, 180 ms `ease-out` | Pressable with a scale shared value |
| Dock outline sweep | `bottom-nav.module.css:112-136` | Conic-gradient ring, 2px, rotating 360° in 5s linear, infinite. Off under reduced motion | Skia sweep-gradient stroke rotated by a shared value |
| Help halo | `tailwind.config.ts` keyframe `help-halo` | `scale 1 → 1.85`, opacity `0.55 → 0` at 70% | Reanimated keyframe |

### Overlays and feedback

| Motion | Web source | Values | Native plan |
| --- | --- | --- | --- |
| Modal / sheet | `src/components/ui/modal.tsx:148-180` | Scrim opacity 0.15s. Panel `opacity 0 → 1`, `scale 0.98` (corner placement 0.94) `→ 1`, `y 16 → 0`, 0.2s standard easing | Same values |
| Account menu, notification centre, refresh panel | `account-menu.tsx:97-110`, `notifications/centre.tsx:199-213` | Scrim 0.15s; panel `opacity 0, y 10, scale 0.98 → 1`, 0.2s standard easing | Same values |
| Command palette | `command-palette.tsx:110-123` | Scrim 0.15s; panel `opacity 0, scale 0.97, y -8 → 1`, 0.18s standard easing | Same values |
| Toast | `src/components/ui/toast.tsx:97-100` | Enter `opacity 0, y 16, scale 0.97`, spring `stiffness 420, damping 32`. Exit `opacity 0, y 8, scale 0.98` in 0.16s | Same values |
| Tooltip | `src/components/ui/tooltip.tsx:161-164` | `opacity 0, scale 0.96, y ±3`, 0.16s; exit 0.1s | Long-press tooltip with the same values |
| Collapse / disclosure | `src/components/ui/misc.tsx:253-267` | `height 0 → auto`, opacity, 0.28s standard easing | Measured-height animation |
| Team notice banner | `platform/team-notices.tsx:39-42` | `opacity 0, y -6 → 0`, 0.22s | Same values |
| Sync safety banner | `account/sync-safety.tsx:292` | `opacity 0, y -12 → 0` | Same values |
| Loading dots | `globals.css:771-794` | Three dots: `opacity 0.25 → 1`, `scale 0.75 → 1` at 40%, 1s `ease-in-out`, infinite | Reanimated repeat, staggered as on the web |
| Boot ring | `globals.css:1551-1570` | Ring spinning 1.4s linear, infinite | Same, on the native splash-to-app hand-off |
| Shimmer skeleton | `tailwind.config.ts` keyframe `shimmer` | `background-position -200% → 200%` | Gradient translate loop |
| Buttons | `globals.css:1580` | `transition: all 0.2s` standard easing | Pressed and disabled states animate over 200 ms |
| Progress sheen | `globals.css:2229-2245` | Sheen sweep 1.5s standard easing, 0.45s delay, once | Same, on progress bars |
| Pulse ring | `tailwind.config.ts` keyframe `pulse-ring` | `box-shadow 0 0 0 0 accent/0.35 → 0 0 0 8px accent/0` | Animated `boxShadow` spread |

### Daily Capture and forms

| Motion | Web source | Values | Native plan |
| --- | --- | --- | --- |
| Section switch | `capture-workspace.tsx:730-732` | Panel `opacity 0, y 6 → 0`, 0.2s standard easing | Same values |
| Goal update panel | `capture/goals-tab.tsx:297-305` | `height 0 → auto`, opacity, 0.22s standard easing | The card's height eases with a layout transition (0.22 s, standard easing) while the panel fades in and out |
| Habit tab item | `capture/habit-tab.tsx:176` | 0.3s transition | Same values |
| Habit check mark | `habits/habit-ui.tsx:296-298` | SVG `pathLength 0 → 1`, 0.3s standard easing | `react-native-svg` stroke-dashoffset animation |
| Edit outline (entry being edited) | `ui/entry-edit-outline.module.css` | 1.5px accent/0.7 border with soft inset glow. Where masks exist: conic ring (`accent` 0.28 → 0.58 → 0.98 → 0.42 → 0.28) rotating in 1.3s linear, infinite | Skia sweep-gradient stroke |
| Feeling slider emoji | `journal/feeling-sliders.module.css:167-173` | `opacity 0.45, scale 0.78 → 1`, 220 ms `ease-out` | Same values |
| Day accomplished | `celebrate/accomplished-modal.tsx:18-44` | Badge `scale 0.6 → 1` spring `stiffness 240, damping 16`, delay 0.05s. Check path drawn in 0.9s standard easing, delay 0.15s | Same values |
| Journal day view card | `journal/[date]/day-view.tsx:318-320` | `opacity 0, y 10 → 0`, 0.4s standard easing | Same values |

### Home

| Motion | Web source | Values | Native plan |
| --- | --- | --- | --- |
| Countdown flap | `globals.css:838-910` (`.flap-reel`, `flap-roll`) | Reel transform 0.9s `cubic-bezier(0.16, 1, 0.3, 1)`; first roll 1.5s with the same curve; off under reduced motion | Same values |
| Ambient bloom drift | `tailwind.config.ts` keyframes `bloom-float`, `bloom-float-2` | Slow translate and scale loops | Same values on the backdrop layer |
| Fade-in, scale-in | `tailwind.config.ts` keyframes `fade-in`, `scale-in` | `opacity 0, translateY 10 → 0`; `opacity 0, scale 0.96 → 1` | Same values |

### Tour and entry guides

The feature tour uses about 20 CSS keyframes (`globals.css:939-1360`: `tour-sweep`, `tour-autoplay`, `tour-spin`, `tour-breathe`, `tour-shine`, `tour-pop`, `tour-blink`, `tour-bell`, `tour-float`, `tour-ping`, `tour-comet`, `tour-travel`, `tour-new`, and others). It also has more than 100 Framer Motion calls in `feature-tour.tsx`, `kit.tsx` and `demos.tsx`, for example chapter slides with spring `stiffness 260, damping 28` and exits in 0.24–0.3s with `cubic-bezier(0.4, 0, 1, 1)`. This inventory will be detailed when the tour is migrated (05E). The enhanced walkthroughs of PR #85 were closed without merging, so the current tour is the approved one.

## Status

| Area | Inventoried | Native implemented | Recorded and compared |
| --- | --- | --- | --- |
| Shell and navigation | Yes | Partly: the drawer's spring, the dock's glide, preview, press and outline sweep | No |
| Overlays and feedback | Yes | Partly: sheets and their scrim, prompts, toasts, the boot ring | No |
| Daily Capture and forms | Yes | Yes: section switch, goal panel, habit tile, edit outline, feeling sliders, ring and bar fills | No |
| Home | Yes | Yes: the flap board, the bars, rings and charts | No |
| Tour | Partly | No | No |

Motion can only be compared from screen recordings on a simulator, emulator or device. None of those can run in this sandbox; see `DEVICE_VERIFICATION.md`.
