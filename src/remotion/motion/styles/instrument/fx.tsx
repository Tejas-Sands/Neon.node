// styles/instrument/fx.tsx — frame-driven texture + background primitives for the
// motion-explainer pack. Everything is a pure function of (frame, props);
// randomness only via makeRng/hash, never Math.random/Date.now.
import React, { useLayoutEffect, useMemo, useRef } from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { makeRng } from "../../engine/rng";
import { clamp, hash, type GlitchStyle, type HeroStyle } from "./look";

export const rgbOf = (hex: string): string => {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h.slice(0, 6), 16);
  return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
};

/** SVG color-matrix filters used by GlitchBlock. Mount once per video. */
export const FxDefs: React.FC = () => (
  <svg width="0" height="0" style={{ position: "absolute" }}>
    <filter id="exToRed">
      <feColorMatrix type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" />
    </filter>
    <filter id="exToCyan">
      <feColorMatrix type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0" />
    </filter>
  </svg>
);

/**
 * RGB split + horizontal slice displacement around an in-flow block.
 * amt 0 = clean (renders children once, no copies), 1 = wrecked.
 * Copies are absolutely stacked over the in-flow base, so layout — and the
 * line breaks the fitter chose — never change while glitching.
 */
export const GlitchBlock: React.FC<{ amt: number; style: GlitchStyle; seed?: number; children: React.ReactNode }> = ({
  amt,
  style,
  seed = 0,
  children,
}) => {
  const f = useCurrentFrame();
  const a = clamp(amt, 0, 1.4);
  if (a < 0.01) return <div style={{ position: "relative" }}>{children}</div>;
  const splitMul = style === "slice" ? 0.45 : style === "soft" ? 0.35 : 1;
  const off = (5 + 22 * a) * splitMul;
  const tick = Math.floor(f / 2);
  const nSlices = style === "soft" ? 0 : style === "slice" ? 9 : 5;
  const slices =
    a > 0.08
      ? Array.from({ length: nSlices }, (_, i) => {
          const r = makeRng(((tick * 31 + i * 7 + seed) >>> 0) || 1);
          const top = r() * 100;
          const h = 3 + r() * 14;
          return { top, h, dx: (r() - 0.5) * (style === "slice" ? 160 : 110) * a };
        })
      : [];
  const copy = (s: React.CSSProperties, key: string) => (
    <div key={key} style={{ position: "absolute", inset: 0, ...s }}>
      {children}
    </div>
  );
  return (
    <div style={{ position: "relative" }}>
      {copy({ transform: `translateX(${-off}px)`, mixBlendMode: "screen", filter: "url(#exToRed)", opacity: 0.9 }, "r")}
      {copy({ transform: `translateX(${off}px)`, mixBlendMode: "screen", filter: "url(#exToCyan)", opacity: 0.9 }, "c")}
      <div style={{ position: "relative" }}>{children}</div>
      {slices.map((s, i) =>
        copy(
          {
            clipPath: `inset(${s.top}% 0 ${Math.max(0, 100 - s.top - s.h)}% 0)`,
            transform: `translateX(${s.dx}px)`,
            filter: hash(tick, i) > 0.6 ? "url(#exToCyan)" : undefined,
          },
          `s${i}`,
        ),
      )}
    </div>
  );
};

// Static noise tile (rendered once by the browser, then only translated per
// frame — per-frame feTurbulence would cost a full-frame filter every frame).
const NOISE_URI =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    "<svg xmlns='http://www.w3.org/2000/svg' width='256' height='256'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 .5  0 0 0 0 .5  0 0 0 0 .5  0 0 0 1.6 -.3'/></filter><rect width='256' height='256' filter='url(#n)'/></svg>",
  );

export const Grain: React.FC<{ opacity: number }> = ({ opacity }) => {
  const f = useCurrentFrame();
  const k = Math.floor(f / 2);
  return (
    <AbsoluteFill
      style={{
        pointerEvents: "none",
        mixBlendMode: "overlay",
        opacity,
        backgroundImage: `url("${NOISE_URI}")`,
        backgroundSize: "256px 256px",
        backgroundPosition: `${Math.floor(hash(k, 8) * 256)}px ${Math.floor(hash(k, 9) * 256)}px`,
      }}
    />
  );
};

export const Vignette: React.FC<{ strength?: number }> = ({ strength = 0.75 }) => (
  <AbsoluteFill
    style={{
      pointerEvents: "none",
      background: `radial-gradient(120% 80% at 50% 45%, transparent 45%, rgba(0,0,0,${strength}) 100%)`,
    }}
  />
);

export const Scanlines: React.FC<{ opacity: number }> = ({ opacity }) => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill
      style={{
        pointerEvents: "none",
        opacity,
        backgroundImage: "repeating-linear-gradient(0deg, rgba(0,0,0,.9) 0 2px, transparent 2px 5px)",
        backgroundPosition: `0 ${(f * 1.5) % 5}px`,
      }}
    />
  );
};

/** Short full-frame flash at each hit. Peak/decay keep it well under three
 * full-frame flashes per second (cuts are >= 3s apart in this pack). */
export const Flash: React.FC<{ hits: number[]; color: string; peak?: number; decay?: number }> = ({
  hits,
  color,
  peak = 0.35,
  decay = 0.3,
}) => {
  const f = useCurrentFrame();
  let o = 0;
  for (const h of hits) if (f >= h && f < h + 18) o = Math.max(o, peak * Math.exp(-(f - h) * decay));
  if (o < 0.005) return null;
  return <AbsoluteFill style={{ background: color, opacity: o, mixBlendMode: "screen", pointerEvents: "none" }} />;
};

