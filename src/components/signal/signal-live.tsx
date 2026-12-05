"use client";

/* ════════════════════════════════════════════════════════════════
   SIGNAL LIVE — notifications inside the open app
   Decides, once a minute and whenever something changes, whether to
   show a banner, using the same policy as the server's pushes over the
   same history, so the day's budget is one budget across both:

     1. something another part of the app published (a Focus interval
        finished; lib/signal/bus.ts), while it's still fresh;
     2. a notification from the team not seen yet;
     3. a reminder the policy says is due now (policy.ts);
     4. an acknowledgement (a goal completed, a streak reached).

   Nothing is shown while the student is in the middle of something: a
   dialog or sheet, the command palette, an entry with unsaved work,
   typing, Daily Capture, a walkthrough, Echo, a Focus session (only
   Focus's own news then), the notification centre itself, or with the
   app in the background. One at a time, at least half a minute apart,
   and never on the heels of another in-app interruption.

   With the app in the background and no device notifications on this
   device (no push subscription), a due reminder is shown by the page
   as a system notification instead, as before SIGNAL.

   It also hosts the two invitations, at most one a visit, at a calm
   moment: first Smart mode, for an account still on its earlier
   settings (lib/signal/upgrade.ts); otherwise turning on device
   notifications here (lib/signal/connect.ts), except on the dashboard
   while its card already asks (connect-card.tsx).
   ════════════════════════════════════════════════════════════════ */

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useCapture } from "@/components/capture/capture-provider";
import { useFocus } from "@/components/focus/focus-provider";
import { useNotificationPermission, useNotifications } from "@/components/notifications/use-notifications";
import { showDeviceNotification } from "@/components/notifications/notifier";
import { interruptedWithin, noteInterruption } from "@/components/platform/interruptions";
import { useInbox } from "@/components/platform/inbox";
import { hasOpenOverlay, subscribeOverlays } from "@/components/ui/modal";
import { useWalkthrough } from "@/components/walkthrough/walkthrough-context";
import { heldWork, subscribeWork } from "@/lib/work-in-progress";
import { detectPlatform, isPushConfigured, isPushSupported, usePushSubscription } from "@/lib/push";
import { isStandalone } from "@/lib/pwa";
import { isCloudConfigured } from "@/lib/supabase";
import { useChronicle } from "@/lib/store";
import { toISODate } from "@/lib/utils";
import type { NoticeView } from "@/lib/notifications";
import { subscribeSignals, type QueuedSignal } from "@/lib/signal/bus";
import { bellCount, centreEntries } from "@/lib/signal/centre";
import { reportFocus } from "@/lib/signal/client";
import { connectCardDue, connectState, hasUsefulRecord, inviteDue, laterUntil } from "@/lib/signal/connect";
import { answered, roundFor } from "@/lib/signal/history";
import type { SurfacedReport } from "@/lib/signal/local";
import { SIGNAL_CATEGORY_LABEL, safeHref, type SignalCategory } from "@/lib/signal/model";
import { decideInterruption, pickAcknowledgement, surfacedFor, type Decision, type Surfaced } from "@/lib/signal/policy";
import { choosePersonality, signalSettings } from "@/lib/signal/settings";
import { UPGRADE_AFTER_MS, upgradeDue, upgradeLaterUntil, upgradeOffer, type UpgradeOffer } from "@/lib/signal/upgrade";
import { CONNECT_CARD_PATH } from "./connect-card";
import { ConnectSheet } from "./connect-sheet";
import { SignalBanner, type BannerModel } from "./signal-banner";
import { useSignal, type SignalValue } from "./signal-provider";
import { UpgradeSheet } from "./upgrade-sheet";

/** The first banner of a visit waits until the app has settled. */
const SETTLE_MS = 6_000;
/** Between one banner and the next, and after any other in-app interruption. */
const SPACING_MS = 30_000;
/** A push the open app is handed is shown at once, but never on top of one shown this recently. */
const HANDOFF_SPACING_MS = 4_000;
const FOCUS_REPORT_MS = 60 * 60_000;

interface Shown extends BannerModel {
  keys: string[];
  href: string | null;
  /** Instead of following `href`. */
  run?: () => void;
  /** Marked read on the server and in the records when acted on. */
  readOnAction: boolean;
}

