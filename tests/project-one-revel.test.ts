import { test, beforeEach, after, mock } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { MemoryStorage } from "./memory-storage";
import { consumeHandover, HANDOVER_KEY, HANDOVER_TTL_MS, safeUpdateReturn } from "../public/revel-handover.mjs";
import { echoWork } from "@/components/echo/echo-runtime";
import { ACTIVATION_TIMEOUT_MS, HANDOVER_PATH, MAX_RELOAD_ATTEMPTS, QUIET_MS, UPDATED_WINDOW_MS, afterReload, planUpdate, updateProminence, waitingOn } from "@/lib/update-plan";
import { beginUpload, heldWork, holdUnsaved, holdWork, markPlannedReload, plannedReload, resetWorkForTests, subscribeWork, uploadsRunning, workInProgress, type HeldWork } from "@/lib/work-in-progress";
import { cancelUpdate, confirmUpdate, deferUpdate, requestUpdate, resetUpdatesForTests, startUpdates, updateStateForTests } from "@/lib/app-update";

/* ════════════════════════════════════════════════════════════════
   REVEL — the app update
   When "Update now" may go ahead (lib/update-plan.ts), what holds it
   back (lib/work-in-progress.ts), and the waiting worker's lifecycle in
   the page (lib/app-update.ts), run against a stand-in for the
   browser's service-worker API: a newer build waits, Later quiets it,
   open work holds it, "Update now" keeps drafts first, asks the worker
   to take over and reloads once, and says so when it doesn't. The real
   worker in a real browser is tests/e2e/project-one.e2e.mjs.
   ════════════════════════════════════════════════════════════════ */

const work = (key: string, kind: HeldWork["kind"], keep?: HeldWork["keep"]): HeldWork => ({ key, kind, label: `${key} label`, ...(keep ? { keep } : {}) });

/* ── the rules ───────────────────────────────────────────────── */

test("Update now goes ahead when nothing is open, keeps what can be kept, and waits for what would be lost", () => {
  assert.deepEqual(planUpdate([]), { kind: "go" });
  // A Daily Capture draft (kept in this tab's storage) or a form that can save itself: kept first.
  const draft = work("capture", "active");
  const saver = work("diary", "unsaved", () => true);
  assert.deepEqual(planUpdate([draft, saver]), { kind: "keep", work: [draft, saver] });
  // Unsaved edits with no way to keep them, a recording or a save running, or a file uploading: it waits.
  const form = work("goal-studio", "unsaved");
  const recording = work("echo", "busy");
  assert.deepEqual(planUpdate([draft, form]), { kind: "wait", work: [form], uploads: 0 });
  assert.deepEqual(planUpdate([recording]), { kind: "wait", work: [recording], uploads: 0 });
  assert.deepEqual(planUpdate([], 2), { kind: "wait", work: [], uploads: 2 });
});

test("the update speaks up only when the student isn't busy, and quietly otherwise", () => {
  const none = { work: [], uploads: 0, overlay: false, deferred: false };
  assert.equal(updateProminence(none), "full");
  assert.equal(updateProminence({ ...none, deferred: true }), "quiet", "after Later");
  assert.equal(updateProminence({ ...none, overlay: true }), "quiet", "a dialog is up");
  assert.equal(updateProminence({ ...none, uploads: 1 }), "quiet");
  assert.equal(updateProminence({ ...none, work: [work("capture", "active")] }), "quiet", "Your day is open");
  // What it waits on, one line each.
  assert.deepEqual(waitingOn({ kind: "wait", work: [work("a", "busy"), work("a", "busy")], uploads: 1 }), ["a label", "A file is still uploading"]);
  assert.deepEqual(waitingOn({ kind: "wait", work: [], uploads: 3 }), ["3 files are still uploading"]);
});

test("after a reload the update made, it says it's up to date only if nothing waits any more", () => {
  const at = 1_000_000;
  assert.equal(afterReload(null, at, false), null);
  assert.equal(afterReload({ at, attempts: 1 }, at + 5_000, false), "updated");
  assert.equal(afterReload({ at, attempts: 1 }, at + 5_000, true), "stuck");
  // A stale mark, or a clock that went back, says nothing.
  assert.equal(afterReload({ at, attempts: 1 }, at + UPDATED_WINDOW_MS + 1, false), null);
  assert.equal(afterReload({ at, attempts: 1 }, at - 1, false), null);
  assert.ok(MAX_RELOAD_ATTEMPTS >= 1 && MAX_RELOAD_ATTEMPTS <= 3);
  assert.equal(ACTIVATION_TIMEOUT_MS, 10_000);
  // Offline, the page asks after a short quiet moment; online, the quiet page does.
  assert.ok(QUIET_MS > 0 && QUIET_MS <= 1_000);
  assert.equal(HANDOVER_PATH, "/updating.html");
});

