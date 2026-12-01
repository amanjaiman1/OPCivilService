/*
 * Who is signed in on this phone (the web's AuthProvider,
 * components/auth/auth-provider.tsx): the shared controller
 * (lib/auth/controller.ts) on the app's own Supabase client. Email links,
 * for confirming an account or resetting a password, open the web app.
 */
import { createContext, useContext, type ReactNode } from "react";
import { useAuthController, type AuthController } from "@/lib/auth/controller";

export type { AccountUser } from "@/lib/auth/controller";

/**
 * The web app's address (EXPO_PUBLIC_WEB_ORIGIN): email links and the pages
 * the app doesn't have (creating an account, a forgotten password) open
 * there. Without it, those links are left out.
 */
export const WEB_ORIGIN: string | null = process.env.EXPO_PUBLIC_WEB_ORIGIN?.replace(/\/$/, "") || null;
const origin = () => WEB_ORIGIN ?? "";

const AuthContext = createContext<AuthController | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const value = useAuthController({ origin });
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthController {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside an <AuthProvider>");
  return ctx;
}
