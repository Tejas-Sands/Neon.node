// styles/liquid/world.tsx — Liquid's surfaces: panels with a live edge, tubes
// that fill, droplets for marks.
import React from "react";
import { mix, rgba } from "../../engine/color";
import { hash } from "../../engine/rng";

import { typeCss, type BarProps, type PanelProps, type Tone, type World } from "../../engine/world";
import type { LiquidLook } from "./look";

const ENTER = 20;

/** Jelly: 0 at k=0, rings through 1 and is at rest from ENTER. */
const spring = (k: number, lag = 0) => (k >= ENTER ? 1 : 1 - Math.exp(-0.2 * k) * Math.cos(0.5 * k - lag) * (1 - k / ENTER));
const jelly = (f: number, at: number): React.CSSProperties => {
  const k = f - at;
  if (k < 0) return { visibility: "hidden" };
  if (k >= ENTER) return {};
  return { transform: `scale(${Math.max(0.02, spring(k)).toFixed(4)}, ${Math.max(0.02, spring(k, 0.9)).toFixed(4)})` };
};

/** A rounded box whose edge ripples by `amp` px. */
export function wobble(w: number, h: number, r: number, amp: number, t: number, salt: number): string {
  const R = Math.min(r, w / 2, h / 2);
  const pts: [number, number][] = [];
  const arc = (cx: number, cy: number, a0: number) => {
    for (let i = 0; i <= 5; i++) {
      const a = a0 + (i / 5) * (Math.PI / 2);
      pts.push([cx + R * Math.cos(a), cy + R * Math.sin(a)]);
    }
  };
  const run = (x0: number, y0: number, x1: number, y1: number) => {
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / 90));
    for (let i = 1; i < n; i++) pts.push([x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n]);
  };
  arc(w - R, R, -Math.PI / 2);
  run(w, R, w, h - R);
  arc(w - R, h - R, 0);
  run(w - R, h, R, h);
  arc(R, h - R, Math.PI / 2);
  run(0, h - R, 0, R);
  arc(R, R, Math.PI);
  run(R, 0, w - R, 0);
  const out = pts.map(([x, y]): [number, number] => {
    const a = Math.atan2(y - h / 2, x - w / 2);
    const push = amp * (Math.sin(x / 120 + t * 2.1 + salt) * 0.6 + Math.sin(y / 90 - t * 1.7 + salt * 2) * 0.4);
    return [x + Math.cos(a) * push, y + Math.sin(a) * push];
  });
  const mid = (a: [number, number], b: [number, number]) => `${((a[0] + b[0]) / 2).toFixed(1)} ${((a[1] + b[1]) / 2).toFixed(1)}`;
  let d = `M${mid(out[out.length - 1], out[0])}`;
  out.forEach((p, i) => (d += `Q${p[0].toFixed(1)} ${p[1].toFixed(1)} ${mid(p, out[(i + 1) % out.length])}`));
  return `${d}Z`;
}

const fillOf = (look: LiquidLook, tone: Tone) => (tone === "button" || tone === "letter" ? look.palette.accent : tone === "alt" ? look.palette.accent2 : look.palette.panel);
const onOf = (look: LiquidLook, tone: Tone) => (tone === "button" || tone === "letter" || tone === "alt" ? look.palette.onAccent : look.palette.onPanel);

