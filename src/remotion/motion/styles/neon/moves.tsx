// styles/neon/moves.tsx — Neon's paint for the big moves (engine/moves): the
// scene is dark glass. It breaks into panes with lit edges, throws sparks,
// and slams its number in as a sign at the end of a tunnel of tubes.
import React from "react";
import { useCurrentFrame } from "remotion";
import { mix, rgba } from "../../engine/color";
import { SAFE } from "../../engine/safe";
import type { StyleMoves } from "../../engine/types";
import { fitOne, kitOf, tubeCss, typeCss } from "./kit";
import { coreOf, plateOf, tubesOf, type NeonLook } from "./look";

/** The sign reaches this far past the frame, so a jolt never shows its edge. */
const OVER = 60;

const Bit: React.FC<{ look: NeonLook; i: number; size: number }> = ({ look, i, size }) => {
  const tube = tubesOf(look, 0)[i % 3];
  const h = Math.max(5, size * 0.14);
  return <div style={{ position: "absolute", top: (size - h) / 2, width: size * 1.5, height: h, borderRadius: h, background: coreOf(tube), boxShadow: `0 0 10px ${rgba(tube, 0.95)}, 0 0 30px ${rgba(tube, 0.6)}` }} />;
};

const RINGS = 6;

const Giant: React.FC<{ look: NeonLook; lines: string[]; pops: number[] }> = ({ look, lines, pops }) => {
  const f = useCurrentFrame();
  const k = kitOf(look);
  const [t1, t2, t3] = tubesOf(look, 0);
  const plate = plateOf(k.pal);
  return (
    <div style={{ position: "absolute", inset: -OVER, overflow: "hidden", background: `radial-gradient(ellipse 800px 800px at 50% 42%, ${mix(plate, t2, 0.14)}, ${plate})`, boxShadow: `inset 0 0 0 10px ${coreOf(t2)}, inset 0 0 70px ${rgba(t2, 0.7)}` }}>
      {Array.from({ length: RINGS }, (_, i) => {
        // Rings run toward the camera, dim while they cross the type.
        const z = (i / RINGS + f / 48) % 1;
        const w = 160 + 1900 * z * z;
        const tube = i % 2 ? t2 : t3;
        const a = 0.2 + 0.7 * z * z;
        return <div key={i} style={{ position: "absolute", left: SAFE.W / 2 + OVER - w / 2, top: SAFE.H * 0.42 + OVER - w * 0.7, width: w, height: w * 1.4, boxSizing: "border-box", borderRadius: w * 0.12, border: `${(2 + 7 * z).toFixed(1)}px solid ${rgba(coreOf(tube), a)}`, boxShadow: `0 0 ${(30 * z + 6).toFixed(0)}px ${rgba(tube, a)}, inset 0 0 ${(30 * z + 6).toFixed(0)}px ${rgba(tube, a * 0.7)}` }} />;
      })}
      <div style={{ position: "absolute", left: 0, right: 0, top: SAFE.H * SAFE.top + OVER, height: SAFE.H * (1 - SAFE.top - SAFE.bottom), display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 24 }}>
        {lines.map((text, i) => {
          const one = fitOne(k, "display", text, 860, lines.length > 1 ? (i === 0 ? 660 : 260) : 760);
          return (
            <div key={i} style={{ ...typeCss(one.spec, one.size), lineHeight: 1, ...tubeCss(k.pal, i === 0 ? t1 : t2, 1, one.size, false, 1.3), transform: pops[i] === 1 ? undefined : `scale(${pops[i].toFixed(4)})`, visibility: pops[i] > 0 ? undefined : "hidden" }}>
              {one.text}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const moves: StyleMoves<NeonLook> = {
  openers: ["shatter", "burst", "crash", "slam"],
  shard: (look) => {
    const tube = tubesOf(look, 0)[1];
    return { fill: mix(look.palette.wall2, tube, 0.05), edge: coreOf(tube), width: 4, halo: [{ color: rgba(tube, 0.16), width: 34 }, { color: rgba(tube, 0.4), width: 14 }] };
  },
  Bit,
  Giant,
};
