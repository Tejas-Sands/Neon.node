// styles/isometric/art.tsx — Isometric's object library (engine/library):
// objects and ornaments are toy blocks on the iso floor, built from the
// style's own geometry (faces at +/-30 degrees, sides shaded from the top
// colour by shadeOf, extrusions along the look's side). Shapes only: no
// words.
//
// OBJECTS, three treatments (block colours are the look's toys; ink on a
// toy's top clears 7:1 by contrastPairs):
//   0 floor tile  the icon printed on the top of an iso floor tile (a thin
//                 toy slab), in the toy ink.
//   1 extruded    the solid standing upright like the style's toy letters:
//                 the floor's ink on top, extruded along the iso axis in the
//                 extrusion colour display type uses (never projected).
//   2 cube        a toy cube, the icon on its lit face in the toy ink.
//   Without a solid, the line art is used (stroked). A risk object is a
//   white plate block with the plate's ink (the style's own icon tile).
// ORNAMENTS:
//   pointer   upright extruded block arrow, an arrow tile lying on the floor,
//             extruded double chevron
//   ring      extruded rounded frame, a ring lying on the floor, cubes round
//             the box
//   underline extruded bar, a row of floor tiles, a row of cubes
//   accent    a cube, two stacked cubes, three cubes in a pyramid
//   frame     extruded corner brackets, a cube on each corner, thin floor-ink
//             brackets — ink stays within FRAME_PAD of the box edge
// MOTION: entrances drop (from above, the toy bounce), rise (up off the
// floor) and flip; idles bob and none. Ornaments drop in.
import React from "react";
import { useCurrentFrame } from "remotion";
import { ICONS } from "../../engine/icons";
import { type Entrance, type Idle, objectPose, poseTransform } from "../../engine/library/motion";
import { SOLIDS } from "../../engine/library/objects";
import type { OrnamentRole } from "../../engine/library/ornaments";
import { entrancePick, idlePick } from "../../engine/library/picks";
import { clamp, hash } from "../../engine/rng";
import type { ObjectArtProps, OrnamentArtProps, StyleArt } from "../../engine/types";
import { C30, S30, U, bounce, lin } from "./kit";
import { PLATE, PLATE_INK, TOY_INK, shadeOf, type IsoLook } from "./look";

const TREATMENTS = ["floor tile", "extruded", "cube"] as const;
const ENTRANCES: readonly Entrance[] = ["drop", "rise", "flip"];
const IDLES: readonly Idle[] = ["bob", "none"];
const ORNAMENTS: Readonly<Record<OrnamentRole, number>> = { pointer: 3, ring: 3, underline: 3, accent: 3, frame: 3 };
/** An object's entrance in frames: a unit and the bounce's settle. */
export const ENTER_DUR = U + 4;
/** A frame's ink keeps within this many px of its box edge. */
export const FRAME_PAD = 30;

const mod = (v: number, n: number) => ((Math.floor(v) % n) + n) % n;
const r1 = (v: number) => Number(v.toFixed(1));
type P = [number, number];
const pts = (list: P[]) => list.map(([x, y]) => `${r1(x)},${r1(y)}`).join(" ");

/** The extrusion colour display type uses on this floor. */
const exColor = (look: IsoLook, toy: string) => (look.floor.bold ? toy : shadeOf(toy, "right"));
/** One px of extrusion along the look's side. */
const exStep = (look: IsoLook): P => [look.side * C30, S30 + 0.35];

/** A cube of side s with its bounding box's top-left at (x, y): box
 * 2 s C30 wide, 2 s tall. */
const Cube: React.FC<{ x: number; y: number; s: number; color: string }> = ({ x, y, s, color }) => {
  const w = s * C30;
  return (
    <>
      <polygon points={pts([[x, y + s / 2], [x + w, y + s], [x + w, y + 2 * s], [x, y + 1.5 * s]])} fill={shadeOf(color, "left")} />
      <polygon points={pts([[x + w, y + s], [x + 2 * w, y + s / 2], [x + 2 * w, y + 1.5 * s], [x + w, y + 2 * s]])} fill={shadeOf(color, "right")} />
      <polygon points={pts([[x + w, y], [x + 2 * w, y + s / 2], [x + w, y + s], [x, y + s / 2]])} fill={color} />
    </>
  );
};

