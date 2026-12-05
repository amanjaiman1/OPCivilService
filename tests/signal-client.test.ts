import { test } from "node:test";
import assert from "node:assert/strict";
import type { NoticeView, NotifySettings } from "@/lib/notifications";
import type { MyAnnouncement } from "@/lib/platform/types";
import { publishSignal, subscribeSignals, type QueuedSignal } from "@/lib/signal/bus";
import { bellCount, centreEntries, centreView, sectionOf } from "@/lib/signal/centre";
import { estimateWords } from "@/lib/signal/admin";
import { connectCardDue, connectState, hasUsefulRecord, inviteDue, laterUntil, type ConnectInput } from "@/lib/signal/connect";
import { UPGRADE_AFTER_MS, upgradeDue, upgradeLaterUntil, upgradeOffer } from "@/lib/signal/upgrade";
import { diagnose, firstFix, parseDevices, type MyDevice } from "@/lib/signal/guard";
import { answeredKeys, historyOf, parseFeed, roundFor, snoozesOf, type FeedItem } from "@/lib/signal/history";
import { EMPTY_LOCAL, parseLocal, prune, withReported, withSnooze, withSurfaced, type SurfacedReport } from "@/lib/signal/local";
import type { Surfaced } from "@/lib/signal/policy";
import { NEW_ACCOUNT_SIGNAL, choosePersonality, signalSettings } from "@/lib/signal/settings";

/* SIGNAL in the open app: the history it shares with the server, this
   device's own record, when to invite, what the checks say, and the
   notification centre's list. All pure. */

const NOW = new Date(2026, 11, 4, 11, 0);
const iso = (h: number, m = 0, d = 4) => new Date(2026, 11, d, h, m).toISOString();

function item(key: string, over: Partial<FeedItem> = {}): FeedItem {
  return {
    key, round: 1, kind: "reminder", source: "rules", category: "revision", priority: "high", ruleId: null, title: `T ${key}`, body: "", actionLabel: "Open",
    href: "/revision", dedupeKey: key.split(":")[0], groupKey: `g:${key}`, windowId: "morning", localDay: "2026-12-04", routine: true, channel: "push",
    deliveryState: "accepted", campaignId: null, createdAt: iso(7, 30), surfacedAt: iso(7, 30), readAt: null, openedAt: null, dismissedAt: null,
    snoozedUntil: null, expiresAt: null, confirmedAt: null, ...over,
  };
}
const record = (key: string, over: Partial<Surfaced> = {}): Surfaced => ({ key, dedupeKey: key.split(":")[0], group: `l:${key}`, at: NOW.getTime() - 60_000, day: "2026-12-04", window: "late-morning", channel: "banner", routine: true, round: 1, ...over });

test("the server's list is read strictly", () => {
  const feed = parseFeed({
    now: iso(11),
    items: [
      { key: "revision-overdue:2026-12-04", round: 2, kind: "reminder", priority: "high", createdAt: iso(7), title: "x" },
      { key: "no-kind", priority: "high", createdAt: iso(7) },
      { key: "bad-date", kind: "reminder", priority: "high", createdAt: "yesterday" },
      { key: "round-9", round: 9, kind: "announcement", priority: "normal", createdAt: iso(8), channel: "fax" },
      "junk",
    ],
    more: true,
  });
  assert.deepEqual(feed.items.map((i) => [i.key, i.round, i.channel]), [["revision-overdue:2026-12-04", 2, null], ["round-9", 1, null]]);
  assert.equal(feed.more, true);
  assert.deepEqual(parseFeed(null).items, []);
});

