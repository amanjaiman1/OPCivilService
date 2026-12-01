"use client";

import { createContext, useContext } from "react";
import { useAuthController, type AuthController } from "@/lib/auth/controller";

/* Who is signed in, and signing in and out, are shared with the native app:
   lib/auth/controller.ts. This puts them in reach of the web's pages. */
export {
  readStoredSessionUser,
  SIGN_OUT_WAIT_MS,
  type AccountUser,
  type AuthResult,
  type AuthStatus,
} from "@/lib/auth/controller";

const AuthContext = createContext<AuthController | null>(null);

const origin = () => (typeof window === "undefined" ? "" : window.location.origin);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const value = useAuthController({ origin });
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthController {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within an AuthProvider");
  return ctx;
}
