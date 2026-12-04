# The dock and its radial command wheel

The dock at the bottom of every screen is a black capsule with three controls:
**Home**, **the Crown** in the middle, and **Personal note**, which opens the
Personal Diary (see [Personal note](#personal-note-3-december-2026)). Beside
the capsule, on its left, a small black bead, the **quick-actions button**,
opens the radial command wheel.

Since Project ONE (see [below](#project-one-add-entry-and-quick-actions-4-december-2026)),
the Crown opens **Your day** (Daily Capture) in one press. It is a dark glass
orb rising out of the dock over a glass nameplate that says what the press
finds: **Add entry**, **Update today** or **Continue entry**.

The wheel is one circle: a central button, **Add entry**, that opens Your
day, and four sectors between the arms of an X. The top sector opens **My
day** (the Daily Journal's own pages), the right sector opens **Focus Mode**,
the left sector opens **Echo** and the bottom sector opens Help & feedback.
Where Daily Capture is offered, Echo opens Your day with Echo in front.

## Project ONE: Add entry and quick actions (4 December 2026)

The Crown used to say **Log today** and open the command wheel, so the one
button a beginner was sure about did something else first. It now opens
**Your day** (Daily Capture, see [`daily-capture.md`](daily-capture.md)) in one
press, and the wheel has a button of its own beside the dock.

| The dock on a phone | An unfinished entry waiting | The wheel open on a phone |
| --- | --- | --- |
| ![The quick-actions bead, Home, the Crown saying Add entry, Personal note](project-one/evidence/a-dock-add-entry-390.png) | ![The Crown saying Continue entry](project-one/evidence/d-dock-continue-entry-390.png) | ![The wheel: Add entry at the centre, My day, Echo, Focus and Help; the Crown below says Update today](project-one/evidence/i-wheel-390.jpg) |

**What the Crown says.** Its words say what the press will find:

| Words | When | The press opens |
| --- | --- | --- |
| **Add entry** | Nothing in today's journal yet (and while the account loads) | Your day on today |
| **Update today** | Today's journal has an entry | Your day on today, with that entry to add to |
| **Continue entry** | An unfinished entry is kept in this tab | Your day on that entry's day, the draft restored |

"Update today" only says that today's journal has an entry, never that the
day is complete. The invitation (the comet, the pen, the ripple) still plays
while today is empty, and not while a draft waits. Saving the day closes the
ring as before, and halfway through the reflection the words become Update
today. The words change during that animation only when they differ.

**Its names.** The Crown is `aria-haspopup="dialog"` with
`aria-keyshortcuts="Alt+N"` (testid `dock-add-entry`). Its accessible name
starts with the words on it (WCAG 2.5.3):

- "Add entry. Nothing recorded in today's journal yet"
- "Update today. Today's journal has an entry; open your day to add to it"
- "Continue entry. Your unfinished entry for Tuesday 1 December is kept on
  this device" ("for today" when the draft is today's)

The names come from `entryButtonName` in `lib/dock-today.ts`. The day is
formatted with the browser's own `toLocaleDateString`, so the dock carries no
date library on any page.

**The quick-actions button** is a bead of the dock's black glass, on the
capsule's left, centred on the dock's line (testid `quick-actions-plus`,
`aria-haspopup="menu"`, named "Quick actions", "Close quick actions" while
open). Its glyph is the wheel drawn small: four facets round a lit core, which
turn into a × while the wheel is open. Help's unread count sits at its upper
right while the wheel is closed, and its name says it too. It is the size of
Focus's minimized capsule on the other side, so the dock reads as balanced.
Its own hit area is a gap away from Home's.

**The wheel** keeps its geometry, motion, keys and Liquid Glass. What changed:

- The centre says **Add entry** in words under a plus, so it no longer
  depends on a tooltip. The centre grew from 26% to 30% of the wheel to fit
  the words (75 px on a phone, 87 px on a computer), and the groove with it.
  Each sector keeps 60 units of ring.
- The top sector, reserved until now, holds **My day** (the NotebookText
  icon, named "My day — Daily Journal"). It opens `/journal`, the Daily
  Journal's browsing pages, with the usual route transition. On `/journal`
  itself it only closes the wheel.
- **Echo** opens Your day with Echo in front wherever the account has Daily
  Capture, so what Echo saves and what the student types meet in one place.
  Without Daily Capture it opens Echo's own workspace, as before.
- The wheel rises out of the quick-actions button and falls back into it.
  Focus goes back to that button when the wheel closes, and when what it
  opened closes.

An account without Daily Capture keeps the plain Plus in the capsule, which
opens the wheel, and no bead.

**Sizes.** The nameplate is fixed in width and sized for its longest words,
"Continue entry", so it never changes size between states.

| | Phone (below 1024 px) | Below 360 px | Computer (1024 px and up) |
| --- | ---: | ---: | ---: |
| Dock | 230 × 50 px: Home 54, the Crown 122, Personal note 54 | 204 × 50 px: 44, 116, 44 | 248 × 58 px: 62, 124, 62 |
| Nameplate | 110 × 21 px | 104 × 21 px | 112 × 24 px |
| Words | 11 px | 10.5 px | 12 px |
| Quick-actions button | 44 px, 8 px from the capsule | 40 px, 6 px away | 48 px, 12 px away |

The parts are set in `globals.css` (`--crown-plate-w`, `--crown-label`,
`--quick-button`) and the slots in `bottom-nav.module.css` (`--crown-w`). The
fallback dock width Focus's capsule reads before the dock has measured itself
is 14.375rem on a phone. At 320 px the bead, the dock and Focus's minimized
capsule all fit without touching:

![The dock at 320 px with the quick-actions button and Focus's minimized capsule](project-one/evidence/j-dock-focus-320.png)

Discover's demonstration of The Next Chapter (#86 to #111) still draws the
dock as that release shipped it: the Crown saying Log today and the wheel's
centre "Log entry" with the pen (`LEGACY_LABELS` and `NEXT_CHAPTER_WHEEL`).
Published Discover content is unchanged.

## The Crown (Diamond Crystal, 3 December 2026)

*Project ONE (above) changed what the Crown says and opens, and widened its
nameplate. What follows is the Crown as Diamond Crystal shipped it. Its orb,
glass, motion and ring are the same today.*

The dock's central control was a small wheel with the words "Log today"
beside it, in a horizontal pill. It is now **the Crown**: one button made of
two drawn parts, stacked on the dock's centre line.

- **The orb**, a medallion of dark glass that rises out of the capsule: half
  of it above the dock's top edge, half in it. It is lit from the upper left
  (a polished rim, a window of light reflected near the top, a brighter edge
  where the glass curves away, a faint glow low on the right) and carries the
  same small wheel as before: the pen inside a ring of four arcs cut by the
  wheel's X. It is about the size of the wheel's own central button, and the
  wheel rises out of its centre and falls back into it.
- **The nameplate**, a thin rectangle of cut glass inside the capsule that
  covers the orb's lower edge. It is clear in the middle and lit on its edges:
  bright along the top, dimmer down the sides, a fainter catch along the
  bottom, light gathering at its short ends and a glint at its top-left
  corner. Its words say what pressing the Crown does.

| | Before | After |
| --- | --- | --- |
| Computer, today logged | ![The dock before: the small wheel beside the words Log today](dock/evidence/diamond-crystal/before/dock-logged-1440.png) | ![The Crown: the orb over the nameplate saying Logged](dock/evidence/diamond-crystal/after/dock-logged-1440.png) |
| Phone, nothing logged yet | ![The dock before on a phone](dock/evidence/diamond-crystal/before/dock-waiting-390.png) | ![The Crown on a phone, the dot parked on the ring](dock/evidence/diamond-crystal/after/dock-waiting-390.png) |

| | Phone (below 1024 px) | Computer (1024 px and up) |
| --- | ---: | ---: |
| Dock | 220 × 50 px: Home 54, the Crown 112, Personal note 54 (192 × 50 below 360 px) | 248 × 58 px: 62, 124, 62 |
| Orb | 56 px, rising 27 px above the capsule | 64 px, rising 30 px |
| Nameplate | 84 × 21 px (80 below 360 px), corners 6 px, 5 px above the capsule's bottom edge, covering 5 px of the orb | 94 × 24 px, corners 7 px, 6 px up, covering 6 px |
| Words | 11 px, weight 600 | 12 px |

The dock is narrower than before (246 and 278 px): the words no longer sit
beside the wheel. The parts are set once in `globals.css` (`--crown-orb`,
`--crown-plate-w`, `--crown-plate-h`, `--crown-plate-gap`, `--crown-overlap`),
and how far the orb rises follows from them (`--crown-rise`).

**What it says.** Nothing logged today: **Log today**, the ring faint and a
dot parked on it (and the invitation on arriving at a page, as before).
Today logged: **Logged**, the ring lit and a check on the orb's right edge.
The wheel open: **Close**, and the pen turns into a ×. While the account is
still loading it says Log today with nothing parked on the ring and nothing
moving. The three words share one place on the plate, so it never changes
size, and the word going fades before the word coming appears. An account
without Daily Capture keeps the plain Plus.

**Saving today's entry**, once the form has closed: the ring closes arc by
arc, the check settles, a reflection crosses the nameplate once, and halfway
across it the words become Logged (about 1.4 s), then nothing moves. Loading
a day that's already logged, switching accounts or changing pages never
plays it.

| The ring closing (0.5 s) | The check settled (1.0 s) | Logged (1.3 s) |
| --- | --- | --- |
| ![Two arcs lit, the plate still says Log today](dock/evidence/diamond-crystal/after/seq-logged-0499ms.png) | ![The ring closed, the check on the orb](dock/evidence/diamond-crystal/after/seq-logged-1004ms.png) | ![The plate says Logged](dock/evidence/diamond-crystal/after/seq-logged-1309ms.png) |

**Under the pointer** the Crown lifts 1.5 px, a narrow reflection crosses the
plate once (0.56 s), its top edge brightens and the orb's shadow deepens.
**Pressed**, the orb and the plate give together (scale 0.96, about the middle
of the object). **Keyboard focus** draws a white ring round the orb, set off
by a dark gap and a dark hairline, and one round the plate. Nothing moves at
rest.

**The wheel** opens a gap above the orb, not above the capsule, and is
measured from the orb's centre (where it rests in the dock, so the pointer's
lift doesn't move it), not from the button's box, which also holds the plate.
In every layout tested it comes to rest within 0.5 px of the orb's centre.
On a short screen held sideways it shrinks to leave room for the orb: 205 px
at 568 × 320 (232 px before).

**Keeping clear.** With the Crown, `--bottom-nav-h` includes the orb's rise,
so the page's padding, toasts, the install prompt and the floating cards keep
clear of the orb too. The dock publishes its own width (`--quick-actions-w`),
and Focus's minimized capsule sits beside whatever dock the account has,
instead of assuming the widest one.

The evidence, the measurements and what couldn't be checked are in
[`dock/DIAMOND_CRYSTAL_REPORT.md`](dock/DIAMOND_CRYSTAL_REPORT.md).

## Personal note (3 December 2026)

The third button, **Personal note** (accessible name and tooltip "Personal
note"), opens the **Personal Diary** (`/diary`). It sits right of **Log
today**, which moved to the middle so the wheel now rises from the dock's
centre. Accounts without the `diary` feature don't get the button, and the
dock lays out whatever controls remain.

Its icon, drawn for the dock, is a **sticky note**: three lines written on it,
the last one short, and its bottom corner turned. It reads as "something
noted down" and doesn't repeat the pen inside Log today.

Home and Personal note are now animated, as Log today is. Each has a story,
told in CSS on transform, opacity and stroke offsets only:

| | Arriving at its page | Under the pointer or keyboard focus | Pressed |
| --- | --- | --- | --- |
| **Home** (now with a chimney) | settles on its feet, the doorway lights up and stays lit while you're home, two puffs of smoke rise: over by 1.75 s | hops, one puff | the disc and the face give |
| **Personal note** | swings from its top edge and settles straight (it hangs a little askew elsewhere), and its lines write themselves in one after another: over by 1.2 s | sways | the disc and the face give |

- The current page's dot pops in under the button, for Home and Personal note alike.
- An arrival plays once each time its page opens, after any dialog over the page has gone. It never replays by itself, and it stops well inside WCAG 2.2.2's five seconds.
- With reduced motion nothing moves. The doorway's light and the note's straight hang still show where you are.
- With forced colours the drawing uses system colours, and the smoke and the light go.
- The dock was 246 × 50 px on a phone (220 × 50 below 360 px wide) and 278 × 58 px from 1024 px; since the Crown it's 220 × 50 and 248 × 58 (see above). Focus's minimized capsule sits beside it. On phones up to 519 px it's the round button with the minutes, so it stays clear of the dock and on screen down to 320 px.

| Away from both pages | At Home | At the diary |
| --- | --- | --- |
| ![The dock with Home, Log today and Personal note](dock/evidence/personal-note/dock-elsewhere-desktop.png) | ![Home current: the doorway lit, a dot under it](dock/evidence/personal-note/dock-at-home-desktop.png) | ![Personal note current: hanging straight, a dot under it](dock/evidence/personal-note/dock-at-diary-desktop.png) |

| Home arriving | Personal note arriving |
| --- | --- |
| ![Home settles](dock/evidence/personal-note/home-arrival-0150ms.png) ![The doorway lights](dock/evidence/personal-note/home-arrival-0550ms.png) ![Smoke rises](dock/evidence/personal-note/home-arrival-1100ms.png) | ![The note swings](dock/evidence/personal-note/note-arrival-0200ms.png) ![It settles](dock/evidence/personal-note/note-arrival-0650ms.png) ![Its lines write themselves in](dock/evidence/personal-note/note-arrival-0900ms.png) |

More in `dock/evidence/personal-note/`: phones at 390 and 320 px, all four themes, Focus's capsule beside the dock, and `arrivals.webm` (both arrivals and both hovers, recorded by Playwright). They're captured by `scripts/dock/personal-note-evidence.mjs`, in the interactive demo of a local build.

## Echo in the left sector (Phase 05)

*Since Project ONE, choosing Echo opens Your day with Echo in front wherever
the account has Daily Capture, and Echo's own workspace otherwise. Which
accounts are offered Echo is unchanged. See
[`echo/WORKSPACE_UX.md`](echo/WORKSPACE_UX.md#inside-your-day-project-one).*

The left sector holds **Echo** (accessible name "Echo — Voice data entry",
the AudioLines icon), defined as `ECHO_ACTION` in `lib/radial-actions.ts`
(feature `echo`) and bound in `use-radial-actions.ts` to the Echo provider
(`components/echo/echo-provider.tsx`). Nothing else in the wheel changed.

- Choosing it closes the wheel and opens Echo's workspace. It never starts
  the microphone or a download; closing returns focus to the dock's button.
- It has no dot or count: Echo never records in the background.
- Left from the centre reaches it; Right goes back.
- It is offered in the interactive demo only, in builds where
  `NEXT_PUBLIC_ECHO_MODE` resolves to `demo` (not production by default).
  Elsewhere, and for every signed-in account, the left sector is empty.

| Hovered | Keyboard focus | A signed-in account |
| --- | --- | --- |
| ![Echo in the left sector](echo/evidence/phase05/wheel-echo-hover-desktop.png) | ![Echo reached with the Left arrow](echo/evidence/phase05/wheel-echo-keyboard-desktop.png) | ![No Echo for an account](echo/evidence/phase05/account-wheel-no-echo.png) |

See `docs/echo/WORKSPACE_UX.md`.

## Focus Mode in the right sector (2 December 2026)

The right sector holds **Focus** (accessible name "Focus Mode", the Timer
icon). It's defined once in `lib/radial-actions.ts` (`FOCUS_ACTION`, needing
the `focus` feature) and bound in `use-radial-actions.ts` to the Focus
provider (`components/focus/focus-provider.tsx`), the same way Daily Capture
and Help are bound. The wheel's geometry, motion, Liquid Glass, hit areas and
the other sectors are unchanged: the sector is a button the size of its
quarter, lit on hover and focus, lifted 2 px, with no tilt.

| The wheel with Focus | A session going | Keyboard focus |
| --- | --- | --- |
| ![Focus in the right sector, hovered](focus/evidence/wheel-focus-hover-desktop.png) | ![The Focus sector with its session dot](focus/evidence/wheel-focus-active-desktop.png) | ![Focus reached with the Right arrow](focus/evidence/wheel-focus-keyboard-desktop.png) |

- Choosing Focus closes the wheel (focus goes to the dock's button first) and
  opens the Focus workspace. A session that is going opens as it is; nothing
  starts a session but the workspace's Start button.
- Closing the workspace only minimizes a running session; focus goes back to
  the dock's button.
- While a session is going, the sector shows a small still dot at its icon's
  upper right (hollow when paused). It is never a count, so Help's unread
  badge (at Help's icon's upper left, and on the Plus while closed) stays the
  only number. The sector's name says it too: "Focus Mode: a session is
  running".
- The arrow keys reach it as they point: Right from the centre, Left back,
  Down to Help. The left sector, where Echo isn't offered, stays drawing
  only: no element, no focus. (The top sector was empty too until Project
  ONE gave it My day.)
- Where Focus isn't offered (a production build until it's switched on, a
  signed-in account on a Vercel Preview, an account without the `focus`
  feature) the right sector is empty, as it was before.

See `docs/focus/DOCK_INTEGRATION.md`.

## Log today (2 December 2026)

*The Crown (3 December 2026, above) replaced this face. What follows is the
horizontal version it replaced; its states, invitation and ring are the same.*

The dock's second button was a bare **+**. New students couldn't tell it was
where they record their day. It is now **Log today**: the words, beside a
small copy of the wheel it opens (the same raised centre, now with a pen, in
a ring of four arcs cut by the same X).

| Before | After |
| --- | --- |
| ![The dock with Home and a plus](dock/evidence/closed-desktop-lavender.png) | ![The dock with Home and Log today](dock/evidence/today-closed-desktop.png) |
| | ![Log today on a phone](dock/evidence/today-closed-mobile.png) |

It tells the student how today stands:

- **Nothing logged today.** On arriving at a page, a comet of light sweeps
  the ring twice, the pen writes its line, and a ripple goes out. Then it
  stops, with a dot of light parked on the ring at twelve o'clock: today is
  still open. It plays once per page: it starts 0.45 s after the page
  appears and is over 4.05 s after it appeared, inside the five seconds WCAG
  2.2.2 (Pause, Stop, Hide) allows for movement nobody asked for. It waits while a dialog covers
  the dock, and opening the wheel ends it.
- **Today logged** (a journal entry for today, as Home's "Today" card counts
  it): the ring is lit and a check sits on it. When today's entry is saved
  while a page is open, here or on another device, the ring closes once: after
  the form has gone, each arc draws in turn, clockwise from twelve o'clock, and
  the check settles (about 1.1 s). Loading the account never plays it. After
  that nothing moves, on any page, until tomorrow.
- **The wheel open:** the small centre shows a ×, and the words say **Close**.

The wheel's central button now carries the same pen, so the wheel visibly
rises out of the button that was pressed. Everything else about the wheel is
unchanged. An account without Daily Capture keeps the plain Plus, since its
wheel holds only Help.

![The invitation on arriving at a page, frame by frame](dock/evidence/today-invite-desktop.png)
![The ring closing after today's entry is saved](dock/evidence/today-closing-desktop.png)
![The wheel open over Log today on a phone](dock/evidence/today-open-mobile.png)
![Log today in Lavender, Light, Dark and Crimson Liquid Glass](dock/evidence/today-themes-desktop.png)

The first two images are frames every 0.23 s and 0.1 s. The ring closing
starts behind Daily Capture (0.00 s), which closes on saving; the first arc
draws at 0.44 s.

The rest of this document comes from when the wheel was built, and calls the
dock's button "the Plus". It means the button that opens the wheel: since
Project ONE, the quick-actions button beside the dock. Its keys, focus and the
wheel's motion are the same as they were.

## The wheel (1 December 2026)

| Before | After |
| --- | --- |
| ![The old dock: Home, Log entry under a glass lens, and Help](dock/evidence/before-desktop-lavender-dock.png) | ![The new dock: Home and Plus on a black capsule](dock/evidence/closed-desktop-lavender.png) |
| ![The old dock on a phone](dock/evidence/before-mobile-lavender-dock.png) | ![The wheel open above the dock on a phone](dock/evidence/open-mobile-lavender.png) |

## Using it

*Updated for Project ONE.*

- **The Crown** (Add entry, Update today or Continue entry) opens Your day.
  **Alt+N** does the same from anywhere.
- **The quick-actions button** beside the dock opens the wheel. Pressed
  again, it closes it. While the wheel is open its glyph shows a ×. (For an
  account without Daily Capture, the plain Plus in the capsule does this.)
- **The centre** ("Add entry") opens Your day at today's date.
- **The top sector** ("My day") opens the Daily Journal's pages.
- **The right sector** ("Focus") opens Focus Mode, or the session that is going.
- **The left sector** ("Echo") opens Your day with Echo in front, or Echo's
  own workspace for an account without Daily Capture.
- **The bottom sector** ("Help") opens the Help & feedback panel.
- The wheel also closes on **Escape**, a **tap outside it** (which presses
  nothing underneath), **Home**, choosing an action, moving to **another
  page**, a **dialog or walkthrough** opening, a **shortcut** such as Alt+N
  or Ctrl+K, and the **account changing** or signing out.
- **Unread answers** from the team show as a count at the upper right of the
  quick-actions button (on the plain Plus, beside it) while the wheel is
  closed, and on Help once it's open. It's the same count as
  before (`useHelpFeedback().unseen`), and opening Help shows the answers
  and marks them read, as it always did.

## How it looks

| | Phone (below 1024 px) | Computer (1024 px and up) |
| --- | ---: | ---: |
| Dock | 230 × 50 px (204 × 50 below 360 px; 176 × 50 without Personal note; 78 px slots with the plain Plus) | 248 × 58 px (186 × 58 without Personal note; 90 px slots with the plain Plus) |
| Quick-actions button, beside it | 44 px (40 px below 360 px) | 48 px |
| The Crown's orb | 56 px, rising 27 px | 64 px, rising 30 px |
| Wheel | 250 px | 290 px |
| Central button | 75 px (30% of the wheel; 26% before Project ONE) | 87 px |
| Opening | about 400 ms | about 500 ms |

- **The dock** is deep black (`#050505`) with a soft shadow, in every theme.
  On Dark, where the page is black too, a hairline rim keeps it apart. Home
  is a filled house with a small dot under it on Home itself. **The Crown**
  is a dark glass orb rising out of the dock, with the white pen in a ring of
  four white arcs whose gaps sit where the wheel's X does, over a glass
  nameplate with its words (see [The Crown](#the-crown-diamond-crystal-3-december-2026)).
  A fine white border outlines Home's and Personal note's discs. The plain
  Plus (accounts without Daily Capture) turns an eighth of a turn into a ×.
- **The wheel** is a black and charcoal disc with an extremely soft
  gradient, a fine metal rim lit from above, an engraved X between the
  sectors, and a groove round a raised central button with a white pen. The
  bottom sector carries the Help icon, its label and the unread count.
  Hovering the centre lifts it a little. Hovering Help lights its sector from
  where the icon sits and lifts the icon and label. A sector whose action
  isn't offered to the account is drawn empty and doesn't react.
- **Behind it**, a light shade, deepest round the wheel, catches a tap
  outside it.
- **It fits any screen.** The wheel is centred over the dock, which is
  centred on the screen whether the sidebar is open or not. On a short or
  narrow screen (a phone on its side, say) the wheel shrinks to fit: every
  part is a share of its size.

The brief's two reference images (a hand-drawn sketch of the wheel and a
black capsule dock) were not available while this was built, so the design
follows the brief's written description of them. Worth a side-by-side look
against the originals.

## Motion

Everything moves on transform and opacity, with Framer Motion springs driven
outside React, so nothing re-renders while it moves. Log today's own motion
(the invitation and the ring closing, above) is CSS keyframes on transform,
opacity and stroke offsets; React only sets the state it starts from.

1. **Press (0–100 ms):** the Plus presses in and starts turning into a ×.
2. **Emergence (100–250 ms):** the wheel rises out of the Plus at about the
   Plus's size, fading in and unwinding a slight turn.
3. **Expansion (250–400 ms):** it reaches full size as the rim lights, the
   X's arms draw out from the centre and the central button settles.
4. **Settling (400–500 ms):** the icon and label arrive.

The rise is a spring with a damping ratio of 0.85 on a computer and 0.87 on a
phone: under 1% overshoot, so it settles without a bounce. The times are
targets, not waits. Everything starts on the press, and the wheel can be used
while it's still arriving. Closing reverses it, quicker (about 250 ms): the
icon and label go, the arms draw back, and the wheel falls into the Plus on an
over-damped spring. Pressing again mid-way simply turns it round. There is
only ever one wheel, kept mounted after its first opening and hidden once it
has closed. With **reduced motion** it is a 140 ms fade with no size, turn or
travel, and Log today is drawn still in each state: the dot already parked,
or the ring lit with its check.

![The opening, frame by frame, on a computer](dock/evidence/film-desktop-open.png)
![The closing on a computer](dock/evidence/film-desktop-close.png)

The frames are what the browser painted, recorded with a DevTools screencast
and picked by time after the press (`scripts/dock-shots.mjs`).

## Accessibility

*Updated for Project ONE.*

- The Crown is a button that opens a dialog (`aria-haspopup="dialog"`,
  `aria-keyshortcuts="Alt+N"`). Its name starts with the words on it (WCAG
  2.5.3) and says what the press finds (see
  [Project ONE](#project-one-add-entry-and-quick-actions-4-december-2026)):
  "Update today" only says today's journal has an entry, not that every
  target was met. The orb and the nameplate are drawn inside the one button:
  neither is a control of its own.
- The quick-actions button is the menu button (`aria-haspopup="menu"`,
  `aria-expanded`, `aria-controls`), named "Quick actions". When an answer is
  waiting it adds, for example, "Help & feedback: the team answered a
  message". Open, it's "Close quick actions". The plain Plus has the same
  names.
- The wheel is a menu named "Quick actions". "Add entry" (with
  `aria-keyshortcuts="Alt+N"`), "My day — Daily Journal", "Focus Mode",
  "Echo — Voice data entry" and "Help & feedback" are its items, each only
  where the account has it. An empty sector is drawing only: no element, no
  focus, nothing for a screen reader.
- Opening moves focus to the centre. The arrow keys move the way they point:
  from the centre, Up is My day, Right is Focus, Down is Help and Left is
  Echo, and the opposite arrow comes back. An arrow towards an empty sector
  moves on to the next action instead, so no key is dead. Home and End go to
  the first and last action. Enter or Space activates. Escape closes and
  returns focus to the quick-actions button. Tab closes and carries on from
  it.
- Focus is never lost. It goes back to the quick-actions button before the
  wheel goes inert, and Your day or Help, opened from the wheel, return it
  there when they close. Your day opened from the Crown returns focus to the
  Crown.
- Focus rings are drawn in each control's own shape: a white circle round the
  centre, a white outline of the sector. With forced colours they become
  system-coloured outlines.
- Touch targets: the centre is 60–75 px and Help is a quarter of the ring.
  Hover effects only apply to devices with a mouse or trackpad.

## How it's built

| Part | File |
| --- | --- |
| The faces of Home and Personal note: their drawing and their arrivals | `src/components/layout/dock-glyphs.tsx`, `dock-glyphs.module.css` |
| The dock: Home, the Crown, Personal note, the quick-actions button, opening and closing the wheel, every rule for closing, when the invitation plays and the ring closes, which draft the Crown continues | `src/components/layout/bottom-nav.tsx` |
| The Crown's face: the orb with the pen and the ring, the nameplate and its words | `src/components/layout/dock-today.tsx` |
| Its look and its keyframes | `src/components/layout/dock-today.module.css` |
| The quick-actions button's face (four facets and a core, the ×, the count) and its look | `src/components/layout/dock-quick.tsx`, `dock-quick.module.css` |
| The Crown's words and names (`entryLabel`, `entryButtonName`), the quick-actions name, which controls the dock has (`dockLayout`), the ring's geometry, the timings, when the ring closes (pure) | `src/lib/dock-today.ts` |
| The Crown's sizes (`--crown-*`), the quick-actions button's (`--quick-button`), how far the orb rises, and what keeps clear of it (`--bottom-nav-h`, `--dock-rise`) | `src/app/globals.css` |
| The dock's look, and the wheel's sizes (`--wheel-d`, `--wheel-gap`) | `src/components/layout/bottom-nav.module.css` |
| The wheel: its face (SVG), its sectors and centre (buttons), its motion and keys | `src/components/layout/radial-action-wheel.tsx` |
| The wheel's look | `src/components/layout/radial-action-wheel.module.css` |
| What each position holds: the action registry (pure) | `src/lib/radial-actions.ts` |
| The actions bound to Daily Capture, My day, Focus, Echo and Help & feedback | `src/components/layout/use-radial-actions.ts` |
| Geometry, the arrow-key map, where counts show, the choreography (pure) | `src/lib/radial-wheel.ts` |
| `subscribeOverlays`: lets the wheel give way to any dialog | `src/components/ui/modal.tsx` |

**Not a dialog.** The wheel doesn't join the overlay stack, so
`hasOpenOverlay()` stays false while it's open and nothing waits for it.
Daily Capture, Alt+N, Ctrl+K and the walkthroughs open as they did, and the
wheel gives way: it closes when a dialog joins the stack
(`subscribeOverlays`), when a walkthrough opens, or when a shortcut is
pressed while focus is in it. Daily Capture keeps its lazy loading: pointing
at the Crown starts its download, and pointing at the quick-actions button
prepares every action the wheel holds.

**The sectors are buttons, not drawings.** The wheel's face is one SVG. Each
active sector is a real `<button>` the size of the box round its quarter of
the ring, clipped to that quarter (`sectorLayout`). Only that ground presses
it. The middle of its box, where automation and some assistive tools press,
is on its own ground, not on the central button.

**Layering.** The dock sits at `z-30`, as before. While the wheel is open or
closing, the dock, the wheel and the shade rise to `z-45`: over floating
cards such as the demo guide, and still under every dialog (`z-50`).

**What was removed.** The dock's sliding Liquid Glass lens, its pointer and
tap tracking, the timers behind it, the turning rim highlight, the per-theme
dock colours, the third (Help) button, and the old capture trigger with its
stylesheet (`CaptureTrigger`, `capture-trigger.module.css`). Liquid Glass
elsewhere in the app is untouched. (The Emerald Liquid Glass theme, whose glass
rules used to skip the dock through `[data-quick-actions]`, was retired with the
other extra themes in the same release: the app keeps Lavender, Light and Dark.)

## Adding an action

Since Project ONE every position holds an action, so a new one replaces one
(or the wheel needs more sectors, which its geometry doesn't have yet).

1. Define it in `src/lib/radial-actions.ts` (id, label, accessible name,
   icon, the feature it needs, any shortcut) and give it a position in
   `WHEEL_LAYOUT`.
2. Bind it in `use-radial-actions.ts`: when it's available, what it runs,
   and any count it has waiting.

The geometry, focus order, arrow keys, unread placement and motion take any
position as it comes. A position whose action is unavailable for an account
is drawn empty, like a reserved one.

## Verification

| Check | Result |
| --- | --- |
| `tests/radial-wheel.test.ts` | 16 tests: the wheel rising from the centre of what was pressed (`wheelOrigin`); the four equal sectors and the X, each sector's hit area inside its own quarter, the registry (Add entry at the centre, My day at the top, Focus right, Echo left, Help at the bottom), only available actions becoming controls, My day's, Echo's and Focus's sectors and keys, Focus's dot, the arrow keys, where counts show, and the springs (overshoot, settling time, closing without a bounce) |
| `tests/dock-today.test.ts` | 16 tests: the Crown's words (Add entry, Update today, Continue entry) and names, never claiming the day is complete; the quick-actions button's name; The Next Chapter's words kept for its demonstration only; the dock's layouts for every mix of features; the Crown opening Your day and the quick-actions button opening the wheel; the orb's and the plate's geometry at every size (read from `globals.css`); everything keeping clear of the orb; the quick-actions button outside the capsule with its own hit area; the bead, the dock and Focus's capsule fitting at 320 px; today's three states, the ring's arcs, the comet's mask, the invitation ending inside five seconds; the ring closing only when today is logged while the page is open; the wheel's centre saying Add entry under a plus |
| `npm run test:e2e:dock` | 24 browser scenarios against the local mock Supabase, signed in: the three-button dock with the quick-actions button beside it; the Crown opening Your day in one press with focus back on it; the quick-actions button opening and closing the wheel; rapid presses; Add entry, My day, Focus and Help in their places and Echo's empty left; the keyboard (Up to My day, Down to Help, Tab out); a tap outside; Home and another page; Personal note; the arrivals; Add entry and My day from the wheel; Alt+N; Ctrl+K; Help & feedback; reduced motion; the unread count moving from the button to Help; every screen from 320 px; the invitation, and drawn still with reduced motion; an unfinished entry making the Crown say Continue entry and bringing it back; finishing the day closing the ring and saying Update today; a logged day loading as Update today with no celebration; sign-out in another tab |
| `npm run test:e2e:project-one` | 15 scenarios (A to O), including the wheel (I) and the dock with Focus's capsule at 320 px (J): see [`project-one/README.md`](project-one/README.md) |
| `npm run test:e2e:theme` | The dock and the wheel compute the same under Crimson Liquid Glass as under Lavender. The Crown's animations are read at their end in both, so the comparison doesn't depend on when it's taken |
| `npm run test:e2e` (and `--phase-02`) | Your day opened from the wheel, with focus back on the quick-actions button |
| `npm run test:e2e:admin -- --help-only` | Help & feedback on the wheel for signed-in students only, a message reaching the Feedback Center, and the team's answer on the quick-actions button, then on Help |

The evidence in `docs/dock/evidence/` is captured by `scripts/dock-shots.mjs`
against the mock:

- `closed-*` and `open-*`: the dock and the wheel in the three themes
  (Lavender, Light and Dark), on a phone (390 px) and a computer (1440 px).
- `page-open-*`: the wheel at 320, 375, 390, 430, 768, 1024, 1440 and
  1920 px. `page-closed-*` shows the dock at rest.
- `hover-center-desktop`, `hover-help-desktop`, `hover-reserved-desktop` and
  `focus-help-desktop`.
- `unread-closed-*` and `unread-open-*`.
- `capture-from-wheel-*` and `help-from-wheel-*`.
- `film-*`: the opening and closing, frame by frame.
- `before-*`: the dock before this change.
- `today-*`: Log today. `today-closed-*` at rest with nothing logged,
  `today-invite-desktop` and `today-closing-desktop` frame by frame,
  `today-done-desktop`, `today-reduced-desktop`, `today-open-mobile` and
  `today-themes-desktop`. These were taken with the browser tests' build
  against the mock (`next start`), not by `scripts/dock-shots.mjs`.

The Crown's evidence is in `docs/dock/evidence/diamond-crystal/`: `before/`
and `after/` close-ups at 320–1920 px, the four themes, the states, the
layouts, the device settings, frame-by-frame sequences and six recordings,
captured by `scripts/dock/diamond-crystal-evidence.mjs`; and
`perf-before.json` / `perf-after.json` from `scripts/dock/diamond-crystal-perf.mjs`.

## Known limitations

- The Crown's layouts for accounts with fewer features were checked by hiding
  controls in the browser: today every account has every feature, so no real
  account has them (see the report).

- The Crown says Update today when there's a journal entry for today, as
  Home's "Today" card counts it. A day with only Life, Goals or Habits
  recorded still says Add entry and shows the invitation.
- Continue entry knows only this tab's drafts (Daily Capture keeps them in
  the tab's session storage). A draft left in another tab or on another
  device isn't announced here.
- The invitation plays on every page visited while today is empty: about
  four seconds each time, then still. Nothing switches it off apart from
  reduced motion, a waiting draft and logging the day.
- A few calls to action elsewhere still say "Log today's study" (Study
  Coach's suggestion, a walkthrough's last step). They open Your day as the
  Crown does; their words weren't changed.
- The reference images weren't available, as noted above.
- Search (Ctrl+K) isn't on the overlay stack, so the wheel closes on the
  shortcut key rather than through `subscribeOverlays`. While the wheel is
  open, the shade covers search's button, so there's no other way to open it.
- While the wheel is open, the shade takes the page's scrolling as well as
  its taps.
- Help & feedback is for signed-in accounts only, so the demo's wheel has no
  bottom sector.
- Visual checks ran in headless Chromium. Safari, Firefox and real phones
  haven't been looked at.