test("the open app's history is the server's, plus what this device showed that the server hasn't heard yet", () => {
  const feed = [
    item("revision-overdue:2026-12-04"),
    item("goal-deadline:g1:2026-12-04", { surfacedAt: null, deliveryState: "pending", dedupeKey: "goal-deadline:g1" }),
    item("mistakes-due:2026-12-04", { surfacedAt: null, deliveryState: "none" }),
    item("journal-streak:7", { kind: "acknowledgement", routine: false, groupKey: null, channel: "banner" }),
    item("campaign:c1", { kind: "announcement", routine: false }),
  ];
  const local = [record("revision-overdue:2026-12-04"), record("habits-pending:2026-12-04")];
  const h = historyOf(feed, local);
  assert.deepEqual(h.map((r) => r.key).sort(), ["goal-deadline:g1:2026-12-04", "habits-pending:2026-12-04", "journal-streak:7", "revision-overdue:2026-12-04"]);
  assert.equal(h.find((r) => r.key === "revision-overdue:2026-12-04")?.channel, "push", "the server's record wins");
  assert.equal(h.find((r) => r.key === "journal-streak:7")?.group, "ack:journal-streak:7");
  const answered = answeredKeys([item("a:1", { readAt: iso(8) }), item("b:1", { openedAt: iso(8) }), item("c:1")]);
  assert.deepEqual([...answered].sort(), ["a:1", "b:1"]);
  const snoozes = snoozesOf([item("a:1", { snoozedUntil: iso(12) }), item("b:1", { snoozedUntil: iso(9) })], { "c:1": NOW.getTime() + 1000 }, NOW.getTime());
  assert.deepEqual(Object.keys(snoozes).sort(), ["a:1", "c:1"]);
});

test("a banner for a notice is the round the server is waiting to send, or the next; never a fourth", () => {
  assert.equal(roundFor("x:1", [item("x:1", { surfacedAt: null, deliveryState: "pending", round: 2 })], []), 2, "showing it here stops the push");
  assert.equal(roundFor("x:1", [item("x:1")], []), 2);
  assert.equal(roundFor("x:1", [], [record("x:1", { round: 2 })]), 3);
  assert.equal(roundFor("x:1", [item("x:1", { round: 3 })], []), null);
  assert.equal(roundFor("new:1", [], []), 1);
});

test("this device's record keeps only what it should, for as long as it should", () => {
  const now = NOW.getTime();
  assert.deepEqual(parseLocal("not json", now), { ...EMPTY_LOCAL, invite: { shownAt: null, later: 0, until: null } });
  const stored = JSON.stringify({
    surfaced: [record("a:1"), { key: "bad key", dedupeKey: "x", group: "g", at: now, day: "d" }, record("old:1", { at: now - 9 * 86_400_000 })],
    unreported: [{ key: "a:1", round: 1 }],
    snoozes: { "a:1": now + 5000, "gone:1": now - 1, "bad key": now + 5000 },
    invite: { shownAt: 5, later: 2.7, until: "soon" },
  });
  const local = parseLocal(stored, now);
  assert.deepEqual(local.surfaced.map((r) => r.key), ["a:1"], "malformed and week-old records are dropped");
  assert.deepEqual(Object.keys(local.snoozes), ["a:1"]);
  assert.deepEqual(local.invite, { shownAt: 5, later: 2, until: null });
  const report = { key: "b:1", round: 1 } as SurfacedReport;
  const shown = withSurfaced(local, [record("b:1")], [report], now);
  assert.equal(shown.unreported.length, 2);
  assert.deepEqual(withReported(shown, [report]).unreported.map((r) => r.key), ["a:1"]);
  const later = withSnooze(shown, ["b:1"], now + 3600_000);
  assert.equal(later.snoozes["b:1"], now + 3600_000);
  assert.equal(later.surfaced.find((r) => r.key === "b:1")?.snoozedUntil, now + 3600_000, "Later is an answer, not silence");
  assert.equal(prune({ ...local, surfaced: Array.from({ length: 200 }, (_, i) => record(`k:${i}`)) }, now).surfaced.length, 150);
});

const device = (over: Partial<ConnectInput> = {}): ConnectInput => ({ configured: true, cloud: true, supported: true, platform: "android", standalone: false, permission: "default", subscribed: false, ...over });

test("where this device stands, from what the browser says", () => {
  assert.equal(connectState(device({ configured: false })), "unavailable");
  assert.equal(connectState(device({ platform: "ios", standalone: false, supported: false })), "install", "an iPhone in Safari needs the Home Screen first");
  assert.equal(connectState(device({ platform: "ios", standalone: true })), "ask");
  assert.equal(connectState(device({ supported: false })), "unsupported");
  assert.equal(connectState(device({ permission: "denied" })), "denied");
  assert.equal(connectState(device({ permission: "granted", subscribed: false })), "repair");
  assert.equal(connectState(device({ permission: "granted", subscribed: true, registered: false })), "repair", "the server lost it");
  assert.equal(connectState(device({ permission: "granted", subscribed: true })), "connected");
});

