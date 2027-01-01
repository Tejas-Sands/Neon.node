// styles/desktop/moves.tsx — Desktop's paint for the big moves: the picture
// breaks into framed panes over windows opening out of windows.
import React from "react";
import { useCurrentFrame } from "remotion";
import { mix } from "../../engine/color";
import { CUTS } from "../../engine/moves/acts";
import type { StyleMoves } from "../../engine/types";
import type { DesktopLook } from "./look";

const Field: React.FC<{ look: DesktopLook; v: number }> = ({ look, v }) => {
  const f = useCurrentFrame();
  const { ground, dot } = look.palette;
  const at = [[50, 45], [18, 22], [84, 76]][v] ?? [50, 45];
  const edge = mix(ground, "#000000", 0.28);
  const q = (f / 26) % 1;
  // Wallpaper tones only: words lie on this.
  return (
    <div style={{ position: "absolute", inset: 0, background: ground, overflow: "hidden" }}>
      {Array.from({ length: 11 }, (_, n) => {
        const s = 2.6 * 0.68 ** (n - q);
        return (
          <div key={n} style={{ position: "absolute", left: `${at[0]}%`, top: `${at[1]}%`, width: 1300 * s, height: 1900 * s, transform: "translate(-50%, -50%)", background: (n + Math.floor(f / 26)) % 2 ? dot : ground, boxShadow: `inset 0 0 0 ${Math.max(2, 9 * s).toFixed(1)}px ${edge}` }}>
            <div style={{ height: 90 * s, background: edge }} />
          </div>
        );
      })}
    </div>
  );
};

export const moves: StyleMoves<DesktopLook> = {
  openers: ["shatter", "burst", "crash", "slam"],
  cuts: CUTS,
  shard: ({ palette }) => ({ fill: palette.ground, edge: palette.frame, width: 9 }),
  behind: ({ palette }) => palette.accent,
  Bit: ({ look, i, size }) => <div style={{ width: size * 0.8, height: size * 0.8, background: [look.palette.accent, look.palette.accent2, look.palette.panel][i % 3], boxShadow: `0 0 0 ${Math.max(3, size * 0.08)}px ${look.palette.onPanel}` }} />,
  Field,
  type: ({ type, palette }, voice, size) => {
    const d = Math.round(size * 0.05);
    const shade = palette.onAccent === "#ffffff" ? palette.frame : "#14141a";
    return { face: type.display.face, track: type.display.track, css: { color: voice === 0 ? palette.ink : palette.accent, textShadow: `${d}px ${d}px 0 ${shade}` } };
  },
  shape: ({ palette }, i) => ({ fill: i === 0 ? palette.accent : palette.panel, edge: palette.onPanel, width: 8, drop: { dx: 13, dy: 13, color: "rgba(0,0,0,0.32)" } }),
  on: ({ palette }) => palette.onAccent,
};
