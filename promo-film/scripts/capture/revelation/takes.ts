/**
 * PROJECT REVELATION — every take of the DoOrDie 2.0 film, recorded from the
 * real app one frame at a time (../recorder.ts).
 *
 * Build the app against the local mock first, with Focus Mode and Echo as the
 * production build has them (NEXT_PUBLIC_FOCUS_MODE=on, NEXT_PUBLIC_ECHO_MODE=on,
 * NEXT_PUBLIC_ECHO_VOICE=en; who gets them is the Admin Center's runtime
 * controls, which this script switches on in the mock, voice off):
 *
 *     set -a; eval "$(node scripts/mock-supabase.mjs --print-env)"; set +a
 *     MOCK_APP_URL=http://localhost:3100 NEXT_PUBLIC_FOCUS_MODE=on NEXT_PUBLIC_ECHO_MODE=on NEXT_PUBLIC_ECHO_VOICE=en npx next build
 *     npx tsx promo-film/scripts/capture/revelation/takes.ts [--group=story|capture|show|flow|phone|boot|site] [--only=a,b]
 *
 *   FILM_OUT      where takes go (default promo-film/public/revelation/f)
 *   FILM_SCALE    device pixels per CSS pixel on desktop (default 2.4: 3840 × 2400)
 *   FILM_WORKERS  parallel showcase accounts (default 3)
 *   FILM_BUDGET   stop starting takes after this many seconds (a run resumes where it stopped)
 *
 * Every take is one folder of JPEG frames and a meta.json. `manifest.ts`
 * condenses them into src/revelation/footage.json for the edit. Run
 * `npm run build` in the app afterwards: this build points at the mock.
 */

import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import type { BrowserContext, Locator, Page } from "playwright";
import { APP, FILM_ROOT, launch, startServers, stopServers } from "../session";
import { CAPTURE, DIARY, ECHO_SENTENCE, FILM_NOW, HORIZON, INTENT_GOAL, INTENT_HABIT } from "./data";
import { createAccount, go, login, mockSql, settle, setTheme, stageContext, switchOnFocusAndEcho, Take, type Theme } from "./stage";

const OUT = process.env.FILM_OUT ?? join(FILM_ROOT, "public", "revelation", "f");
const SCALE = Number(process.env.FILM_SCALE ?? 2.4);
/** The interactions are filmed closer in the edit, so they are captured sharper (4800 × 3000). */
const STORY_SCALE = Number(process.env.FILM_STORY_SCALE ?? 3);
const WORKERS = Number(process.env.FILM_WORKERS ?? 3);
const ONLY = (process.argv.find((a) => a.startsWith("--only="))?.slice(7) ?? "").split(",").filter(Boolean);
const GROUP = process.argv.find((a) => a.startsWith("--group="))?.slice(8) ?? "";

type Group = "story" | "capture" | "after" | "show" | "flow" | "phone" | "boot" | "site";
interface Task {
  name: string;
  group: Group;
  theme: Theme;
  run(page: Page, ctx: BrowserContext): Promise<void>;
}

const take = (page: Page, name: string, theme: Theme | string) => new Take(page, OUT, name, theme);

/** A link in the sidebar, by its exact name. */
const sidebar = (page: Page, name: string) => page.locator("aside, nav").getByRole("link", { name, exact: true }).first();
/** The dock's centre control (the Crown), aimed at its orb. */
const crown = (page: Page) => page.getByTestId("quick-actions-plus");
const wheelOf = (page: Page) => page.getByRole("menu", { name: /^Quick actions/ });

/** A page whose cards rise in, then hold. */
function buildTask(group: Group, name: string, theme: Theme, path: string, frames = 120, opts: { stagger?: number; scrollTo?: number; before?: (page: Page) => Promise<void> } = {}): Task {
  return {
    name,
    group,
    theme,
    async run(page) {
      await go(page, path);
      if (opts.scrollTo) {
        await page.evaluate((y) => document.querySelector("main.app-stage")?.scrollTo(0, y), opts.scrollTo);
        await page.waitForTimeout(500);
      }
      if (opts.before) await opts.before(page);
      const t = take(page, name, theme);
      await t.begin({ cursor: false });
      await t.build({ stagger: opts.stagger ?? 80 });
      await t.frames(frames);
      await t.finish();
    },
  };
}

/** A page scrolled smoothly from its top. */
function scrollTask(group: Group, name: string, theme: Theme, path: string, to: number, frames = 150): Task {
  return {
    name,
    group,
    theme,
    async run(page) {
      await go(page, path);
      const t = take(page, name, theme);
      await t.begin({ cursor: false });
      await t.skip(30);
      await t.scrollEl("main.app-stage", to, Math.round((frames / 30) * 1000) - 300);
      await t.frames(frames);
      await t.finish();
    },
  };
}

/**
 * A page arrived at from another, through the sidebar, on camera: the new
 * pages (Roadmap, Short Term Goals, My Habits, the diary) draw their own
 * entrance as they open, so the take starts before they do.
 */
function arriveTask(group: Group, name: string, theme: Theme, from: string, link: string, frames = 120, opts: { ready?: (page: Page) => Locator; then?: (t: Take, page: Page) => Promise<void> } = {}): Task {
  return {
    name,
    group,
    theme,
    async run(page) {
      await go(page, from, 1600);
      const t = take(page, name, theme);
      await t.begin({ cursor: false });
      await t.frames(4);
      await sidebar(page, link).click();
      if (opts.ready) await t.untilVisible(opts.ready(page), 90, 0);
      await t.frames(frames);
      if (opts.then) await opts.then(t, page);
      await t.finish(`Arrived at from ${from} through the sidebar`);
    },
  };
}

/** Before a take that opens the wheel: make sure it already offers Focus and Echo (the controls are read once a minute). */
async function wheelReady(page: Page) {
  for (let i = 0; i < 3; i++) {
    await crown(page).click();
    await wheelOf(page).waitFor();
    const ok = await page.getByTestId("wheel-focus").waitFor({ timeout: 8000 }).then(() => true, () => false);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(600);
    if (ok) return;
    await page.reload();
    await settle(page, 1500);
  }
  throw new Error("the wheel never offered Focus and Echo");
}

