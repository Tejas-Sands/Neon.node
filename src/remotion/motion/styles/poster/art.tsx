// styles/poster/art.tsx — Poster's object library (engine/library): objects
// and ornaments are flat colour, like everything else in the style — no
// glow, gradient, shadow, blur or texture; hard ease, no overshoot, no
// bounce, no fades. Shapes only: no words.
//
// COLOUR comes from the scene's scheme (ground / ink / accent): scenes pass
// it (`scheme`, optional; the Gallery and the contract use the look's first
// scheme). Solids paint in `shape` (the accent when it reads on the ground,
// else the ink); a risk object is ink only.
//
// OBJECTS, three treatments:
//   0 flat      the solid, large and flat, in the shape colour.
//   1 disc      a disc in the shape colour, the solid knocked out of it in
//               the colour type takes on that block.
//   2 two-tone  the solid in the shape colour over its own outline in ink,
//               printed off register down-right.
//   Without a solid, the line art in heavy strokes (as the kit's IconShape).
// ORNAMENTS:
//   pointer   block arrow, shaft + head, three chevron bars
//   ring      a heavy ellipse, a box with a keyline, a two-tone box
//   underline a heavy bar, a bar + rule, a segmented bar
//   accent    a seal (scalloped disc), an 8-point star, a 16-point burst
//   frame     hazard bands top and bottom, hazard corners, heavy corner
//             brackets — ink stays within FRAME_PAD of the box edge
// MOTION: entrances wipe (uncovered from the left edge), flip (grows from
// its bottom edge, like a block) and stamp (lands from 1.3x); all on the
// style's hard ease in one unit. Idles none and sway (a slow turn, like the
// seal's). Ornaments wipe on from their leading edge.
import React from "react";
import { useCurrentFrame } from "remotion";
import { ICONS } from "../../engine/icons";
import type { Entrance, Idle } from "../../engine/library/motion";
import { SOLIDS } from "../../engine/library/objects";
import type { OrnamentRole } from "../../engine/library/ornaments";
import { entrancePick, idlePick } from "../../engine/library/picks";
import { clamp, hash } from "../../engine/rng";
import type { ObjectArtProps, OrnamentArtProps, StyleArt } from "../../engine/types";
import { inU, wipeClip } from "./kit";
import { U, schemeFor, type PosterLook, type Scheme } from "./look";

const TREATMENTS = ["flat", "disc", "two-tone"] as const;
const ENTRANCES: readonly Entrance[] = ["wipe", "flip", "stamp"];
const IDLES: readonly Idle[] = ["none", "sway"];
const ORNAMENTS: Readonly<Record<OrnamentRole, number>> = { pointer: 3, ring: 3, underline: 3, accent: 3, frame: 3 };
/** An object's entrance in frames: one unit on the hard ease, plus the
 * creep into place. */
export const ENTER_DUR = U + 2;
/** A frame's ink keeps within this many px of its box edge. */
export const FRAME_PAD = 30;

const mod = (v: number, n: number) => ((Math.floor(v) % n) + n) % n;
const r1 = (v: number) => Number(v.toFixed(1));
type P = [number, number];
const pts = (list: P[]) => list.map(([x, y]) => `${r1(x)},${r1(y)}`).join(" ");

/** The scheme the Gallery paints with (scene 0's). */
const galleryScheme = (look: PosterLook) => schemeFor(look, 0);

/** The 24-unit figure in one colour: the solid, else heavy line art. */
const figure = (id: string, color: string, outline = 0) => {
  const sil = SOLIDS[id];
  if (sil)
    return sil.map((d, i) => (outline ? <path key={i} d={d} fill="none" stroke={color} strokeWidth={outline} strokeLinejoin="round" /> : <path key={i} d={d} fill={color} />));
  return (
    <g fill="none" stroke={color} strokeWidth={outline ? outline + 2.7 : 2.7} strokeLinecap="round" strokeLinejoin="round">
      {(ICONS[id] ?? ICONS.node).map((d, i) => (
        <path key={i} d={d} />
      ))}
    </g>
  );
};

