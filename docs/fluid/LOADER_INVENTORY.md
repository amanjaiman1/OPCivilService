# Project FLUID: loader inventory

Every loading indicator found in the repository at `main` `2760d95`, what it waited for, what it was, and what it is now. The search covered `BootRing`, `BootScreen`, `PageLoading`, `AdminLoader`, `RouteTransition`, `RouteProgressHold`, `beginRouteTransition`, `Loader2`, `LoaderCircle`, `animate-spin`, `animate-pulse`, `Skeleton`, `loading-dots`, `boot-ring`, `route-progress`, every `loading.tsx`, every `Suspense` fallback, every `aria-busy` and `role="status"`, every button whose words change to "…ing…", and `.lottie`.

Each occurrence was classified by what it does. A spinning or pulsing element that meant "wait" was replaced; a determinate bar, an idle refresh icon or a decorative animation was left alone.

**Loaders now:** Liquid Ripple (full screen, no workspace yet) and Three-Body (everything else), from `src/components/ui/loaders/`.

**Verification:** `loaders e2e` is `npm run test:e2e:loaders` (production build, mock Supabase), which checks the loader itself, frame by frame. `accounts`, `admin` and `popups` (with a scenario number where there is one) name existing suites, all passing on this branch, that use that screen; they show the screen still works, not that the loader was watched. `unit` is `tests/loaders.test.ts`; a still or recording is in `docs/fluid/evidence/`; "review" means checked in the code only.

## Full screen: no workspace yet (Liquid Ripple)

| # | Where | Waiting for | Was | Now | Verified |
|---|---|---|---|---|---|
| 1 | `components/account/require-account.tsx` | Demo or not decided; the account check; an admin being sent to the Admin Center ("Opening the Admin Center…") | Gradient ring (`BootRing`) | `BootScreen`: ripple, DoOrDie, MAKE EVERY DAY COUNT, message | loaders e2e (cold start before hydration, four themes, hand-over to the workspace); stills `ripple-*` |
| 2 | `components/account/account-session.tsx` | The account loading ("Loading your chronicle…"); signing out ("Signing out…") | Gradient ring | `BootScreen`, same ripple carried on from #1 | loaders e2e (no ripple left with the workspace); accounts |
| 3 | `components/sleep/sleep-gate.tsx` | This device's records (`!mounted \|\| !hydrated`); the sleep prompt's code | Gradient ring, twice | `BootScreen`, keeping the last message | loaders e2e (cold start passes through it); accounts |
| 4 | `app/(product)/(auth)/layout.tsx` | The sign-in pages' own session check; leaving after sign-in | Gradient ring | `BootScreen delay`: shown only after 200ms | loaders e2e (sign-in page shows no loader) |
| 5 | `components/demo/demo-session.tsx` | The demo account being prepared ("Opening the demo…") | Gradient ring | `BootScreen` | loaders e2e (demo opens through the start-up screen) |
| 6 | `components/admin/admin-root.tsx` | The Admin Center's access check ("Checking your access…"); signing out | Gradient ring | `BootScreen` | loaders e2e; still `admin-checking-access` |

## Page and section waits (Three-Body)

