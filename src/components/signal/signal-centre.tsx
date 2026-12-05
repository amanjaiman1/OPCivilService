"use client";

import { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, BellOff, Check, CheckCheck, Clock, Megaphone, MessageSquareReply, Settings2, Sparkles, X } from "lucide-react";
import { useChronicle } from "@/lib/store";
import { cn } from "@/lib/utils";
import type { Priority } from "@/lib/notifications";
import { useInbox } from "@/components/platform/inbox";
import { useHelpFeedback } from "@/components/help/help-feedback";
import { useNotifications } from "@/components/notifications/use-notifications";
import { LoadingState } from "@/components/ui/loaders";
import { CENTRE_TABS, centreEntries, centreView, type CentreEntry, type CentreTab } from "@/lib/signal/centre";
import { useSignal } from "./signal-provider";

const SettingsPane = lazy(() => import("@/components/notifications/settings-pane").then((m) => ({ default: m.SettingsPane })));

/* ════════════════════════════════════════════════════════════════
   SIGNAL CENTRE — the bell's panel
   Everything in one list (lib/signal/centre.ts): what needs attention
   first, then today, yesterday and earlier; All, Unread, Preparation
   and Updates to narrow it. Reading something here reads it on every
   device. A reminder can be put off ("Later", an hour) or dismissed
   for today; the team's notifications can be read or opened.
   ════════════════════════════════════════════════════════════════ */

const DOT: Record<Priority, string> = { critical: "bg-danger", high: "bg-warning", normal: "bg-info", low: "bg-paper/30" };

function timeOf(at: number, now: number): string {
  const mins = Math.round((now - at) / 60_000);
  if (mins < 1) return "now";
  if (mins < 60) return `${mins} min ago`;
  const d = new Date(at);
  const today = new Date(now);
  if (d.toDateString() === today.toDateString()) return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return d.toLocaleDateString([], { day: "numeric", month: "short" });
}

