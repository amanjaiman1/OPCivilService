# The DoOrDie emblem

The brand icon is one image: the glass emblem (white concentric rings and a
crimson orb, on a transparent background). Every place that shows it, from a
16 px browser tab to the social cards, is made from that file. Nothing
recolours, redraws or filters it for colour.

## The master

`brand/doordie-mark.png` is the emblem exactly as supplied: 1254 × 1254, RGBA,
sha256 `1a427bce6100ea170c03b4396617e998e3ab5c780fd761635d693561c04e3427`.
It sits outside `public/`, so it is never served, and `.vercelignore` keeps it
out of deploys. Nothing writes to it.

## Making the derivatives

```bash
npm run brand:assets     # node scripts/brand-assets.mjs
```

Every derivative starts from the same preparation, done in memory:

1. The faint haze far from the emblem is removed: pixels with alpha 4 or less
   that are 6 px or more from its body. In the supplied file that is 55,983
   near-white pixels of background residue. The glass itself is untouched.
2. The emblem is trimmed to its edges and centred on a square canvas, scaled
   once from full resolution (Lanczos). "Height" below is the emblem's height
   as a share of the square; its width follows from its own proportions
   (0.916 of its height), never stretched.

| File | Size | Background, height | Used by |
| --- | --- | --- | --- |
| `public/brand/doordie-mark-{64,128,256}.webp` | 3.6, 8.8, 20.9 KB | transparent, 94% | `BrandMark`, everywhere in the interface |
| `public/brand/doordie-mark-512.png` | 62 KB | transparent, 94% | a stable public URL for the emblem |
| `public/brand/doordie-logo-512.png` | 58 KB | ink tile, 76% | the Organization logo in structured data |
| `public/icons/favicon-{16,32,48,64}.png` | 1–4 KB | transparent, 98% | browser tabs |
| `src/app/favicon.ico` | 9.6 KB | transparent, 98% | `/favicon.ico` (16, 32, 48 and 64 inside) |
| `public/icons/icon-{192,512}.png` | 13, 57 KB | ink tile with transparent rounded corners (22.5%), 74% | the manifest (`any`), its shortcuts, notifications |
| `public/icons/icon-maskable-{192,512}.png` | 13, 53 KB | full-bleed ink tile, 70% | the manifest (`maskable`) |
| `public/icons/apple-touch-icon.png` | 12 KB | ink tile, 74% | iOS home screen (180 px) |
| `public/icons/badge-96.png` | 4 KB | white silhouette, 94% | Android's notification badge |
| `src/lib/brand/assets.ts` | | | every URL above, with its version, and the orb's position |

Choices behind them:

- **Small sizes are their own files.** No page loads the 1254 px master or the
  512 px images for a 28 px emblem: `BrandMark` offers the 64, 128 and 256 WebPs
  through `srcset`, and the browser picks one for the size and screen.
- **Favicons stay transparent**, at 98% of the square, with a slight sharpen
  at 32 px and below and a faint ink edge (the default theme's ink, `#181828`,
  scaled to the size). Without the edge, white glass disappears on a white tab
  bar. They are static.