test("the invitation is rare: after real use, never in the first minute, and after Maybe later 3, 7, 14, then 30 days", () => {
  const now = NOW.getTime();
  const base = { state: "ask" as const, declined: false, invite: { shownAt: null, later: 0, until: null }, now, openFor: 60_000, engaged: true, wanted: false };
  assert.equal(inviteDue(base), true);
  assert.equal(inviteDue({ ...base, declined: true }), false, "don't ask again means never");
  assert.equal(inviteDue({ ...base, state: "connected" }), false);
  assert.equal(inviteDue({ ...base, state: "denied" }), false, "the browser said no: Settings explains how to change it");
  assert.equal(inviteDue({ ...base, openFor: 10_000 }), false, "not as the app opens");
  assert.equal(inviteDue({ ...base, engaged: false }), false, "not to someone just trying the app");
  assert.equal(inviteDue({ ...base, engaged: false, wanted: true }), true, "unless they asked for device notifications already");
  assert.equal(inviteDue({ ...base, invite: { shownAt: now - 86_400_000, later: 0, until: null } }), false, "shown yesterday and closed: not yet");
  let invite = { shownAt: null as number | null, later: 0, until: null as number | null };
  const days: number[] = [];
  for (let i = 0; i < 5; i++) {
    invite = laterUntil(invite, now);
    days.push(Math.round(((invite.until ?? 0) - now) / 86_400_000));
  }
  assert.deepEqual(days, [3, 7, 14, 30, 30]);
  assert.equal(inviteDue({ ...base, invite: laterUntil({ shownAt: now, later: 0, until: null }, now) }), false);
  assert.equal(inviteDue({ ...base, now: now + 4 * 86_400_000, invite: laterUntil({ shownAt: now, later: 0, until: null }, now) }), true);
});

const hash = "a".repeat(64);
const myDevice = (over: Partial<MyDevice> = {}): MyDevice => ({
  id: "d1", platform: "android", installed: true, createdAt: iso(7), lastSeenAt: iso(7), verifiedAt: null, lastSuccessAt: iso(8), lastFailureAt: null,
  lastFailureClass: null, failures: 0, retiredAt: null, endpointHash: hash, lastDelivery: null, ...over,
});
const guard = (over: Partial<Parameters<typeof diagnose>[0]> = {}) =>
  diagnose({ ...device({ permission: "granted", subscribed: true }), settings: signalSettings({ ...NEW_ACCOUNT_SIGNAL, deliver: true }), endpointHash: hash, devices: [myDevice()], now: NOW, ...over });

test("the checks say what's wrong, in order, and the one thing to do", () => {
  const ok = guard();
  assert.deepEqual(ok.map((c) => [c.id, c.status]), [["enabled", "ok"], ["browser", "ok"], ["device", "ok"], ["deliver", "ok"], ["delivery", "ok"]]);
  assert.equal(firstFix(ok), null);
  assert.equal(firstFix(guard({ settings: signalSettings({ ...NEW_ACCOUNT_SIGNAL, enabled: false }) })), "turn-on");
  assert.equal(firstFix(guard({ permission: "denied" })), "browser-settings");
  assert.equal(firstFix(guard({ permission: "default", subscribed: false })), "connect");
  assert.equal(firstFix(guard({ devices: [] })), "reconnect", "the browser has it, the server doesn't");
  assert.equal(firstFix(guard({ settings: signalSettings({ ...NEW_ACCOUNT_SIGNAL, deliver: false }) })), "allow-device");
  const gone = guard({ devices: [myDevice({ lastFailureAt: iso(10), lastFailureClass: "gone", failures: 1 })] });
  assert.deepEqual([gone.find((c) => c.id === "delivery")?.status, firstFix(gone)], ["warn", "reconnect"]);
  const night = guard({ now: new Date(2026, 11, 4, 23, 0) });
  assert.equal(night.find((c) => c.id === "quiet")?.status, "info");
  assert.equal(parseDevices([{ id: "x", endpointHash: "short", createdAt: iso(7) }, myDevice()]).length, 1, "a device without a proper hash is ignored");
});