| # | Where | Waiting for | Was | Now | Verified |
|---|---|---|---|---|---|
| 7 | `components/layout/route-transition.tsx` (`RoutePending` in `topbar.tsx`) | A page change longer than 120ms, before the new page commits | 3px accent bar along the top (`.route-progress`) | Three-Body small (24px) in the top bar's free space, phones and computers | loaders e2e (quick, slow, rapid taps, back and forward, palette, refused, phone); stills `nav-desktop-top-bar*`, `nav-phone-top-bar`; recording `nav-desktop-slow-change.webm` |
| 8 | `components/admin/admin-shell.tsx` (new) | An admin page change | Nothing | The same lifecycle and loader, in the admin header's fixed slot | loaders e2e; still `admin-nav-header` |
| 9 | `components/ui/loading.tsx` `PageLoading` (`app/(product)/(app)/loading.tsx`) | The next page's code or data after commit | Three dots, hidden below `lg` | Three-Body 35px in the content area, phones too; "Still loading the page…" after 3s; top bar gives way | loaders e2e (desktop and phone, one loader at a time); stills `page-waiting-*` |
| 10 | `components/ui/loading.tsx` `Loading` (20 pages when `!hydrated`; Suspense fallback in journal, journal history, roadmap) | This device's records | Gradient ring in the content area | Three-Body 35px; "Still loading your records…" after 3s | unit; review |
| 11 | `app/(product)/(admin)/admin/loading.tsx` | An admin page's code | Admin pill with a CSS spinner | Three-Body section, "Loading Admin Center…", holds the page change | unit; review |
| 12 | `components/admin/admin-shell.tsx` (compact `AdminLoader`) | Admin data still loading | Pill with a CSS spinner, also during refresh | Three-Body chip while loading only; gives way to a section loader (`:has()`); a refresh is announced in a hidden status instead | loaders e2e (Popup Studio list, refresh); admin 26 to 28 |
| 13 | `components/admin/ui.tsx` `LoadingRows` (access, announcements, audit, changelog, Data Guardian pages, Popup Studio list…) | An admin list | Pulsing skeleton rows | Three-Body section with the rows' height | loaders e2e (Popup Studio); still `admin-popup-studio-loading`; admin |
| 14 | `components/notifications/centre.tsx` | The settings tab's code | Pulsing block | Three-Body section, same height | review |
| 15 | `components/help/help-feedback.tsx` | Messages sent before | Skeleton | Three-Body section, same height | admin 24 |
| 16 | `components/settings/review-settings.tsx` | The student's review | Skeleton | Three-Body section, same height | admin 20 |
| 17 | `components/settings/recovery-panel.tsx` | Recovery copies | "Loading…" text | Three-Body inline with the words | review |
| 18 | `app/(product)/(admin)/admin/reviews/review-card.tsx` | A review's details | "Loading…" text | Three-Body inline with the words | admin |
| 19 | `components/capture/capture-provider.tsx` | Daily Capture's code, first open | Hidden text only | Three-Body where the dialog opens, after 120ms, never in the way | review |
| 20 | `components/platform/review-invitation.tsx` | The review form's code | Hidden text only | As #19 | review |
| 21 | `components/attachments/file-preview.tsx` | A text file; a picture or PDF preview | `Loader2` spinners | Three-Body inline with "Loading…"; Three-Body 35px named "Loading the preview" | review |
| 22 | `components/attachments/file-tile.tsx` | A thumbnail's signed link | Pulsing block | Three-Body inline, only after 120ms | review |
| 23 | `components/attachments/attachment-tray.tsx` | A file being prepared, then uploaded | `Loader2` through both, and a 4% bar while preparing | Three-Body small while preparing (bar empty); the real percentage while uploading, no spinner | loaders e2e (labels only "Preparing" or a real %); still `attachment-preparing` |

## Actions (Three-Body inline, 16px)

