/**
 * Films the real DoOrDie app for THE UNSEEN JOURNEY, frame by frame at 60 fps
 * (recorder.ts), against the local mock (session.ts) with made-up
 * demonstration accounts (demo-data.ts).
 *
 *     npx tsx promo-film-magnum/scripts/capture/film.ts                 # every take
 *     npx tsx promo-film-magnum/scripts/capture/film.ts --only=C-echo-flow,C-echo-habits
 *     npx tsx promo-film-magnum/scripts/capture/film.ts --group=echo    # one account's takes
 *
 * FILM_WORKERS (3) and FILM_OUT (.work/footage) can be set. Desktop takes are
 * 1600 × 900 CSS px at 2.4x (3840 × 2160, native UHD); the takes the edit
 * magnifies are at 3x (4800 × 2700). The phone take is 390 × 844 at 3x.
 *
 * The day the film follows: Friday 4 December 2026. Morning shots open on an
 * empty day; the Daily Capture take logs Economy (2.5 h, Industry & Infra
 * finished); every later account starts with that entry saved; at night Echo
 * records Polity, a revision of Fundamental Rights, a walk and the night's
 * sleep, and the pages filmed after it show what that save changed.
 *
 * Every account and record is invented, lives in the mock's in-memory
 * database and is discarded with it. No real account or production data is
 * touched.
 */
import { join } from "node:path";
import type { BrowserContext, Page } from "playwright";
import { Recorder, type SequenceMeta } from "./recorder";
import type { DayPlan } from "./demo-data";
import { APP, FILM_ROOT, createDemoAccount, enableRuntime, launch, newContext, passSleepPromptIfShown, setTheme, settle, signIn, startServers, stopServers } from "./session";

const OUT = process.env.FILM_OUT ?? join(FILM_ROOT, ".work", "footage");
const CHOREO = join(FILM_ROOT, "scripts", "capture", "choreo.js");
const arg = (k: string) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? "").slice(k.length + 3).split(",").filter(Boolean);
const only = arg("only");
const groups = arg("group");
export const SENTENCE = "Today I studied Polity for three hours, revised Fundamental Rights, walked two kilometres and slept for seven hours.";

/**
 * Fixed-offset zones that put the clock at a chosen hour on today's date, so
 * the app greets the morning, the afternoon and the night as the film does.
 */
function zoneAt(hour: number): string {
  const now = new Date();
  const utc = now.getUTCHours() + now.getUTCMinutes() / 60;
  const offset = Math.max(-11, Math.min(14, Math.round(hour - utc)));
  return offset === 0 ? "Etc/GMT" : `Etc/GMT${offset > 0 ? "-" : "+"}${Math.abs(offset)}`;
}

async function go(page: Page, path: string, wait = 1500) {
  await page.goto(`${APP}${path}`);
  await passSleepPromptIfShown(page);
  await settle(page, wait);
}

async function layoutBoxes(page: Page): Promise<SequenceMeta["boxes"]> {
  return (await page.evaluate("__choreo.layoutBoxes()")) as SequenceMeta["boxes"];
}

async function startTake(page: Page, name: string, theme: string) {
  const rec = new Recorder(page, OUT, name, { theme });
  await rec.begin();
  await page.addScriptTag({ path: CHOREO });
  return rec;
}

async function done(page: Page, rec: Recorder, notes?: string) {
  const meta = await rec.finish(await layoutBoxes(page), notes);
  console.log(`${rec.name}: ${meta.frames} frames, ${meta.width}x${meta.height}, marks ${JSON.stringify(meta.marks)}`);
}

/** The standard shot: a page builds itself, then holds. */
async function buildShot(page: Page, theme: string, name: string, path: string, opts: { seconds?: number; stagger?: number; scrollTo?: number } = {}) {
  await go(page, path);
  if (opts.scrollTo) {
    await page.evaluate(`document.querySelector("main.app-stage").scrollTop = ${opts.scrollTo}`);
    await page.waitForTimeout(500);
  }
  const rec = await startTake(page, name, theme);
  await page.evaluate(`__choreo.build({ start: 120, stagger: ${opts.stagger ?? 85} })`);
  await page.evaluate("__film.sync()");
  await rec.seconds(opts.seconds ?? 4);
  await done(page, rec);
}

