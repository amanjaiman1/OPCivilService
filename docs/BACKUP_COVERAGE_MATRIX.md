# Backup coverage matrix

What exists to bring data back, for each kind of data DoOrDie keeps. "Data
Guardian" means the encrypted nightly copy in Google Drive
([DATA_GUARDIAN_ARCHITECTURE.md](DATA_GUARDIAN_ARCHITECTURE.md)).

The project is on the Supabase **Free** plan, which has no automatic
database backups and no point-in-time recovery, and Supabase's database
backups never include Storage objects anyway
([Supabase: database backups](https://supabase.com/docs/guides/platform/backups)).
Supabase automatically backs up Pro, Team and Enterprise projects only, and
recommends that Free projects export their data regularly with the Supabase
CLI's `db dump` and keep the copies off-site. No such export is set up for
DoOrDie. So for everything below that Data Guardian doesn't cover, losing the
project means losing the data.

## Summary

| Data | Backed up by | Restorable through |
| --- | --- | --- |
| Students' preparation snapshots (`public.chronicle_state`) | **Data Guardian**, plus the in-database recovery copies, plus the student's own downloads | Admin Center Data Guardian, Restore from file, SQL Editor |
| The other 43 tables in `public` (40, plus Release Studio's 3 once its migration is applied) | Nothing | — |
| Sign-in identities (`auth` schema) | Nothing | — |
| Storage files (attachments, feedback screenshots, Popup Studio images) | Nothing | — |
| Project configuration (Auth settings, keys, Vercel variables) | Nothing; keep notes | Re-entered by hand |

## Student data

`public.chronicle_state` holds one row per account: the whole snapshot
(`SNAPSHOT_KEYS` in `src/lib/store.ts`): profile, subjects, journal, mocks,
revisions, current affairs, mistakes, habits, sleep, exercise, life log,
goals, books, milestones, reflections (Personal Diary), reviews, topic links,
selection, accomplished days, file descriptions, roadmap plans, Study Coach
history, appearance, the sleep prompt, notification preferences.

| Copy | Where | How far back | Survives losing the project? |
| --- | --- | --- | --- |
| Data Guardian backup | Google Drive, age post-quantum encrypted | Every backup ever made (never deleted) | **Yes** |
| Server-side recovery copies (`chronicle_state_history`) | Same database | The newest few per account: checkpoints at most daily, plus copies kept before every replace and restore | No |
| This device's safety copies | The browser's storage | The newest two, taken before a restore from file or a cloud removal | Only on that device |
| "Download my data" file | Wherever the student saved it | When they made it | Yes, if they kept it |

Not in the snapshot, so not in any backup: the per-device notification log
(`notifyLog`, deliberately device-only) and the bytes of attached files
(only their descriptions are in the snapshot).

**Recovery point.** Once nightly backups are scheduled (21:47 UTC), up to a
day of work can be lost. Devices with unsynced work merge it on their next
sync. As of this change the schedule is **not confirmed active**: one manual
production backup has succeeded; no scheduled run has been seen
([RECOVERY_TEST_RESULTS.md](RECOVERY_TEST_RESULTS.md), "Production status").

## Every table in `public`

41 tables: 3 from `supabase/schema.sql`, 38 from the migrations.

| Table | Holds | Covered | If lost |
| --- | --- | --- | --- |
| `chronicle_state` | Every student's snapshot | **Data Guardian** | Restore from a backup |
| `chronicle_state_history` | Server-side recovery copies | No | Older recovery points gone; Data Guardian still has its own |
| `chronicle_accounts` | Which accounts were ever set up | No | "Missing snapshot" detection starts over |
| `chronicle_sync_events` | Each account's sync trail | No | History of saves gone |
| `chronicle_holds` | Destructive saves waiting for confirmation | No | Pending holds gone; devices still hold their data |
| `chronicle_push_subscriptions` | Devices that accept notifications | No | Students allow notifications again |
| `chronicle_push_log` | Notifications sent | No | — |
| `chronicle_sleep_push_actions` | Answers given from a sleep notification | No | Those answers, if not yet merged |
| `platform_admin_memberships` | Who holds a role | No | Bootstrap again ([EMERGENCY_ADMIN_RECOVERY.md](EMERGENCY_ADMIN_RECOVERY.md)); grant others again |
| `platform_admin_audit_log` | Every administrative action | No | Audit history gone |
| `platform_settings` | Platform settings | No | Defaults; set them again |
| `platform_reviews` | Reviews | No | Published reviews gone |
| `platform_review_revisions` | Review edit history | No | — |
| `platform_review_consent_events` | Consent history for reviews | No | Consent records gone |
| `platform_review_invitations` | Review invitation state | No | Invitations start over |
| `platform_feedback` | Feedback messages | No | Gone |
| `platform_feedback_notes` | The team's private notes | No | Gone |
| `platform_crash_reports` | Crash reports | No | Gone |
| `platform_announcements` | Announcements | No | Gone |
| `platform_announcement_reads` | Who read which | No | — |
| `platform_changelog_entries` | The public changelog | No | Gone; the git history of the app still describes releases |
| `platform_attention_seen`, `platform_attention_versions` | "Needs attention" read state | No | — |
| `platform_last_active` | Last visits | No | — |
| `platform_sync_usage`, `platform_usage_batches`, `platform_usage_totals`, `platform_snapshot_sizes` | Resource usage figures | No | — |
| `platform_dg_backups` | The Admin Center's backup history | No | Import the backups again from Drive |
| `platform_dg_reports` | Signed status reports | No | — |
| `platform_dg_recoveries` | Recovery audit | No | Recovery history gone |
| `platform_dg_config` | Monitoring settings | No | Set them again |
| `platform_popup_campaigns` | Popup Studio campaigns, with totals kept after compaction | No | Campaigns gone; write them again |
| `platform_popup_revisions` | Copies of what students saw | No | — |
| `platform_popup_receipts` | Who was shown which campaign, and what they did | No | Figures gone; students may see a campaign again |
| `platform_popup_responses` | Answers to polls and questions | No | Answers gone |
| `platform_popup_templates` | Templates the team saved | No | Save them again |
| `platform_popup_media` | Uploaded images' records | No | Images can't be cleaned up automatically |
| `platform_popup_test_accounts` | The test list | No | Add them again |
| `platform_popup_tests` | Tests sent, for a day | No | — |
| `platform_popup_config` | The global pause and delivery limits | No | Defaults (not paused); set them again |
| `platform_discover_releases` | Release Studio's releases and their working copies (Project DISCOVER; migration `20261228120000_discover_release_studio.sql`, not applied anywhere yet) | No | Releases gone; students see none. Import a downloaded working copy or revision (Release Studio → Publication → Download) and publish again |
| `platform_discover_revisions` | Every published revision, frozen (what students read) | No | Revision history gone; the downloaded revision files are the off-site copy |
| `platform_discover_insights` | A 10-minute cache of Release Studio's figures | No | Nothing: the figures are counted again from `chronicle_state` |

## Outside `public`

| Data | Covered | If lost |
| --- | --- | --- |
| `auth.users` and the rest of Supabase Auth (identities, sessions, factors) | No | Everyone signs up again with **new** UUIDs; old snapshots can't be matched to people from the backups alone ([DISASTER_RECOVERY_RUNBOOK.md](DISASTER_RECOVERY_RUNBOOK.md), scenario 4) |
| Storage bucket `chronicle-attachments` (journal and diary attachments) | No | Entries come back from a snapshot; their files don't. Recovery previews count the attachment references missing from Storage |
| Storage bucket `platform-feedback` (feedback screenshots) | No | Gone |
| Storage bucket `platform-popup-media` (Popup Studio images, public) | No | Campaigns show no image until uploaded again |
| Auth settings: site URL, redirect URLs, email templates, providers | No | Keep a note; re-enter |
| API keys, Vercel environment variables | No | New keys from the new project; re-enter |
| Data Guardian's own setup (Mac setup folder, GitHub secrets and variables) | The owner's offline copies | [DISASTER_RECOVERY_RUNBOOK.md](DISASTER_RECOVERY_RUNBOOK.md), "What the owner must have" |

## Closing the gaps

Listed in [DATA_GUARDIAN_PROMPTS.md](DATA_GUARDIAN_PROMPTS.md), prompt 2: an
encrypted identity map (account UUID, email, creation time), selected
platform tables, Storage objects, and a rehearsed rebuild into a new project.
Each needs the owner's approval, because it widens what Data Guardian reads
and stores.
