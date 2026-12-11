// styles/blueprint/kit.tsx — drafting primitives for the Blueprint style.
//
// Two families:
//   strokes  SVG fragments (lines, polylines, arcs, dimension lines, leaders,
//            terminators) that DRAW ON as a progress value goes 0 -> 1. They
//            go inside one <Ink> layer per scene.
//   type     HTML blocks. Every block is fitted with engine/text.ts and each
//            line is ONE nowrap div, so a word can never split. Display type
//            sets with a left-to-right plot wipe, mono labels type on, the
//            hand note is written on.
//
// Motion language (look.ts): one easing, 12-frame unit, 2-frame stagger, no
// overshoot. Everything here is a pure function of the frame it is handed.
import React from "react";
import { Easing, interpolate } from "remotion";
import { face, faceCss, type Face } from "../../engine/fonts";
import { clamp } from "../../engine/rng";
import { WIDTH_MARGIN, fitLines, fitOneLine, textWidth } from "../../engine/text";
import { FRAME_H, FRAME_W, type BlueprintLook, type DimEnd } from "./look";

// ---------------------------------------------------------------------------
// Motion constants
// ---------------------------------------------------------------------------
export const EASE = Easing.bezier(0.22, 1, 0.36, 1);
/** Base timing unit, frames. */
export const UNIT = 12;
/** Stagger between siblings, frames. */
export const STAG = 2;
/** Line weights: object, medium, dimension/leader, construction. */
export const W = { obj: 6, med: 4, thin: 3, hair: 2 } as const;
export const DASH = { hidden: "16 11", centre: "30 9 5 9", fine: "7 9" } as const;

/** Content column (engine/safe.ts: 90px sides, 15% top, 33% bottom). */
export const COL = { l: 90, r: 990, t: 288, b: 1286, w: 900, cx: 540 } as const;

/** Eased 0 -> 1 from frame `at` over `dur` frames. */
export const pr = (f: number, at: number, dur: number = UNIT) =>
  interpolate(f, [at, at + Math.max(1, dur)], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: EASE });
