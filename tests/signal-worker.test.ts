import { webcrypto } from "node:crypto";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { test } from "node:test";
import assert from "node:assert/strict";

/* The service worker's part of SIGNAL (public/sw.js): each push reports back
   with its own token, a push meant for another account shows nothing of
   theirs, the open app shows a push as its own banner, and opening, "Later"
   and swiping away are each reported. Run in a sandbox with fakes for the
   browser's worker APIs. */

const worker = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");
const ORIGIN = "https://app.example.test";
const ACK = "c".repeat(64);

class FakeChannel {
  port1: { onmessage: ((e: { data: unknown }) => void) | null } = { onmessage: null };
  port2 = { postMessage: (data: unknown) => this.port1.onmessage?.({ data }) };
}

interface Shown {
  title: string;
  options: Record<string, unknown>;
}

function load({ account, windows = [] }: { account?: string | null; windows?: { visible: boolean; answer?: string }[] } = {}) {
  const listeners = new Map<string, (event: unknown) => void>();
  const shown: Shown[] = [];
  const closed: string[] = [];
  const posts: { url: string; body: Record<string, unknown>; init: RequestInit }[] = [];
  const messages: unknown[] = [];
  const store = new Map<string, string>();
  if (account !== undefined) store.set("/__chronicle/account", JSON.stringify({ account }));
  const cache = {
    match: async (key: string) => (store.has(key) ? new Response(store.get(key)) : undefined),
    put: async (key: string, res: Response) => {
      store.set(key, await res.text());
    },
  };
  const clients = windows.map((w) => ({
    url: `${ORIGIN}/dashboard`,
    visibilityState: w.visible ? "visible" : "hidden",
    focused: w.visible,
    focus: async function () {
      return this;
    },
    postMessage: (message: unknown, ports?: { postMessage: (d: unknown) => void }[]) => {
      messages.push(message);
      if (w.answer) ports?.[0]?.postMessage(w.answer);
    },
  }));
  const self = {
    location: { origin: ORIGIN },
    navigator: {},
    addEventListener: (key: string, fn: (event: unknown) => void) => listeners.set(key, fn),
    registration: {
      showNotification: async (title: string, options: Record<string, unknown>) => {
        shown.push({ title, options });
      },
      getNotifications: async ({ tag }: { tag: string }) => [{ close: () => closed.push(tag) }],
      pushManager: { getSubscription: async () => null },
    },
    clients: { matchAll: async () => clients, openWindow: async () => undefined },
  };
  runInNewContext(worker, {
    self,
    URL,
    TextEncoder,
    AbortSignal,
    Response,
    MessageChannel: FakeChannel,
    setTimeout: (fn: () => void, ms: number) => setTimeout(fn, Math.min(ms, 5)),
    crypto: webcrypto,
    caches: { open: async () => cache },
    fetch: async (url: string, init: RequestInit) => {
      posts.push({ url, init, body: JSON.parse(String(init.body ?? "{}")) as Record<string, unknown> });
      return { ok: true, json: async () => ({ status: "ok" }) };
    },
  });
  async function fire(type: string, event: Record<string, unknown>) {
    let pending: Promise<unknown> | undefined;
    listeners.get(type)!({ ...event, waitUntil: (p: Promise<unknown>) => (pending = p) });
    await pending;
  }
  const push = (payload: Record<string, unknown>) => fire("push", { data: { json: () => payload } });
  return { fire, push, shown, closed, posts, messages, store };
}

const signalPush = (over: Record<string, unknown> = {}) => ({
  title: "Revision",
  body: "A revision is past its date.",
  href: "/revision",
  tag: "rhythm:2026-12-04:morning:revision-overdue",
  account: "user-a",
  badgeCount: 2,
  signal: { key: "revision-overdue:2026-12-04", delivery: "d1", ack: ACK, kind: "reminder" },
  ...over,
});

