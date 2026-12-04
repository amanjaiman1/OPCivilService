/* ════════════════════════════════════════════════════════════════
   PROJECT GENESIS — shared helpers for the Home evidence scripts
   The mock Supabase and the built app are started by scripts/flow/lib.mjs,
   the same way the e2e suites start them. Here: synthetic accounts seeded
   through the mock's own save function (scripts/genesis/accounts.ts), a
   sign-in through the real screens, and the measurements the UX audit
   reports: what Home shows and asks of a student on the first screen and
   in total, whether anything runs off the side, and what axe-core finds.
   Nothing here touches a real account or the internet.
   ════════════════════════════════════════════════════════════════ */

// Accounts are dated in this process's calendar: keep it UTC, whatever the machine's zone.
process.env.TZ = "UTC";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { APP, MOCK, mockEnv, newContext, root, serve, sleep, stopAll, waitFor, pickTheme, enterDemo, plus } from "../flow/lib.mjs";
import { fits } from "../ascend/lib.mjs";
import { buildAccount } from "./accounts.ts";

export const PASSWORD = `Genesis-${Date.now()}!`;
const ANON = mockEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY;
export const DESKTOP = { viewport: { width: 1440, height: 900 } };
export const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };

export async function signUpApi(name, email) {
  const res = await fetch(`${MOCK}/auth/v1/signup`, {
    method: "POST",
    headers: { "content-type": "application/json", apikey: ANON },
    body: JSON.stringify({ email, password: PASSWORD, data: { name } }),
  });
  const j = await res.json();
  if (!res.ok || !j.access_token) throw new Error(`couldn't sign up ${email}: ${JSON.stringify(j)}`);
  return { name, email, id: j.user.id, token: j.access_token };
}

/** The account's first cloud copy, written the way the app's own first save writes it. */
export async function seed(who, data) {
  const res = await fetch(`${MOCK}/rest/v1/rpc/save_chronicle_state`, {
    method: "POST",
    headers: { "content-type": "application/json", apikey: ANON, authorization: `Bearer ${who.token}` },
    body: JSON.stringify({ p_data: data, p_base_version: 0 }),
  });
  if (!res.ok) throw new Error(`seeding ${who.email} failed: ${res.status} ${await res.text()}`);
}

let seq = 0;
/** A new synthetic account of one kind, signed up and seeded. */
export async function account(kind, opts = {}) {
  const name = opts.name ?? "Meera Iyer";
  const who = await signUpApi(name, `genesis.${kind}.${Date.now().toString(36)}.${seq++}@example.com`);
  const data = buildAccount(kind, opts.now ?? new Date(), { ...opts, name });
  await seed(who, data);
  return { ...who, data };
}

export const snapshotOf = async (email) => (await fetch(`${MOCK}/__mock/snapshot?email=${encodeURIComponent(email)}`)).json();

