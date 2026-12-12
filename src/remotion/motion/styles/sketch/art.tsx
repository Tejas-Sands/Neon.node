// styles/sketch/art.tsx — Sketch's object library (engine/library): objects
// and ornaments drawn in marker on the page. Every stroke boils on twos like
// the style's own marks (re-jittered per 2-frame step from a hash, never
// random); type is never touched.
//
// OBJECTS, three treatments:
//   0 marker      the line art in marker, a lighter second pass a little off
//                 the first, as if gone over twice.
//   1 hatched     45° marker hatching clipped to the object (Tabler's solid;
//                 without one, the shapes of the line art and a margin round
//                 it), the line art over it.
//   2 highlighted the line art over a highlighter blob (three overlapping
//                 swipes in the look's highlighter).
// ORNAMENTS (the box a scene gives is the mark's own box):
//   pointer   bowed arrow, curved swoop, loop arrow, dashed arrow
//   ring      hand loop, double loop, broken loop — squarish loops (a
//             superellipse) inscribed in the box: they enclose a token whose
//             box has a little padding, where a flat ellipse round a wide
//             number cuts its end digits. Rings go round isolated tokens only
//             (a number, a letter, an object), never a word inside a line.
//   underline bowed stroke, double stroke, wave, scribble
//   accent    star, sparkle, dash burst, asterisk
//   frame     square brackets, braces, corner ticks, box — every stroke stays
//             within FRAME_PAD of the box edge, so a block inset by FRAME_PAD
//             is never crossed
// MOTION: entrances draw / pop / wipe and idles wiggle / sway, on twos.
import { getLength, getPointAtLength, getSubpaths } from "@remotion/paths";
import React from "react";
import { useCurrentFrame } from "remotion";
import { ICONS } from "../../engine/icons";
import { type Entrance, type Idle, objectPose, poseTransform } from "../../engine/library/motion";
import { SOLIDS } from "../../engine/library/objects";
import { ornamentPaths, type OrnamentRole } from "../../engine/library/ornaments";
import { entrancePick, idlePick } from "../../engine/library/picks";
import { clamp, hash } from "../../engine/rng";
import type { ObjectArtProps, OrnamentArtProps, StyleArt } from "../../engine/types";
import { Mark, U, arrowStrokes, boxStrokes, hiInk, kitOf, lineStroke, smoothPath, two, type P } from "./kit";
import { HI_ALPHA, type SketchLook } from "./look";

const TREATMENTS = ["marker", "hatched", "highlighted"] as const;
const ENTRANCES: readonly Entrance[] = ["draw", "pop", "wipe"];
const IDLES: readonly Idle[] = ["wiggle", "sway"];
const ORNAMENTS: Readonly<Record<OrnamentRole, number>> = { pointer: 4, ring: 3, underline: 4, accent: 4, frame: 4 };
/** An object's entrance in frames: one and a half units, on twos. */
export const ENTER_DUR = 18;
/** A frame's strokes keep within this many px of its box edge. */
export const FRAME_PAD = 44;

const mod = (v: number, n: number) => ((Math.floor(v) % n) + n) % n;

// ---------------------------------------------------------------------------
// Paths as point lists: sampled once (cached), boiled per 2-frame step
// ---------------------------------------------------------------------------
const SAMPLES = new Map<string, P[][]>();
/** A path's subpaths as point lists, about one point per `step` units. */
function sampled(d: string, step: number): P[][] {
  const key = `${step}|${d}`;
  const hit = SAMPLES.get(key);
  if (hit) return hit;
  const out = getSubpaths(d).map((sub) => {
    const len = getLength(sub);
    const n = Math.max(1, Math.ceil(len / step));
    const pts: P[] = [];
    for (let i = 0; i <= n; i++) {
      const p = getPointAtLength(sub, (len * i) / n);
      pts.push([p.x, p.y]);
    }
    return pts;
  });
  if (SAMPLES.size > 3000) SAMPLES.clear();
  SAMPLES.set(key, out);
  return out;
}

/** The boil as a slow wobble: hash offsets at every `every`-th point, eased
 * between them (a marker line wobbles, it does not fray). A closed outline
 * stays closed. */
