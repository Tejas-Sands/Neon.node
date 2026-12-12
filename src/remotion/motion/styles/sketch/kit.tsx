// styles/sketch/kit.tsx — primitives of the Sketch style: time on twos,
// fitted type, text that is written on, drawn marks that boil (underline,
// ring, box, arrow, tick, strike), the highlighter and the sticky note.
//
// TEXT SAFETY (AI_CONTEXT Pain Point 6): every string goes through the
// engine's whole-word fitter and each returned line is ONE nowrap block, so
// a word can never split. Writing-on is a clip over a whole line; nothing
// wraps by CSS and no word is cut into spans.
import React from "react";
import { Easing, interpolate, useCurrentFrame } from "remotion";
import { mix, parseColor, rgba, toHex } from "../../engine/color";
import { face, faceCss, type Face } from "../../engine/fonts";
import { clamp, hash } from "../../engine/rng";
import { COLUMN_W, SAFE } from "../../engine/safe";
import { fitLines, fitOneLine, textWidth, type Fit } from "../../engine/text";
import { HI_ALPHA, type Align, type SketchLook } from "./look";

// ---------------------------------------------------------------------------
// Motion language (look.ts header)
// ---------------------------------------------------------------------------
/** Base unit, frames. */
export const U = 12;
/** Stagger, frames. */
export const STAG = 4;
const CLAMP = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
/** Drawn strokes and every move. */
export const DRAW = Easing.bezier(0.4, 0, 0.6, 1);

/** The frame on twos: values only change on even frames. */
export const two = (f: number) => Math.floor(f / 2) * 2;
/** 0 -> 1 on the drawing curve between at and at + dur, on twos. */
export const drawn = (f: number, at: number, dur = U) => (dur <= 0 ? (f >= at ? 1 : 0) : interpolate(two(f), [at, at + dur], [0, 1], { ...CLAMP, easing: DRAW }));
/** 0 -> 1 linear on twos (for counts). */
export const lin = (f: number, at: number, dur: number) => (dur <= 0 ? (f >= at ? 1 : 0) : clamp((two(f) - at) / dur));

export interface Kit {
  look: SketchLook;
  ink: string;
  soft: string;
  accent: string;
  paper: string;
  display: Face;
  label: Face;
  /** Scene-local frame. */
  f: number;
}

export const kitOf = (look: SketchLook, f = 0): Kit => ({
  look,
  ink: look.ink.ink,
  soft: look.ink.soft,
  accent: look.accent,
  paper: look.ground.paper,
  display: face(look.pairing.display),
  label: face(look.pairing.label),
  f,
});

export const useKit = (look: SketchLook): Kit => kitOf(look, useCurrentFrame());

/** Content column bounds, px. */
export const COL = {
  x: SAFE.side,
  w: COLUMN_W,
  top: Math.round(SAFE.H * SAFE.top),
  bottom: Math.round(SAFE.H * (1 - SAFE.bottom)),
  get h() {
    return this.bottom - this.top;
  },
  get cy() {
    return (this.top + this.bottom) / 2;
  },
} as const;

/** The content column: a flex column inside the safe area. */
export const Column: React.FC<{
  align?: Align;
  justify?: "center" | "flex-start" | "flex-end";
  gap?: number;
  children?: React.ReactNode;
  style?: React.CSSProperties;
}> = ({ align = "center", justify = "center", gap = 30, children, style }) => (
  <div
    style={{
      position: "absolute",
      left: COL.x,
      width: COL.w,
      top: COL.top,
      height: COL.h,
      display: "flex",
      flexDirection: "column",
      alignItems: align === "center" ? "center" : "flex-start",
      justifyContent: justify,
      gap,
      ...style,
    }}
  >
    {children}
  </div>
);

export const sideOf = (a: Align) => (a === "center" ? "center" : "flex-start");

// ---------------------------------------------------------------------------
// Type
// ---------------------------------------------------------------------------
/** display: the marker hand. copy: the legible hand. kicker: copy in
 * capitals. num: display numbers (tabular). */
export type Role = "display" | "copy" | "kicker" | "num";

