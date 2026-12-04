import { test } from "node:test";
import assert from "node:assert/strict";
import { echoAvailable, type EchoRollout } from "@/components/echo/availability";
import type { AccountMode } from "@/lib/account/session";
import { closedContext, describeAvailability, isPlainlyAvailable, offersAction, resolveAvailability, type Availability, type AvailabilityContext } from "@/lib/discover/availability";
import { actionAvailability, SURFACE_REQUIREMENTS } from "@/lib/discover/integration";
import { FEATURE_INVENTORY, featureEntry } from "@/lib/discover/inventory";
import type { AvailabilityRequirement } from "@/lib/discover/schema";
import { claimIssues } from "@/lib/discover/validate";
import type { FeatureAccess, FeatureKey } from "@/lib/features";
import { focusAvailable, type FocusRollout } from "@/lib/focus/availability";
import { PLATFORM_ROLES, permissionsFor } from "@/lib/platform/roles";
import type { RuntimeFeatures } from "@/lib/runtime-features";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — availability
   Discover says a feature is there only when the app itself would
   offer it: the same build switches, runtime controls and access
   provider, combined the same way, and never more. Every scenario the
   release has to describe is here, then the Echo and Focus rules are
   compared with the providers' own formulas over every combination.
   ════════════════════════════════════════════════════════════════ */

const everyone: FeatureAccess = { has: () => true, source: "test-everyone" };
const without = (...missing: FeatureKey[]): FeatureAccess => ({ has: (f) => !missing.includes(f), source: "test-restricted" });
const rt = (o: { focus?: boolean; workspace?: boolean; typed?: boolean; voice?: boolean; execution?: boolean } = {}): RuntimeFeatures => ({
  focus: o.focus ?? false,
  echo: { workspace: o.workspace ?? false, typed: o.typed ?? false, voice: o.voice ?? false, execution: o.execution ?? false },
  recovery: 0,
});

function ctx(over: Partial<AvailabilityContext> & { mode: AccountMode | null }): AvailabilityContext {
  const mode = over.mode;
  return {
    viewer: mode === "demo" ? "demo" : mode === null ? "public" : "student",
    accountId: mode === null ? null : mode === "demo" ? "demo" : "11111111-1111-4111-8111-111111111111",
    access: mode === null ? null : everyone,
    runtime: { features: rt(), known: mode !== "cloud", server: mode === "cloud" },
    build: { echoWorkspace: false, echoForAccounts: false, echoVoice: false, focus: false, focusForAccounts: false },
    device: { echoVoice: "unknown" },
    permissions: null,
    ...over,
  };
}

const usable = (a: Availability) => a.state === "available" || a.state === "demo";
const r = (req: AvailabilityRequirement, c: AvailabilityContext) => resolveAvailability(req, c);

test("the demo account: what the build offers the demo, kept in the demo", () => {
  const demo = ctx({ mode: "demo", build: { echoWorkspace: echoAvailable("demo", "demo"), echoForAccounts: echoAvailable("cloud", "demo"), echoVoice: false, focus: focusAvailable("demo", "demo"), focusForAccounts: focusAvailable("cloud", "demo") } });
  assert.deepEqual(r({ kind: "echo", input: "workspace" }, demo), { state: "demo" });
  assert.deepEqual(r({ kind: "focus" }, demo), { state: "demo" });
  assert.deepEqual(r({ kind: "feature", feature: "diary" }, demo), { state: "demo" });
  assert.deepEqual(r({ kind: "echo", input: "voice" }, demo), { state: "unreleased" }, "no voice in a build without it");
  assert.equal(r({ kind: "permission", permission: "recovery.manage" }, { ...demo, permissions: ["recovery.manage"] }).state, "role-restricted", "the demo never holds a role");
});

test("a registered student, with Echo and Focus switched on for the account", () => {
  const on = ctx({ mode: "cloud", runtime: { features: rt({ focus: true, workspace: true, typed: true, voice: true }), known: true, server: true }, build: { echoWorkspace: true, echoForAccounts: true, echoVoice: true, focus: true, focusForAccounts: true }, device: { echoVoice: "supported" } });
  assert.deepEqual(r({ kind: "echo", input: "typed" }, on), { state: "available", actionable: true });
  assert.deepEqual(r({ kind: "echo", input: "voice" }, on), { state: "available", actionable: true });
  assert.deepEqual(r({ kind: "focus" }, on), { state: "available", actionable: true });
  assert.deepEqual(r({ kind: "background" }, on), { state: "available", actionable: false });
});

