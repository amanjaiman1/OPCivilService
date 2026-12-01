/*
 * The welcome screen (the web's /welcome): what DoOrDie is, and the way in.
 * After a sign-out whose last changes hadn't reached the cloud, it says
 * where they are.
 */
import { useRouter } from "expo-router";
import { useAuth } from "~/account/AuthProvider";
import { WelcomeScreen } from "~/account/AuthScreens";

export default function Welcome() {
  const router = useRouter();
  const { landing } = useAuth();
  // The sign-out's landing says whether the latest changes stayed on this phone (`/welcome?unsynced=1`).
  const unsynced = Boolean(landing?.includes("unsynced=1"));
  return (
    <WelcomeScreen
      onSignIn={() => router.push("/login")}
      notice={
        unsynced
          ? {
              tone: "info",
              text: "You're signed out. Your latest changes hadn't reached the cloud yet, so they're kept on this phone, for your account only, and will sync the next time you sign in here.",
            }
          : null
      }
    />
  );
}
