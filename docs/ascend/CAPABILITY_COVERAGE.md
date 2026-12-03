# Project ASCEND: capability coverage

Every capability the old page had, where it lives now, and what checks it. Browser scenarios are in `tests/e2e/goals.e2e.mjs` (34 scenarios) unless another suite is named. Unit tests are in `tests/ascend.test.ts`.

| Capability | Before | After | Checked by |
| --- | --- | --- | --- |
| Create from one sentence (INTENT) | Create dialog | Goal Studio | goals e2e; `test:e2e:intent` |
| One clarifying question, split sentences, templates | Create dialog | Studio, same INTENT form | `test:e2e:intent` |
| Automatic goals (study hours, topics, mocks, books…) | Card + detail | Focus, card, workspace; "Log study hours" link | goals e2e (Daily Capture records move a goal) |
| Goals you update yourself | Detail dialog | Update progress on the card, focus and workspace, two presses | goals e2e |
| Starting figure kept as the first update | Yes | Yes | goals e2e |
| Checklists (steps) | Detail dialog | Tick on the card or in the workspace | goals e2e; `test:e2e:intent` |
| Completion-only goals | Card | Card, focus, workspace; no number, no percentage | goals e2e; `test:e2e:intent` |
| Target reached is not completed | Banner | "Target reached" + Mark complete | goals e2e |
| Mark complete, Undo | Card | Celebration with Undo | goals e2e |
| Achievements | Completed tab | Completed view, "Look how far you've come." | goals e2e |
| Edit under the same id, history and steps kept | Edit dialog | Studio, Finish editing | goals e2e |
| Change of measure needs a yes | Edit dialog | Studio | goals e2e; `test:e2e:intent` |
| Change of time period on an automatic goal needs a yes | No | New confirmation | goals e2e |
| Edit merged over a change made in another tab | No | `rebaseGoal` three-way merge | goals e2e |
| Goal deleted in another tab while edited | No | Not written back; Keep it as a new goal | goals e2e |
| Pause, resume, delete | Detail dialog | Workspace, Manage | goals e2e |
| Search and filters | Tabs + search | View switch, "Find a goal…", Filters, chips | goals e2e |
| A saved goal revealed through filters and marked | No | Yes | goals e2e |
| Weekly Roadmap targets | Mixed into Study | From your weekly Roadmap, own section | goals e2e; accounts phase 01 |
| Archived plans' targets only under All goals | Yes | Yes | goals e2e |
| Ordinary Roadmap references | Detail | Workspace, read-only, not counted again | goals e2e; accounts scenario 13 |
| Journal days and files linked to a goal | Detail tab | Workspace panel | accounts scenario 8 |
| Notes | Detail tab | Workspace panel | Screenshots only (`after/15*-workspace-*`); not driven by a test |
| Progress history | Detail tab | Workspace panel | goals e2e checks the readings saved; the panel is in the screenshots (`after/15d-*`) |
| Daily Capture's goal dialog | Dialog | Same dialog, shared fields, Finish & create goal | goals e2e |
| Deep links (`?goal=`, `?new=1&intent=`) | Yes | Yes, plus `?edit=` and `&from=` | goals e2e |
| Return to My Habits or My Health after Finish | No | `&from=habits`, `&from=wellbeing` | goals e2e (habits) |
| Offline save, then sync | Silent | Saved on this device, then Synced | goals e2e |
| Storage refused | Silent | Couldn't save, everything kept, Try again | goals e2e |
| Account switch | n/a | Nothing written to the next account | goals e2e |
| Demo isolation | Yes | Yes | goals e2e; `test:e2e:intent` |
| Walkthrough | v2 | v3, isolated replica, Decide · Begin · Progress · Achieve | `npm test` (walkthrough contracts); accounts route smoke (player fits at 320×568, 390×844, 844×390) |
| Themes, reduced motion, phones | Partly | All four themes, reduced motion, 320 px and up | goals e2e; `test:e2e:theme` |

## Not covered

- **Feature access per account:** the local mock has one all-access provider, so a page with Roadmap or another module switched off isn't reachable in a browser. The code path (`roadmapEnabled`) is unchanged from main.
- **HORIZON:** not present on the remote, so nothing could be checked against it.
- **Return to My Health:** the link carries `&from=wellbeing` and uses the same code path as My Habits, which is checked; the My Health route itself isn't driven in the browser suite.
- **Firefox and WebKit:** not installed in this environment. Chromium only.