export interface RoleSpec {
  face: Face;
  track: number;
  lh: number;
  upper: boolean;
  tabular: boolean;
}

export const roleOf = (k: Kit, role: Role): RoleSpec => {
  const p = k.look.pairing;
  if (role === "display") return { face: k.display, track: p.track, lh: p.lh, upper: false, tabular: false };
  if (role === "num") return { face: k.display, track: p.track, lh: 1, upper: false, tabular: true };
  if (role === "kicker") return { face: k.label, track: 0.06, lh: 1.2, upper: true, tabular: false };
  return { face: k.label, track: 0, lh: p.copyLh, upper: false, tabular: false };
};

export interface FitOpts {
  maxW: number;
  base: number;
  min?: number;
  maxLines: number;
}

export interface Fitted extends Fit {
  spec: RoleSpec;
  /** Width of each line, px. */
  widths: number[];
  /** Widest line, px. */
  width: number;
  /** Block height, px. */
  height: number;
}

const fitCache = new Map<string, Fit>();

/** Fit `text` in a role with the engine's whole-word fitter, lines balanced. */
export function fitRole(k: Kit, role: Role, text: string, o: FitOpts): Fitted {
  const spec = roleOf(k, role);
  const str = spec.upper ? text.toUpperCase() : text;
  const key = `${spec.face.key}|${spec.track}|${spec.tabular ? 1 : 0}|${o.maxW}|${o.base}|${o.min ?? ""}|${o.maxLines}|${str}`;
  let fit = fitCache.get(key);
  if (!fit) {
    fit = fitLines(str, spec.face.m, {
      maxW: o.maxW,
      base: o.base,
      min: o.min,
      maxLines: o.maxLines,
      trackingEm: spec.track,
      tabular: spec.tabular,
      balance: true,
    });
    if (fitCache.size > 4000) fitCache.clear();
    fitCache.set(key, fit);
  }
  const size = fit.size;
  const widths = fit.lines.map((ln) => textWidth(ln, spec.face.m, size, spec.track, spec.tabular));
  return { ...fit, spec, widths, width: Math.max(0, ...widths), height: fit.lines.length * size * spec.lh };
}

/** fitRole under a height budget: the base steps down until the block fits. */
export function fitBlock(k: Kit, role: Role, text: string, o: FitOpts, maxH?: number): Fitted {
  let fit = fitRole(k, role, text, o);
  if (maxH === undefined) return fit;
  const floor = o.min ?? 1;
  let base = Math.min(o.base, fit.size);
  for (let i = 0; i < 10 && fit.height > maxH && base > floor; i++) {
    base = Math.max(floor, Math.floor(base * Math.min(0.94, maxH / fit.height)));
    fit = fitRole(k, role, text, { ...o, base });
  }
  return fit;
}

/** One-line fit in a role. */
export function fitOne(k: Kit, role: Role, text: string, maxW: number, base: number): { size: number; text: string; width: number; spec: RoleSpec } {
  const spec = roleOf(k, role);
  const str = (spec.upper ? text.toUpperCase() : text).trim().split(/\s+/).filter(Boolean).join(" ");
  const size = fitOneLine(str, spec.face.m, { maxW, base, trackingEm: spec.track, tabular: spec.tabular });
  return { size, text: str, width: textWidth(str, spec.face.m, size, spec.track, spec.tabular), spec };
}

/** CSS of a role at a size. */
export const typeCss = (spec: RoleSpec, size: number): React.CSSProperties => ({
  ...faceCss(spec.face),
  fontSize: size,
  lineHeight: `${(size * spec.lh).toFixed(1)}px`,
  letterSpacing: `${spec.track}em`,
  fontVariantNumeric: spec.tabular ? "tabular-nums" : undefined,
  whiteSpace: "nowrap",
});

/** The key word of a statement, by a fixed rule (never by meaning): the
 * first token holding a digit, else the longest word (first on a tie). */
export function keyWordIndex(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return -1;
  const num = words.findIndex((w) => /\d/.test(w));
  if (num >= 0) return num;
  let best = 0;
  let bestLen = 0;
  words.forEach((w, i) => {
    const len = w.replace(/[^\p{L}\p{N}]/gu, "").length;
    if (len > bestLen) {
      best = i;
      bestLen = len;
    }
  });
  return best;
}

