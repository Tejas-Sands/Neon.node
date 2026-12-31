// styles/neon/moves.tsx — Neon's paint for the big moves (engine/moves): the
// scene is dark glass. It breaks into panes with lit edges, throws sparks,
// and takes the frame over with rooms of running tubes (a tunnel, a lit
// floor, slanted rods) behind type that is a sign.
import React from "react";
import { useCurrentFrame } from "remotion";
import { rgba } from "../../engine/color";
import { CUTS } from "../../engine/moves/acts";
import { SAFE } from "../../engine/safe";
import type { StyleMoves } from "../../engine/types";
import { kitOf, roleOf, tubeCss } from "./kit";
import { coreOf, paneOf, plateOf, signOf, tubesOf, type NeonLook } from "./look";

/** Field is drawn this far past the frame (engine OVER). */
const OVER = 60;

const Bit: React.FC<{ look: NeonLook; i: number; size: number }> = ({ look, i, size }) => {
  const tube = tubesOf(look, 0)[i % 3];
  const h = Math.max(5, size * 0.14);
  return <div style={{ position: "absolute", top: (size - h) / 2, width: size * 1.5, height: h, borderRadius: h, background: coreOf(tube), boxShadow: `0 0 10px ${rgba(tube, 0.95)}, 0 0 30px ${rgba(tube, 0.6)}` }} />;
};

const lamp = (tube: string, a: number, blur: number) => `0 0 ${blur.toFixed(0)}px ${rgba(tube, a)}`;

/** Rings run toward the camera, dim while they cross the type. */
const Tunnel: React.FC<{ look: NeonLook; f: number }> = ({ look, f }) => {
  const [, t2, t3] = tubesOf(look, 0);
  return Array.from({ length: 6 }, (_, i) => {
    const z = (i / 6 + f / 48) % 1;
    const w = 160 + 1900 * z * z;
    const tube = i % 2 ? t2 : t3;
    const a = 0.2 + 0.7 * z * z;
    return <div key={i} style={{ position: "absolute", left: SAFE.W / 2 + OVER - w / 2, top: SAFE.H * 0.42 + OVER - w * 0.7, width: w, height: w * 1.4, boxSizing: "border-box", borderRadius: w * 0.12, border: `${(2 + 7 * z).toFixed(1)}px solid ${rgba(coreOf(tube), a)}`, boxShadow: `${lamp(tube, a, 30 * z + 6)}, inset ${lamp(tube, a * 0.7, 30 * z + 6)}` }} />;
  });
};

/** A lit floor and ceiling rolling toward the camera. */
const Floors: React.FC<{ look: NeonLook; f: number }> = ({ look, f }) => {
  const [, t2, t3] = tubesOf(look, 0);
  const eye = SAFE.H * 0.42 + OVER;
  const W = SAFE.W + OVER * 2;
  return (
    <svg width={W} height={SAFE.H + OVER * 2} style={{ position: "absolute", inset: 0 }}>
      {[1, -1].map((side) => (
        <g key={side} stroke={coreOf(side > 0 ? t2 : t3)}>
          {Array.from({ length: 9 }, (_, i) => {
            const z = (i + ((f / 14) % 1)) / 9;
            const y = eye + side * (230 + 1000 * z * z);
            return <line key={i} x1={0} x2={W} y1={y} y2={y} strokeWidth={2 + 6 * z} strokeOpacity={0.12 + 0.6 * z} />;
          })}
          {Array.from({ length: 13 }, (_, i) => {
            const x = (i - 6) * 70;
            return <line key={i} x1={W / 2 + x} y1={eye + side * 230} x2={W / 2 + x * 5.5} y2={eye + side * 1230} strokeWidth={3} strokeOpacity={0.35} />;
          })}
        </g>
      ))}
    </svg>
  );
};

/** Slanted rods sliding past each other. */
const Rods: React.FC<{ look: NeonLook; f: number }> = ({ look, f }) => {
  const [, t2, t3] = tubesOf(look, 0);
  return Array.from({ length: 14 }, (_, i) => {
    const tube = i % 2 ? t2 : t3;
    const near = i % 3 === 0;
    const run = ((i * 0.37 + (i % 2 ? 1 : -1) * (f / (near ? 50 : 90)) + 4) % 1) * 3000 - 700;
    return <div key={i} style={{ position: "absolute", left: -260 + i * 118, top: run, width: near ? 12 : 6, height: near ? 620 : 380, borderRadius: 9, transform: "rotate(24deg)", background: rgba(coreOf(tube), near ? 0.42 : 0.22), boxShadow: lamp(tube, near ? 0.6 : 0.3, near ? 34 : 18) }} />;
  });
};

const Field: React.FC<{ look: NeonLook; v: number }> = ({ look, v }) => {
  const f = useCurrentFrame();
  const t2 = tubesOf(look, 0)[1];
  const Room = [Tunnel, Floors, Rods][v] ?? Tunnel;
  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden", background: `radial-gradient(ellipse 800px 800px at 50% 42%, ${signOf(look.palette, t2)}, ${plateOf(look.palette)})`, boxShadow: `inset 0 0 0 10px ${coreOf(t2)}, inset 0 0 70px ${rgba(t2, 0.7)}` }}>
      <Room look={look} f={f} />
    </div>
  );
};

export const moves: StyleMoves<NeonLook> = {
  openers: ["shatter", "burst", "crash", "slam"],
  cuts: CUTS,
  shard: (look) => {
    const tube = tubesOf(look, 0)[1];
    return { fill: paneOf(look.palette, tube), edge: coreOf(tube), width: 4, halo: [{ color: rgba(tube, 0.16), width: 34 }, { color: rgba(tube, 0.4), width: 14 }] };
  },
  Bit,
  Field,
  type: (look, voice, size) => {
    const spec = roleOf(kitOf(look), "display");
    return { face: spec.face.key, track: spec.track, upper: spec.upper, css: tubeCss(look.palette, tubesOf(look, 0)[voice], 1, size, false, 1.3) };
  },
  shape: (look, i) => {
    const tube = tubesOf(look, 0)[i];
    return { fill: i === 0 ? coreOf(tube) : signOf(look.palette, tube), edge: coreOf(tube), width: 5, halo: [{ color: rgba(tube, 0.18), width: 32 }, { color: rgba(tube, 0.42), width: 14 }] };
  },
  on: (look) => plateOf(look.palette),
};