test("a SIGNAL push is shown and reported with its own token, never the session", async () => {
  const w = load({ account: "user-a" });
  await w.push(signalPush());
  assert.equal(w.shown.length, 1);
  assert.equal(w.shown[0].title, "Revision");
  assert.deepEqual(w.posts.map((p) => [p.url, p.body.kind, p.body.token, p.init.credentials]), [["/api/signal/ack", "displayed", ACK, "omit"]]);
  // A push without SIGNAL's part (the earlier dispatcher's) is shown as before, and reports nothing.
  const old = load({ account: "user-a" });
  await old.push({ title: "2 things need you today", body: "…", href: "/dashboard", tag: "chronicle-digest", account: "user-a" });
  assert.deepEqual([old.shown.length, old.posts.length], [1, 0]);
});

test("a push meant for an account not signed in here shows nothing of theirs", async () => {
  for (const here of ["user-b", null]) {
    const w = load({ account: here });
    await w.push(signalPush({ title: "\"Finish Laxmikanth\" is due today", body: "60% of the way there." }));
    assert.equal(w.shown.length, 1);
    assert.equal(w.shown[0].title, "DoOrDie");
    assert.equal(w.shown[0].options.body, "You have a new notification. Sign in to DoOrDie to see it.");
    assert.ok(!JSON.stringify(w.shown[0]).includes("Laxmikanth"));
    assert.equal(w.posts.length, 0, "and doesn't report it as shown");
  }
  // Never told who is signed in (an older page): shown as it came.
  const unknown = load();
  await unknown.push(signalPush());
  assert.equal(unknown.shown[0].title, "Revision");
});

test("the page tells the worker who is signed in", async () => {
  const w = load();
  await w.fire("message", { data: { type: "signal:account", account: "user-c" } });
  assert.equal(JSON.parse(w.store.get("/__chronicle/account") ?? "{}").account, "user-c");
  await w.fire("message", { data: { type: "signal:account", account: null } });
  assert.equal(JSON.parse(w.store.get("/__chronicle/account") ?? "{}").account, null);
});

test("with the app on screen, the push becomes the app's own banner and leaves the tray", async () => {
  const w = load({ account: "user-a", windows: [{ visible: true, answer: "shown" }, { visible: false, answer: "shown" }] });
  await w.push(signalPush());
  assert.equal(w.messages.length, 1, "only the visible window is asked");
  assert.deepEqual(JSON.parse(JSON.stringify(w.messages[0])), { type: "signal:push", key: "revision-overdue:2026-12-04", kind: "reminder", title: "Revision", body: "A revision is past its date.", href: "/revision" });
  assert.equal(w.shown[0].options.silent, true, "without a sound");
  assert.deepEqual(w.closed, ["rhythm:2026-12-04:morning:revision-overdue"]);
  // A window that doesn't answer: the notification stays where it is.
  const quiet = load({ account: "user-a", windows: [{ visible: true }] });
  await quiet.push(signalPush());
  assert.deepEqual(quiet.closed, []);
});

test("opening reports opened, \"Later\" reports later, and swiping away reports dismissed", async () => {
  const notification = { close: () => undefined, data: { href: "/revision", signal: { key: "k", ack: ACK, kind: "reminder" } } };
  const open = load({ account: "user-a" });
  await open.fire("notificationclick", { action: "", notification });
  assert.deepEqual(open.posts.map((p) => p.body.kind), ["opened"]);
  const later = load({ account: "user-a" });
  await later.fire("notificationclick", { action: "later", notification });
  assert.deepEqual(later.posts.map((p) => p.body.kind), ["later"]);
  const swiped = load({ account: "user-a" });
  await swiped.fire("notificationclose", { notification });
  assert.deepEqual(swiped.posts.map((p) => p.body.kind), ["dismissed"]);
  // A forged or truncated token is never sent anywhere.
  const forged = load({ account: "user-a" });
  await forged.fire("notificationclick", { action: "", notification: { ...notification, data: { href: "/revision", signal: { key: "k", ack: "nope" } } } });
  assert.deepEqual(forged.posts, []);
});