function boiled(pts: P[], salt: number, step: number, amp: number, every: number): P[] {
  const key = salt + step * 131;
  const n = Math.ceil((pts.length - 1) / every) + 1;
  const kx: number[] = [];
  const ky: number[] = [];
  for (let k = 0; k <= n; k++) {
    kx.push((hash(key, k * 2) - 0.5) * 2 * amp);
    ky.push((hash(key, k * 2 + 1) - 0.5) * 2 * amp);
  }
  const out = pts.map((pt, j): P => {
    const k = Math.floor(j / every);
    const t = (j - k * every) / every;
    return [pt[0] + kx[k] + (kx[k + 1] - kx[k]) * t, pt[1] + ky[k] + (ky[k + 1] - ky[k]) * t];
  });
  const last = pts.length - 1;
  if (last > 1 && Math.abs(pts[0][0] - pts[last][0]) + Math.abs(pts[0][1] - pts[last][1]) < 1e-3) out[last] = out[0];
  return out;
}

/** Strokes drawn one after another to `draw`, boiled at this step. */
const strokePaths = (strokes: P[][], draw: number, salt: number, step: number, amp: number, color: string, width: number, cap: "round" | "butt" = "round", every = 4) => {
  const n = strokes.length;
  return strokes.map((pts, i) => {
    const q = clamp(draw * n - i);
    if (q <= 0) return null;
    return (
      <path
        key={i}
        d={smoothPath(boiled(pts, salt + i * 17, step, amp, every))}
        pathLength={1}
        fill="none"
        stroke={color}
        strokeWidth={width}
        strokeLinecap={cap}
        strokeLinejoin="round"
        strokeDasharray={q >= 1 ? undefined : `${q.toFixed(4)} 1`}
      />
    );
  });
};

