// styles/papercut/stacked.tsx — an object as three cut-outs, each smaller and
// nearer than the last, with a shadow under each.
import type React from "react";
import { clamp } from "../../engine/rng";
import { Silhouette } from "../../engine/world";
import type { PapercutLook } from "./look";

export const Stacked = ({ look, id, size, turn, risk }: { look: PapercutLook; id: string; size: number; turn: number; risk: boolean }): React.ReactElement => {
  const { palette: p } = look;
  const g = size * 0.76;
  const k = clamp(size / 300, 0.35, 1);
  const top = risk ? p.ink : turn < 0.5 ? p.accent : p.accent2;
  const layers: [string, number][] = [
    [p.sheets[3], 4.6 * k],
    [p.panel, 2.6 * k],
    [top, 0],
  ];
  return (
    <svg width={g} height={g} viewBox="0 0 24 24" style={{ position: "absolute", left: (size - g) / 2, top: (size - g) / 2, overflow: "visible" }}>
      {layers.map(([c, grow], i) => (
        <g key={i}>
          <g transform="translate(0 0.95)" opacity={0.11}><Silhouette id={id} color="#000000" grow={grow + 0.7} /></g>
          <g transform="translate(0 0.5)" opacity={0.14}><Silhouette id={id} color="#000000" grow={grow + 0.2} /></g>
          <Silhouette id={id} color={c} grow={grow} />
        </g>
      ))}
    </svg>
  );
};
