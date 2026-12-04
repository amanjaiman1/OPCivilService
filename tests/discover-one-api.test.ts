import { test } from "node:test";
import assert from "node:assert/strict";
import type { AdminDeps } from "@/lib/platform/server/admin-api";
import type { DiscoverRelease } from "@/lib/discover/schema";
import type { AnnouncementOutcome, PreparationKit } from "@/lib/discover/studio-api";
import type { PackageReport } from "@/lib/discover/package-format";
import example from "@/lib/discover/packages/the-next-evolution.discover.json";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER ONE — Release Studio's API, end to end in memory
   The routes Express Studio and the unified publication use, against a
   small model of the database's functions (the real ones are checked
   by npm run test:db and the browser suites): a package is checked
   without storing anything and stored only when nothing blocks it;
   publishing a release that describes itself needs the publisher's
   confirmation; Publish & announce is two operations, and when the
   second fails the release is published once, the failure is said,
   and a retry makes the one campaign live without a second; the
   announcement is paused, resumed and ended from Release Studio by
   those allowed; archiving can end it too; a backup exports it all.
   ════════════════════════════════════════════════════════════════ */

process.env.NEXT_PUBLIC_DISCOVER_MODE = "preview";

const OWNER = "0a000000-0000-4000-8000-000000000001";
const TNC = { key: "the-next-chapter", slug: "the-next-chapter", status: "published", workingState: "draft", firstPr: 86, lastPr: 111 };

type Campaign = { id: string; name: string; status: "draft" | "published" | "paused" | "ended" | "archived"; revision: number; publishedAt: string | null; definition: unknown; audience: unknown; delivery: unknown; priority: string; mode: string; templateKey: string | null; startsAt: null; endsAt: null; linkedAnnouncementId: null; linkedChangelogId: null; lastKey: string | null };

