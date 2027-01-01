// styles/deco/world.tsx — Deco's surfaces: enamel plates in stepped frames,
// towers for bars, medallions for marks.
import React from "react";
import { mix, rgba } from "../../engine/color";
import { hash } from "../../engine/rng";
import { EASE, prog } from "../../engine/timeline";
import { typeCss, type BarProps, type PanelProps, type Tone, type World } from "../../engine/world";
import { Frame, metal, stepped } from "./gilt";
import type { DecoLook } from "./look";

const ENTER = 16;

/** Opens from its middle, like a curtain. */
const open = (f: number, at: number): React.CSSProperties => {
  const p = prog(f, at, at + ENTER, EASE.decel);
  return f < at ? { visibility: "hidden" } : p >= 1 ? {} : { clipPath: `inset(-20% ${(50 * (1 - p)).toFixed(2)}%)` };
};

const isGold = (tone: Tone) => tone === "button" || tone === "letter";

const Panel: React.FC<PanelProps<DecoLook>> = ({ look, w, h, tone, f, at, hits, children }) => {
  const { palette: p } = look;
  const row = tone === "row" || tone === "option";
  const s = row ? 12 : 20;
  const gold = isGold(tone);
  const hit = hits.reduce((m, t) => (f >= t ? Math.max(m, 1 - (f - t) / 16) : m), 0);
  const last = hits.reduce((m, t) => (f >= t ? t : m), at + 8);
  // A glint crosses the plate as it lands, and again when it is struck.
  const sweep = prog(f, last, last + 22, EASE.inOut);
  return (
    <div style={{ position: "absolute", inset: 0, ...open(f, at), transform: hit > 0 ? `scale(${(1 + 0.018 * hit * hit).toFixed(4)})` : undefined }}>
      <Frame look={look} w={w} h={h} s={s} k={prog(f, at, at + ENTER + 8, EASE.inOut)} fill={gold ? p.gold : tone === "alt" ? p.panel2 : p.panel} line={gold ? p.goldHi : undefined} lit={hit} />
      {sweep > 0 && sweep < 1 && (
        <div style={{ position: "absolute", inset: 0, clipPath: `path("${stepped(w, h, s)}")` }}>
          <div style={{ position: "absolute", top: -h, height: h * 3, width: 120, left: -260 + (w + 400) * sweep, transform: "rotate(18deg)", background: `linear-gradient(90deg, ${rgba(p.goldHi, 0)}, ${rgba(p.goldHi, gold ? 0.55 : 0.2)}, ${rgba(p.goldHi, 0)})` }} />
        </div>
      )}
      {children}
    </div>
  );
};

/** A tower `h` tall: three setbacks, a mast, and rows of windows. */
const Tower: React.FC<{ look: DecoLook; w: number; h: number; f: number; salt: number; leader: boolean; up: number }> = ({ look, w, h, f, salt, leader, up }) => {
  const { palette: p } = look;
  const crown = Math.min(w * 0.62, h * 0.4);
  const t = [0.28, 0.58, 0.8];
  const y = (k: number) => 14 + (crown * k) / 3;
  const half = w / 2;
  const d = `M${half - 4} 0H${half + 4}V14H${half + half * t[0]}V${y(1)}H${half + half * t[1]}V${y(2)}H${half + half * t[2]}V${y(3)}H${w - 2}V${h + 4}H2V${y(3)}H${half - half * t[2]}V${y(2)}H${half - half * t[1]}V${y(1)}H${half - half * t[0]}V14H${half - 4}Z`;
  const cols = w > 110 ? 4 : 3;
  const cw = (w - 28) / cols;
  const rowH = 38;
  const rows = Math.floor((h - y(3) - 22) / rowH);
  return (
    <svg width={w} height={h} style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
      <path d={d} fill={leader ? p.gold : p.panel} stroke={leader ? p.goldHi : p.gold} strokeWidth={4} />
      <path d={`M${half} ${y(1) + 4}V${y(3) + 2}`} stroke={leader ? p.onGold : p.gold} strokeWidth={4} />
      {Array.from({ length: Math.max(0, rows) }, (_, r) =>
        Array.from({ length: cols }, (_, c) => {
          const s = hash(salt + r * 31 + c * 7, 900);
          // Lights come on floor by floor, and one flicks now and then.
          const on = up > (rows - r) / (rows + 2) && s > 0.28 && hash(salt + r * 5 + c, 901 + Math.floor((f + s * 90) / 70)) > 0.12;
          return <rect key={`${r}-${c}`} x={14 + c * cw + cw * 0.22} y={y(3) + 18 + r * rowH} width={cw * 0.56} height={22} fill={leader ? (on ? p.onGold : mix(p.gold, p.onGold, 0.35)) : on ? p.goldHi : p.ground} />;
        }),
      )}
    </svg>
  );
};

const Bar: React.FC<BarProps<DecoLook>> = ({ look, w, h, g, f, i, j, vertical, leader, track }) => {
  const { palette: p } = look;
  if (vertical && !track) return <div style={{ position: "absolute", left: 0, bottom: 0, width: w, height: h * g }}>{g > 0 && <Tower look={look} w={w} h={h * g} f={f} salt={look.kindSalt + i * 17 + j * 101} leader={leader} up={g} />}</div>;
  return (
    <div style={{ position: "absolute", left: 0, top: 0, width: track ? w : w * g, height: h, overflow: "hidden", background: p.ground, boxShadow: `inset 0 0 0 3px ${p.gold}` }}>
      <div style={{ position: "absolute", left: 8, top: 8, bottom: 8, width: Math.max(0, track ? (w - 16) * g : w * g - 16), background: `repeating-linear-gradient(90deg, ${p.gold} 0px, ${p.gold} 12px, ${p.goldLo} 12px, ${p.goldLo} 15px)` }}>
        {g > 0.02 && <div style={{ position: "absolute", right: 0, top: 0, bottom: 0, width: 8, background: p.goldHi }} />}
      </div>
    </div>
  );
};

