# Echo & Focus: public release candidate

This branch makes Echo (typed first, voice later) and Focus Mode available to registered students, behind runtime controls that are all off until the owner turns them on. It now carries Project FLOW (merged to main in PR #106): Echo's Tell → Review → Done and Focus's Choose → Focus → Accomplish, on the signed-in account's real save path. Nothing here was merged, deployed or activated by the agent, and no production SQL was run.

| Document | What it covers |
|---|---|
| [OWNER_GUIDE.md](OWNER_GUIDE.md) | Prerequisites, the Supabase preflight and post-migration checks, Vercel and Admin Center steps, deployment order, the rollout stages, emergency disable, rollback, Tag Manager settings, the voice test protocol |
| [SECURITY_AND_PRIVACY.md](SECURITY_AND_PRIVACY.md) | The trust boundary, the adversarial review of `echo_commit`, duplicate prevention and cross-device evidence, what is sent and stored |
| [DATA_GUARDIAN.md](DATA_GUARDIAN.md) | What Data Guardian covers, what it doesn't, the disaster-recovery steps for those, and how a restore interacts with Echo and Focus |
| [FREE_TIER.md](FREE_TIER.md) | Measured costs: receipts, control checks, egress, Focus history, speech downloads, Vercel, Actions |
| [evidence/](evidence/) | Screenshots from `npm run test:e2e:release -- --screenshots`: every real-account outcome on the desktop, and the review, a verified save and a refusal on a 390 × 844 phone |

## GO / NO-GO

| Capability | Decision | Condition and evidence |
|---|---|---|
| Focus Mode for registered students (stage 1) | **GO** | After the migration, `NEXT_PUBLIC_FOCUS_MODE=on`, and Admin Center → Focus Mode on. FLOW's Focus in the browser against real Postgres: Focus suite 15/15, including the journal credit confirmed by reading back only the days it touched; 25 Focus integrity and 16 FLOW Focus unit tests. History growth is unbounded (see FREE_TIER.md); plan for it before about a thousand daily users |
| Echo, typed, for the staff cohort (stage 2) | **GO** | With `NEXT_PUBLIC_ECHO_MODE=on` and `NEXT_PUBLIC_ECHO_VOICE=off`, after the Preview check in OWNER_GUIDE.md. Release suite 20/20 on FLOW's screens; 25 account-path, 4 scope and 26 FLOW Echo unit tests; the hardened `echo_commit` proven in Postgres with each guard mutation-tested. Not yet run against a hosted Supabase project |
| Echo, typed, for every student (stage 3) | **NO-GO for now** | Becomes GO after stage 2 has run for a week without a failed, duplicated or unexplained save (criteria in OWNER_GUIDE.md) |
| Echo, English voice, for students (stage 4) | **NO-GO** | Needs the human speech test (Indian English speakers, rates, numbers, terminology, noise; Chrome, Safari, a phone). Only synthetic speech has been tested |
| Echo, Hindi and Hinglish voice (stage 5) | **NO-GO** | No model passed; no setting turns them on. Typed Hindi and Hinglish text is read as before |
| Echo and help in the interactive demo | **GO** | Demo only, on the sample records; the suite checks no request leaves the tab |
| Tag Manager kept out of the app's pages | **GO** | Code-level guard proven in the browser; the owner's container settings in OWNER_GUIDE.md add a second layer |
| CI runs for every app change, with the database checks | **GO** | `.github/workflows/seo-quality.yml` |

## What changed

**Integrating FLOW** (merge of `main` at `cbfe822`):

- Five files changed on both sides. `echo-workspace.tsx` and `echo-review.tsx` are FLOW's, with this branch's account behaviour added back: the runtime controls decide which inputs Tell offers, a paused banner, the save notice after a conflict or restore (`echo-save-notice`), the "worked out again" wording while a save rebases, and Save held while saving is paused (`echo-save-paused`). `focus-summary.tsx` takes FLOW's `creditStatus` wording and keeps the narrow read-back of the credited days. The two browser suites keep both sides' checks.
- FLOW's Done screen now says a signed-in account's save as the server left it (`presentation.ts` → `accountView`, `labels.ts` → `outcomeOf(…, atomic)`). FLOW had drawn the demo's and the local-sync outcomes only: a conflicted account save would have read "Nothing was saved", so would a save whose answer never came, a save not yet read back would have read "Saved on this device", and a replayed one's summary would have said "1 change verified in your account". Now:

| What happened | Title | Each change |
|---|---|---|
| Saved and read back | Your progress is recorded. | Verified in your account |
| Saved, read-back didn't come | Saved to your account | Saved to your account |
| Saved; a record changed elsewhere at the same time | Saved, but a record changed at the same time | Saved · needs a look |
| Saved by an earlier try | Already recorded | Already recorded |
| No answer from the server | Not confirmed yet (with Check again) | Not confirmed |
| Turned away by the server | Nothing was saved, with the reason | Paused, Restored meanwhile, Changed elsewhere, Refused, Expired, Paused for now, Update needed or Not saved |

The screen-reader announcement says the same, and after a conflict that was worked out again the outcome adds that the records had changed on another device.

**Hardening `echo_commit`** (adversarial review in SECURITY_AND_PRIVACY.md):

- The recovery count must be the account's own. A made-up higher count used to pass; a database restored to an earlier point now refuses approvals from before it too.
- The approval's time travels with the save and must be within a day of the server's clock, so no save can outlive the 7-day receipts. New answer `expired`.
- Operations must be in Echo's own forms: four fields, 22-hex ids, one batch, known key shape, and a diary fingerprint that is always `unread`. Anything else, including the words said, is refused.
- The snapshot may change only what its operations can. New answer `out_of_scope`. The rule was checked against every Echo writer over the corpora (`tests/echo-commit-scope.test.ts`), which found that saving a journal day clears away unreferenced attachments, and the rule allows exactly that.
- A batch only partly saved before is a `conflict` (worked out again), not `replayed`, so its unsaved part is never called "Already recorded".
- New signature: `echo_commit(p_data, p_base_version, p_operations, p_source, p_recovery, p_approved_at, p_schema, p_device)`. The migration drops the earlier candidate's signature and keeps any receipts and counts it wrote.

**The database otherwise** (`supabase/migrations/20261227120000_echo_focus_release.sql`, proven by `supabase/tests/echo_release.sql`):

- Five Platform settings, all off by default: `echo_audience` (off, staff, everyone), `echo_typed`, `echo_voice`, `echo_execution`, `focus_enabled`. The settings functions are redefined with every existing setting and check kept (compared line by line with `20261219120000_review_invitation_schedule.sql`).
- `platform_my_features()` returns the signed-in account's controls and its recovery count.
- `chronicle_recovery_marks` counts every time an account's data was put back (the app's restore, Data Guardian's recovery, rollback and missing-account restore, a confirmed replace, a snapshot re-created after it went missing). A trigger on the sync trail keeps it.
- `echo_receipts` holds one row per Echo operation saved, written only by `echo_commit`, in the same transaction as the change.
- `chronicle_records()` returns chosen records of the caller's own snapshot (at most 64), for read-backs.
- Settings changes also announce a `features` area on the existing live channel, so open apps re-read their controls.

**Echo for a signed-in account** (`src/components/echo/account-host.ts`, `src/lib/echo/orchestrator`, `src/lib/sync/engine.ts`):

1. The person types, reviews, and confirms. Confirmation, editable words, the review, separate health and diary permissions and the 15-minute approval are unchanged.
2. The account host asks the server for the controls again. Saving and this input must be on, and the recovery count must be the one the proposal was made under.
3. A sync runs: this device's pending edits go, other devices' saves come.
4. In the tab that syncs the account, with sync held still (`SyncEngine.exclusive`), Echo applies the approved proposals to a working copy of the account (`createScratchChronicle`, the store's own actions), and every write is read back field by field.
5. The copy, one receipt per proposal, the recovery count and the approval's time go to `echo_commit`. If no answer arrives, the identical request is sent up to twice more; the server applies an operation at most once.
6. A save the server took is folded into the account three ways, as another device's save would be. Edits made meanwhile are kept and pushed after. The records written are read back from the cloud (`chronicle_records`); only a matching record is "Verified in your account".
7. If another device saved first, the same words are worked out again on the records as they are now, with the same request id, so each change keeps its operation id. The earlier yes carries over only when every approved change is the same addition to the same record: 180 + 30 + 45 minutes is 255. Otherwise the new review is shown and the person confirms again. A restore, or an expired approval, always needs a fresh confirmation.

Echo saves for signed-in accounts are online-only. A tab that doesn't sync the account, a device offline or still sending, and an account waiting on a sync decision are refused, and the workspace says what to do. The words stay on screen.

**Runtime controls in the app** (`src/lib/runtime-features.ts`, `src/components/features/runtime-features.tsx`): the app asks once on open, again when it comes back on screen (at most once a minute), on reconnect, on a live settings or role change, and on every Echo open and save. It never polls on a timer. Unknown means off. An offline device keeps what the page already had. The server enforces Echo saving and the typed and voice inputs on every save. The audience and Focus controls only decide what the app offers, and a modified client could ignore them. Focus has no server switch.

**Elsewhere**:

- The demo's bottom sector of the dock opens a help panel: how DoOrDie works, the Daily Capture, Echo and Focus walkthroughs, and sign-in or sign-up. No feedback form, no messages, no counts, no requests. The wheel's geometry is unchanged (`src/components/help/demo-help.tsx`).
- Tag Manager never shares a page with the app (`src/lib/analytics-isolation.ts`).
- Focus credits are read back by the days they touched (about 0.7 KB) instead of the whole account, with the whole-account read as the fallback on a project without the migration.
- `NEXT_PUBLIC_ECHO_MODE` gains `on`. Unknown values stay off, and `on` is never a default.
- CI: the quality job runs for any change to `src`, `supabase`, `tests`, `scripts` and the build config, and runs `npm run test:db`.

## Tests

All run on the integrated tree. "Real Postgres" is PGlite (Postgres compiled to WebAssembly) running the real schema, migrations, functions and RLS. It isn't a hosted Supabase project: in the browser suites, `scripts/mock-supabase.mjs` stands in for PostgREST, GoTrue and Realtime.

| Kind | Suite | Result |
|---|---|---|
| Type check, lint | `npx tsc --noEmit`, `npm run lint` | Pass |
| Unit, including FLOW's presentation tests (`flow-echo`, `flow-focus`) and the corpus scope check | `npm test` | 1036/1036 |
| Real Postgres | `npm run test:db`: 13 SQL suites, the migrations applied twice, the Echo release checks with the adversarial and disaster-recovery cases | 13/13; six guards each removed on purpose, each removal caught |
| Browser, real Postgres behind the mock HTTP layer, headless Chromium | release 20/20, echo 25/25, echo lab 15/15, focus 15/15, dock 18/18, accounts 24/24, admin (with Data Guardian) 37/37, theme 16/16, popups 13/13, intent 18/18, loaders 23/23, home 19/19, creator 10/10 | 253/253 |
| Production build and SEO audit | `npm run build`; `npm run seo:audit:local` | Pass; 30 URLs, 0 failures, 0 warnings |
| Bundle, against `main` (`cbfe822`) built the same way | `next build` route tables and every client chunk | First-load JS shared by all unchanged at 104 kB; no route's first-load JS grew (36 read 1 kB less at the table's resolution). All client chunks together: +49.7 KB raw, +18.3 KB gzip, in the lazily loaded Echo and Admin code |
| Devices | None | No Safari, iOS, Android or real microphone was available here. Firefox and WebKit aren't installed in this sandbox |

What the release suite (`tests/e2e/release.e2e.mjs`) proves in the browser, on FLOW's screens: controls off by default; the Admin Center card turns them on, audited; a staff account's typed save is verified from the cloud; a double press sends one commit; a lost answer is retried and shown as already recorded; two devices end on 255 with the "records had changed" note; a second tab refuses; switching saving off mid-review stops Save with the words kept; a restore before Save forces a fresh confirmation; no answer at all is "Not confirmed yet", then Check again saves once; an approval two days old, a copy reaching beyond its change and a voice save with voice off are each "Nothing was saved" with their reason; a save whose read-back finds another change is "Saved, but a record changed at the same time"; one whose read-back doesn't come is "Saved to your account"; direct calls with the account's own token (a made-up count, an old approval, an out-of-scope copy, malformed operations) change nothing; on a phone the review, a verified save and a refusal fit; a student outside the cohort gets Focus but not Echo, and the server refuses a forged save from them; Focus off removes it from the dock; the demo sends nothing; Tag Manager stays out of the app's page.

## Known limits

- Exactly-once is not claimed. What is shown is at most once per operation: the same change from the same request is saved once, whatever the presses, retries, tabs or devices. A save can fail and need another press. A request whose answers are all lost ends as "Not confirmed yet", and Check again shows whether it landed. Two separate requests that say the same thing are two operations; the workspace flags the same words said again within minutes.
- The server authorises, bounds and records an Echo save, but it doesn't re-derive the change from the words. A client can still change the records its operations name, exactly as it already can through the ordinary sync save. The trust boundary is set out in SECURITY_AND_PRIVACY.md.
- The approval's time and the recovery count are the client's word. The server refuses any count but the account's own and any time more than a day from its clock; within that, an honest app's own 15-minute limit applies.
- Two truly simultaneous database transactions weren't run (PGlite has one connection). Serialisation rests on the account row's lock and the receipts' primary key.
- The staff cohort is every account with an Admin Center role. A Super Admin account opens the Admin Center, not the app, so the cohort is tried from Admin or Moderator accounts. There is no student allowlist.
- Turning Focus off hides it. A session already going on a device finishes and is kept. No automated test covers that path; it was checked by reading the code.
- Focus history has no bound in the account's snapshot (about 0.95 KB per credited session).
