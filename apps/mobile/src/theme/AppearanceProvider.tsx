/*
 * The account's appearance settings: its saved theme and its Reduce
 * transparency switch, read from and written to the shared store
 * (lib/store.ts), so they sync with the web like every other setting. The
 * theme is passed to ThemeProvider exactly as stored; values older versions
 * saved are read there as the web reads them, and the store itself writes
 * the corrected value back when it loads an account.
 */
import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useChronicle } from "@/lib/store";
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
  const themeMode = useChronicle((s) => s.themeMode);
  const reduceTransparency = useChronicle((s) => s.reduceTransparency);
  const setThemeMode = useChronicle((s) => s.setThemeMode);
  const setReduceTransparency = useChronicle((s) => s.setReduceTransparency);
  const value = useMemo(
    () => ({ themeMode, reduceTransparency: reduceTransparency === true, setThemeMode, setReduceTransparency }),
    [themeMode, reduceTransparency, setThemeMode, setReduceTransparency],
  );
  return (
    <AppearanceContext.Provider value={value}>
      <ThemeProvider savedTheme={themeMode} reduceTransparency={reduceTransparency === true}>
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
