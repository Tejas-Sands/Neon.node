// motion/engine/moves/parts.tsx — the pieces every big move is drawn with: a
// huge word, a painted shape, a line drawing, and the opening a covering move
// comes through. All paint is the style's (StyleMoves).
import React from "react";
import { AbsoluteFill } from "remotion";
import { face, faceCss, flexFamily, type Face } from "../fonts";
import { ICONS } from "../icons";
import { hash } from "../rng";
import { SAFE } from "../safe";
import { fitOneLine } from "../text";
import type { ShapePaint, StyleMoves } from "../types";

export const { W, H } = SAFE;
/** Where covering moves centre: the middle of the content column. */
export const CX = W / 2;
export const CY = H * 0.41;
/** A field reaches this far past the frame, so a jolt never shows its edge. */
export const OVER = 60;
export const px = (v: number) => `${v.toFixed(2)}px`;

export interface Painted {
  paint: StyleMoves<unknown>;
  look: unknown;
}

/** Undoes a style's own fill (gradient, halo) where a move recolours a word. */
export const FLAT: React.CSSProperties = { textShadow: "none", backgroundImage: "none", filter: "none", WebkitTextFillColor: "currentcolor" };

export const caseOf = (p: Painted, voice: 0 | 1, text: string) => (p.paint.type(p.look, voice, 100).upper ? text.toUpperCase() : text);
export const faceOf = (p: Painted, voice: 0 | 1): Face => face(p.paint.type(p.look, voice, 100).face);

/** Largest size (up to `base`) at which `text` fits `maxW` in one line. */
export const sizeFor = (p: Painted, voice: 0 | 1, text: string, maxW: number, base: number) =>
  fitOneLine(caseOf(p, voice, text), faceOf(p, voice).m, { maxW, base, trackingEm: p.paint.type(p.look, voice, 100).track });

/** One huge line, centred on (x, y), whole. `weight` stretches the face. */
export const Word: React.FC<Painted & { text: string; voice?: 0 | 1; size: number; x?: number; y?: number; weight?: number; transform?: string; opacity?: number; css?: React.CSSProperties }> = ({ paint, look, text, voice = 0, size, x = CX, y = CY, weight, transform = "", opacity, css }) => {
  const t = paint.type(look, voice, size);
  const f = face(t.face);
  const type = weight === undefined ? faceCss(f) : { ...faceCss(f), fontFamily: flexFamily(f), fontWeight: weight };
  return (
    <div style={{ position: "absolute", left: x, top: y, width: 0, height: 0, display: "flex", alignItems: "center", justifyContent: "center", opacity, transform }}>
      <div style={{ ...type, fontSize: size, lineHeight: 1, letterSpacing: t.track ? `${t.track}em` : undefined, whiteSpace: "nowrap", flex: "none", ...t.css, ...css }}>{t.upper ? text.toUpperCase() : text}</div>
    </div>
  );
};

/** A closed path painted the style's way, in frame px. */
export const Shape: React.FC<{ s: ShapePaint; d: string; opacity?: number }> = ({ s, d, opacity }) => {
  // Named by its tones: the same sheen defined twice on a page is the same.
  const id = s.sheen && `sheen-${s.sheen.join("-").replace(/[^\w-]/g, "_")}`;
  return (
    <g opacity={opacity}>
      {s.sheen && (
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          {s.sheen.map(([at, tone]) => <stop key={at} offset={at} stopColor={tone} />)}
        </linearGradient>
      )}
      {s.drop && <path d={d} fill={s.drop.color} stroke={s.drop.color} strokeWidth={s.width} transform={`translate(${s.drop.dx} ${s.drop.dy})`} />}
      {s.halo?.map((h, i) => <path key={i} d={d} fill="none" stroke={h.color} strokeWidth={h.width} strokeLinejoin="round" />)}
      <path d={d} fill={id ? `url(#${id})` : s.fill} stroke={s.edge} strokeWidth={s.width} strokeLinejoin="round" />
    </g>
  );
};

/** A frame-sized SVG layer; shapes may run past the frame. */
export const Layer: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
    {children}
  </svg>
);

export const circle = (x: number, y: number, r: number) => `M${(x - r).toFixed(2)} ${y.toFixed(2)}a${r.toFixed(2)} ${r.toFixed(2)} 0 1 0 ${(2 * r).toFixed(2)} 0a${r.toFixed(2)} ${r.toFixed(2)} 0 1 0 ${(-2 * r).toFixed(2)} 0Z`;

/** A line drawing's strokes in the style's edge and glow; the parent sets the
 * coordinate space (24 units across). `k` = px per unit. */
export const Strokes: React.FC<{ s: ShapePaint; paths: string[]; k: number; width?: number }> = ({ s, paths, k, width = 1.6 }) => (
  <g fill="none" strokeLinecap="round" strokeLinejoin="round">
    {s.halo?.map((h, i) => paths.map((d, j) => <path key={`${i}-${j}`} d={d} stroke={h.color} strokeWidth={width + h.width / k} />))}
    {paths.map((d, j) => <path key={j} d={d} stroke={s.edge} strokeWidth={width} />)}
  </g>
);

export const pathsOf = (id: string): string[] => ICONS[id] ?? [];

// ---------------------------------------------------------------------------
// The opening
// ---------------------------------------------------------------------------
const APERTURES = 4;

/** An opening `e` of the way open (0 shut, 1 past the frame's corners), grown
 * by `grow` px, as a CSS clip-path. */
export function aperture(kind: number, e: number, x: number, y: number, grow = 0): string {
  const pts = (l: [number, number][]) => `polygon(${l.map(([a, b]) => `${px(a)} ${px(b)}`).join(", ")})`;
  if (kind === 0) return `circle(${px(Math.max(0, e * 1500 + (e > 0 ? grow : 0)))} at ${px(x)} ${px(y)})`;
  if (kind === 1) {
    // Doors sliding apart along a slanted seam.
    const h = e * 1500 + grow;
    return pts([[-200, y - h + 90], [W + 200, y - h - 90], [W + 200, y + h - 90], [-200, y + h + 90]]);
  }
  if (kind === 2) {
    const r = e * 2500 + grow * 1.4;
    return pts([[x, y - r], [x + r, y], [x, y + r], [x - r, y]]);
  }
  // A slanted sheet crossing the frame.
  const w = -260 + e * 1600 + grow;
  return pts([[-400, -200], [w + 160, -200], [w - 160, H + 200], [-400, H + 200]]);
}

/** A covering move's stage: the field, through an edged opening. */
export const Cover: React.FC<Painted & { e: number; salt: number; v: number; children: React.ReactNode }> = ({ paint, look, e, salt, v, children }) => {
  const Field = paint.Field;
  const kind = Math.floor(hash(salt, 61) * APERTURES);
  const body = (
    <>
      <div style={{ position: "absolute", inset: -OVER }}>
        <Field look={look} v={v} />
      </div>
      {children}
    </>
  );
  if (e >= 1) return <AbsoluteFill style={{ isolation: "isolate" }}>{body}</AbsoluteFill>;
  const s = paint.shard(look, 0);
  return (
    <>
      <div style={{ position: "absolute", inset: 0, clipPath: aperture(kind, e, CX, CY, s.width * 2.5), background: s.edge }} />
      <div style={{ position: "absolute", inset: 0, clipPath: aperture(kind, e, CX, CY), isolation: "isolate" }}>{body}</div>
    </>
  );
};