/** Pick a choice in a radio list, by the label people see. */
async function choose(t: Take, scope: Locator, label: string) {
  const radio = scope.getByRole("radio", { name: label, exact: true });
  if (!(await radio.count())) return;
  if (await radio.isChecked().catch(() => false)) return;
  const target = (await radio.isVisible().catch(() => false)) ? radio : scope.getByText(label, { exact: true }).first();
  await t.click(target, { travel: 16, after: 14 });
}

/* ── Act II: the boot screen, held ────────────────────────────── */

function bootTask(name: string, surface: "lavender" | "black" | "crimson"): Task {
  return {
    name,
    group: "boot",
    theme: surface === "black" ? "dark" : surface === "crimson" ? "crimson-liquid-glass" : "lavender",
    async run(page) {
      // The workspace never starts: no app script loads, so the server-rendered
      // start-up screen (BootScreen, the Liquid Ripple) stays as it first paints.
      await page.route("**/_next/static/chunks/**", (r) => r.abort());
      await page.goto(`${APP}/dashboard`);
      await page.locator(".fluid-ripple").first().waitFor();
      await page.evaluate((s) => document.documentElement.setAttribute("data-surface", s), surface);
      await page.waitForTimeout(800);
      const t = take(page, name, this.theme);
      await t.begin({ cursor: false });
      await t.frames(180);
      await t.finish("BootScreen with the Liquid Ripple, held by withholding the app's scripts");
      await page.unroute("**/_next/static/chunks/**");
    },
  };
}

/* ── Act III: planning, on the story account (filmed in order) ── */

const story: Task[] = [
  {
    // The Roadmap's Journey, arriving from Home: the road draws week, month, year.
    name: "horizon-journey",
    group: "story",
    theme: "light",
    async run(page) {
      await go(page, "/dashboard", 1600);
      const t = take(page, "horizon-journey", "light");
      await t.begin({ cursor: false });
      await t.frames(4);
      await sidebar(page, "Roadmap").click();
      await t.untilVisible(page.getByTestId("horizon-journey"), 90, 0);
      await t.frames(170);
      await t.finish("The Roadmap's Journey, arrived at from Home through the sidebar");
    },
  },
  {
    // Next week planned in the Planning Studio: Direction, Intention, Actions, Review, Finish.
    name: "horizon-studio",
    group: "story",
    theme: "light",
    async run(page) {
      await go(page, "/roadmap", 1800);
      const t = take(page, "horizon-studio", "light");
      await t.begin();
      await t.frames(10);
      await t.click(page.getByTestId("horizon-create"), { travel: 20, after: 6 });
      await t.untilVisible(page.getByTestId("horizon-studio"), 60, 14);
      await t.click(page.getByTestId("horizon-level-week"), { travel: 18, after: 14 });
      await t.click(page.getByRole("button", { name: /^Next week/ }), { travel: 16, after: 18 });
      await t.click(page.getByTestId("horizon-step-next"), { travel: 20, after: 12 });
      const title = page.getByTestId("horizon-title");
      await t.untilVisible(title, 40, 8);
      await t.click(title, { travel: 14, after: 2 });
      await t.hideCursor(2);
      await t.type(HORIZON.title, 2);
      await t.frames(16);
      await t.click(page.getByTestId("horizon-step-next"), { travel: 20, after: 12 });
      await t.click(page.getByTestId("horizon-add-activity"), { travel: 18, after: 6 });
      await t.hideCursor(2);
      for (const [i, a] of HORIZON.activities.entries()) {
        await t.type(a, 1);
        if (i < HORIZON.activities.length - 1) {
          await page.keyboard.press("Enter");
          await t.frames(6);
        }
      }
      await t.frames(16);
      await t.click(page.getByTestId("horizon-step-next"), { travel: 20, after: 6 });
      await t.untilVisible(page.getByTestId("horizon-preview"), 40, 34);
      await t.click(page.getByTestId("horizon-finish-bottom"), { travel: 22, after: 4 });
      await t.untilVisible(page.getByTestId("horizon-finished"), 90, 0);
      await t.hideCursor(4);
      await t.until(async () => (await page.getByTestId("horizon-finished-save-text").innerText().catch(() => "")) === "Synced", 150, 30);
      await t.finish();
    },
  },
  {
    // This week's plan: an activity ticked off; the day-by-day path moves on.
    name: "horizon-week",
    group: "story",
    theme: "light",
    async run(page) {
      await go(page, "/roadmap?plan=wk-demo", 1800);
      const t = take(page, "horizon-week", "light");
      await t.begin();
      await t.frames(20);
      await t.click(page.getByRole("button", { name: `Mark “${HORIZON.tick}” complete` }), { travel: 24, hold: 6, after: 10 });
      await t.hideCursor(6);
      await t.frames(90);
      await t.finish();
    },
  },
  {
    // Short Term Goals: a goal from a sentence, in the Goal Studio.
    name: "goal-intent",
    group: "story",
    theme: "light",
    async run(page) {
      await go(page, "/goals", 1800);
      const t = take(page, "goal-intent", "light");
      await t.begin();
      await t.frames(12);
      await t.click(page.getByTestId("goal-new"), { travel: 18, after: 6 });
      const studio = page.getByTestId("goal-studio");
      await t.untilVisible(studio, 60, 12);
      await t.click(studio.getByLabel("What would you like to achieve?"), { travel: 12, after: 2 });
      await t.hideCursor(4);
      await t.type(INTENT_GOAL, 3);
      await t.untilVisible(page.getByTestId("goal-understanding"), 40, 56);
      await t.click(page.getByTestId("goal-finish"), { travel: 22, after: 2 });
      await t.untilVisible(page.getByTestId("goal-save-note"), 120, 0);
      await t.hideCursor(6);
      await t.frames(96);
      await t.finish();
    },
  },
  {
    // My Habits: a habit from a sentence, in the Habit Studio.
    name: "habit-intent",
    group: "story",
    theme: "light",
    async run(page) {
      await go(page, "/habits", 1800);
      const t = take(page, "habit-intent", "light");
      await t.begin();
      await t.frames(12);
      await t.click(page.getByTestId("habit-new"), { travel: 18, after: 6 });
      const studio = page.getByTestId("habit-studio");
      await t.untilVisible(studio, 60, 12);
      await t.click(studio.getByLabel("What would you like to do consistently?"), { travel: 12, after: 2 });
      await t.hideCursor(4);
      await t.type(INTENT_HABIT, 3);
      await t.untilVisible(page.getByTestId("habit-understanding"), 40, 36);
      await choose(t, studio, "Every day");
      await t.frames(20);
      await t.click(page.getByTestId("habit-finish"), { travel: 22, after: 2 });
      await t.untilVisible(page.getByTestId("habit-save-note"), 120, 0);
      await t.hideCursor(6);
      await t.frames(96);
      await t.finish();
    },
  },
];

