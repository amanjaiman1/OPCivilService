"use client";

import { useCallback, useSyncExternalStore } from "react";
import { readKey, scopedKey, writeKey } from "@/lib/account/scope";
import type { ISODate } from "@/lib/types";

/* ════════════════════════════════════════════════════════════════
   PROJECT GENESIS — what Home remembers on this device
   Two small things, kept per account in this browser only, never synced
   and never part of the account's records:

   - steps put off with "Not now" (Home's own steps; the coach's are the
     coach's decisions, recorded where the Study Coach records them), each
     with the fingerprint it was put off at, so it returns when its facts
     change and never before;
   - Moments of Progress already acknowledged, so each is lit once and
     never replayed every time Home opens.

   The key is account-scoped (lib/account/scope.ts) and listed among the
   keys sign-out removes. With no active account (the interactive demo)
   it lives in memory and is gone when the tab is.
   ════════════════════════════════════════════════════════════════ */

export const HOME_MEMORY_KEY = "upsc-chronicle-home";

export interface HomeMemory {
  v: 1;
  /** Home's own steps put off: id → the fingerprint, and the day. */
  putOff: Record<string, { fp: string; on: ISODate }>;
  /** Moments already acknowledged. */
  seen: string[];
  /** Set once Home has run here: moments already there by then are acknowledged quietly. */
  started: boolean;
}

const EMPTY: HomeMemory = { v: 1, putOff: {}, seen: [], started: false };
const KEEP_DAYS = 21;
const KEEP_SEEN = 200;

const cache = new Map<string, HomeMemory>();
const listeners = new Set<() => void>();

function parse(raw: string | null): HomeMemory {
  if (!raw) return EMPTY;
  try {
    const v = JSON.parse(raw) as Partial<HomeMemory>;
    return {
      v: 1,
      putOff: v.putOff && typeof v.putOff === "object" ? v.putOff : {},
      seen: Array.isArray(v.seen) ? v.seen.filter((s): s is string => typeof s === "string").slice(-KEEP_SEEN) : [],
      started: v.started === true,
    };
  } catch {
    return EMPTY;
  }
}

function read(account: string): HomeMemory {
  const hit = cache.get(account);
  if (hit) return hit;
  const key = scopedKey(HOME_MEMORY_KEY);
  const memory = key ? parse(readKey(key)) : EMPTY;
  cache.set(account, memory);
  return memory;
}

function write(account: string, next: HomeMemory): void {
  cache.set(account, next);
  const key = scopedKey(HOME_MEMORY_KEY);
  if (key) writeKey(key, JSON.stringify(next));
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  // Another tab of the same account put something off: read it again.
  const onStorage = (e: StorageEvent) => {
    if (!e.key?.startsWith(`${HOME_MEMORY_KEY}:`)) return;
    cache.clear();
    listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

const daysOld = (on: ISODate, today: ISODate) => (Date.parse(today) - Date.parse(on)) / 86_400_000;

export function useHomeMemory(account: string) {
  const memory = useSyncExternalStore(
    subscribe,
    () => read(account),
    () => EMPTY,
  );

  const putOff = useCallback(
    (id: string, fp: string, today: ISODate) => {
      const now = read(account);
      const kept = Object.fromEntries(Object.entries(now.putOff).filter(([, v]) => daysOld(v.on, today) <= KEEP_DAYS));
      write(account, { ...now, putOff: { ...kept, [id]: { fp, on: today } } });
    },
    [account],
  );

  const acknowledge = useCallback(
    (ids: string[]) => {
      const now = read(account);
      const fresh = ids.filter((id) => !now.seen.includes(id));
      if (!fresh.length && now.started) return;
      write(account, { ...now, started: true, seen: [...now.seen, ...fresh].slice(-KEEP_SEEN) });
    },
    [account],
  );

  return { memory, putOff, acknowledge };
}

/** The fingerprints of steps put off, as the Next Step Engine reads them. */
export function putOffFingerprints(memory: HomeMemory): Record<string, string> {
  return Object.fromEntries(Object.entries(memory.putOff).map(([id, v]) => [id, v.fp]));
}
