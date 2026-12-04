// PROJECT GENESIS: field by field, what changes in the stored account while Home's walkthrough plays
// (and, for comparison, over ten idle seconds). node --import tsx scripts/genesis/walkthrough-diff.mjs
import { chromium } from "playwright";
import { DESKTOP, account, newContext, openHome, serve, signIn, sleep, stopAll } from "./lib.mjs";

const flat = (o, p = "", out = {}) => {
  if (o && typeof o === "object" && !Array.isArray(o)) for (const [k, v] of Object.entries(o)) flat(v, p ? `${p}.${k}` : k, out);
  else out[p] = JSON.stringify(o);
  return out;
};

await serve();
const browser = await chromium.launch();
try {
  const ctx = await newContext(browser, DESKTOP);
  const page = await ctx.newPage();
  const who = await account("established");
  await signIn(page, who);
  await openHome(page);
  await sleep(3000);
  const read = () => page.evaluate((id) => JSON.parse(localStorage.getItem(`upsc-chronicle-store:${id}`)).state, who.id);
  const a = flat(await read());
  await page.locator("main").getByRole("button", { name: /^How to fill the form on this page/ }).click();
  const walk = page.locator(".walk-root").first();
  await walk.waitFor();
  await walk.getByRole("button", { name: "Pause" }).click();
  for (let i = 0; i < 9; i++) {
    await sleep(700);
    const next = walk.getByRole("button", { name: /^Next/ });
    if (!(await next.isVisible())) break;
    await next.click();
  }
  await page.keyboard.press("Escape");
  await walk.waitFor({ state: "detached" });
  await sleep(1500);
  const b = flat(await read());
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) if (a[k] !== b[k]) console.log(k, "|", (a[k] ?? "∅").slice(0, 120), "→", (b[k] ?? "∅").slice(0, 120));
  // And the same span with nothing played, for comparison.
  const c = flat(await read());
  await sleep(10_000);
  const d = flat(await read());
  console.log("--- idle 10 s:");
  for (const k of new Set([...Object.keys(c), ...Object.keys(d)])) if (c[k] !== d[k]) console.log(k, "|", (c[k] ?? "∅").slice(0, 120), "→", (d[k] ?? "∅").slice(0, 120));
  await ctx.close();
} finally {
  await browser.close();
  stopAll();
}
