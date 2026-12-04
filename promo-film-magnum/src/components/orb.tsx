import React, { useEffect, useLayoutEffect, useRef } from "react";
import { continueRender, delayRender } from "remotion";

/**
 * ECHO'S ORB: optical glass, drawn per frame by a fragment shader (WebGL 1).
 *
 * The real Echo workspace shows a glass orb tinted with the theme's accent
 * (src/components/echo/echo.module.css); the film gives it a hero's light.
 * Each pixel traces the sphere analytically: Fresnel reflection of a soft
 * studio, refraction through two surfaces with dispersion (three IORs), a
 * crimson absorption that deepens with the path length through the glass, a
 * caustic glow where the light gathers inside, and ripples that cross the
 * surface when words arrive (`ripples`: centre on the disc, start time, amount).
 */
const VERT = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }`;

const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform vec2 uC;
uniform float uR;
uniform float uTime;
uniform float uForm;
uniform float uGlow;
uniform float uDark;
uniform float uSpin;
uniform vec4 uRip[6];

vec3 env(vec3 d) {
  vec3 keyD = normalize(vec3(-0.55, 0.62, 0.56));
  vec3 rimD = normalize(vec3(0.92, 0.18, 0.34));
  float key = smoothstep(0.80, 0.985, dot(d, keyD));
  float soft = smoothstep(0.2, 1.0, dot(d, keyD)) * 0.35;
  float rim = smoothstep(0.90, 0.995, dot(d, rimD));
  float floorB = smoothstep(0.0, 0.85, -d.y);
  vec3 amb = mix(vec3(0.95, 0.92, 0.92), vec3(0.025, 0.018, 0.024), uDark);
  vec3 c = amb * (0.45 + 0.55 * (0.5 + 0.5 * d.y));
  c += vec3(1.0, 0.98, 0.97) * (key * 2.6 + soft);
  c += vec3(1.0, 0.86, 0.9) * rim * 1.7;
  c += vec3(0.86, 0.12, 0.22) * floorB * (0.45 + 0.75 * uDark);
  return c;
}

vec3 behind(vec2 q) {
  float g = exp(-dot(q, q) * 1.1);
  vec3 c = mix(vec3(0.012, 0.008, 0.012), vec3(0.42, 0.05, 0.11), g * mix(0.25, 0.85, uDark));
  c = mix(c, vec3(0.96, 0.93, 0.93), 1.0 - uDark);
  float s = 0.0;
  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    float x = sin(fi * 2.3 + uTime * 0.13 + uSpin) * 0.95;
    s += exp(-pow((q.x - x) * 7.0, 2.0)) * (0.55 + 0.45 * sin(q.y * 2.6 + uTime * 0.7 + fi * 1.7));
  }
  c += vec3(1.0, 0.72, 0.78) * s * 0.16 * mix(0.6, 1.0, uDark);
  return c;
}

void main() {
  vec2 frag = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 p = (frag - uC) / uR;
  p.y = -p.y;
  float rr = length(p);
  float aa = 1.6 / uR;
  float inside = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, rr);
  vec3 col = vec3(0.0);
  if (rr < 1.0 + aa) {
    vec2 q = p / max(rr, 1.0);
    float z = sqrt(max(0.0, 1.0 - dot(q, q)));
    vec3 n = normalize(vec3(q, z));
    for (int i = 0; i < 6; i++) {
      vec4 R = uRip[i];
      float age = uTime - R.z;
      if (R.w > 0.0 && age > 0.0 && age < 2.5) {
        float d = length(q - R.xy);
        float front = age * 0.85;
        float w = sin((d - front) * 30.0) * exp(-pow((d - front) * 7.0, 2.0)) * exp(-age * 2.0) * R.w;
        vec2 g = (q - R.xy) / max(d, 0.001);
        n = normalize(n + vec3(g * w * 0.32, 0.0));
      }
    }
    vec3 v = vec3(0.0, 0.0, 1.0);
    float cosT = clamp(dot(n, v), 0.0, 1.0);
    float F = 0.04 + 0.96 * pow(1.0 - cosT, 5.0);
    vec3 refl = env(reflect(-v, n));
    vec3 refr = vec3(0.0);
    float pathLen = 0.0;
    for (int c = 0; c < 3; c++) {
      float ior = 1.45 + (float(c) - 1.0) * 0.022;
      vec3 t1 = refract(-v, n, 1.0 / ior);
      float tl = -2.0 * dot(n, t1);
      vec3 P1 = n + t1 * tl;
      vec3 t2 = refract(t1, -P1, ior);
      if (dot(t2, t2) < 0.001) t2 = reflect(t1, -P1);
      float k = (-2.4 - P1.z) / min(t2.z, -0.05);
      vec2 hit = P1.xy + t2.xy * k;
      vec3 b = behind(hit * 0.42);
      vec3 tint = exp(-vec3(0.05, 0.62, 0.5) * tl * 0.85);
      vec3 bt = b * tint;
      if (c == 0) refr.r = bt.r;
      if (c == 1) { refr.g = bt.g; pathLen = tl; }
      if (c == 2) refr.b = bt.b;
    }
    vec2 cp = q - vec2(0.0, -0.44);
    float caustic = exp(-dot(cp, cp) * 6.5) * (0.85 + 0.15 * sin(uTime * 1.7));
    float core = exp(-dot(q, q) * 2.6) * 0.45;
    vec3 inner = vec3(1.0, 0.2, 0.3) * (caustic * 1.35 + core) * uGlow;
    col = mix(refr + inner, refl, F);
    vec3 keyD = normalize(vec3(-0.55, 0.62, 0.56));
    vec3 h = normalize(keyD + v);
    col += pow(max(dot(n, h), 0.0), 220.0) * 3.2;
    col += pow(max(dot(n, normalize(vec3(0.6, -0.3, 0.75) + v)), 0.0), 90.0) * vec3(1.0, 0.5, 0.6) * 0.6 * uGlow;
    float rim = pow(1.0 - cosT, 3.0);
    col += rim * vec3(0.95, 0.5, 0.65) * 0.22;
  }
  float halo = exp(-max(rr - 1.0, 0.0) * 4.2) * (1.0 - inside) * 0.5 * uGlow;
  vec3 haloC = vec3(0.92, 0.18, 0.3) * halo;
  float shadow = 0.0;
  col = col / (1.0 + col * 0.28);
  float form = smoothstep(uForm * 1.3 - 0.3, uForm * 1.3, rr);
  float a = max(inside, halo) * (1.0 - form);
  vec3 outc = (col * inside + haloC) * (1.0 - form);
  gl_FragColor = vec4(outc, a);
}
`;

