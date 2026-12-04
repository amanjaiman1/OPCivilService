# Privacy and security

> Phase 01's review. The final review, with the database audit and the hosted checks, is [FINAL_SECURITY_REVIEW.md](FINAL_SECURITY_REVIEW.md).

This review covers what Discover stores, reads and shows, and what it is built to refuse. Phase 01 stores nothing and sends nothing; the findings below also cover the designs Phase 02 and 03 will implement.

## Data handled

| Data | Phase 01 | Phase 02/03 | Who can read it |
| --- | --- | --- | --- |
| Release catalog (manifests, inventory, release notes) | In code; not loaded by any page | Loaded only inside the Discover workspace and `/whats-new` | Anyone who opens them: it is public content by design, and public-safe features only on the public page |
| Discovery progress (`profile.discover`) | Logic only (`progress.ts`); not stored | One record per release in the account's own profile | The account owner, on their own devices and in their own cloud row (RLS) |
| Publication record (`discover_publication`) | Rules only (`studio.ts`) | One Platform setting | Writable with `releases.publish`; its public-safe fields are readable by students through `platform_my_features()` |
| Aggregate progress | Display rule only | Counts per release, on demand | `releases.manage` holders; counts under 5 shown as "fewer than 5" |

### What a progress record holds, and doesn't

A record holds:
- the revision;
- `started` or `completed`;
- finished chapter ids;
- the resume chapter;
- the highest announcement revision dismissed or finished.

It doesn't hold keystrokes, anything typed in a demonstration, time spent, timestamps per chapter, clicks, scroll depth, or anything from the student's preparation records. A test fails if a record grows any other key.

Opening a chapter is never recorded as finishing it. "Completed" is the student's own Finish, or every chapter finished. At most 24 releases are kept, about 270 bytes each.

## Account isolation

- **Progress:** each account's profile is stored under its own key (`lib/account/scope.ts`) and its own `chronicle_state` row (RLS by `auth.uid()`). `createProgressStore` writes only through its own account's port. It writes nothing while another account is active (a switch in progress), which is tested with two accounts and a mid-switch write.
- **Demo:** progress stays in memory; no port is ever called (tested). Demo progress can't become an account's.
- **Demonstrations:** each session is bound to the account it was opened under and disposes itself on any change, including sign-out.
- **No cross-account reads:** nothing in Discover reads another account's data. Aggregate progress is an admin-only SQL function returning counts.

## Content validation (the trust boundary)

Every release is validated before it's read (`validate.ts`), and in Phase 03 every publication record too (`parsePublicationRecord`):

- **Exact shape.** Any key the schema doesn't define is refused, so a manifest can't smuggle a `component`, `script` or `html` field.
- **No executable content.** Demonstrations, destinations, surfaces and walkthroughs are ids resolved through allowlists. Nothing can name a module, a component, a script or a URL.
- **Plain text only.** Refused: `<`, `>`, backticks, markdown emphasis and links, `http(s)://`, `www.`, `javascript:`, `data:` and control characters. Phase 02 renders text as React text nodes, never as HTML.
- **No external destinations.** Every destination is an id in `destinations.ts`, each a same-site path. Tests check each one is a real page, and that each query or anchor is one the page reads. `isSameSitePath` refuses `//host`, backslashes, schemes and spaces, as a second guard for anything that renders an href.
- **Honest claims.** Refused: absolute promises, retired theme names, and Hindi or Hinglish speech offered.
- **Immutability.** A published revision's fingerprint must match, so content can't change silently after publication.

## Authorization

- No client-side flag is treated as authorization. `availability.ts` decides what to offer; the server still enforces what it enforces (`echo_commit`, the Admin API, RLS).
- Release Studio's permissions exist in no role until Phase 03 adds them to TypeScript and SQL together, so publishing fails closed today.
- Every Phase 03 route goes through the Admin API dispatcher. That means a named permission, a same-origin check, rate limiting, and `platform_admin_*` functions that check the role again and audit in the same transaction.
- The demo can't publish, and ordinary students hold no Admin Center permission.

