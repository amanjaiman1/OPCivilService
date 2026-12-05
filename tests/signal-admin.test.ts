import { test } from "node:test";
import assert from "node:assert/strict";
import { parseEmailList, parseSignalAction, parseSignalAudience, parseSignalCampaign } from "@/lib/platform/validate";
import { acceptanceRate, audienceSummary, formatSeconds, schedulerHealth, schedulers } from "@/lib/signal/admin";

/* The Admin Center's side of SIGNAL: what a notification from the team may
   be, who it may be for, and how the Control Room reads its figures. The
   database checks all of it again (tests/signal-db.test.ts). */

const errorOf = (p: { ok: boolean; error?: string }) => (p.ok ? null : p.error);

test("a notification from the team is short, clear and goes somewhere in the app", () => {
  const ok = parseSignalCampaign({ title: "New: Focus Mode", body: "Choose a task, set a timer, study.", href: "/dashboard", push: true, audience: { kind: "staff" } });
  assert.ok(ok.ok);
  if (!ok.ok) return;
  assert.deepEqual([ok.value.actionLabel, ok.value.category, ok.value.expiresDays, ok.value.push], ["Open", "general", 7, true]);
  assert.match(errorOf(parseSignalCampaign({ title: "Hi", body: "Hello there" })) ?? "", /3 to 80/);
  assert.match(errorOf(parseSignalCampaign({ title: "Hello", body: "x".repeat(241) })) ?? "", /3 to 240/);
  assert.match(errorOf(parseSignalCampaign({ title: "Hello", body: "Hello there", category: "sale" })) ?? "", /Unknown category/);
  assert.match(errorOf(parseSignalCampaign({ title: "Hello", body: "Hello there", push: "yes" })) ?? "", /on or off/);
  assert.match(errorOf(parseSignalCampaign({ title: "Hello", body: "Hello there", expiresDays: 90 })) ?? "", /1 to 30 days/);
  assert.equal(errorOf(parseSignalCampaign([])), "Expected JSON.");
});

test("an audience is one of five kinds, checked and bounded", () => {
  assert.deepEqual(parseSignalAudience({ kind: "everyone", extra: 1 }), { ok: true, value: { kind: "everyone" } });
  const id = "0b5c1f0e-8a52-4c3e-9d0e-3f6a2b1c4d5e";
  assert.deepEqual(parseSignalAudience({ kind: "selected", users: [id, id] }), { ok: true, value: { kind: "selected", users: [id] } });
  assert.match(errorOf(parseSignalAudience({ kind: "selected", users: [id, "nope"] })) ?? "", /isn't valid/);
  assert.match(errorOf(parseSignalAudience({ kind: "selected", users: [] })) ?? "", /1 and 500/);
  assert.match(errorOf(parseSignalAudience({ kind: "platform", platforms: ["android", "beos"] })) ?? "", /platform/);
  assert.deepEqual(parseSignalAudience({ kind: "active", days: 14 }), { ok: true, value: { kind: "active", days: 14 } });
  assert.match(errorOf(parseSignalAudience({ kind: "active", days: 0 })) ?? "", /1 and 90/);
  assert.match(errorOf(parseSignalAudience({ kind: "admins" })) ?? "", /Unknown audience/);
});

test("sending, scheduling and withdrawing say exactly what they mean", () => {
  assert.deepEqual(parseSignalAction({ action: "publish" }), { ok: true, value: { action: "publish", at: null, confirm: null } });
  assert.match(errorOf(parseSignalAction({ action: "schedule" })) ?? "", /when/);
  const at = new Date(Date.now() + 3600_000).toISOString();
  assert.deepEqual(parseSignalAction({ action: "schedule", at, confirm: 120 }), { ok: true, value: { action: "schedule", at, confirm: 120 } });
  assert.match(errorOf(parseSignalAction({ action: "publish", confirm: "120" })) ?? "", /Type the number/);
  assert.equal(errorOf(parseSignalAction({ action: "delete" })), "Unknown action.");
  assert.deepEqual(parseEmailList({ emails: " A@Example.com, b@example.com\na@example.com " }), { ok: true, value: ["a@example.com", "b@example.com"] });
  assert.match(errorOf(parseEmailList({ emails: "not-an-email" })) ?? "", /isn't an email/);
  assert.match(errorOf(parseEmailList({ emails: Array.from({ length: 501 }, (_, i) => `s${i}@example.com`) })) ?? "", /500/);
});

test("the Control Room reads its figures honestly", () => {
  assert.equal(acceptanceRate({ accepted: 0, failed: 0, expired: 0, cancelled: 4, displayed: 0, opened: 0 }), null, "nothing finished: no rate, not 0% or 100%");
  assert.equal(acceptanceRate({ accepted: 90, failed: 5, expired: 5, cancelled: 40, displayed: 60, opened: 10 }), 0.9);
  const now = Date.parse("2026-12-04T10:00:00Z");
  const beat = (source: string, minutesAgo: number) => ({ source, lastRunAt: new Date(now - minutesAgo * 60_000).toISOString(), runs: 10, result: {} });
  assert.equal(schedulerHealth(beat("supabase", 3), now), "ok");
  assert.equal(schedulerHealth(beat("supabase", 15), now), "late");
  assert.equal(schedulerHealth(beat("supabase", 60), now), "stale");
  assert.equal(schedulerHealth(beat("github", 30), now), "ok", "GitHub's schedule is often late");
  assert.equal(schedulerHealth(undefined, now), "never");
  assert.deepEqual(schedulers([beat("legacy", 1), beat("manual", 1), beat("cleanup", 1), beat("supabase", 1)]).map((s) => [s.source, Boolean(s.heartbeat)]), [
    ["supabase", true],
    ["github", false],
    ["vercel", false],
    ["manual", true],
  ]);
  assert.equal(formatSeconds(null), "none yet");
  assert.equal(formatSeconds(4.2), "4 s");
  assert.equal(formatSeconds(600), "10 min");
  assert.equal(audienceSummary({ kind: "platform", platforms: ["ios", "android"] }), "Accounts with a device on iPhone and iPad, Android");
});
