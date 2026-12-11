// styles/poster/kit.tsx — the Poster style's primitives.
//
// Everything here is flat: solid rectangles and type. Type never fades; it
// comes out from behind the edge of its own line box (CapLine) or is
// uncovered by a block edge (Tag). Blocks grow from an edge (Slab).
//
// TEXT SAFETY: every line of text is ONE `whiteSpace: "nowrap"` div whose
// content was broken into whole-word lines by engine/text.ts. A justified
// line is still one nowrap div; the browser only spreads it to the measure.
import React from "react";
import { useCurrentFrame } from "remotion";
import { face, faceCss, type Face } from "../../engine/fonts";
import { ICONS } from "../../engine/icons";
import { COLUMN_W, SAFE } from "../../engine/safe";
import { WIDTH_MARGIN, fitLines, fitOneLine, textWidth } from "../../engine/text";
import { EASE, prog } from "../../engine/timeline";
import { STAG, U, type Align, type EnterFrom, type PosterLook, type Scheme } from "./look";

// --- Frame geometry ---------------------------------------------------------
export const X0 = SAFE.side;
export const W = COLUMN_W;
export const Y0 = Math.round(SAFE.H * SAFE.top);
export const Y1 = Math.round(SAFE.H * (1 - SAFE.bottom));
export const COL_H = Y1 - Y0;
/** Heavy rule thickness. */
export const RULE = 8;

export const facesOf = (look: PosterLook) => ({ display: face(look.display), label: face(look.label) });
export const up = (s: string) => s.toUpperCase();
export const ease = EASE.out;
/** 0 -> 1 over one unit starting at `at`. */
export const inU = (frame: number, at: number, units = 1) => prog(frame, at, at + U * units, ease);

/** Width of one unbroken run at 1px, em: measured advances plus tracking, no
 * safety margin (kerning only ever tightens it). */
export const emW = (text: string, f: Face, tracking = 0) => textWidth(text, f.m, 1, tracking) / WIDTH_MARGIN;

/** Extra word spacing for stacked display lines, em. Wide display faces
 * carry a space far narrower than their letters (Unbounded, Syne: ~0.24 of
 * an N), so a justified line reads as one word ("ROUTERISA"). Brings every
 * space up to 40% of an N; condensed faces already clear it and get 0. */
export const wordGap = (f: Face) => Math.max(0, 0.4 * emW("N", f) - (emW("N N", f) - emW("NN", f)));
const spacesIn = (s: string) => s.split(" ").length - 1;

/** Distance from the top of a `lineHeight: 1` box to the cap line. */
const capTop = (f: Face, size: number) => size * (0.5 + (f.m.asc - f.m.desc) / 2 - f.m.cap);

// ---------------------------------------------------------------------------
// CapLine — one nowrap line set in a box exactly as tall as its capitals, so
// stacked lines and the blocks behind them align to the letterforms and not
// to the font's line box. The line enters from behind the box edge.
// ---------------------------------------------------------------------------
export interface CapLineProps {
  text: string;
  f: Face;
  size: number;
  color: string;
  /** Box width, px. */
  width: number;
  /** Spread the line to exactly `width`. */
  justify?: boolean;
  align?: "left" | "centre" | "right";
  /** letter-spacing, em (unjustified lines only). */
  tracking?: number;
  /** word-spacing, em: must match what the line was measured with. */
  wordSpace?: number;
  /** Entrance progress, 0..1. */
  p?: number;
  from?: EnterFrom | "above";
  /** Mixed-case text: leave room for descenders inside the mask. */
  mixed?: boolean;
  /** Figures only: a mask barely larger than the cap box, so a huge numeral
   * swapping in never crosses the line set under it. */
  tight?: boolean;
}

