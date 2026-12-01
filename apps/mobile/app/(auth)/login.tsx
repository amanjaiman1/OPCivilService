/*
 * Sign in (the web's /login): email and password. On success the app's
 * gate opens the account.
 */
import { useLocalSearchParams } from "expo-router";
import { LoginScreen } from "~/account/AuthScreens";

export default function Login() {
  const { ended } = useLocalSearchParams<{ ended?: string }>();
  return <LoginScreen info={ended === "1" ? "Your session ended. Sign in again to carry on." : null} />;
}
