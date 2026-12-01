/*
 * The app's first route. With accounts, the app's gate decides: the account
 * signed in on this phone, or the welcome screen. A build without accounts
 * opens the demo's sample account in development and preview builds, and a
 * store build without accounts says plainly that it has none to show,
 * rather than pretending to be the product.
 */
import { Redirect } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useAuth } from "~/account/AuthProvider";
import { Backdrop } from "~/components/Backdrop";
import { Text } from "~/components/Text";
import { PREVIEW_BUILD } from "~/dev/preview-data";

export default function Index() {
  const { cloudEnabled } = useAuth();
  if (cloudEnabled || PREVIEW_BUILD) return <Redirect href="/dashboard" />;
  return (
    <View style={styles.fill}>
      <Backdrop />
      <Text variant="panelTitle" onCanvas>
        This build has no accounts set up.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, alignItems: "center", justifyContent: "center" },
});