/** Linear 0 -> 1. */
export const lin = (f: number, at: number, dur: number) =>
  interpolate(f, [at, at + Math.max(1, dur)], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

const r1 = (v: number) => Math.round(v * 10) / 10;

// ---------------------------------------------------------------------------
// Faces
// ---------------------------------------------------------------------------
export interface Faces {
  display: Face;
  label: Face;
  note: Face;
}
export const facesOf = (look: BlueprintLook): Faces => ({ display: face(look.display), label: face(look.label), note: face(look.note) });

/** Distance from a line box's top to the baseline, for a box `pitch` tall. */
export const baselineIn = (f: Face, size: number, pitch: number) => pitch / 2 + ((f.m.asc - f.m.desc) * size) / 2;

// ---------------------------------------------------------------------------
// Fitting
// ---------------------------------------------------------------------------
export interface Block {
  size: number;
  lines: string[];
  /** Line pitch, px. */
  pitch: number;
  /** Cap height, px. */
  cap: number;
  /** Widest line, px (measured, no safety margin). */
  w: number;
  widths: number[];
  /** Block height: lines x pitch. */
  h: number;
  /** Block top -> cap top of the first line. */
  capTop: number;
  /** Cap top of the first line -> baseline of the last. */
  inkH: number;
  track: number;
}

export interface FitOpts {
  maxW: number;
  /** Height budget for the whole block (lines x pitch), px. */
  maxH?: number;
  /** Wanted cap height, px. */
  cap: number;
  maxLines: number;
  /** Letter-spacing, em. */
  track?: number;
  /** Line pitch as a multiple of the cap height. */
  lead?: number;
  tabular?: boolean;
}

/** Whole-word lines that fit BOTH a width and a height: tries every line
 * count up to maxLines and keeps the largest type. Never splits a word. */
export function fitBlock(text: string, f: Face, o: FitOpts): Block {
  const track = o.track ?? 0;
  const lead = o.lead ?? 1.3;
  const capEm = f.m.cap;
  const base = Math.max(8, o.cap / capEm);
  let best: { size: number; lines: string[] } | null = null;
  for (let k = 1; k <= Math.max(1, o.maxLines); k++) {
    const hCap = o.maxH ? o.maxH / (k * lead * capEm) : Infinity;
    const b = Math.max(6, Math.floor(Math.min(base, hCap)));
    const fit = fitLines(text, f.m, { maxW: o.maxW, base: b, min: 4, maxLines: k, trackingEm: track, tabular: o.tabular });
    if (!fit.lines.length) return emptyBlock(track);
    if (fit.lines.length > k) continue;
    if (!best || fit.size > best.size) best = fit;
  }
  if (!best) best = fitLines(text, f.m, { maxW: o.maxW, base: 6, min: 4, maxLines: o.maxLines, trackingEm: track, tabular: o.tabular });
  const size = best.size;
  const cap = capEm * size;
  const pitch = Math.round(cap * lead);
  const widths = best.lines.map((l) => textWidth(l, f.m, size, track, o.tabular === true) / WIDTH_MARGIN);
  const n = best.lines.length;
  return {
    size,
    lines: best.lines,
    pitch,
    cap,
    w: Math.max(0, ...widths),
    widths,
    h: n * pitch,
    capTop: baselineIn(f, size, pitch) - cap,
    inkH: (n - 1) * pitch + cap,
    track,
  };
}

const emptyBlock = (track: number): Block => ({ size: 8, lines: [], pitch: 0, cap: 0, w: 0, widths: [], h: 0, capTop: 0, inkH: 0, track });

/** One-line fit: the size (<= the size giving `cap`) at which text fits maxW. */
export function fitLine(text: string, f: Face, o: { maxW: number; cap: number; track?: number; tabular?: boolean }): { size: number; w: number; cap: number } {
  const track = o.track ?? 0;
  const size = fitOneLine(text, f.m, { maxW: o.maxW, base: Math.max(6, o.cap / f.m.cap), trackingEm: track, tabular: o.tabular });
  return { size, w: textWidth(text, f.m, size, track, o.tabular === true) / WIDTH_MARGIN, cap: f.m.cap * size };
}

// ---------------------------------------------------------------------------
// Stroke layer
// ---------------------------------------------------------------------------
export const Ink: React.FC<{ children: React.ReactNode; z?: number }> = ({ children, z }) => (
  <svg
    width={FRAME_W}
    height={FRAME_H}
    viewBox={`0 0 ${FRAME_W} ${FRAME_H}`}
    fill="none"
    style={{ position: "absolute", left: 0, top: 0, overflow: "visible", pointerEvents: "none", zIndex: z }}
  >
    {children}
  </svg>
);

export interface StrokeProps {
  /** Draw progress 0..1 (0 renders nothing). */
  t?: number;
  w?: number;
  c: string;
  dash?: string;
  /** strokeDashoffset — a slowly changing value makes centre lines march. */
  march?: number;
  o?: number;
  cap?: "butt" | "round" | "square";
}

/** A straight line that extends from its start (or from its middle). */
export const Ln: React.FC<StrokeProps & { x1: number; y1: number; x2: number; y2: number; from?: "a" | "mid" }> = ({
  x1,
  y1,
  x2,
  y2,
  t = 1,
  w = W.thin,
  c,
  dash,
  march,
  o,
  cap = "butt",
  from = "a",
}) => {
  if (t <= 0) return null;
  let ax = x1;
  let ay = y1;
  let bx = x1 + (x2 - x1) * t;
  let by = y1 + (y2 - y1) * t;
  if (from === "mid") {
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    ax = mx + (x1 - mx) * t;
    ay = my + (y1 - my) * t;
    bx = mx + (x2 - mx) * t;
    by = my + (y2 - my) * t;
  }
  return <line x1={r1(ax)} y1={r1(ay)} x2={r1(bx)} y2={r1(by)} stroke={c} strokeWidth={w} strokeDasharray={dash} strokeDashoffset={march} strokeLinecap={cap} opacity={o} />;
};

export type P2 = [number, number];

/** Path of the first fraction `t` of a polyline's length. */
export function partialPath(pts: P2[], t: number, closed = false): string {
  if (pts.length < 2) return "";
  const P = closed ? [...pts, pts[0]] : pts;
  const seg: number[] = [];
  let total = 0;
  for (let i = 0; i < P.length - 1; i++) {
    const d = Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]);
    seg.push(d);
    total += d;
  }
  let left = total * clamp(t);
  let d = `M${r1(P[0][0])} ${r1(P[0][1])}`;
  for (let i = 0; i < seg.length && left > 0; i++) {
    if (seg[i] <= left) {
      d += `L${r1(P[i + 1][0])} ${r1(P[i + 1][1])}`;
      left -= seg[i];
    } else {
      const k = left / seg[i];
      d += `L${r1(P[i][0] + (P[i + 1][0] - P[i][0]) * k)} ${r1(P[i][1] + (P[i + 1][1] - P[i][1]) * k)}`;
      left = 0;
    }
  }
  if (closed && t >= 1) d += "Z";
  return d;
}

