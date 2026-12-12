// styles/comic/kit.tsx — primitives of the Comic style: the pop with its
// impact hold, panels (border, tint, Ben-Day dots, focus lines), narration
// boxes, outlined lettering, fitted type, and the few shapes the scenes draw
// (burst, arrow, quote mark).
//
// TEXT SAFETY (AI_CONTEXT Pain Point 6): every string goes through the
// engine's whole-word fitter and each returned line is ONE nowrap block, so
// a word can never split. Pops scale whole panels, boxes and lines; they
// never change layout.
import React from "react";
import { Easing, useCurrentFrame } from "remotion";
import { face, faceCss, type Face } from "../../engine/fonts";
import { clamp, hash } from "../../engine/rng";
import { COLUMN_W, SAFE } from "../../engine/safe";
import { fitLines, fitOneLine, textWidth, type Fit } from "../../engine/text";
import { EASE, prog } from "../../engine/timeline";
import { INK, WHITE, type ComicLook } from "./look";

// ---------------------------------------------------------------------------
// Motion language (look.ts header)
// ---------------------------------------------------------------------------
/** Base unit, frames. */
export const U = 8;
/** Stagger, frames. */
export const STAG = 3;
/** Impact hold, frames: a pop freezes this long on first contact. */
export const HOLD = 2;
/** Narration-box border, px. */
export const BOX_LINE = 4;

/** The arrival curve: cubic-bezier(0.2, 1.4, 0.4, 1) (overshoots ~5%). */
export const POP = Easing.bezier(0.2, 1.4, 0.4, 1);
/** Where on its curve a pop first reaches its resting value. */
const T_HIT = (() => {
  for (let i = 1; i <= 1000; i++) if (POP(i / 1000) >= 1) return i / 1000;
  return 1;
})();

/** A pop's progress (may overshoot 1): 0 at `at`, first contact a third of
 * the way in, a HOLD-frame freeze there, then the overshoot settles. */
export function popP(f: number, at: number, dur = U): number {
  const t = f - at;
  if (t <= 0) return 0;
  const hit = dur * T_HIT;
  const tt = t < hit ? t : t < hit + HOLD ? hit : t - HOLD;
  return tt >= dur ? 1 : POP(tt / dur);
}

/** The frame a pop starting at `at` first makes contact. */
export const popHit = (at: number, dur = U) => at + Math.ceil(dur * T_HIT);
/** The frame a pop starting at `at` has settled. */
export const popDone = (at: number, dur = U) => at + dur + HOLD;

/** Transform + visibility of an element popping in at `at` from `from`x its
 * size (above 1: it slams down onto the page; below 1: it bursts out). */
export function popCss(f: number, at: number, from = 1.3, dur = U, turn = 0): React.CSSProperties {
  if (f < at) return { visibility: "hidden" };
  const p = popP(f, at, dur);
  if (f >= popDone(at, dur)) return {};
  const s = from + (1 - from) * p;
  const r = turn * (1 - p);
  return { transform: `scale(${s.toFixed(4)})${r ? ` rotate(${r.toFixed(3)}deg)` : ""}` };
}

// ---------------------------------------------------------------------------
// Kit
// ---------------------------------------------------------------------------
export interface Tint {
  tint: string;
  dot: string;
}

export interface Kit {
  look: ComicLook;
  ink: string;
  page: string;
  tints: Tint[];
  accent: string;
  display: Face;
  num: Face;
  copy: Face;
  /** Panel border, px. */
  line: number;
  /** Scene-local frame. */
  f: number;
}

export const kitOf = (look: ComicLook, f = 0): Kit => ({
  look,
  ink: INK,
  page: look.page.bg,
  tints: look.tints,
  accent: look.accent,
  display: face(look.pairing.display),
  num: face(look.pairing.num),
  copy: face(look.pairing.copy),
  line: look.line,
  f,
});

export const useKit = (look: ComicLook): Kit => kitOf(look, useCurrentFrame());

/** A panel's colour: the look's tints, rotated by the scene's index. */
export const tintOf = (k: Kit, index: number, j = 0): Tint => k.tints[(index + j) % k.tints.length];

/** The page's content area, px. */
export const COL = {
  x: SAFE.side,
  w: COLUMN_W,
  top: Math.round(SAFE.H * SAFE.top),
  bottom: Math.round(SAFE.H * (1 - SAFE.bottom)),
  get h() {
    return this.bottom - this.top;
  },
} as const;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Panel padding inside the border, px. */
export const PAD_X = 40;
export const PAD_Y = 34;

/** The box inside a panel's border and padding. */
export const innerOf = (k: Kit, r: Rect, padX = PAD_X, padY = PAD_Y): Rect => ({
  x: r.x + k.line + padX,
  y: r.y + k.line + padY,
  w: r.w - 2 * (k.line + padX),
  h: r.h - 2 * (k.line + padY),
});

