// styles/papercut/sheets.tsx — the stack of sheets with holes, and rosettes.
import React from "react";
import { hash } from "../../engine/rng";
import type { PapercutLook } from "./look";

const W = 1080;
const H = 1920;
const CX = W / 2;
/** The hole of the deepest sheet clears the words' column. */
const TOP = 220;
const BOTTOM = 1354;

/** Sheet k's hole at scale `s` (1 open, 0 shut) about the column's middle. */
export function hole(look: PapercutLook, k: number, scene: number, t: number, s: number): string {
  const top = TOP - k * 50;
  const bottom = BOTTOM + k * 112;
  const cy0 = (TOP + BOTTOM) / 2;
  const a = 532 + k * 62;
  const b = (bottom - top) / 2;
  const cy = (top + bottom) / 2;
  const salt = look.kindSalt + scene * 61 + k * 7;
  const p1 = hash(salt, 1) * 6.28;
  const p2 = hash(salt, 2) * 6.28;
  const N = 110;
  const pts: [number, number][] = Array.from({ length: N }, (_, i) => {
    const q = (i / N) * Math.PI * 2;
    const c = Math.cos(q);
    const n = Math.sin(q);
    const wave = look.cut * (13 + k * 9) * (Math.sin(q * look.lobes + p1 + t * 0.35 + k) * 0.62 + Math.sin(q * (look.lobes * 2 - 3) + p2 - t * 0.28) * 0.38);
    // A rounded box, by angle: the power squares the ellipse off.
    const r = (Math.abs(c / a) ** 8 + Math.abs(n / b) ** 8) ** (-1 / 8) + wave;
    const x = CX + c * r + Math.sin(t * 0.55 + k) * 5;
    const y = cy + n * r + Math.cos(t * 0.45 + k * 1.3) * 7;
    return [CX + (x - CX) * s, cy0 + (y - cy0) * s];
  });
  const mid = (p: [number, number], q: [number, number]) => `${((p[0] + q[0]) / 2).toFixed(1)} ${((p[1] + q[1]) / 2).toFixed(1)}`;
  return `M${mid(pts[N - 1], pts[0])}${pts.map((p, i) => `Q${p[0].toFixed(1)} ${p[1].toFixed(1)} ${mid(p, pts[(i + 1) % N])}`).join("")}Z`;
}

/** Soft shadow as a few wide, faint strokes: a full-frame blur would cost
 * more than everything else in the frame. */
const SHADOW = [80, 66, 53, 41, 30, 20, 12, 5];

export const Sheets: React.FC<{ look: PapercutLook; scene: number; t: number; open?: (k: number) => number; colors?: readonly string[] }> = ({ look, scene, t, open, colors = look.palette.sheets }) => (
  <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", inset: 0 }}>
    {colors.map((c, k) => {
      const s = open ? open(k) : 1;
      if (s <= 0.004) return <rect key={k} width={W} height={H} fill={c} />;
      const d = hole(look, k, scene, t, s);
      return (
        <g key={k}>
          <g fill="none" stroke={look.palette.onPanel} strokeOpacity={0.05} transform="translate(0 14)">{SHADOW.map((w) => <path key={w} d={d} strokeWidth={w} />)}</g>
          <path d={`M-60 -60H${W + 60}V${H + 60}H-60Z${d}`} fill={c} fillRule="evenodd" />
          <path d={d} fill="none" stroke="#ffffff" strokeOpacity={0.32} strokeWidth={3} />
        </g>
      );
    })}
  </svg>
);

/** A scalloped disc in a 100-unit box. */
export const rosette = (petals: number, depth = 0.1): string => {
  const N = petals * 2;
  const pt = (i: number) => {
    const a = (i / N) * Math.PI * 2;
    const r = 50 * (i % 2 ? 1 - depth * 2 : 1);
    return `${(50 + r * Math.cos(a)).toFixed(2)} ${(50 + r * Math.sin(a)).toFixed(2)}`;
  };
  const ctl = (i: number) => {
    const a = (i / N) * Math.PI * 2;
    const r = 50 * 1.04;
    return `${(50 + r * Math.cos(a)).toFixed(2)} ${(50 + r * Math.sin(a)).toFixed(2)}`;
  };
  let d = `M${pt(1)}`;
  for (let i = 1; i < N; i += 2) d += `Q${ctl(i + 1)} ${pt(i + 2)}`;
  return `${d}Z`;
};

/** Stacked rosettes, each turning its own way, each with its shadow. */
export const Rosettes: React.FC<{ look: PapercutLook; size: number; colors: string[]; f: number; grow?: (k: number) => number }> = ({ look, size, colors, f, grow }) => {
  const d = rosette(look.petals);
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" style={{ display: "block", overflow: "visible" }}>
      {colors.map((c, k) => {
        const s = (1 - k * 0.17) * (grow ? grow(k) : 1);
        if (s <= 0) return null;
        const turn = `rotate(${((k % 2 ? -1 : 1) * f * 0.22 + k * 11).toFixed(2)} 50 50) translate(50 50) scale(${s.toFixed(4)}) translate(-50 -50)`;
        return (
          <g key={k}>
            <g fill="#000000" opacity={0.1} transform="translate(0 1.9)"><path d={d} transform={turn} /></g>
            <g fill="#000000" opacity={0.1} transform="translate(0 0.9)"><path d={d} transform={turn} /></g>
            <path d={d} transform={turn} fill={c} />
          </g>
        );
      })}
    </svg>
  );
};
