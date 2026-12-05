/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY — signed-in accounts in a real browser, against the
   local mock Supabase (as tests/e2e/project-one.e2e.mjs runs):

       npm run test:e2e:continuity-accounts                  # builds against the mock, then runs
       npm run test:e2e:continuity-accounts -- --no-build    # reuse the last mock build
       npm run test:e2e:continuity-accounts -- --screenshots # also refresh docs/continuity/evidence

   · a brand-new account: the briefing offers a way to begin and claims
     no history; the Learning Map shows the starting syllabus with
     nothing completed, said in words, never as 0%
   · one account on two devices: a day recorded through Echo on the
     second device reaches the first one's briefing after Refresh, and
     the briefing says it's up to date
   · another account on another browser sees none of it

   Built with NEXT_PUBLIC_ECHO_MODE=on; Echo is switched on for every
   account through the function the Admin Center calls. Every account
   here is local and thrown away at the end.
   ════════════════════════════════════════════════════════════════ */

import { spawn, execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const APP = "http://localhost:3100";
const MOCK = "http://localhost:54321";
const PASSWORD = `Cont-${Date.now()}!`;
const RUN = Date.now().toString(36);
const SHOTS = process.argv.includes("--screenshots");
const EVIDENCE = join(root, "docs", "continuity", "evidence");

const mockEnv = Object.fromEntries(
  execFileSync("node", ["scripts/mock-supabase.mjs", "--print-env"], { cwd: root, encoding: "utf8" })
    .trim()
    .split("\n")
    .map((line) => line.split(/=(.*)/s).slice(0, 2)),
);
const env = { ...process.env, ...mockEnv, NEXT_TELEMETRY_DISABLED: "1", MOCK_APP_URL: APP, NEXT_PUBLIC_ECHO_MODE: "on" };
const ANON = mockEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY;

const children = [];
function start(cmd, args, ready) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] });
    children.push(child);
    let out = "";
    const onData = (d) => {
      out += d;
      if (out.includes(ready)) resolve(child);
    };
    child.stdout.on("data", onData);
    child.stderr.on("data", onData);
    child.on("exit", (code) => reject(new Error(`${cmd} ${args.join(" ")} exited (${code}):\n${out.slice(-2000)}`)));
  });
}
const stopAll = () => children.forEach((c) => c.kill("SIGTERM"));

let passed = 0;
async function scenario(name, fn) {
  process.stdout.write(`• ${name} … `);
  await fn();
  passed++;
  console.log("✓");
}
function check(cond, message) {
  if (!cond) throw new Error(message);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(what, test, timeout = 20_000) {
  const until = Date.now() + timeout;
  for (;;) {
    const value = await test();
    if (value) return value;
    if (Date.now() > until) throw new Error(`timed out waiting for ${what}`);
    await sleep(150);
  }
}
async function shot(page, name) {
  if (!SHOTS) return;
  mkdirSync(EVIDENCE, { recursive: true });
  await sleep(450);
  await page.screenshot({ path: join(EVIDENCE, `${name}.jpg`), type: "jpeg", quality: 70 });
}

/* ── the mock ──────────────────────────────────────────────────── */

async function signUpApi(name, email) {
  const res = await fetch(`${MOCK}/auth/v1/signup`, { method: "POST", headers: { "content-type": "application/json", apikey: ANON }, body: JSON.stringify({ email, password: PASSWORD, data: { name } }) });
  const j = await res.json();
  check(res.ok && j.access_token, `couldn't sign up ${email}: ${JSON.stringify(j)}`);
  return { name, email, id: j.user.id };
}
async function sql(query) {
  const res = await fetch(`${MOCK}/__mock/sql`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sql: query }) });
  check(res.ok, `sql: ${await res.text()}`);
  return res.json().catch(() => null);
}
async function makeOwner(owner) {
  const guide = readFileSync(join(root, "docs", "ADMIN_SETUP.md"), "utf8");
  const block = /<!-- bootstrap-sql:start -->\s*```sql\n([\s\S]*?)```/.exec(guide)?.[1];
  check(block, "the setup guide has the bootstrap SQL");
  await sql(block.replace("00000000-0000-0000-0000-000000000000", owner.id));
}

/* ── in the browser ────────────────────────────────────────────── */

