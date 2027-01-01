// styles/dither/kit.tsx — primitives of the Dither style: time on twos, the
// Bayer threshold (masks and fills), dithered shaded primitives drawn at a
// quarter of the frame's resolution, pixel type and inverted blocks.
//
// TEXT SAFETY (AI_CONTEXT Pain Point 6): every string goes through the
// engine's whole-word fitter and each returned line is ONE nowrap block, so
// a word can never split. Masks and inversions never change layout; a key
// word is a span inside its line's nowrap block.
import React, { useLayoutEffect, useRef } from "react";
import { useCurrentFrame } from "remotion";
import { face, faceCss, type Face } from "../../engine/fonts";
import { clamp } from "../../engine/rng";
import { COLUMN_W, SAFE } from "../../engine/safe";
import { fitLines, fitOneLine, textWidth, type Fit } from "../../engine/text";
import type { DitherLook, Light } from "./look";

// ---------------------------------------------------------------------------
// Motion language (look.ts header)
// ---------------------------------------------------------------------------
/** Base unit, frames. */
export const U = 8;
/** Stagger, frames. */
export const STAG = 2;
/** One dither pixel, in frame px (a quarter of the resolution). */
export const CELL = 4;
/** Outline width, px (one dither pixel). */
export const BORDER_PX = CELL;

/** A frame on twos. */
export const two = (f: number) => Math.floor(f / 2) * 2;
/** 0 -> 1, linear, on twos, between at and at + dur. */
export const stepP = (f: number, at: number, dur: number) => (dur <= 0 ? (f >= at ? 1 : 0) : clamp((two(f) - at) / dur));

// ---------------------------------------------------------------------------
// Bayer thresholds
// ---------------------------------------------------------------------------
const B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const B2 = [0, 2, 3, 1];
/** Bayer ranks (0..n*n-1), row-major. */
export const bayerRanks = (n: 4 | 8): number[] => {
  if (n === 4) return B4;
  const out: number[] = [];
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) out.push(4 * B4[(y % 4) * 4 + (x % 4)] + B2[Math.floor(y / 4) * 2 + Math.floor(x / 4)]);
  return out;
};
const RANKS = { 4: bayerRanks(4), 8: bayerRanks(8) };
/** Threshold in (0, 1) of cell (x, y). */
export const thresholdAt = (n: 4 | 8, x: number, y: number) => (RANKS[n][(y % n) * n + (x % n)] + 0.5) / (n * n);

const tileCache = new Map<string, string>();
/** An SVG tile (n x n cells) with the cells whose rank is below q filled
 * (or, inverted, the rest), as a CSS url(). */
