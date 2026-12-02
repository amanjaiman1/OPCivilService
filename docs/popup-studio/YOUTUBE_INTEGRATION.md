# Popup Studio: YouTube videos

## In the editor

- `parseYouTubeUrl` (`src/lib/popups/youtube.ts`) accepts youtube.com
  (watch, shorts, embed, live) and youtu.be links, reads `t=`/`start=` as the
  start time, and refuses anything else (other hosts, credentials in the URL,
  ports). Only the 11-character id, the start and whether it's a Short are
  stored.
- `GET /api/admin/popups/youtube?id=` asks YouTube's public oEmbed endpoint
  about the id (`src/lib/popups/server/youtube-check.ts`). The address is built
  from the id alone; nothing an administrator types is fetched. Answers: known,
  unavailable (404), not embeddable (401/403), or unknown.

## In the app (`src/components/popups/youtube-video.tsx`)

- Nothing loads from YouTube until the student presses play, unless the
  campaign chose the YouTube thumbnail as its poster (loaded with
  `referrerPolicy="no-referrer"`). The editor warns about that choice.
- Pressing play shows what playing means (a connection to YouTube, which may
  set cookies) with **Play the video**, **Open on YouTube** and **Don't ask
  again on this device** (`localStorage`, `doordie:popups:youtube-ok:<scope>`).
- The player is an iframe our code builds: `https://www.youtube-nocookie.com/embed/<id>`
  with `enablejsapi=1`, `origin`, `playsinline=1`, `rel=0`, `autoplay=1` and
  `start`. Attributes: `referrerpolicy="strict-origin-when-cross-origin"` (the
  Admin Center's `same-origin` policy would otherwise send no referrer, which
  YouTube answers with error 153), and
  `sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation"`.
- YouTube's IFrame Player API (`https://www.youtube.com/iframe_api`) loads once,
  after play, and attaches to the existing iframe. Its events become
  `video_started` and `video_ended`; errors 2, 5, 100, 101, 150 and 153 become
  a plain message with **Watch on YouTube**. If the API script is blocked,
  the video still plays and only the press of play is recorded.
- The video pauses when the tab is hidden and stops when the popup closes.

## Content Security Policy (`next.config.mjs`)

Two additions only: `https://www.youtube-nocookie.com` in `frame-src`, and
`https://www.youtube.com` in `script-src` (the API loader and the widget script
it injects from `/s/player/…`). `tests/popups-csp.test.ts` checks both.

## Verified, and not

- Verified in Chromium against the mock (`tests/e2e/popups.e2e.mjs`), with a
  stand-in for the IFrame API: nothing contacts YouTube before play, the
  consent panel, the privacy-enhanced embed address and referrer policy,
  start and end recorded, error 150 shown with the link and recorded.
- From this sandbox, the real embed and API reached `ready`, but `playVideo()`
  returned error 150 with YouTube's "Sign in to confirm you're not a bot" page.
  **Real playback has not been verified.** Check it once in production with a
  public, embeddable video, on a phone and a computer.
