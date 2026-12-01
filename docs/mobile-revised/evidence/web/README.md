# Web reference library

These screenshots of the approved web app are the visual specification for the native screens. They were made with `scripts/mobile-parity/capture-web-references.mjs`.

**Source.** `main` (`d6489259`) with the three-theme change of PR #88 applied. That change only alters the Appearance picker; every other screen matches `main`.

**What is in git.** I chose this on 2026-12-01; the product owner left the choice to me. Git holds only the 54 references (5 MB) that the 05C design gate is judged against:

- Lavender, the default theme: every Home, Daily Capture, drawer and overlay screen.
- Light and Dark: the first screens of Home and each Capture section, the drawer and Appearance.
- Reduced transparency, in all three themes.

The rest of the library, about 31 MB in all, stays out of git. `manifest.json` lists every image, and the script makes the same images again exactly from the same build, clock and sample account. The rule is in `../.gitignore`.

## How they were made

- **Build.** A production build against the mock backend. **Account.** The demo's sample account (made-up data). The demo's own bar and guide are hidden.
- **Clock.** Fixed at 2026-12-01 10:00 India time, so dates and numbers repeat exactly on every run.
- **Format.** JPEG at quality 78. `manifest.json` lists every image with its route, state, device, theme and size.
- **Motion.** Reduced motion was on, so every shot shows the settled state. Motion is compared from recordings instead; see `ANIMATION_PARITY.md`.

| Folder | Device | Contents |
| --- | --- | --- |
| `phone/lavender`, `phone/light`, `phone/dark` | 390 × 844 at 2x | 89 images each (see below) |
| `phone/<theme>-reduced` | 390 × 844 at 2x | Home, the drawer and Capture's Study section with reduced transparency |
| `tablet/lavender` | 820 × 1180 | Every app page and Capture |
| `desktop/lavender` | 1440 × 900 | Every app page and Capture |

Each phone theme folder holds:

- every app page
- long pages screen by screen: `--01`, `--02`, …
- the drawer, at its top and its end
- Appearance, search, the account menu and the notification centre
- Daily Capture's four sections, screen by screen

`phone/lavender` also holds the signed-out welcome and sign-in screens (`welcome.jpg`, `login.jpg`, added with native sign-in on 2026-12-01; `--only auth` makes them again).

There are 328 images, about 30 MB in total.

## Corrections on 2026-12-01

- **Daily Capture.** The first library's Capture references (`capture-day`, `capture-life`, `capture-goals` and `capture-habit` in every theme) all showed the Daily Journal page: the sheet had closed before the screenshots, so each section's screens were one identical picture. Each section is now captured in a fresh browser context, and the script fails rather than file a picture if the sheet isn't open. The images in git are the corrected ones.
- **Hover states.** The pointer used to rest where the demo guide's "Hide the guide" button had been, so `dashboard--01` showed the Total hours card lifted and outlined, `dashboard--04` showed a bar's tooltip, and the reduced-transparency Home did too. A phone never shows these. The pointer now moves to the corner first.
- **Home is unchanged.** After Home's figures moved to `src/lib/home.ts`, and before the pointer fix, a recapture produced every Home screen byte for byte the same in all three themes: the check that the web dashboard still draws exactly what it did.

## Overlays corrected on 2026-12-01

Taken after the long page pass in the same browser tab, the overlay references were wrong: `overlay-appearance`, `overlay-search` and `overlay-account-menu` were all Home itself, byte for byte, and the drawer was drawn without its scrim. Each overlay, the drawer included, is now captured in a fresh browser context on Home, and the script fails unless the overlay is on screen. The images in git are the corrected ones; the drawer now shows the page beside it dimmed, as the live web does.

In the Light and Dark `overlay-appearance` references, Lavender is the chosen card: the script paints each theme without choosing it, and the sample account's saved theme is Lavender. In the app the chosen card is the theme in use, so the native previews differ there.

## Names

- `dashboard--03.jpg`: Home, third screen down.
- `wellbeing__sleep.jpg`: `/wellbeing/sleep`.
- `capture-goals--02.jpg`: Daily Capture, Goals section, second screen.
- `overlay-drawer.jpg`: the navigation drawer over Home.

## Not covered yet

These states need something the demo cannot show. Each will be captured when its module is migrated (milestone in brackets):

- **Help & Feedback and the dock's Help button.** Signed-in accounts only. Needs a mock-backend account (05C for the dock, 05E for the sheet).
- **Empty states.** Need a new account with no records (per module, 05C onward).
- **Loading, error and offline states.** Need throttled or blocked requests (05C onward).
- **Editing, selection and validation states inside forms.** Per form (05C onward).
- **The feature tour and entry guides** (05E).
- **The review invitation**, which needs real use over days (05E).

To regenerate, see the header of the capture script. Use `--clean` for a fresh library, or `--only`, `--theme` and `--routes` to replace part of it.