function tileUrl(n: 4 | 8, q: number, invert: boolean, fill: string): string {
  const key = `${n}|${q}|${invert ? 1 : 0}|${fill}`;
  let url = tileCache.get(key);
  if (!url) {
    const S = n * CELL;
    const rects: string[] = [];
    RANKS[n].forEach((r, i) => {
      if (r < q !== invert) rects.push(`<rect x='${(i % n) * CELL}' y='${Math.floor(i / n) * CELL}' width='${CELL}' height='${CELL}'/>`);
    });
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${S}' height='${S}' shape-rendering='crispEdges'><g fill='${fill}'>${rects.join("")}</g></svg>`;
    url = `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
    if (tileCache.size > 2000) tileCache.clear();
    tileCache.set(key, url);
  }
  return url;
}

/** A mask showing `level` (0..1) of an element's pixels, in Bayer order;
 * inverted, the complement (so an outgoing and an incoming layer with the
 * same level tile the frame exactly). */
export function ditherMask(level: number, n: 4 | 8, invert = false): React.CSSProperties {
  const N = n * n;
  const q = Math.round(clamp(level) * N);
  const shown = invert ? N - q : q;
  if (shown >= N) return {};
  if (shown <= 0) return { visibility: "hidden" };
  const url = tileUrl(n, q, invert, "#000");
  const size = `${n * CELL}px ${n * CELL}px`;
  return { maskImage: url, WebkitMaskImage: url, maskSize: size, WebkitMaskSize: size, maskRepeat: "repeat", WebkitMaskRepeat: "repeat" } as React.CSSProperties;
}

/** A dithered tone: `level` (0..1) of the cells in ink, as a background. */
export function ditherFill(level: number, n: 4 | 8, ink: string): React.CSSProperties {
  const N = n * n;
  const q = Math.round(clamp(level) * N);
  if (q <= 0) return {};
  if (q >= N) return { background: ink };
  return { backgroundImage: tileUrl(n, q, false, ink), backgroundSize: `${n * CELL}px ${n * CELL}px`, backgroundRepeat: "repeat" };
}

// ---------------------------------------------------------------------------
// Kit
// ---------------------------------------------------------------------------
export interface Kit {
  look: DitherLook;
  ink: string;
  paper: string;
  n: 4 | 8;
  display: Face;
  label: Face;
  kick: Face;
  /** Scene-local frame. */
  f: number;
}

export const kitOf = (look: DitherLook, f = 0): Kit => ({
  look,
  ink: look.ink,
  paper: look.paper.bg,
  n: look.bayer,
  display: face(look.pairing.display),
  label: face(look.pairing.label),
  kick: face(look.pairing.kicker),
  f,
});

export const useKit = (look: DitherLook): Kit => kitOf(look, useCurrentFrame());

/** Content column bounds, px. */
export const COL = {
  x: SAFE.side,
  w: COLUMN_W,
  top: Math.round(SAFE.H * SAFE.top),
  bottom: Math.round(SAFE.H * (1 - SAFE.bottom)),
  get h() {
    return this.bottom - this.top;
  },
} as const;

/** The content column: a left-aligned flex column inside the safe area. */
export const Column: React.FC<{ align?: "left" | "center"; gap?: number; children?: React.ReactNode; style?: React.CSSProperties }> = ({ align = "left", gap = 30, children, style }) => (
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
      justifyContent: "center",
      gap,
      ...style,
    }}
  >
    {children}
  </div>
);

/** An element dithering in: its pixels switch on in Bayer order over `dur`. */
export const DitherIn: React.FC<{ k: Kit; at: number; dur?: number; style?: React.CSSProperties; children?: React.ReactNode }> = ({ k, at, dur = U, style, children }) => (
  <div style={{ ...style, ...ditherMask(stepP(k.f, at, dur), k.n) }}>{children}</div>
);

/** The mask style of an element dithering in (for elements that are not
 * wrapped). */
export const ditherIn = (k: Kit, at: number, dur = U): React.CSSProperties => ditherMask(stepP(k.f, at, dur), k.n);

// ---------------------------------------------------------------------------
// Type
// ---------------------------------------------------------------------------
export type Role = "display" | "copy" | "kicker" | "num";

export interface RoleSpec {
  face: Face;
  track: number;
  lh: number;
  upper: boolean;
  tabular: boolean;
  /** Sizes snap down to a multiple of this. */
  snap: number;
  /** Times the base size asked for. */
  grow?: number;
}

const NUMERIC = /[\d%#@]/;

/** A role's type. `text` is what it will set: a pairing with a number face
 * gives it every text that holds a number. */
export const roleOf = (k: Kit, role: Role, text = ""): RoleSpec => {
  const p = k.look.pairing;
  if (p.num && role !== "copy" && (role === "num" || NUMERIC.test(text))) {
    const { face: key, grow, upper } = p.num;
    if (role === "num") return { face: face(key), track: 0, lh: 1, upper: false, tabular: true, snap: p.snap, grow };
    // Cased like the pairing's own words, on the same line height.
    const words = roleOf(k, role);
    return { ...words, face: face(key), upper: upper || words.upper, lh: words.lh / grow, grow };
  }
  if (role === "display") return { face: k.display, track: 0, lh: p.lh, upper: false, tabular: false, snap: p.snap, grow: p.grow };
  if (role === "num") return { face: k.display, track: 0, lh: 1, upper: false, tabular: true, snap: p.snap, grow: p.grow };
  if (role === "kicker") return { face: k.kick, track: 0.04, lh: 1.3, upper: true, tabular: false, snap: 2 };
  return { face: k.label, track: 0, lh: 1.32, upper: false, tabular: false, snap: 1 };
};

const snapDown = (size: number, snap: number) => (snap > 1 ? Math.max(snap, Math.floor(size / snap) * snap) : size);

export interface FitOpts {
  maxW: number;
  base: number;
  min?: number;
  maxLines: number;
  /** The texts this one sits among: one number anywhere, one face for all. */
  group?: string[];
}

export interface Fitted extends Fit {
  spec: RoleSpec;
  widths: number[];
  width: number;
  height: number;
}

const fitCache = new Map<string, Fit>();

/** Fit `text` in a role with the engine's whole-word fitter, lines balanced;
 * the size then snaps DOWN to the role's pixel grid (the lines still fit). */
export function fitRole(k: Kit, role: Role, text: string, o: FitOpts): Fitted {
  const spec = roleOf(k, role, o.group?.join(" ") ?? text);
  const str = spec.upper ? text.toUpperCase() : text;
  const key = `${spec.face.key}|${spec.track}|${spec.tabular ? 1 : 0}|${o.maxW}|${o.base}|${o.min ?? ""}|${o.maxLines}|${str}`;
  let fit = fitCache.get(key);
  if (!fit) {
    fit = fitLines(str, spec.face.m, { maxW: o.maxW, base: Math.round(o.base * (spec.grow ?? 1)), min: o.min, maxLines: o.maxLines, trackingEm: spec.track, tabular: spec.tabular, balance: true });
    if (fitCache.size > 4000) fitCache.clear();
    fitCache.set(key, fit);
  }
  const size = snapDown(fit.size, spec.snap);
  const widths = fit.lines.map((ln) => textWidth(ln, spec.face.m, size, spec.track, spec.tabular));
  return { ...fit, size, spec, widths, width: Math.max(0, ...widths), height: fit.lines.length * size * spec.lh };
}

/** Several texts in one face at one size: the largest that suits them all. */
export function fitSame(k: Kit, role: Role, texts: string[], o: FitOpts): Fitted[] {
  const all = texts.map((t) => fitRole(k, role, t, { ...o, group: texts }));
  const size = Math.min(...all.map((x) => x.size));
  return texts.map((t, i) => fitRole(k, role, t, { ...o, group: texts, base: size / (all[i].spec.grow ?? 1), min: size }));
}

/** fitRole under a height budget: the base steps down until the block fits. */
export function fitBlock(k: Kit, role: Role, text: string, o: FitOpts, maxH?: number): Fitted {
  let fit = fitRole(k, role, text, o);
  if (maxH === undefined) return fit;
  const floor = o.min ?? 1;
  let base = Math.min(o.base, fit.size / (fit.spec.grow ?? 1));
  for (let i = 0; i < 10 && fit.height > maxH && base > floor; i++) {
    base = Math.max(floor, Math.floor(base * Math.min(0.94, maxH / fit.height)));
    fit = fitRole(k, role, text, { ...o, base });
  }
  return fit;
}

/** One-line fit in a role, snapped. */
export function fitOne(k: Kit, role: Role, text: string, maxW: number, base: number): { size: number; text: string; width: number; spec: RoleSpec } {
  const spec = roleOf(k, role, text);
  const str = (spec.upper ? text.toUpperCase() : text).trim().split(/\s+/).filter(Boolean).join(" ");
  const size = snapDown(fitOneLine(str, spec.face.m, { maxW, base: base * (spec.grow ?? 1), trackingEm: spec.track, tabular: spec.tabular }), spec.snap);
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

/** Inverted-block CSS: paper type on solid ink, the block padded by a
 * spread (no layout change). */
export const inverted = (k: Kit, pad: number): React.CSSProperties => ({ background: k.ink, color: k.paper, boxShadow: `0 0 0 ${pad}px ${k.ink}` });

export interface LinesProps {
  k: Kit;
  fit: Fitted;
  color: string;
  at: number;
  stag?: number;
  /** Index (among all words) of a key word set inverted. */
  keyWord?: number;
  /** The key word inverts from this frame (default: as its line arrives). */
  keyAt?: number;
  style?: React.CSSProperties;
}

/** Fitted lines dithering in one after another. */
export const Lines: React.FC<LinesProps> = ({ k, fit, color, at, stag = STAG, keyWord = -1, keyAt, style }) => {
  let seen = 0;
  const css = typeCss(fit.spec, fit.size);
  const pad = Math.max(4, Math.round(fit.size * 0.1));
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
            <div key={li} style={{ ...css, color, ...ditherIn(k, t) }}>
              {line}
            </div>
          );
        }
        const before = words.slice(0, hit).join(" ");
        const after = words.slice(hit + 1).join(" ");
        const on = k.f >= (keyAt ?? t + U);
        return (
          <div key={li} style={{ ...css, color, ...ditherIn(k, t) }}>
            {before ? `${before} ` : ""}
            <span style={{ display: "inline-block", marginLeft: before ? undefined : pad, marginRight: after ? undefined : pad, ...(on ? inverted(k, pad) : null) }}>{words[hit]}</span>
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

/** A small label in the kicker face, a solid square before it. */
export const Kicker: React.FC<{ k: Kit; text: string; at: number; maxW?: number; size?: number; color?: string; invert?: boolean; style?: React.CSSProperties }> = ({ k, text, at, maxW = COL.w, size = 32, color, invert, style }) => {
  if (!text) return null;
  const one = fitOne(k, "kicker", text, maxW - 50, size);
  const sq = Math.max(CELL * 3, Math.round(one.size * 0.5 / CELL) * CELL);
  if (invert) {
    const pad = 10;
    return (
      <div style={{ display: "flex", ...ditherIn(k, at), ...style }}>
        <div style={{ ...typeCss(one.spec, one.size), ...inverted(k, 0), padding: `${pad}px ${pad + 6}px` }}>{one.text}</div>
      </div>
    );
  }
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 16, ...ditherIn(k, at), ...style }}>
      <div style={{ width: sq, height: sq, background: color ?? k.ink, flexShrink: 0 }} />
      <div style={{ ...typeCss(one.spec, one.size), color: color ?? k.ink }}>{one.text}</div>
    </div>
  );
};

/** A bitmap shape on the dither grid: one string per row, "X" = filled.
 * Shapes only (an arrow, a quote mark) — never text. */
export const PixelShape: React.FC<{ rows: readonly string[]; cell: number; color: string; style?: React.CSSProperties }> = ({ rows, cell, color, style }) => {
  const cells: React.ReactNode[] = [];
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) if (row[x] === "X") cells.push(<rect key={`${x}-${y}`} x={x * cell} y={y * cell} width={cell} height={cell} fill={color} />);
  });
  return (
    <svg width={rows[0].length * cell} height={rows.length * cell} shapeRendering="crispEdges" style={{ display: "block", flexShrink: 0, ...style }}>
      {cells}
    </svg>
  );
};

/** A right-pointing arrow. */
export const ARROW = ["....X....", "....XX...", "XXXXXXX..", "XXXXXXXX.", "XXXXXXX..", "....XX...", "....X...."] as const;
/** A quote mark. */
export const QUOTE = ["XX.XX", "XX.XX", ".X..X", "X..X."] as const;

/** The arrow on the dither grid. */
export const PixelArrow: React.FC<{ cell: number; color: string; style?: React.CSSProperties }> = (props) => <PixelShape rows={ARROW} {...props} />;

// ---------------------------------------------------------------------------
// Dithered shaded primitives, drawn at a quarter resolution
// ---------------------------------------------------------------------------
export type PrimKind = "sphere" | "column" | "bar" | "ramp";

const LIGHTS: Record<Light, [number, number, number]> = {
  left: [-0.55, -0.55, 0.63],
  right: [0.55, -0.55, 0.63],
  top: [0, -0.78, 0.62],
};

const rgbOf = (hex: string): [number, number, number] => {
  const h = hex.replace("#", "");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
};

/** Brightness in [0, 1] at a pixel of a primitive, or -1 outside it.
 * (u, v) is the pixel centre in canvas cells; w, h the canvas in cells. */
function shadeAt(kind: PrimKind, u: number, v: number, w: number, h: number, grow: number, L: [number, number, number]): number {
  const lamb = (nx: number, ny: number, nz: number) => 0.1 + 0.9 * Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]);
  if (kind === "sphere") {
    const r = Math.min(w, h) / 2;
    const dx = (u - w / 2) / r;
    const dy = (v - h / 2) / r;
    const d2 = dx * dx + dy * dy;
    if (d2 > 1) return -1;
    return lamb(dx, dy, Math.sqrt(1 - d2));
  }
  if (kind === "column") {
    // A standing cylinder: body from the top (h - grown height) to the
    // bottom, an elliptical cap on top, a curved bottom edge.
    const ry = w * 0.2;
    const body = Math.max(0, (h - 2 * ry) * grow);
    const yTop = h - ry - body;
    const nx = (u - w / 2) / (w / 2);
    if (Math.abs(nx) > 1) return -1;
    const arc = ry * Math.sqrt(Math.max(0, 1 - nx * nx));
    const capD = ((v - yTop) / ry) ** 2 + nx * nx;
    if (capD <= 1) return 0.94;
    if (v >= yTop && v <= h - ry + arc) return lamb(nx, 0, Math.sqrt(1 - nx * nx));
    return -1;
  }
  if (kind === "bar") {
    // A cylinder lying along x, grown from the left, a cap at its right end.
    const rx = h * 0.2;
    const len = Math.max(0, (w - 2 * rx) * grow);
    const xEnd = rx + len;
    const ny = (v - h / 2) / (h / 2);
    if (Math.abs(ny) > 1) return -1;
    const arc = rx * Math.sqrt(Math.max(0, 1 - ny * ny));
    const capD = ((u - xEnd) / rx) ** 2 + ny * ny;
    if (capD <= 1) return 0.94;
    if (u >= rx - arc && u <= xEnd) return lamb(0, ny, Math.sqrt(1 - ny * ny));
    return -1;
  }
  // ramp: dark at the left, light at the right, over the grown width.
  const gw = w * grow;
  if (u > gw) return -1;
  return clamp(u / Math.max(1, w));
}

export interface DitheredProps {
  k: Kit;
  kind: PrimKind;
  /** Frame px. */
  W: number;
  H: number;
  /** 0..1: a column's height, a bar's or a ramp's length. */
  grow?: number;
  /** 0..1: darkens the whole primitive (the leader is darker). */
  dark?: number;
  /** 0..1: lightens it (the rest are lighter). */
  light?: number;
  style?: React.CSSProperties;
}

/** A shaded primitive, dithered to the two inks at a quarter resolution
 * and scaled up with hard pixels. */
export const Dithered: React.FC<DitheredProps> = ({ k, kind, W, H, grow = 1, dark = 0, light = 0, style }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const w = Math.max(1, Math.ceil(W / CELL));
  const h = Math.max(1, Math.ceil(H / CELL));
  const g = Math.round(clamp(grow) * 400) / 400;
  useLayoutEffect(() => {
    const cv = ref.current;
    const ctx = cv?.getContext("2d");
    if (!cv || !ctx) return;
    const img = ctx.createImageData(w, h);
    const ink = rgbOf(k.ink);
    const paper = rgbOf(k.paper);
    const L = LIGHTS[k.look.light];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const b = shadeAt(kind, x + 0.5, y + 0.5, w, h, g, L);
        if (b < 0) continue;
        const t = b * (1 - dark);
        const lit = t + (1 - t) * light > thresholdAt(k.n, x, y);
        const c = lit ? paper : ink;
        const o = (y * w + x) * 4;
        img.data[o] = c[0];
        img.data[o + 1] = c[1];
        img.data[o + 2] = c[2];
        img.data[o + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }, [w, h, g, dark, light, kind, k.ink, k.paper, k.n, k.look.light]);
  return <canvas ref={ref} width={w} height={h} style={{ display: "block", width: w * CELL, height: h * CELL, imageRendering: "pixelated", flexShrink: 0, ...style }} />;
};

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

export { clamp };