/* ── Act IV: one Daily Capture, the Crown, and what it changed ── */

const capture: Task[] = [
  {
    name: "capture-flow",
    group: "capture",
    theme: "light",
    async run(page) {
      await go(page, "/dashboard", 2200);
      await wheelReady(page);
      await go(page, "/dashboard", 2200);
      const t = take(page, "capture-flow", "light");
      await t.begin();
      await t.frames(16);
      // The Crown, the command wheel, Daily Capture at its centre.
      await t.click(crown(page), { travel: 20, hold: 6, after: 4 });
      await t.untilVisible(wheelOf(page), 40, 20);
      await t.hover(page.getByTestId("wheel-log-entry"), 14, 10);
      await t.click(page.getByTestId("wheel-log-entry"), { travel: 4, after: 4 });
      const dialog = page.getByRole("dialog", { name: "Daily Capture", exact: true });
      await t.untilVisible(dialog, 60, 18);
      // Study: three subjects and their hours.
      for (const [i, b] of CAPTURE.blocks.entries()) {
        const n = i + 1;
        if ((await dialog.locator('select[aria-label^="Subject "]').count()) < n) {
          await t.click(dialog.getByRole("button", { name: "Add a subject" }), { travel: 12, after: 6 });
        }
        await t.select(dialog.getByLabel(`Subject ${n}`, { exact: true }), b.label, { after: 8 });
        const hours = dialog.getByLabel(`Hours for subject ${n}`, { exact: true });
        await t.click(hours, { travel: 10, after: 2 });
        await page.keyboard.press("Control+A");
        await t.type(String(b.hours), 3);
        await t.frames(8);
        await page.keyboard.press("Tab");
      }
      // A topic finished today, from the syllabus: Polity's list, then the topic.
      await t.select(dialog.getByLabel("Topic subject"), CAPTURE.blocks[0].label, { travel: 14, after: 8 });
      const topic = dialog.getByRole("combobox", { name: "Search or enter a topic" });
      await t.click(topic, { travel: 12, after: 2 });
      await t.hideCursor(2);
      await t.type(CAPTURE.topic.search, 2);
      // The option's name starts with its status dot's title ("Untouched"), then the topic.
      const option = page.getByRole("option", { name: new RegExp(`\\b${CAPTURE.topic.name}\\b`) }).first();
      await t.untilVisible(option, 30, 10);
      await t.click(option, { travel: 10, after: 12 });
      // The week's target that this topic completes.
      const targets = dialog.getByRole("region", { name: "Your weekly targets" });
      await targets.evaluate((el) => el.setAttribute("data-film-target", ""));
      await page.evaluate(`(() => { const r = document.querySelector('[data-film-target]'); if (!r) return;
        let el = r.parentElement; while (el && !(el.scrollHeight > el.clientHeight + 4 && /(auto|scroll)/.test(getComputedStyle(el).overflowY))) el = el.parentElement;
        if (!el) return;
        const from = el.scrollTop; const to = from + r.getBoundingClientRect().top - el.getBoundingClientRect().top - 90;
        __film.custom(0, 900, (e) => { el.scrollTop = from + (to - from) * e; }, "inOutCubic"); })()`);
      await t.frames(34);
      const yes = dialog.getByRole("button", { name: "Yes, mark it done" }).first();
      if (await yes.isVisible().catch(() => false)) {
        await t.click(yes, { travel: 16, after: 18 });
      } else {
        await t.click(targets.getByRole("checkbox", { name: /^Complete Parliament/ }).first(), { travel: 16, after: 18 });
      }
      // One save; the Crown closes its ring and reads "Logged".
      await t.click(dialog.getByRole("button", { name: "Save All Changes", exact: true }), { travel: 20, hold: 6, after: 2 });
      await t.until(async () => !(await dialog.isVisible().catch(() => false)), 300, 0);
      await t.hideCursor(4);
      await t.frames(150);
      await t.finish("Daily Capture saved; the Crown's celebration plays once the dialog has closed");
    },
  },
];

const after: Task[] = [
  buildTask("after", "after-journal", "light", "/journal", 100),
  buildTask("after", "after-subjects", "light", "/subjects", 100),
  arriveTask("after", "after-goals", "light", "/journal", "Short Term Goals", 110, { ready: (p) => p.getByTestId("goal-focus") }),
  arriveTask("after", "after-habits", "light", "/journal", "My Habits", 110, { ready: (p) => p.getByTestId("rhythm-ring") }),
];

/* ── showcase accounts: every other page ─────────────────────── */

