# Design and accessibility review

## Method

The local production build ran against the mock Supabase. Every app route (21) was opened in demo mode (the made-up sample account; nothing is saved) and the public pages (10) as a visitor, at 390 × 844 and 1440 × 900, with screenshots, a horizontal-overflow probe, a sub-24 px target count and axe-core 4.14 (WCAG 2.0–2.2 A and AA rules). The Capture dialog (all four tabs), the entry guide and the tour were scanned the same way. The top bar and the tour were checked at 320 px. Themes other than Lavender were covered by the existing e2e scenarios (10, 11, 28), not re-inspected by eye.

## What is good

- A consistent page anatomy: a heading, one supporting line, a primary action, then content cards.
- The floating Liquid Glass dock (Home, Log entry, Help) is clear on both sizes, and content scrolls under it with the right bottom padding.
- Dense pages (Home, Revision, Subjects, Roadmap) keep a clear hierarchy at 390 px; no route overflowed sideways at 390 or 1440 px.
- Public pages had no axe violations at either width.
- Reduced motion is honoured (`MotionConfig reducedMotion="user"`, CSS `motion-reduce`), and the hero film yields to reduced motion, Save-Data and slow connections.

## Corrected

| Issue | Where | Fix |
| --- | --- | --- |
| Tour unreachable on phones on 16 pages | Top bar | Tour always shown beside the entry guide ([before](evidence/topbar-before-390.png) · [after](evidence/topbar-after-390.png) · [320 px](evidence/topbar-after-320.png)) |
| Headings mixed module names and slogans ("The exam is won in revision.") | 17 pages | H1 is the module's name; the slogan leads the supporting line as a `tagline` ([before](evidence/heading-before-390.png) · [after](evidence/heading-after-390.png)) |
| The entry guide's last step was a toggle and one sentence | 15 guides, Daily Capture | An example entry, field by field, and what saving does, marked Automatic / If you choose it / Your next step; the same folded into each Capture section ([after](evidence/guide-after-390.png)) |
| Every tab titled the same | App shell | "Revision · DoOrDie" etc. |
| Progress bars and rings without names (34) | `ui/progress.tsx` | Named by their caption or "Progress" |
| Selects and sliders without labels | Revision, Subjects, Knowledge Graph, Library | `aria-label`s that say what they filter or set |
| Invalid description list | Study Coach briefing | A list of links |
| `aria-label` on plain spans | Performance Review ratings | `role="img"` |
| Scroll regions unreachable by keyboard | Heatmaps (Home, Heatmap, Mistakes, Sleep) | Focusable, named region with a focus ring |
| Small targets | Current Affairs bookmark (16 px), tour step bar (18 px on phones) | 32 px and 24 px, same look |
| Unnamed "Add" button; remove buttons invisible on touch and on focus | `ListEditor` (journal wins, lessons, books, mocks, tags; revision topics) | Named; visible where there is no hover and on focus; 24–28 px |
| Names that didn't match the visible text | Capture button, week strip, sleep time fields | "Log entry", "Wed 25 November 2026", "Went to bed: not set. Set time, Last night" |

axe totals, before → after: 11 pages × 2 widths, 118 → 22 nodes; Capture's four tabs, the entry guide and the tour at 2 widths, 77 → 10 nodes. Everything left is the notification badge, below.

## Accepted residual

- The bell's badge shows "9+" while its name says "Notifications, 12 unread". The badge is a status, not the label, and the name gives the exact count.
- Colour contrast over glass and gradients can't be computed by axe ("incomplete"); it needs a manual pass per theme with a contrast picker.

## Recommendations (not changed)

- **Marketing screenshots** in `public/product/` show the previous headings. Re-take them with `npm run seo:screenshots` when convenient; they are approved assets, so they were left as they are.
- **Phone top bar at 320 px:** seven controls fit exactly when no account is signed in; with an account the logo is hidden and there is spare room. If another control is ever added, move search into the drawer at that width.
