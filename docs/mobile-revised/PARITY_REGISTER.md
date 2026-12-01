# Parity register

This register has one row per web page or overlay. It tracks visual and functional parity separately: passing one never marks the other done. Web baseline: `d6489259`. Native routes reuse the web paths, so notification links and deep links work unchanged on both platforms.

**Statuses:** Not started · Partially implemented · Implemented but unverified · Verified · Blocked · Intentionally web-only · Approved platform adaptation.

**Themes:** every row needs Light, Dark and Lavender. **Typography:** Poppins for text, Comfortaa for the wordmark and display text, unless a row says otherwise.

## Summary

| # | Module | Web route | Native route | Milestone | Native | Visual | Functional | Accessibility |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | App shell, top bar, drawer | (layout) | `app/(app)/_layout` (`src/shell/AppShell.tsx`) | 05C | Partially implemented (phone, with its overlays, rows 25 to 28; the tour, the entry guides and the tablet layout are not built) | Implemented but unverified | Partially implemented (the account's own data and sync status; see row 34) | Implemented but unverified |
| 2 | Quick actions dock and lens | (layout) | shell | 05C | Implemented but unverified | Implemented but unverified | Partially implemented (Log entry opens Daily Capture; Help opens nothing until Help exists) | Implemented but unverified |
| 3 | Home | `/dashboard` | `/dashboard` | 05C | Partially implemented (phone, with the cloud-only first-entry card; the tablet grid not built) | Implemented but unverified (browser preview matches the references) | Partially implemented (links to pages not built yet do nothing; its buttons open Daily Capture) | Implemented but unverified |
| 4 | Daily Capture | overlay; `/journal?new=1`, `?section=` | overlay (`src/capture/`) | 05C | Partially implemented (phone; all four tabs, and the links that open it; files and the goal form not built) | Implemented but unverified (browser preview within 1 px of the references, line by line) | Partially implemented (saves through the shared rules; see the detail) | Implemented but unverified |
| 5 | Roadmap | `/roadmap` | `/roadmap` | 05D | Not started | Not started | Not started | Not started |
| 6 | Short Term Goals | `/goals` | `/goals` | 05D | Not started | Not started | Not started | Not started |
| 7 | My Habits | `/habits` | `/habits` | 05D | Not started | Not started | Not started | Not started |
| 8 | My Health | `/wellbeing` | `/wellbeing` | 05D | Not started | Not started | Not started | Not started |
| 9 | My Health metric pages | `/wellbeing/[metric]` | `/wellbeing/[metric]` | 05D | Not started | Not started | Not started | Not started |
| 10 | Daily Journal | `/journal`, `/journal/history` | same | 05D | Not started | Not started | Not started | Not started |
| 11 | Journal day | `/journal/[date]` | same | 05D | Not started | Not started | Not started | Not started |
| 12 | Mock Analytics | `/mocks` | `/mocks` | 05D | Not started | Not started | Not started | Not started |
| 13 | Mistake Tracker | `/mistakes` | `/mistakes` | 05D | Not started | Not started | Not started | Not started |
| 14 | Current Affairs | `/current-affairs` | `/current-affairs` | 05D | Not started | Not started | Not started | Not started |
| 15 | Study Coach | `/coach` | `/coach` | 05D | Not started | Not started | Not started | Not started |
| 16 | Revision | `/revision` | `/revision` | 05D | Not started | Not started | Not started | Not started |
| 17 | Subject Progress | `/subjects` | `/subjects` | 05D | Not started | Not started | Not started | Not started |
| 18 | Library | `/books` | `/books` | 05D | Not started | Not started | Not started | Not started |
| 19 | Knowledge Graph | `/knowledge-graph` | `/knowledge-graph` | 05E | Not started | Not started | Not started | Not started |
| 20 | Personal Diary | `/diary` | `/diary` | 05D | Not started | Not started | Not started | Not started |
| 21 | Study Heatmap | `/heatmap` | `/heatmap` | 05E | Not started | Not started | Not started | Not started |
| 22 | Performance Review | `/performance-review` | `/performance-review` | 05D | Not started | Not started | Not started | Not started |
| 23 | Announcements | `/announcements` | `/announcements` | 05D | Not started | Not started | Not started | Not started |
| 24 | Settings (profile, account, data, notifications, reviews, install) | `/settings` | `/settings` | 05D | Not started | Not started | Not started | Not started |
| 25 | Appearance | overlay | overlay (`src/shell/AppearanceSheet.tsx`) | 05C | Implemented but unverified (phone) | Implemented but unverified (browser preview matches the references in all three themes) | Implemented but unverified (theme, Reduce transparency and clock in the shared store) | Implemented but unverified |
| 26 | Command palette (search) | overlay | overlay (`src/shell/SearchPalette.tsx`) | 05C | Implemented but unverified (phone) | Implemented but unverified (browser preview matches the references in all three themes) | Implemented but unverified (entries and matching shared with the web, `lib/palette.ts`; the tour entry waits for the tour) | Implemented but unverified |
| 27 | Notification centre | overlay | overlay (`src/notifications/`) | 05C | Partially implemented (the inbox, "From the team" and the settings; answers to feedback and system notifications are not built) | Implemented but unverified (browser preview matches the references in all three themes) | Implemented but unverified (the shared inbox, `lib/notifications-source.ts`; read, snooze, dismiss and settings in the shared store) | Implemented but unverified |
| 28 | Account menu | overlay | overlay (`src/account/AccountMenu.tsx`) | 05C | Implemented but unverified | Implemented but unverified (the web reference shows no open menu; see the evidence README) | Implemented but unverified (sign-out checked end to end) | Implemented but unverified |
| 29 | Help & Feedback | overlay | overlay | 05E | Not started | Not started | Not started | Not started |
| 30 | Review invitation and review wizard | overlay, Settings | overlay, Settings | 05E | Not started | Not started | Not started | Not started |
| 31 | Feature tour | overlay | overlay | 05E | Not started | Not started | Not started | Not started |
| 32 | Entry guides | overlay | overlay | 05E | Not started | Not started | Not started | Not started |
| 33 | Day accomplished celebration | overlay (opened by the journal composer on `/journal/[date]`, not by Daily Capture) | overlay | 05D, with the Journal day | Not started | Not started | Not started | Not started |
| 34 | Sign in, sign up, verify, reset, callback, welcome | `/login`, `/signup`, `/auth/verify`, `/forgot-password`, `/reset-password`, `/auth/callback`, `/welcome` | `/welcome`, `/login` (`app/(auth)`) | 05C (sign in), 05D (rest) | Partially implemented (welcome and sign-in; sign-up and password reset open the web app) | Implemented but unverified (browser preview matches the references) | Implemented but unverified (end to end against the mock Supabase) | Implemented but unverified |
| 35 | Onboarding | `components/account/onboarding.tsx` (gate) | gate | 05D | Not started | Not started | Not started | Not started |
| 36 | Sync safety and recovery banners | `components/account/sync-safety.tsx` | `src/account/screens.tsx`, `SyncGuard.tsx` | 05C (built with sign-in), 05F (device checks) | Implemented but unverified (unverified copy, recovery with its copies, outdated, held save) | Not started (no references of these states) | Implemented but unverified (the shared session decides each state) | Implemented but unverified |
| 37 | Attachments (pick, upload, preview, link) | `components/attachments/*` | native pickers | 05E | Not started | Not started | Not started | Not started |
| 38 | Admin Center | `/admin/*` | none | n/a | Intentionally web-only | n/a | n/a | n/a |
| 39 | Marketing, SEO and public pages | `(marketing)` | none | n/a | Intentionally web-only | n/a | n/a | n/a |
| 40 | Retired themes (Aurora Jade, Royal Porcelain, Dreamscape, Emerald Liquid Glass) | none after PR #88 | none | n/a | Retired on both platforms (product owner, 2026-12-01); saved values open as Lavender | n/a | n/a | n/a |

