// styles/liquid/moves.tsx — Liquid's paint for the big moves: the frame breaks
// into droplets' debris over a lamp of its own.
import React from "react";
import { CUTS } from "../../engine/moves/acts";
import type { StyleMoves } from "../../engine/types";
import { Lamp } from "./lamp";
import type { LiquidLook } from "./look";
import { Drop } from "./world";

const Field: React.FC<{ look: LiquidLook; v: number }> = ({ look, v }) => <Lamp look={look} v={v + 1} />;

export const moves: StyleMoves<LiquidLook> = {
  openers: ["shatter", "burst", "crash", "slam"],
  cuts: CUTS,
  shard: ({ palette }) => ({ fill: palette.ground, edge: palette.accent, width: 7 }),
  behind: ({ palette }) => palette.accent2,
  Bit: ({ look, i, size }) => <Drop size={size} color={[look.palette.accent, look.palette.accent2, look.palette.liquids[i % 3]][i % 3]} />,
  Field,
  type: ({ type, palette }, voice, size) => ({ face: type.display.face, track: type.display.track, css: { color: voice === 0 ? palette.ink : palette.accent, textShadow: `0 ${Math.round(size * 0.045)}px 0 ${palette.ground}` } }),
  shape: ({ palette }, i) => ({ fill: i === 0 ? palette.accent : palette.panel, edge: i === 0 ? palette.accent : palette.panel, width: 4, drop: { dx: 0, dy: 14, color: "rgba(0,0,0,0.25)" } }),
  on: ({ palette }) => palette.onAccent,
};