export const CapLine: React.FC<CapLineProps> = ({ text, f, size, color, width, justify, align = "left", tracking = 0, wordSpace = 0, p = 1, from = "below", mixed, tight }) => {
  if (!text) return null;
  const capH = f.m.cap * size;
  const padT = size * (tight ? 0.03 : 0.34);
  const padB = size * (tight ? 0.03 : mixed ? 0.32 : 0.27);
  const padX = Math.ceil(size * 0.08);
  const maskH = capH + padT + padB;
  const move =
    p >= 1 ? undefined : from === "side" ? `translateX(${-(1 - p) * (width + 2 * padX)}px)` : `translateY(${(from === "above" ? -1 : 1) * (1 - p) * maskH}px)`;
  const css: React.CSSProperties = {
    position: "absolute",
    left: padX,
    top: padT - capTop(f, size),
    width,
    whiteSpace: "nowrap",
    ...faceCss(f),
    fontSize: size,
    lineHeight: 1,
    letterSpacing: !justify && tracking ? `${tracking}em` : undefined,
    wordSpacing: wordSpace ? `${wordSpace.toFixed(4)}em` : undefined,
    fontVariantLigatures: "none",
    color,
    textAlign: justify ? "justify" : align === "centre" ? "center" : align,
    textAlignLast: justify ? "justify" : undefined,
    textJustify: justify ? "inter-character" : undefined,
    transform: move,
  };
  return (
    <div style={{ position: "relative", width, height: capH, flexShrink: 0 }}>
      <div style={{ position: "absolute", left: -padX, right: -padX, top: -padT, bottom: -padB, overflow: "hidden" }}>
        <div style={css}>{text}</div>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Slab — a solid rectangle that grows from an edge.
// ---------------------------------------------------------------------------
export type Edge = "left" | "right" | "top" | "bottom";

export const Slab: React.FC<{ color: string; p?: number; from?: Edge; style?: React.CSSProperties }> = ({ color, p = 1, from = "left", style }) => {
  const horizontal = from === "left" || from === "right";
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        background: color,
        transformOrigin: from === "left" ? "0 50%" : from === "right" ? "100% 50%" : from === "top" ? "50% 0" : "50% 100%",
        transform: p >= 1 ? undefined : horizontal ? `scaleX(${p})` : `scaleY(${p})`,
        ...style,
      }}
    />
  );
};

/** clip-path that uncovers a box from one edge. */
export const wipeClip = (p: number, from: Edge): string | undefined => {
  if (p >= 1) return undefined;
  const r = `${((1 - p) * 100).toFixed(3)}%`;
  return from === "left" ? `inset(0 ${r} 0 0)` : from === "right" ? `inset(0 0 0 ${r})` : from === "top" ? `inset(0 0 ${r} 0)` : `inset(${r} 0 0 0)`;
};

// ---------------------------------------------------------------------------
// Labels — the grotesque, uppercase, tracked. Tag: knocked out of a solid
// block. Kicker: a tag, or a bare label hung under a heavy rule (per look).
// ---------------------------------------------------------------------------
export const LABEL_TRACK = 0.08;

export interface LabelSpec {
  lines: string[];
  size: number;
  capH: number;
  /** Ink width of the widest line, px. */
  w: number;
  /** First cap line to last baseline, px. */
  h: number;
  pitch: number;
}

export function labelSpec(text: string, f: Face, base: number, maxW: number, maxLines = 2): LabelSpec | null {
  const t = up(text.trim());
  if (!t) return null;
  const fit = fitLines(t, f.m, { maxW, base, min: Math.round(base * 0.72), maxLines, trackingEm: LABEL_TRACK });
  const size = fit.size;
  const capH = f.m.cap * size;
  const pitch = Math.round(size * 1.24);
  const w = Math.ceil(Math.max(...fit.lines.map((l) => emW(l, f, LABEL_TRACK) * size)) - LABEL_TRACK * size);
  return { lines: fit.lines, size, capH, w, h: (fit.lines.length - 1) * pitch + capH, pitch };
}

