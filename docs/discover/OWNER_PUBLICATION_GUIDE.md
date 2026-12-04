# Owner's publication guide

> **Superseded in part by Discover ONE.** **Create a release** now opens
> `/admin/releases/new` (Express Studio or Creative Studio), and the
> announcement is made in the same publication step (**Publish &
> announce**) instead of steps 6 and 7 below. See
> [../discover-one/OWNER_GUIDE.md](../discover-one/OWNER_GUIDE.md). The rest
> of this guide still applies.

How to publish a release once the migration is applied and Discover is set to
`live` in production ([OWNER_DEPLOYMENT_GUIDE.md](OWNER_DEPLOYMENT_GUIDE.md)
steps 1 to 10). Until then, try it locally (below).

## Publishing The Next Chapter

1. Admin Center → Publishing → **Release Studio** → **Create a release** →
   This version's catalog → The Next Chapter → **Create the draft**.
2. Read each stage. Fix anything a stage lists. Change words in Experience,
   leave features out or move them in Inventory, choose audiences in
   Availability.
3. Publication → **Submit for review**.
4. **Preview**: look at the overview, a chapter, All changes and the closing
   on a phone and a desktop, in the four themes.
5. Publication → **Publish…** → New release → type the title → **Publish now**.
   Students see it at once: Home's card, Help, Settings, `/discover`,
   `/whats-new`. Nothing is announced.
6. To announce it: Publication → **Create the announcement**. Open it in
   Popup Studio, check it, publish it there.
7. Download the working copy and revision 1 and keep them (see
   [BACKUP_AND_RECOVERY.md](BACKUP_AND_RECOVERY.md)).

## Later changes

- A typo or a better sentence: edit, submit, preview, publish as a
  **Content correction**. Nobody is asked to explore again.
- New chapters, features moved, gallery changed: the only choice is a
  **New experience revision**. Students who finished the release are
  invited back once if an announcement is live.
- Something went wrong: Publication → an earlier revision → **Roll back to
  this**, with a reason. It becomes a new revision; nobody is told again.
- The release is over: **Archive the release**, with a reason. End its
  campaign in Popup Studio too (the overview reminds you). Archiving is
  final: the release can't be published again and no later release can
  include its pull requests. To hide it for a while, see
  [EMERGENCY_DISABLEMENT.md](EMERGENCY_DISABLEMENT.md).

## The next release

Run `npm run discover:intel -- --since the-next-chapter` to list the pull
requests merged since, prepare a manifest with the release tools, and
**Import a manifest** in Release Studio. Its pull requests can't overlap a
published release's.

## Trying it locally (no real project)

```
npm run test:e2e:releases          # builds with Discover live against the mock and walks everything
```

Or start the mock and a live build yourself:

```
node scripts/mock-supabase.mjs &
env $(node scripts/mock-supabase.mjs --print-env | xargs) NEXT_PUBLIC_DISCOVER_MODE=live npx next build
env $(node scripts/mock-supabase.mjs --print-env | xargs) npx next start -p 3100
```

Sign up at http://localhost:3100, then run the bootstrap SQL from
`docs/ADMIN_SETUP.md` through `POST http://localhost:54321/__mock/sql` to
make the account a Super Admin.
