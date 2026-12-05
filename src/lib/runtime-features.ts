import type { SupabaseClient } from "@supabase/supabase-js";

/* ════════════════════════════════════════════════════════════════
   RUNTIME CONTROLS — what the Admin Center has on for this account now
   Five Platform settings a Super Admin changes without a deployment
   (supabase/migrations/20261227120000_echo_focus_release.sql):

     echo_audience   who sees Echo: off, staff (anyone with an Admin
                     Center role), everyone
     echo_typed      typed entry in Echo
     echo_voice      English voice in Echo
     echo_execution  Echo saving to the account
     focus_enabled   Focus Mode

   The signed-in account asks the server (platform_my_features), which
   answers for that account only. Two of them the server also enforces
   on its own, whatever this client does: an Echo save (echo_commit)
   is refused unless saving and that input are on. The rest are a
   client's gate, honestly so: they decide what the app offers, and a
   modified client could ignore them. Focus has no server switch:
   turning it off hides it, and its sessions are the student's own
   records, saved like any other change.

   Failing closed: nothing is offered until the first answer arrives,
   and an answer the server can't give (the migration not run, an
   error) is "off". A request that doesn't reach the server (offline)
   isn't an answer: what this page already had stays, so a student who
   goes offline mid-session keeps Focus, and one who opens the app
   offline doesn't get it until the server has said so. Nothing is
   remembered beyond the page.
   ════════════════════════════════════════════════════════════════ */

export interface RuntimeFeatures {
  focus: boolean;
  echo: { workspace: boolean; typed: boolean; voice: boolean; execution: boolean };
  /** How many times the account's data was put back (restore, Data Guardian, confirmed replace): Echo approvals carry it. */
  recovery: number;
  /**
   * Project SIGNAL serves this account (`signal_relay`): banners, the new
   * notification centre and settings, the invitation to turn on device
   * notifications, SIGNAL's rules. Off: the app's notifications exactly as
   * before. Optional, so an answer from a server without it reads as off.
   */
  signal?: boolean;
}

export const FEATURES_OFF: RuntimeFeatures = Object.freeze({
  focus: false,
  echo: Object.freeze({ workspace: false, typed: false, voice: false, execution: false }),
  recovery: 0,
}) as RuntimeFeatures;

const isBool = (v: unknown): v is boolean => typeof v === "boolean";

/** The server's answer, read strictly: anything not exactly the expected shape is no answer. */
export function parseFeatures(raw: unknown): RuntimeFeatures | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const e = r.echo as Record<string, unknown> | null | undefined;
  if (!isBool(r.focus) || !e || typeof e !== "object") return null;
  if (!isBool(e.workspace) || !isBool(e.typed) || !isBool(e.voice) || !isBool(e.execution)) return null;
  const recovery = Number(r.recovery);
  if (!Number.isSafeInteger(recovery) || recovery < 0) return null;
  // Each input and saving only with the workspace: the server says so too; read it the same way here.
  const workspace = e.workspace;
  const features: RuntimeFeatures = { focus: r.focus, echo: { workspace, typed: workspace && e.typed, voice: workspace && e.voice, execution: workspace && e.execution }, recovery };
  // Only an exact `true` turns SIGNAL on; absent (or anything else) is off.
  if (r.signal === true) features.signal = true;
  return features;
}

export type FeaturesAnswer = { ok: true; features: RuntimeFeatures } | { ok: false; kind: "network" | "unavailable" };

/** Asks the server. Never throws. */
export async function fetchMyFeatures(client: SupabaseClient): Promise<FeaturesAnswer> {
  try {
    const { data, error, status } = await client.rpc("platform_my_features");
    if (error) {
      const offline = status === 0 || /fetch|network|load failed|timed? ?out/i.test(error.message ?? "");
      return { ok: false, kind: offline ? "network" : "unavailable" };
    }
    const features = parseFeatures(data);
    return features ? { ok: true, features } : { ok: false, kind: "unavailable" };
  } catch {
    return { ok: false, kind: "network" };
  }
}

export interface FeaturesState {
  features: RuntimeFeatures;
  /** An answer from the server arrived (or the server said it can't give one). Until then everything is off. */
  known: boolean;
  /** When the last answer came, on this device's clock. */
  checkedAt: number | null;
}

export interface FeaturesSource {
  get(): FeaturesState;
  subscribe(fn: () => void): () => void;
  /**
   * Asks again. `force`: whatever the last answer's age (opening Echo, just
   * before a save); otherwise at most once a `minIntervalMs`. Calls while one
   * is on its way share it.
   */
  refresh(options?: { force?: boolean }): Promise<FeaturesState>;
  stop(): void;
}

/** One account's controls for one page: asked once, then on the occasions the app chooses. */
export function createFeaturesSource(options: { fetch: () => Promise<FeaturesAnswer>; now?: () => number; minIntervalMs?: number }): FeaturesSource {
  const now = options.now ?? (() => Date.now());
  const minInterval = options.minIntervalMs ?? 60_000;
  const listeners = new Set<() => void>();
  let state: FeaturesState = { features: FEATURES_OFF, known: false, checkedAt: null };
  let inFlight: Promise<FeaturesState> | null = null;
  let stopped = false;
  const set = (next: FeaturesState) => {
    state = next;
    for (const l of [...listeners]) l();
  };
  return {
    get: () => state,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    refresh({ force = false } = {}) {
      if (stopped) return Promise.resolve(state);
      if (inFlight) return inFlight;
      if (!force && state.checkedAt !== null && now() - state.checkedAt < minInterval) return Promise.resolve(state);
      inFlight = options
        .fetch()
        .then((answer) => {
          if (stopped) return state;
          if (answer.ok) set({ features: answer.features, known: true, checkedAt: now() });
          // The server can't say: off. Offline: no answer, so what this page had stays.
          else if (answer.kind === "unavailable") set({ features: FEATURES_OFF, known: true, checkedAt: now() });
          return state;
        })
        .finally(() => {
          inFlight = null;
        });
      return inFlight;
    },
    stop() {
      stopped = true;
      listeners.clear();
    },
  };
}

/** For builds and modes the server doesn't decide (the demo, a local-only account): everything the build offers. */
export const FEATURES_BY_BUILD: RuntimeFeatures = Object.freeze({
  focus: true,
  echo: Object.freeze({ workspace: true, typed: true, voice: true, execution: true }),
  recovery: 0,
}) as RuntimeFeatures;
