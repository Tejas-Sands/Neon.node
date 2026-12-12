// styles/brutal/kit.tsx — primitives of the Brutal style: slams and presses,
// outlined cards with hard shadows, stickers, fitted type, and the few
// shapes (arrow, quote, star) the scenes draw.
//
// TEXT SAFETY (AI_CONTEXT Pain Point 6): every string goes through the
// engine's whole-word fitter and each returned line is ONE nowrap block, so
// a word can never split. Slams and presses move whole cards and lines;
// they never change layout.
import React from "react";
import { useCurrentFrame } from "remotion";
import { face, faceCss, type Face } from "../../engine/fonts";
import { clamp } from "../../engine/rng";
import { COLUMN_W, SAFE } from "../../engine/safe";
import { fitLines, fitOneLine, textWidth, type Fit } from "../../engine/text";
import { EASE, prog } from "../../engine/timeline";
import { INK, WHITE, type BrutalLook } from "./look";

// ---------------------------------------------------------------------------
// Motion language (look.ts header)
// ---------------------------------------------------------------------------
/** Base unit, frames. */
export const U = 6;
/** Stagger, frames. */
export const STAG = 2;
/** A slam: frames from the top of the drop to impact. */
export const SLAM = 4;
/** A press: frames for a pressed card to pop back up. */
export const PRESS = 3;
/** Outline width, px. */
export const LINE = 6;

/** A slam's drop: 0 at `at`, 1 at impact, accelerating. */
export const slamP = (f: number, at: number) => prog(f, at, at + SLAM, EASE.in);

/** Press depth (0..1) from presses at the given frames: full on the frame
 * of the press, back to 0 over PRESS frames. */
export const pressAt = (f: number, ts: number[]): number => {
  let d = 0;
  for (const t of ts) if (f >= t && f < t + PRESS + 1) d = Math.max(d, 1 - (f - t) / (PRESS + 1));
  return d;
};

// ---------------------------------------------------------------------------
// Kit
// ---------------------------------------------------------------------------
export interface Kit {
  look: BrutalLook;
  ink: string;
  ground: string;
  fills: string[];
  display: Face;
  copy: Face;
  sticker: Face;
  sx: number;
  sy: number;
  /** Scene-local frame. */
  f: number;
}

export const kitOf = (look: BrutalLook, f = 0): Kit => ({
  look,
  ink: INK,
  ground: look.ground.bg,
  fills: look.fills,
  display: face(look.pairing.display),
  copy: face(look.pairing.copy),
  sticker: face(look.pairing.sticker),
  sx: look.shadow.dx,
  sy: look.shadow.dy,
  f,
});

export const useKit = (look: BrutalLook): Kit => kitOf(look, useCurrentFrame());

/** A scene's fill: the look's fills, rotated by the scene's index. */
export const fillOf = (k: Kit, index: number, j = 0) => k.fills[(index + j) % k.fills.length];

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

/** Width a card may take in the column (its shadow stays inside). */
export const cardW = (k: Kit) => COL.w - Math.abs(k.sx);

/** The content column: a flex column inside the safe area. */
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

/** Transform + visibility of an element slamming in at `at` from `drop` px
 * above, pressed by `press` (0..1) into a shadow of (sx, sy). */
export function slamCss(k: Kit, at: number, press = 0, drop = 70): React.CSSProperties {
  if (k.f < at) return { visibility: "hidden" };
  const p = slamP(k.f, at);
  const y = (1 - p) * -drop;
  const s = 1 + (1 - p) * 0.05;
  const px = press * k.sx;
  const py = press * k.sy;
  if (p >= 1 && press <= 0) return {};
  return { transform: `translate(${px.toFixed(2)}px, ${(y + py).toFixed(2)}px) scale(${s.toFixed(4)})` };
}

/** The hard shadow of a card pressed by `press`. */
export const shadowCss = (k: Kit, press = 0, scale = 1): string => `${(k.sx * scale * (1 - press)).toFixed(2)}px ${(k.sy * scale * (1 - press)).toFixed(2)}px 0 0 ${k.ink}`;

