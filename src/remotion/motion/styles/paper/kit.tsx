// styles/paper/kit.tsx — the Paper style's primitives: stepped timing, fitted
// type, the highlighter, torn clippings, drawn marker strokes, the rubber
// stamp, the odometer, and the static paper/ink/halftone textures.
//
// Everything is a pure function of (frame, props, seed). Motion is held on
// twos (see look.ts for the motion language); per-element randomness comes
// from hash(id, n) only, so a torn edge or a marker stroke is fixed for the
// life of its element.
//
// TEXT SAFETY: every text block goes through fitLines / fitOneLine and each
// line is ONE `whiteSpace: nowrap` element. A highlighted run and a typed
// run are spans INSIDE that line, so a word can never split.
import React from "react";
import { useCurrentFrame } from "remotion";
import { face, faceCss, type Face } from "../../engine/fonts";
import { clamp, hash } from "../../engine/rng";
import { fitLines, fitOneLine, textWidth } from "../../engine/text";
import { EASE, prog, stepped } from "../../engine/timeline";
import type { HiShape, PaperLook } from "./look";

// ---------------------------------------------------------------------------
// Timing — one easing, one unit, one stagger, held on twos.
// ---------------------------------------------------------------------------
export const UNIT = 15;
export const STAG = 4;

/** The frame snapped down to a "two". */
export const two = (f: number) => stepped(f, 2);
/** 0 -> 1 over [at, at + dur] on the style's easing, held on twos. */
export const ent = (f: number, at: number, dur: number = UNIT) => prog(two(f), at, at + dur, EASE.inOut);
/** True from the first two at or after `at`. */
export const shown = (f: number, at: number) => two(f) >= at;
/** Per-step rotation wobble in degrees (multiply by what is left of a move). */
export const wob = (f: number, id: number, amp: number) => (hash(two(f) + 4096, id) - 0.5) * 2 * amp;

// ---------------------------------------------------------------------------
// Faces
// ---------------------------------------------------------------------------
export interface Faces {
  display: Face;
  body: Face;
  italic: Face;
  label: Face;
}

export const facesOf = (look: PaperLook): Faces => ({
  display: face(look.type.display),
  body: face(look.type.body),
  italic: face(look.type.italic),
  label: face(look.type.label),
});

/** The pen (margin note). Loaded only by looks that use it. */
export const penFace = (): Face => face("Caveat-700");

// Special Elite's OS/2 table reports heights on a different scale; these are
// its real proportions.
const HEIGHT_FIX: Record<string, { xh: number; cap: number }> = { "SpecialElite-400": { xh: 0.45, cap: 0.62 } };
export const xhOf = (f: Face) => HEIGHT_FIX[f.key]?.xh ?? f.m.xh;
export const capOf = (f: Face) => HEIGHT_FIX[f.key]?.cap ?? f.m.cap;
/** Distance of the baseline from the top of a line box, in em. */
export const baselineEm = (f: Face, lh: number) => (lh - (f.m.asc + f.m.desc)) / 2 + f.m.asc;

// ---------------------------------------------------------------------------
// Static textures (built once; never recomputed per frame)
// ---------------------------------------------------------------------------
const svgUri = (svg: string) => `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
const noiseTile = (size: number, freq: string, octaves: number, seed: number, matrix: string) =>
  svgUri(
    `<svg xmlns='http://www.w3.org/2000/svg' width='${size}' height='${size}'><filter id='n' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='${freq}' numOctaves='${octaves}' seed='${seed}' stitchTiles='stitch'/><feColorMatrix values='${matrix}'/></filter><rect width='${size}' height='${size}' filter='url(#n)'/></svg>`,
  );

/** Fine dark paper grain (black, alpha speckle). */
export const GRAIN_DARK = noiseTile(320, ".85", 2, 7, "0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1.5 0 0 0 -.6");
/** Fine light fibres (white, alpha speckle). */
export const GRAIN_LIGHT = noiseTile(280, ".7", 2, 19, "0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 1.7 0 0 -.82");
/** Slow mottle: the stock is never one flat tone. */
export const MOTTLE = noiseTile(700, ".005", 3, 4, "0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1.1 0 0 0 -.42");
/** Uneven ink for rubber stamps (alpha mask: patchy pressure, dropouts). */
export const INK_MASK = noiseTile(420, ".04", 4, 3, "0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -3.3 0 0 0 2.72");
/** Mild letterpress unevenness for display type (alpha mask, never thin). */
export const INK_SOFT = noiseTile(360, ".09", 3, 11, "0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -1.3 0 0 0 1.62");

const HALFTONES = new Map<string, string>();
/** A true halftone (dot SIZE follows `tone`), as a static SVG image. */
export function halftoneUri(
  key: string,
  w: number,
  h: number,
  pitch: number,
  color: string,
  tone: (u: number, v: number) => number,
  angle = 45,
): string {
  const hit = HALFTONES.get(key);
  if (hit) return hit;
  const a = (angle * Math.PI) / 180;
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  const R = Math.ceil(Math.hypot(w, h) / pitch / 2) + 1;
  let dots = "";
  for (let j = -R; j <= R; j++) {
    for (let i = -R; i <= R; i++) {
      const x = w / 2 + (i * ca - j * sa) * pitch;
      const y = h / 2 + (i * sa + j * ca) * pitch;
      if (x < -pitch || y < -pitch || x > w + pitch || y > h + pitch) continue;
      const r = pitch * 0.66 * Math.sqrt(clamp(tone(x / w, y / h)));
      if (r < 0.6) continue;
      dots += `<circle cx='${x.toFixed(1)}' cy='${y.toFixed(1)}' r='${r.toFixed(1)}'/>`;
    }
  }
  const uri = svgUri(`<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' viewBox='0 0 ${w} ${h}'><g fill='${color}'>${dots}</g></svg>`);
  HALFTONES.set(key, uri);
  return uri;
}

