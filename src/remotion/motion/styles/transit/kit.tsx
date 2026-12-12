// styles/transit/kit.tsx — primitives of the Transit style: the two curves
// (travel and arrival), the gutter the route line runs down, fitted type,
// lines that arrive, stations, line badges, wayfinding arrow tiles and sign
// panels.
//
// TEXT SAFETY (AI_CONTEXT Pain Point 6): every string goes through the
// engine's whole-word fitter and each returned line is ONE nowrap block, so
// a word can never split. A key word is a span inside its line's nowrap
// block (the line never re-wraps).
import React from "react";
import { Easing, interpolate, useCurrentFrame } from "remotion";
import { face, faceCss, type Face } from "../../engine/fonts";
import { clamp } from "../../engine/rng";
import { SAFE } from "../../engine/safe";
import { fitLines, fitOneLine, textWidth, type Fit } from "../../engine/text";
import type { TransitLook } from "./look";

// ---------------------------------------------------------------------------
// Motion language (look.ts header)
// ---------------------------------------------------------------------------
/** Base unit, frames. */
export const U = 12;
/** Stagger, frames. */
export const STAG = 3;
const CLAMP = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
/** The camera and the train between stations. */
export const TRAVEL = Easing.bezier(0.65, 0, 0.35, 1);
/** Everything arriving. */
export const ARRIVE = Easing.bezier(0.22, 1, 0.36, 1);

/** 0 -> 1 on the arrival curve between at and at + dur. */
export const arrive = (f: number, at: number, dur = U) => (dur <= 0 ? (f >= at ? 1 : 0) : interpolate(f, [at, at + dur], [0, 1], { ...CLAMP, easing: ARRIVE }));
/** 0 -> 1 on the travel curve between at and at + dur. */
export const travel = (f: number, at: number, dur = U) => (dur <= 0 ? (f >= at ? 1 : 0) : interpolate(f, [at, at + dur], [0, 1], { ...CLAMP, easing: TRAVEL }));

export interface Kit {
  look: TransitLook;
  ink: string;
  soft: string;
  /** The route colour (it reads as text on the ground). */
  accent: string;
  /** Text on the route colour. */
  on: string;
  bg: string;
  display: Face;
  label: Face;
  /** Scene-local frame. */
  f: number;
}

export const kitOf = (look: TransitLook, f = 0): Kit => ({
  look,
  ink: look.ground.ink,
  soft: look.ground.soft,
  accent: look.route.line,
  on: look.route.on,
  bg: look.ground.bg,
  display: face(look.pairing.display),
  label: face(look.pairing.label),
  f,
});

export const useKit = (look: TransitLook): Kit => kitOf(look, useCurrentFrame());

// ---------------------------------------------------------------------------
// Layout: the route line runs down the left gutter of every scene at LINE_X;
// content sits in the column to its right.
// ---------------------------------------------------------------------------
/** Centre of the route line, px from the frame's left edge. */
export const LINE_X = 70;

/** Content column bounds, px. */
export const COL = {
  x: 136,
  w: SAFE.W - 136 - SAFE.side,
  top: Math.round(SAFE.H * SAFE.top),
  bottom: Math.round(SAFE.H * (1 - SAFE.bottom)),
  get h() {
    return this.bottom - this.top;
  },
} as const;

/** Offset from a column-left element to the line's centre, px. */
export const TO_LINE = LINE_X - COL.x;

/** The content column: a left-aligned flex column right of the line. */
export const Column: React.FC<{
  justify?: "center" | "flex-start" | "flex-end";
  gap?: number;
  children?: React.ReactNode;
  style?: React.CSSProperties;
}> = ({ justify = "center", gap = 30, children, style }) => (
  <div
    style={{
      position: "absolute",
      left: COL.x,
      width: COL.w,
      top: COL.top,
      height: COL.h,
      display: "flex",
      flexDirection: "column",
      alignItems: "flex-start",
      justifyContent: justify,
      gap,
      ...style,
    }}
  >
    {children}
  </div>
);

