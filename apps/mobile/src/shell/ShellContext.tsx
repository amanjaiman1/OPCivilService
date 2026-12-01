/*
 * What a page asks of the shell around it: to go to another page, and to
 * open Daily Capture (the web's `CaptureSectionButton` and `useCapture`).
 * The shell decides what each does; a page only says where it wants to go.
 */
import { createContext, useContext } from "react";
import type { AccountMode } from "@/lib/account/session";
import type { CaptureTarget } from "@/lib/capture-routing";

export interface ShellApi {
  /** Whose session the shell is around: a cloud account, this device only, or the demo. */
  mode: AccountMode;
  /** A web path, as the web's links write it: "/goals?goal=g1". */
  navigate: (href: string) => void;
  /** Daily Capture, at a date or section. Absent where Capture isn't available, which hides its buttons, as on the web. */
  openCapture?: (target?: CaptureTarget) => void;
}

const ShellContext = createContext<ShellApi>({ mode: "demo", navigate: () => {} });

export const ShellProvider = ShellContext.Provider;

export function useShell(): ShellApi {
  return useContext(ShellContext);
}
