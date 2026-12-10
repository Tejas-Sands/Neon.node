// styles/glass/kit.tsx — primitives of the Glass style: the motion helpers
// (one easing, one unit, one stagger — see the motion language in look.ts),
// panes of glass, fitted type, the orb, the ring gauge and the bloom.
//
// TEXT SAFETY (AI_CONTEXT Pain Point 6): every string goes through the
// engine's whole-word fitter and each returned line is ONE nowrap block, so
// a word can never split. Nothing here wraps by CSS.
import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { mix, rgba } from "../../engine/color";
import { face, faceCss, type Face } from "../../engine/fonts";
import { ICONS } from "../../engine/icons";
import { clamp } from "../../engine/rng";
import { COLUMN_W, SAFE } from "../../engine/safe";
import { fitLines, fitOneLine, textWidth, type Fit } from "../../engine/text";
import { EASE } from "../../engine/timeline";
import { bloomAlpha, bloomColour, glowAlpha, glowColour, type Align, type GlassLook, type GlassPalette } from "./look";

// ---------------------------------------------------------------------------
// Motion language
// ---------------------------------------------------------------------------
/** Base unit, frames. */
export const U = 14;
/** Stagger between grouped elements, frames. */
export const STAG = 3;
/** The arrival curve: cubic-bezier(0.22, 1, 0.36, 1). */
export const GLIDE = EASE.decel;
/** The travel curve, for things that leave or cross. */
export const TRAVEL = EASE.inOut;
/** Scale overshoot of a landing pane (under 2%). */
const OVERSHOOT = 0.012;

const CLAMP = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/** 0 -> 1 on the arrival curve, starting at `at`. */
export const arrive = (f: number, at: number, dur = U) => interpolate(f, [at, at + dur], [0, 1], { ...CLAMP, easing: GLIDE });
/** 0 -> 1 on the travel curve between two frames. */
export const travel = (f: number, a: number, b: number) => interpolate(f, [a, b], [0, 1], { ...CLAMP, easing: TRAVEL });
/** A late, smooth bump: 0 at both ends, 1 at about two thirds. */
const bump = (t: number) => {
  const s = Math.sin(Math.PI * Math.pow(clamp(t), 1.6));
  return s * s;
};
/** Scale of a landing element: `from` -> 1 with the overshoot, over 1.5 units. */
export const landScale = (f: number, at: number, from = 0.96, dur = U) => {
  const t = clamp((f - at) / (dur * 1.5));
  return from + (1 - from) * GLIDE(t) + (from < 1 ? OVERSHOOT * bump(t) : 0);
};
/** Decay envelope after a hit at `at` (0 before it). */
export const ring = (f: number, at: number, k = 0.1) => (f < at ? 0 : Math.exp(-(f - at) * k));

export interface EnterOpts {
  /** Rise distance, px (default 24). */
  rise?: number;
  /** Sideways travel, px. */
  x?: number;
  /** Start scale (default 0.96; 1 = no scale). */
  from?: number;
  /** Start blur, px (default 12; 0 = none). */
  blur?: number;
  dur?: number;
}

/** The one entrance: rise, scale up, sharpen. */
export function enter(f: number, at: number, o: EnterOpts = {}): React.CSSProperties {
  const dur = o.dur ?? U;
  if (f < at) return { opacity: 0 };
  const p = arrive(f, at, dur);
  const rise = (o.rise ?? 24) * (1 - p);
  const x = (o.x ?? 0) * (1 - p);
  const s = landScale(f, at, o.from ?? 0.96, dur);
  const blur = (o.blur ?? 12) * (1 - p);
  const moved = rise > 0.01 || Math.abs(x) > 0.01 || Math.abs(s - 1) > 0.0002;
  return {
    opacity: clamp(p * 1.25),
    transform: moved ? `translate3d(${x.toFixed(2)}px, ${rise.toFixed(2)}px, 0) scale(${s.toFixed(4)})` : undefined,
    filter: blur > 0.25 ? `blur(${blur.toFixed(2)}px)` : undefined,
  };
}

// ---------------------------------------------------------------------------
// Camera drift: the stage publishes a slow offset; layers take a share of it
// by depth (far layers move less, near layers more).
// ---------------------------------------------------------------------------
export const CamContext = React.createContext<{ x: number; y: number }>({ x: 0, y: 0 });

