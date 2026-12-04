/**
 * PROJECT REVELATION — a look at every page before filming: one showcase
 * account, plain screenshots (no recorder), to check the data reads well.
 *
 *     npx tsx promo-film/scripts/capture/revelation/explore.ts [path ...]
 *
 * Writes promo-film/.work/revelation/explore/*.png. Needs the app built
 * against the mock (see takes.ts). EXPLORE_EXTRAS=1 also opens the dock's
 * wheel, Focus Mode and Echo, the account menu, the notifications and ⌘K.
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { FILM_ROOT, launch, startServers, stopServers } from "../session";
import { createAccount, go, setTheme, stageContext, switchOnFocusAndEcho, type Theme } from "./stage";

const OUT = join(FILM_ROOT, ".work", "revelation", "explore");
const PAGES = process.argv.slice(2).filter((a) => a.startsWith("/"));
const DEFAULT = [
  "/dashboard",
  "/roadmap", "/roadmap?tab=plans", "/roadmap?plan=yr-demo", "/roadmap?plan=mo-demo", "/roadmap?plan=wk-demo",
  "/roadmap?plan=wk-last&view=review", "/roadmap?new=week",
  "/goals", "/goals?goal=g3", "/goals?goal=g6", "/goals?goal=g7", "/goals?studio=new",
  "/habits", "/habits?habit=news", "/habits?studio=new",
  "/journal", "/journal/history", "/subjects", "/revision", "/mistakes", "/current-affairs", "/books", "/knowledge-graph",
  "/mocks", "/heatmap", "/performance-review", "/coach",
  "/wellbeing", "/wellbeing/sleep", "/wellbeing/running", "/wellbeing/weight", "/wellbeing/screen",
  "/diary", "/diary?entry=rf-1", "/settings", "/announcements",
];
const THEMES = (process.env.EXPLORE_THEMES ?? "light").split(",") as Theme[];

async function main() {
  mkdirSync(OUT, { recursive: true });
  await startServers();
  await switchOnFocusAndEcho();
  const browser = await launch();
  try {
    const ctx = await stageContext(browser, { scale: 1 });
    const page = await ctx.newPage();
    await createAccount(page, THEMES[0], (process.env.EXPLORE_VARIANT as "story" | "showcase") ?? "showcase", "explore@example.com");
    for (const theme of THEMES) {
      await go(page, "/dashboard", 600);
      await setTheme(page, theme);
      for (const p of PAGES.length ? PAGES : DEFAULT) {
        try {
          await go(page, p, 1800);
          const name = `${theme}-${p.replace(/[^a-z0-9]+/gi, "_").replace(/^_|_$/g, "") || "root"}`;
          await page.screenshot({ path: join(OUT, `${name}.png`) });
          if (process.env.EXPLORE_FULL) await page.screenshot({ path: join(OUT, `${name}-full.png`), fullPage: true });
          console.log("shot", name);
        } catch (e) {
          console.log("failed", p, (e as Error).message.split("\n")[0]);
        }
      }
    }
    if (process.env.EXPLORE_EXTRAS) await extras(page);
  } finally {
    await browser.close();
    stopServers();
  }
}

async function extras(page: import("playwright").Page) {
  const shot = async (name: string) => {
    // Move the page's (fake) clock on, then finish every Web Animation: their
    // start times come from the fake clock, so they would otherwise wait on
    // the real document timeline (the recorder sets their time itself).
    await page.clock.runFor(1500);
    await page.evaluate(() => document.getAnimations().forEach((a) => { try { a.finish(); } catch { /* endless */ } }));
    await page.clock.runFor(300);
    await page.waitForTimeout(300);
    await page.screenshot({ path: join(OUT, `x-${name}.png`) });
    console.log("shot", `x-${name}`);
  };
  const step = async (name: string, fn: () => Promise<void>) => {
    try {
      await fn();
    } catch (e) {
      console.log("failed", name, (e as Error).message.split("\n")[0]);
      await page.keyboard.press("Escape").catch(() => {});
    }
  };
  await go(page, "/dashboard", 1500);
  await step("wheel", async () => {
    await page.getByTestId("quick-actions-plus").click();
    await page.getByRole("menu", { name: /^Quick actions/ }).waitFor();
    await page.getByTestId("wheel-focus").waitFor({ timeout: 15_000 });
    await shot("wheel");
    const probe = await page.evaluate(() => {
      const m = document.querySelector("[role=menu]") as HTMLElement | null;
      const chain: string[] = [];
      for (let el: HTMLElement | null = m; el && chain.length < 6; el = el.parentElement) {
        const s = getComputedStyle(el);
        chain.push(`${el.tagName}.${(el.className || "").toString().slice(0, 30)} op=${s.opacity} vis=${s.visibility} tf=${s.transform.slice(0, 40)}`);
      }
      return { chain, anims: document.getAnimations().slice(0, 8).map((a) => `${a.playState}@${Math.round(Number(a.currentTime))}`), now: Date.now(), perf: Math.round(performance.now()) };
    });
    console.log("wheel probe", JSON.stringify(probe));
  });
  await step("focus", async () => {
    await page.getByTestId("wheel-focus").click();
    await page.getByTestId("focus-setup").waitFor({ timeout: 15_000 });
    await shot("focus-choose");
    await page.getByTestId("focus-mode-countdown").click();
    await shot("focus-countdown");
    await page.getByTestId("focus-customise").click();
    await shot("focus-customise");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(800);
  });
  await step("echo", async () => {
    await go(page, "/dashboard", 1000);
    await page.getByTestId("quick-actions-plus").click();
    await page.getByTestId("wheel-echo").click();
    await page.getByRole("dialog", { name: "Echo" }).waitFor({ timeout: 15_000 });
    await shot("echo-tell");
    const chips = await page.getByTestId("echo-example").allInnerTexts().catch(() => []);
    console.log("echo examples:", JSON.stringify(chips));
    await page.keyboard.press("Escape");
  });
  await step("account", async () => {
    await go(page, "/dashboard", 1000);
    await page.getByRole("button", { name: /^Account:/ }).first().click();
    await shot("account-menu");
    await page.keyboard.press("Escape");
  });
  await step("bell", async () => {
    await page.getByRole("button", { name: /^Notifications/ }).first().click();
    await shot("notifications");
    await page.keyboard.press("Escape");
  });
  await step("palette", async () => {
    await page.keyboard.press("Control+K");
    await page.waitForTimeout(500);
    await page.keyboard.type("sleep");
    await shot("palette");
    await page.keyboard.press("Escape");
  });
}

main().catch((e) => {
  console.error(e);
  stopServers();
  process.exit(1);
});
