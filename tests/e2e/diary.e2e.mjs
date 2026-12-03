#!/usr/bin/env node
/**
 * The Personal Diary (Project SOLACE) in a real browser, against the local
 * mock Supabase, signed in as throwaway synthetic accounts: the library, the
 * reading view and the writing view; autosave 1.2 s after the last change and
 * Finish, with every outcome Finish can have (saved, unchanged, blank, title
 * only, a file only, cleared, a tag still being typed, double presses, an
 * upload still running, offline, a browser that refuses to store, an entry
 * deleted in another tab); leaving the page, switching entries, the browser's
 * back button, distraction-free writing, reading without changing anything,
 * pinning, search and filters, the timeline and calendar, export, delete,
 * an account switched during an upload, and where the words go (only this
 * account's own sync and storage).
 *
 *     npx playwright install chromium        # once
 *     npm run test:e2e:diary                  # builds against the mock, then runs
 *     npm run test:e2e:diary -- --no-build    # reuse the last build
 *
 * Every account here is local and thrown away at the end.
 */
import { spawn, execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const APP = "http://localhost:3100";
const MOCK = "http://localhost:54321";
const PASSWORD = `Diary-${Date.now()}!`;
const RUN = Date.now().toString(36);

const mockEnv = Object.fromEntries(
  execFileSync("node", ["scripts/mock-supabase.mjs", "--print-env"], { cwd: root, encoding: "utf8" })
    .trim()
    .split("\n")
    .map((line) => line.split(/=(.*)/s).slice(0, 2)),
);
const env = { ...process.env, ...mockEnv, NEXT_TELEMETRY_DISABLED: "1", MOCK_APP_URL: APP };
const ANON = mockEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/* ── processes and checks ──────────────────────────────────────── */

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
async function waitFor(what, test, timeout = 15_000) {
  const until = Date.now() + timeout;
  for (;;) {
    const value = await test();
    if (value) return value;
    if (Date.now() > until) throw new Error(`timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 100));
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ── accounts ──────────────────────────────────────────────────── */

async function signUpApi(name, email) {
  const res = await fetch(`${MOCK}/auth/v1/signup`, {
    method: "POST",
    headers: { "content-type": "application/json", apikey: ANON },
    body: JSON.stringify({ email, password: PASSWORD, data: { name } }),
  });
  const j = await res.json();
  check(res.ok && j.access_token, `couldn't sign up ${email}: ${JSON.stringify(j)}`);
  return { name, email, id: j.user.id };
}

async function signInUi(page, who, next = "/diary") {
  await page.goto(`${APP}/login?next=${encodeURIComponent(next)}`);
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

/**
 * A context with the walkthroughs off, every request recorded (to see where diary
 * words go), a switch to make this browser refuse to store the account's data
 * (window.__failStore), and one to slow file uploads down (ctx.slowUploads).
 */
async function newContext(browser, opts = {}) {
  const ctx = await browser.newContext({ acceptDownloads: true, ...opts });
  const requests = [];
  ctx.on("request", (r) => requests.push({ url: r.url(), method: r.method(), body: r.postData() ?? "" }));
  ctx.slowUploads = 0;
  await ctx.route("**/storage/v1/object/**", async (route) => {
    if (ctx.slowUploads && route.request().method() !== "GET") await sleep(ctx.slowUploads);
    await route.continue().catch(() => undefined);
  });
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem("doordie:walkthrough:auto", "off");
    } catch {}
    const real = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (window.__failStore && String(k).startsWith("upsc-chronicle-store:")) throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
      return real.call(this, k, v);
    };
  });
  return { ctx, requests };
}

/* ── the diary ─────────────────────────────────────────────────── */

const writing = (p) => p.getByTestId("diary-writing");
const library = (p) => p.getByTestId("diary-library");
const body = (p) => p.getByTestId("diary-body");
const saveText = (p) => p.getByTestId("diary-save-text").innerText();
const cards = (p) => p.getByTestId("diary-entry");

