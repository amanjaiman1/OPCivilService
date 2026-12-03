# Echo & Focus: the owner's guide

Every step here is the owner's. The agent ran no SQL on any hosted project, changed no Vercel variable and turned nothing on.

## 1. Deployment order

1. **Supabase first.** Run the migration before any build of this branch reaches users (section 2). It only adds: older app versions never call the new functions, and they ignore the new live-update area.
2. **Then merge and deploy** with the build variables as they are today. In production, with nothing set, Echo is off for accounts. Every runtime control starts off.
3. **Then turn things on, one stage at a time** (section 4).

If the build reaches production before the migration has run, signed-in accounts can't read their controls. Echo and Focus then stay hidden for them, so nothing breaks open. If production already had `NEXT_PUBLIC_FOCUS_MODE=on`, signed-in students lose Focus until the migration has run and Admin Center → Focus Mode is switched on.

## 2. Supabase

In the Supabase dashboard → SQL Editor, run the whole file:

```
supabase/migrations/20261227120000_echo_focus_release.sql
```

It needs every earlier migration in `supabase/migrations/` (the last one before it is `20261226120000_popup_studio.sql`). It is safe to run twice. Then check it, read-only:

```sql
select public.platform_settings_current() -> 'echo_audience' as audience,      -- "off"
       public.platform_settings_current() -> 'echo_execution' as saving,       -- false
       public.platform_settings_current() -> 'focus_enabled' as focus,         -- false
       to_regclass('public.echo_receipts') as receipts,                        -- echo_receipts
       to_regclass('public.chronicle_recovery_marks') as recovery_marks,       -- chronicle_recovery_marks
       has_function_privilege('anon', 'public.echo_commit(jsonb,bigint,jsonb,text,integer,text,bigint)', 'execute') as anon_can_save;  -- false
```

No service-role key is involved anywhere in this release. Every call the app makes uses the signed-in student's own session.

## 3. Vercel

The build variables decide what a deployment can offer. The Admin Center decides who gets it. Changing a variable needs a redeploy, and open tabs keep their old build until they reload.

| Variable | Values | Effect |
|---|---|---|
| `NEXT_PUBLIC_FOCUS_MODE` | `on`, `demo`, `off` | `on`: Focus can be offered to signed-in accounts (they also need Admin Center → Focus Mode). Unset in production: off |
| `NEXT_PUBLIC_ECHO_MODE` | `on`, `demo`, `off` | `on` (new): the demo, and signed-in accounts the Admin Center allows. `demo`: the demo only. Unset in production: off. Any other value is off, with a build warning |
| `NEXT_PUBLIC_ECHO_VOICE` | `en`, `off` | `off`: no speech runtime is built, no microphone permission is served (`microphone=()`), and typing still works. Unset: English wherever Echo is offered, including the demo |

Previews: with nothing set, a Vercel Preview gets Focus and Echo for the demo only, because a preview may share the production database. Keep it that way unless the preview has its own Supabase project.

To see what a combination ships before setting it: `VERCEL_ENV=production NEXT_PUBLIC_ECHO_MODE=on NEXT_PUBLIC_ECHO_VOICE=off node scripts/rollout-matrix.mjs --current`.

## 4. The rollout stages

Admin Center → **Platform settings** → **Echo and Focus**. Each change is checked by the database and written to the audit log with its old and new value. Open apps hear of it within seconds.

| Control | Options | Enforced by |
|---|---|---|
| Who sees Echo | Nobody, Staff only, Everyone | The app; the server also refuses a save from an account outside the audience |
| Typed entry | On / off | The server, on every save |
| English voice | On / off | The server, on every save |
| Saving to accounts | On / off | The server, on every save, at once |
| Focus Mode | On / off | The app only: it hides Focus. It isn't a server barrier |

**Before stage 1, the Preview check** (once, on a Preview with its own Supabase project, never the production database): run the migration there, set `NEXT_PUBLIC_FOCUS_MODE=on`, `NEXT_PUBLIC_ECHO_MODE=on` and `NEXT_PUBLIC_ECHO_VOICE=off` for Preview, and redeploy. Make yourself Super Admin (`docs/ADMIN_SETUP.md`) and give a second test account the Moderator role. Then:

1. Switch Focus Mode on. As the test student, run a short countdown, finish it, add it to the journal, and wait for "Confirmed: the cloud copy of your journal holds this session's minutes".
2. Switch Who sees Echo to Staff only, with Typed entry and Saving to accounts on. As the Moderator account, type "Today I studied Polity for 1 hour" in Echo and save. The outcome should say "1 change verified in your account". Daily Journal should show the hour, and so should a second browser after it syncs.
3. On two browsers signed in as the Moderator, read "Yesterday I studied 30 more minutes of Polity" on one and "Yesterday I studied 45 more minutes of Polity" on the other, then save both. Yesterday's Polity time should grow by 75 minutes in total, whichever saves first.
4. Switch Saving to accounts off while a review is open: Save waits, with "Saving with Echo is paused". Switch it back on.
5. In the SQL editor, read-only: `select count(*) from public.echo_receipts;` matches the number of changes saved.

**Stage 1, Focus for registered students.** Set `NEXT_PUBLIC_FOCUS_MODE=on` for Production, redeploy, then switch Focus Mode on.