// ---------------------------------------------------------------------------
// Writing: lines are written on, left to right, one after another
// ---------------------------------------------------------------------------
/** Writing speed, px per frame, and the bounds of one line's duration. */
const PEN_SPEED = 72;
const LINE_MIN = 6;
const LINE_MAX = 16;

/** Start frame and duration of each line written from `at`, squeezed so
 * the whole block is done within `budget` frames when one is given. */
export function writeTimes(widths: number[], at: number, budget?: number): { start: number; dur: number }[] {
  let durs = widths.map((w) => clamp(Math.round(w / PEN_SPEED), LINE_MIN, LINE_MAX));
  const total = durs.reduce((a, b) => a + b, 0);
  if (budget !== undefined && total > budget) {
    const k = budget / total;
    durs = durs.map((d) => Math.max(2, Math.floor(d * k)));
  }
  const out: { start: number; dur: number }[] = [];
  let t = at;
  for (const d of durs) {
    out.push({ start: t, dur: d });
    t += d;
  }
  return out;
}

/** Frame a written block is finished. */
export const writeEnd = (times: { start: number; dur: number }[], at: number) => (times.length ? times[times.length - 1].start + times[times.length - 1].dur : at);

/** The clip that reveals a line as it is written (none once written). */
export function writeClip(f: number, start: number, dur: number, width: number): React.CSSProperties {
  const p = lin(f, start, dur);
  if (p >= 1) return {};
  if (p <= 0) return { visibility: "hidden" };
  const right = Math.max(0, width * (1 - p));
  return { clipPath: `inset(-40% ${right.toFixed(1)}px -45% -12%)` };
}

export interface WrittenProps {
  k: Kit;
  lines: string[];
  widths: number[];
  spec: RoleSpec;
  size: number;
  color: string;
  at: number;
  /** Squeeze the writing into this many frames. */
  budget?: number;
  align?: Align;
  /** Index (among all words) of a word set in the key colour. */
  keyWord?: number;
  keyColor?: string;
  /** Highlighter behind the key word (drawn after its line is written). */
  keyHi?: boolean;
  style?: React.CSSProperties;
}

/** Fitted lines written on one after another. The key word may take the
 * accent, or a highlighter swipe behind it (then it stays in ink). */
export const Written: React.FC<WrittenProps> = ({ k, lines, widths, spec, size, color, at, budget, align = "left", keyWord = -1, keyColor, keyHi, style }) => {
  const times = writeTimes(widths, at, budget);
  let seen = 0;
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: align === "center" ? "center" : "flex-start", ...style }}>
      {lines.map((line, li) => {
        const { start, dur } = times[li];
        const words = line.split(" ");
        const first = seen;
        seen += words.length;
        const hit = keyWord >= first && keyWord < seen ? keyWord - first : -1;
        const css = typeCss(spec, size);
        const clip = writeClip(k.f, start, dur, widths[li]);
        if (hit < 0) {
          return (
            <div key={li} style={{ ...css, color, ...clip }}>
              {line}
            </div>
          );
        }
        const before = words.slice(0, hit).join(" ");
        const after = words.slice(hit + 1).join(" ");
        const pre = before ? `${before} ` : "";
        const x0 = pre ? textWidth(pre, spec.face.m, size, spec.track, spec.tabular) : 0;
        const kw = textWidth(words[hit], spec.face.m, size, spec.track, spec.tabular);
        return (
          <div key={li} style={{ position: "relative" }}>
            {keyHi && <Highlight k={k} x={x0 - size * 0.08} y={size * spec.lh * 0.5} w={kw + size * 0.16} h={size * 0.62} at={start + dur} dur={8} salt={li * 13 + 5} />}
            <div style={{ ...css, color, position: "relative", ...clip }}>
              {pre}
              <span style={{ color: keyHi ? color : keyColor ?? color }}>{words[hit]}</span>
              {after ? ` ${after}` : ""}
            </div>
          </div>
        );
      })}
    </div>
  );
};