test("a restricted student: a feature the access provider withholds is never offered", () => {
  const restricted = ctx({ mode: "cloud", access: without("diary", "echo", "focus"), runtime: { features: rt({ focus: true, workspace: true, typed: true }), known: true, server: true }, build: { echoWorkspace: true, echoForAccounts: true, echoVoice: false, focus: true, focusForAccounts: true } });
  for (const req of [{ kind: "feature", feature: "diary" }, { kind: "echo", input: "typed" }, { kind: "focus" }] as AvailabilityRequirement[]) {
    assert.deepEqual(r(req, restricted), { state: "eligible-accounts", need: "eligibility" }, JSON.stringify(req));
  }
  assert.ok(usable(r({ kind: "feature", feature: "goals" }, restricted)));
});

test("a staff account: Admin Center permissions only as the server reports them", () => {
  for (const role of PLATFORM_ROLES) {
    const staff = ctx({ mode: "cloud", permissions: permissionsFor(role) });
    assert.equal(r({ kind: "permission", permission: "admin.access" }, staff).state, "available", role);
    assert.equal(r({ kind: "permission", permission: "recovery.manage" }, staff).state, role === "super_admin" ? "available" : "role-restricted", role);
    // Release Studio's (Phase 03, in TypeScript and SQL together): only a Super Admin publishes; Admins prepare.
    assert.equal(r({ kind: "permission", permission: "releases.publish" }, staff).state, role === "super_admin" ? "available" : "role-restricted", role);
    assert.equal(r({ kind: "permission", permission: "releases.manage" }, staff).state, role === "moderator" ? "role-restricted" : "available", role);
  }
  const student = ctx({ mode: "cloud" });
  assert.equal(r({ kind: "permission", permission: "admin.access" }, student).state, "role-restricted", "no permissions, no Admin Center");
});

test("Echo switched off by the team: not on for this account, never available", () => {
  const off = ctx({ mode: "cloud", runtime: { features: rt({ workspace: false, typed: true, voice: true }), known: true, server: true }, build: { echoWorkspace: true, echoForAccounts: true, echoVoice: true, focus: true, focusForAccounts: true } });
  for (const input of ["workspace", "typed", "voice"] as const) assert.deepEqual(r({ kind: "echo", input }, off), { state: "admin-disabled" }, input);
});

test("typed-only Echo, and English voice switched off or not built", () => {
  const typedOnly = ctx({ mode: "cloud", runtime: { features: rt({ workspace: true, typed: true, voice: false }), known: true, server: true }, build: { echoWorkspace: true, echoForAccounts: true, echoVoice: true, focus: false, focusForAccounts: false }, device: { echoVoice: "supported" } });
  assert.ok(isPlainlyAvailable(r({ kind: "echo", input: "typed" }, typedOnly)));
  assert.ok(isPlainlyAvailable(r({ kind: "echo", input: "workspace" }, typedOnly)));
  assert.deepEqual(r({ kind: "echo", input: "voice" }, typedOnly), { state: "admin-disabled" });
  const noVoiceBuild = { ...typedOnly, runtime: { ...typedOnly.runtime, features: rt({ workspace: true, typed: true, voice: true }) }, build: { ...typedOnly.build, echoVoice: false } };
  assert.deepEqual(r({ kind: "echo", input: "voice" }, noVoiceBuild), { state: "unreleased" });
  const voiceOnly = { ...typedOnly, runtime: { ...typedOnly.runtime, features: rt({ workspace: true, typed: false, voice: true }) } };
  assert.deepEqual(r({ kind: "echo", input: "typed" }, voiceOnly), { state: "admin-disabled" });
  assert.ok(usable(r({ kind: "echo", input: "workspace" }, voiceOnly)), "the workspace opens for voice alone, as the provider allows");
});

test("a device that can't run speech: voice is unsupported there; unknown means checked first", () => {
  const base = ctx({ mode: "cloud", runtime: { features: rt({ workspace: true, typed: true, voice: true }), known: true, server: true }, build: { echoWorkspace: true, echoForAccounts: true, echoVoice: true, focus: false, focusForAccounts: false } });
  assert.deepEqual(r({ kind: "echo", input: "voice" }, { ...base, device: { echoVoice: "unsupported" } }), { state: "device-unsupported" });
  const unknown = r({ kind: "echo", input: "voice" }, base);
  assert.deepEqual(unknown, { state: "available", actionable: true, deviceCheck: true });
  assert.equal(isPlainlyAvailable(unknown), false, "never said plainly before the device is known");
  assert.ok(isPlainlyAvailable(r({ kind: "echo", input: "typed" }, { ...base, device: { echoVoice: "unsupported" } })), "typed entry doesn't depend on the device");
});