/** Diagonal ink hatch as a CSS background. */
export const hatch = (color: string, gap = 12, line = 3, deg = -45) =>
  `repeating-linear-gradient(${deg}deg, ${color} 0 ${line}px, transparent ${line}px ${gap}px)`;

// ---------------------------------------------------------------------------
// Placed — a thing put down by hand: travels in on twos, wobbles less with
// every step, lands at its rest angle and holds.
// ---------------------------------------------------------------------------
export const Placed: React.FC<{
  at: number;
  id: number;
  look: PaperLook;
  dur?: number;
  dx?: number;
  dy?: number;
  /** Rest rotation, degrees. */
  rest?: number;
  /** Wobble amplitude at the start of the move, degrees. */
  amp?: number;
  origin?: string;
  style?: React.CSSProperties;
  children?: React.ReactNode;
}> = ({ at, id, look, dur = UNIT, dx = 0, dy = 0, rest = 0, amp = 1.6, origin, style, children }) => {
  const f = useCurrentFrame();
  const p = ent(f, at, dur);
  const rot = rest + (1 - p) * wob(f, id, amp * look.jitter);
  return (
    <div
      style={{
        ...style,
        transform: `translate(${((1 - p) * dx).toFixed(1)}px, ${((1 - p) * dy).toFixed(1)}px) rotate(${rot.toFixed(2)}deg)`,
        transformOrigin: origin,
        opacity: shown(f, at) ? 1 : 0,
      }}
    >
      {children}
    </div>
  );
};

// ---------------------------------------------------------------------------
// The highlighter
// ---------------------------------------------------------------------------
export type HiMode = "numbers" | "key" | "all";

const MAGNITUDE = /^(thousand|million|billion|trillion|percent|%)[.,;:!?]*$/i;

/** Which whitespace-separated tokens of `text` the marker covers — a FIXED
 * rule, never a judgement about what matters:
 *   numbers  every token containing a digit, plus a magnitude word directly
 *            after one ("9 million");
 *   key      the same; if the text has no number, its longest word (the
 *            first of equals);
 *   all      every token. */
export function keyFlags(text: string, mode: HiMode): boolean[] {
  const toks = text.trim().split(/\s+/).filter(Boolean);
  if (mode === "all") return toks.map(() => true);
  const flags = toks.map((t) => /\d/.test(t));
  for (let i = 0; i < toks.length - 1; i++) if (flags[i] && MAGNITUDE.test(toks[i + 1])) flags[i + 1] = true;
  if (mode === "key" && !flags.some(Boolean)) {
    let best = -1;
    let len = 0;
    toks.forEach((t, i) => {
      const n = t.replace(/[^\p{L}\p{N}]/gu, "").length;
      if (n > len) {
        len = n;
        best = i;
      }
    });
    if (best >= 0) flags[best] = true;
  }
  return flags;
}