export const Depth: React.FC<{ z: number; children?: React.ReactNode; style?: React.CSSProperties }> = ({ z, children, style }) => {
  const cam = React.useContext(CamContext);
  return (
    <div style={{ position: "absolute", inset: 0, transform: `translate3d(${(cam.x * z).toFixed(2)}px, ${(cam.y * z).toFixed(2)}px, 0)`, ...style }}>
      {children}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Kit: everything a scene needs to draw, resolved once.
// ---------------------------------------------------------------------------
export interface Kit {
  look: GlassLook;
  pal: GlassPalette;
  display: Face;
  label: Face;
  /** Scene-local frame. */
  f: number;
}

export const useKit = (look: GlassLook): Kit => {
  const f = useCurrentFrame();
  return { look, pal: look.palette, display: face(look.pairing.display), label: face(look.pairing.label), f };
};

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

/** The content column: a flex column inside the safe area, on the near layer. */
export const Column: React.FC<{
  align?: Align;
  justify?: "center" | "flex-start" | "flex-end" | "space-between";
  gap?: number;
  children?: React.ReactNode;
  style?: React.CSSProperties;
}> = ({ align = "center", justify = "center", gap = 28, children, style }) => (
  <Depth z={1}>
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
  </Depth>
);

// ---------------------------------------------------------------------------
// Type
// ---------------------------------------------------------------------------
export type Role = "display" | "body" | "caps" | "num";

interface RoleSpec {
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
  if (role === "caps") return { face: k.label, track: p.caps, lh: 1.2, upper: true, tabular: false };
  return { face: k.label, track: p.body, lh: 1.3, upper: false, tabular: false };
};

export interface FitOpts {
  maxW: number;
  base: number;
  min?: number;
  maxLines: number;
}

export interface Fitted extends Fit {
  spec: RoleSpec;
  /** Widest line, px (with the fitter's margin). */
  width: number;
  /** Block height, px. */
  height: number;
}

const fitCache = new Map<string, Fit>();

const lineW = (line: string, spec: RoleSpec, size: number) => textWidth(line, spec.face.m, size, spec.track, spec.tabular);

/** Set `words` in exactly `k` lines at `size` with the most even line
 * lengths (and no lone last word when that can be avoided). Whole words
 * only; every line is measured against maxW. Null when it cannot be done. */
function evenLines(words: string[], spec: RoleSpec, size: number, k: number, maxW: number): string[] | null {
  const n = words.length;
  if (k < 1 || k > n) return null;
  const width = (i: number, j: number) => lineW(words.slice(i, j).join(" "), spec, size);
  const INF = Number.POSITIVE_INFINITY;
  const mean = width(0, n) / k;
  // best[c][j]: least cost of setting the first j words in c lines.
  const best: number[][] = Array.from({ length: k + 1 }, () => Array<number>(n + 1).fill(INF));
  const cut: number[][] = Array.from({ length: k + 1 }, () => Array<number>(n + 1).fill(-1));
  best[0][0] = 0;
  for (let c = 1; c <= k; c++) {
    for (let j = c; j <= n - (k - c); j++) {
      for (let i = c - 1; i < j; i++) {
        if (best[c - 1][i] === INF) continue;
        const w = width(i, j);
        if (w > maxW) continue;
        // A last line of one word much shorter than an average line is an orphan.
        const lone = c === k && j - i === 1 && n > k && w < mean * 0.6 ? maxW * maxW * 0.3 : 0;
        // A line that ends where a sentence or a clause does reads better.
        const stop = c < k ? (/[.?!:;]["')\u201d\u2019]?$/.test(words[j - 1]) ? 0.08 : /[,\u2014\u2013]$/.test(words[j - 1]) ? 0.02 : 0) : 0;
        const cost = best[c - 1][i] + w * w + lone - stop * maxW * maxW;
        if (cost < best[c][j]) {
          best[c][j] = cost;
          cut[c][j] = i;
        }
      }
    }
  }
  if (best[k][n] === INF) return null;
  const lines: string[] = [];
  for (let c = k, j = n; c >= 1; c--) {
    const i = cut[c][j];
    lines.unshift(words.slice(i, j).join(" "));
    j = i;
  }
  return lines;
}

/** Fit `text` in a role: the engine's whole-word fitter decides the size and
 * the line count; the lines are then evened out, and a block left with one
 * very short line is reset one line shorter if that costs under a quarter
 * of the size. */
export function fitRole(k: Kit, role: Role, text: string, o: FitOpts): Fitted {
  const spec = roleOf(k, role);
  const str = spec.upper ? text.toUpperCase() : text;
  const key = `${spec.face.key}|${spec.track}|${spec.tabular ? 1 : 0}|${o.maxW}|${o.base}|${o.min ?? ""}|${o.maxLines}|${str}`;
  let fit = fitCache.get(key);
  if (!fit) {
    const engine = (base: number, min: number | undefined, maxLines: number) =>
      fitLines(str, spec.face.m, { maxW: o.maxW, base, min, maxLines, trackingEm: spec.track, tabular: spec.tabular });
    fit = engine(o.base, o.min, o.maxLines);
    const words = str.trim().split(/\s+/).filter(Boolean);
    if (fit.lines.length >= 2 && fit.lines.length <= o.maxLines) {
      let lines = evenLines(words, spec, fit.size, fit.lines.length, o.maxW) ?? fit.lines;
      const widths = lines.map((ln) => lineW(ln, spec, fit!.size));
      if (Math.min(...widths) < Math.max(...widths) * 0.45 && words.length > lines.length) {
        const floor = Math.max(o.min ?? 1, Math.floor(fit.size * 0.76));
        const alt = engine(fit.size, floor, lines.length - 1);
        if (alt.lines.length < lines.length && alt.size >= floor) {
          fit = alt;
          lines = evenLines(words, spec, alt.size, alt.lines.length, o.maxW) ?? alt.lines;
        }
      }
      fit = { size: fit.size, lines };
    }
    if (fitCache.size > 4000) fitCache.clear();
    fitCache.set(key, fit);
  }
  const size = fit.size;
  const width = fit.lines.reduce((w, ln) => Math.max(w, lineW(ln, spec, size)), 0);
  return { ...fit, spec, width, height: fit.lines.length * size * spec.lh };
}

/** fitRole under a height budget: the base size steps down until the block
 * is no taller than `maxH` (or `min` is reached). Keeps a long statement
 * inside the column instead of letting it push into the chrome or captions. */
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

/** For a phrase that should stay a phrase (an answer): the fewest lines on
 * which it still sets at `keep` of the base size or more, instead of the
 * largest size on the most lines. Falls back to fitBlock. */
export function fitFew(k: Kit, role: Role, text: string, o: FitOpts, maxH?: number, keep = 0.6): Fitted {
  const floor = Math.max(o.min ?? 1, Math.floor(o.base * keep));
  for (let n = 1; n < o.maxLines; n++) {
    const fit = fitRole(k, role, text, { ...o, maxLines: n, min: floor });
    if (fit.lines.length <= n && fit.size >= floor && (maxH === undefined || fit.height <= maxH)) return fit;
  }
  return fitBlock(k, role, text, o, maxH);
}

/** Height a text block will take (0 for an empty slot). */
export const blockH = (k: Kit, role: Role, text: string, o: FitOpts) => (text ? fitRole(k, role, text, o).height : 0);

/** One-line fit in a role: the size at which `text` fits `maxW`. */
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
 * first token holding a digit, else the longest word (first on a tie).
 * Returns the token's index among whitespace-separated tokens, or -1. */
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

/** The soft halo free type carries on the ground: toward the shadow on a
 * dark palette, toward white on a light one (it only ever adds contrast). */
const haloOf = (pal: GlassPalette) => rgba(pal.dark ? pal.shadow : "#ffffff", pal.dark ? 0.45 : 0.5);

/** Gradient-filled text (background-clip). A text-shadow would show through
 * the clipped glyphs, so its halo is a drop-shadow filter. The box is padded
 * so negative tracking cannot clip the last glyph. */
export const gradientText = (pal: GlassPalette, angle = 100): React.CSSProperties => ({
  backgroundImage: `linear-gradient(${angle}deg, ${pal.accent} 0%, ${pal.accent2} 100%)`,
  WebkitBackgroundClip: "text",
  backgroundClip: "text",
  filter: `drop-shadow(0 2px 14px ${haloOf(pal)})`,
  WebkitTextFillColor: "transparent",
  color: "transparent",
  paddingRight: "0.08em",
  marginRight: "-0.08em",
  paddingLeft: "0.03em",
  marginLeft: "-0.03em",
  paddingBottom: "0.12em",
  marginBottom: "-0.12em",
});

export interface LinesProps {
  k: Kit;
  role: Role;
  text: string;
  /** Frame the first line starts entering. */
  at: number;
  maxW: number;
  base: number;
  min?: number;
  maxLines: number;
  color?: string;
  align?: Align;
  /** Frames between lines (default STAG). */
  stagger?: number;
  rise?: number;
  blur?: number;
  /** Paint the key word (keyWordIndex) with the accent gradient. */
  keyWord?: boolean;
  /** Paint every line with the accent gradient. */
  gradient?: boolean;
  /** Soft shadow under free type on the ground. */
  shadow?: boolean;
  /** Height budget, px: the type steps down until the block fits. */
  maxH?: number;
  style?: React.CSSProperties;
}

/** Fitted text: each line one nowrap block, entering with the stagger. */
export const Lines: React.FC<LinesProps> = ({ k, role, text, at, maxW, base, min, maxLines, color, align = "left", stagger = STAG, rise = 16, blur = 0, keyWord, gradient, shadow, maxH, style }) => {
  if (!text) return null;
  const fit = fitBlock(k, role, text, { maxW, base, min, maxLines }, maxH);
  if (!fit.lines.length) return null;
  const key = keyWord ? keyWordIndex(text) : -1;
  const ink = color ?? k.pal.ink;
  const shade = shadow ? `0 2px 28px ${haloOf(k.pal)}` : undefined;
  let seen = 0;
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: align === "center" ? "center" : "flex-start", ...style }}>
      {fit.lines.map((line, i) => {
        const words = line.split(" ");
        const first = seen;
        seen += words.length;
        const hit = key >= first && key < seen ? key - first : -1;
        let body: React.ReactNode = line;
        if (hit >= 0) {
          const before = words.slice(0, hit).join(" ");
          const after = words.slice(hit + 1).join(" ");
          // The words beside the key word keep their own halo.
          body = (
            <>
              {before ? <span style={{ textShadow: shade }}>{`${before} `}</span> : null}
              <span style={gradientText(k.pal)}>{words[hit]}</span>
              {after ? <span style={{ textShadow: shade }}>{` ${after}`}</span> : null}
            </>
          );
        }
        // Entrance on the line; a gradient fill (with its own halo filter) on
        // an inner block, so the two filters never overwrite each other.
        return (
          <div key={i} style={{ ...typeCss(fit.spec, fit.size), color: ink, textShadow: gradient || hit >= 0 ? undefined : shade, ...enter(k.f, at + i * stagger, { rise, blur, from: 1 }) }}>
            {gradient ? <span style={gradientText(k.pal)}>{body}</span> : body}
          </div>
        );
      })}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Glass
// ---------------------------------------------------------------------------
export type Tone = "neutral" | "accent" | "alert" | "fill";

/** Background layers of a pane: top highlight, optional tint, the fill. */
export function glassFill(pal: GlassPalette, tone: Tone = "neutral", fill = pal.glass, hiScale = 1): string {
  const hi = pal.hi * hiScale;
  const top = pal.dark
    ? `linear-gradient(180deg, ${rgba("#ffffff", hi)} 0%, ${rgba("#ffffff", hi * 0.35)} 22%, ${rgba("#ffffff", 0)} 60%)`
    : `linear-gradient(180deg, ${rgba("#ffffff", hi)} 0%, ${rgba("#ffffff", hi * 0.2)} 46%, ${rgba("#ffffff", 0)} 100%)`;
  const tintColour = tone === "accent" ? pal.accent : tone === "alert" ? pal.alert : tone === "fill" ? mix(pal.accent, pal.accent2, 0.5) : null;
  const k = tone === "fill" ? pal.fill : pal.tint;
  const tint = tintColour ? `, linear-gradient(${rgba(tintColour, k)}, ${rgba(tintColour, k)})` : "";
  return `${top}${tint}, linear-gradient(${fill}, ${fill})`;
}

/** Hairline edge, inner top highlight and the soft shadow of a pane. */
export function glassEdge(pal: GlassPalette, lift = 0, small = false, tone: Tone = "neutral"): React.CSSProperties {
  const edge = tone === "accent" || tone === "fill" ? mix(pal.edge, pal.accent, 0.5) : tone === "alert" ? mix(pal.edge, pal.alert, 0.5) : pal.edge;
  const y = (small ? 14 : 36) + lift * 26;
  const spread = (small ? 30 : 84) + lift * 50;
  const pull = small ? -10 : -20;
  // A filled pane carries its own light: a halo outside its edge (a box
  // shadow is never painted under the box, so the glass stays as dark).
  // On a light palette the light is white: a halo of the (dark) accent
  // would read as a stain.
  const halo = tone === "fill" ? [`0 0 ${70 + lift * 40}px ${pal.dark ? rgba(pal.accent, 0.3) : rgba("#ffffff", 0.85)}`] : [];
  return pal.dark
    ? {
        border: `1.5px solid ${rgba(edge, 0.15 + lift * 0.1)}`,
        boxShadow: [
          `inset 0 1.5px 0 ${rgba(pal.edge, 0.44 + lift * 0.2)}`,
          `inset 0 -1px 0 ${rgba(pal.edge, 0.07)}`,
          ...halo,
          `0 ${y}px ${spread}px ${pull}px ${rgba(pal.shadow, 0.62)}`,
          `0 6px 18px ${rgba(pal.shadow, 0.28)}`,
        ].join(", "),
      }
    : {
        border: `1.5px solid ${rgba(edge, 0.78)}`,
        boxShadow: [
          `inset 0 1.5px 0 ${rgba("#ffffff", 0.96)}`,
          ...halo,
          `0 ${y}px ${spread}px ${pull}px ${rgba(pal.shadow, 0.3 + lift * 0.1)}`,
          `0 6px 18px ${rgba(pal.shadow, 0.09)}`,
        ].join(", "),
      };
}

/** The single light sweep: a soft band that crosses a pane once. */
export const Sweep: React.FC<{ pal: GlassPalette; f: number; at: number; dir: 1 | -1; dur?: number }> = ({ pal, f, at, dir, dur = U * 2 }) => {
  if (f <= at || f >= at + dur) return null;
  const t = travel(f, at, at + dur);
  const x = dir > 0 ? -115 + t * 345 : 230 - t * 345;
  const a = (pal.dark ? 0.17 : 0.62) * Math.sin(Math.PI * clamp(t * 1.05));
  return (
    <div
      style={{
        position: "absolute",
        top: "-25%",
        bottom: "-25%",
        left: 0,
        width: "46%",
        transform: `translateX(${x.toFixed(1)}%) skewX(${dir > 0 ? -16 : 16}deg)`,
        background: `linear-gradient(90deg, ${rgba("#ffffff", 0)} 0%, ${rgba("#ffffff", a)} 50%, ${rgba("#ffffff", 0)} 100%)`,
        pointerEvents: "none",
      }}
    />
  );
};

export interface PaneProps {
  k: Kit;
  /** Frame the pane starts entering. */
  at: number;
  w?: number | string;
  pad?: number | string;
  radius?: number;
  tone?: Tone;
  /** Frame the light sweep starts (omit for none). */
  sweepAt?: number;
  /** Painted inside the glass, under the content (washes, fills). */
  under?: React.ReactNode;
  /** 0..1: lifted toward the viewer. */
  lift?: number;
  /** 0..1: receded. */
  recede?: number;
  /** Pill: full radius, lighter shadow. */
  pill?: boolean;
  /** Skip the entrance (the parent moves it). */
  still?: boolean;
  enterOpts?: EnterOpts;
  style?: React.CSSProperties;
  inner?: React.CSSProperties;
  children?: React.ReactNode;
}

/** A pane of glass. Reads as glass from its translucent fill, a bright
 * hairline top edge, an inner highlight and a soft shadow. No backdrop-filter:
 * the fields behind are already soft, and headless Chrome tiles a backdrop
 * blur at fractional render scales (stills at 0.3 showed repeated ghosts). */
export const Pane: React.FC<PaneProps> = ({ k, at, w, pad = 56, radius, tone = "neutral", sweepAt, under, lift = 0, recede = 0, pill, still, enterOpts, style, inner, children }) => {
  const { pal, f, look } = k;
  const r = pill ? 999 : (radius ?? look.radius);
  const e = still ? {} : enter(f, at, enterOpts);
  const scale = 1 + lift * 0.035 - recede * 0.05;
  return (
    <div
      style={{
        position: "relative",
        width: w,
        flexShrink: 0,
        transform: [e.transform, Math.abs(scale - 1) > 0.0002 ? `scale(${scale.toFixed(4)})` : ""].filter(Boolean).join(" ") || undefined,
        ...style,
      }}
    >
      <div
        style={{
          position: "relative",
          borderRadius: r,
          overflow: "hidden",
          background: glassFill(pal, tone, pal.glass, pill ? 0.7 : 1),
          ...glassEdge(pal, lift, pill, tone),
          padding: pad,
          opacity: e.opacity,
          filter: e.filter,
          ...inner,
        }}
      >
        {under}
        {sweepAt !== undefined && <Sweep pal={pal} f={f} at={sweepAt} dir={look.sweepDir} />}
        <div style={{ position: "relative" }}>{children}</div>
      </div>
    </div>
  );
};

/** A small label in a pill: uppercase, tracked. The label of every scene. */
export const Tag: React.FC<{
  k: Kit;
  at: number;
  text: string;
  color?: string;
  /** Leading dot colour (omit for none). */
  dot?: string;
  size?: number;
  maxW?: number;
  /** No pill: for labels already sitting on glass. */
  bare?: boolean;
  /** "body" keeps the script's own case (handles). */
  role?: "caps" | "body";
  style?: React.CSSProperties;
}> = ({ k, at, text, color, dot, size = 26, maxW = COL.w, bare, role = "caps", style }) => {
  if (!text) return null;
  const padX = bare ? 0 : 26;
  const dotW = dot ? 26 : 0;
  const one = fitOne(k, role, text, maxW - padX * 2 - dotW, size);
  const label = (
    <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
      {dot && <div style={{ width: 12, height: 12, borderRadius: 6, background: dot, boxShadow: `0 0 14px ${rgba(dot, 0.8)}`, flexShrink: 0 }} />}
      <div style={{ ...typeCss(one.spec, one.size), color: color ?? k.pal.ink }}>{one.text}</div>
    </div>
  );
  if (bare) return <div style={{ ...enter(k.f, at, { rise: 12, blur: 0, from: 1 }), ...style }}>{label}</div>;
  return (
    <Pane k={k} at={at} pill pad={`${Math.round(size * 0.42)}px ${padX}px`} enterOpts={{ rise: 14, blur: 8, from: 0.98 }} style={style}>
      {label}
    </Pane>
  );
};

// ---------------------------------------------------------------------------
// Orb: a sphere of glass (mid-depth object and the icon's home).
// ---------------------------------------------------------------------------
export const Orb: React.FC<{
  pal: GlassPalette;
  size: number;
  /** Light and deep body colours (default: accent over the first field). */
  tint?: string;
  tint2?: string;
  /** 0..1 outer glow (0 when the orb is clipped behind a pane: use OrbGlow). */
  glow?: number;
  style?: React.CSSProperties;
  children?: React.ReactNode;
}> = ({ pal, size, tint, tint2, glow = 0.5, style, children }) => {
  const a = tint ?? pal.accent;
  const b = tint2 ?? pal.fields[0];
  // On a light palette the accent is a dark ink (it has to carry text); the
  // orb leans further toward the field colour so it stays a jewel, not a stone.
  const top = mix(a, "#ffffff", pal.dark ? 0.12 : 0.7);
  const mid = mix(a, b, pal.dark ? 0.62 : 0.54);
  const deep = pal.dark ? mix(b, pal.base, 0.55) : mix(b, pal.shadow, 0.22);
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        position: "relative",
        flexShrink: 0,
        background: [
          `radial-gradient(circle at 30% 23%, ${rgba("#ffffff", 0.95)} 0%, ${rgba("#ffffff", 0.34)} 6%, ${rgba("#ffffff", 0)} 19%)`,
          `radial-gradient(circle at 66% 92%, ${rgba(mix(a, "#ffffff", 0.3), pal.dark ? 0.6 : 0.8)} 0%, ${rgba(a, 0)} 42%)`,
          `radial-gradient(circle at 36% 28%, ${rgba(top, 0.96)} 0%, ${rgba(mid, 0.94)} 48%, ${rgba(deep, 0.96)} 100%)`,
        ].join(", "),
        boxShadow: [
          `inset 0 0 0 1.5px ${rgba("#ffffff", pal.dark ? 0.26 : 0.75)}`,
          `inset 0 ${(-size * 0.05).toFixed(1)}px ${(size * 0.14).toFixed(1)}px ${rgba(pal.dark ? pal.shadow : deep, pal.dark ? 0.5 : 0.25)}`,
          `0 ${(size * 0.16).toFixed(1)}px ${(size * 0.3).toFixed(1)}px ${(-size * 0.08).toFixed(1)}px ${rgba(pal.shadow, pal.dark ? 0.7 : 0.35)}`,
          ...(glow > 0 ? [`0 0 ${(size * 0.5).toFixed(1)}px ${rgba(a, (pal.dark ? 0.4 : 0.3) * glow)}`] : []),
        ].join(", "),
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        ...style,
      }}
    >
      {children}
    </div>
  );
};

