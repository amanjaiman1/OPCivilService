"use client";

/* ════════════════════════════════════════════════════════════════
   POPUP STUDIO IN THE APP
   Decides when this device shows a campaign, and carries out what the
   student does with it. The database decides what this account may see
   (platform_my_popups); lib/popups/delivery.ts decides when a device may
   show it. In short:

     1. An opening starts (lib/popups/delivery.ts says what counts).
     2. After the app settles, ask the database what may be shown.
     3. Wait for a safe moment: nothing open over the app, no field in
        use, nobody typing, no other interruption a moment ago.
     4. Claim it (a 45-second lease), show it, and confirm the showing
        once it is on screen. If the moment passed, give the lease back.
     5. One popup per opening. A live update (publishing, pausing, the
        global pause) makes the app ask again; only what may interrupt
        at a safe moment is shown in an opening that already had one, and
        a campaign paused or ended meanwhile is taken off the screen.

   A release's announcement (Project DISCOVER) is a campaign like any
   other, with two rules more (lib/discover/announcement.ts): it appears
   only for the latest release, only to a student who hasn't explored or
   dismissed it and joined before it was published, and it also waits
   for unsaved work, diary writing and uploads (lib/work-in-progress.ts).

   Nothing is cached between openings or written to storage except the
   opening itself and, offline, the student's own pending actions, both
   per account. If anything here fails, the app carries on without it.
   ════════════════════════════════════════════════════════════════ */

import { Component, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Modal, hasOpenOverlay } from "@/components/ui/modal";
import { useChronicle } from "@/lib/store";
import { supabase } from "@/lib/supabase";
import { canAccessFeature } from "@/lib/features";
import { useFeatureAccess } from "@/components/features/feature-access";
import { useCapture } from "@/components/capture/capture-provider";
import { useHelpFeedback } from "@/components/help/help-feedback";
import { useWalkthrough } from "@/components/walkthrough/walkthrough-context";
import { useAccountUpdates, usePlatformUpdates } from "@/lib/platform/live-updates";
import { lastInterruptionAt, noteInterruption } from "@/components/platform/interruptions";
import { popupApi, type PopupContext } from "@/lib/popups/client-api";
import { DISMISS_ACTION, planAction, type PlanContext } from "@/lib/popups/actions";
import {
  ENTRY_SETTLE_MS,
  SAFE_WAIT_MAX_MS,
  clockOffset,
  examYearOf,
  holdReason,
  pickCandidate,
  readOpening,
  resolveOpening,
  webPlatform,
  type Occasion,
  type OpeningState,
} from "@/lib/popups/delivery";
import { parseDefinition } from "@/lib/popups/schema";
import { useAccount } from "@/components/account/account-session";
import { useDiscoverSummary } from "@/components/discover/entry/summary-context";
import { campaignDecision, discoverHold, studentHasRelease } from "@/components/discover/entry/gate";
import { workInProgress } from "@/lib/work-in-progress";
import { watchUrl } from "@/lib/popups/youtube";
import type { DismissOption, MyPopups, PopupAction, PopupAnswer, StudentAct, StudentCampaign } from "@/lib/popups/types";
import { PopupCard, popupWidthClass, type RespondResult, type Slot } from "./popup-card";
import type { VideoEvent } from "./youtube-video";

const OPENING_KEY = (id: string) => `doordie:popups:opening:${id}`;
const QUEUE_KEY = (id: string) => `doordie:popups:queue:${id}`;
const MAX_QUEUE = 20;
/** How long a release's announcement waits for this device to take the account's latest progress. */
const RELEASE_SYNC_WAIT_MS = 4_000;

interface Showing {
  campaign: StudentCampaign;
  claimId: string | null;
  testId: string | null;
  presented: boolean;
}

interface QueuedAct {
  campaign: string;
  action: StudentAct;
  event: string;
  detail: { deliveryVersion: number; slot?: string; code?: number };
}

