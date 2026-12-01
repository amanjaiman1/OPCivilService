/*
 * The theme's canvas (`.app-backdrop` on the web): the ink colour and the
 * theme's layered glows, painted once behind the whole app.
 */
import { StyleSheet } from "react-native";
import { backdrop } from "~/design/materials";
import { useTheme } from "~/theme/ThemeProvider";
import { Material } from "./Material";

export function Backdrop() {
  const t = useTheme();
  return <Material spec={backdrop(t)} style={StyleSheet.absoluteFill} pointerEvents="none" />;
}