/** A polyline (or closed outline) that draws along its length. */
export const Poly: React.FC<StrokeProps & { pts: P2[]; closed?: boolean; join?: "miter" | "round" | "bevel"; fill?: string }> = ({
  pts,
  closed,
  t = 1,
  w = W.thin,
  c,
  dash,
  march,
  o,
  cap = "butt",
  join = "miter",
  fill,
}) => {
  if (t <= 0) return null;
  return (
    <path d={partialPath(pts, t, closed)} stroke={c} strokeWidth={w} strokeDasharray={dash} strokeDashoffset={march} strokeLinecap={cap} strokeLinejoin={join} opacity={o} fill={fill ?? "none"} />
  );
};

const polar = (cx: number, cy: number, r: number, deg: number): P2 => {
  const a = (deg * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
};
export { polar };

/** SVG arc from angle a0 to a1 (degrees, 0 = east, clockwise on screen). */
export function arcD(cx: number, cy: number, r: number, a0: number, a1: number): string {
  const sweep = a1 >= a0 ? 1 : 0;
  const span = Math.min(359.99, Math.abs(a1 - a0));
  const end = a0 + (sweep ? span : -span);
  const [sx, sy] = polar(cx, cy, r, a0);
  if (span > 180) {
    const mid = a0 + (sweep ? span / 2 : -span / 2);
    const [mx, my] = polar(cx, cy, r, mid);
    const [ex, ey] = polar(cx, cy, r, end);
    return `M${r1(sx)} ${r1(sy)}A${r} ${r} 0 0 ${sweep} ${r1(mx)} ${r1(my)}A${r} ${r} 0 0 ${sweep} ${r1(ex)} ${r1(ey)}`;
  }
  const [ex, ey] = polar(cx, cy, r, end);
  return `M${r1(sx)} ${r1(sy)}A${r} ${r} 0 0 ${sweep} ${r1(ex)} ${r1(ey)}`;
}

/** An arc (or full circle: a1 = a0 + 360) that sweeps on. */
export const Arc: React.FC<StrokeProps & { cx: number; cy: number; r: number; a0?: number; a1?: number }> = ({
  cx,
  cy,
  r,
  a0 = -90,
  a1 = 270,
  t = 1,
  w = W.thin,
  c,
  dash,
  march,
  o,
  cap = "butt",
}) => {
  if (t <= 0 || r <= 0) return null;
  return <path d={arcD(cx, cy, r, a0, a0 + (a1 - a0) * t)} stroke={c} strokeWidth={w} strokeDasharray={dash} strokeDashoffset={march} strokeLinecap={cap} opacity={o} />;
};

/** Any path, drawn on with pathLength (solid strokes only). */
export const Draw: React.FC<{ d: string; t?: number; w?: number; c: string; o?: number; cap?: "butt" | "round" | "square" }> = ({ d, t = 1, w = W.thin, c, o, cap = "round" }) => {
  if (t <= 0) return null;
  return <path d={d} pathLength={1} strokeDasharray="1 1" strokeDashoffset={t >= 1 ? 0 : 1 - t} stroke={c} strokeWidth={w} strokeLinecap={cap} strokeLinejoin="round" opacity={o} />;
};

/** Dimension-line terminator at (x, y), pointing along `ang` degrees. */
export const Term: React.FC<{ x: number; y: number; ang: number; kind: DimEnd; c: string; t?: number; s?: number }> = ({ x, y, ang, kind, c, t = 1, s = 1 }) => {
  if (t <= 0) return null;
  const k = s * (0.4 + 0.6 * t);
  const tf = `translate(${r1(x)} ${r1(y)}) rotate(${r1(ang)}) scale(${r1(k * 10) / 10})`;
  if (kind === "tick") return <line x1={-10} y1={10} x2={10} y2={-10} stroke={c} strokeWidth={4} strokeLinecap="square" transform={tf} opacity={t} />;
  if (kind === "dot") return <circle cx={0} cy={0} r={7} fill={c} transform={tf} opacity={t} />;
  return <path d="M0 0L-28 -7.5L-22 0L-28 7.5Z" fill={c} transform={tf} opacity={t} />;
};

const angOf = (dx: number, dy: number) => (Math.atan2(dy, dx) * 180) / Math.PI;

/** A dimension line: extension lines, the line itself, terminators. It never
 * carries a number; a scene sets one beside it only when the script gave it. */
export const Dim: React.FC<{
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Line progress (grows from the first point). */
  t: number;
  /** Extension-line progress (defaults to t). */
  te?: number;
  /** Extension length toward the measured object; 0 = none. */
  ext?: number;
  /** Which side the object is on, relative to the direction of travel. */
  side?: 1 | -1;
  /** Overshoot of the extension lines past the dimension line. */
  overrun?: number;
  c: string;
  end: DimEnd;
  w?: number;
  /** Blank stretch (fractions of the length) left for a number. */
  gap?: [number, number];
  /** false: the far extension line waits at the end instead of travelling. */
  sweep?: boolean;
}> = ({ x1, y1, x2, y2, t, te, ext = 0, side = 1, overrun = 14, c, end, w = W.thin, gap, sweep = true }) => {
  const e = te ?? t;
  if (t <= 0 && e <= 0) return null;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy * side;
  const ny = ux * side;
  const cx = x1 + dx * t;
  const cy = y1 + dy * t;
  const fx = sweep ? cx : x2;
  const fy = sweep ? cy : y2;
  const a = angOf(dx, dy);
  const extLine = (px: number, py: number, k: number) =>
    ext > 0 && k > 0 ? <Ln x1={px - nx * overrun} y1={py - ny * overrun} x2={px + nx * ext} y2={py + ny * ext} t={k} w={W.hair} c={c} o={0.85} /> : null;
  const segs: [number, number][] = gap ? [[0, Math.min(gap[0], t)], [gap[1], Math.max(gap[1], t)]] : [[0, t]];
  return (
    <g>
      {extLine(x1, y1, e)}
      {extLine(fx, fy, e)}
      {segs.map(([s0, s1], i) =>
        s1 > s0 ? <line key={i} x1={r1(x1 + dx * s0)} y1={r1(y1 + dy * s0)} x2={r1(x1 + dx * s1)} y2={r1(y1 + dy * s1)} stroke={c} strokeWidth={w} /> : null,
      )}
      <Term x={x1} y={y1} ang={a + 180} kind={end} c={c} t={clamp(t * 6)} />
      <Term x={cx} y={cy} ang={a} kind={end} c={c} t={clamp(t * 6)} />
    </g>
  );
};

/** A leader: a terminator on the object (pts[0]) and a line that grows out
 * to where the note will be set. */
export const Leader: React.FC<{ pts: P2[]; t: number; c: string; end?: DimEnd | "none"; w?: number; dash?: string }> = ({ pts, t, c, end = "arrow", w = W.thin, dash }) => {
  if (t <= 0 || pts.length < 2) return null;
  const a = angOf(pts[0][0] - pts[1][0], pts[0][1] - pts[1][1]);
  return (
    <g>
      <Poly pts={pts} t={t} c={c} w={w} dash={dash} join="round" />
      {end !== "none" && <Term x={pts[0][0]} y={pts[0][1]} ang={a} kind={end === "tick" ? "arrow" : end} c={c} t={clamp(t * 5)} />}
    </g>
  );
};

/** Registration target: circle + cross. */
export const RegMark: React.FC<{ x: number; y: number; r?: number; c: string; t?: number; w?: number }> = ({ x, y, r = 16, c, t = 1, w = W.hair }) => {
  if (t <= 0) return null;
  const a = r * 1.75;
  return (
    <g>
      <Arc cx={x} cy={y} r={r} t={t} c={c} w={w} />
      <Ln x1={x - a} y1={y} x2={x + a} y2={y} t={t} from="mid" c={c} w={w} />
      <Ln x1={x} y1={y - a} x2={x} y2={y + a} t={t} from="mid" c={c} w={w} />
    </g>
  );
};

/** Small centre cross. */
export const Cross: React.FC<{ x: number; y: number; s?: number; c: string; t?: number; w?: number }> = ({ x, y, s = 12, c, t = 1, w = W.hair }) =>
  t <= 0 ? null : (
    <g>
      <Ln x1={x - s} y1={y} x2={x + s} y2={y} t={t} from="mid" c={c} w={w} />
      <Ln x1={x} y1={y - s} x2={x} y2={y + s} t={t} from="mid" c={c} w={w} />
    </g>
  );

/** An unnumbered tick ruler along a horizontal run: minor ticks every `step`,
 * a longer one every fifth. Revealed left to right. */
export const Ruler: React.FC<{ x: number; y: number; len: number; t: number; c: string; step?: number; h?: number; up?: boolean; o?: number }> = ({ x, y, len, t, c, step = 18, h = 10, up = false, o = 1 }) => {
  if (t <= 0 || len <= 0) return null;
  const n = Math.floor((len * t) / step);
  const dir = up ? -1 : 1;
  let d = "";
  for (let i = 0; i <= n; i++) {
    const hh = i % 5 === 0 ? h * 2 : h;
    d += `M${r1(x + i * step)} ${y}v${dir * hh}`;
  }
  return <path d={d} stroke={c} strokeWidth={W.hair} opacity={o} />;
};

/** Hatch pattern ids (defined once by the stage). */
export const hatchId = (which: "ink" | "accent" | "alert" | "dim") => `bpHatch-${which}`;
export const hatchFill = (which: "ink" | "accent" | "alert" | "dim") => `url(#${hatchId(which)})`;

export const HatchDefs: React.FC<{ look: BlueprintLook }> = ({ look }) => {
  const p = look.palette;
  const one = (id: "ink" | "accent" | "alert" | "dim", c: string, o: number) => (
    <pattern key={id} id={hatchId(id)} width={14} height={14} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <line x1={0} y1={0} x2={0} y2={14} stroke={c} strokeWidth={2.5} opacity={o} />
    </pattern>
  );
  return (
    <svg width={0} height={0} style={{ position: "absolute" }} aria-hidden>
      <defs>
        {one("ink", p.ink, 0.5)}
        {one("accent", p.accent, 0.75)}
        {one("alert", p.alert, 0.75)}
        {one("dim", p.line, 0.6)}
      </defs>
    </svg>
  );
};

// ---------------------------------------------------------------------------
// Line icons (engine/icons.ts: stroke-only paths in a 24 x 24 box) drawn as
// drafted parts. Each part draws on with pathLength and can sit at its own
// offset, which is how the icon beat explodes the assembly.
// ---------------------------------------------------------------------------
export const IconParts: React.FC<{
  paths: string[];
  /** Top-left of the icon's box and its size, px. */
  x: number;
  y: number;
  size: number;
  /** Draw progress of part i. */
  t: (i: number) => number;
  color: (i: number) => string;
  /** Stroke width in px. */
  w?: number;
  /** Offset of part i from its assembled place, px. */
  offset?: (i: number) => P2;
  o?: number;
}> = ({ paths, x, y, size, t, color, w = W.med, offset, o }) => {
  const k = 24 / size;
  return (
    <svg x={x} y={y} width={size} height={size} viewBox="0 0 24 24" overflow="visible" fill="none" opacity={o}>
      {paths.map((d, i) => {
        const p = t(i);
        if (p <= 0) return null;
        const off = offset ? offset(i) : [0, 0];
        return (
          <path
            key={i}
            d={d}
            pathLength={1}
            strokeDasharray="1 1"
            strokeDashoffset={p >= 1 ? 0 : 1 - p}
            stroke={color(i)}
            strokeWidth={w * k}
            strokeLinecap="round"
            strokeLinejoin="round"
            transform={off[0] || off[1] ? `translate(${r1(off[0] * k * 10) / 10} ${r1(off[1] * k * 10) / 10})` : undefined}
          />
        );
      })}
    </svg>
  );
};

/** Corner points of a rectangle, clockwise from the top-left. */
export const rectPts = (x0: number, y0: number, x1: number, y1: number): P2[] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];

