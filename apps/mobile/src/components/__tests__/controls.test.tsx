import { fireEvent, render, screen } from "@testing-library/react-native";
import { useState } from "react";
import { ThemeProvider } from "~/theme/ThemeProvider";
import { tokensFor } from "~/design/tokens";
import { panel } from "~/design/materials";
import { Material } from "../Material";
import { Progress, toneColours } from "../Progress";
import { Segmented } from "../Segmented";

const inTheme = (ui: React.ReactElement, savedTheme: unknown = "lavender") => <ThemeProvider savedTheme={savedTheme}>{ui}</ThemeProvider>;

describe("Material keeps CSS's box model", () => {
  it("reserves a bordered material's border in layout, as CSS does", async () => {
    const t = tokensFor("lavender", "phone", false);
    await render(inTheme(<Material testID="pane" spec={panel(t)} radius={20} />));
    const style = [screen.getByTestId("pane").props.style].flat(Infinity).reduce((a, s) => ({ ...a, ...(s ?? {}) }), {});
    expect(style.borderWidth).toBe(1);
    expect(style.borderColor).toBe("transparent");
  });
});

describe("Progress", () => {
  it("is a named progress bar with its value, and hides itself when decorative", async () => {
    await render(inTheme(<Progress value={44} label="Study target" valueText="3h 30m of 8h" />));
    const bar = screen.getByRole("progressbar", { name: "Study target" });
    expect(bar.props.accessibilityValue).toEqual({ min: 0, max: 100, now: 44, text: "3h 30m of 8h" });
    await render(inTheme(<Progress value={44} decorative />));
    expect(screen.queryByRole("progressbar")).toBeNull();
  });

  it("clamps values, and draws each tone in the theme's colours", async () => {
    await render(inTheme(<Progress value={140} label="Over" />));
    expect(screen.getByRole("progressbar", { name: "Over" }).props.accessibilityValue.now).toBe(100);
    const t = tokensFor("light", "phone", false);
    expect(toneColours(t, "accent")).toEqual({
      from: `rgb(${t.vars["--accent-2"].split(" ").join(", ")})`,
      to: `rgb(${t.vars["--accent"].split(" ").join(", ")})`,
      glow: expect.stringMatching(/^rgba\(/),
    });
    expect(toneColours(t, "neutral").glow).toBe("transparent");
  });
});

describe("Segmented", () => {
  function Periods() {
    const [value, setValue] = useState<"week" | "month">("month");
    return (
      <Segmented
        label="Period"
        value={value}
        onChange={setValue}
        options={[
          { value: "week", label: "Week" },
          { value: "month", label: "Month" },
        ]}
      />
    );
  }

  it("says which option is on, and moves it on a tap", async () => {
    await render(inTheme(<Periods />));
    expect(screen.getByRole("togglebutton", { name: "Month" }).props.accessibilityState).toEqual({ checked: true });
    expect(screen.getByRole("togglebutton", { name: "Week" }).props.accessibilityState).toEqual({ checked: false });
    await fireEvent.press(screen.getByRole("togglebutton", { name: "Week" }));
    expect(screen.getByRole("togglebutton", { name: "Week" }).props.accessibilityState).toEqual({ checked: true });
  });
});
