// styles/neon/kit.tsx — primitives of the Neon style: the light (ignition,
// power, hum), fitted type, lit tube text, painted lettering, the backlit
// plate, drawn-on tube paths and the light a sign throws on the wall.
//
// TEXT SAFETY (AI_CONTEXT Pain Point 6): every string goes through the
// engine's whole-word fitter and each returned line is ONE nowrap block, so
// a word can never split. Nothing here wraps by CSS.
import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { mix, rgba } from "../../engine/color";
import { face, faceCss, type Face } from "../../engine/fonts";
import { useVoiceLevel } from "../../engine/fx";
import { clamp, hash } from "../../engine/rng";
import { COLUMN_W, SAFE } from "../../engine/safe";
import { fitLines, fitOneLine, textWidth, type Fit } from "../../engine/text";
import { EASE } from "../../engine/timeline";
import { PLATE_ALPHA, coreOf, plateOf, type Align, type NeonLook, type NeonPalette } from "./look";

// ---------------------------------------------------------------------------
// Motion language (look.ts header)
// ---------------------------------------------------------------------------
/** Base unit, frames. */
export const U = 9;
/** Stagger between tubes, frames. */
export const STAG = 3;
const CLAMP = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/** 0 -> 1 on the arrival curve cubic-bezier(0.16, 1, 0.3, 1). */
export const arrive = (f: number, at: number, dur = U) => interpolate(f, [at, at + dur], [0, 1], { ...CLAMP, easing: EASE.out });
/** 0 -> 1 on the travel curve, for things that cross. */
export const travel = (f: number, a: number, b: number) => interpolate(f, [a, b], [0, 1], { ...CLAMP, easing: EASE.inOut });
/** A decaying pulse after `at` (0 before). */
export const ring = (f: number, at: number, k = 0.12) => (f < at ? 0 : Math.exp(-(f - at) * k));

// ---------------------------------------------------------------------------
// Light
// ---------------------------------------------------------------------------
/** Ignition patterns: 2-3 flickers in six frames, then steady. A dip never
 * goes fully dark and the wash on the wall ramps smoothly underneath, so a
 * flicker is a small, local change — never a full-frame flash. */
const FLICKER: number[][] = [
  [0.85, 0.14, 1, 0.3, 1, 1],
  [0.5, 1, 0.18, 0.28, 1, 1],
  [1, 0.22, 0.8, 1, 0.34, 1],
];
/** Frames an ignition takes. */
export const IGNITE = 6;

/** Intensity of a tube that ignites at `at` (0 before, 1 from at + 6). */
export function ignite(f: number, at: number, salt: number): number {
  const t = Math.floor(f - at);
  if (t < 0) return 0;
  if (t >= IGNITE) return 1;
  const p = FLICKER[Math.floor(hash(salt, 7) * FLICKER.length) % FLICKER.length];
  return p[t];
}

/** Frames a power-down takes at the end of a scene. */
export const POWER = 7;
const POWER_DOWN = [1, 0.45, 0.92, 0.5, 0.26, 0.1, 0];

/** Power of a scene's signs: 1, then a stutter down to 0 over the last
 * POWER frames before `end`. */
export function powerAt(f: number, end: number): number {
  const t = Math.floor(f - (end - POWER));
  if (t < 0) return 1;
  if (t >= POWER) return 0;
  return POWER_DOWN[t];
}

/** The scene's power, set by the stage's wrap (1 when lit). */
export const PowerContext = React.createContext(1);
/** Progress of a dive through a counter out of this scene (0 when none):
 * the floor's pool of light leaves first, so its seam with the wall never
 * floats across the frame as the sign grows. */
export const DiveContext = React.createContext(0);

export interface Kit {
  look: NeonLook;
  pal: NeonPalette;
  display: Face;
  label: Face;
  /** Scene-local frame. */
  f: number;
  /** Scene power, 0..1. */
  power: number;
  /** Glow gain of the main sign: hums with the narrator's voice. */
  hum: number;
}

/** A kit for pure layout math (no frame, full power): layout.ts uses it so
 * the stage can know where a scene puts its headline. */