/** `draw(fill)` stacked `depth` times along the extrusion in `side`, then
 * once on top in `top`. */
const Extruded: React.FC<{ look: IsoLook; depth: number; top: string; side: string; draw: (fill: string) => React.ReactNode; unit?: number }> = ({ look, depth, top, side, draw, unit = 1 }) => {
  const [sx, sy] = exStep(look);
  const n = Math.max(1, Math.round(depth));
  return (
    <>
      {Array.from({ length: n }, (_, i) => {
        const t = (n - i) * unit;
        return (
          <g key={i} transform={`translate(${r1(sx * t)} ${r1(sy * t)})`}>
            {draw(side)}
          </g>
        );
      })}
      {draw(top)}
    </>
  );
};

/** A 24-unit icon: the solid's paths, else its line art stroked. */
const iconOf = (id: string, color: string, stroke = 2) => {
  const sil = SOLIDS[id];
  if (sil) return sil.map((d, i) => <path key={i} d={d} fill={color} />);
  return (
    <g fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round">
      {(ICONS[id] ?? ICONS.node).map((d, i) => (
        <path key={i} d={d} />
      ))}
    </g>
  );
};

// ---------------------------------------------------------------------------
// Objects
// ---------------------------------------------------------------------------
/** `onPlate`: the object stands on a white plate, not the floor (scenes
 * pass it; the Gallery and the contract leave it off): the extruded figure
 * inks in the plate's ink instead of the floor's. */
