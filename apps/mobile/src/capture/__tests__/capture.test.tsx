import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { setActiveAccount } from "@/lib/account/scope";
import { buildSampleChronicle } from "@/lib/demo/sample-chronicle";
import { blankChronicleState, useChronicle } from "@/lib/store";
import { PREVIEW_NOW } from "~/dev/preview-data";
import { FixedClock } from "~/lib/clock";
import { HomeScreen } from "~/screens/home/HomeScreen";
import { AppShell } from "~/shell/AppShell";
import { ThemeProvider } from "~/theme/ThemeProvider";
import { clearDrafts, readDraft } from "../draftStore";

// Skia has no JavaScript renderer under Jest; these are drawn on devices.
jest.mock("~/components/BootRing", () => ({ Loading: () => null, BootRing: () => null }));
jest.mock("~/shell/DockOutline", () => ({ DockOutline: () => null }));
jest.mock("~/components/EditOutline", () => ({ EditOutline: () => null }));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const TODAY = "2026-12-01";

async function renderApp(theme = "lavender") {
  const navigate = jest.fn();
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <ThemeProvider savedTheme={theme}>
        <FixedClock at={PREVIEW_NOW}>
          <AppShell pathname="/dashboard" onNavigate={navigate} account={{ signedIn: false, status: "Sample account, nothing is saved", tone: "muted" }}>
            <HomeScreen />
          </AppShell>
        </FixedClock>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
  return { navigate };
}

const entry = () => useChronicle.getState().journal.find((j) => j.date === TODAY);
const saveButton = () => screen.getByRole("button", { name: "Save All Changes" });
const openCapture = async () => {
  await fireEvent.press(screen.getByRole("button", { name: "Log entry" }));
  expect(screen.getByText("Daily Capture")).toBeTruthy();
};
/** The footer's Close: the sheet's scrim and its header's cross are named Close too. */
const pressClose = async () => {
  const all = screen.getAllByRole("button", { name: "Close" });
  await fireEvent.press(all[all.length - 1]);
};

// What loadPreviewAccount() does through lib/demo/load.ts, whose dynamic
// import Jest can't run: the sample in memory, no account active.
beforeEach(async () => {
  clearDrafts();
  await act(async () => {
    setActiveAccount(null);
    useChronicle.setState(blankChronicleState());
    useChronicle.getState().applyCloudSnapshot(buildSampleChronicle(PREVIEW_NOW));
    useChronicle.setState({ _hasHydrated: true });
  });
});