/** The soft light around an orb, as its own layer: behind a pane it is what
 * the glass lets through. */
export const OrbGlow: React.FC<{ pal: GlassPalette; size: number; colour?: string; strength?: number; style?: React.CSSProperties }> = ({ pal, size, colour, strength = 1, style }) => {
  const c = glowColour(pal, colour ?? pal.accent);
  const a = Math.min(1, glowAlpha(pal) * strength);
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        background: `radial-gradient(circle, ${rgba(c, a)} 0%, ${rgba(c, a * 0.7)} 30%, ${rgba(c, a * 0.25)} 52%, ${rgba(c, 0)} 70%)`,
        pointerEvents: "none",
        ...style,
      }}
    />
  );
};

/** clip-path that keeps everything EXCEPT a pane (a rounded rect at the
 * box's origin): an object tucked behind glass is drawn sharp only where it
 * clears the pane's edge. */
export const outsidePane = (w: number, r: number, h = 4000) =>
  `path(evenodd, "M -3000 -3000 H 6000 V 9000 H -3000 Z M ${r} 0 H ${w - r} A ${r} ${r} 0 0 1 ${w} ${r} V ${h} H 0 V ${r} A ${r} ${r} 0 0 1 ${r} 0 Z")`;

/** Line icon from the engine's set; strokes draw on with `draw` (0..1). */
export const LineIcon: React.FC<{ name: string; size: number; color: string; draw: number; width?: number }> = ({ name, size, color, draw, width = 1.5 }) => {
  const paths = ICONS[name] ?? ICONS.node;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ overflow: "visible" }}>
      {paths.map((d, i) => {
        const p = clamp(draw * (1 + 0.25 * (paths.length - 1)) - i * 0.25);
        return <path key={i} d={d} pathLength={1} stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={1} strokeDashoffset={1 - p} opacity={p > 0 ? 1 : 0} />;
      })}
    </svg>
  );
};

