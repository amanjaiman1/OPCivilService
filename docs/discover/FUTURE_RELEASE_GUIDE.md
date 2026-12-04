# Preparing the next release

> **Discover ONE:** a routine release no longer needs steps 2 to 5. A
> Discover package describes its own improvements and notes, and Express
> Studio checks, previews and publishes it. See
> [../discover-one/OWNER_GUIDE.md](../discover-one/OWNER_GUIDE.md) and
> [../discover-one/AI_PREPARATION_GUIDE.md](../discover-one/AI_PREPARATION_GUIDE.md).
> #112 to #114 are prepared as
> [../discover-one/examples/the-next-evolution.discover.json](../discover-one/examples/the-next-evolution.discover.json).
> The code route below still works, and is still needed for new samples,
> destinations, walkthroughs and pictures.

How the release after The Next Chapter is made. Facts live in code, and
the arrangement and publication happen in Release Studio. A release with
the existing presentation presets needs no new component.

## What is code and what isn't

| Part | Where | Needs a pull request? |
| --- | --- | --- |
| Facts about each improvement: what changed, for whom, where it is, its PRs and files | `src/lib/discover/inventory.ts` | Yes |
| Smaller changes for All changes | `src/lib/discover/release-notes.ts` | Yes |
| The record of every PR in the new range and what happened to it | `src/lib/discover/pr-ledger.ts` | Yes |
| The release: chapters, words, order, layout, art, motion, audiences, announcement | A manifest: Release Studio's working copy, or `src/lib/discover/releases/<id>.ts` for the catalog | No, if made in Release Studio |
| A new interactive demonstration, destination, walkthrough or evidence image | `demonstrations.ts` with `src/components/discover/demos/`, `destinations.ts`, `evidence.ts` with `public/discover/evidence/` | Yes |
| Publication, corrections, rollback, the announcement | Release Studio and Popup Studio | No |

## Steps

1. **List what was merged since:**
   ```bash
   npm run discover:intel -- --since the-next-chapter --out next.json
   ```
   This reads git history, and GitHub through `gh` if it is signed in. It
   marks combined and carried PRs so nothing is counted twice, leaves out
   open and unmerged ones, and names released PRs the inventory doesn't
   describe yet. It writes only the report.
2. **Write the facts** in a pull request:
   - inventory entries for each improvement students can meet;
   - release notes for the small ones;
   - ledger entries for the new range.

   Each entry cites its PRs and real files; the tests check the files exist.
   Use the PRs' own descriptions, and claim nothing absolute.
3. **Check:** `npm run discover:validate` and `npm test`. The validator
   refuses:
   - a feature or note from PRs outside the release's own `includedPrs` (an
     improvement already told, or one that belongs to a later release);
   - a range overlapping a published or archived release;
   - an open or unmerged PR;
   - a feature placed twice;
   - unknown ids, markup and links.
4. **Merge the facts.** Nothing changes for students: nothing is published.
5. **Arrange the release** in Release Studio → **Create a release**.
   Either:
   - **Import a manifest** prepared beforehand (an import that isn't valid
     is refused whole, with every problem listed); or
   - start from the catalog, if the manifest was added to code in step 2.

   Then work through Identity, Inventory, Experience and Availability.
6. **Review and publish**: submit, preview on a phone and a desktop,
   **Publish…** → **New release**, and create the announcement
   ([OWNER_DEPLOYMENT_GUIDE.md](OWNER_DEPLOYMENT_GUIDE.md) steps 13 to 16).

After publication:
- Home's card and `/whats-new` follow the newest release.
- Settings → Product updates keeps the earlier one in History.
- Only the newest is announced.
- Students' progress is kept per release.

## The next release's candidates

| PR | What | Note |
| --- | --- | --- |
| #112 | ASCEND, HORIZON, RHYTHM: Short Term Goals, the Roadmap and My Habits, regenerated | Merged 3 December 2026. INTENT's captions in The Next Chapter already say these pages changed since |
| #113 | Project DISCOVER | This PR, open until merged. The fixture leaves it out; whether a release mentions What's new itself is the owner's choice |
| #114 | Mobile Settings responsiveness | Merged 3 December 2026 |

Run step 1 again when preparing, to catch anything merged later.

## A worked example: "A Steadier Rhythm"

`tests/fixtures/discover/next-release.ts` is a second release built the way
steps 2 and 5 describe. It exists for the tests only, and none of it is in
the app's inventory or catalog:

- Range #112 to #114: `includedPrs` [112, 114], `excludedPrs` [113].
- Four features:
  - `ascend-goal-spaces` (#112);
  - `rhythm-habit-views` (#112);
  - `horizon-roadmap-views` (#112);
  - `mobile-settings` (#114).
- One note: `password-change-busy` (#114).
- Three chapters in a different order (habits first), using the same
  presets: `editorial`, `gallery` and `quiet` layouts; `horizon`,
  `notebook` and `shield` art; `calm` and `still` motion. No new code.

`tests/discover-future-release.test.ts` (7 tests) shows that:
1. It is refused until its facts are in the inventory, then validates; and
   its range can't overlap The Next Chapter's once that is published.
2. A chapter of The Next Chapter's features can't join it: nothing is
   told twice.
3. The two releases have stable identities, and publishing one doesn't
   touch the other.
4. The same presentation presets work in a different arrangement, with no
   new code.
5. Progress is kept apart per release, and History lists both, newest
   first.
6. Entry points follow the newest release, keep the older one in Settings,
   and announce only the latest.
7. Each feature is offered as the running version has it: present once its
   facts ship, retired if they're taken out.

To prepare it for real:
1. Copy the fixture's features and note into `inventory.ts` and
   `release-notes.ts`, checking each against the merged code.
2. Add #112 to #114 to the ledger.
3. Then follow the steps above.
