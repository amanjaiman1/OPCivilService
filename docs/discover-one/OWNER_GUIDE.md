# Owner's guide: Discover ONE

Release Studio has two ways to create a release and one place to manage it.

> Power when you need it. Simplicity when you don't.
> Two ways to create. One place to manage.

Release Studio exists only where Discover is on (`NEXT_PUBLIC_DISCOVER_MODE`
`preview` or `live`; production is `off` until you set `live`, see
[../discover/OWNER_DEPLOYMENT_GUIDE.md](../discover/OWNER_DEPLOYMENT_GUIDE.md)).
Discover ONE needs no new migration, table, setting or environment variable.

## Choose a way: Create a release

Admin Center → Publishing → **Release Studio** → **Create a release**
(`/admin/releases/new`) asks every time:

| | Express Studio | Creative Studio |
| --- | --- | --- |
| Headline | Your update, ready to publish. | Create something entirely your own. |
| Steps | Upload → Preview → Publish | Design → Customize → Review → Publish |
| Start from | a `.discover.json` package | this version's catalog, or a manifest |
| For | ordinary updates | anything the package can't express |

You can switch at any time on the same release: **Customize further** opens it
in Creative Studio, **Switch to Express view** comes back. The working copy is
saved first, and nothing is lost.

## Express Studio

1. **Upload**: "Bring your next release to life." Drop or choose the file.
   The server checks it and stores nothing. The report lists, in plain words,
   the release, its chapters, its improvements, what was adjusted for this
   version, the announcement, and anything to fix. Most fixes are made in the
   report (choose a destination, shorten a sentence, remove a button).
   No package yet? **Prepare with AI** ([AI_PREPARATION_GUIDE.md](AI_PREPARATION_GUIDE.md)).
2. **Prepare the preview** creates the draft and opens the preview: the real
   Discover pages, the public page (`/whats-new`) and the announcement, on a
   phone or a desktop.
3. **Publish** ("Introduce your new release.", below).

## Creative Studio

The six-stage editor, unchanged in what it can do: Identity, Inventory,
Experience, Availability, Preview, Publication. A draft still goes to review
before its publish buttons appear (**Submit for review** first), as before.

## Publishing: "Introduce your new release."

The same step for both ways:

- **Show on the public website**: the release's public-safe improvements on
  `/whats-new`.
- **Announce this release to students**: the announcement's words, look
  (Spotlight, Calm, Celebration), who it's offered to and when it may
  appear, with a live preview. Only a major release can be announced.
- For a package that describes its own improvements: **I've checked that
  every improvement this release describes is merged and live in DoOrDie.**
- **Publish release only**, or **Publish & announce**.

**Publish & announce** publishes the release first, then creates (or reuses)
its Popup Studio campaign from the What's new template and makes it live.
They are two operations. If the second fails, the page says
"Your release is published. The announcement couldn't be activated." and
**Retry announcement** runs only the announcement, reusing the same campaign.
The release is never published twice and a second campaign is never created
(the database refuses one too).

Afterwards: "Your release is live." with **View release**, **Manage
announcement** and **Return to Release Studio**.

Publishing still needs `releases.publish` (Super Admin). Creating and
activating the announcement need `popups.manage` and `popups.publish`; without
them the release publishes and the page says what's missing.

## Managing a release

Each release has its own page (`/admin/releases/<id>`):

- where students meet it, the public page, the announcement's state, and how
  it was made (a package or the catalog);
- **Announcement**: Pause, Resume, End, Show it again, Change the words, and
  **Advanced settings in Popup Studio**;
- **Insights**, counted from students' synced progress (five or more at a time);
- **Revisions and backup**: every published revision, **Download the complete
  package** (the release with everything it describes, its announcement's
  words, and beside them, never imported, its state and the revision students
  read), and **Download the working copy**;
- **Public page**: open it, or change its visibility (a new revision);
- **Edit in Express**, **Edit in Creative Studio**.

Archiving now offers **Also end its announcement**, on by default when the
campaign is live.

## Recovery

If a release is lost, upload its complete package in Express Studio. It comes
back as a new draft with its content; nothing is published or announced by
the import. Publish it again through the preview.

## What needs code, and what doesn't

| Change | Needs a pull request? |
| --- | --- |
| A routine release: new improvements and notes, words, chapters, order, presets, audiences, the announcement | No: a package, or Creative Studio |
| A new interactive sample (demonstration), destination, walkthrough or surface | Yes |
| Before-and-after pictures | Yes (they come from the repository) |
| A new layout, art or motion preset, or a new kind of presentation block | Yes |
| A new availability rule or product feature key | Yes |

An improvement a package describes is frozen into the published revision. If
a later version of the code describes the same id, the code's facts take over.