/** A library figure flat in one colour (the solid, else heavy line art):
 * the scenes' oversized figure behind the text. */
export const LibraryShape: React.FC<{ id: string; size: number; color: string }> = ({ id, size, color }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" style={{ overflow: "visible", display: "block" }}>
    {figure(id, color)}
  </svg>
);

/** A slow turn (the seal's pace), easing in over 12 frames. */
const swayRot = (f: number, since: number, salt: number) => {
  if (f < since) return 0;
  const k = f - since;
  return 1.4 * clamp(k / 12) * Math.sin((2 * Math.PI * k) / (150 + Math.floor(hash(salt, 21) * 60)));
};

// ---------------------------------------------------------------------------
// Objects
// ---------------------------------------------------------------------------
/** `scheme`: the colours of the field the object stands on (scenes pass the
 * scene's, inverted on an inverted half). */
export const PosterObject: React.FC<ObjectArtProps<PosterLook> & { scheme?: Scheme }> = ({ look, id, size, variant, at, salt, risk = false, scheme }) => {
  const f = useCurrentFrame();
  if (f < at) return null;
  const s = scheme ?? galleryScheme(look);
  const enter = entrancePick(salt, ENTRANCES);
  const idle = idlePick(salt, IDLES);
  const p = inU(f, at);
  const tr = mod(variant, TREATMENTS.length);
  const shape = risk ? s.ink : s.shape;
  let body: React.ReactNode;
  if (tr === 1) {
    const knock = risk ? s.ground : s.onShape;
    body = (
      <>
        <circle cx={12} cy={12} r={12} fill={shape} />
        <g transform="translate(4.8 4.8) scale(0.6)">{figure(id, knock)}</g>
      </>
    );
  } else if (tr === 2) {
    // The outline printed off register, then the solid over it with a
    // ground-coloured gap round it (so the two read apart in a two-colour
    // palette too, where the solid is the ink).
    body = (
      <g transform="translate(1.2 1.2) scale(0.86)">
        <g transform="translate(2.2 2.2)">{figure(id, s.ink, 1.2)}</g>
        {figure(id, s.ground, 2.4)}
        {figure(id, shape)}
      </g>
    );
  } else {
    body = figure(id, shape);
  }
  // Entrance: wipe uncovers from the left; flip grows from the bottom
  // edge; stamp lands from 1.3x. Never a fade.
  const settled = f >= at + ENTER_DUR;
  const rot = idle === "sway" ? swayRot(f, at + ENTER_DUR, salt) : 0;
  const tf = [
    !settled && enter === "flip" && p < 1 ? `scaleY(${p.toFixed(4)})` : "",
    !settled && enter === "stamp" && p < 1 ? `scale(${(1 + 0.3 * (1 - p)).toFixed(4)})` : "",
    rot ? `rotate(${rot.toFixed(3)}deg)` : "",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <div style={{ position: "relative", width: size, height: size }}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        style={{
          position: "absolute",
          inset: 0,
          overflow: "visible",
          transform: tf || undefined,
          transformOrigin: enter === "flip" ? "50% 100%" : "50% 50%",
          clipPath: !settled && enter === "wipe" ? wipeClip(p, "left") : undefined,
        }}
      >
        {body}
      </svg>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Ornaments
// ---------------------------------------------------------------------------
const arrowPts = (x: number, y: number, w: number, h: number): P[] => [
  [x, y + h * 0.3],
  [x + w * 0.56, y + h * 0.3],
  [x + w * 0.56, y],
  [x + w, y + h / 2],
  [x + w * 0.56, y + h],
  [x + w * 0.56, y + h * 0.7],
  [x, y + h * 0.7],
];

const starPts = (cx: number, cy: number, R: number, inner: number, n: number): P[] =>
  Array.from({ length: n * 2 }, (_, i): P => {
    const a = -Math.PI / 2 + (Math.PI * i) / n;
    const r = i % 2 === 0 ? R : R * inner;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  });

/** Diagonal hazard stripes filling a box, alternating `a` and `b`. */
const Hazard: React.FC<{ x: number; y: number; w: number; h: number; a: string; b: string; id: string }> = ({ x, y, w, h, a, b, id }) => {
  const stripe = 16;
  const n = Math.ceil((w + h) / (stripe * 2)) + 1;
  return (
    <g>
      <clipPath id={id}>
        <rect x={x} y={y} width={w} height={h} />
      </clipPath>
      <rect x={x} y={y} width={w} height={h} fill={b} />
      <g clipPath={`url(#${id})`}>
        {Array.from({ length: n }, (_, i) => {
          const x0 = x - h + i * stripe * 2;
          return <polygon key={i} points={pts([[x0, y + h], [x0 + stripe, y + h], [x0 + stripe + h, y], [x0 + h, y]])} fill={a} />;
        })}
      </g>
    </g>
  );
};

/** `scheme` as for objects. */
export const PosterOrnament: React.FC<OrnamentArtProps<PosterLook> & { scheme?: Scheme }> = ({ look, role, w, h, variant, at, salt, scheme }) => {
  const f = useCurrentFrame();
  if (f < at) return null;
  const s = scheme ?? galleryScheme(look);
  const v = mod(variant, ORNAMENTS[role]);
  const shape = s.shape;
  const ink = s.ink;
  // Hazard stripes need two colours: the third, else the ground.
  const stripe2 = shape !== ink ? shape : s.ground;
  const p = inU(f, at);
  const uid = `pz${mod(salt, 1e9)}`;
  let g: React.ReactNode = null;
  if (role === "pointer") {
    const ah = Math.min(h - 8, (w - 8) * 0.6);
    const y = (h - ah) / 2;
    if (v === 0) g = <polygon points={pts(arrowPts(4, y, w - 8, ah))} fill={shape} />;
    else if (v === 1) {
      const t = Math.max(8, ah * 0.2);
      const head = Math.min(ah * 0.9, (w - 8) * 0.4);
      g = (
        <>
          <rect x={4} y={h / 2 - t / 2} width={w - 8 - head + 2} height={t} fill={ink} />
          <polygon points={pts([[w - 4 - head, y], [w - 4, h / 2], [w - 4 - head, y + ah]])} fill={shape} />
        </>
      );
    } else {
      const c = Math.min(ah * 0.55, (w - 8) / 3.4);
      const t = Math.max(8, c * 0.34);
      g = [0, 1, 2].map((i) => <polyline key={i} points={pts([[4 + t / 2 + i * c * 1.1, y + t / 2], [4 + t / 2 + i * c * 1.1 + c, h / 2], [4 + t / 2 + i * c * 1.1, y + ah - t / 2]])} fill="none" stroke={i === 2 ? shape : ink} strokeWidth={t} strokeLinecap="square" strokeLinejoin="miter" />);
    }
  } else if (role === "ring") {
    if (v === 0) g = <ellipse cx={w / 2} cy={h / 2} rx={w / 2 - 8} ry={h / 2 - 8} fill="none" stroke={shape} strokeWidth={12} />;
    else if (v === 1)
      g = (
        <>
          <rect x={6} y={6} width={w - 12} height={h - 12} fill="none" stroke={shape} strokeWidth={10} />
          <rect x={20} y={20} width={Math.max(4, w - 40)} height={Math.max(4, h - 40)} fill="none" stroke={ink} strokeWidth={3} />
        </>
      );
    else
      g = (
        <>
          <rect x={12} y={12} width={w - 18} height={h - 18} fill="none" stroke={ink} strokeWidth={6} />
          <rect x={6} y={6} width={w - 18} height={h - 18} fill="none" stroke={shape} strokeWidth={10} />
        </>
      );
  } else if (role === "underline") {
    const bh = Math.min(22, h - 8);
    const y = (h - bh) / 2;
    if (v === 0) g = <rect x={4} y={y} width={w - 8} height={bh} fill={shape} />;
    else if (v === 1)
      g = (
        <>
          <rect x={4} y={y - 4} width={w - 8} height={bh * 0.7} fill={shape} />
          <rect x={4} y={y + bh * 0.7 + 2} width={(w - 8) * 0.62} height={5} fill={ink} />
        </>
      );
    else {
      const n = Math.max(4, Math.round((w - 8) / 80));
      const gap = 10;
      const bw = (w - 8 - (n - 1) * gap) / n;
      g = Array.from({ length: n }, (_, i) => <rect key={i} x={4 + i * (bw + gap)} y={y} width={bw} height={bh} fill={i === n - 1 ? ink : shape} />);
    }
  } else if (role === "accent") {
    const R = Math.min(w, h) / 2 - 4;
    const cx = w / 2;
    const cy = h / 2;
    const turn = f * 0.14;
    const P0 = v === 0 ? starPts(cx, cy, R, 0.935, 28) : v === 1 ? starPts(cx, cy, R, 0.5, 8) : starPts(cx, cy, R, 0.72, 16);
    g = (
      <g transform={v === 0 ? `rotate(${turn.toFixed(2)} ${r1(cx)} ${r1(cy)})` : undefined}>
        <polygon points={pts(P0)} fill={shape} />
        {v === 0 && <circle cx={cx} cy={cy} r={R * 0.62} fill="none" stroke={s.onShape} strokeWidth={4} />}
      </g>
    );
  } else {
    const band = 22;
    if (v === 0)
      g = (
        <>
          <Hazard x={0} y={0} w={w} h={band} a={ink} b={stripe2} id={`${uid}a`} />
          <Hazard x={0} y={h - band} w={w} h={band} a={ink} b={stripe2} id={`${uid}b`} />
        </>
      );
    else if (v === 1) {
      const L = Math.min(110, w / 3, h / 2);
      const corner = (cx: number, cy: number, dx: number, dy: number, k: number) => (
        <g key={k}>
          <Hazard x={dx > 0 ? cx : cx - L} y={dy > 0 ? cy : cy - band} w={L} h={band} a={ink} b={stripe2} id={`${uid}h${k}`} />
          <Hazard x={dx > 0 ? cx : cx - band} y={dy > 0 ? cy + band : cy - L} w={band} h={L - band} a={ink} b={stripe2} id={`${uid}v${k}`} />
        </g>
      );
      g = [corner(0, 0, 1, 1, 0), corner(w, 0, -1, 1, 1), corner(w, h, -1, -1, 2), corner(0, h, 1, -1, 3)];
    } else {
      const t = 12;
      const a = 40;
      const c: [number, number, number, number][] = [
        [0, 0, 1, 1],
        [w, 0, -1, 1],
        [w, h, -1, -1],
        [0, h, 1, -1],
      ];
      g = c.map(([x, y, dx, dy], i) => <path key={i} d={`M ${r1(x + dx * a)} ${r1(y + dy * (t / 2))} H ${r1(x + dx * (t / 2))} V ${r1(y + dy * a)}`} fill="none" stroke={i % 2 ? shape : ink} strokeWidth={t} strokeLinecap="square" />);
    }
  }
  // Pointers and underlines wipe on along their length; the rest are
  // uncovered from the left as one block.
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ position: "absolute", left: 0, top: 0, overflow: "visible", clipPath: wipeClip(p, "left") }}>
      {g}
    </svg>
  );
};

export const art: StyleArt<PosterLook> = {
  treatments: TREATMENTS,
  ornaments: ORNAMENTS,
  entrances: ENTRANCES,
  idles: IDLES,
  enterDur: ENTER_DUR,
  ground: (look) => galleryScheme(look).ground,
  Object: PosterObject,
  Ornament: PosterOrnament,
};