async function harness(permissions?: string[]) {
  const api = await import("@/lib/platform/server/admin-api");
  const roles = await import("@/lib/platform/roles");
  const { PlatformError } = await import("@/lib/platform/server/errors");
  const calls: string[] = [];
  const campaigns = new Map<string, Campaign>();
  const fail = { activate: 0, linkThenLose: false };
  let release: Record<string, unknown> | null = null;
  let n = 0;
  const uuid = () => `5e000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
  const popupBrief = () => {
    const c = release?.popupCampaignId ? campaigns.get(release.popupCampaignId as string) : undefined;
    return c ? { id: c.id, name: c.name, status: c.status, state: stateOf(c) } : null;
  };
  const stateOf = (c: Campaign) => (c.status === "published" ? "live" : c.status);
  const campaignJson = (c: Campaign) => ({ ...c, state: stateOf(c) });
  const detail = () => ({ ...release!, popup: popupBrief(), others: [TNC], revisions: [], history: [] });
  const conflict = (m: string) => new PlatformError(409, "conflict", m);
  const rpc = async <T>(fn: string, a: Record<string, unknown>): Promise<T> => {
    calls.push(fn);
    switch (fn) {
      case "platform_admin_discover_list":
        return { releases: [TNC, ...(release ? [release] : [])], counts: {}, activity: [] } as T;
      case "platform_admin_discover_get":
        if (!release || release.id !== a.p_id) throw new PlatformError(404, "not_found", "No release with that id.");
        return detail() as T;
      case "platform_admin_discover_create": {
        const m = a.p_manifest as DiscoverRelease;
        release = { id: uuid(), key: m.id, slug: m.slug, status: "draft", workingState: "draft", version: 1, currentRevision: null, announceRevision: null, firstPr: m.source.firstPr, lastPr: m.source.lastPr, title: m.title, subtitle: m.subtitle, kind: m.kind, popupCampaignId: null, publishedAt: null, revisedAt: null, archivedAt: null, working: m, current: null };
        return { id: release.id } as T;
      }
      case "platform_admin_discover_save":
        if (a.p_expected_version !== release!.version) throw conflict("stale");
        if (release!.workingState === "review") throw conflict("in review");
        release = { ...release!, working: a.p_manifest, version: (release!.version as number) + 1 };
        return detail() as T;
      case "platform_admin_discover_action": {
        if (a.p_expected_version !== release!.version) throw conflict("stale");
        const next = a.p_action === "submit" ? { workingState: "review", status: release!.status === "draft" ? "review" : release!.status } : a.p_action === "return" ? { workingState: "draft" } : { status: "archived", workingState: "draft", archivedAt: new Date().toISOString() };
        release = { ...release!, ...next, version: (release!.version as number) + 1 };
        return detail() as T;
      }
      case "platform_admin_discover_publish":
        if (a.p_expected_version !== release!.version) throw conflict("stale");
        release = { ...release!, status: "published", workingState: "draft", currentRevision: ((release!.currentRevision as number) ?? 0) + 1, current: a.p_manifest, publishedAt: new Date().toISOString(), version: (release!.version as number) + 1 };
        return detail() as T;
      case "platform_admin_discover_link_popup": {
        if (release!.status !== "published") throw new PlatformError(400, "invalid", "Publish the release before creating its announcement.");
        if (a.p_expected_version !== release!.version) throw conflict("stale");
        const linked = release!.popupCampaignId ? campaigns.get(release!.popupCampaignId as string) : undefined;
        if (linked && linked.status !== "archived") throw conflict("This release already has an announcement campaign.");
        const f = a.p_fields as Record<string, unknown>;
        const c: Campaign = { id: uuid(), name: String(f.name), status: "draft", revision: 1, publishedAt: null, definition: f.definition, audience: f.audience, delivery: f.delivery, priority: String(f.priority), mode: String(f.mode), templateKey: String(f.templateKey), startsAt: null, endsAt: null, linkedAnnouncementId: null, linkedChangelogId: null, lastKey: null };
        campaigns.set(c.id, c);
        release = { ...release!, popupCampaignId: c.id, version: (release!.version as number) + 1 };
        if (fail.linkThenLose) {
          fail.linkThenLose = false;
          throw new Error("The connection dropped.");
        }
        return { ...detail(), campaign: campaignJson(c) } as T;
      }
      case "platform_admin_popup_get": {
        const c = campaigns.get(a.p_id as string);
        if (!c) throw new PlatformError(404, "not_found", "No campaign with that id.");
        return campaignJson(c) as T;
      }
      case "platform_admin_popup_save": {
        const c = campaigns.get(a.p_id as string)!;
        if (a.p_expected_revision !== c.revision) throw conflict("stale campaign");
        const f = a.p_fields as Record<string, unknown>;
        Object.assign(c, { definition: f.definition, audience: f.audience, delivery: f.delivery, revision: c.revision + 1 });
        return campaignJson(c) as T;
      }
      case "platform_admin_popup_action": {
        const c = campaigns.get(a.p_id as string)!;
        if (a.p_key && c.lastKey === a.p_key) return { ...campaignJson(c), repeat: true } as T;
        if (fail.activate > 0 && (a.p_action === "publish" || a.p_action === "resume" || a.p_action === "redistribute")) {
          fail.activate--;
          throw new PlatformError(400, "invalid", "Every popup is paused in Popup Studio right now.");
        }
        if (a.p_expected_revision !== c.revision) throw conflict("stale campaign");
        const to = { publish: "published", redistribute: "published", pause: "paused", resume: "published", end: "ended" }[a.p_action as string];
        if (!to) throw new PlatformError(400, "invalid", "Unknown action.");
        if (a.p_action === "publish" && c.status !== "draft") throw new PlatformError(400, "invalid", "Only a draft can be published.");
        Object.assign(c, { status: to, lastKey: (a.p_key as string) ?? null, publishedAt: c.publishedAt ?? new Date().toISOString() });
        return campaignJson(c) as T;
      }
      case "platform_admin_discover_revision":
        return { revision: 1, kind: "release", fingerprint: "0".repeat(16), createdAt: new Date().toISOString(), manifest: release!.current, snapshot: { format: 1 } } as T;
      default:
        return {} as T;
    }
  };
  const deps: AdminDeps = {
    verify: async (token) => (token === "t-owner" || token === "t-admin" ? { id: OWNER, email: `${token}@example.com` } : null),
    whoami: async () => ({ role: "super_admin", permissions: (permissions ?? roles.permissionsFor("super_admin")) as never }),
    rpc,
    setBan: async () => undefined,
    signScreenshot: async () => null,
    revalidate: () => undefined,
    allowMutation: () => true,
  };
  const call = async <T = unknown>(method: string, path: string, body?: unknown) => {
    const headers: Record<string, string> = { "sec-fetch-site": "same-origin", authorization: "Bearer t-owner" };
    if (body !== undefined) headers["content-type"] = "application/json";
    const res = await api.handleAdminRequest(new Request(`https://doordie.example/api/admin/${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), path.split("?")[0].split("/"), deps);
    const json = (await res.json()) as { data?: T; error?: string };
    return { status: res.status, data: json.data as T, error: json.error };
  };
  return { call, calls, campaigns, fail, release: () => release };
}