// ---------------------------------------------------------------------------
// Type
// ---------------------------------------------------------------------------
const wipe = (p: number): string | undefined => (p >= 1 ? undefined : `inset(-30% ${r1((1 - p) * 104)}% -30% -4%)`);

export type Align = "left" | "center" | "right";
const flexAlign = (a: Align) => (a === "center" ? "center" : a === "right" ? "flex-end" : "flex-start");

/** Display block: each fitted line is one nowrap div that sets with a
 * left-to-right plot wipe. (x, y) is the cap top of the first line; for
 * centre/right alignment x is the centre / right edge. */
export const Display: React.FC<{
  block: Block;
  f: Face;
  x: number;
  y: number;
  color: string;
  frame: number;
  at: number;
  align?: Align;
  /** Extra per-line style (e.g. a stencil mask). */
  lineStyle?: React.CSSProperties;
  tabular?: boolean;
  dur?: number;
  stagger?: number;
  z?: number;
}> = ({ block, f, x, y, color, frame, at, align = "left", lineStyle, tabular, dur = UNIT, stagger = STAG, z }) => {
  if (!block.lines.length) return null;
  const left = align === "left" ? x : align === "center" ? x - FRAME_W : x - FRAME_W * 2;
  return (
    <div
      style={{
        position: "absolute",
        left,
        top: y - block.capTop,
        width: align === "left" ? undefined : FRAME_W * 2,
        display: "flex",
        flexDirection: "column",
        alignItems: flexAlign(align),
        zIndex: z,
      }}
    >
      {block.lines.map((line, i) => {
        const p = pr(frame, at + i * stagger, dur);
        return (
          <div
            key={i}
            style={{
              ...faceCss(f),
              whiteSpace: "nowrap",
              height: block.pitch,
              lineHeight: `${block.pitch}px`,
              fontSize: block.size,
              letterSpacing: `${block.track}em`,
              fontVariantNumeric: tabular ? "tabular-nums" : undefined,
              color,
              clipPath: wipe(p),
              opacity: p <= 0 ? 0 : 1,
              ...lineStyle,
            }}
          >
            {line}
          </div>
        );
      })}
    </div>
  );
};

