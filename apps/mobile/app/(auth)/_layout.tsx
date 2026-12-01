/*
 * Welcome and sign-in (the web's auth layout, app/(product)/(auth)/layout.tsx).
 * Someone signed in goes on into the app; a build without accounts has no
 * use for these screens.
 */
import { Redirect, Slot } from "expo-router";
import { useAuth } from "~/account/AuthProvider";
import { BootScreen } from "~/account/screens";

export default function AuthLayout() {
  const auth = useAuth();
  if (!auth.cloudEnabled || auth.status === "signedIn") return <Redirect href="/dashboard" />;
  if (auth.status === "loading") return <BootScreen />;
  return <Slot />;
}