export const kitOf = (look: NeonLook): Kit => ({
  look,
  pal: look.palette,
  display: face(look.pairing.display),
  label: face(look.pairing.label),
  f: 0,
  power: 1,
  hum: 1,
});

export const useKit = (look: NeonLook): Kit => {
  const f = useCurrentFrame();
  const power = React.useContext(PowerContext);
  const level = useVoiceLevel();
  // A slow mains hum under the voice, a few percent.
  const mains = 0.03 * Math.sin((f / 30) * Math.PI * 2 * 0.7 + look.phase * Math.PI * 2);
  return {
    look,
    pal: look.palette,
    display: face(look.pairing.display),
    label: face(look.pairing.label),
    f,
    power,
    hum: 1 + 0.32 * look.buzz * level + mains,
  };
};

/** Wall/floor line, px from the top: just under the content column. */
export const HORIZON = 1318;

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
  justify?: "center" | "flex-start" | "flex-end" | "space-between";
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

export const sideOf = (look: NeonLook) => (look.align === "center" ? "center" : "flex-start");

// ---------------------------------------------------------------------------
// Type
// ---------------------------------------------------------------------------
/** display: the tubes. label: painted lettering. caps: painted labels in
 * capitals. num: numbers in tubes (tabular). */
export type Role = "display" | "label" | "caps" | "num";

export interface RoleSpec {
  face: Face;
  track: number;
  lh: number;
  upper: boolean;
  tabular: boolean;
}

export const roleOf = (k: Kit, role: Role): RoleSpec => {
  const p = k.look.pairing;
  if (role === "display")
    return {
      face: k.display,
      track: p.track,
      lh: p.lh,
      upper: false,
      tabular: false,
    };
  if (role === "num")
    return {
      face: k.display,
      track: p.track,
      lh: 1,
      upper: false,
      tabular: true,
    };
  if (role === "caps")
    return {
      face: k.label,
      track: p.caps,
      lh: 1.2,
      upper: true,
      tabular: false,
    };
  return { face: k.label, track: 0, lh: 1.28, upper: false, tabular: false };
};

export interface FitOpts {
  maxW: number;
  base: number;
  min?: number;
  maxLines: number;
}