## Module details

Line counts show the size of the web page file and help order the work. "Logic" names the shared modules the native screen must call instead of reimplementing.

### 3. Home (`src/app/(product)/(app)/dashboard/page.tsx`, 85 lines)
- **Phone order (source order):**
  1. `WelcomePanel`
  2. `MetricGrid`
  3. `FirstStudyEntry` (cloud accounts only, while the "first-study-entry" rule is in the inbox)
  4. `TodayPanel`
  5. `RevisionPanel`
  6. `ActivityPanel`
  7. `TrendPanel`
  8. `FocusPanel`
  9. `MockPanel`
  10. `GoalsPanel`
  11. `RoadmapWeekCard` (only with active plans)
  12. `HabitsPanel`
  13. `CoachNudge`
- **Layout:** 16 px gap. The tablet uses the `md` and `wide` 12-column orders.
- **Sources:**
  - `components/dashboard/widgets.tsx` (755 lines), `dashboard/exam-countdown.tsx`
  - `roadmap/dashboard-card.tsx`, `habits/habits-panel.tsx`
  - Charts: `charts/heatmap.tsx`, `charts/bar-chart.tsx`, `charts/donut.tsx`, `charts/sparkline.tsx`
- **Logic:** `lib/selectors`, `lib/roadmap` (`activePlans`), `lib/goals`, `lib/habit-engine`, `lib/revision`, `lib/mock-analytics`, `lib/coach`, `lib/notifications`.
- **States:** `Loading` until the store hydrates. Each panel has its own empty state.

