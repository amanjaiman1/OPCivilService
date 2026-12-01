# Baseline

Recorded on 2026-12-01 at the start of Phase 05 Revised.

## Repository

| Item | Value |
| --- | --- |
| Approved web baseline | `main` = `d6489259b5d8560850c56dc808f55caf1d4451e0`, "Merge pull request #87" |
| Working branch | `feat/phase-05-native-exact-parity`, from the baseline. No commits yet. Not pushed |
| Working tree at start | Clean. No unrelated changes |
| Tree check | `git diff 15da2cf d6489259` is empty, so test runs on PR #87's head apply to the baseline unchanged |

Recent pull requests:

| PR | State | What it changed |
| --- | --- | --- |
| #87 | Merged 2026-12-01 | Navigation order; "Short Term Goals" and "My Health" names |
| #86 | Merged 2026-12-01 | Quality audit: security, reliability, guidance, accessibility, CSP, ESLint 9 |
| #85 | Closed, not merged | Interactive walkthroughs. **Not approved**, so the current tour is the reference |
| #84, #83 | Closed, not merged | Audit harness; a clear glass dock for every theme |
| #82 | Merged 2026-11-27 | Google Tag Manager on public pages |
| #81 | Merged 2026-11-26 | Emerald Liquid Glass and three reference palettes. The product owner retired these four themes on 2026-12-01; PR #88 removes them |
| #80, #79, #78 | Merged 2026-11-26 | Capture editing polish, the theme-aware dock and glass sliders, mobile menu fix |
| #77 | Closed, not merged | The previous native app. Reviewed in `PREVIOUS_NATIVE_REVIEW.md` |
| #76 | Merged 2026-11-25 | Phase 04 web release |

## Production compared with the repository

The production Trust Center (https://itsdoordie.site/trust, fetched 2026-12-01) lists "My Health" and "Short Term Goals" under "Where you record". That wording comes from PR #87, so production includes the baseline. Signed-in pages were not compared, because that needs a production account.

The same page says DoOrDie does not "come from an app store". That copy has to change when a native app is published; it is recorded for `RELEASE_READINESS.md`.

## Test results on the baseline

All of these were run in this sandbox on 2026-12-01, on the baseline tree.

| Check | Command | Result |
| --- | --- | --- |
| TypeScript | `npx tsc --noEmit` | Pass |
| Lint | `npx eslint src --max-warnings=0` | 0 errors, 0 warnings |
| Opacity scale | `npm run check:classes` | Pass, 381 files |
| Unit tests | `npm test` | 361 of 361 |
| Database | `npm run test:db` | Schema plus 21 migrations applied twice; 10 check suites pass (isolation, platform, trust, help, live updates, presence, sync safety, sleep push actions, web release, feedback seen) |
| Production build against the mock backend | run by `npm run test:e2e` | Built |
| Student end-to-end | `npm run test:e2e` | 24 of 24 scenarios |
| Admin end-to-end | `npm run test:e2e:admin -- --no-build` | 29 of 29 scenarios |

## Synthetic data for visual references

- **Account.** The demo's sample account: "Meera", made-up data generated in the browser, nothing saved.
- **Clock.** The browser clock is fixed at `2026-12-01T10:00:00+05:30` (a Tuesday) with timezone `Asia/Kolkata`, so dates, streaks and counts are the same on every run.
- **Demo chrome.** The demo's bar and guide are hidden for the screenshots.
- **Not available in the demo.** Help & Feedback is for signed-in accounts only, so the demo's dock has no Help button. References that need it will be captured from a mock-backend account made by the e2e harness.
- **No production records are used anywhere.**

The capture script is `scripts/mobile-parity/capture-web-references.mjs`. Images and `manifest.json` go to `evidence/web/`.

## Environment

| Capability | This sandbox |
| --- | --- |
| OS | Amazon Linux 2023, x86_64, 8 CPUs, 30 GB RAM, 84 GB free disk |
| Network | Open internet |
| Node.js | 22.23.4 (Expo SDK 58 needs 22.13 or newer) |
| Java | 17, 21 and 25 through mise (Android builds need 17) |
| Browser automation | Playwright 1.65.1 with Chromium |
| Android SDK, emulator, `adb` | Not installed. **No `/dev/kvm`**, so the Android emulator cannot run here |
| macOS, Xcode, iOS Simulator | Not available |

The native app can be type-checked, linted, unit-tested and bundled for iOS and Android here, and an Android debug build can be compiled. It cannot be run or screenshotted here on iOS or Android. Native visual acceptance therefore needs the product owner's Mac (Xcode 26.4 or newer for SDK 58) or a device; see `DEVICE_VERIFICATION.md`.

## Previous native implementation

The full review is `PREVIOUS_NATIVE_REVIEW.md`. In short:

- **Keep:** the store factory and snapshot adapter, the sync engine's stop check, and `cloud.ts`, `links.ts`, `pkce.ts`, `native-bedtime.ts`.
- **Correct before use:**
  - `account.ts`, `session.tsx`, `offline.ts`, `credentials.ts`, the push and notification files, journal, attachments and backup
  - the transport's `accountSession`
  - the migrations
- **Rebuild:** the whole UI layer and the native push dispatch.
- **Main risks:**
  - Both old migrations collide by timestamp with migrations now on main.
  - The old dispatch change would remove main's batching and endpoint checks.
  - Four of the web's theme ids crash the old palette lookup.
  - Losing the database key on a new device has no recovery path.
  - Sign-out and cold start need a connection.
