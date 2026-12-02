# Popup Studio: media and storage

## The bucket

`platform-popup-media`, created by the migration: **public to read**, 2 MB per
file, `image/webp`, `image/png`, `image/jpeg` and `image/gif` only. SVG is never
accepted (it can carry script). There are **no storage policies** for
browsers: only the server writes, with the service role.

A private bucket with signed links was considered and rejected: an `<img>` in
the app can't send a bearer token, and signed links expire under a campaign
that runs for weeks. Images in a campaign are meant for every student anyway.
Hosted video was rejected for the free plan's storage and bandwidth; videos
come from YouTube.

## Uploading

1. The editor redraws photos at up to 1600 px as WebP (camera and location
   details are dropped); GIFs go unchanged and must be under 2 MB
   (`src/components/admin/popups/media-upload.ts`).
2. `POST /api/admin/popups/media` (`popups.manage`, body up to 2.9 MB) checks
   the type, the size and the file's first bytes against the type it claims,
   then stores it as `campaigns/<random uuid>.<ext>`.
3. `platform_admin_popup_media_add` records it. If recording fails, the file
   is deleted again.

A campaign stores the reference (`{ id, path, mime, width, height }`). The
schema accepts only paths matching `campaigns/<uuid>.(webp|png|jpg|gif)`, and
the app draws only such paths, from
`<NEXT_PUBLIC_SUPABASE_URL>/storage/v1/object/public/platform-popup-media/`.

## Cleaning up

`platform_admin_popup_maintain` (at most every 6 hours, started from the
Popup Studio list at most every 30 minutes per server instance) lists images
older than a day that no campaign, template or test uses. The server deletes
the files, then `platform_admin_popup_media_forget` forgets the rows, unless
something started using them meanwhile.

## Needs

`SUPABASE_SERVICE_ROLE_KEY` on the server. Without it uploads answer 503 and
everything else works.

## Backups

Data Guardian doesn't cover the bucket or Popup Studio's tables
([BACKUP_COVERAGE_MATRIX.md](../BACKUP_COVERAGE_MATRIX.md)).