## Analytics and Tag Manager

- **Analytics isolation.** Discover's authenticated pages (`/discover`, Phase 02) belong under `(product)/(app)`. `tests/analytics-isolation.test.ts` then requires `discover` in `PRIVATE_SEGMENTS`, so Tag Manager is kept off them and the private layout reloads a page that still has a container. The public `/whats-new` is a marketing page and follows the existing consent rule: analytics only after Accept all.
- **No new tracking.** Discover adds no analytics event, beacon or event log. Popup Studio's receipts count the announcement, as they do for any campaign. No demonstration input is collected anywhere.

## Security review findings

| # | Finding | Severity | Status |
| --- | --- | --- | --- |
| 1 | A manifest is the only content Discover renders, so an unvalidated manifest could carry markup or links | Medium (if unvalidated) | Mitigated: strict validation with no extra keys, plain text, allowlisted ids. Phase 02 must render through `resolveRelease` of a validated catalog only |
| 2 | Echo's demonstration could accidentally use the account host and save to a real account | High (if mis-wired) | Mitigated by design: the registry says `echo-demo-host`, and `echo-isolation.test.ts` keeps Echo's engine inside Echo's components. Phase 02 must open the demo host only and add a test that the account host is never constructed from Discover |
| 3 | A theme preview calling `applyThemeMode` or `updateProfile` would change the student's theme | Medium | Mitigated: the preview returns attributes for one element; the source test forbids store and document access |
| 4 | Publication could be spoofed on a modified client | Low | A client can only change what its own browser shows. The record is written only through the Admin API with `releases.publish` |
| 5 | Announcements could interrupt sensitive work | Low | `discoverHold` waits for Focus, Echo, unsaved work, uploads, account transitions and popups, then Popup Studio's safe moment |
| 6 | Aggregate progress could identify individuals in small cohorts | Low | Counts under 5 are suppressed in display; Phase 03's function returns counts only |
| 7 | `discover_publication` isn't backed up by Data Guardian (`platform_settings` isn't) | Low | It is reconstructable: one record, set again from Release Studio. The catalog is in git |

No critical issue was found. Phase 01 adds no network call, storage access, secret, environment variable or dependency.

## Data Guardian coverage

Data Guardian backs up `chronicle_state` only (`docs/BACKUP_COVERAGE_MATRIX.md`). A new table wouldn't be included automatically, which is one reason Discover adds none.

| Data | Needs backup? | Covered by | If lost |
| --- | --- | --- | --- |
| Release catalog | No | Git | Restore from the repository |
| Discovery progress (`profile.discover`) | Nice to have | Inside the snapshot, so Data Guardian, the server's recovery copies and Restore from file carry it | A student may be announced to once more or resume from the start; nothing of their preparation is affected |
| Publication record | No | Not backed up (`platform_settings`) | Set again in Release Studio; until then Discover shows nothing, which fails closed |
| Popup Studio announcement campaign | Already documented as not backed up | — | Recreate the campaign |

Every progress record can safely be lost: it changes only what Discover offers, never a student's records.

## Account deletion

Progress lives in the profile, so deleting the account deletes it with the snapshot, as today. The publication record and catalog hold no personal data. Aggregate counts hold no identity.

## Phase 02, in practice

- **Progress** is written to `profile.discover` only on an explicit action (opening a chapter moves the resume point; "Mark explored and continue" and "Finish exploring" record it), only for the active account, and holds ids and times only. The browser suite checks the record's keys and that Discover makes no request of its own: it rides the ordinary sync.
- **Samples** read nothing of the person's and write nowhere. The browser suite checks the account's journal, health log, subjects, books, revisions, goals, diary and theme are unchanged after each sample, and that Echo's sample sends nothing to the server.
- **No release words in the browser bundle**: pages are built on the server, and a production build's client chunks contain none of the catalog's text (checked by searching them).
- **Production**: every Discover address is a 404 (checked on a `VERCEL_ENV=production` build), and `/discover` is private for analytics (`PRIVATE_SEGMENTS`) with `noindex`.

