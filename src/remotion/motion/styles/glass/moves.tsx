// styles/glass/moves.tsx — Glass's paint for the big moves (engine/moves): the
// scene is one pane. It breaks into lit panes, throws beads, and takes the
// frame over with light (drifting colour, ringed lenses, fluted glass) behind
// clean type.
import React from "react";
import { useCurrentFrame } from "remotion";
import { mix, rgba } from "../../engine/color";
import { CUTS } from "../../engine/moves/acts";
import { SAFE } from "../../engine/safe";
import type { StyleMoves } from "../../engine/types";
import { gradientText } from "./kit";
import { lensOf, slabOf, type GlassLook, type GlassPalette } from "./look";

/** Field is drawn this far past the frame (engine OVER). */
const OVER = 60;
const CX = SAFE.W / 2 + OVER;
const CY = SAFE.H * 0.41 + OVER;

const Bit: React.FC<{ look: GlassLook; i: number; size: number }> = ({ look, i, size }) => {
  const p = look.palette;
  const c = [p.accent, p.accent2, ...p.fields][i % (2 + p.fields.length)];
  const bead = i % 3 !== 1;
  return (
    <div
      style={{
        position: "absolute",
        top: bead ? 0 : size * 0.28,
        width: bead ? size : size * 1.35,
        height: bead ? size : size * 0.44,
        boxSizing: "border-box",
        borderRadius: size,
        background: `radial-gradient(circle at 32% 26%, #ffffff 0%, ${rgba("#ffffff", 0.55)} 12%, ${rgba(c, 0.55)} 38%, ${rgba(c, 0.92)} 100%)`,
        border: `2px solid ${rgba("#ffffff", 0.75)}`,
        boxShadow: `0 0 ${(size * 0.7).toFixed(0)}px ${rgba(c, 0.55)}`,
      }}
    />
  );
};

/** The style's colour fields, larger and quicker than on its stage. */
const lights = (p: GlassPalette, f: number) =>
  p.fields
    .map((c, i) => {
      const a = (i / p.fields.length) * Math.PI * 2 + f * 0.035 * (i % 2 ? -1 : 1);
      const x = 50 + Math.cos(a) * 44;
      const y = 42 + Math.sin(a) * 38;
      return `radial-gradient(ellipse 760px 900px at ${x.toFixed(2)}% ${y.toFixed(2)}%, ${rgba(c, p.fieldAlpha)} 0%, ${rgba(c, p.fieldAlpha * 0.6)} 38%, ${rgba(c, 0)} 100%)`;
    })
    .join(", ");

/** Lenses open from the centre, each a clear disc with a lit rim. */
const Lenses: React.FC<{ p: GlassPalette; f: number }> = ({ p, f }) => (
  <>
    {Array.from({ length: 6 }, (_, i) => {
      const z = (i / 6 + f / 54) % 1;
      const d = 180 + 2300 * z * z;
      return <div key={i} style={{ position: "absolute", left: CX - d / 2, top: CY - d / 2, width: d, height: d, boxSizing: "border-box", borderRadius: d, background: `linear-gradient(150deg, ${rgba("#ffffff", lensOf(p) * (1 - z))} 0%, ${rgba("#ffffff", 0)} 55%)`, border: `${(2 + 5 * z).toFixed(1)}px solid ${rgba("#ffffff", 0.5 * (1 - z) + 0.08)}` }} />;
    })}
  </>
);

/** Fluted glass: upright ribs sliding, each bright on one side. */
const Flutes: React.FC<{ p: GlassPalette; f: number }> = ({ p, f }) => (
  <div style={{ position: "absolute", inset: 0, backgroundImage: `repeating-linear-gradient(100deg, ${rgba("#ffffff", 0)} ${((f * 4) % 150) - 150}px, ${rgba("#ffffff", lensOf(p))} ${((f * 4) % 150) - 12}px, ${rgba("#ffffff", 0.45)} ${((f * 4) % 150) - 6}px, ${rgba("#ffffff", 0)} ${((f * 4) % 150) - 2}px, ${rgba("#ffffff", 0)} ${(f * 4) % 150}px)` }} />
);

/** A few large panes hanging at different depths. */
const Panes: React.FC<{ p: GlassPalette; f: number }> = ({ p, f }) => (
  <>
    {Array.from({ length: 7 }, (_, i) => {
      const near = i % 2;
      const x = -160 + ((i * 397) % 1050);
      const y = ((((i * 611) % 2300) - f * (near ? 9 : 4)) % 2500 + 2500) % 2500 - 420;
      return <div key={i} style={{ position: "absolute", left: x, top: y, width: near ? 460 : 300, height: near ? 560 : 360, boxSizing: "border-box", borderRadius: 48, transform: `rotate(${(-16 + ((i * 53) % 32) + f * 0.12 * (near ? 1 : -1)).toFixed(2)}deg)`, background: `linear-gradient(155deg, ${rgba("#ffffff", lensOf(p))} 0%, ${rgba("#ffffff", 0.02)} 70%)`, border: `2px solid ${rgba("#ffffff", near ? 0.4 : 0.22)}`, boxShadow: `0 30px 80px ${rgba(p.shadow, 0.25)}` }} />;
    })}
  </>
);

const Field: React.FC<{ look: GlassLook; v: number }> = ({ look, v }) => {
  const f = useCurrentFrame();
  const p = look.palette;
  const Light = [Lenses, Panes, Flutes][v] ?? Lenses;
  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden", background: p.base }}>
      <div style={{ position: "absolute", inset: 0, backgroundImage: lights(p, f) }} />
      <Light p={p} f={f} />
    </div>
  );
};

export const moves: StyleMoves<GlassLook> = {
  openers: ["shatter", "burst", "crash", "slam"],
  cuts: CUTS,
  shard: (look) => {
    const p = look.palette;
    return { fill: slabOf(p), edge: p.dark ? mix(p.accent, "#ffffff", 0.6) : "#ffffff", width: 4, halo: [{ color: rgba(p.accent, p.dark ? 0.2 : 0.12), width: 34 }] };
  },
  Bit,
  Field,
  type: (look, voice) => {
    const p = look.palette;
    const glow = p.dark ? rgba(p.shadow, 0.55) : rgba("#ffffff", 0.7);
    return {
      face: look.pairing.display,
      track: look.pairing.track,
      css: voice === 0 ? { color: p.ink, textShadow: `0 4px 40px ${glow}` } : gradientText(p),
    };
  },
  shape: (look, i) => {
    const p = look.palette;
    return { fill: i === 0 ? p.accent : slabOf(p), sheen: i === 0 ? [[0, mix(p.accent, "#ffffff", p.dark ? 0.35 : 0.16)], [0.5, p.accent], [1, mix(p.accent, p.accent2, 0.6)]] : undefined, edge: i === 0 ? (p.dark ? mix(p.accent, "#ffffff", 0.55) : p.accent) : p.dark ? mix(slabOf(p), "#ffffff", 0.55) : mix(slabOf(p), p.accent, 0.45), width: 5, halo: [{ color: rgba(p.accent, i === 0 && p.dark ? 0.3 : 0.12), width: 30 }] };
  },
  on: (look) => look.palette.onAccent,
};
