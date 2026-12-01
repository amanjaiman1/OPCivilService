/*
 * Inside the app (the web's SyncGuard, components/account/sync-safety.tsx):
 * the decision a held save waits for, and a note when this copy of the app
 * is too old to save.
 *
 * A held save: this phone's copy would remove much of the account. Nothing
 * has been removed; the student brings the data back, or confirms they
 * deleted it on purpose. The sheet can't be dismissed, as on the web.
 */
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { RefreshCw, ShieldCheck, TriangleAlert } from "lucide-react-native";
import { LIST_LABELS, type CountedList } from "@/lib/sync/integrity";
import type { HoldSummary } from "@/lib/sync/engine";
import { Button } from "~/components/Button";
import { useConfirm } from "~/components/Confirm";
import { Material } from "~/components/Material";
import { Sheet } from "~/components/Sheet";
import { Spinner } from "~/components/Spinner";
import { Text } from "~/components/Text";
import { overlay } from "~/design/materials";
import { accentText, line, paper, rgb } from "~/design/tokens";
import { TOP_BAR_GAP, TOP_BAR_HEIGHT } from "~/shell/TopBar";
import { useTheme } from "~/theme/ThemeProvider";
import { useAccount, useSyncStatus } from "./AccountSession";

/** "30 journal days → 0", most affected first. */
export function lossLines(summary: Pick<HoldSummary, "lists">, max = 5): string[] {
  return Object.entries(summary.lists)
    .sort(([, a], [, b]) => b[0] - b[1] - (a[0] - a[1]))
    .slice(0, max)
    .map(([k, [before, after]]) => `${before} ${LIST_LABELS[k as CountedList] ?? k} → ${after}`);
}

const noop = () => {};

export function SyncGuard() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { act } = useAccount();
  const { sync } = useSyncStatus();
  const confirm = useConfirm();
  const hold = sync.status === "held" || (sync.status === "syncing" && sync.hold) ? sync.hold : null;
  const busy = sync.status === "syncing";
  const lines = hold ? lossLines(hold.summary) : [];

  async function confirmRemoval() {
    if (!hold) return;
    const ok = await confirm({
      title: `Remove ${hold.summary.removed} records from your account?`,
      description: "They are removed from every device. A copy of your cloud data as it is now is kept first, and can be restored from Settings → Data.",
      confirmLabel: "Remove them",
      tone: "danger",
    });
    if (ok) act({ kind: "resolveHold", choice: "confirm" });
  }

  return (
    <>
      <Sheet open={Boolean(hold)} onClose={noop} accessibilityLabel="Your cloud data is protected">
        {hold ? (
          <View>
            <View style={[styles.mark, { backgroundColor: rgb(t, "--accent", 0.12) }]}>
              <ShieldCheck size={20} color={accentText(t)} strokeWidth={2} />
            </View>
            <Text size={18} weight={700} leading={28 / 18} trackingEm={-0.045} accessibilityRole="header" style={styles.mt16}>
              Your cloud data is protected
            </Text>
            <Text size={14} leading={1.625} alpha={0.65} style={styles.mt8}>
              {hold.summary.profileReset && !Object.keys(hold.summary.lists).length
                ? "This device's copy looks like a brand-new account, while your cloud data is already set up."
                : "This device's copy is missing much of what's in your cloud data."}{" "}
              Nothing has been removed. If you didn&apos;t mean to delete these, bring them back.
            </Text>
            {lines.length > 0 ? (
              <View style={[styles.lines, { borderColor: line(t) }]}>
                {lines.map((l) => (
                  <Text key={l} size={14} leading={20 / 14} alpha={0.75}>
                    {l}
                  </Text>
                ))}
              </View>
            ) : null}
            {sync.error ? (
              <Text size={12} leading={16 / 12} alpha={0.5} style={styles.mt12}>
                {sync.error}
              </Text>
            ) : null}
            <View style={styles.actions}>
              <Button
                label="Bring my data back"
                icon={busy ? BusyIcon : RefreshCw}
                disabled={busy}
                onPress={() => act({ kind: "resolveHold", choice: "restore" })}
                style={styles.stretch}
              />
              <Button variant="subtle" label="I deleted them on purpose" disabled={busy} onPress={() => void confirmRemoval()} style={styles.stretch} />
            </View>
          </View>
        ) : null}
      </Sheet>

      {sync.status === "outdated" ? (
        <View pointerEvents="box-none" style={[styles.banner, { top: insets.top + TOP_BAR_GAP + TOP_BAR_HEIGHT + 8 }]}>
          <Material spec={overlay(t, false)} radius={20} style={styles.bannerCard} accessibilityRole="summary">
            <TriangleAlert size={16} color={paper(t, 0.55)} strokeWidth={2} />
            <Text size={12} leading={1.375} alpha={0.7} style={styles.flex}>
              A newer version of the app saved your data. Update the app to keep syncing; your changes here are saved on this phone.
            </Text>
          </Material>
        </View>
      ) : null}
    </>
  );
}

function BusyIcon({ color }: { color?: unknown }) {
  return <Spinner size={16} color={typeof color === "string" ? color : "#ffffff"} />;
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  stretch: { alignSelf: "stretch" },
  mt8: { marginTop: 8 },
  mt12: { marginTop: 12 },
  mt16: { marginTop: 16 },
  mark: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  lines: { marginTop: 12, gap: 4, borderWidth: 1, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 12 },
  actions: { marginTop: 20, gap: 10 },
  banner: { position: "absolute", left: 0, right: 0, alignItems: "center", paddingHorizontal: 16, zIndex: 75 },
  bannerCard: { width: "100%", maxWidth: 480, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, paddingLeft: 16, paddingRight: 12 },
});
