# Popup Studio: security review

Reviewed against the code on this branch. Each risk, what stops it, and where.

| Risk | What stops it | Where |
| --- | --- | --- |
| Script in a campaign (XSS) | No HTML anywhere. Text is parsed into React text nodes; only `**bold**`, `*italic*`, lists and links are understood. Unknown fields are dropped. | `src/lib/popups/text.ts`, `schema.ts`, `popup-blocks.tsx` |
| Dangerous links | Buttons come from a fixed list of actions. External links must be `https://` with no credentials; internal ones are feature keys mapped to fixed routes. Checked by the API, again in SQL, and again when drawn. | `actions.ts`, `links.ts`, `platform_popup_action_problem` |
| A student reading or changing someone else's popups | Student functions take no account id: they use `auth.uid()`. Tables are closed to clients. | migration, section 6 and 8 |
| An administrator going beyond their role | Every Admin API route names a permission, checked by the dispatcher, and every database function checks it again. Critical campaigns and the global pause are Super Admin only. | `admin-routes.ts`, `platform_assert` |
| A malicious upload | Raster types only (never SVG), 2 MB, the first bytes must match the type, random file names, written by the server with the service role; no storage policies for browsers. | `admin-routes.ts` (`parseUpload`, `looksLikeImage`) |
| Fetching attacker-chosen URLs from the server (SSRF) | The only outbound request is YouTube's oEmbed endpoint, built from a validated 11-character id. | `youtube-check.ts` |
| The preview page misused | `/popup-preview` accepts messages only from its parent window on the same origin, parses them like any campaign, fetches nothing, and can't be framed by other sites (`frame-ancestors 'self'`). | `preview-frame.tsx`, `next.config.mjs` |
| The YouTube player | Built by our code from the id; privacy-enhanced domain; sandboxed iframe; loaded only after the student chooses to play; CSP allows only `www.youtube-nocookie.com` frames and `www.youtube.com` scripts. | `youtube-video.tsx`, `next.config.mjs` |
| Overwriting someone else's work | Saves carry the expected revision; actions carry an idempotency key and, for publishing, the revision that was reviewed. | `platform_admin_popup_save`, `_action` |
| Spamming students | One popup per opening, daily caps and a gap between popups, enforced in the database under a per-account lock; the global pause. | `platform_popup_capped`, `platform_popup_claim` |
| Abuse of the Admin API | The existing mutation limit (120 changes per administrator per 10 minutes) and body size limits. | `admin-api.ts` |
| A broken campaign breaking the app | An error boundary around the host renders nothing; definitions are parsed again before drawing. | `popup-host.tsx` |

## Accountability

Every create, edit (drafts at most once per 10 minutes per administrator),
publish, schedule, pause, resume, end, archive, restore, show again, delete,
test, test-list change, template change, global pause and limit change is in
the audit log with the actor and, where asked, a reason.

## What's left

- Images in the bucket are public to anyone who has the address (random
  UUID names). Don't upload anything private.
- The platform a device reports (web, installed app, Android, iPhone) is
  self-reported; it narrows an audience, it doesn't secure anything.
- Written answers are stored as typed (up to 500 characters). Results show
  them without names, but a student could write their own name.
- Real YouTube playback wasn't verified from the sandbox (see
  [YOUTUBE_INTEGRATION.md](YOUTUBE_INTEGRATION.md)).