// ---------------------------------------------------------------------------
// Objects
// ---------------------------------------------------------------------------
const SketchObject: React.FC<ObjectArtProps<SketchLook>> = ({ look, id, size, variant, at, salt, risk = false }) => {
  const f = useCurrentFrame();
  const pose = objectPose(entrancePick(salt, ENTRANCES), idlePick(salt, IDLES), two(f), at, ENTER_DUR, salt);
  if (pose.opacity <= 0.001) return null;
  const tr = mod(variant, TREATMENTS.length);
  const ink = risk ? look.accent : look.ink.ink;
  const step = Math.floor(f / 2);
  const g = size * 0.8;
  const u = 24 / g;
  const paths = ICONS[id] ?? ICONS.node;
  const strokes = paths.flatMap((d) => sampled(d, 0.9));
  // Marker weight in px, as the style's own marks, in viewBox units.
  const width = clamp((look.stroke * size) / 180, 3, 13) * u;
  const amp = look.boil * 0.7 * u;
  const draw = pose.draw;
  const tag = `sk${mod(salt, 1e6)}${id.replace(/[^a-z0-9]/g, "")}`;
  const sil = SOLIDS[id];

  let body: React.ReactNode;
  if (tr === 1) {
    const hatch: P[][] = [];
    for (let x = -24; x <= 24; x += 2.2) hatch.push([[x, 25], [x + 25, 0]]);
    body = (
      <>
        <defs>
          <mask id={`${tag}m`} maskUnits="userSpaceOnUse" x={-4} y={-4} width={32} height={32}>
            {sil
              ? sil.map((d, i) => <path key={i} d={d} fill="#fff" />)
              : paths.map((d, i) => <path key={i} d={d} fill="#fff" stroke="#fff" strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round" />)}
          </mask>
        </defs>
        <g mask={`url(#${tag}m)`} opacity={0.85}>
          {strokePaths(hatch, clamp(draw * 1.6 - 0.6), salt + 500, step, amp * 0.6, risk ? look.accent : look.ink.soft, width * 0.42, "butt", 1)}
        </g>
        {strokePaths(strokes, clamp(draw * 1.4), salt, step, amp, ink, width)}
      </>
    );
  } else if (tr === 2) {
    // Three fat highlighter swipes, overlapping into a blob, laid flat.
    const tilt = (hash(salt, 5) - 0.5) * 2.4;
    const swipes: P[][] = [7.6, 12, 16.4].map((y, i) => [
      [3.2 + i * 0.8, y + tilt],
      [12, y + (hash(salt, 20 + i) - 0.5) * 1.2],
      [20.8 - i * 0.6, y - tilt],
    ]);
    body = (
      <>
        <g opacity={HI_ALPHA}>{strokePaths(swipes, clamp(draw * 2), salt + 900, step, amp * 0.4, hiInk(kitOf(look)), 6.4, "round", 1)}</g>
        {strokePaths(strokes, clamp(draw * 1.3 - 0.3), salt, step, amp, ink, width)}
      </>
    );
  } else {
    const dx = 0.35 + hash(salt, 6) * 0.3;
    const dy = 0.3 + hash(salt, 7) * 0.3;
    body = (
      <>
        <g transform={`translate(${dx.toFixed(2)} ${dy.toFixed(2)})`} opacity={0.5}>
          {strokePaths(strokes, clamp(draw * 1.25 - 0.25), salt + 77, step, amp, ink, width * 0.62)}
        </g>
        {strokePaths(strokes, draw, salt, step, amp, ink, width)}
      </>
    );
  }
  const tf = poseTransform(pose, size);
  const clip = pose.clip < 1 ? `inset(-6% ${((1 - pose.clip) * 112 - 6).toFixed(1)}% -6% -6%)` : undefined;
  return (
    <div style={{ position: "relative", width: size, height: size }}>
      <div style={{ position: "absolute", inset: 0, transform: tf === "none" ? undefined : tf, opacity: pose.opacity, clipPath: clip }}>
        <svg width={g} height={g} viewBox="0 0 24 24" style={{ position: "absolute", left: (size - g) / 2, top: (size - g) / 2, overflow: "visible" }}>
          {body}
        </svg>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Ornaments: point lists in a w x h box, drawn on and boiled by kit Mark
// ---------------------------------------------------------------------------
/** A hand loop round a superellipse (|x/rx|^4 + |y/ry|^4 = 1): a little more
 * than one turn, the radius drifting so the overlap does not close on itself,
 * a fixed wobble per point (kit ringStroke, squared off). */
function loopPts(cx: number, cy: number, rx: number, ry: number, salt: number, turns = 1.12, per = 40): P[] {
  const a0 = -Math.PI * (0.62 + hash(salt, 1) * 0.3);
  const n = Math.max(8, Math.round(per * turns));
  const sq = (v: number) => Math.sign(v) * Math.sqrt(Math.abs(v));
  const pts: P[] = [];
  for (let j = 0; j <= n; j++) {
    const t = j / n;
    const a = a0 + t * turns * Math.PI * 2;
    const drift = 0.97 + t * 0.05;
    const w = [(hash(salt, j * 2 + 7) - 0.5) * 3, (hash(salt, j * 2 + 8) - 0.5) * 3];
    pts.push([cx + sq(Math.cos(a)) * rx * drift + w[0], cy + sq(Math.sin(a)) * ry * drift + w[1]]);
  }
  return pts;
}

/** A quadratic curve as `n` + 1 points. */
const quad = (a: P, c: P, b: P, n: number): P[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const u = 1 - t;
    return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]];
  });

/** Two straight strokes for an arrowhead at the end of a shaft. */
function headOf(shaft: P[], size: number): P[][] {
  const tip = shaft[shaft.length - 1];
  const back = shaft[Math.max(0, shaft.length - 3)];
  const a = Math.atan2(tip[1] - back[1], tip[0] - back[0]);
  const side = (s: number): P[] => [[tip[0] + Math.cos(a + Math.PI - s) * size, tip[1] + Math.sin(a + Math.PI - s) * size], tip];
  return [side(0.5), side(-0.5)];
}

function starPts(cx: number, cy: number, R: number, r: number, turn: number): P[] {
  const pts: P[] = [];
  for (let i = 0; i <= 10; i++) {
    const a = turn + (i * Math.PI) / 5 - Math.PI / 2;
    const rr = i % 2 ? r : R;
    pts.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]);
  }
  return pts;
}

