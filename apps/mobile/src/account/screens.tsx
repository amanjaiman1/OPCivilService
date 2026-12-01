/*
 * The full-screen states around an account (src/components/account/
 * boot-screen.tsx and sync-safety.tsx): the wait while it loads, and the
 * screens that stop to protect its data, in the web's calm, plain words.
 *
 * - `BootScreen`: the boot ring, and what's happening ("Signing out…")
 * - `StatusScreen`: a card with an icon, a title, a line and the ways on
 * - `UnverifiedScreen`: the cloud can't be reached and this phone has no
 *   verified copy
 * - `RecoveryScreen`: the cloud can't say which copy is the account's;
 *   nothing has been written. Recovery copies can be restored from here.
 * - `OutdatedScreen`: a newer version of the app saved the account
 */
import { useEffect, useState, type ComponentType, type ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CloudOff, History, RefreshCw, ShieldCheck, Upload, type LucideProps } from "lucide-react-native";
import { LIST_LABELS } from "@/lib/sync/integrity";
import type { RecoveryReason } from "@/lib/sync/engine";
import { deviceLabel } from "@/lib/sync/device";
import { Backdrop } from "~/components/Backdrop";
import { BootRing } from "~/components/BootRing";
import { Button } from "~/components/Button";
import { ConfirmProvider, useConfirm } from "~/components/Confirm";
import { Logo } from "~/components/Logo";
import { Material } from "~/components/Material";
import { PortalHost, PortalProvider } from "~/components/Portal";
import { Text } from "~/components/Text";
import { ToastProvider } from "~/components/Toast";
import { panel } from "~/design/materials";
import { accentText, line, rgb } from "~/design/tokens";
import { supabase } from "~/platform/supabase";
import { useTheme } from "~/theme/ThemeProvider";

/** `tracking-tightest`. */
const TIGHTEST = -0.045;

/**
 * The backdrop every full-screen state sits on, as the app's own:
 * `grid min-h-[100dvh] place-items-center px-5 py-10`. It scrolls when its
 * content is taller than the screen (a long recovery list, a large font).
 */
