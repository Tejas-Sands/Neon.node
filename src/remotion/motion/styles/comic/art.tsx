// styles/comic/art.tsx — Comic's object library (engine/library): objects
// inked like the style's lettering (flat colour, a 6 px ink outline, Ben-Day
// shade) and ornaments cut from the same ink. Shapes only: no words, no
// speech balloons, no sound words.
//
// OBJECTS, three treatments:
//   0 inked   the Tabler solid in a flat colour with a 6 px ink outline and
//             Ben-Day dots on its shadow side (without a solid: the line art
//             stroked wide in the colour, outlined, its lines inked on top).
//   1 burst   the inked figure on a jagged impact burst (never a word in it).
//   2 inset   the inked figure in a small tilted panel: tint, ink border,
//             Ben-Day corner.
// ORNAMENTS (the box a scene gives is the mark's own box):
//   pointer   fat block arrow, block arrow with an ink drop, chevron blocks
//   ring      jagged burst outline, double burst outline, jagged box
//   underline speed lines, a bar with speed gaps, a zigzag bolt
//   accent    impact strokes, a small star burst, radiating wedges
//   frame     ink corner bars, corner triangles, double corners — ink stays
//             within FRAME_PAD of the box edge
// MOTION: entrances pop (the style's pop: first contact a third of the way,
// a 2-frame impact hold, a small overshoot), stamp (slams down from 1.6x
// with the same hold), slide; idles wiggle (a shake) and none.
import React from "react";
import { useCurrentFrame } from "remotion";
import { contrastRatio } from "../../engine/color";
import { ICONS } from "../../engine/icons";
import { type Entrance, type Idle, enterPose, idlePose } from "../../engine/library/motion";
import { SOLIDS } from "../../engine/library/objects";
import type { OrnamentRole } from "../../engine/library/ornaments";
import { entrancePick, idlePick } from "../../engine/library/picks";
import { clamp, hash } from "../../engine/rng";
import type { ObjectArtProps, OrnamentArtProps, StyleArt } from "../../engine/types";
import { HOLD, INK, U, WHITE, burstPoints, popP } from "./kit";
import type { ComicLook } from "./look";

const TREATMENTS = ["inked", "burst", "inset"] as const;
const ENTRANCES: readonly Entrance[] = ["pop", "stamp", "slide"];
const IDLES: readonly Idle[] = ["wiggle", "none"];
const ORNAMENTS: Readonly<Record<OrnamentRole, number>> = { pointer: 3, ring: 3, underline: 3, accent: 3, frame: 3 };
/** An object's entrance in frames: a pop and its impact hold, and a little. */
export const ENTER_DUR = U + HOLD + 2;
/** A frame's ink keeps within this many px of its box edge. */
export const FRAME_PAD = 30;
/** The ink outline round an object, px. */
const OUTLINE = 6;

const mod = (v: number, n: number) => ((Math.floor(v) % n) + n) % n;

/** Scale of a pop or stamp at frame f (1 at rest, 0 before `at`). */
function popScale(kind: Entrance, f: number, at: number): number {
  const p = popP(f, at, U);
  if (kind === "stamp") return 1.6 + (1 - 1.6) * p;
  return 0.3 + (1 - 0.3) * p;
}