| # | Where | Action | Was | Now | Verified |
|---|---|---|---|---|---|
| 24 | `components/auth/auth-ui.tsx` `SubmitButton` (sign in, sign up, reset, forgot password) | Signing in, creating an account, saving a password, sending a link | `Loader2` | Three-Body in the button's colour, `aria-busy` | loaders e2e (one loader, button disabled); still `button-signing-in` |
| 25 | `components/auth/auth-ui.tsx` `AuthPending` | Checking a reset link | Gradient ring in a card | Three-Body large with the words, in the card | review |
| 26 | `components/capture/capture-workspace.tsx` Save All Changes | Saving the day | `Loader2` | Three-Body in the button | loaders e2e (one loader per save); stills `capture-saving*` |
| 27 | `components/capture/capture-workspace.tsx` status line | Saving; syncing after a save | `Loader2`, beside the button's for the same save | Nothing while saving (the button shows it); Three-Body while "syncing to your account…" | loaders e2e |
| 28 | `components/account/account-menu.tsx` | Syncing | Spinning sync icon | Three-Body inline | loaders e2e (nothing turns offline); review |
| 29 | `components/settings/data-settings.tsx` | Syncing | Spinning sync icon | Three-Body inline in the icon's 20px slot | review |
| 30 | `components/account/sync-safety.tsx` | Bring my data back; restoring a recovery point | Spinning icon; "Restoring…" text | Three-Body in both buttons (`busy`) | accounts 21 |
| 31 | `components/layout/data-backup.tsx` | A backup in progress | `Loader2` | Three-Body in the note's colour | review |
| 32 | `components/popups/youtube-video.tsx` | A campaign video loading | `Loader2` in a chip | Three-Body in the chip | popups |
| 33 | `components/popups/popup-blocks.tsx` | Sending a vote or an answer | "Sending…" text | Three-Body with the words, `aria-busy` | popups |
| 34 | `components/admin/refresh-data.tsx` | Refresh Data; each resource refreshing; the panel's button | Spinning refresh icons, a pulsing dot | Three-Body in the button and each row; the dot still | loaders e2e; admin 26 to 28; still `admin-refresh-button` |
| 35 | `app/(product)/(admin)/admin/data-guardian/account/page.tsx` | Find; Validate and preview (dry run); Recover this account | `Loader2` | Three-Body (`aria-busy`) | loaders e2e (Find, read only); admin DG5; still `admin-data-guardian-lookup` |
| 36 | `app/(product)/(admin)/admin/data-guardian/mass/page.tsx` | Scan the database | `Loader2` | Three-Body | admin DG6 |
| 37 | `components/admin/data-guardian/package-import.tsx` | Verify package (hashing, checking the signature) | `Loader2` | Three-Body; the stage words kept | admin DG3 |
| 38 | `components/admin/data-guardian/recovery-parts.tsx` | Confirm it's you | `Loader2` | Three-Body | admin DG5 |
| 39 | `components/admin/popups/audience-section.tsx` | Searching for an account | `Loader2` | Three-Body with "Searching…" | review |
| 40 | `components/admin/popups/fields.tsx` | Uploading an image | `Loader2` | Three-Body | review |
| 41 | `components/admin/popups/media-section.tsx` | Asking YouTube about a video | `Loader2` | Three-Body | review |
| 42 | `components/admin/popups/dialogs.tsx`, `studio-panels.tsx`, `app/(product)/(admin)/admin/popups/[id]/page.tsx` | Save, Send test, Create draft, Save template, Save limits; the editor's autosave | Words only | `Button busy`; Three-Body with "Saving…" | popups |
| 43 | Admin announcements and changelog | Publishing | Words only | `Button busy` | admin |
| 44 | Admin audit | Loading older entries | Words only | `Button busy` | admin 25 |
| 45 | Admin review card, settings, confirmation dialog (`admin/ui.tsx`) | Saving a decision or settings | Words only | `Button busy` | admin |
| 46 | `components/feedback/error-screen.tsx` | Sending a crash report or note | Words only | `Button busy` | admin 23 |
| 47 | `components/help/feedback-form.tsx` | Preparing a screenshot; sending | Words only | `Button busy` | admin 24 |
| 48 | `components/marketing/start-demo.tsx` (public pages) | Opening the demo | Words only | Three-Body in the icon's place | loaders e2e |
| 49 | `components/notifications/settings-pane.tsx` | Sending a test notification | Words only | Three-Body with the words | review |
| 50 | `components/settings/account-settings.tsx` | Changing the password; deleting the account | Words only | `Button busy` | accounts 18 |
| 51 | `components/settings/review-wizard.tsx` | Sending a review | Words only | `Button busy` | admin 20 |

## Removed

| # | Where | What it was | Why |
|---|---|---|---|
| 52 | `app/(product)/(app)/coach/page.tsx` | Three pulsing "typing" dots for 550ms before each Study Coach reply | The reply is computed instantly on the device; the dots were a loader for a wait the app added. It now appears at once (and a double-click still sends one question). |
| 53 | `components/ui/misc.tsx` `Skeleton` | Pulsing placeholder | No users left |
| 54 | `globals.css`, `crimson-liquid-glass.css` | `.boot-ring`, `.loading-dots`, `.route-progress`, their keyframes and Crimson overrides | No users left |
| 55 | `public/loading (1).lottie`, `public/loading (2).lottie` | The Lottie references the CSS loaders had copied | Referenced only in documentation; no Lottie dependency exists |

## Reviewed and kept as they are

| Where | Why it stays |
|---|---|
| Diary autosave status (`components/diary/diary-editor.tsx`) | A background save the words already describe ("Saving…"); the dot no longer pulses, so nothing animates on every pause in typing |
| Daily Capture footer hint ("Saving…", desktop) | Words only, beside the button that shows the loader |
| `app/global-error.tsx` "Sending…" | The crash screen renders its own document and must work without the app's components |
| Progress bars and rings (goals, syllabus, habits, revision), the one-time sheen on a bar | Real, measured progress |
| Upload percentages, Data Guardian's stages and counts | Real, measured progress |
| Idle refresh icons ("Try again", "Reload", "Show it again", "Refresh figures", the PWA update) | Not loading: they are what the button does |
| Page fade-in, exam countdown flaps, tour and walkthrough animations | Not loading |
