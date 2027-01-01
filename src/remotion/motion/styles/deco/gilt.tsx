// styles/deco/gilt.tsx — Deco's drawing kit: gold, stepped frames, the
// sunburst, the fans and the lift doors.
import React from "react";
import { mix, rgba } from "../../engine/color";
import { clamp } from "../../engine/rng";
import type { DecoLook } from "./look";

const W = 1080;
const H = 1920;

/** A box whose corners step in twice by `s`. */
export const stepped = (w: number, h: number, s: number, o = 0): string => {
  const [l, t, r, b] = [o, o, w - o, h - o];
  const a = s * 2;
  return `M${l + a} ${t}H${r - a}V${t + s}H${r - s}V${t + a}H${r}V${b - a}H${r - s}V${b - s}H${r - a}V${b}H${l + a}V${b - s}H${l + s}V${b - a}H${l}V${t + a}H${l + s}V${t + s}H${l + a}Z`;
};

/** Brushed gold: a band of light that `p` (0..1) moves across. */
export const metal = ({ palette: p }: DecoLook, t = 0.3, deg = 100) => `linear-gradient(${deg}deg, ${p.gold} 0%, ${p.gold} ${(t * 100 - 18).toFixed(1)}%, ${p.goldHi} ${(t * 100).toFixed(1)}%, ${p.gold} ${(t * 100 + 18).toFixed(1)}%, ${p.gold} 100%)`;

/** A stepped frame in two gold lines, drawn from `k` 0 to 1. */
export const Frame: React.FC<{ look: DecoLook; w: number; h: number; s: number; k: number; fill?: string; lit?: number; line?: string }> = ({ look, w, h, s, k, fill, lit = 0, line }) => {
  const { palette: p } = look;
  const draw = { pathLength: 1, strokeDasharray: k >= 1 ? undefined : `${k.toFixed(4)} 1` };
  const inner = Math.round(s * 0.62) + 4;
  return (
    <svg width={w} height={h} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
      {fill && <path d={stepped(w, h, s)} fill={fill} />}
      <path d={stepped(w, h, s)} fill="none" stroke={line ?? p.gold} strokeWidth={5 + 5 * lit} {...draw} />
      <path d={stepped(w, h, s, inner)} fill="none" stroke={line ?? p.gold} strokeOpacity={0.65} strokeWidth={2} {...draw} />
    </svg>
  );
};

/** Rays about (cx, cy), every other one tinted. */
export const Burst: React.FC<{ look: DecoLook; cx: number; cy: number; r: number; deg: number; fill: string; line?: string; n?: number }> = ({ look, cx, cy, r, deg, fill, line, n = look.rays }) => {
  const step = (Math.PI * 2) / n;
  const at = (a: number) => `${(r * Math.cos(a)).toFixed(1)} ${(r * Math.sin(a)).toFixed(1)}`;
  return (
    <g transform={`translate(${cx} ${cy}) rotate(${deg.toFixed(3)})`}>
      {Array.from({ length: n }, (_, i) => <path key={i} d={`M0 0L${at(i * step)}L${at((i + 0.5) * step)}Z`} fill={fill} stroke={line} strokeWidth={line ? 2 : undefined} />)}
    </g>
  );
};