const Panel: React.FC<PanelProps<LiquidLook>> = ({ look, w, h, tone, i, j, f, at, hits, children }) => {
  const fill = fillOf(look, tone);
  const hit = hits.reduce((m, t) => (f >= t ? Math.max(m, Math.exp(-(f - t) * 0.16)) : m), 0);
  const k = f - at;
  const amp = (tone === "row" || tone === "option" ? 3.5 : 6) + 16 * Math.exp(-Math.max(0, k) * 0.1) + 10 * hit;
  const salt = tone === "option" ? 1 : i * 3 + j * 1.7;
  const d = wobble(w, h, tone === "letter" ? w / 2 : 84, amp, f / 30, salt);
  const sq = hit > 0.01 ? 0.03 * hit * Math.cos((f - Math.max(...hits.filter((t) => f >= t))) * 0.6) : 0;
  return (
    <div style={{ position: "absolute", inset: 0, ...jelly(f, at) }}>
      <div style={{ position: "absolute", inset: 0, transform: sq ? `scale(${(1 + sq).toFixed(4)}, ${(1 - sq).toFixed(4)})` : undefined }}>
        <svg width={w} height={h} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
          <path d={d} fill="rgba(0,0,0,0.22)" transform="translate(0 16)" />
          <path d={d} fill={mix(fill, look.palette.onPanel, 0.16)} transform="translate(0 7)" />
          <path d={d} fill={fill} />
          {/* The gloss along the top left. */}
          <path d={`M26 ${Math.min(96, h * 0.5).toFixed(1)}Q28 24 104 20`} fill="none" stroke={rgba("#ffffff", 0.75)} strokeWidth={9} strokeLinecap="round" />
          <circle cx={130} cy={20} r={4.5} fill={rgba("#ffffff", 0.75)} />
        </svg>
        {children}
      </div>
    </div>
  );
};

/** A liquid's moving surface across `w`, as an SVG path closed below. */
export const surface = (w: number, top: number, floor: number, amp: number, t: number, lag: number) => {
  let d = `M0 ${floor}`;
  for (let i = 0; i <= 12; i++) d += `L${((w * i) / 12).toFixed(1)} ${(top + amp * (Math.sin((i / 12) * 5 + t * 5 + lag) * 0.6 + Math.sin((i / 12) * 9 - t * 3.4 + lag) * 0.4)).toFixed(1)}`;
  return `${d}L${w} ${floor}Z`;
};

const Bar: React.FC<BarProps<LiquidLook>> = ({ look, w, h, g, f, i, j, vertical, leader }) => {
  const { palette: p } = look;
  const c = leader ? p.accent : p.accent2;
  const side = Math.min(w, h);
  const t = f / 30;
  const len = vertical ? h * g : w * g;
  // Full tubes keep a little slosh at the top; an empty one holds nothing.
  const amp = Math.min(9, len * 0.2) * (0.5 + 0.5 * (1 - g)) + (g > 0 ? 2 : 0);
  // Drawn upright, then laid on its side for a row.
  const W = vertical ? w : h;
  const L = vertical ? h : w;
  const top = L - len + (g > 0 ? amp : 0);
  const n = Math.round(L / 60);
  return (
    <div style={{ position: "absolute", inset: 0, borderRadius: side * 0.42, overflow: "hidden", background: rgba(p.ink, 0.16), boxShadow: `inset 0 0 0 5px ${rgba(p.ink, 0.5)}` }}>
      <svg width={w} height={h} style={{ position: "absolute", inset: 0 }}>
        <g transform={vertical ? undefined : `translate(${w} 0) rotate(90)`}>
          {g > 0 && <path d={surface(W, top - 10, L, amp, t, j + 2)} fill={mix(c, "#ffffff", 0.45)} />}
          {g > 0 && <path d={surface(W, top, L, amp, t, j)} fill={c} />}
          {g > 0 &&
            Array.from({ length: n }, (_, b) => {
              const s = hash(look.kindSalt + i * 17 + j, 800 + b);
              const rise = (s * 7 + t * (0.25 + s * 0.3)) % 1;
              const y = L - rise * (L - top);
              return y > top + 14 ? <circle key={b} cx={W * (0.2 + 0.6 * hash(j + b, 9))} cy={y} r={W * (0.03 + 0.05 * s)} fill={rgba("#ffffff", 0.4)} /> : null;
            })}
          <rect x={W * 0.16} y={L * 0.06 + 8} width={Math.max(6, W * 0.1)} height={L * 0.7} rx={W * 0.05} fill={rgba("#ffffff", 0.28)} />
        </g>
      </svg>
    </div>
  );
};

