import React from "react";
import { Footage, type Crop } from "./media";

/**
 * The real app on a floating slab of the scene's material: rounded, with a
 * thin glass rim, a soft contact shadow under it and an optional tilt in
 * perspective. The shadow is a gradient, not a blur, so it is cheap at 4K.
 */
export const Panel: React.FC<{
  name: string;
  frame: number;
  x: number;
  y: number;
  width: number;
  crop?: Crop;
  radius?: number;
  rotX?: number;
  rotY?: number;
  rotZ?: number;
  z?: number;
  scale?: number;
  opacity?: number;
  shadow?: number;
  dark?: boolean;
  perspective?: number;
  rim?: boolean;
  children?: React.ReactNode;
}> = ({ name, frame, x, y, width, crop, radius = 26, rotX = 0, rotY = 0, rotZ = 0, z = 0, scale = 1, opacity = 1, shadow = 1, dark, perspective = 2600, rim = true, children }) => {
  const c = crop ?? { x: 0, y: 0, w: 1600, h: 900 };
  const height = (width * c.h) / c.w;
  return (
    <div style={{ position: "absolute", left: x, top: y, width, height, perspective, opacity }}>
      {shadow > 0 && (
        <div
          style={{
            position: "absolute",
            left: "6%",
            right: "6%",
            top: "72%",
            height: "48%",
            borderRadius: "50%",
            background: dark
              ? `radial-gradient(closest-side, rgba(0,0,0,${0.75 * shadow}), transparent)`
              : `radial-gradient(closest-side, rgba(110,40,55,${0.22 * shadow}), rgba(110,40,55,${0.08 * shadow}) 60%, transparent)`,
            transform: `translateY(${18 + z * 0.05}px) scale(${scale})`,
          }}
        />
      )}
      <div
        style={{
          position: "absolute",
          inset: 0,
          transformStyle: "preserve-3d",
          transform: `translateZ(${z}px) rotateX(${rotX}deg) rotateY(${rotY}deg) rotateZ(${rotZ}deg) scale(${scale})`,
          borderRadius: radius,
          boxShadow: dark ? "0 30px 80px rgba(0,0,0,0.6)" : "0 2px 0 rgba(255,255,255,0.7) inset, 0 24px 60px rgba(120,40,60,0.16)",
        }}
      >
        <Footage name={name} frame={frame} width={width} crop={c} radius={radius} />
        {rim && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              borderRadius: radius,
              border: dark ? "1px solid rgba(255,255,255,0.12)" : "1.5px solid rgba(255,255,255,0.85)",
              background: dark
                ? "linear-gradient(160deg, rgba(255,255,255,0.06), transparent 30%)"
                : "linear-gradient(160deg, rgba(255,255,255,0.22), transparent 26%, transparent 80%, rgba(214,39,64,0.05))",
              pointerEvents: "none",
            }}
          />
        )}
        {children}
      </div>
    </div>
  );
};