/** A page builds itself, then scrolls down to what's below the fold. */
async function buildThenScroll(page: Page, theme: string, name: string, path: string, to: number) {
  await go(page, path);
  const rec = await startTake(page, name, theme);
  await page.evaluate(`__choreo.build({ start: 100, stagger: 80 })`);
  await page.evaluate("__film.sync()");
  await rec.seconds(1.3);
  await page.evaluate(`__choreo.scroll(${to}, 0, 1500)`);
  rec.mark("scroll");
  await rec.seconds(1.9);
  await done(page, rec);
}

/** A slow scroll down a page that is already built. */
async function scrollShot(page: Page, theme: string, name: string, path: string, to: number, seconds = 4) {
  await go(page, path);
  const rec = await startTake(page, name, theme);
  await page.evaluate(`__choreo.scroll(${to}, 150, ${Math.round(seconds * 1000) - 400})`);
  await rec.seconds(seconds);
  await done(page, rec);
}

/** Type at a steady pace of `chars` characters every `frames` frames (for a long sentence). */
async function typeFlowing(page: Page, rec: Recorder, text: string, chars = 3, frames = 4) {
  for (let i = 0; i < text.length; i += chars) {
    await page.keyboard.type(text.slice(i, i + chars));
    await rec.frames(frames);
  }
}

/** Type into the focused field a character at a time, `perChar` frames apart. */
async function typeOnCamera(page: Page, rec: Recorder, text: string, perChar = 2) {
  for (const ch of text) {
    await page.keyboard.type(ch);
    await rec.frames(perChar);
  }
}

/** The dock's Crown: press it and let the command wheel rise. */
async function openWheel(page: Page, rec: Recorder) {
  const plus = page.getByTestId("quick-actions-plus").first();
  await plus.hover();
  await rec.seconds(0.25);
  await plus.click();
  rec.mark("wheel");
  await rec.seconds(0.85);
}

/* ── the takes ─────────────────────────────────────────────── */

/** Daily Capture: Economy, two and a half hours, Industry & Infra finished, saved. */
async function captureTake(page: Page) {
  const name = "C-capture-log";
  await go(page, "/dashboard");
  const rec = await startTake(page, name, "crimson-liquid-glass");
  await rec.skip(40);
  await rec.seconds(0.4);
  await openWheel(page, rec);
  await page.getByTestId("wheel-log-entry").click();
  rec.mark("open");
  await rec.seconds(0.9);
  const dlg = page.getByRole("dialog", { name: "Daily Capture", exact: true });
  await dlg.getByLabel("Subject 1", { exact: true }).selectOption({ label: "Economy" });
  await rec.seconds(0.35);
  const hours = dlg.getByLabel("Hours for subject 1");
  await hours.click();
  await hours.press("Control+A");
  rec.mark("hours");
  await typeOnCamera(page, rec, "2.5", 5);
  await rec.seconds(0.4);
  await dlg.getByLabel("Search or enter a topic").click();
  rec.mark("search");
  await typeOnCamera(page, rec, "Industry", 3);
  await rec.seconds(0.35);
  await dlg.getByText("Industry & Infra", { exact: true }).first().click();
  rec.mark("topic");
  await rec.seconds(0.7);
  const save = dlg.getByRole("button", { name: /Save All Changes/ });
  await save.hover();
  await rec.seconds(0.2);
  await save.click();
  rec.mark("save");
  await rec.seconds(3.0);
  await done(page, rec, "Daily Capture from the dock's command wheel; the save's own message lists what it moved.");
}

async function revisionTake(page: Page) {
  const name = "C-revision-recall";
  await go(page, "/revision");
  const target = page.getByRole("button", { name: "Recalled" }).first();
  await target.scrollIntoViewIfNeeded();
  await page.evaluate(`document.querySelector("main.app-stage").scrollTop -= 240`);
  await page.waitForTimeout(500);
  const rec = await startTake(page, name, "crimson-liquid-glass");
  await page.evaluate(`__choreo.build({ start: 100, stagger: 70 })`);
  await page.evaluate("__film.sync()");
  await rec.seconds(1.4);
  await target.hover();
  await rec.seconds(0.25);
  await target.click();
  rec.mark("recalled");
  await rec.seconds(2.1);
  await done(page, rec, "Monsoon System marked Recalled: its next interval and the revision goal move.");
}

