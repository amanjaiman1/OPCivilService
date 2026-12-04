# Project ONE and REVEL: what the student sees

This walks through the experience in the order a student meets it. The
technical detail is in [`daily-capture.md`](../daily-capture.md),
[`radial-command-dock.md`](../radial-command-dock.md),
[`echo/WORKSPACE_UX.md`](../echo/WORKSPACE_UX.md) and [`pwa.md`](../pwa.md).
Every screenshot was taken by `tests/e2e/project-one.e2e.mjs` in Chromium.

## 1. The dock

The button in the middle of the dock says what it does. One press opens Your
day.

| Words on the Crown | When |
| --- | --- |
| **Add entry** | Nothing in today's journal yet |
| **Update today** | Today's journal has an entry |
| **Continue entry** | An unfinished entry is kept in this tab |

While today is empty, the Crown invites once per page (a sweep of light round
its ring, under five seconds) and then rests. When the day is finished, its
ring closes once and the words become Update today.

The other quick actions are on a small black button to the left of the dock.
It opens the command wheel.

| Add entry | Continue entry |
| --- | --- |
| ![The dock: quick-actions button, Home, Add entry, Personal note](evidence/a-dock-add-entry-390.png) | ![The Crown saying Continue entry](evidence/d-dock-continue-entry-390.png) |

## 2. Your day

Your day asks one question: **What did you do today?** ("What did you do on
Wednesday?" for an earlier day), then "Speak, type or enter your progress
manually." Below it, in this order:

1. **Echo.** "Tell Echo about your day." / "Describe what you studied, how you
   felt and what you accomplished." with **Speak** (only where voice is on for
   the account) and **Type**. Under them: "You review every change before
   it's saved" and the languages that work.
2. **Prefer to enter it yourself?** The four categories, each with one plain
   line on where it stands: **Daily Journal** (study, revision and
   reflection), **Life**, **Goals** and **Habits**. "Open any of them. None has
   to be filled." Where Echo isn't offered, the heading is "Enter it
   yourself".
3. **Quick log.** One-tap additions to the open entry: +30 minutes of a
   subject, +250 ml of water, sleep, mood, a habit checked off by hand. Each
   says what it did ("Polity & Governance: 30m in your entry") and offers
   **Undo**. Nothing is saved until the student finishes.

The day is a chip in the header ("Today · 4 Dec"). Pressing it opens the week
strip and a date field.

| Phone | Further down on a phone | Computer |
| --- | --- | --- |
| ![Your day on a phone: the question and Echo](evidence/a-your-day-390.jpg) | ![The four categories](evidence/a-your-day-categories-390.jpg) | ![Your day on a computer](evidence/a-your-day-1440.jpg) |

![Quick log after one tap, with Undo](evidence/c-quick-log-390.jpg)

## 3. A category

