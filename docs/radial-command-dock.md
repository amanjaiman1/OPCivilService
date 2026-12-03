# The dock and its radial command wheel

The dock at the bottom of every screen is a black capsule with three controls:
**Home**, **Log today** in the middle, and **Personal note**, which opens the
Personal Diary (see [Personal note](#personal-note-3-december-2026)). Log today
is the button that opens the radial command wheel
above it. The wheel is one circle: a central button that opens Daily Capture,
and four sectors between the arms of an X. The right sector opens **Focus
Mode**, the left sector opens **Echo** (Phase 05, the interactive demo
only) and the bottom sector opens Help & feedback. The top is reserved for
later and stays empty.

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
- The dock is 246 × 50 px on a phone (220 × 50 below 360 px wide) and 278 × 58 px from 1024 px. Focus's minimized capsule moved right with it. On phones up to 519 px it's the round button with the minutes, so it stays clear of the dock and on screen down to 320 px.

| Away from both pages | At Home | At the diary |
| --- | --- | --- |
| ![The dock with Home, Log today and Personal note](dock/evidence/personal-note/dock-elsewhere-desktop.png) | ![Home current: the doorway lit, a dot under it](dock/evidence/personal-note/dock-at-home-desktop.png) | ![Personal note current: hanging straight, a dot under it](dock/evidence/personal-note/dock-at-diary-desktop.png) |

| Home arriving | Personal note arriving |
| --- | --- |
| ![Home settles](dock/evidence/personal-note/home-arrival-0150ms.png) ![The doorway lights](dock/evidence/personal-note/home-arrival-0550ms.png) ![Smoke rises](dock/evidence/personal-note/home-arrival-1100ms.png) | ![The note swings](dock/evidence/personal-note/note-arrival-0200ms.png) ![It settles](dock/evidence/personal-note/note-arrival-0650ms.png) ![Its lines write themselves in](dock/evidence/personal-note/note-arrival-0900ms.png) |

More in `dock/evidence/personal-note/`: phones at 390 and 320 px, all four themes, Focus's capsule beside the dock, and `arrivals.webm` (both arrivals and both hovers, recorded by Playwright). They're captured by `scripts/dock/personal-note-evidence.mjs`, in the interactive demo of a local build.

## Echo in the left sector (Phase 05)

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
  Down to Help. The top sector (and the left, where Echo isn't offered) stays
  drawing only: no element, no focus.
- Where Focus isn't offered (a production build until it's switched on, a
  signed-in account on a Vercel Preview, an account without the `focus`
  feature) the right sector is empty, as it was before.

See `docs/focus/DOCK_INTEGRATION.md`.

## Log today (2 December 2026)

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
dock's button "the Plus". It means Log today: the button, its keys, focus and
the wheel's motion are the same as they were.

## The wheel (1 December 2026)

| Before | After |
| --- | --- |
| ![The old dock: Home, Log entry under a glass lens, and Help](dock/evidence/before-desktop-lavender-dock.png) | ![The new dock: Home and Plus on a black capsule](dock/evidence/closed-desktop-lavender.png) |
| ![The old dock on a phone](dock/evidence/before-mobile-lavender-dock.png) | ![The wheel open above the dock on a phone](dock/evidence/open-mobile-lavender.png) |

## Using it

- **Log today** opens the wheel. Pressed again, it closes it. While the
  wheel is open it shows a × and says **Close**.
- **The centre** ("Log entry") opens the Daily Capture form, the same one
  as before, at today's date. **Alt+N** still opens Daily Capture directly,
  from anywhere.
- **The right sector** ("Focus") opens Focus Mode, or the session that is going.
- **The bottom sector** ("Help") opens the Help & feedback panel.
- The wheel also closes on **Escape**, a **tap outside it** (which presses
  nothing underneath), **Home**, choosing an action, moving to **another
  page**, a **dialog or walkthrough** opening, a **shortcut** such as Alt+N
  or Ctrl+K, and the **account changing** or signing out.
- **Unread answers** from the team show as a count on the Plus while the
  wheel is closed, and on Help once it's open. It's the same count as
  before (`useHelpFeedback().unseen`), and opening Help shows the answers
  and marks them read, as it always did.

## How it looks

| | Phone (below 1024 px) | Computer (1024 px and up) |
| --- | ---: | ---: |
| Dock | 246 × 50 px (220 × 50 below 360 px; 192 × 50 without Personal note; 78 px slots with the plain Plus) | 278 × 58 px (216 × 58 without Personal note; 90 px slots with the plain Plus) |
| Log today's small wheel | 40 px | 46 px |
| Wheel | 250 px | 290 px |
| Central button | 65 px (26% of the wheel) | 75 px |
| Opening | about 400 ms | about 500 ms |

- **The dock** is deep black (`#050505`) with a soft shadow, in every theme.
  On Dark, where the page is black too, a hairline rim keeps it apart. Home
  is a filled house with a small dot under it on Home itself. **Log today**
  is the words beside a small wheel: a raised charcoal centre with a white
  pen, in a ring of four white arcs whose gaps sit where the wheel's X does.
  A fine white border outlines Home's disc and Log today's pill, so the two
  read as separate buttons. The pill lights under the pointer and while the
  wheel is open. The plain
  Plus (accounts without Daily Capture) turns an eighth of a turn into a ×.
- **The wheel** is a black and charcoal disc with an extremely soft
  gradient, a fine metal rim lit from above, an engraved X between the
  sectors, and a groove round a raised central button with a white pen. The
  bottom sector carries the Help icon, its label and the unread count.
  Hovering the centre lifts it a little. Hovering Help lights its sector from
  where the icon sits and lifts the icon and label. The reserved sectors
  don't react.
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

- Log today is a menu button (`aria-haspopup="menu"`, `aria-expanded`,
  `aria-controls`). Its name starts with the words on it (WCAG 2.5.3) and
  says how today stands: "Log today, nothing logged yet" or "Log today,
  already logged". When an answer is waiting it adds, for example, "Help &
  feedback: the team answered a message". Open, it's "Close quick actions".
  The plain Plus is "Quick actions".
- The wheel is a menu named "Quick actions". "Log entry" (with
  `aria-keyshortcuts="Alt+N"`) and "Help & feedback" are its items. The
  reserved sectors are drawing only: no element, no focus, nothing for a
  screen reader.
- Opening moves focus to the centre. The arrow keys move the way they point:
  from the centre, Down is Help, and from Help, Up is the centre. An arrow
  towards an empty sector moves on to the next action instead, so no key is
  dead. Home and End go to the first and last action. Enter or Space
  activates. Escape closes and returns focus to the Plus. Tab closes and
  carries on from the Plus.
- Focus is never lost. It goes back to the Plus before the wheel goes inert,
  and Daily Capture or Help, opened from the wheel, return it to the Plus
  when they close.
- Focus rings are drawn in each control's own shape: a white circle round the
  centre, a white outline of the sector. With forced colours they become
  system-coloured outlines.
- Touch targets: the centre is 60–75 px and Help is a quarter of the ring.
  Hover effects only apply to devices with a mouse or trackpad.

## How it's built

| Part | File |
| --- | --- |
| The faces of Home and Personal note: their drawing and their arrivals | `src/components/layout/dock-glyphs.tsx`, `dock-glyphs.module.css` |
| The dock: Home, Log today, Personal note, opening and closing, every rule for closing, when the invitation plays and the ring closes | `src/components/layout/bottom-nav.tsx` |
| Log today's face: the small wheel, the pen, the ring, the words | `src/components/layout/dock-today.tsx` |
| Its look and its keyframes | `src/components/layout/dock-today.module.css` |
| Its name, the ring's geometry, the timings, when the ring closes (pure) | `src/lib/dock-today.ts` |
| The dock's look, and the wheel's sizes (`--wheel-d`, `--wheel-gap`) | `src/components/layout/bottom-nav.module.css` |
| The wheel: its face (SVG), its sectors and centre (buttons), its motion and keys | `src/components/layout/radial-action-wheel.tsx` |
| The wheel's look | `src/components/layout/radial-action-wheel.module.css` |
| What each position holds: the action registry (pure) | `src/lib/radial-actions.ts` |
| The actions bound to Daily Capture and Help & feedback | `src/components/layout/use-radial-actions.ts` |
| Geometry, the arrow-key map, where counts show, the choreography (pure) | `src/lib/radial-wheel.ts` |
| `subscribeOverlays`: lets the wheel give way to any dialog | `src/components/ui/modal.tsx` |

**Not a dialog.** The wheel doesn't join the overlay stack, so
`hasOpenOverlay()` stays false while it's open and nothing waits for it.
Daily Capture, Alt+N, Ctrl+K and the walkthroughs open as they did, and the
wheel gives way: it closes when a dialog joins the stack
(`subscribeOverlays`), when a walkthrough opens, or when a shortcut is
pressed while focus is in it. Daily Capture keeps its lazy loading, and
pointing at the Plus starts its download.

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

1. Define it in `src/lib/radial-actions.ts` (id, label, accessible name,
   icon, the feature it needs, any shortcut) and put it in a reserved
   position in `WHEEL_LAYOUT`.
2. Bind it in `use-radial-actions.ts`: when it's available, what it runs,
   and any count it has waiting.

The geometry, focus order, arrow keys, unread placement and motion take any
position as it comes. A position whose action is unavailable for an account
is drawn empty, like a reserved one.

## Verification

| Check | Result |
| --- | --- |
| `tests/radial-wheel.test.ts` | 13 tests: the four equal sectors and the X, each sector's hit area inside its own quarter, the registry (centre, right for Focus, bottom, two reserved), only available actions becoming controls, Focus's sector, dot and keys, the arrow keys, where counts show, and the springs (overshoot, settling time, closing without a bounce) |
| `tests/dock-today.test.ts` | 7 tests: Log today's words and names, today's three states, the ring's four arcs with their gaps on the wheel's X, the comet's mask, the invitation ending inside five seconds, the ring closing only when today is logged while the page is open (not on loading, another account or a new day), and the wheel's centre carrying the pen |
| `npm run test:e2e:dock` | 20 browser scenarios against the local mock Supabase, signed in: the three-button dock, Log today in the middle; Personal note opening the Personal Diary and marked as the page showing; Home and Personal note playing their arrival and still again within two seconds; opening and closing (Close, ×, and back); rapid presses; the two reserved sectors and Focus in the right one; the keyboard; a tap outside; Home and Back; Daily Capture from the wheel; Alt+N; Ctrl+K; Help & feedback; reduced motion; the unread count moving from the button to Help; eight screen sizes from 320 px to 1920 px and two phones on their side, with "Log today" whole on each; Log today's invitation on a phone and a computer, over within five seconds and not replayed by closing the wheel; Log today, Home and Personal note drawn still with reduced motion; saving today's entry closing the ring once the form has gone, then nothing moving on the next page; sign-out in another tab |
| `npm run test:e2e:theme` | The dock and the wheel compute the same under Crimson Liquid Glass as under Lavender. Log today's animations are read at their end in both, so the comparison doesn't depend on when it's taken |
| `npm run test:e2e` (and `--phase-02`) | Daily Capture opened from the wheel, with focus back on the Plus |
| `npm run test:e2e:admin -- --help-only` | Help & feedback on the wheel for signed-in students only, a message reaching the Feedback Center, and the team's answer on the Plus, then on Help |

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

## Known limitations

- Log today counts today as logged when there's a journal entry for today, as
  Home's "Today" card does. A day with only Life, Goals or Habits recorded
  still shows the invitation.
- The invitation plays on every page visited while today is empty: about
  four seconds each time, then still. Nothing switches it off apart from
  reduced motion and logging the day.
- The reference images weren't available, as noted above.
- Search (Ctrl+K) isn't on the overlay stack, so the wheel closes on the
  shortcut key rather than through `subscribeOverlays`. While the wheel is
  open, the shade covers search's button, so there's no other way to open it.
- While the wheel is open, the shade takes the page's scrolling as well as
  its taps.
- Help & feedback is for signed-in accounts only. In the demo, the wheel has
  only Log entry.
- Visual checks ran in headless Chromium. Safari, Firefox and real phones
  haven't been looked at.
