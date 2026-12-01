/*
 * The dock's Home glyph: Lucide's House, filled (bottom-nav.module.css
 * `.house { fill: currentColor }`), with the door path stroked in the dock's
 * edge colour (`.house path:first-child`). The door is drawn first, so the
 * filled outline covers it, as in the browser: the house reads as one shape.
 */
import Svg, { Path } from "react-native-svg";

const DOOR = "M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8";
const OUTLINE = "M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z";

export function DockHouse({ size, color, edge }: { size: number; color: string; edge: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill={color} strokeWidth={2.25} strokeLinecap="round" strokeLinejoin="round">
      <Path d={DOOR} stroke={edge} />
      <Path d={OUTLINE} stroke={color} />
    </Svg>
  );
}