/** Characters typed so far, the rest laid out transparently (no reflow). */
const Typed: React.FC<{ text: string; n: number }> = ({ text, n }) => {
  if (n >= text.length) return <>{text}</>;
  return (
    <>
      {text.slice(0, Math.max(0, n))}
      <span style={{ opacity: 0 }}>{text.slice(Math.max(0, n))}</span>
    </>
  );
};

/** Mono label block (already upper-cased by the caller): types on, line
 * after line. (x, y) is the top-left of the first line box. */
export const Mono: React.FC<{
  block: Block;
  f: Face;
  x: number;
  y: number;
  color: string;
  frame: number;
  at: number;
  align?: Align;
  /** Frames for the whole block to type. */
  dur?: number;
  z?: number;
}> = ({ block, f, x, y, color, frame, at, align = "left", dur, z }) => {
  if (!block.lines.length) return null;
  const total = block.lines.reduce((n, l) => n + l.length, 0);
  const span = dur ?? Math.min(18, Math.max(8, Math.round(total * 0.6)));
  const typed = Math.round(lin(frame, at, span) * total);
  const left = align === "left" ? x : align === "center" ? x - FRAME_W : x - FRAME_W * 2;
  let before = 0;
  return (
    <div style={{ position: "absolute", left, top: y, width: align === "left" ? undefined : FRAME_W * 2, display: "flex", flexDirection: "column", alignItems: flexAlign(align), zIndex: z }}>
      {block.lines.map((line, i) => {
        const n = typed - before;
        before += line.length;
        return (
          <div
            key={i}
            style={{ ...faceCss(f), whiteSpace: "nowrap", height: block.pitch, lineHeight: `${block.pitch}px`, fontSize: block.size, letterSpacing: `${block.track}em`, color }}
          >
            <Typed text={line} n={n} />
          </div>
        );
      })}
    </div>
  );
};

