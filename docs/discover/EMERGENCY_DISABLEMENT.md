# Emergency disablement

What to do when something about a published release must stop now. Pick
the narrowest switch that covers the problem. Every switch here can be
undone except archiving.

| Problem | Switch | Takes effect | Undo |
| --- | --- | --- | --- |
| The announcement is wrong, or shows too often | 1. Pause or end it in Popup Studio | At once | **Resume** (after Pause) or **Show it again…** (after End) |
| Wrong or harmful words in the release | 2. A content correction | At once | Another correction |
| A new revision is worse than the last | 3. Roll back to the earlier revision | At once | Roll forward the same way |
| Discover itself misbehaves (a page fails, a sample breaks something) | 4. Turn Discover off in production | One build (minutes), or at once with Instant Rollback | Set `live` again and redeploy |
| The release must never return | 5. Archive it | At once | **None** |

## 1. The announcement

Admin Center → Popup Studio → the release's campaign → **Pause**, or **End**.
Nothing else changes: Home's card, Help, Settings, `/discover` and
`/whats-new` stay. Popup Studio's **Pause every popup** (Super Admin) stops
all campaigns at once, this one included.

## 2. A content correction

Release Studio → the release:
1. Fix the words.
2. Publication → **Submit for review**, preview it.
3. **Publish…** → **Content correction**.

Students keep their place, and nobody is asked to explore again. A
correction can't change the chapters; that needs a new experience revision.

## 3. Roll back to an earlier revision

Release Studio → the release → Publication → the revision list → an earlier
revision → **Roll back to this**, with a reason.

Its content becomes a new revision. Nobody is told again, and the working
copy is kept.

## 4. Turn Discover off in production

1. **Pause or end the announcement first** (switch 1). The announcement is
   a Popup Studio campaign, and Popup Studio isn't part of Discover's build.
   Since Discover ONE (O-07), the popup host leaves out a campaign whose
   button opens Discover whenever the viewer has no release to open, and an
   off build can't open Discover at all. Ending it first still keeps Popup
   Studio's list accurate.
2. Vercel → Project → Settings → Environment Variables →
   `NEXT_PUBLIC_DISCOVER_MODE` (Production) → set it to `off`, or delete it
   → Save.
3. Deployments → the current production deployment → ⋮ → **Redeploy**.
   The variable is read at build time, so nothing changes until this build
   is live.
4. Check:
   - `/discover`, `/whats-new` and `/admin/releases` answer 404;
   - Home has no What's new card;
   - Settings has no Product updates.

Faster, if the deployment before the current one was built with Discover
off: Vercel → **Instant Rollback** to it. It is immediate. Vercel then
stops promoting new pushes until you promote a deployment again
([Vercel: Instant Rollback](https://vercel.com/docs/instant-rollback); on
Hobby only the immediately previous deployment can be chosen).

The release stays published in the database, and students' progress stays
in their records. Set `live` and redeploy, and everything returns as it
was.

## 5. Archive (final)

Release Studio → Publication → **Archive the release**, with a reason.

It leaves Home, Help, Settings, `/discover` and `/whats-new` at once, and
its announcement is no longer shown. **It can't be undone:** an archived
release can't be published again, and no later release can include its
pull requests. The Studio's confirmation says so.

## After any switch

1. Note what happened, and the switch used, in the release's pull request or
   the owner's log. The Admin Center's audit log records every Release
   Studio and Popup Studio change, with the reason.
2. Download the working copy and the current revision.
3. Fix the cause, then publish again through review and preview
   ([OWNER_DEPLOYMENT_GUIDE.md](OWNER_DEPLOYMENT_GUIDE.md) steps 13 to 16).

Content from Vercel's documentation was rephrased for compliance with
licensing restrictions.
