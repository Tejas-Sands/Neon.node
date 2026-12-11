// engine/fx/ParticleObject.tsx — ported from Instrument's ParticleHero
// (styles/instrument/fx.tsx; Instrument keeps its own copy). A deterministic
// field of dots in one of five shapes, spun and projected on a canvas; burst
// blows it apart, glow and pulse light it.
import React, { useLayoutEffect, useMemo, useRef } from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { makeRng } from "../rng";

export type ObjectKind = "torus" | "sphere" | "helix" | "rings" | "lattice";

/** "#rrggbb" (or "#rgb") -> "r,g,b" for rgba(). */
const rgbOf = (hex: string): string => {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h.slice(0, 6), 16);
  return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
};

const useCanvas = (draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void, deps: unknown[]) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const { width, height } = useVideoConfig();
  useLayoutEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);
    draw(ctx, width, height);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width, height, ...deps]);
  return <canvas ref={ref} width={width} height={height} style={{ position: "absolute", inset: 0, pointerEvents: "none" }} />;
};

type P = { x: number; y: number; z: number; c: number; dx: number; dy: number; dz: number };

function objectField(kind: ObjectKind, count: number, seed: number): P[] {
  const r = makeRng(seed);
  const dir = () => {
    const th = r() * Math.PI * 2;
    const ph = Math.acos(r() * 2 - 1);
    return { dx: Math.sin(ph) * Math.cos(th), dy: Math.sin(ph) * Math.sin(th), dz: Math.cos(ph) };
  };
  const col = () => {
    const roll = r();
    return roll < 0.06 ? 1 : roll < 0.16 ? 2 : 0;
  };
  return Array.from({ length: count }, (_, i) => {
    let x = 0, y = 0, z = 0;
    const t = i / count;
    if (kind === "torus") {
      const around = t * Math.PI * 2;
      const tube = i * 2.39996323;
      const radius = 0.83 + 0.3 * Math.cos(tube);
      x = radius * Math.cos(around);
      y = radius * Math.sin(around);
      z = 0.3 * Math.sin(tube);
    } else if (kind === "sphere") {
      const yy = 1 - 2 * (i + 0.5) / count;
      const rad = Math.sqrt(1 - yy * yy);
      const th = i * 2.39996323;
      x = Math.cos(th) * rad;
      y = yy;
      z = Math.sin(th) * rad;
    } else if (kind === "helix") {
      const strand = i % 3;
      const a = t * Math.PI * 7;
      const yy = (t - 0.5) * 2.2;
      if (strand < 2) {
        const off = strand === 0 ? 0 : Math.PI;
        x = Math.cos(a + off) * 0.55;
        z = Math.sin(a + off) * 0.55;
        y = yy;
      } else {
        const k = r();
        x = Math.cos(a) * 0.55 * (1 - 2 * k);
        z = Math.sin(a) * 0.55 * (1 - 2 * k);
        y = yy;
      }
    } else if (kind === "rings") {
      const ring = i % 3;
      const a = t * Math.PI * 2 * 3 + ring;
      const rad = 0.6 + ring * 0.22;
      const tilt = [0.2, 1.0, -0.7][ring];
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      x = px;
      y = py * Math.cos(tilt);
      z = py * Math.sin(tilt);
    } else {
      // lattice: points on the edges + sparse faces of a cube
      const e = r();
      const s = () => (r() < 0.5 ? -0.7 : 0.7);
      const u = (r() * 2 - 1) * 0.7;
      if (e < 0.55) {
        const axis = Math.floor(r() * 3);
        const v = [s(), s(), s()];
        v[axis] = u;
        [x, y, z] = v;
      } else {
        const axis = Math.floor(r() * 3);
        const v = [(r() * 2 - 1) * 0.7, (r() * 2 - 1) * 0.7, (r() * 2 - 1) * 0.7];
        v[axis] = s();
        const snap = (q: number) => Math.round(q / 0.175) * 0.175;
        [x, y, z] = v.map((q, k) => (k === axis ? q : snap(q)));
      }
    }
    return { x, y, z, c: col(), ...dir() };
  });
}

/**
 * Deterministic particle object (canvas). burst: 0 = formed, 1 = blown
 * apart. form: 0 = scattered, 1 = assembled (used for the assemble-in).
 */
export const ParticleObject: React.FC<{
  kind: ObjectKind;
  accent: string;
  ink: string;
  alert: string;
  size?: number;
  cx?: number;
  cy?: number;
  burst?: number;
  glow?: number;
  pulse?: number;
  count?: number;
  /** Field seed (Instrument: 77). */
  seed?: number;
  /** Spin per frame, radians (Instrument: 0.012). */
  spin?: number;
}> = ({ kind, accent, ink, alert, size = 760, cx, cy, burst = 0, glow = 1, pulse = 0, count = 2200, seed = 77, spin = 0.012 }) => {
  const f = useCurrentFrame();
  const pts = useMemo(() => objectField(kind, count, seed), [kind, count, seed]);
  const cols = useMemo(() => [rgbOf(accent), rgbOf(alert), rgbOf(ink)], [accent, alert, ink]);
  return useCanvas(
    (ctx, W, H) => {
      const X0 = cx ?? W / 2;
      const Y0 = cy ?? H / 2;
      ctx.globalCompositeOperation = "lighter";
      const s = (size / 2) * (1 + pulse * 0.06);
      const t = f * spin;
      const tilt = kind === "torus" ? 1.05 : kind === "helix" ? 0.25 : 0.45;
      const ct = Math.cos(t), st = Math.sin(t), cl = Math.cos(tilt), sl = Math.sin(tilt);
      const yaw = Math.sin(f / 90) * 0.18, cy0 = Math.cos(yaw), sy0 = Math.sin(yaw);
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const b = burst * (1.6 + (i % 7) * 0.5);
        const px = p.x + p.dx * b, py = p.y + p.dy * b, pz = p.z + p.dz * b;
        let sx: number, sy: number, sz: number;
        if (kind === "torus") {
          sx = px * ct - py * st;
          sy = px * st + py * ct;
          sz = pz;
        } else {
          // spin around the vertical axis
          sx = px * ct + pz * st;
          sy = py;
          sz = -px * st + pz * ct;
        }
        const y = sy * cl - sz * sl;
        const z0 = sy * sl + sz * cl;
        const x = sx * cy0 + z0 * sy0;
        const zz = -sx * sy0 + z0 * cy0;
        if (zz > 3.6) continue;
        const depth = 4 / (4 - zz);
        const X = X0 + x * depth * s, Y = Y0 + y * depth * s;
        if (X < -40 || X > W + 40 || Y < -40 || Y > H + 40) continue;
        const col = cols[p.c === 1 ? 1 : p.c === 2 ? 2 : 0];
        const a = Math.min(1, (0.25 + 0.75 * (depth - 0.75)) * glow);
        const rr = 1.1 + depth * 2.0;
        if (depth > 1.08) {
          ctx.fillStyle = `rgba(${col},${a * 0.1})`;
          ctx.beginPath();
          ctx.arc(X, Y, rr * 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = `rgba(${col},${a})`;
        ctx.beginPath();
        ctx.arc(X, Y, rr, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    [f, kind, size, cx, cy, burst, glow, pulse, pts, cols, spin],
  );
};