- **Installed-app icons sit on a tile.** Launchers, splash screens and iOS draw
  icons on backgrounds the page doesn't control, and the white glass vanishes
  on a light one. These use a deep ink tile (a radial gradient from `#2c2a3d`
  to `#0e0d15`, the default theme's ink deepened). The maskable icons fill the
  whole square and keep the emblem inside the centred circle 80% wide (the
  safe zone), so any mask shape leaves it whole.
- **The badge is a silhouette.** Android draws a notification badge from its
  alpha only; the old badge (the 192 px icon, an opaque square) showed as a
  white square.
- **Versions are automatic.** Every URL the site uses carries `?v=<hash>`, a
  hash of the master and the script, so a new emblem gets new URLs, and those
  are cached for a year as immutable (`next.config.mjs`: `/icons/*`, and
  `/brand/*` with a version). The script stamps the version into
  `public/manifest.webmanifest`, `public/sw.js`, `public/offline.html` and
  `public/updating.html`, and writes `src/lib/brand/assets.ts`.
- **Stable addresses.** `/brand/doordie-logo-512.png` (opaque) and
  `/brand/doordie-mark-512.png` (transparent) also answer without a version,
  for links from elsewhere. Without one they keep the default cache and are
  checked again, so a future emblem replaces them everywhere.

## In the interface

`src/components/brand/brand-mark.tsx`:

- `BrandMark`: the emblem. `size` is the CSS width it is drawn at (it picks the
  image); `label` names it for assistive technology (without one it is
  decorative); `interactive` adds the hover response; `lazy` defers it below
  the fold. Its box has a fixed width and height, so it never shifts layout.
- `BrandWordmark`: "DoOrDie" in the public site's type, as before.
- `BrandLogo`: the two together, for the public site's header and footer.

The app's own wordmarks (sidebar, top bar, Admin Center, sign-in) keep their
type and sit beside a `BrandMark`. The styles are global
(`src/components/brand/brand.css`, loaded by the root layout), so the emblem is
in the first paint of every page.

### Themes

On Dark the emblem is shown as supplied. On the light surfaces (Light,
Lavender, Crimson Liquid Glass) it gets a hairline `drop-shadow` in the theme's
own ink (`--paper`), so the white rings keep an edge against white. This adds
no colour to the glass and puts nothing behind it. A mark on a dark band inside
a light theme opts out with `data-brand-surface="dark"` on an ancestor.

### Motion

- **Hover**, in a prominent link (the site header and footer, sign-in, the
  app's rail, sidebar and top bar, the creator page's DoOrDie link): the orb
  lights from within (a soft crimson
  glow behind the glass, at the orb's position) and a reflection, masked to the
  emblem's own shape, crosses it once. The emblem doesn't move, rotate or
  change colour. Under reduced motion the glow simply fades in and the
  reflection is off; on touch screens the reflection is off.
- **The start-up screen** (Liquid Ripple): the emblem sits in the innermost
  layer and its orb's light rises and settles with each swell, by opacity only.
  Under reduced motion it is still.

## Metadata

- `src/app/layout.tsx` links the favicons (16, 32, 48), the app icons (192,
  512) and the Apple touch icon from `BRAND_ICONS`; Next.js adds
  `/favicon.ico` itself.
- `src/lib/seo/config.ts` gives the Organization's `logo` as
  `BRAND_IMAGES.logo512`, an absolute URL.
- The social cards (`public/og/*`, `public/creator/og-creator.png`) are drawn by
  `scripts/seo-og-image.mjs`, which places the 256 px WebP beside the wordmark.
  After a brand change, run `npm run seo:og -- --brand` to draw them again. They
  stay full banners.
- Canonical URLs, the sitemap and site verification don't involve the logo and
  are unchanged.

## Not the brand icon, so unchanged

- The Diamond Crystal dock, Echo, Focus Mode, Roadmap and every navigation and
  feature icon.
- The creator page's watermark (`src/app/(marketing)/creator/page.tsx`): a
  line drawing of the emblem's geometry at 9% opacity, part of that page's
  noir art rather than a logo.
- `AnimatedMark` in `src/components/tour/kit.tsx`, which nothing renders.
- There is no native app in this repository.

## Checking it

```bash
npm run test:e2e:brand               # builds against the mock Supabase, then runs
npm run test:e2e:brand -- --no-build
```

In Chromium, it checks that every icon, manifest entry and logo URL resolves and
is cached as immutable; that each emblem on the page is one of the brand's
WebPs, loaded, square, sharp enough for its size and screen, and has no colour
filter; and that no drawing of the old mark is left. It covers the public site,
the hover, sign-in, the app in all four themes, the start-up screen, the
offline and updating pages and the Admin Center, at 1440 and 390 px.
Screenshots go to `docs/brand/evidence/`.
