// motion/engine/library/ornaments.ts — the marks that point at, circle,
// underline, accent or frame a line of words. Geometry only: each builder
// returns stroke paths inside a w x h box, and a style decides ink, width,
// placement and motion. Ornaments never carry words, and none of them is a
// check or a cross (a verdict mark on a versus side or quiz option reads as
// an answer).
//
// Pure: the same (role, shape, w, h, salt, hand) gives the same paths.
import { getLength, getPointAtLength, getSubpaths, getTangentAtLength } from "@remotion/paths";
import { hash } from "../rng";

export type OrnamentRole = "pointer" | "ring" | "underline" | "accent" | "frame";
export const ORNAMENT_ROLES: readonly OrnamentRole[] = ["pointer", "ring", "underline", "accent", "frame"];
/** How many shapes each role has; shape indexes wrap. */
export const ORNAMENT_SHAPES: Readonly<Record<OrnamentRole, number>> = { pointer: 5, ring: 3, underline: 5, accent: 5, frame: 3 };

type Pt = [number, number];
const r2 = (v: number) => Number(v.toFixed(2));
const P = ([x, y]: Pt) => `${r2(x)} ${r2(y)}`;
const line = (...pts: Pt[]) => `M ${pts.map(P).join(" L ")}`;
const mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

/** A smooth curve through points (quadratic midpoint chain). */
function smooth(pts: Pt[], closed: boolean): string {
  if (pts.length < 3) return line(...pts);
  let d = `M ${P(pts[0])}`;
  for (let i = 1; i < pts.length - 1; i++) d += ` Q ${P(pts[i])} ${P(mid(pts[i], pts[i + 1]))}`;
  d += ` L ${P(pts[pts.length - 1])}`;
  return closed ? `${d} Z` : d;
}

