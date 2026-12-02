# Accessibility and themes

## Themes

All Focus surfaces use the theme tokens (`card`, `paper`, `line`, `accent`,
`accent-fg`, `shadow`) and the app's own dialog, buttons and fields, so
Lavender, Light, Dark and Crimson Liquid Glass each give their own look
with no theme-specific code. Checked in the browser in all four (the digits
never match their background) with screenshots:
`docs/focus/evidence/focus-running-{light,dark,lavender,crimson}-desktop.jpg`
and the wheel in each. The wheel itself keeps its black disc in every theme,
as before. With reduced transparency the timer's face is solid and the glow
behind it is off.

## Keyboard and screen readers

- The wheel: Right arrow from the centre reaches Focus; Left returns; Down
  reaches Help; reserved sectors take no focus. Enter opens it. Visible focus
  ring on the sector (checked as `:focus-visible`).
- The workspace is the app's `Modal`: focus moves in, Tab stays inside,
  Escape closes (minimizes a running session), focus returns to the opener.
- The timer is `role="timer"` with a label; it isn't a live region, so the
  seconds aren't read out. Transitions are announced once in a polite status
  region: "Focus interval done", "Break over", "Focus session paused: it
  needs you", "Focus session ended".
- Every control has a visible label or an accessible name; modes are a
  radio group ("Session mode"); extension presets are a labelled group.
- The minimized pill is a button named with what it shows ("Focus Mode:
  Focus, 17:44 left. Open the session.").

## Motion

The ring steps once a second with a 1 s linear transition; nothing else
moves on its own. With reduced motion, transitions are off (the app's
`MotionConfig` also follows the setting). Focus is fully usable with no
animation.

## Touch and layout

Touch targets are at least 44 px (chips grow to 44 px on coarse pointers).
Tested at 320×640, 390×844, 768×1024, 844×390 and 1440×900: no sideways
scroll in the workspace (asserted), the timer whole, Finish reachable, the
pill clear of the dock and on screen. On phones the workspace is a full
height sheet that respects the safe areas; the timer is sized by the
smaller of the width and the height, so it fits in landscape.

Forced colours: the ring and its track use system colours.
