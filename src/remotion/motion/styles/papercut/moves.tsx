// styles/papercut/moves.tsx — Papercut's paint for the big moves: torn sheets
// over stacks of turning rosettes.
import React from "react";
import { useCurrentFrame } from "remotion";
import { CUTS } from "../../engine/moves/acts";
import type { StyleMoves } from "../../engine/types";
import type { PapercutLook } from "./look";
import { Rosettes, rosette } from "./sheets";

const Field: React.FC<{ look: PapercutLook; v: number }> = ({ look, v }) => {
  const f = useCurrentFrame();
  const { ground, sheets } = look.palette;
  const at = [[50, 45], [16, 20], [86, 78]][v] ?? [50, 45];
  return (
    <div style={{ position: "absolute", inset: 0, background: ground, overflow: "hidden" }}>
      <div style={{ position: "absolute", left: `${at[0]}%`, top: `${at[1]}%`, width: 0, height: 0 }}>
        <div style={{ position: "absolute", left: -1300, top: -1300 }}>
          <Rosettes look={look} size={2600} f={f * 1.6} colors={[sheets[0], ground, sheets[0], ground, sheets[0]]} />
        </div>
      </div>
    </div>
  );
};

export const moves: StyleMoves<PapercutLook> = {
  openers: ["shatter", "burst", "crash", "slam"],
  cuts: CUTS,
  shard: ({ palette }) => ({ fill: palette.ground, edge: "#ffffff", width: 5, drop: { dx: 0, dy: 18, color: "rgba(0,0,0,0.22)" } }),
  behind: ({ palette }) => palette.sheets[3],
  Bit: ({ look, i, size }) => (
    <svg width={size} height={size} viewBox="0 0 100 100" style={{ overflow: "visible" }}>
      <path d={i % 2 ? rosette(8) : "M50 0L100 88H0Z"} fill="rgba(0,0,0,0.2)" transform="translate(0 9)" />
      <path d={i % 2 ? rosette(8) : "M50 0L100 88H0Z"} fill={[look.palette.accent, look.palette.accent2, look.palette.sheets[2], look.palette.panel][i % 4]} />
    </svg>
  ),
  Field,
  type: ({ type, palette }, voice, size) => ({ face: type.display.face, track: type.display.track, css: { color: palette.ink, textShadow: voice === 0 ? `0 ${Math.round(size * 0.04)}px ${Math.round(size * 0.06)}px rgba(0,0,0,0.28)` : `0 ${Math.round(size * 0.05)}px 0 ${palette.sheets[2]}` } }),
  shape: ({ palette }, i) => ({ fill: i === 0 ? palette.accent : palette.panel, edge: "#ffffff", width: 5, drop: { dx: 0, dy: 16, color: "rgba(0,0,0,0.22)" } }),
  on: ({ palette }) => palette.onAccent,
};
