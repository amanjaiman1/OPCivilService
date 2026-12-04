"use client";

/* ════════════════════════════════════════════════════════════════
   ADMIN → USERS: ACTIVITY, AS IT READS (Project PULSE)
   The green dot, "Online now", "Last active 4 minutes ago" and the
   latest visit's times, for the list and the account dialog. Every time
   here is the database's: what it said when it answered, and "now" as
   this device reckons the database's clock (`useDbNow`), so a fast or
   slow clock on this computer neither ages anyone nor keeps them online.
   Nothing here asks the server for anything: the times tick on screen,
   and the page refreshes when someone's "online" may run out
   (`useRefreshWhenVisitsMayEnd`).
   ════════════════════════════════════════════════════════════════ */

import { useEffect, useRef, useState } from "react";
import { Tooltip } from "@/components/ui/tooltip";
import { agoLabel } from "@/lib/platform/user-directory";
import type { Presence } from "@/lib/platform/types";
import { cn } from "@/lib/utils";

const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });
const dayClock = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const fullClock = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const exactClock = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

/** "14:30" on the same day as `ref`, "19 Nov, 14:30" in the same year, the full date otherwise. */
export function shortTime(at: string, ref: Date = new Date()): string {
  const d = new Date(at);
  if (d.toDateString() === ref.toDateString()) return clock.format(d);
  return (d.getFullYear() === ref.getFullYear() ? dayClock : fullClock).format(d);
}

/** "Fri, 4 Dec 2026, 14:05:31", for the tooltip, screen readers and the account dialog. */
export const exactTime = (at: string) => exactClock.format(new Date(at));

/** "40 s", "22 min", "1 h 5 min". */
export function lasted(from: string, to: string | Date): string {
  const s = Math.max(0, Math.round((new Date(to).getTime() - new Date(from).getTime()) / 1000));
  if (s < 60) return `${s} s`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min`;
  return m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m / 60} h`;
}

/** "just arrived" in the first minute of a visit, then "22 min so far". */
export function soFar(from: string, now: number): string {
  return now - Date.parse(from) < 60_000 ? "just arrived" : `${lasted(from, new Date(now))} so far`;
}

/**
 * The database's time as this device reckons it: the device's clock moved
 * by how far it was from the database's when the last answer came, ticking
 * every `everyMs` while the page is on screen. Only redraws what's on
 * screen; never asks the server for anything.
 */
export function useDbNow(checkedAt: string | null | undefined, everyMs = 30_000): number {
  const [clockState, setClock] = useState(() => ({ offset: 0, now: Date.now() }));
  useEffect(() => {
    const t = checkedAt ? Date.parse(checkedAt) : NaN;
    if (Number.isFinite(t)) setClock({ offset: t - Date.now(), now: Date.now() });
  }, [checkedAt]);
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === "visible") setClock((c) => ({ ...c, now: Date.now() }));
    };
    const timer = window.setInterval(tick, everyMs);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [everyMs]);
  return clockState.now + clockState.offset;
}

/**
 * Online by the database's last word, and still within its time: if a
 * refresh hasn't come (offline, say), the dot still goes out when the
 * visit's 150 seconds are up, rather than staying green on old news.
 */
export function isOnline(p: Presence | null | undefined, now: number): boolean {
  if (!p?.online) return false;
  const until = p.onlineUntil ? Date.parse(p.onlineUntil) : NaN;
  return !Number.isFinite(until) || until > now;
}

export type PresenceState = "online" | "offline" | "none";
export const presenceState = (p: Presence | null | undefined, now: number): PresenceState => (!p ? "none" : isOnline(p, now) ? "online" : "offline");

/**
 * Looks again when someone's "online" may have run out. A visit that starts
 * or ends updates the page at once (live updates), but one that ended
 * without a word (the browser was killed) only shows when its time is up.
 * Timed by the database's clock (`checkedAt`), so a fast or slow clock on
 * this computer changes nothing. A timer for the moment it's due, never a poll.
 */
export function useRefreshWhenVisitsMayEnd(visits: readonly (Pick<Presence, "online" | "onlineUntil" | "checkedAt"> | null | undefined)[], refresh: () => void) {
  const latest = useRef(refresh);
  latest.current = refresh;
  let wait: number | null = null;
  let key = "";
  for (const v of visits) {
    if (!v?.online || !v.onlineUntil) continue;
    const ms = Date.parse(v.onlineUntil) - Date.parse(v.checkedAt);
    if (Number.isFinite(ms) && (wait === null || ms < wait)) wait = ms;
    key += `${v.checkedAt}|${v.onlineUntil}|`;
  }
  useEffect(() => {
    if (wait === null) return;
    // A moment after, so the database agrees it has run out.
    const timer = setTimeout(() => latest.current(), Math.max(0, wait) + 3_000);
    return () => clearTimeout(timer);
  }, [wait, key]);
}