/** Lines of a label, cap-aligned. */
export const LabelLines: React.FC<{ spec: LabelSpec; f: Face; color: string; width: number; align?: Align; p?: number; from?: EnterFrom | "above" }> = ({
  spec,
  f,
  color,
  width,
  align = "left",
  p = 1,
  from,
}) => (
  <div style={{ width, height: spec.h, position: "relative", flexShrink: 0 }}>
    {spec.lines.map((l, i) => (
      <div key={i} style={{ position: "absolute", left: 0, top: i * spec.pitch }}>
        <CapLine text={l} f={f} size={spec.size} color={color} width={width} align={align} tracking={LABEL_TRACK} p={p} from={from} />
      </div>
    ))}
  </div>
);

export const TAG_PAD_X = 22;
export const TAG_PAD_Y = 17;
export const tagH = (spec: LabelSpec) => Math.round(spec.h + 2 * TAG_PAD_Y);
export const tagW = (spec: LabelSpec) => spec.w + 2 * TAG_PAD_X;

/** A label knocked out of a solid block. The block wipes in from its left
 * edge and uncovers the text. */
export const Tag: React.FC<{ spec: LabelSpec; f: Face; bg: string; fg: string; p?: number; from?: Edge }> = ({ spec, f, bg, fg, p = 1, from = "left" }) => (
  <div style={{ position: "relative", width: tagW(spec), height: tagH(spec), background: bg, clipPath: wipeClip(p, from), flexShrink: 0 }}>
    <div style={{ position: "absolute", left: TAG_PAD_X, top: TAG_PAD_Y }}>
      <LabelLines spec={spec} f={f} color={fg} width={spec.w + 4} />
    </div>
  </div>
);

export interface KickerSpec {
  label: LabelSpec;
  tag: boolean;
  w: number;
  h: number;
}

const KICKER_SIZE = 30;
const RULE_GAP = 18;

export function kickerSpec(text: string, look: PosterLook, f: Face, maxW = W, forceTag = false): KickerSpec | null {
  const tag = forceTag || look.kicker === "tag";
  const label = labelSpec(text, f, Math.round(KICKER_SIZE * look.typeScale), tag ? maxW - 2 * TAG_PAD_X : maxW);
  if (!label) return null;
  return tag ? { label, tag, w: tagW(label), h: tagH(label) } : { label, tag, w: maxW, h: Math.round(RULE + RULE_GAP + label.h) };
}

