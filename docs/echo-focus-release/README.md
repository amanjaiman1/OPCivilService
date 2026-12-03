# Echo & Focus: public release candidate

This branch makes Echo (typed first, voice later) and Focus Mode available to registered students, behind runtime controls that are all off until the owner turns them on. Nothing here was merged, deployed or activated by the agent, and no production SQL was run.

| Document | What it covers |
|---|---|
| [OWNER_GUIDE.md](OWNER_GUIDE.md) | Supabase and Vercel steps, deployment order, the rollout stages, the Admin Center controls, emergency disable, rollback, Tag Manager settings, the voice test protocol |
| [SECURITY_AND_PRIVACY.md](SECURITY_AND_PRIVACY.md) | Security review of the save path, duplicate prevention and cross-device evidence, what is sent and stored |
| [DATA_GUARDIAN.md](DATA_GUARDIAN.md) | What Data Guardian covers, the new tables it doesn't, and how a restore interacts with Echo and Focus |
| [FREE_TIER.md](FREE_TIER.md) | Measured costs: receipts, control checks, egress, Focus history, speech downloads, Vercel, Actions |
| [evidence/](evidence/) | Screenshots from `npm run test:e2e:release -- --screenshots` |

## GO / NO-GO

| Capability | Decision | Condition and evidence |
|---|---|---|
| Focus Mode for registered students (stage 1) | **GO** | After the migration, `NEXT_PUBLIC_FOCUS_MODE=on`, and Admin Center → Focus Mode on. Focus suite 15/15 in the browser against real Postgres; 25 Focus integrity unit tests (double credit, two tabs, two devices, restore, isolation). History growth is unbounded (see FREE_TIER.md); plan for it before about a thousand daily users |
| Echo, typed, for the staff cohort (stage 2) | **GO** | With `NEXT_PUBLIC_ECHO_MODE=on` and `NEXT_PUBLIC_ECHO_VOICE=off`. Release suite 15/15, Echo release SQL checks, 23 unit tests on the account path. Not yet run against a hosted Supabase project: do the Preview check in OWNER_GUIDE.md first |
| Echo, typed, for every student (stage 3) | **NO-GO for now** | Becomes GO after stage 2 has run without a failed or duplicated save (criteria in OWNER_GUIDE.md) |
| Echo, English voice, for students (stage 4) | **NO-GO** | Needs the human speech test (Indian English speakers, rates, numbers, terminology, noise; Chrome, Safari, a phone). Only synthetic speech has been tested |
| Echo, Hindi and Hinglish voice (stage 5) | **NO-GO** | No model passed; no setting turns them on. Typed Hindi and Hinglish text is read as before |
| Echo and help in the interactive demo | **GO** | Demo only, on the sample records; the suite checks no request leaves the tab |
| Tag Manager kept out of the app's pages | **GO** | Code-level guard proven in the browser; the owner's container settings in OWNER_GUIDE.md add a second layer |
| CI runs for every app change, with the database checks | **GO** | `.github/workflows/seo-quality.yml` |

## What changed

**The database** (`supabase/migrations/20261227120000_echo_focus_release.sql`, proven by `supabase/tests/echo_release.sql`):

- Five Platform settings, all off by default: `echo_audience` (off, staff, everyone), `echo_typed`, `echo_voice`, `echo_execution`, `focus_enabled`.
- `platform_my_features()` returns the signed-in account's controls and its recovery count.
- `chronicle_recovery_marks` counts every time an account's data was put back (the app's restore, Data Guardian's recovery and rollback, a confirmed replace, a snapshot re-created after it went missing). A trigger on the sync trail keeps it.
- `echo_receipts` holds one row per Echo operation saved, written only by `echo_commit`, in the same transaction as the change.
- `echo_commit()` saves an Echo change. Under the account row's lock it checks, in order: operations already saved (then it writes nothing), the account's controls, the recovery count, the rate caps (240 an hour, 600 a day), then calls `chronicle_save`, so the version check, the schema guard and the destructive-change guard all apply. A save the guard would hold is refused and nothing is left held.
- `chronicle_records()` returns chosen records of the caller's own snapshot (at most 64), for read-backs.
- Settings changes now also announce a `features` area on the existing live channel, so open apps re-read their controls.

**Echo for a signed-in account** (`src/components/echo/account-host.ts`, `src/lib/echo/orchestrator`, `src/lib/sync/engine.ts`):

1. The person types, reads the review, and presses Save. Confirmation, editable transcripts, the review, separate health and diary permissions and the 15-minute approval are unchanged.
2. The account host asks the server for the controls again. Saving and this input must be on, and the account mustn't have been restored since the proposal.
3. A sync runs: this device's pending edits go, other devices' saves come.
4. In the tab that syncs the account, with sync held still (`SyncEngine.exclusive`), Echo applies the approved proposals to a working copy of the account. The copy uses the store's own actions (`createScratchChronicle`), and every write is read back field by field.
5. The copy and one receipt per proposal go to `echo_commit`. If no answer arrives, the identical request is sent up to twice more; the server applies an operation at most once.
6. A save the server took is folded into the account three ways, as another device's save would be. Edits made meanwhile are kept and pushed after. The records written are read back from the cloud (`chronicle_records`); only a matching record is "Verified in your account".
7. If another device saved first, the same words are worked out again on the records as they are now, with the same request id, so each change keeps its operation id. The earlier yes carries over only when every approved change is the same addition to the same record. In that case 180 + 30 + 45 minutes is 255. Otherwise the new review is shown and the person confirms again. A restore always needs a fresh confirmation.

