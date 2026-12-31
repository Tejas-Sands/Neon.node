// styles/poster/moves.tsx — Poster's paint for the big moves (engine/moves):
// the frame is a flat print. It is cut into sheets, throws cut-paper shapes,
// and takes the frame over with one bold pattern in two flat colours (a
// target, leaning bars, a grid of quarter circles) under solid type.
import React from "react";
import { useCurrentFrame } from "remotion";
import { CUTS } from "../../engine/moves/acts";
import { hash } from "../../engine/rng";
import { SAFE } from "../../engine/safe";
import { EASE } from "../../engine/timeline";
import type { StyleMoves } from "../../engine/types";
import { PosterObject } from "./art";
import { schemeFor, takeover, tileOf, type PosterLook } from "./look";

/** Field is drawn this far past the frame (engine OVER). */
const OVER = 60;
const W = SAFE.W + OVER * 2;
const H = SAFE.H + OVER * 2;

const Bit: React.FC<{ look: PosterLook; i: number; size: number }> = ({ look, i, size }) => {
  const s = schemeFor(look, 0);
  const color = i % 3 === 2 ? s.ink : look.colors[i % look.colors.length];
  const shape = ["M0 0H100V100Z", "M0 100A100 100 0 0 1 100 0V100Z", "M0 30H100V70H0Z", "M50 0A50 50 0 1 1 49.9 0Z"][i % 4];
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" style={{ position: "absolute", overflow: "visible" }}>
      <path d={shape} fill={color} stroke={s.ground} strokeWidth={5} />
    </svg>
  );
};

/** Rings opening from a corner of the column. */
const Target: React.FC<{ look: PosterLook; f: number; tile: string }> = ({ look, f, tile }) => (
  <>
    {Array.from({ length: 9 }, (_, i) => {
      const r = ((i + ((f / 16) % 1)) * 190).toFixed(1);
      return <circle key={i} cx={look.tilt < 0 ? W * 0.16 : W * 0.84} cy={H * 0.7} r={r} fill="none" stroke={tile} strokeWidth={95} />;
    })}
  </>
);

/** Leaning bars of three widths, sliding along themselves. */
const Bars: React.FC<{ look: PosterLook; f: number; tile: string }> = ({ look, f, tile }) => (
  <g transform={`rotate(${look.tilt < 0 ? -32 : 32} ${W / 2} ${H / 2})`}>
    {Array.from({ length: 11 }, (_, i) => {
      const w = [150, 60, 100][i % 3];
      const y = ((hash(look.kindSalt, i) * 2600 + f * (i % 2 ? 16 : -11)) % 2600 + 2600) % 2600 - 900;
      return <path key={i} d={`M${-420 + i * 190} ${y.toFixed(1)}h${w}v${900 + 700 * hash(look.kindSalt, i + 30)}h${-w}Z`} fill={tile} />;
    })}
  </g>
);

const T = 240;
/** Quarter circles on a grid; a third of them turn at a time. */
const Tiles: React.FC<{ look: PosterLook; f: number; tile: string }> = ({ look, f, tile }) => (
  <>
    {Array.from({ length: 5 * 9 }, (_, i) => {
      const col = i % 5;
      const row = Math.floor(i / 5);
      // Every tile rests for two steps of 12 frames and turns in the third.
      const u = f / 12 + ((col + row * 2) % 3);
      const turns = Math.floor(u / 3) + EASE.inOut(Math.min(1, u % 3));
      const kind = Math.floor(hash(look.kindSalt, i + 60) * 3);
      const d = [`M0 0A${T} ${T} 0 0 1 ${T} ${T}H0Z`, `M0 ${T / 2}A${T / 2} ${T / 2} 0 0 1 ${T} ${T / 2}Z`, `M0 0H${T}L0 ${T}Z`][kind];
      return <path key={i} d={d} fill={tile} transform={`translate(${col * T} ${row * T}) rotate(${((turns + Math.floor(hash(look.kindSalt, i + 120) * 4)) * 90).toFixed(2)} ${T / 2} ${T / 2})`} />;
    })}
  </>
);

const Field: React.FC<{ look: PosterLook; v: number }> = ({ look, v }) => {
  const f = useCurrentFrame();
  const s = takeover(look);
  const Pattern = [Target, Tiles, Bars][v] ?? Target;
  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden", background: s.ground }}>
      <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
        <Pattern look={look} f={f} tile={tileOf(s)} />
      </svg>
      <div style={{ position: "absolute", inset: 0, border: `18px solid ${s.ink}` }} />
    </div>
  );
};

export const moves: StyleMoves<PosterLook> = {
  openers: ["shatter", "burst", "crash", "slam"],
  cuts: CUTS,
  shard: (look, scene) => {
    const s = schemeFor(look, scene);
    return { fill: s.ground, edge: s.ink, width: 8 };
  },
  behind: (look) => takeover(look).ground,
  Bit,
  Field,
  type: (look, voice, size) => {
    const s = takeover(look);
    // The second voice is the third colour; without one it is an outline,
    // which only a big word can carry.
    if (voice === 0 || s.accentInk !== s.ink || size < 150) return { face: look.display, upper: true, css: { color: voice === 0 ? s.ink : s.accentInk } };
    return { face: look.display, upper: true, css: { color: s.ground, WebkitTextStroke: `${Math.max(6, size * 0.06).toFixed(1)}px ${s.ink}`, paintOrder: "stroke fill" } };
  },
  shape: (look, i) => {
    const s = takeover(look);
    return { fill: i === 0 ? s.shape : s.ground, edge: s.ink, width: 8 };
  },
  on: (look) => takeover(look).onShape,
  Object: (props) => <PosterObject {...props} scheme={takeover(props.look)} />,
};
