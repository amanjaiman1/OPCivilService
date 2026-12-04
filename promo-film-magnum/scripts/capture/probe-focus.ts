/**
 * Rehearsal of the Focus Mode takes at 1x (no filming): Choose, the session,
 * the time running out, Accomplish and the journal decision, then History and
 * Insights. Time is driven exactly as the recorder drives it (recorder.ts:
 * a paused clock stepped a frame at a time, CSS animations synced to it), so
 * what the rehearsal sees is what the camera will. Every step is
 * screenshotted to .work/probe-focus/ with the labels and element boxes on
 * screen, so the takes can be planned and timed.
 *
 *     npx tsx promo-film-magnum/scripts/capture/probe-focus.ts
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "playwright";
import { Recorder } from "./recorder";
import { APP, FILM_ROOT, createDemoAccount, enableRuntime, launch, newContext, passSleepPromptIfShown, settle, startServers, stopServers } from "./session";

const OUT = join(FILM_ROOT, ".work", "probe-focus");
mkdirSync(OUT, { recursive: true });
const log: string[] = [];
let n = 0;

const BOXES = ["focus-workspace", "focus-timeline", "focus-start", "focus-subject", "focus-mode-pomodoro", "focus-mode-deep", "focus-mode-countdown", "focus-mode-stopwatch", "focus-plan-summary", "focus-live", "focus-digits", "focus-summary", "focus-credit", "focus-credit-confirm", "focus-credited", "focus-credit-status", "focus-completion-mark", "focus-history-item", "focus-insight-today", "focus-finish", "focus-pause"];

function zoneAt(hour: number): string {
  const now = new Date();
  const utc = now.getUTCHours() + now.getUTCMinutes() / 60;
  const offset = Math.max(-11, Math.min(14, Math.round(hour - utc)));
  return offset === 0 ? "Etc/GMT" : `Etc/GMT${offset > 0 ? "-" : "+"}${Math.abs(offset)}`;
}

async function snap(page: Page, name: string) {
  await page.screenshot({ path: join(OUT, `${String(++n).padStart(2, "0")}-${name}.png`) });
  const info = await page.evaluate(`(() => {
    const d = document.querySelector("[role='dialog']");
    const root = d || document.body;
    const vis = (e) => e.offsetParent !== null;
    const lab = (e) => (e.getAttribute("aria-label") || e.innerText || e.placeholder || e.name || "").trim().replace(/\\s+/g, " ").slice(0, 90);
    const box = (id) => { const e = document.querySelector('[data-testid="' + id + '"]'); if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; };
    return {
      dialog: d ? d.getAttribute("aria-label") : null,
      stage: document.querySelector("[data-testid='focus-workspace']")?.getAttribute("data-stage") ?? null,
      text: (d ? d.innerText : "").replace(/\\n+/g, " | ").slice(0, 1600),
      buttons: [...root.querySelectorAll("button")].filter(vis).map(lab).filter(Boolean).slice(0, 60),
      toasts: [...document.querySelectorAll("[role='status'], [role='alert'], [data-sonner-toast], .toast")].map((e) => e.innerText.trim().replace(/\\s+/g, " ").slice(0, 200)).filter(Boolean),
      boxes: Object.fromEntries(${JSON.stringify(BOXES)}.map((id) => [id, box(id)]).filter(([, b]) => b)),
    };
  })()`);
  log.push(`== ${n} ${name}\n${JSON.stringify(info, null, 1)}`);
  writeFileSync(join(OUT, "log.txt"), log.join("\n"));
}

async function go(page: Page, path: string) {
  await page.goto(`${APP}${path}`);
  await passSleepPromptIfShown(page);
  await settle(page, 1500);
}

async function main() {
  await startServers();
  await enableRuntime();
  const browser = await launch();
  const timezoneId = zoneAt(18.2);
  const ctx = await newContext(browser, { width: 1600, height: 900, scale: 1, timezoneId });
  await ctx.clock.install();
  const page = await ctx.newPage();
  try {
    await createDemoAccount(page, "dark", `probe.focus.${Date.now() % 100000}@example.com`, { today: "captured" });
    await go(page, "/dashboard");
    const rec = new Recorder(page, OUT, "steps", { theme: "dark" });
    await rec.begin();
    const sec = (s: number) => rec.skip(Math.round(s * 60));
    /** A long stretch of session time: the clock runs on (timers fire), animations land. */
    const later = async (ms: number) => {
      await page.clock.runFor(ms);
      await page.evaluate(`__film.advance(${ms})`);
      await sec(0.5);
    };
    await sec(0.5);
    await page.getByTestId("quick-actions-plus").first().click();
    await sec(0.9);
    await page.getByTestId("wheel-focus").click();
    await sec(0.3);
    await snap(page, "choose-0.3s");
    await sec(1.2);
    await snap(page, "choose-1.5s");
    for (const m of ["deep", "countdown", "stopwatch", "pomodoro"]) {
      await page.getByTestId(`focus-mode-${m}`).click();
      await sec(0.25);
      await snap(page, `choose-${m}-0.25s`);
      await sec(0.6);
      await snap(page, `choose-${m}-0.85s`);
    }
    const subject = page.getByTestId("focus-subject");
    await subject.selectOption({ label: "Geography" });
    await sec(0.6);
    await snap(page, "choose-subject");
    await page.getByTestId("focus-customise").click().catch(() => {});
    await sec(0.8);
    await snap(page, "choose-customise");
    const topic = page.getByTestId("focus-topic");
    if (await topic.count()) {
      const topics = await topic.evaluate((e) => [...(e as HTMLSelectElement).options].map((o) => o.text));
      log.push(`topic options: ${topics.join(" ; ")}`);
    }
    await page.getByTestId("focus-customise").click().catch(() => {});
    await sec(0.6);
    await page.getByTestId("focus-start").click();
    await sec(0.3);
    await snap(page, "live-0.3s");
    await sec(0.9);
    await snap(page, "live-1.2s");
    await sec(2);
    await snap(page, "live-3.2s");
    await later(12 * 60_000);
    await snap(page, "live-12min");
    await later(13 * 60_000 - 2500);
    await snap(page, "live-2s-left");
    await sec(2.5);
    await snap(page, "live-timesup");
    await sec(1.0);
    await snap(page, "live-timesup-1s");
    await page.getByTestId("focus-finish").first().click();
    for (const s of [0.3, 0.4, 0.8, 1.5]) {
      await sec(s);
      await snap(page, `summary-step`);
    }
    await page.getByTestId("focus-credit-confirm").click();
    for (const s of [0.3, 0.5, 1.0, 1.5, 3.0]) {
      await sec(s);
      await snap(page, `credit-step`);
    }
    await page.getByRole("button", { name: "History", exact: true }).click();
    await sec(1.0);
    await snap(page, "history");
    await page.getByRole("button", { name: "Insights", exact: true }).click();
    await sec(1.0);
    await snap(page, "insights");
    await page.mouse.move(800, 500);
    await page.mouse.wheel(0, 700);
    await sec(1.0);
    await snap(page, "insights-lower");
    await rec.finish();
  } catch (e) {
    console.error("probe failed:", (e as Error).message.split("\n")[0]);
    await snap(page, "failure").catch(() => {});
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