### 4. Daily Capture (`src/components/capture/*`, `src/lib/daily-capture.ts`, `src/lib/capture-routing.ts`)
- **Sections:** `day` (Study, labelled "Day Update"), `life`, `goals`, `habit`, in the order of `CAPTURE_SECTIONS`.
- **Opened from:**
  - the dock's Log entry button (Alt+N on desktop)
  - section buttons on pages
  - `/journal?new=1`, `?section=`, `?date=`
- **Not opened from:** plain `/journal`, which shows the journal list and must not open Capture.
- **Sources:**
  - `capture-workspace.tsx`, `capture-provider.tsx`, `capture-trigger.tsx`
  - `goals-tab.tsx`, `habit-tab.tsx`, `draft-store.ts`
  - `journal/journal-editor.tsx` (the Day Update form), `life/life-form.tsx`, `journal/feeling-sliders.*`, `sleep/*`
- **Drafts:** session drafts per account and date (`draft-store.ts`, key prefix `upsc-capture-draft:`).
- **Saving:** Save All Changes, with a result per section. Unsaved changes are protected on close.
- **Logic:** `lib/daily-capture`, `lib/topics`, `lib/revision`, `lib/goals`, `lib/weekly-goal-items`, `lib/habit-engine`, `lib/life-entry`, `lib/sleep`, `lib/roadmap`.
- **Detailed specification:** written at the start of 05C. The field-by-field inventory is a 05C entry task.
- **Native (`apps/mobile/src/capture/`, 2026-12-01):**
  - `CaptureProvider.tsx` opens it from the dock's Log entry and from Home's buttons, one at a time, on the page it was opened from. A page change closes it and keeps its edits as a draft. It doesn't open over another sheet unless asked (`nested`), as on the web.
  - `CaptureWorkspace.tsx` is the web workspace on the shared rules (`lib/capture-workspace.ts`, `lib/journal-editor.ts`, `lib/life-editor.ts`, `lib/daily-capture.ts`): the week strip and date, the status line, the four tabs with their figures, the notices for restored and other days' drafts, the sticky tab bar, Save All Changes in the web's order with a result per section, Discard, and the close prompt.
  - The tabs: `StudyPanel.tsx` (hours, topics, weekly targets, the revision queue, how the day felt, reflection, files, the morning check-in, more details), `LifePanel.tsx` with the time picker (`src/sleep/TimeField.tsx`) and the tracked-fields sheet, `GoalsPanel.tsx` and `HabitsPanel.tsx`. Each tab has its example under it, and the outline around the part just changed (`lib/entry-edit-outline.ts`, now shared with the web).
  - Drafts: per account and day, in memory while the app runs (`draftStore.ts`). The encrypted local copy (05F) will keep them across restarts.
  - Checked: `src/capture/__tests__/capture.test.tsx` (opening in three themes, saving, the close prompt, drafts coming back and Discard, the tabs, a habit check-in, another day). `scripts/mobile-parity/measure-capture.mjs` measures every labelled line of each tab in the web and in the browser preview: all within 1.1 px.
  - Links that open it (`/journal?new=1`, `?section=`, `?date=`) are read by the shared `lib/capture-routing.ts` in the shell, and open it at that section and day from anywhere: Home, the notification centre, any page. Checked in `src/shell/__tests__/overlays.test.tsx`.
  - Not built: attachments and the file linker (05F; the demo has no files and says so), the goal form behind "New goal" (with the Goals page, 05D), the entry guide (with the tour, 05E), the tablet layout, Ctrl+S and the 1–4 keys.