**Stage 2, typed Echo for a cohort.** Set `NEXT_PUBLIC_ECHO_MODE=on` and `NEXT_PUBLIC_ECHO_VOICE=off` for Production and redeploy. Then: Who sees Echo → Staff only, Typed entry on, Saving to accounts on. The cohort is every account with an Admin Center role. A Super Admin opens the Admin Center rather than the app, so the team tries Echo from Admin or Moderator accounts. A Moderator can also moderate reviews, so give the role only to team members.

**Stage 3, typed Echo for everyone.** Move to it after stage 2 has run for a week or more with:

- no save reported as saved that the cloud doesn't hold (none "Didn't read back as approved" or "Conflict" left unexplained in the team's own use);
- no duplicated change (spot-check the receipts against the journal);
- receipts growing at the expected pace (`select count(*), max(committed_at) from public.echo_receipts;`).

Then Who sees Echo → Everyone.

**Stage 4, English voice for approved devices.** Only after the voice test in section 8 passes. Set `NEXT_PUBLIC_ECHO_VOICE=en` (or unset it), redeploy, then switch English voice on. Voice is offered only on devices whose browser passes Echo's own capability check (WebGPU or WebAssembly, enough memory). The model, about 79 MB, downloads from the model host the first time a student presses Download.

**Stage 5, other languages.** Not available. No variable or setting turns on Hindi or Hinglish voice. Typed Hindi and Hinglish text is read as before.

## 5. Emergency disable

Fastest, seconds, no deployment: Admin Center → Echo and Focus → **Saving to accounts** off. From that moment the server refuses every Echo save, including from tabs that were already open with an approval on screen. Open apps hear of it and Save waits. Then set **Who sees Echo** to Nobody to hide the workspace. **Focus Mode** off removes Focus from the dock; a session already running on a device finishes and is kept.

If the Admin Center itself is unreachable, the same switch in the SQL editor takes effect for the next save. It isn't written to the audit log, so use it only then:

```sql
insert into public.platform_settings (key, value) values ('echo_execution', 'false'::jsonb)
on conflict (key) do update set value = excluded.value, updated_at = now();
```

At build level, set `NEXT_PUBLIC_ECHO_MODE=off` (or `NEXT_PUBLIC_FOCUS_MODE=off`) and redeploy, or use Vercel's Instant Rollback to the previous deployment.

## 6. Rollback

- **App:** Vercel Instant Rollback to the deployment before this release, or revert the PR. The previous app never calls the new functions.
- **Database:** leave the migration in place. It only adds, and the previous app works with it. Removing it isn't needed; if you want it gone anyway, after the app has been rolled back:

```sql
drop trigger if exists chronicle_sync_events_mark_recovery on public.chronicle_sync_events;
drop function if exists public.chronicle_mark_recovery();
drop function if exists public.echo_commit(jsonb, bigint, jsonb, text, integer, text, bigint);
drop function if exists public.chronicle_records(text[]);
drop function if exists public.platform_my_features();
drop function if exists public.platform_features_for(uuid);
drop table if exists public.echo_receipts;
drop table if exists public.chronicle_recovery_marks;
```

Students' records stay in `chronicle_state` throughout. An Echo save is an ordinary change to them, and a rollback keeps it.

## 7. Tag Manager (container GTM-WMRWPLMS)

The app keeps the container out of its own pages (`src/lib/analytics-isolation.ts`). Configure the container so that a future mistake in the app still can't send a private page:

1. Create a trigger exception named "Private pages": Page Path matches RegEx
   `^/(dashboard|journal|subjects|revision|roadmap|goals|habits|wellbeing|mocks|mistakes|current-affairs|books|diary|performance-review|knowledge-graph|coach|heatmap|announcements|settings|admin|login|signup|welcome|auth|forgot-password|reset-password)(/|$)`.
   Add it as an exception to every tag. The list is `PRIVATE_SEGMENTS` in the code, and a unit test keeps it in step with the app's folders.
2. Don't fire anything on History Change without that exception.
3. Keep GA4's Enhanced measurement → "Page changes based on browser history events" off. The site sends `virtual_page_view` itself (`docs/SEO_SETUP_GUIDE.md`).
4. Don't add tags that read form fields or page text.
5. Check it in Tag Manager's Preview mode: open a public page, accept cookies, then press Sign in. The debugger should lose the page (a full page load), and the sign-in page should have no container.

## 8. The voice test (before stage 4)

The release blockers set the bar (`docs/echo/RELEASE_BLOCKERS.md`): at least 90% of recordings giving exactly the right proposals, 95% of critical numbers and dates right, and no wrong valid proposal. Only synthetic speech has been tested so far.

- **Speakers:** at least six adults speaking Indian English, from different regions, men and women, each consenting in writing to the recordings being used for this test only.
- **Script:** 30 sentences each, covering durations ("two and a half hours", "forty-five minutes"), pages and counts ("page 230", "1.5 litres"), dates ("yesterday", "last Monday"), exam terms (Polity, Laxmikanth, DPSP, Fundamental Rights, GS2, CSAT, Prelims, Mains) and spoken corrections ("three hours, no, two").
- **Conditions:** slow, normal and fast speech; a quiet room, a fan or air conditioner, and street or café noise.
- **Devices:** Chrome on a Windows or macOS laptop, Safari on a Mac, Safari on an iPhone, and Chrome on a mid-range Android phone.
- **Also check on each device:** the model installs and starts; the microphone indicator goes off when Echo closes, the page is hidden or another page opens.

Record each device's results beside the earlier benchmarks in `docs/echo/FINAL_AUDIO_BENCHMARKS.md`. Turn English voice on only for a configuration that passes.
