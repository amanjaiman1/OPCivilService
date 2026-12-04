"use client";

import { useSyncExternalStore } from "react";
import { HANDOVER_KEY, RELOAD_KEY, safeUpdateReturn } from "../../public/revel-handover.mjs";
import { registerServiceWorker, settleBeforeUpdate, beforeUpdatePending } from "./pwa";
import { heldWork, markPlannedReload, subscribeWork, uploadsRunning, type HeldWork } from "./work-in-progress";
import { ACTIVATION_TIMEOUT_MS, HANDOVER_PATH, MAX_RELOAD_ATTEMPTS, QUIET_MS, afterReload, planUpdate, type ReloadMark } from "./update-plan";

/* ════════════════════════════════════════════════════════════════
   REVEL — seamless updates, the browser half
   The existing service-worker lifecycle, with one owner in the page:
   a newer build installs in the background (public/sw.js), waits, and
   this keeps track of the waiting worker until the student chooses to
   take it. Nothing here polls more than before: the registration is
   checked on load, on focus and hourly, as it always was.

   "Update now" never reloads over work that would be lost
   (lib/update-plan.ts). It keeps what can be kept (a draft written to
   this tab's storage), gives the account up to 2.5 s to send what it
   has (registerBeforeUpdate, lib/pwa.ts), then goes to a quiet page of
   its own (public/updating.html), which asks the waiting worker to
   take over and comes straight back. Offline, it asks from here after
   a quiet moment and reloads once the worker has taken over; if it
   doesn't in ten seconds, or the worker was replaced or went redundant
   meanwhile, it says so and keeps the newest waiting worker for
   another try. Each attempt is counted in this tab's storage, so a
   worker that never takes over can't cause a loop, and back in the
   app the page says "You're up to date" only if no worker is waiting
   any more.

   Another tab may take the update first (or the browser may): this
   page then runs under a newer worker than its own code, and says so
   instead of reloading under the student. No tab can stop another
   from updating; drafts kept in storage are what survive either way.
   ════════════════════════════════════════════════════════════════ */

export type UpdatePhase =
  /** No newer version is waiting. */
  | "none"
  /** A newer version is waiting. */
  | "available"
  /** "Update now" pressed while work is open that's kept on this device: says so, and asks. */
  | "confirm"
  /** "Update now" pressed while something would be lost or cut short: it waits. */
  | "blocked"
  /** Keeping drafts and getting ready. */
  | "preparing"
  /** The account is sending what it has before the reload. */
  | "saving"
  /** The waiting worker was asked to take over. */
  | "activating"
  /** It didn't finish; the waiting worker is still there to try again. */
  | "failed"
  /** Another tab (or the browser) took the update: a reload finishes it here. */
  | "elsewhere"
  /** The page reloaded into the new version: said once, briefly. */
  | "updated";

export interface UpdateState {
  phase: UpdatePhase;
  /** The student chose Later for this waiting version. */
  deferred: boolean;
  /** What "Update now" is waiting on, or would keep. */
  work: HeldWork[];
  uploads: number;
  /** Why it didn't finish, in a line. */
  error: string | null;
}

const LATER_KEY = "doordie-update-later";
/** How long a "Later" quiets the waiting update in this tab. */
const LATER_MS = 8 * 60 * 60 * 1000;

let state: UpdateState = { phase: "none", deferred: false, work: [], uploads: 0, error: null };
const listeners = new Set<() => void>();
let started = false;
let registration: ServiceWorkerRegistration | null = null;
let waiting: ServiceWorker | null = null;
let expecting = false;
let reloadWork: readonly HeldWork[] = [];
let reloading = false;
let timer: ReturnType<typeof setTimeout> | null = null;
/** On the way to the handover page (public/updating.html). */
let leaving = false;
let unsubscribeWork: (() => void) | null = null;

function clearHandover() {
  try {
    session()?.removeItem(HANDOVER_KEY);
  } catch {
    // Storage is unavailable.
  }
}

function navigateToHandover() {
  const storage = session();
  if (!storage) throw new Error("The update needs access to this tab's storage.");
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const token = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  const { pathname, search, hash, origin } = window.location;
  const to = safeUpdateReturn(pathname + search + hash, origin);
  storage.setItem(HANDOVER_KEY, JSON.stringify({ token, at: Date.now(), to }));
  const link = document.createElement("a");
  link.href = `${HANDOVER_PATH}#${token}`;
  link.rel = "noreferrer";
  link.click();
}

