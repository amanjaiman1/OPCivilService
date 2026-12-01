import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { setActiveAccount } from "@/lib/account/scope";
import { buildSampleChronicle } from "@/lib/demo/sample-chronicle";
import { blankChronicleState, useChronicle } from "@/lib/store";
import { ToastProvider } from "~/components/Toast";
import { PREVIEW_NOW } from "~/dev/preview-data";
import type { AccountMode } from "@/lib/account/session";
import { FixedClock } from "~/lib/clock";
import { NotificationsProvider } from "~/notifications/NotificationsProvider";
import { ShellProvider } from "~/shell/ShellContext";
import { ThemeProvider } from "~/theme/ThemeProvider";
import { HomeScreen } from "../HomeScreen";

// Skia has no JavaScript renderer under Jest; the ring is drawn on devices.
jest.mock("~/components/BootRing", () => ({ Loading: () => null, BootRing: () => null }));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };

async function renderHome(
  theme = "lavender",
  shell: { mode: AccountMode; navigate: jest.Mock; openCapture?: jest.Mock } = { mode: "demo", navigate: jest.fn(), openCapture: jest.fn() },
  at = PREVIEW_NOW,
) {
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <ThemeProvider savedTheme={theme}>
        <FixedClock at={at}>
          <NotificationsProvider mode={shell.mode} sync={{ status: "idle", lastSyncedAt: "2026-12-01T13:00:00.000Z" }}>
            <ShellProvider value={shell}>
              <ToastProvider>
                <HomeScreen />
              </ToastProvider>
            </ShellProvider>
          </NotificationsProvider>
        </FixedClock>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
  return shell;
}

type HostNode = { type: string; children: (HostNode | string)[] | null } | string | null;

/** Everything on screen as text, a line per text block with its nested runs joined, the way it reads. */
function shownText(): string {
  const lines: string[] = [];
  const flat = (node: HostNode): string => (node === null ? "" : typeof node === "string" ? node : (node.children ?? []).map(flat).join(""));
  const walk = (node: HostNode, inText: boolean) => {
    if (node === null || typeof node === "string") return;
    if (node.type === "Text" && !inText) {
      lines.push(flat(node));
      return;
    }
    for (const child of node.children ?? []) walk(child, inText || node.type === "Text");
  };
  const tree = screen.toJSON() as HostNode | HostNode[];
  for (const node of Array.isArray(tree) ? tree : [tree]) walk(node, false);
  return lines.join("\n");
}

// What loadPreviewAccount() does through lib/demo/load.ts, whose dynamic
// import Jest can't run: the sample in memory, no account active.
beforeEach(async () => {
  await act(async () => {
    setActiveAccount(null);
    useChronicle.setState(blankChronicleState());
    useChronicle.getState().applyCloudSnapshot(buildSampleChronicle(PREVIEW_NOW));
    useChronicle.setState({ _hasHydrated: true });
  });
});

