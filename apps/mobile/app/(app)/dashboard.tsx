/* Home, at the web's address. */
import { HomeScreen } from "~/screens/home/HomeScreen";
import { Page } from "~/shell/AppShell";

export default function DashboardRoute() {
  return (
    <Page>
      <HomeScreen />
    </Page>
  );
}