export interface CardProps {
  k: Kit;
  fill?: string;
  at: number;
  /** Extra presses (scene-local frames) after the impact press. */
  presses?: number[];
  /** Width; omitted, the card takes its content's width. */
  W?: number;
  pad?: string;
  /** Shadow scale (small cards cast smaller shadows). */
  shadow?: number;
  style?: React.CSSProperties;
  inner?: React.CSSProperties;
  children?: React.ReactNode;
}

/** An outlined card with a hard shadow, slamming in at `at` and pressing
 * into its shadow on impact (and at any extra presses). */
export const Card: React.FC<CardProps> = ({ k, fill = WHITE, at, presses = [], W, pad = "30px 36px", shadow = 1, style, inner, children }) => {
  const press = pressAt(k.f, [at + SLAM, ...presses]);
  const room = { marginLeft: k.sx < 0 ? -k.sx * shadow : 0, marginRight: k.sx > 0 ? k.sx * shadow : 0, marginBottom: k.sy * shadow };
  return (
    <div style={{ ...room, ...style }}>
      <div
        style={{
          width: W,
          boxSizing: "border-box",
          background: fill,
          border: `${LINE}px solid ${k.ink}`,
          borderRadius: k.look.radius,
          boxShadow: shadowCss(k, press, shadow),
          padding: pad,
          ...slamCss(k, at, press),
          ...inner,
        }}
      >
        {children}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Type
// ---------------------------------------------------------------------------
export type Role = "display" | "copy" | "sticker" | "num";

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
  if (role === "sticker") return { face: k.sticker, track: 0.03, lh: 1.2, upper: true, tabular: false };
  return { face: k.copy, track: 0, lh: 1.28, upper: false, tabular: false };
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

/** A fill block behind a word: the fill, an ink outline, padded by a
 * spread (no layout change). */
export const blockCss = (k: Kit, fill: string, pad: number): React.CSSProperties => ({
  background: fill,
  boxShadow: `0 0 0 ${pad}px ${fill}, 0 0 0 ${pad + 4}px ${k.ink}`,
  borderRadius: 2,
});

export interface LinesProps {
  k: Kit;
  fit: Fitted;
  color?: string;
  /** Lines rise in from this frame, one after another; omit to show at
   * once (lines inside a card arrive with the card). */
  at?: number;
  stag?: number;
  /** Index (among all words) of a key word set on a fill block. */
  keyWord?: number;
  keyFill?: string;
  /** The key word's block slams on from this frame. */
  keyAt?: number;
  style?: React.CSSProperties;
}

/** Fitted lines. */
export const Lines: React.FC<LinesProps> = ({ k, fit, color = INK, at, stag = STAG, keyWord = -1, keyFill, keyAt, style }) => {
  let seen = 0;
  const css = typeCss(fit.spec, fit.size);
  const pad = Math.max(4, Math.round(fit.size * 0.08));
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", ...style }}>
      {fit.lines.map((line, li) => {
        const words = line.split(" ");
        const first = seen;
        seen += words.length;
        const hit = keyWord >= first && keyWord < seen ? keyWord - first : -1;
        const t = at === undefined ? null : at + li * stag;
        const rise: React.CSSProperties = t === null ? {} : k.f < t ? { visibility: "hidden" } : { transform: `translateY(${((1 - prog(k.f, t, t + SLAM, EASE.out)) * 28).toFixed(2)}px)` };
        if (hit < 0) {
          return (
            <div key={li} style={{ ...css, color, ...rise }}>
              {line}
            </div>
          );
        }
        const before = words.slice(0, hit).join(" ");
        const after = words.slice(hit + 1).join(" ");
        const on = keyAt === undefined || k.f >= keyAt;
        const s = keyAt === undefined ? 1 : 1 + (1 - slamP(k.f, keyAt)) * 0.25;
        return (
          <div key={li} style={{ ...css, color, ...rise }}>
            {before ? `${before} ` : ""}
            <span
              style={{
                display: "inline-block",
                position: "relative",
                marginLeft: before ? undefined : pad + 4,
                marginRight: after ? undefined : pad + 4,
                ...(on ? { ...blockCss(k, keyFill ?? k.fills[0], pad), transform: s > 1 ? `scale(${s.toFixed(4)})` : undefined } : null),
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

/** A sticker: a pill in a fill (or solid ink) with an ink outline, tilted,
 * slapped on: it shrinks onto the page in one slam. */
export const Sticker: React.FC<{ k: Kit; text: string; at: number; fill?: string; dark?: boolean; tilt?: number; maxW?: number; size?: number; role?: Role; style?: React.CSSProperties }> = ({
  k,
  text,
  at,
  fill,
  dark,
  tilt,
  maxW = COL.w,
  size = 34,
  role = "sticker",
  style,
}) => {
  if (!text) return null;
  const padX = Math.round(size * 0.7);
  const one = fitOne(k, role, text, maxW - padX * 2 - LINE * 2 - 30, size);
  const p = slamP(k.f, at);
  const deg = tilt ?? -k.look.tilt;
  const hidden = k.f < at;
  return (
    <div style={{ display: "flex", ...style }}>
      <div
        style={{
          ...typeCss(one.spec, one.size),
          color: dark ? WHITE : k.ink,
          background: dark ? k.ink : (fill ?? k.fills[1]),
          border: `${LINE - 1}px solid ${k.ink}`,
          borderRadius: 999,
          padding: `${Math.round(one.size * 0.32)}px ${padX}px`,
          boxShadow: `${Math.sign(k.sx) * 6}px 6px 0 0 ${k.ink}`,
          transform: `rotate(${deg}deg) scale(${(1 + (1 - p) * 0.6).toFixed(4)})`,
          visibility: hidden ? "hidden" : undefined,
        }}
      >
        {one.text}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Shapes (never words)
// ---------------------------------------------------------------------------
/** A fat right-pointing arrow, outlined. */
export const Arrow: React.FC<{ k: Kit; size: number; fill: string; style?: React.CSSProperties }> = ({ k, size, fill, style }) => (
  <svg width={size} height={size * 0.72} viewBox="0 0 100 72" style={{ display: "block", flexShrink: 0, overflow: "visible", ...style }}>
    <path d="M4 22 H54 V4 L96 36 L54 68 V50 H4 Z" fill={fill} stroke={k.ink} strokeWidth={6} strokeLinejoin="round" />
  </svg>
);

/** A fat quote mark, outlined. */
export const Quote: React.FC<{ k: Kit; size: number; fill: string; style?: React.CSSProperties }> = ({ k, size, fill, style }) => (
  <svg width={size} height={size * 0.8} viewBox="0 0 100 80" style={{ display: "block", flexShrink: 0, overflow: "visible", ...style }}>
    <path d="M6 40 Q6 8 40 4 V20 Q24 24 24 38 H42 V76 H6 Z M56 40 Q56 8 90 4 V20 Q74 24 74 38 H92 V76 H56 Z" fill={fill} stroke={k.ink} strokeWidth={5} strokeLinejoin="round" />
  </svg>
);

/** A starburst, outlined (decoration on the logo and the bento hook). */
export const Star: React.FC<{ k: Kit; size: number; fill: string; points?: number; style?: React.CSSProperties }> = ({ k, size, fill, points = 12, style }) => {
  const pts: string[] = [];
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? 48 : 34;
    const a = (Math.PI * i) / points - Math.PI / 2;
    pts.push(`${(50 + r * Math.cos(a)).toFixed(2)},${(50 + r * Math.sin(a)).toFixed(2)}`);
  }
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" style={{ display: "block", flexShrink: 0, overflow: "visible", ...style }}>
      <polygon points={pts.join(" ")} fill={fill} stroke={k.ink} strokeWidth={4} strokeLinejoin="round" />
    </svg>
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

export { clamp, INK, WHITE };
