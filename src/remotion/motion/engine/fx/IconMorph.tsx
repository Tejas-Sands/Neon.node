// ============================================================================
// engine/fx/IconMorph.tsx — one line icon reshapes into another (icons from
// engine/icons.ts). Before `start` and after `start + dur` it draws the true
// icon paths; in between, both icons resampled to 160 points are blended
// point by point and drawn as one stroked path.
//
// Jumps between subpaths (the lock's body to its shackle) are never drawn:
// the path breaks at the subpath starts of the icon it is closer to, and in
// the middle of the morph at both icons' starts.
// ============================================================================
import React, { useMemo } from "react";
import { useCurrentFrame } from "remotion";
import { ICONS } from "../icons";
import { clamp } from "../rng";
import { EASE } from "../timeline";
import { iconStarts, lerpPolyline, resampleIcon } from "./iconPath";

export interface IconMorphProps {
  from: string;
  to: string;
  color: string;
  /** In the icons' 24x24 units, like the styles' own icon strokes. */
  strokeWidth: number;
  start: number;
  dur: number;
  /** Rendered size, px. Default: fill the parent. */
  size?: number;
}

const N = 160;

export const IconMorph: React.FC<IconMorphProps> = ({ from, to, color, strokeWidth, start, dur, size }) => {
  const f = useCurrentFrame();
  const a = useMemo(() => resampleIcon(from, N), [from]);
  const b = useMemo(() => resampleIcon(to, N), [to]);
  const sa = useMemo(() => iconStarts(from, N), [from]);
  const sb = useMemo(() => iconStarts(to, N), [to]);
  const k = EASE.inOut(clamp((f - start) / Math.max(1, dur)));
  const stroke = { fill: "none", stroke: color, strokeWidth, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  let body: React.ReactNode;
  if (k <= 0 || k >= 1) {
    body = (ICONS[k <= 0 ? from : to] ?? []).map((d, i) => <path key={i} d={d} {...stroke} />);
  } else {
    const breaks = new Set<number>([...(k < 0.9 ? sa : []), ...(k > 0.1 ? sb : [])]);
    const pts = lerpPolyline(a, b, k);
    const d = pts.map(([x, y], i) => `${i === 0 || breaks.has(i) ? "M" : "L"}${x.toFixed(3)} ${y.toFixed(3)}`).join("");
    body = <path d={d} {...stroke} />;
  }
  return (
    <svg viewBox="0 0 24 24" width={size ?? "100%"} height={size ?? "100%"} style={{ overflow: "visible", display: "block" }}>
      {body}
    </svg>
  );
};
