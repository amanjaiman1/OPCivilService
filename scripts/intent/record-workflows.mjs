#!/usr/bin/env node
/**
 * Project INTENT: two short recordings of the common workflows, in the demo
 * (synthetic data): creating "Study 40 hours this week" and "Study for 6
 * hours every day". Writes WebM files to docs/intent/evidence/recordings/.
 *
 *     node scripts/intent/record-workflows.mjs
 */
import { mkdirSync, renameSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { enterDemo, serve } from "./serve.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const OUT = join(root, "docs", "intent", "evidence", "recordings");
mkdirSync(OUT, { recursive: true });
const server = await serve(root, 3320);
const browser = await chromium.launch();
const size = { width: 1100, height: 820 };

async function record(name, run) {
  const tmp = join(OUT, `.tmp-${name}`);
  mkdirSync(tmp, { recursive: true });
  const context = await browser.newContext({ viewport: size, recordVideo: { dir: tmp, size } });
  await context.addInitScript(() => {
    const add = () => {
      const s = document.createElement("style");
      s.textContent = 'aside[aria-label="Demo guide"]{display:none!important}';
      document.head.appendChild(s);
    };
    if (document.head) add();
    else document.addEventListener("DOMContentLoaded", add);
  });
  const page = await context.newPage();
  await enterDemo(page, server.base);
  await run(page);
  await page.waitForTimeout(1200);
  await context.close();
  const file = readdirSync(tmp).find((f) => f.endsWith(".webm"));
  renameSync(join(tmp, file), join(OUT, `${name}.webm`));
  console.log("  ✓", `${name}.webm`);
}

try {
  await record("create-goal-study-40-hours", async (page) => {
    await page.goto(`${server.base}/goals`, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "New goal", exact: true }).first().click();
    const d = page.getByRole("dialog", { name: "Create a goal" });
    await d.waitFor({ timeout: 120_000 });
    await page.waitForTimeout(700);
    await d.getByLabel("What do you want to achieve?").pressSequentially("Study 40 hours this week", { delay: 70 });
    await page.waitForTimeout(1500);
    await d.getByRole("button", { name: "Create goal", exact: true }).click();
    await page.getByTestId("goal-card").filter({ hasText: "Study 40 hours this week" }).scrollIntoViewIfNeeded();
    await page.waitForTimeout(1500);
  });
  await record("build-habit-study-6-hours", async (page) => {
    await page.goto(`${server.base}/habits`, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Create a habit" }).click();
    const d = page.getByRole("dialog", { name: "Build a habit" });
    await d.waitFor({ timeout: 120_000 });
    await page.waitForTimeout(700);
    await d.getByLabel("What would you like to do consistently?").pressSequentially("Study for 6 hours every day", { delay: 70 });
    await page.waitForTimeout(1200);
    await d.getByText("Let me also mark it done myself").click();
    await page.waitForTimeout(800);
    await d.getByRole("button", { name: "Create habit", exact: true }).click();
    await page.getByRole("heading", { name: "Study for 6 hours every day" }).scrollIntoViewIfNeeded();
    await page.waitForTimeout(1500);
  });
} finally {
  await browser.close();
  server.stop();
}