async function mistakeTake(page: Page) {
  const name = "D-mistakes-reveal";
  await go(page, "/mistakes");
  const rec = await startTake(page, name, "dark");
  await page.evaluate(`__choreo.build({ start: 100, stagger: 80 })`);
  await page.evaluate("__film.sync()");
  await rec.seconds(1.8);
  const reveal = page.getByRole("button", { name: "Reveal answer" }).first();
  await reveal.hover();
  await rec.seconds(0.25);
  await reveal.click();
  rec.mark("reveal");
  await rec.seconds(1.8);
  await done(page, rec);
}

async function focusTake(page: Page) {
  const name = "D-focus-run";
  await go(page, "/dashboard");
  const rec = await startTake(page, name, "dark");
  await rec.skip(40);
  await rec.seconds(0.4);
  await openWheel(page, rec);
  await page.getByTestId("wheel-focus").click();
  rec.mark("open");
  await rec.seconds(1.4);
  const start = page.getByRole("button", { name: /^Start focusing/ });
  await start.hover();
  await rec.seconds(0.25);
  await start.click();
  rec.mark("start");
  await rec.seconds(3.2);
  await done(page, rec, "Focus Mode: Quick focus (Pomodoro), started from the command wheel.");
}

async function diaryTake(page: Page) {
  const name = "L-diary-write";
  await go(page, "/diary");
  const rec = await startTake(page, name, "lavender");
  await page.evaluate(`__choreo.build({ start: 80, stagger: 80 })`);
  await page.evaluate("__film.sync()");
  await rec.seconds(1.2);
  await page.getByRole("button", { name: /Write a new entry/ }).first().click();
  rec.mark("write");
  await rec.seconds(0.9);
  await page.getByPlaceholder("Give this moment a title...").click();
  rec.mark("title");
  await typeOnCamera(page, rec, "Tired, but proud", 4);
  await rec.seconds(0.4);
  await page.getByPlaceholder("Whatever is on your mind, this space is yours.").click();
  rec.mark("body");
  await typeOnCamera(page, rec, "Long day. One more page than yesterday, and I slept on time. That counts.", 3);
  await rec.seconds(1.0);
  await done(page, rec);
}

/** Echo, as a signed-in student uses it: Tell, Review (with the health permission), Done. */
async function echoTake(page: Page) {
  const name = "C-echo-flow";
  await go(page, "/dashboard");
  const rec = await startTake(page, name, "crimson-liquid-glass");
  await rec.skip(40);
  await rec.seconds(0.5);
  await openWheel(page, rec);
  await page.getByTestId("wheel-echo").click();
  rec.mark("tell");
  await rec.seconds(1.0);
  const typing = page.getByRole("button", { name: /Start typing/ }).first();
  await typing.hover();
  await rec.seconds(0.25);
  await typing.click();
  rec.mark("typing");
  await rec.seconds(0.5);
  await typeFlowing(page, rec, SENTENCE, 3, 4);
  rec.mark("typed");
  await rec.seconds(0.3);
  const review = page.getByRole("button", { name: /Review changes/ }).first();
  await review.hover();
  await rec.seconds(0.2);
  await review.click();
  rec.mark("review");
  await rec.seconds(1.2);
  const allow = page.getByRole("button", { name: /Allow health readings/ });
  if (await allow.count()) {
    await allow.first().hover();
    await rec.seconds(0.25);
    await allow.first().click();
    rec.mark("allowed");
  }
  await rec.seconds(1.2);
  // Down the list of changes, the way a student checks them before saving.
  await page.evaluate(`(() => {
    const d = document.querySelector("[role='dialog']");
    const s = [...d.querySelectorAll("*")].find((e) => e.scrollHeight > e.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(e).overflowY));
    if (s) __film.custom(0, 1200, (e) => { s.scrollTop = e * (s.scrollHeight - s.clientHeight); }, "inOutCubic");
  })()`);
  rec.mark("scroll");
  await rec.seconds(1.4);
  const confirm = page.getByRole("button", { name: /Confirm and save/ }).first();
  await confirm.hover();
  await rec.seconds(0.3);
  await confirm.click();
  rec.mark("confirm");
  await rec.seconds(2.4);
  await done(page, rec, "Echo: typed sentence, health permission, four changes reviewed, confirmed and verified.");
  await page.getByRole("button", { name: /^Done$/ }).first().click().catch(() => {});
  await page.waitForTimeout(800);
}