export interface Fitted extends Fit {
  spec: RoleSpec;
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
  const width = fit.lines.reduce((w, ln) => Math.max(w, textWidth(ln, spec.face.m, size, spec.track, spec.tabular)), 0);
  return { ...fit, spec, width, height: fit.lines.length * size * spec.lh };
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

/** Height a text block will take (0 for an empty slot). */
export const blockH = (k: Kit, role: Role, text: string, o: FitOpts) => (text ? fitRole(k, role, text, o).height : 0);

/** One-line fit in a role. */
export function fitOne(k: Kit, role: Role, text: string, maxW: number, base: number): { size: number; text: string; width: number; spec: RoleSpec } {
  const spec = roleOf(k, role);
  const str = (spec.upper ? text.toUpperCase() : text).trim().split(/\s+/).filter(Boolean).join(" ");
  const size = fitOneLine(str, spec.face.m, {
    maxW,
    base,
    trackingEm: spec.track,
    tabular: spec.tabular,
  });
  return {
    size,
    text: str,
    width: textWidth(str, spec.face.m, size, spec.track, spec.tabular),
    spec,
  };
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
// Lit tubes
// ---------------------------------------------------------------------------
/** Bare glass: a tube that is off still shows, faintly, in its own colour. */
const glassOf = (pal: NeonPalette, tube: string) => mix(pal.wall, tube, 0.22);

/** Colour of a tube's core at intensity i (bare glass at 0). */
export const coreAt = (pal: NeonPalette, tube: string, i: number) => (i >= 0.999 ? coreOf(tube) : mix(glassOf(pal, tube), coreOf(tube), clamp(i)));

/** The glow of a lit tube as text-shadow layers, scaled to the type size. */
export function glowShadow(tube: string, i: number, size: number, gain = 1): string | undefined {
  if (i <= 0.01) return undefined;
  const g = clamp(i * gain, 0, 1.4);
  const r = (k: number, cap: number) => Math.min(cap, Math.max(1, size * k)).toFixed(1);
  return [
    `0 0 ${r(0.02, 4)}px ${rgba(coreOf(tube), 0.85 * clamp(i))}`,
    `0 0 ${r(0.06, 10)}px ${rgba(tube, Math.min(1, 0.95 * g))}`,
    `0 0 ${r(0.16, 26)}px ${rgba(tube, Math.min(1, 0.7 * g))}`,
    `0 0 ${r(0.36, 64)}px ${rgba(tube, Math.min(1, 0.42 * g))}`,
  ].join(", ");
}

/** CSS for tube lettering at intensity i: solid letters, or hollow ones
 * (a core stroke) for display sizes. */
export function tubeCss(pal: NeonPalette, tube: string, i: number, size: number, hollow = false, gain = 1): React.CSSProperties {
  const core = coreAt(pal, tube, i);
  if (hollow) {
    return {
      color: "transparent",
      WebkitTextStroke: `${Math.max(2.5, size * 0.034).toFixed(2)}px ${core}`,
      textShadow: glowShadow(tube, i, size, gain),
    } as React.CSSProperties;
  }
  return { color: core, textShadow: glowShadow(tube, i, size, gain) };
}

export interface SignProps {
  k: Kit;
  lines: string[];
  spec: RoleSpec;
  size: number;
  tube: string;
  /** Frame the first line ignites. */
  at: number;
  align?: Align;
  /** Glow gain on top of the intensity (the main sign hums). */
  main?: boolean;
  /** Hollow tubes (display sizes only). */
  hollow?: boolean;
  /** Second tube colour for the key word (index among all words). */
  keyWord?: number;
  keyTube?: string;
  /** Salt for the flicker pattern. */
  salt?: number;
  style?: React.CSSProperties;
}

/** Lines of tube lettering. Each line is one tube: it ignites STAG frames
 * after the one above. */
export const Sign: React.FC<SignProps> = ({ k, lines, spec, size, tube, at, align = "left", main, hollow, keyWord = -1, keyTube, salt = 0, style }) => {
  const gain = main ? k.hum : 1;
  let seen = 0;
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: align === "center" ? "center" : "flex-start",
        ...style,
      }}
    >
      {lines.map((line, li) => {
        const i = ignite(k.f, at + li * STAG, salt + li * 31) * k.power;
        const words = line.split(" ");
        const first = seen;
        seen += words.length;
        const hit = keyWord >= first && keyWord < seen ? keyWord - first : -1;
        const css = typeCss(spec, size);
        if (hit < 0 || !keyTube) {
          return (
            <div key={li} style={{ ...css, ...tubeCss(k.pal, tube, i, size, hollow, gain) }}>
              {line}
            </div>
          );
        }
        const ki = ignite(k.f, at + li * STAG + STAG, salt + 97) * k.power;
        const before = words.slice(0, hit).join(" ");
        const after = words.slice(hit + 1).join(" ");
        return (
          <div key={li} style={css}>
            {before ? <span style={tubeCss(k.pal, tube, i, size, hollow, gain)}>{`${before} `}</span> : null}
            <span style={tubeCss(k.pal, keyTube, ki, size, hollow, gain)}>{words[hit]}</span>
            {after ? <span style={tubeCss(k.pal, tube, i, size, hollow, gain)}>{` ${after}`}</span> : null}
          </div>
        );
      })}
    </div>
  );
};

/** Fit and draw a sign in one go. */
export const SignText: React.FC<
  Omit<SignProps, "lines" | "spec" | "size"> & {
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
  return <Sign {...rest} lines={fit.lines} spec={fit.spec} size={fit.size} />;
};

// ---------------------------------------------------------------------------
// Painted lettering (no glow: the small copy, legible first)
// ---------------------------------------------------------------------------
export interface PaintProps {
  k: Kit;
  role?: Role;
  text: string;
  at: number;
  maxW: number;
  base: number;
  min?: number;
  maxLines: number;
  color?: string;
  align?: Align;
  maxH?: number;
  style?: React.CSSProperties;
}

/** Fitted painted text: lines fade up with the stagger (paint does not
 * flicker; it is lit by the signs around it). */