const show: Task[] = [
  buildTask("show", "dash-lav-build", "lavender", "/dashboard", 150, { stagger: 75 }),
  scrollTask("show", "dash-lav-scroll", "lavender", "/dashboard", 900, 180),
  arriveTask("show", "goals-space", "light", "/dashboard", "Short Term Goals", 70, {
    ready: (p) => p.getByTestId("goal-focus"),
    async then(t, page) {
      // Down to My goals and the achievements.
      const to = await page.evaluate(() => {
        const s = document.querySelector("main.app-stage");
        const a = document.querySelector('[data-testid="goal-achievements"]') ?? document.querySelector('[data-testid="goal-library"]');
        if (!s || !a) return 900;
        return Math.max(0, s.scrollTop + a.getBoundingClientRect().top - s.getBoundingClientRect().top - 120);
      });
      await t.scrollEl("main.app-stage", to, 2600);
      await t.frames(110);
    },
  }),
  {
    // The last step of a goal ticked, then Mark complete: "You did it."
    name: "goal-complete",
    group: "show",
    theme: "light",
    async run(page) {
      await go(page, "/goals?goal=g7", 1800);
      const steps = page.getByTestId("goal-steps");
      const last = steps.getByRole("button", { name: "Mark “Write the last two cases” done" });
      if (!(await last.isVisible().catch(() => false))) {
        await steps.getByRole("button", { name: /^Steps/ }).first().click().catch(() => {});
        await page.waitForTimeout(600);
      }
      await page.evaluate(() => {
        const s = document.querySelector("main.app-stage");
        const el = document.querySelector('[data-testid="goal-steps"]');
        if (s && el) s.scrollTop += el.getBoundingClientRect().top - s.getBoundingClientRect().top - 300;
      });
      await page.waitForTimeout(500);
      const t = take(page, "goal-complete", "light");
      await t.begin();
      await t.frames(16);
      await t.click(last, { travel: 22, after: 18 });
      // Back up to the goal, where Mark complete now waits.
      await t.scrollEl("main.app-stage", 0, 800);
      await t.frames(28);
      const complete = page.getByTestId("goal-workspace-complete");
      await t.untilVisible(complete, 40, 8);
      await t.click(complete, { travel: 22, after: 4 });
      await t.untilVisible(page.getByTestId("goal-celebration"), 60, 0);
      await t.hideCursor(6);
      await t.frames(110);
      await t.finish();
    },
  },
  {
    // Today's Rhythm: two habits checked off; the ring fills and they move to Done.
    name: "habit-check",
    group: "show",
    theme: "light",
    async run(page) {
      await go(page, "/habits", 1800);
      const t = take(page, "habit-check", "light");
      await t.begin();
      await t.frames(20);
      await t.click(page.getByRole("button", { name: "Mark Read the newspaper as done today" }), { travel: 22, after: 8 });
      await t.hideCursor(4);
      await t.frames(56);
      await t.click(page.getByRole("button", { name: "Mark Answer writing as done today" }), { travel: 18, after: 8 });
      await t.hideCursor(6);
      await t.frames(100);
      await t.finish();
    },
  },
  {
    // A habit's Journey: streaks, then last month on the Rhythm Calendar.
    name: "habit-journey",
    group: "show",
    theme: "light",
    async run(page) {
      await go(page, "/habits?habit=news", 1800);
      const t = take(page, "habit-journey", "light");
      await t.begin();
      await t.frames(30);
      await t.click(page.getByRole("button", { name: "Previous month" }), { travel: 22, after: 10 });
      await t.hideCursor(6);
      await t.frames(100);
      await t.finish();
    },
  },
  {
    // The year's plan: month by month, from the Journey (on the story account: today isn't logged yet).
    name: "horizon-year",
    group: "story",
    theme: "light",
    async run(page) {
      await go(page, "/roadmap", 1800);
      const t = take(page, "horizon-year", "light");
      await t.begin();
      await t.frames(10);
      await t.click(page.getByTestId("horizon-now-year"), { travel: 22, after: 4 });
      await t.untilVisible(page.getByTestId("horizon-workspace"), 60, 0);
      await t.hideCursor(4);
      await t.frames(120);
      await t.finish();
    },
  },
  {
    // Last week's review: what was planned, done, recorded, and what remains.
    name: "horizon-review",
    group: "show",
    theme: "light",
    async run(page) {
      await go(page, "/roadmap?plan=wk-last&view=review", 1800);
      const t = take(page, "horizon-review", "light");
      await t.begin();
      await t.frames(30);
      const well = page.getByLabel("What went well?");
      await t.click(well, { travel: 22, after: 2 });
      await t.hideCursor(2);
      await t.type("The budget chapter finally clicked.", 1);
      await t.frames(50);
      await t.finish("The review's words are made up for the film");
    },
  },
  buildTask("story", "horizon-plans", "light", "/roadmap?tab=plans", 100),
  {
    name: "revision-recall",
    group: "show",
    theme: "light",
    async run(page) {
      await go(page, "/revision");
      await page.evaluate(() => document.querySelector("main.app-stage")?.scrollTo(0, 420));
      await page.waitForTimeout(500);
      const t = take(page, "revision-recall", "light");
      await t.begin();
      await t.build({ stagger: 70, header: false });
      await t.frames(70);
      await t.click(page.getByRole("button", { name: "Recalled" }).first(), { travel: 22, hold: 8, after: 4 });
      await t.hideCursor(6);
      await t.frames(80);
      await t.finish();
    },
  },
  {
    name: "mistakes-open",
    group: "show",
    theme: "light",
    async run(page) {
      await go(page, "/mistakes");
      const t = take(page, "mistakes-open", "light");
      await t.begin();
      await t.build({ stagger: 70 });
      await t.frames(60);
      await t.click(page.getByRole("button", { name: "Reveal answer" }).first(), { travel: 22, after: 6 });
      await t.hideCursor(6);
      await t.frames(70);
      await t.finish();
    },
  },
  {
    name: "ca-open",
    group: "show",
    theme: "light",
    async run(page) {
      await go(page, "/current-affairs");
      const t = take(page, "ca-open", "light");
      await t.begin();
      await t.build({ stagger: 60 });
      await t.frames(56);
      await t.click(page.getByRole("button", { name: "Open “A Supreme Court judgment on federalism”" }), { travel: 22, after: 6 });
      await t.hideCursor(6);
      await t.frames(80);
      await t.finish();
    },
  },
  buildTask("show", "books-build", "light", "/books", 110),
  {
    name: "graph-settle",
    group: "show",
    theme: "light",
    async run(page) {
      // Arrive by the sidebar so the layout settles on camera, on the paused clock.
      await go(page, "/books");
      const t = take(page, "graph-settle", "light");
      await t.begin();
      await t.frames(6);
      await page.getByRole("link", { name: "Knowledge Graph" }).first().click();
      await t.untilVisible(page.locator("svg text").first(), 90, 0);
      await t.frames(110);
      const node = page.locator("svg text", { hasText: "Polity & Governance" }).first();
      if (await node.isVisible().catch(() => false)) {
        await t.click(node, { travel: 22, after: 8 });
        await t.hideCursor(6);
      }
      await t.frames(90);
      await t.finish();
    },
  },
  buildTask("show", "mocks-dark-build", "dark", "/mocks", 120),
  buildTask("show", "mocks-dark-lower", "dark", "/mocks", 110, { scrollTo: 760 }),
  buildTask("show", "heatmap-dark-build", "dark", "/heatmap", 130),
  {
    name: "review-dark",
    group: "show",
    theme: "dark",
    async run(page) {
      await go(page, "/performance-review");
      const t = take(page, "review-dark", "dark");
      await t.begin();
      await t.build({ stagger: 70 });
      await t.frames(50);
      const kinds = page.getByRole("group", { name: "Kind of review" });
      await t.click(kinds.getByRole("button", { name: "Monthly" }), { travel: 20, after: 20 });
      const period = page.getByRole("button", { name: /^(November|Nov)\b/ }).first();
      if (await period.isVisible().catch(() => false)) await t.click(period, { travel: 18, after: 10 });
      await t.hideCursor(6);
      await t.frames(80);
      await t.finish();
    },
  },
  {
    name: "coach-dark",
    group: "show",
    theme: "dark",
    async run(page) {
      await go(page, "/coach");
      const t = take(page, "coach-dark", "dark");
      await t.begin();
      await t.build({ stagger: 70 });
      await t.frames(70);
      await t.click(page.getByRole("group", { name: "Coach views" }).getByRole("button", { name: "Suggestions" }), { travel: 22, after: 24 });
      const apply = page.getByRole("button", { name: "Apply…" }).first();
      await t.untilVisible(apply, 40, 20);
      await t.click(apply, { travel: 22, after: 4 });
      const dialog = page.getByRole("dialog", { name: "Apply these changes?" });
      await t.untilVisible(dialog, 40, 34);
      await t.click(dialog.getByRole("button", { name: "Apply changes" }), { travel: 20, after: 4 });
      await t.hideCursor(6);
      await t.frames(80);
      await t.finish();
    },
  },
  buildTask("show", "health-build", "lavender", "/wellbeing", 110),
  buildTask("show", "sleep-build", "lavender", "/wellbeing/sleep", 100),
  buildTask("show", "run-build", "lavender", "/wellbeing/running", 90),
  buildTask("show", "screen-build", "lavender", "/wellbeing/screen", 90),
  {
    // The dock's Personal note: the note swings in, and the diary's library opens.
    name: "diary-note",
    group: "show",
    theme: "light",
    async run(page) {
      await go(page, "/dashboard", 1800);
      const t = take(page, "diary-note", "light");
      await t.begin();
      await t.frames(10);
      await t.click(page.getByRole("navigation", { name: "Dock" }).getByRole("link", { name: "Personal note" }), { travel: 22, after: 4 });
      await t.untilVisible(page.getByTestId("diary-write-new"), 90, 0);
      await t.hideCursor(4);
      await t.frames(120);
      await t.finish();
    },
  },
  {
    // A new entry on the writing page: autosaved, Synced, then Finish marks it in the library.
    name: "diary-write",
    group: "show",
    theme: "light",
    async run(page) {
      await go(page, "/diary", 1800);
      const t = take(page, "diary-write", "light");
      await t.begin();
      await t.frames(10);
      await t.click(page.getByTestId("diary-write-new"), { travel: 18, after: 8 });
      const title = page.getByTestId("diary-title");
      await t.untilVisible(title, 40, 8);
      await t.click(title, { travel: 14, after: 2 });
      await t.hideCursor(2);
      await t.type(DIARY.title, 2);
      await t.frames(6);
      await page.getByTestId("diary-body").click();
      await t.type(DIARY.body, 1);
      await t.until(async () => (await page.getByTestId("diary-save-text").innerText().catch(() => "")) === "Synced", 300, 24);
      await t.click(page.getByTestId("diary-finish"), { travel: 20, after: 4 });
      await t.untilVisible(page.locator('[data-testid="diary-entry"][data-highlight="true"]'), 90, 0);
      await t.hideCursor(4);
      await t.frames(84);
      await t.finish("The diary entry is made up for the film");
    },
  },
  {
    name: "theme-cycle",
    group: "show",
    theme: "lavender",
    async run(page) {
      await go(page, "/dashboard", 1800);
      const t = take(page, "theme-cycle", "lavender->light->dark->crimson-liquid-glass");
      await t.begin({ cursor: false });
      await t.skip(36);
      await t.frames(24);
      await page.getByRole("button", { name: "Appearance" }).first().click();
      // Only the sheet is made see-through for this take, so the page can be seen changing.
      await page.addStyleTag({ content: "[role='dialog'], .fixed.inset-0 { opacity: 0 !important; backdrop-filter: none !important; -webkit-backdrop-filter: none !important; }" });
      await t.skip(12);
      const radios = page.getByRole("radiogroup", { name: "Theme" });
      for (const label of ["Light", "Dark", "Crimson Liquid Glass"]) {
        await radios.getByRole("radio", { name: new RegExp(`^${label}`) }).click();
        await t.frames(label === "Crimson Liquid Glass" ? 70 : 46);
      }
      await page.keyboard.press("Escape");
      await t.frames(6);
      await t.finish("The Appearance sheet is transparent in this take only");
      await page.reload();
    },
  },
  buildTask("show", "dash-crimson-build", "crimson-liquid-glass", "/dashboard", 150, { stagger: 75 }),
  scrollTask("show", "dash-crimson-scroll", "crimson-liquid-glass", "/dashboard", 860, 170),
  {
    name: "walkthrough-play",
    group: "show",
    theme: "light",
    async run(page) {
      await go(page, "/goals", 1800);
      const t = take(page, "walkthrough-play", "light");
      await t.begin();
      await t.frames(10);
      await t.click(page.locator("[data-walkthrough-button]").first(), { travel: 22, after: 6 });
      await t.hideCursor(4);
      await t.frames(200);
      await t.finish();
      await page.keyboard.press("Escape");
    },
  },
  buildTask("show", "settings-build", "light", "/settings", 100),
  buildTask("show", "settings-data", "light", "/settings", 100, {
    // Down to Data & privacy: backups held by you, and the recovery copies.
    async before(page) {
      await page.evaluate(() => {
        const s = document.querySelector("main.app-stage");
        const el = document.getElementById("data") ?? [...document.querySelectorAll("h2, h3")].find((h) => /Data/.test(h.textContent ?? ""));
        if (s && el) s.scrollTop += el.getBoundingClientRect().top - s.getBoundingClientRect().top - 24;
      });
      await page.waitForTimeout(600);
    },
  }),
  {
    name: "announcements",
    group: "show",
    theme: "light",
    async run(page) {
      await go(page, "/announcements");
      const t = take(page, "announcements", "light");
      await t.begin({ cursor: false });
      await t.build({ stagger: 70 });
      await t.frames(100);
      await t.finish("One announcement written into the local mock for the film");
    },
  },
  {
    name: "help-feedback",
    group: "show",
    theme: "light",
    async run(page) {
      await go(page, "/dashboard", 1800);
      const t = take(page, "help-feedback", "light");
      await t.begin();
      await t.frames(10);
      await t.click(crown(page), { travel: 20, after: 4 });
      await t.untilVisible(wheelOf(page), 40, 20);
      await t.click(page.getByTestId("help-feedback-button"), { travel: 16, after: 4 });
      await t.untilVisible(page.getByRole("dialog", { name: /^Help/ }), 40, 0);
      await t.hideCursor(6);
      await t.frames(70);
      await t.finish();
      await page.keyboard.press("Escape");
    },
  },
  {
    name: "offline-pill",
    group: "show",
    theme: "light",
    async run(page, ctx) {
      await go(page, "/journal");
      const t = take(page, "offline-pill", "light");
      await t.begin({ cursor: false });
      await t.frames(24);
      await ctx.setOffline(true);
      await t.untilVisible(page.getByText("Offline — saved on this device").first(), 60, 70);
      await t.finish("The browser taken offline for this take");
      await ctx.setOffline(false);
    },
  },
  {
    // ⌘K: every page in a keystroke.
    name: "palette",
    group: "show",
    theme: "light",
    async run(page) {
      await go(page, "/dashboard", 1800);
      const t = take(page, "palette", "light");
      await t.begin({ cursor: false });
      await t.frames(10);
      await page.keyboard.press("Control+K");
      await t.frames(18);
      await t.type("sleep", 4);
      await t.frames(60);
      await t.finish();
      await page.keyboard.press("Escape");
    },
  },
  {
    name: "notifications",
    group: "show",
    theme: "light",
    async run(page) {
      await go(page, "/dashboard", 1800);
      const t = take(page, "notifications", "light");
      await t.begin();
      await t.frames(10);
      await t.click(page.locator('button[aria-label^="Notifications"]:visible').first(), { travel: 22, after: 6 });
      await t.hideCursor(6);
      await t.frames(80);
      await t.finish();
      await page.keyboard.press("Escape");
    },
  },
  {
    // The account menu: who is signed in, and that it's synced.
    name: "account-sync",
    group: "show",
    theme: "light",
    async run(page) {
      await go(page, "/dashboard", 1800);
      const t = take(page, "account-sync", "light");
      await t.begin();
      await t.frames(10);
      await t.click(page.locator('button[aria-label^="Account:"]:visible').first(), { travel: 22, after: 6 });
      await t.hideCursor(6);
      await t.frames(80);
      await t.finish();
      await page.keyboard.press("Escape");
    },
  },
];