test("work holds are kept by key, notify once per change, and count uploads", () => {
  resetWorkForTests();
  let calls = 0;
  const stop = subscribeWork(() => (calls += 1));
  const keep = () => true;
  holdWork("capture", { kind: "active", label: "Your entry for Monday 7 December", keep });
  const first = heldWork();
  // The same hold again changes nothing, and the snapshot is the same array.
  holdWork("capture", { kind: "active", label: "Your entry for Monday 7 December", keep });
  assert.equal(heldWork(), first);
  assert.equal(calls, 1);
  holdUnsaved("diary", true, "Your diary entry");
  assert.deepEqual(heldWork().map((w) => [w.key, w.kind]), [["capture", "active"], ["diary", "unsaved"]]);
  const done = beginUpload();
  assert.deepEqual([uploadsRunning(), workInProgress()], [1, { unsaved: true, uploading: true }]);
  done();
  done();
  assert.equal(uploadsRunning(), 0, "an upload ends once");
  holdWork("capture", null);
  holdUnsaved("diary", false);
  assert.deepEqual(workInProgress(), { unsaved: false, uploading: false });
  markPlannedReload();
  assert.equal(plannedReload(), true);
  markPlannedReload(false);
  stop();
  resetWorkForTests();
});

/* ── the waiting worker, in a stand-in browser ───────────────── */

class FakeWorker {
  state: ServiceWorkerState = "installed";
  messages: unknown[] = [];
  private listeners: (() => void)[] = [];
  postMessage(m: unknown) {
    this.messages.push(m);
  }
  addEventListener(type: string, fn: () => void) {
    if (type === "statechange") this.listeners.push(fn);
  }
  become(state: ServiceWorkerState) {
    this.state = state;
    for (const l of this.listeners) l();
  }
}

/** One registration for the whole file: lib/pwa.ts registers once per page and keeps it. */
const registration = { waiting: null as FakeWorker | null, installing: null, addEventListener() {}, update: () => Promise.resolve() };
let controllerChange: (() => void)[] = [];
let reloads = 0;
/** Where the page went: the handover page, with the way back. */
let assigned: { href: string; rel: string }[] = [];
const realNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");
const realEnv = process.env.NODE_ENV;
const g = globalThis as unknown as Record<string, unknown>;
/** lib/pwa.ts registers a worker only in a production build. */
const env = process.env as Record<string, string | undefined>;

/** A page loading (at /diary?write=new): a worker controls it, and `waitingWorker` (if any) is waiting. */
async function loadPage(waitingWorker: FakeWorker | null, session = new MemoryStorage(), { online = true } = {}) {
  resetUpdatesForTests();
  resetWorkForTests();
  controllerChange = [];
  reloads = 0;
  assigned = [];
  registration.waiting = waitingWorker;
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: {
      userAgent: "test",
      onLine: online,
      serviceWorker: {
        controller: {},
        register: async () => registration,
        addEventListener: (type: string, fn: () => void) => {
          if (type === "controllerchange") controllerChange.push(fn);
        },
      },
    },
  });
  g.window = {
    isSecureContext: true,
    sessionStorage: session,
    location: { reload: () => (reloads += 1), pathname: "/diary", search: "?write=new", hash: "#draft", origin: "https://app.invalid" },
    setInterval: () => 0,
    addEventListener: () => {},
  };
  g.document = {
    readyState: "complete",
    createElement: () => ({
      href: "", rel: "",
      click() { assigned.push({ href: this.href, rel: this.rel }); },
    }),
  };
  startUpdates();
  // lib/pwa.ts registers on the next tick.
  await new Promise((r) => setTimeout(r, 20));
  return session;
}

const microtasks = async () => {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
};
/** Lets the update's own promises run, through the quiet moment before the handover. */
const settle = async () => {
  await microtasks();
  await new Promise((r) => setTimeout(r, QUIET_MS + 40));
  await microtasks();
};

beforeEach(() => {
  env.NODE_ENV = "production";
});

after(() => {
  resetUpdatesForTests();
  resetWorkForTests();
  if (realNavigator) Object.defineProperty(globalThis, "navigator", realNavigator);
  delete g.window;
  delete g.document;
  env.NODE_ENV = realEnv;
});

const phase = () => updateStateForTests().phase;

