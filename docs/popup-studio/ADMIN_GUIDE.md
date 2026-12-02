# Popup Studio: admin guide

Popup Studio shows students a designed message in the app: a new feature, a
maintenance notice, a poll, a short survey or a YouTube video, with buttons
that open parts of the app. It's in the Admin Center under **Publishing →
Popup Studio** (`/admin/popups`).

## Who can do what

| | Super Admin | Admin | Moderator |
| --- | --- | --- | --- |
| Open Popup Studio, write drafts, templates, tests, test list | Yes | Yes | No |
| Publish, schedule, pause, resume, end, archive, restore, show again, edit a published campaign | Yes | Yes | No |
| Results and written answers | Yes | Yes | No |
| Publish or resume a **critical** campaign | Yes | No | No |
| Pause every popup, change the delivery limits | Yes | No | No |

The database checks every one of these again; the Admin Center only hides
what you can't use.

## What students experience

- At most **one popup per opening of the app**. An opening starts when the app
  is opened, or when it comes back after 15 minutes out of sight. A reload is
  the same opening.
- It waits for a calm moment: nothing open over the app, no field in use, no
  typing for 8 seconds, 3.5 seconds after the app opens, and no other popup or
  review invitation in the last 10 minutes.
- Never during sign-in, the first-run setup, the sleep check-in, a
  walkthrough or Daily Capture.
- Close (× or Escape) is always there.
- Per student and day, in their own time zone: one normal or low popup, one
  high, two critical (changeable by a Super Admin), and 30 minutes between
  two popups (5 for critical).

## Making a campaign

1. **New campaign**. Start from a built-in template (feature reveal,
   announcement, maintenance, welcome, poll, survey, video, exam reminder and
   others), one your team saved, or a blank popup. Name it: students never
   see the name.
2. Work through the parts on the left. The preview on the right is the real
   dialog the app draws, at phone, tablet or desktop width, in any theme, with
   Reduce transparency and reduced motion. On a phone, switch between **Edit**
   and **Preview**.
   - **Content**: eyebrow, headline, subtitle, then up to 12 blocks (text,
     lists, callouts, up to 2 images, up to 4 questions, a countdown,
     buttons), a footer and a signature. Text takes `**bold**`, `*italic*`,
     lines starting with `-` or `1.`, and `[a link](https://…)`.
   - **Media**: one image or GIF, an illustration, or a YouTube video (see
     below).
   - **Design**: layout, accent, icon, corners, alignment, entrance, banner.
   - **Buttons**: up to two at the bottom, the button after a video, the ways
     to close it, and an announcement or changelog entry to link.
   - **Audience**: every student, new students, regular students, students
     returning after a break, chosen accounts (by email) or the test list,
     narrowed by platform or exam year if you like. An estimate shows how many
     accounts match now.
   - **Delivery**: priority, delivery mode, what happens if the app is already
     open, and the dates.
   - **Review**: what must be fixed before publishing, what's worth a second
     look, what else runs at the same time, and the history.
3. **Drafts save themselves** a few seconds after you stop typing ("Saved at
   14:05"). If someone else saves the same campaign meanwhile, nothing is
   overwritten: you choose their version or yours. Changes that couldn't be
   saved stay on this device for the tab's life and are offered back.
4. **Send a test** to yourself or to accounts on the test list. It appears at
   the next calm moment within 24 hours, isn't counted, and keeps no answers.
   Super Admin accounts can't receive one: opening the app takes them to the
   Admin Center. Use an Admin account or a test account.
5. **Publish…** now or at a set time, with an optional end. The dialog shows
   the audience estimate and the campaigns that overlap.

### Delivery modes

| Mode | Each student sees it |
| --- | --- |
| Once after publication (default) | At their first opening after it goes live. |
| Once a day | At the first opening of each day, while it runs. |
| Until acknowledged | At later openings until they press Got it: 20 hours apart by default, at most 5 times. |
| Welcome | Once, if their account is within an age you set (0 to 7 days by default). |
| Scheduled reminder | Once a day, at an opening inside a daily time window, on the days you choose. |
| When a section opens | When they open a page you choose (up to 5), once or once a day. |
| Test campaign | Only accounts on the test list; never in the figures. |

### Priority

Higher priority goes first; between equals, the one that started first. A low
campaign that has waited three days counts as normal. **Critical** is for real
disruptions: it may appear at a safe moment while the app is open, uses its
own daily allowance, and only a Super Admin can publish it.

### Ways to close it

| Option | What it does |
| --- | --- |
| Close (×, Escape) | Ends this showing. It comes back only if its mode brings it back. |
| Got it | Records that they read it. Ends an until-acknowledged campaign. |
| Remind me later | Back after the snooze time (4 hours by default), at most three snoozes. |
| Remind me tomorrow | Back on their next day. |
| Watch later | For a video: back on their next day. |
| Don't show again | Never again, including later versions. |

## Changing a published campaign

A published campaign doesn't save as you type, because students may be
seeing it. Press **Save changes…** and choose:

- **Update in place**: students who haven't seen it get the new version;
  nobody sees it twice because of the change.
- **Save and show it again**: a new version that everyone in the audience can
  see once more, except students who chose Don't show again.

**Show it again…** does the second without changes. Pause and resume take it
out of the app and back. End stops it for good (you can still show it again
later). Archive hides it everywhere and keeps its figures; restore brings it
back as a draft. Only a draft that was never published can be deleted.

## Videos

Paste a youtube.com or youtu.be link (Shorts work). Popup Studio asks YouTube
whether the video exists and can be embedded, and offers its title. Choose the
start time, the shape, and what shows before play: a plain poster (nothing
loads from YouTube until the student presses play), the video's YouTube
thumbnail, or an image you upload. Write a short summary: many students won't
press play. See [YOUTUBE_INTEGRATION.md](YOUTUBE_INTEGRATION.md).

## Templates and the test list

The **Templates** tab lists the built-in templates and the ones your team
saved (**Save as a template** in the editor keeps the words, design, buttons
and delivery mode, not the audience or dates). The **Test accounts** tab adds
accounts by email; they receive test campaigns and tests.

## Emergency controls

On the Campaigns tab. A Super Admin can **pause every popup** (a reason is
required and kept in the audit log). Nothing appears anywhere until popups are
resumed; a popup already on screen closes when the student's app next hears
from the server, unless it's critical. The same card holds the daily limits
and the gap between popups. Everyone else sees the settings read-only.

## Results

**Results** on a campaign shows reach, what students pressed, answers, the
video's events and where it was seen, each with what exactly it counts. See
[ANALYTICS.md](ANALYTICS.md).