/* ── Act IV: Focus Mode and Echo, each on its own account ─────── */

const flow: Task[] = [
  {
    // Choose → Focus → Accomplish: 45 minutes of Polity, then added to the journal.
    name: "focus-flow",
    group: "flow",
    theme: "dark",
    async run(page) {
      await go(page, "/dashboard", 1800);
      await wheelReady(page);
      await go(page, "/dashboard", 1800);
      const t = take(page, "focus-flow", "dark");
      await t.begin();
      await t.frames(12);
      await t.click(crown(page), { travel: 20, hold: 6, after: 4 });
      await t.untilVisible(wheelOf(page), 40, 18);
      await t.click(page.getByTestId("wheel-focus"), { travel: 18, after: 6 });
      await t.untilVisible(page.getByTestId("focus-setup"), 60, 26);
      await t.click(page.getByTestId("focus-mode-countdown"), { travel: 20, after: 12 });
      await t.click(page.getByRole("button", { name: "45 min", exact: true }), { travel: 16, after: 10 });
      await t.select(page.getByTestId("focus-subject"), "Polity & Governance", { travel: 16, after: 14 });
      await t.click(page.getByTestId("focus-start"), { travel: 20, after: 4 });
      await t.untilVisible(page.getByTestId("focus-digits"), 60, 44);
      await t.hideCursor(4);
      // The 45 minutes as a time-lapse: the page's clock runs on a minute a frame, then slows.
      await t.lapse(44, 60_000);
      const live = page.getByTestId("focus-live");
      for (let i = 0; i < 60; i++) {
        const state = await live.getAttribute("data-state").catch(() => null);
        if (state && state !== "running") break;
        await t.lapse(1, 2_000);
      }
      await t.frames(30);
      await t.click(page.getByTestId("focus-finish"), { travel: 22, after: 4 });
      await t.untilVisible(page.getByTestId("focus-summary"), 60, 66);
      await t.click(page.getByTestId("focus-credit-confirm"), { travel: 22, after: 4 });
      await t.hideCursor(6);
      await t.until(async () => (await page.getByTestId("focus-summary").getAttribute("data-credit").catch(() => null)) === "verified", 600, 60);
      await t.finish("A 45-minute countdown shown as a time-lapse: the page clock moved on a minute a frame, then two seconds a frame");
    },
  },
  {
    // Tell → Review → Done: one typed sentence, four changes, confirmed once.
    name: "echo-flow",
    group: "flow",
    theme: "dark",
    async run(page) {
      await go(page, "/dashboard", 1800);
      await wheelReady(page);
      await go(page, "/dashboard", 1800);
      const t = take(page, "echo-flow", "dark");
      await t.begin();
      await t.frames(12);
      await t.click(crown(page), { travel: 20, hold: 6, after: 4 });
      await t.untilVisible(wheelOf(page), 40, 18);
      await t.click(page.getByTestId("wheel-echo"), { travel: 18, after: 6 });
      const box = page.getByTestId("echo-transcript-text");
      await t.untilVisible(box, 60, 24);
      await t.click(box, { travel: 16, after: 2 });
      await t.hideCursor(2);
      await t.type(ECHO_SENTENCE, 1);
      await t.frames(18);
      await t.click(page.getByTestId("echo-read"), { travel: 18, after: 4 });
      const review = page.getByTestId("echo-review");
      // Echo asks before a health record, then any question, one at a time.
      for (let i = 0; i < 8; i++) {
        const stage = page.locator('[data-testid="echo-review"], [data-testid^="echo-permission-"], [data-testid="echo-question"]').first();
        await t.until(() => stage.isVisible().catch(() => false), 200, 0);
        if (await review.isVisible().catch(() => false)) break;
        const allow = page.locator('[data-testid^="echo-permission-"] [data-testid^="echo-allow-"]').first();
        if (await allow.isVisible().catch(() => false)) {
          await t.frames(34);
          await t.click(allow, { travel: 20, after: 16 });
          continue;
        }
        const option = page.getByTestId("echo-options").getByRole("button").first();
        if (await option.isVisible().catch(() => false)) {
          await t.frames(26);
          await t.click(option, { travel: 20, after: 16 });
          continue;
        }
        await t.frames(10);
      }
      await t.untilVisible(review, 120, 60);
      await t.click(page.getByTestId("echo-save"), { travel: 22, after: 4 });
      await t.hideCursor(4);
      await t.until(async () => (await page.getByTestId("echo-outcome").getAttribute("data-step").catch(() => null)) === "success", 450, 100);
      await t.finish("Typed Echo on a signed-in account: its runtime controls switched on in the local mock, voice off");
    },
  },
];