export const world: World<LiquidLook> = {
  U: 9,
  STAG: 3,
  ENTER,
  align: "left",
  bare: ["hook", "slam", "logo"],
  pad: { x: 50, y: 44, title: 0 },
  tag: { h: 66, gap: 24, size: 38 },
  bars: "columns",
  versus: "stack",
  ink: (look) => look.palette.ink,
  soft: (look) => look.palette.ink,
  on: onOf,
  enter: (_l, f, at) => jelly(f, at),
  line: (_l, f, at) => {
    const k = f - at;
    if (k < 0) return { visibility: "hidden" };
    if (k >= ENTER) return {};
    const s = spring(k);
    return { transform: `translateY(${((1 - s) * 70).toFixed(2)}%) scale(${(0.9 + 0.1 * s).toFixed(4)}, ${(0.5 + 0.5 * spring(k, 0.8)).toFixed(4)})`, transformOrigin: "0 100%", opacity: Math.min(1, k / 3) };
  },
  big: (look, size) => ({ textShadow: `0 ${(size * 0.022).toFixed(1)}px 0 ${mix(look.palette.ink, look.palette.accent, 0.55)}, 0 ${(size * 0.05).toFixed(1)}px 0 ${mix(look.palette.accent, look.palette.ground, 0.25)}` }),
  keyCss: (look, size) => ({ background: look.palette.accent, color: look.palette.onAccent, borderRadius: size * 0.4, boxShadow: `0 0 0 ${Math.round(size * 0.1)}px ${look.palette.accent}` }),
  Tag: ({ look, label, f, at, alert }) => {
    const c = alert ? look.palette.accent2 : look.palette.accent;
    return <div style={{ ...typeCss(label.spec, label.size), color: look.palette.onAccent, background: c, borderRadius: 99, padding: "9px 30px", boxShadow: `inset 0 6px 0 ${rgba("#ffffff", 0.35)}, 0 8px 0 rgba(0,0,0,0.2)`, transformOrigin: "0 50%", ...jelly(f, at) }}>{label.lines[0]}</div>;
  },
  Panel,
  Bar,
  Mark: ({ look, text, size, j, tone }) => {
    const c = tone === "option" || j % 2 === 0 ? look.palette.accent : look.palette.accent2;
    const lean = tone === "option" ? 0 : (j % 3) * 4;
    return <div style={{ position: "absolute", inset: 0, background: c, color: look.palette.onAccent, borderRadius: `${52 + lean}% ${48 - lean}% ${54 - lean}% ${46 + lean}%`, boxShadow: `inset 0 ${size * 0.08}px 0 ${rgba("#ffffff", 0.45)}`, display: "flex", alignItems: "center", justifyContent: "center", ...typeCss(look.type.num, size * 0.5, "num") }}>{text}</div>;
  },
  Vs: ({ look, size, f, at }) => (
    <div style={{ width: size, height: size, ...jelly(f, at) }}>
      <svg width={size} height={size} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
        <path d={wobble(size, size, size / 2, 7, f / 30, 5)} fill={look.palette.accent} stroke={look.palette.ground} strokeWidth={9} />
        <path d={`M${size * 0.2} ${size * 0.42}Q${size * 0.24} ${size * 0.2} ${size * 0.44} ${size * 0.16}`} fill="none" stroke={rgba("#ffffff", 0.75)} strokeWidth={7} strokeLinecap="round" />
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", color: look.palette.onAccent, ...typeCss(look.type.display, size * 0.38) }}>VS</div>
    </div>
  ),
};

/** A droplet: debris and progress ticks. */
export const Drop: React.FC<{ size: number; color: string }> = ({ size, color }) => (
  <svg width={size} height={size} viewBox="0 0 40 40" style={{ display: "block", overflow: "visible" }}>
    <path d="M20 2C31 2 38 10 38 21S30 38 20 38 2 31 2 20 9 2 20 2Z" fill={color} />
    <path d="M9 18Q10 10 17 8" fill="none" stroke="rgba(255,255,255,0.8)" strokeWidth={3.5} strokeLinecap="round" />
  </svg>
);
