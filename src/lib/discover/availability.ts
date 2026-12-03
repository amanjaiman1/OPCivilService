import type { AccountMode } from "../account/session";
import type { FeatureAccess } from "../features";
import type { RuntimeFeatures } from "../runtime-features";
import type { AvailabilityRequirement } from "./schema";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — what a viewer can actually use
   A merged feature isn't necessarily on for everyone. Discover never
   decides that for itself: it reads the same answers the app already
   uses, and only ever says less than they do.

     - product features: lib/features.ts (the access provider);
     - Echo: the build switch (components/echo/availability.ts:
       echoAvailable, echoVoiceOffered), the account's runtime controls
       (lib/runtime-features.ts) and the device, combined exactly as
       components/echo/echo-provider.tsx combines them;
     - Focus: lib/focus/availability.ts (focusAvailable) and the
       runtime control, as components/focus/focus-provider.tsx does;
     - Admin Center capabilities: the viewer's permissions, read from
       the server (lib/platform/my-role.ts). A client check is never
       authorization: the Admin API checks again.

   The caller collects those answers into an AvailabilityContext (Phase
   02's provider does it from the hooks that already exist); this file
   is pure, so every combination is tested without a browser.

   Fails closed: an unknown requirement, a runtime answer not yet in,
   or a missing permission list is never "available".
   ════════════════════════════════════════════════════════════════ */

/** Who is looking. `public`: the public website, nobody signed in. */
export type Viewer = "student" | "demo" | "public";

export interface AvailabilityContext {
  viewer: Viewer;
  /** The account's mode; null on the public website. */
  mode: AccountMode | null;
  accountId: string | null;
  /** The product-feature answer for this account; null on the public website. */
  access: FeatureAccess | null;
  /** The runtime controls as useRuntimeFeatures() gives them. */
  runtime: { features: RuntimeFeatures; known: boolean; server: boolean };
  /** What this build offers, from the existing switches (never re-derived here). */
  build: {
    /** echoAvailable(mode): the build offers the Echo workspace to this kind of account. */
    echoWorkspace: boolean;
    /** echoAvailable("cloud"): the build offers Echo to signed-in accounts at all (for the public page). */
    echoForAccounts: boolean;
    /** echoVoiceOffered(), and a speech runtime was built (echoRuntimeBase() !== ""). */
    echoVoice: boolean;
    /** focusAvailable(mode). */
    focus: boolean;
    /** focusAvailable("cloud"): the build offers Focus to signed-in accounts at all (for the public page). */
    focusForAccounts: boolean;
  };
  /**
   * What this device can do, as Echo's own capability report says
   * (lib/echo/browser/capabilities.ts, which asks for nothing). Discover
   * never probes by itself: "unknown" until Echo has looked.
   */
  device: { echoVoice: "unknown" | "supported" | "unsupported" };
  /** The viewer's Admin Center permissions from the server; null for anyone without a role or not yet known. */
  permissions: readonly string[] | null;
}

/**
 * The states a Discover page can show. Each has one meaning:
 *
 * - `available`: this viewer can use it now (`actionable: false` for a
 *   safeguard that works on its own, with nothing to open).
 * - `demo`: the viewer is in the demo and can try it there; nothing is kept.
 * - `eligible-accounts`: not for this viewer as they are: they need to sign
 *   in, need an online account, or it is turned on for some accounts only.
 * - `role-restricted`: for Admin Center roles holding a permission.
 * - `admin-disabled`: the team has it switched off for this account.
 * - `device-unsupported`: this device can't run it.
 * - `unreleased`: implemented but not offered here yet (a build switch, or kept off).
 * - `archived`: retired or replaced.
 * - `pending`: the answer hasn't arrived; nothing is offered meanwhile.
 *
 * `deviceCheck`: usable only once the device has been checked (Echo's voice).
 */
export type Availability =
  | { state: "available"; actionable: boolean; deviceCheck?: true }
  | { state: "demo"; deviceCheck?: true }
  | { state: "eligible-accounts"; need: "sign-in" | "online-account" | "eligibility" }
  | { state: "role-restricted"; permission: string }
  | { state: "admin-disabled" }
  | { state: "device-unsupported" }
  | { state: "unreleased" }
  | { state: "archived"; replacedBy?: string }
  | { state: "pending" };

export type AvailabilityState = Availability["state"];

const AVAILABLE: Availability = { state: "available", actionable: true };

/** An account with a product feature: the provider's answer, or nothing without an account. */
function hasFeature(ctx: AvailabilityContext, feature: Parameters<FeatureAccess["has"]>[0]): boolean {
  return Boolean(ctx.accountId && ctx.access && ctx.access.has(feature));
}

function featureState(ctx: AvailabilityContext, feature: Parameters<FeatureAccess["has"]>[0]): Availability {
  if (ctx.viewer === "public") return { state: "eligible-accounts", need: "sign-in" };
  if (!hasFeature(ctx, feature)) return { state: "eligible-accounts", need: "eligibility" };
  return ctx.viewer === "demo" ? { state: "demo" } : AVAILABLE;
}

/**
 * Echo, as components/echo/echo-provider.tsx decides it:
 *   built   = account && echoAvailable(mode) && access.has("echo")
 *   typed   = mode !== "cloud" || runtime.echo.typed
 *   voice   = echoVoiceOffered() && (mode !== "cloud" || runtime.echo.voice)
 *   allowed = mode !== "cloud" || (known && runtime.echo.workspace && (typed || voice))
 * Discover adds only the device for voice, and never says more.
 */
function echoState(ctx: AvailabilityContext, input: "workspace" | "typed" | "voice"): Availability {
  if (ctx.viewer === "public" || ctx.mode === null) {
    if (!ctx.build.echoForAccounts) return { state: "unreleased" };
    if (input === "voice" && !ctx.build.echoVoice) return { state: "unreleased" };
    // Signed-in accounts get it only where the team has switched it on.
    return { state: "eligible-accounts", need: "eligibility" };
  }
  if (!ctx.build.echoWorkspace) {
    // A local-only account never gets Echo; it saves through the server.
    if (ctx.mode === "local" && ctx.build.echoForAccounts) return { state: "eligible-accounts", need: "online-account" };
    return { state: "unreleased" };
  }
  if (!hasFeature(ctx, "echo")) return { state: "eligible-accounts", need: "eligibility" };
  const cloud = ctx.mode === "cloud";
  const rt = ctx.runtime.features.echo;
  if (cloud && !ctx.runtime.known) return { state: "pending" };
  const typed = !cloud || rt.typed;
  const voice = ctx.build.echoVoice && (!cloud || rt.voice);
  const allowed = !cloud || (rt.workspace && (typed || voice));
  if (!allowed) return { state: "admin-disabled" };
  const ok = (deviceCheck: boolean): Availability => {
    if (ctx.viewer === "demo") return deviceCheck ? { state: "demo", deviceCheck: true } : { state: "demo" };
    return deviceCheck ? { state: "available", actionable: true, deviceCheck: true } : AVAILABLE;
  };
  if (input === "workspace") return ok(false);
  if (input === "typed") return typed ? ok(false) : { state: "admin-disabled" };
  // Voice: English only; nothing turns on any other spoken language.
  if (!ctx.build.echoVoice) return { state: "unreleased" };
  if (!voice) return { state: "admin-disabled" };
  if (ctx.device.echoVoice === "unsupported") return { state: "device-unsupported" };
  return ok(ctx.device.echoVoice !== "supported");
}

/**
 * Focus, as components/focus/focus-provider.tsx decides a new session:
 *   available = account && focusAvailable(mode) && access.has("focus")
 *   allowed   = mode !== "cloud" || (known && runtime.focus)
 */
function focusState(ctx: AvailabilityContext): Availability {
  if (ctx.viewer === "public" || ctx.mode === null) return ctx.build.focusForAccounts ? { state: "eligible-accounts", need: "eligibility" } : { state: "unreleased" };
  if (!ctx.build.focus) return { state: "unreleased" };
  if (!hasFeature(ctx, "focus")) return { state: "eligible-accounts", need: "eligibility" };
  if (ctx.mode === "cloud") {
    if (!ctx.runtime.known) return { state: "pending" };
    if (!ctx.runtime.features.focus) return { state: "admin-disabled" };
  }
  return ctx.viewer === "demo" ? { state: "demo" } : AVAILABLE;
}

/** What one requirement means for one viewer. Unknown requirements are unavailable. */
export function resolveAvailability(requirement: AvailabilityRequirement, ctx: AvailabilityContext): Availability {
  switch (requirement.kind) {
    case "feature":
      return featureState(ctx, requirement.feature);
    case "background":
      return { state: "available", actionable: false };
    case "public":
      return AVAILABLE;
    case "echo":
      return echoState(ctx, requirement.input);
    case "focus":
      return focusState(ctx);
    case "permission":
      // Never for the demo or the public, and only with the permission itself in the server's answer.
      if (ctx.viewer !== "student" || !ctx.permissions || !ctx.permissions.includes(requirement.permission)) {
        return { state: "role-restricted", permission: requirement.permission };
      }
      return AVAILABLE;
    case "unreleased":
      return { state: "unreleased" };
    case "archived":
      return requirement.replacedBy ? { state: "archived", replacedBy: requirement.replacedBy } : { state: "archived" };
    default:
      return { state: "unreleased" };
  }
}

/** Whether a "Use it yourself" action may be offered: only what this viewer can really open. */
export function offersAction(a: Availability): boolean {
  return (a.state === "available" && a.actionable) || a.state === "demo";
}

/** Whether a Discover page may say the feature is there for this viewer, with no caveat. */
export function isPlainlyAvailable(a: Availability): boolean {
  return a.state === "available" && !a.deviceCheck;
}

/** What a page says, in a few plain words and one sentence. No promise beyond the state. */
export function describeAvailability(a: Availability): { label: string; sentence: string } {
  switch (a.state) {
    case "available":
      if (!a.actionable) return { label: "Working for you", sentence: "This works in the background. There's nothing to switch on." };
      return a.deviceCheck
        ? { label: "Depends on your device", sentence: "It's on for your account. Your device is checked before it's offered." }
        : { label: "Available to you", sentence: "It's ready to use in your account." };
    case "demo":
      return a.deviceCheck
        ? { label: "Try it in the demo", sentence: "It works on the sample account if your device supports it. Nothing you do in the demo is kept." }
        : { label: "Try it in the demo", sentence: "It works on the sample account. Nothing you do in the demo is kept." };
    case "eligible-accounts":
      if (a.need === "sign-in") return { label: "With a free account", sentence: "Create a free account or sign in to use it." };
      if (a.need === "online-account") return { label: "Needs an online account", sentence: "It saves through DoOrDie's server, so it isn't offered to an account kept only on this device." };
      return { label: "Rolling out", sentence: "It's being turned on for accounts in stages and isn't on for every account yet." };
    case "role-restricted":
      return { label: "For the DoOrDie team", sentence: "Only team members with the right role can use this." };
    case "admin-disabled":
      return { label: "Not on for your account yet", sentence: "The team turns this on in stages. It isn't on for your account right now." };
    case "device-unsupported":
      return { label: "Not on this device", sentence: "This device can't run it. It works on devices that support it." };
    case "unreleased":
      return { label: "Coming later", sentence: "It's built and being tested, and isn't available yet." };
    case "archived":
      return { label: "Retired", sentence: a.replacedBy ? "This was replaced by a newer feature." : "This is no longer part of DoOrDie." };
    case "pending":
      return { label: "Checking", sentence: "Checking what's on for your account." };
  }
}

/** A context that offers nothing: the safe starting point before any answer has arrived. */
export function closedContext(viewer: Viewer = "public"): AvailabilityContext {
  return {
    viewer,
    mode: null,
    accountId: null,
    access: null,
    runtime: {
      features: { focus: false, echo: { workspace: false, typed: false, voice: false, execution: false }, recovery: 0 },
      known: false,
      server: true,
    },
    build: { echoWorkspace: false, echoForAccounts: false, echoVoice: false, focus: false, focusForAccounts: false },
    device: { echoVoice: "unknown" },
    permissions: null,
  };
}