export function FullScreen({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.fill}>
      <Backdrop />
      <ScrollView
        contentContainerStyle={[styles.full, { paddingTop: insets.top + 40, paddingBottom: insets.bottom + 40 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
    </View>
  );
}

/**
 * Prompts and toasts for screens outside the app's frame, which has its
 * own (the sign-in screens, the recovery screen).
 */
export function StandaloneOverlays({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <PortalProvider>
        <ConfirmProvider>
          <PortalHost>{children}</PortalHost>
        </ConfirmProvider>
      </PortalProvider>
    </ToastProvider>
  );
}

/** A wait with nothing to show yet: an account loading, a sign-out finishing. The ring is 84px. */
export function BootScreen({ label }: { label?: string }) {
  return (
    <FullScreen>
      <View style={styles.boot}>
        <BootRing size={84} label={label} />
        {label ? (
          <Text size={14} leading={20 / 14} alpha={0.55} onCanvas accessibilityLiveRegion="polite" style={styles.centre}>
            {label}
          </Text>
        ) : null}
      </View>
    </FullScreen>
  );
}

/** `max-w-md rounded-3xl border border-line bg-card p-7 text-center shadow-lift`. */
export function StatusScreen({ icon: Icon, title, body, children }: { icon?: ComponentType<LucideProps>; title: string; body?: ReactNode; children?: ReactNode }) {
  const t = useTheme();
  return (
    <FullScreen>
      <Material spec={panel(t, "lift")} radius={28} style={styles.statusCard}>
        {Icon ? (
          <View style={[styles.statusIcon, { backgroundColor: rgb(t, "--accent", 0.12) }]}>
            <Icon size={20} color={accentText(t)} strokeWidth={2} />
          </View>
        ) : (
          <View style={styles.statusLogo}>
            <Logo size={36} />
          </View>
        )}
        <Text size={20} weight={700} leading={1.4} trackingEm={TIGHTEST} accessibilityRole="header" style={[styles.centre, styles.mt16]}>
          {title}
        </Text>
        {body ? <View style={styles.mt8}>{body}</View> : null}
        {children ? <View style={styles.statusActions}>{children}</View> : null}
      </Material>
    </FullScreen>
  );
}

/** A paragraph of a status screen's body: `text-sm leading-relaxed text-paper/60`, centred. */
function Body({ children, alpha = 0.6, color, weight }: { children: ReactNode; alpha?: number; color?: string; weight?: 400 | 500 }) {
  return (
    <Text size={14} leading={1.625} alpha={alpha} color={color} weight={weight} style={styles.centre}>
      {children}
    </Text>
  );
}

/** The cloud couldn't be reached and this phone has no verified copy. */
export function UnverifiedScreen({ error, onRetry, onSignOut }: { error: string | null; onRetry: () => void; onSignOut?: () => void }) {
  return (
    <StatusScreen
      icon={CloudOff}
      title="We couldn't verify your cloud data"
      body={
        <>
          <Body>
            This phone doesn&apos;t have a verified copy of your chronicle, and the cloud can&apos;t be reached right now.{" "}
            <Text size={14} leading={1.625} weight={500} alpha={0.8}>
              Your account has not been reset.
            </Text>{" "}
            Editing opens once your data has loaded.
          </Body>
          {error ? (
            <View style={styles.mt8}>
              <Body alpha={0.45}>{error}</Body>
            </View>
          ) : null}
        </>
      }
    >
      <Button label="Try again" icon={RefreshCw} onPress={onRetry} style={styles.stretch} />
      {onSignOut ? <Button variant="ghost" label="Sign out" onPress={onSignOut} style={styles.stretch} /> : null}
    </StatusScreen>
  );
}

/** A copy of the app older than the one that last saved the account. */
export function OutdatedScreen({ onRetry }: { onRetry: () => void }) {
  return (
    <StatusScreen
      icon={RefreshCw}
      title="Update needed"
      body={<Body>Your chronicle was last saved by a newer version of the app. Update the app to carry on; nothing has been changed.</Body>}
    >
      <Button label="Try again" icon={RefreshCw} onPress={onRetry} style={styles.stretch} />
    </StatusScreen>
  );
}

interface RecoveryPoint {
  id: number;
  version: number;
  reason: string;
  created_at: string;
  counts: Record<string, number> | null;
}

function when(iso: string): string {
  return new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

function pointSummary(counts: Record<string, number> | null): string {
  if (!counts) return "";
  const parts = (["journal", "lifeLog", "goals", "habits", "revisions"] as const)
    .filter((k) => (counts[k] ?? 0) > 0)
    .map((k) => `${counts[k]} ${LIST_LABELS[k]}`);
  return parts.join(" · ") || "No records";
}

/** The account can't be opened from the cloud and nothing has been written. */
export function RecoveryScreen(props: {
  reason: RecoveryReason;
  error: string | null;
  deviceHasData: boolean;
  onRetry: () => void;
  onInitialise: (intent: "fresh" | "device") => void;
  onSignOut: () => void;
}) {
  return (
    <StandaloneOverlays>
      <RecoveryBody {...props} />
    </StandaloneOverlays>
  );
}

function RecoveryBody({
  reason,
  error,
  deviceHasData,
  onRetry,
  onInitialise,
  onSignOut,
}: {
  reason: RecoveryReason;
  error: string | null;
  deviceHasData: boolean;
  onRetry: () => void;
  onInitialise: (intent: "fresh" | "device") => void;
  onSignOut: () => void;
}) {
  const t = useTheme();
  const confirm = useConfirm();
  const [points, setPoints] = useState<RecoveryPoint[] | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const missing = reason === "missing";

  useEffect(() => {
    if (!missing || !supabase) return;
    let live = true;
    void Promise.resolve(supabase.from("chronicle_state_history").select("id, version, reason, created_at, counts").order("id", { ascending: false }).limit(5)).then(
      ({ data }) => {
        if (live) setPoints((data as RecoveryPoint[] | null) ?? []);
      },
      () => live && setPoints([]),
    );
    return () => {
      live = false;
    };
  }, [missing]);

  async function restore(point: RecoveryPoint) {
    if (!supabase) return;
    const ok = await confirm({ title: "Restore this copy?", description: `Your chronicle comes back as it was on ${when(point.created_at)}.`, confirmLabel: "Restore" });
    if (!ok) return;
    setBusy(point.id);
    setNote(null);
    const { data, error: err } = await supabase.rpc("chronicle_restore", { p_history_id: point.id, p_expected_version: null, p_device: deviceLabel() });
    setBusy(null);
    const status = (Array.isArray(data) ? data[0] : data)?.status;
    if (err || status !== "restored") {
      setNote("That copy couldn't be restored just now. Nothing was changed. Try again in a moment.");
      return;
    }
    onRetry();
  }

  async function startFresh() {
    const ok = await confirm({
      title: "Start with an empty chronicle?",
      description: missing
        ? "A new, empty cloud copy is created for this account. The recovery copies listed here stay available."
        : "Only do this if you have never used this account anywhere else. If you have, open the app there first instead.",
      confirmLabel: "Start empty",
      tone: "danger",
    });
    if (ok) onInitialise("fresh");
  }

  return (
    <StatusScreen
      icon={ShieldCheck}
      title={missing ? "We couldn't find your cloud data" : "We couldn't verify your cloud data"}
      body={
        <>
          <Body>
            {missing
              ? "Your account had a cloud copy, but it can't be found right now."
              : "This account has no cloud copy yet, and this phone holds none of its data. If you've used it in a browser or on another device, open it there first: that device will upload its copy and this screen will clear."}{" "}
            <Text size={14} leading={1.625} weight={500} alpha={0.8}>
              Your account has not been reset, and no new snapshot has been created.
            </Text>
          </Body>
          {error ? (
            <View style={styles.mt8}>
              <Body alpha={0.45}>{error}</Body>
            </View>
          ) : null}
          {note ? (
            <View style={styles.mt8}>
              <Body color={rgb(t, "--danger")}>{note}</Body>
            </View>
          ) : null}
        </>
      }
    >
      {missing && points && points.length > 0 ? (
        <View style={styles.points}>
          <Text size={12} weight={500} leading={16 / 12} trackingEm={0.025} alpha={0.45} style={styles.upper}>
            Recovery copies
          </Text>
          {points.map((p) => (
            <View key={p.id} style={[styles.point, { borderColor: line(t) }]}>
              <View style={styles.flex}>
                <Text size={14} leading={20 / 14}>
                  {when(p.created_at)}
                </Text>
                <Text size={12} leading={16 / 12} alpha={0.5} numberOfLines={1}>
                  {pointSummary(p.counts)}
                </Text>
              </View>
              <Button size="sm" variant="ghost" icon={History} label={busy === p.id ? "Restoring…" : "Restore"} disabled={busy !== null} onPress={() => void restore(p)} />
            </View>
          ))}
        </View>
      ) : null}
      {missing && deviceHasData ? <Button label="Upload this device's copy" icon={Upload} onPress={() => onInitialise("device")} style={styles.stretch} /> : null}
      <Button variant={missing && (deviceHasData || points?.length) ? "ghost" : "primary"} label="Try again" icon={RefreshCw} onPress={onRetry} style={styles.stretch} />
      <Button variant="subtle" label="Start with an empty chronicle" onPress={() => void startFresh()} style={styles.stretch} />
      <Button variant="subtle" label="Sign out" onPress={onSignOut} style={styles.stretch} />
    </StatusScreen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex: { flex: 1, minWidth: 0 },
  centre: { textAlign: "center" },
  upper: { textTransform: "uppercase" },
  mt8: { marginTop: 8 },
  mt16: { marginTop: 16 },
  stretch: { alignSelf: "stretch" },
  full: { flexGrow: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 20 },
  boot: { alignItems: "center", gap: 20 },
  statusCard: { width: "100%", maxWidth: 448, padding: 28 },
  statusIcon: { alignSelf: "center", width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  statusLogo: { alignSelf: "center" },
  statusActions: { marginTop: 24, gap: 10 },
  points: { gap: 8 },
  point: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, borderWidth: 1, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 10 },
});
