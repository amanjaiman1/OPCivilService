/*
 * The app's first route. Development and preview builds open Home with the
 * demo's sample account. Sign-in comes later in 05C; until then a non-development
 * build has no account to show and says so plainly rather than pretending
 * to be the product.
 */
import { Redirect } from "expo-router";
import { StyleSheet, View } from "react-native";
import { Backdrop } from "~/components/Backdrop";
import { Text } from "~/components/Text";
import { PREVIEW_BUILD } from "~/dev/preview-data";

export default function Index() {
  if (PREVIEW_BUILD) return <Redirect href="/dashboard" />;
  return (
    <View style={styles.fill}>
      <Backdrop />
      <Text variant="panelTitle" onCanvas>
        This build is a design preview.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, alignItems: "center", justifyContent: "center" },
});
