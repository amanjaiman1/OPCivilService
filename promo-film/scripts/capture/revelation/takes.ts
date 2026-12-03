/**
 * PROJECT REVELATION — every take of the DoOrDie 2.0 film, recorded from the
 * real app one frame at a time (../recorder.ts).
 *
 * Build the app against the local mock first, with Focus Mode and Echo off as
 * they are in production (the Echo take has its own build, see --group=echo):
 *
 *     set -a; eval "$(node scripts/mock-supabase.mjs --print-env)"; set +a
 *     MOCK_APP_URL=http://localhost:3100 NEXT_PUBLIC_FOCUS_MODE=off NEXT_PUBLIC_ECHO_MODE=off npx next build
 *     npx tsx promo-film/scripts/capture/revelation/takes.ts [--group=story|show|phone|boot|echo] [--only=a,b]
 *
 *   FILM_OUT      where takes go (default promo-film/public/revelation/f)
 *   FILM_SCALE    device pixels per CSS pixel on desktop (default 2.4: 3840 × 2400)
 *   FILM_WORKERS  parallel showcase accounts (default 3)
 *
 * Every take is one folder of JPEG frames and a meta.json. `manifest.ts`
 * condenses them into src/revelation/footage.json for the edit. Run
 * `npm run build` in the app afterwards: this build points at the mock.
 */

import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import type { BrowserContext, Page } from "playwright";
import { APP, FILM_ROOT, launch, startServers, stopServers } from "../session";
import { CAPTURE, INTENT_GOAL, INTENT_HABIT } from "./data";
import { createAccount, go, login, setTheme, stageContext, Take, type Theme } from "./stage";

const OUT = process.env.FILM_OUT ?? join(FILM_ROOT, "public", "revelation", "f");
const SCALE = Number(process.env.FILM_SCALE ?? 2.4);
/** The interactions are filmed closer in the edit, so they are captured sharper (4800 × 3000). */
const STORY_SCALE = Number(process.env.FILM_STORY_SCALE ?? 3);
const WORKERS = Number(process.env.FILM_WORKERS ?? 3);
const ONLY = (process.argv.find((a) => a.startsWith("--only="))?.slice(7) ?? "").split(",").filter(Boolean);
const GROUP = process.argv.find((a) => a.startsWith("--group="))?.slice(8) ?? "";

type Group = "story" | "capture" | "after" | "show" | "phone" | "boot" | "echo";
interface Task {
  name: string;
  group: Group;
  theme: Theme;
  run(page: Page, ctx: BrowserContext): Promise<void>;
}

const take = (page: Page, name: string, theme: Theme) => new Take(page, OUT, name, theme);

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

/* ── Act III and IV: the story account (filmed in order) ──────── */

const story: Task[] = [
  {
    name: "goal-intent",
    group: "story",
    theme: "light",
    async run(page) {
      await go(page, "/goals");
      const t = take(page, "goal-intent", "light");
      await t.begin();
      await t.frames(12);
      await t.click(page.getByRole("button", { name: "New goal" }).first(), { travel: 18 });
      const dialog = page.getByRole("dialog", { name: "Create a goal" });
      await t.untilVisible(dialog, 60, 16);
      await t.click(dialog.getByLabel("What do you want to achieve?"), { travel: 12, after: 2 });
      await t.hideCursor(4);
      await t.type(INTENT_GOAL, 3);
      await t.frames(42);
      await t.click(dialog.getByRole("button", { name: "Create goal", exact: true }), { travel: 20, after: 2 });
      await t.until(async () => !(await dialog.isVisible().catch(() => false)), 60, 0);
      await t.hideCursor(6);
      await t.frames(70);
      await t.finish();
    },
  },
  {
    name: "habit-intent",
    group: "story",
    theme: "light",
    async run(page) {
      await go(page, "/habits");
      const t = take(page, "habit-intent", "light");
      await t.begin();
      await t.frames(12);
      await t.click(page.getByRole("button", { name: "Create a habit" }).first(), { travel: 18 });
      const dialog = page.getByRole("dialog", { name: "Build a habit" });
      await t.untilVisible(dialog, 60, 16);
      await t.click(dialog.getByLabel("What would you like to do consistently?"), { travel: 12, after: 2 });
      await t.hideCursor(4);
      await t.type(INTENT_HABIT, 3);
      await t.frames(30);
      const everyDay = dialog.getByLabel("Every day");
      if ((await everyDay.isVisible().catch(() => false)) && !(await everyDay.isChecked().catch(() => true))) {
        await t.click(everyDay, { travel: 14 });
        await t.frames(10);
      }
      await t.frames(24);
      await t.click(dialog.getByRole("button", { name: "Create habit", exact: true }), { travel: 20, after: 2 });
      await t.until(async () => !(await dialog.isVisible().catch(() => false)), 60, 0);
      await t.hideCursor(6);
      await t.frames(80);
      await t.finish();
    },
  },
  {
    name: "capture-flow",
    group: "capture",
    theme: "light",
    async run(page) {
      await go(page, "/dashboard", 2200);
      const t = take(page, "capture-flow", "light");
      await t.begin();
      await t.frames(16);
      // The dock, the command wheel, Daily Capture at its centre.
      await t.click(page.getByTestId("quick-actions-plus"), { travel: 20, hold: 6, after: 4 });
      const wheel = page.getByRole("menu", { name: /^Quick actions/ });
      await t.untilVisible(wheel, 40, 20);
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
      // One save.
      await t.click(dialog.getByRole("button", { name: "Save All Changes", exact: true }), { travel: 20, hold: 6, after: 2 });
      await t.until(async () => !(await dialog.isVisible().catch(() => false)), 300, 0);
      await t.hideCursor(4);
      await t.frames(120);
      await t.finish();
    },
  },
  buildTask("after", "after-journal", "light", "/journal", 100),
  buildTask("after", "after-subjects", "light", "/subjects", 100),
  buildTask("after", "after-goals", "light", "/goals", 100),
  buildTask("after", "after-habits", "light", "/habits", 100),
  buildTask("after", "after-dashboard", "light", "/dashboard", 110, { stagger: 70 }),
];

