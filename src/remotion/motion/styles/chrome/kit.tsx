// styles/chrome/kit.tsx — primitives of the Chrome style: the arrival curve,
// metal type (bevel, reflection, light sweep), glints, polished plates and
// coins, cylinders, the studio, and the few shapes the scenes draw.
//
// TEXT SAFETY (AI_CONTEXT Pain Point 6): every string goes through the
// engine's whole-word fitter and each returned line is ONE nowrap block, so
// a word can never split. Arrivals move whole lines and blocks; the metal
// layers are copies of the same nowrap lines stacked exactly.
import React from "react";
import { Easing, useCurrentFrame } from "remotion";
import { face, faceCss, type Face } from "../../engine/fonts";
import { clamp, hash } from "../../engine/rng";
import { COLUMN_W, SAFE } from "../../engine/safe";
import { fitLines, fitOneLine, textWidth, type Fit } from "../../engine/text";
import { COPY, INK, type ChromeLook } from "./look";

// ---------------------------------------------------------------------------
// Motion language (look.ts header)
// ---------------------------------------------------------------------------
/** Base unit, frames. */
export const U = 10;
/** Stagger, frames. */
export const STAG = 3;
/** The curve: cubic-bezier(0.16, 1, 0.3, 1). */
export const CURVE = Easing.bezier(0.16, 1, 0.3, 1);
/** Frames a light sweep takes to cross. */
export const SWEEP = 20;
/** Frames a glint lives. */
export const GLINT = 12;

/** Progress of an arrival from `at` over `dur` frames, eased. */
export function arriveP(f: number, at: number, dur = U): number {
  if (f <= at) return 0;
  const t = (f - at) / dur;
  return t >= 1 ? 1 : CURVE(t);
}
export const arrived = (at: number, dur = U) => at + dur;

/** An arrival: hidden before `at`, then it rises `dy` px into place and
 * fades up over its first four frames. */
export function arriveCss(f: number, at: number, dy = 36, dur = U): React.CSSProperties {
  if (f < at) return { visibility: "hidden" };
  const p = arriveP(f, at, dur);
  if (p >= 1) return {};
  return { transform: `translateY(${((1 - p) * dy).toFixed(2)}px)`, opacity: Math.min(1, (f - at + 1) / 4) };
}

/** A grow from `from`x its size about its centre (plates, coins, bars). */
export function growCss(f: number, at: number, from = 0.86, dur = U): React.CSSProperties {
  if (f < at) return { visibility: "hidden" };
  const p = arriveP(f, at, dur);
  if (p >= 1) return {};
  return { transform: `scale(${(from + (1 - from) * p).toFixed(4)})`, opacity: Math.min(1, (f - at + 1) / 4) };
}

// ---------------------------------------------------------------------------
// Kit
// ---------------------------------------------------------------------------
export interface Kit {
  look: ChromeLook;
  display: Face;
  num: Face;
  copy: Face;
  label: Face;
  accent: string;
  /** Scene-local frame. */
  f: number;
}

export const kitOf = (look: ChromeLook, f = 0): Kit => ({
  look,
  display: face(look.pairing.display),
  num: face(look.pairing.num),
  copy: face(look.pairing.copy),
  label: face(look.pairing.label),
  accent: look.accent.hex,
  f,
});

export const useKit = (look: ChromeLook): Kit => kitOf(look, useCurrentFrame());

/** The content area, px. */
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

/** Absolute placement, stage px. */
export const At: React.FC<{ x?: number; y: number; w?: number; h?: number; children?: React.ReactNode; style?: React.CSSProperties }> = ({ x, y, w, h, children, style }) => (
  <div style={{ position: "absolute", left: x, top: y, width: w, height: h, ...style }}>{children}</div>
);

// ---------------------------------------------------------------------------
// The studio
// ---------------------------------------------------------------------------
/** The dark studio: a soft spotlight high in the frame and a spot of light
 * on the floor that drifts a little over the video (global frame). */
export const Studio: React.FC<{ look: ChromeLook; t: number }> = ({ look, t }) => {
  const s = look.studio;
  const dx = Math.sin((t / 300) * Math.PI * 2) * 4;
  return (
    <>
      <div style={{ position: "absolute", inset: 0, background: `radial-gradient(ellipse 95% 62% at ${(50 + dx).toFixed(2)}% 36%, ${s.center} 0%, ${s.edge} 100%)` }} />
      <div style={{ position: "absolute", inset: 0, background: `radial-gradient(ellipse 58% 9% at ${(50 - dx).toFixed(2)}% 84%, rgba(255,255,255,0.07) 0%, rgba(255,255,255,0) 100%)` }} />
    </>
  );
};

