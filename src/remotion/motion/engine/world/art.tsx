// motion/engine/world/art.tsx — the object library and ornaments of a world
// style, from the paint it gives. Three ways to draw an object: its solid, the
// object on a badge of the world's own shape, and its line drawing. A world
// with a material of its own (gloss, folded paper) passes its own `solid`.
import React from "react";
import { useCurrentFrame } from "remotion";
import { ICONS } from "../icons";
import { enterPose, idlePose, poseTransform, type Entrance, type Idle, type Pose } from "../library/motion";
import { SOLIDS } from "../library/objects";
import { ORNAMENT_SHAPES, ornamentPaths } from "../library/ornaments";
import { entrancePick, idlePick } from "../library/picks";
import { clamp, hash } from "../rng";
import { EASE, prog } from "../timeline";
import type { ObjectArtProps, OrnamentArtProps, StyleArt } from "../types";

export interface ArtPaint {
  /** The solid's body, and line work drawn on that body. */
  fill: string;
  line: string;
  /** Outline round the solid, px. */
  edge: string;
  width: number;
  /** Offset copies under it, farthest first, px at size 220. */
  under?: { dx: number; dy: number; color: string; grow?: number }[];
  /** The badge, and the object drawn on it. */
  badge: string;
  badgeEdge: string;
  onBadge: string;
  /** The line drawing's strokes on the ground, widest first. */
  strokes: { color: string; width: number }[];
}

export interface WorldArt<L> {
  paint: (look: L, pick: (k: number) => number, risk: boolean) => ArtPaint;
  /** Badge outlines in a 24-unit box centred on the object; one is picked. */
  badges: readonly string[];
  entrances: readonly Entrance[];
  idles: readonly Idle[];
  enterDur: number;
  ground: (look: L) => string;
  /** 0 = ruled ornaments, 1 = drawn by hand. */
  hand?: number;
  /** Ornament ink: strokes, widest first. */
  ink: (look: L) => { color: string; width: number }[];
  /** Replaces the plain solid (treatment 0). */
  solid?: React.FC<{ look: L; id: string; size: number; f: number; salt: number; risk: boolean; draw: number }>;
}

/** The object's silhouette as SVG: solid paths, else its lines drawn fat. */
export const Silhouette: React.FC<{ id: string; color: string; grow?: number }> = ({ id, color, grow = 0 }) => {
  const solid = SOLIDS[id];
  return solid ? (
    <g fill={color} stroke={grow ? color : "none"} strokeWidth={grow} strokeLinejoin="round">{solid.map((d, i) => <path key={i} d={d} />)}</g>
  ) : (
    <g fill="none" stroke={color} strokeWidth={3.4 + grow} strokeLinecap="round" strokeLinejoin="round">{(ICONS[id] ?? ICONS.node).map((d, i) => <path key={i} d={d} />)}</g>
  );
};

const LineArt: React.FC<{ id: string; color: string; width: number; draw?: number }> = ({ id, color, width, draw = 1 }) => (
  <g fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round">
    {(ICONS[id] ?? ICONS.node).map((d, i) => <path key={i} d={d} pathLength={1} strokeDasharray={draw < 1 ? `${draw.toFixed(4)} 2` : undefined} visibility={draw <= 0 ? "hidden" : undefined} />)}
  </g>
);

const poseCss = (p: Pose, size: number): React.CSSProperties => ({
  opacity: p.opacity < 1 ? p.opacity : undefined,
  transform: poseTransform(p, size),
  clipPath: p.clip < 1 ? `inset(-20% ${((1 - p.clip) * 120 - 20).toFixed(2)}% -20% -20%)` : undefined,
});