/** Fit for a mono label / caption block. */
export const fitMono = (text: string, f: Face, o: { maxW: number; cap: number; maxLines?: number; maxH?: number; track?: number }): Block =>
  fitBlock(text.toUpperCase(), f, { maxW: o.maxW, maxH: o.maxH, cap: o.cap, maxLines: o.maxLines ?? 1, track: o.track ?? 0.08, lead: 1.75 });

/** Hand-written note: lines written on left to right, set at a slight
 * angle. Prints the text exactly as the script wrote it. */
export const Note: React.FC<{ block: Block; f: Face; x: number; y: number; color: string; frame: number; at: number; tilt?: number; align?: Align; z?: number }> = ({
  block,
  f,
  x,
  y,
  color,
  frame,
  at,
  tilt = -2,
  align = "left",
  z,
}) => {
  if (!block.lines.length) return null;
  const left = align === "left" ? x : align === "center" ? x - FRAME_W : x - FRAME_W * 2;
  const per = 10;
  return (
    <div
      style={{
        position: "absolute",
        left,
        top: y,
        width: align === "left" ? undefined : FRAME_W * 2,
        display: "flex",
        flexDirection: "column",
        alignItems: flexAlign(align),
        transform: `rotate(${tilt}deg)`,
        transformOrigin: align === "left" ? "0% 50%" : align === "center" ? "50% 50%" : "100% 50%",
        zIndex: z,
      }}
    >
      {block.lines.map((line, i) => {
        const p = lin(frame, at + i * (per - 2), per);
        return (
          <div
            key={i}
            style={{ ...faceCss(f), whiteSpace: "nowrap", height: block.pitch, lineHeight: `${block.pitch}px`, fontSize: block.size, color, clipPath: wipe(p), opacity: p <= 0 ? 0 : 1 }}
          >
            {line}
          </div>
        );
      })}
    </div>
  );
};