/** Rough-edged marker band as a clip polygon; `p` grows it left to right. */
function markerPoly(id: number, shape: HiShape, p: number): string {
  const n = 6;
  const skew = shape === "slant" ? 3.5 : 0;
  const pts: [number, number][] = [];
  for (let i = 0; i <= n; i++) pts.push([(i / n) * 100 + skew * (i === 0 ? 1 : 0), hash(id, i) * 13]);
  pts.push([100 - hash(id, 50) * 1.6, 30 + hash(id, 51) * 12]);
  pts.push([100 - skew - hash(id, 52) * 1.2, 66 + hash(id, 53) * 10]);
  for (let i = n; i >= 0; i--) pts.push([(i / n) * 100 - skew * (i === n ? 1 : 0), 100 - hash(id, 20 + i) * 13]);
  pts.push([hash(id, 60) * 1.8, 62 + hash(id, 61) * 8]);
  pts.push([skew * 0.5 + hash(id, 62) * 1.4, 30 + hash(id, 63) * 8]);
  return `polygon(${pts.map(([x, y]) => `${(clamp(x, 0, 100) * p).toFixed(2)}% ${y.toFixed(1)}%`).join(",")})`;
}

/** One highlighted run inside a nowrap line. The band sits behind the ink
 * (multiply where it has a backdrop) and swipes on with `p`. */
export const HiRun: React.FC<{ p: number; id: number; shape: HiShape; color: string; fc: Face; lh: number; children: React.ReactNode }> = ({
  p,
  id,
  shape,
  color,
  fc,
  lh,
  children,
}) => {
  const b = baselineEm(fc, lh);
  const xh = xhOf(fc);
  const cap = capOf(fc);
  const top = shape === "low" ? b - xh * 0.55 : b - (xh + (cap - xh) * 0.72);
  const bottom = b + (shape === "low" ? 0.13 : 0.17);
  return (
    <span style={{ position: "relative", display: "inline-block", whiteSpace: "nowrap" }}>
      {p > 0.001 && (
        <span
          style={{
            position: "absolute",
            left: "-0.1em",
            right: "-0.1em",
            top: `${top.toFixed(3)}em`,
            height: `${(bottom - top).toFixed(3)}em`,
            background: color,
            clipPath: markerPoly(id, shape, p),
            mixBlendMode: "multiply",
            zIndex: -1,
          }}
        />
      )}
      {children}
    </span>
  );
};

// ---------------------------------------------------------------------------
// Lines — a fitted text block. Each line is one nowrap element that is put
// down on twos (or typed, for typewriter text).
// ---------------------------------------------------------------------------
export interface HiSpec {
  mode: HiMode;
  /** Frame the first band starts its swipe. */
  at: number;
  surface?: "paper" | "card";
}

export interface TextSpec {
  text: string;
  face: Face;
  maxW: number;
  base: number;
  min?: number;
  maxLines: number;
  lh?: number;
  track?: number;
  upper?: boolean;
  tabular?: boolean;
}

export interface Fitted {
  size: number;
  lines: string[];
  lineH: number;
  height: number;
  /** Widest line, px (with the fitter's margin). */
  width: number;
  src: string;
}

export function fitText(s: TextSpec): Fitted {
  const src = s.upper ? s.text.toUpperCase() : s.text;
  const fit = fitLines(src, s.face.m, { maxW: s.maxW, base: s.base, min: s.min, maxLines: s.maxLines, trackingEm: s.track ?? 0, tabular: s.tabular });
  const lineH = Math.round(fit.size * (s.lh ?? 1.12));
  const width = fit.lines.reduce((w, ln) => Math.max(w, textWidth(ln, s.face.m, fit.size, s.track ?? 0, s.tabular === true)), 0);
  return { size: fit.size, lines: fit.lines, lineH, height: lineH * fit.lines.length, width, src };
}

export interface LinesProps extends TextSpec {
  look: PaperLook;
  color: string;
  align?: "left" | "center" | "right";
  at: number;
  id: number;
  stag?: number;
  hi?: HiSpec | null;
  /** Typewriter: characters appear in place instead of the line moving. */
  typed?: { rate: number } | null;
  /** Entrance travel as a fraction of the font size (from below). */
  travel?: number;
  /** Mild uneven-ink mask (display type). */
  inked?: boolean;
  /** No rotation wobble: the line only travels (rows that must match). */
  still?: boolean;
  style?: React.CSSProperties;
}