### 5. Roadmap (`/roadmap`, 154-line page plus `components/roadmap/*`)
- **Covers:** plans for a year, a month and a week; objectives, activities and milestones; search.
- **Dialogs:** plan form ("Create a plan", "New …"), item form ("New …"), "Carry forward", "Delete …", "Duplicate …".
- **Links:** to goals, by reference only.
- **Logic:** `lib/roadmap`.

### 6. Short Term Goals (`/goals`, 482 lines)
- **Components:** `goals/goal-form` ("New goal" / "Edit goal"), `goal-card`, `goal-detail` (dialog), `weekly-goal-list`.
- **Logic:** `lib/goals`, `lib/weekly-goal-items`, `lib/features`.

### 7. My Habits (`/habits`, 470 lines)
- **Components:** `habits/habit-form` ("Edit “…”" / new), `habit-detail`, `habit-ui` (animated check).
- **Logic:** `lib/habit-engine`, `lib/roadmap`.

### 8–9. My Health (`/wellbeing`, 373 lines) and metric pages (`/wellbeing/[metric]`, 627 lines)
- **Overview:** `life/life-form` ("Log the day" / "Edit the day", "What you track"), `life/life-report`, `sleep/sleep-card` ("Sleep goal and clock"), `charts/sparkline`.
- **Metric pages:** `charts/bar-chart`, `charts/line-chart`, `charts/heatmap`, `sleep/sleep-history` ("Record or edit a night"), `sleep/time-field`.
- **Logic:** `lib/life`, `lib/metrics`, `lib/metric-series`, `lib/sleep`, `lib/goals`.

### 10–11. Daily Journal (`/journal`, `/journal/history`, `/journal/[date]`, 700 lines with `day-view.tsx`)
- **Components:** `journal/journal-list`, `journal/composer` ("New entry" / "Edit entry"), `attachments/file-tile`, `file-preview`.
- **Logic:** `lib/topics`, `lib/files`, `lib/subjects`, `lib/sleep`, `lib/roadmap`.

### 12. Mock Analytics (`/mocks`, 564 lines)
- **Charts:** `charts/line-chart`, `charts/bar-chart`, `mocks/candle-chart` (SVG).
- **Dialog:** `mocks/composer` ("Log a mock test").
- **Logic:** `lib/mock-analytics`.

### 13. Mistake Tracker (`/mistakes`, 765 lines)
- **Charts:** `charts/heatmap`, `charts/matrix`, `charts/bar-chart`.
- **Dialog:** "Log a mistake".
- **Logic:** `lib/mistakes`, `lib/selectors`.

### 14. Current Affairs (`/current-affairs`, 437 lines)
- **Dialogs:** note reader, "Add a current affairs note" / "Edit note".
- Self-contained page.

### 15. Study Coach (`/coach`, 844 lines)
- **Components:** `coach/coach-views`, including the "Apply these changes?" dialog; `charts/sparkline`.
- **Logic:** `lib/coach`, `lib/mentor`.

### 16. Revision (`/revision`, 655 lines)
- **Chart:** `charts/bar-chart`.
- **Dialog:** "Add to the revision queue" / "Edit revision item".
- **Logic:** `lib/revision`, `lib/habit-engine`.

### 17. Subject Progress (`/subjects`, 1095 lines)
- **Dialog:** "New subject" / "Edit subject".
- **Logic:** `lib/subjects`, `lib/revision`, `lib/selectors`.
- The largest page.

### 18. Library (`/books`, 296 lines)
- **Dialog:** "Add a book".

### 19. Knowledge Graph (`/knowledge-graph`, 213 lines)
- **Components:** `graph/force-graph` (SVG with `d3-force`), `graph/node-detail`, `graph/analytics`.
- **Logic:** `lib/graph`.
- `d3-force` is plain JavaScript and runs on native.

### 20. Personal Diary (`/diary`, 436 lines)
- **Component:** `diary/diary-editor`.
- **Logic:** `lib/diary`.
- Private; it feeds nothing else.

### 21. Study Heatmap (`/heatmap`, 175 lines)
- **Charts:** `charts/heatmap`, `charts/bar-chart`.
- **Logic:** `lib/selectors`.

### 22. Performance Review (`/performance-review`, 536 lines)
- **Components:** `reviews/review-editor` (dialog), "Two reviews side by side", `charts/bar-chart`.
- **Logic:** `lib/performance`, `lib/roadmap`, `lib/download`.

