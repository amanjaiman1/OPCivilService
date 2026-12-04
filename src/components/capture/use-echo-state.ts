"use client";

import { useCallback, useSyncExternalStore } from "react";
import type { useEcho } from "@/components/echo/echo-provider";

/** The account's Echo runtime, as the provider hands it out (null until Echo has loaded). */
export type EchoHandle = NonNullable<ReturnType<typeof useEcho>["runtime"]>;
/** Echo's state, as its controller reports it. Named through the provider, the one way into Echo. */
export type EchoState = ReturnType<EchoHandle["controller"]["getSnapshot"]>;

const none = () => () => {};

/**
 * Echo's state, for Your day, once the account's Echo runtime has loaded
 * (null before). Reads the one controller Echo already has: nothing of
 * Echo's engine is loaded by this.
 */
export function useEchoHandleState(handle: EchoHandle | null): EchoState | null {
  const subscribe = useCallback((fn: () => void) => (handle ? handle.controller.subscribe(fn) : none()), [handle]);
  const get = useCallback(() => (handle ? handle.controller.getSnapshot() : null), [handle]);
  return useSyncExternalStore(subscribe, get, get);
}