// ---------------------------------------------------------------------------
// Objects
// ---------------------------------------------------------------------------
/** The inked figure in a g x g box (viewBox 24). */
const Inked: React.FC<{ id: string; g: number; fill: string; line: string; dot: string; salt: number; tag: string }> = ({ id, g, fill, line, dot, salt, tag }) => {
  const u = 24 / g;
  const sil = SOLIDS[id];
  const paths = ICONS[id] ?? ICONS.node;
  const out = OUTLINE * 2 * u;
  // Ben-Day dots on the shadow side: a dot grid masked by the figure and by
  // a diagonal half.
  const pitch = Math.max(1.1, 9 * u);
  const r = pitch * 0.26;
  const turn = hash(salt, 8) < 0.5 ? 1 : -1;
  const shape = (extra: number, colour: string) =>
    sil
      ? sil.map((d, i) => <path key={i} d={d} fill={colour} stroke={colour} strokeWidth={extra} strokeLinejoin="round" />)
      : paths.map((d, i) => <path key={i} d={d} fill="none" stroke={colour} strokeWidth={3.4 + extra} strokeLinecap="round" strokeLinejoin="round" />);
  return (
    <svg width={g} height={g} viewBox="0 0 24 24" style={{ position: "absolute", overflow: "visible" }}>
      <defs>
        <pattern id={`${tag}p`} width={pitch} height={pitch} patternUnits="userSpaceOnUse">
          <circle cx={pitch / 2} cy={pitch / 2} r={r} fill={dot} />
        </pattern>
        <mask id={`${tag}m`} maskUnits="userSpaceOnUse" x={-6} y={-6} width={36} height={36}>
          {shape(0, "#fff")}
        </mask>
        <linearGradient id={`${tag}g`} x1={turn > 0 ? 0 : 1} y1={0} x2={turn > 0 ? 1 : 0} y2={1}>
          <stop offset="0.5" stopColor="#000" />
          <stop offset="0.62" stopColor="#fff" />
        </linearGradient>
        <mask id={`${tag}h`} maskUnits="userSpaceOnUse" x={-6} y={-6} width={36} height={36}>
          <rect x={-6} y={-6} width={36} height={36} fill={`url(#${tag}g)`} />
        </mask>
      </defs>
      {shape(out, INK)}
      {shape(0, fill)}
      <g mask={`url(#${tag}m)`}>
        <rect x={-6} y={-6} width={36} height={36} fill={`url(#${tag}p)`} mask={`url(#${tag}h)`} />
      </g>
      {!sil && (
        <g fill="none" stroke={line} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
          {paths.map((d, i) => (
            <path key={i} d={d} />
          ))}
        </g>
      )}
    </svg>
  );
};