/** The presence light: green and softly pulsing while online, a quiet grey once gone, nothing when never seen. */
export function PresenceDot({ state, className }: { state: PresenceState; className?: string }) {
  if (state === "none") return null;
  return (
    <span aria-hidden className={cn("relative inline-flex h-2.5 w-2.5 shrink-0", className)} data-presence={state}>
      {state === "online" && (
        <span className="absolute inset-0 animate-[ping_2.4s_cubic-bezier(0,0,0.2,1)_infinite] rounded-full bg-positive/45 motion-reduce:hidden" />
      )}
      <span className={cn("relative h-2.5 w-2.5 rounded-full ring-2 ring-card", state === "online" ? "bg-positive" : "bg-paper/25")} />
    </span>
  );
}

/** The account's initial, with its presence light on the edge. Decorative: the row says it in words. */
export function AccountAvatar({ email, state, className }: { email: string; state: PresenceState; className?: string }) {
  const initial = (email.trim().match(/[a-z0-9]/i)?.[0] ?? "?").toUpperCase();
  return (
    <span
      aria-hidden
      className={cn(
        "relative grid h-8 w-8 shrink-0 place-items-center rounded-full border text-[0.74rem] font-semibold transition-colors duration-500 sm:h-9 sm:w-9 sm:text-[0.78rem]",
        state === "online" ? "border-positive/35 bg-positive/10 text-positive" : "border-line bg-paper/[0.04] text-paper/65",
        className,
      )}
    >
      {initial}
      <PresenceDot state={state} className="absolute -bottom-px -right-px" />
    </span>
  );
}

/** "Online now", in the presence colour, with the dot. */
export function OnlineNow({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 font-semibold text-positive", className)}>
      <PresenceDot state="online" />
      Online now
    </span>
  );
}

/** "4 minutes ago", the exact moment on hover and for screen readers. */
export function Ago({ at, now, className }: { at: string; now: number; className?: string }) {
  const label = agoLabel(at, now);
  const exact = exactTime(at);
  return (
    <Tooltip content={exact} describe={false}>
      <time dateTime={new Date(at).toISOString()} className={cn("tabular", className)}>
        {label}
        <span className="sr-only">, {exact}</span>
      </time>
    </Tooltip>
  );
}

const dayOnly = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
const dayYear = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** When a visit ran: "13:30–14:02" today, "2 Dec, 13:30–14:02" another day, both ends dated across midnight. */
export function visitSpan(openedAt: string, left: string, now: number): string {
  const a = new Date(openedAt);
  const b = new Date(left);
  const today = new Date(now);
  if (a.toDateString() !== b.toDateString()) return `${shortTime(openedAt, today)} – ${shortTime(left, today)}`;
  const day = b.toDateString() === today.toDateString() ? "" : `${(b.getFullYear() === today.getFullYear() ? dayOnly : dayYear).format(b)}, `;
  return `${day}${clock.format(a)}–${clock.format(b)}`;
}

/** The latest visit in a line: "Since 14:02 · 28 min so far", or "Visit 13:30–14:02 · 32 min". */
export function VisitLine({ presence: p, now, className }: { presence: Presence; now: number; className?: string }) {
  if (!p.openedAt) return null;
  if (isOnline(p, now)) {
    return (
      <span className={cn("tabular block text-xs text-paper/55", className)}>
        Since {shortTime(p.openedAt, new Date(now))} · {soFar(p.openedAt, Math.max(now, Date.parse(p.seenAt)))}
      </span>
    );
  }
  const left = p.leftAt ?? p.seenAt;
  return (
    <span className={cn("tabular block text-xs text-paper/55", className)}>
      Visit {visitSpan(p.openedAt, left, now)} · {lasted(p.openedAt, left)}
    </span>
  );
}

/**
 * Last active, for a row: "Online now" with when the visit began, how long
 * ago with the visit's times, or "No recorded activity". Never a made-up time.
 */
export function LastActive({
  presence: p,
  now,
  compact = false,
  unavailable = false,
}: {
  presence: Presence | null | undefined;
  now: number;
  compact?: boolean;
  /** Visit times couldn't be looked up: say that, rather than "no recorded activity". */
  unavailable?: boolean;
}) {
  if (!p) return <span className="text-paper/50">{unavailable ? "Activity unavailable" : "No recorded activity"}</span>;
  if (isOnline(p, now)) {
    return (
      <span className="block min-w-0">
        <OnlineNow />
        {!compact && <VisitLine presence={p} now={now} className="mt-0.5" />}
      </span>
    );
  }
  return (
    <span className="block min-w-0">
      <span className="text-paper/80">
        {compact && <span className="text-paper/55">Last active </span>}
        <Ago at={p.seenAt} now={now} className="font-medium text-paper" />
      </span>
      {!compact && <VisitLine presence={p} now={now} className="mt-0.5" />}
    </span>
  );
}