Echo saves for signed-in accounts are online-only. A tab that doesn't sync the account, a device offline or still sending, and an account waiting on a sync decision are refused, and the workspace says what to do. The words stay on screen.

**Runtime controls in the app** (`src/lib/runtime-features.ts`, `src/components/features/runtime-features.tsx`): the app asks once on open, again when it comes back on screen (at most once a minute), on reconnect, on a live settings or role change, and on every Echo open and save. It never polls on a timer. Unknown means off. An offline device keeps what the page already had. The server enforces Echo saving and the typed and voice inputs on every save. The audience and Focus controls only decide what the app offers, and a modified client could ignore them. Focus has no server switch.

**Elsewhere**:

- The demo's bottom sector of the dock now opens a help panel: how DoOrDie works, the Daily Capture, Echo and Focus walkthroughs, and sign-in or sign-up. No feedback form, no messages, no counts, no requests. The wheel's geometry is unchanged (`src/components/help/demo-help.tsx`).
- Tag Manager never shares a page with the app. While a container is loaded on the public site, a link into the app opens as a new page. The private layout reloads any page that still has a container before the app runs (`src/lib/analytics-isolation.ts`).
- Focus credits are read back by the days they touched (about 0.7 KB) instead of the whole account. On a project without the migration, the whole-account read remains as the fallback.
- `NEXT_PUBLIC_ECHO_MODE` gains `on`. Unknown values stay off, and `on` is never a default.
- CI: the quality job runs for any change to `src`, `supabase`, `tests`, `scripts` and the build config, and now runs `npm run test:db`.

## Tests

Three kinds, kept apart. "Real Postgres" is PGlite (Postgres compiled to WebAssembly) running the real schema, migrations, functions and RLS. It isn't a hosted Supabase project: in the browser suites, `scripts/mock-supabase.mjs` stands in for PostgREST, GoTrue and Realtime.

| Kind | Suite | Result |
|---|---|---|
| Type check, lint | `npx tsc --noEmit`, `npm run lint` | Pass |
| Unit (mocked server for Echo's account path: `tests/echo/account-cloud.ts` follows `echo_commit`'s rules) | `npm test` | 985/985 |
| Real Postgres | `npm run test:db`: 13 SQL suites, including the new Echo release checks | 13/13 |
| Browser, real Postgres behind the mock HTTP layer, headless Chromium | release 15/15, focus 15/15, dock 18/18, echo 25/25, echo lab 15/15, accounts 24/24, admin 37/37, theme 16/16, popups 13/13, intent 18/18, loaders 23/23, home 19/19, creator 10/10 | 248/248 |
| Production build and SEO audit | `npm run seo:audit:local` | 30 URLs, 0 failures, 0 warnings |
| Bundle | `next build` route table, main vs this branch, same settings | First-load JS unchanged at 1 kB resolution (shared 104 kB, `/dashboard` 349 kB, `/journal` 373 kB). All client chunks together grew 43.8 KB, mostly in Echo's lazily loaded runtime |
| Devices | None | No Safari, iOS, Android or real microphone was available here. Firefox and WebKit aren't installed in this sandbox |

What the release suite (`tests/e2e/release.e2e.mjs`) proves in the browser: controls off by default; the Admin Center card turns them on, audited; a staff account's typed save is verified from the cloud; a double press sends one commit; a lost answer is retried and found saved; two devices end on 255; a second tab refuses; switching saving off mid-review stops Save with the words kept; a restore before Save forces a fresh confirmation; a student outside the cohort gets Focus but not Echo, and the server refuses a forged save from them; Focus off removes it from the dock; the demo sends nothing; Tag Manager stays out of the app's page.

The last browser runs of the other suites came before two small changes: the provider's check that at least one input is offered, and the daily cap. The release suite, the unit tests and the database checks ran after both.

## Known limits

- Exactly-once is not claimed. What is shown is at most once per operation: the same change from the same request is saved once, whatever the presses, retries, tabs or devices. A save can fail and need another press. A request whose answers are all lost ends as "unconfirmed", and the next sync shows whether it landed. Two separate requests that say the same thing are two operations; the workspace flags the same words said again within minutes.
- The server authorises and records an Echo save, but it doesn't re-derive the change. A client can send any snapshot, exactly as it already can with the ordinary sync save. The version check, the destructive-change guard and the schema guard apply to both.
- The staff cohort is every account with an Admin Center role. A Super Admin account opens the Admin Center, not the app, so the cohort is tried from Admin or Moderator accounts. There is no student allowlist.
- Turning Focus off hides it. A session already going on a device finishes and is kept. No automated test covers that path; it was checked by reading the code.
- Focus history has no bound in the account's snapshot (about 0.95 KB per credited session).