/** An ellipse as four cubic arcs, starting at angle a0 (radians). */
function ellipse(cx: number, cy: number, rx: number, ry: number, a0: number): string {
  const k = 0.5523;
  const at = (a: number): Pt => [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
  const tan = (a: number): Pt => [-rx * Math.sin(a) * k, ry * Math.cos(a) * k];
  let d = `M ${P(at(a0))}`;
  for (let q = 0; q < 4; q++) {
    const a = a0 + (q * Math.PI) / 2;
    const b = a + Math.PI / 2;
    const [p0, p1] = [at(a), at(b)];
    const [t0, t1] = [tan(a), tan(b)];
    d += ` C ${P([p0[0] + t0[0], p0[1] + t0[1]])} ${P([p1[0] - t1[0], p1[1] - t1[1]])} ${P(p1)}`;
  }
  return `${d} Z`;
}

function roundRect(x0: number, y0: number, x1: number, y1: number, r: number): string {
  const q = (cx: number, cy: number, x: number, y: number) => `Q ${P([cx, cy])} ${P([x, y])}`;
  return [
    `M ${P([x0 + r, y0])} L ${P([x1 - r, y0])}`, q(x1, y0, x1, y0 + r),
    `L ${P([x1, y1 - r])}`, q(x1, y1, x1 - r, y1),
    `L ${P([x0 + r, y1])}`, q(x0, y1, x0, y1 - r),
    `L ${P([x0, y0 + r])}`, q(x0, y0, x0 + r, y0), "Z",
  ].join(" ");
}

/** An open arrowhead at `tip`, arriving along direction (dx, dy). */
function head(tip: Pt, dx: number, dy: number, size: number): string {
  const a = Math.atan2(dy, dx);
  const back = (s: number): Pt => [tip[0] - size * Math.cos(a + s), tip[1] - size * Math.sin(a + s)];
  return line(back(0.5), tip, back(-0.5));
}

function pointer(shape: number, w: number, h: number, m: number, flip: boolean): string[] {
  const Y = (v: number) => (flip ? 1 - v : v) * h;
  const hs = 0.26 * m;
  switch (shape) {
    case 0: {
      const tip: Pt = [0.94 * w, 0.5 * h];
      return [line([0.05 * w, 0.5 * h], tip), head(tip, 1, 0, hs)];
    }
    case 1: {
      const [a, c, tip]: Pt[] = [[0.05 * w, Y(0.82)], [0.4 * w, Y(0.1)], [0.94 * w, Y(0.42)]];
      return [`M ${P(a)} Q ${P(c)} ${P(tip)}`, head(tip, tip[0] - c[0], tip[1] - c[1], hs)];
    }
    case 2: {
      const tip: Pt = [0.94 * w, Y(0.45)];
      const c2: Pt = [0.8 * w, Y(0.5)];
      return [
        `M ${P([0.05 * w, Y(0.75)])} C ${P([0.35 * w, Y(0.75)])} ${P([0.5 * w, Y(0.2)])} ${P([0.4 * w, Y(0.18)])}` +
          ` C ${P([0.3 * w, Y(0.16)])} ${P([0.32 * w, Y(0.55)])} ${P([0.55 * w, Y(0.55)])} C ${P([0.7 * w, Y(0.55)])} ${P(c2)} ${P(tip)}`,
        head(tip, tip[0] - c2[0], tip[1] - c2[1], hs),
      ];
    }
    case 3: {
      const c = 0.2 * m;
      return [0, 1, 2].map((k) => {
        const x = 0.94 * w - k * 1.7 * c;
        return line([x - c, 0.5 * h - 1.1 * c], [x, 0.5 * h], [x - c, 0.5 * h + 1.1 * c]);
      });
    }
    default: {
      const c2: Pt = [0.55 * w, Y(0.05)];
      const tip: Pt = [0.92 * w, Y(0.42)];
      return [`M ${P([0.05 * w, Y(0.6)])} C ${P([0.3 * w, Y(0.95)])} ${P(c2)} ${P(tip)}`, head(tip, tip[0] - c2[0], tip[1] - c2[1], hs)];
    }
  }
}

function ring(shape: number, w: number, h: number, m: number, salt: number): string[] {
  const a0 = hash(salt, 3) * 2 * Math.PI;
  if (shape === 0) return [ellipse(w / 2, h / 2, 0.46 * w, 0.44 * h, a0)];
  if (shape === 1) {
    // A loop drawn in one go that overshoots its start, as a pen would.
    const turns = 1.12;
    const pts: Pt[] = [];
    for (let i = 0; i <= 44; i++) {
      const u = i / 44;
      const a = a0 + u * turns * 2 * Math.PI;
      const g = 0.92 + 0.06 * u;
      pts.push([w / 2 + 0.47 * w * g * Math.cos(a), h / 2 + 0.45 * h * g * Math.sin(a)]);
    }
    return [smooth(pts, false)];
  }
  return [roundRect(0.04 * w, 0.06 * h, 0.96 * w, 0.94 * h, 0.28 * m)];
}

function underline(shape: number, w: number, h: number, salt: number): string[] {
  const s = hash(salt, 5) < 0.5 ? -1 : 1;
  switch (shape) {
    case 0:
      return [line([0.03 * w, (0.5 + 0.08 * s) * h], [0.97 * w, (0.5 - 0.08 * s) * h])];
    case 1:
      return [line([0.03 * w, 0.38 * h], [0.97 * w, 0.34 * h]), line([0.12 * w, 0.66 * h], [0.88 * w, 0.62 * h])];
    case 2: {
      const halves = 5 + Math.floor(hash(salt, 6) * 3);
      const step = (0.94 * w) / halves;
      let d = `M ${P([0.03 * w, 0.5 * h])}`;
      for (let i = 0; i < halves; i++) {
        const x = 0.03 * w + i * step;
        d += ` Q ${P([x + step / 2, (0.5 + (i % 2 ? 0.4 : -0.4)) * h])} ${P([x + step, 0.5 * h])}`;
      }
      return [d];
    }
    case 3:
      return [`M ${P([0.03 * w, 0.62 * h])} Q ${P([0.55 * w, 0.95 * h])} ${P([0.97 * w, 0.2 * h])}`];
    default: {
      const zigs = 10 + Math.floor(hash(salt, 7) * 6);
      const pts: Pt[] = Array.from({ length: zigs + 1 }, (_, i) => [0.03 * w + (0.94 * w * i) / zigs, (i % 2 ? 0.3 : 0.7) * h]);
      return [line(...pts)];
    }
  }
}

function accent(shape: number, w: number, h: number, m: number): string[] {
  const [cx, cy] = [w / 2, h / 2];
  switch (shape) {
    case 0: {
      const o: Pt = [0.1 * w, 0.9 * h];
      return [-80, -45, -10].map((deg) => {
        const a = (deg * Math.PI) / 180;
        return line([o[0] + 0.3 * m * Math.cos(a), o[1] + 0.3 * m * Math.sin(a)], [o[0] + 0.75 * m * Math.cos(a), o[1] + 0.75 * m * Math.sin(a)]);
      });
    }
    case 1: {
      const R = 0.42 * m;
      const c: Pt = [cx, cy];
      const [t, r, b, l]: Pt[] = [[cx, cy - R], [cx + R, cy], [cx, cy + R], [cx - R, cy]];
      return [`M ${P(t)} Q ${P(c)} ${P(r)} Q ${P(c)} ${P(b)} Q ${P(c)} ${P(l)} Q ${P(c)} ${P(t)} Z`];
    }
    case 2:
      return [90, 30, 150].map((deg) => {
        const a = (deg * Math.PI) / 180;
        const [dx, dy] = [0.4 * m * Math.cos(a), 0.4 * m * Math.sin(a)];
        return line([cx - dx, cy - dy], [cx + dx, cy + dy]);
      });
    case 3:
      return [-150, -90, -30].map((deg) => {
        const a = (deg * Math.PI) / 180;
        return ellipse(cx + 0.32 * m * Math.cos(a), cy + 0.12 * m + 0.32 * m * Math.sin(a), 0.07 * m, 0.07 * m, 0);
      });
    default: {
      const pts: Pt[] = [];
      for (let i = 0; i <= 40; i++) {
        const u = i / 40;
        const a = u * 2.2 * 2 * Math.PI;
        const rr = (0.05 + 0.35 * u) * m;
        pts.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]);
      }
      return [smooth(pts, false)];
    }
  }
}