export const IsoObject: React.FC<ObjectArtProps<IsoLook> & { onPlate?: boolean }> = ({ look, id, size, variant, at, salt, risk = false, onPlate = false }) => {
  const f = useCurrentFrame();
  const pose = objectPose(entrancePick(salt, ENTRANCES), idlePick(salt, IDLES), f, at, ENTER_DUR, salt);
  if (pose.opacity <= 0.001) return null;
  const tr = mod(variant, TREATMENTS.length);
  const toy = risk ? PLATE : look.toys[mod(hash(salt, 5) * 3, 3)];
  const ink = risk ? PLATE_INK : TOY_INK;
  let body: React.ReactNode;
  if (tr === 0) {
    // A floor tile: footprint a x a, thickness t; the box is 2 a C30 wide.
    const a = (size * 0.98) / (2 * C30);
    const t = Math.round(size * 0.07);
    const W = 2 * a * C30;
    const H = a + t;
    const x0 = (size - W) / 2;
    const y0 = (size - H) / 2 + size * 0.06;
    const top: P[] = [[x0 + a * C30, y0], [x0 + W, y0 + a / 2], [x0 + a * C30, y0 + a], [x0, y0 + a / 2]];
    // Unit square -> the top face: x along (C30, S30) a, y along (-C30, S30) a.
    const m = `matrix(${r1((C30 * a) / 24 * 100) / 100} ${r1((S30 * a) / 24 * 100) / 100} ${r1((-C30 * a) / 24 * 100) / 100} ${r1((S30 * a) / 24 * 100) / 100} ${r1(x0 + a * C30)} ${r1(y0)})`;
    body = (
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
        <polygon points={pts([top[3], top[2], [top[2][0], top[2][1] + t], [top[3][0], top[3][1] + t]])} fill={shadeOf(toy, "left")} />
        <polygon points={pts([top[2], top[1], [top[1][0], top[1][1] + t], [top[2][0], top[2][1] + t]])} fill={shadeOf(toy, "right")} />
        <polygon points={pts(top)} fill={toy} />
        <g transform={m}>
          <g transform="translate(2.4 2.4) scale(0.8)">{iconOf(id, ink, 2.2)}</g>
        </g>
      </svg>
    );
  } else if (tr === 1) {
    // Upright, extruded like the style's display type.
    const g = size * 0.78;
    const u = 24 / g;
    const depth = Math.max(6, Math.round(size * 0.06));
    const [sx, sy] = exStep(look);
    const ox = (size - g - sx * depth) / 2;
    const oy = (size - g - sy * depth) / 2;
    const top = risk || onPlate ? PLATE_INK : look.floor.ink;
    const side = risk ? shadeOf(look.toys[0], "right") : onPlate ? shadeOf(toy, "right") : exColor(look, toy);
    body = (
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
        <g transform={`translate(${r1(ox)} ${r1(oy)})`}>
          <Extruded look={look} depth={depth} top={top} side={side} draw={(c) => <g transform={`scale(${r1((1 / u) * 1000) / 1000})`}>{iconOf(id, c, 2.4)}</g>} />
        </g>
      </svg>
    );
  } else {
    // A cube, the icon on its lit (left) face.
    const s = size * 0.48;
    const w = s * C30;
    const x = (size - 2 * w) / 2;
    const y = (size - 2 * s) / 2;
    // Unit square -> the left face: x along (C30, S30) s, y down s.
    const m = `matrix(${r1((C30 * s) / 24 * 100) / 100} ${r1((S30 * s) / 24 * 100) / 100} 0 ${r1((s / 24) * 100) / 100} ${r1(x)} ${r1(y + s / 2)})`;
    body = (
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
        <Cube x={x} y={y} s={s} color={toy} />
        <g transform={m}>
          <g transform="translate(2.4 2.4) scale(0.8)">{iconOf(id, ink, 2.2)}</g>
        </g>
      </svg>
    );
  }
  const tf = poseTransform(pose, size);
  return (
    <div style={{ position: "relative", width: size, height: size }}>
      <div style={{ position: "absolute", inset: 0, transform: tf === "none" ? undefined : tf, opacity: pose.opacity }}>{body}</div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Ornaments
// ---------------------------------------------------------------------------
/** A right-pointing block arrow filling w x h at (x, y). */
const arrowPts = (x: number, y: number, w: number, h: number): P[] => [
  [x, y + h * 0.3],
  [x + w * 0.55, y + h * 0.3],
  [x + w * 0.55, y],
  [x + w, y + h / 2],
  [x + w * 0.55, y + h],
  [x + w * 0.55, y + h * 0.7],
  [x, y + h * 0.7],
];

const IsoOrnament: React.FC<OrnamentArtProps<IsoLook>> = ({ look, role, w, h, variant, at, salt }) => {
  const f = useCurrentFrame();
  if (f < at) return null;
  const v = mod(variant, ORNAMENTS[role]);
  const toy = look.toys[mod(hash(salt, 6) * 3, 3)];
  const toy2 = look.toys[(mod(hash(salt, 6) * 3, 3) + 1) % 3];
  // Toy blocks shade their sides from their own top (on every floor).
  const side = shadeOf(toy, "right");
  const [sx, sy] = exStep(look);
  const D = clamp(Math.round(Math.min(w, h) * 0.12), 5, 12);
  // Room the extrusion takes, so every ornament keeps inside its box.
  const exX = Math.abs(sx) * D;
  const exY = sy * D;
  const x0 = look.side < 0 ? exX : 0;
  let g: React.ReactNode = null;
  if (role === "pointer") {
    const aw = w - exX - 8;
    const ah = Math.min(h - exY - 8, aw * 0.62);
    const y = (h - exY - ah) / 2;
    if (v === 0) {
      g = <Extruded look={look} depth={D} top={toy} side={side} draw={(c) => <polygon points={pts(arrowPts(x0 + 4, y, aw, ah))} fill={c} />} />;
    } else if (v === 1) {
      // An arrow tile lying on the floor: squashed, its thickness below.
      const fh = ah * 0.6;
      const fy = (h - fh - D) / 2;
      const flat = pts(arrowPts(4, fy, w - 8, fh));
      g = (
        <>
          <g transform={`translate(0 ${D})`}>
            <polygon points={flat} fill={shadeOf(toy, "right")} />
          </g>
          {Array.from({ length: D - 1 }, (_, i) => (
            <g key={i} transform={`translate(0 ${D - 1 - i})`}>
              <polygon points={flat} fill={shadeOf(toy, "left")} />
            </g>
          ))}
          <polygon points={flat} fill={toy} />
        </>
      );
    } else {
      const c = Math.min(ah, aw / 2.1);
      const chev = (cx: number): P[] => [[cx, y], [cx + c * 0.5, y], [cx + c, y + ah / 2], [cx + c * 0.5, y + ah], [cx, y + ah], [cx + c * 0.5, y + ah / 2]];
      g = (
        <Extruded
          look={look}
          depth={D}
          top={toy}
          side={side}
          draw={(col) => (
            <>
              <polygon points={pts(chev(x0 + 4))} fill={col} />
              <polygon points={pts(chev(x0 + 4 + c * 0.95))} fill={col} />
            </>
          )}
        />
      );
    }
  } else if (role === "ring") {
    const rw = w - exX - 8;
    const rh = h - exY - 8;
    if (v === 0) {
      const r = Math.min(18, rh / 2);
      g = <Extruded look={look} depth={Math.min(D, 8)} top={toy} side={side} draw={(c) => <rect x={x0 + 4} y={4} width={rw} height={rh} rx={r} fill="none" stroke={c} strokeWidth={9} />} />;
    } else if (v === 1) {
      // A ring lying on the floor round the box, its thickness below.
      const t = 6;
      const el = (dy: number, c: string, sw: number, k: number) => <ellipse key={k} cx={w / 2} cy={(h - t) / 2 + dy} rx={w / 2 - 8} ry={(h - t) / 2 - 6} fill="none" stroke={c} strokeWidth={sw} />;
      g = (
        <>
          {Array.from({ length: t }, (_, i) => el(t - i, shadeOf(toy, "right"), 12, i))}
          {el(0, toy, 12, 99)}
        </>
      );
    } else {
      const s = clamp(Math.round(Math.min(w, h) * 0.13), 12, 26);
      const cw = 2 * s * C30;
      const spots: P[] = [];
      const nx = Math.max(2, Math.round((w - cw) / (cw * 2.2)) + 1);
      for (let i = 0; i < nx; i++) {
        const x = ((w - cw) * i) / (nx - 1);
        spots.push([x, 0], [x, h - 2 * s]);
      }
      const ny = Math.max(0, Math.round((h - 2 * s) / (2 * s * 1.6)) - 1);
      for (let j = 1; j <= ny; j++) {
        const y = ((h - 2 * s) * j) / (ny + 1);
        spots.push([0, y], [w - cw, y]);
      }
      g = spots.map(([x, y], i) => <Cube key={i} x={x} y={y} s={s} color={i % 2 ? toy2 : toy} />);
    }
  } else if (role === "underline") {
    const uw = w - exX - 8;
    if (v === 0) {
      const bh = Math.min(16, h - exY - 8);
      const y = (h - exY - bh) / 2;
      g = <Extruded look={look} depth={D} top={toy} side={side} draw={(c) => <rect x={x0 + 4} y={y} width={uw} height={bh} fill={c} />} />;
    } else if (v === 1) {
      const n = Math.max(3, Math.round(uw / 70));
      const tw = (uw - (n - 1) * 12) / n;
      const th = Math.min(14, h - exY - 8);
      const y = (h - exY - th) / 2;
      g = <Extruded look={look} depth={Math.min(D, 8)} top={toy} side={side} draw={(c) => Array.from({ length: n }, (_, i) => <rect key={i} x={x0 + 4 + i * (tw + 12)} y={y} width={tw} height={th} fill={c} />)} />;
    } else {
      const s = clamp(Math.round((h - 8) / 2), 8, 18);
      const cw = 2 * s * C30;
      const n = Math.max(3, Math.floor((w - 8) / (cw + 8)));
      const gap = (w - 8 - n * cw) / Math.max(1, n - 1);
      g = Array.from({ length: n }, (_, i) => <Cube key={i} x={4 + i * (cw + gap)} y={(h - 2 * s) / 2} s={s} color={look.toys[i % 3]} />);
    }
  } else if (role === "accent") {
    const m = Math.min(w, h);
    if (v === 0) {
      const s = m * 0.46;
      g = <Cube x={(w - 2 * s * C30) / 2} y={(h - 2 * s) / 2} s={s} color={toy} />;
    } else if (v === 1) {
      const s = m * 0.3;
      const cw = 2 * s * C30;
      const x = (w - cw) / 2;
      const y = (h - 3 * s) / 2;
      g = (
        <>
          <Cube x={x} y={y + s} s={s} color={toy} />
          <Cube x={x} y={y} s={s} color={toy2} />
        </>
      );
    } else {
      // Three cubes: one on the floor behind, one on top of it, one in front
      // along the iso x axis (box 3 s C30 wide, 3.5 s tall).
      const s = Math.min(w / (3 * C30), h / 3.5) * 0.92;
      const cw = s * C30;
      const x = (w - 3 * cw) / 2;
      const y = (h - 3.5 * s) / 2 + s;
      g = (
        <>
          <Cube x={x} y={y} s={s} color={toy} />
          <Cube x={x} y={y - s} s={s} color={look.toys[(mod(hash(salt, 6) * 3, 3) + 2) % 3]} />
          <Cube x={x + cw} y={y + s / 2} s={s} color={toy2} />
        </>
      );
    }
  } else {
    // Frames: within FRAME_PAD of the box edge.
    const a = 26;
    const corners: [number, number, 1 | -1, 1 | -1][] = [
      [0, 0, 1, 1],
      [w, 0, -1, 1],
      [w, h, -1, -1],
      [0, h, 1, -1],
    ];
    if (v === 0) {
      const t = 9;
      const DD = 6;
      const ex = Math.abs(sx) * DD;
      const ey = sy * DD;
      g = (
        <Extruded
          look={look}
          depth={DD}
          top={toy}
          side={side}
          draw={(c) =>
            corners.map(([x, y, dx, dy], i) => {
              // Pull the far corners in by the extrusion so it stays in bounds.
              const px = dx < 0 ? x - (look.side > 0 ? ex : 0) : x + (look.side < 0 ? ex : 0);
              const py = dy < 0 ? y - ey : y;
              return <path key={i} d={`M ${r1(px + dx * (a + t / 2))} ${r1(py + dy * (t / 2))} H ${r1(px + dx * (t / 2))} V ${r1(py + dy * (a + t / 2))}`} fill="none" stroke={c} strokeWidth={t} strokeLinecap="square" />;
            })
          }
        />
      );
    } else if (v === 1) {
      const s = 14;
      const cw = 2 * s * C30;
      g = corners.map(([x, y, dx, dy], i) => <Cube key={i} x={dx > 0 ? x : x - cw} y={dy > 0 ? y : y - 2 * s} s={s} color={look.toys[i % 3]} />);
    } else {
      const t = 5;
      g = corners.map(([x, y, dx, dy], i) => (
        <path key={i} d={`M ${r1(x + dx * (a + 8))} ${r1(y + dy * (t / 2))} H ${r1(x + dx * (t / 2))} V ${r1(y + dy * (a + 8))}`} fill="none" stroke={look.floor.ink} strokeWidth={t} strokeLinecap="square" />
      ));
    }
  }
  const p = bounce(f, at, U);
  const drop = f >= at + U ? 0 : -36 * (1 - p);
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ position: "absolute", left: 0, top: 0, overflow: "visible", transform: drop ? `translateY(${drop.toFixed(1)}px)` : undefined, opacity: f >= at + U ? 1 : clamp(lin(f, at, U) * 3) }}>
      {g}
    </svg>
  );
};

export const art: StyleArt<IsoLook> = {
  treatments: TREATMENTS,
  ornaments: ORNAMENTS,
  entrances: ENTRANCES,
  idles: IDLES,
  enterDur: ENTER_DUR,
  ground: (look) => look.floor.bg,
  Object: IsoObject,
  Ornament: IsoOrnament,
};