// ---------------------------------------------------------------------------
// Ring gauge
// ---------------------------------------------------------------------------
export interface RingProps {
  pal: GlassPalette;
  /** Unique id for the gradient. */
  id: string;
  size: number;
  stroke: number;
  /** 0..1 of the drawable span that is lit. */
  value: number;
  /** Closed ring, or a 270-degree arc open at the bottom. */
  form: "full" | "arc";
  /** Unlabelled ticks around the outside (0 = none). */
  ticks?: number;
  /** Split the span into this many segments, `lit` of them on. */
  segments?: number;
  lit?: number;
  /** 0..1 extra glow (a landing pulse). */
  glow?: number;
  /** 0..1 how much of the track and ticks has drawn in. */
  shown?: number;
  style?: React.CSSProperties;
}

export const Ring: React.FC<RingProps> = ({ pal, id, size, stroke, value, form, ticks = 0, segments = 0, lit = 0, glow = 0, shown = 1, style }) => {
  const tickLen = ticks ? 14 : 0;
  const tickGap = ticks ? 16 : 0;
  const r = size / 2 - stroke / 2 - tickLen - tickGap;
  const c = size / 2;
  const C = 2 * Math.PI * r;
  const span = form === "arc" ? 0.75 : 1;
  const start = form === "arc" ? 135 : -90;
  const trackColour = rgba(pal.ink, pal.dark ? 0.14 : 0.12);
  const v = clamp(value);
  const head = start + 360 * span * v;
  const rad = (deg: number) => (deg * Math.PI) / 180;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ overflow: "visible", ...style }}>
      <defs>
        <linearGradient id={id} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor={pal.accent2} />
          <stop offset="1" stopColor={pal.accent} />
        </linearGradient>
      </defs>
      {ticks > 0 &&
        Array.from({ length: ticks + (form === "arc" ? 1 : 0) }, (_, i) => {
          const frac = i / ticks;
          const ang = rad(start + 360 * span * frac);
          const r0 = r + stroke / 2 + tickGap;
          const major = i % 5 === 0;
          const r1 = r0 + (major ? tickLen : tickLen * 0.55);
          const on = frac <= v + 0.0001 && v > 0;
          const vis = clamp(shown * 1.6 - frac * 0.6);
          return (
            <line key={i} x1={c + Math.cos(ang) * r0} y1={c + Math.sin(ang) * r0} x2={c + Math.cos(ang) * r1} y2={c + Math.sin(ang) * r1}
              stroke={on ? pal.accent : pal.ink} strokeOpacity={(on ? 0.9 : pal.dark ? 0.26 : 0.24) * vis} strokeWidth={major ? 3 : 2} strokeLinecap="round" />
          );
        })}
      {segments > 0 ? (
        Array.from({ length: segments }, (_, i) => {
          const gapDeg = segments > 1 ? Math.min(7, 150 / segments) : 0;
          const each = (360 * span) / segments;
          const a0 = start + i * each + gapDeg / 2;
          const sweepDeg = each - gapDeg;
          const on = i < lit;
          const len = (C * sweepDeg) / 360;
          return (
            <circle key={i} cx={c} cy={c} r={r} fill="none" stroke={on ? `url(#${id})` : trackColour} strokeWidth={stroke} strokeLinecap="round"
              strokeDasharray={`${Math.max(0.01, len * clamp(shown * 1.4 - (i / segments) * 0.4))} ${C}`} transform={`rotate(${a0} ${c} ${c})`} />
          );
        })
      ) : (
        <>
          <circle cx={c} cy={c} r={r} fill="none" stroke={trackColour} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${C * span * clamp(shown)} ${C}`} transform={`rotate(${start} ${c} ${c})`} />
          {v > 0.001 && (
            <circle cx={c} cy={c} r={r} fill="none" stroke={`url(#${id})`} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${Math.max(0.01, C * span * v)} ${C}`} transform={`rotate(${start} ${c} ${c})`}
              style={{ filter: `drop-shadow(0 0 ${(10 + glow * 18).toFixed(1)}px ${rgba(pal.accent, 0.45 + glow * 0.4)})` }} />
          )}
          {v > 0.001 && (
            <circle cx={c + Math.cos(rad(head)) * r} cy={c + Math.sin(rad(head)) * r} r={stroke * 0.3} fill={pal.dark ? "#ffffff" : pal.onAccent} fillOpacity={0.95} />
          )}
        </>
      )}
    </svg>
  );
};

