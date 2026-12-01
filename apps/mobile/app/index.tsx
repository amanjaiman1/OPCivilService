/*
 * The app's first route. During milestone 05B only the design preview
 * exists, so development builds open it. The shell and Home replace this in
 * 05C; until then a non-development build has no screen to show and says so
 * plainly rather than pretending to be the product.
 */
import { Redirect } from "expo-router";
import { StyleSheet, View } from "react-native";
import { Backdrop } from "~/components/Backdrop";
import { Text } from "~/components/Text";

export default function Index() {
  if (__DEV__) return <Redirect href="/design" />;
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