export const Lines: React.FC<LinesProps> = (props) => {
  const f = useCurrentFrame();
  const { face: fc, look, color, at, id, hi, typed } = props;
  const fit = fitText(props);
  if (!fit.lines.length) return null;
  const align = props.align ?? "left";
  const lh = props.lh ?? 1.12;
  const track = props.track ?? 0;
  const stag = props.stag ?? STAG;
  const travel = (props.travel ?? 0.42) * fit.size;
  const flags = hi ? keyFlags(fit.src, hi.mode) : null;
  const markerColor = hi?.surface === "card" ? look.palette.markerCard : look.palette.marker;
  const typedChars = typed ? Math.max(0, Math.floor((two(f) - at + 2) * typed.rate)) : Infinity;

  let tok = 0;
  let run = 0;
  let ch = 0;
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: align === "center" ? "center" : align === "right" ? "flex-end" : "flex-start", ...props.style }}>
      {fit.lines.map((line, i) => {
        const words = line.split(" ");
        const segs: { text: string; hi: boolean }[] = [];
        words.forEach((w, wi) => {
          const h = Boolean(flags?.[tok + wi]);
          const last = segs[segs.length - 1];
          if (last && last.hi === h) last.text += ` ${w}`;
          else segs.push({ text: w, hi: h });
        });
        tok += words.length;

        const at_i = at + i * stag;
        const p = typed ? 1 : ent(f, at_i);
        const vis = typed ? true : shown(f, at_i);
        const rot = props.still ? 0 : (1 - p) * ((hash(id, i + 70) - 0.5) * 2.2 + wob(f, id + i * 31, 0.7 * look.jitter));
        const slice = (text: string): React.ReactNode => {
          const start = ch;
          ch += text.length;
          if (!typed) return text;
          const n = Math.round(clamp(typedChars - start, 0, text.length));
          if (n >= text.length) return text;
          return (
            <>
              {text.slice(0, n)}
              <span style={{ color: "transparent" }}>{text.slice(n)}</span>
            </>
          );
        };
        const nodes: React.ReactNode[] = [];
        segs.forEach((seg, si) => {
          if (si > 0) nodes.push(<React.Fragment key={`sp${si}`}>{slice(" ")}</React.Fragment>);
          if (seg.hi && hi) {
            const hp = ent(f, hi.at + run * 6, 12);
            nodes.push(
              <HiRun key={si} p={hp} id={id * 17 + run + 3} shape={look.hiShape} color={markerColor} fc={fc} lh={lh}>
                {slice(seg.text)}
              </HiRun>,
            );
            run++;
          } else nodes.push(<React.Fragment key={si}>{slice(seg.text)}</React.Fragment>);
        });
        ch += 1; // the line break counts as one keystroke
        return (
          <div
            key={i}
            style={{
              whiteSpace: "nowrap",
              height: fit.lineH,
              lineHeight: `${fit.lineH}px`,
              fontSize: fit.size,
              letterSpacing: `${track}em`,
              fontVariantNumeric: props.tabular ? "tabular-nums" : undefined,
              ...faceCss(fc),
              color,
              opacity: vis ? 1 : 0,
              transform: `translate(0px, ${((1 - p) * travel).toFixed(1)}px) rotate(${rot.toFixed(2)}deg)`,
              transformOrigin: align === "center" ? "50% 80%" : align === "right" ? "100% 80%" : "0% 80%",
              WebkitMaskImage: props.inked ? INK_SOFT : undefined,
              maskImage: props.inked ? INK_SOFT : undefined,
              WebkitMaskSize: props.inked ? "360px 360px" : undefined,
              maskSize: props.inked ? "360px 360px" : undefined,
            }}
          >
            {nodes}
          </div>
        );
      })}
    </div>
  );
};

/** Characters per frame so `text` finishes typing inside `budget` frames. */
export const typeRate = (text: string, budget: number) => Math.max(1, text.length / Math.max(2, budget));