// ---------------------------------------------------------------------------
// The secondary line (content.sub): a hand note on some seeds, the label
// face on the others. It prints content.sub and nothing else.
// ---------------------------------------------------------------------------
export interface SubFit {
  hand: boolean;
  block: Block;
}

export function fitSub(text: string, look: BlueprintLook, fc: Faces, o: { maxW: number; maxLines?: number; maxH?: number; cap?: number }): SubFit {
  if (!text) return { hand: look.handNote, block: emptyBlock(0) };
  if (look.handNote) {
    return { hand: true, block: fitBlock(text, fc.note, { maxW: o.maxW, maxH: o.maxH, cap: o.cap ?? 34, maxLines: o.maxLines ?? 2, lead: 1.72 }) };
  }
  return { hand: false, block: fitMono(text, fc.label, { maxW: o.maxW, maxH: o.maxH, cap: (o.cap ?? 34) * 0.88, maxLines: o.maxLines ?? 2, track: 0.06 }) };
}

export const Sub: React.FC<{ fit: SubFit; fc: Faces; look: BlueprintLook; x: number; y: number; frame: number; at: number; align?: Align; color?: string; tilt?: number }> = ({
  fit,
  fc,
  look,
  x,
  y,
  frame,
  at,
  align = "left",
  color,
  tilt,
}) => {
  if (!fit.block.lines.length) return null;
  return fit.hand ? (
    <Note block={fit.block} f={fc.note} x={x} y={y} color={color ?? look.palette.accent} frame={frame} at={at} align={align} tilt={tilt} />
  ) : (
    <Mono block={fit.block} f={fc.label} x={x} y={y} color={color ?? look.palette.dim} frame={frame} at={at} align={align} />
  );
};

// ---------------------------------------------------------------------------
// View label (content.kicker): a datum marker, the label, a rule that
// extends to the column edge. Renders nothing for an empty label.
// ---------------------------------------------------------------------------
export const KICKER_H = 48;

export const Kicker: React.FC<{
  text: string;
  look: BlueprintLook;
  fc: Faces;
  frame: number;
  at: number;
  /** Centre line of the label. */
  y: number;
  x?: number;
  /** Right end of the rule. */
  to?: number;
  color?: string;
  mark?: string;
}> = ({ text, look, fc, frame, at, y, x = COL.l, to = COL.r, color, mark }) => {
  if (!text) return null;
  const p = look.palette;
  const label = text.toUpperCase();
  const track = 0.14;
  const fit = fitLine(label, fc.label, { maxW: to - x - 110, cap: 25, track });
  const typed = Math.round(lin(frame, at + 3, Math.min(14, Math.max(6, label.length * 0.5))) * label.length);
  const tm = pr(frame, at, 8);
  const textX = x + 38;
  const ruleX = textX + fit.w + 18;
  const tr = pr(frame, at + 6, UNIT);
  const mc = mark ?? p.accent;
  return (
    <>
      <svg width={FRAME_W} height={KICKER_H} viewBox={`0 0 ${FRAME_W} ${KICKER_H}`} style={{ position: "absolute", left: 0, top: y - KICKER_H / 2, overflow: "visible" }} fill="none">
        {tm > 0 && <path d={`M${x} ${KICKER_H / 2 - 13}L${x + 22} ${KICKER_H / 2}L${x} ${KICKER_H / 2 + 13}Z`} fill={mc} opacity={tm} />}
        {ruleX < to - 30 && <Ln x1={ruleX} y1={KICKER_H / 2} x2={to} y2={KICKER_H / 2} t={tr} c={p.line} w={W.hair} />}
        {ruleX < to - 30 && tr >= 1 && <Ln x1={to} y1={KICKER_H / 2 - 9} x2={to} y2={KICKER_H / 2 + 9} c={p.line} w={W.hair} />}
      </svg>
      <div
        style={{
          ...faceCss(fc.label),
          position: "absolute",
          left: textX,
          top: y - KICKER_H / 2,
          height: KICKER_H,
          lineHeight: `${KICKER_H}px`,
          whiteSpace: "nowrap",
          fontSize: fit.size,
          letterSpacing: `${track}em`,
          color: color ?? p.dim,
        }}
      >
        <Typed text={label} n={typed} />
      </div>
    </>
  );
};

