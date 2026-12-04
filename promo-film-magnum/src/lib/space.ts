/**
 * A small perspective camera for the film's 3D graphics, drawn as SVG and
 * DOM: points in a y-up world are projected to composition pixels.
 */
export type V3 = [number, number, number];

export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a: V3): V3 => mul(a, 1 / (len(a) || 1));
export const mix3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export interface Cam {
  pos: V3;
  target: V3;
  /** Vertical field of view, degrees. */
  fov: number;
  roll?: number;
}

export interface Projected {
  x: number;
  y: number;
  /** Distance along the view axis. */
  z: number;
  /** Pixels per world unit at that depth. */
  s: number;
  visible: boolean;
}

export function camera(cam: Cam, w = 1920, h = 1080) {
  const f = norm(sub(cam.target, cam.pos));
  let r = norm(cross(f, [0, 1, 0]));
  let u = cross(r, f);
  if (cam.roll) {
    const c = Math.cos(cam.roll), s = Math.sin(cam.roll);
    const r2 = add(mul(r, c), mul(u, s));
    u = add(mul(u, c), mul(r, -s));
    r = r2;
  }
  const focal = h / 2 / Math.tan(((cam.fov * Math.PI) / 180) / 2);
  const project = (p: V3): Projected => {
    const d = sub(p, cam.pos);
    const z = dot(d, f);
    const x = dot(d, r);
    const y = dot(d, u);
    const zz = Math.max(z, 0.001);
    return { x: w / 2 + (x * focal) / zz, y: h / 2 - (y * focal) / zz, z, s: focal / zz, visible: z > 0.05 };
  };
  return { project, forward: f, right: r, up: u, focal };
}

/** A smooth path through points (Catmull-Rom), sampled. */
export function spline(points: V3[], samples = 64): V3[] {
  const out: V3[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)], p1 = points[i], p2 = points[i + 1], p3 = points[Math.min(points.length - 1, i + 2)];
    for (let k = 0; k < samples; k++) {
      const t = k / samples, t2 = t * t, t3 = t2 * t;
      out.push([0, 1, 2].map((j) => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3)) as V3);
    }
  }
  out.push(points[points.length - 1]);
  return out;
}

/** An SVG path through projected points (skipping those behind the camera). */
export function svgPath(pts: Projected[]) {
  let d = "";
  let pen = false;
  for (const p of pts) {
    if (!p.visible) {
      pen = false;
      continue;
    }
    d += `${pen ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    pen = true;
  }
  return d;
}
