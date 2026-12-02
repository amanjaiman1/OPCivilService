# Popup Studio: the campaign editor

The editor is `/admin/popups/<id>` (`src/app/(product)/(admin)/admin/popups/[id]/page.tsx`).
Its parts live in `src/components/admin/popups/`.

## State and saving (`use-editor.ts`, `editor-state.ts`)

- The server's copy comes from `GET /api/admin/popups/:id` through `useAdmin`,
  so live updates and Refresh Data keep it current.
- The editor holds a separate **draft** and a **base**: the revision the draft
  builds on and the draft as last sent. "Unsaved" means draft ≠ base,
  compared as JSON with sorted keys, so the database's key order never reads as
  a change.
- **Drafts autosave** 4 seconds after the last change, at most once every 10
  seconds. The Admin API allows 120 changes per administrator per 10 minutes;
  a 429 makes the editor wait a minute. After a failure it tries again on the
  next change, or on **Try again**.
- Every save sends `expectedRevision`. If the server is at another revision it
  answers 409 and nothing is written. The editor then offers **Load their
  version** or **Keep mine and save over it** (a save with the newer revision).
  A newer version that arrives while nothing is unsaved here is taken quietly.
- A published, paused or ended campaign never autosaves. **Save changes…**
  saves in place, or saves and then calls `redistribute` with the saved
  revision.
- Unsaved changes are copied to `sessionStorage`
  (`doordie:popups:unsaved:<id>`) and offered back on the next visit in the
  tab. Closing or reloading the tab with unsaved changes asks first
  (`beforeunload`). Moving to another Admin Center page sends a draft's last
  changes.
- Publishing and tests save first (`flush`) and act on exactly the revision the
  server then holds. Every action carries a random `key`, so a retried request
  is harmless.

## Checks

`campaignProblems` (`src/lib/popups/schema.ts`) lists what must be fixed and
what's worth a second look; the Review section and the publish dialog show it.
The database checks the parts that matter to safety again
(`platform_popup_definition_problem`). Limits: 12 blocks, 4 questions, 2
images besides the main media, 30,000 bytes of JSON, button labels of 32
characters.

## The preview

`PopupPreview` (`preview.tsx`) frames `/popup-preview`, a page that renders
the real `Modal` and `PopupCard`. The frame is sized to 390 × 780 (phone),
820 × 1000 (tablet) or 1280 × 800 (desktop) and scaled to fit, so the dialog's
own media queries see the device width. The editor posts
`{ type: "doordie:popup-preview", definition, priority, theme, … }` to it; the
frame accepts messages only from its parent on the same origin, parses the
definition like any campaign, and posts back what a button would do. Nothing
in the preview is sent or recorded. `/popup-preview` isn't indexed and can't
be framed by another site (`frame-ancestors 'self'`).

## Images (`media-upload.ts`)

Photos are redrawn in the browser at up to 1600 px and saved as WebP (JPEG or
PNG where the browser can't write WebP), which also drops camera and location
details. GIFs go unchanged and must be under 2 MB. The file is sent as base64
to `POST /api/admin/popups/media`. See [MEDIA_AND_STORAGE.md](MEDIA_AND_STORAGE.md).

## Accounts by email

The audience picker searches `GET /api/admin/users?q=` (Admins and Super
Admins have `users.read`) and stores account ids only.
