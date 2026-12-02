# Popup Studio: deployment

## Order

1. **Back up** (Data Guardian or a Supabase backup) before any migration.
2. **Run the migration** `supabase/migrations/20261226120000_popup_studio.sql`
   in the Supabase SQL Editor (or `supabase db push`). It's additive and can run
   again safely. It needs the earlier migrations, including
   `20261225120000_data_guardian.sql`.
3. **Check** in the SQL Editor:
   ```sql
   select id, public, file_size_limit from storage.buckets where id = 'platform-popup-media';
   select * from public.platform_popup_config;
   select public.platform_role_permissions('admin');
   ```
   The bucket is public with 2097152; the config has one row; Admin's list
   includes `popups.manage`.
4. **Environment**: `SUPABASE_SERVICE_ROLE_KEY` must be set on the server for
   image uploads (it already is for other Admin features). Nothing else is
   new.
5. **Deploy the app.** The app works before the migration too: the popup host
   finds no functions and shows nothing; Popup Studio's pages show the error.
6. **Verify** with a test account:
   - Popup Studio appears under Publishing for an Admin, not a Moderator.
   - Create a draft from a template, upload an image, send a test to the test
     account, open the app as it: the test appears at a calm moment.
   - Publish a campaign to chosen accounts, open the app: it appears once.
   - Play a public YouTube video in it (not verifiable from the build sandbox).
   - Pause every popup as a Super Admin and resume.

## Security headers

`next.config.mjs` adds `https://www.youtube-nocookie.com` to `frame-src` and
`https://www.youtube.com` to `script-src`. Nothing else changes.

## Workflows

No GitHub workflow changes. Upkeep (old receipts, unused images) runs from the
Popup Studio list page, at most every 6 hours.
