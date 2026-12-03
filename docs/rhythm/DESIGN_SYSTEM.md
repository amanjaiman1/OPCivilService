# Project RHYTHM: design system for My Habits

Begin. Repeat. Recover. Continue.

## Structure: one view at a time

`/habits` shows one of three views, each a browser history entry, so Back and Forward move between them inside the page (`components/habits/rhythm-app.tsx`):

| View | Address | Purpose |
| --- | --- | --- |
| Today's Rhythm, then Your habits | `/habits` | Today: the Rhythm Ring, what's still to do, what's done, what isn't asked of today. Below: every habit with its last five weeks. |
| Habit Journey | `/habits?habit=<id>` | One habit: what counts, today and the next action, streaks, the month, the records behind a day, corrections, settings |
| Habit Studio | `/habits?studio=new`, `/habits?edit=<id>` | Build a habit, or edit one, and Finish |

No dialog stands over the list for building, editing or reading a habit, which removes the overlay class of bug PR #100 fixed. The shared confirm dialog is still used to confirm leaving and deleting. Existing links still work: `?new=1` (with `&intent=` from the goal Studio's "Make it a habit") opens the Studio, `?habit=<id>` a journey.

## Today's Rhythm

- **Hero:** "My Habits", "Find your rhythm.", "Small actions. Repeated with purpose.", one primary button (New habit) and How to fill.
- **The Rhythm Ring** (`rhythm-ring.tsx`): one arc per habit due today, filled when the habit is kept (a weekly habit: this week). A habit part of the way there shows how far, faintly. The centre says the count ("1/4 today"), never a rounded percentage. With nothing due it draws a quiet open circle and says "Nothing due today". It eases to a new count once and is drawn as it is on first paint.
- **Still to do:** each habit as it actually stands: Ready for your check-in, Not recorded yet, Partly done (with the figure, "3 h of 6 h"), or This week so far ("1 of 3 days this week"). A bar only where a day fills up; a time or a limit is met or not.
- **The one action:** a habit you check off has a check button; an automatic one links to where its records are kept ("Log study time", "Record a revision"), so nothing is entered twice; a hybrid one says "Mark done myself" in words. A weekly total has nothing to tick.
- **Done today:** quiet rows that say how each was done (Done automatically, Checked off, Marked done) and keep a check-in easy to take back.
- **Not today:** a rest day with the next day it's due, a paused habit, or one that starts later.
- **A fresh start:** after a missed day, once and quietly: "A new day is another opportunity. Continue at your own pace." No figure, streak or definition changes.

## The Rhythm Calendar

Every day is the engine's own state (`evaluateDay`), with its own mark as well as its colour:

| State | Mark |
| --- | --- |
| Kept | a filled disc, with a check at full size |
| Partly | a half-filled disc |
| Not kept | a plain open ring, never red |
| Today, still open | an accent ring |
| Rest day | a short dash |
| Paused | two bars |
| Before it started, still to come | a faint point |

A habit kept so many days a week, or a weekly total, is counted by the week (`evaluateWeek`): each week ends with its own result (kept, still open, not kept, with its days), and a day without activity in such a week is "Any day this week", not a rest day. The compact calendar (five weeks) is on each habit's card, with a one-sentence summary for screen readers ("The last five weeks: 28 kept, 4 rest days."). The month calendar in the journey is a button a day; a corrected day carries a dot.

## The Habit Journey

Primary: the name, what counts ("1 topic revised · Every day"), where progress comes from, today's state and the one next action, and the streak. Then four figures (current streak, best streak, this week, last 30 days), the month calendar, the day opened from it (the records behind it, each a link, and the corrections), the last eight weeks, how it's counted, and Settings (edit, pause or resume, archive or restore, delete). A correction says that the Journal, My Health, Revision or Roadmap record stays exactly as it is.

## The Habit Studio

1. "What would you like to do consistently?" is the page's heading and its only required input. Templates wait below it until something is typed.
2. "Here's your habit" says the INTENT Engine's reading in three lines: Your habit ("Study at least 6 hours."), When ("Every day."), Progress ("Updates from Daily Journal."). When there's no natural rhythm, When says "Not chosen yet" and How often asks.
3. The values that matter, each editable: the name, the target (or a time), the subject when only one counts, and How often (every day, selected days, a few days each week, or a total each week, said differently because they count differently).
4. How it's tracked, with the optional "Let me also mark it done myself", and a preview run on real records.
5. More options: tracking method, source and metric, an optional subject, description, category, icon, start counting from, reminder and pause.
6. **Finish & build habit** or **Finish editing**, in a sticky bar above the dock.

Finish validates, saves once through the store (`use-habit-saver.ts`), reads the habit back, and returns to where the Studio was opened from (Today's Rhythm, or the journey for an edit), with the habit in view, marked and focused. An edit writes only the fields it changed, on top of the habit as stored now. The states are Saving, Saved on this device, Synced (only once a sync has confirmed it) and Couldn't save, with Try again, which never adds a second habit. Leaving with unsaved work asks first, whether by Back, Cancel, Escape, a link, the browser's back button or closing the tab. An account switched while the Studio is open is never written to. Building a habit never checks it off for today.

## Tokens, themes and motion

All colours are theme tokens through local `--r-*` aliases in `rhythm.module.css`; Lavender, Light, Dark and Crimson Liquid Glass each draw the page their own way. The only glass is the Finish bar; reduced transparency and lite graphics make it solid. What moves: a check drawn once when a day is kept, the ring and bars easing to new values, the hero's line drawn once, a saved habit's glow. Nothing loops. With reduced motion nothing animates.

## Layout and accessibility

Grids shrink to the screen (`min-width: 0`); nothing scrolls sideways from 320 to 1920 px or on short screens, the consistency comparison included (rows on a phone, never a table to scroll). The question is the Studio's `h1`; the habit's name is the journey's `h1`. Habit names are buttons named "Open habit: …". Check buttons say what they do ("Mark Read the newspaper as done today", "Untick … for today", "Mark … done myself today"). States are always in words. Touch targets are at least 44 px on phones.