export function makeArt<L>(A: WorldArt<L>): StyleArt<L> {
  const Plain: NonNullable<WorldArt<L>["solid"]> = ({ look, id, size, salt, risk }) => {
    const p = A.paint(look, (k) => hash(salt, 40 + k), risk);
    const g = size * 0.84;
    const u = 24 / g;
    const k = clamp(size / 220, 0.4, 1.4);
    return (
      <svg width={g} height={g} viewBox="0 0 24 24" style={{ position: "absolute", left: (size - g) / 2, top: (size - g) / 2, overflow: "visible" }}>
        {p.under?.map((s, i) => <g key={i} transform={`translate(${(s.dx * k * u).toFixed(3)} ${(s.dy * k * u).toFixed(3)})`}><Silhouette id={id} color={s.color} grow={((s.grow ?? 0) * 2 + p.width * 2) * u} /></g>)}
        {p.width > 0 && <Silhouette id={id} color={p.edge} grow={p.width * 2 * u} />}
        <Silhouette id={id} color={p.fill} />
        {!SOLIDS[id] && <LineArt id={id} color={p.line} width={1.5} />}
      </svg>
    );
  };
  const Solid = A.solid ?? Plain;

  const Object: React.FC<ObjectArtProps<L>> = ({ look, id, size, variant, at, salt, risk = false }) => {
    const f = useCurrentFrame();
    if (f < at) return null;
    const pose = f < at + A.enterDur ? enterPose(entrancePick(salt, A.entrances), f, at, A.enterDur, salt) : idlePose(idlePick(salt, A.idles), f, at + A.enterDur, salt);
    const kind = ((Math.floor(variant) % 3) + 3) % 3;
    const p = A.paint(look, (k) => hash(salt, 40 + k), risk);
    let body: React.ReactNode;
    if (kind === 0) body = <Solid look={look} id={id} size={size} f={f} salt={salt} risk={risk} draw={pose.draw} />;
    else if (kind === 1) {
      const u = 24 / size;
      body = (
        <svg width={size} height={size} viewBox="0 0 24 24" style={{ position: "absolute", inset: 0, overflow: "visible" }}>
          {p.under?.map((s, i) => <path key={i} d={A.badges[Math.floor(hash(salt, 31) * A.badges.length)]} fill={s.color} stroke={s.color} strokeWidth={(s.grow ?? 0) * 2 * u} transform={`translate(${(s.dx * u).toFixed(3)} ${(s.dy * u).toFixed(3)})`} />)}
          <path d={A.badges[Math.floor(hash(salt, 31) * A.badges.length)]} fill={p.badge} stroke={p.badgeEdge} strokeWidth={p.width * 1.4 * u} strokeLinejoin="round" />
          <g transform="translate(5.4 5.4) scale(0.55)">{SOLIDS[id] ? <Silhouette id={id} color={p.onBadge} /> : <LineArt id={id} color={p.onBadge} width={2.2} draw={pose.draw} />}</g>
        </svg>
      );
    } else {
      const g = size * 0.9;
      body = (
        <svg width={g} height={g} viewBox="0 0 24 24" style={{ position: "absolute", left: (size - g) / 2, top: (size - g) / 2, overflow: "visible" }}>
          {p.strokes.map((s, i) => <LineArt key={i} id={id} color={s.color} width={(s.width * 24) / g * clamp(size / 220, 0.6, 1.3)} draw={pose.draw} />)}
        </svg>
      );
    }
    return (
      <div style={{ position: "relative", width: size, height: size }}>
        <div style={{ position: "absolute", inset: 0, ...poseCss(pose, size) }}>{body}</div>
      </div>
    );
  };

  const Ornament: React.FC<OrnamentArtProps<L>> = ({ look, role, w, h, variant, at, salt }) => {
    const f = useCurrentFrame();
    if (f < at) return null;
    const p = prog(f, at, at + 14, EASE.inOut);
    const k = clamp(Math.min(w, h) / 90, 0.5, 1.2);
    const paths = ornamentPaths(role, variant % ORNAMENT_SHAPES[role], w, h, salt, A.hand ?? 0);
    return (
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
        {A.ink(look).map((s, i) => (
          <g key={i} fill="none" stroke={s.color} strokeWidth={s.width * k} strokeLinecap="round" strokeLinejoin="round">
            {paths.map((d, j) => <path key={j} d={d} pathLength={1} strokeDasharray={p < 1 ? `${p.toFixed(4)} 2` : undefined} />)}
          </g>
        ))}
      </svg>
    );
  };

  return {
    treatments: ["solid", "badge", "line"],
    ornaments: ORNAMENT_SHAPES,
    entrances: A.entrances,
    idles: A.idles,
    enterDur: A.enterDur,
    ground: A.ground,
    Object,
    Ornament,
  };
}