// ---------------------------------------------------------------------------
// Type
// ---------------------------------------------------------------------------
/** display: the signage face. copy: the legible face. kicker: copy in
 * capitals, tracked. num: display numbers (tabular). */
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
  if (role === "num") return { face: k.display, track: 0, lh: 1, upper: false, tabular: true };
  if (role === "kicker") return { face: k.label, track: 0.08, lh: 1.2, upper: true, tabular: false };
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
// Arrival: a block slides in from the line (left) and settles.
// ---------------------------------------------------------------------------
/** Style of an element arriving: from `dx` px left (or `dy` below), opaque
 * within the first half of the arrival. */
export function arriving(f: number, at: number, dur = U, dx = -36, dy = 0): React.CSSProperties {
  const p = arrive(f, at, dur);
  if (p >= 1) return {};
  return { opacity: clamp(p * 2.2), transform: `translate3d(${(dx * (1 - p)).toFixed(1)}px, ${(dy * (1 - p)).toFixed(1)}px, 0)` };
}

export const Arrive: React.FC<{ f: number; at: number; dur?: number; dx?: number; dy?: number; style?: React.CSSProperties; children?: React.ReactNode }> = ({ f, at, dur, dx, dy, style, children }) => (
  <div style={{ ...style, ...arriving(f, at, dur, dx, dy) }}>{children}</div>
);

export type KeyMode = "color" | "pill";

export interface LinesProps {
  k: Kit;
  fit: Fitted;
  color: string;
  at: number;
  /** Frames between lines. */
  stag?: number;
  /** Index (among all words) of the key word. */
  keyWord?: number;
  /** The key word in the route colour, or on a route-colour pill. */
  keyMode?: KeyMode;
  style?: React.CSSProperties;
}

/** Fitted lines arriving one after another. */
export const Lines: React.FC<LinesProps> = ({ k, fit, color, at, stag = STAG, keyWord = -1, keyMode = "color", style }) => {
  let seen = 0;
  const css = typeCss(fit.spec, fit.size);
  const pad = Math.round(fit.size * 0.12);
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", ...style }}>
      {fit.lines.map((line, li) => {
        const words = line.split(" ");
        const first = seen;
        seen += words.length;
        const hit = keyWord >= first && keyWord < seen ? keyWord - first : -1;
        const t = at + li * stag;
        if (hit < 0) {
          return (
            <div key={li} style={{ ...css, color, ...arriving(k.f, t) }}>
              {line}
            </div>
          );
        }
        const before = words.slice(0, hit).join(" ");
        const after = words.slice(hit + 1).join(" ");
        const pill = keyMode === "pill";
        const lit = arrive(k.f, t + U, 6);
        return (
          <div key={li} style={{ ...css, color, ...arriving(k.f, t) }}>
            {before ? `${before} ` : ""}
            <span
              style={
                pill
                  ? {
                      color: lit > 0.5 ? k.on : color,
                      background: lit > 0 ? k.accent : undefined,
                      boxShadow: lit > 0 ? `0 0 0 ${Math.round(pad * lit)}px ${k.accent}` : undefined,
                      borderRadius: pad,
                      // A leading pill keeps its spread clear of the station.
                      marginLeft: before ? undefined : pad,
                    }
                  : { color: k.accent }
              }
            >
              {words[hit]}
            </span>
            {after ? ` ${after}` : ""}
          </div>
        );
      })}
    </div>
  );
};

/** Fit and set a block in one go. Returns null for an empty slot. */
export const Block: React.FC<
  Omit<LinesProps, "fit"> & {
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
  return <Lines {...rest} fit={fit} />;
};

/** A small kicker in tracked capitals in the route colour. */
export const Kicker: React.FC<{
  k: Kit;
  text: string;
  at: number;
  maxW?: number;
  size?: number;
  color?: string;
  style?: React.CSSProperties;
}> = ({ k, text, at, maxW = COL.w, size = 38, color, style }) => {
  if (!text) return null;
  const one = fitOne(k, "kicker", text, maxW, size);
  return <div style={{ ...typeCss(one.spec, one.size), color: color ?? k.accent, marginRight: `-${one.spec.track}em`, ...arriving(k.f, at, U, -24), ...style }}>{one.text}</div>;
};

// ---------------------------------------------------------------------------
// Stations, badges, arrows
// ---------------------------------------------------------------------------
/** A station on the route line. Placed by its parent: an element whose left
 * edge is the column's left (the station is drawn TO_LINE px to its left),
 * at height `y` (the station's centre, px from the parent's top). `major`
 * is an interchange (always a ring, larger). */
