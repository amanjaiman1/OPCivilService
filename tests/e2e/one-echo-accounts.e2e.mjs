/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY · PHASE 03 / PROJECT ONE ECHO — signed-in accounts
   in a real browser, against the local mock Supabase (as
   tests/e2e/horizon-accounts.e2e.mjs runs):

       npm run test:e2e:one-echo-accounts                   # builds against the mock, then runs
       npm run test:e2e:one-echo-accounts -- --no-build     # reuse the last mock build
       npm run test:e2e:one-echo-accounts -- --screenshots  # also refresh docs/continuity/evidence

   · A, a new student: a brand-new account; the greeting claims
     nothing; ways to begin; "Create a goal" finished, reviewed and
     saved to the account by the server
   · C, interrupted: six days away; the welcome back leads, and "Help
     me get back on track" opens the same calm restart
   · F and G in the cloud: a save corrected (Polity to Modern
     History), then the correction and the save undone, each through
     Echo's review, saved by the server and read back from its copy;
     the receipts keep values and which save an undo took back, never
     the words
   · J, two devices: an undo prepared on one device after the other
     changed the same day is not applied over it, and says why

   Built with NEXT_PUBLIC_ECHO_MODE=on; Echo is switched on for every
   account through the function the Admin Center calls. Every account
   here is local and thrown away at the end.
   ════════════════════════════════════════════════════════════════ */

