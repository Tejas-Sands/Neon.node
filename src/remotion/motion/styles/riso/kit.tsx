// styles/riso/kit.tsx — primitives of the Riso style: timing on twos, the
// print wipe, registration, ink plates (flat shapes printed with multiply),
// key strips, fitted type with its ghost, the grain tiles, and the few shapes
// the scenes draw (arrow, quote mark).
//
// TEXT SAFETY (AI_CONTEXT Pain Point 6): every string goes through the
// engine's whole-word fitter and each returned line is ONE nowrap block, so
// a word can never split. A print wipe clips a whole line or block; it never
// changes layout.
import React from "react";
import { Easing, useCurrentFrame } from "remotion";
import { face, faceCss, type Face } from "../../engine/fonts";
import { clamp, hash } from "../../engine/rng";
import { COLUMN_W, SAFE } from "../../engine/safe";
import { fitLines, fitOneLine, textWidth, type Fit } from "../../engine/text";
import type { RisoLook } from "./look";

// ---------------------------------------------------------------------------
// Motion language (look.ts header)
// ---------------------------------------------------------------------------
/** Base unit, frames. */
export const U = 12;
/** Stagger, frames. */
export const STAG = 4;
/** The curve: cubic-bezier(0.4, 0, 0.2, 1). */
export const CURVE = Easing.bezier(0.4, 0, 0.2, 1);

/** The frame on twos: a pose holds for two frames, counted from `at`. */
export const twos = (f: number, at = 0) => at + Math.floor((f - at) / 2) * 2;

/** Progress of a move from `at` over `dur` frames, on twos, eased. */
export function printP(f: number, at: number, dur = U): number {
  if (f <= at) return 0;
  const t = twos(f, at) - at;
  return t >= dur ? 1 : CURVE(t / dur);
}

/** The frame a print from `at` is complete. */
export const printDone = (at: number, dur = U) => at + dur;

/** A print: hidden before `at`, then revealed in the paper's feed direction
 * (top to bottom) over `dur`, on twos. */
export function wipeCss(f: number, at: number, dur = U): React.CSSProperties {
  if (f < at) return { visibility: "hidden" };
  const p = printP(f, at, dur);
  if (p >= 1) return {};
  // The first pose already shows a sliver: a print never starts blank.
  const shown = Math.max(0.08, p);
  return { clipPath: `inset(0 0 ${((1 - shown) * 100).toFixed(2)}% 0)` };
}

// ---------------------------------------------------------------------------
// Kit
// ---------------------------------------------------------------------------
export interface Kit {
  look: RisoLook;
  key: string;
  paper: string;
  a: string;
  b: string;
  screen: string;
  display: Face;
  num: Face;
  copy: Face;
  strong: Face;
  /** Scene-local frame. */
  f: number;
}

export const kitOf = (look: RisoLook, f = 0): Kit => ({
  look,
  key: look.key.hex,
  paper: look.stock.bg,
  a: look.a.hex,
  b: look.b.hex,
  screen: look.screen,
  display: face(look.pairing.display),
  num: face(look.pairing.num),
  copy: face(look.pairing.copy),
  strong: face(look.pairing.strong),
  f,
});

export const useKit = (look: RisoLook): Kit => kitOf(look, useCurrentFrame());

/** The sheet's content area, px. */
export const COL = {
  x: SAFE.side,
  w: COLUMN_W,
  top: Math.round(SAFE.H * SAFE.top),
  bottom: Math.round(SAFE.H * (1 - SAFE.bottom)),
  get h() {
    return this.bottom - this.top;
  },
} as const;

export const W = SAFE.W;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const disc = (cx: number, cy: number, r: number): Rect => ({ x: cx - r, y: cy - r, w: r * 2, h: r * 2 });

/** Distance from a point to a rectangle (0 inside it). */
const distTo = (x: number, y: number, r: Rect) => Math.hypot(Math.max(r.x - x, 0, x - (r.x + r.w)), Math.max(r.y - y, 0, y - (r.y + r.h)));

/** The largest radius a disc centred at (cx, cy) can take without coming
 * within `margin` of any of `avoid`. */
export const roomAround = (cx: number, cy: number, avoid: Rect[], margin = 22) => Math.min(...avoid.map((r) => distTo(cx, cy, r) - margin), 1e9);

/** A disc of ink B, placed by a fixed rule where no type is: the first of
 * the candidate centres (tried in an order rotated by `salt`) whose free
 * radius reaches `min`, capped at `max` and kept inside the band
 * [top, bottom]. Null when nothing fits. */
