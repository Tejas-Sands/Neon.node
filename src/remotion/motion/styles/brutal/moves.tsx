// styles/brutal/moves.tsx — Brutal's paint for the big moves (engine/moves):
// the page is card stock. It tears into ink-edged pieces over a bright fill,
// throws outlined chips, and takes the frame over with flat two-tone patterns
// (rays, dots, stripes) under solid ink type.
import React from "react";
import { useCurrentFrame } from "remotion";
import { CUTS } from "../../engine/moves/acts";
import type { StyleMoves } from "../../engine/types";
import { INK, LINE, WHITE, roleOf, kitOf } from "./kit";
import { tintOf, type BrutalLook } from "./look";

const Bit: React.FC<{ look: BrutalLook; i: number; size: number }> = ({ look, i, size }) => (
  <div style={{ width: size, height: i % 3 === 0 ? size * 0.5 : size, boxSizing: "border-box", background: i % 4 === 3 ? WHITE : look.fills[i % look.fills.length], border: `5px solid ${INK}`, borderRadius: i % 3 === 1 ? size : Math.min(8, look.radius) }} />
);

const Field: React.FC<{ look: BrutalLook; v: number }> = ({ look, v }) => {
  const f = useCurrentFrame();
  // Each pattern is a fill and a paler tint of it: ink reads on both.
  const i = (v + 2) % 3;
  const fill = look.fills[i];
  const tint = tintOf(look, i);
  const image =
    v === 0
      ? `repeating-conic-gradient(from ${(f * 0.9).toFixed(2)}deg at 50% 42%, ${fill} 0deg 11.25deg, ${tint} 11.25deg 22.5deg)`
      : v === 1
        ? `radial-gradient(circle at 50% 50%, ${tint} 0 34%, transparent 35%)`
        : `repeating-linear-gradient(${look.side > 0 ? 45 : 135}deg, ${fill} 0px 70px, ${tint} 70px 140px)`;
  const slide = (f * 3) % (v === 1 ? 110 : 140 * Math.SQRT2);
  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden", background: fill }}>
      <div style={{ position: "absolute", inset: v === 0 ? 0 : -200, backgroundImage: image, backgroundSize: v === 1 ? "110px 110px" : undefined, transform: v === 0 ? undefined : `translate(${slide.toFixed(1)}px, ${v === 1 ? (slide * 0.5).toFixed(1) : 0}px)` }} />
      <div style={{ position: "absolute", inset: 0, border: `${LINE * 3}px solid ${INK}` }} />
    </div>
  );
};

export const moves: StyleMoves<BrutalLook> = {
  openers: ["shatter", "burst", "crash", "slam"],
  cuts: CUTS,
  shard: (look) => ({ fill: look.ground.bg, edge: INK, width: LINE, drop: { dx: look.shadow.dx, dy: look.shadow.dy, color: INK } }),
  behind: (look) => look.fills[1],
  Bit,
  Field,
  type: (look, voice, size) => {
    const k = kitOf(look);
    const spec = roleOf(k, "display");
    const d = Math.max(4, Math.round(size * 0.045));
    const dx = Math.sign(k.sx) * d;
    return {
      face: spec.face.key,
      track: spec.track,
      css: voice === 0 ? { color: INK, textShadow: `${dx}px ${d}px 0 ${WHITE}` } : { color: WHITE, WebkitTextStroke: `${Math.max(6, Math.round(size * 0.07))}px ${INK}`, paintOrder: "stroke fill", textShadow: `${dx}px ${d}px 0 ${INK}` },
    };
  },
  // Field v uses fill (v + 2) % 3: the outline keeps a shape clear of its twin.
  shape: (look, i) => ({ fill: i === 0 ? look.fills[0] : WHITE, edge: INK, width: LINE, drop: { dx: look.shadow.dx, dy: look.shadow.dy, color: INK } }),
  on: () => INK,
};