test("a newer build waiting is offered; Later quiets it for this tab, and it stays ready", async () => {
  const session = await loadPage(new FakeWorker());
  assert.equal(phase(), "available");
  assert.equal(updateStateForTests().deferred, false);
  deferUpdate();
  assert.equal(phase(), "available");
  assert.equal(updateStateForTests().deferred, true);
  assert.ok(session.getItem("doordie-update-later"), "Later is kept for this tab");
  // The next page load in this tab remembers it.
  await loadPage(new FakeWorker(), session);
  assert.deepEqual([phase(), updateStateForTests().deferred], ["available", true]);
  // Nothing waiting: nothing to say.
  await loadPage(null);
  assert.equal(phase(), "none");
});

test("Update now waits for what a reload would lose, and goes ahead by itself once it's done", async () => {
  const worker = new FakeWorker();
  await loadPage(worker);
  holdUnsaved("goal-studio", true, "Your goal's changes");
  requestUpdate();
  assert.equal(phase(), "blocked");
  assert.deepEqual(updateStateForTests().work.map((w) => w.label), ["Your goal's changes"]);
  assert.deepEqual(worker.messages, [], "the worker wasn't asked to take over");
  // The form is saved: Update now can go ahead again.
  holdUnsaved("goal-studio", false);
  assert.equal(phase(), "available");
  // An upload running holds it too; OK goes back without updating.
  const done = beginUpload();
  requestUpdate();
  assert.deepEqual([phase(), updateStateForTests().uploads], ["blocked", 1]);
  cancelUpdate();
  assert.equal(phase(), "available");
  done();
});

