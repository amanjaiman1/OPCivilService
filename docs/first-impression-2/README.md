# FIRST IMPRESSION 2.0: the public home page for DoOrDie 2.0

The home page (`/`) now opens with DoOrDie 2.0 and its film, then Echo and
Focus Mode, then the rest of the product, with screenshots re-taken from the
app as it is today.

## What changed

| Area | Before | After |
| --- | --- | --- |
| Opening | "DoOrDie. Your UPSC preparation, connected." with the dashboard in a window and a phone | H1 "DoOrDie 2.0: Your preparation. Reimagined.", then "Less complexity. More clarity.", the lede, Start for free and Explore the demo, Watch how it works, and the film right under them |
| Film | 58-second film hosted here (`public/media/`, 23.8 MB in four files), its own section after the creator, custom player and captions | The DoOrDie 2.0 film from DoOrDie's YouTube channel (2:01). The page shows a 16 KB local copy of its thumbnail and a play button. YouTube's privacy-enhanced player loads in the same 16:9 frame only after play is pressed |
| Echo and Focus Mode | Not on the page | A section of their own (`#new-in-2`), with the real screens on a phone, a CSS waveform with the sentence the screenshot was taken with, and a drawn Focus timer. The section says the team switches them on for accounts in stages and that both can be tried in the demo. It renders only in a build that offers them (`signature.ts`) |
| Everything in one place | Roadmap, Daily Capture, Revision and Mock Analytics cards, plus the revision ladder | Short Term Goals, My Habits, Personal Diary and My Health cards, two to a row. The other modules stay in the three groups below them |
| A closer look | Six screens, then a three-step "How it works" | The same six screens with new pictures and tab names (Home, Your day, Roadmap, Syllabus, Revision, Mock Analytics). "How it works" is removed, and its guide link moved to the connected-system section |
| Screenshots | Taken 2 December 2026 | All re-taken on 4 December 2026 with a sample account, adding Habits, Diary, phone shots of Goals, Habits, Diary and Health, and Echo and Focus Mode on a phone. Every alt text is rewritten to match its picture |
| SEO | VideoObject with a local `contentUrl` and captions | VideoObject with YouTube's facts (title, 2:01, 4 Dec 2026) and `embedUrl`; `softwareVersion: "2.0"`; Echo and Focus Mode in `featureList` where the build offers them; the shared link's title is "DoOrDie 2.0: Your preparation. Reimagined." The page title, description, canonical and indexing are unchanged |
| Privacy policy | No mention of YouTube | "Videos from YouTube" (`#videos`): nothing loads until play is pressed, and what pressing play connects to |

Order of sections: hero (with the film), Echo and Focus Mode, how it fits
together, the creator, everything in one place, a closer look, the demo,
student experiences, privacy and reliability, product updates, guides and
tools, questions, the way in.

## The film

- **Before play is pressed:** no iframe, no YouTube script and no request to any YouTube host. That holds through loading, scrolling, hovering, focusing and clicking elsewhere on the page (checked in the browser suite; 0 YouTube requests in 20 seconds in the performance run).
- **After play is pressed:** the player loads from `www.youtube-nocookie.com` with `autoplay=1`, because the press is the request to play. Focus moves into the player, and nothing on the page moves (layout shift 0). The IFrame API (`www.youtube.com/iframe_api`) loads after the press too. The film pauses when the tab goes to the background.
- **When it fails:** an error code or being offline shows a message in plain words, with "Watch on YouTube" (which takes focus) and, where it can help, "Try again". A "Watch on YouTube" link also sits under the frame at all times. Without JavaScript the frame itself is a link to the film on YouTube.
- **The existing Content Security Policy already allowed both hosts** (`frame-src` and `script-src`). It is unchanged.
- **Embedding:** YouTube's oEmbed answers for the video, which it does only for embeddable videos. The video is **unlisted** on YouTube. In this sandbox YouTube answers the player with `LOGIN_REQUIRED: "Sign in to confirm you're not a bot"`, a check on the sandbox's network. The browser suite therefore uses a stand-in for YouTube, and the real run shows the fallback (`evidence/after-film-pressed-youtube-1440.jpg`).

## Measurements

Lab runs on the same machine with the same build settings and the mock database (`scripts/perf/measure.mjs --only public --runs 5`). Each figure is the median of five runs. Raw data is in `data/`.

| `/` | LCP | CLS | TBT | Transfer | JS | Requests | DOM nodes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Desktop, before | 344 ms (dashboard screenshot) | 0 | 0 ms | 514 KB | 186 KB | 42 | 1643 |
| Desktop, after | 344 ms (film thumbnail) | 0 | 0 ms | 489 KB | 187 KB | 42 | 1701 |
| Mobile, before | 1444 ms (lede) | 0 | 99 ms | 411 KB | 171 KB | 30 | 1646 |
| Mobile, after | 1420 ms (lede) | 0 | 104 ms | 380 KB | 172 KB | 29 | 1702 |

Twenty seconds after load, untouched, both versions download 0 KB of media. The deployment is 23.8 MB smaller without the four film files.

## Verification

- `npx tsc --noEmit`, `npm run lint`, `npm run check:classes`: clean.
- `npm test`: 1393 tests, all passing. `tests/home.test.ts` covers the order, the words, the links, the screenshots and crops, the build gating of Echo and Focus Mode, and the film's no-request rules.
- `npm run test:e2e:home`: 20 scenarios, all passing, on a production build with Echo and Focus Mode on, as in production. They cover the order and the first screen, the creator in the first half of the page, frame widths of 960, 880, 800 and 680 px and the full width on phones, no YouTube request before play, the same frame and focus after play with layout shift 0, the error and offline fallbacks, Echo and Focus Mode with no microphone or Echo runtime requested, the screen tabs, the demo, the redirects, no horizontal overflow from 320 to 1920 px, reduced motion, no JavaScript, and axe (no WCAG A or AA violations) in all four themes at 1440 and 390 px.
- `npm run seo:audit:local`: no failures. Its rules now accept a VideoObject with `embedUrl` and no `contentUrl`, and allow YouTube's privacy-enhanced embed as the only off-site address a VideoObject may name.
- Real browser checks: by keyboard at 1440 px (Watch how it works, Tab to the play button, Enter) and by touch at 390 px. Pictures were also checked at 320, 360, 768, 1024, 1280 and 1440 px.

## Notes

- Echo and Focus Mode are released, but the Admin Center decides who gets them, and they are off by default. The page says that and doesn't claim they are on for everyone.
- VITALIS and CHRONICLE are not modules of DoOrDie (`docs/genesis/FINAL_REPORT.md`), so the page describes My Health and the Daily Journal by their own names.
- The brand sharing card (`public/og/doordie.png`) still shows the earlier dashboard. Run `npm run seo:og -- --brand` to redraw it from the new screenshot.
