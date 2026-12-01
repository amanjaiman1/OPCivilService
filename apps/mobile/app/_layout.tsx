/*
 * The root of the native app: fonts, gestures, safe areas and the theme.
 *
 * The splash screen stays up until the bundled fonts are registered, so no
 * frame is ever drawn in the system font.
 */
import "react-native-url-polyfill/auto";
import { useEffect } from "react";
import { StyleSheet } from "react-native";
import { Stack } from "expo-router";
import { useFonts } from "expo-font";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { FONT_ASSETS } from "~/design/typography";
import { AppearanceProvider } from "~/theme/AppearanceProvider";
import { useTheme } from "~/theme/ThemeProvider";

SplashScreen.preventAutoHideAsync().catch(() => {});

function ThemedStatusBar() {
  const { theme } = useTheme();
  return <StatusBar style={theme === "dark" ? "light" : "dark"} />;
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(FONT_ASSETS);

  useEffect(() => {
    if (fontsLoaded || fontError) SplashScreen.hideAsync().catch(() => {});
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) return null;

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <AppearanceProvider>
          <ThemedStatusBar />
          <Stack screenOptions={{ headerShown: false, contentStyle: styles.transparent, animation: "fade" }} />
        </AppearanceProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  transparent: { backgroundColor: "transparent" },
});
