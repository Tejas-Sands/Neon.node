// styles/deco/cast.tsx — an object in gold leaf: an enamel edge, a gold rim,
// and a face a band of light keeps crossing.
import React from "react";
import { Silhouette } from "../../engine/world";
import type { DecoLook } from "./look";

export const Cast: React.FC<{ look: DecoLook; id: string; size: number; f: number }> = ({ look, id, size, f }) => {
  const { palette: p } = look;
  const g = size * 0.8;
  const t = ((f + 30) % 110) / 110;
  // One gradient per look and moment: the same id always holds the same paint.
  const name = `deco-leaf-${look.palette.name}`;
  return (
    <svg width={g} height={g} viewBox="0 0 24 24" style={{ position: "absolute", left: (size - g) / 2, top: (size - g) / 2, overflow: "visible" }}>
      <linearGradient id={name} gradientUnits="userSpaceOnUse" x1={-14 + 44 * t} y1={-14 + 44 * t} x2={-2 + 44 * t} y2={-2 + 44 * t}>
        <stop offset="0" stopColor={p.gold} />
        <stop offset="0.5" stopColor={p.goldHi} />
        <stop offset="1" stopColor={p.gold} />
      </linearGradient>
      <Silhouette id={id} color={p.gold} grow={3.4} />
      <Silhouette id={id} color={p.ground} grow={2.5} />
      <g transform="translate(0.35 0.35)"><Silhouette id={id} color={p.goldLo} grow={0.5} /></g>
      <Silhouette id={id} color={`url(#${name})`} grow={0.5} />
    </svg>
  );
};
