# Phase 05 integration guide

Phase 05 brings the Echo workspace to the wheel's left sector. What Focus
leaves for it:

## The wheel

- Define `ECHO_ACTION` in `lib/radial-actions.ts`, put it at `left` (reserved
  for it), bind it in `use-radial-actions.ts`. Nothing else in the wheel
  changes; `placeActions`, the keys and the motion take it as they took
  Focus. If Echo needs a "going" state, use the binding's `indicator`, never
  `unread`, so Help's count stays the only number.
- Update `tests/radial-wheel.test.ts` and `tests/e2e/dock.e2e.mjs` where they
  expect the left to be reserved (they say so).

## Echo and Focus

They stay independent: neither imports the other. If Echo should record
session-related things later (say, "I studied Polity for 45 minutes" while
a session runs), it should go through the journal as Echo already does, and
Focus's credit guard still applies: a journal day can't take the same
session twice because the marker is in the journal (`focusCredits`). Echo
must not write `profile.focus` or `focusCredits`; they're registered as
`system` in Echo's registry audit (`lib/echo/registry/audit.ts`), which Echo
never writes.

Don't make opening Focus load Echo, or the other way round: both load their
heavy parts only when opened (`focus-runtime.tsx`, `focus-workspace.tsx`).

## Overlays

Both workspaces use the app's `Modal`, so they stack and give way to each
other like every dialog (Escape closes the top one; the wheel closes when a
dialog opens). While a Focus session is going, Popup Studio's campaigns
wait (`FocusBusy`); Echo can use the same signal if it shouldn't interrupt
a session.

## Rollout

Focus's switch is `NEXT_PUBLIC_FOCUS_MODE` (resolved in `next.config.mjs`:
off in production, demo-only on a Vercel Preview, on elsewhere). Echo's
switches are its own (`ECHO_CONFIG`); keep them separate so either can ship
without the other.

## Done in Phase 05

- `ECHO_ACTION` is at `left`, bound in `use-radial-actions.ts` (`wheel-echo`). It has no `indicator`: Echo never records in the background. The radial and dock tests were updated.
- Echo and Focus import nothing of each other. The app shell passes Focus's busy state into `EchoProvider` as `focusActive`, which Echo only displays. Echo reads `journal[].focusCredits` to warn about counting the same study twice, and writes neither `focusCredits` nor `profile.focus` (unit-tested by source).
- Popup Studio and the review invitation also wait while Echo's workspace is open (`EchoBusy`).
- Echo's rollout is its own switch, `NEXT_PUBLIC_ECHO_MODE` (`demo` or `off`), resolved by `resolveEchoMode()` in `scripts/echo-runtime.mjs`.
- Tested side by side in `tests/e2e/echo.e2e.mjs`; the Focus suite still passes (15/15). See `docs/echo/FOCUS_COEXISTENCE.md`.
