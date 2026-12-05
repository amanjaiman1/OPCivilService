"use client";

/* ════════════════════════════════════════════════════════════════
   SIGNAL — the browser's calls
   The signed-in student's own functions (supabase/migrations/
   20261230120000_signal.sql, section 8). Each checks who is asking on
   the server; none can reach another account. Every call is best
   effort and never throws: the app keeps working without them, and the
   next refresh corrects anything a lost call left behind.
   ════════════════════════════════════════════════════════════════ */

import { supabase } from "../supabase";
import { isDemo } from "../demo/mode";
import { parseFeed, type FeedItem } from "./history";
import { parseDevices, type MyDevice } from "./guard";
import type { SurfacedReport } from "./local";

export type MarkAction = "read" | "opened" | "dismissed" | "snooze" | "unsnooze" | "confirmed";

const usable = () => Boolean(supabase) && !isDemo();

/** The account's recent events, newest first. Null when they couldn't be read. */
export async function fetchFeed(limit = 60): Promise<{ items: FeedItem[]; now: string | null } | null> {
  if (!usable()) return null;
  try {
    const { data, error } = await supabase!.rpc("signal_my_feed", { p_limit: limit, p_before: null });
    if (error) return null;
    const feed = parseFeed(data);
    return { items: feed.items, now: feed.now };
  } catch {
    return null;
  }
}

export async function markEvents(keys: readonly string[], action: MarkAction, until?: Date): Promise<boolean> {
  if (!usable() || keys.length === 0) return false;
  try {
    const { error } = await supabase!.rpc("signal_mark", { p_keys: keys.slice(0, 100), p_action: action, p_until: until ? until.toISOString() : null });
    return !error;
  } catch {
    return false;
  }
}

export async function reportSurfaced(items: readonly SurfacedReport[]): Promise<boolean> {
  if (!usable() || items.length === 0) return true;
  try {
    const { error } = await supabase!.rpc("signal_record_surfaced", { p_items: items.slice(0, 20) });
    return !error;
  } catch {
    return false;
  }
}

/** A Focus session going on this device (until when), or ended (null): everyday pushes wait for it. */
export async function reportFocus(until: Date | null): Promise<void> {
  if (!usable()) return;
  try {
    await supabase!.rpc("signal_set_focus", { p_until: until ? until.toISOString() : null });
  } catch {
    /* best effort: the server's planner also stops at quiet hours, whatever this says */
  }
}

export async function fetchDevices(): Promise<MyDevice[] | null> {
  if (!usable()) return null;
  try {
    const { data, error } = await supabase!.rpc("signal_my_devices");
    return error ? null : parseDevices(data);
  } catch {
    return null;
  }
}

export async function forgetDevice(id: string): Promise<boolean> {
  if (!usable()) return false;
  try {
    const { data, error } = await supabase!.rpc("signal_forget_device", { p_id: id });
    return !error && data === true;
  } catch {
    return false;
  }
}

/** SHA-256 of this device's push endpoint, as `signal_my_devices` names it. */
export async function endpointHash(endpoint: string): Promise<string | null> {
  try {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(endpoint));
    return Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, "0")).join("");
  } catch {
    return null;
  }
}