Each category is the page's own form, so it saves exactly what it always did.
A tab bar across the top moves between the four ("Journal" on a phone) and
keeps every edit. The Daily Journal reads in the order a day is thought
about: Essentials (study time, topics, revision), Reflection, Connected
progress (this week's targets and goals), then the rest behind one labelled
door.

## 4. Review & finish

**Review & finish** lists every change before anything is saved, grouped
where it goes and measured against what's saved now ("Polity & Governance: 2h
· was 1h"), with an Edit link for each group. It also lists what follows on its
own (connected habits, Subject Progress) and what Echo already saved. **Finish
my entry** saves them together.

![Review & finish](evidence/b-review-1440.jpg)

## 5. The end

The end says what really happened, and where it is:

- **Your day is recorded.** "Saved and synced to your account." Synced is
  said only once the account has confirmed it. Offline or still sending, it
  says "Saved on this device" and whether it's on its way.
- **Part of your day is recorded.** or **Your day isn't saved yet.** when a
  category failed. That category keeps its edits and says why, and **Open …
  and try again** goes straight to it.
- What moved because of it: "A new day accomplished", goal and habit
  progress.

Then **Done**, **View my day** (the day's page in the Daily Journal) or
**Continue editing**. On a phone, Done is full width under the other two.

![Your day is recorded](evidence/b-done-1440.jpg)

## 6. Coming back to an unfinished entry

Closing with unsaved edits asks once ("Close without saving?") and keeps them
in this tab. The Crown then says **Continue entry**, even after a reload, and
opens that day with "Continue your entry. What you entered earlier for today
is back, just as you left it." **Discard it** lets the draft go, after a
confirmation.

![The draft restored](evidence/d-continue-390.jpg)

## 7. Echo inside Your day

Choosing Type or Speak shows Echo's own steps (Tell, Review, Done) inside Your
day, with "← Your day" to go back. Echo shows every change it would make, and
nothing is saved until the student says yes. Your day then lists what Echo
saved: "Echo saved 2 changes to this day", with "They're in your records
already. Anything you enter here is added on top."

| Echo's review | Echo's done | Your day afterwards |
| --- | --- | --- |
| ![Echo's review inside Your day](evidence/e-echo-review-1440.jpg) | ![Echo's done step](evidence/e-echo-done-1440.jpg) | ![What Echo saved, listed in Your day](evidence/e-your-day-after-echo-1440.jpg) |

**Echo and the student's own entry never count twice.**

- Two hours typed, then Echo told "another hour": the review says
  "2h you entered + 1h from Echo = 3h", and it is saved once.
- Two hours typed, then Echo saved three without saying "more": Your day
  keeps the student's two and asks "One thing to settle before you finish",
  with **Both: 5h in total**, **Echo's: 3h** and **Mine: 2h**. "Until you
  choose, your entry keeps your own value." Finishing waits for the answer.

| Combined | A question |
| --- | --- |
| ![Two hours plus Echo's one, combined](evidence/f-combined-review-1440.jpg) | ![Which value is right?](evidence/g-question-390.jpg) |

**The right day.** Echo reads the day from the words, so "I studied Polity"
means today. In Your day on yesterday, Echo's changes for today wait: "Echo
would save some of this to Friday 4 December, but you're adding to Thursday
3 December." **Use Thu 3 Dec** puts the day into the words and reads them
again; **Keep Fri 4 Dec** saves where Echo found.

![Echo's changes held for the right day](evidence/h-date-gate-1440.jpg)

## 8. The command wheel

The quick-actions button opens the wheel: **Add entry** at the centre (in
words, under a plus), **My day** at the top (the Daily Journal's pages),
**Focus** on the right, **Echo** on the left (Your day with Echo in front)
and **Help** at the bottom. Escape, a tap outside or pressing the button again
closes it.

| The wheel | Echo from the wheel | At 320 px with Focus's capsule |
| --- | --- | --- |
| ![The wheel on a phone](evidence/i-wheel-390.jpg) | ![Echo inside Your day](evidence/i-echo-in-your-day-390.jpg) | ![The dock at 320 px](evidence/j-dock-focus-320.png) |

## 9. The keyboard

- **Alt+N** opens Your day from anywhere (not from inside a text field or
  another dialog).
- In Your day, **1** to **4** open the categories, the arrow keys move between
  the category tabs, **← Your day** goes back to the overview, **Ctrl/⌘ + S**
  finishes, and **Escape** closes (asking first if anything is unsaved).
  Focus returns to whatever opened Your day.
- In the wheel, the arrow keys move the way they point, Enter opens, Escape
  closes and Tab moves on.

![Goals opened with the keyboard](evidence/n-keyboard-goals-1440.jpg)

## 10. App updates (REVEL)

When a newer DoOrDie is ready, nothing interrupts. It shows in the top bar:
**A better DoOrDie is ready.** with **Later** and **Update now**, and on a
phone as a short banner under the top bar that adds "Update when you're
ready." **Later** turns it into a small reminder for the next few hours. It
stays quiet while the student is in the middle of something.

| Computer | Phone | After Later | The panel |
| --- | --- | --- | --- |
| ![The update in the top bar](evidence/k-update-ready-1440.jpg) | ![The update banner on a phone](evidence/k-update-banner-390.jpg) | ![The quiet reminder](evidence/k-update-later-390.jpg) | ![The update panel](evidence/k-update-panel-1440.jpg) |

**Update now** checks first:

- Something would be lost or cut short (a goal being set up, Echo listening,
  a file uploading): "Finish what you're doing first", with what it's waiting
  for. "The update waits. Once that's done, Update now works."
- Work that can be kept (Your day's draft, a diary entry, a Focus session):
  "Your work stays on this device. It's kept before DoOrDie reloads, and it's
  here again after the update." with **Update and keep it**.

Then "Preparing your update…", "Saving your changes before updating…" only
while changes are really being sent, a short "Updating DoOrDie…" page, and
back where the student was: **You're up to date.**

| Waiting for work | Keeping work | Up to date |
| --- | --- | --- |
| ![The update waits](evidence/l-update-waits-1440.jpg) | ![The update keeps the work](evidence/l-update-keeps-1440.jpg) | ![You're up to date](evidence/k-up-to-date-1440.jpg) |

If the new version doesn't take over, it says so and nothing is lost: "The
new version didn't take over. Nothing was lost: your work is on this device."
with **Try again**. A tab left open while another tab updated says "DoOrDie
was updated in another tab." and lets the student reload when ready.

| Didn't take over | Updated in another tab |
| --- | --- |
| ![The update didn't finish](evidence/m-update-failed-1440.jpg) | ![Updated in another tab](evidence/m-updated-elsewhere-1440.jpg) |

## 11. Themes and sizes

Your day reads in all four themes (Lavender, Light, Dark and Crimson Liquid
Glass) at 320, 390, 768 and 1440 px, inside the screen and without sideways
scrolling. On phones the category grid is one column (two from 560 px), and
statuses wrap rather than being cut off.

| Lavender | Light | Dark | Crimson Liquid Glass |
| --- | --- | --- | --- |
| ![Lavender](evidence/o-lavender-390.jpg) | ![Light](evidence/o-light-390.jpg) | ![Dark](evidence/o-dark-390.jpg) | ![Crimson Liquid Glass](evidence/o-crimson-390.jpg) |
| ![Lavender, computer](evidence/o-lavender-1440.jpg) | ![Light, computer](evidence/o-light-1440.jpg) | ![Dark, computer](evidence/o-dark-1440.jpg) | ![Crimson Liquid Glass, computer](evidence/o-crimson-1440.jpg) |

## 12. Accessibility

- The Crown's name starts with its words and says what the press finds, and
  "Update today" never claims the day is complete.
- Your day is one modal dialog with one focus trap. Echo inside it doesn't
  open a second one.
- Statuses are words, not colour alone, and the ones that change while the
  student watches (Quick log's result, Echo's state, the update's progress)
  are announced.
- With reduced motion, the Crown's invitation, the wheel's travel, the hover
  lifts and the orb's ring stop, and Your day's views fade without moving.
  Forced colours draw system outlines.
- The main controls are 40 px tall or more: the categories, Quick log, Speak
  and Type, the tabs, the date and the answers to a question. The smaller
  links (Undo, Edit) are 36 px, above WCAG 2.5.8's 24 px minimum. Nothing in
  Your day relies on a tooltip.