export const Stop: React.FC<{ k: Kit; y: number; at: number; major?: boolean; color?: string }> = ({ k, y, at, major, color }) => {
  const s = arrive(k.f, at, 8);
  if (s <= 0) return null;
  const { lineW, station, ground } = k.look;
  const line = color ?? k.accent;
  const kind = major ? "ring" : station;
  const white = ground.dark ? ground.bg : "#ffffff";
  const R = Math.round(lineW * (major ? 1.25 : 0.92));
  const box = R * 2 + lineW * 2;
  const c = box / 2;
  return (
    <svg
      width={box}
      height={box}
      style={{ position: "absolute", left: TO_LINE - c, top: y - c, overflow: "visible", transform: `scale(${s.toFixed(3)})`, transformOrigin: `${c}px ${c}px` }}
    >
      {kind === "ring" && <circle cx={c} cy={c} r={R} fill={white} stroke={k.ink} strokeWidth={Math.max(5, lineW * 0.34)} />}
      {kind === "dot" && <circle cx={c} cy={c} r={R} fill={line} stroke={white} strokeWidth={Math.max(5, lineW * 0.3)} />}
      {kind === "tick" && <rect x={c} y={c - lineW * 0.32} width={lineW * 1.25} height={lineW * 0.64} fill={line} />}
    </svg>
  );
};

/** A line badge: the route colour with text on it (a number, an ordinal, an
 * option letter, the scene index). Grows in from the centre. */
export const Badge: React.FC<{
  k: Kit;
  text: string;
  size: number;
  at: number;
  shape?: "circle" | "square" | "pill";
  fill?: string;
  ink?: string;
  minW?: number;
  style?: React.CSSProperties;
  children?: React.ReactNode;
}> = ({ k, text, size, at, shape, fill, ink, minW = 0, style, children }) => {
  const spec = roleOf(k, "num");
  const tw = textWidth(text, spec.face.m, size, spec.track, true);
  const sh = shape ?? k.look.badge;
  const h = Math.round(size * 1.42);
  const round = sh === "circle" && tw <= h * 0.9;
  const w = Math.max(minW, round ? h : Math.round(tw + size * (sh === "pill" ? 0.9 : 0.7)));
  const radius = sh === "square" ? Math.round(h * 0.16) : h / 2;
  const s = arrive(k.f, at, 10);
  return (
    <div
      style={{
        position: "relative",
        width: w,
        height: h,
        borderRadius: radius,
        background: fill ?? k.accent,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
        transform: s >= 1 ? undefined : `scale(${s.toFixed(3)})`,
        opacity: s > 0 ? 1 : 0,
        ...style,
      }}
    >
      {children ?? <div style={{ ...typeCss(spec, size), color: ink ?? k.on, lineHeight: `${h}px`, paddingTop: Math.round(size * 0.06) }}>{text}</div>}
    </div>
  );
};

export type ArrowDir = "right" | "up-right" | "down" | "down-right";
const ARROW_ROT: Record<ArrowDir, number> = { right: 0, "up-right": -45, down: 90, "down-right": 45 };

/** A wayfinding arrow on a route-colour tile. */
export const ArrowTile: React.FC<{ k: Kit; size: number; dir: ArrowDir; at: number; fill?: string; ink?: string; style?: React.CSSProperties }> = ({ k, size, dir, at, fill, ink, style }) => {
  const s = arrive(k.f, at, 10);
  const a = size * 0.26;
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.16),
        background: fill ?? k.accent,
        flexShrink: 0,
        transform: s >= 1 ? undefined : `scale(${s.toFixed(3)})`,
        opacity: s > 0 ? 1 : 0,
        ...style,
      }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: `rotate(${ARROW_ROT[dir]}deg)` }}>
        <path
          d={`M ${size / 2 - a * 1.25} ${size / 2} L ${size / 2 + a * 1.1} ${size / 2} M ${size / 2 + a * 0.05} ${size / 2 - a} L ${size / 2 + a * 1.15} ${size / 2} L ${size / 2 + a * 0.05} ${size / 2 + a}`}
          fill="none"
          stroke={ink ?? k.on}
          strokeWidth={size * 0.12}
          strokeLinecap="square"
          strokeLinejoin="miter"
        />
      </svg>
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
