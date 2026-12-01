/*
 * The time the app's screens read. On a phone it is the device's clock,
 * with "today" changing at local midnight or when the app comes back to the
 * foreground on a later day (the web's shared clock in lib/hooks.ts, with
 * AppState in place of the page's visibility events). The development
 * screens fix it to the moment the web's reference screenshots show, so
 * the two can be compared number for number.
 *
 * Shared figures (lib/home.ts and the selectors) take the time as an
 * argument, so nothing below a screen reads the clock by itself.
 */
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import { toISODate } from "@/lib/utils";
import type { ISODate } from "@/lib/types";

export interface Clock {
  /** The current time. */
  now(): Date;
  /** The current calendar day, yyyy-mm-dd. */
  today: ISODate;
}

function useDeviceToday(): ISODate {
  const [today, setToday] = useState(() => toISODate(new Date()));
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = () => setToday(toISODate(new Date()));
    const schedule = () => {
      clearTimeout(timer);
      const now = new Date();
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1).getTime();
      // At most an hour at a time: timers drift while a phone sleeps.
      timer = setTimeout(() => {
        check();
        schedule();
      }, Math.min(Math.max(midnight - now.getTime(), 1_000), 3_600_000));
    };
    schedule();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        check();
        schedule();
      }
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, []);
  return today;
}

const ClockContext = createContext<Clock | null>(null);

/** Fixes the time for everything inside: the development screens. */
export function FixedClock({ at, children }: { at: Date; children: ReactNode }) {
  const value = useMemo<Clock>(() => ({ now: () => new Date(at), today: toISODate(at) }), [at]);
  return <ClockContext.Provider value={value}>{children}</ClockContext.Provider>;
}

function DeviceClock({ children }: { children: ReactNode }) {
  const today = useDeviceToday();
  const value = useMemo<Clock>(() => ({ now: () => new Date(), today }), [today]);
  return <ClockContext.Provider value={value}>{children}</ClockContext.Provider>;
}

/** The device's clock for everything inside, unless a FixedClock sits above. */
export function ClockProvider({ children }: { children: ReactNode }) {
  const outer = useContext(ClockContext);
  if (outer) return <>{children}</>;
  return <DeviceClock>{children}</DeviceClock>;
}

export function useClock(): Clock {
  const clock = useContext(ClockContext);
  if (!clock) throw new Error("useClock must be used inside a ClockProvider or FixedClock.");
  return clock;
}