/** A curly brace down x from y0 to y1, its point toward `dir` (-1 left, 1 right). */
function bracePts(x: number, y0: number, y1: number, depth: number, dir: number): P[] {
  const ym = (y0 + y1) / 2;
  const q = (y1 - y0) / 4;
  return [
    [x - dir * depth * 0.2, y0],
    [x + dir * depth * 0.15, y0 + q * 0.3],
    [x + dir * depth * 0.2, ym - q * 0.6],
    [x + dir * depth * 0.05, ym - q * 0.1],
    [x + dir * depth * 0.6, ym],
    [x + dir * depth * 0.05, ym + q * 0.1],
    [x + dir * depth * 0.2, ym + q * 0.6],
    [x + dir * depth * 0.15, y1 - q * 0.3],
    [x - dir * depth * 0.2, y1],
  ];
}

function ornamentStrokes(role: OrnamentRole, v: number, w: number, h: number, salt: number): P[][] {
  const m = Math.min(w, h);
  const s = mod(salt, 100003);
  switch (role) {
    case "pointer": {
      const hs = Math.min(26, 0.3 * h);
      if (v === 0) return arrowStrokes(0.04 * w, 0.58 * h, 0.95 * w, 0.46 * h, (hash(s, 1) - 0.5) * 0.3 * h, s, hs);
      if (v === 3) {
        const line = lineStroke(0.04 * w, 0.62 * h, 0.95 * w, 0.46 * h, -0.14 * h, s, 14);
        const dashes: P[][] = [];
        for (let j = 0; j + 1 < line.length; j += 2) dashes.push([line[j], line[j + 1]]);
        return [...dashes, ...headOf(line, hs)];
      }
      if (v === 1) {
        const Y = (t: number) => (hash(s, 9) < 0.5 ? 1 - t : t) * h;
        const shaft = quad([0.05 * w, Y(0.82)], [0.4 * w, Y(0.1)], [0.94 * w, Y(0.42)], 8);
        return [shaft, ...headOf(shaft, hs)];
      }
      // The loop arrow: the shared path, a point every ~22 px.
      const d = ornamentPaths("pointer", 2, w, h, s, 0)[0];
      const shaft = sampled(d, Math.max(14, getLength(d) / 22))[0];
      return [shaft, ...headOf(shaft, hs)];
    }
    case "ring":
      if (v === 0) return [loopPts(w / 2, h / 2, w * 0.48, h * 0.47, s)];
      if (v === 1) return [loopPts(w / 2, h / 2, w * 0.47, h * 0.46, s, 2.06)];
      {
        // A broken loop: the hand loop drawn in dashes.
        const loop = loopPts(w / 2, h / 2, w * 0.48, h * 0.47, s, 1.02, 48);
        const out: P[][] = [];
        for (let j = 0; j + 4 < loop.length; j += 6) out.push(loop.slice(j, j + 5));
        return out;
      }
    case "underline":
      if (v === 0) return [lineStroke(0.02 * w, 0.56 * h, 0.98 * w, 0.44 * h, 0.12 * h, s, 8)];
      if (v === 1) return [lineStroke(0.02 * w, 0.36 * h, 0.98 * w, 0.3 * h, 0.08 * h, s, 8), lineStroke(0.12 * w, 0.72 * h, 0.9 * w, 0.66 * h, 0.06 * h, s + 1, 8)];
      if (v === 2) {
        // A wave through its crossings and crests.
        const halves = 5 + Math.floor(hash(s, 6) * 3);
        const stepX = (0.94 * w) / halves;
        const pts: P[] = [[0.03 * w, 0.5 * h]];
        for (let i = 0; i < halves; i++) pts.push([0.03 * w + (i + 0.5) * stepX, (0.5 + (i % 2 ? 0.32 : -0.32)) * h], [0.03 * w + (i + 1) * stepX, 0.5 * h]);
        return [pts];
      }
      {
        // A scribble: a zigzag the curve rounds off.
        const zigs = 10 + Math.floor(hash(s, 7) * 6);
        return [Array.from({ length: zigs + 1 }, (_, i): P => [0.03 * w + (0.94 * w * i) / zigs, (i % 2 ? 0.28 : 0.72) * h + (hash(s, 60 + i) - 0.5) * 0.08 * h])];
      }
    case "accent":
      if (v === 0) return [starPts(w / 2, h / 2, m * 0.44, m * 0.19, (hash(s, 2) - 0.5) * 0.6)];
      if (v === 1) {
        // A sparkle: four arcs bowed into the centre, tip to tip.
        const R = 0.44 * m;
        const c: P = [w / 2, h / 2];
        const tips: P[] = [[w / 2, h / 2 - R], [w / 2 + R * 0.8, h / 2], [w / 2, h / 2 + R], [w / 2 - R * 0.8, h / 2]];
        return tips.map((t, i) => quad(t, c, tips[(i + 1) % 4], 4));
      }
      if (v === 2) {
        // A dash burst from the lower-left corner.
        const o: P = [0.12 * w, 0.88 * h];
        return [-84, -58, -32, -6].map((deg, i): P[] => {
          const a = (deg * Math.PI) / 180;
          const r0 = (0.28 + hash(s, 30 + i) * 0.08) * m;
          const r1 = (0.62 + hash(s, 40 + i) * 0.14) * m;
          return [[o[0] + r0 * Math.cos(a), o[1] + r0 * Math.sin(a)], [o[0] + r1 * Math.cos(a), o[1] + r1 * Math.sin(a)]];
        });
      }
      return [90, 30, 150].map((deg): P[] => {
        const a = (deg * Math.PI) / 180;
        const [dx, dy] = [0.42 * m * Math.cos(a), 0.42 * m * Math.sin(a)];
        return [[w / 2 - dx, h / 2 - dy], [w / 2 + dx, h / 2 + dy]];
      });
    case "frame":
    default: {
      const e = 6;
      const b = Math.min(34, 0.3 * h, 0.08 * w);
      if (v === 0) {
        const L: P[] = [[e + b, e], [e, e + 1], [e - 1, h / 2], [e, h - e - 1], [e + b, h - e]];
        const R: P[] = L.map(([x, y]): P => [w - x, y]);
        return [L, R];
      }
      if (v === 1) return [bracePts(e + 10, e, h - e, 26, -1), bracePts(w - e - 10, e, h - e, 26, 1)];
      if (v === 2) {
        const a = Math.min(64, 0.2 * Math.min(w, h) + 10);
        return [
          [[e, e + a], [e, e], [e + a, e]],
          [[w - e - a, e], [w - e, e], [w - e, e + a]],
          [[w - e, h - e - a], [w - e, h - e], [w - e - a, h - e]],
          [[e + a, h - e], [e, h - e], [e, h - e - a]],
        ];
      }
      return boxStrokes(e, e, w - 2 * e, h - 2 * e, s, Math.min(12, 0.05 * m));
    }
  }
}

/** Marker weight per role, as the style's own marks. */
const WEIGHT: Record<OrnamentRole, number> = { pointer: 0.8, ring: 1, underline: 1, accent: 0.7, frame: 0.6 };

const SketchOrnament: React.FC<OrnamentArtProps<SketchLook>> = ({ look, role, w, h, variant, at, salt }) => {
  const f = useCurrentFrame();
  const v = mod(variant, ORNAMENTS[role]);
  const strokes = React.useMemo(() => ornamentStrokes(role, v, w, h, salt), [role, v, w, h, salt]);
  const color = role === "frame" ? look.ink.soft : look.accent;
  return <Mark k={kitOf(look, f)} w={w} h={h} strokes={strokes} color={color} width={look.stroke * WEIGHT[role]} at={at} dur={role === "accent" ? 8 : U} salt={mod(salt, 100003) + 3} style={{ position: "absolute", left: 0, top: 0 }} />;
};

export const art: StyleArt<SketchLook> = {
  treatments: TREATMENTS,
  ornaments: ORNAMENTS,
  entrances: ENTRANCES,
  idles: IDLES,
  enterDur: ENTER_DUR,
  ground: (look) => look.ground.paper,
  Object: SketchObject,
  Ornament: SketchOrnament,
};