import { spawn, execFileSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const APP = "http://localhost:3100";
const MOCK = "http://localhost:54321";
const PASSWORD = `One-${Date.now()}!`;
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
let current = null;
async function scenario(name, fn) {
  process.stdout.write(`• ${name} … `);
  try {
    await fn();
  } catch (e) {
    if (current) {
      const dir = join(root, ".echo-cache", "one-echo");
      mkdirSync(dir, { recursive: true });
      await current.screenshot({ path: join(dir, "e2e-accounts-failure.png") }).catch(() => {});
      const seen = await current
        .evaluate(() => {
          const w = document.querySelector('[data-testid="echo-workspace"]');
          return w ? `[stage ${w.getAttribute("data-stage")}] ${w.innerText}` : document.body.innerText.slice(0, 1500);
        })
        .catch(() => "");
      console.error(`\n--- on screen ---\n${seen.slice(0, 3000)}\n---`);
    }
    throw e;
  }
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
async function shot(page, name, el) {
  if (!SHOTS) return;
  mkdirSync(EVIDENCE, { recursive: true });
  if (el) await el.first().scrollIntoViewIfNeeded().catch(() => {});
  await sleep(450);
  await page.screenshot({ path: join(EVIDENCE, `${name}.jpg`), type: "jpeg", quality: 70 });
}

/* ── days, in UTC (the browser's zone here, and the profile's) ───── */

const DAY = 86_400_000;
const iso = (offset) => new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);
const TODAY = iso(0);

/* ── the mock ──────────────────────────────────────────────────── */

async function signUpApi(name, email) {
  const res = await fetch(`${MOCK}/auth/v1/signup`, { method: "POST", headers: { "content-type": "application/json", apikey: ANON }, body: JSON.stringify({ email, password: PASSWORD, data: { name } }) });
  const j = await res.json();
  check(res.ok && j.access_token, `couldn't sign up ${email}: ${JSON.stringify(j)}`);
  return { name, email, id: j.user.id, token: j.access_token };
}
async function sql(query) {
  const res = await fetch(`${MOCK}/__mock/sql`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sql: query }) });
  const text = await res.text();
  check(res.ok, `sql: ${text}`);
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
async function makeOwner(owner) {
  const guide = readFileSync(join(root, "docs", "ADMIN_SETUP.md"), "utf8");
  const block = /<!-- bootstrap-sql:start -->\s*```sql\n([\s\S]*?)```/.exec(guide)?.[1];
  check(block, "the setup guide has the bootstrap SQL");
  await sql(block.replace("00000000-0000-0000-0000-000000000000", owner.id));
}
async function saveCloud(who, data) {
  const res = await fetch(`${MOCK}/rest/v1/rpc/save_chronicle_state`, {
    method: "POST",
    headers: { apikey: ANON, Authorization: `Bearer ${who.token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ p_data: data, p_base_version: 0 }),
  });
  check(res.ok, `couldn't save ${who.email}'s records: ${await res.text()}`);
}
async function cloudOf(who) {
  const r = await sql(`select data::text as d from public.chronicle_state where user_id = '${who.id}'`);
  const rows = Array.isArray(r) ? r : (r?.rows ?? []);
  return JSON.parse(rows[0]?.d ?? "{}");
}
/** A subject's study on a day in the server's copy: its rows' hours. */
const rowsIn = (cloud, date, subjectId) => (cloud.journal ?? []).find((e) => e.date === date)?.blocks?.filter((b) => b.subjectId === subjectId && Number(b.hours) > 0).map((b) => Number(b.hours)) ?? [];

const topic = (id, name) => ({ id, name, status: "untouched", confidence: 0, revisionCount: 0 });
const SUBJECTS = [
  { id: "modern-history", name: "Modern History", paper: "GS1", topics: [topic("modern-history-t0", "Advent of Europeans"), topic("modern-history-t1", "Revolt of 1857")] },
  { id: "polity", name: "Polity & Governance", paper: "GS2", topics: [topic("polity-t0", "Constitutional Framework"), topic("polity-t1", "Fundamental Rights")] },
];
const studyDay = (offset, subjectId, hours) => ({ id: `j-${iso(offset)}`, date: iso(offset), blocks: [{ subjectId, hours }], totalHours: hours, mood: 3, energy: 3, motivation: 3, focus: 3 });
function records(name, lastOffset) {
  const stamp = new Date(Date.now() - 10 * DAY).toISOString();
  return {
    profile: { name, targetExam: "UPSC CSE 2027", examDate: "2027-05-24", attemptNumber: 1, optionalSubject: "Sociology", startDate: iso(-60), dailyHourTarget: 6, timezone: "UTC", onboardedAt: stamp },
    subjects: SUBJECTS,
    journal: [studyDay(lastOffset - 2, "polity", 3), studyDay(lastOffset, "modern-history", 2.5)],
    revisions: [],
    plans: [],
  };
}

/* ── in the browser ────────────────────────────────────────────── */

async function newPage(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, timezoneId: "UTC" });
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem("doordie:walkthrough:auto", "off");
    } catch {}
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.error("\n[pageerror]", e.message));
  current = page;
  return { ctx, page };
}

async function signInUi(page, who) {
  await page.goto(`${APP}/login?next=%2Fdashboard`);
  await page.getByLabel("Email").fill(who.email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  const field = page.getByLabel("What should we call you?");
  if (await field.waitFor({ timeout: 8_000 }).then(() => true, () => false)) {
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
  await page.getByRole("button", { name: /^Account:/ }).waitFor({ timeout: 30_000 });
}

async function go(page, href) {
  const link = page.locator(`a[href="${href}"]`).first();
  if (await link.count()) await link.click();
  else await page.goto(`${APP}${href}`);
  await page.waitForURL(`**${href}`, { timeout: 20_000 });
  await sleep(700);
}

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

const stageOf = (page) => page.getByTestId("echo-workspace").getAttribute("data-stage");
const orbState = (page) => page.getByTestId("echo-workspace").locator("header [data-testid='echo-signature-orb']").getAttribute("data-state");

async function home(page) {
  for (let i = 0; i < 8 && !(await page.getByTestId("echo-home").count()); i++) {
    if (await page.getByTestId("horizon-back").count()) await page.getByTestId("horizon-back").first().click();
    else if (await page.getByTestId("learning-map-back").count()) await page.getByTestId("learning-map-back").click();
    else if (await page.getByTestId("echo-discover-back").count()) await page.getByTestId("echo-discover-back").click();
    else if (await page.getByTestId("echo-start-over").count()) await page.getByTestId("echo-start-over").click();
    else if (await page.getByTestId("echo-clear").count()) await page.getByTestId("echo-clear").click();
    else if (await page.getByTestId("echo-review-cancel").count()) await page.getByTestId("echo-review-cancel").click();
    else if (await page.getByTestId("echo-edit-words-review").count()) await page.getByTestId("echo-edit-words-review").first().click();
    await sleep(400);
  }
  await page.getByTestId("echo-home").waitFor({ timeout: 10_000 });
  if (await page.getByTestId("echo-answer-close").count()) await page.getByTestId("echo-answer-close").click();
  const box = page.getByTestId("echo-transcript-text");
  if ((await box.inputValue()).trim()) await box.fill("");
}

async function type(page, text) {
  const box = page.getByTestId("echo-transcript-text");
  await box.fill("");
  await box.fill(text);
  await page.getByTestId("echo-read").click();
}

const reviewShown = async (page) =>
  (await page.getByTestId("echo-review").count()) || (await page.getByTestId("echo-refused").count()) || (await page.getByTestId("echo-question").count()) || (await page.locator('[data-testid^="echo-permission-"]').count());

async function settle(page, pick = /^Add /) {
  await waitFor("Echo's reading", () => reviewShown(page), 30_000);
  for (let i = 0; i < 8 && !(await page.getByTestId("echo-review").count()); i++) {
    if (await page.getByTestId("echo-question").count()) {
      const options = page.getByTestId("echo-options").getByRole("button");
      const labels = await options.allInnerTexts();
      if (!labels.length) await page.getByTestId("echo-skip-question").click();
      else await options.nth(Math.max(0, labels.findIndex((l) => pick.test(l)))).click();
    }
    await sleep(200);
    await waitFor("the next step", () => reviewShown(page), 20_000);
  }
  await page.getByTestId("echo-review").waitFor({ timeout: 20_000 });
}

async function confirm(page) {
  await page.getByTestId("echo-save").waitFor({ timeout: 30_000 });
  await waitFor("Confirm to be ready", async () => !(await page.getByTestId("echo-save").isDisabled()), 20_000);
  await page.getByTestId("echo-save").click();
  await page.getByTestId("echo-outcome").waitFor({ timeout: 40_000 });
  return { step: await page.getByTestId("echo-outcome").getAttribute("data-step"), title: (await page.getByTestId("echo-outcome-title").innerText()).trim() };
}

async function openHistory(page) {
  await page.getByTestId("echo-history-button").click();
  await page.getByTestId("echo-history").waitFor();
  await sleep(300);
}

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
    const owner = await signUpApi("One Echo Owner", `one-owner-${RUN}@example.com`);
    await makeOwner(owner);
    await sql(`select public.platform_admin_update_settings('${owner.id}', '{"echo_audience":"everyone","echo_typed":true,"echo_execution":true}'::jsonb)`);
    const nia = await signUpApi("Nia Rao", `one-nia-${RUN}@example.com`);
    const omar = await signUpApi("Omar Sheikh", `one-omar-${RUN}@example.com`);
    const priya = await signUpApi("Priya Nair", `one-priya-${RUN}@example.com`);
    const ravi = await signUpApi("Ravi Menon", `one-ravi-${RUN}@example.com`);
    await saveCloud(omar, records("Omar", -6));
    await saveCloud(priya, records("Priya", -1));
    await saveCloud(ravi, records("Ravi", -1));

    await scenario("A · L01 a new student's first opening: what Echo is for in one sentence, ways to begin, four starting actions; a goal begun from More things Echo can do, reviewed and saved to the account by the server", async () => {
      const { ctx, page } = await newPage(browser);
      await signInUi(page, nia);
      await openEcho(page);
      check((await page.getByTestId("echo-greeting").innerText()).trim() === "What would you like to accomplish today?", `the greeting: ${await page.getByTestId("echo-greeting").innerText()}`);
      const line = await page.getByTestId("echo-greeting-line").innerText();
      check(!/yesterday|today so far|\d h of/i.test(line), `nothing claimed that isn't recorded: ${line}`);
      check((await page.locator("#echo-briefing-title").innerText()).trim() === "Ways to begin", `ways to begin: ${await page.locator("#echo-briefing-title").innerText()}`);
      // L01: what Echo is for, said once; four starting actions; one entry to the rest; nothing counted that isn't recorded.
      check(/Echo helps you record, plan and revise your preparation\./.test(await page.getByTestId("echo-purpose").innerText()), "what Echo is for, in one sentence");
      const shortcuts = await page.getByTestId("echo-shortcut").evaluateAll((els) => els.map((e) => e.getAttribute("data-shortcut")));
      check(shortcuts.join(",") === "record,plan,revise,progress", `the four starting actions: ${shortcuts}`);
      check((await page.getByTestId("continuity-important").count()) === 0, "no counts");
      check((await page.locator('[data-testid="echo-home"] :is(button, a)[data-primary="true"]').count()) <= 1, "at most one filled action");
      check((await page.evaluate(() => document.activeElement?.id)) === "echo-composer", "ready to type");
      check(!/\b(precondition|proposal|payload|fingerprint|contract|engine|stale)\b/i.test(await page.getByTestId("echo-home").innerText()), "plain words only");
      await shot(page, "one-echo-a-new-student-1440");
      // A goal, begun without a command: More things Echo can do → Reach a goal → Create a goal.
      await page.getByTestId("echo-discover-toggle").click();
      await page.locator('[data-testid="echo-discover-intention"][data-category="goal"]').click();
      await page.locator('[data-testid="echo-discover-guided"][data-kind="compose"]').click();
      await page.getByTestId("echo-home").waitFor();
      const box = page.getByTestId("echo-transcript-text");
      await waitFor("the words to finish", async () => (await box.inputValue()) === "Set a goal to ");
      // Typed straight on, as a student would: once the composer has the focus the shortcut gives it.
      await waitFor("the focus in the composer", async () => (await page.evaluate(() => document.activeElement?.id)) === "echo-composer", 5000);
      await page.keyboard.type("study 30 hours this week");
      check((await box.inputValue()) === "Set a goal to study 30 hours this week", `the words: ${await box.inputValue()}`);
      await page.getByTestId("echo-read").click();
      await settle(page);
      check((await orbState(page)) === "review", `the orb: ready for review (${await orbState(page)})`);
      const out = await confirm(page);
      check(["success", "pending"].includes(out.step), `saved (${out.step}: ${out.title})`);
      await waitFor("the goal in the server's copy", async () => ((await cloudOf(nia)).goals ?? []).some((g) => g.target === 30 && g.horizon === "Weekly"), 30_000);
      console.log(`\n  outcome "${out.title}" (${out.step}), the orb ${await orbState(page)}`);
      await shot(page, "one-echo-a-goal-saved-1440");
      await ctx.close();
    });

    await scenario("C · L11 interrupted: six days away; the welcome back leads alone, and “Help me get back on track” opens the same calm restart", async () => {
      const { ctx, page } = await newPage(browser);
      await signInUi(page, omar);
      await openEcho(page);
      const card = page.getByTestId("horizon-comeback");
      await card.waitFor({ timeout: 20_000 });
      check(!/streak|missed|behind|failed|lazy/i.test(await card.innerText()), "no blame");
      // L11: Ready to continue?, the last activity named, at most three counts, the time choices as equals; nothing competing.
      check((await card.locator("#horizon-welcome-title").innerText()).trim() === "Ready to continue?", "Ready to continue?");
      check(/^Your last recorded study activity was /.test((await page.getByTestId("horizon-comeback-last").innerText()).trim()), "the last activity, named");
      check((await card.locator('[data-testid="horizon-comeback-counts"] li').count()) <= 3, "at most three counts");
      const choices = await card.getByTestId("horizon-comeback-time").getByRole("button").allInnerTexts();
      check(["1 hour", "3 hours", "Choose my time", "Skip for now"].every((c) => choices.includes(c)), `the choices: ${choices.join(" | ")}`);
      check((await page.locator('[data-testid="echo-briefing"] [data-testid="continuity-recommendation"]').count()) === 0 && (await page.locator('[data-testid="echo-home"] :is(button, a)[data-primary="true"]').count()) === 0, "nothing competes with it");
      await type(page, "Help me get back on track");
      await page.getByTestId("horizon-comeback-panel").waitFor({ timeout: 20_000 });
      check((await stageOf(page)) === "comeback", "inside Echo");
      await shot(page, "one-echo-c-back-on-track-1440");
      await ctx.close();
    });

    await scenario("F and G in the cloud: a save corrected, then the correction and the save undone, each reviewed, saved by the server and read back; values kept, never the words", async () => {
      const { ctx, page } = await newPage(browser);
      await signInUi(page, priya);
      await openEcho(page);
      await type(page, "Today I studied Polity for 2 hours");
      await settle(page);
      check(["success", "pending"].includes((await confirm(page)).step), "the entry saved");
      await waitFor("the entry in the server's copy", async () => rowsIn(await cloudOf(priya), TODAY, "polity").join(",") === "2", 30_000);
      // F: right after the save, in its own words.
      await home(page);
      await type(page, "That was History, not Polity.");
      await page.getByTestId("echo-review").waitFor({ timeout: 30_000 });
      check(/was Modern History, not Polity & Governance/.test(await page.getByTestId("echo-review-understood").innerText()), "the correction, understood");
      await shot(page, "one-echo-f-account-review-1440");
      const fixed = await confirm(page);
      check(fixed.title === "Corrected." || fixed.step === "pending", `corrected (${fixed.step}: ${fixed.title})`);
      await waitFor("the correction in the server's copy", async () => {
        const c = await cloudOf(priya);
        return rowsIn(c, TODAY, "polity").length === 0 && rowsIn(c, TODAY, "modern-history").join(",") === "2";
      }, 30_000);
      const day = (await cloudOf(priya)).journal.find((e) => e.date === TODAY);
      check(day.blocks.filter((b) => Number(b.hours) > 0).length === 1, `one entry, moved: ${JSON.stringify(day.blocks)}`);
      // G: undo the correction, then the save.
      await home(page);
      await openHistory(page);
      await page.getByTestId("echo-history-save").first().getByTestId("echo-history-undo").click();
      await page.getByTestId("echo-review").waitFor({ timeout: 30_000 });
      await confirm(page);
      await waitFor("the correction undone in the server's copy", async () => {
        const c = await cloudOf(priya);
        return rowsIn(c, TODAY, "polity").join(",") === "2" && rowsIn(c, TODAY, "modern-history").length === 0;
      }, 30_000);
      await home(page);
      await openHistory(page);
      const cards = page.getByTestId("echo-history-save");
      check((await cards.first().innerText()).startsWith("An undo") && !(await cards.first().getByTestId("echo-history-undo").count()), "the undo isn't undone");
      await cards.nth(2).getByTestId("echo-history-undo").click();
      await page.getByTestId("echo-review").waitFor({ timeout: 30_000 });
      await confirm(page);
      await waitFor("the day as it was in the server's copy", async () => rowsIn(await cloudOf(priya), TODAY, "polity").length === 0 && rowsIn(await cloudOf(priya), TODAY, "modern-history").length === 0, 30_000);
      const receipts = (await cloudOf(priya)).profile?.echo?.receipts ?? [];
      const batches = [...new Set(receipts.map((r) => r.b).filter(Boolean))];
      check(batches.length === 4, `four saves: the entry, the correction, two undos (${batches.length})`);
      check(receipts.filter((r) => r.u).length >= 2, "each undo says which save it took back");
      check(!JSON.stringify(receipts).includes("studied") && !JSON.stringify(receipts).includes("History, not"), "no words kept");
      await shot(page, "one-echo-g-account-undone-1440");
      await ctx.close();
    });

    await scenario("J · two devices: an undo prepared on one, the same day changed on the other first: not applied over it, said so, and History offers no undo", async () => {
      const { ctx: c1, page: d1 } = await newPage(browser);
      const { ctx: c2, page: d2 } = await newPage(browser);
      await signInUi(d1, ravi);
      await signInUi(d2, ravi);
      await openEcho(d1);
      await type(d1, "Today I studied Polity for 2 hours");
      await settle(d1);
      await confirm(d1);
      await waitFor("device 1's entry in the server's copy", async () => rowsIn(await cloudOf(ravi), TODAY, "polity").join(",") === "2", 30_000);
      await home(d1);
      await openHistory(d1);
      await d1.getByTestId("echo-history-save").first().getByTestId("echo-history-undo").click();
      await d1.getByTestId("echo-review").waitFor({ timeout: 30_000 });
      await d1.getByTestId("echo-save").waitFor();
      // Device 2: thirty minutes more of the same subject, the same day, saved first.
      await openEcho(d2);
      await type(d2, "Today I studied Polity for another 30 minutes");
      await settle(d2);
      await confirm(d2);
      await waitFor("device 2's entry in the server's copy", async () => rowsIn(await cloudOf(ravi), TODAY, "polity").reduce((a, b) => a + b, 0) === 2.5, 30_000);
      // Device 1 confirms its older undo.
      current = d1;
      await d1.getByTestId("echo-save").click();
      await waitFor("device 1's answer", async () => (await d1.getByTestId("echo-outcome").count()) > 0 || (await d1.getByTestId("echo-save-refused").count()) > 0 || (await d1.getByTestId("echo-save-notice").count()) > 0, 40_000);
      await sleep(1500);
      const total = rowsIn(await cloudOf(ravi), TODAY, "polity").reduce((a, b) => a + b, 0);
      check(total === 2.5, `the other device's entry stands: ${total} h`);
      const seen = await d1.getByTestId("echo-workspace").innerText();
      check(!/^Undone\./m.test(seen), "device 1 doesn't say it was undone");
      check(/changed on another device/.test(seen) && /This changed after the undo was prepared, so it's left out: nothing is set back over the newer change\./.test(seen), `says the records moved on, and why the undo is left out: ${seen.slice(0, 900)}`);
      check(!/check it, then save/.test(seen), "never asks to save what can't be saved");
      check(!(await d1.getByTestId("echo-save").count()) || (await d1.getByTestId("echo-save").isDisabled()), "nothing left to confirm over the other device's entry");
      await shot(d1, "one-echo-j-stale-undo-1440");
      // The way back is History, never words to edit: an undo isn't something the student said.
      const back = d1.getByTestId("echo-edit-words-review").first();
      check((await back.innerText()).trim() === "Back to History", `the way back: ${await back.innerText()}`);
      await back.click();
      await d1.getByTestId("echo-history").waitFor();
      const card = d1.getByTestId("echo-history-save").last();
      check(!(await card.getByTestId("echo-history-undo").count()) && /changed since Echo saved it/.test(await card.innerText()), `no undo over the newer entry: ${await card.innerText()}`);
      await c1.close();
      await c2.close();
    });
  } finally {
    await browser.close();
    stopAll();
  }
  console.log(`\n${passed} scenarios passed.`);
}

main().catch((e) => {
  console.error("\n✗", e?.message ?? e);
  stopAll();
  process.exit(1);
});
