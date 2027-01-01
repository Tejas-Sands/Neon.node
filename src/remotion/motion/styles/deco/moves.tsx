// styles/deco/moves.tsx — Deco's paint for the big moves: gilded shards over a
// burst that turns fast.
import React from "react";
import { useCurrentFrame } from "remotion";
import { CUTS } from "../../engine/moves/acts";
import type { StyleMoves } from "../../engine/types";
import { Burst } from "./gilt";
import type { DecoLook } from "./look";

const Field: React.FC<{ look: DecoLook; v: number }> = ({ look, v }) => {
  const f = useCurrentFrame();
  const { ground, ray, gold } = look.palette;
  const [x, y] = [[540, 860], [120, 300], [960, 1560]][v] ?? [540, 860];
  return (
    <svg viewBox="0 0 1080 1920" preserveAspectRatio="xMidYMid slice" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", background: ground }}>
      <Burst look={look} cx={x} cy={y} r={2100} deg={look.spin * f * 0.5} fill={ray} />
      {[0, 1, 2].map((k) => {
        const r = ((f * 7 + k * 430) % 1290) + 60;
        return <circle key={k} cx={x} cy={y} r={r} fill="none" stroke={gold} strokeWidth={5} strokeOpacity={0.4 * (1 - r / 1400)} />;
      })}
    </svg>
  );
};

export const moves: StyleMoves<DecoLook> = {
  openers: ["shatter", "burst", "crash", "slam"],
  cuts: CUTS,
  shard: ({ palette }) => ({ fill: palette.ground, edge: palette.gold, width: 7 }),
  behind: ({ palette }) => palette.gold,
  Bit: ({ look, i, size }) => (
    <svg width={size} height={size} viewBox="0 0 40 40">
      <path d={["M20 0L40 20L20 40L0 20Z", "M0 36A20 20 0 0 1 40 36Z", "M20 2L38 36H2Z"][i % 3]} fill={[look.palette.gold, look.palette.goldHi, look.palette.panel2][i % 3]} stroke={look.palette.gold} strokeWidth={2} />
    </svg>
  ),
  Field,
  type: ({ type, palette }, voice, size) => {
    const d = Math.round(size * 0.025);
    return { face: type.display.face, track: type.display.track, css: { color: voice === 0 ? palette.ink : palette.gold, textShadow: `${d}px ${d}px 0 ${palette.ground}, ${d * 2}px ${d * 2}px 0 ${voice === 0 ? palette.gold : palette.goldLo}` } };
  },
  shape: ({ palette }, i) => ({ fill: i === 0 ? palette.gold : palette.panel, edge: palette.goldHi, width: 7 }),
  on: ({ palette }) => palette.onGold,
};