async function themeStills(page: Page) {
  for (const theme of ["lavender", "light", "dark", "crimson-liquid-glass"]) {
    await go(page, "/dashboard", 1200);
    await setTheme(page, theme);
    await go(page, "/dashboard", 2400);
    const rec = await startTake(page, `V-theme-${theme}`, theme);
    await rec.skip(60);
    await rec.frames(1);
    await done(page, rec);
  }
}

/* ── accounts and their takes ──────────────────────────────── */

type Theme = "light" | "dark" | "lavender" | "crimson-liquid-glass";
interface Task {
  name: string;
  run: (page: Page) => Promise<void>;
}
interface Group {
  id: string;
  theme: Theme;
  plan: DayPlan;
  hour: number;
  scale: number;
  phone?: boolean;
  /** Sign in to the account another group made (and changed) instead of making a new one. */
  signInAs?: string;
  tasks: Task[];
}

const build = (theme: Theme, name: string, path: string, opts: Parameters<typeof buildShot>[4] = {}): Task => ({ name, run: (p) => buildShot(p, theme, name, path, opts) });
const scroll = (theme: Theme, name: string, path: string, to: number, seconds = 4): Task => ({ name, run: (p) => scrollShot(p, theme, name, path, to, seconds) });

const GROUPS: Group[] = [
  {
    id: "morning", theme: "crimson-liquid-glass", plan: { today: "empty" }, hour: 7.5, scale: 2.4,
    tasks: [
      build("crimson-liquid-glass", "C-dashboard-build", "/dashboard", { seconds: 3.2, stagger: 80 }),
      build("crimson-liquid-glass", "C-roadmap-build", "/roadmap", { seconds: 3 }),
      scroll("crimson-liquid-glass", "C-roadmap-scroll", "/roadmap", 640, 3),
      build("crimson-liquid-glass", "C-goals-build", "/goals", { seconds: 2.6 }),
    ],
  },
  { id: "capture", theme: "crimson-liquid-glass", plan: { today: "empty" }, hour: 14.3, scale: 2.4, tasks: [{ name: "C-capture-log", run: captureTake }] },
  {
    id: "day", theme: "crimson-liquid-glass", plan: { today: "captured" }, hour: 18.2, scale: 2.4,
    tasks: [
      build("crimson-liquid-glass", "C-subjects-build", "/subjects", { seconds: 2.6 }),
      { name: "C-revision-recall", run: revisionTake },
      build("crimson-liquid-glass", "C-ca-build", "/current-affairs", { seconds: 2.4 }),
      build("crimson-liquid-glass", "C-habits-build", "/habits", { seconds: 2.6 }),
      { name: "V-themes", run: themeStills },
    ],
  },
  {
    id: "dark", theme: "dark", plan: { today: "captured" }, hour: 18.2, scale: 2.4,
    tasks: [
      build("dark", "D-mocks-build", "/mocks", { seconds: 3 }),
      build("dark", "D-mocks-lower", "/mocks", { seconds: 2.6, scrollTo: 820 }),
      { name: "D-mistakes-reveal", run: mistakeTake },
      build("dark", "D-coach-build", "/coach", { seconds: 2.6 }),
      { name: "D-focus-run", run: focusTake },
    ],
  },
  {
    id: "night", theme: "lavender", plan: { today: "captured" }, hour: 21.6, scale: 2.4,
    tasks: [
      build("lavender", "L-health-build", "/wellbeing", { seconds: 2.6 }),
      build("lavender", "L-sleep-build", "/wellbeing/sleep", { seconds: 2.4 }),
      { name: "L-diary-write", run: diaryTake },
    ],
  },
  { id: "echo", theme: "crimson-liquid-glass", plan: { today: "captured" }, hour: 22.3, scale: 2.4, tasks: [{ name: "C-echo-flow", run: echoTake }] },
  {
    id: "echo-after", theme: "crimson-liquid-glass", plan: { today: "captured" }, hour: 22.3, scale: 2.4, signInAs: "echo",
    tasks: [
      { name: "C-echo-habits", run: (p) => buildThenScroll(p, "crimson-liquid-glass", "C-echo-habits", "/habits", 430) },
      build("crimson-liquid-glass", "C-echo-health", "/wellbeing", { seconds: 2.2 }),
    ],
  },
  {
    id: "phone", theme: "crimson-liquid-glass", plan: { today: "captured" }, hour: 18.2, scale: 3, phone: true,
    tasks: [scroll("crimson-liquid-glass", "P-dashboard-scroll", "/dashboard", 1400, 3.5)],
  },
];

