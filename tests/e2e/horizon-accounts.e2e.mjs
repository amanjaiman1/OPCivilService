/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY · PHASE 02 / PROJECT HORIZON — signed-in accounts
   in a real browser, against the local mock Supabase (as
   tests/e2e/continuity-accounts.e2e.mjs runs):

       npm run test:e2e:horizon-accounts                   # builds against the mock, then runs
       npm run test:e2e:horizon-accounts -- --no-build     # reuse the last mock build
       npm run test:e2e:horizon-accounts -- --screenshots  # also refresh docs/continuity/evidence

   Each account's records are saved to the cloud before it first signs
   in (save_chronicle_state, as another device would), so the dates are
   real: the last study six days ago, a revision overdue, a Roadmap
   activity past its date.

   · a real gap (H13, H14): signing in and the sleep prompt don't close
     it; Echo's home welcomes the student back with the last day and
     what it was, at most three counts, and the time choices; the other
     suggestions wait
   · a recovery plan (H22, H16): three hours chosen, the plan reviewed
     and saved to the account by the server, read back; the welcome
     stays away afterwards, on another device too
   · Skip, and study that wasn't recorded (H16, H15): Skip holds when
     Echo opens again; the missing day recorded through Echo's ordinary
     review closes the gap
   · two devices (H20): a review made on one device before the other
     saved a different date for the same activity is not applied over
     it; the plan is made again from the newer records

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
const PASSWORD = `Hzn-${Date.now()}!`;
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
      const dir = join(root, ".echo-cache", "horizon");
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
const short = (d) => {
  const x = new Date(`${d}T00:00:00Z`);
  return `${x.toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" })} ${x.getUTCDate()} ${x.toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" })}`;
};

/* ── the mock ──────────────────────────────────────────────────── */

