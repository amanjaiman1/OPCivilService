import React from "react";
import { Img } from "remotion";
import { clamp } from "../lib/anim";
import { render } from "./media";

/**
 * A rendered plate (Blender still) as a camera shot: a slow push or drift
 * (scale and offset in composition px), exposure (the light coming up or
 * dying), and rack focus by crossfading to its defocused twin.
 */
export const Plate: React.FC<{
  name: string;
  scale?: number;
  x?: number;
  y?: number;
  exposure?: number;
  soft?: number;
  saturate?: number;
  opacity?: number;
  origin?: string;
  children?: React.ReactNode;
}> = ({ name, scale = 1, x = 0, y = 0, exposure = 1, soft = 0, saturate = 1, opacity = 1, origin = "50% 50%", children }) => {
  const filt = [exposure !== 1 ? `brightness(${exposure.toFixed(3)})` : "", saturate !== 1 ? `saturate(${saturate.toFixed(3)})` : ""].filter(Boolean).join(" ");
  const s = clamp(soft);
  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden", opacity }}>
      <div style={{ position: "absolute", inset: 0, transform: `translate(${x}px, ${y}px) scale(${scale})`, transformOrigin: origin, filter: filt || undefined }}>
        {s < 1 && <Img src={render(`${name}.jpg`)} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />}
        {s > 0 && <Img src={render(`${name}-soft.jpg`)} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", opacity: s }} />}
        {children}
      </div>
    </div>
  );
};