// ---------------------------------------------------------------------------
// Type
// ---------------------------------------------------------------------------
export type Role = "display" | "num" | "copy" | "label";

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
  if (role === "num") return { face: k.num, track: 0, lh: 1.1, upper: true, tabular: true };
  if (role === "label") return { face: k.label, track: 0.12, lh: 1.2, upper: true, tabular: false };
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

// ---------------------------------------------------------------------------
// Metal
// ---------------------------------------------------------------------------
/** The reflection: a sky falling to a hard horizon, then a dark ground
 * brightening toward the floor. The gradient is 160% of a line box tall; at
 * METAL_Y the horizon sits across the middle of the capitals, and arriving
 * type starts from 0% (the horizon low) and slides it up. */
export const METAL_SIZE = "100% 160%";
export const METAL_Y = 0.41;
/** Metal type smaller than this gets the soft reflection. */
export const SOFT_BELOW = 60;
export const metalGradient = (look: ChromeLook, angle = 180, soft = false) => {
  const s = look.metal.stops;
  // Under ~60px a hard horizon reads as a strikethrough: small metal gets a
  // soft one.
  if (soft) return `linear-gradient(${angle}deg, ${s[0]} 0%, ${s[1]} 36%, ${s[2]} 52%, ${s[4]} 70%, ${s[3]} 88%, ${s[5]} 100%)`;
  return `linear-gradient(${angle}deg, ${s[0]} 0%, ${s[1]} 47%, ${s[2]} 48.5%, ${s[4]} 68%, ${s[3]} 86%, ${s[5]} 100%)`;
};

/** The halo under metal type: toward the studio's black, so it only adds
 * contrast. */
export const METAL_HALO = "drop-shadow(0 3px 12px rgba(0,0,0,0.5))";

/** A fill clipped to the glyphs. The element's own background is clipped
 * away (there is no plate under the glyphs), so the halo is a drop-shadow
 * filter, not a text-shadow; the box is padded so tracking, accents and
 * descenders cannot fall outside the painted area. */
export const clipText = (bg: string, extra?: React.CSSProperties): React.CSSProperties => ({
  backgroundImage: bg,
  WebkitBackgroundClip: "text",
  backgroundClip: "text",
  filter: METAL_HALO,
  color: "transparent",
  WebkitTextFillColor: "transparent",
  paddingTop: "0.1em",
  marginTop: "-0.1em",
  paddingRight: "0.08em",
  marginRight: "-0.08em",
  paddingLeft: "0.03em",
  marginLeft: "-0.03em",
  paddingBottom: "0.12em",
  marginBottom: "-0.12em",
  ...extra,
});

/** A light sweep's band at progress 0..1 (CSS, clipped to text or a box). */
export const sweepBg = (look: ChromeLook) => `linear-gradient(${look.sweep}deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0) 40%, rgba(255,255,255,0.95) 50%, rgba(255,255,255,0) 60%, rgba(255,255,255,0) 100%)`;
const sweepPos = (p: number) => `${(100 - p * 100).toFixed(2)}% 0%`;

/** Sweeps over an element that landed at `land`: one as it settles, and a
 * late second one. Returns the active sweep's progress, or -1. */
export function sweepAt(f: number, land: number, second = 70): number {
  for (const t0 of [land, land + second]) {
    if (f >= t0 && f < t0 + SWEEP) return (f - t0) / SWEEP;
  }
  return -1;
}

export interface MetalProps {
  k: Kit;
  fit: Fitted;
  align?: "left" | "center";
  /** Lines arrive from this frame, one after another; omit to show them
   * with the scene. */
  at?: number;
  stag?: number;
  /** Sweeps start when the block has landed (default: on). */
  sweep?: boolean;
  style?: React.CSSProperties;
}

/** Fitted lines in liquid metal: a bevel below, the reflection, and a light
 * sweep once landed. */
