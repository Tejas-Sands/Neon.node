// styles/brutal/moves.tsx — Brutal's paint for the big moves (engine/moves):
// the page is card stock. It tears into ink-edged pieces over a bright fill,
// throws outlined chips, and slams its number down as a full-frame card with
// a turning sunburst.
import React from "react";
import { useCurrentFrame } from "remotion";
import { mix } from "../../engine/color";
import { SAFE } from "../../engine/safe";
import type { StyleMoves } from "../../engine/types";
import { INK, LINE, WHITE, fitOne, kitOf, typeCss } from "./kit";
import type { BrutalLook } from "./look";

/** The card reaches this far past the frame, so a jolt never shows its edge. */
const OVER = 60;

const Bit: React.FC<{ look: BrutalLook; i: number; size: number }> = ({ look, i, size }) => (
  <div style={{ width: size, height: i % 3 === 0 ? size * 0.5 : size, boxSizing: "border-box", background: i % 4 === 3 ? WHITE : look.fills[i % look.fills.length], border: `5px solid ${INK}`, borderRadius: i % 3 === 1 ? size : Math.min(8, look.radius) }} />
);

const Giant: React.FC<{ look: BrutalLook; lines: string[]; pops: number[] }> = ({ look, lines, pops }) => {
  const k = kitOf(look);
  const turn = useCurrentFrame() * 0.9;
  const fill = look.fills[2];
  // Rays in the fill and a paler tint of it: ink reads on both.
  const rays = `repeating-conic-gradient(from ${turn.toFixed(2)}deg at 50% 42%, ${fill} 0deg 11.25deg, ${mix(fill, WHITE, 0.45)} 11.25deg 22.5deg)`;
  return (
    <div style={{ position: "absolute", inset: -OVER, background: rays, border: `${LINE * 3}px solid ${INK}`, boxSizing: "border-box" }}>
      <div style={{ position: "absolute", left: 0, right: 0, top: SAFE.H * SAFE.top + OVER - LINE * 3, height: SAFE.H * (1 - SAFE.top - SAFE.bottom), display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10 }}>
        {lines.map((text, i) => {
          const one = fitOne(k, "display", text, 880, lines.length > 1 ? (i === 0 ? 640 : 240) : 720);
          const d = Math.max(5, Math.round(one.size * 0.045));
          return (
            <div key={i} style={{ ...typeCss(one.spec, one.size), lineHeight: 1, color: INK, textShadow: `${Math.sign(k.sx) * d}px ${d}px 0 ${WHITE}`, transform: pops[i] === 1 ? undefined : `scale(${pops[i].toFixed(4)})`, visibility: pops[i] > 0 ? undefined : "hidden" }}>
              {one.text}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const moves: StyleMoves<BrutalLook> = {
  openers: ["shatter", "burst", "crash", "slam"],
  shard: (look) => ({ fill: look.ground.bg, edge: INK, width: LINE, drop: { dx: look.shadow.dx, dy: look.shadow.dy, color: INK } }),
  behind: (look) => look.fills[1],
  Bit,
  Giant,
};
