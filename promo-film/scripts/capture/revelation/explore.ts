/**
 * PROJECT REVELATION — a look at every page before filming: one showcase
 * account, plain screenshots (no recorder), to check the data reads well.
 *
 *     npx tsx promo-film/scripts/capture/revelation/explore.ts [path ...]
 *
 * Writes promo-film/.work/revelation/explore/*.png. Needs the app built
 * against the mock (see takes.ts).
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { FILM_ROOT, launch, startServers, stopServers } from "../session";
import { createAccount, go, setTheme, stageContext, type Theme } from "./stage";

const OUT = join(FILM_ROOT, ".work", "revelation", "explore");
const PAGES = process.argv.slice(2).filter((a) => a.startsWith("/"));
const DEFAULT = [
  "/dashboard", "/roadmap", "/roadmap?plan=yr-demo", "/roadmap?plan=mo-demo", "/roadmap?plan=wk-demo", "/goals", "/habits",
  "/journal", "/subjects", "/revision", "/mistakes", "/current-affairs", "/books", "/knowledge-graph", "/mocks", "/heatmap",
  "/performance-review", "/coach", "/wellbeing", "/wellbeing/sleep", "/diary", "/settings", "/announcements",
];
const THEMES = (process.env.EXPLORE_THEMES ?? "light").split(",") as Theme[];

async function main() {
  mkdirSync(OUT, { recursive: true });
  await startServers();
  const browser = await launch();
  try {
    const ctx = await stageContext(browser, { scale: 1 });
    const page = await ctx.newPage();
    await createAccount(page, THEMES[0], (process.env.EXPLORE_VARIANT as "story" | "showcase") ?? "showcase", "explore@example.com");
    for (const theme of THEMES) {
      await go(page, "/dashboard", 600);
      await setTheme(page, theme);
      for (const p of PAGES.length ? PAGES : DEFAULT) {
        await go(page, p, 1800);
        const name = `${theme}-${p.replace(/[^a-z0-9]+/gi, "_").replace(/^_|_$/g, "") || "root"}`;
        await page.screenshot({ path: join(OUT, `${name}.png`) });
        if (process.env.EXPLORE_FULL) await page.screenshot({ path: join(OUT, `${name}-full.png`), fullPage: true });
        console.log("shot", name);
      }
    }
  } finally {
    await browser.close();
    stopServers();
  }
}

main().catch((e) => {
  console.error(e);
  stopServers();
  process.exit(1);
});