async function newPage(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem("doordie:walkthrough:auto", "off");
    } catch {}
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.error("\n[pageerror]", e.message));
  return { ctx, page };
}

async function signInUi(page, who) {
  await page.goto(`${APP}/login?next=%2Fdashboard`);
  await page.getByLabel("Email").fill(who.email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  const field = page.getByLabel("What should we call you?");
  if (await field.waitFor({ timeout: 10_000 }).then(() => true, () => false)) {
    if (!(await field.inputValue())) await field.fill(who.name);
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByText("Which attempt are you preparing for?").waitFor();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("button", { name: "Start my chronicle" }).click();
  }
  const prompt = page.getByTestId("sleep-prompt");
  if (await prompt.waitFor({ timeout: 4000 }).then(() => true, () => false)) {
    await prompt.getByRole("button", { name: "Skip for today" }).click();
    await prompt.waitFor({ state: "detached" });
  }
  await page.getByRole("button", { name: /^Account:/ }).waitFor({ timeout: 30_000 });
}

async function go(page, href) {
  const link = page.locator(`a[href="${href}"]`).first();
  if (await link.count()) await link.click();
  else await page.goto(`${APP}${href}`);
  await page.waitForURL(`**${href}`, { timeout: 20_000 });
  await sleep(700);
}

/** Echo's own workspace, from Short Term Goals, typed, at its home with the briefing worked out. */
async function openEcho(page) {
  if (!page.url().endsWith("/goals")) await go(page, "/goals");
  await page.locator('[data-testid="ask-echo"][data-area="goals"]').first().click();
  const ws = page.getByTestId("echo-workspace");
  await ws.waitFor({ timeout: 30_000 });
  for (let i = 0; i < 20 && !(await page.getByTestId("echo-home").count()); i++) {
    for (const id of ["echo-choose-typed", "echo-switch-typed"]) if (await page.getByTestId(id).count()) await page.getByTestId(id).first().click();
    await sleep(300);
  }
  await page.getByTestId("echo-home").waitFor({ timeout: 30_000 });
  await waitFor("the briefing", async () => (await page.getByTestId("echo-briefing").getAttribute("data-phase")) === "ready", 30_000);
}

async function closeEcho(page) {
  if (await page.getByTestId("echo-close").count()) await page.getByTestId("echo-close").click();
  await page.getByTestId("echo-workspace").waitFor({ state: "detached" });
}

const primary = (page) => page.locator('[data-testid="echo-briefing"] [data-testid="continuity-recommendation"][data-primary="true"]');

async function main() {
  console.log("Starting the mock Supabase…");
  await start("node", ["scripts/mock-supabase.mjs"], "Mock Supabase on");
  if (!process.argv.includes("--no-build")) {
    console.log("Building the app against it, with Echo on for accounts (a few minutes)…");
    execFileSync("npx", ["next", "build"], { cwd: root, env, stdio: "ignore" });
  }
  await start(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3100"], "Ready");
  const browser = await chromium.launch();
  try {
    await sql("insert into public.platform_settings (key, value) values ('focus_enabled', 'true'::jsonb) on conflict (key) do update set value = excluded.value");
    const owner = await signUpApi("Continuity Owner", `cont-owner-${RUN}@example.com`);
    await makeOwner(owner);
    await sql(`select public.platform_admin_update_settings('${owner.id}', '{"echo_audience":"everyone","echo_typed":true,"echo_execution":true}'::jsonb)`);
    const lina = await signUpApi("Lina Roy", `cont-lina-${RUN}@example.com`);
    const omar = await signUpApi("Omar Sen", `cont-omar-${RUN}@example.com`);

    const { ctx: ca, page: a } = await newPage(browser);
    await signInUi(a, lina);

    await scenario("a brand-new account: a way to begin, no history claimed, and a Learning Map with nothing shown as 0%", async () => {
      await openEcho(a);
      check((await primary(a).getAttribute("data-class")) === "5", `a first step leads (class ${await primary(a).getAttribute("data-class")})`);
      check((await a.getByTestId("echo-briefing").innerText()).includes("Ways to begin"), "said to be a way to begin");
      const header = await a.getByTestId("echo-greeting-line").innerText();
      check(!/yesterday|last recorded/i.test(header), `no history claimed: ${header}`);
      check(!(await a.getByTestId("continuity-important").count()), "nothing pending is invented");
      check(/Echo helps you record, plan and revise your preparation\./.test(await a.getByTestId("echo-purpose").innerText()), "what Echo is for, in one sentence");
      const fresh = await a.getByTestId("continuity-freshness").first().innerText();
      check(/Up to date|syncing/.test(fresh), `how current: ${fresh}`);
      await shot(a, "account-new-briefing-1440");
      // LUCID: "See my progress", then every subject.
      await a.locator('[data-testid="echo-shortcut"][data-shortcut="progress"]').click();
      await a.getByTestId("echo-progress").waitFor();
      check(/No syllabus yet|of \d+|None yet/.test(await a.getByTestId("echo-progress-covered").innerText()), "the syllabus figure, in words");
      check(!(await a.getByTestId("continuity-important").count()), "nothing pending is invented in your progress either");
      await a.getByTestId("echo-open-map").click();
      const map = a.getByTestId("learning-map");
      await map.waitFor();
      const text = await map.innerText();
      check(!/\b0%/.test(text), "no 0% anywhere");
      check((await map.locator('[data-testid="continuity-empty"][data-kind="noJournal"]').count()) === 1, "says nothing is recorded yet");
      check((await map.locator('[data-testid="continuity-empty"][data-kind="noRevisions"]').count()) === 1, "says the revision queue is empty");
      const rows = map.getByTestId("learning-subject");
      check((await rows.count()) >= 5, "the starting syllabus");
      check(/0 of \d+ completed/.test(await rows.first().innerText()) && /Coverage: none yet/.test(await rows.first().innerText()), "in words");
      await shot(a, "account-new-learning-map-1440");
      await a.getByTestId("learning-map-back").click();
      await closeEcho(a);
    });

    await scenario("one account on two devices: a day Echo saves on one reaches the other's briefing after Refresh", async () => {
      const { ctx: cb, page: b } = await newPage(browser);
      await signInUi(b, lina);
      await openEcho(b);
      await b.getByTestId("echo-transcript-text").fill("Today I studied Polity for 2 hours");
      await b.getByTestId("echo-read").click();
      await waitFor("the review", async () => (await b.getByTestId("echo-workspace").getAttribute("data-stage")) === "review", 30_000);
      await b.getByTestId("echo-review").waitFor({ timeout: 30_000 });
      await b.getByTestId("echo-save").click();
      await b.getByTestId("echo-outcome").waitFor({ timeout: 30_000 });
      const status = await b.getByTestId("echo-outcome").getAttribute("data-status");
      check(["applied", "verified", "saved"].includes(status ?? "") || !/fail|refused/i.test(status ?? ""), `saved on the second device (${status})`);
      await shot(b, "account-second-device-saved-1440");
      await cb.close();

      await openEcho(a);
      const refresh = a.getByTestId("continuity-refresh");
      check((await refresh.count()) === 1, "Refresh is offered to a signed-in account");
      await waitFor("the other device's day", async () => {
        if (!(await a.getByTestId("continuity-today").count())) {
          if (!(await refresh.isDisabled())) await refresh.click();
          await sleep(1200);
          return false;
        }
        return /Polity/.test(await a.getByTestId("continuity-today").innerText());
      }, 60_000);
      await waitFor("up to date", async () => /Up to date/.test(await a.getByTestId("continuity-freshness").first().innerText()), 30_000);
      await shot(a, "account-first-device-refreshed-1440");
      await closeEcho(a);
    });
    await ca.close();

    await scenario("another account on another browser sees none of it", async () => {
      const { ctx: cc, page: c } = await newPage(browser);
      await signInUi(c, omar);
      await openEcho(c);
      check(!(await c.getByTestId("continuity-today").count()), "no day of Lina's");
      check(!/Polity for 2|2 h of Polity/.test(await c.getByTestId("echo-home").innerText()), "none of Lina's study");
      check((await primary(c).getAttribute("data-class")) === "5", "a new account's first step");
      await cc.close();
    });

    console.log(`\nAll ${passed} scenarios passed.`);
  } catch (e) {
    console.log("✗");
    console.error(`\n${e.stack ?? e}`);
    process.exitCode = 1;
  } finally {
    await browser.close().catch(() => {});
    stopAll();
  }
}

main().catch((e) => {
  console.error(e);
  stopAll();
  process.exit(1);
});
