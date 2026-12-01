import { render, screen } from "@testing-library/react-native";
import { Plus } from "lucide-react-native";
import { THEME_MODES } from "@/lib/theme";
import { Button, IconButton } from "../Button";
import { Card } from "../Card";
import { splitShadows } from "../Material";
import { Text } from "../Text";
import { ThemeProvider } from "~/theme/ThemeProvider";
import { panel } from "~/design/materials";
import { paper, tokensFor } from "~/design/tokens";

const inTheme = (savedTheme: unknown, ui: React.ReactElement) => <ThemeProvider savedTheme={savedTheme}>{ui}</ThemeProvider>;

describe("shadows", () => {
  it("separates inset rims from outer drops, and drops Tailwind's empty rings", () => {
    const { outer, inset } = splitShadows(
      "inset 0 1px 0 0 rgba(255, 255, 255, 0.5), 0 0 0 1px rgb(1, 2, 3), 0 0 #0000, 0 1px 2px rgba(0, 0, 0, 0.1)",
    );
    expect(inset).toBe("inset 0 1px 0 0 rgba(255, 255, 255, 0.5)");
    expect(outer).toBe("0 0 0 1px rgb(1, 2, 3), 0 1px 2px rgba(0, 0, 0, 0.1)");
  });
});

describe("text colours follow the web's quiet-text rules", () => {
  it("raises quiet steps to each theme's floor", () => {
    const light = tokensFor("light", "phone", false);
    const dark = tokensFor("dark", "phone", false);
    expect(paper(light, 0.4)).toBe(paper(light, 0.55));
    expect(paper(light, 0.6)).toBe(paper(light, 0.4)); // Light raises /60 too
    expect(paper(dark, 0.6)).not.toBe(paper(dark, 0.4)); // Dark leaves /60 alone
    expect(paper(light, 0.9)).toBe("rgba(22, 49, 71, 0.9)");
  });
});

// Every value an account can hold: the three themes, the four retired on
// 1 December 2026, and what older versions saved.
const SAVED_THEMES = [...THEME_MODES.map((m) => m.id), "aurora-jade", "royal-porcelain", "dreamscape", "emerald-liquid-glass", "blue", "system"];

describe("primitives render for every theme value an account can hold", () => {
  it.each(SAVED_THEMES)("%s", async (id) => {
    await render(
      inTheme(
        id,
        <Card>
          <Text>Short Term Goals</Text>
          <Button label="Log today's study" icon={Plus} />
          <IconButton label="Search" icon={Plus} />
        </Card>,
      ),
    );
    expect(screen.getByText("Short Term Goals")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Log today's study" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Search" })).toBeTruthy();
  });

  it("does not crash on a value no version ever saved", async () => {
    await render(inTheme({ broken: true }, <Text>Still here</Text>));
    expect(screen.getByText("Still here")).toBeTruthy();
  });
});

describe("materials", () => {
  it("draws a pane with the web's rim, outline and soft drop", () => {
    const t = tokensFor("lavender", "phone", false);
    const spec = panel(t, "soft");
    expect(spec.backgroundColor).toMatch(/^rgba\(255, 255, 255, /);
    expect(spec.boxShadow).toContain("inset 0 1px 0 0 rgba(255, 255, 255,");
    expect(spec.boxShadow).toContain(t.vars["--glass-drop"]);
  });
});
