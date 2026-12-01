# Component parity

The 05C inventory: every part of the signature experience (shell, Home, Daily Capture) and the controls under it, with the web source it copies, the native file, the logic both run, and what checks it. Page modules (05D) get their own rows in `PARITY_REGISTER.md` as they are built.

**Columns.** *Shared* is the code in `src/lib` both apps call, so the two can't drift. *Checked by* names the test or measurement; "preview" means the browser preview compared with `evidence/web/`, which is not native evidence. Nothing here has been seen on a device yet (`DEVICE_VERIFICATION.md`).

## Shell

| Part | Web | Native | Shared | Checked by |
| --- | --- | --- | --- | --- |
| Backdrop | `.app-backdrop` | `components/Backdrop.tsx` | generated tokens | preview |
| Top bar (menu, logo signed out, entry guide, search, tour, bell, account) | `layout/topbar.tsx` | `shell/TopBar.tsx` | `notifications.ts` (`bellCount`, `inboxUrgent`) | `shell.test.tsx`, preview |
| Drawer (brand, search field, sections, Revision's count, countdown, profile, Appearance) | `layout/sidebar.tsx` (drawer) | `shell/Drawer.tsx` | `nav-spec.ts`, `shell-figures.ts`, `initials.ts` | `shell.test.tsx`, nav order test, preview |
| Quick actions dock (Home, Log entry, Help; lens, outline, plus glow) | `layout/bottom-nav.tsx` + CSS module | `shell/QuickActionsDock.tsx`, `DockHouse.tsx`, `DockOutline.tsx` | `dock.ts`, generated `dockRules` | `shell.test.tsx`, `overlays.test.tsx` (keyboard), preview |
| Search | `layout/command-palette.tsx` | `shell/SearchPalette.tsx` | `palette.ts` | `overlays.test.tsx`, computed styles, preview |
| Appearance (theme cards with miniatures, Reduce transparency, clock, install, Settings link) | `layout/appearance.tsx` | `shell/AppearanceSheet.tsx` | `theme.ts`, store | `overlays.test.tsx`, computed styles, preview |
| Notification centre (inbox, actions, settings) | `notifications/centre.tsx`, `settings-pane.tsx` | `notifications/NotificationCentre.tsx`, `SettingsPane.tsx` | `notifications-source.ts`, `notifications.ts` | `overlays.test.tsx`, computed styles, preview |
| From the team (centre section, page banner, app-wide notice) | `platform/inbox.tsx`, `team-notices.tsx`, `app-notice.tsx` | `notifications/TeamInbox.tsx` | `platform/inbox-controller.ts` | `overlays.test.tsx`, admin e2e (web) |
| Account menu | `account/account-menu.tsx` | `account/AccountMenu.tsx` | `account/sync-label.ts` | accounts e2e, preview |
| Toasts | `ui/toast.tsx` | `components/Toast.tsx` | | `controls.test.tsx` |
| Overlay host, prompts | `ui/modal.tsx`, `ui/confirm-dialog.tsx` | `components/Portal.tsx`, `Sheet.tsx`, `Confirm.tsx` | | `capture.test.tsx` |
| Sign-in gate and status screens | `account/require-account.tsx`, `account-session.tsx`, `sync-safety.tsx` | `app/(app)/_layout.tsx`, `account/screens.tsx`, `SyncGuard.tsx` | `auth/controller.ts`, `account/session-controller.ts` | accounts e2e |

## Home

Each panel's figures come from `src/lib/home.ts`, which the web's widgets call too; `tests/home-figures.test.ts` checks them against the web's reference screenshots, and `home.test.tsx` finds them on the native screen in all three themes.

| Panel, in the phone's order | Web | Native (`screens/home/`) | Shared |
| --- | --- | --- | --- |
| Welcome (flap-board countdown, greeting, day of the journey, quote, Log today's study, Journal) | `dashboard/widgets.tsx` `WelcomePanel`, `exam-countdown.tsx` | `panels.tsx` `WelcomePanel`, `ExamCountdown.tsx` | `greetingFor`, `welcomeFigures` |
| Headline numbers | `MetricGrid` | `MetricGrid` | `metricFigures`, `moodHint` |
| First study entry (new cloud accounts) | `dashboard/page.tsx` `FirstStudyEntry` | `HomeScreen.tsx` `FirstStudyEntry` | the `first-study-entry` rule |
| Today | `TodayPanel` | `TodayPanel` | `todayFigures` |
| Revision | `RevisionPanel` | `RevisionPanel` | `revisionFigures` |
| The year of activity | `ActivityPanel` | `ActivityPanel` (`charts/Heatmap.tsx`) | `activityFigures`, `activityStats` |
| The 14 days | `TrendPanel` | `TrendPanel` (`charts/BarChart.tsx`) | `trendFigures` |
| Subject split | `FocusPanel` | `FocusPanel` (`charts/Donut.tsx`) | `focusFigures` |
| Mocks | `MockPanel` | `MockPanel` (`charts/Sparkline.tsx`) | `mockFigures` |
| Goals | `GoalsPanel` | `GoalsPanel` | `goalsFigures`, `goalTone`, `goalProgressLine` |
| This week's plan (when there's an active plan) | `roadmap/dashboard-card.tsx` | `RoadmapWeekCard` | `roadmapWeekFigures` |
| Habits (tick, Undo, Record) | `habits/habits-panel.tsx`, `habit-ui.tsx` | `HabitsPanel`, `habits/HabitRow.tsx` | `habitsFigures`, `habit-engine.ts`, `habit-icons.ts` |
| The coach's read | `CoachNudge` | `CoachNudge` | `coachTop`, `coachIdleLine` |

A new account's Home is checked end to end too: `native-accounts.e2e.mjs` signs up on the web, opens the account on the phone, and requires every visible line of Home, empty states included, to match the web's in the same order.

## Daily Capture

The workspace, its tabs, save order, status line and messages are `src/lib/capture-workspace.ts`; the editors are `journal-editor.ts` and `life-editor.ts`, the rules `daily-capture.ts`, the links that open it `capture-routing.ts`, and the outline around the last change `entry-edit-outline.ts`. `measure-capture.mjs` finds every labelled line of each tab in the web's sheet and the preview: all within 1.1 px.

| Part | Web (`components/capture/`) | Native (`src/capture/`) | Fields and controls |
| --- | --- | --- | --- |
| The sheet: header, week strip, date, entry guide button, status line, tab bar, footer (Save All Changes, Close) | `capture-workspace.tsx` | `CaptureWorkspace.tsx`, `parts.tsx` | `Sheet`, `Segmented`-style tabs with each tab's state, `SaveStatus`, Confirm on close |
| Study | `capture-workspace.tsx` (Study) with `journal/*` editors | `StudyPanel.tsx`, `TopicPicker.tsx`, `RevisionPicker.tsx`, `WeeklyTargets.tsx` | subjects and hours (`SelectField`, `Stepper`, "Add a subject"), topics completed, weekly targets, the revision queue (ticks), anything else revised (`ListEditor`), how the day felt (four `FeelingSlider`s), reflection, files (not built), morning check-in, More details (`Disclosure`) |
| Life | Life tab, `life/*` | `LifePanel.tsx`, `sleep/TimeField.tsx` | readings by group (movement, habits and body, focus), tracked fields sheet, bedtime and wake-up (time picker), time asleep, sleep quality |
| Goals | `goals-tab.tsx` | `GoalsPanel.tsx` | the goals in progress with their numbers, Manage goals, New goal (not built: the form is 05D) |
| Habits | `habit-tab.tsx` | `HabitsPanel.tsx` | check these off, filled in from your records |
| Drafts | `draft-store.ts` (the tab's sessionStorage) | `draftStore.ts` (while the app runs) | per account and day, Discard |

## Controls and primitives

| Control | Web | Native (`src/components/`) | Checked by |
| --- | --- | --- | --- |
| Text in the web's roles | Tailwind text classes, `globals.css` | `Text.tsx`, `design/typography.ts` | `primitives.test.tsx` |
| Materials (17 recipes) | `globals.css` | `Material.tsx`, `design/materials.ts` | `primitives.test.tsx`, computed styles |
| Button, IconButton | `ui/button.tsx` | `Button.tsx` | `primitives.test.tsx` |
| Card, Panel, PanelLink, MetricCard | `ui/card.tsx`, `ui/panel.tsx` | `Card.tsx` | `home.test.tsx` |
| Badge | `ui/badge.tsx` | `Badge.tsx` | `controls.test.tsx` |
| Segmented | `ui/misc.tsx` `Segmented` | `Segmented.tsx` | `controls.test.tsx` |
| Progress bar and ring | `ui/progress.tsx` | `Progress.tsx`, `RadialProgress.tsx` | `controls.test.tsx` |
| Switch | `ui/switch.tsx` | `Switch.tsx` | `primitives.test.tsx`, `overlays.test.tsx` |
| Skeleton | `ui/misc.tsx` `Skeleton` | `Skeleton.tsx` | `primitives.test.tsx` |
| Boot ring, page wait | `ui/loading.tsx` | `BootRing.tsx`, `LoadingDots.tsx` | `primitives.test.tsx` |
| Tooltip | `ui/tooltip.tsx` | `Tooltip.tsx` (the accessibility hint; a phone never shows the bubble) | `primitives.test.tsx` |
| Fields: label, text box, writing area, choice, date, time | `ui/form.tsx` | `Field.tsx`, `DateField.tsx`, `sleep/TimeField.tsx` | `capture.test.tsx`, measurement |
| Stepper, ticks, checkbox, list editor, disclosure, text link | `ui/form.tsx`, `ui/misc.tsx` | `Controls.tsx` | `capture.test.tsx` |
| Fieldset, empty state, spinner, avatar, logo | `ui/misc.tsx`, `ui/avatar.tsx`, `layout/logo.tsx` | `Fieldset.tsx`, `EmptyState.tsx`, `Spinner.tsx`, `Avatar.tsx`, `Logo.tsx` | rendered by the screens' tests |
| Charts: heatmap, bars, donut, sparkline | `charts/*` | `src/charts/*` | `home.test.tsx`, preview |

## Not covered by the signature experience

The tablet and desktop layouts (rail, docked sidebar, the 12-column Home, dialogs centred from 640 px) are 05D, as `NAVIGATION_PARITY.md` plans. The page modules, Help & feedback, the tour and entry guides, attachments and push are listed in `PARITY_REGISTER.md` with their milestones.