describe("Home with the demo's sample account on 1 December 2026", () => {
  it.each(["light", "dark", "lavender"])("shows the figures the web shows, in %s", async (theme) => {
    await renderHome(theme);
    expect(useChronicle.getState()._hasHydrated).toBe(true);
    // The welcome: the board reads 1-7-3, and says so in words.
    expect(screen.getByLabelText("173 days to UPSC CSE 2027, on 23 May 2027")).toBeTruthy();
    expect(screen.getByText("Good morning, Meera.", { exact: false })).toBeTruthy();
    expect(screen.getByText("Tue 1 Dec")).toBeTruthy();
    const text = shownText();
    for (const line of [
      "Day 150 of your preparation for UPSC CSE 2027.",
      "Best 22 days",
      "679",
      "38h 30m in the last 7 days",
      "-15%",
      "27 of the last 30 days",
      "Good, last 14 days",
      "3h 30m logged",
      "Daily target 8h",
      "44% of today's target",
      "Mood: Good",
      "Focus 4/5",
      "7 due",
      "3 overdue",
      "Advent of Europeans",
      "679h",
      "6h 12m",
      "22 days",
      "84h in total, 6h a day on average",
      "145h",
      "52%",
      "+8 pts",
      "Science & Tech · 39%",
      "5 in motion",
      "10 of 50 h · 20%",
      "Week of 30 Nov 2026",
      "1 of 6 · 17%",
      "3 of 4 done today",
      "1 pending · 75% done",
      "Clear 3 overdue revisions",
      "Open the revision queue",
    ]) {
      expect(text).toContain(line);
    }
  });

  it("goes where the web's links go, and opens Daily Capture from its buttons", async () => {
    const shell = await renderHome();
    const press = async (name: string | RegExp, role: "button" | "link" = "button") => {
      await fireEvent.press(screen.getAllByRole(role, { name })[0]);
    };
    await press("Journal", "link");
    expect(shell.navigate).toHaveBeenCalledWith("/journal");
    await press("Queue", "link");
    expect(shell.navigate).toHaveBeenCalledWith("/revision");
    await press("Log today's study");
    expect(shell.openCapture).toHaveBeenCalledWith({});
  });

  it("hides Capture's buttons where Capture isn't available, as the web does", async () => {
    await renderHome("lavender", { mode: "demo", navigate: jest.fn() });
    expect(screen.queryByRole("button", { name: "Log today's study" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Update today's entry" })).toBeNull();
  });

  it("ticks a habit off, says so, and takes it back with Undo", async () => {
    await renderHome();
    const habits = () => useChronicle.getState().habits;
    const paper = habits().find((h) => h.name === "Read the newspaper")!;
    expect(paper.log?.["2026-12-01"]).toBe(true);
    await fireEvent.press(screen.getByRole("button", { name: "Untick Read the newspaper for today" }));
    expect(habits().find((h) => h.id === paper.id)!.log?.["2026-12-01"]).not.toBe(true);
    await fireEvent.press(screen.getByRole("button", { name: "Mark Read the newspaper as done today" }));
    expect(habits().find((h) => h.id === paper.id)!.log?.["2026-12-01"]).toBe(true);
    expect(screen.getByText("Read the newspaper: done for today")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Undo" }));
    expect(habits().find((h) => h.id === paper.id)!.log?.["2026-12-01"]).not.toBe(true);
  });
});

describe("A new cloud account's Home", () => {
  // Set up today, nothing studied yet, and the rules' reminder hour (18:00) passed.
  const EVENING = new Date(2026, 11, 1, 19, 0);
  beforeEach(async () => {
    await act(async () => {
      setActiveAccount(null);
      useChronicle.setState({ ...blankChronicleState(), _hasHydrated: true });
      useChronicle.getState().updateProfile({ name: "Asha", onboardedAt: "2026-12-01" });
    });
  });

  it("asks for the first study session, from the notification rules, and opens Daily Capture", async () => {
    const shell = await renderHome("lavender", { mode: "cloud", navigate: jest.fn(), openCapture: jest.fn() }, EVENING);
    expect(await screen.findByText("Start your preparation record")).toBeTruthy();
    expect(screen.getByText("Log your first study session to see how your preparation adds up.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Log first study session" }));
    expect(shell.openCapture).toHaveBeenCalledWith({});
  });

  it("doesn't ask in the demo", async () => {
    await renderHome("lavender", { mode: "demo", navigate: jest.fn(), openCapture: jest.fn() }, EVENING);
    await act(async () => {});
    expect(screen.queryByText("Start your preparation record")).toBeNull();
  });

  it("doesn't ask before the reminder hour", async () => {
    await renderHome("lavender", { mode: "cloud", navigate: jest.fn(), openCapture: jest.fn() }, new Date(2026, 11, 1, 10, 0));
    await act(async () => {});
    expect(screen.queryByText("Start your preparation record")).toBeNull();
  });
});