/** The account's entries as this browser stores them (the app's own key), or null. */
const stored = (p) =>
  p.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => k.startsWith("upsc-chronicle-store:"));
    if (!key) return null;
    return JSON.parse(localStorage.getItem(key)).state.reflections;
  });
const storedWith = async (p, text) => ((await stored(p)) ?? []).filter((r) => (r.content ?? "").includes(text) || (r.title ?? "").includes(text));

async function openDiary(p) {
  await p.goto(`${APP}/diary`);
  await p.getByRole("heading", { name: "Personal Diary", exact: true }).waitFor({ timeout: 20_000 });
}

async function newEntry(p) {
  const first = p.getByTestId("diary-write-first");
  if (await first.count()) await first.click();
  else await p.getByTestId("diary-write-new").click();
  await writing(p).waitFor();
}

async function finish(p) {
  await p.getByTestId("diary-finish").click();
  await library(p).waitFor();
}

/** Opens an entry's reading view from the library by its card's title. */
async function openCard(p, text) {
  await cards(p).filter({ hasText: text }).first().click();
  await p.getByTestId("diary-reading").waitFor();
}

/* ── the scenarios ─────────────────────────────────────────────── */

async function scenarios(browser, { meera, ravi }) {
  const { ctx, requests } = await newContext(browser, { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await signInUi(page, meera);
  await openDiary(page);

  await scenario("an empty diary welcomes you with one thing to do, and no empty editor beside it", async () => {
    await page.getByTestId("diary-empty").waitFor();
    check((await page.getByTestId("diary-empty").innerText()).includes("Every story starts somewhere."), "the empty diary's words");
    check((await page.getByTestId("diary-write-first").innerText()).includes("Write your first entry"), "the first entry's button");
    check(!(await writing(page).count()), "an editor is open beside the empty library");
    check((await page.locator("main h1").first().innerText()) === "Personal Diary", "the page's heading");
    check((await page.getByText("A little space for yourself.").count()) === 1, "the statement");
  });

  const first = "First page. Nervous about the prelims, but writing it down helps.";
  await scenario("Write opens a page dated today, ready to type; it saves itself 1.2 s after the pause", async () => {
    await newEntry(page);
    const today = await page.evaluate(() => {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    });
    check((await page.getByTestId("diary-date-input").inputValue()) === today, "the new entry isn't dated today");
    await waitFor("the words to have the cursor", () => body(page).evaluate((el) => document.activeElement === el), 3000);
    check((await saveText(page)) === "Saves automatically", `before typing it says "${await saveText(page)}"`);
    await page.keyboard.type(first, { delay: 5 });
    const typedAt = Date.now();
    check((await saveText(page)) === "Saving…", `while waiting it says "${await saveText(page)}"`);
    await sleep(Math.max(0, 600 - (Date.now() - typedAt)));
    check(!(await storedWith(page, first)).length, "it saved before the 1.2 s pause");
    await waitFor("the autosave", async () => (await storedWith(page, first)).length === 1, 4000);
    check(Date.now() - typedAt >= 1150, `it saved after ${Date.now() - typedAt} ms`);
    await waitFor("a settled status", async () => ["Waiting to sync", "Synced"].includes(await saveText(page)), 5000);
    // In the cloud once the account's sync has run after the save.
    await waitFor("Synced", async () => (await saveText(page)) === "Synced", 20_000);
  });

  await scenario("Finish returns to the library, every entry shown, the one just written marked for a moment", async () => {
    await finish(page);
    check(new URL(page.url()).pathname === "/diary" && !new URL(page.url()).search, `the address after Finish: ${page.url()}`);
    const card = cards(page).filter({ hasText: "First page" });
    await card.waitFor();
    check((await card.getAttribute("data-highlight")) === "true", "the finished entry isn't marked");
    await page.getByTestId("diary-saved-mark").waitFor();
    await waitFor("the mark to fade", async () => (await card.getAttribute("data-highlight")) === null, 5000);
    check((await storedWith(page, first)).length === 1, "Finish made a second record");
  });

  await scenario("Finish straight after typing saves at once, without waiting for the autosave", async () => {
    await newEntry(page);
    const words = "Typed and finished at once.";
    await body(page).fill(words);
    const t0 = Date.now();
    await finish(page);
    check(Date.now() - t0 < 1200, `Finish took ${Date.now() - t0} ms`);
    check((await storedWith(page, words)).length === 1, "Finish didn't save the words it was given");
  });

  await scenario("pressing Finish again and again keeps one entry", async () => {
    await newEntry(page);
    const words = "Double, triple, quadruple press.";
    await body(page).fill(words);
    await page.getByTestId("diary-finish").click({ clickCount: 3, delay: 0 }).catch(() => undefined);
    await page.getByTestId("diary-finish").click().catch(() => undefined);
    await library(page).waitFor();
    await sleep(1500);
    check((await storedWith(page, words)).length === 1, `${(await storedWith(page, words)).length} records for one entry`);
  });

  await scenario("Finish on a blank new page keeps nothing, and says so", async () => {
    const before = (await stored(page)).length;
    await newEntry(page);
    await finish(page);
    await page.getByTestId("diary-library-notice").waitFor();
    check((await page.getByTestId("diary-library-notice").innerText()).includes("Nothing was written"), "no word on the blank page");
    check((await stored(page)).length === before, "a blank entry was kept");
    // A prompt alone isn't an entry either.
    await page.getByTestId("diary-write-prompt").click();
    await page.getByTestId("diary-prompt").waitFor();
    await finish(page);
    check((await stored(page)).length === before, "an entry with only a prompt was kept");
  });

  await scenario("a title alone is an entry, named by its title", async () => {
    await newEntry(page);
    await page.getByTestId("diary-title").fill("Mock day, in one line");
    await finish(page);
    const [r] = await storedWith(page, "Mock day, in one line");
    check(r && r.title === "Mock day, in one line" && r.content === "", `title only: ${JSON.stringify(r)}`);
    await cards(page).filter({ hasText: "Mock day, in one line" }).waitFor();
  });

  await scenario("a tag still being typed is added at Finish, as Enter would add it", async () => {
    await newEntry(page);
    await body(page).fill("A day with a tag I forgot to press Enter for.");
    await page.getByTestId("diary-extra-tags").click();
    await page.getByTestId("diary-tag-input").fill("Exam Stress");
    await finish(page);
    const [r] = await storedWith(page, "forgot to press Enter");
    check(r && JSON.stringify(r.tags) === JSON.stringify(["exam stress"]), `tags: ${JSON.stringify(r?.tags)}`);
  });

  await scenario("reading an entry changes nothing: no save, no timestamp", async () => {
    const before = JSON.stringify(await stored(page));
    await openCard(page, "First page");
    check((await page.getByTestId("diary-reading").innerText()).includes(first), "the words aren't on the page");
    check((await page.getByTestId("diary-edit").innerText()).includes("Edit entry"), "no Edit entry");
    await sleep(1800);
    check(JSON.stringify(await stored(page)) === before, "opening an entry changed what's stored");
    await page.getByTestId("diary-reading-back").click();
    await library(page).waitFor();
    check(JSON.stringify(await stored(page)) === before, "going back changed what's stored");
  });

  await scenario("Edit, then Finish with nothing changed: the entry stays exactly as it was", async () => {
    const [was] = await storedWith(page, first);
    await openCard(page, "First page");
    await page.getByTestId("diary-edit").click();
    await writing(page).waitFor();
    await finish(page);
    const [now] = await storedWith(page, first);
    check(now.updatedAt === was.updatedAt, "an unchanged entry was saved again");
    check((await cards(page).filter({ hasText: "First page" }).getAttribute("data-highlight")) === "true", "it isn't marked after Finish");
  });

  await scenario("editing an existing entry and Finish saves the change in place, under the same id", async () => {
    const [was] = await storedWith(page, first);
    await openCard(page, "First page");
    await page.getByTestId("diary-edit").click();
    await body(page).click();
    await page.keyboard.press("End");
    await page.keyboard.type(" Revised Polity after.");
    await finish(page);
    const [now] = await storedWith(page, "Revised Polity after.");
    check(now && now.id === was.id && now.createdAt === was.createdAt && now.updatedAt > was.updatedAt, `the edit: ${JSON.stringify({ was, now })}`);
  });

  await scenario("clearing an entry's words saves it cleared: the old words never come back", async () => {
    await newEntry(page);
    await body(page).fill("Words I'll take back later.");
    await finish(page);
    const [r] = await storedWith(page, "take back later");
    // A later sitting: open it, clear it, Finish.
    await openCard(page, "take back later");
    await page.getByTestId("diary-edit").click();
    await body(page).fill("");
    await finish(page);
    const kept = (await stored(page)).find((x) => x.id === r.id);
    check(kept && kept.content === "", `after clearing: ${JSON.stringify(kept)}`);
    await page.reload();
    await page.getByRole("heading", { name: "Personal Diary", exact: true }).waitFor();
    const again = (await stored(page)).find((x) => x.id === r.id);
    check(again && again.content === "", "the cleared words came back after a reload");
    check(!(await page.getByText("Words I'll take back later.").count()), "the cleared words are still on screen");
  });

  await scenario("a new entry written, saved, then emptied in the same sitting is let go at Finish", async () => {
    const before = (await stored(page)).length;
    await newEntry(page);
    await body(page).fill("Second thoughts.");
    await waitFor("the autosave", async () => (await storedWith(page, "Second thoughts.")).length === 1, 4000);
    await body(page).fill("");
    await finish(page);
    check((await stored(page)).length === before, "an emptied new entry stayed behind");
  });

  await scenario("leaving the page before the autosave still saves the words", async () => {
    await newEntry(page);
    await body(page).fill("Written, then straight off to the journal.");
    await page.evaluate(() => (window.__sameDocument = true));
    await page.getByRole("link", { name: "Daily Journal", exact: true }).first().click();
    await page.getByRole("heading", { name: "Daily Journal", exact: true }).waitFor();
    check(await page.evaluate(() => window.__sameDocument === true), "the page reloaded");
    check((await storedWith(page, "straight off to the journal")).length === 1, "leaving lost the words");
    await openDiary(page);
  });

  await scenario("Back from one entry and into another: the first is saved, the second opens as it was", async () => {
    await openCard(page, "First page");
    await page.getByTestId("diary-edit").click();
    await body(page).click();
    await page.keyboard.press("End");
    await page.keyboard.type(" Then a walk.");
    await page.getByTestId("diary-back").click();
    await library(page).waitFor();
    check((await storedWith(page, "Then a walk.")).length === 1, "Back didn't save");
    await openCard(page, "Mock day, in one line");
    check((await page.getByTestId("diary-reading-title").innerText()) === "Mock day, in one line", "the second entry");
    await page.getByTestId("diary-reading-back").click();
    await library(page).waitFor();
  });

  await scenario("the browser's back button goes back to the library, within the page", async () => {
    await page.evaluate(() => (window.__sameDocument = true));
    await openCard(page, "First page");
    check(new URL(page.url()).searchParams.has("entry"), `reading address: ${page.url()}`);
    await page.goBack();
    await library(page).waitFor();
    check(await page.evaluate(() => window.__sameDocument === true), "Back reloaded the page");
    await openCard(page, "First page");
    await page.getByTestId("diary-edit").click();
    await writing(page).waitFor();
    await page.goBack();
    await page.getByTestId("diary-reading").waitFor();
    await page.goBack();
    await library(page).waitFor();
    check(new URL(page.url()).pathname === "/diary", `left the diary: ${page.url()}`);
  });

  await scenario("distraction-free writing keeps the same page: the words, the cursor and the pending save carry on; Escape leaves it", async () => {
    await newEntry(page);
    await body(page).fill("Quiet now. Only the words.");
    await body(page).evaluate((el) => {
      el.__same = true;
      el.focus();
      el.setSelectionRange(5, 5);
    });
    await page.getByTestId("diary-focus-toggle").click();
    await waitFor("the quiet page", async () => (await writing(page).getAttribute("data-focus")) === "true");
    check(!(await page.getByRole("toolbar", { name: "Formatting" }).isVisible()), "the toolbar is still showing");
    check(await page.getByTestId("diary-finish").isVisible(), "Finish is hidden");
    check(await body(page).evaluate((el) => el.__same === true), "the editor was remounted");
    check((await body(page).evaluate((el) => [el.selectionStart, el.selectionEnd]).then((s) => s.join())) === "5,5", "the cursor moved");
    await page.keyboard.type("ly");
    await page.keyboard.press("Escape");
    await waitFor("back to the full page", async () => (await writing(page).getAttribute("data-focus")) === null);
    check((await body(page).inputValue()) === "Quietly now. Only the words.", `the words: ${await body(page).inputValue()}`);
    await waitFor("the save, through it all", async () => (await storedWith(page, "Quietly now.")).length === 1, 4000);
    await finish(page);
  });

  await scenario("pinned entries come first; Important from the reading view; search and filters combine and clear", async () => {
    await openCard(page, "Mock day, in one line");
    await page.getByTestId("diary-more").click();
    await page.getByRole("button", { name: "Pin to the top" }).click();
    await page.getByTestId("diary-more").click();
    await page.getByRole("button", { name: "Mark as important" }).click();
    await page.getByTestId("diary-reading-back").click();
    await library(page).waitFor();
    check((await cards(page).first().innerText()).includes("Mock day, in one line"), "the pinned entry isn't first");
    await page.getByTestId("diary-filters-toggle").click();
    await page.getByTestId("diary-filters").getByRole("button", { name: "Important", exact: true }).click();
    check((await cards(page).count()) === 1, `${await cards(page).count()} shown for Important`);
    await page.getByTestId("diary-search").fill("prelims");
    check((await cards(page).count()) === 0, "search and Important didn't combine");
    await page.getByText("No entries match.").waitFor();
    await page.getByTestId("diary-clear-filters").click();
    check((await cards(page).count()) === (await stored(page)).length, "Clear filters didn't show everything");
    await page.getByTestId("diary-search").fill("exam stress");
    check((await cards(page).count()) === 1, "search doesn't reach tags");
    await page.getByTestId("diary-search").fill("");
  });

  await scenario("the timeline and the calendar are other ways to look; a day in the calendar shows its entries and can be written for", async () => {
    await page.getByRole("radio", { name: "Timeline" }).or(page.getByRole("button", { name: "Timeline", exact: true })).first().click();
    await waitFor("the timeline", async () => (await page.locator("ol li [data-testid=diary-entry]").count()) > 0);
    await page.getByRole("radio", { name: "Calendar" }).or(page.getByRole("button", { name: "Calendar", exact: true })).first().click();
    await page.getByTestId("diary-calendar").waitFor();
    const day = page.getByTestId("diary-calendar").getByRole("button", { name: /: [1-9]\d* entr/ }).first();
    await day.click();
    check((await cards(page).count()) >= 1, "the picked day shows nothing");
    await page.getByRole("button", { name: "Write for this day" }).click();
    await writing(page).waitFor();
    await page.getByTestId("diary-back").click();
    await library(page).waitFor();
    await page.getByRole("radio", { name: "List" }).or(page.getByRole("button", { name: "List", exact: true })).first().click();
    await page.getByTestId("diary-clear-filters").click().catch(() => undefined);
  });

  await scenario("Finish brings the entry into view even when a filter or the calendar would hide it", async () => {
    await page.getByTestId("diary-filters-toggle").click().catch(() => undefined);
    await page.getByTestId("diary-filters").getByRole("button", { name: "Pinned", exact: true }).click();
    await newEntry(page);
    await body(page).fill("Not pinned, written while the Pinned filter was on.");
    await finish(page);
    const card = cards(page).filter({ hasText: "Not pinned, written while" });
    await card.waitFor();
    check((await card.getAttribute("data-highlight")) === "true", "it isn't marked");
    check(!(await page.getByTestId("diary-clear-filters").count()), "the filter that hid it is still on");
  });

  await scenario("export asks first, says what the file holds, and downloads every entry or only those shown", async () => {
    await page.getByTestId("diary-library-more").click();
    await page.getByTestId("diary-export-all").click();
    const dialog = page.getByRole("alertdialog").or(page.getByRole("dialog")).filter({ hasText: "Download your whole diary?" });
    await dialog.waitFor();
    check((await dialog.innerText()).includes("isn't protected"), "no warning that the file isn't protected");
    const [download] = await Promise.all([page.waitForEvent("download"), dialog.getByRole("button", { name: "Download" }).click()]);
    const text = readFileSync(await download.path(), "utf8");
    check(/^diary-\d{4}-\d{2}-\d{2}\.md$/.test(download.suggestedFilename()), `file name ${download.suggestedFilename()}`);
    check(text.includes("Revised Polity after.") && text.includes("# Mock day, in one line"), "the export misses entries");
    // Only the shown: a search, then Export the 1 shown.
    await page.getByTestId("diary-search").fill("Mock day");
    await page.getByTestId("diary-library-more").click();
    await page.getByTestId("diary-export-shown").click();
    const shown = page.getByRole("alertdialog").or(page.getByRole("dialog")).filter({ hasText: "Download this diary entry?" });
    await shown.waitFor();
    await shown.getByRole("button", { name: "Cancel" }).click();
    await page.getByTestId("diary-search").fill("");
  });

  await scenario("a browser that won't store the entry says Couldn't save, keeps the words, and Try again saves them", async () => {
    await newEntry(page);
    await page.evaluate(() => (window.__failStore = true));
    await body(page).fill("Words this browser refuses to keep, for now.");
    await waitFor("Couldn't save", async () => (await saveText(page)).startsWith("Couldn't save"), 5000);
    await page.getByTestId("diary-save-failed").waitFor();
    await page.getByTestId("diary-finish").click();
    await sleep(500);
    check(await writing(page).isVisible(), "Finish left with the words unsaved");
    check((await body(page).inputValue()).includes("refuses to keep"), "the words are gone");
    check(!(await storedWith(page, "refuses to keep")).length, "a refused write was stored");
    await page.evaluate(() => (window.__failStore = false));
    await page.getByTestId("diary-retry").click();
    await waitFor("saved after Try again", async () => (await storedWith(page, "refuses to keep")).length === 1, 4000);
    await finish(page);
  });

  await scenario("offline, it saves on this device and Finish still finishes; back online, it syncs", async () => {
    await ctx.setOffline(true);
    await newEntry(page);
    await body(page).fill("Written on the train, with no signal.");
    await waitFor("saved here", async () => (await storedWith(page, "no signal")).length === 1, 4000);
    await waitFor("on this device", async () => (await saveText(page)) === "Saved on this device", 10_000);
    const t0 = Date.now();
    await finish(page);
    check(Date.now() - t0 < 2000, `Finish waited ${Date.now() - t0} ms for the network`);
    await ctx.setOffline(false);
    await openCard(page, "no signal");
    await page.getByTestId("diary-edit").click();
    await waitFor("Synced, once back online", async () => (await saveText(page)) === "Synced", 60_000);
    await finish(page);
  });

  await scenario("an entry deleted in another tab isn't written back; its words can be kept as a new entry", async () => {
    await newEntry(page);
    await body(page).fill("Two tabs, one entry.");
    await finish(page);
    const [r] = await storedWith(page, "Two tabs, one entry.");
    await openCard(page, "Two tabs");
    await page.getByTestId("diary-edit").click();
    const other = await ctx.newPage();
    await openDiary(other);
    await openCard(other, "Two tabs");
    await other.getByTestId("diary-more").click();
    await other.getByRole("button", { name: "Delete entry" }).click();
    await other.getByRole("button", { name: "Delete entry" }).last().click();
    await other.getByTestId("diary-library").waitFor();
    await waitFor("this tab to see it gone", async () => !(await stored(page)).some((x) => x.id === r.id), 10_000);
    await body(page).click();
    await page.keyboard.press("End");
    await page.keyboard.type(" Still writing.");
    await page.getByTestId("diary-deleted-elsewhere").waitFor({ timeout: 5000 });
    check(!(await stored(page)).some((x) => x.id === r.id), "the deleted entry was written back");
    await page.getByRole("button", { name: "Save as a new entry" }).click();
    await waitFor("kept as new", async () => (await storedWith(page, "Still writing.")).length === 1, 4000);
    check((await storedWith(page, "Still writing."))[0].id !== r.id, "it took the deleted entry's id");
    await finish(page);
    await other.close();
  });

  await scenario("delete asks first, from the reading view, and the entry is gone", async () => {
    await openCard(page, "Two tabs, one entry. Still writing.");
    await page.getByTestId("diary-more").click();
    await page.getByRole("button", { name: "Delete entry" }).click();
    const dialog = page.getByRole("alertdialog").or(page.getByRole("dialog")).filter({ hasText: "Delete “" });
    await dialog.waitFor();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    check(await page.getByTestId("diary-reading").isVisible(), "Cancel deleted it");
    await page.getByTestId("diary-more").click();
    await page.getByRole("button", { name: "Delete entry" }).click();
    await dialog.getByRole("button", { name: "Delete entry" }).click();
    await library(page).waitFor();
    check(!(await storedWith(page, "Still writing.")).length, "it wasn't deleted");
  });

  await scenario("a file attached just before Finish: Finish waits for the upload, then saves it with the entry", async () => {
    await newEntry(page);
    await body(page).fill("With the plan attached.");
    ctx.slowUploads = 2500;
    await page.getByTestId("diary-extra-files").click();
    await page.getByTestId("attachment-input").setInputFiles([{ name: "plan.txt", mimeType: "text/plain", buffer: Buffer.from(`Polity: chapters 4 to 6 ${RUN}\n`) }]);
    await waitFor("the upload to start", async () => (await saveText(page)) === "Attaching a file…", 8000);
    await page.getByTestId("diary-finish").click();
    await page.getByTestId("diary-notice").waitFor();
    check((await page.getByTestId("diary-notice").innerText()).includes("still uploading"), "the wait isn't explained");
    check(!(await storedWith(page, "With the plan attached.")).some((x) => x.fileIds?.length), "an unfinished file was saved");
    await library(page).waitFor({ timeout: 20_000 });
    ctx.slowUploads = 0;
    const [r] = await storedWith(page, "With the plan attached.");
    check(r?.fileIds?.length === 1, `the file wasn't saved with it: ${JSON.stringify(r)}`);
    const card = cards(page).filter({ hasText: "With the plan attached." });
    check((await card.getByLabel(/attachment/).count()) === 1, "the card doesn't show the attachment");
  });

  await scenario("the same file again isn't stored twice; a file alone makes an entry", async () => {
    await newEntry(page);
    await page.getByTestId("diary-extra-files").click();
    await page.getByTestId("attachment-input").setInputFiles([{ name: "plan-copy.txt", mimeType: "text/plain", buffer: Buffer.from(`Polity: chapters 4 to 6 ${RUN}\n`) }]);
    await page.getByRole("button", { name: /^Preview plan/ }).first().waitFor({ timeout: 20_000 });
    await finish(page);
    const list = await stored(page);
    const withFiles = list.filter((x) => x.fileIds?.length);
    check(withFiles.length === 2, `${withFiles.length} entries with files`);
    check(withFiles[0].fileIds[0] === withFiles[1].fileIds[0], "the same bytes were stored as two files");
    const fileOnly = withFiles.find((x) => !x.content.trim() && !x.title);
    check(Boolean(fileOnly), "a file alone didn't make an entry");
  });

  await scenario("words go nowhere but this account's own sync and storage", async () => {
    const leaks = requests.filter((r) => r.body.includes("Nervous about the prelims") && !/\/rest\/v1\/rpc\/chronicle_(save|init)/.test(r.url));
    check(!leaks.length, `diary words sent to ${leaks.map((l) => l.url).join(", ")}`);
    const away = requests.filter((r) => !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(r.url) && !r.url.startsWith("data:") && !r.url.startsWith("blob:"));
    check(!away.length, `requests left the machine: ${away.slice(0, 3).map((r) => r.url).join(", ")}`);
    check(!errors.length, `page errors: ${errors.join(" | ")}`);
  });

  await scenario("switching accounts during an upload: nothing of one account reaches the other", async () => {
    await newEntry(page);
    await body(page).fill("Meera's words, mid-upload.");
    ctx.slowUploads = 6000;
    await page.getByTestId("diary-extra-files").click();
    await page.getByTestId("attachment-input").setInputFiles([{ name: "late.txt", mimeType: "text/plain", buffer: Buffer.from(`late ${RUN}\n`) }]);
    await waitFor("the upload to start", async () => (await saveText(page)) === "Attaching a file…", 8000);
    await page.getByRole("button", { name: /^Account:/ }).click();
    await page.getByRole("button", { name: "Sign out" }).click();
    await page.waitForURL((u) => !u.pathname.startsWith("/diary"), { timeout: 20_000 });
    await signInUi(page, ravi);
    await openDiary(page);
    await page.getByTestId("diary-empty").waitFor();
    await sleep(7000);
    ctx.slowUploads = 0;
    const ravis = await page.evaluate((id) => JSON.parse(localStorage.getItem(`upsc-chronicle-store:${id}`) ?? "null")?.state?.reflections ?? [], ravi.id);
    check(ravis.length === 0, `Ravi's diary holds ${JSON.stringify(ravis)}`);
    check(!(await page.getByText("Meera's words").count()), "Meera's words show in Ravi's diary");
  });

  await ctx.close();

  await scenario("on a phone: one view at a time, Finish in reach, nothing runs off the side", async () => {
    const { ctx: phone } = await newContext(browser, { viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true });
    const p = await phone.newPage();
    await signInUi(p, meera);
    await openDiary(p);
    for (const [w, h] of [
      [320, 640],
      [390, 844],
    ]) {
      await p.setViewportSize({ width: w, height: h });
      await sleep(300);
      check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${w}px: the library scrolls sideways`);
      await newEntry(p);
      await body(p).fill("Thumb-typed on a small phone.");
      const f = await p.getByTestId("diary-finish").boundingBox();
      check(f && f.y >= 0 && f.y + f.height <= h && f.x + f.width <= w, `${w}px: Finish isn't on screen: ${JSON.stringify(f)}`);
      check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${w}px: the writing page scrolls sideways`);
      // Through a long entry the bar stays at the top.
      await body(p).fill(Array.from({ length: 60 }, (_, i) => `Line ${i + 1} of a long entry.`).join("\n"));
      await p.locator("main").evaluate((m) => m.scrollTo({ top: m.scrollHeight }));
      await sleep(300);
      const g = await p.getByTestId("diary-finish").boundingBox();
      check(g && g.y >= 0 && g.y + g.height <= h, `${w}px: Finish scrolled away: ${JSON.stringify(g)}`);
      const onTop = await p.getByTestId("diary-finish").evaluate((x) => {
        const r = x.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return Boolean(hit && (hit === x || x.contains(hit)));
      });
      check(onTop, `${w}px: something covers Finish`);
      await finish(p);
    }
    await phone.close();
  });
}

async function main() {
  console.log("Starting the mock Supabase…");
  await start("node", ["scripts/mock-supabase.mjs"], "Mock Supabase on");
  if (!process.argv.includes("--no-build")) {
    console.log("Building the app against it (a minute or two)…");
    execFileSync("npx", ["next", "build"], { cwd: root, env, stdio: "ignore" });
  }
  await start(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3100"], "Ready");
  const browser = await chromium.launch();
  try {
    const meera = await signUpApi("Meera Iyer", `diary-meera-${RUN}@example.com`);
    const ravi = await signUpApi("Ravi Kumar", `diary-ravi-${RUN}@example.com`);
    await scenarios(browser, { meera, ravi });
    console.log(`\nAll ${passed} scenarios passed.`);
  } catch (e) {
    console.log("✗");
    console.error(`\n${e.stack ?? e}`);
    try {
      const pages = browser.contexts().flatMap((c) => c.pages());
      if (pages.length) await pages[pages.length - 1].screenshot({ path: join(root, ".echo-cache", "diary-e2e-failure.png") });
    } catch {}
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