export const ComicObject: React.FC<ObjectArtProps<ComicLook>> = ({ look, id, size, variant, at, salt, risk = false }) => {
  const f = useCurrentFrame();
  if (f < at) return null;
  const enter = entrancePick(salt, ENTRANCES);
  const idle = idlePick(salt, IDLES);
  const entering = f < at + ENTER_DUR;
  let scale = 1;
  let x = 0;
  let opacity = 1;
  let rot = 0;
  if (entering) {
    if (enter === "slide") {
      const p = enterPose("slide", f, at, ENTER_DUR, salt);
      x = p.x * size;
      opacity = p.opacity;
    } else scale = popScale(enter, f, at);
  } else rot = idlePose(idle, f, at + ENTER_DUR, salt).rot;
  const tr = mod(variant, TREATMENTS.length);
  const fills = [look.box, look.accent, WHITE, look.tints[0]?.tint ?? WHITE];
  const fill = risk ? INK : fills[mod(hash(salt, 5) * fills.length, fills.length)];
  // Lines and dots in ink, or in white on a fill too dark for ink to read.
  const line = risk || contrastRatio(INK, fill) < 4.5 ? WHITE : INK;
  const dot = line;
  const tag = `cm${mod(salt, 1e6)}${id.replace(/[^a-z0-9]/g, "")}${tr}`;
  let body: React.ReactNode;
  if (tr === 1) {
    const g = size * 0.5;
    body = (
      <>
        <svg width={size} height={size} style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
          <polygon points={burstPoints(size, mod(salt, 9973), 13, 0.8)} fill={risk ? look.accent : fill === WHITE ? look.box : WHITE} stroke={INK} strokeWidth={OUTLINE} strokeLinejoin="miter" />
        </svg>
        <div style={{ position: "absolute", left: (size - g) / 2, top: (size - g) / 2, width: g, height: g }}>
          <Inked id={id} g={g} fill={fill} line={line} dot={dot} salt={salt} tag={tag} />
        </div>
      </>
    );
  } else if (tr === 2) {
    const w = size * 0.84;
    const g = size * 0.56;
    const tint = look.tints[mod(hash(salt, 6) * look.tints.length, look.tints.length)] ?? { tint: WHITE, dot: INK };
    const tilt = (hash(salt, 7) - 0.5) * 8;
    const border = Math.max(4, Math.round(size * 0.035));
    const { pitch, r } = look.dot;
    const dots = `radial-gradient(circle, ${tint.dot} ${r}px, transparent ${(r + 0.8).toFixed(1)}px)`;
    body = (
      <div style={{ position: "absolute", left: (size - w) / 2, top: (size - w) / 2, width: w, height: w, transform: `rotate(${tilt.toFixed(2)}deg)` }}>
        <div
          style={{
            position: "absolute",
            inset: 0,
            boxSizing: "border-box",
            border: `${border}px solid ${INK}`,
            background: tint.tint,
            overflow: "hidden",
          }}
        >
          <div
            style={{
              position: "absolute",
              inset: 0,
              backgroundImage: `${dots}, ${dots}`,
              backgroundSize: `${pitch}px ${pitch}px`,
              backgroundPosition: `0 0, ${pitch / 2}px ${pitch / 2}px`,
              maskImage: "linear-gradient(to bottom right, black 0%, black 18%, transparent 55%)",
              WebkitMaskImage: "linear-gradient(to bottom right, black 0%, black 18%, transparent 55%)",
            }}
          />
        </div>
        <div style={{ position: "absolute", left: (w - g) / 2, top: (w - g) / 2, width: g, height: g }}>
          <Inked id={id} g={g} fill={fill === tint.tint ? WHITE : fill} line={line} dot={dot} salt={salt} tag={tag} />
        </div>
      </div>
    );
  } else {
    const g = size * 0.78;
    body = (
      <div style={{ position: "absolute", left: (size - g) / 2, top: (size - g) / 2, width: g, height: g }}>
        <Inked id={id} g={g} fill={fill} line={line} dot={dot} salt={salt} tag={tag} />
      </div>
    );
  }
  const tf = [x ? `translateX(${x.toFixed(2)}px)` : "", scale !== 1 ? `scale(${scale.toFixed(4)})` : "", rot ? `rotate(${rot.toFixed(3)}deg)` : ""].filter(Boolean).join(" ");
  return (
    <div style={{ position: "relative", width: size, height: size }}>
      <div style={{ position: "absolute", inset: 0, opacity, transform: tf || undefined }}>{body}</div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Ornaments
// ---------------------------------------------------------------------------
const r1 = (v: number) => Number(v.toFixed(1));
const pts = (list: [number, number][]) => list.map(([x, y]) => `${r1(x)},${r1(y)}`).join(" ");

/** A jagged outline round an ellipse inscribed in w x h (inset by `ins`). */
function jagged(w: number, h: number, ins: number, salt: number, n: number, depth: number): string {
  const out: [number, number][] = [];
  const rx = w / 2 - ins;
  const ry = h / 2 - ins;
  for (let i = 0; i < n * 2; i++) {
    const a = (Math.PI * i) / n - Math.PI / 2;
    const j = hash(salt * 37 + 5, i);
    const k = i % 2 === 0 ? 1 : 1 - depth - j * depth * 0.4;
    // A superellipse (squarish), so a wide token's ends stay inside.
    const c = Math.cos(a);
    const s = Math.sin(a);
    const e = 1 / Math.pow(Math.pow(Math.abs(c), 4) + Math.pow(Math.abs(s), 4), 1 / 4);
    out.push([w / 2 + c * e * rx * k, h / 2 + s * e * ry * k]);
  }
  return pts(out);
}

/** A fat right-pointing block arrow filling w x h (the kit Arrow's shape). */
const arrowPts = (x: number, y: number, w: number, h: number) =>
  pts([
    [x, y + h * 0.3],
    [x + w * 0.54, y + h * 0.3],
    [x + w * 0.54, y],
    [x + w, y + h / 2],
    [x + w * 0.54, y + h],
    [x + w * 0.54, y + h * 0.7],
    [x, y + h * 0.7],
  ]);

const ComicOrnament: React.FC<OrnamentArtProps<ComicLook>> = ({ look, role, w, h, variant, at, salt }) => {
  const f = useCurrentFrame();
  if (f < at) return null;
  const v = mod(variant, ORNAMENTS[role]);
  const m = Math.min(w, h);
  const line = 5;
  // Pointers and underlines wipe on from the left; everything else pops.
  const wipe = role === "pointer" || role === "underline";
  const p = wipe ? clamp((f - at) / 6) : 1;
  const s = wipe ? 1 : popScale("pop", f, at);
  const fill = v === 1 ? look.accent : look.box;
  let g: React.ReactNode = null;
  if (role === "pointer") {
    const ah = Math.min(h - 8, (w - 8) * 0.72);
    const y = (h - ah) / 2;
    if (v === 2) {
      const c = Math.min(ah, w / 3.2);
      g = [0, 1, 2].map((i) => {
        const x0 = 4 + i * c * 1.05;
        return <polygon key={i} points={pts([[x0, y], [x0 + c * 0.45, y], [x0 + c, y + ah / 2], [x0 + c * 0.45, y + ah], [x0, y + ah], [x0 + c * 0.55, y + ah / 2]])} fill={look.box} stroke={INK} strokeWidth={line} strokeLinejoin="miter" />;
      });
    } else {
      g = (
        <>
          {v === 1 && <polygon points={arrowPts(10, y + 6, w - 16, ah)} fill={INK} />}
          <polygon points={arrowPts(4, y, w - 16, ah)} fill={fill} stroke={INK} strokeWidth={line} strokeLinejoin="miter" />
        </>
      );
    }
  } else if (role === "ring") {
    if (v === 2) {
      // A jagged box: zigzag edges round the token.
      const z: [number, number][] = [];
      const step = Math.max(18, m * 0.16);
      const d = Math.min(10, m * 0.07);
      const nx = Math.max(2, Math.round((w - 12) / step));
      const ny = Math.max(2, Math.round((h - 12) / step));
      const x0 = 6;
      const y0 = 6;
      const x1 = w - 6;
      const y1 = h - 6;
      for (let i = 0; i < nx; i++) z.push([x0 + ((x1 - x0) * i) / nx, i % 2 ? y0 + d : y0]);
      for (let i = 0; i < ny; i++) z.push([i % 2 ? x1 - d : x1, y0 + ((y1 - y0) * i) / ny]);
      for (let i = 0; i < nx; i++) z.push([x1 - ((x1 - x0) * i) / nx, i % 2 ? y1 - d : y1]);
      for (let i = 0; i < ny; i++) z.push([i % 2 ? x0 + d : x0, y1 - ((y1 - y0) * i) / ny]);
      g = <polygon points={pts(z)} fill="none" stroke={INK} strokeWidth={line} strokeLinejoin="miter" />;
    } else {
      const n = Math.max(12, Math.round((w + h) / 26));
      g = (
        <>
          {v === 1 && <polygon points={jagged(w, h, 4, mod(salt, 997), n, 0.1)} fill="none" stroke={look.box} strokeWidth={line + 6} strokeLinejoin="miter" />}
          <polygon points={jagged(w, h, 4, mod(salt, 997), n, 0.1)} fill="none" stroke={INK} strokeWidth={line} strokeLinejoin="miter" />
        </>
      );
    }
  } else if (role === "underline") {
    const cy = h / 2;
    if (v === 0) {
      g = [0, 1, 2].map((i) => {
        const y = cy + (i - 1) * Math.min(12, h * 0.28);
        const len = w * [0.96, 0.78, 0.6][i];
        return <line key={i} x1={4} y1={y} x2={4 + len - 8} y2={y} stroke={INK} strokeWidth={[6, 5, 4][i]} strokeLinecap="round" />;
      });
    } else if (v === 1) {
      const bh = Math.min(16, h * 0.4);
      const gaps = [0.62, 0.74, 0.83];
      g = (
        <>
          <rect x={4} y={cy - bh / 2} width={w - 8} height={bh} fill={INK} />
          {gaps.map((gx, i) => (
            <rect key={i} x={w * gx} y={cy - bh / 2 - 1} width={Math.max(4, w * 0.025)} height={bh + 2} fill={look.box} />
          ))}
        </>
      );
    } else {
      const zz: [number, number][] = [];
      const k = 7;
      const a = Math.min(h * 0.3, 12);
      for (let i = 0; i <= k; i++) zz.push([4 + ((w - 8) * i) / k, cy + (i % 2 ? -a : a)]);
      const top = zz.map(([x, y]): [number, number] => [x, y - 5]);
      const bot = zz.map(([x, y]): [number, number] => [x, y + 5]).reverse();
      g = <polygon points={pts([...top, ...bot])} fill={look.box} stroke={INK} strokeWidth={4} strokeLinejoin="miter" />;
    }
  } else if (role === "accent") {
    const cx = w / 2;
    const cy = h / 2;
    if (v === 1) {
      g = (
        <g transform={`translate(${r1((w - m) / 2)} ${r1((h - m) / 2)})`}>
          <polygon points={burstPoints(m, mod(salt, 991), 8, 0.5)} fill={look.box} stroke={INK} strokeWidth={4} strokeLinejoin="miter" />
        </g>
      );
    } else {
      const n = v === 0 ? 5 : 7;
      g = Array.from({ length: n }, (_, i) => {
        const a = -Math.PI / 2 + ((i - (n - 1) / 2) * Math.PI) / (n + 1) + (v === 2 ? 0 : -0.3);
        const r0 = m * (v === 0 ? 0.18 : 0.12);
        const r1v = m * 0.46;
        const c = Math.cos(a);
        const sn = Math.sin(a);
        if (v === 0) return <line key={i} x1={r1(cx + c * r0)} y1={r1(cy + 10 + sn * r0)} x2={r1(cx + c * r1v)} y2={r1(cy + 10 + sn * r1v)} stroke={INK} strokeWidth={5} strokeLinecap="round" />;
        const half = 0.09;
        return <polygon key={i} points={pts([[cx + c * r0, cy + sn * r0], [cx + Math.cos(a - half) * r1v, cy + Math.sin(a - half) * r1v], [cx + Math.cos(a + half) * r1v, cy + Math.sin(a + half) * r1v]])} fill={INK} />;
      });
    }
  } else {
    // Frames: corner bars, corner triangles, double corners.
    const a = Math.min(m * 0.24, 80);
    const t = 8;
    const corners: [number, number, number, number][] = [
      [0, 0, 1, 1],
      [w, 0, -1, 1],
      [w, h, -1, -1],
      [0, h, 1, -1],
    ];
    if (v === 1) {
      const c = Math.min(a * 0.6, FRAME_PAD + 4);
      g = corners.map(([x, y, sx, sy], i) => <polygon key={i} points={pts([[x, y], [x + sx * c, y], [x, y + sy * c]])} fill={INK} />);
    } else {
      const bar = (x: number, y: number, sx: number, sy: number, inset: number, colour: string, wd: number, key: string) => (
        <path key={key} d={`M ${r1(x + sx * (inset + a))} ${r1(y + sy * inset)} H ${r1(x + sx * inset)} V ${r1(y + sy * (inset + a))}`} fill="none" stroke={colour} strokeWidth={wd} strokeLinecap="square" />
      );
      g = corners.map(([x, y, sx, sy], i) => (
        <g key={i}>
          {v === 2 && bar(x, y, sx, sy, t / 2 + 12, look.box, t, "b")}
          {bar(x, y, sx, sy, t / 2, INK, t, "a")}
        </g>
      ));
    }
  }
  const clip = wipe && p < 1 ? `inset(-20% ${((1 - p) * 100).toFixed(1)}% -20% -20%)` : undefined;
  return (
    <svg
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      style={{ position: "absolute", left: 0, top: 0, overflow: "visible", clipPath: clip, transform: s !== 1 ? `scale(${s.toFixed(4)})` : undefined }}
    >
      {g}
    </svg>
  );
};

export const art: StyleArt<ComicLook> = {
  treatments: TREATMENTS,
  ornaments: ORNAMENTS,
  entrances: ENTRANCES,
  idles: IDLES,
  enterDur: ENTER_DUR,
  ground: (look) => look.page.bg,
  Object: ComicObject,
  Ornament: ComicOrnament,
};
