// styles/tiles/world.tsx — Tiles' surfaces: colour blocks wiped in by a second
// colour, one huge round corner each; bars stacked from the wall's shapes.
import React from "react";
import { mix } from "../../engine/color";
import { clamp, hash } from "../../engine/rng";
import { EASE, prog } from "../../engine/timeline";
import { typeCss, type BarProps, type PanelProps, type World } from "../../engine/world";
import { fillsOf, groundOf, inkOf, onOf, shadeOf, type TilesLook } from "./look";
import { Piece, SHAPE_COUNT, T } from "./shapes";

const ENTER = 14;
const fillFor = (look: TilesLook, tone: string, i: number, j: number) => {
  const fills = fillsOf(look, i);
  if (tone === "option") return fills[0];
  return fills[(tone === "button" || tone === "letter" ? 1 : 0) + (tone === "alt" ? 1 : 0) + (tone === "row" ? j : 0)] ?? fills[j % fills.length];
};
/** A quarter turn that starts at frame `at`. */
export const turn = (f: number, at: number, dur = 16) => 90 * prog(f, at, at + dur, EASE.inOut);

const radii = (corner: number, r: number) => [0, 1, 2, 3].map((k) => `${k === corner ? r : 0}px`).join(" ");

const Panel: React.FC<PanelProps<TilesLook>> = ({ look, w, h, tone, i, j, f, at, hits, children }) => {
  const fill = fillFor(look, tone, i, j);
  const lead = fillsOf(look, i).find((c) => c !== fill) ?? fill;
  if (f < at) return null;
  const a = prog(f, at, at + 9, EASE.inOut);
  const b = prog(f, at + 4, at + ENTER, EASE.out);
  const r = Math.min(h * 0.5, tone === "row" || tone === "option" ? 70 : 150);
  const corner = (look.corner + (tone === "option" ? 0 : j)) % 4;
  // A round corner never sits where the words start.
  const radius = tone === "letter" ? radii(corner, w / 2) : radii(corner === 0 ? 1 : corner === 3 ? 2 : corner, r);
  const hit = hits.reduce((m, t) => (f >= t ? Math.max(m, 1 - (f - t) / 10) : m), 0);
  const wipe = (p: number) => (p < 1 ? `inset(0 ${((1 - p) * 100).toFixed(2)}% 0 0)` : undefined);
  return (
    <div style={{ position: "absolute", inset: 0, transform: hit > 0 ? `scale(${(1 + 0.025 * hit * hit).toFixed(4)})` : undefined }}>
      {b < 1 && <div style={{ position: "absolute", inset: 0, background: lead, borderRadius: radius, clipPath: wipe(a) }} />}
      <div style={{ position: "absolute", inset: 0, background: fill, borderRadius: radius, clipPath: wipe(b) }}>{children}</div>
    </div>
  );
};

const Bar: React.FC<BarProps<TilesLook>> = ({ look, w, h, g, f, i, j, vertical, leader, track }) => {
  const fills = fillsOf(look, i);
  const base = leader ? fills[0] : fills[1 % fills.length];
  // A shade of the bar itself: in the ground's colour the bar lost its edges.
  const fig = mix(base, onOf(look, base), 0.3);
  const side = vertical ? w : h;
  const len = (vertical ? h : w) * g;
  const n = Math.ceil((vertical ? h : w) / side);
  return (
    <div style={{ position: "absolute", inset: 0, background: track ? shadeOf(look, i) : undefined, borderRadius: vertical ? `${side / 2}px ${side / 2}px 0 0` : `0 ${side / 2}px ${side / 2}px 0`, overflow: "hidden" }}>
      <div style={{ position: "absolute", left: 0, bottom: 0, width: vertical ? w : len, height: vertical ? len : h, overflow: "hidden", background: base, borderRadius: vertical ? `${side / 2}px ${side / 2}px 0 0` : `0 ${side / 2}px ${side / 2}px 0` }}>
        <svg width={w} height={h} style={{ position: "absolute", left: 0, bottom: 0, overflow: "visible" }}>
          {Array.from({ length: n }, (_, k) => {
            const s = hash(look.kindSalt + j * 31, 900 + k);
            return <Piece key={k} k={Math.floor(s * SHAPE_COUNT)} size={side} x={vertical ? 0 : k * side} y={vertical ? h - (k + 1) * side : 0} deg={90 * Math.floor(s * 97) + turn((f + k * 9 + j * 5) % look.period, 0) + 90 * Math.floor((f + k * 9 + j * 5) / look.period)} fill={fig} />;
          })}
        </svg>
      </div>
    </div>
  );
};