/* ── phones ───────────────────────────────────────────────────── */

const phone: Task[] = [
  buildTask("phone", "ph-lav-dash", "lavender", "/dashboard", 110, { stagger: 90 }),
  scrollTask("phone", "ph-lav-scroll", "lavender", "/dashboard", 1500, 170),
  {
    // The Crown on a phone: the wheel rises from the orb.
    name: "ph-lav-wheel",
    group: "phone",
    theme: "lavender",
    async run(page) {
      await go(page, "/dashboard", 1800);
      await wheelReady(page);
      await go(page, "/dashboard", 1800);
      const t = take(page, "ph-lav-wheel", "lavender");
      await t.begin();
      await t.frames(16);
      await t.click(crown(page), { travel: 18, hold: 6, after: 4 });
      await t.untilVisible(wheelOf(page), 40, 0);
      await t.hideCursor(4);
      await t.frames(70);
      await t.finish();
      await page.keyboard.press("Escape");
    },
  },
  scrollTask("phone", "ph-crimson-scroll", "crimson-liquid-glass", "/dashboard", 1500, 170),
  scrollTask("phone", "ph-dark-scroll", "dark", "/dashboard", 1500, 170),
  buildTask("phone", "ph-dark-mocks", "dark", "/mocks", 100, { stagger: 90 }),
];

