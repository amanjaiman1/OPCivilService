# Popup Studio: testing report

Run on this branch in the build sandbox (Linux, Node 22, Chromium from
Playwright) on 2 December 2026, against the local mock Supabase (PGlite with
every migration applied). Nothing here ran against a real Supabase project.

## Results

| Check | Result |
| --- | --- |
| `npm test` (unit, node:test) | 521 of 521 pass, including `popups-youtube`, `popups-content`, `popups-delivery`, `popups-shared`, `popups-api`, `popups-csp`, `platform-permissions-sql`, and the new Popup Studio assertions in `admin-api`, `live-updates` and `platform-roles` |
| `npm run test:db` | 14 of 14 suites pass, including `supabase/tests/popup_studio.sql` (15 sections), applying every migration twice |
| `npx tsc --noEmit` | No errors |
| `npm run lint` | No problems |
| `npm run check:classes` | No off-scale opacity utilities |
| `npm run build` | Succeeds |
| `npm run test:e2e:popups` | 13 of 13 scenarios pass (below) |
| `npm run test:e2e:dock -- --no-build` | 15 of 15 pass: the dock and the radial wheel behave as before |

While building the database tests, deliberately broken rules (delivery modes,
caps, claims, permissions) were each caught by them; that harness was
temporary and isn't in the branch.

## Browser scenarios (`tests/e2e/popups.e2e.mjs`)

1. Only Admins and Super Admins reach Popup Studio; a student, a Moderator and
   no session are refused; an Admin can't pause every popup, publish a critical
   campaign or save a `javascript:` link.
2. An Admin creates a campaign from a template in the editor; the draft saves
   itself (headline and an audience chosen by email); the preview frame shows
   the change.
3. Publishing through the dialog makes it live.
4. The student sees it at the next opening; the showing is confirmed once, with
   the platform; a reload and a later opening don't bring it back.
5. Shown again as a new version it returns (on a phone width, fitting it);
   Don't show again holds through the next version.
6. Two browsers of one account open at once: exactly one shows it, counted once.
7. Later snoozes it for 4 hours; a new opening doesn't show it.
8. A video: no request to YouTube before play; the consent panel; the
   privacy-enhanced embed address and referrer policy; start and end recorded.
9. Error 150 from the player: the message and Watch on YouTube; recorded.
10. Pausing every popup takes one off the screen; nothing appears while paused;
    resuming brings it back.
11. A test waits while a field has focus and the student types, appears after,
    and makes no receipt.
12. Results: reached 2 and impressions 2 across two versions, Don't show again
    1, figures shown with their definitions.
13. The popup at 320, 375, 390, 430, 768, 1024, 1440 and 1920 px in Lavender,
    Light, Dark and Crimson Liquid Glass: the dialog within the width, the close
    button on screen, no sideways scrolling, the theme applied.

The first full run failed in setup (the sleep check-in is a whole screen
before the app, so the test waited for the account menu too early); the test
was corrected and the next run passed all 13.

## Screenshots (`docs/popup-studio/evidence`)

40 files. Scenario 13's 32 (`matrix-*.jpg`) are the real dialog and renderer
on `/popup-preview`, not over the app's pages; the real app appears in
`app-*.png` (Lavender, 390 and 1440 px). Looked at by eye:
`admin-editor-1440.png`, `app-popup-390-lavender.png`,
`app-video-consent-1440.png`, `matrix-crimson-liquid-glass-320.jpg`,
`matrix-dark-1440.jpg`. The rest are checked only by scenario 13's
measurements, not reviewed by eye.

## Not run or not verified

- Real YouTube playback: from the sandbox, YouTube answered `playVideo()` with
  error 150 and its bot check. The player was driven by a stand-in.
- `npm run test:e2e` (accounts), `test:e2e:admin` and `test:e2e:theme`.
- Safari, Firefox and real phones (Chromium only).
- The native app.
- A real Supabase project: Storage uploads through Supabase itself, Realtime at
  scale, and the migration on production data.