const label = (category: string) => SIGNAL_CATEGORY_LABEL[category as SignalCategory] ?? "DoOrDie";

function useVisible(): boolean {
  return useSyncExternalStore(
    (fn) => {
      document.addEventListener("visibilitychange", fn);
      return () => document.removeEventListener("visibilitychange", fn);
    },
    () => document.visibilityState === "visible",
    () => true,
  );
}

/** Something is being typed into: never interrupt it. */
function useTyping(): boolean {
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const check = () => {
      const el = document.activeElement as HTMLElement | null;
      if (!el) return setTyping(false);
      const input = el.tagName === "INPUT" && !["checkbox", "radio", "button", "submit", "reset", "range", "color", "file", "image"].includes((el as HTMLInputElement).type);
      setTyping(input || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);
    };
    const later = () => window.setTimeout(check, 0);
    document.addEventListener("focusin", check);
    document.addEventListener("focusout", later);
    return () => {
      document.removeEventListener("focusin", check);
      document.removeEventListener("focusout", later);
    };
  }, []);
  return typing;
}

export function SignalLive({ blocked }: { blocked: boolean }) {
  const signal = useSignal();
  if (!signal?.enabled) return null;
  return <LiveHost blocked={blocked} signal={signal} />;
}

function LiveHost({ blocked, signal }: { blocked: boolean; signal: SignalValue }) {
  const router = useRouter();
  const pathname = usePathname();
  const { inbox, now, ready, evaluated } = useNotifications();
  const notify = useChronicle((s) => s.notify);
  const update = useChronicle((s) => s.updateNotifySettings);
  const engaged = useChronicle((s) => s.journal.length >= 2 || s.revisions.length >= 2 || s.goals.length >= 1);
  const useful = useChronicle((s) => hasUsefulRecord(s));
  const settings = useMemo(() => signalSettings(notify), [notify]);
  const focus = useFocus();
  const capture = useCapture();
  // A lesson, a guide or an offer card is showing: banners wait (Project LUMEN).
  const { busy: walkthroughOpen } = useWalkthrough();
  const team = useInbox();
  const { permission } = useNotificationPermission();
  const push = usePushSubscription();
  const overlay = useSyncExternalStore(subscribeOverlays, hasOpenOverlay, () => false);
  const held = useSyncExternalStore(subscribeWork, () => heldWork().length > 0, () => false);
  const visible = useVisible();
  const typing = useTyping();

  const focusing = focus.status !== null;
  const deferred = blocked || overlay || held || typing || walkthroughOpen || capture.opened || signal.centreOpen;
  const [banner, setBanner] = useState<Shown | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  /** The invitation to Smart mode, as offered when it opened (switching changes what would be offered). */
  const [upgrade, setUpgrade] = useState<UpgradeOffer | null>(null);
  /** One invitation sheet a visit, whichever it is. */
  const sheetShown = useRef(false);
  const [tick, setTick] = useState(0);
  const openedAt = useRef(Date.now());
  const lastBannerAt = useRef(0);
  const queue = useRef<QueuedSignal[]>([]);
  const signalRef = useRef(signal);
  signalRef.current = signal;

  /** Re-decide in `ms` (a wait shorter than the minute's tick). */
  const recheck = useCallback((ms: number) => {
    const id = window.setTimeout(() => setTick((t) => t + 1), Math.max(250, ms));
    return () => window.clearTimeout(id);
  }, []);

  /* ── what the rest of the app publishes ───────────────────── */
  useEffect(
    () =>
      subscribeSignals((s) => {
        if (!queue.current.some((q) => q.key === s.key)) queue.current.push(s);
        setTick((t) => t + 1);
      }),
    [],
  );

  /* ── Focus: report it, so pushes wait; and say when an interval ends ── */
  useEffect(() => {
    if (!focusing) return;
    void reportFocus(new Date(Date.now() + FOCUS_REPORT_MS));
    const id = window.setInterval(() => void reportFocus(new Date(Date.now() + FOCUS_REPORT_MS)), FOCUS_REPORT_MS / 2);
    return () => {
      window.clearInterval(id);
      void reportFocus(null);
    };
  }, [focusing]);
  const lastStatus = useRef(focus.status);
  useEffect(() => {
    const before = lastStatus.current;
    lastStatus.current = focus.status;
    if (before !== "running" || (focus.status !== "waiting" && focus.status !== "break")) return;
    const minute = Math.floor(Date.now() / 60_000);
    queue.current.push({
      key: `focus:done:${minute}`,
      kind: "timer",
      source: "focus",
      title: focus.status === "break" ? "Focus interval complete" : "Your Focus session is waiting",
      body: focus.status === "break" ? "Time for a short break. The next interval starts when you're ready." : "The interval is done. Open Focus to carry on or finish.",
      href: null,
      actionLabel: "Open Focus",
      priority: "normal",
      ttlMs: 60_000,
      until: Date.now() + 60_000,
    });
    setTick((t) => t + 1);
  }, [focus.status]);

  const show = useCallback((b: Shown, records: Surfaced[], reports: SurfacedReport[]) => {
    signalRef.current.recordShown(records, reports);
    noteInterruption();
    lastBannerAt.current = Date.now();
    setBanner(b);
  }, []);

  /* ── a push handed over by the service worker while the app is on screen ── */
  const handoffRef = useRef<(h: { key: string; kind: string; title: string; body: string; href: string }) => boolean>(() => false);
  handoffRef.current = (h) => {
    if (!settings.inApp || deferred || !visible) return false;
    if (banner && Date.now() - lastBannerAt.current < HANDOFF_SPACING_MS) return false;
    // The in-app words where the app knows them: the push itself may say less on a lock screen.
    const notice = inbox.items.find((n) => n.id === h.key);
    const event = signal.feed.find((e) => e.key === h.key);
    const kind = h.kind === "announcement" ? "announcement" : h.kind === "test" ? "timer" : "reminder";
    show(
      {
        id: `push:${h.key}:${Date.now()}`,
        kind,
        categoryLabel: notice ? label(notice.category) : event ? label(String(event.category)) : h.kind === "test" ? "Test" : "DoOrDie",
        priority: notice?.priority ?? event?.priority ?? "normal",
        title: notice?.title ?? event?.title ?? h.title,
        body: notice?.body ?? event?.body ?? h.body,
        actionLabel: notice?.cta ?? event?.actionLabel ?? "Open",
        later: kind === "reminder",
        keys: [h.key],
        href: safeHref(notice?.href ?? event?.href ?? h.href),
        readOnAction: true,
      },
      [],
      [],
    );
    return true;
  };
  useEffect(() => {
    signal.onHandoff((h) => handoffRef.current(h));
    return () => signal.onHandoff(null);
  }, [signal]);

  /* ── the decision ───────────────────────────────────────────── */
  useEffect(() => {
    if (!ready || !evaluated || !signal.loaded || banner || inviteOpen || upgrade || deferred || !visible || !settings.enabled) return;
    const at = Date.now();
    const sinceOpen = at - openedAt.current;
    if (sinceOpen < SETTLE_MS) return recheck(SETTLE_MS - sinceOpen);
    const sinceLast = at - lastBannerAt.current;
    if (sinceLast < SPACING_MS) return recheck(SPACING_MS - sinceLast);
    if (interruptedWithin(SPACING_MS)) return recheck(SPACING_MS);
    const local = new Date(at);
    const today = toISODate(local);
    const s = signalRef.current;

    // 1. Published by the app itself (Focus, Echo): its own news, even during Focus.
    queue.current = queue.current.filter((q) => q.until > at && !s.history.some((r) => r.key === q.key));
    const next = queue.current.shift();
    if (next) {
      const run = next.source === "focus" ? () => focus.open() : undefined;
      show(
        {
          id: `bus:${next.key}`,
          kind: next.kind === "acknowledgement" ? "acknowledgement" : "timer",
          categoryLabel: next.source === "focus" ? "Focus" : next.source === "echo" ? "Echo" : "DoOrDie",
          priority: next.priority,
          title: next.title,
          body: next.body,
          actionLabel: next.actionLabel ?? "Open",
          later: false,
          keys: [next.key],
          href: next.href,
          run,
          readOnAction: false,
        },
        [{ key: next.key, dedupeKey: next.key, group: `bus:${next.key}`, at, day: today, window: null, channel: "banner", routine: false, round: 1 }],
        [{ key: next.key, round: 1, channel: "banner", kind: next.kind === "acknowledgement" ? "acknowledgement" : "timer", source: next.source === "focus" ? "focus" : "rules", title: next.title, body: next.body, href: next.href ?? "/dashboard", category: next.source === "focus" ? "focus" : "account", priority: next.priority, dedupeKey: next.key, groupKey: `bus:${next.key}`, localDay: today, routine: false }],
      );
      return;
    }
    if (focusing || !settings.inApp) return;

    // 2. From the team: once, unless they muted the team's notifications.
    if (!settings.mutedCategories.includes("updates")) {
      const campaign = s.feed.find(
        (e) =>
          e.kind === "announcement" &&
          !e.surfacedAt &&
          !answered(e) &&
          (!e.expiresAt || Date.parse(e.expiresAt) > at) &&
          !s.local.surfaced.some((r) => r.key === e.key),
      );
      if (campaign) {
        show(
          {
            id: `team:${campaign.key}`,
            kind: "announcement",
            categoryLabel: "From the team",
            priority: campaign.priority,
            title: campaign.title,
            body: campaign.body,
            actionLabel: campaign.actionLabel ?? "Open",
            later: false,
            keys: [campaign.key],
            href: safeHref(campaign.href),
            readOnAction: true,
          },
          [{ key: campaign.key, dedupeKey: campaign.dedupeKey, group: campaign.key, at, day: today, window: null, channel: "banner", routine: false, round: campaign.round }],
          [{ key: campaign.key, round: campaign.round, channel: "banner", kind: "reminder", title: campaign.title, body: campaign.body, href: campaign.href, category: "updates", priority: campaign.priority, dedupeKey: campaign.dedupeKey, routine: false }],
        );
        return;
      }
    }

    // 3. A reminder that's due now, by the shared policy.
    const candidates = inbox.deliverable.filter((n) => !s.answered.has(n.id));
    const decision: Decision = decideInterruption({ candidates, settings, local, instant: local, surfaced: s.history, focusing, snoozedUntil: s.snoozes });
    if (decision.kind === "interrupt") {
      const rounds: Record<string, number> = {};
      const members = decision.notices.filter((n) => {
        const r = roundFor(n.id, s.feed, s.local.surfaced);
        if (r !== null) rounds[n.id] = r;
        return r !== null;
      });
      if (members.length) {
        const d = { ...decision, notices: members };
        const records = surfacedFor(d, "banner", at, today, rounds);
        const reports = members.map((n): SurfacedReport => ({
          key: n.id,
          round: rounds[n.id],
          channel: "banner",
          kind: "reminder",
          source: "rules",
          title: n.title,
          body: n.body,
          actionLabel: n.cta,
          href: n.href,
          category: n.category,
          priority: n.priority,
          ruleId: n.ruleId,
          dedupeKey: n.dedupeKey,
          groupKey: d.group,
          windowId: d.window,
          localDay: today,
          routine: true,
        }));
        const grouped = members.length > 1;
        const lead: NoticeView = members[0];
        show(
          {
            id: `rules:${d.group}`,
            kind: grouped ? "group" : "reminder",
            categoryLabel: grouped ? "Reminders" : label(lead.category),
            priority: lead.priority,
            title: grouped ? d.title : lead.title,
            body: grouped ? "" : lead.body,
            lines: grouped ? members.slice(0, 3).map((n) => n.title) : undefined,
            more: grouped && members.length > 3 ? members.length - 3 : undefined,
            actionLabel: grouped ? "View all" : lead.cta,
            later: true,
            keys: members.map((n) => n.id),
            href: grouped ? null : safeHref(lead.href),
            run: grouped ? () => s.setCentreOpen(true) : undefined,
            readOnAction: !grouped,
          },
          records,
          reports,
        );
        return;
      }
    }

    // 4. An acknowledgement, at most two a day.
    const ack = pickAcknowledgement({ settings, local, instant: local, surfaced: s.history, focusing, snoozedUntil: s.snoozes, notices: inbox.items.filter((n) => !s.answered.has(n.id)) });
    if (ack) {
      show(
        {
          id: `ack:${ack.id}`,
          kind: "acknowledgement",
          categoryLabel: label(ack.category),
          priority: "low",
          title: ack.title,
          body: ack.body,
          actionLabel: ack.cta,
          later: false,
          keys: [ack.id],
          href: safeHref(ack.href),
          readOnAction: true,
        },
        [{ key: ack.id, dedupeKey: ack.dedupeKey, group: `ack:${ack.id}`, at, day: today, window: null, channel: "banner", routine: false, round: 1 }],
        [{ key: ack.id, round: 1, channel: "banner", kind: "acknowledgement", source: "rules", title: ack.title, body: ack.body, actionLabel: ack.cta, href: ack.href, category: ack.category, priority: "low", ruleId: ack.ruleId, dedupeKey: ack.dedupeKey, groupKey: `ack:${ack.id}`, localDay: today, routine: false }],
      );
    }
  }, [ready, evaluated, signal.loaded, banner, inviteOpen, upgrade, deferred, visible, settings, inbox, now, tick, focusing, recheck, show, focus]);

  /* ── in the background, on a device without push: the page notifies, as before ── */
  const paging = useRef(false);
  useEffect(() => {
    if (visible || !ready || !evaluated || !signal.loaded || paging.current) return;
    if (!settings.enabled || !settings.deliver || permission !== "granted" || push.subscribed !== false) return;
    const at = Date.now();
    const local = new Date(at);
    const today = toISODate(local);
    const s = signalRef.current;
    const candidates = inbox.deliverable.filter((n) => !s.answered.has(n.id));
    const decision = decideInterruption({ candidates, settings, local, instant: local, surfaced: s.history, focusing, snoozedUntil: s.snoozes });
    if (decision.kind !== "interrupt") return;
    const rounds: Record<string, number> = {};
    const members = decision.notices.filter((n) => {
      const r = roundFor(n.id, s.feed, s.local.surfaced);
      if (r !== null) rounds[n.id] = r;
      return r !== null;
    });
    if (!members.length) return;
    const d = { ...decision, notices: members };
    const grouped = members.length > 1;
    paging.current = true;
    void showDeviceNotification({
      title: grouped ? d.title : members[0].title,
      body: grouped ? d.body : members[0].body,
      href: grouped ? "/dashboard" : safeHref(members[0].href),
      tag: d.group,
    })
      .then((shown) => {
        if (!shown) return;
        const reports = members.map((n): SurfacedReport => ({
          key: n.id, round: rounds[n.id], channel: "page", kind: "reminder", source: "rules", title: n.title, body: n.body, actionLabel: n.cta,
          href: n.href, category: n.category, priority: n.priority, ruleId: n.ruleId, dedupeKey: n.dedupeKey, groupKey: d.group, windowId: d.window, localDay: today, routine: true,
        }));
        s.recordShown(surfacedFor(d, "page", at, today, rounds), reports);
      })
      .finally(() => {
        paging.current = false;
      });
  }, [visible, ready, evaluated, signal.loaded, settings, permission, push.subscribed, inbox, now, focusing]);

  /* ── the app's badge: what the bell counts ─────────────────── */
  const count = useMemo(
    () => bellCount(centreEntries({ notices: inbox.items, feed: signal.feed, announcements: team?.items ?? [], unseenResponses: team?.unseenResponses ?? 0, now: new Date(now) })),
    [inbox.items, signal.feed, team?.items, team?.unseenResponses, now],
  );
  useEffect(() => {
    if (!evaluated || typeof navigator === "undefined" || !("setAppBadge" in navigator)) return;
    if (count > 0) void navigator.setAppBadge(count).catch(() => {});
    else void navigator.clearAppBadge().catch(() => {});
  }, [evaluated, count]);

  /* ── the invitation to turn on device notifications ────────── */
  const platform = useMemo(() => detectPlatform(), []);
  const standalone = useMemo(() => isStandalone(), []);
  const state = connectState({ configured: isPushConfigured, cloud: isCloudConfigured, supported: isPushSupported(), platform, standalone, permission, subscribed: push.subscribed });
  // The dashboard's card already asks, in the page: the sheet doesn't ask over it (connect-card.tsx).
  const cardShowing =
    pathname === CONNECT_CARD_PATH &&
    push.subscribed !== null &&
    connectCardDue({
      state,
      enabled: settings.enabled,
      declined: notify?.inviteDeclined === true,
      invite: signal.local.invite,
      now: Date.now(),
      useful,
      deliver: settings.deliver,
      disconnected: signal.local.disconnectedAt !== null,
    });
  const offer = useMemo(() => upgradeOffer(settings), [settings]);
  useEffect(() => {
    if (sheetShown.current || inviteOpen || upgrade || banner || deferred || !visible || !ready || focusing) return;
    const at = Date.now();
    const openFor = at - openedAt.current;

    // An account on its earlier settings is offered Smart mode first.
    const declinedUpgrade = notify?.upgradeDeclined === true;
    if (upgradeDue({ offer, declined: declinedUpgrade, state: signal.local.upgrade, now: at, openFor })) {
      if (interruptedWithin(60_000) || at - lastBannerAt.current < SPACING_MS) return recheck(SPACING_MS);
      sheetShown.current = true;
      noteInterruption();
      signal.setUpgrade({ ...signal.local.upgrade, shownAt: at });
      setUpgrade(offer);
      return;
    }
    const waitForUpgrade = offer && !declinedUpgrade && openFor < UPGRADE_AFTER_MS && upgradeDue({ offer, declined: false, state: signal.local.upgrade, now: at, openFor: UPGRADE_AFTER_MS });
    if (waitForUpgrade) return recheck(UPGRADE_AFTER_MS - openFor);

    if (cardShowing) return;
    const due = inviteDue({
      state,
      declined: notify?.inviteDeclined === true,
      invite: signal.local.invite,
      now: at,
      openFor,
      engaged,
      wanted: settings.deliver,
    });
    if (!due) return;
    if (interruptedWithin(60_000) || at - lastBannerAt.current < SPACING_MS) return recheck(SPACING_MS);
    sheetShown.current = true;
    noteInterruption();
    signal.setInvite({ ...signal.local.invite, shownAt: at });
    setInviteOpen(true);
  }, [inviteOpen, upgrade, banner, deferred, visible, ready, focusing, state, cardShowing, offer, notify?.inviteDeclined, notify?.upgradeDeclined, signal, engaged, settings.deliver, now, tick, recheck]);

  /* ── the banner's buttons ───────────────────────────────────── */
  const close = useCallback(() => setBanner(null), []);
  const act = useCallback(() => {
    if (!banner) return;
    if (banner.readOnAction) signal.markRead(banner.keys, "opened");
    if (banner.run) banner.run();
    else if (banner.href) router.push(banner.href);
    setBanner(null);
  }, [banner, signal, router]);
  const later = useCallback(() => {
    if (!banner) return;
    signal.snooze(banner.keys);
    setBanner(null);
  }, [banner, signal]);

  // A dialog opening over a banner takes it away; it stays in the centre.
  useEffect(() => {
    if (banner && (overlay || capture.opened || signal.centreOpen)) setBanner(null);
  }, [banner, overlay, capture.opened, signal.centreOpen]);

  return (
    <>
      <SignalBanner banner={banner} onAction={act} onLater={later} onClose={close} />
      {upgrade && (
        <UpgradeSheet
          open
          offer={upgrade}
          onSwitch={() => update(choosePersonality("smart"))}
          onKeep={() => {
            update({ upgradeDeclined: true });
            setUpgrade(null);
          }}
          onLater={() => {
            signal.setUpgrade(upgradeLaterUntil(signal.local.upgrade, Date.now()));
            setUpgrade(null);
          }}
          onDone={() => setUpgrade(null)}
        />
      )}
      {inviteOpen && (
        <ConnectSheet
          open
          state={state}
          platform={platform}
          standalone={standalone}
          onLater={() => {
            signal.setInvite(laterUntil(signal.local.invite, Date.now()));
            setInviteOpen(false);
          }}
          onDecline={() => {
            update({ inviteDeclined: true });
            setInviteOpen(false);
          }}
          onDone={() => {
            signal.setInvite({ ...signal.local.invite, until: Date.now() + 30 * 86_400_000 });
            setInviteOpen(false);
          }}
        />
      )}
    </>
  );
}