const boot: Task[] = [bootTask("boot-lavender", "lavender")];

/* ── the public site, as a visitor first sees it ─────────────── */

const site: Task[] = [
  {
    // The home page with no cookie choice made: equal choices, Reject all.
    name: "site-consent",
    group: "site",
    theme: "light",
    async run(page) {
      await page.goto(`${APP}/`);
      await settle(page, 1800);
      const t = take(page, "site-consent", "light");
      await t.begin();
      await t.frames(40);
      const banner = page.getByRole("region", { name: "Cookies on DoOrDie" });
      await t.untilVisible(banner, 60, 40);
      await t.click(banner.getByRole("button", { name: "Reject all" }), { travel: 24, after: 6 });
      await t.hideCursor(6);
      await t.frames(50);
      await t.finish("The public site with no cookie choice made yet");
    },
  },
  {
    name: "site-tools",
    group: "site",
    theme: "light",
    async run(page) {
      await page.goto(`${APP}/resources`);
      await settle(page, 1800);
      const t = take(page, "site-tools", "light");
      await t.begin({ cursor: false });
      await t.frames(110);
      await t.finish();
    },
  },
];

const ALL: Task[] = [...boot, ...story, ...capture, ...after, ...show, ...flow, ...phone, ...site];

/* ── running ──────────────────────────────────────────────────── */

const want = (t: Task) => (!ONLY.length || ONLY.includes(t.name)) && (!GROUP || GROUP.split("+").includes(t.group) || (GROUP.includes("capture") && t.group === "after"));

async function announce() {
  // One published announcement in the local mock, as the team would post one, two hours before the film's moment.
  const at = new Date(FILM_NOW.getTime() - 2 * 3600_000).toISOString();
  const sql = `insert into public.platform_announcements (title, body, category, status, starts_at, published_at)
    values ('Interactive walkthroughs are here', 'Press How to fill beside a page''s title to see how its form works, step by step, on sample values. Nothing you watch touches your own records.', 'new_feature', 'published', '${at}', '${at}');`;
  await mockSql(sql).catch((e) => console.warn("announcement not written:", (e as Error).message));
}

