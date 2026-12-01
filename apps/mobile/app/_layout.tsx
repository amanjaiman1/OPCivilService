/*
 * The root of the native app: the device's storage, who is signed in,
 * fonts, gestures, safe areas and the theme.
 *
 * The device's storage comes first, before any shared module reads it: the
 * saved session and the accounts' copies are kept there (src/platform).
 * The splash screen stays up until the bundled fonts are registered, so no
 * frame is ever drawn in the system font.
 */
import "~/platform/storage";
import "react-native-url-polyfill/auto";
import { useEffect } from "react";
import { StyleSheet } from "react-native";
import { DefaultTheme, Slot, ThemeProvider as NavigationTheme } from "expo-router";
import { useFonts } from "expo-font";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider } from "~/account/AuthProvider";
import { FONT_ASSETS } from "~/design/typography";
import { AppearanceProvider } from "~/theme/AppearanceProvider";
import { useTheme } from "~/theme/ThemeProvider";

SplashScreen.preventAutoHideAsync().catch(() => {});

/**
 * The navigator paints nothing of its own: pages stand on the theme's
 * backdrop, which the shell draws behind them, as the web's pages stand on
 * `.app-backdrop`. React Navigation's default would paint a grey sheet.
 */
const NAVIGATION_THEME = { ...DefaultTheme, colors: { ...DefaultTheme.colors, background: "transparent", card: "transparent" } };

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
        <AuthProvider>
          <AppearanceProvider>
            <ThemedStatusBar />
            {/* One navigator, the shell's (app/(app)/_layout.tsx): a stack here
                would push a fresh shell, and a fresh account, on every link. */}
            <NavigationTheme value={NAVIGATION_THEME}>
              <Slot />
            </NavigationTheme>
          </AppearanceProvider>
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