// ---------------------------------------------------------------------------
// Label — one line in the typewriter face, typed on. Capitals by default.
// ---------------------------------------------------------------------------
export const Label: React.FC<{
  text: string;
  fc: Face;
  look: PaperLook;
  maxW: number;
  size?: number;
  color: string;
  at: number;
  /** Background for a strip of label tape. */
  bg?: string;
  upper?: boolean;
  /** false = appears whole (no typing). */
  typed?: boolean;
  style?: React.CSSProperties;
}> = ({ text, fc, look, maxW, size = 30, color, at, bg, upper = true, typed = true, style }) => {
  const f = useCurrentFrame();
  const src = (upper ? text.toUpperCase() : text).trim();
  if (!src) return null;
  const track = upper ? look.type.labelTrack : 0.01;
  const padX = bg ? Math.round(size * 0.5) : 0;
  const fs = fitOneLine(src, fc.m, { maxW: maxW - padX * 2, base: size, trackingEm: track });
  const n = typed ? Math.round(clamp(Math.floor((two(f) - at + 2) * typeRate(src, 12)), 0, src.length)) : src.length;
  return (
    <div
      style={{
        whiteSpace: "nowrap",
        fontSize: fs,
        lineHeight: 1.25,
        letterSpacing: `${track}em`,
        ...faceCss(fc),
        color,
        background: bg,
        padding: bg ? `${Math.round(fs * 0.22)}px ${padX}px ${Math.round(fs * 0.14)}px` : undefined,
        opacity: shown(f, at) ? 1 : 0,
        ...style,
      }}
    >
      {src.slice(0, n)}
      {n < src.length && <span style={{ color: "transparent" }}>{src.slice(n)}</span>}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------
export type RuleKind = "thin" | "bold" | "double" | "thick-thin" | "thin-thick";

export const Rule: React.FC<{ p: number; color: string; kind?: RuleKind; origin?: "left" | "center"; width?: number | string; style?: React.CSSProperties }> = ({
  p,
  color,
  kind = "thin",
  origin = "left",
  width = "100%",
  style,
}) => {
  const bars = kind === "thin" ? [3] : kind === "bold" ? [8] : kind === "double" ? [3, 3] : kind === "thick-thin" ? [8, 2.5] : [2.5, 8];
  return (
    <div style={{ width, display: "flex", flexDirection: "column", gap: 5, transform: `scaleX(${p.toFixed(3)})`, transformOrigin: origin === "center" ? "50% 50%" : "0% 50%", flexShrink: 0, ...style }}>
      {bars.map((h, i) => (
        <div key={i} style={{ height: h, background: color }} />
      ))}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Torn — a piece of paper with torn (or cut) edges, a pale fibre rim where it
// was torn, and a soft shadow. The edge is seeded by `id` and never changes.
// ---------------------------------------------------------------------------
export type Edges = [top: boolean, right: boolean, bottom: boolean, left: boolean];

export function tornPoly(id: number, nx: number, ny: number, depth: number, edges: Edges): string {
  const d = (e: number, k: number) => {
    if (!edges[e]) return 0;
    const r = hash(id * 13 + e * 101 + 5, k);
    const slow = hash(id * 7 + e * 53 + 9, Math.floor(k / 4));
    return depth * (0.15 + 0.55 * r + 0.3 * slow) * (r > 0.9 ? 1.5 : 1);
  };
  const pts: string[] = [];
  for (let i = 0; i <= nx; i++) pts.push(`${((i / nx) * 100).toFixed(1)}% ${d(0, i).toFixed(1)}px`);
  for (let j = 1; j < ny; j++) pts.push(`calc(100% - ${d(1, j).toFixed(1)}px) ${((j / ny) * 100).toFixed(1)}%`);
  for (let i = nx; i >= 0; i--) pts.push(`${((i / nx) * 100).toFixed(1)}% calc(100% - ${d(2, i).toFixed(1)}px)`);
  for (let j = ny - 1; j >= 1; j--) pts.push(`${d(3, j).toFixed(1)}px ${((j / ny) * 100).toFixed(1)}%`);
  return `polygon(${pts.join(",")})`;
}

const ALL_TORN: Edges = [true, true, true, true];

export const Torn: React.FC<{
  id: number;
  bg: string;
  /** Colour of the torn fibre rim (a paler stock). */
  rim?: string;
  edges?: Edges;
  depth?: number;
  nx?: number;
  ny?: number;
  /** 0 = flat on the page, 1 = lifted. */
  lift?: number;
  shadow?: boolean;
  pad?: number | string;
  style?: React.CSSProperties;
  children?: React.ReactNode;
}> = ({ id, bg, rim, edges = ALL_TORN, depth = 9, nx = 22, ny = 12, lift = 0, shadow = true, pad, style, children }) => {
  const face1 = React.useMemo(() => tornPoly(id, nx, ny, depth, edges), [id, nx, ny, depth, edges]);
  const face2 = React.useMemo(() => tornPoly(id + 977, nx, ny, depth * 0.7, edges), [id, nx, ny, depth, edges]);
  const sh = shadow
    ? `drop-shadow(0px ${(5 + lift * 16).toFixed(0)}px ${(7 + lift * 14).toFixed(0)}px rgba(0,0,0,${(0.2 - lift * 0.06).toFixed(2)})) drop-shadow(0px 1px 1px rgba(0,0,0,0.22))`
    : undefined;
  return (
    <div style={{ position: "relative", filter: sh, ...style }}>
      {rim && <div style={{ position: "absolute", inset: -3, background: rim, clipPath: face2 }} />}
      <div style={{ position: "relative", background: bg, clipPath: face1, padding: pad }}>{children}</div>
    </div>
  );
};

/** A strip of tape holding something down: translucent, torn short ends. */
export const Tape: React.FC<{ id: number; color: string; w?: number; h?: number; rot?: number; style?: React.CSSProperties }> = ({ id, color, w = 170, h = 44, rot = -3, style }) => (
  <div
    style={{
      position: "absolute",
      width: w,
      height: h,
      background: color,
      opacity: 0.78,
      clipPath: tornPoly(id, 2, 7, 6, [false, true, false, true]),
      transform: `rotate(${rot}deg)`,
      mixBlendMode: "multiply",
      boxShadow: "0 1px 2px rgba(0,0,0,0.2)",
      ...style,
    }}
  />
);

// ---------------------------------------------------------------------------
// Drawn marker strokes (ring, scribble, tick, arrow): rough hand paths that
// draw on with a stroke-dash offset, held on twos by the caller's `p`.
// ---------------------------------------------------------------------------
type Pt = [number, number];
const xy = (p: Pt) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`;

/** A smooth line through points (quadratics through the midpoints). */
export function smoothPath(pts: Pt[]): string {
  if (pts.length < 2) return "";
  let d = `M${xy(pts[0])}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const mid: Pt = [(pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2];
    d += `Q${xy(pts[i])} ${xy(mid)}`;
  }
  return `${d}L${xy(pts[pts.length - 1])}`;
}

/** A hand-drawn loop around a w x h box: a little more than one turn, the
 * end overshooting the start. `sq` > 2 squares the loop off (a superellipse)
 * so it can hug a wide block of type without cutting its corners. */
export function ringPath(w: number, h: number, id: number, sq = 2): string {
  const n = 64;
  const turns = 1.1;
  const a0 = -Math.PI * (0.7 + hash(id, 1) * 0.15);
  const ph1 = hash(id, 2) * Math.PI * 2;
  const ph2 = hash(id, 3) * Math.PI * 2;
  const e = 2 / sq;
  const pw = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), e);
  const pts: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = a0 + t * turns * Math.PI * 2;
    const k = 1 + 0.028 * Math.sin(a * 2 + ph1) + 0.016 * Math.sin(a * 3 + ph2) + (t - 0.5) * 0.07;
    pts.push([w / 2 + pw(Math.cos(a)) * (w / 2) * k, h / 2 + pw(Math.sin(a)) * (h / 2) * k]);
  }
  return smoothPath(pts);
}

