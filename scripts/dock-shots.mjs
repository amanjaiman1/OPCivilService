// Visual evidence for the dock and its radial command wheel. Runs against the
// local mock Supabase (scripts/mock-supabase.mjs) on :54321 and the app on
// $BASE (default http://localhost:3100) started with the mock's env:
//
//   node scripts/mock-supabase.mjs                                   # one shell
//   env $(node scripts/mock-supabase.mjs --print-env | xargs) npx next dev -p 3100   # another
//   node scripts/dock-shots.mjs                                      # ONLY=closed,open,themes,hover,unread,capture,help,film
//
// It signs up two students and an owner in the mock (thrown away with it),
// has the owner answer one student's message so something is waiting, and
// captures into docs/dock/evidence: the dock closed and the wheel open in
// every theme, the wheel at eight widths, the hover states, the unread count
// moving from the Plus to Help as the wheel opens, Daily Capture and Help &
// feedback opened from it, and the opening and closing as filmstrips.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import sharp from "sharp";

const BASE = process.env.BASE || "http://localhost:3100";
const MOCK = "http://localhost:54321";
const OUT = "docs/dock/evidence";
mkdirSync(OUT, { recursive: true });

const env = Object.fromEntries(
  execFileSync("node", ["scripts/mock-supabase.mjs", "--print-env"], { encoding: "utf8" })
    .trim()
    .split("\n")
    .map((l) => l.split(/=(.*)/s).slice(0, 2)),
);
const ANON = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const PASSWORD = "Dock-shots-2026!";
const RUN = Date.now().toString(36);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const only = (name) => !process.env.ONLY || process.env.ONLY.split(",").includes(name);

const THEMES = [
  ["lavender", "lavender"],
  ["light", "white"],
  ["dark", "black"],
  ["aurora-jade", "aurora-jade"],
  ["royal-porcelain", "royal-porcelain"],
  ["dreamscape", "dreamscape"],
  ["emerald-liquid-glass", "emerald-liquid-glass"],
];
const WIDTHS = [
  [320, 640],
  [375, 812],
  [390, 844],
  [430, 932],
  [768, 1024],
  [1024, 768],
  [1440, 900],
  [1920, 1080],
];

/* ── the mock and the app's API ─────────────────────────────── */

async function signUp(name, email) {
  const res = await fetch(`${MOCK}/auth/v1/signup`, {
    method: "POST",
    headers: { "content-type": "application/json", apikey: ANON },
    body: JSON.stringify({ email, password: PASSWORD, data: { name } }),
  });
  const j = await res.json();
  if (!res.ok || !j.access_token) throw new Error(`sign up ${email}: ${JSON.stringify(j)}`);
  return { name, email, id: j.user.id, token: j.access_token };
}

async function sql(query) {
  const res = await fetch(`${MOCK}/__mock/sql`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sql: query }) });
  if (!res.ok) throw new Error(`sql: ${await res.text()}`);
  return res.json();
}

async function api(token, method, path, body) {
  const headers = { origin: BASE, authorization: `Bearer ${token}` };
  if (body !== undefined) headers["content-type"] = "application/json";
  const res = await fetch(`${BASE}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${JSON.stringify(json)}`);
  return json?.data ?? json;
}

/** The owner as Super Admin, with the statement the setup guide gives. */
async function makeOwner(owner) {
  const guide = readFileSync("docs/ADMIN_SETUP.md", "utf8");
  const block = /<!-- bootstrap-sql:start -->\s*```sql\n([\s\S]*?)```/.exec(guide)?.[1];
  await sql(block.replace("00000000-0000-0000-0000-000000000000", owner.id));
}

/** A message from the student and the team's answer to it, so the student has one waiting. */
async function answered(student, owner) {
  const sent = await api(student.token, "POST", "/api/feedback", {
    category: "general",
    message: `DOCK-${RUN}: where did the Help button go?`,
    includeDetails: false,
    context: {},
    screenshot: null,
  });
  await api(owner.token, "PUT", `/api/admin/feedback/${sent.id}/response`, { response: "It's in the Plus now: open it, and Help is at the bottom." });
}

/* ── in the browser ──────────────────────────────────────────── */

async function newPage(browser, { width, height, reduce, scale = 1 }) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: scale,
    reducedMotion: reduce ? "reduce" : "no-preference",
    hasTouch: width < 1024,
  });
  await context.addInitScript(() => {
    try {
      localStorage.setItem("doordie:walkthrough:auto", "off");
    } catch {}
    // The dev server's badge isn't part of the app.
    document.addEventListener("DOMContentLoaded", () => {
      const style = document.createElement("style");
      style.textContent = "nextjs-portal { display: none !important; }";
      document.head.appendChild(style);
    });
  });
  const page = await context.newPage();
  return { context, page };
}

