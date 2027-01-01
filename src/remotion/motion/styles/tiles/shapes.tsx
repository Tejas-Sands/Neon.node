// styles/tiles/shapes.tsx — the tile vocabulary: one shape in a 120-unit box.
import React from "react";

export const T = 120;
const SHAPES: readonly string[] = [
  "M0 0H120A120 120 0 0 1 0 120Z", // quarter disc
  "M0 0H120A60 60 0 0 1 0 0Z", // half disc
  "M60 8A52 52 0 1 0 60 112A52 52 0 1 0 60 8Z", // disc
  "M0 0H60A60 60 0 0 1 120 60V120H60A60 60 0 0 1 0 60Z", // leaf
  "M0 0H120L0 120Z", // triangle
  "M0 0H24V120H0ZM48 0H72V120H48ZM96 0H120V120H96Z", // stripes
  "M0 0H120A120 120 0 0 1 0 120V78A78 78 0 0 0 78 0Z", // quarter ring
  "M0 0H60V60H0ZM60 60H120V120H60Z", // checks
  "M0 0A60 60 0 0 0 120 0ZM0 60A60 60 0 0 0 120 60Z", // two bowls
];
export const SHAPE_COUNT = SHAPES.length;

/** Shape `k` filling a T x T square at (x, y), turned by `deg`. */
export const Piece: React.FC<{ k: number; x: number; y: number; deg: number; fill: string; ground?: string; size?: number; scale?: number }> = ({ k, x, y, deg, fill, ground, size = T, scale = 1 }) => (
  <g transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${(size / T).toFixed(4)})${scale !== 1 ? ` translate(60 60) scale(${scale.toFixed(4)}) translate(-60 -60)` : ""}`}>
    {/* A hair over the square, so neighbours never show a seam. */}
    {ground && <rect x={-0.6} y={-0.6} width={T + 1.2} height={T + 1.2} fill={ground} />}
    <path d={SHAPES[k % SHAPES.length]} fill={fill} fillRule="nonzero" transform={`rotate(${deg.toFixed(2)} 60 60)`} />
  </g>
);
