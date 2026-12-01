/*
 * The app's confirmation prompt (src/components/ui/confirm-dialog.tsx): a
 * question in a sheet, with its tone's mark (a bin for danger, a warning
 * sign otherwise), a line of explanation, whether it can be taken back, and
 * two buttons. `useConfirm()` resolves true on confirm and false on cancel
 * or dismissal, as on the web.
 *
 *   const confirm = useConfirm();
 *   if (await confirm({ title: "Delete this?" })) remove(id);
 */
import { createContext, useCallback, useContext, useRef, useState, type ComponentType, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { TriangleAlert, Trash2, type LucideProps } from "lucide-react-native";
import { accentText, rgb } from "~/design/tokens";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "./Button";
import { Sheet } from "./Sheet";
import { Text } from "./Text";

export interface ConfirmOptions {
  title: string;
  description?: string;
  confirmLabel?: string;
  /** Defaults to "Cancel". */
  cancelLabel?: string;
  /** "danger" (the default, as on the web) or "default". */
  tone?: "danger" | "default";
  /** Whether it can be taken back, said plainly. Destructive prompts say "This can't be undone." */
  consequence?: string;
  icon?: ComponentType<LucideProps>;
}

type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>;
const ConfirmContext = createContext<ConfirmFn | null>(null);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const t = useTheme();
  const [state, setState] = useState<ConfirmOptions & { open: boolean }>({ title: "", open: false });
  const resolver = useRef<((v: boolean) => void) | null>(null);

  const confirm = useCallback<ConfirmFn>((options) => {
    return new Promise<boolean>((resolve) => {
      resolver.current?.(false);
      resolver.current = resolve;
      setState({ ...options, open: true });
    });
  }, []);
  const settle = useCallback((result: boolean) => {
    resolver.current?.(result);
    resolver.current = null;
    setState((s) => ({ ...s, open: false }));
  }, []);

  const danger = (state.tone ?? "danger") === "danger";
  const Icon = state.icon ?? (danger ? Trash2 : TriangleAlert);
  const consequence = state.consequence ?? (danger ? "This can't be undone." : null);

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Sheet
        open={state.open}
        onClose={() => settle(false)}
        accessibilityLabel={state.title}
        footer={
          <>
            <Button variant="ghost" label={state.cancelLabel ?? "Cancel"} onPress={() => settle(false)} />
            <Button variant={danger ? "danger" : "primary"} label={state.confirmLabel ?? (danger ? "Delete" : "Confirm")} onPress={() => settle(true)} />
          </>
        }
      >
        <View style={styles.row}>
          <View style={[styles.mark, { backgroundColor: danger ? rgb(t, "--danger", 0.15) : rgb(t, "--accent", 0.15) }]}>
            <Icon size={20} color={danger ? rgb(t, "--danger") : accentText(t)} strokeWidth={2} />
          </View>
          <View style={styles.text}>
            <Text size={16} weight={600} leading={1.5} trackingEm={-0.02} accessibilityRole="header">
              {state.title}
            </Text>
            {state.description ? (
              <Text size={14} leading={1.625} alpha={0.55} style={styles.mt4}>
                {state.description}
              </Text>
            ) : null}
            {consequence ? (
              <Text size={12.48} weight={500} leading={1.5} color={danger ? rgb(t, "--danger") : undefined} alpha={danger ? undefined : 0.6} style={styles.mt8}>
                {consequence}
              </Text>
            ) : null}
          </View>
        </View>
      </Sheet>
    </ConfirmContext.Provider>
  );
}

/** Asks, and resolves with the answer. Must be used inside a ConfirmProvider. */
export function useConfirm(): ConfirmFn {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error("useConfirm must be used inside a <ConfirmProvider>");
  return ctx;
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 16 },
  mark: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  text: { flexShrink: 1, minWidth: 0, paddingTop: 2 },
  mt4: { marginTop: 4 },
  mt8: { marginTop: 8 },
});
