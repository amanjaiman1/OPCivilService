# GENESIS — design system

*Ambition. Clarity. Possibility. Calm confidence.* One composition in three zones, drawn from the theme's own tokens.

The code is in `src/components/dashboard/genesis/`: `genesis.module.css` for Home and `living-horizon.module.css` for the landscape. The pure parts are in `src/lib/genesis/`.

## Structure: three zones, three surfaces

| Zone | Holds | Surface |
|---|---|---|
| **01 Your World** | Home's title and the date, How to fill, the greeting, a line for the time of day, the ambition (day of preparation, the exam and its date, the mission), the countdown, **the next step**, and the Living Horizon | One card (radius 1.75rem), the landscape inside it |
| **02 Your Today** | Study, Revision, This week's plan, Short Term Goals, My Health and My Habits, each only when it means something today | One card, rows divided by hairlines |
| **03 Your Growth** | The last 14 days, Moments of Progress, More insights, and links to the Study Heatmap, Performance Review and Study Coach | One card in two halves, and the insights panel on request |

A new account sees **Your World** as a beginning (one step, and Explore DoOrDie), a compact **Your Today**, and **Explore DoOrDie** in place of Your Growth.

The old Home had 13 panels and 14–15 surfaces. GENESIS has three surfaces at every stage. There is one DOM for every width, in reading order: World, then Today, then Growth.

## Layout follows the width Home actually has

Home is a container (`container: genesis / inline-size`), so it lays itself out by its own width, not the window's. A docked sidebar, a collapsed one, or the 1024–1279 px flyout are all accounted for without measuring anything.

| Home's width | Your World | Your Today | Your Growth |
|---|---|---|---|
| under 30rem | landscape as a strip above; actions under their words | one column, each row's action under it | stacked |
| 30–40rem | landscape strip above | one column | stacked |
| 40–46rem | landscape on the right (48%), words 60% | one column | stacked |
| 46–48rem | landscape 52%, words 55% | two columns; Study and My Habits full width | stacked |
| 48rem and up | as above | as above | 1.5 : 1, the moments beside the chart |

On short screens (700 px tall and under), the phone strip shrinks to 4.5rem and the spacing tightens. Below 600 px the line under the greeting gives way, so the next step stays on the first screen.

## The Living Horizon

One SVG in scene units (1000 × 400), drawn back to front:

1. **Sky**: a gradient set by the hour.
2. **Stars**: fixed in place, never twinkling; only at dawn and night.
3. **Sun or moon**: with a halo, moved to each phase's place.
4. **Clouds**: four long, thin ones, still.
5. **Planes**: a distant range, a far range with a light edge line, and a nearer plane.
6. **A haze band**: across the horizon.
7. **The destination**: a point of light on the horizon, with a beam, a glint along the horizon, a halo and a core.
8. **Land**: two fields, both drawn to the road's centre line so no bare ground shows, with fine contour lines like an engraving.
9. **The road**: a surface wide at the foot that thins to a thread at the light.
10. **Two lines on the road**: a dotted trail behind (the past) and a line of light ahead, drawn in once on arrival.
11. **Near rises**: with edge and contour lines.
12. **The marks**: six for the days before today, each a **lantern** if study was recorded that day and a quiet ring if not. Four unlit marks lie ahead, the same for everyone. **The traveller** stands at today, always; its light grows when today has study recorded.

The geometry lives in `lib/genesis/journey.ts`. It is computed once, and no layout is measured while the picture draws. The road is sampled evenly by length, and its width is held under what its bends allow, so its edges never fold back on themselves; `tests/genesis.test.ts` checks this.

Only the lanterns are data. The road, the horizon and the light are symbolic, and say nothing about readiness or the syllabus.

### Colour: the theme's tokens, mixed by the hour