// ---------------------------------------------------------------------------
// Bloom: a soft light that opens behind a moment and settles to a glow.
// ---------------------------------------------------------------------------
export const Bloom: React.FC<{ pal: GlassPalette; f: number; at: number; size: number; x: number; y: number; strength?: number }> = ({ pal, f, at, size, x, y, strength = 1 }) => {
  if (f < at) return null;
  const open = arrive(f, at, U * 2);
  const flash = ring(f, at, 0.1);
  // Opens bright, then settles to the level the contrast pairs are checked at.
  const steady = bloomAlpha(pal);
  const peak = pal.dark ? 0.6 : 0.95;
  const a = (steady + (peak * strength - steady) * flash) * clamp(open * 3);
  const s = 0.55 + 0.45 * open;
  const core = bloomColour(pal);
  // On a light palette the accent is a dark ink: a rim of it would read as a
  // stain, so the light simply thins out.
  const rim = pal.dark ? pal.accent : mix(pal.accent, "#ffffff", 0.86);
  return (
    <div
      style={{
        position: "absolute",
        left: x - size / 2,
        top: y - size / 2,
        width: size,
        height: size,
        borderRadius: "50%",
        transform: `scale(${s.toFixed(4)})`,
        background: `radial-gradient(circle, ${rgba(core, a)} 0%, ${rgba(core, a * 0.8)} 16%, ${rgba(rim, a * (pal.dark ? 0.42 : 0.5))} 40%, ${rgba(rim, 0)} 70%)`,
        pointerEvents: "none",
      }}
    />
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