const notice = (id: string, over: Partial<NoticeView> = {}): NoticeView => ({
  id, ruleId: id.split(":")[0] as NoticeView["ruleId"], category: "revision", priority: "normal", title: `N ${id}`, body: "", href: "/revision", cta: "Open", dedupeKey: id.split(":")[0], read: false, ...over,
});
const announcement = (id: string, over: Partial<MyAnnouncement> = {}): MyAnnouncement => ({ id, title: `A ${id}`, body: "**Hello**", category: "general", startsAt: iso(9, 0, 3), endsAt: null, active: true, readAt: null, dismissedAt: null, ...over });

test("the centre is one list: what's true now on top, then what reached them, by day", () => {
  const entries = centreEntries({
    notices: [notice("revision-overdue:2026-12-04", { priority: "high" }), notice("habits-pending:2026-12-04", { read: true }), notice("goal-achieved:g1", { kind: "acknowledgement", priority: "low", category: "goals" })],
    feed: [
      item("revision-overdue:2026-12-04", { surfacedAt: iso(7, 30) }),
      item("revision-overdue:2026-12-03", { surfacedAt: iso(7, 30, 3), localDay: "2026-12-03" }),
      item("mistakes-due:2026-11-28", { surfacedAt: new Date(2026, 10, 28, 15).toISOString(), localDay: "2026-11-28" }),
      item("campaign:c1", { kind: "announcement", category: "updates", priority: "normal", title: "New: Focus Mode", surfacedAt: null, createdAt: iso(10) }),
      item("device:d1", { kind: "account", category: "account", readAt: iso(9), surfacedAt: iso(9) }),
      item("test:abc", { kind: "test" }),
    ],
    announcements: [announcement("a1"), announcement("a2", { dismissedAt: iso(10) })],
    unseenResponses: 1,
    now: NOW,
  });
  const ids = entries.map((e) => e.id);
  assert.ok(!ids.includes("event:test:abc"), "tests never appear");
  assert.ok(!ids.includes("announcement:a2"), "dismissed announcements are gone");
  assert.ok(!ids.some((id) => id === "event:revision-overdue:2026-12-04"), "a live notice is one entry, not two");
  const live = entries.find((e) => e.id === "notice:revision-overdue:2026-12-04");
  assert.equal(live?.at, Date.parse(iso(7, 30)), "dated from when it first reached them");
  assert.equal(entries.find((e) => e.id === "event:revision-overdue:2026-12-03")?.read, true, "a past reminder has nothing waiting");
  assert.equal(entries.find((e) => e.id === "event:campaign:c1")?.read, false, "the team's stay unread until read");
  assert.equal(entries.find((e) => e.id === "announcement:a1")?.body, "Hello");

  const all = centreView(entries, "all", NOW);
  assert.deepEqual(all.sections.map((s) => s.id), ["attention", "today", "yesterday", "earlier"]);
  assert.deepEqual(all.sections[0].entries.map((e) => e.id), ["notice:revision-overdue:2026-12-04"]);
  assert.deepEqual(centreView(entries, "unread", NOW).sections.flatMap((s) => s.entries).every((e) => !e.read), true);
  const prep = centreView(entries, "preparation", NOW).sections.flatMap((s) => s.entries.map((e) => e.id));
  assert.ok(prep.includes("notice:goal-achieved:g1") && !prep.includes("event:campaign:c1") && !prep.includes("responses"));
  const updates = centreView(entries, "updates", NOW).sections.flatMap((s) => s.entries.map((e) => e.id));
  assert.deepEqual(updates.sort(), ["announcement:a1", "event:campaign:c1", "event:device:d1", "responses"].sort());
  // The bell: unread notices, the team's unread, new answers; never past reminders.
  assert.equal(bellCount(entries), 2 + 1 + 1 + 1);
  assert.equal(sectionOf({ ...entries[0], read: true }, NOW), "today");
  const important = entries.find((e) => e.id === "event:campaign:c1")!;
  assert.equal(sectionOf({ ...important, priority: "high" }, NOW), "attention", "an important message from the team needs attention");
});

