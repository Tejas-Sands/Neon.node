// styles/isometric/kit.tsx — primitives of the Isometric style: the toy
// bounce, blocks dropping in, extruded type, iso prisms (towers, cubes) and
// slabs (upright panels extruded along the iso axis).
//
// TEXT SAFETY (AI_CONTEXT Pain Point 6): every string goes through the
// engine's whole-word fitter and each returned line is ONE nowrap block, so
// a word can never split. Extrusion is a text-shadow stack (no layout); a key
// word is a span inside its line's nowrap block.
import React from "react";
import { Easing, interpolate, useCurrentFrame } from "remotion";
import { face, faceCss, type Face } from "../../engine/fonts";
import { clamp } from "../../engine/rng";
import { COLUMN_W, SAFE } from "../../engine/safe";
import { fitLines, fitOneLine, textWidth, type Fit } from "../../engine/text";
import { TOY_INK, shadeOf, type IsoLook } from "./look";

// ---------------------------------------------------------------------------
// Motion language (look.ts header)
// ---------------------------------------------------------------------------
/** Base unit, frames. */
export const U = 10;
/** Stagger, frames. */
export const STAG = 3;
const CLAMP = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
/** The toy bounce (overshoots ~10% and settles). */
export const BOUNCE = Easing.bezier(0.34, 1.56, 0.64, 1);
/** The camera's pan. */
export const PAN = Easing.bezier(0.65, 0, 0.35, 1);

/** 0 -> 1 on the bounce between at and at + dur (overshoots on the way). */
export const bounce = (f: number, at: number, dur = U) => (dur <= 0 ? (f >= at ? 1 : 0) : interpolate(f, [at, at + dur], [0, 1], { ...CLAMP, easing: BOUNCE }));
/** 0 -> 1 linear. */
export const lin = (f: number, at: number, dur: number) => (dur <= 0 ? (f >= at ? 1 : 0) : clamp((f - at) / dur));

/** cos 30 and sin 30: the iso axes. */
export const C30 = Math.cos(Math.PI / 6);
export const S30 = 0.5;

export interface Kit {
  look: IsoLook;
  ink: string;
  soft: string;
  bg: string;
  display: Face;
  label: Face;
  /** Scene-local frame. */
  f: number;
}

export const kitOf = (look: IsoLook, f = 0): Kit => ({
  look,
  ink: look.floor.ink,
  soft: look.floor.soft,
  bg: look.floor.bg,
  display: face(look.pairing.display),
  label: face(look.pairing.label),
  f,
});

export const useKit = (look: IsoLook): Kit => kitOf(look, useCurrentFrame());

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

export type Align = "left" | "center";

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

// ---------------------------------------------------------------------------
// Arrival: blocks drop in from above and land with the toy bounce.
// ---------------------------------------------------------------------------
/** Style of an element dropping in from `h` px above. */
export function dropping(f: number, at: number, dur = U, h = 90): React.CSSProperties {
  if (f >= at + dur) return {};
  const p = bounce(f, at, dur);
  return { opacity: clamp(lin(f, at, dur) * 3), transform: `translate3d(0, ${(-h * (1 - p)).toFixed(1)}px, 0)` };
}

export const Drop: React.FC<{ f: number; at: number; dur?: number; h?: number; style?: React.CSSProperties; children?: React.ReactNode }> = ({ f, at, dur, h, style, children }) => (
  <div style={{ ...style, ...dropping(f, at, dur, h) }}>{children}</div>
);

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
  widths: number[];
  width: number;
  height: number;
}

const fitCache = new Map<string, Fit>();

/** Fit `text` in a role with the engine's whole-word fitter, lines balanced.
 * `pad` px are kept free on the right for an extrusion. */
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

/** Smallest type size that is extruded. */
export const EXTRUDE_MIN = 64;

/** Extrusion depth for a type size (bigger type, deeper). */
export const depthFor = (k: Kit, size: number) => Math.max(3, Math.round(k.look.depth * Math.min(1, size / 150)));

/** A text-shadow stack: the letters extruded along the iso axis. */
export function extrude(depth: number, side: 1 | -1, color: string): string {
  const out: string[] = [];
  for (let i = 1; i <= depth; i++) out.push(`${(side * i * C30 * 0.9).toFixed(2)}px ${(i * S30 * 0.9 + i * 0.35).toFixed(2)}px 0 ${color}`);
  return out.join(", ");
}

export interface LinesProps {
  k: Kit;
  fit: Fitted;
  color: string;
  at: number;
  stag?: number;
  align?: Align;
  /** Extrude the lines in this colour (display type). */
  extrudeColor?: string;
  /** Index (among all words) of a key word set on a toy block. */
  keyWord?: number;
  keyToy?: string;
  style?: React.CSSProperties;
}

