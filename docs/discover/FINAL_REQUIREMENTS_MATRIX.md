# Final requirements matrix and issue register

Project DISCOVER, Phases 01 to 04, in PR #113 (branch `feat/project-discover`).
Checked on 3 December 2026 against `main` at `24813ef`.

Statuses:
- **Fully implemented**: built and verified by a test or recorded evidence.
- **Partially implemented**: works, with a stated gap.
- **Missing**: not built.
- **Incorrect**: built wrong.
- **Unverified**: built, but the check needs something this sandbox doesn't have.
- **Superseded**: replaced by a later decision.

No requirement is Missing or Incorrect.

## Completion matrix

### Phase 01: audit and foundations

| # | Requirement | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Audit every PR merged in the approved range, #86 to #111 | Fully implemented | [MERGED_PR_AUDIT.md](MERGED_PR_AUDIT.md), `src/lib/discover/pr-ledger.ts`, [FINAL_FEATURE_COVERAGE.md](FINAL_FEATURE_COVERAGE.md) |
| 2 | Leave out open and closed-unmerged PRs | Fully implemented | #90 and #109 are `excluded-open` in the ledger; tests refuse them in a release |
| 3 | A feature inventory of facts, each tied to its PRs | Fully implemented | `src/lib/discover/inventory.ts`: 59 entries |
| 4 | Release notes for smaller changes | Fully implemented | `src/lib/discover/release-notes.ts`: 39 notes, 20 for students |
| 5 | The Next Chapter's manifest, 7 chapters | Fully implemented | `src/lib/discover/releases/the-next-chapter.ts`, [RELEASE_MANIFEST.md](RELEASE_MANIFEST.md) |
| 6 | A validator: exact shape, plain text, allowlisted ids, honest claims, fingerprints | Fully implemented | `validate.ts`; Phase 04 added the own-PR rule (D-03) |
| 7 | Availability per account: role, mode, runtime controls, demo | Fully implemented | `availability.ts`; 360 combinations in `tests/discover-availability.test.ts` |
| 8 | A progress record with no behavioural data | Fully implemented | `progress.ts`; a test fails if the record gains a key |
| 9 | Announcement eligibility and holds | Fully implemented | `eligibility.ts`, `announcement.ts`; e2e (D-08) |
| 10 | The publication record as one Platform setting (`discover_publication`) | Superseded | Replaced in Phase 03 by Release Studio's three tables and frozen revisions |

### Phase 02: the student workspace

| # | Requirement | Status | Evidence |
| --- | --- | --- | --- |
| 11 | `/discover`: overview, 7 chapters, All changes, closing, History | Fully implemented | `test:e2e:discover` 28/28 |
| 12 | 11 interactive demonstrations that read nothing and write nowhere | Fully implemented | The suite checks the account's records and theme are unchanged after each one, and that Echo's sends nothing |
| 13 | Before/after evidence (5 pairs, 12 images) | Fully implemented | `src/lib/discover/evidence.ts`; captions corrected after #112 (D-04) |
| 14 | Progress through the existing sync, on explicit actions only | Fully implemented | e2e; the offline scenario (D-10) |
| 15 | Reduced motion, reduced transparency, lite graphics | Fully implemented | `evidence/phase04/motion/`, `reduced-*.jpg` |
| 16 | Four themes | Fully implemented | axe in each theme, `evidence/phase04/themes/` |
| 17 | Widths 320 to 1920 px and short screens | Fully implemented | 101 layout checks and 40 evidence checks, none sideways |
| 18 | Keyboard use | Fully implemented | e2e keyboard paths, `keyboard-home-card.jpg` |
| 19 | Text at 200% | Partially implemented | Fits everywhere except the chapter page (O-01, P3) |
| 20 | Screen readers with real assistive technology | Unverified | axe checks names and roles; no NVDA, JAWS, VoiceOver or TalkBack run here |

### Phase 03: Release Studio and the entry points

| # | Requirement | Status | Evidence |
| --- | --- | --- | --- |
| 21 | Release Studio in the Admin Center, six stages | Fully implemented | `test:e2e:releases` 23/23 |
| 22 | Lifecycle: draft, review, publish, content correction, new experience revision, rollback, archive; frozen revisions | Fully implemented | `supabase/tests/discover_release.sql`, e2e |
| 23 | Permissions `releases.manage`, `releases.publish`, `releases.analytics.read`, checked by the API and again by the database | Fully implemented | `tests/discover-security.test.ts`, `test:db` |
| 24 | Entry points: Home card, Help & feedback, Settings, `/discover`, `/whats-new` | Fully implemented | e2e students and public scenarios |
| 25 | Popup Studio announcement, only to students who haven't explored | Fully implemented | e2e announcement scenario |
| 26 | Figures from synced progress, five or more at a time, staff not counted | Fully implemented | e2e figures scenario, `test:db` |
| 27 | The demo account sees the release, writes nothing | Fully implemented | e2e demo scenario |
| 28 | Modes `off`, `preview`, `live` | Fully implemented | Production rule changed in Phase 04 (D-01) |
| 29 | Production forced off whatever is set | Superseded | Replaced by the `live`-only rule (D-01) |
| 30 | Release Studio's tables in a backup | Partially implemented | Students' progress is backed up; the three tables aren't, and Data Guardian is out of scope. Owner downloads ([FINAL_BACKUP_COMPATIBILITY.md](FINAL_BACKUP_COMPATIBILITY.md)) |