export const Kicker: React.FC<{ k: KickerSpec | null; f: Face; s: Scheme; at: number; align: Align; bg?: string; fg?: string; ink?: string }> = ({ k, f, s, at, align, bg, fg, ink }) => {
  const frame = useCurrentFrame();
  if (!k) return null;
  const p = inU(frame, at);
  if (k.tag) return <Tag spec={k.label} f={f} bg={bg ?? s.ink} fg={fg ?? s.ground} p={p} />;
  const color = ink ?? s.ink;
  return (
    <div style={{ width: k.w, height: k.h, position: "relative", flexShrink: 0 }}>
      <div style={{ position: "absolute", left: 0, top: 0, width: k.w, height: RULE }}>
        <Slab color={color} p={p} from="left" />
      </div>
      <div style={{ position: "absolute", left: 0, top: RULE + RULE_GAP }}>
        <LabelLines spec={k.label} f={f} color={color} width={k.w} align={align} p={inU(frame, at + STAG)} />
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Body — the script's secondary line in the grotesque, in its own case.
// ---------------------------------------------------------------------------
export interface BodySpec {
  lines: string[];
  size: number;
  capH: number;
  pitch: number;
  /** First cap line to last baseline, px. */
  h: number;
  w: number;
}

export function bodySpec(text: string, f: Face, o: { maxW: number; base: number; min?: number; maxLines: number }): BodySpec | null {
  const t = text.trim();
  if (!t) return null;
  const fit = fitLines(t, f.m, { maxW: o.maxW, base: o.base, min: o.min ?? Math.round(o.base * 0.66), maxLines: o.maxLines });
  const size = fit.size;
  const capH = f.m.cap * size;
  const pitch = Math.round(size * 1.3);
  return { lines: fit.lines, size, capH, pitch, h: (fit.lines.length - 1) * pitch + capH, w: o.maxW };
}

export const Body: React.FC<{ b: BodySpec | null; f: Face; color: string; at: number; align: Align; from?: EnterFrom }> = ({ b, f, color, at, align, from }) => {
  const frame = useCurrentFrame();
  if (!b) return null;
  return (
    <div style={{ width: b.w, height: b.h, position: "relative", flexShrink: 0 }}>
      {b.lines.map((l, i) => (
        <div key={i} style={{ position: "absolute", left: 0, top: i * b.pitch }}>
          <CapLine text={l} f={f} size={b.size} color={color} width={b.w} align={align} mixed p={inU(frame, at + i * STAG)} from={from} />
        </div>
      ))}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Block type — the stacked headline. Whole-word line breaks come from
// fitLines; then every line is sized on its own to the measure, so the block
// is justified on both edges. A short line is capped (absolutely, and
// against the smallest line) so two letters never become absurd; a block
// that is too tall is scaled as a whole, which keeps it a clean rectangle.
// ---------------------------------------------------------------------------
export interface BlockLine {
  text: string;
  size: number;
  capH: number;
  /** Fills the measure (false: capped, set to the look's alignment). */
  justified: boolean;
  /** Sits on a solid block. */
  boxed: boolean;
  /** Layout height: cap height, plus the block's padding when boxed. */
  h: number;
  padX: number;
  padY: number;
}

export interface BlockSpec {
  lines: BlockLine[];
  width: number;
  height: number;
  gap: number;
  /** Smallest and largest font size in the block. */
  minSize: number;
  maxSize: number;
}

export interface BlockOpts {
  maxW: number;
  maxH: number;
  maxLines: number;
  /** Largest cap height a line may reach, px. */
  maxCap: number;
  /** Which line sits on a block, chosen once the breaks are known; -1 none. */
  boxed?: (lines: string[]) => number;
  /** One word per line when the text is short enough. */
  perWord?: boolean;
  /** Largest size relative to the block's smallest line. Default 1.9. */
  spread?: number;
}

const BOX_PAD_X = 0.2; // of cap height
const BOX_PAD_Y = 0.17;
const LINE_GAP = 0.17; // of the median cap height

function buildBlock(lines: string[], f: Face, o: BlockOpts): BlockSpec {
  const cap = f.m.cap;
  const boxedAt = o.boxed ? o.boxed(lines) : -1;
  const gapEm = wordGap(f);
  const raw = lines.map((l, i) => o.maxW / (emW(l, f) * 1.004 + spacesIn(l) * gapEm + (i === boxedAt ? 2 * BOX_PAD_X * cap : 0)));
  const smallest = Math.min(...raw);
  const limit = Math.min(o.maxCap / cap, smallest * (o.spread ?? 1.9));
  const sizes = raw.map((r) => Math.min(r, limit));
  const caps = sizes.map((x) => x * cap).sort((a, b) => a - b);
  let gap = Math.max(10, LINE_GAP * caps[Math.floor(caps.length / 2)]);
  const heightOf = (k: number) => sizes.reduce((n, x, i) => n + x * cap * k * (i === boxedAt ? 1 + 2 * BOX_PAD_Y : 1), 0) + gap * k * (lines.length - 1);
  const total = heightOf(1);
  const k = total > o.maxH ? o.maxH / total : 1;
  gap *= k;
  const out: BlockLine[] = lines.map((text, i) => {
    const size = sizes[i] * k;
    const capH = size * cap;
    const boxed = i === boxedAt;
    const padX = boxed ? BOX_PAD_X * capH : 0;
    const padY = boxed ? BOX_PAD_Y * capH : 0;
    return { text, size, capH, justified: raw[i] <= limit, boxed, h: capH + 2 * padY, padX, padY };
  });
  return {
    lines: out,
    width: o.maxW * k,
    height: heightOf(k),
    gap,
    minSize: Math.min(...out.map((l) => l.size)),
    maxSize: Math.max(...out.map((l) => l.size)),
  };
}

export function fitBlock(text: string, f: Face, o: BlockOpts): BlockSpec | null {
  const t = up(text.trim());
  const words = t.split(/\s+/).filter(Boolean);
  if (!words.length) return null;
  const seen = new Set<string>();
  const candidates: BlockSpec[] = [];
  const add = (lines: string[]) => {
    const key = lines.join("\n");
    if (seen.has(key)) return;
    seen.add(key);
    candidates.push(buildBlock(lines, f, o));
  };
  if (o.perWord && words.length <= Math.min(6, o.maxLines)) {
    const b = buildBlock(words, f, o);
    // Good enough when the stack still spans most of the measure.
    if (b.width >= o.maxW * 0.5) return b;
  }
  for (let n = 1; n <= Math.min(o.maxLines, words.length); n++) {
    add(fitLines(t, f.m, { maxW: o.maxW, base: 1600, min: 6, maxLines: n }).lines);
  }
  // Largest block wins; a full-measure block beats a taller, narrower one,
  // and a capped (unjustified) line costs.
  const score = (b: BlockSpec) => Math.pow(b.width, 1.6) * b.height * Math.pow(0.86, b.lines.filter((l) => !l.justified).length);
  return candidates.reduce((best, b) => (score(b) > score(best) ? b : best));
}

/** Colours of a line's block: the accent when the type on it is large enough
 * (or the accent carries body text), otherwise an ink block. */
export const boxColors = (s: Scheme, size: number): { bg: string; fg: string } =>
  s.accentBody || size >= 80 ? { bg: s.accent, fg: s.onAccent } : { bg: s.ink, fg: s.ground };

export const TypeBlock: React.FC<{
  b: BlockSpec | null;
  f: Face;
  s: Scheme;
  at: number;
  align: Align;
  from: EnterFrom;
  color?: string;
  /** Colours of the boxed line; default boxColors(s, size). */
  box?: { bg: string; fg: string };
  stagger?: number;
}> = ({ b, f, s, at, align, from, color, box, stagger = STAG }) => {
  const frame = useCurrentFrame();
  if (!b) return null;
  const gapEm = wordGap(f);
  return (
    <div style={{ width: b.width, height: b.height, display: "flex", flexDirection: "column", gap: b.gap, flexShrink: 0 }}>
      {b.lines.map((l, i) => {
        const start = at + i * stagger;
        const lineAlign = l.justified ? "left" : align;
        if (!l.boxed) return <CapLine key={i} text={l.text} f={f} size={l.size} color={color ?? s.ink} width={b.width} justify={l.justified} align={lineAlign} wordSpace={gapEm} p={inU(frame, start)} from={from} />;
        const bc = box ?? boxColors(s, l.size);
        return (
          <div key={i} style={{ position: "relative", width: b.width, height: l.h, flexShrink: 0 }}>
            <Slab color={bc.bg} p={inU(frame, start)} from="left" />
            <div style={{ position: "absolute", left: l.padX, top: l.padY }}>
              <CapLine text={l.text} f={f} size={l.size} color={bc.fg} width={b.width - 2 * l.padX} justify={l.justified} align={lineAlign} wordSpace={gapEm} p={inU(frame, start + STAG)} from={from} />
            </div>
          </div>
        );
      })}
    </div>
  );
};

/** The last single-word line, else the last line. */
export const boxLast = (lines: string[]): number => {
  for (let i = lines.length - 1; i >= 0; i--) if (!/\s/.test(lines[i])) return i;
  return lines.length - 1;
};

// ---------------------------------------------------------------------------
// One-line display type at a given cap height or width.
// ---------------------------------------------------------------------------
/** Largest size at which `text` fits `maxW` on one line and its capitals are
 * no taller than `maxCap`. */
export const fitCap = (text: string, f: Face, maxW: number, maxCap: number): number =>
  Math.max(1, Math.min(maxCap / f.m.cap, maxW / (emW(text, f) * 1.004)));

/** Uniform-size lines that fit inside a circle of radius r: the largest
 * size over 1..maxLines whole-word line counts. */
export function fitInCircle(text: string, f: Face, r: number, maxLines = 4): { lines: string[]; size: number; pitch: number; capH: number } | null {
  const t = up(text.trim());
  if (!t) return null;
  let best: { lines: string[]; size: number; pitch: number; capH: number } | null = null;
  for (let n = 1; n <= maxLines; n++) {
    for (let w = r * 1.9; w >= r * 0.8; w -= r * 0.1) {
      const fit = fitLines(t, f.m, { maxW: w, base: Math.round(r * 0.9), min: 8, maxLines: n });
      if (fit.lines.length > n) continue;
      const capH = f.m.cap * fit.size;
      const pitch = capH * 1.22;
      const h = (fit.lines.length - 1) * pitch + capH;
      const widest = Math.max(...fit.lines.map((l) => emW(l, f) * fit.size));
      // Corners of the text block must stay inside the circle.
      if (Math.hypot(widest / 2, h / 2) > r) continue;
      if (!best || fit.size > best.size) best = { lines: fit.lines, size: fit.size, pitch, capH };
    }
  }
  return best;
}

export { fitOneLine };

// ---------------------------------------------------------------------------
// Icon silhouette — the engine's 24x24 line icons, filled. Each path of an
// icon gets a role: f = filled body, s = heavy stroke, c = a line cut out of
// the body in the ground colour, h = a hole in the ground colour. An icon
// this table does not know is drawn as heavy strokes.
// ---------------------------------------------------------------------------
const ICON_ROLES: Record<string, string> = {
  lock: "fsc",
  shield: "fc",
  key: "fsss",
  chip: "fhs",
  bolt: "f",
  globe: "fcc",
  coin: "fcc",
  phone: "fc",
  code: "sss",
  db: "ffc",
  eye: "fh",
  rocket: "fsh",
  warn: "fcc",
  clock: "fc",
  chart: "ssss",
  node: "fhc",
};
/** Extra cuts that make a filled body read (geometry only). */
const ICON_CUTS: Record<string, string[]> = {
  db: ["M4 6c0 1.7 3.6 3 8 3s8-1.3 8-3"],
  key: ["M6.6 8a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0-2.8 0"],
};

export const IconShape: React.FC<{ name: string; size: number; color: string; cut: string; style?: React.CSSProperties }> = ({ name, size, color, cut, style }) => {
  const paths = ICONS[name] ?? ICONS.node;
  const roles = ICON_ROLES[name] ?? "";
  const extra = ICON_CUTS[name] ?? [];
  const role = (i: number) => roles[i] ?? "s";
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" style={{ overflow: "visible", display: "block", ...style }}>
      {paths.map((d, i) => (role(i) === "f" ? <path key={`f${i}`} d={d} fill={color} stroke={color} strokeWidth={1.3} strokeLinejoin="round" /> : null))}
      {paths.map((d, i) => (role(i) === "s" ? <path key={`s${i}`} d={d} fill="none" stroke={color} strokeWidth={2.7} strokeLinecap="round" strokeLinejoin="round" /> : null))}
      {paths.map((d, i) => (role(i) === "h" ? <path key={`h${i}`} d={d} fill={cut} stroke={cut} strokeWidth={0.4} /> : null))}
      {paths.map((d, i) => (role(i) === "c" ? <path key={`c${i}`} d={d} fill="none" stroke={cut} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" /> : null))}
      {extra.map((d, i) => (
        <path key={`x${i}`} d={d} fill={name === "key" ? cut : "none"} stroke={cut} strokeWidth={name === "key" ? 0 : 1.5} strokeLinecap="round" />
      ))}
    </svg>
  );
};

// ---------------------------------------------------------------------------
// Giant — the one oversized, cropped element. Always grounded: a number or
// letter the scene itself carries, or its icon.
//
// Behind text (no zone) it is drawn in the scheme's ghost colour, on which
// ink still clears 7:1. When the text stack is short the scene hands it a
// zone clear of all text instead, and an icon is then drawn solid.
// ---------------------------------------------------------------------------
export interface Zone {
  top: number;
  bottom: number;
}

export const Giant: React.FC<{
  /** A numeral or letter the scene carries. */
  text?: string;
  /** An icon key. */
  icon?: string;
  f: Face;
  s: Scheme;
  /** Entrance progress. */
  p?: number;
  /** A band of the frame with no text in it. */
  zone?: Zone | null;
}> = ({ text, icon, f, s, p = 1, zone }) => {
  if (!text && !icon) return null;
  const slide = p >= 1 ? undefined : `translateX(${(1 - p) * 560}px)`;
  if (icon) {
    if (zone) {
      const zh = zone.bottom - zone.top;
      const size = Math.max(320, Math.min(820, zh * 1.06));
      const top = Math.max(204, zone.top + (zh - size) / 2);
      return (
        <div style={{ position: "absolute", left: SAFE.W - size * 0.86, top, transform: slide }}>
          <IconShape name={icon} size={size} color={s.shape} cut={s.ground} />
        </div>
      );
    }
    if (!s.ghost) return null;
    const size = 980;
    return (
      <div style={{ position: "absolute", left: SAFE.W - size + 170, top: 1560 - size, transform: slide }}>
        <IconShape name={icon} size={size} color={s.ghost} cut={s.ground} />
      </div>
    );
  }
  if (!s.ghost) return null;
  const t = up(String(text));
  const size = fitCap(t, f, zone ? 800 : 860, zone ? Math.min(780, zone.bottom - zone.top) : 900);
  const w = emW(t, f) * size;
  const capH = f.m.cap * size;
  return (
    <div style={{ position: "absolute", left: SAFE.W - w * 0.88, top: (zone ? zone.bottom : 1560) - capH, transform: slide }}>
      <CapLine text={t} f={f} size={size} color={s.ghost} width={Math.ceil(w) + 8} />
    </div>
  );
};

// ---------------------------------------------------------------------------
// Seal — a scalloped disc (the stamp). Its edge turns slowly; the text on
// it never moves.
// ---------------------------------------------------------------------------
export const Seal: React.FC<{ r: number; color: string; turn: number; points?: number }> = ({ r, color, turn, points = 28 }) => {
  const pts: string[] = [];
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * Math.PI * 2;
    const rr = i % 2 ? r * 0.935 : r;
    pts.push(`${(r + Math.cos(a) * rr).toFixed(2)},${(r + Math.sin(a) * rr).toFixed(2)}`);
  }
  return (
    <svg width={r * 2} height={r * 2} style={{ position: "absolute", left: 0, top: 0, overflow: "visible", transform: `rotate(${turn}deg)` }}>
      <polygon points={pts.join(" ")} fill={color} />
    </svg>
  );
};

// ---------------------------------------------------------------------------
// Layout helpers
// ---------------------------------------------------------------------------
/** The content column: x 90..990, y 288..1286. Children stack; `align` sets
 * the cross axis for everything that is not a full-measure block. */
export const Column: React.FC<{
  align: Align;
  children: React.ReactNode;
  top?: number;
  bottom?: number;
  justify?: "center" | "flex-start" | "flex-end";
}> = ({ align, children, top = Y0, bottom = Y1, justify = "center" }) => (
  <div
    style={{
      position: "absolute",
      left: X0,
      width: W,
      top,
      height: bottom - top,
      display: "flex",
      flexDirection: "column",
      alignItems: align === "centre" ? "center" : "flex-start",
      justifyContent: justify,
    }}
  >
    {children}
  </div>
);

export const Gap: React.FC<{ h: number }> = ({ h }) => <div style={{ height: h, flexShrink: 0 }} />;

/** Format a chart value for display: the script's own number, with
 * thousands separators; never rounded, abbreviated or re-united. While a
 * bar grows the value counts up at the settled value's own precision. */
export function formatValue(v: number, settled: number): string {
  const str = String(settled);
  const dec = str.includes("e") || !str.includes(".") ? 0 : str.length - str.indexOf(".") - 1;
  const fixed = Math.abs(v).toFixed(dec);
  const [int, frac] = fixed.split(".");
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const negative = v < 0 && Number(fixed) !== 0;
  return `${negative ? "-" : ""}${grouped}${frac ? `.${frac}` : ""}`;
}