/** Fitted lines dropping in one after another. */
export const Lines: React.FC<LinesProps> = ({ k, fit, color, at, stag = STAG, align = "left", extrudeColor, keyWord = -1, keyToy, style }) => {
  let seen = 0;
  const css = typeCss(fit.spec, fit.size);
  // Extrusion only on display sizes: below EXTRUDE_MIN it smudges the letters.
  const shadow = extrudeColor && fit.size >= EXTRUDE_MIN ? extrude(depthFor(k, fit.size), k.look.side, extrudeColor) : undefined;
  const pad = Math.round(fit.size * 0.12);
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: align === "center" ? "center" : "flex-start", ...style }}>
      {fit.lines.map((line, li) => {
        const words = line.split(" ");
        const first = seen;
        seen += words.length;
        const hit = keyWord >= first && keyWord < seen ? keyWord - first : -1;
        const t = at + li * stag;
        if (hit < 0) {
          return (
            <div key={li} style={{ ...css, color, textShadow: shadow, ...dropping(k.f, t) }}>
              {line}
            </div>
          );
        }
        const before = words.slice(0, hit).join(" ");
        const after = words.slice(hit + 1).join(" ");
        const toy = keyToy ?? k.look.toys[0];
        const lit = bounce(k.f, t + U, 8);
        return (
          <div key={li} style={{ ...css, color, textShadow: shadow, ...dropping(k.f, t) }}>
            {before ? `${before} ` : ""}
            <span
              style={{
                display: "inline-block",
                color: TOY_INK,
                textShadow: "none",
                background: toy,
                boxShadow: `0 0 0 ${pad}px ${toy}, ${k.look.side * (pad + 10)}px ${pad + 8}px 0 0 ${shadeOf(toy, "right")}`,
                marginLeft: before ? undefined : pad,
                marginRight: after ? undefined : pad,
                transform: lit < 1 ? `scale(${(0.6 + 0.4 * lit).toFixed(3)})` : undefined,
              }}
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

// ---------------------------------------------------------------------------
// Iso geometry
// ---------------------------------------------------------------------------
type P = [number, number];
const pts = (ps: P[]) => ps.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

/** A prism standing on the floor: footprint w (along iso x) by d (along iso
 * y), height h px, top face in `color`. Drawn so its footprint's centre is
 * at the svg's (cx, cy); the svg is placed with its own bounding box. */
export const Prism: React.FC<{ w: number; d: number; h: number; color: string; style?: React.CSSProperties; children?: React.ReactNode; outline?: string }> = ({ w, d, h, color, style, children, outline }) => {
  const p = (x: number, y: number, z = 0): P => [(x - y) * C30, (x + y) * S30 - z];
  const half = [w / 2, d / 2];
  const A = p(-half[0], half[1]);
  const B = p(half[0], half[1]);
  const Cc = p(half[0], -half[1]);
  const D = p(-half[0], -half[1]);
  const up = (q: P): P => [q[0], q[1] - h];
  const minX = A[0];
  const maxX = Cc[0];
  const minY = D[1] - h;
  const maxY = B[1];
  const W = maxX - minX;
  const H = maxY - minY;
  const sh = (q: P): P => [q[0] - minX, q[1] - minY];
  const stroke = outline ? { stroke: outline, strokeWidth: 2, strokeLinejoin: "round" as const } : {};
  return (
    <div style={{ position: "relative", width: W, height: H, ...style }}>
      <svg width={W} height={H} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
        <polygon points={pts([A, B, up(B), up(A)].map(sh))} fill={shadeOf(color, "left")} {...stroke} />
        <polygon points={pts([B, Cc, up(Cc), up(B)].map(sh))} fill={shadeOf(color, "right")} {...stroke} />
        <polygon points={pts([up(A), up(B), up(Cc), up(D)].map(sh))} fill={color} {...stroke} />
      </svg>
      {children}
    </div>
  );
};

/** Screen size of a prism's bounding box. */
export const prismBox = (w: number, d: number, h: number) => ({ W: (w + d) * C30, H: (w + d) * S30 + h, topY: h, topH: (w + d) * S30 });

/** An upright panel extruded along the iso axis: the face is a W x H
 * rectangle (children sit on it); `depth` px of side show below and to the
 * look's side. `press` (0..1) pushes the face into its depth. */
export const Slab: React.FC<{
  k: Kit;
  W: number;
  H: number;
  depth: number;
  face: string;
  sides: string;
  press?: number;
  radius?: number;
  style?: React.CSSProperties;
  children?: React.ReactNode;
}> = ({ k, W, H, depth, face, sides, press = 0, radius = 0, style, children }) => {
  const side = k.look.side;
  const e = depth * (1 - press);
  const dx = side * e * C30;
  const dy = e * S30 + e * 0.35;
  const ox = side * depth * C30 * press;
  const oy = (depth * S30 + depth * 0.35) * press;
  const sideFace = side > 0 ? [[W, 0], [W + dx, dy], [W + dx, H + dy], [W, H]] : [[0, 0], [dx, dy], [dx, H + dy], [0, H]];
  const bottom = [[0, H], [W, H], [W + dx, H + dy], [dx, H + dy]];
  return (
    <div style={{ position: "relative", width: W, height: H, flexShrink: 0, ...style }}>
      <div style={{ position: "absolute", left: ox, top: oy, width: W, height: H }}>
        <svg width={W} height={H} style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
          <polygon points={pts(sideFace as P[])} fill={shadeOf(sides, "right")} />
          <polygon points={pts(bottom as P[])} fill={shadeOf(sides, "left")} />
        </svg>
        <div style={{ position: "absolute", inset: 0, background: face, borderRadius: radius, overflow: "hidden" }}>{children}</div>
      </div>
    </div>
  );
};

/** A small kicker in tracked capitals, a little cube before it. */
export const Kicker: React.FC<{ k: Kit; text: string; at: number; maxW?: number; size?: number; color?: string; toy?: string; style?: React.CSSProperties }> = ({ k, text, at, maxW = COL.w, size = 38, color, toy, style }) => {
  if (!text) return null;
  const one = fitOne(k, "kicker", text, maxW - 50, size);
  const s = Math.round(one.size * 0.5);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 16, ...dropping(k.f, at, U, 50), ...style }}>
      <Prism w={s} d={s} h={s} color={toy ?? k.look.toys[0]} />
      <div style={{ ...typeCss(one.spec, one.size), color: color ?? k.ink, marginRight: `-${one.spec.track}em` }}>{one.text}</div>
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