### Phase 04: final readiness

| # | Requirement | Status | Evidence |
| --- | --- | --- | --- |
| 31 | Completion matrix and issue register; all P0 and P1 resolved | Fully implemented | This file: no P0; five P1 found and resolved |
| 32 | Historical audit; later merges (#112, #114) not added silently | Fully implemented | [FINAL_FEATURE_COVERAGE.md](FINAL_FEATURE_COVERAGE.md) |
| 33 | Source-to-feature coverage matrix | Fully implemented | [FINAL_FEATURE_COVERAGE.md](FINAL_FEATURE_COVERAGE.md) |
| 34 | Visual refinement | Fully implemented | D-05, D-09; `evidence/phase04/` |
| 35 | End-to-end journeys | Fully implemented | releases 23/23, discover 28/28 |
| 36 | Demonstration integrity | Fully implemented | Row 12 |
| 37 | Runtime availability | Fully implemented | Row 7; future-release test "each feature is offered as the running version has it" |
| 38 | Release Studio audit | Fully implemented | D-05, D-07; e2e |
| 39 | Popup Studio interruption safety | Fully implemented | D-08 |
| 40 | Security and database audit, read-only preflight and post-migration checks | Fully implemented | [FINAL_SECURITY_REVIEW.md](FINAL_SECURITY_REVIEW.md), `supabase/checks/`, `tests/discover-sql-checks.test.ts` |
| 41 | The same checks on the hosted project | Unverified | No hosted SQL is allowed here; the owner runs them ([OWNER_DEPLOYMENT_GUIDE.md](OWNER_DEPLOYMENT_GUIDE.md) steps 5 and 7) |
| 42 | Privacy, synchronisation and recovery | Fully implemented | D-10; [FINAL_BACKUP_COMPATIBILITY.md](FINAL_BACKUP_COMPATIBILITY.md) |
| 43 | Accessibility in Chromium | Fully implemented | [FINAL_ACCESSIBILITY_REVIEW.md](FINAL_ACCESSIBILITY_REVIEW.md) |
| 44 | Accessibility in Firefox and WebKit | Unverified | Their system libraries can't be installed in this sandbox |
| 45 | Physical phones and tablets | Unverified | Emulated viewports only |
| 46 | Performance and free tier for 100, 1,000 and 10,000 students | Fully implemented | [FINAL_PERFORMANCE_REPORT.md](FINAL_PERFORMANCE_REPORT.md), [FINAL_FREE_TIER_REPORT.md](FINAL_FREE_TIER_REPORT.md) (estimates; hosted usage unverified) |
| 47 | Full regression | Fully implemented | Every suite passes except one loaders check that fails on `main` too (O-04) |
| 48 | Evidence in `docs/discover/evidence/phase04/` | Fully implemented | 192 files |
| 49 | Owner runbook, 20 steps | Fully implemented | [OWNER_DEPLOYMENT_GUIDE.md](OWNER_DEPLOYMENT_GUIDE.md) |
| 50 | A second sample release | Fully implemented (unit level) | `tests/fixtures/discover/next-release.ts`, `tests/discover-future-release.test.ts` 7/7; not walked through Release Studio in a browser |
| 51 | The 13 final documents | Fully implemented | [README.md](README.md) |
| 52 | The Next Chapter unpublished, production inactive | Fully implemented | Nothing was published or applied anywhere; production stays off until the owner sets `live` |

## Issue register

Severity:
- **P0**: data loss, a security hole, or students harmed in production.
- **P1**: wrong behaviour that would reach students or block activation.
- **P2**: a visible defect or an unverified risk with a workaround.
- **P3**: minor, cosmetic, or outside Discover.

**P0: none found.**

### Resolved

| Id | Sev. | Issue | Fix | Verified by |
| --- | --- | --- | --- | --- |
| D-01 | P1 | Production ignored `NEXT_PUBLIC_DISCOVER_MODE`, so activating Discover needed a code change and another PR | `scripts/discover-mode.mjs`: production is `live` only when the variable is exactly `live`; `preview` is refused there; unknown values fail closed | `tests/discover-workspace.test.ts` |
| D-02 | P1 | Where Discover is off, its addresses answered 200 with the not-found page (they sit inside loading boundaries) | `next.config.mjs` rewrites every Discover address to a path that doesn't exist, before any page runs | Production-env build: each address a real 404; `tests/discover-integration.test.ts` |
| D-03 | P1 | A later release could retell an improvement from an earlier one, or include one from a later range | Validator: each chapter feature and listed note must cite a PR in the release's own `includedPrs` | `tests/discover-future-release.test.ts` |
| D-04 | P1 | After #112 redesigned Goals, Habits and Roadmap, two INTENT captions described pages as they no longer are, and the phone How to fill image was out of date | Captions say "as INTENT changed it" and that the page was redesigned since; phone images recaptured from the current build | `src/lib/discover/evidence.ts`; `public/discover/evidence/{how-to-fill,walkthrough}-phone.webp`; `evidence/phase04/phone/` |
| D-05 | P2 | Release Studio's editor pushed sideways on phones (Inventory) | Editor grid `minmax(0,1fr)`; the stage list may shrink | 24 Studio width checks |
| D-06 | P2 | `/whats-new` could be indexed while the database couldn't answer (migration missing, failed read) | `noindex` unless a public release is shown | `src/app/(marketing)/whats-new/page.tsx`; SEO audit 0 failures |
| D-07 | P2 | Audit entries and refusals said "draft/draft" | `platform_discover_state()` says "in review", "published, next revision in review" and so on | `test:db` |
| D-08 | P2 | That the announcement waits while a student writes was untested end to end | New e2e scenario: it waits while the diary is open and comes after | `student-popup-after-writing.jpg` |
| D-09 | P2 | Chapter steps, samples, the rail and Home's card could overflow at 320 to 360 px | `minmax(0,1fr)` columns, wrapping, `max-width: 100%`, ellipsis | 101 layout checks |
| D-10 | P2 | Offline progress and sign-out were untested end to end | New e2e scenario: a chapter marked offline reaches the account once online; after sign-out the next account on the browser has none of it | `test:e2e:releases` |
| D-11 | P1 | The documented way to undo the migration (run Data Guardian's `platform_role_permissions` again) would have taken Popup Studio's five permissions from every role: Popup Studio's migration redefined the matrix after Data Guardian's | `supabase/rollback/discover_release_studio_down.sql`: one transaction that removes Release Studio and restores Popup Studio's matrix exactly | `tests/discover-sql-checks.test.ts`: the matrix equals the one before the migration for every role and switch; the preflight passes again; the migration applies again |
| D-12 | P2 | Archiving was offered as the quick way to hide a release, but it is final: an archived release can't be published again, and no later release may include its PRs | The archive confirmation says so and points to turning Discover off for a pause; the guides order the switches from narrowest to widest and put archiving last | `stage-publication.tsx`; [EMERGENCY_DISABLEMENT.md](EMERGENCY_DISABLEMENT.md) |

### Open

| Id | Sev. | Issue | Why it stays | Workaround |
| --- | --- | --- | --- | --- |
| O-01 | P3 | With the root font size at 200%, the chapter page scrolls sideways at 390 and 1280 px: the decorative exhibit art is wider than the column. Text and controls stay readable and reachable | Reflow at 320 px (WCAG 1.4.10) passes; the art is decorative | Browser zoom reflows correctly |
| O-02 | P3 | Where Discover is on, an unknown `/discover/<address>` is the not-found page with status 200 | The app's loading boundary answers first, as for `/journal/<not-a-date>`; the page is `noindex` and private for analytics | None needed |
| O-03 | P3 | "Joined after the release" compares dates only: a student who finishes setup on the release's day is treated as joined before it, so may see the announcement | Setup stores a date without a time | Harmless: one extra announcement |
| O-04 | P3 | `test:e2e:loaders` "a quick page change shows nothing" fails | It fails the same way on `main` (`24813ef`); #112's own stylesheet, recorded in #112 | Outside Discover |
| O-05 | P3 | Release Studio's tables aren't in Data Guardian | Data Guardian is out of scope for this PR | Download the working copy and each revision ([FINAL_BACKUP_COMPATIBILITY.md](FINAL_BACKUP_COMPATIBILITY.md)) |
| O-06 | P3 | No scheduled publication | Not requested | Publish by hand |
| O-07 | P2 | Turning Discover off doesn't stop a live announcement. It is a Popup Studio campaign, and an off build can't recognise it, so its words still show, without the Explore button. The same applies while a live build can't read the release summary | Recognising it without Discover's code would mean changing Popup Studio's host for every campaign, which is out of scope here | Pause or end the campaign first: step 1 of switch 4 in [EMERGENCY_DISABLEMENT.md](EMERGENCY_DISABLEMENT.md) and step 18 of the deployment guide |

"→" showing as a box in the Admin Center's audit details was checked: it is a missing glyph in this sandbox's fonts, not a defect.

Hosted and device checks are activation conditions, not defects: [RELEASE_BLOCKERS.md](RELEASE_BLOCKERS.md).