test("Focus switched off, not built, and on a local-only account", () => {
  const build = { echoWorkspace: false, echoForAccounts: false, echoVoice: false, focus: true, focusForAccounts: true };
  assert.deepEqual(r({ kind: "focus" }, ctx({ mode: "cloud", build, runtime: { features: rt({ focus: false }), known: true, server: true } })), { state: "admin-disabled" });
  assert.deepEqual(r({ kind: "focus" }, ctx({ mode: "cloud", build: { ...build, focus: false, focusForAccounts: false }, runtime: { features: rt({ focus: true }), known: true, server: true } })), { state: "unreleased" });
  assert.deepEqual(r({ kind: "focus" }, ctx({ mode: "local", build })), { state: "available", actionable: true }, "a local account follows the build");
});

test("before the server answers, nothing gated is offered (fails closed)", () => {
  const pending = ctx({ mode: "cloud", runtime: { features: rt({ focus: true, workspace: true, typed: true }), known: false, server: true }, build: { echoWorkspace: true, echoForAccounts: true, echoVoice: true, focus: true, focusForAccounts: true } });
  assert.deepEqual(r({ kind: "focus" }, pending), { state: "pending" });
  assert.deepEqual(r({ kind: "echo", input: "typed" }, pending), { state: "pending" });
  assert.equal(offersAction(r({ kind: "focus" }, pending)), false);
  assert.deepEqual(r({ kind: "teleport" } as unknown as AvailabilityRequirement, pending), { state: "unreleased" }, "an unknown requirement is unavailable");
  const closed = closedContext();
  for (const f of FEATURE_INVENTORY) assert.ok(!usable(r(f.availability, closed)) || f.availability.kind === "public" || f.availability.kind === "background", f.id);
});

test("the public page: account features need an account; Echo and Focus are only ever 'rolling out'", () => {
  const visitor = ctx({ mode: null, build: { echoWorkspace: false, echoForAccounts: true, echoVoice: true, focus: false, focusForAccounts: true } });
  assert.deepEqual(r({ kind: "feature", feature: "diary" }, visitor), { state: "eligible-accounts", need: "sign-in" });
  assert.deepEqual(r({ kind: "echo", input: "typed" }, visitor), { state: "eligible-accounts", need: "eligibility" });
  assert.deepEqual(r({ kind: "focus" }, visitor), { state: "eligible-accounts", need: "eligibility" });
  assert.deepEqual(r({ kind: "public" }, visitor), { state: "available", actionable: true });
  const productionDefaults = ctx({ mode: null });
  assert.deepEqual(r({ kind: "echo", input: "typed" }, productionDefaults), { state: "unreleased" }, "a build without Echo for accounts doesn't advertise it");
  assert.deepEqual(r({ kind: "focus" }, productionDefaults), { state: "unreleased" });
});

test("Echo: Discover agrees with the provider's own rule for every combination", () => {
  const modes: AccountMode[] = ["cloud", "local", "demo"];
  const rollouts: EchoRollout[] = ["on", "demo", "off"];
  let checked = 0;
  for (const mode of modes)
    for (const rollout of rollouts)
      for (const voiceOffered of [true, false])
        for (const known of [true, false])
          for (let bits = 0; bits < 8; bits++) {
            const features = rt({ workspace: Boolean(bits & 1), typed: Boolean(bits & 2), voice: Boolean(bits & 4) });
            const c = ctx({ mode, runtime: { features, known: mode !== "cloud" || known, server: mode === "cloud" }, build: { echoWorkspace: echoAvailable(mode, rollout), echoForAccounts: echoAvailable("cloud", rollout), echoVoice: voiceOffered, focus: false, focusForAccounts: false }, device: { echoVoice: "supported" } });
            // components/echo/echo-provider.tsx, as written there.
            const runtime = c.runtime;
            const built = Boolean(c.accountId) && echoAvailable(mode, rollout) && everyone.has("echo");
            const typed = mode !== "cloud" || runtime.features.echo.typed;
            const voice = voiceOffered && (mode !== "cloud" || runtime.features.echo.voice);
            const allowed = mode !== "cloud" || (runtime.known && runtime.features.echo.workspace && (typed || voice));
            const available = built && allowed;
            assert.equal(usable(r({ kind: "echo", input: "workspace" }, c)), available, `workspace ${mode}/${rollout}/${voiceOffered}/${known}/${bits}`);
            assert.equal(usable(r({ kind: "echo", input: "typed" }, c)), available && typed, `typed ${mode}/${rollout}/${bits}`);
            assert.equal(usable(r({ kind: "echo", input: "voice" }, c)), available && voice, `voice ${mode}/${rollout}/${voiceOffered}/${bits}`);
            checked++;
          }
  assert.equal(checked, 3 * 3 * 2 * 2 * 8);
});