export const Metal: React.FC<MetalProps> = ({ k, fit, align = "left", at, stag = STAG, sweep = true, style }) => {
  const css = typeCss(fit.spec, fit.size);
  const col: React.CSSProperties = { display: "flex", flexDirection: "column", alignItems: align === "center" ? "center" : "flex-start" };
  const bevel = Math.max(2, Math.round(fit.size * 0.045));
  const n = fit.lines.length;
  const land = at === undefined ? -1000 : arrived(at + (n - 1) * stag);
  const sw = sweep ? sweepAt(k.f, land) : -1;
  const lines = (layer: "bevel" | "metal" | "sweep") =>
    fit.lines.map((line, li) => {
      const t = at === undefined ? undefined : at + li * stag;
      const move = t === undefined ? {} : arriveCss(k.f, t);
      const p = t === undefined ? 1 : arriveP(k.f, t, U + 6);
      const fill =
        layer === "bevel"
          ? { color: k.look.metal.bevel }
          : layer === "metal"
          ? clipText(metalGradient(k.look, 180, fit.size < SOFT_BELOW), { backgroundSize: METAL_SIZE, backgroundPosition: `0% ${(p * METAL_Y * 100).toFixed(2)}%`, backgroundRepeat: "no-repeat" })
          : clipText(sweepBg(k.look), { backgroundSize: "300% 100%", backgroundPosition: sweepPos(sw), backgroundRepeat: "no-repeat", filter: "none" });
      return (
        <div key={li} style={{ ...css, ...fill, ...move }}>
          {line}
        </div>
      );
    });
  return (
    <div style={{ position: "relative", ...style }}>
      <div aria-hidden style={{ position: "absolute", inset: 0, ...col, transform: `translateY(${bevel}px)` }}>
        {lines("bevel")}
      </div>
      <div style={{ position: "relative", ...col }}>{lines("metal")}</div>
      {sw >= 0 && (
        <div aria-hidden style={{ position: "absolute", inset: 0, ...col }}>
          {lines("sweep")}
        </div>
      )}
    </div>
  );
};