/** A broken campaign never takes the app down with it. */
class Isolate extends Component<{ children: React.ReactNode; onError: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    // The campaign id is in the host's own log line; nothing about the student.
    console.warn(`[popups] a campaign couldn't be drawn: ${error instanceof Error ? error.message.slice(0, 160) : "unknown"}`);
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function PopupHost(props: { userId: string; blocked: boolean; onOpenAppearance: () => void }) {
  const [broken, setBroken] = useState(false);
  if (broken || !supabase) return null;
  return (
    <Isolate onError={() => setBroken(true)}>
      <Host {...props} />
    </Isolate>
  );
}

function readJson<T>(key: string): T | null {
  try {
    const raw = window.sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
function writeJson(key: string, value: unknown) {
  try {
    window.sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage blocked: this tab forgets on reload, which only means asking the database again.
  }
}

function standalone(): boolean {
  try {
    return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  } catch {
    return false;
  }
}

function Host({ userId, blocked, onOpenAppearance }: { userId: string; blocked: boolean; onOpenAppearance: () => void }) {
  const router = useRouter();
  const pathname = usePathname() ?? "/";
  const capture = useCapture();
  const help = useHelpFeedback();
  const tour = useWalkthrough();
  const access = useFeatureAccess();
  const zoneSetting = useChronicle((s) => s.profile.timezone);
  const targetExam = useChronicle((s) => s.profile.targetExam);
  const discover = useDiscoverSummary();
  const { syncAndWait } = useAccount();
  const summaryRef = useRef(discover);
  summaryRef.current = discover;
  const syncRef = useRef(syncAndWait);
  syncRef.current = syncAndWait;
  const releaseSynced = useRef(false);
  /** Whether a campaign is a release's announcement, and whether this student gets it now (from the store as it is this moment). */
  const releaseDecision = useCallback((id: string) => {
    const { discover: records, onboardedAt } = useChronicle.getState().profile;
    return campaignDecision(id, summaryRef.current, { records, onboardedAt });
  }, []);
  const api = useMemo(() => popupApi(supabase!), []);
  const headingId = useId();

  const [showing, setShowing] = useState<Showing | null>(null);
  const [offset, setOffset] = useState(0);

  // Everything the async flow reads, current at every moment.
  const live = useRef({ blocked, tourOpen: tour.isOpen, captureOpen: capture.opened, pathname });
  live.current = { blocked, tourOpen: tour.isOpen, captureOpen: capture.opened, pathname };
  const showingRef = useRef<Showing | null>(null);
  showingRef.current = showing;
  const zone = useMemo(() => zoneSetting || Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata", [zoneSetting]);
  const ctx = useMemo<PopupContext>(() => ({ platform: webPlatform(standalone()), examYear: examYearOf(targetExam) }), [targetExam]);
  const env = useRef({ zone, ctx });
  env.current = { zone, ctx };

  const opening = useRef<OpeningState | null>(null);
  const list = useRef<MyPopups | null>(null);
  const skip = useRef(new Set<string>());
  const shownTests = useRef(new Set<string>());
  const running = useRef(false);
  const unavailable = useRef(false);
  const lastInput = useRef(0);
  const ownWriteAt = useRef(0);
  const followUp = useRef<(() => void) | null>(null);
  const completion = useRef<{ campaign: string; deliveryVersion: number; path: string } | null>(null);
  const changeTimer = useRef<number | null>(null);
  const alive = useRef(true);

  const saveOpening = useCallback(() => {
    if (opening.current) writeJson(OPENING_KEY(userId), opening.current);
  }, [userId]);

  /* ── the student's actions, queued when offline ─────────────── */

  const send = useCallback(
    async (item: QueuedAct) => {
      ownWriteAt.current = Date.now();
      const r = await api.act(item.campaign, item.action, item.event, env.current.zone, item.detail);
      if (!r.ok && !r.unavailable) {
        const queue = (readJson<QueuedAct[]>(QUEUE_KEY(userId)) ?? []).filter((q) => q.event !== item.event);
        writeJson(QUEUE_KEY(userId), [...queue, item].slice(-MAX_QUEUE));
      }
    },
    [api, userId],
  );

  const flushQueue = useCallback(async () => {
    const queue = readJson<QueuedAct[]>(QUEUE_KEY(userId)) ?? [];
    if (!queue.length) return;
    writeJson(QUEUE_KEY(userId), []);
    // Each carries its own event id, so one sent twice counts once.
    for (const item of queue) await send(item);
  }, [send, userId]);

  const act = useCallback(
    (action: StudentAct, extra: { slot?: string; code?: number } = {}) => {
      const s = showingRef.current;
      if (!s || s.testId) return;
      void send({
        campaign: s.campaign.id,
        action,
        event: crypto.randomUUID(),
        detail: { deliveryVersion: s.campaign.deliveryVersion, ...extra },
      });
    },
    [send],
  );

  /* ── asking, waiting, claiming, showing ─────────────────────── */

  const fetchList = useCallback(async (): Promise<MyPopups | null> => {
    if (unavailable.current) return null;
    if (typeof navigator !== "undefined" && navigator.onLine === false) return null;
    const r = await api.list(env.current.zone, env.current.ctx);
    if (!r.ok) {
      // Before the migration, ask no more in this visit.
      if (r.unavailable) unavailable.current = true;
      return null;
    }
    list.current = r.data;
    setOffset(clockOffset(r.data.now, Date.now()));
    if (changeTimer.current) window.clearTimeout(changeTimer.current);
    changeTimer.current = null;
    const wait = r.data.nextChangeAt ? Date.parse(r.data.nextChangeAt) - Date.parse(r.data.now) : NaN;
    if (Number.isFinite(wait) && wait < 24 * 3_600_000) {
      changeTimer.current = window.setTimeout(() => void attemptRef.current("live"), Math.max(0, wait) + 1_500 + Math.random() * 4_000);
    }
    return r.data;
  }, [api]);

  const signals = useCallback(() => {
    const active = document.activeElement;
    return {
      visible: document.visibilityState === "visible",
      overlayOpen: hasOpenOverlay(),
      shellBlocked: live.current.blocked,
      walkthroughOpen: live.current.tourOpen,
      captureOpen: live.current.captureOpen,
      editing: Boolean(active?.matches?.("input, textarea, select, [contenteditable=''], [contenteditable='true']")),
      lastInputAt: lastInput.current,
      openingStartedAt: opening.current?.startedAt ?? 0,
      lastInterruptionAt: lastInterruptionAt(),
    };
  }, []);

  /** Why a campaign must wait now, or null. A release's announcement also waits for work in progress. */
  const holdNow = useCallback(
    (opts: { critical?: boolean; test?: boolean; release?: boolean }) => {
      const s = signals();
      if (!opts.release) return holdReason(s, Date.now(), opts);
      const work = workInProgress();
      // Focus and Echo are in `blocked` already (the shell's FocusBusy and EchoBusy).
      return discoverHold({ ...s, focusActive: false, echoActive: false, unsavedWork: work.unsaved, uploadsPending: work.uploading, accountTransition: false, popupShowing: false }, Date.now());
    },
    [signals],
  );

  /** Resolves true at the next safe moment, false if the app went off screen or it took too long. */
  const waitSafe = useCallback(
    (opts: { critical?: boolean; test?: boolean; release?: boolean }) =>
      new Promise<boolean>((resolve) => {
        const until = Date.now() + SAFE_WAIT_MAX_MS;
        const check = () => {
          if (!alive.current) return resolve(false);
          const hold = holdNow(opts);
          if (hold === null) return resolve(true);
          if (hold === "hidden" || Date.now() > until) return resolve(false);
          window.setTimeout(check, 700);
        };
        check();
      }),
    [holdNow],
  );

  const show = useCallback(
    (s: Showing) => {
      noteInterruption();
      const o = opening.current;
      if (o) {
        o.presented += 1;
        if (s.campaign.priority === "critical") o.presentedCritical = true;
        saveOpening();
      }
      setShowing(s);
    },
    [saveOpening],
  );

  const attempt = useCallback(
    async (occasion: Occasion) => {
      if (running.current || showingRef.current || unavailable.current || !alive.current) return;
      running.current = true;
      try {
        const data = await fetchList();
        if (!data || data.paused || !alive.current) return;
        const o = opening.current ?? { presented: 0, presentedCritical: false };

        // A test the team sent this account: at the next safe moment, whatever the opening.
        const test = data.tests.find((t) => !shownTests.current.has(t.testId));
        if (test) {
          const def = parseDefinition(test.campaign.definition, { draft: false });
          shownTests.current.add(test.testId);
          if (def.ok && (await waitSafe({ test: true })) && !showingRef.current) {
            show({ campaign: { ...test.campaign, definition: def.value, test: true }, claimId: null, testId: test.testId, presented: false });
            return;
          }
        }

        // A release's announcement this student shouldn't get is never even claimed.
        for (const item of data.items) if (releaseDecision(item.id) === "skip") skip.current.add(item.id);

        for (let tries = 0; tries < 3; tries++) {
          const cand = pickCandidate(data.items, { opening: o, occasion, pathname: live.current.pathname, skip: skip.current });
          if (!cand) return;
          const critical = cand.priority === "critical";
          const release = releaseDecision(cand.id) === "announce";
          // A release's announcement is only for a student who hasn't explored it, perhaps on another
          // device: once an opening, this device takes the account's latest progress first.
          if (release && !releaseSynced.current) {
            releaseSynced.current = true;
            await syncRef.current(RELEASE_SYNC_WAIT_MS).catch(() => false);
            if (!alive.current) return;
            if (releaseDecision(cand.id) !== "announce") {
              skip.current.add(cand.id);
              continue;
            }
          }
          if (!(await waitSafe({ critical, release })) || showingRef.current) return;
          const claimId = crypto.randomUUID();
          const r = await api.claim(cand.id, claimId, env.current.zone, env.current.ctx);
          if (!r.ok || !r.data.ok) {
            skip.current.add(cand.id);
            continue;
          }
          const claimed = r.data;
          const def = parseDefinition(claimed.campaign.definition, { draft: false });
          // A campaign whose main button opens Discover (a release's announcement) is never shown where there's
          // no release to open: Discover off in this build, the release archived, or the summary unreadable.
          // It would invite students to something they can't reach. Given back, uncounted; it shows once it can.
          const opensDiscover = def.ok && def.value.actions.primary?.kind === "navigate" && def.value.actions.primary.target === "discover";
          if (opensDiscover && !studentHasRelease(summaryRef.current)) {
            skip.current.add(cand.id);
            void api.release(cand.id, claimId);
            continue;
          }
          // The moment passed while the claim was on its way, or the content doesn't check out: give it back.
          if (!def.ok || holdNow({ critical, release }) !== null || !alive.current || showingRef.current) {
            skip.current.add(cand.id);
            void api.release(cand.id, claimId);
            if (!def.ok) console.warn(`[popups] campaign ${cand.id} was left out: ${def.error}`);
            return;
          }
          setOffset(clockOffset(claimed.now, Date.now()));
          show({ campaign: { ...claimed.campaign, definition: def.value }, claimId, testId: null, presented: false });
          return;
        }
      } catch (e) {
        console.warn(`[popups] ${e instanceof Error ? e.message.slice(0, 160) : "couldn't check for campaigns"}`);
      } finally {
        running.current = false;
      }
    },
    [api, fetchList, show, holdNow, waitSafe, releaseDecision],
  );
  const attemptRef = useRef(attempt);
  attemptRef.current = attempt;

  // On screen: confirm the showing. Only now does it count.
  useEffect(() => {
    if (!showing || showing.presented) return;
    const s = showing;
    const id = window.setTimeout(() => {
      if (showingRef.current !== s) return;
      s.presented = true;
      if (s.testId) {
        void api.testSeen(s.testId, "shown");
        return;
      }
      if (s.claimId) {
        ownWriteAt.current = Date.now();
        void api.present(s.campaign.id, s.claimId, env.current.zone, env.current.ctx);
      }
    }, 250);
    return () => window.clearTimeout(id);
  }, [showing, api]);

  /* ── openings ──────────────────────────────────────────────── */

  useEffect(() => {
    alive.current = true;
    // Another account's state in this tab is not this one's business.
    try {
      for (let i = window.sessionStorage.length - 1; i >= 0; i--) {
        const k = window.sessionStorage.key(i);
        if (k?.startsWith("doordie:popups:") && !k.endsWith(userId)) window.sessionStorage.removeItem(k);
      }
    } catch {
      // Storage blocked.
    }
    const visible = () => document.visibilityState === "visible";
    const start = (isNew: boolean) => {
      // A new opening, or one that hasn't shown anything yet (a reload while a campaign waited).
      if (isNew || (opening.current?.presented ?? 0) === 0) {
        skip.current.clear();
        window.setTimeout(() => void attemptRef.current("opening"), ENTRY_SETTLE_MS + 200);
      }
    };
    const resolved = resolveOpening(readOpening(window.sessionStorage.getItem(OPENING_KEY(userId))), Date.now(), visible(), () => crypto.randomUUID());
    opening.current = resolved.state;
    saveOpening();
    void flushQueue();
    if (visible()) start(resolved.isNew);

    const onVisibility = () => {
      const r = resolveOpening(opening.current, Date.now(), visible(), () => crypto.randomUUID());
      opening.current = r.state;
      saveOpening();
      if (visible() && r.isNew) start(true);
    };
    const onOnline = () => {
      void flushQueue();
      if ((opening.current?.presented ?? 0) === 0) void attemptRef.current("opening");
    };
    const onInput = (e: Event) => {
      const t = e.target as HTMLElement | null;
      if (t?.closest?.("input, textarea, select, [contenteditable]")) lastInput.current = Date.now();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", onOnline);
    document.addEventListener("input", onInput, true);
    document.addEventListener("keydown", onInput, true);
    return () => {
      alive.current = false;
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", onOnline);
      document.removeEventListener("input", onInput, true);
      document.removeEventListener("keydown", onInput, true);
      if (changeTimer.current) window.clearTimeout(changeTimer.current);
      const s = showingRef.current;
      if (s?.claimId && !s.presented) void api.release(s.campaign.id, s.claimId);
      // Signed out or another account: the next sign-in is a new opening. (A reload never gets here.)
      try {
        window.sessionStorage.removeItem(OPENING_KEY(userId));
      } catch {
        // Storage blocked.
      }
    };
  }, [userId, api, flushQueue, saveOpening]);

  // Moving to another page: contextual campaigns, and whether a button's destination was reached.
  useEffect(() => {
    const done = completion.current;
    if (done && (pathname === done.path || pathname.startsWith(`${done.path}/`))) {
      completion.current = null;
      void send({ campaign: done.campaign, action: "completed", event: crypto.randomUUID(), detail: { deliveryVersion: done.deliveryVersion } });
    }
    if (list.current?.items.some((i) => i.mode === "contextual")) void attemptRef.current("navigation");
  }, [pathname, send]);

  /* ── live updates: ask again; take down what stopped ───────── */

  const onLive = useCallback(async () => {
    if (running.current) return;
    const data = await fetchList();
    const s = showingRef.current;
    if (data && s && !s.testId) {
      const stopped = !data.live.includes(s.campaign.id) || (data.paused && s.campaign.priority !== "critical");
      if (stopped) {
        followUp.current = null;
        setShowing(null);
        return;
      }
    }
    if (data && !s) void attemptRef.current("live");
  }, [fetchList]);
  usePlatformUpdates(["popups"], () => void onLive(), true);
  useAccountUpdates(
    userId,
    ["popups"],
    () => {
      // Our own writes echo back; another device's change is what this is for.
      if (Date.now() - ownWriteAt.current > 4_000) void onLive();
    },
    true,
  );

  /* ── what the buttons do ───────────────────────────────────── */

  const current = showing?.campaign ?? null;
  const media = current?.definition.content.media;
  const planContext = useMemo<PlanContext>(
    () => ({
      videoUrl: media?.kind === "youtube" && media.video ? watchUrl(media.video) : null,
      canOpen: (f) => canAccessFeature(access, f),
      helpAvailable: Boolean(help),
      captureAvailable: capture.available,
      discoverAvailable: studentHasRelease(discover),
    }),
    [media, access, help, capture.available, discover],
  );

  const close = useCallback(() => {
    const s = showingRef.current;
    if (s?.testId) void api.testSeen(s.testId, "closed");
    setShowing(null);
    const next = followUp.current;
    followUp.current = null;
    // After the dialog has let go of the overlay stack and of focus.
    if (next) window.setTimeout(next, 0);
  }, [api]);

  const slotAct = (slot: Slot): StudentAct | null => (slot === "primary" ? "primary" : slot === "secondary" ? "secondary" : slot === "postVideo" ? "post_video" : null);

  const onButton = useCallback(
    (action: PopupAction, slot: Slot) => {
      const s = showingRef.current;
      if (!s) return;
      const plan = planAction(action, planContext);
      const slotName = slot === "block" ? undefined : slot === "postVideo" ? "post_video" : slot;
      if (plan.type === "close") {
        act(plan.act, { slot: slotName });
        close();
      } else if (plan.type === "route") {
        act(slotAct(slot) ?? "primary");
        completion.current = s.testId ? null : { campaign: s.campaign.id, deliveryVersion: s.campaign.deliveryVersion, path: plan.href.split("#")[0] };
        followUp.current = () => router.push(plan.href);
        close();
      } else if (plan.type === "overlay") {
        act(slotAct(slot) ?? "primary");
        followUp.current = () => {
          if (plan.overlay === "appearance") onOpenAppearance();
          else if (plan.overlay === "capture") capture.open({}, true);
          else help?.open();
          act("completed");
        };
        close();
      } else if (plan.type === "submit") {
        act(slotAct(slot) ?? "primary");
      }
    },
    [act, capture, close, help, onOpenAppearance, planContext, router],
  );

  const onLink = useCallback(
    (action: PopupAction, slot: Slot) => {
      const plan = planAction(action, planContext);
      const named = slotAct(slot);
      if (named) act(named);
      if (plan.type === "link" && plan.act) act(plan.act);
      // The browser is opening the new tab; close after it has the click.
      window.setTimeout(close, 0);
    },
    [act, close, planContext],
  );

  const onDismiss = useCallback(
    (option: DismissOption) => {
      act(DISMISS_ACTION[option]);
      close();
    },
    [act, close],
  );

  const onClose = useCallback(() => {
    act("close");
    close();
  }, [act, close]);

  const onRespond = useCallback(
    async (block: string, answer: PopupAnswer): Promise<RespondResult> => {
      const s = showingRef.current;
      if (!s) return { ok: false };
      // A test keeps no answers.
      if (s.testId) return { ok: true, answer, results: null };
      ownWriteAt.current = Date.now();
      const r = await api.respond(s.campaign.id, block, answer);
      if (!r.ok) return { ok: false, reason: "offline" };
      return { ok: r.data.ok, reason: r.data.reason, answer: r.data.answer ?? null, results: r.data.results ?? null };
    },
    [api],
  );

  const onVideo = useCallback(
    (e: VideoEvent) => {
      const map = { requested: "video_requested", started: "video_started", ended: "video_ended", failed: "video_failed", external: "video_external" } as const;
      act(map[e.type], e.code !== undefined ? { code: e.code } : {});
    },
    [act],
  );

  const onInternalLink = useCallback(
    (href: string) => {
      act("close");
      followUp.current = () => router.push(href);
      close();
    },
    [act, close, router],
  );

  // The last campaign stays drawn while the dialog animates away; its video stops at once.
  const lastShown = useRef<Showing | null>(null);
  if (showing) lastShown.current = showing;
  const display = showing ?? lastShown.current;
  if (!display) return null;
  return (
    <Modal
      open={Boolean(showing)}
      onClose={onClose}
      ariaLabel={display.campaign.definition.content.headline}
      className={popupWidthClass(display.campaign.definition)}
      bodyClassName="p-0"
    >
      <div data-popup-campaign={display.campaign.id} data-popup-test={display.testId ? "true" : undefined}>
        <PopupCard
          campaign={display.campaign}
          closing={!showing}
          mode="live"
          consentScope={userId}
          clockOffset={offset}
          planContext={planContext}
          headingId={headingId}
          onClose={onClose}
          onButton={onButton}
          onLink={onLink}
          onDismiss={onDismiss}
          onRespond={onRespond}
          onVideo={onVideo}
          onInternalLink={onInternalLink}
        />
      </div>
    </Modal>
  );
}
