# Final accessibility review

Run on 3 December 2026 on the final Phase 04 code, in Chromium through
Playwright with emulated viewports. Results:
`docs/discover/evidence/phase04/a11y.json` (from
`node scripts/discover/a11y-audit.mjs`) and `checks.json` (from
`node scripts/discover/evidence.mjs --out=phase04`).

**Not covered here:** Firefox and WebKit (Safari), physical phones and
tablets, and screen readers (NVDA, JAWS, VoiceOver, TalkBack). See the last
section.

## Automated rules

axe-core 4.12.1, WCAG 2.0 and 2.1 levels A and AA, **41 pages, 0
violations**:

| Pages | Count |
| --- | --- |
| Discover overview, a chapter, All changes, the closing, History; Home's card; Settings' Product updates; Help & feedback's entry; each in Lavender, Light, Dark and Crimson Liquid Glass | 32 |
| `/whats-new` at 1280 and 390 px | 2 |
| Release Studio: overview and the six stages (Identity, Inventory, Experience, Availability, Preview, Publication) | 7 |

## Widths and short screens

Each page loaded at 320, 360, 390, 430, 768, 1024, 1280, 1440 and 1920 px,
and on two short screens (a phone in landscape, 740 × 360, and a laptop,
1280 × 600). A page passes when nothing scrolls sideways.

| Pages | Checks | Result |
| --- | --- | --- |
| Discover overview, chapter, All changes, closing, History; Home's card; Settings | 77 | All fit |
| Release Studio overview and Inventory | 22 | All fit |
| `/whats-new` | 2 | All fit |
| The evidence run: overview, chapter, chapter with a sample, All changes | 40 | All fit |

Phase 04 fixed what these checks found (D-05, D-09):
- Release Studio's editor grid now shrinks to the screen.
- Chapter steps, samples and the chapter rail may shrink, and long rail titles end with an ellipsis.
- Home's card wraps its heading and keeps its button inside the card.

Images: `evidence/phase04/widths/`, `phone/`, `desktop/`.

## Display settings

| Setting | Result | Evidence |
| --- | --- | --- |
| Forced colours (Windows High Contrast, emulated) | The main action stays visible on the overview (Explore), a chapter (Next) and Home's card | `a11y/forced-colors-*.jpg` |
| Text at 200% (root font size) | Overview and Home's card fit at 390 and 1280 px. A chapter scrolls sideways at both: the decorative exhibit art is wider than the column, while text and controls stay readable and reachable (O-01, P3) | `a11y/large-text-*.jpg` |
| Reflow at 320 CSS px (WCAG 1.4.10) | Passes on every page (the 320 px row above) | `widths/*-320.jpg` |
| Reduced motion | The welcome is still; samples don't move by themselves | `motion/welcome-reduced-motion-150ms.jpg`, `reduced-motion-discover.jpg` |
| Reduced transparency | Surfaces are drawn without blur | `reduced-transparency-home-card.jpg` |
| Four themes | Checked by axe in each, with images | `themes/` |

## Keyboard and focus

- `test:e2e:discover` (28/28):
  - Skip intro settles with a key or focus, and nothing in it is hidden from a keyboard.
  - A chapter's heading has focus on arrival, and the arrow keys move between chapters (never from a field or a sample).
  - The before/after slider moves with the arrow keys.
- `test:e2e:releases` (23/23): the evidence scenario reaches Home's card
  from the keyboard (`keyboard-home-card.jpg`). Release Studio's stages are
  buttons in an ordered list, the current one marked `aria-current="step"`,
  with a visible focus ring.
- Controls are at least 44 px tall (Home's card button is `min-h-11`).

## Motion

Nothing loops. Anything that moves by itself stops within 5 seconds
(WCAG 2.2.2), and reduced motion means still. The welcome sequence frames
are in `evidence/phase04/motion/`.

## What remains unverified

| Item | Why | Owner check |
| --- | --- | --- |
| Firefox and WebKit | The browsers were installed, but their system libraries can't be installed on this sandbox (no package manager, read-only system) | Open `/discover`, a chapter and Release Studio in Firefox and Safari on the Vercel preview |
| Physical devices | Emulated viewports only | An iPhone and an Android phone: Home's card, a chapter, a sample, the announcement |
| Screen readers | axe checks names, roles and structure, not the spoken experience | VoiceOver on iOS or macOS, and NVDA on Windows, through the overview and one chapter |
| Zoom at 400% in a real browser | Emulated by width (320 px) | Browser zoom on a 1280 px window |

These are conditions for production activation
([RELEASE_BLOCKERS.md](RELEASE_BLOCKERS.md)), not for merging with Discover
off.