/** Signs in through the real screens; a seeded account is already set up, so Home opens. */
export async function signIn(page, who, next = "/dashboard") {
  await page.goto(`${APP}/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel("Email").fill(who.email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  const prompt = page.getByTestId("sleep-prompt");
  if (await prompt.waitFor({ timeout: 2500 }).then(() => true, () => false)) {
    await prompt.getByRole("button", { name: "Skip for today" }).click();
    await prompt.waitFor({ state: "detached" });
  }
  await page.getByRole("button", { name: /^Account:/ }).waitFor({ timeout: 30_000 });
}

export async function openHome(page) {
  if (new URL(page.url()).pathname !== "/dashboard") await page.goto(`${APP}/dashboard`);
  await page.getByRole("heading", { level: 1, name: "Home", exact: true }).waitFor({ timeout: 30_000 });
  await page.locator("main").evaluate((m) => m.scrollTo({ top: 0, behavior: "instant" }));
  await sleep(700);
}

/** Saves a JPEG of the screen, a PNG of one element, or the whole of Home (`full`). */
export function shooter(dir) {
  const out = join(root, "docs/genesis/evidence", dir);
  mkdirSync(out, { recursive: true });
  return async (page, name, { target, full } = {}) => {
    await sleep(300);
    if (target) {
      // An element taller than the window would be cut by main's own scrolling: grow the window first.
      const size = page.viewportSize();
      const tall = await target.evaluate((el) => el.getBoundingClientRect().height);
      if (tall > size.height - 160) {
        await page.setViewportSize({ width: size.width, height: Math.min(9000, Math.ceil(tall) + 400) });
        await sleep(400);
        await target.scrollIntoViewIfNeeded();
        await sleep(300);
      }
      await target.screenshot({ path: join(out, `${name}.png`) });
      if (tall > size.height - 160) {
        await page.setViewportSize(size);
        await sleep(300);
      }
      return;
    }
    if (!full) return page.screenshot({ path: join(out, `${name}.jpg`), type: "jpeg", quality: 78 });
    // `main` scrolls, not the document: grow the window to the page's height for one picture.
    const size = page.viewportSize();
    const extra = await page.evaluate(() => {
      const m = document.querySelector("main");
      return m ? m.scrollHeight - m.clientHeight : 0;
    });
    await page.setViewportSize({ width: size.width, height: Math.min(9000, size.height + Math.max(0, extra)) });
    await sleep(500);
    await page.screenshot({ path: join(out, `${name}.jpg`), type: "jpeg", quality: 72 });
    await page.setViewportSize(size);
    await sleep(300);
  };
}

/**
 * What Home shows and asks, counted from what is on screen and visible: the
 * surfaces (cards not inside another card), headings, actions (buttons and
 * links), charts (role=img drawings), progress bars and figures, both in the
 * first screen and in total, and the page's length in screens.
 */
export async function homeMetrics(page) {
  return page.evaluate(() => {
    const main = document.querySelector("main");
    main.scrollTo({ top: 0, behavior: "instant" });
    const top = main.getBoundingClientRect().top;
    const bottom = Math.min(innerHeight, main.getBoundingClientRect().bottom);
    // What the dock covers is not part of the first screen.
    const dock = document.querySelector("[data-quick-actions]")?.getBoundingClientRect();
    const usableBottom = dock && dock.top > top ? Math.min(bottom, dock.top) : bottom;
    const visible = (el) => {
      const r = el.getBoundingClientRect();
      if (!(r.width > 0 && r.height > 0)) return false;
      const s = getComputedStyle(el);
      return s.visibility !== "hidden" && s.display !== "none" && Number(s.opacity) > 0.05 && !el.closest("[aria-hidden='true'],.sr-only,[inert]");
    };
    const first = (el) => {
      const r = el.getBoundingClientRect();
      return r.top < usableBottom && r.bottom > top;
    };
    const pick = (sel) => [...main.querySelectorAll(sel)].filter(visible);
    const count = (list) => ({ total: list.length, firstScreen: list.filter(first).length });
    const surfaces = pick(".bg-card").filter((el) => !el.parentElement?.closest(".bg-card"));
    const headings = pick("h1, h2, h3");
    const actions = pick("button, a[href], [role=button], summary");
    const charts = pick("[role=img]").filter((el) => el.tagName.toLowerCase() !== "img");
    const bars = pick("[role=progressbar]");
    // Figures: numbers written on screen, in the first screen and in total.
    const numbersIn = (filter) => {
      const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
      let n = 0;
      while (walker.nextNode()) {
        const node = walker.currentNode;
        const el = node.parentElement;
        if (!el || !visible(el) || (filter && !first(el))) continue;
        n += (node.textContent.match(/\d+(?:[.,:]\d+)?/g) ?? []).length;
      }
      return n;
    };
    const wordsIn = (filter) => {
      const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
      let n = 0;
      while (walker.nextNode()) {
        const el = walker.currentNode.parentElement;
        if (!el || !visible(el) || (filter && !first(el))) continue;
        n += walker.currentNode.textContent.split(/\s+/).filter(Boolean).length;
      }
      return n;
    };
    const primary = pick("[data-genesis-primary], .bg-accent").filter((el) => el.matches("button, a[href]"));
    return {
      viewport: { width: innerWidth, height: innerHeight },
      screens: Math.round((main.scrollHeight / Math.max(1, usableBottom - top)) * 10) / 10,
      height: Math.round(main.scrollHeight),
      surfaces: count(surfaces),
      headings: count(headings),
      headingNames: headings.map((h) => h.textContent.trim().slice(0, 60)),
      actions: count(actions),
      accentActions: count(primary),
      charts: count(charts),
      progressBars: count(bars),
      figures: { total: numbersIn(false), firstScreen: numbersIn(true) },
      words: { total: wordsIn(false), firstScreen: wordsIn(true) },
    };
  });
}

/** axe-core (already in node_modules through eslint-plugin-jsx-a11y) on Home's main region. */
export async function axe(page) {
  await page.addScriptTag({ path: join(root, "node_modules/axe-core/axe.min.js") });
  return page.evaluate(async () => {
    const r = await window.axe.run(document.querySelector("main"), {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"] },
      resultTypes: ["violations", "incomplete"],
    });
    const brief = (list) => list.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, help: v.help, targets: v.nodes.slice(0, 3).map((n) => n.target.join(" ")) }));
    return { violations: brief(r.violations), incomplete: r.incomplete.map((v) => ({ id: v.id, nodes: v.nodes.length })) };
  });
}

/** Ms from a press to Daily Capture's dialog on screen, and back. */
export async function timeToCapture(page, control) {
  const t0 = Date.now();
  await control.click();
  const dialog = page.getByRole("dialog", { name: "Daily Capture", exact: true });
  await dialog.waitFor({ timeout: 15_000 });
  const ms = Date.now() - t0;
  await dialog.getByRole("button", { name: "Close", exact: true }).first().click();
  await dialog.waitFor({ state: "detached" });
  return ms;
}

/** Where a control sits: its top in screens from the top of Home (0 = the first screen). */
export async function screensDown(page, control) {
  return control.evaluate((el) => {
    const main = document.querySelector("main");
    const r = el.getBoundingClientRect();
    const m = main.getBoundingClientRect();
    return Math.round(((r.top - m.top + main.scrollTop) / main.clientHeight) * 100) / 100;
  });
}

export async function setTransparency(page, reduced) {
  await page.getByRole("button", { name: "Appearance" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Appearance" });
  await dialog.waitFor();
  const sw = dialog.getByRole("switch", { name: "Reduce transparency" });
  if ((await sw.getAttribute("aria-checked")) !== String(reduced)) await sw.click();
  await sleep(400);
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });
}

export async function hideDemoGuide(page) {
  const hide = page.getByRole("button", { name: "Hide the guide" });
  if (await hide.isVisible().catch(() => false)) {
    await hide.click();
    await sleep(300);
  }
}

/* ── a local hour, without moving any clock ──────────────────────
   Signed-in pages keep the real clock (a moved clock would expire the
   session's token); instead the browser is put in a time zone where it is
   already the hour wanted, and the account is built for that zone's day. */

const ZONES = [
  "Pacific/Pago_Pago", "Pacific/Honolulu", "America/Anchorage", "America/Los_Angeles", "America/Denver", "America/Chicago",
  "America/New_York", "America/Halifax", "America/Sao_Paulo", "Atlantic/South_Georgia", "Atlantic/Azores", "Europe/London",
  "Europe/Paris", "Europe/Athens", "Europe/Moscow", "Asia/Dubai", "Asia/Karachi", "Asia/Kolkata", "Asia/Dhaka", "Asia/Bangkok",
  "Asia/Shanghai", "Asia/Tokyo", "Australia/Brisbane", "Pacific/Noumea", "Pacific/Auckland", "Pacific/Kiritimati",
];

function partsIn(zone, at = new Date()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(at)
      .map((x) => [x.type, x.value]),
  );
  return { y: Number(p.year), m: Number(p.month), d: Number(p.day), h: Number(p.hour), min: Number(p.minute) };
}

/**
 * A time zone where the local time is within `from`–`to` hours now, and that
 * zone's wall time as a Date read in this process's own (UTC) calendar, for
 * building the account's dates.
 */
export function zoneFor(from, to) {
  for (const zone of ZONES) {
    const p = partsIn(zone);
    if (p.h >= from && p.h < to) return { zone, now: new Date(Date.UTC(p.y, p.m - 1, p.d, p.h, p.min)), hour: p.h };
  }
  throw new Error(`no zone is between ${from}:00 and ${to}:00 now`);
}

export const THEMES = [
  ["lavender", "Lavender"],
  ["light", "Light"],
  ["dark", "Dark"],
  ["crimson", "Crimson Liquid Glass"],
];
export const WIDTHS = [320, 360, 375, 390, 430, 768, 1024, 1280, 1440, 1920];

export { APP, MOCK, fits, newContext, root, serve, sleep, stopAll, waitFor, pickTheme, enterDemo, plus };