/** Fit and write a block in one go. Returns null for an empty slot. */
export const Write: React.FC<
  Omit<WrittenProps, "lines" | "widths" | "spec" | "size"> & {
    role?: Role;
    text: string;
    maxW: number;
    base: number;
    min?: number;
    maxLines: number;
    maxH?: number;
  }
> = ({ role = "display", text, maxW, base, min, maxLines, maxH, ...rest }) => {
  if (!text) return null;
  const fit = fitBlock(rest.k, role, text, { maxW, base, min, maxLines }, maxH);
  return <Written {...rest} lines={fit.lines} widths={fit.widths} spec={fit.spec} size={fit.size} />;
};

/** A small kicker in capitals in the accent, a short stroke under it. */
export const Kicker: React.FC<{
  k: Kit;
  text: string;
  at: number;
  maxW?: number;
  size?: number;
  color?: string;
  style?: React.CSSProperties;
}> = ({ k, text, at, maxW = COL.w, size = 36, color, style }) => {
  if (!text) return null;
  const one = fitOne(k, "kicker", text, maxW, size);
  const [t] = writeTimes([one.width], at);
  const lw = Math.min(one.width, 150);
  return (
    <div style={{ position: "relative", paddingBottom: 16, ...style }}>
      <div style={{ ...typeCss(one.spec, one.size), color: color ?? k.accent, marginRight: `-${one.spec.track}em`, ...writeClip(k.f, t.start, t.dur, one.width) }}>{one.text}</div>
      <Mark k={k} w={lw + 8} h={14} strokes={[lineStroke(4, 8, lw + 4, 6, 2, 31)]} color={color ?? k.accent} width={k.look.stroke * 0.55} at={t.start + t.dur} dur={6} salt={at * 7 + 3} style={{ position: "absolute", left: 0, bottom: 0 }} />
    </div>
  );
};

// ---------------------------------------------------------------------------
// Drawn marks. A stroke is a list of points; it is drawn as a smooth curve
// through them. Each point carries a fixed wobble (the hand) and the boil
// (re-seeded every 2 frames). Strokes of a mark are drawn one after another.
// ---------------------------------------------------------------------------
export type P = [number, number];

/** A smooth path through points (Catmull-Rom as cubic Béziers). */
export function smoothPath(pts: P[]): string {
  if (pts.length < 2) return "";
  if (pts.length === 2) return `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)} L ${pts[1][0].toFixed(1)} ${pts[1][1].toFixed(1)}`;
  let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const c1: P = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: P = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C ${c1[0].toFixed(1)} ${c1[1].toFixed(1)}, ${c2[0].toFixed(1)} ${c2[1].toFixed(1)}, ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d;
}

/** Fixed per-point wobble of the hand, px. */
const wob = (salt: number, j: number, amp: number): P => [(hash(salt, j * 2) - 0.5) * 2 * amp, (hash(salt, j * 2 + 1) - 0.5) * 2 * amp];

/** A straight-ish stroke from (x0,y0) to (x1,y1) with a bow and a wobble. */
export function lineStroke(x0: number, y0: number, x1: number, y1: number, bow: number, salt: number, n = 6): P[] {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.max(1, Math.hypot(dx, dy));
  const nx = -dy / len;
  const ny = dx / len;
  const pts: P[] = [];
  for (let j = 0; j <= n; j++) {
    const t = j / n;
    const b = Math.sin(Math.PI * t) * bow;
    const w = j === 0 || j === n ? [0, 0] : wob(salt, j, Math.min(2.2, len * 0.006));
    pts.push([x0 + dx * t + nx * b + w[0], y0 + dy * t + ny * b + w[1]]);
  }
  return pts;
}

/** A hand-drawn loop round an ellipse: a little more than one turn, the
 * radius drifting so the overlap does not close on itself. */
export function ringStroke(cx: number, cy: number, rx: number, ry: number, salt: number, turns = 1.12, n = 28): P[] {
  const a0 = -Math.PI * (0.62 + hash(salt, 1) * 0.3);
  const pts: P[] = [];
  for (let j = 0; j <= n; j++) {
    const t = j / n;
    const a = a0 + t * turns * Math.PI * 2;
    const drift = 1 + (t - 0.5) * 0.08;
    const w = wob(salt, j, 1.6);
    pts.push([cx + Math.cos(a) * rx * drift + w[0], cy + Math.sin(a) * ry * drift + w[1]]);
  }
  return pts;
}

