// styles/chrome/moves.tsx — Chrome's paint for the big moves (engine/moves):
// the studio is a mirror. It breaks into bright-edged panes, throws ball
// bearings and glints, and takes the frame over with machined metal (a turned
// disc, ripples, sliding bars) behind polished type.
import React from "react";
import { useCurrentFrame } from "remotion";
import { mix, rgba } from "../../engine/color";
import { CUTS } from "../../engine/moves/acts";
import type { StyleMoves } from "../../engine/types";
import { METAL_SIZE, METAL_Y, clipText, kitOf, metalGradient, roleOf } from "./kit";
import { INK, darkMetal, type ChromeLook } from "./look";

const GLINT = "M50 0C53 40 60 47 100 50C60 53 53 60 50 100C47 60 40 53 0 50C40 47 47 40 50 0Z";

const Bit: React.FC<{ look: ChromeLook; i: number; size: number }> = ({ look, i, size }) => {
  const s = look.metal.stops;
  if (i % 3 === 2)
    return (
      <svg width={size * 1.3} height={size * 1.3} viewBox="0 0 100 100" style={{ position: "absolute", left: -size * 0.15, top: -size * 0.15 }}>
        <path d={GLINT} fill={s[0]} />
      </svg>
    );
  // A ball bearing: light from above, a dark horizon, the floor's bounce.
  const ball = i % 3 === 0;
  return (
    <div
      style={{
        position: "absolute",
        top: ball ? 0 : size * 0.3,
        width: ball ? size : size * 1.2,
        height: ball ? size : size * 0.4,
        borderRadius: size,
        background: ball ? `radial-gradient(circle at 34% 26%, ${s[0]} 0%, ${s[1]} 26%, ${s[2]} 52%, ${look.metal.bevel} 74%, ${s[4]} 100%)` : `linear-gradient(180deg, ${s[0]} 0%, ${s[1]} 40%, ${look.metal.bevel} 54%, ${s[3]} 100%)`,
        boxShadow: `0 ${(size * 0.1).toFixed(1)}px ${(size * 0.3).toFixed(1)}px rgba(0,0,0,0.5)`,
      }}
    />
  );
};

const Field: React.FC<{ look: ChromeLook; v: number }> = ({ look, v }) => {
  const f = useCurrentFrame();
  const lo = look.studio.edge;
  const hi = darkMetal(look);
  const line = rgba(look.metal.stops[1], 0.55);
  const spokes = Array.from({ length: 9 }, (_, i) => `${i % 2 ? hi : lo} ${((i * 360) / 8).toFixed(1)}deg`).join(", ");
  const image = [
    // A turned disc: broad glares swing round it, fine grooves stay put.
    `radial-gradient(circle at 50% 42%, ${rgba(look.accent.hex, 0.22)} 0, ${rgba(look.accent.hex, 0)} 620px), repeating-radial-gradient(circle at 50% 42%, rgba(0,0,0,0.3) 0 3px, rgba(255,255,255,0.05) 3px 9px), conic-gradient(from ${(f * 2.4).toFixed(2)}deg at 50% 42%, ${spokes})`,
    // Ripples run out through liquid metal, each with one bright crest.
    `repeating-radial-gradient(circle at 50% 42%, ${lo} ${((f * 7) % 210) - 210}px, ${hi} ${((f * 7) % 210) - 80}px, ${line} ${((f * 7) % 210) - 74}px, ${lo} ${((f * 7) % 210) - 62}px, ${lo} ${(f * 7) % 210}px)`,
    // Polished bars slide past, a bright lip on each.
    `repeating-linear-gradient(${look.sweep}deg, ${lo} ${((f * 6) % 240) - 240}px, ${hi} ${((f * 6) % 240) - 40}px, ${line} ${((f * 6) % 240) - 34}px, ${lo} ${((f * 6) % 240) - 28}px, ${lo} ${(f * 6) % 240}px)`,
  ][v];
  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden", background: lo }}>
      <div style={{ position: "absolute", inset: 0, backgroundImage: image }} />
      <div style={{ position: "absolute", inset: 0, background: "radial-gradient(ellipse 70% 55% at 50% 42%, rgba(0,0,0,0) 40%, rgba(0,0,0,0.6) 100%)" }} />
    </div>
  );
};

/** The style's reflection (sky, a hard horizon, the floor's bounce) on a shape. */
const polished = ({ metal: { stops: s } }: ChromeLook): [number, string][] => [[0, s[0]], [0.4, s[1]], [0.5, s[2]], [0.53, s[4]], [0.8, s[3]], [1, s[5]]];
/** The same light on dark metal. */
const gunmetal = (look: ChromeLook): [number, string][] => [[0, mix(look.studio.center, look.metal.stops[2], 0.4)], [0.48, darkMetal(look)], [0.52, look.studio.edge], [1, mix(look.studio.center, look.metal.stops[2], 0.25)]];

export const moves: StyleMoves<ChromeLook> = {
  openers: ["shatter", "burst", "crash", "slam"],
  cuts: CUTS,
  shard: (look) => ({ fill: look.studio.center, edge: look.metal.stops[0], width: 5, drop: { dx: 0, dy: 9, color: look.metal.stops[2] }, halo: [{ color: rgba(look.metal.stops[1], 0.18), width: 30 }] }),
  Bit,
  Field,
  type: (look, voice, size) => {
    const spec = roleOf(kitOf(look), "display");
    const bevel = `drop-shadow(0 ${Math.max(3, Math.round(size * 0.03))}px 0 ${look.metal.bevel}) drop-shadow(0 6px 16px rgba(0,0,0,0.6))`;
    const css: React.CSSProperties =
      voice === 0
        ? clipText(metalGradient(look), { backgroundSize: METAL_SIZE, backgroundPosition: `0% ${(METAL_Y * 100).toFixed(2)}%`, backgroundRepeat: "no-repeat", filter: bevel })
        : { color: look.accent.hex, filter: bevel };
    return { face: spec.face.key, track: spec.track, upper: spec.upper, css };
  },
  shape: (look, i) => ({ fill: i === 0 ? look.metal.plate[1] : darkMetal(look), sheen: i === 0 ? polished(look) : gunmetal(look), edge: look.metal.stops[i === 0 ? 0 : 1], width: 5, drop: { dx: 0, dy: 10, color: look.metal.bevel }, halo: [{ color: rgba(look.accent.hex, i === 0 ? 0.3 : 0.12), width: 26 }] }),
  on: () => INK,
};