/** A scribbled underline: three passes, each a little shorter. */
export function scribblePath(w: number, h: number, id: number): string {
  const pts: Pt[] = [];
  const rows = 3;
  for (let r = 0; r < rows; r++) {
    const y = (h * (r + 0.5)) / rows;
    const ltr = r % 2 === 0;
    const xa = w * (0.02 + 0.05 * r * hash(id, 30 + r));
    const xb = w * (1 - 0.03 * r - (r === rows - 1 ? 0.22 + hash(id, 34) * 0.12 : 0));
    const n = 5;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = ltr ? xa + (xb - xa) * t : xb + (xa - xb) * t;
      pts.push([x, y + (hash(id + r * 11, i) - 0.5) * h * 0.2 - Math.sin(t * Math.PI) * h * 0.05]);
    }
  }
  return smoothPath(pts);
}

/** A tick in an s x s box. */
export function tickPath(s: number, id: number): string {
  const j = (n: number) => (hash(id, n) - 0.5) * s * 0.08;
  return smoothPath([
    [s * 0.08 + j(1), s * 0.5 + j(2)],
    [s * 0.24 + j(3), s * 0.66 + j(4)],
    [s * 0.38 + j(5), s * 0.9 + j(6)],
    [s * 0.6 + j(7), s * 0.45 + j(8)],
    [s * 1.05 + j(9), s * -0.02 + j(10)],
  ]);
}

/** A curved arrow from the bottom-right of an s x s box up to its top-left. */
export function arrowPaths(s: number, id: number): string[] {
  const j = (n: number) => (hash(id, n) - 0.5) * s * 0.06;
  const shaft = smoothPath([
    [s * 0.95 + j(1), s * 0.86 + j(2)],
    [s * 0.5 + j(3), s * 0.9 + j(4)],
    [s * 0.18 + j(5), s * 0.6 + j(6)],
    [s * 0.14, s * 0.1],
  ]);
  const head = `M${xy([s * -0.06 + j(7), s * 0.36])}L${xy([s * 0.14, s * 0.08])}L${xy([s * 0.4 + j(8), s * 0.3])}`;
  return [shaft, head];
}

export const Draw: React.FC<{
  d: string;
  p: number;
  color: string;
  width: number;
  w: number;
  h: number;
  opacity?: number;
  style?: React.CSSProperties;
}> = ({ d, p, color, width, w, h, opacity = 0.9, style }) => {
  if (p <= 0.001 || !d) return null;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ position: "absolute", overflow: "visible", pointerEvents: "none", ...style }}>
      <path d={d} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray="1 1" strokeDashoffset={(1 - p).toFixed(4)} opacity={opacity} />
    </svg>
  );
};