/** A box as four strokes that overshoot their corners. */
export function boxStrokes(x: number, y: number, w: number, h: number, salt: number, over = 10): P[][] {
  const o = over;
  const j = (i: number) => (hash(salt, 40 + i) - 0.5) * 6;
  return [
    lineStroke(x - o, y + j(0), x + w + o * 0.5, y + j(1), 2, salt + 1),
    lineStroke(x + w + j(2), y - o * 0.6, x + w + j(3), y + h + o, -2, salt + 2),
    lineStroke(x + w + o, y + h + j(4), x - o * 0.6, y + h + j(5), 2.5, salt + 3),
    lineStroke(x + j(6), y + h + o * 0.4, x + j(7), y - o, -1.5, salt + 4),
  ];
}

/** An arrow: a bent shaft and two strokes for the head. */
export function arrowStrokes(x0: number, y0: number, x1: number, y1: number, bend: number, salt: number, head = 26): P[][] {
  const shaft = lineStroke(x0, y0, x1, y1, bend, salt, 8);
  const a = shaft[shaft.length - 2];
  const ang = Math.atan2(y1 - a[1], x1 - a[0]);
  const h = (s: number): P[] => [
    [x1 + Math.cos(ang + Math.PI - s) * head, y1 + Math.sin(ang + Math.PI - s) * head],
    [x1, y1],
  ];
  return [shaft, h(0.5), h(-0.5)];
}

/** A tick in a box of size s (top-left at x, y). */
export const tickStroke = (x: number, y: number, s: number, salt: number): P[] => {
  const w = wob(salt, 9, 1.4);
  return [
    [x + s * 0.12, y + s * 0.55],
    [x + s * 0.4 + w[0], y + s * 0.84 + w[1]],
    [x + s * 0.92, y + s * 0.12],
  ];
};

export interface MarkProps {
  k: Kit;
  w: number;
  h: number;
  strokes: P[][];
  color: string;
  /** Stroke width, px. */
  width: number;
  at: number;
  dur?: number;
  salt: number;
  /** Boil amplitude multiplier (1 = the look's). */
  boil?: number;
  opacity?: number;
  style?: React.CSSProperties;
}

/** A drawn mark: its strokes are drawn on one after another and boil. */
export const Mark: React.FC<MarkProps> = ({ k, w, h, strokes, color, width, at, dur = U, salt, boil = 1, opacity = 1, style }) => {
  const p = drawn(k.f, at, dur);
  if (p <= 0) return null;
  const step = Math.floor(k.f / 2);
  const amp = k.look.boil * boil;
  const n = strokes.length;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ overflow: "visible", ...style }}>
      {strokes.map((pts, i) => {
        const q = clamp(p * n - i);
        if (q <= 0) return null;
        const jit = pts.map((pt, j): P => [pt[0] + (hash(salt + step * 131 + i * 17, j * 2) - 0.5) * 2 * amp, pt[1] + (hash(salt + step * 131 + i * 17, j * 2 + 1) - 0.5) * 2 * amp]);
        return (
          <path
            key={i}
            d={smoothPath(jit)}
            pathLength={1}
            fill="none"
            stroke={color}
            strokeWidth={width}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={q >= 1 ? undefined : `${q.toFixed(4)} 1`}
            opacity={opacity}
          />
        );
      })}
    </svg>
  );
};

// ---------------------------------------------------------------------------
// The highlighter: a translucent chisel swipe, drawn left to right
// ---------------------------------------------------------------------------
/** The highlighter's ink as laid on this stock (multiply, painted flat). */
export const hiInk = (k: Kit) => {
  const p = parseColor(k.paper);
  const h = parseColor(k.look.hi);
  return toHex([(p[0] * h[0]) / 255, (p[1] * h[1]) / 255, (p[2] * h[2]) / 255, 1]);
};