/** Creates the example as a draft, previews it (its fingerprint) and returns what publishing needs. */
async function prepared(h: Awaited<ReturnType<typeof harness>>) {
  const made = await h.call<{ id: string; version: number; check: { fingerprint: string } }>("POST", "releases", { source: "package", package: example });
  assert.equal(made.status, 200, made.error);
  return made.data;
}

test("a package is checked without storing anything, and stored only when nothing blocks it", async () => {
  const h = await harness();
  const checked = await h.call<PackageReport>("POST", "releases/package/check", { package: example });
  assert.equal(checked.status, 200);
  assert.equal(checked.data.ok, true, JSON.stringify(checked.data.issues));
  assert.ok(!h.calls.includes("platform_admin_discover_create"), "checking stored something");
  const bad = structuredClone(example) as typeof example;
  (bad.release.chapters[0].actions[0] as { destination: string }).destination = "nowhere";
  const refused = await h.call("POST", "releases", { source: "package", package: bad });
  assert.equal(refused.status, 400);
  assert.match(refused.error ?? "", /doesn't recognise/);
  assert.ok(!h.calls.includes("platform_admin_discover_create"), "a package that doesn't pass made a draft");
  const made = await prepared(h);
  assert.ok(h.calls.includes("platform_admin_discover_create"));
  const stored = h.release()!.working as DiscoverRelease;
  assert.equal(stored.definitions?.features.length, 4, "the package's improvements are stored with the release");
  assert.equal(stored.announcement.invitation?.headline, "Room to grow.");
  assert.equal(made.check.fingerprint.length, 16);
});

test("publishing what a release describes itself needs the publisher's confirmation", async () => {
  const h = await harness();
  const made = await prepared(h);
  const submitted = await h.call<{ version: number }>("POST", `releases/${made.id}/actions`, { action: "submit", expectedVersion: made.version });
  const body = { kind: "release", fingerprint: made.check.fingerprint, expectedVersion: submitted.data.version, confirm: "The Next Evolution" };
  const without = await h.call("POST", `releases/${made.id}/publish`, body);
  assert.equal(without.status, 400);
  assert.match(without.error ?? "", /merged and live/);
  assert.ok(!h.calls.includes("platform_admin_discover_publish"));
  const ok = await h.call<{ announcement: unknown }>("POST", `releases/${made.id}/publish`, { ...body, factsConfirmed: true });
  assert.equal(ok.status, 200, ok.error);
  assert.equal(ok.data.announcement, null, "Publish release only announces nothing");
  assert.equal(h.campaigns.size, 0);
});

test("Publish & announce: one campaign, live; when the announcement fails, the release is published once and the retry runs only the rest", async () => {
  const h = await harness();
  const made = await prepared(h);
  const submitted = await h.call<{ version: number }>("POST", `releases/${made.id}/actions`, { action: "submit", expectedVersion: made.version });
  h.fail.activate = 1;
  const words = { headline: "Room to grow.", message: "Goals, habits and plans, one view at a time.", action: "Explore what's new", appearance: "calm", audience: "active", timing: "safe_moment" };
  const res = await h.call<{ status: string; announcement: AnnouncementOutcome }>("POST", `releases/${made.id}/publish`, {
    kind: "release",
    fingerprint: made.check.fingerprint,
    expectedVersion: submitted.data.version,
    confirm: "The Next Evolution",
    factsConfirmed: true,
    announce: { invitation: words, key: "7a000000-0000-4000-8000-000000000001" },
  });
  assert.equal(res.status, 200, res.error);
  assert.equal(h.release()!.status, "published");
  assert.equal(res.data.announcement.state, "failed", "the failure is said");
  assert.equal(res.data.announcement.failed, "activate");
  assert.match(res.data.announcement.message ?? "", /paused/);
  assert.equal(res.data.announcement.campaign?.status, "draft", "as Popup Studio has it: a draft, never shown as active");
  assert.equal(h.campaigns.size, 1);
  const [campaign] = [...h.campaigns.values()];
  const def = campaign.definition as { content: { headline: string; subtitle: string }; actions: { primary: { label: string; target: string } }; design: { icon: string } };
  assert.equal(def.content.headline, "Room to grow.");
  assert.equal(def.actions.primary.target, "discover");
  assert.equal(def.design.icon, "compass", "the calm look");
  assert.deepEqual(campaign.audience, { type: "active", days: 30 });
  assert.equal((campaign.delivery as { interrupt: string }).interrupt, "safe_moment");

  // Retry: no second publication, no second campaign.
  const publishes = h.calls.filter((c) => c === "platform_admin_discover_publish").length;
  const retry = await h.call<AnnouncementOutcome>("POST", `releases/${made.id}/announcement`, { activate: true, key: "7a000000-0000-4000-8000-000000000002" });
  assert.equal(retry.status, 200, retry.error);
  assert.equal(retry.data.state, "active");
  assert.equal(h.calls.filter((c) => c === "platform_admin_discover_publish").length, publishes, "the release was published again");
  assert.equal(h.campaigns.size, 1, "a second campaign");
  assert.equal(h.calls.filter((c) => c === "platform_admin_discover_link_popup").length, 1);
  // Retrying once more is harmless: it's live already.
  const again = await h.call<AnnouncementOutcome>("POST", `releases/${made.id}/announcement`, { activate: true });
  assert.equal(again.data.state, "active");
  assert.equal(h.campaigns.size, 1);
});

test("an answer lost after the campaign was made is reconciled with what the database holds", async () => {
  const h = await harness();
  const made = await prepared(h);
  const submitted = await h.call<{ version: number }>("POST", `releases/${made.id}/actions`, { action: "submit", expectedVersion: made.version });
  await h.call("POST", `releases/${made.id}/publish`, { kind: "release", fingerprint: made.check.fingerprint, expectedVersion: submitted.data.version, confirm: "The Next Evolution", factsConfirmed: true });
  h.fail.linkThenLose = true;
  const out = await h.call<AnnouncementOutcome>("POST", `releases/${made.id}/announcement`, { activate: true });
  assert.equal(out.status, 200, out.error);
  assert.equal(out.data.state, "active", "the campaign that was made is the one made live");
  assert.equal(h.campaigns.size, 1);
});

test("the announcement is paused, resumed and ended from Release Studio, only by those allowed", async () => {
  const h = await harness();
  const made = await prepared(h);
  const submitted = await h.call<{ version: number }>("POST", `releases/${made.id}/actions`, { action: "submit", expectedVersion: made.version });
  const pub = await h.call<{ announcement: AnnouncementOutcome }>("POST", `releases/${made.id}/publish`, { kind: "release", fingerprint: made.check.fingerprint, expectedVersion: submitted.data.version, confirm: "The Next Evolution", factsConfirmed: true, announce: true });
  assert.equal(pub.data.announcement.state, "active");
  for (const [action, state] of [
    ["pause", "paused"],
    ["resume", "active"],
    ["end", "ended"],
    ["redistribute", "active"],
  ] as const) {
    const r = await h.call<AnnouncementOutcome>("POST", `releases/${made.id}/announcement/action`, { action });
    assert.equal(r.status, 200, `${action}: ${r.error}`);
    assert.equal(r.data.state, state, action);
  }
  const view = await h.call<{ campaign: { status: string }; invitation: { headline: string }; readable: boolean }>("GET", `releases/${made.id}/announcement`);
  assert.equal(view.data.campaign.status, "published");
  assert.equal(view.data.invitation.headline, "Room to grow.");
  assert.equal((await h.call("POST", `releases/${made.id}/announcement/action`, { action: "explode" })).status, 400);

  // Someone who may publish releases but not campaigns: the release, never the announcement.
  const roles = await import("@/lib/platform/roles");
  const limited = await harness(roles.permissionsFor("super_admin").filter((p) => p !== "popups.publish"));
  const m2 = await prepared(limited);
  const s2 = await limited.call<{ version: number }>("POST", `releases/${m2.id}/actions`, { action: "submit", expectedVersion: m2.version });
  const p2 = await limited.call<{ announcement: AnnouncementOutcome }>("POST", `releases/${m2.id}/publish`, { kind: "release", fingerprint: m2.check.fingerprint, expectedVersion: s2.data.version, confirm: "The Next Evolution", factsConfirmed: true, announce: true });
  assert.equal(p2.status, 200);
  assert.equal(p2.data.announcement.state, "draft", "ready as a draft, not live");
  assert.match(p2.data.announcement.message ?? "", /popups\.publish/);
  assert.equal((await limited.call("POST", `releases/${m2.id}/announcement/action`, { action: "pause" })).status, 403);
  const none = await harness(roles.permissionsFor("super_admin").filter((p) => p !== "popups.manage" && p !== "popups.publish"));
  const m3 = await prepared(none);
  const s3 = await none.call<{ version: number }>("POST", `releases/${m3.id}/actions`, { action: "submit", expectedVersion: m3.version });
  const p3 = await none.call<{ announcement: AnnouncementOutcome }>("POST", `releases/${m3.id}/publish`, { kind: "release", fingerprint: m3.check.fingerprint, expectedVersion: s3.data.version, confirm: "The Next Evolution", factsConfirmed: true, announce: true });
  assert.equal(p3.data.announcement.state, "failed");
  assert.equal(none.campaigns.size, 0, "no campaign without popups.manage");
});

test("archiving can end the announcement too; a backup exports everything; replacing keeps the identity", async () => {
  const h = await harness();
  const made = await prepared(h);
  // Replacing a draft's package: checked against the others, then saved.
  const replaced = structuredClone(example) as typeof example;
  replaced.release.subtitle = "Goals, habits and plans, each with a place of its own.";
  const r1 = await h.call<{ version: number; working: DiscoverRelease }>("POST", `releases/${made.id}/package`, { package: replaced, expectedVersion: made.version });
  assert.equal(r1.status, 200, r1.error);
  assert.equal(r1.data.working.subtitle, replaced.release.subtitle);
  const submitted = await h.call<{ version: number; check?: unknown }>("POST", `releases/${made.id}/actions`, { action: "submit", expectedVersion: r1.data.version });
  const inReview = await h.call("POST", `releases/${made.id}/package`, { package: replaced, expectedVersion: submitted.data.version });
  assert.equal(inReview.status, 409, "a release in review isn't replaced");
  const current = await h.call<{ check: { fingerprint: string }; version: number }>("GET", `releases/${made.id}`);
  const pub = await h.call<{ announcement: AnnouncementOutcome }>("POST", `releases/${made.id}/publish`, { kind: "release", fingerprint: current.data.check.fingerprint, expectedVersion: current.data.version, confirm: "The Next Evolution", factsConfirmed: true, announce: true });
  assert.equal(pub.status, 200, pub.error);
  // Published: a package for another release can't replace it.
  const other = structuredClone(example) as typeof example;
  other.release.id = other.release.slug = "something-else";
  const refused = await h.call("POST", `releases/${made.id}/package/check`, { package: other });
  assert.equal(refused.status, 200);
  assert.ok((refused.data as PackageReport).issues.some((i) => /keeps its id and address/.test(i.message)));
  // A backup.
  const backup = await h.call<{ format: string; release: DiscoverRelease; backup: { publication: { status: string }; announcement: { status: string } } }>("GET", `releases/${made.id}/package`);
  assert.equal(backup.data.format, "doordie.discover-package");
  assert.equal(backup.data.release.status, "draft");
  assert.equal(backup.data.release.definitions?.features.length, 4);
  assert.equal(backup.data.backup.publication.status, "published");
  assert.equal(backup.data.backup.announcement.status, "published");
  // Archive, ending the announcement.
  const now = await h.call<{ version: number }>("GET", `releases/${made.id}`);
  const archived = await h.call<{ announcement: AnnouncementOutcome }>("POST", `releases/${made.id}/actions`, { action: "archive", expectedVersion: now.data.version, reason: "Replaced by the next release", endAnnouncement: true });
  assert.equal(archived.status, 200, archived.error);
  assert.equal(archived.data.announcement.state, "ended");
  assert.equal([...h.campaigns.values()][0].status, "ended");
});

test("the preparation kit comes from the server, with the releases a new range must follow", async () => {
  const h = await harness();
  const kit = await h.call<PreparationKit>("GET", "releases/kit");
  assert.equal(kit.status, 200, kit.error);
  assert.equal(kit.data.formatVersion, 1);
  assert.equal(kit.data.example.fileName, "the-next-evolution.discover.json");
  assert.deepEqual(kit.data.releases.map((r) => r.key), ["the-next-chapter"]);
  assert.match(kit.data.instructions, /\{\{FROM\}\}/);
});