// ---------------------------------------------------------------------------
// Callout bubble: a ring that sweeps on, then a single character sets.
// ---------------------------------------------------------------------------
export const Bubble: React.FC<{
  cx: number;
  cy: number;
  r: number;
  /** Ring progress. */
  t: number;
  /** Character progress. */
  tt: number;
  text: string;
  f: Face;
  c: string;
  textColor?: string;
  /** Solid fill behind the character (the sheet shows through otherwise). */
  fill?: string;
  w?: number;
}> = ({ cx, cy, r, t, tt, text, f, c, textColor, fill, w = W.med }) => {
  if (t <= 0) return null;
  const box = r * 2 + 16;
  const size = fitOneLine(text, f.m, { maxW: r * 1.25, base: (r * 1.02) / f.m.cap });
  const dy = ((f.m.asc - f.m.desc) / 2 - f.m.cap / 2) * size;
  return (
    <div style={{ position: "absolute", left: cx - box / 2, top: cy - box / 2, width: box, height: box }}>
      <svg width={box} height={box} viewBox={`0 0 ${box} ${box}`} fill="none" style={{ position: "absolute", inset: 0, overflow: "visible" }}>
        {fill && <circle cx={box / 2} cy={box / 2} r={r} fill={fill} opacity={clamp(t * 2)} />}
        <Arc cx={box / 2} cy={box / 2} r={r} t={t} c={c} w={w} />
      </svg>
      {text && tt > 0 && (
        <div
          style={{
            ...faceCss(f),
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            whiteSpace: "nowrap",
            fontSize: size,
            lineHeight: 1,
            color: textColor ?? c,
            transform: `translateY(${r1(-dy)}px)`,
            clipPath: tt >= 1 ? undefined : `inset(${r1((1 - tt) * 100)}% 0 0 0)`,
          }}
        >
          {text}
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Numbers
// ---------------------------------------------------------------------------
/** A count toward a script number string ("9,000,000", "8.6", "40"). While
 * counting it keeps the target's grouping and decimals; at p >= 1 it is the
 * script's string, untouched. */
export function countTo(target: string, p: number): string {
  if (p >= 1) return target;
  const raw = target.replace(/,/g, "");
  const n = Number(raw);
  if (!Number.isFinite(n)) return target;
  const dec = raw.includes(".") ? raw.length - raw.indexOf(".") - 1 : 0;
  const v = (n * clamp(p)).toFixed(dec);
  if (!target.includes(",")) return v;
  const [int, frac] = v.split(".");
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return frac ? `${grouped}.${frac}` : grouped;
}

/** A script number (chart value) as text: plain digits with thousands
 * grouping, the value itself never rounded. */
export function numText(v: number): string {
  const s = String(v);
  if (!/^-?\d+(\.\d+)?$/.test(s)) return s;
  const neg = s.startsWith("-");
  const [int, frac] = (neg ? s.slice(1) : s).split(".");
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${neg ? "-" : ""}${grouped}${frac ? `.${frac}` : ""}`;
}

/** Count toward a chart value; settles on numText(v). */
export function countNum(v: number, p: number): string {
  if (p >= 1) return numText(v);
  const s = String(v);
  if (!/^-?\d+(\.\d+)?$/.test(s)) return s;
  const dec = s.includes(".") ? s.length - s.indexOf(".") - 1 : 0;
  const cur = Number((v * clamp(p)).toFixed(dec));
  const body = Math.abs(cur).toFixed(dec);
  const [int, frac] = body.split(".");
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${v < 0 ? "-" : ""}${grouped}${frac ? `.${frac}` : ""}`;
}