test("Focus: Discover agrees with the provider's rule for a new session, for every combination", () => {
  for (const mode of ["cloud", "local", "demo"] as AccountMode[])
    for (const rollout of ["on", "demo", "off"] as FocusRollout[])
      for (const known of [true, false])
        for (const on of [true, false]) {
          const c = ctx({ mode, runtime: { features: rt({ focus: on }), known: mode !== "cloud" || known, server: mode === "cloud" }, build: { echoWorkspace: false, echoForAccounts: false, echoVoice: false, focus: focusAvailable(mode, rollout), focusForAccounts: focusAvailable("cloud", rollout) } });
          // components/focus/focus-provider.tsx: available && allowed.
          const available = Boolean(c.accountId) && focusAvailable(mode, rollout) && everyone.has("focus");
          const allowed = mode !== "cloud" || (c.runtime.known && c.runtime.features.focus);
          assert.equal(usable(r({ kind: "focus" }, c)), available && allowed, `${mode}/${rollout}/${known}/${on}`);
        }
});

test("actions are offered only where the surface or page they open is", () => {
  const student = ctx({ mode: "cloud", runtime: { features: rt(), known: true, server: true }, build: { echoWorkspace: true, echoForAccounts: true, echoVoice: false, focus: true, focusForAccounts: true } });
  assert.equal(offersAction(actionAvailability({ kind: "surface", label: "Open Echo", surface: "echo" }, student)), false, "Echo is off for this account");
  assert.equal(offersAction(actionAvailability({ kind: "surface", label: "Open Focus", surface: "focus" }, student)), false);
  assert.equal(offersAction(actionAvailability({ kind: "open", label: "Write", destination: "diary-new" }, student)), true);
  assert.equal(offersAction(actionAvailability({ kind: "open", label: "Score", destination: "negative-marking-calculator" }, student)), true);
  const visitor = ctx({ mode: null });
  assert.equal(offersAction(actionAvailability({ kind: "open", label: "Write", destination: "diary-new" }, visitor)), false);
  assert.equal(offersAction(actionAvailability({ kind: "walkthrough", label: "Watch", walkthrough: "diary" }, visitor)), false);
  assert.deepEqual(Object.keys(SURFACE_REQUIREMENTS).sort(), ["appearance", "capture", "echo", "focus", "help"]);
});

test("no voice other than English can ever resolve as available", () => {
  const all = ctx({ mode: "cloud", runtime: { features: rt({ workspace: true, typed: true, voice: true, focus: true }), known: true, server: true }, build: { echoWorkspace: true, echoForAccounts: true, echoVoice: true, focus: true, focusForAccounts: true }, device: { echoVoice: "supported" } });
  assert.deepEqual(r(featureEntry("echo-other-spoken-languages")!.availability, all), { state: "unreleased" });
  for (const f of FEATURE_INVENTORY) {
    const words = [f.name, f.summary, f.detail, f.benefit, ...f.limitations].join(" ");
    assert.deepEqual(claimIssues(words, f.id), [], f.id);
  }
});

test("every state reads plainly, and none promises more than it is", () => {
  const states: Availability[] = [
    { state: "available", actionable: true },
    { state: "available", actionable: false },
    { state: "available", actionable: true, deviceCheck: true },
    { state: "demo" },
    { state: "demo", deviceCheck: true },
    { state: "eligible-accounts", need: "sign-in" },
    { state: "eligible-accounts", need: "online-account" },
    { state: "eligible-accounts", need: "eligibility" },
    { state: "role-restricted", permission: "recovery.manage" },
    { state: "admin-disabled" },
    { state: "device-unsupported" },
    { state: "unreleased" },
    { state: "archived", replacedBy: "x" },
    { state: "pending" },
  ];
  for (const s of states) {
    const d = describeAvailability(s);
    assert.ok(d.label.length > 0 && d.label.length <= 30, JSON.stringify(s));
    assert.ok(d.sentence.length > 0 && d.sentence.length <= 140, JSON.stringify(s));
    assert.deepEqual(claimIssues(`${d.label}. ${d.sentence}`, s.state), []);
  }
  assert.deepEqual(states.filter(offersAction).map((s) => s.state), ["available", "available", "demo", "demo"]);
});