async function signUpApi(name, email) {
  const res = await fetch(`${MOCK}/auth/v1/signup`, { method: "POST", headers: { "content-type": "application/json", apikey: ANON }, body: JSON.stringify({ email, password: PASSWORD, data: { name } }) });
  const j = await res.json();
  check(res.ok && j.access_token, `couldn't sign up ${email}: ${JSON.stringify(j)}`);
  return { name, email, id: j.user.id, token: j.access_token };
}
async function sql(query) {
  const res = await fetch(`${MOCK}/__mock/sql`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sql: query }) });
  // The body is read once: the message on failure and the rows on success come from the same text.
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
/** The account's records, saved to the cloud as another device would, before this browser ever signs in. */
async function saveCloud(who, data) {
  const res = await fetch(`${MOCK}/rest/v1/rpc/save_chronicle_state`, {
    method: "POST",
    headers: { apikey: ANON, Authorization: `Bearer ${who.token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ p_data: data, p_base_version: 0 }),
  });
  check(res.ok, `couldn't save ${who.email}'s records: ${await res.text()}`);
}
/** The cloud's copy of the account, as the server holds it. */
async function cloudOf(who) {
  // The mock's SQL endpoint answers with the rows themselves.
  const r = await sql(`select data::text as d from public.chronicle_state where user_id = '${who.id}'`);
  const rows = Array.isArray(r) ? r : (r?.rows ?? []);
  return JSON.parse(rows[0]?.d ?? "{}");
}

const topic = (id, name) => ({ id, name, status: "untouched", confidence: 0, revisionCount: 0 });
const SUBJECTS = [
  { id: "modern-history", name: "Modern History", paper: "GS1", topics: [topic("modern-history-t0", "Advent of Europeans"), topic("modern-history-t1", "Revolt of 1857"), topic("modern-history-t2", "Gandhian Era")] },
  { id: "polity", name: "Polity & Governance", paper: "GS2", topics: [topic("polity-t0", "Constitutional Framework"), topic("polity-t1", "Fundamental Rights"), topic("polity-t2", "Parliament")] },
];
const studyDay = (offset, subjectId, hours, topics = []) => ({ id: `j-${iso(offset)}`, date: iso(offset), blocks: [{ subjectId, hours, ...(topics.length ? { topics } : {}) }], totalHours: hours, mood: 3, energy: 3, motivation: 3, focus: 3 });
/** A preparation history: the last study `lastOffset` days ago, a revision overdue, a Roadmap activity two days past its date. */
function records(name, lastOffset) {
  const stamp = new Date(Date.now() - 10 * DAY).toISOString();
  return {
    profile: { name, targetExam: "UPSC CSE 2027", examDate: "2027-05-24", attemptNumber: 1, optionalSubject: "Sociology", startDate: iso(-60), dailyHourTarget: 6, timezone: "UTC", onboardedAt: stamp },
    subjects: SUBJECTS,
    journal: [studyDay(lastOffset - 3, "polity", 3), studyDay(lastOffset, "modern-history", 2.5, ["Revolt of 1857"])],
    revisions: [{ id: "rev-hzn-fr", subjectId: "polity", topicId: "polity-t1", topic: "Fundamental Rights", addedOn: iso(-20), lastRevised: iso(-9), nextDue: iso(-2), intervalDays: 7, repetitions: 1, confidence: 3 }],
    plans: [
      {
        id: "plan-hzn-week",
        level: "week",
        start: iso(-3),
        end: iso(3),
        items: [{ id: "item-hzn-survey", kind: "activity", title: "Read the Economic Survey", status: "notStarted", subjectId: "polity", targetDate: iso(-2), createdAt: stamp }],
        createdAt: stamp,
        updatedAt: stamp,
      },
    ],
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

/** Signs in through the form; the sleep prompt, when it asks, is answered (Skip for today): neither is study. */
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

/** Echo's workspace, from Short Term Goals, typed, at its home with the briefing worked out. */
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
const plan = (page) => page.getByTestId("horizon-plan");

async function giveEstimates(page) {
  for (const id of ["horizon-estimate-revision-30", "horizon-estimate-topic-60", "horizon-estimate-item-45"]) {
    if (await page.getByTestId(id).count()) {
      await page.getByTestId(id).click();
      await sleep(250);
    }
  }
}
const changeLabels = async (page) => (await page.getByTestId("horizon-changes").locator("li").allInnerTexts()).map((t) => t.trim());

/** Review and Confirm in Echo, then the outcome as saved by the server. */
async function reviewAndSave(page) {
  await page.getByTestId("horizon-review").click();
  await waitFor("Echo's review", async () => (await stageOf(page)) === "review", 30_000);
  await page.getByTestId("echo-save").waitFor({ timeout: 30_000 });
  await page.getByTestId("echo-save").click();
  await page.getByTestId("echo-outcome").waitFor({ timeout: 40_000 });
  return page.getByTestId("echo-outcome").getAttribute("data-step");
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
    await sql("insert into public.platform_settings (key, value) values ('focus_enabled', 'true'::jsonb) on conflict (key) do update set value = excluded.value");
    const owner = await signUpApi("Horizon Owner", `hzn-owner-${RUN}@example.com`);
    await makeOwner(owner);
    await sql(`select public.platform_admin_update_settings('${owner.id}', '{"echo_audience":"everyone","echo_typed":true,"echo_execution":true}'::jsonb)`);
    const asha = await signUpApi("Asha Iyer", `hzn-asha-${RUN}@example.com`);
    const ben = await signUpApi("Ben Thomas", `hzn-ben-${RUN}@example.com`);
    const dev = await signUpApi("Dev Kapoor", `hzn-dev-${RUN}@example.com`);
    await saveCloud(asha, records("Asha", -6));
    await saveCloud(ben, records("Ben", -6));
    await saveCloud(dev, records("Dev", -1));

    const { ctx: ca, page: a } = await newPage(browser);
    await signInUi(a, asha);

    await scenario("a real gap: signing in and the sleep prompt don't close it; Echo's home welcomes the student back, calmly", async () => {
      await openEcho(a);
      const card = a.getByTestId("horizon-comeback");
      await card.waitFor({ timeout: 20_000 });
      check(Number(await card.getAttribute("data-gap")) === 5, `five whole days with nothing recorded (${await card.getAttribute("data-gap")})`);
      check((await card.locator("#horizon-welcome-title").innerText()).trim() === "Ready to continue?", "Ready to continue?");
      const last = (await a.getByTestId("horizon-comeback-last").innerText()).trim();
      check(last.startsWith(`Your last recorded study activity was Modern History, on `), `the last day and what it was: ${last}`);
      check(last.endsWith("Next in Modern History: Advent of Europeans."), `the next topic, said as the next one, not one the student was on: ${last}`);
      const counts = await a.getByTestId("horizon-comeback-counts").locator("li").allInnerTexts();
      check(counts.length >= 1 && counts.length <= 3, `at most three counts: ${counts.join(" | ")}`);
      check(counts.some((c) => /1 revision overdue/.test(c)) && counts.some((c) => /1 planned activity past its date/.test(c)), `from the records: ${counts.join(" | ")}`);
      const choices = await card.getByTestId("horizon-comeback-time").getByRole("button").allInnerTexts();
      for (const c of ["1 hour", "3 hours", "Choose my time", "Skip for now"]) check(choices.includes(c), `${c} in ${choices.join(" | ")}`);
      check(/How much time do you have today\?/.test(await card.innerText()), "asks for today's time");
      check(!/streak|missed|behind|failed|lazy|warning/i.test(await card.innerText()), "no blame, no alarm");
      // The welcome leads; the most pressing recommendation stays under it, and the rest wait.
      check(!(await a.getByTestId("echo-briefing-others").count()) && !(await a.getByTestId("continuity-important").count()), "the other suggestions and the counts of what remains wait");
      // LUCID: the welcome back is the one thing to do; nothing competes with it.
      check((await a.locator('[data-testid="echo-briefing"] [data-testid="continuity-recommendation"]').count()) === 0, "no recommendation beside it");
      check((await a.locator('[data-testid="echo-home"] :is(button, a)[data-primary="true"]').count()) === 0, "no filled action competing with the time choices");
      await shot(a, "horizon-account-comeback-1440");
      await a.setViewportSize({ width: 390, height: 844 });
      await shot(a, "horizon-account-comeback-390");
      await a.setViewportSize({ width: 1440, height: 900 });
    });

    await scenario("a recovery plan: three hours, reviewed, saved to the account by the server, read back; the welcome stays away after, on another device too", async () => {
      await a.getByTestId("horizon-comeback-time-180").click();
      await plan(a).waitFor();
      check((await plan(a).getAttribute("data-purpose")) === "recovery", "the recovery plan");
      await giveEstimates(a);
      await waitFor("the plan", async () => (await plan(a).getAttribute("data-phase")) === "ready");
      const labels = await changeLabels(a);
      check(labels.includes(`Move “Read the Economic Survey” from ${short(iso(-2))} to ${short(TODAY)}`), `the overdue activity, moved only as a change to approve: ${labels.join(" | ")}`);
      check(!labels.some((l) => /Fundamental Rights/.test(l)), "an overdue revision done today needs no change");
      await shot(a, "horizon-account-recovery-plan-1440", a.getByTestId("horizon-proposal"));
      const step = await reviewAndSave(a);
      check(["success", "pending"].includes(step ?? ""), `saved (${step})`);
      const outcome = a.getByTestId("horizon-plan-outcome");
      await outcome.waitFor({ timeout: 20_000 });
      await waitFor("each change read back from the records", async () => (await outcome.getAttribute("data-verified")) === (await outcome.getAttribute("data-total")), 30_000);
      await shot(a, "horizon-account-recovery-saved-1440");
      await waitFor("the server's copy", async () => {
        const cloud = await cloudOf(asha);
        const item = cloud.plans?.find((p) => p.id === "plan-hzn-week")?.items?.find((i) => i.id === "item-hzn-survey");
        return item?.targetDate === TODAY;
      }, 30_000).catch(async (e) => {
        throw new Error(`${e.message}: ${JSON.stringify((await cloudOf(asha)).plans ?? null).slice(0, 1500)}`);
      });
      check(!(await cloudOf(asha)).journal.some((e) => e.date === TODAY), "nothing recorded as studied today");
      await a.getByTestId("echo-done").click();
      await a.getByTestId("echo-workspace").waitFor({ state: "detached" });
      await openEcho(a);
      check(!(await a.getByTestId("horizon-comeback").count()), "the welcome back is settled");
      await closeEcho(a);
      // The decision is the Study Coach's, in the account: it reaches the cloud like any record.
      await waitFor("the decision in the server's copy", async () => ((await cloudOf(asha)).coach?.decisions ?? []).some((d) => d.recId === "echo:comeback" && d.status === "applied"), 30_000);
      const { ctx: cb, page: b } = await newPage(browser);
      await signInUi(b, asha);
      await openEcho(b);
      check(!(await b.getByTestId("horizon-comeback").count()), "settled on another device too");
      await cb.close();
      current = a;
    });
    await ca.close();

    await scenario("Skip holds when Echo opens again; the missing day, recorded through Echo's ordinary review, closes the gap", async () => {
      const { ctx: cc, page: c } = await newPage(browser);
      await signInUi(c, ben);
      await openEcho(c);
      await c.getByTestId("horizon-comeback").waitFor({ timeout: 20_000 });
      await c.getByTestId("horizon-comeback-time-skip").click();
      await c.getByTestId("horizon-comeback").waitFor({ state: "detached" });
      await closeEcho(c);
      await openEcho(c);
      check(!(await c.getByTestId("horizon-comeback").count()), "still away");
      await c.getByTestId("echo-transcript-text").fill("I studied yesterday but didn't record it");
      await c.getByTestId("echo-read").click();
      await c.getByTestId("horizon-unrecorded").waitFor();
      await shot(c, "horizon-account-unrecorded-1440");
      await c.getByTestId("horizon-record-missing").click();
      const box = c.getByTestId("echo-transcript-text");
      await box.waitFor();
      check((await box.inputValue()) === "Yesterday I studied ", `the start of the sentence: "${await box.inputValue()}"`);
      await box.fill("Yesterday I studied Modern History for 2 hours");
      await c.getByTestId("echo-read").click();
      await waitFor("Echo's review", async () => (await stageOf(c)) === "review", 30_000);
      await c.getByTestId("echo-save").waitFor({ timeout: 30_000 });
      await c.getByTestId("echo-save").click();
      await c.getByTestId("echo-outcome").waitFor({ timeout: 40_000 });
      await waitFor("the day in the server's copy", async () => (await cloudOf(ben)).journal?.some((e) => e.date === iso(-1) && e.totalHours >= 2), 30_000);
      await c.getByTestId("echo-done").click();
      await c.getByTestId("echo-workspace").waitFor({ state: "detached" });
      await openEcho(c);
      check(!(await c.getByTestId("horizon-comeback").count()), "no welcome back: the gap is closed");
      const last = c.getByTestId("continuity-last");
      check((await last.getAttribute("data-relation")) === "yesterday", `the last day is yesterday now (${await last.getAttribute("data-relation")})`);
      await cc.close();
    });

    await scenario("two devices: a review made before the other device saved a different date isn't applied over it; the plan is made again", async () => {
      const { ctx: c1, page: d1 } = await newPage(browser);
      const { ctx: c2, page: d2 } = await newPage(browser);
      await signInUi(d1, dev);
      await signInUi(d2, dev);
      // Device 1: today's plan moves the overdue activity to today, and its review is open.
      await openEcho(d1);
      check(!(await d1.getByTestId("horizon-comeback").count()), "studied yesterday: no gap");
      await d1.getByTestId("echo-transcript-text").fill("I have two hours available today");
      await d1.getByTestId("echo-read").click();
      await plan(d1).waitFor();
      await giveEstimates(d1);
      await waitFor("the plan", async () => (await plan(d1).getAttribute("data-phase")) === "ready");
      const before = await plan(d1).getAttribute("data-versions");
      check((await changeLabels(d1)).includes(`Move “Read the Economic Survey” from ${short(iso(-2))} to ${short(TODAY)}`), `device 1's change: ${(await changeLabels(d1)).join(" | ")}`);
      await d1.getByTestId("horizon-review").click();
      await waitFor("device 1's review", async () => (await stageOf(d1)) === "review", 30_000);
      await d1.getByTestId("echo-save").waitFor({ timeout: 30_000 });
      // Device 2: tomorrow kept for revision, which moves the same activity to tomorrow, saved first.
      await openEcho(d2);
      await d2.getByTestId("echo-transcript-text").fill("I have an important revision tomorrow");
      await d2.getByTestId("echo-read").click();
      await plan(d2).waitFor();
      await d2.getByTestId("horizon-time-120").click();
      await giveEstimates(d2);
      await waitFor("device 2's plan", async () => (await plan(d2).getAttribute("data-phase")) === "ready");
      check((await changeLabels(d2)).includes(`Move “Read the Economic Survey” from ${short(iso(-2))} to ${short(iso(1))}`), `device 2's change: ${(await changeLabels(d2)).join(" | ")}`);
      const step2 = await reviewAndSave(d2);
      check(["success", "pending"].includes(step2 ?? ""), `device 2 saved (${step2})`);
      await waitFor("device 2's date in the server's copy", async () => (await cloudOf(dev)).plans?.find((p) => p.id === "plan-hzn-week")?.items?.find((i) => i.id === "item-hzn-survey")?.targetDate === iso(1), 30_000);
      // Device 1 confirms its older review.
      current = d1;
      await d1.getByTestId("echo-save").click();
      await waitFor("device 1's answer", async () => (await d1.getByTestId("echo-outcome").count()) > 0 || ((await stageOf(d1)) === "review" && (await d1.getByTestId("echo-save-refused").count()) + (await d1.getByTestId("echo-save-notice").count()) > 0) || (await stageOf(d1)) === "review", 40_000);
      await sleep(1500);
      const item = (await cloudOf(dev)).plans?.find((p) => p.id === "plan-hzn-week")?.items?.find((i) => i.id === "item-hzn-survey");
      check(item?.targetDate === iso(1), `the other device's date stands: ${item?.targetDate}`);
      const seen = await d1.getByTestId("echo-workspace").innerText();
      check(!/Your plan is saved\./.test(seen), "device 1 doesn't say its change was saved");
      check(/changed on another device/.test(seen) && /This part of your plan changed since you opened it, so it's left out/.test(seen), "says the records moved on and leaves the change out");
      check(!(await d1.getByTestId("echo-save").count()) || (await d1.getByTestId("echo-save").isDisabled()), "nothing left to save over the other device's change");
      await shot(d1, "horizon-account-stale-review-1440");
      // "Back to the plan": the plan made again from the newer records. The activity is tomorrow's now, so today's plan leaves it there.
      await d1.getByTestId("echo-edit-words-review").first().click();
      await plan(d1).waitFor();
      if ((await plan(d1).getAttribute("data-phase")) !== "ready") {
        if (await d1.getByTestId("horizon-time-120").count()) await d1.getByTestId("horizon-time-120").click();
        await giveEstimates(d1);
      }
      await waitFor("the plan made again", async () => (await plan(d1).getAttribute("data-phase")) === "ready" && (await plan(d1).getAttribute("data-versions")) !== before && (await changeLabels(d1)).every((l) => !/Read the Economic Survey/.test(l)), 30_000);
      await shot(d1, "horizon-account-plan-made-again-1440", d1.getByTestId("horizon-proposal"));
      await c1.close();
      await c2.close();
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