/** A turning gold medallion with something struck on it. */
const Medal: React.FC<{ look: DecoLook; size: number; f: number; text: string; ratio: number; role: "label" | "display" }> = ({ look, size, f, text, ratio, role }) => {
  const { palette: p } = look;
  const r = size / 2;
  return (
    <>
      <svg width={size} height={size} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
        <g transform={`rotate(${(f * 0.5).toFixed(2)} ${r} ${r})`}>
          <path d={Array.from({ length: 48 }, (_, k) => { const a = (k / 48) * Math.PI * 2; const q = k % 2 ? r * 0.9 : r * 1.04; return `${k ? "L" : "M"}${(r + q * Math.cos(a)).toFixed(1)} ${(r + q * Math.sin(a)).toFixed(1)}`; }).join("") + "Z"} fill={p.goldLo} />
        </g>
        <circle cx={r} cy={r} r={r * 0.88} fill={p.gold} />
        <circle cx={r} cy={r} r={r * 0.78} fill="none" stroke={p.onGold} strokeWidth={Math.max(1.5, size * 0.018)} />
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", color: p.onGold, ...typeCss(look.type[role], size * ratio, role) }}>{text}</div>
    </>
  );
};

const MarkMedal: World<DecoLook>["Mark"] = ({ look, text, size, j }) => <Medal look={look} size={size} f={j * 9} text={text} ratio={0.5} role="label" />;

export const world: World<DecoLook> = {
  U: 9,
  STAG: 3,
  ENTER,
  align: "center",
  bare: ["hook", "slam", "payoff", "logo"],
  pad: { x: 62, y: 54, title: 0 },
  tag: { h: 62, gap: 26, size: 36 },
  bars: "columns",
  versus: "stack",
  ink: (look) => look.palette.ink,
  soft: (look) => look.palette.ink,
  on: (look, tone) => (isGold(tone) ? look.palette.onGold : look.palette.ink),
  enter: (_l, f, at) => open(f, at),
  line: (_l, f, at) => {
    const p = prog(f, at, at + ENTER, EASE.decel);
    return f < at ? { visibility: "hidden" } : p >= 1 ? {} : { clipPath: `inset(-12% ${(50 * (1 - p)).toFixed(2)}%)`, transform: `scaleX(${(1.14 - 0.14 * p).toFixed(4)})` };
  },
  // The period's shadow line: a gap, then a second edge in gold.
  big: ({ palette: p }, size) => ({ textShadow: `${(size * 0.022).toFixed(1)}px ${(size * 0.022).toFixed(1)}px 0 ${p.ground}, ${(size * 0.045).toFixed(1)}px ${(size * 0.045).toFixed(1)}px 0 ${p.gold}` }),
  keyCss: (look, size) => ({ background: metal(look, 0.5), color: look.palette.onGold, textShadow: "none", boxShadow: `0 0 0 ${Math.round(size * 0.07)}px ${look.palette.gold}, 0 0 0 ${Math.round(size * 0.07) + 7}px ${look.palette.ground}, 0 0 0 ${Math.round(size * 0.07) + 10}px ${look.palette.gold}` }),
  Tag: ({ look, label, f, at, alert }) => {
    const { palette: p } = look;
    const c = alert ? p.onGold : p.gold;
    const gem = <div style={{ width: 13, height: 13, flexShrink: 0, background: c, transform: `rotate(${45 + 180 * prog(f, at, at + 26, EASE.decel)}deg)` }} />;
    return (
      <div style={{ ...open(f, at), display: "flex", alignItems: "center", gap: 15, color: c, background: alert ? p.gold : p.ground, borderTop: `3px solid ${p.gold}`, borderBottom: `3px solid ${p.gold}`, padding: "6px 10px" }}>
        {gem}
        <div style={typeCss(label.spec, label.size)}>{label.lines[0]}</div>
        {gem}
      </div>
    );
  },
  Panel,
  Bar,
  Mark: MarkMedal,
  Vs: ({ look, size, f, at }) => {
    if (f < at) return null;
    const q = prog(f, at, at + 16, EASE.decel);
    return <div style={{ position: "relative", width: size, height: size, transform: q < 1 ? `scaleX(${Math.abs(Math.cos((1 - q) * Math.PI * 1.5)).toFixed(4)})` : undefined }}><Medal look={look} size={size} f={f} text="VS" ratio={0.34} role="display" /></div>;
  },
  // A halo of gold needles round the picture.
  Behind: ({ look, f, at, focus }) => {
    if (focus.w !== focus.h || f < at) return null;
    const r = focus.w / 2;
    const n = look.rays * 2;
    const k = prog(f, at, at + 24, EASE.decel);
    return (
      <svg width={1080} height={1920} style={{ position: "absolute", inset: 0 }}>
        <g transform={`translate(${focus.x + r} ${focus.y + r}) rotate(${(f * 0.25 * -look.spin).toFixed(2)})`} stroke={look.palette.gold} strokeWidth={5} strokeLinecap="round">
          {Array.from({ length: n }, (_, a) => {
            const q = (a / n) * Math.PI * 2;
            const out = r * (1.03 + (a % 2 ? 0.1 : 0.2) * k);
            return <path key={a} d={`M${(r * 1.02 * Math.cos(q)).toFixed(1)} ${(r * 1.02 * Math.sin(q)).toFixed(1)}L${(out * Math.cos(q)).toFixed(1)} ${(out * Math.sin(q)).toFixed(1)}`} strokeOpacity={0.55} />;
          })}
        </g>
      </svg>
    );
  },
};