export interface Ripple {
  x: number;
  y: number;
  t0: number;
  amp: number;
}

/**
 * Draws the orb into a canvas `size` composition px square, centred at
 * (x, y) in composition px. `t` is seconds (the ripples' clock).
 */
export const Orb: React.FC<{ x: number; y: number; r: number; t: number; form?: number; glow?: number; dark?: number; ripples?: Ripple[]; opacity?: number }> = ({ x, y, r, t, form = 1, glow = 1, dark = 1, ripples = [], opacity = 1 }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const state = useRef<{ gl: WebGLRenderingContext; prog: WebGLProgram; loc: Record<string, WebGLUniformLocation | null> } | null>(null);
  const pad = 1.7;
  const size = Math.ceil(r * 2 * pad);
  const [handle] = React.useState(() => delayRender("orb"));

  // Set up once, then draw, in the same layout effect: the first frame a tab renders must already have the orb.
  const init = () => {
    const canvas = ref.current!;
    const gl = canvas.getContext("webgl", { premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false, alpha: true });
    if (!gl) {
      console.error("no webgl");
      return;
    }
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) console.error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const pl = gl.getAttribLocation(prog, "p");
    gl.enableVertexAttribArray(pl);
    gl.vertexAttribPointer(pl, 2, gl.FLOAT, false, 0, 0);
    const names = ["uRes", "uC", "uR", "uTime", "uForm", "uGlow", "uDark", "uSpin", "uRip"];
    const loc: Record<string, WebGLUniformLocation | null> = {};
    for (const n of names) loc[n] = gl.getUniformLocation(prog, n);
    state.current = { gl, prog, loc };
  };

  useEffect(() => () => continueRender(handle), [handle]);

  useLayoutEffect(() => {
    if (!state.current) init();
    const s = state.current;
    const canvas = ref.current;
    if (!s || !canvas) {
      continueRender(handle);
      return;
    }
    const dpr = window.devicePixelRatio || 1;
    const px = Math.round(size * dpr);
    if (canvas.width !== px) {
      canvas.width = px;
      canvas.height = px;
    }
    const { gl, loc } = s;
    gl.viewport(0, 0, px, px);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(loc.uRes, px, px);
    gl.uniform2f(loc.uC, px / 2, px / 2);
    gl.uniform1f(loc.uR, r * dpr);
    gl.uniform1f(loc.uTime, t);
    gl.uniform1f(loc.uForm, form);
    gl.uniform1f(loc.uGlow, glow);
    gl.uniform1f(loc.uDark, dark);
    gl.uniform1f(loc.uSpin, t * 0.05);
    const rip = new Float32Array(24);
    ripples.slice(-6).forEach((q, i) => rip.set([q.x, q.y, q.t0, q.amp], i * 4));
    gl.uniform4fv(loc.uRip, rip);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.finish();
    continueRender(handle);
  });

  return <canvas ref={ref} style={{ position: "absolute", left: x - size / 2, top: y - size / 2, width: size, height: size, opacity }} />;
};
