/*
 * The account's appearance settings: its saved theme and its Reduce
 * transparency switch, both synced with the web.
 *
 * Until the shared store is connected (milestone 05C), this holds them in
 * memory, starting from the web's default (Lavender), so the design
 * preview can switch them. The theme it holds is passed to ThemeProvider
 * exactly as stored; values older versions saved are read there as the
 * web reads them.
 */
import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { DEFAULT_THEME_MODE } from "@/lib/theme";
import type { ThemeMode } from "@/lib/types";
import { ThemeProvider } from "./ThemeProvider";

interface Appearance {
  themeMode: ThemeMode | string;
  reduceTransparency: boolean;
  setThemeMode: (mode: ThemeMode) => void;
  setReduceTransparency: (on: boolean) => void;
}

const AppearanceContext = createContext<Appearance | null>(null);

export function AppearanceProvider({ children }: { children: ReactNode }) {
  const [themeMode, setThemeMode] = useState<ThemeMode | string>(DEFAULT_THEME_MODE);
  const [reduceTransparency, setReduceTransparency] = useState(false);
  const value = useMemo(() => ({ themeMode, reduceTransparency, setThemeMode, setReduceTransparency }), [themeMode, reduceTransparency]);
  return (
    <AppearanceContext.Provider value={value}>
      <ThemeProvider savedTheme={themeMode} reduceTransparency={reduceTransparency}>
        {children}
      </ThemeProvider>
    </AppearanceContext.Provider>
  );
}

export function useAppearance(): Appearance {
  const value = useContext(AppearanceContext);
  if (!value) throw new Error("useAppearance() needs an <AppearanceProvider> above it.");
  return value;
}