There is no palette of its own. Each theme gives the landscape its tint (`--accent`), its second tint (`--accent-2`), its warm light (`--aura-2`, or Light's amber `--bloom-5`), its cool light (`--aura-1`), its base (`--card`) and its deep tone (`--paper`, or `--ink` on Dark).

Depth is one ladder: each phase names its sky and its nearest ground. Every plane in between is a step from the horizon's light towards that ground, so nearer is always deeper, and the far range takes the colour of the air.

| Theme | How it reads |
|---|---|
| Lavender (default) | violet planes, a peach sunrise |
| Light | blue planes, amber sunlight |
| Dark | graphite to black, white light only: no colour the theme doesn't have |
| Crimson Liquid Glass | rose to crimson, the ground deepened towards its black (`--hz-ground-dark: 22%`) for red on porcelain and ink |

| Phase | Hours | Light |
|---|---|---|
| Dawn | 05–07 | deep sky, warm low band, stars fading, the sun at the horizon |
| Morning | 07–12 | soft sunrise, a peach halo |
| Afternoon | 12–17 | high, clear sky, white sun |
| Evening | 17–21 | warm sunset, a stronger beam on the horizon |
| Night | 21–05 | deep sky, stars, a crescent moon, the lanterns brightest |

Night darkens the picture, never the page: the chosen theme stays as it is.

## Words and type

The app's own face (Poppins) throughout. The greeting is `clamp(1.7rem, 1.1rem + 2.2cqi, 2.5rem)`, semibold, tracked tight, set by Home's width. A long first name gets a smaller size, so it stays whole on a 320 px phone.

There is one quiet line for each time of day:

- dawn: "A quiet start. The day is yours to shape."
- morning: "A new day, a little closer to your ambition."
- afternoon: "Keep moving, one meaningful step at a time."
- evening: "A good moment to record what the day held."
- night: "Rest is part of the preparation."

On exam day the line says "Today is the day. Trust the preparation you've done." There are no motivational quotations.

The ambition is one sentence: "Day 150 of your preparation for UPSC CSE 2027, on 23 May 2027." When the exam date is missing or has passed, it says so in words and links to Settings.

## The next step

A well inside the World card. It holds a label ("Your next step"), the step in a sentence, one sentence on why, and the one dominant action: the app's own `bg-accent` material, with each theme's gloss. Not now and Other suggestions sit beside the action on a computer and under it, full width, on a phone. Other suggestions holds up to three, plus a link to every suggestion in the Study Coach. When nothing is relevant, the well says so calmly and shows no button to put it off.

## Your Today: one ledger

Each row has an icon tile, a small label, a sentence of value ("4 of 6 planned activities completed"), an optional bar, a note, and one quiet action that leads to the owning module.

- Study leads, a size up, with today's subjects.
- My Habits closes the ledger at full width, with My Habits' own rows (`TodayRow`) and their check-ins.
- Between them, rows pair up on a wide Home. A lone last row takes the full width.

## Your Growth

**Last 14 days.** A slender column for each day's recorded hours on a shared ground line, with the daily target as a dashed line. A day with nothing recorded is a small mark on the ground, and today is outlined until it has hours. It is drawn in HTML, so labels stay crisp at any width, and it is said in full to screen readers.

**Moments of Progress.** Checkpoints on a thread, like the road. Each new moment draws its ring and check once, when it is first actually on screen (and not under a dialog), then counts as seen. On the next visit it is simply there. Moments already in the records the first time Home runs on a device are acknowledged quietly, so a backlog is never celebrated.

**More insights.** The old Home's analytics, unchanged (`components/dashboard/widgets.tsx`), in their own code chunk. It loads when opened, and is fetched while the page is idle so it opens offline too.

## Motion inventory

| What | When | How long | What moves |
|---|---|---|---|
| The landscape rises in | the first Home of a visit to the app only (`sessionStorage`) | about 1.6 s, layers staggered by 75 ms | opacity, transform |
| The road ahead draws in | the same arrival | 1.5 s | stroke offset |
| Lanterns and the light come on | the same arrival | 0.8–1.1 s | opacity, scale |
| The countdown rolls to its days | the same arrival (it stays still on a return) | 1.5 s | transform |
| The hour changes | when a boundary is crossed, or the tab comes back on a later hour | about 2 s | stop colours, opacity, transform |
| Today's lantern brightens | when study is recorded today | 0.9 s | opacity, scale |
| A Moment of Progress | the first time it's seen | 1.6 s | stroke offset, opacity, colour |
| The 14 days grow | the same arrival | 0.9 s, staggered 35 ms | transform |

Nothing loops, and nothing runs while Home is still. There is one timer for the phase of the day, set for the next boundary and re-checked when the tab comes back; it is never a tick. With reduced motion everything is still. With lite graphics (`data-graphics="lite"`) the glows, grain and clouds go.

## Accessibility

- The landscape is `aria-hidden`. Every fact it shows is written out on Home.
- **Headings**: Home (h1); Your World, Your Today and Your Growth (h2, in reading order); then each row's label and "Your next step" (h3).
- The 14 days are a `role="img"` with a full sentence: total, days, best day and target.
- After Not now, focus rests on "Your next step" and a polite status names the next one.
- Every control is at least 44 px tall on a touch screen, keeps a visible focus ring, and has a name that starts with its visible words.
- Reduced transparency makes the few see-through fills solid. Forced colours drop the picture and outline the controls.