function set(patch: Partial<UpdateState>) {
  state = { ...state, ...patch };
  for (const l of [...listeners]) l();
}

function session(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

function deferredNow(): boolean {
  const raw = session()?.getItem(LATER_KEY);
  const at = raw ? Number(raw) : 0;
  return Boolean(at) && Date.now() - at < LATER_MS;
}

function readMark(): ReloadMark | null {
  try {
    const raw = session()?.getItem(RELOAD_KEY);
    const mark = raw ? (JSON.parse(raw) as ReloadMark) : null;
    return mark && typeof mark.at === "number" && typeof mark.attempts === "number" ? mark : null;
  } catch {
    return null;
  }
}

function writeMark(mark: ReloadMark | null) {
  try {
    if (mark) session()?.setItem(RELOAD_KEY, JSON.stringify(mark));
    else session()?.removeItem(RELOAD_KEY);
  } catch {
    // Storage blocked: the loop guard is the in-memory `reloading` flag alone.
  }
}

/** The worker waiting now, if it's still a waiting worker. */
function current(): ServiceWorker | null {
  const w = registration?.waiting ?? waiting;
  return w && w.state !== "redundant" ? w : null;
}

function watchWorker(worker: ServiceWorker) {
  worker.addEventListener("statechange", () => {
    if (worker.state === "redundant" && waiting === worker) {
      // Replaced by a newer build, or thrown away: follow whatever waits now.
      waiting = registration?.waiting ?? null;
      if (waiting) watchWorker(waiting);
      if (!waiting && !expecting && state.phase !== "elsewhere") set({ phase: "none", work: [], error: null });
    }
  });
}

function offer(worker: ServiceWorker) {
  if (waiting === worker) return;
  waiting = worker;
  watchWorker(worker);
  // A newer worker replacing one that failed to take over starts fresh.
  if (["none", "available", "failed", "updated"].includes(state.phase)) set({ phase: "available", deferred: deferredNow(), error: null });
}

function track(r: ServiceWorkerRegistration) {
  registration = r;
  if (r.waiting && navigator.serviceWorker.controller) offer(r.waiting);
  const follow = (incoming: ServiceWorker | null) => {
    if (!incoming) return;
    incoming.addEventListener("statechange", () => {
      if (incoming.state === "installed" && navigator.serviceWorker.controller) offer(incoming);
    });
  };
  // One already installing when this started watching (it loads once the page is idle), then any that come.
  follow(r.installing);
  r.addEventListener("updatefound", () => follow(r.installing));
}

/** A worker controlled this page when it loaded: a later change of controller is an update, not the first install. */
let hadController = false;
/** Another tab or the browser activated a newer worker under this page. */
let activatedElsewhere = false;

function onControllerChange() {
  if (reloading) return;
  const newWork = expecting && !plannedWorkStillSafe();
  const couldNotKeep = expecting && !newWork && heldWork().some((work) => {
    try {
      // Edits can change while an active hold keeps the same label and key.
      return work.keep && work.keep() !== true;
    } catch {
      return true;
    }
  });
  if (newWork || couldNotKeep) {
    // A new hold appeared while the worker was activating. Offer a reload
    // from the newer controller once the work can safely be kept.
    expecting = false;
    if (timer) clearTimeout(timer);
    markPlannedReload(false);
    writeMark(null);
  }
  if (expecting) {
    // The worker this page asked for took over: reload once into it.
    reloading = true;
    if (timer) clearTimeout(timer);
    markPlannedReload();
    window.location.reload();
    return;
  }
  if (!hadController) {
    // The first worker on this device claiming the page: nothing was waiting, nothing to say.
    hadController = true;
    return;
  }
  // Another tab, or the browser, activated a newer worker. This page's code is older than its worker now.
  waiting = null;
  activatedElsewhere = true;
  set({ phase: "elsewhere", deferred: false, error: null });
}

/** What the update falls back to when a step is cancelled or ends. */
function resting(): UpdatePhase {
  return activatedElsewhere ? "elsewhere" : current() ? "available" : "none";
}

/** Starts watching, once per page. The registration is the existing one (lib/pwa.ts). */
export function startUpdates(): void {
  if (started || typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  started = true;
  clearHandover();
  hadController = Boolean(navigator.serviceWorker.controller);
  // After a reload this update made: say it finished only if nothing is waiting any more.
  const mark = readMark();
  navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);
  void registerServiceWorker().then((r) => {
    if (!r) {
      writeMark(null);
      return;
    }
    track(r);
    const after = afterReload(mark, Date.now(), Boolean(r.waiting));
    if (after === "updated") {
      writeMark(null);
      set({ phase: "updated", error: null });
    } else if (after === "stuck") {
      // Reloaded, but the old worker still controls: don't reload again by itself.
      set({ phase: "failed", error: "The new version didn't take over. Nothing was lost: your work is on this device." });
    } else writeMark(null);
    r.update().catch(() => {});
  });
  // The same checks as before this redesign: on load (above), hourly and when the window comes back.
  window.setInterval(() => registration?.update().catch(() => {}), 60 * 60 * 1000);
  window.addEventListener("focus", () => registration?.update().catch(() => {}));
  window.addEventListener("pageshow", (event) => {
    if (!event.persisted || !leaving) return;
    if (timer) clearTimeout(timer);
    leaving = false;
    clearHandover();
    markPlannedReload(false);
    writeMark(null);
    set({ phase: resting(), work: [], error: null });
  });
  // While the update says what it waits on, it follows that work: once it ends, Update now can go ahead.
  unsubscribeWork = subscribeWork(() => {
    if (leaving && !plannedWorkStillSafe()) {
      clearHandover();
      markPlannedReload(false);
    }
    if (state.phase === "blocked" || state.phase === "confirm") refreshPlan();
  });
}

function plannedWorkStillSafe(): boolean {
  return uploadsRunning() === 0 && heldWork().every((work) => reloadWork.includes(work));
}

function refreshPlan() {
  const plan = planUpdate(heldWork(), uploadsRunning());
  if (plan.kind === "go") set({ phase: resting(), work: [], uploads: 0 });
  else if (plan.kind === "wait") set({ phase: "blocked", work: plan.work, uploads: plan.uploads });
  else set({ phase: "confirm", work: plan.work, uploads: 0 });
}

/** "Update now": checks what's open first, then updates or says what it waits on. */
export function requestUpdate(): void {
  if (!["available", "failed", "blocked", "elsewhere"].includes(state.phase)) return;
  const plan = planUpdate(heldWork(), uploadsRunning());
  if (plan.kind === "wait") return set({ phase: "blocked", work: plan.work, uploads: plan.uploads, error: null });
  if (plan.kind === "keep") return set({ phase: "confirm", work: plan.work, uploads: 0, error: null });
  void apply([]);
}

/** "Update and keep it": keeps each piece of open work, then updates. */
export function confirmUpdate(): void {
  if (state.phase !== "confirm") return;
  const plan = planUpdate(heldWork(), uploadsRunning());
  if (plan.kind === "wait") return set({ phase: "blocked", work: plan.work, uploads: plan.uploads });
  void apply(plan.kind === "keep" ? plan.work : []);
}

async function apply(keep: readonly HeldWork[]): Promise<void> {
  clearHandover();
  set({ phase: "preparing", error: null });
  try {
    if (beforeUpdatePending()) set({ phase: "saving" });
    await settleBeforeUpdate();
    const offline = navigator.onLine === false;
    if (offline && !activatedElsewhere) await new Promise((resolve) => setTimeout(resolve, QUIET_MS));

    const plan = planUpdate(heldWork(), uploadsRunning());
    if (plan.kind === "wait") return set({ phase: "blocked", work: plan.work, uploads: plan.uploads });
    if (plan.kind === "keep" && plan.work.some((work) => !keep.includes(work))) {
      return set({ phase: "confirm", work: plan.work, uploads: 0 });
    }
    const checked = heldWork();
    for (const work of plan.kind === "keep" ? plan.work : []) {
      const result = work.keep?.() ?? (work.kind === "active");
      const kept = typeof result === "boolean" ? result : await result;
      if (!kept) return set({ phase: "blocked", work: [work], uploads: 0, error: `${work.label}: it couldn't be kept on this device, so the update waits.` });
    }

    const mark = readMark();
    const attempts = mark && Date.now() - mark.at < 60_000 ? mark.attempts + 1 : 1;
    if (attempts > MAX_RELOAD_ATTEMPTS) {
      return set({ phase: "failed", error: "The new version didn't take over. Close the app's other tabs, then try again." });
    }
    const worker = current();
    if (!activatedElsewhere && !worker) return set({ phase: resting(), error: null });

    set({ phase: "activating" });
    // Recheck just before the handover, including new holds that could be
    // kept but that the student did not agree to hand over.
    const final = planUpdate(heldWork(), uploadsRunning());
    if (final.kind === "wait") return set({ phase: "blocked", work: final.work, uploads: final.uploads });
    if (final.kind === "keep" && heldWork() !== checked) return set({ phase: "confirm", work: final.work, uploads: 0 });

    reloadWork = heldWork();
    writeMark({ at: Date.now(), attempts });
    if (activatedElsewhere) {
      markPlannedReload();
      reloading = true;
      window.location.reload();
      return;
    }
    if (!offline) {
      leaving = true;
      timer = setTimeout(() => {
        if (!leaving) return;
        leaving = false;
        clearHandover();
        markPlannedReload(false);
        writeMark(null);
        set({ phase: current() ? "failed" : "none", error: "The update didn't start: this page stayed open. Nothing was lost." });
      }, ACTIVATION_TIMEOUT_MS);
      markPlannedReload();
      navigateToHandover();
      return;
    }

    expecting = true;
    timer = setTimeout(() => {
      if (reloading) return;
      expecting = false;
      writeMark(null);
      set({ phase: current() ? "failed" : "none", error: "The new version didn't take over in time. Nothing was lost." });
    }, ACTIVATION_TIMEOUT_MS - QUIET_MS);
    worker?.postMessage({ type: "SKIP_WAITING" });
  } catch {
    if (timer) clearTimeout(timer);
    expecting = false;
    leaving = false;
    clearHandover();
    writeMark(null);
    markPlannedReload(false);
    set({ phase: "failed", error: "The update didn't finish. Nothing was lost." });
  }
}

/** "Later": the update stays waiting, quietly, for this tab's next few hours. */
export function deferUpdate(): void {
  if (["preparing", "saving", "activating"].includes(state.phase)) return;
  try {
    session()?.setItem(LATER_KEY, String(Date.now()));
  } catch {
    // Storage blocked: Later lasts until this page reloads.
  }
  set({ phase: resting(), deferred: true, work: [], uploads: 0, error: null });
}

/** Back from "blocked", "confirm" or "failed" without updating. */
export function cancelUpdate(): void {
  if (state.phase === "blocked" || state.phase === "confirm" || state.phase === "failed") set({ phase: resting(), work: [], uploads: 0, error: null });
}

/** The "You're up to date" line has been read. */
export function dismissUpdated(): void {
  if (state.phase === "updated") set({ phase: resting() });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const server = (): UpdateState => ({ phase: "none", deferred: false, work: [], uploads: 0, error: null });

/** The update as it stands, for the capsule. */
export function useAppUpdate(): UpdateState {
  return useSyncExternalStore(subscribe, () => state, server);
}

/** The update as it stands, and its changes, for the small entry every page mounts (components/pwa/update-entry.tsx). */
export function currentUpdate(): UpdateState {
  return state;
}
export function subscribeUpdates(listener: () => void): () => void {
  return subscribe(listener);
}

/** Tests only. */
export function updateStateForTests(): UpdateState {
  return state;
}

/** Tests only: forget everything, as a newly loaded page would. */
export function resetUpdatesForTests(): void {
  if (timer) clearTimeout(timer);
  unsubscribeWork?.();
  unsubscribeWork = null;
  state = { phase: "none", deferred: false, work: [], uploads: 0, error: null };
  started = false;
  registration = null;
  waiting = null;
  expecting = false;
  reloadWork = [];
  reloading = false;
  leaving = false;
  timer = null;
  hadController = false;
  activatedElsewhere = false;
}
