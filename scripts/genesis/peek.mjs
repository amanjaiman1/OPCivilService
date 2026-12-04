#!/usr/bin/env node
/**
 * PROJECT GENESIS — a quick look while designing: a few states of Home at a
 * desktop and a phone size, saved under .echo-cache/genesis-peek (ignored by
 * git). Uses the last build.
 *
 *     node --import tsx scripts/genesis/peek.mjs [--phase=morning] [--theme=Dark]
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { DESKTOP, PHONE, account, newContext, openHome, pickTheme, root, serve, signIn, sleep, stopAll, enterDemo, hideDemoGuide } from "./lib.mjs";

const out = join(root, ".echo-cache/genesis-peek");
mkdirSync(out, { recursive: true });
const arg = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.split("=")[1];
const HOURS = { dawn: 6, morning: 9, afternoon: 14, evening: 19, night: 22 };

async function main() {
  await serve();
  const browser = await chromium.launch();
  const kinds = (arg("kinds") ?? "fresh,partial,established,demo").split(",");
  const phases = (arg("phase") ?? "").split(",").filter(Boolean);
  const theme = arg("theme");
  try {
    for (const [suffix, opts] of [
      ["desktop", DESKTOP],
      ["phone", PHONE],
    ].filter(([s]) => !arg("only") || arg("only") === s)) {
      for (const kind of kinds) {
        for (const phase of phases.length ? phases : [null]) {
          const ctx = await newContext(browser, opts);
          const page = await ctx.newPage();
          if (phase) {
            const t = new Date();
            t.setHours(HOURS[phase], 20, 0, 0);
            await page.clock.install({ time: t });
          }
          if (kind === "demo") {
            await enterDemo(page);
            await hideDemoGuide(page);
          } else {
            const who = await account(kind);
            await signIn(page, who);
          }
          await openHome(page);
          if (theme) {
            await pickTheme(page, theme);
            await openHome(page);
          }
          await sleep(1800);
          const name = `${kind}${phase ? `-${phase}` : ""}${theme ? `-${theme.toLowerCase().split(" ")[0]}` : ""}-${suffix}`;
          await page.screenshot({ path: join(out, `${name}.jpg`), type: "jpeg", quality: 80 });
          const extra = await page.evaluate(() => {
            const m = document.querySelector("main");
            return m ? m.scrollHeight - m.clientHeight : 0;
          });
          const size = page.viewportSize();
          await page.setViewportSize({ width: size.width, height: Math.min(6000, size.height + extra) });
          await sleep(500);
          await page.screenshot({ path: join(out, `${name}-full.jpg`), type: "jpeg", quality: 70 });
          console.log("saved", name);
          await ctx.close();
        }
      }
    }
  } finally {
    await browser.close();
    stopAll();
  }
}

main().catch((e) => {
  console.error(e);
  stopAll();
  process.exit(1);
});