export function freeDisc(cands: [number, number][], avoid: Rect[], salt: number, min = 80, max = 230, top: number = COL.top - 30, bottom: number = COL.bottom + 20): Rect | null {
  const n = cands.length;
  const s = Math.floor(salt * n) % n;
  for (let i = 0; i < n; i++) {
    const [cx, cy] = cands[(s + i) % n];
    const r = Math.min(max, roomAround(cx, cy, avoid), cy - top, bottom - cy);
    if (r >= min) return disc(cx, cy, Math.floor(r));
  }
  return null;
}

// ---------------------------------------------------------------------------
// Registration
// ---------------------------------------------------------------------------
export type Plate = "a" | "b";

/** A bright plate's offset from register: it prints at three times its
 * resting offset and settles over two units; then it drifts by a pixel,
 * on twos. Whole pixels. The key plate is always in register. */
export function regOf(k: Kit, plate: Plate, salt: number, at: number): { x: number; y: number } {
  const ang = hash(k.look.kindSalt + (plate === "a" ? 41 : 43), salt) * Math.PI * 2;
  const settle = 1 + 2 * (1 - printP(k.f, at, U * 2));
  const ph = hash(k.look.kindSalt + 47, salt) * Math.PI * 2 + (plate === "a" ? 0 : 2.1);
  const drift = Math.sin((twos(k.f) / 96) * Math.PI * 2 + ph);
  return {
    x: Math.round(Math.cos(ang) * k.look.reg * settle + drift),
    y: Math.round(Math.sin(ang) * k.look.reg * settle + drift * 0.6),
  };
}

// ---------------------------------------------------------------------------
// Plates
// ---------------------------------------------------------------------------
export type InkName = Plate | "key" | "screen";

export const inkOf = (k: Kit, ink: InkName) => (ink === "a" ? k.a : ink === "b" ? k.b : ink === "screen" ? k.screen : k.key);

/** A flat shape of one ink, printed with multiply at `at` (stage px). A
 * bright plate prints off register. `round`: a CSS border-radius. */
export const Shape: React.FC<{ k: Kit; ink: InkName; r: Rect; at: number; dur?: number; salt?: number; round?: string; style?: React.CSSProperties; children?: React.ReactNode }> = ({ k, ink, r, at, dur = U, salt = 0, round, style, children }) => {
  const off = ink === "a" || ink === "b" ? regOf(k, ink, salt, at) : { x: 0, y: 0 };
  return (
    <div
      style={{
        position: "absolute",
        left: r.x + off.x,
        top: r.y + off.y,
        width: r.w,
        height: r.h,
        background: inkOf(k, ink),
        borderRadius: round,
        // A screen is a flat light tint the copy reads on: printed flat so it
        // stays the colour the contrast check measures.
        mixBlendMode: ink === "screen" ? undefined : "multiply",
        ...wipeCss(k.f, at, dur),
        ...style,
      }}
    >
      {children}
    </div>
  );
};

/** Absolute placement, stage px. */
export const At: React.FC<{ x?: number; y: number; w?: number; h?: number; children?: React.ReactNode; style?: React.CSSProperties }> = ({ x, y, w, h, children, style }) => (
  <div style={{ position: "absolute", left: x, top: y, width: w, height: h, ...style }}>{children}</div>
);

