import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { navGroupSpecs } from "@/lib/nav-spec";
import { ThemeProvider } from "~/theme/ThemeProvider";
import { Drawer } from "../Drawer";
import { QuickActionsDock } from "../QuickActionsDock";

// Skia has no JavaScript renderer under Jest; the outline is drawn on devices.
jest.mock("../DockOutline", () => ({ DockOutline: () => null }));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const wrap = (ui: React.ReactElement, theme: string = "lavender") => (
  <SafeAreaProvider initialMetrics={metrics}>
    <ThemeProvider savedTheme={theme}>{ui}</ThemeProvider>
  </SafeAreaProvider>
);

describe("Drawer", () => {
  it("lists every section and page in the approved order, with Home current and Revision's count", async () => {
    await render(
      wrap(
        <Drawer
          open
          onClose={() => {}}
          pathname="/dashboard"
          onNavigate={() => {}}
          name="Meera"
          targetExam="UPSC CSE 2027"
          countdown={{ daysLeft: 173, elapsed: 46.4 }}
          revisionsDue={7}
        />,
      ),
    );
    const expected = navGroupSpecs.flatMap((g) => g.items.map((i) => (i.href === "/revision" ? "Revision, 7 due" : i.label)));
    const shown = screen
      .getAllByRole("link")
      .map((el) => el.props.accessibilityLabel as string)
      .filter((label) => expected.includes(label));
    expect(shown).toEqual(expected);
    for (const group of navGroupSpecs) expect(screen.getByText(group.label)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Home" }).props.accessibilityState).toEqual({ selected: true });
    expect(screen.getByRole("link", { name: "Roadmap" }).props.accessibilityState).toEqual({ selected: false });
    expect(screen.getByText("173")).toBeTruthy();
    expect(screen.getByRole("progressbar", { name: "How much of your preparation time has passed" })).toBeTruthy();
  });

  it("is not there when closed", async () => {
    await render(wrap(<Drawer open={false} onClose={() => {}} pathname="/dashboard" onNavigate={() => {}} name="Meera" targetExam="UPSC CSE 2027" countdown={null} revisionsDue={0} />));
    expect(screen.queryByRole("link", { name: "Home" })).toBeNull();
  });
});

describe("QuickActionsDock", () => {
  it.each(["light", "dark", "lavender"])("has Home, Log entry and Help with the web's names in %s", async (theme) => {
    await render(wrap(<QuickActionsDock homeActive onHome={jest.fn()} onCapture={jest.fn()} onHelp={jest.fn()} helpUnseen={3} />, theme));
    expect(screen.getByRole("link", { name: "Home" }).props.accessibilityState).toEqual({ selected: true });
    expect(screen.getByRole("button", { name: "Log entry" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Help & feedback: the team answered 3 messages" })).toBeTruthy();
    expect(screen.getByText("3")).toBeTruthy();
  });

  it("leaves out what isn't available; without Log entry there is no lens, so Help opens at once", async () => {
    const onHelp = jest.fn();
    await render(wrap(<QuickActionsDock homeActive={false} onHelp={onHelp} />));
    expect(screen.queryByRole("button", { name: "Log entry" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Home" })).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Help & feedback" }));
    expect(onHelp).toHaveBeenCalledTimes(1);
  });

  it("shows the lens at Help for 260 ms before opening it", async () => {
    jest.useFakeTimers();
    try {
      const onHelp = jest.fn();
      await render(wrap(<QuickActionsDock homeActive onCapture={jest.fn()} onHelp={onHelp} />));
      await fireEvent.press(screen.getByRole("button", { name: "Help & feedback" }));
      expect(onHelp).not.toHaveBeenCalled();
      await act(async () => {
        jest.advanceTimersByTime(260);
      });
      expect(onHelp).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });

  it("is not there when nothing is available", async () => {
    await render(wrap(<QuickActionsDock homeActive />));
    expect(screen.queryByRole("button")).toBeNull();
  });
});
