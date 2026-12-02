# Echo and Focus Mode, side by side (Phase 05)

Echo (left sector) and Focus (right sector) are independent.

## What Echo never does

- Never reads or writes `profile.focus`, timer state or Focus's device keys.
- Never writes `journal[].focusCredits`. No registered field or action writer names them (unit-tested by source).
- Never starts, pauses, stops or credits a Focus session.

## What Echo reads, and why

`focusOverlap()` reads `journal[].focusCredits` from the journal Echo already reads. When a proposal would add study time to the same day and subject that Focus credited, the card says: "Focus Mode already added 6 min of this subject to this day. If you're describing the same study, untick this so it isn't counted twice." The person decides.

## What the shell does

The app shell passes Focus's busy state into `EchoProvider` as `focusActive`. With a session running, the workspace shows "A Focus session is going. Echo leaves it alone…". Popup Studio and the review invitation wait while either workspace is open.

## Tested in the browser

- A running Focus session, minimized: Echo opens, shows the note, saves a revision, closes. The session is still running in its pill and reopens as the same session.
- After crediting a Focus session to the journal, Echo's study proposal for the same subject shows the overlap note.
- The Focus e2e suite (15 scenarios) still passes with Echo in the shell.
