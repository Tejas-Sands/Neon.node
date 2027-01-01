// styles/tiles/moves.tsx — Tiles' paint for the big moves: the frame is a
// sheet of flat colour over the wall, and debris is the wall's own shapes.
import React from "react";
import { useCurrentFrame } from "remotion";
import { mix } from "../../engine/color";
import { CUTS } from "../../engine/moves/acts";
import type { StyleMoves } from "../../engine/types";
import { fillsOf, groundOf, onOf, type TilesLook } from "./look";
import { Piece, T } from "./shapes";
import { turn } from "./world";

const flat = (look: TilesLook) => look.palette.ink;

const Field: React.FC<{ look: TilesLook; v: number }> = ({ look, v }) => {
  const f = useCurrentFrame();
  const a = look.palette.ink;
  const b = mix(a, look.palette.paper, 0.12);
  const k = [0, 3, 6][v] ?? 0;
  const S = 240;
  return (
    <svg width="100%" height="100%" style={{ position: "absolute", inset: 0, background: a }}>
      {Array.from({ length: 45 }, (_, n) => {
        const c = n % 5;
        const r = Math.floor(n / 5);
        const clock = f + 300 - (c + r) * 4;
        return <Piece key={n} k={k} size={S} x={c * S} y={r * S} deg={90 * ((c + r) % 4) + 90 * Math.floor(clock / 40) + turn(clock % 40, 0, 22)} fill={b} />;
      })}
    </svg>
  );
};

export const moves: StyleMoves<TilesLook> = {
  openers: ["shatter", "burst", "crash", "slam"],
  cuts: CUTS,
  shard: (look, scene) => ({ fill: groundOf(look, scene), edge: onOf(look, groundOf(look, scene)), width: 0 }),
  behind: (look) => fillsOf(look, 0)[0],
  Bit: ({ look, i, size }) => (
    <svg width={size} height={size} viewBox={`0 0 ${T} ${T}`}><Piece k={i} x={0} y={0} deg={i * 90} fill={look.palette.hues[i % 3]} /></svg>
  ),
  Field,
  type: (look, voice) => ({ face: look.type.display.face, track: look.type.display.track, css: { color: voice === 0 ? look.palette.paper : look.palette.hues.find((h) => onOf(look, h) === look.palette.ink) ?? look.palette.paper } }),
  shape: (look, i) => {
    const light = look.palette.hues.find((h) => onOf(look, h) === look.palette.ink) ?? look.palette.paper;
    return { fill: i === 0 ? light : look.palette.paper, edge: i === 0 ? light : look.palette.paper, width: 2 };
  },
  on: flat,
};