/* ── showcase account: every other page ──────────────────────── */

const show: Task[] = [
  buildTask("show", "dash-lav-build", "lavender", "/dashboard", 150, { stagger: 75 }),
  scrollTask("show", "dash-lav-scroll", "lavender", "/dashboard", 900, 180),
  buildTask("show", "roadmap-overview", "light", "/roadmap", 120),
  buildTask("show", "roadmap-year", "light", "/roadmap?plan=yr-demo", 110),
  buildTask("show", "roadmap-month", "light", "/roadmap?plan=mo-demo", 110),
  buildTask("show", "roadmap-week", "light", "/roadmap?plan=wk-demo", 110),
  buildTask("show", "goals-build", "light", "/goals", 110),
  buildTask("show", "habits-build", "light", "/habits", 110),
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
  {
    name: "diary-write",
    group: "show",
    theme: "light",
    async run(page) {
      await go(page, "/diary");
      const t = take(page, "diary-write", "light");
      await t.begin();
      await t.frames(10);
      await t.click(page.getByRole("button", { name: "New entry" }).first(), { travel: 18, after: 10 });
      const title = page.getByPlaceholder("Title (optional)");
      await t.untilVisible(title, 40, 6);
      await t.hideCursor(4);
      await title.click();
      await t.type("Small wins", 2);
      await t.frames(6);
      await page.getByPlaceholder("Write whatever is on your mind. Only you can read this.").click();
      await t.type("Finished Parliament today, and the committees finally make sense. Up before six again.", 1);
      await t.frames(70);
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
  buildTask("show", "goals-crimson", "crimson-liquid-glass", "/goals", 100),
  buildTask("show", "dash-dark-build", "dark", "/dashboard", 130, { stagger: 75 }),
  buildTask("show", "dash-light-build", "light", "/dashboard", 130, { stagger: 75 }),
  buildTask("show", "journal-light", "light", "/journal", 100),
  {
    name: "walkthrough-play",
    group: "show",
    theme: "light",
    async run(page) {
      await go(page, "/goals");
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
      await t.click(page.getByTestId("quick-actions-plus"), { travel: 20, after: 4 });
      await t.untilVisible(page.getByRole("menu", { name: /^Quick actions/ }), 40, 20);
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
];

/* ── phones ───────────────────────────────────────────────────── */

const phone: Task[] = [
  buildTask("phone", "ph-lav-dash", "lavender", "/dashboard", 110, { stagger: 90 }),
  scrollTask("phone", "ph-lav-scroll", "lavender", "/dashboard", 1500, 170),
  scrollTask("phone", "ph-crimson-scroll", "crimson-liquid-glass", "/dashboard", 1500, 170),
  scrollTask("phone", "ph-dark-scroll", "dark", "/dashboard", 1500, 170),
  buildTask("phone", "ph-light-goals", "light", "/goals", 100, { stagger: 90 }),
  buildTask("phone", "ph-dark-mocks", "dark", "/mocks", 100, { stagger: 90 }),
];

const boot: Task[] = [bootTask("boot-lavender", "lavender"), bootTask("boot-dark", "black")];

/* ── the alternate preview edition: Echo, typed, in the interactive demo ── */

const echo: Task[] = [
  {
    name: "echo-typed-demo",
    group: "echo",
    theme: "lavender",
    async run(page) {
      await page.goto(`${APP}/demo`);
      await page.getByRole("button", { name: /Start the demo/ }).first().click();
      await page.getByTestId("quick-actions-plus").waitFor({ timeout: 30_000 });
      const hide = page.getByRole("button", { name: "Hide the guide" });
      if (await hide.isVisible().catch(() => false)) await hide.click();
      await page.waitForTimeout(1200);
      const t = take(page, "echo-typed-demo", "lavender");
      await t.begin();
      await t.frames(12);
      await t.click(page.getByTestId("quick-actions-plus"), { travel: 20, after: 4 });
      await t.untilVisible(page.getByRole("menu", { name: /^Quick actions/ }), 40, 18);
      await t.click(page.getByTestId("wheel-echo"), { travel: 16, after: 6 });
      const typed = page.getByTestId("echo-choose-typed");
      await t.untilVisible(typed, 60, 14);
      await t.click(typed, { travel: 16, after: 8 });
      const box = page.getByTestId("echo-transcript-text");
      await t.untilVisible(box, 40, 4);
      await box.click();
      await t.hideCursor(4);
      await t.type("I studied Polity for two hours today.", 2);
      await t.frames(12);
      await t.click(page.getByTestId("echo-read"), { travel: 18, after: 4 });
      await t.untilVisible(page.getByTestId("echo-review"), 120, 40);
      await t.click(page.getByTestId("echo-save"), { travel: 20, after: 4 });
      await t.untilVisible(page.getByTestId("echo-outcome"), 120, 0);
      await t.hideCursor(6);
      await t.frames(80);
      await t.finish("Echo in the interactive demo only: typed, reviewed, saved to the demo's memory");
    },
  },
];

const ALL: Task[] = [...boot, ...story, ...show, ...phone, ...echo];

/* ── running ──────────────────────────────────────────────────── */

const want = (t: Task) => (!ONLY.length || ONLY.includes(t.name)) && (!GROUP || t.group === GROUP) && (GROUP === "echo" || t.group !== "echo");

async function announce() {
  // One published announcement in the local mock, as the team would post one.
  const sql = `insert into public.platform_announcements (title, body, category, status, starts_at, published_at)
    values ('Interactive walkthroughs are here', 'Press How to fill beside a page''s title to see how its form works, step by step, on sample values. Nothing you watch touches your own records.', 'new_feature', 'published', now() - interval '2 hours', now() - interval '2 hours');`;
  const res = await fetch("http://localhost:54321/__mock/sql", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sql }) });
  if (!res.ok) console.warn("announcement not written:", res.status, await res.text());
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
  if (tasks.some((t) => t.name === "announcements")) await announce();
  const browser = await launch();
  const failures: string[] = [];
  const skipped: string[] = [];
  const run = async (list: Task[], label: string, make: () => Promise<{ ctx: BrowserContext; page: Page }>) => {
    if (!list.length) return;
    const { ctx, page } = await make();
    for (const task of list) {
      const t0 = Date.now();
      if (overBudget()) {
        skipped.push(task.name);
        continue;
      }
      try {
        // Phones are one account per theme (the Appearance control is in the drawer there).
        if (task.group !== "boot" && task.group !== "echo" && task.group !== "phone") {
          const base = task.theme.split("->")[0] as Theme;
          await go(page, "/dashboard", 600);
          await setTheme(page, base);
        }
        await task.run(page, ctx);
        console.log(`✓ ${task.name} (${label}) ${((Date.now() - t0) / 1000).toFixed(0)}s`);
      } catch (e) {
        failures.push(task.name);
        console.error(`✗ ${task.name} (${label}):`, (e as Error).message.split("\n")[0]);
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
  const plain = (phone = false) => async () => {
    const ctx = await stageContext(browser, { scale: phone ? 3 : SCALE, phone });
    return { ctx, page: await ctx.newPage() };
  };

  const jobs: Promise<void>[] = [];
  const pick = (g: Group) => tasks.filter((t) => t.group === g);
  jobs.push(run(pick("boot"), "boot", plain()));
  jobs.push(run(pick("echo"), "echo", plain()));
  jobs.push(run(pick("story"), "story", desktop("story", "light", "meera.story@example.com", STORY_SCALE)));
  // Daily Capture on the account as the two sentences left it, then what it changed,
  // filmed from a second browser signed in to the same account (sharper for the capture).
  const capture = pick("capture");
  const after = pick("after");
  if (capture.length || after.length) {
    jobs.push((async () => {
      const email = "meera.captured@example.com";
      if (capture.length) {
        await run(capture, "capture", desktop("captured", "light", email, STORY_SCALE));
        if (failures.some((f) => capture.some((t) => t.name === f))) return;
      }
      await run(after, "after", async () => {
        const ctx = await stageContext(browser, { scale: SCALE });
        const page = await ctx.newPage();
        if (capture.length) await login(page, email);
        else throw new Error("film capture-flow in the same run as the after takes");
        return { ctx, page };
      });
    })());
  }
  const shows = pick("show");
  const lanes = Math.max(1, Math.min(WORKERS, shows.length));
  for (let w = 0; w < lanes; w++) {
    jobs.push(run(shows.filter((_, i) => i % lanes === w), `show ${w + 1}`, desktop("showcase", "light", `meera.show${w + 1}@example.com`)));
  }
  const phones = pick("phone");
  for (const theme of [...new Set(phones.map((t) => t.theme))]) {
    jobs.push(run(phones.filter((t) => t.theme === theme), `phone ${theme}`, async () => {
      const ctx = await stageContext(browser, { scale: 3, phone: true });
      const page = await ctx.newPage();
      await createAccount(page, theme, "showcase", `meera.phone.${theme}@example.com`);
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
