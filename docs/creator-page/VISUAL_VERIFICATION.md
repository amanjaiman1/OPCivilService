# The Creator page: visual verification

Actual browser screenshots from `npm run test:e2e:creator -- --shots`
(Chromium, a production build on the real canonical origin, the mock
Supabase, 2 December 2026). The analytics banner is dismissed first. Files are
in [`evidence/`](evidence/).

## Widths: the hero's first viewport

`hero-320.png`, `hero-375.png`, `hero-390.png`, `hero-430.png`, `hero-768.png`,
`hero-1024.png`, `hero-1280.png`, `hero-1440.png`, `hero-1920.png`.

At every width the test asserts: no horizontal scroll, the name on one line,
and both the name and the portrait inside the first viewport. On a computer
the three profile buttons are in it too (1440×900).

## Sections, after the reveal has played (1440 and 390)

| Section | Desktop | Phone |
| --- | --- | --- |
| Professional introduction | `engineer-desktop.png` | `engineer-mobile.png` |
| Education | `education-desktop.png` | `education-mobile.png` |
| Product story | `story-desktop.png` | `story-mobile.png` |
| The journey diagram | `journey-desktop.png` | `journey-mobile.png` |
| Engineering (heading) | `engineering-desktop.png` | `engineering-mobile.png` |
| Engineering bento | `bento-desktop.png` | `bento-mobile.png` |
| Technology | `technology-desktop.png` | `technology-mobile.png` |
| Featured product | `product-desktop.png` | `product-mobile.png` |
| Engineering philosophy | `philosophy-desktop.png` | `philosophy-mobile.png` |
| Creator's letter | `letter-desktop.png` | `letter-mobile.png` |
| Connect and closing | `connect-desktop.png` | `connect-mobile.png` |
| Footer with "Meet the Creator" | `footer-desktop.png` | `footer-mobile.png` |
| The whole page | `full-desktop.png` | `full-mobile.png` |

The test also asserts that every revealed part has finished at full opacity.

## States

| State | File | What is checked |
| --- | --- | --- |
| Profile buttons, focus and hover | `profile-buttons.png` | Destinations, `rel="me"`, a visible focus outline |
| Reduced motion | `reduced-motion.png` | No element animates; everything visible at once |
| No JavaScript | `no-javascript.png` | Every section visible; the reveal never switches on |
| Dark theme | `theme-dark.png`, `theme-dark-engineering.png` | Black canvas, light text, crimson accents |
| Reduce transparency | `reduce-transparency.png`, `reduce-transparency-engineering.png` | Solid panes; no blur on the portrait tag |

Dark and Reduce transparency are applied the way a signed-in visitor gets
them: the pre-paint theme script reads the saved appearance.

## Reviewed by eye

Every section was looked at on desktop and phone during the build. Fixed along
the way: the name wrapped to two lines and pushed the buttons below the fold
(now one line at every width); the product heading broke after "DoOrDie" and
the screenshot caption sat under the phone (both fixed); under reduced motion
the hero's delays held text hidden (now no entrance at all).