async function intoApp(page, who) {
  await page.goto(`${BASE}/login?next=%2Fdashboard`, { waitUntil: "domcontentloaded" });
  await page.getByLabel("Email").fill(who.email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  const field = page.getByLabel("What should we call you?");
  if (await field.waitFor({ timeout: 15000 }).then(() => true, () => false)) {
    if (!(await field.inputValue())) await field.fill(who.name);
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByText("Which attempt are you preparing for?").waitFor();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("button", { name: "Start my chronicle" }).click();
  }
  const prompt = page.getByTestId("sleep-prompt");
  if (await prompt.waitFor({ timeout: 5000 }).then(() => true, () => false)) {
    await prompt.getByRole("button", { name: "Skip for today" }).click();
    await prompt.waitFor({ state: "detached" });
  }
  await page.getByRole("button", { name: /^Account:/ }).waitFor({ timeout: 30000 });
  await page.getByTestId("quick-actions-plus").waitFor();
  await sleep(1200);
}

async function theme(page, surface) {
  await page.evaluate((s) => document.documentElement.setAttribute("data-surface", s), surface);
  await sleep(500);
}

const plus = (page) => page.getByTestId("quick-actions-plus");
const wheel = (page) => page.locator('[role="menu"][data-wheel]');

/** Opens it with the pointer, as most people will: no keyboard focus ring. */
async function openWheel(page) {
  await plus(page).click();
  await wheel(page).locator('[data-wheel-position="center"]').waitFor();
  await page.mouse.move(4, 4);
  await sleep(900);
}

/** Closes it with the Plus, and puts focus and the pointer out of the way. */
async function closeWheel(page) {
  await plus(page).click();
  await page.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined));
  await page.mouse.move(4, 4);
  await sleep(700);
}

/** Every frame painted while `act` runs and for a second after, with its paint time in seconds. */
async function screencast(page, act) {
  const client = await page.context().newCDPSession(page);
  const frames = [];
  client.on("Page.screencastFrame", (f) => {
    frames.push({ t: f.metadata.timestamp, data: Buffer.from(f.data, "base64") });
    client.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
  });
  await client.send("Page.startScreencast", { format: "png", everyNthFrame: 1 });
  await sleep(250);
  await act();
  await sleep(1000);
  await client.send("Page.stopScreencast");
  await client.detach();
  return frames;
}

/** Frames side by side, each labelled with its time after the press. */
async function strip(tiles, { width, height }) {
  const label = (text) =>
    Buffer.from(
      `<svg width="${width}" height="28"><rect width="100%" height="100%" fill="#fff"/><text x="10" y="20" font-size="15" font-family="sans-serif" fill="#111">${text}</text></svg>`,
    );
  const gap = 6;
  return sharp({ create: { width: tiles.length * (width + gap) - gap, height: height + 28, channels: 3, background: "#fff" } })
    .composite(tiles.flatMap((tile, i) => [
      { input: label(`${tile.t} ms`), left: i * (width + gap), top: 0 },
      { input: tile.png, left: i * (width + gap), top: 28 },
    ]))
    .png()
    .toBuffer();
}

async function shoot(page, name, clip) {
  await page.screenshot({ path: `${OUT}/${name}.png`, clip });
  console.log("shot", name);
}

/** Around the wheel and the dock (or the dock alone, closed). */
async function around(page, withWheel) {
  const dock = await page.locator("[data-quick-actions] > div").last().boundingBox();
  const vp = page.viewportSize();
  let box = dock;
  if (withWheel) {
    const w = await wheel(page).boundingBox();
    box = { x: Math.min(dock.x, w.x), y: w.y, width: Math.max(dock.x + dock.width, w.x + w.width) - Math.min(dock.x, w.x), height: dock.y + dock.height - w.y };
  }
  const pad = 28;
  const x = Math.max(0, box.x - pad);
  const y = Math.max(0, box.y - pad);
  return { x, y, width: Math.min(vp.width - x, box.width + pad * 2), height: Math.min(vp.height - y, box.height + pad * 2) };
}