### 23. Announcements (`/announcements`, 92 lines)
- **Components:** `platform/announcement-card`, `platform/inbox`.
- Read state is kept per account.

### 24. Settings (`/settings`, 115-line page plus sections)
- **Sections:**
  - `settings/profile-settings`
  - `account-settings` ("Delete your account?")
  - `data-settings` (backup, restore, export)
  - `review-settings` and `review-wizard`
  - `notifications/settings-pane`
  - `pwa/install-prompt`, which is web-only and not needed natively
  - tour context

### 29. Help & Feedback (`components/help/help-feedback.tsx`)
- **Dialog:** "Help & feedback", opened from the dock.
- **Behaviour:** unseen badge; conversations with administrators' answers.

### 31–32. Feature tour and entry guides (`components/tour/*`, `lib/entry-guides.ts`)
- The current tour is the approved one. The enhanced walkthroughs (PR #85) were closed without merging, so they are a dependency, not a requirement yet.

### 34. Authentication (`src/app/(auth)/*` and `components/auth/*`)
- **Flows:** email and password sign-in, sign-up, verification, password reset, callback.
- **Native:** the same Supabase project, with a native callback scheme. The PKCE helper from PR #77 is to be retained (see `PREVIOUS_NATIVE_REVIEW.md`).
- **Built natively (2026-12-01):**
  - The welcome and sign-in screens (`apps/mobile/src/account/AuthScreens.tsx`), on the web's frame, words and checks. Signing in and out is the web's own hook (`src/lib/auth/controller.ts`).
  - The gate (`app/(app)/_layout.tsx`): an account signed in here before opens at once from its copy, also offline; a session that ended goes to sign-in with "Your session ended"; a Super Admin account is told the Admin Center is on the web.
  - "Create your account", "Create an account" and "Forgot password?" open those pages of the web app (`EXPO_PUBLIC_WEB_ORIGIN`), where their email links lead. Native sign-up, verification and reset, with a callback scheme, are 05D.

### 25–27. The shell's overlays (`layout/appearance.tsx`, `layout/command-palette.tsx`, `notifications/centre.tsx`)
- **Built natively (2026-12-01):** the shell opens all three, as the web's shell does, and closes the drawer first.
  - **Appearance** (`src/shell/AppearanceSheet.tsx`): the theme cards with each theme's miniature drawn in its own tokens and glass (a nested `ThemeProvider`), Reduce transparency on the web's switch (`src/components/Switch.tsx`), the clock, installing, and the link to Settings.
  - **Search** (`src/shell/SearchPalette.tsx`): the entries and the matching are `src/lib/palette.ts`, which the web's palette now uses too. The first match is highlighted and the keyboard's Go opens it, as Enter does on the web.
  - **The notification centre** (`src/notifications/`): the inbox is `src/lib/notifications-source.ts`, moved out of the web's `use-notifications.ts`, so both apps evaluate on the same minute clock and tidy read state on the same daily rule after the first sync. The bell's count reads it too. Read, snooze (the web's days per priority, now shared), dismiss and Mark all as read, then the settings: delivery, categories and each rule.
- **Measured:** the web's computed styles were read for each element of the three overlays in Lavender and the materials chosen to match (for example, the off switch and the clock chips take the clear-glass rule, the on switch the accent fill, and the theme miniatures' panes are inner cards in their own theme).
- **From the team:** the web's platform inbox is `src/lib/platform/inbox-controller.ts`, run by both apps. Unread announcements lead the centre and count in the bell; the app-wide notice and the newest announcement head every page (`TeamBanner`).
- **Not built:** answers to feedback in "From the team" (they open Help & feedback, 05E), system notifications and push, and the tour behind search's last entry (05E).

## Charts used across modules

All charts are hand-built. There is no chart library: SVG for line, sparkline, donut, candle and graph; CSS grids for bar, heatmap and matrix. The native versions will use `react-native-svg` and plain views with the same geometry and colours. The web's layout maths will move into shared functions where it is not already in `lib/`.

| Chart | Web file | Used by |
| --- | --- | --- |
| Heatmap | `charts/heatmap.tsx` (245 lines) | Home, Mistakes, Heatmap, metric pages, Life report |
| Bar chart | `charts/bar-chart.tsx` (113 lines) | Home, Heatmap, Mistakes, Mocks, Revision, Performance Review, metric pages |
| Line chart | `charts/line-chart.tsx` (180 lines) | Mocks, metric pages |
| Sparkline | `charts/sparkline.tsx` (73 lines) | Coach, My Health |
| Donut | `charts/donut.tsx` (120 lines) | Home |
| Matrix | `charts/matrix.tsx` (111 lines) | Mistakes |
| Candle chart | `mocks/candle-chart.tsx` (208 lines) | Mocks |
| Force graph | `graph/force-graph.tsx` (409 lines) | Knowledge Graph |

## Known deviations

| Deviation | Reason | Approval |
| --- | --- | --- |
| No install prompt on native; Appearance's "Install as an app" shows the web's installed state ("You're using DoOrDie as an installed app.") | A native app is already installed, and the installed web app says the same | Needs approval |
| Primary buttons copy the web's rendered glow (the full accent), not the softer `--accent-glow` its CSS intends | The web is the specification; a Tailwind name clash makes the full accent win there | Approved by the product owner, 2026-12-01 |
| No Admin Center on native | The brief keeps administrators on the web | Approved by the brief |
| The drawer list's bottom fade (`mask-fade-b`) is a gradient to `--drawer-bg` laid over the list, not a mask | React Native has no CSS masks. The drawer colour is 94% to 97% opaque, so at the bottom edge at most 6% of the list still shows through, where the web's mask shows none | Needs approval |
| A choice (`<select>`) opens a sheet of its options on the app's glass, with the chosen one ticked | The web's select opens the phone's own picker, which differs between iOS and Android; the sheet keeps the field and its look the same on both | Needs approval |
| The date box opens the phone's own date picker: Android's calendar dialog, iOS's calendar in a sheet. It shows the date in the phone's format, as the browser's box does | Platform control, as the web's `<input type="date">` is on a phone | Needs approval |
| Capture's unsaved drafts last while the app runs, not per browser tab | The web keeps them in the tab's sessionStorage; the app has no tabs. The encrypted local copy (05F) will keep them across restarts | Needs approval |
| "New goal", the entry guide and links to pages the app doesn't have yet do nothing in Capture | Those parts come with their own milestones (05D, 05E) | Temporary, until those milestones |
| Creating an account and resetting a password open the web app | Their emails link to the web; native versions need a callback scheme (05D) | Temporary, until 05D |
| A Super Admin account signing in sees a screen pointing to the Admin Center on the web | The Admin Center is web-only (row 38) | Approved by the brief |
| "Update needed" asks to update the app and offers Try again, where the web offers Reload | An installed app can't reload itself into a newer version | Needs approval |
| The account panel keeps clear of the home indicator (8px or the bottom inset, whichever is larger) | The web panel's `bottom-2` would sit under an iPhone's home indicator | Needs approval |
| Clear glass inside a sheet or panel (the off switch, chips, the centre's buttons) has no backdrop blur | On the web it blurs only the overlay's own near-opaque glass, which shows nothing; a blur view per control would cost frames for no visible change | Needs approval |
| Search's row copies how a phone's browser lays it out at 390px: no magnifier (squeezed to no width), and the ESC key cut by the card's edge | The web is the specification. Worth fixing on the web (`min-w-0` on the input), and natively with it | Needs approval |
| Search and the notification centre take their heights from the area between the status bar and the home indicator, and the centre opens 64px below the top of that area | A phone's browser gives a page that area; the bar sits in it on both | Needs approval |
| Search's "Feature tour" entry closes search and does nothing yet | The tour is 05E | Temporary, until 05E |
| The notification settings say the app can't show system notifications yet, where the web asks the browser for permission | Push is not built natively | Temporary, until push registration |
| Links that open Daily Capture on the web (`/journal?new=1`, `?section=`, `?date=`) open it over the page they're followed from | The Daily Journal page isn't built natively; when it is, they open Capture over it, as on the web | Temporary, until 05D |
| The dock hides while the keyboard is up | On the web it stays at the bottom of the page, behind the keyboard; Android's shrinking window would lift it above the keyboard | Needs approval |
| "From the team" leaves out the answers to feedback, and the bell doesn't count them | They open Help & feedback, which the app doesn't have yet; listed or counted, they'd lead nowhere | Temporary, until 05E |
| Links to an announcement (`/announcements#id`) do nothing yet | The Announcements page is 05D | Temporary, until 05D |
