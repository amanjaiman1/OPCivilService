# Known limitations

## Timekeeping

- **A clock moved forward looks like time passing.** The app can't tell it
  from sleep on every device, so a countdown running at the time ends at its
  deadline. A clock moved back is caught.
- **Time measured is not attention.** The timer measures elapsed time
  between start and finish, minus pauses and breaks; it can't know whether
  the person studied throughout, and doesn't claim to.
- A stopwatch left unseen for over 30 minutes asks the person; under 30
  minutes, a locked phone's stopwatch simply keeps counting.

## Devices

- **Active sessions aren't shared across devices.** Each device runs its own;
  two can run at once. Preventing that needs a server-side owner (a table
  and SQL), not part of this phase. Overlapping sessions are flagged at
  credit time and need a tick.
- In a background tab the chime and notification can be up to a minute late
  (browsers throttle timers); a sleeping or closed browser plays nothing.
  The session still ends on time.
- Notifications need the person's permission and a browser that supports
  them; iOS needs the app installed to the home screen. No service worker
  was added for Focus.
- Offline: Focus works in an already loaded app (start, pause, finish,
  credit on the device; it syncs later). Opening the website with no
  connection is the app's existing behaviour, unchanged.

## Data

- **History grows the profile.** About 740 bytes per finished session (about
  1.6 MB a year at 6 sessions a day), synced with the profile. Nothing is
  pruned automatically; the person can delete history items. Years of heavy
  use would be better in a table of its own (a schema change, later).
- A credit is at most once per merged history, not a server-enforced
  exactly-once (see CONCURRENCY_AND_IDEMPOTENCY.md).
- When two devices edit the same journal day offline, the merge keeps both
  devices' Focus credits, but a hand edit on the other device can still be
  overwritten; that clash is reported as before.
- A Focus credit made on a new journal day leaves the day's ratings (mood,
  energy, focus) at the journal's defaults until the person edits the day.
- Restoring an older backup can make a credited session creditable again
  (its minutes went with the restore); only the device that credited it
  remembers and asks first.

## Testing

- Firefox and WebKit couldn't run in this sandbox; phone layouts were tested
  by emulation, not on devices. Sound and system notifications aren't
  covered by automated tests.
- Full disaster recovery through the separate Data Guardian repository
  wasn't exercised; the in-app backup round trip and restore-from-file were.

## Rollout

- Production: off until `NEXT_PUBLIC_FOCUS_MODE=on` is set and the app is
  rebuilt.
- Vercel Preview: Focus is in the demo only (and builds without accounts),
  because a preview may use the production database. To try it with a real
  sign-in on a preview, the preview needs its own database, then
  `NEXT_PUBLIC_FOCUS_MODE=on` for Preview.
- Any value other than `on`, `demo` or `off` is off, with a build warning
  (Phase 06; before that, a mistyped value turned Focus on everywhere).