function Row({ entry, now, onNavigate }: { entry: CentreEntry; now: number; onNavigate: () => void }) {
  const signal = useSignal();
  const team = useInbox();
  const help = useHelpFeedback();
  const dismiss = useChronicle((s) => s.dismissNotice);

  const read = () => {
    if (entry.announcementId) team?.markRead(entry.announcementId);
    else if (entry.eventKey) signal?.markRead([entry.eventKey]);
  };
  const open = () => {
    if (entry.origin === "responses") {
      help?.open("messages");
    } else if (entry.announcementId) {
      team?.markRead(entry.announcementId);
    } else if (entry.eventKey) {
      signal?.markRead([entry.eventKey], "opened");
    }
    onNavigate();
  };
  const Icon = entry.origin === "announcement" || entry.origin === "team" ? Megaphone : entry.origin === "responses" ? MessageSquareReply : null;

  return (
    <article
      data-centre-entry={entry.origin}
      className={cn(
        "group relative rounded-2xl border px-3.5 py-3 transition-colors",
        entry.read ? "border-line/60 bg-transparent" : "border-line bg-paper/[0.04]",
      )}
    >
      <div className="flex items-start gap-3">
        {Icon ? (
          <Icon className={cn("mt-0.5 h-4 w-4 shrink-0 text-accent", entry.read && "opacity-50")} aria-hidden />
        ) : (
          <span aria-hidden className={cn("mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full", DOT[entry.priority], entry.read && "opacity-35")} />
        )}
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-[0.66rem] font-semibold uppercase tracking-[0.07em] text-paper/40">
            <span className="truncate">{entry.categoryLabel}</span>
            <span aria-hidden>·</span>
            <time className="shrink-0 normal-case tracking-normal" dateTime={new Date(entry.at).toISOString()}>
              {entry.live && entry.at >= now - 60_000 ? "now" : timeOf(entry.at, now)}
            </time>
            {!entry.read && <span className="sr-only">, unread</span>}
          </p>
          <p className={cn("mt-0.5 text-sm font-semibold leading-snug tracking-snugg", entry.read ? "text-paper/55" : "text-paper")}>{entry.title}</p>
          {entry.body && <p className="mt-0.5 line-clamp-3 text-xs leading-relaxed text-paper/50">{entry.body}</p>}
          <div className="mt-2.5 flex items-center gap-1">
            {entry.origin === "responses" ? (
              <button type="button" onClick={open} className="lg-clear flex items-center gap-1 rounded-full px-2.5 py-1 text-[0.7rem] font-semibold text-paper transition-all">
                {entry.actionLabel}
                <ArrowRight className="h-3 w-3" aria-hidden />
              </button>
            ) : (
              <Link href={entry.href} onClick={open} className="lg-clear flex items-center gap-1 rounded-full px-2.5 py-1 text-[0.7rem] font-semibold text-paper transition-all">
                {entry.actionLabel}
                <ArrowRight className="h-3 w-3" aria-hidden />
              </Link>
            )}
            <span className="flex-1" />
            {!entry.read && entry.origin !== "responses" && (
              <button
                type="button"
                onClick={read}
                aria-label={`Mark "${entry.title}" as read`}
                title="Mark as read"
                className="lg-clear grid h-7 w-7 place-items-center rounded-full text-paper/60 transition-all hover:text-paper"
              >
                <Check className="h-3.5 w-3.5" aria-hidden />
              </button>
            )}
            {entry.notice && entry.kind === "reminder" && (
              <button
                type="button"
                onClick={() => signal?.snooze([entry.notice!.id])}
                aria-label={`Remind me about "${entry.title}" in an hour`}
                title="Later (in an hour)"
                className="lg-clear grid h-7 w-7 place-items-center rounded-full text-paper/60 transition-all hover:text-paper"
              >
                <Clock className="h-3.5 w-3.5" aria-hidden />
              </button>
            )}
            {entry.notice && (
              <button
                type="button"
                onClick={() => {
                  dismiss(entry.notice!.id);
                  signal?.markRead([entry.notice!.id]);
                }}
                aria-label={`Dismiss "${entry.title}"`}
                title="Dismiss for today"
                className="lg-clear grid h-7 w-7 place-items-center rounded-full text-paper/60 transition-all hover:text-paper"
              >
                <X className="h-3.5 w-3.5" aria-hidden />
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

export function SignalPanel({ onClose, placement }: { onClose: () => void; placement: "bar" | "rail" }) {
  const { inbox, settings, now } = useNotifications();
  const signal = useSignal();
  const team = useInbox();
  const markMany = useChronicle((s) => s.markNoticesRead);
  const [tab, setTab] = useState<CentreTab>("all");
  const [view, setView] = useState<"list" | "settings">("list");
  const dialog = useRef<HTMLDivElement>(null);
  const nowMs = now.getTime();

  const entries = useMemo(
    () => centreEntries({ notices: inbox.items, feed: signal?.feed ?? [], announcements: team?.items ?? [], unseenResponses: team?.unseenResponses ?? 0, now }),
    [inbox.items, signal?.feed, team?.items, team?.unseenResponses, now],
  );
  const list = useMemo(() => centreView(entries, tab, now), [entries, tab, now]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    dialog.current?.focus({ preventScroll: true });
    return () => {
      if (opener && document.contains(opener)) opener.focus({ preventScroll: true });
    };
  }, []);
  // Fresh when opened: another device may have read things a moment ago.
  useEffect(() => {
    signal?.refresh();
    // Once per opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const markAll = () => {
    const unread = entries.filter((e) => !e.read);
    markMany(unread.filter((e) => e.notice).map((e) => e.notice!.id));
    const keys = unread.filter((e) => e.eventKey && !e.announcementId).map((e) => e.eventKey!);
    if (keys.length) signal?.markRead(keys);
    if (unread.some((e) => e.announcementId)) team?.markAllRead();
  };

  return (
    <>
      <motion.div
        className="fixed inset-0 z-[55] bg-scrim/40 backdrop-blur-sm sm:bg-transparent sm:backdrop-blur-none"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.15 }}
        onClick={onClose}
      />
      <motion.div
        ref={dialog}
        tabIndex={-1}
        role="dialog"
        aria-label="Notifications"
        data-signal-centre
        initial={{ opacity: 0, y: 10, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 6, scale: 0.98 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        className={cn(
          "fixed inset-x-2 bottom-2 top-16 z-[56] flex flex-col overflow-hidden rounded-3xl border border-line bg-card shadow-lift outline-none sm:inset-x-auto sm:h-auto sm:max-h-[min(38rem,calc(100dvh-6rem))] sm:w-[25rem]",
          placement === "rail" ? "sm:bottom-4 sm:left-[6.5rem] sm:top-auto" : "sm:bottom-auto sm:right-4 sm:top-[4.6rem]",
        )}
      >
        <div className="flex items-center gap-2 border-b border-line px-4 py-3">
          <h2 className="font-display text-base font-semibold tracking-snugg text-paper">{view === "list" ? "Notifications" : "Notification settings"}</h2>
          <span className="flex-1" />
          {view === "list" && list.unread > 0 && (
            <button type="button" onClick={markAll} title="Mark all as read" aria-label="Mark all as read" className="lg-clear grid h-8 w-8 place-items-center rounded-full text-paper/60 transition-all hover:text-paper">
              <CheckCheck className="h-4 w-4" aria-hidden />
            </button>
          )}
          <button
            type="button"
            onClick={() => setView(view === "list" ? "settings" : "list")}
            title={view === "list" ? "Settings" : "Back to notifications"}
            aria-label={view === "list" ? "Notification settings" : "Back to notifications"}
            className={cn("lg-clear grid h-8 w-8 place-items-center rounded-full transition-all", view === "settings" ? "lg-on text-accent" : "text-paper/60 hover:text-paper")}
          >
            <Settings2 className="h-4 w-4" aria-hidden />
          </button>
          <button type="button" onClick={onClose} aria-label="Close notifications" className="lg-clear grid h-8 w-8 place-items-center rounded-full text-paper/60 transition-all hover:text-paper">
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>

        {view === "list" && (
          <div role="tablist" aria-label="Show" className="no-scrollbar flex gap-1 overflow-x-auto border-b border-line px-3 py-2">
            {CENTRE_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={cn(
                  "flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors",
                  tab === t.id ? "bg-accent/[0.14] text-accent" : "text-paper/55 hover:text-paper",
                )}
              >
                {t.label}
                {t.id === "unread" && list.counts.unread > 0 && <span className="tabular rounded-full bg-accent px-1.5 text-[0.6rem] leading-4 text-accent-fg">{list.counts.unread > 99 ? "99+" : list.counts.unread}</span>}
              </button>
            ))}
          </div>
        )}

        <div className="no-scrollbar flex-1 overflow-y-auto px-4 py-4">
          {view === "settings" ? (
            <Suspense fallback={<LoadingState scope="section" className="h-40 min-h-0" srLabel="Loading settings" />}>
              <SettingsPane settings={settings} />
            </Suspense>
          ) : list.sections.length === 0 ? (
            <Empty tab={tab} off={!settings.enabled} />
          ) : (
            <div className="space-y-5">
              {list.sections.map((section) => (
                <section key={section.id} aria-label={section.label}>
                  <p className={cn("eyebrow mb-2", section.id === "attention" && "text-warning")}>{section.label}</p>
                  <div className="space-y-2">
                    {section.entries.map((e) => (
                      <Row key={e.id} entry={e} now={nowMs} onNavigate={onClose} />
                    ))}
                  </div>
                </section>
              ))}
              <p className="pt-1 text-center text-[0.7rem] leading-relaxed text-paper/35">
                Reminders are worked out from your own records, so anything you resolve clears on its own. Read here, read on every device.
              </p>
            </div>
          )}
        </div>
      </motion.div>
    </>
  );
}

function Empty({ tab, off }: { tab: CentreTab; off: boolean }) {
  const Icon = off ? BellOff : Sparkles;
  const [title, body] = off
    ? ["Notifications are off", "Turn them on in settings to see what's due here."]
    : tab === "unread"
      ? ["You're all caught up", "Nothing unread. New reminders appear here as soon as something is due."]
      : tab === "updates"
        ? ["No updates", "Messages from the team and notices about your account appear here."]
        : ["Nothing needs you", "Revisions are on schedule, today is logged and no goal is slipping. This list fills itself in from your records."];
  return (
    <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
      <div className="mb-4 grid h-12 w-12 place-items-center rounded-full bg-paper/[0.06] text-accent">
        <Icon className="h-5 w-5" aria-hidden />
      </div>
      <p className="text-sm font-medium text-paper">{title}</p>
      <p className="mt-1 max-w-[16rem] text-xs leading-relaxed text-paper/45">{body}</p>
    </div>
  );
}