export const Highlight: React.FC<{
  k: Kit;
  /** Left, vertical centre, width and height of the swipe, px. */
  x: number;
  y: number;
  w: number;
  h: number;
  at: number;
  dur?: number;
  salt: number;
}> = ({ k, x, y, w, h, at, dur = 8, salt }) => {
  const p = drawn(k.f, at, dur);
  if (p <= 0) return null;
  const tilt = (hash(salt, 3) - 0.5) * 5;
  const y0 = y + tilt;
  const y1 = y - tilt;
  const xe = x + w * p;
  const ye = y0 + (y1 - y0) * p;
  const hh = h / 2;
  // A chisel tip: the ends are slanted, the edges slightly uneven.
  const d = `M ${x} ${y0 - hh + 3} L ${xe + 6} ${ye - hh} L ${xe - 4} ${ye + hh} L ${x - 8} ${y0 + hh - 2} Z`;
  return (
    <svg width={1} height={1} style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
      <path d={d} fill={hiInk(k)} opacity={HI_ALPHA} />
    </svg>
  );
};

// ---------------------------------------------------------------------------
// The sticky note
// ---------------------------------------------------------------------------
/** A sticky note put down on the page: it drops in on twos and settles at
 * its tilt; a glue band along the top. */
export const Note: React.FC<{
  k: Kit;
  at: number;
  w: number;
  tilt: number;
  pad?: string;
  color?: string;
  children?: React.ReactNode;
  style?: React.CSSProperties;
}> = ({ k, at, w, tilt, pad = "46px 50px 50px", color, children, style }) => {
  const p = drawn(k.f, at, 8);
  if (p <= 0) return null;
  const bg = color ?? k.look.note;
  return (
    <div
      style={{
        position: "relative",
        width: w,
        boxSizing: "border-box",
        padding: pad,
        background: bg,
        boxShadow: `0 ${(4 + 10 * (1 - p)).toFixed(1)}px ${(10 + 16 * (1 - p)).toFixed(1)}px ${rgba("#000000", 0.13)}, 0 1px 2px ${rgba("#000000", 0.12)}`,
        transform: `translate3d(0, ${((1 - p) * -36).toFixed(1)}px, 0) rotate(${(tilt + (1 - p) * 4 * Math.sign(tilt || 1)).toFixed(2)}deg) scale(${(1 + 0.05 * (1 - p)).toFixed(3)})`,
        ...style,
      }}
    >
      <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: 34, background: mix(bg, k.ink, 0.05) }} />
      <div style={{ position: "relative" }}>{children}</div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Numbers
// ---------------------------------------------------------------------------
export interface NumShape {
  value: number;
  decimals: number;
  grouped: boolean;
}

/** Shape of a script number string such as "9,000,000" or "2.5". */
export function numShape(s: string): NumShape | null {
  const m = s.match(/^\d[\d,]*(\.\d+)?$/);
  if (!m) return null;
  const value = parseFloat(s.replace(/,/g, ""));
  if (!Number.isFinite(value)) return null;
  return { value, decimals: m[1] ? m[1].length - 1 : 0, grouped: s.includes(",") };
}

const group = (int: string) => int.replace(/\B(?=(\d{3})+(?!\d))/g, ",");

/** A value on its way to a script number, in the number's own shape. */
export function formatLike(v: number, shape: { decimals: number; grouped: boolean }): string {
  const [int, dec] = Math.abs(v).toFixed(shape.decimals).split(".");
  return `${v < 0 ? "-" : ""}${shape.grouped ? group(int) : int}${dec ? `.${dec}` : ""}`;
}

/** A chart value exactly as the script gave it, digits grouped. */
export function formatValue(v: number): string {
  const s = String(Math.abs(v));
  if (/e/i.test(s)) return String(v);
  const [int, dec] = s.split(".");
  return `${v < 0 ? "-" : ""}${group(int)}${dec ? `.${dec}` : ""}`;
}

/** Decimals of a chart value as written. */
export const decimalsOf = (v: number) => {
  const s = String(Math.abs(v));
  if (/e/i.test(s)) return 0;
  return s.includes(".") ? s.length - s.indexOf(".") - 1 : 0;
};

export { clamp };