function frame(shape: number, w: number, h: number, m: number, salt: number): string[] {
  const [x0, y0, x1, y1] = [0.02 * w, 0.02 * h, 0.98 * w, 0.98 * h];
  if (shape === 0) {
    const j = (k: number) => (hash(salt, 40 + k) - 0.5) * 0.02 * m;
    return [`${line([x0 + j(0), y0 + j(1)], [x1 + j(2), y0 + j(3)], [x1 + j(4), y1 + j(5)], [x0 + j(6), y1 + j(7)])} Z`];
  }
  if (shape === 1) {
    const a = 0.2 * m;
    return [
      line([x0, y0 + a], [x0, y0], [x0 + a, y0]),
      line([x1 - a, y0], [x1, y0], [x1, y0 + a]),
      line([x1, y1 - a], [x1, y1], [x1 - a, y1]),
      line([x0 + a, y1], [x0, y1], [x0, y1 - a]),
    ];
  }
  return [roundRect(x0, y0, x1, y1, 0.08 * m)];
}

/** Stroke paths for one ornament in a w x h box. `hand` 0 = clean geometry,
 * 1 = the most hand-drawn wobble a style may ask for. */
export function ornamentPaths(role: OrnamentRole, shape: number, w: number, h: number, salt: number, hand: number): string[] {
  const W = Math.max(1, w);
  const H = Math.max(1, h);
  const m = Math.min(W, H);
  const k = ((Math.floor(shape) % ORNAMENT_SHAPES[role]) + ORNAMENT_SHAPES[role]) % ORNAMENT_SHAPES[role];
  const paths =
    role === "pointer" ? pointer(k, W, H, m, hash(salt, 9) < 0.5)
    : role === "ring" ? ring(k, W, H, m, salt)
    : role === "underline" ? underline(k, W, H, salt)
    : role === "accent" ? accent(k, W, H, m)
    : frame(k, W, H, m, salt);
  const amp = Math.max(0, Math.min(1, hand)) * 0.03 * m;
  return amp > 0 ? paths.map((d, i) => wobblePath(d, amp, salt * 31 + i)) : paths;
}

/** The same path, redrawn as if by hand: resampled per subpath and pushed
 * along its normal by a smooth seeded wave of at most `amp` px. The wave's
 * length is in pixels (a pen wobbles over distance, not per stroke) and short
 * strokes wobble less, so an arrowhead stays an arrowhead. Closed subpaths
 * stay closed (whole-number wave counts). */
export function wobblePath(d: string, amp: number, salt: number, n = 48): string {
  const A = Math.max(0, amp);
  const subs = getSubpaths(d);
  const lens = subs.map((s) => getLength(s));
  const total = lens.reduce((a, b) => a + b, 0) || 1;
  return subs
    .map((sub, si) => {
      const len = lens[si];
      if (!(len > 0)) return "";
      const count = Math.max(6, Math.round((n * len) / total));
      const first = getPointAtLength(sub, 0);
      const last = getPointAtLength(sub, len);
      const closed = /z\s*$/i.test(sub.trim()) || Math.hypot(first.x - last.x, first.y - last.y) < 0.5;
      const long = Math.max(8, 40 * A * (0.8 + 0.4 * hash(salt, si * 7 + 1)));
      const short = Math.max(4, 22 * A * (0.8 + 0.4 * hash(salt, si * 7 + 2)));
      const c1 = closed ? Math.max(1, Math.round(len / long)) : len / long;
      const c2 = closed ? Math.max(2, Math.round(len / short)) : len / short;
      const a = A * Math.min(1, len / Math.max(1e-6, 40 * A));
      const [p1, p2] = [hash(salt, si * 7 + 3), hash(salt, si * 7 + 4)];
      const pts: Pt[] = [];
      for (let i = 0; i <= count; i++) {
        const u = i / count;
        const at = Math.min(len, u * len);
        const p = getPointAtLength(sub, at);
        const t = getTangentAtLength(sub, at);
        const off = a * (0.7 * Math.sin(2 * Math.PI * (c1 * u + p1)) + 0.3 * Math.sin(2 * Math.PI * (c2 * u + p2)));
        pts.push([p.x - t.y * off, p.y + t.x * off]);
      }
      return smooth(pts, closed);
    })
    .filter(Boolean)
    .join(" ");
}