/** Chrome a panel adds to its content's height (border and padding). */
export const shellOf = (k: Kit, padY = PAD_Y) => 2 * (k.line + padY);

/** The page as a stack of full-width panels: each gets at least its
 * minimum height and the rest of the content area is shared by weight. */
export function stack(k: Kit, mins: number[], weights: number[], area: Rect = { x: COL.x, y: COL.top, w: COL.w, h: COL.h }): Rect[] {
  const g = k.look.gutter;
  const n = mins.length;
  const free = Math.max(0, area.h - g * (n - 1) - mins.reduce((a, b) => a + b, 0));
  const W = weights.reduce((a, b) => a + b, 0) || 1;
  let y = area.y;
  return mins.map((m, i) => {
    const h = i === n - 1 ? area.y + area.h - y : Math.floor(m + (free * weights[i]) / W);
    const r = { x: area.x, y, w: area.w, h };
    y += h + g;
    return r;
  });
}

// ---------------------------------------------------------------------------
// Panels
// ---------------------------------------------------------------------------
/** Where a panel's Ben-Day dots print: around the edges (the centre stays
 * clean for lettering), from one corner, everywhere, or nowhere. */
export type DotMode = "edge" | "corner" | "full" | "none";

const DOT_CORNERS = ["to bottom right", "to bottom left", "to top right", "to top left"];

/** The Ben-Day dots: a staggered grid of round dots in the tint's dot
 * colour, faded by a mask. Static. */
export const Dots: React.FC<{ k: Kit; tint: Tint; mode: DotMode; salt: number }> = ({ k, tint, mode, salt }) => {
  if (mode === "none") return null;
  const { pitch, r } = k.look.dot;
  const dot = `radial-gradient(circle, ${tint.dot} ${r}px, transparent ${(r + 0.8).toFixed(1)}px)`;
  const mask =
    mode === "full"
      ? "none"
      : mode === "edge"
      ? "radial-gradient(ellipse 72% 66% at 50% 50%, transparent 52%, black 92%)"
      : `linear-gradient(${DOT_CORNERS[Math.floor(hash(k.look.kindSalt + 17, salt) * 4) % 4]}, black 0%, black 22%, transparent 66%)`;
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        backgroundImage: `${dot}, ${dot}`,
        backgroundSize: `${pitch}px ${pitch}px`,
        backgroundPosition: `0 0, ${pitch / 2}px ${pitch / 2}px`,
        maskImage: mask,
        WebkitMaskImage: mask,
      }}
    />
  );
};

/** Focus lines: thin ink wedges from beyond the panel's edges toward a clear
 * zone round (cx, cy) (panel-local px). (rx, ry) are the half-sizes of the
 * text block to keep clear; the zone is a superellipse a little larger, so
 * it covers the block's corners. They shoot in from the edges over 5 frames
 * from `at`. */
export const Rays: React.FC<{ k: Kit; w: number; h: number; cx: number; cy: number; rx: number; ry: number; at: number; salt: number; color?: string }> = ({ k, w, h, cx, cy, rx, ry, at, salt, color = INK }) => {
  if (k.f < at) return null;
  const g = prog(k.f, at, at + 5, EASE.out);
  const R = Math.hypot(Math.max(cx, w - cx), Math.max(cy, h - cy)) + 20;
  const n = k.look.rays;
  const polys: string[] = [];
  for (let i = 0; i < n; i++) {
    const j1 = hash(salt * 131 + 7, i);
    const j2 = hash(salt * 131 + 11, i);
    const a = ((i + (j1 - 0.5) * 0.6) / n) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    // The clear zone's radius along this angle, pushed out by a jitter
    // (every other ray stops short).
    const ex = rx * 1.12 + 36;
    const ey = ry * 1.12 + 36;
    const er = 1 / Math.pow(Math.pow(Math.abs(ca) / ex, 6) + Math.pow(Math.abs(sa) / ey, 6), 1 / 6);
    const tipR = er * (1.04 + j2 * 0.22 + (i % 2) * 0.16);
    const r = R - (R - tipR) * g;
    if (r >= R - 1) continue;
    const half = (3 + j2 * 7) / R;
    const tip = `${(cx + ca * r).toFixed(1)},${(cy + sa * r).toFixed(1)}`;
    const b1 = `${(cx + Math.cos(a - half) * R).toFixed(1)},${(cy + Math.sin(a - half) * R).toFixed(1)}`;
    const b2 = `${(cx + Math.cos(a + half) * R).toFixed(1)},${(cy + Math.sin(a + half) * R).toFixed(1)}`;
    polys.push(`M${tip} L${b1} L${b2} Z`);
  }
  return (
    <svg width={w} height={h} style={{ position: "absolute", left: 0, top: 0, overflow: "hidden" }}>
      <path d={polys.join(" ")} fill={color} />
    </svg>
  );
};