/** Fitted lines in a flat colour (copy on the studio, type on plates). */
export const Lines: React.FC<{ k: Kit; fit: Fitted; color?: string; align?: "left" | "center"; at?: number; stag?: number; style?: React.CSSProperties }> = ({ k, fit, color = COPY, align = "left", at, stag = STAG, style }) => {
  const css = typeCss(fit.spec, fit.size);
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: align === "center" ? "center" : "flex-start", color, ...style }}>
      {fit.lines.map((line, li) => (
        <div key={li} style={{ ...css, ...(at === undefined ? {} : arriveCss(k.f, at + li * stag, 24)) }}>
          {line}
        </div>
      ))}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Glints: small four-point stars that flare on the metal (never full-frame;
// the scenes space them so there are at most three a second).
// ---------------------------------------------------------------------------
export const Glint: React.FC<{ k: Kit; x: number; y: number; at: number; size?: number }> = ({ k, x, y, at, size = 70 }) => {
  const t = k.f - at;
  if (t < 0 || t >= GLINT) return null;
  const life = Math.sin((t / GLINT) * Math.PI);
  const s = size * (0.35 + 0.65 * life);
  const rot = (t / GLINT) * 45;
  return (
    <div style={{ position: "absolute", left: x - s / 2, top: y - s / 2, width: s, height: s, transform: `rotate(${rot.toFixed(1)}deg)`, opacity: Math.min(1, life * 1.4), pointerEvents: "none" }}>
      <div style={{ position: "absolute", inset: "30%", borderRadius: "50%", background: "radial-gradient(circle, rgba(255,255,255,0.9) 0%, rgba(255,255,255,0) 70%)" }} />
      <svg width={s} height={s} viewBox="0 0 100 100" style={{ position: "absolute", left: 0, top: 0 }}>
        <path d="M50 0 C53 40 60 47 100 50 C60 53 53 60 50 100 C47 60 40 53 0 50 C40 47 47 40 50 0 Z" fill="#ffffff" />
      </svg>
    </div>
  );
};

/** Up to `look.glints` glint times for a scene, spaced at least 14 frames
 * apart from `land` on, inside the scene. */
export function glintTimes(look: ChromeLook, land: number, dur: number, salt: number): number[] {
  const out: number[] = [];
  let t = land + 2;
  for (let i = 0; i < look.glints; i++) {
    if (t + GLINT > dur - 4) break;
    out.push(t);
    t += 14 + Math.floor(hash(look.kindSalt + 71, salt * 7 + i) * 30);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Plates, coins, cylinders
// ---------------------------------------------------------------------------
/** A polished plate (pills, buttons, the caption bar): light metal top to
 * bottom with a bright top edge and a dark lip. */
export const plateCss = (look: ChromeLook, radius: number | string = 999): React.CSSProperties => ({
  background: `linear-gradient(180deg, ${look.metal.plate[0]} 0%, ${look.metal.plate[1]} 100%)`,
  borderRadius: radius,
  boxShadow: "inset 0 2px 0 rgba(255,255,255,0.9), inset 0 -3px 0 rgba(0,0,0,0.22), 0 10px 24px rgba(0,0,0,0.45)",
  color: INK,
});

/** A label: a small plate with the label face in capitals. */
export const Label: React.FC<{ k: Kit; text: string; at: number; maxW: number; size?: number; role?: Role; style?: React.CSSProperties }> = ({ k, text, at, maxW, size = 28, role = "label", style }) => {
  if (!text) return null;
  const padX = Math.round(size * 0.8);
  const one = fitOne(k, role, text, maxW - padX * 2, size);
  return (
    <div style={{ ...plateCss(k.look), ...typeCss(one.spec, one.size), padding: `${Math.round(size * 0.42)}px ${padX}px`, width: "fit-content", ...growCss(k.f, at, 0.8), ...style }}>
      {one.text}
    </div>
  );
};
export const labelH = (size = 28) => Math.round(size * 1.2) + Math.round(size * 0.42) * 2;

/** A metal coin: a disc lit from the upper left with a bright rim. */
export const coinCss = (look: ChromeLook): React.CSSProperties => {
  const s = look.metal.stops;
  return {
    borderRadius: "50%",
    background: `radial-gradient(circle at 34% 28%, ${s[0]} 0%, ${s[1]} 34%, ${s[4]} 62%, ${s[2]} 100%)`,
    boxShadow: `inset 0 0 0 6px ${s[3]}, inset 0 -10px 18px rgba(0,0,0,0.25), 0 24px 50px rgba(0,0,0,0.5)`,
  };
};

/** A vertical cylinder's shading (bars), in the metal or tinted. */
export const cylinder = (look: ChromeLook, dir = 90, tint?: string) => {
  const s = look.metal.stops;
  if (tint) return `linear-gradient(${dir}deg, ${shade(tint, -0.45)} 0%, ${shade(tint, 0.55)} 28%, ${tint} 55%, ${shade(tint, -0.35)} 88%, ${shade(tint, -0.1)} 100%)`;
  return `linear-gradient(${dir}deg, ${s[2]} 0%, ${s[0]} 28%, ${s[1]} 55%, ${s[2]} 88%, ${s[4]} 100%)`;
};

/** Lighten (t > 0, toward white) or darken (t < 0, toward black) a hex. */
export function shade(hex: string, t: number): string {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(t >= 0 ? v + (255 - v) * t : v * (1 + t)));
  return `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

/** A light sweep across a box (plates, coins, bars). */
export const BoxSweep: React.FC<{ k: Kit; land: number; radius?: number | string; second?: number }> = ({ k, land, radius = 0, second = 70 }) => {
  const sw = sweepAt(k.f, land, second);
  if (sw < 0) return null;
  return <div style={{ position: "absolute", inset: 0, borderRadius: radius, backgroundImage: sweepBg(k.look), backgroundSize: "300% 100%", backgroundPosition: sweepPos(sw), backgroundRepeat: "no-repeat", mixBlendMode: "screen", pointerEvents: "none" }} />;
};

// ---------------------------------------------------------------------------
// Shapes (never words)
// ---------------------------------------------------------------------------
/** A fat right-pointing arrow in metal. */
export const Arrow: React.FC<{ k: Kit; size: number; color?: string; style?: React.CSSProperties }> = ({ k, size, color, style }) => {
  const id = `chrome-arrow-${Math.round(size)}`;
  const s = k.look.metal.stops;
  return (
    <svg width={size} height={size * 0.72} viewBox="0 0 100 72" style={{ display: "block", flexShrink: 0, overflow: "visible", ...style }}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={s[0]} />
          <stop offset="0.45" stopColor={s[1]} />
          <stop offset="0.52" stopColor={s[2]} />
          <stop offset="0.56" stopColor={s[3]} />
          <stop offset="1" stopColor={s[4]} />
        </linearGradient>
      </defs>
      <path d="M2 24 H56 V2 L98 36 L56 70 V48 H2 Z" fill={color ?? `url(#${id})`} />
    </svg>
  );
};

/** A fat quote mark in metal. */
export const Quote: React.FC<{ k: Kit; size: number; style?: React.CSSProperties }> = ({ k, size, style }) => {
  const s = k.look.metal.stops;
  return (
    <svg width={size} height={size * 0.8} viewBox="0 0 100 80" style={{ display: "block", flexShrink: 0, overflow: "visible", ...style }}>
      <defs>
        <linearGradient id="chrome-quote" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={s[0]} />
          <stop offset="0.48" stopColor={s[1]} />
          <stop offset="0.55" stopColor={s[2]} />
          <stop offset="0.6" stopColor={s[3]} />
          <stop offset="1" stopColor={s[4]} />
        </linearGradient>
      </defs>
      <path d="M4 42 Q4 6 42 2 V20 Q24 24 24 40 H44 V78 H4 Z M54 42 Q54 6 92 2 V20 Q74 24 74 40 H94 V78 H54 Z" fill="url(#chrome-quote)" />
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

export { clamp, hash, COPY, INK };