test("another part of the app can publish a banner; anything malformed is refused", () => {
  const got: QueuedSignal[] = [];
  const stop = subscribeSignals((s) => got.push(s));
  assert.equal(publishSignal({ key: "focus:done:1", kind: "timer", source: "focus", title: "Focus interval complete", body: "Time for a break.", href: "https://evil.example", ttlMs: 999_999_999 }, 1000), true);
  assert.equal(publishSignal({ key: "bad key", kind: "timer", source: "focus", title: "x", body: "" }), false);
  assert.equal(publishSignal({ key: "echo:1", kind: "timer", source: "echo", title: "  ", body: "" }), false);
  stop();
  publishSignal({ key: "after:1", kind: "timer", source: "echo", title: "After", body: "" });
  assert.equal(got.length, 1);
  assert.deepEqual([got[0].href, got[0].until], ["/dashboard", 1000 + 600_000], "inside the app, and ten minutes at most");
});

/* ── the invitation to Smart mode, and the dashboard's card ─────── */

const LEGACY_DIGEST: Partial<NotifySettings> = { enabled: true, deliver: true, digest: true, digestHour: 7, quietFrom: 22, quietTo: 7, maxPerDay: 4, minGapMinutes: 45, reminderHour: 18, mutedRules: [], mutedCategories: ["life"] };
const never = { shownAt: null, later: 0, until: null };
const DAY = 86_400_000;

test("Smart mode is offered only to an account on its earlier settings, said as it is now", () => {
  const digest = upgradeOffer(signalSettings({ ...LEGACY_DIGEST }));
  assert.deepEqual(digest, { now: "One summary a day, at 07:00", keep: "Keep my daily summary", summary: true, smart: "Up to 5 a day, only when something is due" });
  assert.equal(upgradeOffer(signalSettings({ ...LEGACY_DIGEST, digestHour: 19 }))?.now, "One summary a day, at 19:00");
  const own = upgradeOffer(signalSettings({ ...LEGACY_DIGEST, digest: false }));
  assert.deepEqual([own?.now, own?.keep, own?.summary], ["Up to 4 a day, whenever something is due", "Keep my current settings", false], "their own most-a-day, never more than it was");
  assert.equal(upgradeOffer(signalSettings({ ...LEGACY_DIGEST, digest: false, maxPerDay: 2 })), null, "two a day or fewer was a choice for few");
  assert.equal(upgradeOffer(signalSettings({ ...LEGACY_DIGEST, enabled: false })), null, "notifications off: nothing to upgrade");
  assert.equal(upgradeOffer(signalSettings({ ...LEGACY_DIGEST, ...NEW_ACCOUNT_SIGNAL })), null, "already on SIGNAL's settings");
  assert.equal(upgradeOffer(signalSettings({ ...LEGACY_DIGEST, ...choosePersonality("essential") })), null);
});

test("switching keeps every other choice: quiet hours, mutes and the earlier digest stay as they were", () => {
  const before = { ...LEGACY_DIGEST, quietFrom: 23 };
  const after = { ...before, ...choosePersonality("smart") };
  assert.deepEqual([after.quietFrom, after.mutedCategories, after.digest, after.digestHour, after.deliver], [23, ["life"], true, 7, true]);
  const s = signalSettings(after);
  assert.deepEqual([s.current, s.summary, s.personality, s.budget], [true, false, "smart", 5]);
});

test("the Smart invitation waits for a calm moment, once, and Not now waits 7, 14, then 30 days", () => {
  const offer = upgradeOffer(signalSettings({ ...LEGACY_DIGEST }));
  const at = NOW.getTime();
  const due = (over: Partial<Parameters<typeof upgradeDue>[0]> = {}) => upgradeDue({ offer, declined: false, state: never, now: at, openFor: UPGRADE_AFTER_MS, ...over });
  assert.equal(due(), true);
  assert.equal(due({ openFor: UPGRADE_AFTER_MS - 1 }), false, "not the moment the app opens");
  assert.equal(due({ declined: true }), false, "Keep my daily summary is an answer");
  assert.equal(due({ offer: null }), false);
  assert.equal(due({ state: { shownAt: at - DAY, later: 0, until: null } }), false, "shown and not answered: not again for a few days");
  assert.equal(due({ state: { shownAt: at - 4 * DAY, later: 0, until: null } }), true);
  let state = upgradeLaterUntil(never, at);
  const waits = [Math.round((state.until! - at) / DAY)];
  for (let i = 0; i < 3; i++) {
    state = upgradeLaterUntil(state, at);
    waits.push(Math.round((state.until! - at) / DAY));
  }
  assert.deepEqual(waits, [7, 14, 30, 30]);
  assert.equal(due({ state: upgradeLaterUntil(never, at) }), false);
  assert.equal(due({ state: upgradeLaterUntil(never, at), now: at + 8 * DAY }), true);
});