export interface PanelProps {
  k: Kit;
  r: Rect;
  tint: Tint;
  /** The panel slams onto the page at this frame (omit: it arrives with
   * the page). */
  at?: number;
  dots?: DotMode;
  salt?: number;
  /** A CSS polygon (panel-local px) for a slanted panel; the border is then
   * drawn as an SVG outline along it. */
  poly?: [number, number][];
  style?: React.CSSProperties;
  children?: React.ReactNode;
}

/** A panel: a pale tint inside a thick ink border, with Ben-Day dots;
 * children are positioned in panel-local px. */
export const Panel: React.FC<PanelProps> = ({ k, r, tint, at, dots = "corner", salt = 0, poly, style, children }) => {
  const pop = at === undefined ? {} : popCss(k.f, at, 1.12, U, k.look.side * -1.5);
  if (poly) {
    const pts = poly.map(([x, y]) => `${x}px ${y}px`).join(", ");
    return (
      <div style={{ position: "absolute", left: r.x, top: r.y, width: r.w, height: r.h, ...pop, ...style }}>
        <div style={{ position: "absolute", inset: 0, background: tint.tint, clipPath: `polygon(${pts})`, overflow: "hidden" }}>
          <Dots k={k} tint={tint} mode={dots} salt={salt} />
          {children}
          {/* A stroke twice the border, clipped to the polygon: its inner half is the border. */}
          <svg width={r.w} height={r.h} style={{ position: "absolute", left: 0, top: 0 }}>
            <polygon points={poly.map(([x, y]) => `${x},${y}`).join(" ")} fill="none" stroke={INK} strokeWidth={k.line * 2} strokeLinejoin="miter" />
          </svg>
        </div>
      </div>
    );
  }
  return (
    <div style={{ position: "absolute", left: r.x, top: r.y, width: r.w, height: r.h, boxSizing: "border-box", border: `${k.line}px solid ${INK}`, background: tint.tint, overflow: "hidden", ...pop, ...style }}>
      <Dots k={k} tint={tint} mode={dots} salt={salt} />
      <div style={{ position: "absolute", left: -k.line, top: -k.line, width: r.w, height: r.h }}>{children}</div>
    </div>
  );
};

/** Absolute placement in panel-local px. */
export const At: React.FC<{ x?: number; y: number; w?: number; h?: number; children?: React.ReactNode; style?: React.CSSProperties }> = ({ x, y, w, h, children, style }) => (
  <div style={{ position: "absolute", left: x, top: y, width: w, height: h, ...style }}>{children}</div>
);

// ---------------------------------------------------------------------------
// Type
// ---------------------------------------------------------------------------
export type Role = "display" | "num" | "copy" | "narr";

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
  if (role === "num") return { face: k.num, track: 0.02, lh: 1, upper: true, tabular: true };
  if (role === "narr") return { face: k.copy, track: 0.03, lh: 1.18, upper: true, tabular: false };
  return { face: k.copy, track: 0, lh: 1.24, upper: false, tabular: false };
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

/** Comic lettering: a colour fill inside an ink outline, with a hard ink
 * drop to the lower right. Room it takes beyond the glyphs: `letterPad`. */
export const letterCss = (size: number, fill: string): React.CSSProperties => {
  const d = Math.max(3, Math.round(size * 0.045));
  return {
    color: fill,
    WebkitTextStroke: `${Math.max(3, size * 0.05).toFixed(1)}px ${INK}`,
    paintOrder: "stroke fill",
    textShadow: `${d}px ${d}px 0 ${INK}`,
  };
};
export const letterPad = (size: number) => Math.round(size * 0.08) + 4;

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
  color?: string;
  align?: "left" | "center";
  /** Lines pop in from this frame, one after another; omit to show them
   * with their panel. */
  at?: number;
  stag?: number;
  /** Index (among all words) of a key word lettered in the accent. */
  keyWord?: number;
  /** The key word slams on from this frame (before it, it is plain ink). */
  keyAt?: number;
  style?: React.CSSProperties;
}

