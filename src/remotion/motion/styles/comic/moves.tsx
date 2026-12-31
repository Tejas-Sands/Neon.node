// styles/comic/moves.tsx — Comic's paint for the big moves (engine/moves): the
// page is printed paper. It tears into ink-edged pieces, throws stars and
// bolts, and takes the frame over with an action panel (focus lines, swelling
// Ben-Day dots, speed lines) under outlined lettering. Never sound words.
import React from "react";
import { useCurrentFrame } from "remotion";
import { CUTS } from "../../engine/moves/acts";
import { hash } from "../../engine/rng";
import { SAFE } from "../../engine/safe";
import type { StyleMoves } from "../../engine/types";
import { kitOf, letterCss, roleOf } from "./kit";
import { INK, WHITE, type ComicLook } from "./look";

/** Field is drawn this far past the frame (engine OVER). */
const OVER = 60;
const W = SAFE.W + OVER * 2;
const H = SAFE.H + OVER * 2;
const X = W / 2;
const Y = SAFE.H * 0.41 + OVER;

const star = (points: number, outer: number, inner: number) =>
  Array.from({ length: points * 2 }, (_, i) => {
    const a = (i / (points * 2)) * Math.PI * 2;
    const r = i % 2 ? inner : outer;
    return `${(50 + Math.cos(a) * r).toFixed(1)},${(50 + Math.sin(a) * r).toFixed(1)}`;
  }).join(" ");
const STAR = star(5, 46, 21);
const FLASH = star(9, 46, 28);
const BOLT = "2,34 46,20 40,42 98,30 48,82 56,56 10,66";

const Bit: React.FC<{ look: ComicLook; i: number; size: number }> = ({ look, i, size }) => {
  const fill = [look.box, look.accent, look.tints[1].dot, WHITE][i % 4];
  const s = size * 1.25;
  return (
    <svg width={s} height={s} viewBox="0 0 100 100" style={{ position: "absolute", left: (size - s) / 2, top: (size - s) / 2, overflow: "visible" }}>
      <polygon points={[STAR, BOLT, FLASH][i % 3]} fill={fill} stroke={INK} strokeWidth={8} strokeLinejoin="round" />
    </svg>
  );
};

/** Wedges from beyond the frame toward a clear centre, turning slowly. */
const Focus: React.FC<{ look: ComicLook; v: number; f: number }> = ({ look, v, f }) => {
  const wedge = (a: number, half: number, tip: number) => {
    const R = 1500;
    const p = (r: number, b: number) => `${(X + Math.cos(b) * r).toFixed(1)} ${(Y + Math.sin(b) * r).toFixed(1)}`;
    return `M${p(tip, a)}L${p(R, a - half)}L${p(R, a + half)}Z`;
  };
  const n = look.rays;
  return (
    <>
      <path d={Array.from({ length: 16 }, (_, i) => wedge((i / 16) * Math.PI * 2 + f * 0.012, Math.PI / 32, 0)).join("")} fill={look.tints[v % look.tints.length].dot} />
      <path d={Array.from({ length: n }, (_, i) => wedge(((i + hash(look.kindSalt, i) * 0.7) / n) * Math.PI * 2 - f * 0.004, 0.006 + 0.012 * hash(look.kindSalt, i + 90), 640 + 260 * hash(look.kindSalt, i + 180) + 34 * Math.sin(f * 0.3 + i))).join("")} fill={INK} />
    </>
  );
};

/** Halftone dots that swell in a wave running out from the centre. */
const Halftone: React.FC<{ look: ComicLook; v: number; f: number }> = ({ look, v, f }) => {
  const pitch = 78;
  const dots: string[] = [];
  for (let row = 0; row * pitch * 0.5 < H + pitch; row++)
    for (let col = 0; col * pitch < W + pitch; col++) {
      const x = col * pitch + (row % 2 ? pitch / 2 : 0);
      const y = row * pitch * 0.5;
      const far = Math.hypot(x - X, y - Y);
      const r = pitch * (0.1 + 0.24 * (0.5 + 0.5 * Math.sin(far / 130 - f * 0.22)) + 0.1 * Math.min(1, far / 1100));
      dots.push(`M${(x - r).toFixed(1)} ${y.toFixed(1)}a${r.toFixed(1)} ${r.toFixed(1)} 0 1 0 ${(2 * r).toFixed(1)} 0a${r.toFixed(1)} ${r.toFixed(1)} 0 1 0 ${(-2 * r).toFixed(1)} 0Z`);
    }
  return <path d={dots.join("")} fill={look.tints[v % look.tints.length].dot} />;
};

/** Speed lines streaking past; the inked ones keep to the top and bottom. */
const Speed: React.FC<{ look: ComicLook; v: number; f: number }> = ({ look, v, f }) => (
  <g transform={`rotate(${look.side * -14} ${X} ${Y})`}>
    {Array.from({ length: 34 }, (_, i) => {
      const inked = i % 4 === 0;
      const y = inked ? (i % 8 === 0 ? -140 + 330 * hash(look.kindSalt, i) : 1500 + 560 * hash(look.kindSalt, i)) : -160 + (i / 34) * (H + 320);
      const len = 500 + 900 * hash(look.kindSalt, i + 40);
      const run = (hash(look.kindSalt, i + 80) + (f / 26) * (0.6 + 0.8 * hash(look.kindSalt, i + 120))) % 1;
      const x = look.side > 0 ? -len - 200 + run * (W + len + 400) : W + 200 - run * (W + len + 400);
      const h = inked ? 9 : 26 + 40 * hash(look.kindSalt, i + 160);
      return <path key={i} d={`M${x.toFixed(1)} ${y.toFixed(1)}l${len.toFixed(1)} ${(-h / 2).toFixed(1)}v${h.toFixed(1)}Z`} fill={inked ? INK : i % 2 ? WHITE : look.tints[v % look.tints.length].dot} />;
    })}
  </g>
);

const Field: React.FC<{ look: ComicLook; v: number }> = ({ look, v }) => {
  const f = useCurrentFrame();
  const Panel = [Focus, Halftone, Speed][v] ?? Focus;
  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden", background: look.tints[(v + 1) % look.tints.length].tint }}>
      <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
        <Panel look={look} v={v + 1} f={f} />
      </svg>
      <div style={{ position: "absolute", inset: 0, border: `22px solid ${WHITE}`, outline: `${look.line * 2}px solid ${INK}`, outlineOffset: -22 - look.line * 2 }} />
    </div>
  );
};

export const moves: StyleMoves<ComicLook> = {
  openers: ["shatter", "burst", "crash", "slam"],
  cuts: CUTS,
  shard: (look) => ({ fill: look.page.bg, edge: INK, width: look.line, drop: { dx: 12, dy: 14, color: INK } }),
  behind: (look) => look.accent,
  Bit,
  Field,
  type: (look, voice, size) => {
    const spec = roleOf(kitOf(look), "display");
    const css = letterCss(size, voice === 0 ? look.accent : WHITE);
    // Heavier than on the page: the letters stand on a busy field.
    return { face: spec.face.key, track: spec.track, upper: spec.upper, css: { ...css, WebkitTextStroke: `${Math.max(6, size * 0.075).toFixed(1)}px ${INK}` } };
  },
  shape: (look, i) => ({ fill: i === 0 ? look.accent : look.box, edge: INK, width: look.line, drop: { dx: 10, dy: 12, color: INK } }),
  on: () => WHITE,
};