const empty = { journal: [], revisions: [], mistakes: [], mocks: [], goals: [], currentAffairs: [], reflections: [], plans: [], habits: [] };

test("something worth a reminder: what the student made, never the template a new account starts with", () => {
  assert.equal(hasUsefulRecord(empty), false);
  assert.equal(hasUsefulRecord({ ...empty, habits: [{ log: {} }, { log: {} }], plans: [{ items: [] }] }), false, "template habits and an empty plan");
  assert.equal(hasUsefulRecord({ ...empty, habits: [{ log: { "2026-12-04": true } }] }), true);
  assert.equal(hasUsefulRecord({ ...empty, plans: [{ items: [{}] }] }), true);
  for (const k of ["journal", "revisions", "mistakes", "mocks", "goals", "currentAffairs", "reflections"] as const) {
    assert.equal(hasUsefulRecord({ ...empty, [k]: [{}] }), true, k);
  }
});

test("the dashboard's card: for a device not connected, after real use, respecting Not now and Don't show again", () => {
  const at = NOW.getTime();
  const card = (over: Partial<Parameters<typeof connectCardDue>[0]> = {}) =>
    connectCardDue({ state: "ask", enabled: true, declined: false, invite: never, now: at, useful: true, deliver: false, disconnected: false, ...over });
  assert.equal(card(), true);
  assert.equal(card({ state: "install" }), true, "an iPhone in Safari is shown how to install");
  assert.equal(card({ useful: false }), false, "a new account waits for its first real record");
  assert.equal(card({ declined: true }), false);
  assert.equal(card({ enabled: false }), false);
  assert.equal(card({ invite: laterUntil(never, at) }), false, "Not now, here or on the invitation");
  assert.equal(card({ invite: laterUntil(never, at), now: at + 4 * DAY }), true);
  for (const state of ["connected", "denied", "unsupported", "unavailable"] as const) assert.equal(card({ state }), false, state);
  assert.equal(card({ state: "repair" }), false, "allowed, not registered, and not wanted: nothing to say");
  assert.equal(card({ state: "repair", deliver: true }), true, "wanted, and the registration went missing");
  assert.equal(card({ state: "repair", deliver: true, disconnected: true }), false, "disconnected here on purpose");
});

test("this device's record keeps the Smart invitation and a deliberate disconnect, and drops anything malformed", () => {
  const at = NOW.getTime();
  const saved = { ...EMPTY_LOCAL, upgrade: upgradeLaterUntil(never, at), disconnectedAt: at };
  const back = parseLocal(JSON.stringify(saved), at);
  assert.deepEqual([back.upgrade.later, back.upgrade.until, back.disconnectedAt], [1, at + 7 * DAY, at]);
  const old = parseLocal(JSON.stringify({ v: 1, invite: { shownAt: 5, later: 1, until: 9 } }), at);
  assert.deepEqual([old.upgrade, old.disconnectedAt, old.invite.later], [never, null, 1], "a record from before keeps its invitation, and starts the rest fresh");
  const junk = parseLocal(JSON.stringify({ upgrade: "soon", disconnectedAt: "yes" }), at);
  assert.deepEqual([junk.upgrade, junk.disconnectedAt], [never, null]);
});

test("the composer says what the rollout means for a broadcast", () => {
  assert.equal(estimateWords({ users: 2, inAppNow: 0, pushUsers: 0, devices: 0, relay: "off" }, true), "In the history of 2 accounts. SIGNAL serves nobody yet, so nobody sees it until it does, and no device notification goes out.");
  assert.equal(estimateWords({ users: 120, inAppNow: 3, pushUsers: 2, devices: 3, relay: "staff" }, true), "In the history of 120 accounts. SIGNAL serves staff only, so 3 accounts see it now; 2 of them on 3 devices.");
  assert.equal(estimateWords({ users: 1, inAppNow: 1, pushUsers: 1, devices: 1, relay: "everyone" }, true), "Reaches 1 account in the app; 1 of them on 1 device.");
  assert.equal(estimateWords({ users: 5, pushUsers: 0, devices: 0 }, false), "Reaches 5 accounts in the app.", "an older database's answer still reads");
});