test("with Your day open, Update now says its draft is kept, keeps it, then hands over on the quiet page and comes back", async () => {
  const worker = new FakeWorker();
  const session = await loadPage(worker);
  let kept = 0;
  holdWork("capture", { kind: "active", label: "Your entry for Monday 7 December", keep: () => (kept += 1) > 0 });
  requestUpdate();
  assert.equal(phase(), "confirm");
  assert.equal(kept, 0, "nothing is kept until the student says so");
  confirmUpdate();
  await settle();
  assert.equal(kept, 1);
  assert.equal(phase(), "activating");
  // The waiting worker is asked from a page that loads nothing else, which then comes back here.
  assert.equal(assigned.length, 1);
  const { href, rel } = assigned[0];
  assert.match(href, /^\/updating\.html#[a-f0-9]{64}$/);
  assert.equal(rel, "noreferrer");
  const origin = "https://app.invalid";
  assert.equal(consumeHandover(new MemoryStorage(), new URL(href, origin).hash, origin), null, "another tab has no ticket");
  assert.equal(consumeHandover(session, new URL(href, origin).hash, origin), "/diary?write=new#draft");
  assert.equal(consumeHandover(session, new URL(href, origin).hash, origin), null, "the ticket is single-use");
  assert.deepEqual(worker.messages, [], "nothing is asked from this busy page");
  assert.equal(plannedReload(), true, "the page's own leaving: forms keep their drafts and don't ask");
  assert.ok(session.getItem("doordie-update-reload"), "the attempt is counted, against a loop");
});

test("a page that stays open (a form asked to) says the update didn't start, with nothing lost", async () => {
  await loadPage(new FakeWorker());
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    requestUpdate();
    await microtasks();
    assert.equal(assigned.length, 1);
    mock.timers.tick(ACTIVATION_TIMEOUT_MS);
    assert.equal(phase(), "failed");
    assert.match(updateStateForTests().error ?? "", /didn't start: this page stayed open\. Nothing was lost/);
    assert.equal(plannedReload(), false);
  } finally {
    mock.timers.reset();
  }
});

test("offline, the page asks the worker itself after a quiet moment, and reloads once when it takes over", async () => {
  const worker = new FakeWorker();
  await loadPage(worker, new MemoryStorage(), { online: false });
  requestUpdate();
  await microtasks();
  assert.deepEqual(worker.messages, [], "a quiet moment first");
  await settle();
  assert.equal(phase(), "activating");
  assert.deepEqual(worker.messages, [{ type: "SKIP_WAITING" }]);
  assert.deepEqual(assigned, [], "the quiet page can't load offline");
  for (const fn of controllerChange) fn();
  for (const fn of controllerChange) fn();
  assert.equal(reloads, 1, "one reload, however many times the browser says so");
});

test("offline, a worker that never takes over is reported after ten seconds, with nothing lost, and can be tried again", async () => {
  const worker = new FakeWorker();
  await loadPage(worker, new MemoryStorage(), { online: false });
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    requestUpdate();
    await microtasks();
    assert.deepEqual(worker.messages, []);
    mock.timers.tick(QUIET_MS);
    await microtasks();
    assert.equal(phase(), "activating");
    assert.equal(worker.messages.length, 1);
    mock.timers.tick(ACTIVATION_TIMEOUT_MS - QUIET_MS - 1);
    assert.equal(phase(), "activating");
    mock.timers.tick(1);
    assert.equal(phase(), "failed");
    assert.match(updateStateForTests().error ?? "", /didn't take over in time\. Nothing was lost/);
    assert.equal(plannedReload(), false);
    assert.equal(reloads, 0);
    // Try again: the same waiting worker is asked once more.
    requestUpdate();
    await microtasks();
    mock.timers.tick(QUIET_MS);
    await microtasks();
    assert.equal(phase(), "activating");
    assert.equal(worker.messages.length, 2);
  } finally {
    mock.timers.reset();
  }
});

test("a worker replaced while it waits is followed; one thrown away leaves nothing to offer", async () => {
  const first = new FakeWorker();
  await loadPage(first, new MemoryStorage(), { online: false });
  const second = new FakeWorker();
  registration.waiting = second;
  first.become("redundant");
  assert.equal(phase(), "available");
  requestUpdate();
  await settle();
  assert.deepEqual([first.messages.length, second.messages.length], [0, 1], "the newest waiting worker is the one asked");

  await loadPage(new FakeWorker());
  const only = registration.waiting!;
  registration.waiting = null;
  only.become("redundant");
  assert.equal(phase(), "none");
});

test("another tab taking the update first is said here, and Reload finishes it, keeping this tab's draft first", async () => {
  await loadPage(new FakeWorker());
  // The other tab's worker takes control of this page too.
  registration.waiting = null;
  for (const fn of controllerChange) fn();
  assert.equal(phase(), "elsewhere");
  let kept = 0;
  holdWork("capture", { kind: "active", label: "Your entry for Monday 7 December", keep: () => (kept += 1) > 0 });
  requestUpdate();
  assert.equal(phase(), "confirm");
  confirmUpdate();
  await settle();
  assert.equal(kept, 1);
  assert.equal(reloads, 1, "a reload is all that's left");
});

test("a reload that didn't take is said once, without reloading again by itself", async () => {
  const session = new MemoryStorage();
  session.setItem("doordie-update-reload", JSON.stringify({ at: Date.now() - 1000, attempts: 1 }));
  await loadPage(new FakeWorker(), session);
  assert.equal(phase(), "failed");
  assert.match(updateStateForTests().error ?? "", /didn't take over\. Nothing was lost/);
  assert.equal(reloads, 0);
  // And one that did take: up to date.
  const done = new MemoryStorage();
  done.setItem("doordie-update-reload", JSON.stringify({ at: Date.now() - 1000, attempts: 1 }));
  await loadPage(null, done);
  assert.equal(phase(), "updated");
  assert.equal(done.getItem("doordie-update-reload"), null);
});

test("after two reloads that didn't take, Update now stops reloading and says what to do", async () => {
  const session = new MemoryStorage();
  await loadPage(new FakeWorker(), session);
  session.setItem("doordie-update-reload", JSON.stringify({ at: Date.now() - 1000, attempts: MAX_RELOAD_ATTEMPTS }));
  requestUpdate();
  await settle();
  assert.equal(phase(), "failed");
  assert.match(updateStateForTests().error ?? "", /Close the app's other tabs/);
  assert.equal(reloads, 0);
});

/* ── where it shows, and its words ───────────────────────────── */

test("the update says what it is in plain words, in the app's own chrome, and never over the dock", () => {
  const capsule = readFileSync(join(process.cwd(), "src/components/pwa/update-capsule.tsx"), "utf8");
  for (const words of [
    "A better DoOrDie is ready.",
    "Update when you're ready.",
    "Update now",
    "Later",
    "Preparing your update…",
    "Saving your changes before updating…",
    "You&apos;re up to date.",
    "The update didn&apos;t finish",
  ]) {
    assert.ok(capsule.includes(words), `"${words}"`);
  }
  // "See what's new" only for a release Release Studio really published, through Discover's gate.
  assert.match(capsule, /summary\?\.source === "published" && studentHasRelease\(summary\)/);
  // The top bar holds it (the banner under it on a phone); the layer under every page only where there's no top bar.
  const topbar = readFileSync(join(process.cwd(), "src/components/layout/topbar.tsx"), "utf8");
  assert.match(topbar, /<UpdateSlot desktop \/>/);
  assert.match(topbar, /<UpdateSlot desktop=\{false\} \/>/);
  assert.match(topbar, /!desktop && <UpdateBanner \/>/);
  const layer = readFileSync(join(process.cwd(), "src/components/pwa/pwa-layer.tsx"), "utf8");
  assert.match(layer, /<UpdateFallback \/>/);
  assert.doesNotMatch(layer, /bottom-nav-h/, "the old toast above the dock is gone");
  const handover = readFileSync(join(process.cwd(), "public/updating.html"), "utf8");
  assert.match(handover, /src="\/revel-handover\.mjs" integrity="sha256-[^"]+"/);
  assert.doesNotMatch(handover, /<link[^>]+stylesheet|_next\//);
  assert.match(handover, /<meta name="robots" content="noindex, nofollow" \/>/);
  // The worker's lifecycle is the existing one: it waits until asked, and nothing bumps its caches.
  const sw = readFileSync(join(process.cwd(), "public/sw.js"), "utf8");
  assert.match(sw, /data === "SKIP_WAITING" \|\| data\?\.type === "SKIP_WAITING"/);
  assert.equal((sw.match(/self\.skipWaiting\(\)/g) ?? []).length, 1, "skipWaiting only on the page's request");
});

test("the update return accepts only canonical application paths on this origin", () => {
  const origin = "https://app.invalid";
  for (const to of [
    "https://other.invalid/diary", "//other.invalid", "/\\diary", "/diary\n", "/%64iary",
    "/diary?bad=%250a", "/diary?bad=%5c", "/diary?bad=%00", "/diary?bad=%", "/diary/../journal",
    "/api/health", "/login", "/updating.html", "/diary/not-a-route",
  ]) assert.equal(safeUpdateReturn(to, origin), "/dashboard", to);
  for (const to of ["/journal/2026-12-01?tab=topics#today", "/diary?search=study%20notes", "/wellbeing/sleep"]) {
    assert.equal(safeUpdateReturn(to, origin), to);
  }
});

test("missing, mismatched, malformed, future and expired handovers leave no ticket", () => {
  const origin = "https://app.invalid";
  const at = 50_000;
  const token = "a".repeat(64);
  for (const [raw, fragment, now] of [
    ["{", "#" + token, at], [JSON.stringify({ token, at, to: "/diary" }), "", at],
    [JSON.stringify({ token, at, to: "/diary" }), "#" + "b".repeat(64), at],
    [JSON.stringify({ token, at, to: "/diary" }), "#" + token, at - 1],
    [JSON.stringify({ token, at, to: "/diary" }), "#" + token, at + HANDOVER_TTL_MS],
  ] as const) {
    const storage = new MemoryStorage();
    storage.setItem(HANDOVER_KEY, raw);
    assert.equal(consumeHandover(storage, fragment, origin, now), null);
    assert.equal(storage.getItem(HANDOVER_KEY), null);
  }
});

test("an Echo recording or attachment upload that starts during preparation blocks navigation", async () => {
  for (const start of [
    () => holdWork("echo", echoWork({ voice: { state: "recording" } } as Parameters<typeof echoWork>[0])),
    () => beginUpload(),
  ]) {
    const worker = new FakeWorker();
    const session = await loadPage(worker);
    requestUpdate();
    start();
    await microtasks();
    assert.equal(phase(), "blocked");
    assert.equal(session.getItem(HANDOVER_KEY), null);
    assert.deepEqual(assigned, []);
    assert.deepEqual(worker.messages, []);
  }
});

test("work starting after offline activation is requested prevents its automatic reload", async () => {
  const worker = new FakeWorker();
  await loadPage(worker, new MemoryStorage(), { online: false });
  requestUpdate();
  await settle();
  assert.equal(worker.messages.length, 1);
  holdUnsaved("goal-studio", true);
  for (const listener of controllerChange) listener();
  assert.equal(reloads, 0);
  assert.equal(phase(), "elsewhere");
});

test("work that becomes recoverable during preparation still needs confirmation", async () => {
  const worker = new FakeWorker();
  const session = await loadPage(worker);
  let kept = false;
  requestUpdate();
  holdWork("daily-capture", { kind: "active", label: "Your entry", keep: () => (kept = true) });
  await microtasks();
  assert.equal(phase(), "confirm");
  assert.equal(kept, false);
  assert.equal(session.getItem(HANDOVER_KEY), null);
  confirmUpdate();
  await microtasks();
  assert.equal(kept, true);
  assert.equal(assigned.length, 1);
});
