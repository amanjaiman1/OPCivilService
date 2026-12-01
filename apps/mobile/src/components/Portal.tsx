/*
 * Overlays drawn above the whole app, whoever opens them: sheets, prompts
 * and Daily Capture. The web renders its dialogs into <body> (createPortal);
 * this is the native equivalent, in two parts:
 *
 *   PortalProvider  keeps the open overlays; anything below it can open one
 *   PortalHost      wraps the app and draws the overlays over it
 *
 * An overlay's content renders where the host is, so it reads the contexts
 * above the host: the shell puts the host inside its prompts, Capture and
 * navigation, and under the toasts, so a sheet can ask, open Capture or
 * show a toast, and a toast still shows above it, as on the web.
 */
import { createContext, useContext, useId, useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";

interface PortalApi {
  mount: (key: string, node: ReactNode) => void;
  unmount: (key: string) => void;
}

const PortalContext = createContext<PortalApi | null>(null);
const NodesContext = createContext<{ key: string; node: ReactNode }[]>([]);
/** Only whether any overlay is open, so its readers re-render when that changes, not on every overlay update. */
const OpenContext = createContext(false);

export function PortalProvider({ children }: { children: ReactNode }) {
  const [nodes, setNodes] = useState<{ key: string; node: ReactNode }[]>([]);
  const api = useMemo<PortalApi>(
    () => ({
      mount: (key, node) =>
        setNodes((list) => {
          const i = list.findIndex((n) => n.key === key);
          if (i < 0) return [...list, { key, node }];
          const next = [...list];
          next[i] = { key, node };
          return next;
        }),
      unmount: (key) => setNodes((list) => list.filter((n) => n.key !== key)),
    }),
    [],
  );
  return (
    <PortalContext.Provider value={api}>
      <OpenContext.Provider value={nodes.length > 0}>
        <NodesContext.Provider value={nodes}>{children}</NodesContext.Provider>
      </OpenContext.Provider>
    </PortalContext.Provider>
  );
}

/** The app, with the open overlays over it, latest on top. */
export function PortalHost({ children }: { children: ReactNode }) {
  const nodes = useContext(NodesContext);
  const open = nodes.length > 0;
  return (
    <>
      {/* The app under an overlay is out of reach for screen readers, as under the web's aria-modal dialogs. */}
      <View style={styles.fill} importantForAccessibility={open ? "no-hide-descendants" : "auto"} accessibilityElementsHidden={open}>
        {children}
      </View>
      {nodes.map((n) => (
        <View key={n.key} style={StyleSheet.absoluteFill} pointerEvents="box-none">
          {n.node}
        </View>
      ))}
    </>
  );
}

/** Draws its children in the overlay host. */
export function Portal({ children }: { children: ReactNode }) {
  const api = useContext(PortalContext);
  const key = useId();
  useLayoutEffect(() => {
    api?.mount(key, children);
  }, [api, key, children]);
  useLayoutEffect(() => () => api?.unmount(key), [api, key]);
  return null;
}

/** Whether any overlay is open (the web's `hasOpenOverlay`): Capture doesn't open over one. */
export function useOverlayOpen(): boolean {
  return useContext(OpenContext);
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