/** Infinite perspective floor grid scrolling toward camera. */
export const GridFloor: React.FC<{ color: string; opacity?: number; speed?: number; y?: number }> = ({
  color,
  opacity = 0.3,
  speed = 4,
  y = 60,
}) => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ perspective: 700, overflow: "hidden", opacity, pointerEvents: "none" }}>
      <div
        style={{
          position: "absolute",
          left: "-100%",
          width: "300%",
          top: `${y}%`,
          height: "120%",
          transform: "rotateX(76deg)",
          transformOrigin: "50% 0",
          backgroundImage: `linear-gradient(${color} 2px, transparent 2px), linear-gradient(90deg, ${color} 2px, transparent 2px)`,
          backgroundSize: "120px 120px",
          backgroundPosition: `0 ${(f * speed) % 120}px`,
          maskImage: "linear-gradient(to bottom, transparent, black 25%, black 60%, transparent)",
          WebkitMaskImage: "linear-gradient(to bottom, transparent, black 25%, black 60%, transparent)",
        }}
      />
    </AbsoluteFill>
  );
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

/** Starfield streaking outward from centre; `warp` stretches the streaks. */
export const Starfield: React.FC<{ color: string; warp: number; seed: number; count?: number }> = ({ color, warp, seed, count = 380 }) => {
  const f = useCurrentFrame();
  return useCanvas(
    (ctx, W, H) => {
      const r = makeRng((seed >>> 0) || 9);
      ctx.strokeStyle = color;
      for (let i = 0; i < count; i++) {
        const ang = r() * Math.PI * 2;
        const spd = 0.0015 + r() * 0.005;
        const z = (r() + f * spd * (1 + warp * 6)) % 1;
        const d = z ** 2.2 * 1400;
        const len = 2 + warp * 150 * z * z;
        const x = W / 2 + Math.cos(ang) * d;
        const y = H / 2 + Math.sin(ang) * d;
        ctx.globalAlpha = clamp(z * 1.4) * 0.7;
        ctx.lineWidth = 1 + z * 2.2;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
        ctx.stroke();
      }
    },
    [f, color, warp, seed, count],
  );
};

/** Dot matrix with a slow brightness wave passing through it. */
export const DotMatrix: React.FC<{ color: string; seed: number }> = ({ color, seed }) => {
  const f = useCurrentFrame();
  return useCanvas(
    (ctx, W, H) => {
      const step = 44;
      const ang = hash(seed, 3) * Math.PI * 2;
      const kx = Math.cos(ang), ky = Math.sin(ang);
      ctx.fillStyle = color;
      for (let y = step / 2; y < H; y += step) {
        for (let x = step / 2; x < W; x += step) {
          const ph = (x * kx + y * ky) / 260 - f / 22;
          const w = 0.5 + 0.5 * Math.sin(ph);
          ctx.globalAlpha = 0.07 + 0.28 * w ** 3;
          ctx.beginPath();
          ctx.arc(x, y, 2 + 1.6 * w ** 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    },
    [f, color, seed],
  );
};

/** Concentric wobbling contour rings, slowly breathing. */
export const TopoRings: React.FC<{ color: string; seed: number }> = ({ color, seed }) => {
  const f = useCurrentFrame();
  return useCanvas(
    (ctx, W, H) => {
      const cx = W * (0.3 + hash(seed, 5) * 0.4);
      const cy = H * (0.35 + hash(seed, 6) * 0.3);
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      for (let k = 1; k <= 18; k++) {
        const base = k * 70;
        ctx.globalAlpha = 0.16 * (1 - k / 22);
        ctx.beginPath();
        for (let s = 0; s <= 120; s++) {
          const th = (s / 120) * Math.PI * 2;
          const wob = Math.sin(th * 3 + k * 0.7 + f / 60) * 18 + Math.sin(th * 5 - k * 0.4 - f / 45) * 10;
          const rr = base + wob;
          const x = cx + Math.cos(th) * rr;
          const y = cy + Math.sin(th) * rr * 1.15;
          if (s === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    },
    [f, color, seed],
  );
};

type P = { x: number; y: number; z: number; c: number; dx: number; dy: number; dz: number };

function heroField(kind: HeroStyle, count: number): P[] {
  const r = makeRng(77);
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
 * Deterministic particle hero object (canvas). burst: 0 = formed, 1 = blown
 * apart. form: 0 = scattered, 1 = assembled (used for the assemble-in).
 */
export const ParticleHero: React.FC<{
  kind: HeroStyle;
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
}> = ({ kind, accent, ink, alert, size = 760, cx, cy, burst = 0, glow = 1, pulse = 0, count = 2200 }) => {
  const f = useCurrentFrame();
  const pts = useMemo(() => heroField(kind, count), [kind, count]);
  const cols = useMemo(() => [rgbOf(accent), rgbOf(alert), rgbOf(ink)], [accent, alert, ink]);
  return useCanvas(
    (ctx, W, H) => {
      const X0 = cx ?? W / 2;
      const Y0 = cy ?? H / 2;
      ctx.globalCompositeOperation = "lighter";
      const s = (size / 2) * (1 + pulse * 0.06);
      const t = f * 0.012;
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
    [f, kind, size, cx, cy, burst, glow, pulse, pts, cols],
  );
};