// ---------------------------------------------------------------------------
// Grain (static tiles, built once)
// ---------------------------------------------------------------------------
const svgUri = (svg: string) => `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
const noiseTile = (size: number, freq: string, octaves: number, seed: number, matrix: string) =>
  svgUri(
    `<svg xmlns='http://www.w3.org/2000/svg' width='${size}' height='${size}'><filter id='n' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='${freq}' numOctaves='${octaves}' seed='${seed}' stitchTiles='stitch'/><feColorMatrix values='${matrix}'/></filter><rect width='${size}' height='${size}' filter='url(#n)'/></svg>`,
  );

/** The paper's tooth: fine dark speckle. */
const TOOTH = noiseTile(320, ".9", 2, 5, "0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1.5 0 0 0 -.72");
/** Ink dropout: sparse light speckle (invisible on the paper, seen in ink). */
const SPECK = noiseTile(300, ".8", 2, 23, "0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 3.2 0 0 -1.78");
/** Uneven inking: a slow light mottle. */
const MOTTLE = noiseTile(600, ".012", 3, 9, "0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 1.2 0 0 -.6");

/** The grain over a sheet: static; each sheet's tiles sit at their own
 * offset so no two sheets share it. */
export const Grain: React.FC<{ look: RisoLook; salt: number }> = ({ look, salt }) => {
  const ox = Math.floor(hash(look.kindSalt + 61, salt) * 300);
  const oy = Math.floor(hash(look.kindSalt + 67, salt) * 300);
  return (
    <>
      <div style={{ position: "absolute", inset: 0, backgroundImage: MOTTLE, backgroundPosition: `${ox}px ${oy}px`, opacity: 0.35 * look.grain, pointerEvents: "none" }} />
      <div style={{ position: "absolute", inset: 0, backgroundImage: SPECK, backgroundPosition: `${oy}px ${ox}px`, opacity: 0.7 * look.grain, pointerEvents: "none" }} />
      <div style={{ position: "absolute", inset: 0, backgroundImage: TOOTH, backgroundPosition: `${ox}px ${oy}px`, mixBlendMode: "multiply", opacity: 0.3 * look.grain, pointerEvents: "none" }} />
    </>
  );
};

// ---------------------------------------------------------------------------
// Type
// ---------------------------------------------------------------------------
export type Role = "display" | "num" | "copy" | "strong";

export interface RoleSpec {
  face: Face;
  track: number;
  lh: number;
  upper: boolean;
  tabular: boolean;
}

export const roleOf = (k: Kit, role: Role): RoleSpec => {
  const p = k.look.pairing;
  if (role === "display") return { face: k.display, track: p.track, lh: p.lh, upper: true, tabular: false };
  if (role === "num") return { face: k.num, track: 0, lh: 1.05, upper: true, tabular: true };
  if (role === "strong") return { face: k.strong, track: 0.06, lh: 1.2, upper: true, tabular: false };
  return { face: k.copy, track: 0, lh: 1.26, upper: false, tabular: false };
};

export interface FitOpts {
  maxW: number;
  base: number;
  min?: number;
  maxLines: number;
}

export interface Fitted extends Fit {
  spec: RoleSpec;
  widths: number[];
  width: number;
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
    fit = fitLines(str, spec.face.m, { maxW: o.maxW, base: o.base, min: o.min, maxLines: o.maxLines, trackingEm: spec.track, tabular: spec.tabular, balance: true });
    if (fitCache.size > 4000) fitCache.clear();
    fitCache.set(key, fit);
  }
  const widths = fit.lines.map((ln) => textWidth(ln, spec.face.m, fit!.size, spec.track, spec.tabular));
  return { ...fit, spec, widths, width: Math.max(0, ...widths), height: fit.lines.length * fit.size * spec.lh };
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
  letterSpacing: spec.track ? `${spec.track}em` : undefined,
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

export interface LinesProps {
  k: Kit;
  fit: Fitted;
  align?: "left" | "center";
  /** Lines print from this frame, one after another; omit to show them
   * with their sheet. */
  at?: number;
  stag?: number;
  /** A ghost copy of the lines in ink B, off register (display type). */
  ghost?: boolean;
  salt?: number;
  /** Index (among all words) of a key word printed over a block of ink B. */
  keyWord?: number;
  keyAt?: number;
  style?: React.CSSProperties;
}

/** Fitted lines in the key ink, printed with multiply. */
export const Lines: React.FC<LinesProps> = ({ k, fit, align = "left", at, stag = STAG, ghost = false, salt = 0, keyWord = -1, keyAt, style }) => {
  const css = typeCss(fit.spec, fit.size);
  const col: React.CSSProperties = { display: "flex", flexDirection: "column", alignItems: align === "center" ? "center" : "flex-start" };
  // The ghost is for big display type only: small type stays clean.
  ghost = ghost && fit.size >= 72;
  const ghostAt = (at ?? -U) + STAG;
  const off = ghost ? regOf(k, "b", salt + 5, ghostAt) : { x: 0, y: 0 };
  const lines = (isGhost: boolean) => {
    let seen = 0;
    return fit.lines.map((line, li) => {
      const words = line.split(" ");
      const first = seen;
      seen += words.length;
      const t = at === undefined ? undefined : at + li * stag + (isGhost ? STAG : 0);
      const w = t === undefined ? {} : wipeCss(k.f, t, U);
      const hit = !isGhost && keyWord >= first && keyWord < seen ? keyWord - first : -1;
      if (hit < 0) {
        return (
          <div key={li} style={{ ...css, ...w }}>
            {line}
          </div>
        );
      }
      const before = words.slice(0, hit).join(" ");
      const after = words.slice(hit + 1).join(" ");
      const padX = Math.round(fit.size * 0.12);
      return (
        <div key={li} style={{ ...css, ...w }}>
          {before ? `${before} ` : ""}
          <span style={{ position: "relative", display: "inline-block" }}>
            <span style={{ position: "absolute", left: -padX, right: -padX, top: fit.size * 0.08, bottom: fit.size * 0.04, background: k.b, mixBlendMode: "multiply", ...(keyAt === undefined ? {} : wipeCss(k.f, keyAt, U)) }} />
            <span style={{ position: "relative" }}>{words[hit]}</span>
          </span>
          {after ? ` ${after}` : ""}
        </div>
      );
    });
  };
  return (
    <div style={{ position: "relative", ...style }}>
      {ghost && (
        <div aria-hidden style={{ position: "absolute", inset: 0, ...col, color: k.b, mixBlendMode: "multiply", transform: `translate(${off.x}px, ${off.y}px)` }}>
          {lines(true)}
        </div>
      )}
      <div style={{ position: "relative", ...col, color: k.key, mixBlendMode: "multiply" }}>{lines(false)}</div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Strips: key ink with the paper knocked out (labels, the count, letters)
// ---------------------------------------------------------------------------
/** Label strip text size, px. */
export const STRIP = 30;
export const stripPad = (size: number) => ({ x: Math.round(size * 0.5), y: Math.round(size * 0.3) });
/** A strip's height for one line at `size`, px. */
export const stripH = (size = STRIP) => Math.round(size * 1.2) + stripPad(size).y * 2;

/** A strip of key ink with its words knocked out to the paper, and a ghost
 * of it in ink A off register. Opaque (the words read on anything). */
export const Strip: React.FC<{ k: Kit; text: string; at: number; maxW: number; size?: number; role?: Role; salt?: number; style?: React.CSSProperties }> = ({ k, text, at, maxW, size = STRIP, role = "strong", salt = 0, style }) => {
  if (!text) return null;
  const pad = stripPad(size);
  const one = fitOne(k, role, text, maxW - pad.x * 2, size);
  const off = regOf(k, "a", salt + 9, at + STAG);
  return (
    <div style={{ position: "relative", width: "fit-content", ...style }}>
      <div style={{ position: "absolute", inset: 0, background: k.a, mixBlendMode: "multiply", transform: `translate(${off.x}px, ${off.y}px)`, ...wipeCss(k.f, at + STAG, U) }} />
      <div style={{ position: "relative", ...typeCss(one.spec, one.size), lineHeight: `${Math.round(size * 1.2)}px`, color: k.paper, background: k.key, padding: `${pad.y}px ${pad.x}px`, ...wipeCss(k.f, at, U) }}>{one.text}</div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Shapes (never words)
// ---------------------------------------------------------------------------
/** A fat right-pointing arrow in one ink. */
export const Arrow: React.FC<{ size: number; color: string; style?: React.CSSProperties }> = ({ size, color, style }) => (
  <svg width={size} height={size * 0.72} viewBox="0 0 100 72" style={{ display: "block", flexShrink: 0, overflow: "visible", mixBlendMode: "multiply", ...style }}>
    <path d="M2 24 H56 V2 L98 36 L56 70 V48 H2 Z" fill={color} />
  </svg>
);

/** A fat quote mark in one ink. */
export const Quote: React.FC<{ size: number; color: string; style?: React.CSSProperties }> = ({ size, color, style }) => (
  <svg width={size} height={size * 0.8} viewBox="0 0 100 80" style={{ display: "block", flexShrink: 0, overflow: "visible", mixBlendMode: "multiply", ...style }}>
    <path d="M4 42 Q4 6 42 2 V20 Q24 24 24 40 H44 V78 H4 Z M54 42 Q54 6 92 2 V20 Q74 24 74 40 H94 V78 H54 Z" fill={color} />
  </svg>
);

// ---------------------------------------------------------------------------
// Numbers
// ---------------------------------------------------------------------------
export interface NumShape {
  value: number;
  decimals: number;
  grouped: boolean;
}

export function numShape(s: string): NumShape | null {
  const m = s.match(/^\d[\d,]*(\.\d+)?$/);
  if (!m) return null;
  const value = parseFloat(s.replace(/,/g, ""));
  if (!Number.isFinite(value)) return null;
  return { value, decimals: m[1] ? m[1].length - 1 : 0, grouped: s.includes(",") };
}

const group = (int: string) => int.replace(/\B(?=(\d{3})+(?!\d))/g, ",");

export function formatLike(v: number, shape: { decimals: number; grouped: boolean }): string {
  const [int, dec] = Math.abs(v).toFixed(shape.decimals).split(".");
  return `${v < 0 ? "-" : ""}${shape.grouped ? group(int) : int}${dec ? `.${dec}` : ""}`;
}

export function formatValue(v: number): string {
  const s = String(Math.abs(v));
  if (/e/i.test(s)) return String(v);
  const [int, dec] = s.split(".");
  return `${v < 0 ? "-" : ""}${group(int)}${dec ? `.${dec}` : ""}`;
}

export const decimalsOf = (v: number) => {
  const s = String(Math.abs(v));
  if (/e/i.test(s)) return 0;
  return s.includes(".") ? s.length - s.indexOf(".") - 1 : 0;
};

export { clamp, hash };