/** Fitted lines. */
export const Lines: React.FC<LinesProps> = ({ k, fit, color = INK, align = "left", at, stag = STAG, keyWord = -1, keyAt, style }) => {
  let seen = 0;
  const css = typeCss(fit.spec, fit.size);
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: align === "center" ? "center" : "flex-start", ...style }}>
      {fit.lines.map((line, li) => {
        const words = line.split(" ");
        const first = seen;
        seen += words.length;
        const hit = keyWord >= first && keyWord < seen ? keyWord - first : -1;
        const t = at === undefined ? null : at + li * stag;
        const pop = t === null ? {} : popCss(k.f, t, 1.18);
        if (hit < 0) {
          return (
            <div key={li} style={{ ...css, color, ...pop }}>
              {line}
            </div>
          );
        }
        const before = words.slice(0, hit).join(" ");
        const after = words.slice(hit + 1).join(" ");
        const on = keyAt === undefined || k.f >= keyAt;
        return (
          <div key={li} style={{ ...css, color, ...pop }}>
            {before ? `${before} ` : ""}
            <span style={{ display: "inline-block", position: "relative", ...(on ? { ...letterCss(fit.size, k.accent), ...(keyAt === undefined ? {} : popCss(k.f, keyAt, 1.6)) } : null) }}>{words[hit]}</span>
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
// Narration boxes
// ---------------------------------------------------------------------------
/** A narration box's height for one line at `size`, px. */
export const narrH = (size: number) => Math.round(size * 1.18) + Math.round(size * 0.34) * 2 + BOX_LINE * 2;

/** A narration box: a rectangle in the box yellow (or `fill`) with an ink
 * border, its text in capitals. It slaps onto the page at `at`. One line;
 * the size shrinks to fit `maxW`. */
export const Narr: React.FC<{ k: Kit; text: string; at: number; maxW: number; size?: number; fill?: string; role?: Role; origin?: string; style?: React.CSSProperties }> = ({ k, text, at, maxW, size = 34, fill, role = "narr", origin = "0% 0%", style }) => {
  if (!text) return null;
  const padX = Math.round(size * 0.5);
  const one = fitOne(k, role, text, maxW - padX * 2 - BOX_LINE * 2, size);
  return (
    <div
      style={{
        ...typeCss(one.spec, one.size),
        color: INK,
        background: fill ?? k.look.box,
        border: `${BOX_LINE}px solid ${INK}`,
        padding: `${Math.round(size * 0.34)}px ${padX}px`,
        width: "fit-content",
        transformOrigin: origin,
        ...popCss(k.f, at, 1.25),
        ...style,
      }}
    >
      {one.text}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Shapes (never words)
// ---------------------------------------------------------------------------
/** A jagged burst outline (polygon points in a size x size box). */
export function burstPoints(size: number, salt: number, points = 14, inner = 0.72): string {
  const pts: string[] = [];
  const c = size / 2;
  for (let i = 0; i < points * 2; i++) {
    const j = hash(salt * 37 + 5, i);
    const r = (i % 2 === 0 ? 0.49 - j * 0.05 : 0.49 * inner - j * 0.04) * size;
    const a = (Math.PI * i) / points - Math.PI / 2;
    pts.push(`${(c + r * Math.cos(a)).toFixed(1)},${(c + r * Math.sin(a)).toFixed(1)}`);
  }
  return pts.join(" ");
}

export const Burst: React.FC<{ size: number; fill: string; salt: number; points?: number; inner?: number; stroke?: number; style?: React.CSSProperties; children?: React.ReactNode }> = ({ size, fill, salt, points, inner, stroke = 6, style, children }) => (
  <div style={{ position: "relative", width: size, height: size, flexShrink: 0, ...style }}>
    <svg width={size} height={size} style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
      <polygon points={burstPoints(size, salt, points, inner)} fill={fill} stroke={INK} strokeWidth={stroke} strokeLinejoin="miter" />
    </svg>
    <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>{children}</div>
  </div>
);

/** A fat right-pointing arrow, outlined. */
export const Arrow: React.FC<{ size: number; fill: string; style?: React.CSSProperties }> = ({ size, fill, style }) => (
  <svg width={size} height={size * 0.72} viewBox="0 0 100 72" style={{ display: "block", flexShrink: 0, overflow: "visible", ...style }}>
    <path d="M4 22 H54 V4 L96 36 L54 68 V50 H4 Z" fill={fill} stroke={INK} strokeWidth={6} strokeLinejoin="miter" />
  </svg>
);

/** A fat quote mark, outlined. */
export const Quote: React.FC<{ size: number; fill: string; style?: React.CSSProperties }> = ({ size, fill, style }) => (
  <svg width={size} height={size * 0.8} viewBox="0 0 100 80" style={{ display: "block", flexShrink: 0, overflow: "visible", ...style }}>
    <path d="M6 40 Q6 8 40 4 V20 Q24 24 24 38 H42 V76 H6 Z M56 40 Q56 8 90 4 V20 Q74 24 74 38 H92 V76 H56 Z" fill={fill} stroke={INK} strokeWidth={5} strokeLinejoin="miter" />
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

export { clamp, hash, INK, WHITE };