export const Paint: React.FC<PaintProps> = ({ k, role = "label", text, at, maxW, base, min, maxLines, color, align = "left", maxH, style }) => {
  if (!text) return null;
  const fit = fitBlock(k, role, text, { maxW, base, min, maxLines }, maxH);
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: align === "center" ? "center" : "flex-start",
        ...style,
      }}
    >
      {fit.lines.map((ln, i) => {
        const p = arrive(k.f, at + i * STAG, U);
        return (
          <div
            key={i}
            style={{
              ...typeCss(fit.spec, fit.size),
              color: color ?? k.pal.paint,
              opacity: p,
              transform: `translate3d(0, ${((1 - p) * 10).toFixed(2)}px, 0)`,
            }}
          >
            {ln}
          </div>
        );
      })}
    </div>
  );
};

/** A small painted label in capitals, with a lit dot before it. */
export const Label: React.FC<{
  k: Kit;
  text: string;
  at: number;
  tube: string;
  maxW?: number;
  size?: number;
  color?: string;
  style?: React.CSSProperties;
}> = ({ k, text, at, tube, maxW = COL.w, size = 30, color, style }) => {
  if (!text) return null;
  const dotD = Math.round(size * 0.5);
  const one = fitOne(k, "caps", text, maxW - dotD - 18, size);
  const p = arrive(k.f, at, U);
  const i = ignite(k.f, at, 501) * k.power;
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 18,
        opacity: p,
        ...style,
      }}
    >
      <div
        style={{
          width: dotD,
          height: dotD,
          borderRadius: "50%",
          flexShrink: 0,
          background: coreAt(k.pal, tube, i),
          boxShadow: i > 0.01 ? `0 0 ${Math.round(dotD * 0.6)}px ${rgba(tube, 0.9 * i)}, 0 0 ${dotD * 2}px ${rgba(tube, 0.5 * i)}` : undefined,
        }}
      />
      <div
        style={{
          ...typeCss(one.spec, one.size),
          color: color ?? k.pal.paint,
          marginRight: `-${one.spec.track}em`,
        }}
      >
        {one.text}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// The backlit plate (a lightbox): body copy sits on it
// ---------------------------------------------------------------------------
export interface PlateProps {
  k: Kit;
  at: number;
  tube: string;
  w?: number;
  pad?: number | string;
  radius?: number;
  /** Fill the plate with a little of the tube colour (a lit panel). */
  tint?: number;
  style?: React.CSSProperties;
  children?: React.ReactNode;
}

/** A dark acrylic panel with a tube edge: arrives on the arrival curve, its
 * edge ignites. Dense enough that body copy always reads on it. */