// ---------------------------------------------------------------------------
// RubberStamp — lands in four steps (half a unit), pressed slightly past
// flat and released; the ink is uneven and fixed per stamp.
// ---------------------------------------------------------------------------
export const stampStep = (f: number, at: number) => (two(f) < at ? -1 : Math.floor((two(f) - at) / 2));

export const RubberStamp: React.FC<{
  at: number;
  id: number;
  tilt: number;
  color: string;
  border?: number;
  radius?: number;
  pad?: string;
  /** false = no frame (a bare impression). */
  framed?: boolean;
  style?: React.CSSProperties;
  children?: React.ReactNode;
}> = ({ at, id, tilt, color, border = 9, radius = 18, pad = "14px 30px", framed = true, style, children }) => {
  const f = useCurrentFrame();
  const k = stampStep(f, at);
  const scale = k < 0 ? 1.4 : k === 0 ? 1.36 : k === 1 ? 1.1 : k === 2 ? 0.962 : 1;
  const rot = tilt + (k <= 0 ? -5 : k === 1 ? -2 : k === 2 ? 0.7 : 0);
  const mask: React.CSSProperties = {
    WebkitMaskImage: INK_MASK,
    maskImage: INK_MASK,
    WebkitMaskSize: "420px 420px",
    maskSize: "420px 420px",
    WebkitMaskPosition: `${Math.round(hash(id, 1) * 400)}px ${Math.round(hash(id, 2) * 400)}px`,
    maskPosition: `${Math.round(hash(id, 1) * 400)}px ${Math.round(hash(id, 2) * 400)}px`,
  };
  return (
    <div style={{ display: "inline-block", transform: `rotate(${rot.toFixed(2)}deg) scale(${scale})`, opacity: k < 0 ? 0 : 1, ...style }}>
      <div style={{ ...mask, color, border: framed ? `${border}px solid ${color}` : undefined, borderRadius: radius, padding: framed ? 7 : 0 }}>
        <div style={{ border: framed ? `3px solid ${color}` : undefined, borderRadius: Math.max(0, radius - 9), padding: framed ? pad : 0 }}>{children}</div>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Odometer — each digit is a wheel that rolls up to its figure and locks,
// left wheel first. Non-digits are printed as they are; the settled string
// is exactly `text`.
// ---------------------------------------------------------------------------
const isDigit = (c: string) => c >= "0" && c <= "9";
const WHEEL_MASK = "linear-gradient(to bottom, transparent 2%, #000 20%, #000 82%, transparent 98%)";
const mod10 = (n: number) => ((n % 10) + 10) % 10;

export const Odometer: React.FC<{ text: string; fc: Face; size: number; color: string; at: number; settle: number; lh: number }> = ({ text, fc, size, color, at, settle, lh }) => {
  const f = useCurrentFrame();
  const H = Math.round(size * lh);
  const W = fc.m.dig * size;
  const chars = Array.from(text);
  const nd = chars.filter(isDigit).length;
  const gap = nd > 1 ? Math.min(STAG, Math.max(0, (settle - at - UNIT) / (nd - 1))) : 0;
  let k = -1;
  // Group consecutive non-digits so they keep their natural spacing.
  const cells: React.ReactNode[] = [];
  let run = "";
  const flush = (key: string) => {
    if (!run) return;
    cells.push(
      <span key={key} style={{ display: "inline-block", height: H, verticalAlign: "top", whiteSpace: "pre" }}>
        {run}
      </span>,
    );
    run = "";
  };
  chars.forEach((c, i) => {
    if (!isDigit(c)) {
      run += c;
      return;
    }
    flush(`t${i}`);
    k++;
    const end = settle - (nd - 1 - k) * gap;
    const p = prog(two(f), at, Math.max(at + 2, end), EASE.inOut);
    const pos = Number(c) - (1 - p) * (10 + (k % 3) * 4);
    const base = Math.floor(pos);
    const frac = pos - base;
    cells.push(
      <span
        key={`d${i}`}
        style={{
          display: "inline-block",
          position: "relative",
          width: W,
          height: H,
          overflow: "hidden",
          verticalAlign: "top",
          // A turning wheel curves away at the top and bottom of its window.
          WebkitMaskImage: p < 1 ? WHEEL_MASK : undefined,
          maskImage: p < 1 ? WHEEL_MASK : undefined,
        }}
      >
        <span style={{ position: "absolute", left: 0, right: 0, top: 0, textAlign: "center", transform: `translateY(${(-frac * H).toFixed(1)}px)` }}>{mod10(base)}</span>
        {frac > 0.001 && (
          <span style={{ position: "absolute", left: 0, right: 0, top: 0, textAlign: "center", transform: `translateY(${((1 - frac) * H).toFixed(1)}px)` }}>{mod10(base + 1)}</span>
        )}
      </span>,
    );
  });
  flush("tail");
  return <div style={{ whiteSpace: "nowrap", height: H, lineHeight: `${H}px`, fontSize: size, ...faceCss(fc), color }}>{cells}</div>;
};

// ---------------------------------------------------------------------------
// Slug — the section label at the head of every inside page: an ink square,
// the kicker typed in the label face, and a rule out to the margin.
// ---------------------------------------------------------------------------
export const SLUG_TOP = 300;

export const Slug: React.FC<{ text: string; look: PaperLook; faces: Faces; at: number }> = ({ text, look, faces, at }) => {
  const f = useCurrentFrame();
  const pal = look.palette;
  return (
    <div style={{ position: "absolute", left: 90, top: SLUG_TOP, width: 900, height: 40, display: "flex", alignItems: "center", gap: 16 }}>
      <div style={{ width: 16, height: 16, background: pal.accent, boxShadow: `inset 0 0 0 2px ${pal.ink}`, flexShrink: 0, opacity: shown(f, at) ? 1 : 0 }} />
      <Label text={text} fc={faces.label} look={look} maxW={640} size={30} color={pal.ink} at={at} style={{ flexShrink: 0 }} />
      <div style={{ flex: 1, height: 3, background: pal.ink, transform: `scaleX(${ent(f, at + 2).toFixed(3)})`, transformOrigin: "0% 50%" }} />
    </div>
  );
};

// ---------------------------------------------------------------------------
// Aside — the scene's secondary line. On looks with the margin note it is
// written by the pen (Caveat) with a drawn arrow; otherwise set in the body
// face. It prints content.sub and nothing else.
// ---------------------------------------------------------------------------
export const Aside: React.FC<{
  text: string;
  look: PaperLook;
  faces: Faces;
  at: number;
  id: number;
  maxW: number;
  align?: "left" | "center";
  size?: number;
  /** Ink for the body-face version. */
  color?: string;
  /** Pen colour override (the note on a dark card). */
  penColor?: string;
  hi?: HiSpec | null;
  style?: React.CSSProperties;
}> = ({ text, look, faces, at, id, maxW, align = "left", size = 48, color, penColor, hi, style }) => {
  const f = useCurrentFrame();
  const pal = look.palette;
  if (!text.trim()) return null;
  if (!look.note) {
    return (
      <Lines text={text} face={faces.body} look={look} maxW={maxW} base={size} min={30} maxLines={3} lh={1.24} color={color ?? pal.inkSoft} align={align} at={at} id={id} hi={hi} travel={0.5} style={style} />
    );
  }
  const pen = penFace();
  const ink = penColor ?? pal.accentInk;
  const arrow = 58;
  const fit = fitText({ text, face: pen, maxW: maxW - arrow - 18, base: Math.round(size * 1.42), min: 38, maxLines: 3, lh: 1.02 });
  const paths = arrowPaths(arrow, id);
  return (
    <div style={{ display: "flex", alignItems: "flex-start", gap: 14, transform: "rotate(-2.2deg)", transformOrigin: align === "center" ? "50% 50%" : "0% 50%", ...style }}>
      <div style={{ position: "relative", width: arrow, height: arrow, flexShrink: 0, marginTop: 4 }}>
        <Draw d={paths[0]} p={ent(f, at, 8)} color={ink} width={5} w={arrow} h={arrow} opacity={1} />
        <Draw d={paths[1]} p={ent(f, at + 6, 4)} color={ink} width={5} w={arrow} h={arrow} opacity={1} />
      </div>
      <div>
        {fit.lines.map((ln, i) => {
          // Written on: the line is uncovered left to right, on twos.
          const p = ent(f, at + 4 + i * 8, 12);
          return (
            <div
              key={i}
              style={{ whiteSpace: "nowrap", height: fit.lineH, lineHeight: `${fit.lineH}px`, fontSize: fit.size, ...faceCss(pen), color: ink, clipPath: `inset(-20% ${((1 - p) * 103).toFixed(1)}% -20% -3%)` }}
            >
              {ln}
            </div>
          );
        })}
      </div>
    </div>
  );
};

/** Thousands-grouped figure for a chart value; digits are never rounded. */
export function groupDigits(v: number, decimals: number): string {
  const s = Math.abs(v).toFixed(decimals);
  const [int, frac] = s.split(".");
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${v < 0 ? "-" : ""}${grouped}${frac ? `.${frac}` : ""}`;
}