export const world: World<TilesLook> = {
  U: 8,
  STAG: 3,
  ENTER,
  align: "left",
  bare: ["hook", "payoff", "logo"],
  pad: { x: 44, y: 40, title: 0 },
  tag: { h: 50, gap: 26, size: 38 },
  bars: "columns",
  versus: "stagger",
  ink: inkOf,
  soft: inkOf,
  on: (look, tone, i, j) => onOf(look, fillFor(look, tone, i, j)),
  enter: (_look, f, at) => (f < at ? { visibility: "hidden" } : f < at + ENTER ? { transform: `rotate(${(-90 * (1 - prog(f, at, at + ENTER))).toFixed(2)}deg) scale(${prog(f, at, at + ENTER).toFixed(4)})` } : {}),
  // Each line rises out of its own baseline.
  line: (_look, f, at) => {
    if (f < at) return { visibility: "hidden" };
    const q = (1 - prog(f, at, at + ENTER)) * 105;
    return q > 0.05 ? { transform: `translateY(${q.toFixed(2)}%)`, clipPath: `inset(-25% -5% ${q.toFixed(2)}% -5%)` } : {};
  },
  keyCss: (look, size, i) => {
    const fill = fillsOf(look, i).find((c) => c !== fillFor(look, "main", i, 0)) ?? look.palette.ink;
    return { background: fill, color: onOf(look, fill), boxShadow: `0 0 0 ${Math.round(size * 0.07)}px ${fill}` };
  },
  Tag: ({ look, label, i, f, at, alert }) => {
    const fills = fillsOf(look, i);
    const p = prog(f, at, at + ENTER);
    if (f < at) return null;
    const D = 42;
    return (
      <div style={{ display: "flex", alignItems: "center", gap: 18, padding: alert ? "0 22px 0 0" : undefined, background: alert ? look.palette.ink : undefined, color: alert ? look.palette.paper : inkOf(look, i), ...typeCss(label.spec, label.size) }}>
        <svg width={D} height={D} viewBox={`0 0 ${T} ${T}`}><Piece k={alert ? 4 : Math.floor(hash(look.kindSalt, 60 + i) * 4)} x={0} y={0} deg={turn(f % look.period, 0) + 90 * Math.floor(f / look.period) - 180 * (1 - p)} fill={fills[1 % fills.length]} scale={p} /></svg>
        <div style={world.line(look, f, at, 0)}>{label.lines[0]}</div>
      </div>
    );
  },
  Panel,
  Bar,
  Mark: ({ look, text, size, i, j, tone }) => {
    const on = onOf(look, fillFor(look, tone, i, j));
    const spec = look.type.num;
    const shape = tone === "option" ? 0 : j % 3;
    return <div style={{ position: "absolute", inset: 0, background: on, color: onOf(look, on), borderRadius: shape === 0 ? "50%" : shape === 1 ? `0 ${size / 2}px 0 0` : 0, display: "flex", alignItems: "center", justifyContent: "center", ...typeCss(spec, size * 0.52, "num") }}>{text}</div>;
  },
  Vs: ({ look, size, i, f, at }) => {
    if (f < at) return null;
    const ground = groundOf(look, i);
    const ink = onOf(look, ground);
    const spec = look.type.display;
    return <div style={{ width: size, height: size, borderRadius: `0 ${size / 2}px ${size / 2}px ${size / 2}px`, background: ink, color: ground, display: "flex", alignItems: "center", justifyContent: "center", ...typeCss(spec, size * 0.4), boxShadow: `0 0 0 10px ${ground}`, transform: `scale(${prog(f, at, at + 12, EASE.back).toFixed(4)})` }}>VS</div>;
  },
  // One giant shape in the ground's second tone, turning a quarter at a time.
  Behind: ({ look, beat, f }) => {
    const i = beat.index;
    const s = hash(look.kindSalt, 700 + i);
    const D = 760;
    const right = i % 2 === 0;
    const k = [0, 2, 3, 6][Math.floor(s * 4)];
    return (
      <svg width={1080} height={1920} style={{ position: "absolute", inset: 0 }}>
        <Piece k={k} size={D} x={right ? 1080 - D + 60 : -60} y={clamp(s, 0.1, 0.9) * 420 + 260} deg={90 * Math.floor((f + 40) / look.period) + turn((f + 40) % look.period, 0, 26)} fill={shadeOf(look, i)} />
      </svg>
    );
  },
};