async function main() {
  const selected = GROUPS.map((g) => ({ ...g, tasks: g.tasks.filter((t) => !only.length || only.includes(t.name)) }))
    .filter((g) => g.tasks.length && (!groups.length || groups.includes(g.id)));
  if (!selected.length) throw new Error("no takes selected");
  await startServers();
  await enableRuntime();
  const browser = await launch();
  const workers = Math.max(1, Math.min(Number(process.env.FILM_WORKERS ?? 3), selected.length));
  console.log(`${selected.reduce((a, g) => a + g.tasks.length, 0)} takes in ${selected.length} accounts, ${workers} workers`);
  // Each chain runs on one worker: a group, then any group that signs in to its account.
  const chains: Group[][] = selected.filter((g) => !g.signInAs || !selected.some((x) => x.id === g.signInAs)).map((g) => [g, ...selected.filter((x) => x.signInAs === g.id)]);
  const weight = (c: Group[]) => c.reduce((a, g) => a + g.tasks.length + (g.id === "echo" ? 8 : 0), 0);
  const queue = chains.sort((a, b) => weight(b) - weight(a));
  const emails: Record<string, string> = {};
  const failures: string[] = [];
  let n = 0;

  async function worker(w: number) {
    while (queue.length) {
      for (const g of queue.shift()!) {
      const timezoneId = zoneAt(g.hour);
      // FILM_SCALE_OVERRIDE (for quick rehearsals at low resolution).
      if (process.env.FILM_SCALE_OVERRIDE) g.scale = Number(process.env.FILM_SCALE_OVERRIDE);
      const ctx: BrowserContext = g.phone
        ? await newContext(browser, { width: 390, height: 844, scale: g.scale, mobile: true, timezoneId })
        : await newContext(browser, { width: 1600, height: 900, scale: g.scale, timezoneId });
      await ctx.clock.install();
      const page = await ctx.newPage();
      try {
        if (g.signInAs && emails[g.signInAs]) await signIn(page, emails[g.signInAs]);
        else {
          emails[g.id] = `magnum.${g.id}.${++n}@example.com`;
          await createDemoAccount(page, g.theme, emails[g.id], g.plan);
        }
      } catch (e) {
        failures.push(...g.tasks.map((t) => t.name));
        console.error(`  [w${w}] account for ${g.id} FAILED: ${(e as Error).message.split("\n")[0]}`);
        await ctx.close();
        continue;
      }
      console.log(`  [w${w}] ${g.id}: ${timezoneId}, ${g.theme}, ${g.plan.today}, scale ${g.scale}`);
      for (const t of g.tasks) {
        const t0 = Date.now();
        try {
          await t.run(page);
          console.log(`  [w${w}] ${t.name} done in ${Math.round((Date.now() - t0) / 1000)} s`);
        } catch (e) {
          failures.push(t.name);
          console.error(`  [w${w}] ${t.name} FAILED: ${(e as Error).message.split("\n")[0]}`);
          await page.screenshot({ path: join(OUT, `FAILED-${t.name}.png`) }).catch(() => {});
        }
      }
      await ctx.close();
      }
    }
  }

  try {
    await Promise.all(Array.from({ length: workers }, (_, i) => worker(i + 1)));
  } finally {
    await browser.close();
    stopServers();
  }
  if (failures.length) {
    console.error(`failed: ${failures.join(",")}`);
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(e);
  stopServers();
  process.exit(1);
});
