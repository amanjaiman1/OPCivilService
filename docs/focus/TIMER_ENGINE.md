# The timer engine

`src/lib/focus/engine.ts` is one pure, immutable engine for all four modes.
Every transition takes a session and a wall-clock time and returns a new
session, or throws `FocusError` for one it doesn't allow. Tests drive it
with explicit timestamps (`tests/focus-engine.test.ts`).

## How time is measured

A session is:

- `segments`: closed stretches `{ kind: focus | break, start, end, cycle }`
  in wall-clock milliseconds;
- `open`: the stretch counting now, with its `deadline`, the moment it ends
  by itself (a countdown's or cycle's end, a break's end, or a stopwatch's
  limit);
- `idleSince` and `pausedMs`: when the current stop began, and closed stops.

Focus = the sum of closed focus stretches + the open one up to
`min(now, deadline)`. Nothing is decremented, and how often anything runs
doesn't matter: ticking every second for an hour or looking once after
three hours gives the same 30 minutes for a 30-minute countdown. The
display's refresh rate never touches what is measured.

`advance(session, now)` handles every deadline that has passed, at the
moment it passed and in order (a Pomodoro cycle ending, its automatic
break starting, that break ending). A countdown that ran out while the
phone was locked ends exactly at its deadline with exactly its length.

Invariant: `focus + break + paused + unmeasured = elapsed`.

## Modes

| Mode | Plan | Ends by itself | Extend | Breaks |
| --- | --- | --- | --- | --- |
| Pomodoro | focus 5–120 min (25), short break 1–30 (5), long break 5–60 (15) after 2–8 cycles (4), 1–12 cycles or open (4) | each cycle, then waits | +1–60 min to the current cycle | automatic or not (default on); the next cycle always waits for the person |
| Deep Work | 15–240 min (presets 45, 60, 90, 120) | the block, then waits | yes | optional, any time |
| Countdown | 1–240 min | the countdown, then waits ("Time's up") | yes, also after it ran out | optional |
| Stopwatch | none | its limit, 4 hours of focus | no | optional |

Limits: one interval holds at most 8 hours with extensions; one session at
most 10 hours of focus. Validation is `checkPlan`; whole minutes only.

## Gaps, sleep and clock changes

`reconcile(session, now)` runs before anything reads a session (on load,
every tick, every command), against `seenAt`, the last moment it was seen
live:

| Situation | What happens |
| --- | --- |
| A throttled background tab, a locked phone, a short sleep | The wall clock measured it; deadlines that passed are handled at the deadline |
| The clock is more than 5 s behind `seenAt` (set back) | Interrupted at `seenAt`; nothing after counts; the person resumes or finishes |
| Not seen for over 12 hours | Interrupted at `seenAt` |
| A stopwatch not seen for over 30 minutes | Interrupted at `seenAt`; the person may keep the time away ("I was studying"), recorded as `confirmedMs`, or not |

A clock moved forward looks the same as time passing (sleep); see
KNOWN_LIMITATIONS.md. The app measures time, not attention: Focus time is
what the timer measured, and the UI says so.

## Transitions

| From | Allowed |
| --- | --- |
| running | pause, extend, break (not Pomodoro), finish, cancel, note a distraction |
| paused | resume, extend, break (not Pomodoro), finish, cancel |
| break_running | pause, skip (end the break), finish, cancel |
| break_paused | resume, skip, finish, cancel |
| awaiting_break | take the break, skip it (next interval), extend (reopens the interval), finish, cancel |
| awaiting_next_cycle | continue, finish, cancel |
| interrupted | carry on from now, finish with what was measured, keep the time (stopwatch, unattended) |
| completed, cancelled | nothing |

Anything else throws `invalid_transition`; the controller treats that as a
no-op, so a double press changes nothing. Every change bumps `rev`, so a
stale callback or another tab's older copy is recognised and refused.

Finishing while nothing counted (paused, waiting, interrupted) ends the
session where its last stretch ended; the wait after it isn't part of it.