export const Plate: React.FC<PlateProps> = ({ k, at, tube, w, pad = 44, radius = 26, tint = 0, style, children }) => {
  const p = arrive(k.f, at, U);
  const i = ignite(k.f, at + 2, at * 13 + 5) * k.power;
  const base = plateOf(k.pal);
  const fill = tint > 0 ? mix(base, tube, tint) : base;
  return (
    <div
      style={{
        position: "relative",
        width: w,
        boxSizing: "border-box",
        padding: pad,
        borderRadius: radius,
        background: rgba(fill, PLATE_ALPHA),
        border: `3px solid ${coreAt(k.pal, tube, i)}`,
        boxShadow: i > 0.01 ? `0 0 10px ${rgba(tube, 0.8 * i)}, 0 0 34px ${rgba(tube, 0.4 * i)}, inset 0 0 18px ${rgba(tube, 0.3 * i)}` : undefined,
        opacity: p,
        transform: `translate3d(0, ${((1 - p) * 26).toFixed(2)}px, 0)`,
        ...style,
      }}
    >
      {children}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Tube paths (frames, rules, bars): layered strokes, drawn on
// ---------------------------------------------------------------------------
/** Stroke layers of a tube: wide faint glow to the white-hot core. */
const LAYERS: [number, number, "tube" | "core"][] = [
  [7, 0.1, "tube"],
  [3.6, 0.22, "tube"],
  [1.8, 0.75, "tube"],
  [1, 1, "core"],
];

export interface TubeProps {
  k: Kit;
  /** Path data in the SVG's own units. */
  d: string;
  w: number;
  h: number;
  /** viewBox, default `0 0 w h`. */
  viewBox?: string;
  tube: string;
  /** Core stroke width in viewBox units. */
  stroke: number;
  /** Intensity (ignite x power). */
  i: number;
  /** Drawn share, 0..1. */
  draw?: number;
  gain?: number;
  style?: React.CSSProperties;
}

/** A tube bent to a path: the glow is wide strokes under the core (no
 * filters). Draws on along its length. */
export const Tube: React.FC<TubeProps> = ({ k, d, w, h, viewBox, tube, stroke, i, draw = 1, gain = 1, style }) => {
  if (draw <= 0) return null;
  const dash = draw >= 1 ? undefined : `${draw.toFixed(4)} 1`;
  return (
    <svg width={w} height={h} viewBox={viewBox ?? `0 0 ${w} ${h}`} style={{ overflow: "visible", ...style }}>
      {LAYERS.map(([m, a, which], j) => {
        if (which === "tube" && i <= 0.01) return null;
        const colour = which === "core" ? coreAt(k.pal, tube, i) : rgba(tube, Math.min(1, a * i * gain));
        return <path key={j} d={d} pathLength={1} fill="none" stroke={colour} strokeWidth={stroke * m} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={dash} />;
      })}
    </svg>
  );
};

/** A rounded rectangle path inset by half a stroke. */
export const roundRect = (w: number, h: number, r: number, inset = 0) => {
  const x = inset;
  const y = inset;
  const W = w - inset * 2;
  const H = h - inset * 2;
  const R = Math.min(r, W / 2, H / 2);
  return `M ${x + R} ${y} H ${x + W - R} A ${R} ${R} 0 0 1 ${x + W} ${y + R} V ${y + H - R} A ${R} ${R} 0 0 1 ${x + W - R} ${y + H} H ${x + R} A ${R} ${R} 0 0 1 ${x} ${y + H - R} V ${y + R} A ${R} ${R} 0 0 1 ${x + R} ${y} Z`;
};

// ---------------------------------------------------------------------------
// The light a sign throws on the wall
// ---------------------------------------------------------------------------
/** A soft wash of tube light on the wall behind a sign, and its pool on the
 * wet floor below the horizon (the floor's reflection of the sign). It
 * ramps smoothly (it never flickers with the tube), and dies with the power. */
export const Wash: React.FC<{
  k: Kit;
  tube: string;
  at: number;
  x?: number;
  y?: number;
  rx?: number;
  ry?: number;
  strength?: number;
}> = ({ k, tube, at, x = 540, y = COL.cy, rx = 760, ry = 620, strength = 1 }) => {
  const a = k.look.wash * strength * arrive(k.f, at, U * 2) * Math.min(1, k.power * 1.4);
  if (a <= 0.002) return null;
  const dive = React.useContext(DiveContext);
  const pool = Math.min(0.5, a * k.look.reflect * 2.6) * clamp(1 - dive * 5);
  return (
    <>
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: SAFE.W,
          height: HORIZON,
          background: `radial-gradient(ellipse ${rx}px ${ry}px at ${x}px ${y}px, ${rgba(tube, a)} 0%, ${rgba(tube, a * 0.72)} 30%, ${rgba(tube, a * 0.3)} 62%, ${rgba(tube, 0)} 100%)`,
        }}
      />
      {pool > 0.002 && (
        <div
          style={{
            position: "absolute",
            left: 0,
            top: HORIZON,
            width: SAFE.W,
            height: SAFE.H - HORIZON,
            background: [
              `radial-gradient(ellipse ${Math.round(rx * 0.5)}px 210px at ${x}px 0px, ${rgba(tube, pool)} 0%, ${rgba(tube, pool * 0.55)} 35%, ${rgba(tube, 0)} 100%)`,
              `radial-gradient(ellipse ${Math.round(rx * 0.95)}px 90px at ${x}px 0px, ${rgba(tube, pool * 0.7)} 0%, ${rgba(tube, 0)} 100%)`,
            ].join(", "),
          }}
        />
      )}
    </>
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
  return {
    value,
    decimals: m[1] ? m[1].length - 1 : 0,
    grouped: s.includes(","),
  };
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
