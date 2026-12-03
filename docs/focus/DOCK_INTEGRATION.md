# Dock integration

| Position | Action |
| --- | --- |
| Centre | Daily Capture (unchanged) |
| Right | **Focus Mode** (new) |
| Bottom | Help & feedback (unchanged) |
| Left | **Echo** (Phase 05; the interactive demo only, see `docs/echo/WORKSPACE_UX.md`) |
| Top | Reserved |

## In the registry

`src/lib/radial-actions.ts`:

```ts
export const FOCUS_ACTION = { id: "focus", label: "Focus", ariaLabel: "Focus Mode", icon: Timer, feature: "focus" };
WHEEL_LAYOUT.right = FOCUS_ACTION;
```

`RadialActionBinding` gained `indicator?: "on" | "paused" | null` (a session
dot, never a count). `placeActions` passes it through. The binding is in
`use-radial-actions.ts`: `available` from the Focus provider (rollout,
account mode, the `focus` feature), `run` opens the workspace, `prepare`
warms the runtime and workspace when the pointer or focus reaches the Plus,
`ariaLabel` says when a session is going.

No new wheel: the existing `RadialActionWheel` draws the sector like any
other (its quarter-ring button, hit area clipped to the quarter, hover and
focus lighting, 2 px lift, no tilt, the same open and close motion). The
dot is `.indicator` in `radial-action-wheel.module.css`, at the icon's upper
right; Help's unread badge is at its icon's upper left, so they never meet.

## Behaviour

- Selecting Focus: the Plus takes focus, the wheel closes, the workspace
  opens over the current page (the page isn't changed or reloaded).
- A session already going (here or in another tab of the account) opens as
  it is. The only way to start one is the workspace's Start button.
- Closing or minimizing the workspace returns focus to whatever opened it
  (the Plus, or the minimized pill).
- Opening is refused while a walkthrough or another dialog is open, like
  Daily Capture.
- The wheel's own rules are unchanged: Escape, a tap outside, Home, Alt+N,
  Ctrl+K, a route change, an account change, a dialog opening all close it;
  rapid presses leave one wheel; the reserved sectors take no focus or press.

## The minimized session

`FocusMinimized` (`focus-minimized.tsx`) is a small black pill in the dock's
row, just right of the dock capsule: the ring of the current interval, the
time left (or focused, for a stopwatch) and a word (Focus, Paused, Break,
Time's up, Ready, Needs you). Below 520 px wide it becomes a 44 px round
button with the minutes inside the ring. It never covers the dock, stays
above the home indicator (it uses the dock's own safe-area offset) and is
hidden while the workspace or the wheel's scrim is over it. Since the dock
gained Personal note (3 December 2026) the capsule sits further right, and
below 360 px wide it is 40 px round, so it still fits beside the dock at 320 px.

## Verified

`tests/radial-wheel.test.ts` (registry, placement, dot, keys) and the
browser suites `test:e2e:dock` (18 scenarios, updated for two reserved
sectors) and `test:e2e:focus` (the sector's whole quarter presses it, Right
arrow reaches it, Enter opens it, the wheel closes, the session dot, the
pill clear of the dock at 320, 390, 768 and 1440 px and landscape).