const run = async () => {
  const owner = await signUp("Dock Owner", `dock-owner-${RUN}@example.com`);
  await makeOwner(owner);
  const plain = await signUp("Asha Rao", `dock-plain-${RUN}@example.com`);
  const waiting = await signUp("Vikram Iyer", `dock-waiting-${RUN}@example.com`);
  await answered(waiting, owner);

  const browser = await chromium.launch();
  try {
    if (only("closed") || only("themes")) {
      for (const [w, h, tag] of [[390, 844, "mobile"], [1440, 900, "desktop"]]) {
        const { context, page } = await newPage(browser, { width: w, height: h, scale: 2 });
        await intoApp(page, plain);
        for (const [name, surface] of THEMES) {
          await theme(page, surface);
          if (only("closed")) await shoot(page, `closed-${tag}-${name}`, await around(page, false));
          if (only("themes")) {
            await openWheel(page);
            await shoot(page, `open-${tag}-${name}`, await around(page, true));
            await closeWheel(page);
          }
        }
        await context.close();
      }
    }

    if (only("open")) {
      for (const [w, h] of WIDTHS) {
        const { context, page } = await newPage(browser, { width: w, height: h });
        await intoApp(page, plain);
        if (w === 390 || w === 1440) await shoot(page, `page-closed-${w}`);
        await openWheel(page);
        await shoot(page, `page-open-${w}`);
        await context.close();
      }
    }

    if (only("hover")) {
      const { context, page } = await newPage(browser, { width: 1440, height: 900, scale: 2 });
      await intoApp(page, waiting);
      await openWheel(page);
      const box = await wheel(page).boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await sleep(500);
      await shoot(page, "hover-center-desktop", await around(page, true));
      await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.82);
      await sleep(500);
      await shoot(page, "hover-help-desktop", await around(page, true));
      await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.18);
      await sleep(500);
      await shoot(page, "hover-reserved-desktop", await around(page, true));
      // The keyboard's view: focus on the centre, then Down to Help.
      await page.keyboard.press("ArrowDown");
      await page.mouse.move(10, 10);
      await sleep(300);
      await shoot(page, "focus-help-desktop", await around(page, true));
      await context.close();
    }

    if (only("unread")) {
      for (const [w, h, tag] of [[390, 844, "mobile"], [1440, 900, "desktop"]]) {
        const { context, page } = await newPage(browser, { width: w, height: h, scale: 2 });
        await intoApp(page, waiting);
        await page.getByTestId("quick-actions-plus").locator("text=1").waitFor({ timeout: 20000 }).catch(() => {});
        await shoot(page, `unread-closed-${tag}`, await around(page, false));
        await openWheel(page);
        await shoot(page, `unread-open-${tag}`, await around(page, true));
        await context.close();
      }
    }

    if (only("capture")) {
      for (const [w, h, tag] of [[390, 844, "mobile"], [1440, 900, "desktop"]]) {
        const { context, page } = await newPage(browser, { width: w, height: h });
        await intoApp(page, plain);
        await openWheel(page);
        await wheel(page).getByRole("menuitem", { name: "Log entry" }).click();
        await page.getByRole("dialog", { name: "Daily Capture" }).waitFor();
        await sleep(900);
        await shoot(page, `capture-from-wheel-${tag}`);
        await context.close();
      }
    }

    if (only("help")) {
      // The team's answer is waiting, so Help opens on it, as it always has.
      for (const [w, h, tag] of [[390, 844, "mobile"], [1440, 900, "desktop"]]) {
        const { context, page } = await newPage(browser, { width: w, height: h });
        await intoApp(page, waiting);
        await page.getByRole("button", { name: /^Quick actions\. Help & feedback: the team answered/ }).waitFor({ timeout: 20000 }).catch(() => {});
        await openWheel(page);
        await wheel(page).getByRole("menuitem", { name: /^Help & feedback/ }).click();
        await page.getByRole("dialog", { name: "Help & feedback" }).waitFor();
        await sleep(1200);
        await shoot(page, `help-from-wheel-${tag}`);
        await context.close();
      }
    }

    if (only("film")) {
      // The opening and the closing as the screen showed them: every frame
      // the browser paints is recorded (a DevTools screencast) with when it
      // was painted, and the one nearest each moment after the press is kept.
      for (const [w, h, tag, times] of [
        [1440, 900, "desktop", [0, 50, 100, 150, 200, 250, 300, 400, 500, 700]],
        [390, 844, "mobile", [0, 50, 100, 150, 200, 250, 300, 400]],
      ]) {
        const { context, page } = await newPage(browser, { width: w, height: h });
        await intoApp(page, plain);
        await openWheel(page);
        const clip = await around(page, true);
        await closeWheel(page);
        await page.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined));
        await page.mouse.move(4, 4);
        await sleep(400);
        for (const phase of ["open", "close"]) {
          const frames = await screencast(page, async () => {
            await page.evaluate(() => {
              const b = document.querySelector('[data-testid="quick-actions-plus"]');
              b.addEventListener("pointerdown", () => (window.__pressedAt = Date.now()), { once: true });
            });
            await plus(page).click();
          });
          const pressed = (await page.evaluate(() => window.__pressedAt)) / 1000;
          const marks = phase === "open" ? times : times.filter((t) => t <= 400);
          const region = { left: Math.round(clip.x), top: Math.round(clip.y), width: Math.round(clip.width), height: Math.round(clip.height) };
          const tiles = [];
          for (const t of marks) {
            const frame = frames.find((f) => f.t >= pressed + t / 1000) ?? frames[frames.length - 1];
            tiles.push({ t, png: await sharp(frame.data).extract(region).png().toBuffer() });
          }
          writeFileSync(`${OUT}/film-${tag}-${phase}.png`, await strip(tiles, region));
          console.log(`film ${tag} ${phase}: ${frames.length} frames over ${Math.round((frames.at(-1).t - pressed) * 1000)} ms`);
          await page.mouse.move(4, 4);
          await sleep(500);
        }
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
};

run().then(() => console.log("done")).catch((e) => {
  console.error(e);
  process.exit(1);
});