/** Rows of fans, back row first; a band of light crosses them at `t`. */
export const Fans: React.FC<{ look: DecoLook; t: number; top: number }> = ({ look, t, top }) => {
  const { palette: p, fan: R, arcs } = look;
  const rows = Math.ceil((H + R - top) / (R * 0.5)) + 1;
  const cols = Math.ceil(W / (R * 2)) + 1;
  const ribs = Array.from({ length: arcs * 2 + 1 }, (_, k) => {
    const a = -Math.PI * (0.08 + (0.84 * k) / (arcs * 2));
    return `M0 ${(R * 0.1).toFixed(1)}L${(R * Math.cos(a)).toFixed(1)} ${(R * Math.sin(a)).toFixed(1)}`;
  }).join("");
  return (
    <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
      {Array.from({ length: rows }, (_, row) =>
        Array.from({ length: cols }, (_, c) => {
          const x = c * R * 2 + (row % 2 ? R : 0);
          const y = top + R + row * R * 0.5;
          // Distance to the nearest pass of the light.
          const q = (((x + row * 90) / 1500 - t * 0.22) % 1 + 1) % 1;
          const glow = clamp(1 - Math.abs(q - 0.5) * 6, 0, 1);
          return (
            <g key={`${row}-${c}`}>
              <circle cx={x} cy={y} r={R} fill={row % 2 ? p.ground : p.ray} stroke={p.gold} strokeWidth={4} strokeOpacity={0.5 + 0.5 * glow} />
              {/* Ribs spread from the handle; the row in front covers it. */}
              <path d={ribs} transform={`translate(${x} ${y})`} fill="none" stroke={p.gold} strokeWidth={2.5} strokeOpacity={0.25 + 0.7 * glow} />
              <circle cx={x} cy={y - R * 0.3} r={R * 0.34} fill={glow > 0.05 ? mix(p.panel, p.gold, glow) : p.panel} stroke={p.gold} strokeWidth={3} strokeOpacity={0.6 + 0.4 * glow} />
            </g>
          );
        }),
      )}
    </svg>
  );
};

/** One lift door, drawn as the left one; its meeting edge is at x = 540. */
const Leaf: React.FC<{ look: DecoLook }> = React.memo(({ look }) => {
  const { palette: p } = look;
  return (
    <svg width={540} height={H} viewBox={`0 0 540 ${H}`} style={{ position: "absolute", inset: 0 }}>
      <rect width={540} height={H} fill={p.panel} />
      {look.door === "burst" && (
        <>
          <Burst look={look} cx={540} cy={900} r={1400} deg={look.rays % 2 ? 90 : 0} fill={p.ground} line={p.gold} n={24} />
          {[300, 250, 120].map((r, i) => <circle key={r} cx={540} cy={900} r={r} fill={i === 1 ? p.panel2 : i ? p.gold : p.ground} stroke={p.gold} strokeWidth={7} />)}
        </>
      )}
      {look.door === "chevron" && Array.from({ length: 15 }, (_, i) => <path key={i} d={`M0 ${i * 150 - 40}L540 ${i * 150 - 310}v${i % 2 ? 75 : 40}L0 ${i * 150 - (i % 2 ? -35 : 0)}Z`} fill={i % 2 ? p.ground : p.gold} stroke={p.gold} strokeWidth={4} />)}
      {look.door === "arch" &&
        Array.from({ length: 6 }, (_, i) => {
          const r = 500 - i * 76;
          return <path key={i} d={`M${540 - r} ${H}V${760 + i * 40}A${r} ${r} 0 0 1 540 ${760 + i * 40 - r}V${H}Z`} fill={i % 2 ? p.panel2 : p.ground} stroke={p.gold} strokeWidth={7} />;
        })}
      <rect x={522} width={18} height={H} fill={p.gold} />
      <rect x={508} width={5} height={H} fill={p.goldHi} />
      <rect x={0} width={540} height={26} fill={p.gold} />
      <rect x={0} y={H - 26} width={540} height={26} fill={p.gold} />
    </svg>
  );
});

/** Both doors, `k` 0 open to 1 shut. */
export const Doors: React.FC<{ look: DecoLook; k: number }> = ({ look, k }) => {
  if (k <= 0) return null;
  const x = 562 * (1 - k);
  const edge = `0 0 46px ${rgba("#000000", 0.55)}`;
  return (
    <>
      <div style={{ position: "absolute", left: 0, top: 0, width: 540, height: H, transform: `translateX(${(-x).toFixed(2)}px)`, boxShadow: edge }}><Leaf look={look} /></div>
      <div style={{ position: "absolute", left: 540, top: 0, width: 540, height: H, transform: `translateX(${x.toFixed(2)}px) scaleX(-1)`, boxShadow: edge }}><Leaf look={look} /></div>
    </>
  );
};