describe("Daily Capture with the demo's sample account on 1 December 2026", () => {
  it.each(["light", "dark", "lavender"])("opens from the dock on today, with what's saved, in %s", async (theme) => {
    await renderApp(theme);
    await openCapture();
    expect(screen.getByText("Tuesday, 1 December 2026 · Today")).toBeTruthy();
    expect(screen.getByText("Everything's saved")).toBeTruthy();
    // The tabs say how far the day has got, from the shared rules.
    expect(screen.getByRole("tab", { name: "Study, Saved · 3h 30m" }).props.accessibilityState).toEqual({ selected: true });
    expect(screen.getByRole("tab", { name: "Habits, 3/4 done" })).toBeTruthy();
    // The day's entry, its target and its revision queue.
    expect(screen.getByText("4h 30m to your 8h target")).toBeTruthy();
    expect(screen.getByRole("combobox", { name: "Subject 1" }).props.accessibilityValue).toEqual({ text: "Modern History" });
    expect(screen.getByText("Advent of Europeans")).toBeTruthy();
    expect(screen.getByText("Economy: inflation and monetary policy notes")).toBeTruthy();
    expect(saveButton().props.accessibilityState).toMatchObject({ disabled: true });
  });

  it("saves an extra half hour: the store has it, a message says so, and the sheet closes", async () => {
    await renderApp();
    await openCapture();
    const before = entry()!.totalHours;
    await fireEvent.press(screen.getByRole("button", { name: "Half an hour more for subject 1" }));
    expect(screen.getByText("Unsaved changes")).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Study, Unsaved · edited" })).toBeTruthy();
    expect(saveButton().props.accessibilityState).toMatchObject({ disabled: false });

    await fireEvent.press(saveButton());
    await waitFor(() => expect(screen.queryByText("Daily Capture")).toBeNull());
    expect(entry()!.totalHours).toBe(before + 0.5);
    expect(entry()!.blocks[0].hours).toBe(1);
    expect(screen.getByText("01 Dec 2026 saved")).toBeTruthy();
    expect(readDraft("demo", TODAY)).toBeNull();
  });

  it("asks before closing over unsaved changes, keeps them as a draft, and can discard them", async () => {
    await renderApp();
    await openCapture();
    await fireEvent.press(screen.getByRole("button", { name: "Half an hour more for subject 1" }));

    await pressClose();
    expect(screen.getByText("Close without saving?")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Keep editing" }));
    expect(screen.queryByText("Close without saving?")).toBeNull();
    expect(screen.getByText("Daily Capture")).toBeTruthy();

    await pressClose();
    await fireEvent.press(within(screen.getByLabelText("Close without saving?")).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByText("Daily Capture")).toBeNull());
    expect(entry()!.blocks[0].hours).toBe(0.5); // nothing saved
    expect(readDraft("demo", TODAY)?.journal?.draft.blocks[0].hours).toBe(1);

    // Opening again brings the draft back, and Discard them returns to what's saved.
    await openCapture();
    expect(screen.getByText("Unsaved changes you made earlier for this day are back. Save them when you’re ready.")).toBeTruthy();
    expect(screen.getByLabelText("Hours for subject 1").props.value).toBe("1");
    expect(screen.getByText("Unsaved changes")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Discard them" }));
    expect(screen.getByText("Discard unsaved changes for 01 Dec 2026?")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Discard" }));
    await waitFor(() => expect(screen.getByText("Everything's saved")).toBeTruthy());
    expect(readDraft("demo", TODAY)).toBeNull();
  });

  it("shows each tab's records: Life readings, goals and the day's habits", async () => {
    await renderApp();
    await openCapture();
    await fireEvent.press(screen.getByRole("tab", { name: /^Life,/ }));
    expect(screen.getByText("Life readings")).toBeTruthy();
    expect(screen.getByText("Movement")).toBeTruthy();
    expect(screen.getByLabelText("Exercise (min)").props.value).toBe("33");
    await fireEvent.press(screen.getByRole("tab", { name: /^Goals,/ }));
    expect(screen.getByText("Goals you’re working on")).toBeTruthy();
    expect(screen.getByText("Study 50 hours this week")).toBeTruthy();
    expect(screen.getByText("At risk")).toBeTruthy();
    await fireEvent.press(screen.getByRole("tab", { name: /^Habits,/ }));
    expect(screen.getByText("Check these off")).toBeTruthy();
    expect(screen.getByText("Filled in from your records")).toBeTruthy();
    expect(screen.getByText("Done from Revision")).toBeTruthy();
  });

  it("checks off a habit as a draft and saves it with everything else", async () => {
    await renderApp();
    await openCapture();
    await fireEvent.press(screen.getByRole("tab", { name: /^Habits,/ }));
    const paper = useChronicle.getState().habits.find((h) => h.name === "Read the newspaper")!;
    expect(paper.log?.[TODAY]).toBe(true);
    await fireEvent.press(screen.getByRole("checkbox", { name: "Untick Read the newspaper" }));
    // Only a draft until saved.
    expect(useChronicle.getState().habits.find((h) => h.id === paper.id)!.log?.[TODAY]).toBe(true);
    expect(screen.getByText("Unsaved")).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Habits, Unsaved · 2/4 done" })).toBeTruthy();
    await fireEvent.press(saveButton());
    await waitFor(() => expect(screen.queryByText("Daily Capture")).toBeNull());
    expect(useChronicle.getState().habits.find((h) => h.id === paper.id)!.log?.[TODAY]).not.toBe(true);
  });

  it("moves to another day and keeps today's edits waiting under today", async () => {
    await renderApp();
    await openCapture();
    await fireEvent.press(screen.getByRole("button", { name: "Half an hour more for subject 1" }));
    await fireEvent.press(screen.getByRole("button", { name: "Previous day" }));
    expect(screen.getByText("Monday, 30 November 2026")).toBeTruthy();
    expect(screen.getByText(/Unsaved changes are also waiting on/)).toBeTruthy();
    expect(readDraft("demo", TODAY)?.journal?.draft.blocks[0].hours).toBe(1);
    expect(screen.getByText("Everything's saved")).toBeTruthy();
  });
});