/** A take is done when its meta.json exists; FILM_FORCE=1 films it again. */
const done = (t: Task) => !process.env.FILM_FORCE && existsSync(join(OUT, t.name, "meta.json"));
/** Stop starting new takes after this many seconds, so a run ends inside its time limit. */
const BUDGET = Number(process.env.FILM_BUDGET ?? 0);
const STARTED = Date.now();
const overBudget = () => BUDGET > 0 && (Date.now() - STARTED) / 1000 > BUDGET;

async function main() {
  mkdirSync(OUT, { recursive: true });
  const tasks = ALL.filter(want).filter((t) => !done(t));
  if (!tasks.length) {
    console.log("every take asked for is already filmed");
    return;
  }
  console.log(`${tasks.length} takes → ${OUT} at ${SCALE}x: ${tasks.map((t) => t.name).join(", ")}`);
  await startServers();
  await switchOnFocusAndEcho();
  if (tasks.some((t) => t.name === "announcements")) await announce();
  const browser = await launch();
  const failures: string[] = [];
  const skipped: string[] = [];
  const run = async (list: Task[], label: string, make: () => Promise<{ ctx: BrowserContext; page: Page }>) => {
    if (!list.length) return;
    let made: { ctx: BrowserContext; page: Page };
    try {
      made = await make();
    } catch (e) {
      failures.push(...list.map((t) => t.name));
      console.error(`✗ ${label}: no account:`, (e as Error).message.split("\n")[0]);
      return;
    }
    const { ctx } = made;
    let { page } = made;
    for (const [k, task] of list.entries()) {
      const t0 = Date.now();
      // Long, sharp takes in a row: a fresh page (same browser, same signed-in account) for each.
      if (k > 0 && task.group === "flow") {
        await page.close().catch(() => {});
        page = await ctx.newPage();
      }
      if (overBudget()) {
        skipped.push(task.name);
        continue;
      }
      try {
        // Phones are one account per theme (the Appearance control is in the drawer there).
        if (!["boot", "phone", "site"].includes(task.group)) {
          const base = task.theme.split("->")[0] as Theme;
          await go(page, "/dashboard", 600);
          await setTheme(page, base);
        }
        await task.run(page, ctx);
        console.log(`✓ ${task.name} (${label}) ${((Date.now() - t0) / 1000).toFixed(0)}s`);
      } catch (e) {
        failures.push(task.name);
        console.error(`✗ ${task.name} (${label}):`, (e as Error).message.split("\n")[0]);
        await page.screenshot({ path: join(FILM_ROOT, ".work", "revelation", `fail-${task.name}.png`) }).catch(() => {});
        await page.goto(`${APP}/dashboard`).catch(() => {});
      }
    }
    await ctx.close();
  };
  const desktop = (variant: "story" | "captured" | "showcase", theme: Theme, email: string, scale = SCALE) => async () => {
    const ctx = await stageContext(browser, { scale });
    const page = await ctx.newPage();
    await createAccount(page, theme, variant, email);
    return { ctx, page };
  };
  const plain = (opts: { phone?: boolean; consent?: boolean } = {}) => async () => {
    const ctx = await stageContext(browser, { scale: opts.phone ? 3 : SCALE, phone: opts.phone, consent: opts.consent });
    return { ctx, page: await ctx.newPage() };
  };

  const jobs: Promise<void>[] = [];
  const pick = (g: Group) => tasks.filter((t) => t.group === g);
  jobs.push(run(pick("boot"), "boot", plain()));
  jobs.push(run(pick("site"), "site", plain({ consent: false })));
  jobs.push(run(pick("story"), "story", desktop("story", "light", `meera.story.${Date.now()}@example.com`, STORY_SCALE)));
  // Daily Capture on the account as the two sentences left it, then what it changed,
  // filmed from a second browser signed in to the same account (sharper for the capture).
  const cap = pick("capture");
  const aft = pick("after");
  if (cap.length || aft.length) {
    jobs.push((async () => {
      const email = `meera.captured.${Date.now()}@example.com`;
      if (cap.length) {
        await run(cap, "capture", desktop("captured", "light", email, STORY_SCALE));
        if (failures.some((f) => cap.some((t) => t.name === f))) return;
      }
      await run(aft, "after", async () => {
        const ctx = await stageContext(browser, { scale: SCALE });
        const page = await ctx.newPage();
        // The same account in a second browser; or, when Daily Capture was filmed in
        // an earlier run, the showcase account, whose today is exactly what it saved.
        if (cap.length) await login(page, email);
        else await createAccount(page, "light", "showcase", email);
        return { ctx, page };
      });
    })());
  }
  // Focus on the showcase account; Echo on the day as Focus leaves it (its 45 minutes added), so
  // Echo's figures start where Focus's ended. Each on its own account: two long sharp takes in
  // one browser page ran out of room before.
  for (const task of pick("flow")) {
    jobs.push(run([task], task.name, desktop(task.name === "echo-flow" ? "focused" : "showcase", "dark", `meera.${task.name}.${Date.now()}@example.com`)));
  }
  const shows = pick("show");
  const lanes = Math.max(1, Math.min(WORKERS, shows.length));
  for (let w = 0; w < lanes; w++) {
    jobs.push(run(shows.filter((_, i) => i % lanes === w), `show ${w + 1}`, desktop("showcase", "light", `meera.show${w + 1}.${Date.now()}@example.com`)));
  }
  const phones = pick("phone");
  for (const theme of [...new Set(phones.map((t) => t.theme))]) {
    jobs.push(run(phones.filter((t) => t.theme === theme), `phone ${theme}`, async () => {
      const ctx = await stageContext(browser, { scale: 3, phone: true });
      const page = await ctx.newPage();
      await createAccount(page, theme, "showcase", `meera.phone.${theme}.${Date.now()}@example.com`);
      return { ctx, page };
    }));
  }
  await Promise.all(jobs);
  await browser.close();
  stopServers();
  if (skipped.length) console.log(`out of time, not started: ${skipped.join(", ")}`);
  if (failures.length) {
    console.error(`failed: ${failures.join(", ")}`);
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(e);
  stopServers();
  process.exit(1);
});
